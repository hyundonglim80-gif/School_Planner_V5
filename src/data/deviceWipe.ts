// 이 기기 저장 비우기 한 곳 (P88-1 ■1) - 로그아웃(공용 PC)과 🧹 전체 초기화가 같은 차례로 지운다.
//   - 기기 저장소: 기기 사본 · 쓰던 글 보관 · 클립보드 목록 · 받은 구글 캘린더 일정 · 학생 사진. 막히거나 실패해도 다른 단계를 막지 않는다.
//   - 이 기기 칸 설정(localStorage): 전체 초기화만 - 로그인·SP5/SPL5 고르기·알림 기기·구글 연결처럼 계정과 기기를 잇는 값은 남긴다(KEEP_KEYS).
// SPL5(라이트)는 기기 사본이 본 저장소다 - 지우는 길은 전체 초기화 하나(eraseMirrorForReset - 사용자가 '초기화'를 쳐서 고른 때만).
import { showToastAfterReload } from '../app/toast';
import { wipeClipboard } from './clipboard';
import { wipeDrafts } from './drafts';
import { wipeGcalCache } from './gcalOverlayStore';
import { eraseMirrorForReset, wipeMirror } from './mirror/sync';
import { announceWiped } from './wipeMark';

/** 지우기 한 단계가 기다리는 만큼 - 넘으면 그 단계만 두고 넘어간다 */
const WIPE_LIMIT_MS = 5000;

/** 이 기기 저장소 하나를 지운다. 막히거나 실패해도 다른 단계를 막지 않는다 */
async function wipeStep(what: string, wipe: () => Promise<unknown>): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('시간 초과')), WIPE_LIMIT_MS);
  });
  await Promise.race([wipe(), limit])
    .catch((e: unknown) => console.warn(`[wipe] ${what}을(를) 지우지 못했습니다.`, e))
    .finally(() => clearTimeout(timer));
}

/**
 * 이 계정의 기기 저장소를 비운다. why = 'logout'(다음에 들어오면 서버에서 다시 받는다) · 'reset'(전체 초기화 - SPL5는 본 저장소까지).
 * uid가 없으면(로그인 전) 계정마다 두는 것은 건너뛰고 학생 사진만.
 */
export async function wipeDeviceStores(uid: string | undefined, why: 'logout' | 'reset'): Promise<void> {
  await Promise.all([
    ...(uid
      ? [
          wipeStep('기기 사본', () => (why === 'reset' ? eraseMirrorForReset(uid) : wipeMirror(uid))),
          wipeStep('쓰던 글 보관', () => wipeDrafts(uid)),
          wipeStep('클립보드 목록', () => wipeClipboard(uid)),
          // 겹쳐 본 구글 캘린더 일정 (P36-3 - 이 기기에만 받아 둔 것)
          wipeStep('받은 구글 캘린더 일정', () => wipeGcalCache(uid)),
        ]
      : []),
    // 학생 사진은 얼굴 사진이다. 사진을 쓰는 화면에서만 읽는 모듈이라 그때 불러온다
    wipeStep('학생 사진', () => import('./google/studentPhotos').then((m) => m.wipePhotoCache())),
  ]);
}

/**
 * 전체 초기화에서도 남기는 이 기기 값 - 앞이 같으면(그 뒤 '-'·':'로 이어지는 계정별 값도) 남긴다.
 * 고르기(SP5/SPL5) · SP5 승인 기억 · 알림 기기 · SPL5 구글 연결 · 설정 주인 · 전체 초기화 표시 · 앱 파일 다시 받기 표시.
 */
export const KEEP_KEYS: readonly string[] = [
  'sp5-app',
  'sp5-access',
  'sp5-push',
  'sp5-lite-google-email',
  'sp5-lite-handoff',
  'sp5-settings-owner',
  'sp5-wipe-seen',
  'sp5-chunk-reloaded',
];

/** 전체 초기화에서 남기는 localStorage 열쇠인가 - 앱 열쇠(sp5- · sp5_)가 아니면 건드리지 않는다 */
export function isKeptLocalKey(key: string): boolean {
  if (!/^sp5[-_]/.test(key)) return true;
  return KEEP_KEYS.some((k) => key === k || key.startsWith(`${k}-`) || key.startsWith(`${k}:`));
}

/**
 * 이 기기 칸 설정을 모두 지운다 (전체 초기화 - 다시 열면 처음 설정으로). 지운 열쇠 수를 돌려준다.
 * 곧바로 다시 연다 - 그 사이 화면이 값을 바꾸면 다시 적힐 수 있다.
 */
export function clearDeviceSettings(): number {
  try {
    const drop: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && !isKeptLocalKey(key)) drop.push(key);
    }
    for (const key of drop) localStorage.removeItem(key);
    return drop.length;
  } catch {
    return 0;
  }
}

/**
 * 이 기기를 비우고 다시 연다 - 다른 기기에서 전체 초기화를 했을 때(data/wipeMark). 사본은 다시 열면 서버(이제 빈 공간)에서 받고,
 * 설정은 서버에 문서가 없으면 처음 설정으로 시작한다. 같은 기기의 다른 탭에도 다시 열라고 알린다.
 */
export async function wipeThisDeviceAndReload(uid: string, message: string): Promise<void> {
  await wipeDeviceStores(uid, 'reset');
  clearDeviceSettings();
  announceWiped(uid);
  showToastAfterReload(message);
  location.reload();
}
