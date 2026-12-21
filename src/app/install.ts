// 앱으로 설치 (V4 Layout의 beforeinstallprompt·'sp-install-pwa'). 서비스 워커 등록도 여기서 한다.
//
// 크롬은 설치할 수 있는 페이지면 beforeinstallprompt를 한 번 보낸다. 그 이벤트를 붙잡아 두었다가 환경설정 '앱' 탭의
// '📱 앱으로 설치'를 누르면 설치 창을 띄운다. 이벤트는 화면이 그려지기 전에 올 수 있어 main.tsx에서 일찍 듣는다.
// 이미 설치했거나 사파리처럼 설치 창이 없는 브라우저면 손으로 하는 길을 알려 준다.
import { create } from 'zustand';
import { APP_NAME, LITE, LITE_PAGES } from '../data/lite';
import { syncAppRoute } from './appRoute';
import { showToast } from './toast';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface InstallState {
  /** 설치 창을 띄울 수 있다 (크롬이 beforeinstallprompt를 보냈다) */
  canPrompt: boolean;
  /** 설치한 앱으로 열려 있다 (주소창 없이) */
  standalone: boolean;
  /** 첫 화면 설치 안내 띠를 ✕로 닫았다 (이 기기 - P64) */
  hintOff: boolean;
  /** 이번에 연 동안 설치했다 (설치 창에서 허락·appinstalled - P89-5 시작 준비 카드의 ✓) */
  installed: boolean;
}

const HINT_OFF_KEY = 'sp5-install-hint-off';
const readHintOff = () => {
  try {
    return localStorage.getItem(HINT_OFF_KEY) === '1';
  } catch {
    return false;
  }
};

export const useInstall = create<InstallState>(() => ({ canPrompt: false, standalone: false, hintOff: readHintOff(), installed: false }));

/** 첫 화면 설치 안내 띠 닫기 - 이 기기에서 다시 뜨지 않는다(환경설정 '앱' 탭 단추는 그대로) */
export function hideInstallHint() {
  try {
    localStorage.setItem(HINT_OFF_KEY, '1');
  } catch {
    /* 저장이 막혀도 이번에는 닫는다 */
  }
  useInstall.setState({ hintOff: true });
}

// ── 어떤 길로 설치하나 (P64 - 주소로 처음 들어온 선생님이 크롬 메뉴를 찾지 않게) ──
/** 카카오톡·네이버·인스타그램·페이스북·라인·밴드 등 앱 안 브라우저 - 설치 창이 없고 구글 로그인도 막힌다 */
export function isInAppBrowser(ua: string) {
  return /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|\bLine\/|DaumApps|everytimeApp|BAND\//i.test(ua);
}
export function isKakaoTalk(ua: string) {
  return /KAKAOTALK/i.test(ua);
}
export function isIos(ua: string, touchPoints = 0) {
  // 아이패드 사파리는 맥처럼 자신을 알린다 - 손가락 화면이면 아이패드
  return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1);
}
export function isAndroid(ua: string) {
  return /Android/i.test(ua);
}

/** 'prompt' = 설치 창을 띄울 수 있다 · 'ios' = 공유 → 홈 화면에 추가 · 'inapp' = 크롬(사파리)으로 열어야 한다 · null = 안내 없음(이미 앱·설치했거나 설치를 지원하지 않음) */
export type InstallWay = 'prompt' | 'ios' | 'inapp' | null;
export function installWay(s: { canPrompt: boolean; standalone: boolean }, ua: string, touchPoints = 0): InstallWay {
  if (s.standalone) return null;
  if (isInAppBrowser(ua)) return 'inapp';
  if (s.canPrompt) return 'prompt';
  if (isIos(ua, touchPoints)) return 'ios';
  return null;
}

/** 앱 안 브라우저에서 지금 주소를 바깥 브라우저로 연다 - 카카오톡은 제 주소 꼴, 안드로이드는 크롬 intent. 길이 없으면 false */
export function openInBrowser(ua: string, href: string): boolean {
  if (isKakaoTalk(ua)) {
    window.location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(href);
    return true;
  }
  if (isAndroid(ua)) {
    const u = new URL(href);
    window.location.href = `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=com.android.chrome;end`;
    return true;
  }
  return false;
}

let deferred: InstallPromptEvent | null = null;

const isStandalone = () =>
  !!window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** 서비스 워커 자리 - 앱 자리(BASE_URL) 아래(옛 깃허브 페이지 판은 하위 경로 - P66-4).
 *  SP5 사이트 안 SPL5(P84 '/lite/')는 맨 위 '/sw.js' 하나를 SP5와 함께 쓴다: 설치 앱이 하나라 맨 위 주소(설치 앱 시작)도 끊긴 채 열려야 한다.
 *  개발 서버는 앱 자리 아래(라이트 개발 서버는 '/lite/' 밖을 내지 않는다) */
const SW_URL = LITE && !LITE_PAGES && import.meta.env.PROD ? '/sw.js' : `${import.meta.env.BASE_URL}sw.js`;
const PRECACHE = { type: 'sp5-precache', base: import.meta.env.BASE_URL };

/** 앱을 열 때 한 번 (main.tsx): 서비스 워커를 등록하고 설치 이벤트를 듣는다 */
export function startInstall() {
  void syncAppRoute();
  useInstall.setState({ standalone: isStandalone() });
  window.addEventListener('beforeinstallprompt', (e) => {
    // 크롬이 스스로 띄우는 작은 안내 대신 '앱으로 설치' 단추로
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    useInstall.setState({ canPrompt: true });
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    useInstall.setState({ canPrompt: false, installed: true });
    showToast(`📱 앱으로 설치했습니다. 홈 화면·바탕화면의 ${APP_NAME} 아이콘으로 열 수 있습니다.`);
  });
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register(SW_URL).catch((err: unknown) => console.warn('[sw] 서비스 워커 등록 실패:', err));
      // 앱이 다 뜬 뒤 이 판의 앱 파일을 미리 담아 둔다(오프라인으로 열기 - P8-3). 처음 여는 동안의 받기와 겹치지 않게 조금 뒤에.
      // 앱 자리를 함께 보낸다 - 맨 위 서비스 워커가 SP5 사이트 안 SPL5('/lite/')의 파일도 담는다(P84)
      void navigator.serviceWorker.ready.then((reg) => window.setTimeout(() => reg.active?.postMessage(PRECACHE), 3000));
    });
    // 담는 도중에 끊겼으면 이어진 뒤 마저 담는다(담은 것은 건너뛴다 - 10-29 휴대폰: 다 담기 전에 끊겨 새 메모 칸이 없었다)
    window.addEventListener('online', () => {
      void navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage(PRECACHE));
    });
  }
}

/** 환경설정 '📱 앱으로 설치' */
export async function installApp() {
  if (deferred) {
    const e = deferred;
    await e.prompt();
    const { outcome } = await e.userChoice;
    if (outcome === 'accepted') {
      deferred = null;
      useInstall.setState({ canPrompt: false, installed: true });
    }
    return;
  }
  showToast(
    useInstall.getState().standalone
      ? '📱 지금 설치한 앱으로 열려 있습니다.'
      : "📱 이미 이 기기에 설치되어 있거나, 이 브라우저는 바로 설치를 지원하지 않습니다. 아이폰·아이패드(사파리)는 아래 '공유' 단추 → '홈 화면에 추가'로 설치합니다.",
    8000,
  );
}
