// 주간·한눈에 요일 카드 - 일정을 처음 받는 중이면 빈 날도 '일정을 받는 중…' (P32-2), 받은 뒤 빈 날은 '일정이 없습니다.'
//   P104: 끝낸 일정은 아래로(끝내지 않은 것 → ↪ 따라오는 것 → 겹친 공간 것 → 끝낸 것) · 일정 줄 = 한 줄 목록, ▶ = 그 줄만 펴기(이 기기에)
//   P106: 끝낸 것 앞 '▼ 완료 n' 줄 - 누르면 접기·펴기(하루 일정 칸과 같은 값 useEventDoneFold)
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import WeekDayCard, { type WeekDayCardProps } from './WeekDayCard';
import type { ItemDoc } from '../events/eventOps';
import type { OverlaySpace } from '../../data/select';
import { useEntryOpen } from '../notes/entryOpen';
import { useEventDoneFold } from '../day/dayView';

vi.mock('../../data/firebase', () => ({ auth: {}, db: {} }));

const nothing = () => {};
const props: WeekDayCardProps = {
  date: '2026-10-12',
  today: '2026-10-12',
  events: [],
  noteCount: 0,
  showEvents: true,
  labelsOf: () => [],
  pickedIds: new Set(),
  multiOn: false,
  onOpenDay: nothing,
  onAdd: nothing,
  onOpenNotes: nothing,
  onEventClick: nothing,
  onToggleDone: nothing,
  onDelete: nothing,
  onOpenLinks: nothing,
};

describe('요일 카드 일정 줄 - 받는 중 (P32-2)', () => {
  it('처음 받는 중이면 받는 중', () => {
    const { container } = render(<WeekDayCard {...props} eventsWaiting />);
    const box = container.querySelector('[data-week-events-waiting]');
    expect(box?.textContent).toBe('일정을 받는 중…');
  });

  it('받은 뒤 빈 날은 지금처럼 일정이 없습니다', () => {
    const { container } = render(<WeekDayCard {...props} />);
    expect(container.querySelector('[data-week-events-waiting]')).toBeNull();
    expect(container.textContent).toContain('일정이 없습니다.');
  });
});

const DAY = '2026-10-12';
const ev = (id: string, more: Record<string, unknown> = {}) =>
  ({ id, kind: 'event', date: DAY, text: `일정 ${id} 아주 긴 글이라 한 줄에 다 들지 않는다`, labelIds: [], order: id, deletedAt: null, v: 1, createdAt: 0, ...more }) as unknown as ItemDoc;
const space = { sid: 'g_1', name: '그룹', tone: {}, items: new Map(), tree: { byId: new Map(), roots: [] } } as unknown as OverlaySpace;
const rowIds = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('[data-week-event]')].map((e) => e.dataset.weekEvent);

describe('요일 카드 일정 - 끝낸 것은 아래로 (P104)', () => {
  afterEach(() => useEntryOpen.setState({ open: {} }));

  it('끝내지 않은 것 → ↪ 따라오는 것 → 겹친 공간 것 → 끝낸 것 → 겹친 공간의 끝낸 것 (각 무리 안은 차례 그대로)', () => {
    const events = [ev('a', { done: true }), ev('b'), ev('c', { done: true }), ev('d')];
    const overlay = [ev('o1', { done: true }), ev('o2')];
    const { container } = render(<WeekDayCard {...props} events={events} carried={[ev('f', { date: '2026-10-09' })]} overlay={overlay} spaceOf={(e) => (e.id.startsWith('o') ? space : undefined)} />);
    expect(rowIds(container)).toEqual(['b', 'd', 'f', 'o2', 'a', 'c', 'o1']);
    expect(container.querySelector('[data-week-event="f"]')?.getAttribute('data-week-carried')).toBe('1');
    expect(container.querySelector('[data-week-event="o2"]')?.getAttribute('data-event-space')).toBe('g_1');
    // 수는 그대로 (그날 것 + 따라오는 것)
    expect(container.querySelector('[data-week-count]')?.getAttribute('data-week-count')).toBe('5');
  });

  it('기간 일정은 그날 끝냈는지로 (다른 날 끝낸 것은 위에)', () => {
    const period = ev('p', { endDate: '2026-10-14', doneDates: ['2026-10-13'] });
    const periodDone = ev('q', { endDate: '2026-10-14', doneDates: [DAY] });
    const { container } = render(<WeekDayCard {...props} events={[periodDone, period, ev('z')]} />);
    expect(rowIds(container)).toEqual(['p', 'z', 'q']);
  });
});

