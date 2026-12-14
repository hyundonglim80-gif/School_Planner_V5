// 🚪 탈퇴 함수 부르기 (P88-2 - PLAN 5장 'P88 정한 것' ⓒ·ⓙ). 탈퇴 창(features/reset/leave)만 나눠 받는다 - SP5만.
//   함수 꾸러미(firebase/functions)를 더하지 않고 fetch + 로그인 표 - 함수(functions/index.js v5DeleteAccount, onCall)의 주고받는 꼴 그대로:
//   보냄 { data: {} } + Authorization: Bearer <ID 토큰> → 받음 { result } 또는 { error: { status, message, details: { reason } } }.
//   연습용 서버 빌드는 운영 함수에 닿지 않게 함수 에뮬레이터 주소로 보낸다(점검 tools/inspect-reset이 그 주소를 가로채 함수를 돌린다).
import { EmailAuthProvider, reauthenticateWithCredential, reauthenticateWithPopup } from 'firebase/auth';
import { EMULATOR_PASSWORD, USING_EMULATOR } from './emulator';
import { auth, googleProvider } from './firebase';

/** 함수 주소 - 함수 지역(functions/index.js REGION)·프로젝트와 같게. 운영 주소는 firebase.json connect-src에도 있다 */
export const DELETE_ACCOUNT_URL = USING_EMULATOR
  ? 'http://127.0.0.1:5001/schoolplannerv3/asia-northeast3/v5DeleteAccount'
  : 'https://asia-northeast3-schoolplannerv3.cloudfunctions.net/v5DeleteAccount';

export interface DeleteCounts {
  [key: string]: number | { deleted: number; failed: number };
}

/** 함수가 거절하거나 닿지 못함 - reason = 'recent-login'(다시 로그인) · 'super'(슈퍼 관리자) · 그 밖 */
export class DeleteAccountError extends Error {
  readonly status: string;
  readonly reason: string;
  constructor(status: string, message: string, reason = '') {
    super(message);
    this.status = status;
    this.reason = reason;
  }
}

/** 탈퇴 함수를 부른다 - 성공하면 서버의 내 자료와 로그인 계정이 지워진 뒤다. 실패하면 DeleteAccountError */
export async function callDeleteAccount(fetcher: typeof fetch = fetch): Promise<DeleteCounts> {
  const user = auth.currentUser;
  if (!user) throw new DeleteAccountError('UNAUTHENTICATED', '로그인한 뒤 다시 해 주세요.');
  // 새 표로 - 방금 다시 로그인했으면 그 로그인 시각이 담긴다(함수가 5분 안인지 본다)
  const token = await user.getIdToken(true);
  let res: Response;
  try {
    res = await fetcher(DELETE_ACCOUNT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ data: {} }),
    });
  } catch (e) {
    console.warn('[leave] 탈퇴 함수에 닿지 못했습니다.', e);
    throw new DeleteAccountError('UNAVAILABLE', '서버에 닿지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.');
  }
  const body = (await res.json().catch(() => null)) as { result?: { counts?: DeleteCounts }; error?: { status?: string; message?: string; details?: { reason?: string } } } | null;
  if (res.ok && body?.result) return body.result.counts ?? {};
  const err = body?.error;
  throw new DeleteAccountError(
    err?.status ?? `HTTP_${res.status}`,
    err?.message || '탈퇴하지 못했습니다. 지운 것은 그대로 지워졌고, 다시 하면 남은 것부터 지웁니다.',
    err?.details?.reason ?? '',
  );
}

/**
 * 다시 로그인 (탈퇴는 로그인한 지 5분 안만 - 함수가 거절하면 창의 단추가 부른다).
 * 구글 로그인 창은 방금 누른 때만 열린다 - 단추 누르기에서 곧바로 부른다(앞에 await를 두지 않는다 - CLAUDE.md 4장).
 * 창을 닫으면 false. 연습용 서버는 점검 계정 비밀번호로.
 */
export async function reauthenticateForLeave(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  try {
    if (USING_EMULATOR) {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email ?? '', EMULATOR_PASSWORD));
    } else {
      googleProvider.setCustomParameters({ prompt: 'select_account', login_hint: user.email ?? '' });
      await reauthenticateWithPopup(user, googleProvider);
    }
    return true;
  } catch (e) {
    const code = (e as { code?: string })?.code ?? '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return false;
    if (code === 'auth/user-mismatch') throw new DeleteAccountError('USER_MISMATCH', `다른 계정을 골랐습니다. ${user.email ?? '이 계정'}으로 다시 로그인해 주세요.`);
    throw new DeleteAccountError('REAUTH', `다시 로그인하지 못했습니다. (${code || '알 수 없는 오류'}) 팝업 차단을 풀고 다시 해 주세요.`);
  }
}
