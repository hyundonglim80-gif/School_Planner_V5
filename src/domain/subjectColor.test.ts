import { describe, expect, it } from 'vitest';
import { NO_SUBJECT_COLOR, subjectColor, subjectKey } from './subjectColor';

describe('과목 색 (P93-5)', () => {
  it('같은 과목은 늘 같은 색', () => {
    expect(subjectColor('국어').name).toBe(subjectColor('국어').name);
    expect(subjectColor('국어(듣기)').name).toBe(subjectColor('국어').name);
    expect(subjectColor('5-2 과학').name).toBe(subjectColor('과학').name);
  });

  it('자주 쓰는 과목은 서로 다른 색', () => {
    const names = ['국어', '수학', '사회', '과학', '영어', '체육', '음악', '미술', '도덕', '실과'].map((s) => subjectColor(s).name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('빈 과목은 회색', () => {
    expect(subjectColor('')).toBe(NO_SUBJECT_COLOR);
    expect(subjectColor('  ')).toBe(NO_SUBJECT_COLOR);
    expect(subjectColor(null)).toBe(NO_SUBJECT_COLOR);
  });

  it('모르는 과목도 늘 같은 색 (회색이 아니다)', () => {
    const a = subjectColor('코딩동아리');
    expect(a).not.toBe(NO_SUBJECT_COLOR);
    expect(subjectColor('코딩동아리').name).toBe(a.name);
  });

  it('반 이름을 걷는다', () => {
    expect(subjectKey('5-2 과학')).toBe('과학');
    expect(subjectKey(' 수학 ')).toBe('수학');
    expect(subjectKey('3-10 영어')).toBe('영어');
  });
});
