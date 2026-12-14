// 🧹 전체 초기화 표시 (P88-1 ■2 - PLAN 5장 'P88 정한 것' ⓑ '다른 기기'). 첫 화면에 실리므로 듣기만 - 셈과 비우기는 나눠 받는다(data/deviceReset).
//   - 초기화한 기기는 서버를 다 지운 뒤 개인 공간 문서에 wipeId(새 id)를 적는다(data/wipe markWiped).
//   - 다른 기기는 내 공간 목록 구독(data/spaces watchMySpaces - 개인 공간 문서도 든다, 읽기가 늘지 않는다)에서 그 값을 보고,
//     이 기기가 마지막으로 본 값(sp5-wipe-seen-{uid})과 다르면 사본·쓰던 글·이 기기 칸 설정을 비우고 다시 연다(deviceReset wipeDecision).
//     하루 한 번 맞춰 보기(maybePrune)만 기다리면 지운 자료가 하루 남고, 그 사이 고치면 서버에 되살아난다.
//   - 같은 기기의 다른 탭·새 창은 localStorage를 함께 쓴다 - 비운 탭이 알리면(BroadcastChannel) 다시 열기만 한다.
import { LITE } from './lite';

export const wipeSeenKey = (uid: string) => `sp5-wipe-seen-${uid}`;
/** 같은 기기의 탭끼리 '비웠다' 알림 (data/deviceReset announceWiped) */
export const WIPE_CHANNEL = 'sp5-wipe';

const readLocal = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

/** 앱을 연 때(로그인하며 app/prefs claimLocalCopy가 주인을 적기 전)의 '이 기기 설정의 주인' - 이 기기에서 이 계정을 쓴 적이 있나 */
const ownerAtStart = readLocal('sp5-settings-owner');

let busy = false;

/** 개인 공간 문서의 표시를 받았을 때 (서버가 확인한 소식만 - data/spaces watchMySpaces). 본 것과 같으면 아무것도 받지 않는다 */
export function noteWipeMark(uid: string, mark: unknown): void {
  const m = typeof mark === 'string' && mark ? mark : null;
  const seen = readLocal(wipeSeenKey(uid));
  if (busy || seen === (m ?? '')) return;
  busy = true;
  import('./deviceReset')
    .then((w) => w.applyWipeMark(uid, m, seen, ownerAtStart === uid))
    .then(
      (wiping) => (busy = wiping),
      (e: unknown) => {
        busy = false;
        console.warn('[wipe] 전체 초기화 표시를 보지 못했습니다.', e);
      },
    );
}

/** 앱을 열 때 한 번 (main) - 같은 앱(SP5/SPL5)의 다른 탭이 비웠다고 알리면 다시 연다 */
export function listenWiped(reload: () => void = () => location.reload()): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  const ch = new BroadcastChannel(WIPE_CHANNEL);
  ch.onmessage = (e: MessageEvent) => {
    if ((e.data as { app?: unknown } | null)?.app === (LITE ? 'lite' : 'sp5')) reload();
  };
  return () => ch.close();
}
