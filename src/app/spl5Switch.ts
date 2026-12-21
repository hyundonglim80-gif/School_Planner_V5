// SPL5 켜기·끄기 (P105 12-21 사용자 '슈퍼계정(admin.schoolplanner)에서 SPL5를 활성/비활성을 선택할 수 있게 환경설정에 넣어줘' - PLAN 5장 'P105 정한 것').
//   값 = 서버 설정 sharedConfig/appSwitches `spl5On`(누구나 읽기 · 슈퍼만 쓰기 - firestore.rules · 고르는 곳 = 환경설정 관리자 탭 settings/Spl5SwitchSection).
//   아직 고른 적이 없으면(문서가 없다) domain/appSwitches SPL5_DEFAULT.
//   앱을 열 때 한 번 읽는다(app/appRoute syncAppRoute - 로그인 전에도, 서버 SDK 없이 주소 하나로: SPL5가 서버에 묻는 것은 이것 하나) →
//   (문서 하나 GET이 아니라 batchGet - 고르기 전(문서 없음)에도 200 + missing으로 와서 콘솔에 404 빨간 줄이 남지 않는다. 자동 검사 inspect-a11y가 콘솔 오류를 센다)
//   이 기기에 적어 둔다(SPL5_KEY - index.html 머리 스크립트가 다음에 열 때 맨 위 주소를 고르며 본다). 끊겼거나 못 읽으면 적어 둔 값.
import { useSyncExternalStore } from 'react';
import { LITE, LITE_PAGES } from '../data/lite';
import { SPL5_DEFAULT } from '../domain/appSwitches';

/** 이 기기에 적어 둔 SPL5 켜짐 '1' | '0' - index.html 머리 스크립트와 같은 이름 (appRoute.test가 본다) */
export const SPL5_KEY = 'sp5-spl5';

/** 서버 설정 문서 (firestore.rules sharedConfig 'appSwitches') */
export const SWITCH_DOC_ID = 'appSwitches';

const DB = 'projects/schoolplannerv3/databases/(default)';
/** batchGet이 받는 문서 이름 */
const SWITCH_DOC_NAME = `${DB}/documents/sharedConfig/${SWITCH_DOC_ID}`;
// 점검(연습용 서버에 붙는 앱 파일 - vite.config __SWITCH_EMU__)은 연습용 서버를 읽는다.
//   운영 주소는 한 글자 그대로 둔다 - tools/lite-check ALLOWED_READ가 SPL5 앱 파일에서 이 글자만 허락한다(이어 붙이면 줄인 이름이 끼어 못 찾는다)
const SWITCH_URL = __SWITCH_EMU__
  ? 'http://127.0.0.1:8080/v1/projects/schoolplannerv3/databases/(default)/documents:batchGet'
  : 'https://firestore.googleapis.com/v1/projects/schoolplannerv3/databases/(default)/documents:batchGet';

/** 이 앱 파일이 서버 설정을 읽나 - SP5 · SP5 사이트 안 라이트 운영 앱 파일. 라이트 개발 서버(점검 '밖으로 나간 요청 0')·옛 깃허브 페이지 판(옮기기 안내만)은 읽지 않는다 */
export const READS_SWITCH: boolean = !LITE || (!LITE_PAGES && import.meta.env.PROD);

/** 이 기기에 적어 둔 값 - 적은 적이 없으면 null */
export function spl5Cached(): boolean | null {
  try {
    const v = localStorage.getItem(SPL5_KEY);
    return v === '1' ? true : v === '0' ? false : null;
  } catch {
    return null;
  }
}

let current: boolean = spl5Cached() ?? SPL5_DEFAULT;
const listeners = new Set<() => void>();

/** 지금 SPL5가 켜졌나 (서버에서 읽은 값 → 이 기기에 적어 둔 값 → 기본값) */
export function spl5On(): boolean {
  return current;
}

/** 이 기기 값 바꾸기 - 서버에서 읽은 값 · 슈퍼 관리자가 이 기기에서 고른 값 */
export function setSpl5Here(on: boolean) {
  try {
    localStorage.setItem(SPL5_KEY, on ? '1' : '0');
  } catch {
    /* 사생활 보호 창 - 다음에 열 때 다시 읽는다 */
  }
  if (current === on) return;
  current = on;
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** 화면용 - 서버에서 읽으면 따라 바뀐다 (로그인 화면 'SPL5로 쓰기' 등) */
export function useSpl5On(): boolean {
  return useSyncExternalStore(subscribe, spl5On, spl5On);
}

/** 서버 문서(Firestore REST 응답 글) → 켜짐 · 칸이 없거나 모양이 다르면 null(= 기본값) */
export function readSwitchDoc(body: unknown): boolean | null {
  const v = (body as { fields?: { spl5On?: { booleanValue?: unknown } } } | null)?.fields?.spl5On?.booleanValue;
  return typeof v === 'boolean' ? v : null;
}

/** batchGet 응답 글 → 켜짐 · 문서가 없으면(고르기 전) SPL5_DEFAULT · 모양이 다르면 null(이 기기 값 그대로) */
export function readSwitchReply(body: unknown): boolean | null {
  if (!Array.isArray(body)) return null;
  for (const item of body as { found?: unknown; missing?: unknown }[]) {
    if (item?.found) return readSwitchDoc(item.found) ?? SPL5_DEFAULT;
    if (item?.missing) return SPL5_DEFAULT;
  }
  return null;
}

let pending: Promise<boolean | null> | null = null;

/** 서버 설정을 읽어 이 기기에 적는다 (한 번 연 동안 한 번 - again이면 다시). 못 읽으면 null(이 기기 값 그대로) */
export function refreshSpl5(again = false): Promise<boolean | null> {
  if (!READS_SWITCH) return Promise.resolve(null);
  if (pending && !again) return pending;
  pending = (async () => {
    try {
      const res = await fetch(SWITCH_URL, {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documents: [SWITCH_DOC_NAME] }),
      });
      const on = res.ok ? readSwitchReply(await res.json()) : null;
      if (on === null) return null;
      setSpl5Here(on);
      return on;
    } catch {
      return null;
    }
  })();
  return pending;
}