describe('요일 카드 일정 - 한 줄 목록 · ▶ 펴기 (P104)', () => {
  afterEach(() => useEntryOpen.setState({ open: {} }));

  it('처음은 한 줄 (글 말줄임) - ▶를 누르면 그 줄만 펴고, 일정 칸은 열지 않는다', () => {
    const onEventClick = vi.fn();
    const { container } = render(<WeekDayCard {...props} events={[ev('a'), ev('b')]} onEventClick={onEventClick} />);
    const row = (id: string) => container.querySelector<HTMLElement>(`[data-week-event="${id}"]`)!;
    const text = (id: string) => row(id).querySelector<HTMLElement>('[data-week-event-text]')!;
    expect(row('a').dataset.weekEventOpen).toBe('0');
    expect(text('a').className).toContain('truncate');
    expect(text('a').title).toContain('아주 긴 글');
    fireEvent.click(row('a').querySelector('[data-week-event-expand="a"]')!);
    expect(onEventClick).not.toHaveBeenCalled();
    expect(row('a').dataset.weekEventOpen).toBe('1');
    expect(row('a').querySelector('[data-week-event-expand]')?.getAttribute('aria-expanded')).toBe('true');
    expect(text('a').className).not.toContain('truncate');
    expect(row('b').dataset.weekEventOpen).toBe('0');
    // 이 기기에 기억 (하루 목록 줄 ▶와 같은 곳 - 일정 id)
    expect(useEntryOpen.getState().open.a).toBe(true);
    fireEvent.click(row('a').querySelector('[data-week-event-expand="a"]')!);
    expect(row('a').dataset.weekEventOpen).toBe('0');
    expect(useEntryOpen.getState().open.a).toBe(false);
  });

  it('펴 둔 일정은 다시 그려도 편 채 (겹친 공간 것도 ▶)', () => {
    useEntryOpen.setState({ open: { o2: true } });
    const { container } = render(<WeekDayCard {...props} overlay={[ev('o2')]} spaceOf={() => space} />);
    expect(container.querySelector<HTMLElement>('[data-week-event="o2"]')?.dataset.weekEventOpen).toBe('1');
  });

  it('글을 누르면 그대로 일정 칸 (줄 누르기)', () => {
    const onEventClick = vi.fn();
    const { container } = render(<WeekDayCard {...props} events={[ev('a')]} onEventClick={onEventClick} />);
    fireEvent.click(container.querySelector('[data-week-event-text]')!);
    expect(onEventClick).toHaveBeenCalledTimes(1);
  });
});

describe('요일 칸 완료 줄 접기 (P106)', () => {
  afterEach(() => useEventDoneFold.setState({ folded: false }));
  const fold = (c: HTMLElement) => c.querySelector<HTMLElement>('[data-week-done-fold]');

  it('끝낸 것 앞에 완료 n 줄 - 누르면 끝낸 것(겹친 공간 것도)을 접고, 다시 누르면 편다 · 카드 누르기(그날 열기)는 오지 않는다', () => {
    const onOpenDay = vi.fn();
    const events = [ev('a', { done: true }), ev('b')];
    const { container } = render(<WeekDayCard {...props} onOpenDay={onOpenDay} events={events} overlay={[ev('o1', { done: true })]} spaceOf={() => space} />);
    const row = fold(container)!;
    expect(row.dataset.weekDoneFold).toBe(DAY);
    expect(row.dataset.weekDoneCount).toBe('2');
    expect(row.dataset.weekDoneFolded).toBe('0');
    // 차례: 끝내지 않은 것 → 완료 줄 → 끝낸 것
    const order = [...container.querySelectorAll<HTMLElement>('[data-week-event], [data-week-done-fold]')].map((e) => e.dataset.weekEvent ?? 'fold');
    expect(order).toEqual(['b', 'fold', 'a', 'o1']);
    fireEvent.click(row);
    expect(onOpenDay).not.toHaveBeenCalled();
    expect(useEventDoneFold.getState().folded).toBe(true);
    expect(rowIds(container)).toEqual(['b']);
    expect(fold(container)?.dataset.weekDoneFolded).toBe('1');
    expect(fold(container)?.getAttribute('aria-expanded')).toBe('false');
    // 수는 그대로 (그날 것 + 따라오는 것)
    expect(container.querySelector('[data-week-count]')?.getAttribute('data-week-count')).toBe('2');
    fireEvent.click(fold(container)!);
    expect(rowIds(container)).toEqual(['b', 'a', 'o1']);
  });

  it('하루 일정 칸에서 접어 둔 값을 따른다 · 끝낸 것이 없으면 줄이 없다', () => {
    useEventDoneFold.setState({ folded: true });
    const { container } = render(<WeekDayCard {...props} events={[ev('a', { done: true }), ev('b')]} />);
    expect(rowIds(container)).toEqual(['b']);
    expect(fold(container)?.dataset.weekDoneFolded).toBe('1');
    const other = render(<WeekDayCard {...props} date="2026-10-13" events={[ev('c', { date: '2026-10-13' })]} />);
    expect(fold(other.container)).toBeNull();
  });
});
