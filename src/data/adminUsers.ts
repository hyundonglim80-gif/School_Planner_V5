// 👥 관리자 탭 '사용자' 함수 부르기 (P111). 관리자 탭(settings/UsersSection)만 받는다 - 첫 화면 JS에 들지 않는다.
//   함수 꾸러미(firebase/functions)를 더하지 않고 fetch + 로그인 표 - 함수(functions/index.js v5AdminUsers, onCall)의 주고받는 꼴 그대로(data/deleteAccount와 같은 길):
//   보냄 { data } + Authorization: Bearer <ID 토큰> → 받음 { result } 또는 { error: { status, message, details: { reason } } }.
//   연습용 서버 빌드는 운영 함수에 닿지 않게 함수 에뮬레이터 주소로 보낸다(점검 tools/inspect-admin-users가 그 주소를 가로채 함수를 돌린다).
import { readAdminUsers, type AdminUserRow } from '../domain/adminUsers';
import { USING_EMULATOR } from './emulator';
import { auth } from './firebase';

/** 함수 주소 - 함수 지역(functions/index.js REGION)·프로젝트와 같게. 운영 주소는 firebase.json connect-src에도 있다 */
export const ADMIN_USERS_URL = USING_EMULATOR
  ? 'http://127.0.0.1:5001/schoolplannerv3/asia-northeast3/v5AdminUsers'
  : 'https://asia-northeast3-schoolplannerv3.cloudfunctions.net/v5AdminUsers';

/** 함수가 거절하거나 닿지 못함 - reason = 'not-admin' · 'self' · 'super' · 'admin' · 'not-found' · 그 밖 */
export class AdminUsersError extends Error {
  readonly status: string;
  readonly reason: string;
  constructor(status: string, message: string, reason = '') {
    super(message);
    this.status = status;
    this.reason = reason;
  }
}

async function callAdminUsers(data: Record<string, unknown>, fetcher: typeof fetch): Promise<unknown> {
  const user = auth.currentUser;
  if (!user) throw new AdminUsersError('UNAUTHENTICATED', '로그인한 뒤 다시 해 주세요.');
  const token = await user.getIdToken();
  let res: Response;
  try {
    res = await fetcher(ADMIN_USERS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ data }),
    });
  } catch (e) {
    console.warn('[admin-users] 사용자 함수에 닿지 못했습니다.', e);
    throw new AdminUsersError('UNAVAILABLE', '서버에 닿지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.');
  }
  const body = (await res.json().catch(() => null)) as { result?: unknown; error?: { status?: string; message?: string; details?: { reason?: string } } } | null;
  if (res.ok && body && 'result' in body) return body.result;
  const err = body?.error;
  throw new AdminUsersError(err?.status ?? `HTTP_${res.status}`, err?.message || `서버가 받지 않았습니다 (HTTP ${res.status}).`, err?.details?.reason ?? '');
}

/** 로그인 계정 목록 (최근 접속 차례) · truncated = 너무 많아 앞의 일부만 */
export async function loadAdminUsers(fetcher: typeof fetch = fetch): Promise<{ users: AdminUserRow[]; truncated: boolean }> {
  const result = await callAdminUsers({ action: 'list' }, fetcher);
  return { users: readAdminUsers(result), truncated: !!(result as { truncated?: unknown } | null)?.truncated };
}

/** 차단(block = true) · 풀기 */
export async function setUserBlocked(uid: string, block: boolean, fetcher: typeof fetch = fetch): Promise<void> {
  await callAdminUsers({ action: 'block', uid, block }, fetcher);
}
