// 검색 (V4 components/SearchModal.tsx의 셈). V5는 서버를 기간마다 읽지 않고 기기 사본에서 치는 대로 찾는다(원칙 6) - 그리는 것은 features/search.
//   - 갈래: 메모(날짜를 단 메모 'journal'도 - P10-4)·일정·수업(과목 - P6-1 계산한 수업 칸, searchLessons · P91 '비고' 칩을 뺐다 - 수업 비고는 이은 메모로 옮겨 '메모'로 찾는다)·조사표(P7-4 - 제목·교과, searchEvals)·첨부파일·설명서(P91 - 자료가 아니라 검색 창 '⚙️ 기능' 묶음의 설명서 줄, features/search/FeatureHits). '전체'는 모두.
//   - 기간: 전체 기간(처음 값 - 날짜 제한 없음)·학년도·1학기·2학기·해당 월·해당 주(월~금)·해당 일·직접 지정 - 보고 있는 날 기준.
//     메모는 날짜 대신 만든 날로 거른다(만든 날을 모르면 남긴다 - V4). 기간 일정은 범위가 걸치면.
//   - 검색어가 비면(또는 '*') 고른 기간의 모든 것(V4). 메모 제목·글·붙인 표의 칸 글을 본다(대소문자 무시).
//   - 첨부파일: 파일 이름이나 붙어 있는 글이 걸리면 파일마다 한 건.
//   - 차례: 날짜 내림차순, 날짜를 모르는 메모는 맨 뒤.
import type { AttachmentLink } from '../data/types';
import { academicYearOf, addDays, formatDate, monthEnd, weekMonday } from './dateUtils';
import { lessonsOn, type LessonSource } from './lessons';
import { schoolYearSpan, semesterSpan, type SemesterConfig } from './semester';

export type LessonSearchKind = 'lesson';
export type SearchKind = 'memo' | 'event' | 'journal' | LessonSearchKind | 'evaluation' | 'attachment' | 'help';
export type SearchScope = 'all' | 'year' | 'sem1' | 'sem2' | 'month' | 'week' | 'day' | 'custom';

export const SEARCH_KINDS: ReadonlyArray<{ id: SearchKind; label: string }> = [
  { id: 'memo', label: '메모' },
  { id: 'event', label: '일정' },
  // 수업 = 과목 (P91 사용자 - '비고' 칩을 뺐다, 비고는 그 수업에 이은 메모로 옮겼다)
  { id: 'lesson', label: '수업' },
  { id: 'evaluation', label: '조사표' },
  // 첨부는 갈래가 아니라 '붙은 파일만 모아 보기' - 검색어를 비우고 이것만 고르면 그 기간의 파일이 한눈에 (V4)
  { id: 'attachment', label: '첨부파일' },
  // 설명서 주제 (P91 사용자 - 검색 창 맨 위 묶음의 설명서 줄을 켜고 끈다)
  { id: 'help', label: '설명서' },
];

/** 설명서 줄을 찾나 - '전체'이거나 설명서를 골랐을 때 */
export const wantsHelp = (kinds: ReadonlySet<SearchKind>): boolean => kinds.size === 0 || kinds.has('help');
/** 자료(메모·일정·수업·조사표·첨부)를 찾나 - 설명서만 고르면 아니다 */
export const wantsData = (kinds: ReadonlySet<SearchKind>): boolean => kinds.size === 0 || [...kinds].some((k) => k !== 'help');

export const SEARCH_SCOPES: ReadonlyArray<{ id: SearchScope; label: string }> = [
  { id: 'all', label: '전체 기간' },
  { id: 'year', label: '학년도 전체' },
  { id: 'sem1', label: '1학기' },
  { id: 'sem2', label: '2학기' },
  { id: 'month', label: '해당 월' },
  { id: 'week', label: '해당 주' },
  { id: 'day', label: '해당 일' },
  { id: 'custom', label: '직접 지정' },
];

export interface DateRange {
  start: string;
  end: string;
}

/** 고른 기간의 날짜 (전체 기간 = null). 학년도·학기는 보고 있는 날의 학년도(1~2월이면 지난해 3월부터 - V4) */
export function scopeRange(scope: SearchScope, date: string, custom: DateRange, sem?: SemesterConfig | null): DateRange | null {
  const year = academicYearOf(date);
  switch (scope) {
    case 'all':
      return null;
    case 'year':
      return schoolYearSpan(year);
    case 'sem1':
    case 'sem2':
      return semesterSpan(year, scope === 'sem1' ? 1 : 2, sem);
    case 'month': {
      const [y, m] = date.split('-').map(Number);
      return { start: `${date.slice(0, 7)}-01`, end: monthEnd(y, m) };
    }
    case 'week': {
      const mon = weekMonday(date);
      return { start: mon, end: addDays(mon, 4) };
    }
    case 'day':
      return { start: date, end: date };
    case 'custom':
      return custom;
  }
}

