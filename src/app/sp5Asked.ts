// SP5 사용 신청을 기다리는 기기 (P89-8 - PLAN 5장 'P89 정한 것' ⓙ): 이 기기에서 신청한 계정을 기억해 SPL5 계정 칸에 '승인됐는지 확인'을 띄운다.
//   SP5 권한 화면(data/session 문지기)이 '기다림'을 보면 적고, 들어오면(승인)·거절·빠짐이면 지운다.
//   SPL5는 서버를 읽지 않는다(비용 0원·inspect-lite '밖으로 나간 요청 0') - 승인을 스스로 알 수 없어, 기다리는 동안 SP5로 가 보라는 표시만 한다.
//   같은 사이트라 SP5와 SPL5가 같은 localStorage를 본다(P84-1). 전체 초기화도 남긴다(data/deviceReset KEEP_KEYS).
import { useSyncExternalStore } from 'react';

export const SP5_ASKED_KEY = 'sp5-asked';

export interface Sp5Asked {
  email: string;
  /** 신청한 때 (밀리초) - 모르면 0 */
  at: number;
}

export function sp5Asked(): Sp5Asked | null {
  try {
    const raw = localStorage.getItem(SP5_ASKED_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<Sp5Asked>;
    if (typeof v?.email !== 'string' || !v.email.includes('@')) return null;
    return { email: v.email, at: typeof v.at === 'number' && v.at > 0 ? v.at : 0 };
  } catch {
    return null;
  }
}

export function rememberSp5Asked(email: string, at?: number) {
  if (!email.includes('@')) return;
  try {
    localStorage.setItem(SP5_ASKED_KEY, JSON.stringify({ email, at: at && at > 0 ? at : 0 }));
  } catch {
    /* 사생활 보호 창 - 표시만 못 한다 */
  }
}

export function forgetSp5Asked() {
  try {
    localStorage.removeItem(SP5_ASKED_KEY);
  } catch {
    /* 그대로 */
  }
}

/** 문지기가 본 상태대로 적거나 지운다 - 기다림 = 적기, 거절·빠짐 = 지우기(그 화면을 이미 봤다), 그 밖(모름)은 그대로 */
export function noteSp5Gate(email: string, status: string | undefined, at?: number) {
  if (status === 'requested') rememberSp5Asked(email, at);
  else if (status === 'denied' || status === 'revoked' || status === 'approved') forgetSp5Asked();
}

// 다른 탭(SP5 탭이 승인돼 지웠다)에서 바뀌면 SPL5 계정 칸도 따라 그린다
function subscribe(on: () => void) {
  const fn = (e: StorageEvent) => {
    if (e.key === SP5_ASKED_KEY || e.key === null) on();
  };
  window.addEventListener('storage', fn);
  return () => window.removeEventListener('storage', fn);
}
const snapshot = () => {
  try {
    return localStorage.getItem(SP5_ASKED_KEY) ?? '';
  } catch {
    return '';
  }
};

/** SPL5 계정 칸 - 기다리는 신청 (없으면 null) */
export function useSp5Asked(): Sp5Asked | null {
  const raw = useSyncExternalStore(subscribe, snapshot, () => '');
  return raw ? sp5Asked() : null;
}
