// 일정 칸 - 새 일정(맨 위 라벨·맨 뒤 차례·저장하면 수정 칸)·고치기 = 바뀐 칸만·날짜 바꾸기 = date만(되돌리기는 날짜만)·
// 속성은 라벨과 다른 것만·빠른 입력 칩·알림 창·손대기 전에는 다른 기기 고침을 따라감·저장 안 한 글
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { Timestamp } from 'firebase/firestore';
import { resetHistoryForTest } from '../../app/history';
import { setPopupStyle } from '../../app/layoutPrefs';
import { anyWindowUnsaved } from '../../app/windows';
import { readDraft, wipeDrafts } from '../../data/drafts';
import { applyBase, resetMirrorStore, setStatus, trackColl } from '../../data/mirror/store';
import { useSession } from '../../data/session';
import { useMySpaces, useSpaceChoice, useSpaceOverlay } from '../../data/spaceChoice';
import { clearUndo, undoLast } from '../../data/undo';
import type { WriteOp } from '../../data/repo';
import EventPanel from './EventPanel';
import type { EventPanelParams } from './open';
import { textWithGlyphs } from '../../ui/glyphText';

vi.mock('../../data/firebase', () => ({ auth: {}, db: {} }));
const written = vi.hoisted(() => ({ batches: [] as WriteOp[][], hold: null as null | Promise<void> }));
vi.mock('../../data/repo', async (orig) => {
  const real = await orig<typeof import('../../data/repo')>();
  const { undoOfAll } = await import('../../data/repo/ops');
  const record = async (ops: WriteOp[]) => {
    written.batches.push(ops);
    // 풀어 줄 때까지 기다린다 (서버가 늦은 저장 - 그새 친 글을 보려고)
    if (written.hold) await written.hold;
    return undoOfAll(ops);
  };
  return {
    ...real,
    batch: vi.fn(record),
    create: vi.fn((at, data) => record([real.writeOp.create(at, data)])),
    patch: vi.fn((at, changes, before) => record([real.writeOp.patch(at, changes, before)])),
    remove: vi.fn((at) => record([real.writeOp.remove(at)])),
  };
});

const SID = 'u_me';
const DAY = '2026-10-08';
const t = new Timestamp(1, 0);
const base = { deletedAt: null, updatedAt: t, v: 1, createdAt: 0, authorId: 'me' };
const labels = new Map<string, Record<string, unknown>>([
  ['cal', { ...base, kind: 'event', name: '달력', color: 'red', parentId: null, order: 'a0', props: { calendar: true } }],
  ['fwd', { ...base, kind: 'event', name: '이월', color: 'green', parentId: null, order: 'a1', props: { calendar: false, forward: true } }],
]);
const ev1 = { ...base, kind: 'event', date: DAY, text: '협의회', labelIds: ['fwd'], order: 'a5', time: '09:30' };

const q = (s: string) => document.querySelector<HTMLElement>(s)!;
const lastOps = () => written.batches.at(-1)!;
/** 마지막 만들기의 문서 */
const created = () => (lastOps()[0] as Extract<WriteOp, { type: 'create' }>).data;
const textInput = () => q('[data-event-text-input]') as HTMLTextAreaElement;

function seed(items: Map<string, Record<string, unknown>> = new Map([['e1', ev1]])) {
  for (const [coll, docs] of [
    ['labels', labels],
    ['items', items],
  ] as const) {
    trackColl(SID, coll);
    applyBase(SID, coll, docs);
    setStatus(SID, coll, 'live');
  }
}

const close = vi.fn();
/** 창 목록이 들고 있는 칸의 params (setParams로 바뀐다) */
const shown: { params?: EventPanelParams } = {};
function Host({ initial }: { initial: EventPanelParams }) {
  const [params, setParams] = useState(initial);
  useEffect(() => {
    shown.params = params;
  });
  return <EventPanel params={params} close={close} raise={0} setParams={setParams} />;
}

const type = (text: string) => fireEvent.change(textInput(), { target: { value: text } });
const save = () => act(async () => fireEvent.click(q('[data-event-save]')));

beforeEach(() => {
  resetHistoryForTest();
  resetMirrorStore();
  clearUndo();
  setPopupStyle('side');
  written.batches = [];
  written.hold = null;
  close.mockReset();
  document.body.innerHTML = '';
  useSession.setState({ loading: false, user: { uid: 'me', email: 'me@x', displayName: '', photoURL: '' } });
});
afterEach(() => vi.useRealTimers());

