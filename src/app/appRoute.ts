// 같은 주소에서 SP5/SPL5 고르기 (P84 12-11 사용자 'SP5와 SPL5의 접속 주소는 같지만 사용 허가를 얻었느냐에 따라' - PLAN 5장 'P84 정한 것').
// https://schoolplanner-v5.web.app 맨 위('/')를 열면 index.html 머리 스크립트가 이 기기 기억(APP_ROUTE_KEY)대로 고른다 - 'lite'면 SPL5('/lite/')로 곧바로 넘긴다.
//   - 기억이 없으면(이 판을 처음 여는 기기) SP5를 쓴 흔적으로 정해 적는다: 이 기기에서 승인된 계정이 들어온 적 있음('sp5-access:<uid>' = ok) → SP5 ·
//     막힌 적만 있음 → SPL5 · 그 밖의 sp5 머리 저장 값(P84 전에는 이 출처를 SP5만 썼다) → SP5 · 아무것도 없음(새 사용자) → SPL5.
//   - SP5에 들어오면(승인된 계정 - data/session admit) 'sp5' · SP5 로그인·권한 화면의 'SPL5로 쓰기'는 'lite'.
//   - '?sp5'로 열면 기억과 상관없이 SP5(로그인·권한 화면) - SPL5의 'SP5 로그인'. 권한이 있어 들어오면 그때부터 그 기기는 SP5.
// index.html 머리 스크립트와 키 이름·경로가 같아야 한다(appRoute.test가 본다). 운영 SP5 앱 파일에서만 고른다(vite.config routeMeta).
import { LITE, LITE_PAGES } from '../data/lite';
import { markLiteWelcomeDone } from './liteWelcome';

/** 이 기기가 맨 위 주소에서 여는 앱 - 'sp5' | 'lite' */
export const APP_ROUTE_KEY = 'sp5-app';
/** SP5 사이트 안 SPL5 자리 (vite.config LITE_BASE) */
export const LITE_PATH = '/lite/';
/** 기억과 상관없이 SP5 로그인·권한 화면으로 */
export const SP5_LOGIN_PATH = '/?sp5';
/** SP5 사이트 - 옛 깃허브 페이지 판(P66-4 주소)의 옮기기 안내가 연다 */
export const SP5_SITE = 'https://schoolplanner-v5.web.app/';

export type AppRoute = 'sp5' | 'lite';

export function rememberApp(app: AppRoute) {
  try {
    localStorage.setItem(APP_ROUTE_KEY, app);
  } catch {
    /* 사생활 보호 창 - 다음에도 맨 위 주소가 다시 고른다 */
  }
  writeRouteCache(app);
}

/** SP5 로그인·권한 화면의 'SPL5로 쓰기' - 이 기기는 이제 맨 위 주소에서 SPL5를 연다 (고른 것이라 SPL5 '어떻게 시작할까요?'는 묻지 않는다 - P89-1) */
export function openLite() {
  rememberApp('lite');
  markLiteWelcomeDone();
  window.location.assign(LITE_PATH);
}

/** SPL5의 'SP5 로그인' 주소 - 같은 사이트면 그 자리에서, 옛 깃허브 페이지 판이면 SP5 사이트(새 창) */
export const SP5_LOGIN_URL = LITE_PAGES ? `${SP5_SITE}?sp5` : SP5_LOGIN_PATH;

/** 이 앱 파일이 맨 위 주소 고르기를 쓰나 - 운영 SP5(index.html 머리 표시 - vite.config routeMeta) · SP5 사이트 안 SPL5(옛 깃허브 페이지 판 말고) */
const routeOn = (): boolean => {
  if (LITE) return !LITE_PAGES && import.meta.env.PROD;
  try {
    return !!document.querySelector('meta[name="sp5-route"]');
  } catch {
    return false;
  }
};

// 서비스 워커가 맨 위 문서를 열기 전에 보는 같은 기억 (public/sw.js ROUTE_CACHE·ROUTE_KEY - 'lite'면 '/lite/'로 곧바로, SP5 앱 파일을 받지 않게)
const ROUTE_CACHE = 'sp5-route';
const ROUTE_KEY = '/__sp5-app';

function writeRouteCache(app: AppRoute) {
  if (!routeOn() || typeof caches === 'undefined') return;
  void caches
    .open(ROUTE_CACHE)
    .then((c) => c.put(ROUTE_KEY, new Response(app)))
    .catch(() => {
      /* 다음에 열 때 머리 스크립트가 고른다 */
    });
}

/** 앱을 열 때 한 번 (install startInstall): 이 기기 기억을 서비스 워커 쪽에도 (머리 스크립트가 정한 것 - 그 스크립트는 넘기기 바빠 적지 않는다) */
export function syncAppRoute() {
  let app: string | null = null;
  try {
    app = localStorage.getItem(APP_ROUTE_KEY);
  } catch {
    return;
  }
  if (app === 'sp5' || app === 'lite') writeRouteCache(app);
}
