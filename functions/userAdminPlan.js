// 👥 관리자 탭 '사용자' (P111 - 12-22 사용자 '관리자 계정에서 사용자 계정을 살펴 볼 수 있을까? id, 최근 접속 등의 정보와 차단 버튼이 있으면 좋겠어')
//   - 셈만(순수 함수). 함수 v5AdminUsers(index.js)가 쓴다. 시험 userAdminPlan.test.js.
// 누가 부를 수 있나: 관리자(슈퍼 + admin/admins 목록, 메일 확인된 계정 - firestore.rules isAdmin과 같게).
// 차단 = 로그인 계정 끄기(Firebase Auth disabled) + 그 계정의 로그인 유지 표 거두기 - 다시 로그인하지 못하고,
//   열려 있던 기기는 지금 쓰는 표가 끝나면(한 시간 안) 끊긴다. 서버 자료는 지우지 않는다(풀면 그대로 쓴다).
// 막는 것: 나 자신 · 슈퍼 관리자 · 다른 관리자는 슈퍼만.
import { SUPER_ADMIN_EMAIL } from './accountPlan.js';

/** 한 번에 돌려주는 사람 수의 끝 - 로그인 계정 목록을 이만큼까지 읽는다(1000명씩) */
export const MAX_USERS = 5000;

const lower = (v) => (typeof v === 'string' ? v.trim().toLowerCase() : '');

/** 더한 관리자 목록(admin/admins emails) → 소문자 메일 */
export function listedAdmins(data) {
  const list = data && Array.isArray(data.emails) ? data.emails : [];
  return [...new Set(list.map(lower).filter((e) => e.includes('@')))];
}

/** 부른 사람이 관리자인가 - 메일 확인된 계정만 */
export function isAdminToken(token, listed) {
  if (!token || token.email_verified !== true) return false;
  const email = lower(token.email);
  if (!email) return false;
  return email === SUPER_ADMIN_EMAIL || listed.includes(email);
}

/**
 * 차단·풀기를 막는 까닭 (없으면 null). 풀기도 같은 것을 본다(막을 수 없는 계정은 풀 일도 없다).
 *   self = 나 자신 · super = 슈퍼 관리자 · admin = 다른 관리자는 슈퍼만
 */
export function blockProblem({ callerUid, callerEmail, targetUid, targetEmail, listed }) {
  if (targetUid === callerUid) return 'self';
  const target = lower(targetEmail);
  if (target === SUPER_ADMIN_EMAIL) return 'super';
  if (target && listed.includes(target) && lower(callerEmail) !== SUPER_ADMIN_EMAIL) return 'admin';
  return null;
}

export const BLOCK_PROBLEM_TEXT = {
  self: '나 자신은 막을 수 없습니다.',
  super: '슈퍼 관리자는 막을 수 없습니다.',
  admin: '다른 관리자는 슈퍼 관리자만 막을 수 있습니다.',
};

/** 계정의 자리 - 'super' 슈퍼 관리자 · 'admin' 더한 관리자 · '' 보통 (화면이 차단 단추를 보일지 고른다 - 막는 것은 blockProblem) */
export function roleOf(email, listed) {
  const e = lower(email);
  if (e === SUPER_ADMIN_EMAIL) return 'super';
  return e && listed.includes(e) ? 'admin' : '';
}

/** 'Tue, 22 Dec 2026 10:00:00 GMT' 꼴 → 밀리초 (없거나 틀리면 0) */
export function timeMs(v) {
  if (typeof v !== 'string' || !v) return 0;
  const ms = Date.parse(v);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * 로그인 계정(UserRecord) → 화면 한 줄. 이름·메일·때·로그인 방법만 - 전화번호·사진·토큰 등은 싣지 않는다.
 *   lastActive = 앱이 로그인 표를 마지막으로 새로 받은 때(앱을 쓰는 동안 한 시간마다) - 없으면 마지막 로그인
 */
export function userRow(user, { v5 = false, block = null, role = '' } = {}) {
  const meta = user.metadata ?? {};
  const lastSignIn = timeMs(meta.lastSignInTime);
  const lastActive = Math.max(timeMs(meta.lastRefreshTime), lastSignIn);
  const row = {
    uid: String(user.uid),
    email: lower(user.email),
    name: typeof user.displayName === 'string' ? user.displayName.slice(0, 100) : '',
    created: timeMs(meta.creationTime),
    lastSignIn,
    lastActive,
    disabled: user.disabled === true,
    providers: [...new Set((user.providerData ?? []).map((p) => String(p?.providerId ?? '')).filter(Boolean))],
    v5,
    role,
  };
  if (block && typeof block === 'object') {
    row.blockedBy = lower(block.by);
    row.blockedAt = typeof block.at?.toMillis === 'function' ? block.at.toMillis() : typeof block.at === 'number' ? block.at : 0;
  }
  return row;
}

/** 최근 접속 차례(늦은 것 먼저) - 같으면 메일 차례 */
export function sortUserRows(rows) {
  return [...rows].sort((a, b) => b.lastActive - a.lastActive || a.email.localeCompare(b.email) || a.uid.localeCompare(b.uid));
}

/** 앱이 보낸 요청 → { action, uid, block } (틀리면 null) */
export function readUsersRequest(data) {
  const d = data && typeof data === 'object' ? data : {};
  if (d.action === 'list' || d.action === undefined) return { action: 'list' };
  if (d.action === 'block' && typeof d.uid === 'string' && d.uid && d.uid.length <= 128 && typeof d.block === 'boolean') {
    return { action: 'block', uid: d.uid, block: d.block };
  }
  return null;
}
