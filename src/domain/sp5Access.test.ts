import { describe, expect, it } from 'vitest';
import { groupSp5Access, readSp5Access, SP5_LIMITS, sp5Key, sp5When, trimSp5Note, type Sp5Access } from './sp5Access';

describe('SP5 사용 권한 모양 (P65)', () => {
  it('문서 id = 소문자 메일, 메일 모양이 아니면 null', () => {
    expect(sp5Key('  Teacher@Example.COM ')).toBe('teacher@example.com');
    expect(sp5Key('not-mail')).toBeNull();
    expect(sp5Key(undefined)).toBeNull();
  });

  it('서버 문서 읽기 - 상태·종류가 틀리면 null, 모르는 칸은 버린다', () => {
    expect(readSp5Access('a@x.kr', { email: 'a@x.kr', status: 'requested', via: 'request', uid: 'u1', name: '김', note: '부탁', at: 5, junk: 1 })).toEqual({
      email: 'a@x.kr',
      status: 'requested',
      via: 'request',
      uid: 'u1',
      name: '김',
      note: '부탁',
      at: 5,
      decidedBy: undefined,
      decidedAt: undefined,
    });
    expect(readSp5Access('a@x.kr', { status: 'maybe', via: 'request' })).toBeNull();
    expect(readSp5Access('a@x.kr', { status: 'approved', via: 'magic' })).toBeNull();
    expect(readSp5Access('a@x.kr', null)).toBeNull();
    // 메일 칸이 없으면 문서 id
    expect(readSp5Access('b@x.kr', { status: 'approved', via: 'admin' })?.email).toBe('b@x.kr');
  });

  it('남길 말은 앞뒤를 걷고 규칙 길이까지', () => {
    expect(trimSp5Note('  3학년 담임  ')).toBe('3학년 담임');
    expect(trimSp5Note('가'.repeat(400))).toHaveLength(SP5_LIMITS.note);
  });

  it('관리자 목록 나누기: 기다림(오래된 것부터) · 승인(메일 차례) · 거절·뺌(최근 것부터)', () => {
    const a = (email: string, status: Sp5Access['status'], extra: Partial<Sp5Access> = {}): Sp5Access => ({ email, status, via: 'request', ...extra });
    const g = groupSp5Access([
      a('c@x.kr', 'requested', { at: 30 }),
      a('z@x.kr', 'approved'),
      a('b@x.kr', 'requested', { at: 10 }),
      a('m@x.kr', 'approved'),
      a('d@x.kr', 'denied', { decidedAt: 1 }),
      a('r@x.kr', 'revoked', { decidedAt: 9 }),
    ]);
    expect(g.pending.map((x) => x.email)).toEqual(['b@x.kr', 'c@x.kr']);
    expect(g.approved.map((x) => x.email)).toEqual(['m@x.kr', 'z@x.kr']);
    expect(g.closed.map((x) => x.email)).toEqual(['r@x.kr', 'd@x.kr']);
  });

  it('때 글자', () => {
    expect(sp5When(new Date(2026, 10, 30, 9, 5).getTime())).toBe('11-30 09:05');
    expect(sp5When(undefined)).toBe('');
  });
});
