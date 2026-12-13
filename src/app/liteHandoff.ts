// SPL5 → SP5 넘기기 (P87 고침 3 - 12-13 사용자 '계정이 SP5 인증 계정이니 자동으로 SPL5에서 SP5로 변경되어야 하는데' - PLAN 5장 'P87 정한 것').
//   SPL5 계정 칸에서 구글 계정을 고르면 받은 토큰을 이 탭(sessionStorage)에 맡기고 SP5 로그인 주소('/?sp5')로 간다.
//   SP5(features/auth/liteHandoff)가 그 토큰으로 로그인 창 없이 들어가 본다 - SP5 승인 계정이면 그대로 SP5(그 계정 자료),
//   아니면 SPL5로 돌아와 백업 계정만 바뀐다(app/toast showToastAfterReload로 안내).
//   같은 사이트·같은 탭이라 sessionStorage가 이어진다 - 옛 깃허브 페이지 판(출처가 다르다)·개발 서버(SP5가 같은 자리에 없다)는 넘기지 않는다.
// SP5 첫 화면(main)은 hasLiteHandoff만 쓴다 - 나머지는 SPL5 계정 칸·SP5 넘기기 모듈이 나눠 받을 때 함께 온다.
import { LITE, LITE_PAGES } from '../data/lite';
import { SP5_LOGIN_PATH } from './appRoute';

export const HANDOFF_KEY = 'sp5-lite-handoff';
/** 맡긴 지 이만큼 지나면 쓰지 않는다 (뒤로 가기로 다시 열린 SP5가 옛 토큰으로 들어가지 않게) */
export const HANDOFF_TTL_MS = 2 * 60 * 1000;

export interface LiteHandoff {
  token: string;
  email: string;
  at: number;
}

/** 주소 옮기기 - 시험이 바꿔 끼운다(jsdom은 location을 바꿀 수 없다) */
export const pageNav = {
  assign: (url: string) => window.location.assign(url),
  replace: (url: string) => window.location.replace(url),
};

/** SPL5: 이 사이트의 SP5로 넘길 수 있나 (운영 SP5 사이트 안 SPL5만) */
export const canHandOff = (): boolean => LITE && !LITE_PAGES && import.meta.env.PROD;

/** SPL5: 고른 계정을 SP5로 넘긴다 - 맡기지 못하면(사생활 보호 창 등) false, 그대로 SPL5에 남는다 */
export function handOffToSp5(token: string, email: string): boolean {
  if (!token) return false;
  try {
    sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({ token, email, at: Date.now() } satisfies LiteHandoff));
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

/** SP5: 맡긴 것을 꺼낸다 - 한 번만(새로고침에 다시 넘기지 않는다) · 낡았거나 깨졌으면 null */
export function takeLiteHandoff(now = Date.now()): LiteHandoff | null {
  let raw: string | null = null;
  try {
    raw = sessionStorage.getItem(HANDOFF_KEY);
    sessionStorage.removeItem(HANDOFF_KEY);
  } catch {
    return null;
  }
  try {
    const h = JSON.parse(raw ?? '') as Partial<LiteHandoff>;
    if (typeof h.token !== 'string' || !h.token || typeof h.at !== 'number') return null;
    if (now - h.at > HANDOFF_TTL_MS || h.at - now > HANDOFF_TTL_MS) return null;
    return { token: h.token, email: typeof h.email === 'string' ? h.email : '', at: h.at };
  } catch {
    return null;
  }
}
