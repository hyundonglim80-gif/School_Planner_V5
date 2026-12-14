import { describe, it, expect } from 'vitest';
import { isSuperAdmin, SUPER_ADMIN_EMAIL } from './superAdmin';
import rules from '../../firestore.rules?raw';
import accountPlan from '../../functions/accountPlan.js?raw';

describe('슈퍼 관리자 (P84-2)', () => {
  it('그 메일 하나 - 대소문자·앞뒤 띄어쓰기는 보지 않는다', () => {
    expect(isSuperAdmin(SUPER_ADMIN_EMAIL)).toBe(true);
    expect(isSuperAdmin(' Admin.SchoolPlanner@Gmail.com ')).toBe(true);
  });

  it('그 밖·빈 값은 아니다', () => {
    expect(isSuperAdmin('teacher@example.com')).toBe(false);
    expect(isSuperAdmin(`${SUPER_ADMIN_EMAIL}.evil.com`)).toBe(false);
    expect(isSuperAdmin(`x${SUPER_ADMIN_EMAIL}`)).toBe(false);
    expect(isSuperAdmin('')).toBe(false);
    expect(isSuperAdmin(null)).toBe(false);
    expect(isSuperAdmin(undefined)).toBe(false);
  });

  it('규칙(firestore.rules isSuper)과 같은 메일 하나', () => {
    const block = rules.match(/function isSuper\(\) \{[\s\S]*?\n {4}\}/)![0];
    const inRules = [...block.matchAll(/'([^']+@[^']+)'/g)].map((m) => m[1]);
    expect(inRules).toEqual([SUPER_ADMIN_EMAIL]);
  });

  it('탈퇴 함수(functions/accountPlan.js - 슈퍼는 탈퇴를 막는다)와 같은 메일 (P88-2)', () => {
    expect(accountPlan).toContain(`export const SUPER_ADMIN_EMAIL = '${SUPER_ADMIN_EMAIL}';`);
  });

  it('규칙에 옛 개발자 셋(isDeveloper)이 남지 않았다', () => {
    expect(rules).not.toMatch(/isDeveloper/);
  });
});
