// SPL5(라이트) 이 기기 구글 계정 (P87 12-12 사용자 'SPL5에 로그아웃·계정 변경 단추를 SP5와 같이').
//   라이트는 서버 로그인이 없다 - 여기서 '계정'은 드라이브 백업·첨부·학생 사진·구글 캘린더에 쓰는 구글 계정이다(토큰 창 ./gis).
//   받은 토큰의 메일만 이 기기에 둔다: 다음 토큰 창이 계정 고르기를 건너뛰는 hint(P66-3) + 머리줄 계정 칸(app/LiteAccountMenu)에 보일 메일.
//   토큰은 탭마다(sessionStorage - ./token) - 다른 탭이 로그아웃·계정을 바꾸면 그 탭의 계정 칸이 이 기억의 바뀜(storage)으로 제 토큰도 잊는다.
//   SP5 앱 파일에는 실리지 않는다(./gis와 라이트 계정 칸만 부른다 - 둘 다 라이트일 때만 받는다).
import { useSyncExternalStore } from 'react';

/** 이 기기 구글 계정 메일 (P66-3 hint 자리 그대로 - 전에 로그인한 기기는 계정 칸에 곧바로 보인다) */
export const LITE_GOOGLE_EMAIL_KEY = 'sp5-lite-google-email';

const listeners = new Set<() => void>();

/** 이 기기 구글 계정 메일 ('' = 로그인하지 않았다·로그아웃했다) */
export function liteGoogleEmail(): string {
  try {
    return localStorage.getItem(LITE_GOOGLE_EMAIL_KEY) ?? '';
  } catch {
    return '';
  }
}

/** 메일을 적는다(받은 토큰의 계정) - 빈 값 = 지운다(로그아웃). 메일 꼴이 아니면 그대로 둔다 */
export function setLiteGoogleEmail(email: unknown) {
  if (email !== '' && (typeof email !== 'string' || !email.includes('@'))) return;
  if (email === liteGoogleEmail()) return;
  try {
    if (email) localStorage.setItem(LITE_GOOGLE_EMAIL_KEY, email);
    else localStorage.removeItem(LITE_GOOGLE_EMAIL_KEY);
  } catch {
    /* 시크릿 모드 등 - 다음 창에서 계정을 다시 고른다 */
  }
  for (const l of listeners) l();
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  // 다른 탭이 바꾼 것 (같은 탭이 적은 것은 storage가 오지 않는다 - 위 listeners)
  const onStorage = (e: StorageEvent) => {
    if (e.key === LITE_GOOGLE_EMAIL_KEY || e.key === null) cb();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener('storage', onStorage);
  };
}

/** 계정 칸이 보일 메일 (바뀌면 다시 그린다 - 다른 탭에서 바꾼 것도) */
export function useLiteGoogleEmail(): string {
  return useSyncExternalStore(subscribe, liteGoogleEmail, () => '');
}

/** 다른 탭이 이 기기 구글 계정을 바꾸거나 로그아웃하면 부른다 (그 탭의 계정 칸이 제 토큰을 잊는다) */
export function onOtherTabGoogleAccount(cb: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === LITE_GOOGLE_EMAIL_KEY || e.key === null) cb();
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}