/** 찾을 수 있는 항목의 모양 (V5 items 문서에서 쓰는 칸만) */
export interface Searchable {
  id: string;
  kind: string;
  date?: string | null;
  /** 메모의 날짜 링크 (둘 이상일 때만 - domain/noteDates) */
  dates?: readonly string[];
  endDate?: string;
  /** 메모 제목 (적었을 때만 - 없으면 첫 줄이 글 안에 있다, 10-26) */
  title?: string;
  text?: string;
  createdAt?: number;
  tables?: ReadonlyArray<{ rows: ReadonlyArray<{ cells: ReadonlyArray<{ v?: string }> }> }>;
  attachments?: ReadonlyArray<{ name: string; url?: string; link?: AttachmentLink; path?: string }>;
}

export interface SearchQuery {
  term: string;
  /** 빈 = 전체 */
  kinds: ReadonlySet<SearchKind>;
  range: DateRange | null;
}

export interface SearchHit<T> {
  /** 결과 하나의 key (첨부는 파일마다) */
  key: string;
  kind: SearchKind;
  item: T;
  /** 그 항목의 날 (메모는 만든 날 - 모르면 undefined) */
  date?: string;
  /** 첨부파일 결과의 파일 */
  /** 첨부 - 연결한 것은 link (💻 PC 파일은 path - 누르면 위치 복사·도우미로 열기, features/pcfile/pcOpen) */
  file?: { name: string; url?: string; link?: AttachmentLink; path?: string };
  /** 첨부가 붙은 곳 (메모·일정·기록) */
  where?: ItemSearchKind;
}

type ItemSearchKind = 'memo' | 'event' | 'journal';

const tableText = (t: Searchable['tables']) => (t ?? []).flatMap((tb) => tb.rows.flatMap((r) => r.cells.map((c) => c.v ?? ''))).join(' ');

/** 그 항목이 메모·일정·기록 가운데 무엇인가 */
export function kindOf(item: Pick<Searchable, 'kind' | 'date'>): ItemSearchKind | null {
  if (item.kind === 'event') return 'event';
  if (item.kind === 'note') return item.date ? 'journal' : 'memo';
  return null;
}

/** 메모의 날 = 만든 날 */
const memoDate = (it: Searchable) => (it.createdAt ? formatDate(new Date(it.createdAt)) : undefined);

/**
 * 결과에 보일 그 항목의 날. 날짜 링크 여럿인 메모(P10-3)는 기간 안의 가장 늦은 날(기간이 없으면 가장 늦은 날) -
 * 기간 안에 하나도 없으면 가장 이른 날(기간 밖이라 빠진다)
 */
function linkedDate(it: Searchable, range: DateRange | null): string | undefined {
  if (!it.dates || it.dates.length < 2) return it.date ?? undefined;
  const inside = it.dates.filter((d) => !range || !range.start || !range.end || (range.start <= d && d <= range.end));
  return inside.length > 0 ? inside[inside.length - 1] : it.dates[0];
}

function inRange(it: Searchable, date: string | undefined, range: DateRange | null): boolean {
  if (!range || !range.start || !range.end) return true;
  // 만든 때를 알 수 없는 메모는 기간 때문에 사라지지 않게 남긴다 (V4)
  if (!date) return true;
  const end = it.endDate && it.endDate > date ? it.endDate : date;
  return date <= range.end && end >= range.start;
}

/** 찾기 - 날짜 내림차순 */
export function searchItems<T extends Searchable>(items: readonly T[], q: SearchQuery): SearchHit<T>[] {
  const raw = q.term.trim().toLowerCase();
  const all = raw === '' || raw === '*';
  const match = (s: string | undefined) => all || (!!s && s.toLowerCase().includes(raw));
  // 날짜를 단 메모(journal)는 '메모' 갈래로 고른다 (P10-4 - 갈래 하나)
  const want = (k: SearchKind) => q.kinds.size === 0 || q.kinds.has(k) || (k === 'journal' && q.kinds.has('memo'));
  const out: SearchHit<T>[] = [];
  for (const it of items) {
    const kind = kindOf(it);
    if (!kind) continue;
    const date = kind === 'memo' ? memoDate(it) : linkedDate(it, q.range);
    if (!inRange(it, date, q.range)) continue;
    // 제목도 본다 - 제목이 없으면 첫 줄이 글 안에 있다 (10-26)
    const body = `${it.title ?? ''}\n${it.text ?? ''}\n${tableText(it.tables)}`;
    if (want(kind) && match(body)) out.push({ key: it.id, kind, item: it, date });
    if (want('attachment'))
      (it.attachments ?? []).forEach((file, i) => {
        const name = String(file.name || '').trim() || '이름 없는 파일';
        if (match(name) || match(it.text) || match(it.title)) out.push({ key: `${it.id}#${i}`, kind: 'attachment', item: it, date, file: { name, url: file.url, ...(file.link ? { link: file.link } : {}), ...(file.path ? { path: file.path } : {}) }, where: kind });
      });
  }
  return out.sort((a, b) => (a.date && b.date ? b.date.localeCompare(a.date) : a.date ? -1 : b.date ? 1 : 0));
}

