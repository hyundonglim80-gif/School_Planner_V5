// 🙋 SP5 사용 신청 관리자 알림 (P89-8 - PLAN 5장 'P89 정한 것' ⓘ) · ⛔ 승인 거둠 알림 (P90 - PLAN 5장 'P90 정한 것') - 셈만(순수 함수). 함수 v5Sp5RequestPush(index.js)가 쓴다. 시험 sp5Plan.test.js.
// 새 신청(sp5Access/{메일}이 '신청'이 된 때)마다 관리자(슈퍼 + admin/admins 목록) 기기에 한 번 - 글(이름·메일·남긴 말)은 싣지 않고 기다리는 수만.
// 승인된 사람을 빼면(승인 → 뺌·거절) 그 사람 기기에 한 번 - 글자는 종류만.
import { SUPER_ADMIN_EMAIL } from './accountPlan.js';

/** 이번 쓰기가 새 신청인가 - 없던 문서가 '신청'으로 생겼거나, 거절·빠진 뒤 다시 '신청'이 된 때만 (승인·거절·같은 신청 덮어쓰기는 아니다) */
export function isNewSp5Request(before, after) {
  if (!after || after.status !== 'requested') return false;
  return !before || before.status !== 'requested';
}

/** 신청 시각(밀리초) - 서버 시각(Timestamp)·숫자 모두. 같은 신청에 두 번 보내지 않는 표시의 열쇠 */
export function requestAtMs(at) {
  if (typeof at === 'number' && Number.isFinite(at)) return at;
  if (at && typeof at.toMillis === 'function') return at.toMillis();
  return 0;
}

/** 받는 관리자 메일 - 슈퍼 + 목록, 소문자·겹침 없이 · 신청한 사람 자신은 뺀다 */
export function sp5AdminRecipients(listed, requester) {
  const me = typeof requester === 'string' ? requester.trim().toLowerCase() : '';
  const all = [SUPER_ADMIN_EMAIL, ...(Array.isArray(listed) ? listed : [])]
    .filter((e) => typeof e === 'string')
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.includes('@') && e !== me);
  return [...new Set(all)];
}

/** FCM data (글자만) - sw.js 'sp5-request'가 '🙋 새 SP5 사용 신청 · 기다리는 n건'을 그린다 */
export function sp5RequestPushData(pending) {
  const n = Math.max(1, Math.floor(Number(pending) || 0));
  return { type: 'sp5-request', count: String(n) };
}

// ⛔ 승인 거둠 알림 (P90 - 12-15 사용자 '승인된 사용자를 승인 거절했을 때 사용자 화면에 알림') - 그 사람 기기에 한 번.

/** 이번 쓰기가 승인을 거둔 것인가 - '승인'이던 문서가 '뺌'(revoked)·'거절'(denied)이 된 때만 (문서를 지움 = 탈퇴는 아니다) */
export function isSp5Revoke(before, after) {
  if (!before || before.status !== 'approved' || !after) return false;
  return after.status === 'revoked' || after.status === 'denied';
}

/** FCM data (글자만) - sw.js 'sp5-revoked'가 '⛔ SP5 사용 승인이 거절되었습니다'를 그린다. 누가 뺐는지·메일은 싣지 않는다 */
export function sp5RevokedPushData() {
  return { type: 'sp5-revoked' };
}
