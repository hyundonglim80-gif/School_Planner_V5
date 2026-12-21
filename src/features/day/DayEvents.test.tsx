// 하루 일정 칸 - 그날 일정만·카드(라벨 칩·⏰·기한·🔗)·완료(☐·칩)·순서(▲▼ = 문서 하나)·받는 중·고치는 일정 짚기
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { Timestamp } from 'firebase/firestore';
import { useNav } from '../../app/nav';
import { useCommonSettings } from '../../app/prefs';
import { useWindows } from '../../app/windows';
import { setPastRowOpen } from '../events/forward';
import { applyBase, resetMirrorStore, setStatus, trackColl } from '../../data/mirror/store';
import { useSession } from '../../data/session';
import { useMySpaces, useSpaceChoice, useSpaceOverlay } from '../../data/spaceChoice';
import { useMulti } from '../events/multi';
import { useFocusTarget } from '../search/focus';
import { spaceHue } from '../../domain/spaceColor';
import { undoCount } from '../../data/undo';
import type { WriteOp } from '../../data/repo';
import DayEvents from './DayEvents';
import { useDayView, useEventDoneFold, useGcalFold } from './dayView';
import { gcalShownList } from '../../domain/gcalShow';
import { setCardCols } from '../../app/cardCols';
import { useEntryOpen } from '../notes/entryOpen';

vi.mock('../../data/firebase', () => ({ auth: {}, db: {} }));
// 그날 구글 캘린더 일정 (P107 접기 시험만 채운다 - 받는 몫·IndexedDB 없이)
const gcal = vi.hoisted(() => ({ list: [] as unknown[] }));
vi.mock('../gcal/gcalView', async (orig) => {
  const real = await orig<typeof import('../gcal/gcalView')>();
  return { ...real, useGcalShown: () => gcal.list };
});
// 일정 칸 열기는 그대로 하되 무엇으로 열었는지 본다 (창 목록은 이 시험에 등록하지 않는다)
const opened = vi.hoisted(() => ({ calls: [] as unknown[] }));
vi.mock('../events/open', async (orig) => {
  const real = await orig<typeof import('../events/open')>();
  return { ...real, openEventPanel: vi.fn((p: unknown) => (opened.calls.push(p), real.openEventPanel(p as never))) };
});
const written = vi.hoisted(() => ({ batches: [] as WriteOp[][] }));
vi.mock('../../data/repo', async (orig) => {
  const real = await orig<typeof import('../../data/repo')>();
  const record = async (ops: WriteOp[]) => {
    written.batches.push(ops);
    // 되돌리기 자리 (비어 있지 않으면 Ctrl+Z 더미에 쌓인다)
    return ops;
  };
  return {
    ...real,
    batch: vi.fn(record),
    patch: vi.fn((at, changes, before) => record([real.writeOp.patch(at, changes, before)])),
    remove: vi.fn((at) => record([real.writeOp.remove(at)])),
  };
});

const SID = 'u_me';
const DAY = '2026-10-08';
const t = new Timestamp(1, 0);
const base = { deletedAt: null, updatedAt: t, v: 1, createdAt: 0, authorId: 'me' };
const labels = new Map<string, Record<string, unknown>>([
  ['L1', { ...base, kind: 'event', name: '회의', color: 'blue', parentId: null, order: 'a0', props: { forward: true } }],
]);
const ev = (id: string, order: string, more: Record<string, unknown> = {}) => [
  id,
  { ...base, kind: 'event', date: DAY, text: `일정 ${id}`, labelIds: [], order, ...more },
] as const;
const items = new Map<string, Record<string, unknown>>([
  ev('a', 'a0', { labelIds: ['L1', 'gone'], time: '09:30', due: '2026-10-10', linkIds: ['x', 'y'] }),
  ev('b', 'a1', { done: true, doneAt: 5 }),
  ev('c', 'a2'),
  ev('other', 'a0', { date: '2026-10-09' }),
  ['note', { ...base, kind: 'note', date: DAY, text: '기록', labelIds: [], order: 'a0' }],
  ['del', { ...base, kind: 'event', date: DAY, text: '지운 것', labelIds: [], order: 'a3', deletedAt: t }],
]);

const q = (s: string) => document.querySelector<HTMLElement>(s);
const qa = (s: string) => [...document.querySelectorAll<HTMLElement>(s)];
const cards = () => qa('[data-event-card]').map((c) => c.dataset.eventCard);

function seed(status: 'live' | 'loading' = 'live', docs = items) {
  for (const [coll, d] of [
    ['labels', labels],
    ['items', docs],
  ] as const) {
    trackColl(SID, coll);
    applyBase(SID, coll, d);
    setStatus(SID, coll, status);
  }
}

