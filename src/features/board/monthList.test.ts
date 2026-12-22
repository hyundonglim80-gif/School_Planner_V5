// 한눈에 첫 칸 목록 - 그 달 '달력' 일정을 날짜 차례로 (기간은 그 달 안 첫날, 같은 날이면 기간 먼저)
import { describe, expect, it, vi } from 'vitest';
import { Timestamp } from 'firebase/firestore';
import { labelTreeOf, type Docs } from '../../data/select';
import { spaceTone } from '../../domain/spaceColor';
import { calendarEvents } from '../month/calendarEvents';
import { gcalShownList } from '../../domain/gcalShow';
import { centerScrollTop, gcalRowDateLabel, gcalRowMark, listAnchorDay, mergeMonthList, monthCalendarList, monthGcalList, rowDateLabel, rowMark, shiftMonth } from './monthList';

vi.mock('../../data/firebase', () => ({ auth: {}, db: {} }));

const t = new Timestamp(1, 0);
const base = { deletedAt: null, updatedAt: t, v: 1, createdAt: 0, authorId: 'me', labelIds: [] as string[] };
const labels = {
  off: { id: 'off', ...base, kind: 'event', name: '개인', color: 'red', parentId: null, order: 'a1', props: { calendar: false } },
} as unknown as Docs<'labels'>;
const items = {
  a: { id: 'a', ...base, kind: 'event', date: '2026-11-12', text: '현장체험', order: 'a1' },
  b: { id: 'b', ...base, kind: 'event', date: '2026-11-12', text: '같은 날 둘째', order: 'a2' },
  c: { id: 'c', ...base, kind: 'event', date: '2026-11-03', text: '개인 - 달력 끔', labelIds: ['off'], order: 'a0' },
  d: { id: 'd', ...base, kind: 'event', date: '2026-10-28', endDate: '2026-11-02', text: '앞 달에서 걸친 기간', order: 'a0' },
  e: { id: 'e', ...base, kind: 'event', date: '2026-11-12', endDate: '2026-11-13', text: '같은 날 시작한 기간', order: 'a9' },
  f: { id: 'f', ...base, kind: 'event', date: '2026-10-27', text: '달력 칸에는 보이는 앞 달 날', order: 'a0' },
  g: { id: 'g', ...base, kind: 'event', date: '2026-11-30', endDate: '2026-12-02', text: '다음 달로 걸친 기간', order: 'a0' },
  h: { id: 'h', ...base, kind: 'event', date: '2026-12-01', text: '다음 달', order: 'a0' },
} as unknown as Docs<'items'>;

// 월요일부터 달력 칸 = 2026-10-26 ~ 12-06
const tree = labelTreeOf(labels, 'event');

describe('그 달 달력 일정 목록', () => {
  it('그 달만 날짜 차례 - 기간은 그 달 안 첫날, 같은 날이면 기간 먼저, 달력을 끈 것은 없다', () => {
    const cal = calendarEvents(items, '2026-10-26', '2026-12-06', tree);
    const rows = monthCalendarList(cal, '2026-11-01', '2026-11-30');
    expect(rows.map((r) => [r.ev.id, r.day])).toEqual([
      ['d', '2026-11-01'],
      ['e', '2026-11-12'],
      ['a', '2026-11-12'],
      ['b', '2026-11-12'],
      ['g', '2026-11-30'],
    ]);
    expect(rows.map(rowDateLabel)).toEqual(['10/28~11/2', '11/12~11/13', '11/12', '11/12', '11/30~12/2']);
  });

  it('겹친 공간 것은 같은 날 주 공간 것 뒤에', () => {
    const gItems = { g1: { id: 'g1', ...base, kind: 'event', date: '2026-11-12', text: '그룹 하루', order: 'a0' } } as unknown as Docs<'items'>;
    const space = { sid: 'g_a', name: '3학년', tone: spaceTone('g_a'), items: gItems, tree: labelTreeOf({} as Docs<'labels'>, 'event') };
    const cal = calendarEvents(items, '2026-10-26', '2026-12-06', tree, [space]);
    const ids = monthCalendarList(cal, '2026-11-01', '2026-11-30').map((r) => r.ev.id);
    expect(ids).toEqual(['d', 'e', 'a', 'b', 'g1', 'g']);
    expect(cal.spaceOf.get(monthCalendarList(cal, '2026-11-01', '2026-11-30')[4].ev)).toBe(space);
  });
});

