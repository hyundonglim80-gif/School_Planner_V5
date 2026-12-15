import { describe, expect, it } from 'vitest';
import type { LessonCell, LessonCellDoc } from '../../domain/lessons';
import { adoptOldDay, clearChanges, editChanges, isEdited, subjectToStore, swapChanges } from './lessonOps';

const cell = (n: number, over: Partial<LessonCell> = {}): LessonCell => ({
  n,
  subject: '',
  base: '',
  changed: false,
  attachments: [],
  linkIds: [],
  ...over,
});
const withDoc = (n: number, doc: LessonCellDoc, over: Partial<LessonCell> = {}) => cell(n, { doc, ...over });
const edit = (subject: string) => ({ subject });

describe('수업 칸 고치기 - 그날 바꾼 것만', () => {
  it('시간표와 같은 과목은 적지 않는다, 다르면 적는다', () => {
    expect(editChanges(cell(3, { subject: '과학', base: '과학' }), edit('과학'))).toBeNull();
    expect(editChanges(cell(3, { subject: '과학', base: '과학' }), edit('체육'))).toEqual({ 'periods.3.subject': '체육' });
    expect(subjectToStore({ base: '과학' }, ' 과학 ')).toBeUndefined();
  });

  it('과목을 비우면 그 교시 수업 없음(빈 글자)', () => {
    expect(editChanges(cell(2, { subject: '수학', base: '수학' }), edit(''))).toEqual({ 'periods.2.subject': '' });
  });

  it('시간표로 되돌리면 그 칸이 빠진다 (남은 것이 없으면 교시 칸째)', () => {
    const changed = withDoc(1, { subject: '체육', supplies: '운동장' }, { subject: '체육', base: '국어', changed: true });
    expect(editChanges(changed, edit('국어'))).toEqual({ 'periods.1.subject': undefined });
    const only = withDoc(1, { subject: '체육' }, { subject: '체육', base: '국어', changed: true });
    expect(editChanges(only, edit('국어'))).toEqual({ 'periods.1': undefined });
  });

  it('과목만 고친다 - 옮기기 전 옛 비고(supplies·memo)는 그대로 (P91-2 - 앱이 메모로 옮긴다)', () => {
    const old = withDoc(2, { memo: '받아쓰기', supplies: '공책' }, { subject: '국어', base: '국어' });
    expect(editChanges(old, edit('체육'))).toEqual({ 'periods.2.subject': '체육' });
    expect(editChanges(old, edit('국어'))).toBeNull();
  });

  it('링크가 남은 칸은 통째로 빼지 않는다', () => {
    const linked = withDoc(5, { subject: '체육', linkIds: ['abc'] }, { subject: '체육', base: '미술', changed: true });
    expect(editChanges(linked, edit('미술'))).toEqual({ 'periods.5.subject': undefined });
  });

  it('고친 것이 있나', () => {
    expect(isEdited(cell(1, { subject: '국어', base: '국어' }), edit(' 국어 '))).toBe(false);
    expect(isEdited(cell(1, { subject: '국어', base: '국어' }), edit('수학'))).toBe(true);
  });
});

describe('비우기·맞바꾸기', () => {
  it('비우기 = 그 교시 수업 없음 + 옮기기 전 옛 비고(준비물·메모)도 지움', () => {
    expect(clearChanges(withDoc(2, { memo: 'm' }, { subject: '수학', base: '수학' }))).toEqual({
      'periods.2.subject': '',
      'periods.2.memo': undefined,
    });
    // 시간표에도 없는 칸이면 적을 것이 없다
    expect(clearChanges(cell(6))).toBeNull();
  });

  it('▲▼ 맞바꾸기: 과목은 저마다의 시간표와 견주고, 옮기기 전 옛 비고도 함께 옮긴다 (옛 메모는 합쳐서)', () => {
    const a = withDoc(1, { memo: '받아쓰기' }, { subject: '국어', base: '국어' });
    const b = cell(2, { subject: '수학', base: '수학' });
    expect(swapChanges(a, b)).toEqual({
      'periods.1.subject': '수학',
      'periods.1.memo': undefined,
      'periods.2.subject': '국어',
      'periods.2.supplies': '받아쓰기',
    });
  });

  it('맞바꿔 시간표대로 돌아오면 칸이 빠진다', () => {
    const a = withDoc(1, { subject: '수학' }, { subject: '수학', base: '국어', changed: true });
    const b = withDoc(2, { subject: '국어' }, { subject: '국어', base: '수학', changed: true });
    expect(swapChanges(a, b)).toEqual({ 'periods.1': undefined, 'periods.2': undefined });
  });
});

describe('수업 없는 날 V4 문서에 과목 적기 (P38 adoptOldDay)', () => {
  const day = { src: { from: 'v4' }, periods: { '1': { subject: '401' }, '2': { subject: '402', supplies: '교과서' }, '7': { subject: '407' } } };
  const hidden = ['1', '2', '7'];
  // 방학 날 1교시 칸 (옛 과목 '401'은 숨어 '')
  const first = withDoc(1, { subject: '401' }, { subject: '', base: '' });

  it('과목을 적으면 숨은 옛 과목과 V4 표시를 함께 걷는다 - 비고가 남은 칸은 과목만', () => {
    expect(adoptOldDay(editChanges(first, edit('방학 보충')), day, hidden)).toEqual({
      'periods.1.subject': '방학 보충',
      src: undefined,
      'periods.2.subject': undefined,
      'periods.7': undefined,
    });
  });

  it('과목을 적지 않는 고침(비우기)은 그대로 - 숨은 과목은 숨은 채', () => {
    const changes = editChanges(first, edit(''));
    // 숨은 '401'은 그날 시간표('')와 달라 칸에서 빠진다
    expect(changes).toEqual({ 'periods.1': undefined });
    expect(adoptOldDay(changes, day, hidden)).toBe(changes);
  });

  it('숨은 옛 과목이 없으면 그대로', () => {
    const changes = editChanges(cell(1), edit('보강'));
    expect(adoptOldDay(changes, day, [])).toBe(changes);
    expect(adoptOldDay(null, day, hidden)).toBeNull();
  });
});