beforeEach(() => {
  // 오늘 = DAY (이월은 오늘에 따라 고른다)
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 9, 8, 12));
  useCommonSettings.setState({ forwardDays: 14 });
  resetMirrorStore();
  setPastRowOpen(false);
  written.batches = [];
  opened.calls = [];
  gcal.list = [];
  useWindows.setState({ windows: [] });
  document.body.innerHTML = '';
  useSession.setState({ loading: false, user: { uid: 'me', email: '', displayName: '', photoURL: '' } });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('하루 일정 칸', () => {
  it('그날의 일정만 차례대로 (기록·다른 날·지운 것은 빼고 - 끝낸 것은 아래로), 수와 카드', () => {
    seed();
    render(<DayEvents date={DAY} />);
    expect(cards()).toEqual(['a', 'c', 'b']);
    expect(q('[data-event-count]')?.textContent).toBe('3');
    const a = q('[data-event-card="a"]')!;
    // 모르는 라벨은 칩을 그리지 않는다
    expect([...a.querySelectorAll<HTMLElement>('[data-event-chip]')].map((c) => c.dataset.eventChip)).toEqual(['L1']);
    expect(a.querySelector('[data-event-alarm]')?.textContent).toContain('09:30');
    expect(a.querySelector('[data-due-badge]')).not.toBeNull();
    expect(a.querySelector('[data-event-links]')?.textContent).toContain('2');
    // 끝낸 일정은 칩 앞에 ✓ - 줄긋기·☐ 없음 (P10-1)
    const b = q('[data-event-card="b"]')!;
    expect(b.dataset.eventDone).toBe('1');
    expect(b.querySelector('[data-event-done-chip]')?.getAttribute('data-event-done-chip')).toBe('1');
    expect(b.querySelector('[data-event-done-chip] [data-event-check]')?.textContent).toBe('✓');
    expect(b.querySelector('[data-event-text]')?.className).not.toContain('line-through');
    expect(document.querySelector('input[type="checkbox"]')).toBeNull();
    // 끝내지 않은 일정에는 ✓가 없다
    expect(a.querySelector('[data-event-check]')).toBeNull();
  });

  it('완료 칩 = 완료 (done·doneAt만 - 문서 하나), 안내 없이 Ctrl+Z 더미에', async () => {
    seed();
    render(<DayEvents date={DAY} />);
    const before = undoCount(SID);
    await act(async () => fireEvent.click(q('[data-event-card="c"] [data-event-done-chip]')!));
    expect(written.batches).toHaveLength(1);
    const [op] = written.batches[0];
    expect(op).toMatchObject({ type: 'patch', at: { sid: SID, coll: 'items', id: 'c' } });
    expect(Object.keys((op as { changes: object }).changes).sort()).toEqual(['done', 'doneAt']);
    expect(undoCount(SID)).toBe(before + 1);
    expect(q('[data-toast]')).toBeNull();
  });

  it('라벨 칩을 눌러도 완료, 끝낸 일정은 풀기', async () => {
    seed();
    render(<DayEvents date={DAY} />);
    await act(async () => fireEvent.click(q('[data-event-card="a"] [data-event-chip="L1"]')!));
    expect(written.batches[0][0]).toMatchObject({ changes: { done: true } });
    await act(async () => fireEvent.click(q('[data-event-card="b"] [data-event-done-chip]')!));
    expect(written.batches[1][0]).toMatchObject({ changes: { done: false, doneAt: undefined } });
    // 카드를 누른 것(수정 칸 열기)으로 번지지 않는다
    expect(useWindows.getState().windows).toEqual([]);
  });

  it('▲▼ = 옮긴 일정의 order 하나만, 맨 위 ▲·맨 아래 ▼는 꺼짐', async () => {
    seed();
    render(<DayEvents date={DAY} />);
    expect(q('[data-event-card="a"] [data-event-up]')).toBeDisabled();
    expect(q('[data-event-card="c"] [data-event-down]')).toBeDisabled();
    await act(async () => fireEvent.click(q('[data-event-card="c"] [data-event-up]')!));
    expect(written.batches).toHaveLength(1);
    expect(written.batches[0]).toHaveLength(1);
    const op = written.batches[0][0] as { at: { id: string }; changes: Record<string, string> };
    expect(Object.keys(op.changes)).toEqual(['order']);
  });

  it('사본도 서버 소식도 없으면 받는 중, 받았는데 없으면 비었다고', () => {
    seed('loading', new Map());
    const { unmount } = render(<DayEvents date={DAY} />);
    expect(q('[data-event-waiting]')).not.toBeNull();
    unmount();
    seed('live', new Map());
    render(<DayEvents date={DAY} />);
    expect(q('[data-event-empty]')).not.toBeNull();
  });

  it('고치는 일정은 짚는다 (열린 일정 칸)', () => {
    seed();
    useWindows.setState({ windows: [{ key: 1, id: 'event', params: { sid: SID, date: DAY, id: 'c' }, openedAt: 1, raisedAt: 1 }] });
    render(<DayEvents date={DAY} />);
    expect(q('[data-event-card="c"]')!.className).toContain('ring-primary');
    expect(q('[data-event-card="a"]')!.className).not.toContain('ring-primary');
  });

  it('⏰ 표시 = 알림 시각 창, 바꾸거나 끄면 곧바로 저장 (time만)', async () => {
    seed();
    render(<DayEvents date={DAY} />);
    fireEvent.click(q('[data-event-card="a"] [data-event-alarm]')!);
    await waitFor(() => expect(q('[data-alarm-time]')).not.toBeNull());
    fireEvent.change(q('[data-alarm-time]')!, { target: { value: '1000' } });
    await act(async () => fireEvent.click(q('[data-alarm-save]')!));
    expect(written.batches[0][0]).toMatchObject({ type: 'patch', at: { id: 'a' }, changes: { time: '10:00' } });
    fireEvent.click(q('[data-event-card="a"] [data-event-alarm]')!);
    await waitFor(() => expect(q('[data-alarm-off]')).not.toBeNull());
    await act(async () => fireEvent.click(q('[data-alarm-off]')!));
    expect(written.batches[1][0]).toMatchObject({ changes: { time: undefined } });
    expect(useWindows.getState().windows).toEqual([]);
  });

  it('🗑️ = 지운 표시 (확인 없이), 안내의 되돌리기·Ctrl+Z, 그 일정을 고치던 칸은 닫는다', async () => {
    seed();
    useWindows.setState({
      windows: [
        { key: 1, id: 'event', params: { sid: SID, date: DAY, id: 'c' }, openedAt: 1, raisedAt: 1 },
        { key: 2, id: 'event', params: { sid: SID, date: DAY, id: 'a' }, openedAt: 2, raisedAt: 2 },
      ],
    });
    render(<DayEvents date={DAY} />);
    await act(async () => fireEvent.click(q('[data-event-card="c"] [data-event-delete]')!));
    expect(written.batches[0]).toEqual([{ type: 'remove', at: { sid: SID, coll: 'items', id: 'c' } }]);
    expect(q('[data-toast]')?.textContent).toContain('일정을 삭제했습니다');
    expect(q('[data-toast-action="되돌리기"]')).not.toBeNull();
    expect(useWindows.getState().windows.map((w) => w.key)).toEqual([2]);
  });

  it('카드 / 목록 (#204): 머리 ☰ = 목록 - 휴대폰도 1열·글은 말줄임·첨부는 📎 n, 누르기·완료 칩은 카드와 같다, ▦ = 카드로 (이 기기에 기억)', async () => {
    useDayView.setState({ events: 'card' });
    const docs = new Map(items);
    docs.set('f', { ...base, kind: 'event', date: DAY, text: '첨부 일정', labelIds: [], order: 'a4', attachments: [{ name: 'a.pdf', url: 'https://x/a', type: 'file' }] });
    seed('live', docs);
    try {
      render(<DayEvents date={DAY} />);
      expect(q('[data-day-events]')?.dataset.eventView).toBe('card');
      expect(q('[data-event-card="f"] a[href="https://x/a"]')).not.toBeNull();
      fireEvent.click(q('[data-event-view-toggle="card"]')!);
      expect(useDayView.getState().events).toBe('list');
      expect(q('[data-day-events]')?.dataset.eventView).toBe('list');
      expect(cards()).toEqual(['a', 'c', 'f', 'b']);
      const grid = q('[data-event-card="a"]')!.parentElement!;
      expect(grid.className).toContain('grid-cols-1');
      expect(grid.className).not.toContain('grid-cols-2');
      expect(q('[data-event-card="a"] [data-event-text]')!.className).toContain('truncate');
      // 첨부는 수 하나 (그림·파일 링크는 수정 칸에서)
      expect(q('[data-event-card="f"] [data-event-files]')?.dataset.eventFiles).toBe('1');
      expect(q('[data-event-card="f"] a[href="https://x/a"]')).toBeNull();
      // 칩·🔗·▲▼·🗑️는 그대로
      expect(q('[data-event-card="a"] [data-event-links]')).not.toBeNull();
      expect(q('[data-event-card="a"] [data-event-up]')).not.toBeNull();
      expect(q('[data-event-card="a"] [data-event-delete]')).not.toBeNull();
      await act(async () => fireEvent.click(q('[data-event-card="c"] [data-event-done-chip]')!));
      expect(written.batches[0][0]).toMatchObject({ at: { id: 'c' }, changes: { done: true } });
      fireEvent.click(q('[data-event-card="c"] [data-event-text]')!);
      expect(opened.calls).toEqual([{ sid: SID, date: DAY, id: 'c' }]);
      fireEvent.click(q('[data-event-view-toggle="list"]')!);
      expect(useDayView.getState().events).toBe('card');
      expect(q('[data-event-card="a"] [data-event-files]')).toBeNull();
    } finally {
      useDayView.setState({ events: 'card' });
    }
  });

  it('목록 줄 맨 앞 ▶ = 그 줄만 카드처럼 펴기(글 전체·첨부 - 이 기기에 기억, 수정 칸은 열지 않음) · 카드 열을 고르면 그 수 (#206)', () => {
    useDayView.setState({ events: 'list' });
    useEntryOpen.setState({ open: {} });
    const docs = new Map(items);
    docs.set('f', { ...base, kind: 'event', date: DAY, text: '첨부 일정', labelIds: [], order: 'a4', attachments: [{ name: 'a.pdf', url: 'https://x/a', type: 'file' }] });
    seed('live', docs);
    try {
      render(<DayEvents date={DAY} />);
      expect(qa('[data-event-row-expand]')).toHaveLength(cards().length);
      expect(q('[data-event-card="f"] [data-event-files]')).not.toBeNull();
      fireEvent.click(q('[data-event-row-expand="f"]')!);
      expect(useEntryOpen.getState().open.f).toBe(true);
      expect(opened.calls).toEqual([]);
      expect(q('[data-event-row-expand="f"]')!.getAttribute('aria-expanded')).toBe('true');
      expect(q('[data-event-card="f"] [data-event-text]')!.className).not.toContain('truncate');
      expect(q('[data-event-card="f"] a[href="https://x/a"]')).not.toBeNull();
      expect(q('[data-event-card="f"] [data-event-files]')).toBeNull();
      // 다른 줄은 그대로 한 줄
      expect(q('[data-event-card="a"] [data-event-text]')!.className).toContain('truncate');
      fireEvent.click(q('[data-event-row-expand="f"]')!);
      expect(useEntryOpen.getState().open.f).toBe(false);
      expect(q('[data-event-card="f"] [data-event-text]')!.className).toContain('truncate');
      // 카드로 - ▶ 없음 · 카드 열 자동 = 휴대폰 2열·PC 1열, 고르면 어디서나 그 수
      fireEvent.click(q('[data-event-view-toggle="list"]')!);
      expect(q('[data-event-row-expand]')).toBeNull();
      const grid = () => q('[data-event-card="a"]')!.parentElement!.className;
      expect(grid()).toContain('grid-cols-2 sm:grid-cols-1');
      act(() => setCardCols('eventCols', 3));
      expect(grid()).toContain('grid-cols-3');
      expect(grid()).not.toContain('sm:grid-cols-1');
      // 목록은 늘 한 줄에 하나
      fireEvent.click(q('[data-event-view-toggle="card"]')!);
      expect(grid()).toContain('grid-cols-1');
      expect(grid()).not.toContain('grid-cols-3');
    } finally {
      useDayView.setState({ events: 'card' });
      setCardCols('eventCols', 0);
      useEntryOpen.setState({ open: {} });
    }
  });

  it("끝낸 일정은 '▼ 완료 n' 줄 아래로 (차례 값은 그대로) - ▲▼는 각 무리 안에서, 줄을 누르면 접고 편다 (이 기기에 기억)", async () => {
    useEventDoneFold.setState({ folded: false });
    const docs = new Map(items);
    docs.set('d2', { ...base, kind: 'event', date: DAY, text: '일정 d2', labelIds: [], order: 'a0a', done: true });
    seed('live', docs);
    try {
      render(<DayEvents date={DAY} />);
      expect(cards()).toEqual(['a', 'c', 'd2', 'b']);
      const fold = () => q('[data-event-done-fold]')!;
      expect(fold().dataset.eventDoneFold).toBe('open');
      expect(fold().dataset.eventDoneCount).toBe('2');
      expect(fold().textContent).toContain('완료');
      // 줄은 끝내지 않은 것 다음, 끝낸 것 앞
      const order = qa('[data-event-card], [data-event-done-fold]').map((e) => e.dataset.eventCard ?? 'fold');
      expect(order).toEqual(['a', 'c', 'fold', 'd2', 'b']);
      expect(fold().className).toContain('col-span-full');
      // 머리 수는 모두
      expect(q('[data-event-count]')?.textContent).toBe('4');
      // ▲▼: 끝내지 않은 것의 맨 아래 ▼·끝낸 것의 맨 위 ▲는 꺼짐 - 옮기면 그 무리 안에서 order 하나만
      expect(q('[data-event-card="c"] [data-event-down]')).toBeDisabled();
      expect(q('[data-event-card="d2"] [data-event-up]')).toBeDisabled();
      await act(async () => fireEvent.click(q('[data-event-card="b"] [data-event-up]')!));
      // 문서 하나 - 끝낸 두 일정끼리만 (끝내지 않은 것의 차례 값은 건드리지 않는다)
      expect(written.batches[0]).toHaveLength(1);
      const op = written.batches[0][0] as { at: { id: string }; changes: Record<string, string> };
      expect(['b', 'd2']).toContain(op.at.id);
      expect(Object.keys(op.changes)).toEqual(['order']);
      // 접기 - 끝낸 카드만 숨는다, 이 기기에 기억
      fireEvent.click(fold());
      expect(useEventDoneFold.getState().folded).toBe(true);
      expect(fold().dataset.eventDoneFold).toBe('closed');
      expect(fold().getAttribute('aria-expanded')).toBe('false');
      expect(cards()).toEqual(['a', 'c']);
      // Shift 범위 고르기도 보이는 것만
      fireEvent.click(q('[data-event-card="a"]')!, { ctrlKey: true });
      fireEvent.click(q('[data-event-card="c"]')!, { shiftKey: true });
      expect(useMulti.getState().picks.map((p) => p.id).sort()).toEqual(['a', 'c']);
      act(() => useMulti.setState({ on: false, picks: [], anchor: null }));
      fireEvent.click(fold());
      expect(useEventDoneFold.getState().folded).toBe(false);
      expect(cards()).toEqual(['a', 'c', 'd2', 'b']);
    } finally {
      useEventDoneFold.setState({ folded: false });
      useMulti.setState({ on: false, picks: [], anchor: null });
    }
  });

  it('끝낸 것이 없으면 완료 줄이 없다 · 접혀 있어도 끝내지 않은 것은 그대로', () => {
    useEventDoneFold.setState({ folded: true });
    const docs = new Map(items);
    docs.delete('b');
    seed('live', docs);
    try {
      render(<DayEvents date={DAY} />);
      expect(q('[data-event-done-fold]')).toBeNull();
      expect(cards()).toEqual(['a', 'c']);
    } finally {
      useEventDoneFold.setState({ folded: false });
    }
  });

  it('검색이 접힌 완료 줄 안의 일정을 짚으러 오면 그 동안만 편다 (기억한 값은 그대로)', () => {
    useEventDoneFold.setState({ folded: true });
    seed();
    try {
      render(<DayEvents date={DAY} />);
      expect(cards()).toEqual(['a', 'c']);
      // 끝내지 않은 일정을 짚으면 그대로 접힌 채
      act(() => useFocusTarget.setState({ target: { id: 'a', kind: 'event', date: DAY, at: 1 } }));
      expect(cards()).toEqual(['a', 'c']);
      act(() => useFocusTarget.setState({ target: { id: 'b', kind: 'event', date: DAY, at: 2 } }));
      expect(cards()).toEqual(['a', 'c', 'b']);
      expect(useEventDoneFold.getState().folded).toBe(true);
      // 줄을 누르면 지금 보이는 것의 반대(접기)를 기억한다
      fireEvent.click(q('[data-event-done-fold]')!);
      expect(cards()).toEqual(['a', 'c']);
      expect(useEventDoneFold.getState().folded).toBe(true);
    } finally {
      useEventDoneFold.setState({ folded: false });
      useFocusTarget.setState({ target: null });
    }
  });

  it('머리 맨 앞 칸 접기 ▼는 없다 (P107 12-21 사용자 - 칸은 늘 펼친 채) · + 추가·☰는 늘', () => {
    seed();
    render(<DayEvents date={DAY} />);
    expect(q('[data-event-collapse]')).toBeNull();
    expect(q('[data-event-add]')).not.toBeNull();
    expect(q('[data-event-view-toggle]')).not.toBeNull();
    expect(cards()).toEqual(['a', 'c', 'b']);
  });

  it("'▼ 📅 구글 캘린더 n' 줄을 누르면 구글 일정을 접고 편다 - 이 기기에 기억, 완료 줄과 따로 (P107)", async () => {
    gcal.list = gcalShownList(
      [{ id: 'g1', cal: 'c1', title: '학년 협의', allDay: false, start: '2026-10-08T15:00', end: '2026-10-08T16:00' }],
      [{ id: 'c1', name: '학교', color: '#0b8043' }],
    );
    useGcalFold.setState({ folded: false });
    useEventDoneFold.setState({ folded: false });
    seed();
    try {
      render(<DayEvents date={DAY} />);
      await waitFor(() => expect(q('[data-gcal-group]')).not.toBeNull());
      expect(q('[data-gcal-group]')!.getAttribute('data-gcal-fold')).toBe('open');
      expect(qa('[data-gcal-event]').length).toBe(1);
      fireEvent.click(q('[data-gcal-group]')!);
      expect(useGcalFold.getState().folded).toBe(true);
      expect(qa('[data-gcal-event]').length).toBe(0);
      // 줄과 수는 남는다 · 앱 일정·완료 줄은 그대로
      expect(q('[data-gcal-group-count]')!.getAttribute('data-gcal-group-count')).toBe('1');
      expect(useEventDoneFold.getState().folded).toBe(false);
      expect(cards()).toEqual(['a', 'c', 'b']);
      expect(localStorage.getItem('sp5-gcal-fold')).toContain('"folded":true');
      fireEvent.click(q('[data-gcal-group]')!);
      expect(qa('[data-gcal-event]').length).toBe(1);
      expect(useGcalFold.getState().folded).toBe(false);
    } finally {
      useGcalFold.setState({ folded: false });
    }
  });
});

