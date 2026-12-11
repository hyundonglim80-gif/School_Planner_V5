// 슈퍼 관리자 (P84-2 - 12-11 사용자 '슈퍼 관리자를 admin.schoolplanner@gmail.com 계정 하나로만 하고, 슈퍼 관리자가 관리자를 추가 또는 삭제 할 수 있게').
//   늘 관리자이고 SP5를 쓴다(승인 문서 없이). 관리자 목록(admin/admins)을 더하고 빼는 것은 이 계정만 - 다른 관리자는 목록을 보기만.
//   옛 '기본 관리자(개발자) 셋'(P33-1 - domain/developers)을 바꿨다: 그 셋은 슈퍼가 목록에 더한 일반 관리자가 된다.
// 화면에 보이냐 마느냐일 뿐 보안 경계가 아니다 - 막는 것은 규칙(firestore.rules `isSuper()`)이다. 두 메일을 늘 같게 둔다(시험이 지킨다).
export const SUPER_ADMIN_EMAIL = 'admin.schoolplanner@gmail.com';

export function isSuperAdmin(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}
