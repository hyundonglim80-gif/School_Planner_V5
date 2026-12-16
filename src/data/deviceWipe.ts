// 이 기기 저장 비우기 한 곳 (P88-1 ■1) - 로그아웃(공용 PC)과 🧹 전체 초기화가 같은 차례로 지운다.
//   - 기기 저장소: 기기 사본 · 쓰던 글 보관 · 옛 클립보드 목록(P93-9에 걷은 것 - 남았으면) · 받은 구글 캘린더 일정 · 학생 사진. 막히거나 실패해도 다른 단계를 막지 않는다.
//   - 이 기기 칸 설정(localStorage)·다시 열기는 전체 초기화만 - data/deviceReset(나눠 받는다 - 첫 화면 JS).
// SPL5(라이트)는 기기 사본이 본 저장소다 - 지우는 길은 전체 초기화 하나(eraseMirrorForReset - 사용자가 '초기화'를 쳐서 고른 때만).
import { retireOldClipboard } from './clipboardRetire';
import { wipeDrafts } from './drafts';
import { wipeGcalCache } from './gcalOverlayStore';
import { eraseMirrorForReset, wipeMirror } from './mirror/sync';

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
          wipeStep('옛 클립보드 목록', () => retireOldClipboard(uid)),
          // 겹쳐 본 구글 캘린더 일정 (P36-3 - 이 기기에만 받아 둔 것)
          wipeStep('받은 구글 캘린더 일정', () => wipeGcalCache(uid)),
        ]
      : []),
    // 학생 사진은 얼굴 사진이다. 사진을 쓰는 화면에서만 읽는 모듈이라 그때 불러온다
    wipeStep('학생 사진', () => import('./google/studentPhotos').then((m) => m.wipePhotoCache())),
  ]);
}