describe('이월 (계산 - DESIGN 5-1)', () => {
  const carriedItems = new Map<string, Record<string, unknown>>([
    ...items,
    // 10/5 이월 라벨·끝내지 않음 → 오늘 칸에 따라온다
    ev('f1', 'b0', { date: '2026-10-05', labelIds: ['L1'] }),
    // 이월 기간(14일) 밖이지만 이미 따라오던 것
    ev('f2', 'a5', { date: '2026-09-01', labelIds: ['L1'], carrying: true }),
    // 끝낸 것·이월 아닌 것·기간 밖 처음 것은 따라오지 않는다
    ev('done', 'a6', { date: '2026-10-05', labelIds: ['L1'], done: true }),
    ev('plain', 'a7', { date: '2026-10-05' }),
    ev('old', 'a8', { date: '2026-09-01', labelIds: ['L1'] }),
  ]);

  it('오늘 칸: 오늘 것 아래에 따라오는 일정을 ↪ m/d부터 (수에 넣는다), 끝낸 것·이월 아닌 것·기간 밖 처음 것은 빼고', () => {
    seed('live', carriedItems);
    render(<DayEvents date={DAY} />);
    expect(cards()).toEqual(['a', 'c', 'f2', 'f1', 'b']);
    expect(q('[data-event-count]')?.textContent).toBe('5');
    expect(q('[data-event-card="f1"]')!.dataset.eventCarried).toBe('2026-10-05');
    expect(q('[data-event-card="f1"] [data-event-since]')?.textContent).toContain('10/5부터');
    expect(q('[data-event-card="a"] [data-event-since]')).toBeNull();
    // ▲▼는 각 무리 안에서 (따라오는 줄의 맨 위 ▲·오늘 것의 맨 아래 ▼는 꺼짐)
    expect(q('[data-event-card="f2"] [data-event-up]')).toBeDisabled();
    expect(q('[data-event-card="c"] [data-event-down]')).toBeDisabled();
  });

  it('오늘 칸에서 끝내면 오늘로 옮겨 적는다 (date·carriedFrom·carrying 걷기·order = 오늘 줄 맨 뒤 - 문서 하나)', async () => {
    seed('live', carriedItems);
    render(<DayEvents date={DAY} />);
    await act(async () => fireEvent.click(q('[data-event-card="f2"] [data-event-done-chip]')!));
    expect(written.batches).toHaveLength(1);
    const [op] = written.batches[0] as { at: { id: string }; changes: Record<string, unknown> }[];
    expect(op.at.id).toBe('f2');
    expect(op.changes).toMatchObject({ done: true, date: DAY, carriedFrom: '2026-09-01', carrying: undefined });
    expect(op.changes.order! > 'a2').toBe(true);
    // 따라오던 일정은 아직 끝내지 않았다 - 라벨 칩도 같은 길
    await act(async () => fireEvent.click(q('[data-event-card="f1"] [data-event-chip="L1"]')!));
    expect(written.batches[1][0]).toMatchObject({ changes: { done: true, date: DAY, carriedFrom: '2026-10-05' } });
    expect(Object.keys((written.batches[1][0] as { changes: object }).changes)).not.toContain('carrying');
  });

  it('지난 날 칸: 따라간 일정은 흐리게 → 오늘로 (누르면 오늘), 끝낸 것은 그대로', () => {
    seed('live', carriedItems);
    useNav.setState({ date: '2026-10-05' });
    render(<DayEvents date="2026-10-05" />);
    expect(cards()).toEqual(['plain', 'f1', 'done']);
    expect(q('[data-event-card="f1"]')!.dataset.eventAway).toBe('1');
    expect(q('[data-event-card="done"]')!.dataset.eventAway).toBeUndefined();
    expect(q('[data-event-card="plain"] [data-event-to-today]')).toBeNull();
    fireEvent.click(q('[data-event-card="f1"] [data-event-to-today]')!);
    expect(useNav.getState().date).toBe(DAY);
    // 오늘로 가기는 수정 칸을 열지 않는다
    expect(useWindows.getState().windows).toEqual([]);
  });

  it("오늘 칸 아래 '📥 지난 일정 N개' - 따라오지 않는 끝내지 않은 지난 일정, 처음엔 접힘·아무것도 고르지 않음", () => {
    seed('live', carriedItems);
    render(<DayEvents date={DAY} />);
    expect(q('[data-past-events]')?.dataset.pastEvents).toBe('1');
    expect(q('[data-past-toggle]')?.textContent).toContain('지난 일정 1개');
    expect(q('[data-past-list]')).toBeNull();
    fireEvent.click(q('[data-past-toggle]')!);
    expect(qa('[data-past-item]').map((e) => e.dataset.pastItem)).toEqual(['plain']);
    expect(q('[data-past-pick="plain"]')).not.toBeChecked();
    expect(q('[data-past-bring]')).toBeDisabled();
  });

  it('골라 오늘로 가져오기 = date·order만 (한 묶음), 안내의 되돌리기', async () => {
    seed('live', carriedItems);
    render(<DayEvents date={DAY} />);
    fireEvent.click(q('[data-past-toggle]')!);
    fireEvent.click(q('[data-past-pick="plain"]')!);
    expect(q('[data-past-bring]')?.textContent).toContain('(1)');
    await act(async () => fireEvent.click(q('[data-past-bring]')!));
    expect(written.batches).toHaveLength(1);
    const [op] = written.batches[0] as { at: { id: string }; changes: Record<string, string> }[];
    expect(op.at.id).toBe('plain');
    expect(Object.keys(op.changes).sort()).toEqual(['date', 'order']);
    expect(op.changes.date).toBe(DAY);
    expect(op.changes.order > 'a2').toBe(true);
    expect(q('[data-toast]')?.textContent).toContain('지난 일정 1개를 오늘로 가져왔습니다');
    expect(q('[data-toast-action="되돌리기"]')).not.toBeNull();
  });

  it('줄의 라벨(없으면 완료) = 완료만 (날짜는 그대로), 글 = 수정 칸', async () => {
    seed('live', carriedItems);
    render(<DayEvents date={DAY} />);
    fireEvent.click(q('[data-past-toggle]')!);
    expect(q('[data-past-complete="plain"]')?.textContent).toBe('완료');
    await act(async () => fireEvent.click(q('[data-past-complete="plain"]')!));
    expect(Object.keys((written.batches[0][0] as { changes: object }).changes).sort()).toEqual(['done', 'doneAt']);
    fireEvent.click(q('[data-past-open="plain"]')!);
    expect(opened.calls).toEqual([{ sid: SID, date: '2026-10-05', id: 'plain' }]);
  });

  it('지난 날 칸·지난 일정이 없으면 줄이 없다', () => {
    seed('live', carriedItems);
    const { unmount } = render(<DayEvents date="2026-10-05" />);
    expect(q('[data-past-events]')).toBeNull();
    unmount();
    resetMirrorStore();
    seed('live', items);
    render(<DayEvents date={DAY} />);
    expect(q('[data-past-events]')).toBeNull();
  });
});