describe('달 옮기기 (한눈에 달 칸 ◀▶)', () => {
  it('해를 넘는다', () => {
    expect(shiftMonth('2026-11', 1)).toBe('2026-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(shiftMonth('2027-02', 0)).toBe('2027-02');
    expect(shiftMonth('2026-03', -14)).toBe('2025-01');
  });
});

describe('줄 바탕 - 오늘 · 보는 주 (P35 11-13 사용자 요청)', () => {
  // 보는 주 = 2026-11-09(월) ~ 11-15(일), 오늘 = 11-12(목)
  const week = ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15'];
  const cal = calendarEvents(items, '2026-10-26', '2026-12-06', tree);
  const rows = monthCalendarList(cal, '2026-11-01', '2026-11-30');
  const markOf = (id: string, today = '2026-11-12') => rowMark(rows.find((r) => r.ev.id === id)!, week, today);

  it('오늘 일정 = today (기간은 오늘이 든 것), 보는 주 = week, 그 밖 = 없음', () => {
    expect(markOf('a')).toBe('today');
    expect(markOf('e')).toBe('today');
    expect(markOf('d')).toBeNull();
    expect(markOf('g')).toBeNull();
    // 오늘이 다른 날이면 그 주 일정은 week
    expect(markOf('a', '2026-11-20')).toBe('week');
    expect(markOf('e', '2026-11-20')).toBe('week');
  });

  it('보는 주에 걸친 기간도 week - 주말 빼기 기간은 쉬는 날만 걸치면 아니다', () => {
    const its = {
      p: { id: 'p', ...base, kind: 'event', date: '2026-11-05', endDate: '2026-11-09', text: '앞 주에서 월요일까지', order: 'a0' },
      w: { id: 'w', ...base, kind: 'event', date: '2026-11-14', endDate: '2026-11-16', workdays: true, text: '토~월, 주말 빼기', order: 'a1' },
    } as unknown as Docs<'items'>;
    const c2 = calendarEvents(its, '2026-10-26', '2026-12-06', tree);
    const r2 = monthCalendarList(c2, '2026-11-01', '2026-11-30');
    expect(rowMark(r2.find((r) => r.ev.id === 'p')!, week, '2026-11-20')).toBe('week');
    expect(rowMark(r2.find((r) => r.ev.id === 'w')!, week, '2026-11-20')).toBeNull();
    // 오늘이 기간의 쉬는 날(토)이면 오늘 일정이 아니다
    expect(rowMark(r2.find((r) => r.ev.id === 'w')!, week, '2026-11-14')).toBeNull();
  });
});

describe('구글 캘린더 일정 줄 (P36-4)', () => {
  const gcal = gcalShownList(
    [
      { id: 'g1', cal: 'c', title: '연수', allDay: false, start: '2026-11-12T15:00', end: '2026-11-12T17:00' },
      { id: 'g2', cal: 'c', title: '출장', allDay: true, start: '2026-10-30', end: '2026-11-04' },
      { id: 'g3', cal: 'c', title: '첫날', allDay: true, start: '2026-11-01', end: '2026-11-02' },
      { id: 'g4', cal: 'c', title: '다음 달', allDay: true, start: '2026-12-01', end: '2026-12-02' },
    ],
    [{ id: 'c', name: '학교', color: '#0b8043' }],
  );
  const cal = calendarEvents(items, '2026-10-26', '2026-12-06', tree, [], gcal);

  it('그 달 하루짜리 + 걸친 여러 날(그 달 안 첫날 자리) - 같은 날이면 여러 날 먼저, 다음 달 것은 없다', () => {
    const g = monthGcalList(cal, '2026-11-01', '2026-11-30');
    expect(g.map((r) => [r.g.ev.id, r.day, r.endDate])).toEqual([
      ['g2', '2026-11-01', '2026-11-03'],
      ['g3', '2026-11-01', undefined],
      ['g1', '2026-11-12', undefined],
    ]);
    expect(gcalRowDateLabel(g[0])).toBe('10/30~11/3');
    expect(gcalRowDateLabel(g[2])).toBe('11/12');
  });

  it('앱 줄과 날짜 차례로 섞는다 - 같은 날은 앱 것 먼저', () => {
    const merged = mergeMonthList(monthCalendarList(cal, '2026-11-01', '2026-11-30'), monthGcalList(cal, '2026-11-01', '2026-11-30'));
    expect(merged.map((e) => (e.row ? e.row.ev.id : `g:${e.gcal!.g.ev.id}`))).toEqual(['d', 'g:g2', 'g:g3', 'e', 'a', 'b', 'g:g1', 'g']);
  });

  it('줄 바탕 - 오늘 = today, 보는 주 = week (여러 날은 첫날~끝날)', () => {
    const [trip, , talk] = monthGcalList(cal, '2026-11-01', '2026-11-30');
    const week = ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15'];
    expect(gcalRowMark(talk, week, '2026-11-12')).toBe('today');
    expect(gcalRowMark(talk, week, '2026-11-20')).toBe('week');
    expect(gcalRowMark(trip, week, '2026-10-31')).toBe('today');
    expect(gcalRowMark(trip, week, '2026-11-20')).toBeNull();
  });
});

describe('오늘 일정이 목록 가운데쯤 (P109)', () => {
  it('맞출 날 - 그 달에 오늘이 들면 오늘, 아니면 고른 날이 그 달이면 고른 날, 둘 다 아니면 없음', () => {
    expect(listAnchorDay('2026-12', '2026-12-22', '2026-12-05')).toBe('2026-12-22');
    expect(listAnchorDay('2027-01', '2026-12-22', '2027-01-15')).toBe('2027-01-15');
    expect(listAnchorDay('2027-02', '2026-12-22', '2027-01-15')).toBeNull();
    // 'YYYY-MM'이 같은 앞글자여도 다른 달은 아니다
    expect(listAnchorDay('2026-1', '2026-12-22', '2026-12-22')).toBeNull();
  });

  // 줄 하나 = 30px, 틈 없이 - 날짜를 차례로
  const boxes = (days: string[]) => days.map((day, i) => ({ day, top: i * 30, bottom: i * 30 + 30 }));
  const days = ['2026-12-01', '2026-12-03', '2026-12-08', '2026-12-10', '2026-12-15', '2026-12-22', '2026-12-22', '2026-12-24', '2026-12-28', '2026-12-30'];

  it('그날 줄 묶음의 가운데를 목록 가운데에', () => {
    // 12/22 두 줄 = 150~210, 가운데 180 - 보이는 높이 120이면 120
    expect(centerScrollTop(boxes(days), '2026-12-22', 120)).toBe(120);
  });

  it('위쪽이면 0보다 작게 가지 않는다', () => {
    expect(centerScrollTop(boxes(days), '2026-12-01', 120)).toBe(0);
  });

  it('그날 줄이 없으면 그날이 들 자리(다음 날 첫 줄 위)를 가운데에', () => {
    // 12/20 → 12/22 첫 줄 위 150
    expect(centerScrollTop(boxes(days), '2026-12-20', 100)).toBe(100);
    // 끝보다 뒤 → 마지막 줄 아래 300
    expect(centerScrollTop(boxes(days), '2026-12-31', 100)).toBe(250);
  });

  it('그날 줄이 보이는 높이보다 많으면 그날 첫 줄을 맨 위에', () => {
    expect(centerScrollTop(boxes(days), '2026-12-22', 50)).toBe(150);
  });

  it('줄이 없으면 0', () => {
    expect(centerScrollTop([], '2026-12-22', 100)).toBe(0);
  });
});
