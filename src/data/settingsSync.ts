// 설정 문서 하나를 이 기기 값(store)과 맞춘다 (V4 hooks/usePreferenceSync.ts).
//   spaces/u_{uid}/settings/common  - 계정에 하나 (교사 유형·이월 기간 …)
//   spaces/u_{uid}/settings/pc|mobile - 기기 종류마다 (글자 크기·창 위치·단축키 …)
//
// - 서버 값이 오면 이 기기에 입힌다. 같은 종류의 다른 기기에서 바꾸면 곧바로 따라간다.
// - 이 기기에서 바꾸면 1초 뒤 문서 통째로 적는다(숫자 칸에 글자를 칠 때마다 적지 않게). merge를 쓰지 않는다 -
//   기본값으로 되돌려 칸이 빠졌을 때 merge면 서버에 옛 값이 남는다(V4).
// - ⚠️ 서버 값을 한 번 받아 보기 전에는 올리지 않는다. 새 기기는 기본값으로 시작하므로, 먼저 올리면 계정 설정을
//   기본값으로 덮어쓴다(V4). Firestore는 기기 저장소 없이(memoryLocalCache) 쓰므로 첫 소식은 서버에서 온다 -
//   연결이 없어 캐시에서 온 '문서 없음'만 믿지 않는다.
// - 문서가 없으면: 이 기기 값이 기본값과 다를 때만 올린다(같으면 문서를 만들지 않는다 - 기본값은 저장하지 않는다).
//   새 사용자(P33-3): 이음에 seed가 있으면 관리자 '처음 설정'을 먼저 받아 깔고 그 위에 이 기기 값(기본과 다른 것)을 얹는다 -
//   입히면 기본과 달라 문서가 생기므로 다음부터는 입히지 않는다. 받는 동안 다른 기기가 만든 문서가 오면 그것이 이긴다.
//
// 서버와 이야기하는 부분(port)과 맞추는 규칙(startSettingsSync)을 나눠, 규칙은 서버 없이 시험한다.
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from './firebase';
import { LITE } from './lite';
import { watchLocalDoc } from './mirror/local';
import { personalSpaceId } from './space';
import { writeOp, writeOps } from './repo';
import { settingsKey } from '../domain/settings';

export type SettingsData = Record<string, unknown>;

export interface SettingsPort {
  /** 서버 값이 올 때마다 (내가 적고 아직 서버에 닿지 않은 것은 빼고). 문서가 없으면 null, fromCache = 연결 없이 캐시에서 */
  watch(onData: (data: SettingsData | null, fromCache: boolean) => void): () => void;
  save(data: SettingsData): Promise<void>;
}

export interface SettingsBinding {
  /** 지금 이 기기 값 → 문서에 적을 것 (기본값과 같은 칸은 뺀다) */
  local(): SettingsData;
  /** 문서 → 이 기기에 입힌다 (없는 칸은 기본값) */
  apply(data: SettingsData): void;
  /** 이 기기 값이 바뀌면 부른다. 끊는 함수를 돌려준다 */
  subscribe(onChange: () => void): () => void;
  /** 서버 값을 처음 받았을 때 (문서가 없다는 대답도) */
  ready?(): void;
  /**
   * 서버가 '문서 없음'이라 할 때 먼저 받아 깔 값 (P33-3 관리자 '처음 설정' - 새 사용자). 이 기기 값 가운데 기본과 다른 것이 그 위에 선다.
   * 못 받으면(null·실패) 지금처럼 이 기기 값만.
   */
  seed?(): Promise<SettingsData | null>;
  /** seed를 받아 깔았을 때 (문서가 없던 처음 한 번 - 받은 값이 비어 있어도) */
  seeded?(): void;
}

export const SETTINGS_WRITE_DELAY_MS = 1000;

/**
 * 맞추기를 시작한다. 끊는 함수를 돌려준다 - 기다리던 쓰기는 버리지 않고 바로 적고, 그 쓰기가 끝나면 풀리는 약속을 돌려준다
 * (로그아웃 앞에서 기다린다 - 로그아웃한 뒤에 가면 권한이 없어 버려진다).
 */
