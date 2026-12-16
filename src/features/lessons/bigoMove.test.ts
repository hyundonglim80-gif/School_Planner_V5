import { describe, expect, it, vi } from 'vitest';

// 수업 '비고' → 그 수업에 이은 메모 (P91-2). 쓰기는 짓기만 본다(적지 않는다)
vi.mock('../../data/firebase', () => ({ auth: {}, db: {}, googleProvider: {} }));

import type { Stored } from '../../data/types';
import type { WriteOp } from '../../data/repo';
import { BIGO_LABEL, bigoCells, bigoId, bigoMoveOps, chunksOf } from './bigoMove';
import { hasBigo } from '../../domain/lessons';

type Day = Stored<'lessonDays'>;
const day = (id: string, periods: Day['periods']): Day => ({ id, periods, v: 1 }) as unknown as Day;
const note = (id: string, over: Record<string, unknown> = {}) =>
  ({ id, kind: 'note', date: '2026-10-06', text: '', labelIds: [], order: 'a0', v: 1, ...over }) as unknown as Stored<'items'>;
const label = (id: string, name: string) => ({ id, kind: 'note', name, color: '', parentId: null, order: 'a0', v: 1 }) as unknown as Stored<'labels'>;

const days = {
  '2026-10-06': day('2026-10-06', { '2': { subject: '과학', supplies: '비커', memo: '과학실 실험', linkIds: ['m1'] }, '3': { subject: '국어' } }),
  '2026-10-05': day('2026-10-05', { '1': { supplies: ' 리코더 ' } }),
};

const creates = (ops: WriteOp[]) => ops.filter((o) => o.type === 'create') as Extract<WriteOp, { type: 'create' }>[];
const merges = (ops: WriteOp[]) => ops.filter((o) => o.type === 'merge') as Extract<WriteOp, { type: 'merge' }>[];

describe('수업 비고 → 메모 (P91-2)', () => {
  it('비고가 남은 교시 - 준비물 다음 줄에 옛 수업 메모, 날짜·교시 차례', () => {
    expect(bigoCells(days).map((c) => [c.date, c.n, c.note])).toEqual([
      ['2026-10-05', 1, '리코더'],
      ['2026-10-06', 2, '비커\n과학실 실험'],
    ]);
    expect(hasBigo(days)).toBe(true);
    expect(hasBigo({ x: day('2026-10-07', { '1': { subject: '국어', supplies: '  ' } }) })).toBe(false);
  });

  it('교시마다 메모 하나(글 그대로·그날·라벨 수업 비고·그 교시 링크) + 그 교시 칸은 비고를 지우고 링크를 더한다 - 날마다 한 묶음', () => {
    const { groups, count } = bigoMoveOps('s1', days, {}, {});
    expect(count).toBe(2);
    expect(groups).toHaveLength(2);
    // 라벨은 첫 묶음에 한 번 만든다
    const labelOps = creates(groups[0]).filter((o) => o.at.coll === 'labels');
    expect(labelOps).toHaveLength(1);
    expect(labelOps[0].data.name).toBe(BIGO_LABEL);
    const labelId = labelOps[0].at.id;
    const memo = creates(groups[1]).find((o) => o.at.coll === 'items')!;
    expect(memo.at.id).toBe(bigoId('2026-10-06', 2));
    expect(memo.data).toMatchObject({ kind: 'note', date: '2026-10-06', text: '비커\n과학실 실험', labelIds: [labelId], linkIds: ['lesson:2026-10-06:2'] });
    expect(merges(groups[1])[0].changes).toEqual({
      'periods.2.supplies': undefined,
      'periods.2.memo': undefined,
      'periods.2.linkIds': ['m1', 'bigo-2026-10-06-2'],
    });
  });

  it('있는 라벨은 다시 만들지 않는다 · 그날 메모 목록 맨 뒤 차례', () => {
    const { groups } = bigoMoveOps('s1', { '2026-10-06': days['2026-10-06'] }, { m9: note('m9', { order: 'a5' }) }, { l1: label('l1', BIGO_LABEL) });
    expect(creates(groups[0]).filter((o) => o.at.coll === 'labels')).toHaveLength(0);
    const memo = creates(groups[0])[0];
    expect(memo.data.labelIds).toEqual(['l1']);
    expect(String(memo.data.order) > 'a5').toBe(true);
  });

  it('두 기기: 같은 자리에 같은 글이 있으면 잇기만, 다른 글이면 -2', () => {
    const one = { '2026-10-05': days['2026-10-05'] };
    const same = bigoMoveOps('s1', one, { [bigoId('2026-10-05', 1)]: note(bigoId('2026-10-05', 1), { text: '리코더' }) }, {});
    expect(creates(same.groups[0]).filter((o) => o.at.coll === 'items')).toHaveLength(0);
    expect(merges(same.groups[0])[0].changes['periods.1.linkIds']).toEqual(['bigo-2026-10-05-1']);
    const other = bigoMoveOps('s1', one, { [bigoId('2026-10-05', 1)]: note(bigoId('2026-10-05', 1), { text: '고친 글' }) }, {});
    expect(creates(other.groups[0]).find((o) => o.at.coll === 'items')!.at.id).toBe('bigo-2026-10-05-1-2');
  });

  it('비고가 없으면 쓰기 없음 · 묶음은 날을 쪼개지 않고 400 아래로', () => {
    expect(bigoMoveOps('s1', { a: day('2026-10-07', { '1': { subject: '국어' } }) }, {}, {})).toEqual({ groups: [], count: 0 });
    const g = (n: number) => Array.from({ length: n }, () => ({ type: 'remove' }) as unknown as WriteOp);
    expect(chunksOf([g(250), g(200), g(10)]).map((c) => c.length)).toEqual([250, 210]);
  });
});
