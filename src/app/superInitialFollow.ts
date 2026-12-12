// 슈퍼 관리자 설정 = 새 사용자 처음 설정 (P86 - 12-12 사용자 '슈퍼관리자가 한 설정을 시스템의 초기 설정으로 하게 해줘' → 결정 카드 '슈퍼 설정 저절로 따르기').
//   슈퍼 관리자(domain/superAdmin)로 들어온 동안 보기·쓰는 법 설정(옛 👑 처음 설정과 같은 묶음 - domain/settingsSnapshot)이 바뀌면
//   3초 뒤 그 값을 sharedConfig/initialSettings의 이 기기 종류 몫 + 계정 몫에 올린다(app/settingsSnapshot saveInitialSnapshot).
//   서버 값(내 설정 문서 둘·처음 설정)을 받은 뒤에만 견주고 같으면 쓰지 않는다 - 앱을 열 때마다 쓰지 않고, 처음 켜면 한 번 맞춘다.
//   처음 설정 쓰기는 규칙이 슈퍼만 받는다(firestore.rules sharedConfig·admin/initialSettings). 이 파일은 슈퍼일 때만 나눠 받는다(settingsReset useSuperInitialFollow).
//   이미 쓰는 사람의 설정은 그대로다 - 처음 설정은 설정 문서가 없는 새 사용자(app/prefs startPrefsSync seed)와 '↩️ 초기화'(내 초기화 값이 없을 때)만 쓴다.
import { saveIntoSnapshot, sameSnapshotPart } from '../domain/settingsSnapshot';
import { detectDeviceKind, useCommonLoaded, useDeviceLoaded } from './prefs';
import { RESET_SPECS, useResetSnapshots } from './settingsReset';
import { collectCurrentValues, saveInitialSnapshot, subscribeCurrentValues } from './settingsSnapshot';

/** 바꾼 뒤 이만큼 조용하면 올린다 (경계선 끌기·글자 크기 여러 번 누르기를 한 번에) */
export const FOLLOW_WAIT_MS = 3000;

/** 서버 값을 모두 받았나 - 받기 전 값(이 기기 사본·앱 기본)을 올리지 않는다 */
function serverValuesReady(): boolean {
  return useCommonLoaded.getState().loaded && useDeviceLoaded.getState().loaded && useResetSnapshots.getState().adminLoaded;
}

/** 지금 값이 처음 설정과 다른가 (이 기기 종류 몫 + 계정 몫) */
export function differsFromInitial(): boolean {
  const kind = detectDeviceKind();
  const now = saveIntoSnapshot(null, kind, RESET_SPECS, collectCurrentValues(), 0);
  return !sameSnapshotPart(now, useResetSnapshots.getState().admin, kind);
}

/** 슈퍼 관리자 설정 따르기를 시작한다. 끊는 함수를 돌려준다 */
export function startSuperInitialFollow(email: string): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let saving = false;
  let again = false;

  const check = async () => {
    timer = undefined;
    if (stopped || !serverValuesReady()) return;
    if (saving) {
      again = true;
      return;
    }
    if (!differsFromInitial()) return;
    saving = true;
    try {
      await saveInitialSnapshot(email);
    } catch (e) {
      // 끊겼으면 다시 이어질 때(online), 아니면 다음에 바꿀 때 다시 해 본다
      console.warn('[settings] 슈퍼 관리자 설정을 새 사용자 처음 설정으로 올리지 못했습니다:', e);
    } finally {
      saving = false;
      if (again && !stopped) {
        again = false;
        schedule();
      }
    }
  };

  function schedule() {
    if (stopped) return;
    clearTimeout(timer);
    timer = setTimeout(() => void check(), FOLLOW_WAIT_MS);
  }

  const stops = [
    subscribeCurrentValues(schedule),
    useCommonLoaded.subscribe(schedule),
    useDeviceLoaded.subscribe(schedule),
    useResetSnapshots.subscribe((s, prev) => {
      if (s.adminLoaded !== prev.adminLoaded) schedule();
    }),
  ];
  window.addEventListener('online', schedule);
  stops.push(() => window.removeEventListener('online', schedule));
  schedule();

  return () => {
    stopped = true;
    clearTimeout(timer);
    stops.forEach((s) => s());
  };
}