describe('기간 일정 (한 문서 - DESIGN 5-3)', () => {
  // 10/7(수) ~ 10/13(화), 주말 빼기 → 7·8·9·12·13
  const span = new Map<string, Record<string, unknown>>([
    ...items,
    ev('p', 'a5', { date: '2026-10-07', endDate: '2026-10-13', workdays: true, doneDates: ['2026-10-07'] }),
  ]);

  it("날마다 '(k/n)', 주말에는 없다, 그날만 완료로 보인다", () => {
    seed('live', span);
    const { unmount } = render(<DayEvents date={DAY} />);
    expect(q('[data-event-card="p"] [data-event-period]')?.dataset.eventPeriod).toBe('2/5');
    expect(q('[data-event-card="p"]')!.dataset.eventDone).toBe('0');
    unmount();
    const r2 = render(<DayEvents date="2026-10-07" />);
    expect(q('[data-event-card="p"]')!.dataset.eventDone).toBe('1');
    r2.unmount();
    render(<DayEvents date="2026-10-10" />);
    expect(q('[data-event-card="p"]')).toBeNull();
  });

  it('완료 칩 = 그날만 (doneDates - 문서 하나)', async () => {
    seed('live', span);
    render(<DayEvents date={DAY} />);
    await act(async () => fireEvent.click(q('[data-event-card="p"] [data-event-done-chip]')!));
    expect(written.batches[0][0]).toMatchObject({ at: { id: 'p' }, changes: { doneDates: ['2026-10-07', DAY] } });
  });

  it('🗑️ = 어디까지 묻는다 - 이 날만 = 그날 빼기(skipDates), 전부 = 지운 표시', async () => {
    seed('live', span);
    render(<DayEvents date={DAY} />);
    fireEvent.click(q('[data-event-card="p"] [data-event-delete]')!);
    await waitFor(() => expect(q('[data-scope-window]')).not.toBeNull());

    expect(q('[data-scope-choice="after"]')?.textContent).toContain('4일');
    expect(q('[data-scope-choice="all"]')?.textContent).toContain('5일');
    expect(written.batches).toEqual([]);
    await act(async () => fireEvent.click(q('[data-scope-choice="only"]')!));
    expect(written.batches[0][0]).toMatchObject({ type: 'patch', at: { id: 'p' }, changes: { skipDates: [DAY] } });
    expect(q('[data-scope-window]')).toBeNull();
    expect(q('[data-toast]')?.textContent).toContain('하루를 기간에서 뺐습니다');
    fireEvent.click(q('[data-event-card="p"] [data-event-delete]')!);
    await waitFor(() => expect(q('[data-scope-choice="all"]')).not.toBeNull());
    await act(async () => fireEvent.click(q('[data-scope-choice="all"]')!));
    expect(written.batches[1]).toEqual([{ type: 'remove', at: { sid: SID, coll: 'items', id: 'p' } }]);
  });

  it('이 날부터 = 끝 날 당기기', async () => {
    seed('live', span);
    render(<DayEvents date="2026-10-12" />);
    fireEvent.click(q('[data-event-card="p"] [data-event-delete]')!);
    await waitFor(() => expect(q('[data-scope-choice="after"]')).not.toBeNull());
    await act(async () => fireEvent.click(q('[data-scope-choice="after"]')!));
    expect(written.batches[0][0]).toMatchObject({ changes: { endDate: '2026-10-09' } });
  });
});