// ── 수업 (P6-1) - 계산한 수업 칸(domain/lessons)에서 과목을 찾는다 (V4는 날마다 적힌 schedules 문서를 읽었다 · P91-2 비고 없음) ──

export interface LessonHit {
  /** 'lesson:날짜:교시:갈래' */
  key: string;
  kind: LessonSearchKind;
  date: string;
  n: number;
  /** 걸린 글 (과목) */
  text: string;
  subject: string;
}

/** '전체 기간'에서 훑는 날의 끝 (시간표·수업 칸이 있는 범위를 넘지 않고, 그래도 길면 최근 3년) */
const LESSON_SEARCH_MAX_DAYS = 1100;

/** '전체 기간'의 수업 범위 - 시간표 기간과 그날 바꾼 칸이 있는 날 */
export function lessonSpan(src: LessonSource): DateRange | null {
  const dates = [...src.timetables.flatMap((t) => [t.from, t.to]), ...Object.keys(src.days)].filter(Boolean).sort();
  if (dates.length === 0) return null;
  return { start: dates[0], end: dates[dates.length - 1] };
}

/** 수업 찾기 - 날짜 내림차순, 같은 날은 교시 차례 */
export function searchLessons(src: LessonSource, q: SearchQuery): LessonHit[] {
  if (q.kinds.size > 0 && !q.kinds.has('lesson')) return [];
  const span = q.range ?? lessonSpan(src);
  if (!span || !span.start || !span.end) return [];
  const raw = q.term.trim().toLowerCase();
  const all = raw === '' || raw === '*';
  const match = (s: string) => !!s.trim() && (all || s.toLowerCase().includes(raw));
  const out: LessonHit[] = [];
  let d = span.end;
  for (let i = 0; i < LESSON_SEARCH_MAX_DAYS && d >= span.start; i++, d = addDays(d, -1)) {
    for (const c of lessonsOn(d, src).cells) {
      if (match(c.subject)) out.push({ key: `lesson:${d}:${c.n}:lesson`, kind: 'lesson', date: d, n: c.n, text: c.subject, subject: c.subject });
    }
  }
  return out;
}

// ── 조사표 (P7-4) - 제목·교과로 찾는다 (V4 '조사표명') ──

export interface EvalSearchable {
  id: string;
  date: string;
  period: number | null;
  title: string;
  subject?: string;
  classId: string;
}

/** 조사표 찾기 - 날짜 내림차순, 같은 날은 교시 차례 */
export function searchEvals<T extends EvalSearchable>(evals: readonly T[], q: SearchQuery): T[] {
  if (q.kinds.size > 0 && !q.kinds.has('evaluation')) return [];
  const raw = q.term.trim().toLowerCase();
  const all = raw === '' || raw === '*';
  return evals
    .filter((e) => !q.range || !q.range.start || !q.range.end || (e.date >= q.range.start && e.date <= q.range.end))
    .filter((e) => all || `${e.title}\n${e.subject ?? ''}`.toLowerCase().includes(raw))
    .sort((a, b) => b.date.localeCompare(a.date) || (a.period ?? 99) - (b.period ?? 99));
}

/** 오늘에서 가까운 차례 (P99-1) - 오늘·지난 날은 늦은 날부터, 앞날은 이른 날부터 그 뒤에, 날짜 모르는 것은 맨 뒤 · 같은 날은 들어온 차례 */
export function sortNearToday<T extends { date?: string | null }>(rows: readonly T[], today: string): T[] {
  const rank = (d: string | null | undefined) => (!d ? 2 : d <= today ? 0 : 1);
  return rows
    .map((r, i) => [r, i] as const)
    .sort(([a, ia], [b, ib]) => {
      const ra = rank(a.date);
      const rb = rank(b.date);
      if (ra !== rb) return ra - rb;
      if (ra === 0) return b.date!.localeCompare(a.date!) || ia - ib;
      if (ra === 1) return a.date!.localeCompare(b.date!) || ia - ib;
      return ia - ib;
    })
    .map(([r]) => r);
}
