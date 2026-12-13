// SPL5 → SP5 넘기기 (P87 고침 3 - 12-13 사용자 '계정이 SP5 인증 계정이니 자동으로 SPL5에서 SP5로 변경되어야 하는데' - PLAN 5장 'P87 정한 것').
//   SPL5 계정 칸에서 구글 계정을 고르면 받은 토큰을 이 탭(sessionStorage)에 맡기고 SP5 로그인 주소('/?sp5')로 간다.
//   SP5(features/auth/liteHandoff)가 그 토큰으로 로그인 창 없이 들어가 본다 - SP5 승인 계정이면 그대로 SP5(그 계정 자료),
//   아니면 SPL5로 돌아와 백업 계정만 바뀐다(app/toast showToastAfterReload로 안내).
//   같은 사이트·같은 탭이라 sessionStorage가 이어진다 - 옛 깃허브 페이지 판(출처가 다르다)·개발 서버(SP5가 같은 자리에 없다)는 넘기지 않는다.
// SP5 첫 화면(main)은 hasLiteHandoff만 쓴다 - 꺼내기·돌려보내기는 SP5 넘기기 모듈(features/auth/liteHandoff)에 둔다:
//   SP5 나눠 받는 조각이 이 파일에서 무엇이든 가져가면 이 파일 전체가 첫 화면 조각에 실린다(첫 화면 JS 382KB 한도 - 12-13 +0.3KB로 넘음).
import { LITE, LITE_PAGES } from '../data/lite';
import { SP5_LOGIN_PATH } from './appRoute';

export const HANDOFF_KEY = 'sp5-lite-handoff';

/** 주소 옮기기 - 시험이 바꿔 끼운다(jsdom은 location을 바꿀 수 없다) */
export const pageNav = { assign: (url: string) => window.location.assign(url) };

/** SPL5: 이 사이트의 SP5로 넘길 수 있나 (운영 SP5 사이트 안 SPL5만) */
export const canHandOff = (): boolean => LITE && !LITE_PAGES && import.meta.env.PROD;

/** SPL5: 고른 계정을 SP5로 넘긴다 - 맡기지 못하면(사생활 보호 창 등) false, 그대로 SPL5에 남는다 */
export function handOffToSp5(token: string, email: string): boolean {
  if (!token) return false;
  try {
    sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({ token, email, at: Date.now() }));
  } catch {
    return false;
  }
  pageNav.assign(SP5_LOGIN_PATH);
  return true;
}

/** SP5 처음(main): 맡긴 것이 있나 (꺼내지 않는다) */
export function hasLiteHandoff(): boolean {
  try {
    return !!sessionStorage.getItem(HANDOFF_KEY);
  } catch {
    return false;
  }
}
