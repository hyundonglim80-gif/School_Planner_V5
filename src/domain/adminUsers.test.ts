// 관리자 탭 '사용자' 셈 (P111)
import { describe, expect, it } from 'vitest';
import { agoText, blockLock, countUsers, filterUsers, fullWhen, providersText, readAdminUsers, type AdminUserRow } from './adminUsers';

const row = (over: Partial<AdminUserRow> = {}): AdminUserRow => ({
  uid: 'u1',
  email: 'a@x.kr',
  name: '',
  created: 0,
  lastSignIn: 0,
  lastActive: 0,
  disabled: false,
  providers: ['google.com'],
  v5: true,
  role: '',
  ...over,
});

describe('함수가 준 것 읽기', () => {
  it('줄 모양 그대로 · 틀린 줄은 뺀다 · 모르는 자리는 보통', () => {
    const got = readAdminUsers({
      users: [
        { uid: 'u1', email: 'a@x.kr', name: '가', created: 1, lastSignIn: 2, lastActive: 3, disabled: true, providers: ['google.com', 7], v5: true, role: 'admin', blockedBy: 'b@x.kr', blockedAt: 9 },
        { email: '아이디 없음' },
        null,
        { uid: 'u2', role: 'owner', lastActive: 'x' },
      ],
    });
    expect(got).toEqual([
      { uid: 'u1', email: 'a@x.kr', name: '가', created: 1, lastSignIn: 2, lastActive: 3, disabled: true, providers: ['google.com'], v5: true, role: 'admin', blockedBy: 'b@x.kr', blockedAt: 9 },
      { uid: 'u2', email: '', name: '', created: 0, lastSignIn: 0, lastActive: 0, disabled: false, providers: [], v5: false, role: '' },
    ]);
    expect(readAdminUsers(null)).toEqual([]);
    expect(readAdminUsers({ users: 'x' })).toEqual([]);
  });
});

describe('거르기·세기', () => {
  const rows = [
    row({ uid: 'u1', email: 'kim@school.kr', name: '김선생' }),
    row({ uid: 'u2', email: 'lee@school.kr', v5: false }),
    row({ uid: 'XyZ9', email: 'park@x.kr', disabled: true }),
  ];
  it('칩마다 수', () => {
    expect(countUsers(rows)).toEqual({ all: 3, v5: 2, blocked: 1 });
  });
  it('칩 + 메일·이름·아이디 찾기(대소문자 무시)', () => {
    expect(filterUsers(rows, 'all', '').map((r) => r.uid)).toEqual(['u1', 'u2', 'XyZ9']);
    expect(filterUsers(rows, 'v5', '').map((r) => r.uid)).toEqual(['u1', 'XyZ9']);
    expect(filterUsers(rows, 'blocked', '').map((r) => r.uid)).toEqual(['XyZ9']);
    expect(filterUsers(rows, 'all', ' SCHOOL ').map((r) => r.uid)).toEqual(['u1', 'u2']);
    expect(filterUsers(rows, 'all', '김').map((r) => r.uid)).toEqual(['u1']);
    expect(filterUsers(rows, 'all', 'xyz').map((r) => r.uid)).toEqual(['XyZ9']);
    expect(filterUsers(rows, 'v5', 'lee')).toEqual([]);
  });
});

describe('차단 단추를 숨기는 까닭 - 함수 blockProblem과 같게', () => {
  const me = { uid: 'me', email: 'a@x.kr', isSuper: false };
  it('나 · 슈퍼 · 다른 관리자(슈퍼가 아니면)', () => {
    expect(blockLock(row({ uid: 'me' }), me)).toBe('self');
    expect(blockLock(row({ role: 'super' }), me)).toBe('super');
    expect(blockLock(row({ role: 'admin' }), me)).toBe('admin');
    expect(blockLock(row({ role: 'admin' }), { ...me, isSuper: true })).toBeNull();
    expect(blockLock(row(), me)).toBeNull();
  });
});

describe('때 글', () => {
  const now = new Date(2026, 11, 22, 12, 0).getTime();
  it('최근 접속 짧게', () => {
    expect(agoText(0, now)).toBe('접속 기록 없음');
    expect(agoText(now - 20_000, now)).toBe('방금');
    expect(agoText(now + 60_000, now)).toBe('방금');
    expect(agoText(now - 5 * 60_000, now)).toBe('5분 전');
    expect(agoText(now - 3 * 3600_000, now)).toBe('3시간 전');
    expect(agoText(now - 2 * 86400_000, now)).toBe('2일 전');
    expect(agoText(new Date(2026, 11, 1, 9).getTime(), now)).toBe('12-01');
    expect(agoText(new Date(2025, 10, 2, 9).getTime(), now)).toBe('2025-11-02');
  });
  it('자세히', () => {
    expect(fullWhen(0)).toBe('-');
    expect(fullWhen(new Date(2026, 11, 22, 9, 4).getTime())).toBe('2026-12-22 09:04');
  });
  it('로그인 방법', () => {
    expect(providersText(['google.com'])).toBe('구글');
    expect(providersText(['google.com', 'password'])).toBe('구글 · 메일·비밀번호');
    expect(providersText([])).toBe('-');
    expect(providersText(['apple.com'])).toBe('apple.com');
  });
});
