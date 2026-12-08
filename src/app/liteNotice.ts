// SPL5(라이트) 첫 화면 '자료 백업' 안내 창의 '다시 보지 않기' (P68 - PLAN 6장 'P68'): 이 기기에만(localStorage).
// 껍데기 문(LiteRunners)이 창을 받기 전에 먼저 본다 - 다시 보지 않기를 골랐으면 창 파일도 받지 않는다.
const OFF_KEY = 'sp5-lite-notice-off';

/** 이 기기에서 '다시 보지 않기'를 골랐나 */
export function liteNoticeOff(): boolean {
  try {
    return localStorage.getItem(OFF_KEY) === '1';
  } catch {
    return false;
  }
}

/** '다시 보지 않기' - 이 기기에서 더는 뜨지 않는다 */
export function hideLiteNotice() {
  try {
    localStorage.setItem(OFF_KEY, '1');
  } catch {
    /* 저장이 막혀도 이번에는 닫는다 - 다음에 또 뜬다 */
  }
}
