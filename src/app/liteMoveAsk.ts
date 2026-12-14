// SP5 '이 기기의 SPL5 자료를 옮길까요?' 기억 (P89-2 - PLAN 5장 'P89 정한 것' ⓒ): 그 계정·그 기기에 한 번만 묻는다.
//   'done' = 옮겼다 · 'no' = 옮기지 않기 - 둘 다 다시 묻지 않는다(백업 창 '이 기기의 SPL5 자료'에서 언제든 옮긴다). '나중에'는 적지 않는다 = 다음에 열 때 또.
//   껍데기 몫 ServerRunners가 첫 화면에서 보므로 작게 둔다 - 읽기·옮기기는 나눠 받는 features/backup/liteMove.
//   전체 초기화도 남긴다(data/deviceReset KEEP_KEYS - 계정과 기기를 잇는 값).
export const LITE_MOVE_KEY = 'sp5-lite-move';
const keyOf = (uid: string) => `${LITE_MOVE_KEY}:${uid}`;

export function liteMoveDecided(uid: string): boolean {
  try {
    return !!localStorage.getItem(keyOf(uid));
  } catch {
    return true;
  }
}

export function rememberLiteMove(uid: string, how: 'done' | 'no') {
  try {
    localStorage.setItem(keyOf(uid), how);
  } catch {
    /* 사생활 보호 창 - 다음에 열 때 또 묻는다 */
  }
}