describe('새 일정', () => {
  it('맨 위 라벨을 골라 두고, 저장하면 그날 맨 뒤에 만들고 그 일정의 수정 칸이 된다', async () => {
    seed();
    render(<Host initial={{ sid: SID, date: DAY }} />);
    expect(q('[data-event-panel]').dataset.eventPanel).toBe('new');
    expect(q('[data-label-pick="cal"]')).toHaveAttribute('aria-pressed', 'true');
    expect(q('[data-event-save]')).toBeDisabled();
    type('  학부모 상담 ');
    await save();
    const [op] = lastOps();
    expect(op).toMatchObject({ type: 'create', at: { sid: SID, coll: 'items' } });
    const data = (op as { data: Record<string, unknown> }).data;
    expect(data).toMatchObject({ kind: 'event', date: DAY, text: '학부모 상담', labelIds: ['cal'] });
    expect(String(data.order) > 'a5').toBe(true);
    expect(data.props).toBeUndefined();
    // 수정 칸이 되고 적은 것은 남는다 (앱에서는 저장 도우미가 적기 직전에 사본에 덧칠한다 - 여기서는 손으로)
    const id = (op as { at: { id: string } }).at.id;
    expect(shown.params!.id).toBe(id);
    expect(q('[data-event-panel]').dataset.eventPanel).toBe('edit');
    act(() => applyBase(SID, 'items', new Map([[id, { ...base, ...data }]])));
    expect(textInput().value).toBe('학부모 상담');
    expect(anyWindowUnsaved()).toBe(false);
    expect(document.querySelector('[data-toast]')?.textContent).toContain('일정을 추가했습니다');
  });

  it('날짜를 고르면 저장할 날짜가 곧바로 바뀐다 (칸의 날짜도)', async () => {
    seed();
    render(<Host initial={{ sid: SID, date: DAY }} />);
    fireEvent.click(q('[data-event-date-next]'));
    expect(shown.params!.date).toBe('2026-10-09');
    type('내일 일');
    await save();
    expect(created().date).toBe('2026-10-09');
  });

  it('속성은 라벨과 다른 것만 적는다', async () => {
    seed();
    render(<Host initial={{ sid: SID, date: DAY }} />);
    type('일');
    fireEvent.click(q('[data-event-attr="calendar"]')); // 라벨(달력)은 켬 → 끔
    fireEvent.click(q('[data-event-attr="forward"]'));
    await save();
    expect(created().props).toEqual({ calendar: false, forward: true });
  });

  it('라벨을 바꾸면 그 라벨 속성이 따라 켜진다', () => {
    seed();
    render(<Host initial={{ sid: SID, date: DAY }} />);
    fireEvent.click(q('[data-label-pick="fwd"]'));
    expect(q('[data-event-attr="forward"]')).toBeChecked();
    expect(q('[data-event-attr="calendar"]')).not.toBeChecked(); // 라벨은 하나만 - 달력 라벨은 빠진다
    fireEvent.click(q('[data-label-pick="cal"]'));
    expect(q('[data-event-attr="calendar"]')).toBeChecked();
    expect(q('[data-event-attr="forward"]')).not.toBeChecked();
  });

  it('빠른 입력 칩 - 누르기 전에는 바꾸지 않고, 모두 넣기 = 날짜·알림(시각 10분 전 - P74)·라벨 (말은 글에서 뺀다, 시각은 둔다, 라벨은 그것 하나로 - #92)', async () => {
    seed();
    render(<Host initial={{ sid: SID, date: DAY }} />);
    type('내일 15:00 협의회 #이월');
    expect(q('[data-quick-chip="date"]')).not.toBeNull();
    expect(q('[data-quick-chip="time"]')).not.toBeNull();
    expect(q('[data-quick-chip="label:이월"]')).not.toBeNull();
    expect(shown.params!.date).toBe(DAY);
    fireEvent.click(q('[data-quick-chip="all"]'));
    expect(textInput().value).toBe('15:00 협의회');
    expect(shown.params!.date).toBe('2026-10-09');
    expect(q('[data-label-pick="fwd"]')).toHaveAttribute('aria-pressed', 'true');
    expect(q('[data-label-pick="cal"]')).toHaveAttribute('aria-pressed', 'false');
    expect(q('[data-event-alarm-open]').textContent).toContain('14:50');
    await save();
    expect(created()).toMatchObject({ date: '2026-10-09', time: '14:50', labelIds: ['fwd'], text: '15:00 협의회' });
  });

  describe("속성 '10분 전 알림' (P77)", () => {
    const seedLead = (items?: Map<string, Record<string, unknown>>) => {
      seed(items);
      applyBase(SID, 'labels', new Map([...labels, ['meet', { ...base, kind: 'event', name: '회의', color: 'blue', parentId: null, order: 'a2', props: { calendar: true, alarm: true } }]]));
    };

    it('속성을 켜면 글의 시각 10분 전 알림, 끄면 걷힌다 · 라벨에 켜 두면 저절로', async () => {
      seedLead();
      render(<Host initial={{ sid: SID, date: DAY }} />);
      type('14:00 협의');
      expect(q('[data-event-alarm-open]').textContent).toContain('알림 추가');
      fireEvent.click(q('[data-event-attr="alarm"]'));
      expect(q('[data-event-alarm-open]').textContent).toContain('13:50');
      expect(q('[data-event-alarm-open]').dataset.eventAlarmAuto).toBe('lead');
      fireEvent.click(q('[data-event-attr="alarm"]'));
      expect(q('[data-event-alarm-open]').textContent).toContain('알림 추가');
      fireEvent.click(q('[data-label-pick="meet"]'));
      expect(q('[data-event-attr="alarm"]')).toBeChecked();
      expect(q('[data-event-alarm-open]').textContent).toContain('13:50');
      type('오후 3시 협의');
      expect(q('[data-event-alarm-open]').textContent).toContain('14:50');
      await save();
      expect(created()).toMatchObject({ time: '14:50', labelIds: ['meet'] });
      expect(created().props).toBeUndefined(); // 라벨과 같아 적지 않는다
    });

    it('시각이 없으면 안내 줄, ⏰로 직접 고친 시각은 그대로 둔다 (최종 수정)', async () => {
      seedLead();
      render(<Host initial={{ sid: SID, date: DAY }} />);
      fireEvent.click(q('[data-label-pick="meet"]'));
      type('협의');
      expect(document.querySelector('[data-event-alarm-lead-hint]')).not.toBeNull();
      type('14:00 협의');
      expect(document.querySelector('[data-event-alarm-lead-hint]')).toBeNull();
      expect(q('[data-event-alarm-open]').textContent).toContain('13:50');
      fireEvent.click(q('[data-event-alarm-open]'));
      const input = await waitFor(() => q('[data-alarm-time]') as HTMLInputElement);
      fireEvent.change(input, { target: { value: '1340' } });
      fireEvent.click(q('[data-alarm-save]'));
      await waitFor(() => expect(q('[data-event-alarm-open]').textContent).toContain('13:40'));
      type('15:00 협의');
      expect(q('[data-event-alarm-open]').textContent).toContain('13:40');
      await save();
      expect(created().time).toBe('13:40');
    });

    it('라벨에 켜진 고치는 일정은 열기만 해서는 바꾸지 않는다', () => {
      seedLead(new Map([['e1', { ...ev1, labelIds: ['meet'], time: undefined, text: '14:00 협의' }]]));
      render(<Host initial={{ sid: SID, date: DAY, id: 'e1' }} />);
      expect(q('[data-event-alarm-open]').textContent).toContain('알림 추가');
      expect(anyWindowUnsaved()).toBe(false);
    });
  });

  it('비었으면 저장하지 않고, 적은 글이 있으면 저장 안 한 것으로 본다', () => {
    seed();
    render(<Host initial={{ sid: SID, date: DAY }} />);
    expect(anyWindowUnsaved()).toBe(false);
    type('적는 중');
    expect(anyWindowUnsaved()).toBe(true);
  });
});

