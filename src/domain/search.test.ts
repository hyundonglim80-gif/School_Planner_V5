// 검색 셈 - 갈래·기간(메모는 만든 날)·빈 검색어 = 모두·표 칸 글·첨부는 파일마다·날짜 내림차순
import { describe, expect, it } from 'vitest';
import { lessonSpan, scopeRange, SEARCH_KINDS, searchItems, searchLessons, sortNearToday, wantsData, wantsHelp, type SearchKind, type Searchable } from './search';
import type { LessonSource } from './lessons';

const ts = (d: string) => new Date(`${d}T09:00:00`).getTime();
const items: Searchable[] = [
  { id: 'e1', kind: 'event', date: '2026-10-08', text: '현장체험학습 안내' },
  { id: 'e2', kind: 'event', date: '2026-09-28', endDate: '2026-10-02', text: '중간고사 기간' },
  { id: 'j1', kind: 'note', date: '2026-10-07', text: '상담 기록', tables: [{ rows: [{ cells: [{ v: '현장체험' }, { v: '버스' }] }] }] },
  { id: 'm1', kind: 'note', date: null, text: '현장체험 준비물', createdAt: ts('2026-10-01'), attachments: [{ name: '안내문.pdf', url: 'u1' }, { name: '사진.png' }] },
  { id: 'm2', kind: 'note', date: null, text: '날짜 모르는 메모' },
  { id: 'x', kind: 'other', date: '2026-10-08', text: '현장체험' },
];
const q = (term: string, kinds: SearchKind[] = [], range: { start: string; end: string } | null = null) => searchItems(items, { term, kinds: new Set(kinds), range });

describe('검색', () => {
  it('글·표 칸 글에서 (대소문자 무시), 날짜 내림차순, 메모는 만든 날', () => {
    expect(q('현장체험').map((h) => `${h.kind}:${h.key}:${h.date}`)).toEqual(['event:e1:2026-10-08', 'journal:j1:2026-10-07', 'memo:m1:2026-10-01', 'attachment:m1#0:2026-10-01', 'attachment:m1#1:2026-10-01']);
  });

  it('메모 제목에서도 찾는다 (10-26 - 제목이 없으면 첫 줄은 글에 있다)', () => {
    const notes: Searchable[] = [
      { id: 't1', kind: 'note', date: null, title: '학부모 상담', text: '준비할 것' },
      { id: 't2', kind: 'note', date: null, text: '학부모 상담 메모\n둘째 줄' },
      { id: 't3', kind: 'note', date: null, title: '견학', text: '버스', attachments: [{ name: '명단.xlsx' }] },
    ];
    const find = (term: string, kinds: SearchKind[] = []) => searchItems(notes, { term, kinds: new Set(kinds), range: null }).map((h) => h.key);
    expect(find('상담')).toEqual(['t1', 't2']);
    expect(find('견학', ['attachment'])).toEqual(['t3#0']);
  });

  it('갈래 고르기 - 첨부만이면 파일마다 (붙은 곳)', () => {
    const hits = q('', ['attachment']);
    expect(hits.map((h) => [h.key, h.file?.name, h.where])).toEqual([
      ['m1#0', '안내문.pdf', 'memo'],
      ['m1#1', '사진.png', 'memo'],
    ]);
    expect(q('안내문', ['attachment']).map((h) => h.key)).toEqual(['m1#0']);
  });

  it('빈 검색어 = 그 기간의 모든 것, 기간 일정은 걸치면, 만든 날 모르는 메모는 남긴다', () => {
    const hits = q('', ['event', 'journal', 'memo'], { start: '2026-10-01', end: '2026-10-31' });
    expect(hits.map((h) => h.key)).toEqual(['e1', 'j1', 'm1', 'e2', 'm2']);
    expect(q('', ['event'], { start: '2026-10-03', end: '2026-10-31' }).map((h) => h.key)).toEqual(['e1']);
  });

  it('날짜 링크 여럿인 메모 (P10-3): 기간 안의 가장 늦은 날로, 하나도 없으면 빠진다', () => {
    const many: Searchable[] = [{ id: 'n2', kind: 'note', date: '2026-09-01', dates: ['2026-09-01', '2026-10-05', '2026-11-02'], text: '이은 메모' }];
    const find = (range: { start: string; end: string } | null) => searchItems(many, { term: '이은', kinds: new Set(), range }).map((h) => `${h.key}:${h.date}`);
    expect(find(null)).toEqual(['n2:2026-11-02']);
    expect(find({ start: '2026-10-01', end: '2026-10-31' })).toEqual(['n2:2026-10-05']);
    expect(find({ start: '2026-12-01', end: '2026-12-31' })).toEqual([]);
  });

  it('기간: 학년도(1~2월은 지난해)·해당 주(월~금)·해당 월', () => {
    expect(scopeRange('all', '2026-10-08', { start: '', end: '' })).toBeNull();
    expect(scopeRange('year', '2027-01-10', { start: '', end: '' })).toEqual({ start: '2026-03-01', end: '2027-02-28' });
    expect(scopeRange('week', '2026-10-08', { start: '', end: '' })).toEqual({ start: '2026-10-05', end: '2026-10-09' });
    expect(scopeRange('month', '2026-02-10', { start: '', end: '' })).toEqual({ start: '2026-02-01', end: '2026-02-28' });
    expect(scopeRange('custom', '2026-10-08', { start: '2026-01-01', end: '2026-01-31' })).toEqual({ start: '2026-01-01', end: '2026-01-31' });
  });
});

