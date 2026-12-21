import { describe, it, expect } from 'vitest';
import {
  addAdminEmail,
  isAdminEmail,
  isSuperAdmin,
  MAX_EXTRA_ADMINS,
  normalizeAdminEmail,
  readAdminEmails,
  removeAdminEmail,
  SUPER_ADMIN_EMAIL,
} from './admins';
import rules from '../../firestore.rules?raw';

describe('관리자 계정 (P33-1 · P84-2)', () => {
  it('늘 관리자 = 슈퍼 하나', () => {
    expect(isSuperAdmin(SUPER_ADMIN_EMAIL)).toBe(true);
    expect(isSuperAdmin('teacher@example.com')).toBe(false);
  });

  it('메일 다듬기 - 띄어쓰기·대문자, 모양이 아니면 null', () => {
    expect(normalizeAdminEmail('  New.Admin@Example.COM ')).toBe('new.admin@example.com');
    expect(normalizeAdminEmail('no-at-sign')).toBeNull();
    expect(normalizeAdminEmail('a b@example.com')).toBeNull();
    expect(normalizeAdminEmail('a@b')).toBeNull();
    expect(normalizeAdminEmail(3)).toBeNull();
  });

  it('서버 문서 읽기 - 틀린 것·같은 것·슈퍼는 뺀다', () => {
    expect(readAdminEmails({ emails: ['A@x.com', 'a@x.com', 'bad', 7, SUPER_ADMIN_EMAIL, 'b@y.org'] })).toEqual(['a@x.com', 'b@y.org']);
    expect(readAdminEmails(null)).toEqual([]);
    expect(readAdminEmails({ emails: 'a@x.com' })).toEqual([]);
  });

  it('관리자인가 - 슈퍼 또는 목록', () => {
    expect(isAdminEmail(SUPER_ADMIN_EMAIL.toUpperCase(), [])).toBe(true);
    expect(isAdminEmail('A@x.com', ['a@x.com'])).toBe(true);
    expect(isAdminEmail('c@x.com', ['a@x.com'])).toBe(false);
    expect(isAdminEmail('', ['a@x.com'])).toBe(false);
    expect(isAdminEmail(null, [])).toBe(false);
  });

  it('더하기 - 틀린 모양·슈퍼·같은 메일·꽉 참', () => {
    expect(addAdminEmail([], ' New@Example.com')).toEqual({ ok: true, list: ['new@example.com'], email: 'new@example.com' });
    expect(addAdminEmail([], 'nope')).toEqual({ ok: false, reason: 'invalid' });
    expect(addAdminEmail([], SUPER_ADMIN_EMAIL.toUpperCase())).toEqual({ ok: false, reason: 'super' });
    expect(addAdminEmail(['a@x.com'], 'A@x.com')).toEqual({ ok: false, reason: 'dup' });
    const full = Array.from({ length: MAX_EXTRA_ADMINS }, (_, i) => `a${i}@x.com`);
    expect(addAdminEmail(full, 'z@x.com')).toEqual({ ok: false, reason: 'full' });
  });

  it('빼기 - 그 메일만, 슈퍼는 목록에 없다', () => {
    expect(removeAdminEmail(['a@x.com', 'b@x.com'], 'A@X.com')).toEqual(['b@x.com']);
    expect(removeAdminEmail(['a@x.com'], SUPER_ADMIN_EMAIL)).toEqual(['a@x.com']);
  });

  it('규칙: 관리자 자리가 isAdmin을 쓰고 목록 수가 같다', () => {
    expect(rules).toMatch(/function isAdmin\(\)/);
    expect(rules).toContain('/admin/admins');
    expect(rules).toContain(`request.resource.data.emails.size() <= ${MAX_EXTRA_ADMINS}`);
    // isSuper를 쓰는 곳은 isAdmin 안 한 곳 + hasSp5 맨 앞(P65 - 서버 읽기 없이 곧바로) + 관리자 목록·처음 설정 기록 쓰기·지우기 셋(P84-2·P86)
    //   + 새 사용자 처음 설정 쓰기(P86 - 슈퍼 관리자 설정을 따른다) + SPL5 켜기·끄기 쓰기(P104 sharedConfig/appSwitches)뿐 (공휴일·그 밖의 관리자 문서·나이스 키·오류 기록은 isAdmin)
    expect(rules.match(/isSuper\(\)/g)).toHaveLength(8);
    // hasSp5 맨 앞 = 승인 받기 스위치(P102 sp5Open - 서버 읽기 없이) 다음 슈퍼
    expect(rules).toMatch(/function hasSp5\(\) \{\s*return \(sp5Open\(\) && verifiedEmail\(\)\)\s*\|\| isSuper\(\)/);
    expect(rules).toMatch(/allow delete: if \(docId in \['admins', 'initialSettings'\] && isSuper\(\)\)/);
    expect(rules).toMatch(/\(docId == 'admins' && isSuper\(\) && \(/);
    expect(rules).toMatch(/\(docId == 'initialSettings' && isSuper\(\)\)/);
    // sharedConfig: 처음 설정은 슈퍼 · SPL5 켜기·끄기(P104 appSwitches)는 슈퍼만 모양 검사로 · 그 밖은 관리자
    expect(rules).toMatch(/allow write: if \(doc == 'initialSettings' && isSuper\(\)\) \|\| \(!\(doc in \['initialSettings', 'appSwitches'\]\) && isAdmin\(\)\)/);
    expect(rules).toMatch(/allow create, update: if doc == 'appSwitches' && isSuper\(\) && appSwitchesOk\(\)/);
  });
});
