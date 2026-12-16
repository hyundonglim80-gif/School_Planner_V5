// 📋 클립보드 탭을 걷은 뒤 이 기기에 남은 것 지우기 (P93-9 12-16 사용자 결정 카드 '클립보드 걷기 + 둘 고급으로').
//   옛 클립보드는 복사한 글·캡처 그림을 이 기기 IndexedDB(`sp5-clipboard-{uid}`)에만 두었다 - 계정에는 없다.
//   비밀번호·캡처가 지나간 목록이라 보이지 않게 된 뒤에도 남겨 두지 않는다: 로그인할 때·기기 지우기 때 그 저장소와 기억 둘을 지운다.
import { deleteDB } from 'idb';

export const oldClipboardDbName = (uid: string) => `sp5-clipboard-${uid}`;
/** 옛 클립보드가 이 기기에 적던 기억 (탭이 서 있었나 · 시스템 클립보드에서 마지막으로 본 것) */
export const OLD_CLIPBOARD_KEYS = ['sp5-clipboard-open', 'sp5-clipboard-last-seen'] as const;

/** 옛 복사 목록·휴지통을 지운다. 실패하거나 다른 탭이 쥐고 있어도 앱을 막지 않는다(그 탭이 닫히면 지워진다). */
export async function retireOldClipboard(uid: string): Promise<void> {
  for (const k of OLD_CLIPBOARD_KEYS) {
    try {
      localStorage.removeItem(k);
    } catch {
      /* 저장소를 못 쓰는 브라우저 - 지울 것도 없다 */
    }
  }
  if (typeof indexedDB === 'undefined') return;
  try {
    await deleteDB(oldClipboardDbName(uid));
  } catch (e) {
    console.warn('[clipboard] 옛 클립보드 목록을 지우지 못했습니다', e);
  }
}
