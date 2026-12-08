// SPL5(라이트) 구글 자체 로그인 (P66-3 ■4 - PLAN 5장 'P66-3 정한 것'): Google Identity Services 토큰 창.
//
// SP5는 Firebase 로그인 창이 구글 토큰을 함께 준다. 라이트는 서버 로그인이 없어 구글이 직접 주는 토큰 창(GIS token client)을 연다.
// data/google/token이 라이트일 때만 import()로 부른다(SP5 앱 파일에는 실리지 않는다).
//   - 구글 앱 번호는 SP5와 같다(Firebase가 만든 웹 앱 번호 - 공개되는 값, 로그인 주소에 늘 보인다).
//     드라이브 '앱이 만든 파일' 권한은 앱 번호마다라 같아야 SP5가 라이트가 올린 백업을 본다.
//     그 번호의 '승인된 자바스크립트 원본'에 라이트 주소가 있어야 창이 열린다(구글 클라우드 콘솔 - 개발자).
//   - 권한은 쓸 때 더한다: 드라이브(앱이 만든 파일)·메일 주소 먼저, 캘린더·시트는 그 기능을 처음 쓸 때
//     (include_granted_scopes - 받은 토큰이 전에 허락한 권한도 담는다). 캘린더·시트는 구글이 '민감'으로 보는 권한이라 처음부터 묻지 않는다.
//   - 메일 주소는 다음 창의 계정 고르기를 건너뛰려고만 이 기기에 둔다(hint).
//   - 로그인 도구(accounts.google.com/gsi/client)는 처음 구글 일을 할 때 받는다 - 라이트는 열 때 밖으로 나가지 않는다.

export const LITE_GOOGLE_CLIENT_ID = '906471951519-dbfvjplt9ule9gaau27mnqmkhqag3j4n.apps.googleusercontent.com';

/** 무엇에 쓰는 토큰인가 */
export type GoogleNeed = 'drive' | 'calendar' | 'sheets';

export const NEED_SCOPES: Readonly<Record<GoogleNeed, string>> = {
  drive: 'https://www.googleapis.com/auth/drive.file',
  calendar: 'https://www.googleapis.com/auth/calendar',
  sheets: 'https://www.googleapis.com/auth/spreadsheets',
};

/** 처음 창에서 늘 묻는 것 (민감하지 않은 권한만) */
const BASE_SCOPES = [NEED_SCOPES.drive, 'email'];

export const GIS_SRC = 'https://accounts.google.com/gsi/client';

/** 토큰 창의 실패 - token.ts가 앱의 구글 오류로 바꾼다 */
export type GisFail = 'load' | 'blocked' | 'closed' | 'denied' | 'scope' | 'unknown';
export class GisError extends Error {
  readonly fail: GisFail;
  constructor(fail: GisFail, detail?: string) {
    super(`[gis] ${fail}${detail ? `: ${detail}` : ''}`);
    this.name = 'GisError';
    this.fail = fail;
  }
}

/** 토큰이 그 일에 쓸 권한을 담았나 (권한 글은 빈칸으로 나뉜다) */
export const hasScope = (scope: string | undefined, need: GoogleNeed) => (scope ?? '').split(/\s+/).includes(NEED_SCOPES[need]);

// ── GIS 꾸러미 (구글이 주는 것 중 쓰는 만큼) ──
interface TokenResponse {
  access_token?: string;
  scope?: string;
  error?: string;
  error_description?: string;
}
interface TokenClient {
  requestAccessToken(opts?: { prompt?: string; hint?: string }): void;
}
interface Gis {
  accounts: {
    oauth2: {
      initTokenClient(cfg: {
        client_id: string;
        scope: string;
        include_granted_scopes?: boolean;
        hint?: string;
        callback: (r: TokenResponse) => void;
        error_callback?: (e: { type?: string; message?: string }) => void;
      }): TokenClient;
    };
  };
}
const gis = () => (globalThis as { google?: Partial<Gis> }).google;

let loading: Promise<void> | null = null;

/** 로그인 도구를 받는다 (한 번 - 실패하면 다음에 다시) */
export function loadGis(): Promise<void> {
  if (gis()?.accounts?.oauth2) return Promise.resolve();
  if (loading) return loading;
  loading = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = GIS_SRC;
    script.async = true;
    script.onload = () => (gis()?.accounts?.oauth2 ? resolve() : reject(new GisError('load', '꾸러미가 비었다')));
    script.onerror = () => reject(new GisError('load'));
    document.head.appendChild(script);
  }).catch((e: unknown) => {
    loading = null;
    throw e;
  });
  return loading;
}

const HINT_KEY = 'sp5-lite-google-email';

function storedHint(): string | undefined {
  try {
    return localStorage.getItem(HINT_KEY) || undefined;
  } catch {
    return undefined;
  }
}

/** 다음 창에서 이 계정을 먼저 (토큰 정보의 메일) */
export function rememberGoogleEmail(email: unknown) {
  if (typeof email !== 'string' || !email.includes('@')) return;
  try {
    localStorage.setItem(HINT_KEY, email);
  } catch {
    /* 시크릿 모드 등 - 다음 창에서 계정을 다시 고른다 */
  }
}

/**
 * 토큰 창을 연다 - ⚠️ 사용자가 방금 누른 때만(브라우저가 창을 막는다). 도구가 아직 없으면 받고 연다(크롬은 누른 뒤 몇 초까지 창을 연다).
 * 돌려준 토큰은 그 일의 권한을 담았다 - 사용자가 권한 칸을 빼면 GisError 'scope'.
 */
export async function requestGisToken(need: GoogleNeed): Promise<{ token: string; scope: string }> {
  await loadGis();
  const oauth2 = gis()!.accounts!.oauth2;
  return new Promise((resolve, reject) => {
    const scope = [...new Set([...BASE_SCOPES, NEED_SCOPES[need]])].join(' ');
    const hint = storedHint();
    const client = oauth2.initTokenClient({
      client_id: LITE_GOOGLE_CLIENT_ID,
      scope,
      include_granted_scopes: true,
      hint,
      callback: (r) => {
        if (r.error || !r.access_token) return reject(new GisError(r.error === 'access_denied' ? 'denied' : 'unknown', r.error_description || r.error));
        if (!hasScope(r.scope, need)) return reject(new GisError('scope', r.scope));
        resolve({ token: r.access_token, scope: r.scope ?? '' });
      },
      error_callback: (e) => {
        const type = e?.type ?? '';
        reject(new GisError(type === 'popup_failed_to_open' ? 'blocked' : type === 'popup_closed' ? 'closed' : 'unknown', e?.message || type));
      },
    });
    client.requestAccessToken({ prompt: '', hint });
  });
}