describe('고치기', () => {
  it('바뀐 칸만 (문서 하나), 안내의 되돌리기', async () => {
    seed();
    render(<Host initial={{ sid: SID, date: DAY, id: 'e1' }} />);
    expect(textInput().value).toBe('협의회');
    expect(q('[data-event-attr="forward"]')).toBeChecked();
    type('협의회 2');
    await save();
    expect(lastOps()).toHaveLength(1);
    expect(lastOps()[0]).toMatchObject({ type: 'patch', at: { id: 'e1' }, changes: { text: '협의회 2' } });
    expect(Object.keys((lastOps()[0] as { changes: object }).changes)).toEqual(['text']);
    expect(q('[data-toast-action="되돌리기"]')).not.toBeNull();
  });

  it('바뀐 것이 없으면 쓰지 않는다', async () => {
    seed();
    render(<Host initial={{ sid: SID, date: DAY, id: 'e1' }} />);
    await save();
    expect(written.batches).toHaveLength(0);
  });

  it('날짜를 바꾸면 안내 줄 → 옮기고 저장 = date만, 되돌리기는 날짜만', async () => {
    seed();
    render(<Host initial={{ sid: SID, date: DAY, id: 'e1' }} />);
    fireEvent.change(q('[data-event-date]'), { target: { value: '2026-10-12' } });
    expect(q('[data-event-move-note]')).not.toBeNull();
    expect(q('[data-event-save]').textContent).toBe('옮기고 저장');
    type('협의회 (미룸)');
    await save();
    expect(lastOps()[0]).toMatchObject({ changes: { text: '협의회 (미룸)', date: '2026-10-12' } });
    expect(document.querySelector('[data-toast]')?.textContent).toContain('10/8(목) → 10/12(월)');
    await act(async () => void (await undoLast(SID)));
    expect(lastOps()).toEqual([{ type: 'patch', at: { sid: SID, coll: 'items', id: 'e1' }, changes: { date: DAY }, before: { date: '2026-10-12' } }]);
  });

  it('그대로 두기 = 원래 날짜', () => {
    seed();
    render(<Host initial={{ sid: SID, date: DAY, id: 'e1' }} />);
    fireEvent.click(q('[data-event-date-next]'));
    fireEvent.click(q('[data-event-move-keep]'));
    expect(document.querySelector('[data-event-move-note]')).toBeNull();
  });

  it('알림 창 - 1430을 적어 저장하면 칸에만 담고, 일정을 저장할 때 걸린다', async () => {
    seed();
    render(<Host initial={{ sid: SID, date: DAY, id: 'e1' }} />);
    fireEvent.click(q('[data-event-alarm-open]'));
    fireEvent.change(q('[data-alarm-time]'), { target: { value: '1430' } });
    await act(async () => fireEvent.click(q('[data-alarm-save]')));
    expect(document.querySelector('[data-alarm-window]')).toBeNull();
    expect(written.batches).toHaveLength(0);
    await save();
    expect(lastOps()[0]).toMatchObject({ changes: { time: '14:30' } });
  });

  it('손대기 전에는 다른 기기에서 고친 것을 따라가고, 손댔으면 덮지 않는다', () => {
    seed();
    render(<Host initial={{ sid: SID, date: DAY, id: 'e1' }} />);
    act(() => applyBase(SID, 'items', new Map([['e1', { ...ev1, text: '다른 기기' }]])));
    expect(textInput().value).toBe('다른 기기');
    type('내가 적는 중');
    act(() => applyBase(SID, 'items', new Map([['e1', { ...ev1, text: '또 다른 기기' }]])));
    expect(textInput().value).toBe('내가 적는 중');
  });

  it('두 기기 (P14-6 ■3): 손대는 동안 다른 기기가 시각을 바꿨으면 저장은 내가 바꾼 글만 - 시각을 되돌리지 않는다', async () => {
    seed();
    render(<Host initial={{ sid: SID, date: DAY, id: 'e1' }} />);
    type('협의회 (장소 바뀜)');
    act(() => applyBase(SID, 'items', new Map([['e1', { ...ev1, time: '14:00' }]])));
    await save();
    expect((lastOps()[0] as { changes: Record<string, unknown> }).changes).toEqual({ text: '협의회 (장소 바뀜)' });
  });

  it('두 기기: 같은 글을 다른 기기도 바꿨으면 묻고, 취소면 적지 않는다', async () => {
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false);
    seed();
    render(<Host initial={{ sid: SID, date: DAY, id: 'e1' }} />);
    type('내 글');
    act(() => applyBase(SID, 'items', new Map([['e1', { ...ev1, text: '휴대폰 글' }]])));
    const before = written.batches.length;
    await save();
    expect(ask).toHaveBeenCalledTimes(1);
    expect(written.batches.length).toBe(before);
    ask.mockRestore();
  });

  it('삭제 = 지운 표시 하나', async () => {
    seed();
    render(<Host initial={{ sid: SID, date: DAY, id: 'e1' }} />);
    await act(async () => fireEvent.click(q('[data-event-delete]')));
    expect(lastOps()).toEqual([{ type: 'remove', at: { sid: SID, coll: 'items', id: 'e1' } }]);
  });

  it('저장이 안 되면 칸을 닫지 않고 적은 것을 둔다', async () => {
    const { patch } = await import('../../data/repo');
    vi.mocked(patch).mockRejectedValueOnce(new Error('막힘'));
    seed();
    render(<Host initial={{ sid: SID, date: DAY, id: 'e1' }} />);
    type('못 적은 글');
    await save();
    expect(close).not.toHaveBeenCalled();
    expect(textInput().value).toBe('못 적은 글');
    expect(anyWindowUnsaved()).toBe(true);
  });

  it('지운 일정은 고치지 않는다', () => {
    seed(new Map([['e1', { ...ev1, deletedAt: t }]]));
    render(<Host initial={{ sid: SID, date: DAY, id: 'e1' }} />);
    expect(q('[data-event-missing]').textContent).toContain('지운 일정');
    expect(q('[data-event-save]')).toBeDisabled();
  });
});

