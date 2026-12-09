import { describe, expect, it } from 'vitest';
import { parseCsv, toCsv } from './csv';
import { PRACTICE_CLASS, PRACTICE_GRADE, PRACTICE_SIZE, practiceRosterRows } from './practiceRoster';
import { classIdOf, hasClassColumns, parseRosterCsv, ROSTER_CSV_HEADER } from './roster';

describe('따라 하기 연습용 가상 명렬표 (P70)', () => {
  it('명렬표 ↓ CSV와 같은 모양 - 학급 칸이 든 머리말', () => {
    const rows = practiceRosterRows(2027);
    expect(rows[0]).toEqual(ROSTER_CSV_HEADER);
    expect(hasClassColumns(rows[0])).toBe(true);
  });

  it('파일로 받아 다시 읽으면(↑ CSV) 그 학년도 3학년 2반 하나에 25명 - 빠진 줄 없이', () => {
    const { classes, skipped } = parseRosterCsv(parseCsv(toCsv(practiceRosterRows(2027))));
    expect(skipped).toBe(0);
    expect(classes).toHaveLength(1);
    expect(classIdOf(classes[0])).toBe(`2027-${PRACTICE_GRADE}-${PRACTICE_CLASS}`);
    const students = classes[0].students;
    expect(students).toHaveLength(PRACTICE_SIZE);
    expect(students.map((s) => s.num)).toEqual(Array.from({ length: PRACTICE_SIZE }, (_, i) => i + 1));
    expect(students.every((s) => s.status === 'active')).toBe(true);
    // 남녀가 모두 있고, 성별 글자를 읽는다
    expect(new Set(students.map((s) => s.gender))).toEqual(new Set(['M', 'F']));
    // 특이사항 칸도 몇 줄 (연습할 거리)
    expect(students.filter((s) => s.note).length).toBeGreaterThan(0);
  });

  it('이름은 모두 다르고 모두 \'가상\'으로 시작한다 (진짜 학생과 섞이지 않는다)', () => {
    const names = practiceRosterRows(2027)
      .slice(1)
      .map((r) => r[4]);
    expect(new Set(names).size).toBe(names.length);
    expect(names.every((n) => n.startsWith('가상'))).toBe(true);
    // 학생 이름 부르기(@이름)를 깨는 빈칸·괄호가 없다
    expect(names.every((n) => !/[\s()@#]/.test(n))).toBe(true);
  });

  it('받는 날의 학년도를 쓴다', () => {
    expect(practiceRosterRows(2031).slice(1).every((r) => r[0] === '2031')).toBe(true);
  });
});
