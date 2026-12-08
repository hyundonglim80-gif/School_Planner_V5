import { afterEach, describe, expect, it } from 'vitest';
import { classIdOf } from '../../domain/roster';
import type { ClassItem } from './classes';
import { draftActions, draftsOf, useRosterDraft } from './rosterDraft';

const saved = (year: number, grade: number, num: number, names: string[] = []): ClassItem => ({
  id: `${year}-${grade}-${num}`,
  year,
  grade,
  num,
  students: names.map((name, i) => ({ sid: `${name}-sid`, num: i + 1, name, status: 'active' })),
});
const incoming = (year: number, grade: number, num: number, names: string[]) => ({
  year,
  grade,
  num,
  students: names.map((name, i) => ({ sid: `new-${name}`, num: i + 1, name, status: 'active' as const })),
});
const ids = () => (useRosterDraft.getState().drafts ?? []).map(classIdOf);
const picked = () => {
  const s = useRosterDraft.getState();
  return s.drafts ? classIdOf(s.drafts[s.index]) : '';
};

afterEach(() => useRosterDraft.setState({ drafts: null, index: 0 }));

describe('학급 칸이 든 CSV 올리기 (P69 mergeClasses)', () => {
  it('같은 학급은 명단을 바꾸고 없는 학급은 더한다 - 파일에 없는 학급은 그대로, 지금 학급이 파일에 있으면 그대로 고른다', () => {
    const classes = [saved(2027, 5, 1, ['가']), saved(2027, 5, 2, ['나'])];
    useRosterDraft.setState({ drafts: draftsOf(classes), index: 1 });
    draftActions(classes).mergeClasses([incoming(2027, 5, 2, ['다', '라']), incoming(2027, 6, 1, ['마'])]);
    expect(ids()).toEqual(['2027-5-1', '2027-5-2', '2027-6-1']);
    const d = useRosterDraft.getState().drafts!;
    expect(d[0].students.map((s) => s.name)).toEqual(['가']);
    expect(d[1].students.map((s) => s.name)).toEqual(['다', '라']);
    expect(picked()).toBe('2027-5-2');
  });
  it('지금 학급이 파일에 없으면 파일의 첫 학급을 고른다', () => {
    const classes = [saved(2027, 5, 1, ['가'])];
    draftActions(classes).mergeClasses([incoming(2027, 6, 1, ['마'])]);
    expect(picked()).toBe('2027-6-1');
  });
  it('학급이 하나도 없을 때 보이던 빈 1학년 1반은 걷는다 (파일 학급만 남는다)', () => {
    draftActions([]).mergeClasses([incoming(2027, 3, 2, ['가', '나'])]);
    expect(ids()).toEqual(['2027-3-2']);
    expect(picked()).toBe('2027-3-2');
  });
  it('그 빈 학급에 적은 것이 있으면 걷지 않는다', () => {
    draftActions([]).setStudents([{ sid: 'x', num: 1, name: '적음', status: 'active' }]);
    draftActions([]).mergeClasses([incoming(2027, 3, 2, ['가'])]);
    expect(ids()).toHaveLength(2);
  });
});