describe('저장하는 동안 친 글 (P22-2)', () => {
  it('칸에 남고 저장 안 한 고침이 되며, 앞 저장이 쓰던 글 보관을 지우지 않는다', async () => {
    seed();
    const { unmount } = render(<Host initial={{ sid: SID, date: DAY, id: 'e1' }} />);
    type('협의회 고침');
    let release = () => {};
    written.hold = new Promise<void>((r) => (release = r));
    fireEvent.click(q('[data-event-save]'));
    type('협의회 고침 그새 친 글');
    await act(async () => {
      release();
      await written.hold;
      // 저장 도우미의 await 사슬이 끝나기를 기다린다
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(textInput().value).toBe('협의회 고침 그새 친 글');
    expect(anyWindowUnsaved()).toBe(true);
    unmount();
    await waitFor(async () => {
      const kept = await readDraft<{ text: string }>('me', `event:${SID}:e1`);
      expect(kept?.value.text).toBe('협의회 고침 그새 친 글');
    });
    await wipeDrafts('me');
  });
});

describe('기간 (끝 날 줄)', () => {
  it("'📆 끝 날'을 눌러 끝 날을 고르면 한 문서의 기간 일정 (주말 빼기 기본), 날 수를 보인다", async () => {
    seed();
    render(<Host initial={{ sid: SID, date: '2026-10-14' }} />);
    expect(document.querySelector('[data-event-period-row]')).toBeNull();
    fireEvent.click(q('[data-event-period-open]'));
    fireEvent.change(q('[data-event-end]'), { target: { value: '2026-10-20' } });
    expect(q('[data-event-period-count]').dataset.eventPeriodCount).toBe('5');
    expect(q('[data-event-period-count]').textContent).toContain('주말·공휴일 2일 빼고');
    type('기말고사');
    await save();
    expect(created()).toMatchObject({ date: '2026-10-14', endDate: '2026-10-20', workdays: true, text: '기말고사' });
  });

  it('시작 날을 옮기면 기간을 통째로 (끝 날이 따라간다)', async () => {
    seed(new Map([['p', { ...ev1, date: '2026-10-14', endDate: '2026-10-20', workdays: true }]]));
    render(<Host initial={{ sid: SID, date: '2026-10-14', id: 'p' }} />);
    expect(q('[data-event-period-row]')).not.toBeNull();
    fireEvent.click(q('[data-event-date-next]'));
    expect((q('[data-event-end]') as HTMLInputElement).value).toBe('2026-10-21');
    expect(q('[data-event-move-note]').textContent).toContain('~10/21');
    await save();
    expect((lastOps()[0] as { changes: object }).changes).toEqual({ date: '2026-10-15', endDate: '2026-10-21' });
    // 되돌리기 = 자리 칸 모두 (끝 날도)
    await act(async () => {
      await undoLast();
    });
    expect((lastOps()[0] as { changes: object }).changes).toEqual({ date: '2026-10-14', endDate: '2026-10-20' });
  });

  it("'기간' 속성 라벨을 고른 새 일정 칸은 끝 날 줄을 펴 둔다", () => {
    labels.set('per', { ...base, kind: 'event', name: '기간', color: 'indigo', parentId: null, order: 'z0', props: { calendar: false, period: true } });
    seed();
    render(<Host initial={{ sid: SID, date: DAY }} />);
    expect(document.querySelector('[data-event-period-row]')).toBeNull();
    fireEvent.click(q('[data-label-pick="per"]'));
    expect(q('[data-event-period-row]')).not.toBeNull();
    labels.delete('per');
  });

  it('삭제는 어디까지 묻는다 (그 칸을 연 날 기준)', async () => {
    seed(new Map([['p', { ...ev1, date: '2026-10-14', endDate: '2026-10-20', workdays: true }]]));
    render(<Host initial={{ sid: SID, date: '2026-10-16', id: 'p' }} />);
    fireEvent.click(q('[data-event-delete]'));
    expect(q('[data-scope-choice="after"]').textContent).toContain('3일');
    await act(async () => fireEvent.click(q('[data-scope-choice="only"]')));
    expect((lastOps()[0] as { changes: object }).changes).toEqual({ skipDates: ['2026-10-16'] });
  });

  it("수정 칸 아래 '📝 이은 메모' - 이은 메모가 있을 때만, 새 일정 칸에는 없다 (12-16)", () => {
    seed(
      new Map<string, Record<string, unknown>>([
        ['e1', { ...ev1, linkIds: ['m1'] }],
        ['e2', { ...ev1, text: '다른 일', order: 'a6' }],
        ['m1', { ...base, kind: 'note', text: '상담 준비\n자료 출력', labelIds: [], order: 'a0', linkIds: ['e1'] }],
      ]),
    );
    const { unmount } = render(<Host initial={{ sid: SID, date: DAY, id: 'e1' }} />);
    expect(q('[data-event-memos]').dataset.eventMemos).toBe('1');
    expect(q('[data-event-memo-open="m1"]').textContent).toContain('상담 준비');
    unmount();
    render(<Host initial={{ sid: SID, date: DAY, id: 'e2' }} />);
    expect(document.querySelector('[data-event-memos]')).toBeNull();
  });
});

describe('반복 (끝 날 줄의 요일 - P10-1)', () => {
  it("'📆 끝 날' → 끝 날 + 요일 → 그 요일만 반복: 반복 문서 + 날마다 항목 한 묶음, 칸은 첫 항목의 수정 칸", async () => {
    seed();
    render(<Host initial={{ sid: SID, date: '2026-10-14' }} />);
    fireEvent.click(q('[data-event-period-open]'));
    // 요일을 안 고르면 기간 (요일 칩은 모두 꺼져 있다)
    expect(q('[data-event-recur-row]').dataset.eventRecurRow).toBe('none');
    expect(q('[data-recur-day="3"]').getAttribute('aria-pressed')).toBe('false');
    fireEvent.change(q('[data-event-end]'), { target: { value: '2026-11-03' } });
    expect(q('[data-event-period-count]')).not.toBeNull();
    fireEvent.click(q('[data-recur-day="2"]'));
    expect(q('[data-event-recur-row]').dataset.eventRecurRow).toBe('weekly');
    // 반복이면 기간 날 수·주말 빼기는 숨고 반복 날 수
    expect(document.querySelector('[data-event-period-count]')).toBeNull();
    expect(document.querySelector('[data-event-workdays]')).toBeNull();
    expect(q('[data-recur-count]').dataset.recurCount).toBe('3');
    type('학년 협의회');
    await save();
    const ops = lastOps();
    expect(ops).toHaveLength(4);
    expect(ops[0]).toMatchObject({ type: 'create', at: { coll: 'series' }, data: { rule: { freq: 'weekly', interval: 1, weekdays: [2] }, start: '2026-10-14', until: '2026-11-03', count: 3 } });
    const firstItem = ops[1] as Extract<WriteOp, { type: 'create' }>;
    expect(firstItem.data).toMatchObject({ date: '2026-10-20', text: '학년 협의회', seriesIndex: 0, seriesId: ops[0].at.id });
    expect(shown.params).toEqual({ sid: SID, date: '2026-10-20', id: firstItem.at.id });
    expect(q('[data-toast]').textContent).toContain('반복 일정 3개를 만들었습니다');
  });

  it("단축키 '반복 일정'으로 연 새 칸은 끝 날 줄을 펴고 시작 날 요일을 골라 둔다 (매주)", () => {
    seed();
    render(<Host initial={{ sid: SID, date: '2026-10-14', recur: true }} />);
    expect(q('[data-event-recur-row]').dataset.eventRecurRow).toBe('weekly');
    expect(q('[data-recur-day="3"]').getAttribute('aria-pressed')).toBe('true');
  });

  it('마지막 요일을 풀면 다시 기간, ✕는 끝 날과 반복을 함께 뗀다', () => {
    seed();
    render(<Host initial={{ sid: SID, date: '2026-10-14', recur: true }} />);
    fireEvent.click(q('[data-recur-day="3"]'));
    expect(q('[data-event-recur-row]').dataset.eventRecurRow).toBe('none');
    fireEvent.click(q('[data-recur-day="5"]'));
    fireEvent.click(q('[data-event-end-clear]'));
    expect(document.querySelector('[data-event-period-row]')).toBeNull();
    fireEvent.click(q('[data-event-period-open]'));
    expect(q('[data-event-recur-row]').dataset.eventRecurRow).toBe('none');
  });

  it("'더 보기' - 격주·매월 n일 (다시 누르면 매주·기간으로)", () => {
    seed();
    render(<Host initial={{ sid: SID, date: '2026-10-14' }} />);
    fireEvent.click(q('[data-event-period-open]'));
    expect(document.querySelector('[data-recur-kind]')).toBeNull();
    fireEvent.click(q('[data-recur-more]'));
    fireEvent.click(q('[data-recur-kind="biweekly"]'));
    expect(q('[data-recur-day="3"]').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(q('[data-recur-kind="biweekly"]'));
    expect(q('[data-event-recur-row]').dataset.eventRecurRow).toBe('weekly');
    // 편 '더 보기'는 그대로
    fireEvent.click(q('[data-recur-kind="monthDay"]'));
    expect(q('[data-recur-mday="14"]').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(q('[data-recur-kind="monthDay"]'));
    expect(q('[data-event-recur-row]').dataset.eventRecurRow).toBe('none');
  });

  it('매월 29~31일·다섯째 주는 없는 달을 건너뛴다고 알린다 (P14-7)', () => {
    seed();
    render(<Host initial={{ sid: SID, date: '2026-10-14' }} />);
    fireEvent.click(q('[data-event-period-open]'));
    fireEvent.click(q('[data-recur-more]'));
    fireEvent.click(q('[data-recur-kind="monthDay"]'));
    expect(document.querySelector('[data-recur-skip-note]')).toBeNull();
    fireEvent.click(q('[data-recur-mday="31"]'));
    fireEvent.click(q('[data-recur-mday="30"]'));
    expect(q('[data-recur-skip-note]').textContent).toBe('30·31일이 없는 달은 건너뜁니다.');
    fireEvent.click(q('[data-recur-kind="monthWeek"]'));
    expect(document.querySelector('[data-recur-skip-note]')).toBeNull();
    fireEvent.change(q('[data-recur-week]'), { target: { value: '5' } });
    expect(q('[data-recur-skip-note]').textContent).toBe('다섯째 주가 없는 달은 건너뜁니다.');
  });

  it('주말 빼기 토~일 기간은 0일이 아니라 이틀 (모두 쉬는 날이라 빼지 않는다 - P14-7)', () => {
    seed(new Map([['p', { ...ev1, date: '2026-10-31', endDate: '2026-11-01', workdays: true }]]));
    render(<Host initial={{ sid: SID, date: '2026-10-31', id: 'p' }} />);
    expect(q('[data-event-period-count]').dataset.eventPeriodCount).toBe('2');
    expect(q('[data-event-period-count]').textContent).toContain('모두 쉬는 날이라 빼지 않습니다');
  });

  it('고치는 일정의 끝 날 줄에는 요일 칩이 없다 (반복은 새 일정에서)', () => {
    seed(new Map([['p', { ...ev1, date: '2026-10-14', endDate: '2026-10-20', workdays: true }]]));
    render(<Host initial={{ sid: SID, date: '2026-10-14', id: 'p' }} />);
    expect(q('[data-event-period-row]')).not.toBeNull();
    expect(document.querySelector('[data-event-recur-row]')).toBeNull();
  });

  it('끝 날이 없으면 저장하지 않고 알린다', async () => {
    seed();
    render(<Host initial={{ sid: SID, date: '2026-10-14', recur: true }} />);
    type('협의회');
    await save();
    expect(written.batches).toEqual([]);
    expect(q('[data-toast]').textContent).toContain('끝나는 날');
  });

  it("빠른 입력 '격주 금' 칩 → 반복 줄을 편다 (글에서 뺀다)", () => {
    seed();
    render(<Host initial={{ sid: SID, date: '2026-10-14' }} />);
    type('동아리 격주 금');
    fireEvent.click(q('[data-quick-chip="recur"]'));
    expect(q('[data-event-recur-row]').dataset.eventRecurRow).toBe('biweekly');
    expect(q('[data-recur-kind="biweekly"]').getAttribute('aria-pressed')).toBe('true');
    expect(q('[data-recur-day="5"]').getAttribute('aria-pressed')).toBe('true');
    expect(textInput().value).toBe('동아리');
  });

  describe('반복 일정 고치기·지우기', () => {
    const mk = (id: string, date: string, i: number) => [id, { ...ev1, date, text: '협의회', seriesId: 's1', seriesIndex: i, order: 'a0' }] as const;
    const seedSeries = () => {
      seed(new Map([mk('a', '2026-10-06', 0), mk('b', '2026-10-13', 1), mk('c', '2026-10-20', 2)]));
      trackColl(SID, 'series');
      applyBase(SID, 'series', new Map([['s1', { ...base, rule: { freq: 'weekly', interval: 1, weekdays: [2] }, start: '2026-10-06', until: '2026-10-20', template: { text: '협의회', labelIds: ['fwd'] } }]]));
      setStatus(SID, 'series', 'live');
    };

    it('반복 정보, 고치면 어디까지 묻고 - 이 날부터 = 그 항목들 + template (한 묶음)', async () => {
      seedSeries();
      render(<Host initial={{ sid: SID, date: '2026-10-13', id: 'b' }} />);
      expect(q('[data-event-series-info]').textContent).toContain('매주 화');
      expect(q('[data-event-series-info]').textContent).toContain('3개 가운데 2번째');
      type('학년 협의회');
      await save();
      expect(written.batches).toEqual([]);
      expect(q('[data-scope-choice="after"]').textContent).toContain('2개');
      await act(async () => fireEvent.click(q('[data-scope-choice="after"]')));
      expect(lastOps().map((o) => o.at.id)).toEqual(['b', 'c', 's1']);
      expect(document.querySelector('[data-scope-window]')).toBeNull();
    });

    it('이 일정만 = 그 문서 하나', async () => {
      seedSeries();
      render(<Host initial={{ sid: SID, date: '2026-10-13', id: 'b' }} />);
      type('보강');
      await save();
      await act(async () => fireEvent.click(q('[data-scope-choice="only"]')));
      expect(lastOps()).toHaveLength(1);
      expect((lastOps()[0] as { changes: object }).changes).toEqual({ text: '보강' });
    });

    it('삭제 → 어디까지 (반복) - 전부 = 항목 모두 + 반복 문서', async () => {
      seedSeries();
      render(<Host initial={{ sid: SID, date: '2026-10-13', id: 'b' }} />);
      fireEvent.click(q('[data-event-delete]'));
      expect(q('[data-scope-choice="all"]').textContent).toContain('3개');
      await act(async () => fireEvent.click(q('[data-scope-choice="all"]')));
      expect(lastOps().map((o) => `${o.type}:${o.at.id}`)).toEqual(['remove:a', 'remove:b', 'remove:c', 'remove:s1']);
    });
  });
});

describe('겹쳐 보기 중 칸 머리 (P17-2)', () => {
  afterEach(() => {
    useSpaceOverlay.setState({ uid: null, sids: [] });
    useSpaceChoice.setState({ uid: null, sid: null, known: [] });
    useMySpaces.setState({ groups: [], loaded: false });
  });
  it("겹쳐 보지 않으면 '· 개인' 글자, 겹쳐 보면 그 칸 공간의 색 칩 (새 일정은 주 공간)", () => {
    seed();
    useMySpaces.setState({ groups: [{ id: 'g_a', name: '협의회', ownerId: 'me', members: {} }], loaded: true });
    render(<Host initial={{ sid: SID, date: DAY }} />);
    expect(q('[data-event-panel]').textContent).toContain('일정 · 개인');
    expect(document.querySelector('[data-event-panel-space]')).toBeNull();
    act(() => useSpaceOverlay.setState({ uid: 'me', sids: ['g_a'] }));
    expect(q('[data-event-panel-space]').dataset.eventPanelSpace).toBe(SID);
    expect(textWithGlyphs(q('[data-event-panel-space]'))).toBe('🔒 개인');
    expect(q('[data-event-panel]').textContent).not.toContain('일정 · 개인');
  });
  it('그룹 칸은 👥 공유 · 그룹 이름 (그룹이 주 공간, 개인을 겹쳐 볼 때)', () => {
    useMySpaces.setState({ groups: [{ id: 'g_a', name: '협의회', ownerId: 'me', members: {} }], loaded: true });
    useSpaceChoice.setState({ uid: 'me', sid: 'g_a', known: [] });
    useSpaceOverlay.setState({ uid: 'me', sids: ['u_me'] });
    trackColl('g_a', 'items');
    setStatus('g_a', 'items', 'live');
    render(<Host initial={{ sid: 'g_a', date: DAY }} />);
    expect(textWithGlyphs(q('[data-event-panel-space]'))).toBe('👥 공유 · 협의회');
  });
});