describe('검색 항목 (P91 - 비고 칩을 빼고 설명서)', () => {
  it('칩 차례 - 비고는 수업에 합치고 설명서는 맨 끝', () => {
    expect(SEARCH_KINDS.map((k) => k.label)).toEqual(['메모', '일정', '수업', '조사표', '첨부파일', '설명서']);
  });

  it('설명서 줄은 전체·설명서를 고른 때만, 자료는 설명서만 고르면 찾지 않는다', () => {
    const k = (...a: SearchKind[]) => new Set(a);
    expect([wantsHelp(k()), wantsHelp(k('help')), wantsHelp(k('memo')), wantsHelp(k('memo', 'help'))]).toEqual([true, true, false, true]);
    expect([wantsData(k()), wantsData(k('help')), wantsData(k('memo')), wantsData(k('memo', 'help'))]).toEqual([true, false, true, true]);
  });
});

describe('수업 찾기 (계산한 수업 칸 - P6-1)', () => {
  const src: LessonSource = {
    timetables: [{ id: 't', from: '2026-10-05', to: '2026-10-09', grid: { '1': { '1': '과학' }, '2': { '1': '국어' } } }],
    days: { '2026-10-06': { periods: { '2': { memo: '과학실 실험', supplies: '비커' } } } },
    count: 2,
  };
  const q = (term: string, kinds: SearchKind[] = [], range: { start: string; end: string } | null = null) => ({ term, kinds: new Set(kinds), range });

  it('과목에서 찾는다, 날짜 내림차순 - 비고는 찾지 않는다 (P91-2 - 이은 메모로 옮긴다)', () => {
    expect(searchLessons(src, q('과학')).map((h) => [h.kind, h.date, h.n, h.text])).toEqual([['lesson', '2026-10-05', 1, '과학']]);
    expect(searchLessons(src, q('비커'))).toEqual([]);
  });

  it('갈래·기간으로 거르고, 전체 기간은 시간표·수업 칸이 있는 범위', () => {
    expect(searchLessons(src, q('과학', ['event']))).toEqual([]);
    // 설명서만 고르면 수업은 없다 (P91)
    expect(searchLessons(src, q('과학', ['lesson'])).map((h) => h.kind)).toEqual(['lesson']);
    expect(searchLessons(src, q('과학', ['help']))).toEqual([]);
    expect(searchLessons(src, q('', [], { start: '2026-10-06', end: '2026-10-06' })).map((h) => h.text)).toEqual(['국어']);
    expect(lessonSpan(src)).toEqual({ start: '2026-10-05', end: '2026-10-09' });
    expect(lessonSpan({ timetables: [], days: {}, count: 6 })).toBeNull();
  });
});

describe('sortNearToday (P99-1 - 오늘에서 가까운 차례)', () => {
  it('오늘 → 지난 날(늦은 날부터) → 앞날(이른 날부터) → 날짜 모르는 것', () => {
    const rows = [
      { id: 'next-year', date: '2027-02-26' },
      { id: 'no-date', date: null },
      { id: 'yesterday', date: '2026-12-18' },
      { id: 'tomorrow', date: '2026-12-20' },
      { id: 'today', date: '2026-12-19' },
      { id: 'march', date: '2026-03-02' },
    ];
    expect(sortNearToday(rows, '2026-12-19').map((r) => r.id)).toEqual(['today', 'yesterday', 'march', 'tomorrow', 'next-year', 'no-date']);
  });
  it('같은 날은 들어온 차례 그대로', () => {
    const rows = [
      { id: 'a', date: '2026-12-19' },
      { id: 'b', date: '2026-12-19' },
      { id: 'c', date: '2026-12-25' },
      { id: 'd', date: '2026-12-25' },
    ];
    expect(sortNearToday(rows, '2026-12-19').map((r) => r.id)).toEqual(['a', 'b', 'c', 'd']);
  });
});