export function startSettingsSync(port: SettingsPort, binding: SettingsBinding, delayMs = SETTINGS_WRITE_DELAY_MS): () => Promise<void> {
  let ready = false;
  let applying = false;
  // '문서 없음'에 깔 값을 받는 중 (그동안 온 서버 문서가 이긴다)
  let seeding = false;
  let stopped = false;
  // 서버와 이 기기가 마지막으로 맞춰진 값. 같으면 다시 적지 않는다.
  let lastKey = '';
  let timer: ReturnType<typeof setTimeout> | null = null;

  const write = () => {
    timer = null;
    const data = binding.local();
    lastKey = settingsKey(data);
    return port.save(data).catch((e: unknown) => console.warn('[settings] 설정을 계정에 저장하지 못했습니다:', e));
  };

  const unsubLocal = binding.subscribe(() => {
    if (!ready || applying) return;
    if (settingsKey(binding.local()) === lastKey) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void write(), delayMs);
  });

  // 문서 없음을 받아들인다: 받은 처음 값(seed) 위에 이 기기 값(기본과 다른 것)을 얹어 입히고, 기본과 다른 것이 있으면 올린다
  const settleMissing = (seed: SettingsData | null) => {
    ready = true;
    if (seed) {
      const merged = { ...seed, ...binding.local() };
      if (Object.keys(merged).length > 0) {
        applying = true;
        try {
          binding.apply(merged);
        } finally {
          applying = false;
        }
      }
      binding.seeded?.();
    }
    binding.ready?.();
    const local = binding.local();
    lastKey = settingsKey(local);
    if (Object.keys(local).length > 0) void write();
  };

  const unsubRemote = port.watch((data, fromCache) => {
    if (data) {
      // 이 기기에서 방금 바꿔 적기를 기다리는 중이면 그것이 더 새 값이다
      if (timer) return;
      applying = true;
      try {
        binding.apply(data);
      } finally {
        applying = false;
      }
      lastKey = settingsKey(binding.local());
      if (!ready) {
        ready = true;
        binding.ready?.();
      }
      return;
    }
    // 문서 없음: 처음 한 번만, 서버가 그렇다고 할 때만
    if (ready || fromCache || seeding) return;
    if (!binding.seed) return settleMissing(null);
    seeding = true;
    void binding
      .seed()
      .catch((e: unknown) => {
        console.warn('[settings] 처음 설정을 받지 못했습니다 (이 기기 값으로):', e);
        return null;
      })
      .then((seed) => {
        seeding = false;
        // 그사이 다른 기기가 문서를 만들어 받았거나(그것이 이긴다) 끊었으면 그만
        if (ready || stopped) return;
        settleMissing(seed);
      });
  });

  return () => {
    stopped = true;
    unsubLocal();
    unsubRemote();
    if (!timer) return Promise.resolve();
    clearTimeout(timer);
    return write();
  };
}

/** 개인 공간의 설정 문서 하나 (규칙: 내 개인 공간 아래는 나만 - firestore.rules) */
export function settingsPort(uid: string, docId: 'common' | 'pc' | 'mobile'): SettingsPort {
  const at = { sid: personalSpaceId(uid), coll: 'settings' as const, id: docId };
  // SPL5(라이트): 이 기기 사본의 문서 - 서버가 없으니 '연결 없이 캐시에서'가 없다(fromCache false)
  if (LITE) {
    return {
      watch: (onData) => watchLocalDoc(at.sid, at.coll, at.id, (data) => onData(data, false)),
      save: (data) => writeOps([writeOp.put(at, data)]),
    };
  }
  const ref = doc(db, 'spaces', at.sid, at.coll, at.id);
  return {
    watch: (onData) =>
      onSnapshot(
        ref,
        (snap) => {
          // 내가 방금 적은 값의 메아리는 건너뛴다(서버에 닿은 뒤 다시 온다)
          if (snap.metadata.hasPendingWrites) return;
          // updatedAt·v는 그대로 넘긴다 - 읽는 쪽(readSettings)은 표에 있는 칸만 본다
          onData(snap.exists() ? snap.data() : null, snap.metadata.fromCache);
        },
        (e) => console.warn(`[settings] ${docId} 구독 실패:`, e),
      ),
    // 문서 통째로(put - 서버 시각·판은 도우미가 붙인다). 뒤에서 맞추는 것이라 안내 없이 - 실패는 startSettingsSync가 콘솔에
    save: (data) => writeOps([writeOp.put(at, data)]),
  };
}