describe('겹쳐 보기 (P17-2)', () => {
  const GA = 'g_a';
  // 같은 라벨 id(기본 라벨처럼)지만 그룹에서는 이름이 다르다 - 그 공간 트리로 그린다
  const gLabels = new Map<string, Record<string, unknown>>([['L1', { ...base, kind: 'event', name: '학년 행사', color: 'purple', parentId: null, order: 'a0' }]]);
  const gItems = new Map<string, Record<string, unknown>>([
    ['g1', { ...base, kind: 'event', date: DAY, text: '그룹 일정', labelIds: ['L1'], order: 'a0' }],
    ['g2', { ...base, kind: 'event', date: '2026-10-09', text: '다른 날', labelIds: [], order: 'a0' }],
  ]);
  beforeEach(() => {
    seed();
    for (const [coll, d] of [
      ['labels', gLabels],
      ['items', gItems],
    ] as const) {
      trackColl(GA, coll);
      applyBase(GA, coll, d);
      setStatus(GA, coll, 'live');
    }
    useMySpaces.setState({ groups: [{ id: GA, name: '3학년', ownerId: 'me', members: {} }], loaded: true });
    useSpaceChoice.setState({ uid: 'me', sid: null, known: [] });
    useSpaceOverlay.setState({ uid: 'me', sids: [GA] });
  });
  afterEach(() => {
    useSpaceOverlay.setState({ uid: null, sids: [] });
    useMySpaces.setState({ groups: [], loaded: false });
    useMulti.setState({ on: false, picks: [], anchor: null });
  });

  it('주 공간 것 아래에 공간마다 구분 줄 + 그 공간 그날 일정 (그 공간 라벨 · 머리 수는 주 공간 것만)', () => {
    render(<DayEvents date={DAY} />);
    expect(cards()).toEqual(['a', 'c', 'b', 'g1']);
    expect(q('[data-event-count]')!.dataset.eventCount).toBe('3');
    const group = q(`[data-overlay-group="${GA}"]`)!;
    expect(group.querySelector('[data-overlay-name]')!.textContent).toBe('👥 3학년');
    expect(group.querySelector<HTMLElement>('[data-overlay-count]')!.dataset.overlayCount).toBe('1');
    const card = q('[data-event-card="g1"]')!;
    expect(card.dataset.eventSpace).toBe(GA);
    // 공간 색 배경 (✓·점 대신 - 11-02 사용자), 주 공간 카드는 그대로
    expect(card.getAttribute('style')).toContain(`--color-${spaceHue(GA)}-100`);
    expect(q('[data-event-card="a"]')!.getAttribute('style')).toBeNull();
    expect(group.querySelector('[data-overlay-name]')!.getAttribute('style')).toContain(`--color-${spaceHue(GA)}-100`);
    expect(card.textContent).toContain('학년 행사');
    // 순서 바꾸기·지우기는 없다
    expect(card.querySelector('[data-event-up]')).toBeNull();
    expect(card.querySelector('[data-event-delete]')).toBeNull();
    expect(card.getAttribute('draggable')).toBeNull();
    expect(q('[data-event-card="a"]')!.dataset.eventSpace).toBeUndefined();
  });

  it('누르기 = 그 공간 칸 (Ctrl이어도 고르기에 들지 않는다) · 라벨 칩 = 그 공간에 완료 · 그 칸이 열리면 짚는다', async () => {
    render(<DayEvents date={DAY} />);
    fireEvent.click(q('[data-event-card="g1"] [data-event-text]')!, { ctrlKey: true });
    expect(opened.calls.at(-1)).toEqual({ sid: GA, date: DAY, id: 'g1' });
    expect(useMulti.getState().on).toBe(false);
    await act(async () => fireEvent.click(q('[data-event-card="g1"] [data-event-chip]')!));
    expect(written.batches.at(-1)!.map((o) => [o.at.sid, o.at.id])).toEqual([[GA, 'g1']]);
    act(() => useWindows.setState({ windows: [{ key: 1, id: 'event', params: { sid: GA, date: DAY, id: 'g1' }, openedAt: 1, raisedAt: 1 }] }));
    expect(q('[data-event-card="g1"]')!.className).toContain('ring-primary');
  });

  it('겹친 공간의 끝낸 일정도 그 공간 줄의 아래로, 완료 줄 수에 들고 접으면 숨는다', () => {
    applyBase(GA, 'items', new Map([...gItems, ['g0', { ...base, kind: 'event', date: DAY, text: '끝낸 그룹 일정', labelIds: [], order: 'Zz', done: true }]]));
    try {
      render(<DayEvents date={DAY} />);
      expect(cards()).toEqual(['a', 'c', 'b', 'g1', 'g0']);
      expect(q('[data-event-done-fold]')!.dataset.eventDoneCount).toBe('2');
      fireEvent.click(q('[data-event-done-fold]')!);
      expect(cards()).toEqual(['a', 'c', 'g1']);
      // 그 공간 수는 그대로
      expect(q(`[data-overlay-group="${GA}"] [data-overlay-count]`)!.dataset.overlayCount).toBe('2');
    } finally {
      useEventDoneFold.setState({ folded: false });
    }
  });

  it('여러 개 고르는 동안 겹친 일정은 눌러도 아무 일 없다', () => {
    render(<DayEvents date={DAY} />);
    fireEvent.click(q('[data-event-card="a"]')!, { ctrlKey: true });
    expect(useMulti.getState().on).toBe(true);
    const before = opened.calls.length;
    fireEvent.click(q('[data-event-card="g1"]')!);
    expect(opened.calls.length).toBe(before);
    expect(useMulti.getState().picks.map((p) => p.id)).toEqual(['a']);
  });

  it('주 공간 일정이 없어도 겹친 것은 보인다 (비었다는 글 없이)', () => {
    resetMirrorStore();
    seed('live', new Map());
    for (const [coll, d] of [
      ['labels', gLabels],
      ['items', gItems],
    ] as const) {
      trackColl(GA, coll);
      applyBase(GA, coll, d);
      setStatus(GA, coll, 'live');
    }
    render(<DayEvents date={DAY} />);
    expect(cards()).toEqual(['g1']);
    expect(q('[data-event-empty]')).toBeNull();
    expect(q('[data-event-count]')!.dataset.eventCount).toBe('0');
  });
});
