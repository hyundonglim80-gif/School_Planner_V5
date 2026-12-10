import { describe, expect, it } from 'vitest';
import { studentQueryMatches } from './studentQuery';

describe('학생 찾기 글 (P79)', () => {
  const st = { num: 7, name: '김가람' };
  it('빈 글은 모두', () => expect(studentQueryMatches(st, '  ')).toBe(true));
  it('숫자는 번호', () => {
    expect(studentQueryMatches(st, '7')).toBe(true);
    expect(studentQueryMatches(st, '07')).toBe(true);
    expect(studentQueryMatches(st, '17')).toBe(false);
  });
  it('글은 이름 - 초성도', () => {
    expect(studentQueryMatches(st, '가람')).toBe(true);
    expect(studentQueryMatches(st, 'ㄱㄹ')).toBe(true);
    expect(studentQueryMatches(st, '나래')).toBe(false);
  });
});
