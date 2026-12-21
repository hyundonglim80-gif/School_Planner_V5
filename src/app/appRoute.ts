// 같은 주소에서 SP5/SPL5 고르기 (P84 12-11 사용자 'SP5와 SPL5의 접속 주소는 같지만 사용 허가를 얻었느냐에 따라' - PLAN 5장 'P84 정한 것').
// https://schoolplanner-v5.web.app 맨 위('/')를 열면 index.html 머리 스크립트가 이 기기 기억(APP_ROUTE_KEY)대로 고른다 -
//   SPL5가 켜져 있고(이 기기에 적어 둔 값 app/spl5Switch SPL5_KEY = '1' - P104 슈퍼 관리자가 환경설정에서 켜고 끈다) 기억이 'lite'면 SPL5('/lite/')로 곧바로 넘긴다.
//   - 기억이 없으면(처음 오는 기기) SP5 - 로그인 화면의 '로그인 없이 SPL5로 쓰기'(SPL5가 켜진 동안만)를 누르면 'lite'.
//     '/lite/'를 곧바로 연 처음 기기(즐겨찾기·설치 앱)도 SPL5가 켜진 동안은 'lite'(applySpl5).
//     (P84의 '처음 오는 기기 = SPL5' 짐작은 P104에 걷었다 - 승인 없이 누구나 SP5를 쓰고, SPL5가 켜졌는지 처음 오는 기기는 모른다)
//   - SP5에 들어오면(data/session admit) 'sp5' · SP5 로그인·권한 화면의 'SPL5로 쓰기'는 'lite'.
//   - '?sp5'로 열면 기억과 상관없이 SP5(로그인·권한 화면) - SPL5의 'SP5 로그인'. 들어오면 그때부터 그 기기는 SP5.
// index.html 머리 스크립트와 키 이름·경로가 같아야 한다(appRoute.test가 본다). 운영 SP5 앱 파일에서만 고른다(vite.config routeMeta).
// SPL5가 꺼진 동안은 맨 위 주소가 늘 SP5: 앱이 열 때 서버 설정을 읽어(syncAppRoute) 꺼졌으면 SP5는 'lite' 기억을 'sp5'로 바꾸고
//   (서비스 워커 기억도 - 끊긴 채 열어도 '/lite/'로 넘기지 않게), '/lite/'를 연 라이트 앱 파일은 같은 일을 한 뒤 SP5로 넘긴다(leaveClosedLite).
import { LITE, LITE_PAGES } from '../data/lite';
import { markLiteWelcomeDone } from './liteWelcome';
import { refreshSpl5, spl5Cached, spl5On } from './spl5Switch';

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

/** SP5 사이트 안 라이트 운영 앱 파일인가 - SPL5가 꺼지면 SP5로 넘긴다. 개발 서버·점검(5176)·옛 깃허브 페이지 판은 늘 그대로 SPL5 */
export const LITE_ON_SITE: boolean = LITE && !LITE_PAGES && import.meta.env.PROD;

/** 열자마자(그리기 전에) SP5로 넘길까 (main) - 이 기기에 '꺼짐'이 적혀 있을 때만. 적힌 것이 없거나 '켜짐'이면 그리고, 서버 값을 읽어 꺼졌으면 그때 넘긴다(syncAppRoute) */
export function liteClosedHere(): boolean {
  return LITE_ON_SITE && spl5Cached() === false;
}

/** SPL5가 꺼진 동안: 이 기기 기억·서비스 워커 기억이 'lite'면 'sp5'로 (다 적은 뒤 끝난다 - 그다음에 맨 위로 넘겨야 서비스 워커가 '/lite/'로 되돌리지 않는다) */
export async function leaveLiteRoute(): Promise<void> {
  try {
    if (localStorage.getItem(APP_ROUTE_KEY) === 'lite') localStorage.setItem(APP_ROUTE_KEY, 'sp5');
  } catch {
    /* 사생활 보호 창 - 고르기 표시가 없어 맨 위는 어차피 SP5 */
  }
  try {
    // 그 캐시가 없는 기기(SPL5를 쓴 적 없음)에는 만들지 않는다
    if (typeof caches === 'undefined' || !(await caches.has(ROUTE_CACHE))) return;
    const c = await caches.open(ROUTE_CACHE);
    const hit = await c.match(ROUTE_KEY);
    if (hit && (await hit.text()) === 'lite') await c.put(ROUTE_KEY, new Response('sp5'));
  } catch {
    /* 다음에 열 때 다시 */
  }
}

let leaving = false;
/** '/lite/'를 연 라이트 앱 파일(LITE_ON_SITE)인데 SPL5가 꺼졌다 - 기억을 바꾸고 맨 위 SP5로 (주소 뒤 ?·# 그대로 · 한 번만). 이 기기의 SPL5 자료는 그대로 - SP5가 옮길지 묻는다(P89-2) */
export async function leaveClosedLite(): Promise<void> {
  if (leaving) return;
  leaving = true;
  await leaveLiteRoute();
  window.location.replace('/' + window.location.search + window.location.hash);
}

/** 앱을 열 때 한 번 (install startInstall): SPL5 켜기·끄기 서버 설정을 읽어(app/spl5Switch - 못 읽으면 이 기기에 적어 둔 값) applySpl5 */
export function syncAppRoute(): Promise<void> {
  return refreshSpl5().then((fresh) => applySpl5(fresh ?? spl5On()));
}

/** 켜졌으면 이 기기 기억을 서비스 워커 쪽에도 (머리 스크립트가 정한 것 - 그 스크립트는 넘기기 바빠 적지 않는다) · 꺼졌으면 'lite' 기억을 걷고, '/lite/'를 연 라이트 앱 파일은 SP5로 */
export async function applySpl5(on: boolean): Promise<void> {
  if (!on) {
    if (LITE_ON_SITE) await leaveClosedLite();
    else await leaveLiteRoute();
    return;
  }
  let app: string | null = null;
  try {
    app = localStorage.getItem(APP_ROUTE_KEY);
  } catch {
    return;
  }
  // '/lite/'를 곧바로 연 처음 기기(즐겨찾기·설치 앱) = 이제 SPL5 기기 - 맨 위 주소도 SPL5로. SP5로 들어온 기기('sp5')는 그대로
  if (LITE_ON_SITE && app === null) rememberApp('lite');
  else if (app === 'sp5' || app === 'lite') writeRouteCache(app);
}
