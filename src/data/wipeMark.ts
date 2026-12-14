// 🧹 전체 초기화 표시 (P88-1 ■2 - PLAN 5장 'P88 정한 것' ⓑ '다른 기기'). 첫 화면에 실리므로 작게 - 비우는 일은 나눠 받는다(data/deviceWipe).
//   - 초기화한 기기는 서버를 다 지운 뒤 개인 공간 문서에 wipeId(새 id)를 적는다(data/wipe markWiped).
//   - 다른 기기는 내 공간 목록 구독(data/spaces watchMySpaces - 개인 공간 문서도 든다, 읽기가 늘지 않는다)에서 그 값을 보고,
//     이 기기가 마지막으로 본 값(sp5-wipe-seen-{uid})과 다르면 사본·쓰던 글·이 기기 칸 설정을 비우고 다시 연다.
//     하루 한 번 맞춰 보기(maybePrune)만 기다리면 지운 자료가 하루 남고, 그 사이 고치면 서버에 되살아난다.
//   - 같은 기기의 다른 탭·새 창은 localStorage를 함께 쓴다 - 비운 탭이 알리면(BroadcastChannel) 다시 열기만 한다.
import { LITE } from './lite';

const seenKey = (uid: string) => `sp5-wipe-seen-${uid}`;
/** app/prefs claimLocalCopy가 적는 '이 기기 설정의 주인' - 앱을 연 그때 값으로 '이 기기에서 이 계정을 쓴 적이 있나'를 안다 */
const OWNER_KEY = 'sp5-settings-owner';
const CHANNEL = 'sp5-wipe';

function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** 앱을 연 때(로그인하며 주인을 적기 전)의 주인 */
const ownerAtStart = readLocal(OWNER_KEY);

export type WipeDecision = 'wipe' | 'record' | 'none';

/**
 * 표시를 받고 할 일.
 *   mark = 서버의 표시(없으면 null) · seen = 이 기기가 본 표시(본 적 없으면 null, 표시 없음을 봤으면 '') ·
 *   usedBefore = 이 기기에 이 계정의 앞선 자료가 있을 수 있나(앱을 열 때 설정 주인이 이 계정).
 *   본 적이 없는데 앞선 자료도 없는 기기(처음 들어온 기기)는 비우지 않고 적어만 둔다.
 */
export function wipeDecision({ mark, seen, usedBefore }: { mark: string | null; seen: string | null; usedBefore: boolean }): WipeDecision {
  if (!mark) return seen === null ? 'record' : 'none';
  if (seen === mark) return 'none';
  if (seen === null && !usedBefore) return 'record';
  return 'wipe';
}

/** 이 기기가 본 표시를 적는다 (초기화한 기기는 표시를 서버에 적기 전에 - 제 표시를 다시 받고 두 번 비우지 않게) */
export function rememberWipeSeen(uid: string, mark: string | null): void {
  try {
    localStorage.setItem(seenKey(uid), mark ?? '');
  } catch {
    /* 이 기기에 남기지 못할 뿐 - 다음 소식에 다시 본다 */
  }
}

let wiping = false;

/** 개인 공간 문서의 표시를 받았을 때 (서버가 확인한 소식만 - data/spaces watchMySpaces) */
export function noteWipeMark(uid: string, mark: unknown): void {
  if (wiping) return;
  const m = typeof mark === 'string' && mark ? mark : null;
  const decision = wipeDecision({ mark: m, seen: readLocal(seenKey(uid)), usedBefore: ownerAtStart === uid });
  if (decision === 'none') return;
  rememberWipeSeen(uid, m);
  if (decision === 'record') return;
  wiping = true;
  void import('./deviceWipe')
    .then((w) => w.wipeThisDeviceAndReload(uid, '🧹 다른 기기에서 전체 초기화를 해서 이 기기의 자료도 비웠습니다.'))
    .catch((e: unknown) => {
      wiping = false;
      console.warn('[wipe] 이 기기를 비우지 못했습니다.', e);
    });
}

/** 같은 기기의 다른 탭·새 창에 알린다 - 그 탭은 다시 열기만 한다(저장소는 이 탭이 이미 비웠다) */
export function announceWiped(uid: string): void {
  if (typeof BroadcastChannel === 'undefined') return;
  const ch = new BroadcastChannel(CHANNEL);
  ch.postMessage({ uid, app: LITE ? 'lite' : 'sp5' });
  ch.close();
}

/** 앱을 열 때 한 번 (main) - 같은 앱(SP5/SPL5)의 다른 탭이 비웠다고 알리면 다시 연다 */
export function listenWiped(reload: () => void = () => location.reload()): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  const ch = new BroadcastChannel(CHANNEL);
  ch.onmessage = (e: MessageEvent) => {
    const app = (e.data as { app?: unknown } | null)?.app;
    if (app === (LITE ? 'lite' : 'sp5')) reload();
  };
  return () => ch.close();
}
