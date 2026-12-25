// 수업 칸 계산 (DESIGN 5-2 - 저장하지 않는다). V4 lib/classDays.ts(수업 없는 날)를 옮기고 '시간표 적용'을 계산으로 바꿨다.
//
//   그날 n교시 = lessonDays[date].periods[n].subject (있으면 - ''이면 그 교시 수업 없음)
//             → 없으면 수업 없는 날(방학·공휴일·수업X 일정·'휴업')이면 없음
//             → 아니면 그 날짜가 든 적용된 시간표(기간이 겹치면 늦게 시작한 것 - P37부터 '✅ 적용'은 겹치지 않게 쓴다)의 grid[요일][n]
//   첨부·링크는 lessonDays에만 있다.
//   비고는 없다(P91-2 12-14 사용자 - 수업에 메모를 이으면 된다): 남은 비고(supplies·옛 수업 메모 memo - lessonNote)는
//   앱이 그 수업에 이은 메모로 옮긴다(features/lessons/bigoMove). 수업 칸 셈은 비고를 보이지 않는다.
//
// V4는 '⚡ 이 기간에 시간표 일괄 덮어쓰기'로 날마다 과목을 적어 두었다 - 시간표를 고치면 다시 덮어써야 했고, 그날 고친 과목도 덮였다.
// V5는 날마다 적지 않고 기간 문서 하나로 셈한다 - 그날 바꾼 칸(lessonDays)은 그대로 남는다.
// P37(11-16 사용자 요청): 저장된 시간표(이름·표만)와 적용된 시간표(기간 + 그때의 표)를 나눴다 - 여기에는 적용된 것만 온다(domain/timetableApply).
// 주말은 시간표에 칸이 없어 비지만, 그날 적은 과목은 보인다(토요 보강도 수업이다 - V4 진도 세기와 같다).
// P38(11-16 사용자 요청): 수업 없는 날(방학·공휴일·수업X)이면 V4에서 가져온 날 문서의 과목은 옛 시간표라 보이지 않는다(hidesOldSubjects - 자료는 그대로).
import { addDays, weekdayOf } from './dateUtils';
import { isVacation, type SchoolTerms } from './semester';

/** 시간표 한 장 (timetables 문서) */
export interface TimetableLike {
  id: string;
  name?: string;
  from: string;
  to: string;
  /** 요일 '1'(월)~'5'(금) → 교시 → 칸 글자 */
  grid: Record<string, Record<string, string> | undefined>;
  createdAt?: number;
}

/** 그날 바꾼 칸 하나 (lessonDays 문서의 periods[n]) */
export interface LessonCellDoc {
  subject?: string;
  /** 옛 '수업 메모' (P10-2 전·V4 가져오기) - 새로 적지 않는다, 앱이 메모로 옮긴다(P91-2 bigoMove) */
  memo?: string;
  /** 옛 비고(준비물) - 새로 적지 않는다, 앱이 그 수업에 이은 메모로 옮긴다(P91-2 bigoMove) */
  supplies?: string;
  attachments?: readonly unknown[];
  linkIds?: readonly string[];
}

export interface LessonDayLike {
  periods?: Record<string, LessonCellDoc | undefined>;
  /** V4에서 가져온 날 문서면 { from: 'v4' } - 수업 없는 날이면 그 과목은 옛 시간표라 보이지 않는다 (P38) */
  src?: { from?: string };
}

export type ClassOffReason = 'vacation' | 'holiday' | 'skip';

export const OFF_REASON_LABEL: Record<ClassOffReason, string> = {
  vacation: '방학',
  holiday: '공휴일',
  skip: '수업X 일정',
};

/** 수업X를 보는 데 쓰는 일정 칸 */
export interface SkipItem {
  kind: string;
  text?: string;
  labelIds?: readonly string[];
  props?: { skip?: boolean };
}

/** 일정 라벨 id → 수업X를 켰나 (살아 있는 라벨만) */
export type LabelSkip = ReadonlyMap<string, boolean>;

/**
 * 이 일정이 그날 수업을 비우는가 (V4 eventSkipsClass).
 * 글에 '휴업'이 들어 있으면 비운다(예전부터의 규칙) → 이 일정만 정한 값(props.skip) → 붙은 라벨 가운데 수업X를 켠 것이 있나.
 */
export function eventSkipsClass(item: SkipItem, labels: LabelSkip = new Map()): boolean {
  if (item.kind !== 'event') return false;
  if ((item.text ?? '').includes('휴업')) return true;
  if (typeof item.props?.skip === 'boolean') return item.props.skip;
  return (item.labelIds ?? []).some((id) => labels.get(id) === true);
}

/** 수업 칸을 셈하는 데 드는 것 (화면은 features/lessons/useLessons가 사본에서 짓는다) */
export interface LessonSource {
  timetables: readonly TimetableLike[];
  /** 날짜 → lessonDays 문서 */
  days: Readonly<Record<string, LessonDayLike | undefined>>;
  /** 교시 수 (settings/common.periods 길이) */
  count: number;
  terms?: SchoolTerms;
  isHoliday?: (date: string) => boolean;
  /** 그날 보이는 일정 (기간 일정 포함) */
  eventsOn?: (date: string) => readonly SkipItem[];
  labels?: LabelSkip;
}

/** 그날 수업이 없는 까닭. 수업하는 날이면 null (주말은 보지 않는다 - 시간표에 칸이 없다) */
export function classOffReason(date: string, src: Pick<LessonSource, 'terms' | 'isHoliday' | 'eventsOn' | 'labels'>): ClassOffReason | null {
  if (isVacation(date, src.terms)) return 'vacation';
  if (src.isHoliday?.(date)) return 'holiday';
  if (src.eventsOn?.(date).some((it) => eventSkipsClass(it, src.labels))) return 'skip';
  return null;
}

/** 그 날짜가 든 시간표. 겹치면 늦게 시작한 것 → 나중에 만든 것 → id 차례 */
export function timetableOn<T extends TimetableLike>(date: string, timetables: readonly T[]): T | null {
  let best: T | null = null;
  for (const t of timetables) {
    if (!t.from || t.from > date || (t.to && t.to < date)) continue;
    if (
      !best ||
      t.from > best.from ||
      (t.from === best.from && ((t.createdAt ?? 0) > (best.createdAt ?? 0) || ((t.createdAt ?? 0) === (best.createdAt ?? 0) && t.id > best.id)))
    ) {
      best = t;
    }
  }
  return best;
}

/** 시간표 칸 글자 (월~금만) */
export function gridSubject(t: TimetableLike | null, date: string, n: number): string {
  if (!t) return '';
  const wd = weekdayOf(date);
  if (wd < 1 || wd > 5) return '';
  return (t.grid[String(wd)]?.[String(n)] ?? '').trim();
}

/** 그날 한 교시 */
export interface LessonCell {
  n: number;
  /** 보이는 과목 */
  subject: string;
  /** 그날 바꾸지 않았으면 보일 과목 (수업 없는 날이면 '') - 고친 과목이 이것과 같으면 lessonDays에서 뺀다 */
  base: string;
  /** 그날 과목을 바꿨나 (lessonDays에 적힌 과목이 그날 시간표와 다르다 - 시간표를 나중에 고쳐 같아지면 false, P11-1) */
  changed: boolean;
  attachments: readonly unknown[];
  linkIds: readonly string[];
  /** lessonDays의 그 칸 (없으면 undefined) */
  doc?: LessonCellDoc;
}

export interface LessonDayView {
  date: string;
  off: ClassOffReason | null;
  timetable: TimetableLike | null;
  cells: LessonCell[];
  /** 수업 없는 날이라 보이지 않는 V4 옛 과목이 든 교시 ('3' …) - 그날 V5에서 과목을 적으면 함께 걷는다 (P38, lessonOps adoptOldDay) */
  hiddenOld: string[];
}

/**
 * 그날 적힌 과목을 보이지 않나 (P38 사용자 '방학 기간으로 지정된 날은 시간표가 적용되지 않게').
 * V4는 시간표를 날짜마다 적어 두었고(방학 설정이 한 벌이라 그때 방학을 건너뛰지 못한 날도), 가져오기는 수업 없는 날의 칸을
 * '그날 바꾼 과목'으로 그대로 옮겼다 - 방학인데 옛 시간표 과목이 보였다(운영 업무 계정 여름 15일·겨울 34일).
 * 그래서 수업 없는 날이면 V4에서 가져온 날 문서의 과목은 옛 시간표로 본다. V5에서 그날 적은 과목(토요 보강·방학 보충)은 보인다.
 */
/** 시간표도 그날 적은 것도 없는 날 (P93-7 하루 수업 칸 한 줄 안내 · P112 주간·한눈에 요일 칸도) - 쉬는 날인지는 보지 않는다 */
export const isBlankLessonDay = (v: LessonDayView): boolean => !v.timetable && v.cells.every((c) => !c.subject && !c.linkIds.length && !c.attachments.length);

export const hidesOldSubjects = (off: ClassOffReason | null, day: LessonDayLike | undefined): boolean => !!off && day?.src?.from === 'v4';

const EMPTY: readonly never[] = [];

/** 옛 비고 글 - 준비물 다음 줄에 옛 수업 메모 (둘 중 하나만 있으면 그것). 메모로 옮길 글(P91-2 bigoMove) */
export function lessonNote(doc: Pick<LessonCellDoc, 'memo' | 'supplies'> | undefined): string {
  return [doc?.supplies?.trim(), doc?.memo?.trim()].filter(Boolean).join('\n');
}

/** 옛 비고(준비물·옛 수업 메모)가 남은 교시가 있나 - 있으면 앱이 메모로 옮긴다 (P91-2 BigoMoveRunner) */
export function hasBigo(days: Readonly<Record<string, LessonDayLike & { deletedAt?: unknown }>>): boolean {
  for (const day of Object.values(days)) {
    if (day.deletedAt) continue;
    for (const cell of Object.values(day.periods ?? {})) if (cell?.supplies?.trim() || cell?.memo?.trim()) return true;
  }
  return false;
}

/** 칸에 적은 것이 있나 (과목을 바꿨거나 옛 비고(준비물)·옛 메모·첨부·링크) */
export function cellHasContent(doc: LessonCellDoc | undefined): boolean {
  if (!doc) return false;
  return (
    typeof doc.subject === 'string' ||
    !!doc.memo?.trim() ||
    !!doc.supplies?.trim() ||
    (doc.attachments?.length ?? 0) > 0 ||
    (doc.linkIds?.length ?? 0) > 0
  );
}

/**
 * 그날 수업 칸 전부. 교시 수 = 설정의 교시 수, 그보다 뒤 교시에 적어 둔 것이 있으면(7교시 보충) 그만큼 늘린다(V4 weekPeriodCount).
 */
export function lessonsOn(date: string, src: LessonSource): LessonDayView {
  const day = src.days[date];
  const off = classOffReason(date, src);
  const timetable = timetableOn(date, src.timetables);
  const hideOld = hidesOldSubjects(off, day);
  const hiddenOld: string[] = [];
  let count = src.count;
  for (const [key, doc] of Object.entries(day?.periods ?? {})) {
    const n = Number(key);
    // 숨긴 옛 과목만 있는 뒤 교시(V4 7교시)로는 늘리지 않는다
    const content = hideOld && doc ? { ...doc, subject: undefined } : doc;
    if (Number.isInteger(n) && n > count && n <= 20 && cellHasContent(content)) count = n;
  }
  const cells: LessonCell[] = [];
  for (let n = 1; n <= count; n++) {
    const doc = day?.periods?.[String(n)];
    const base = off ? '' : gridSubject(timetable, date, n);
    // 적힌 과목이 있어도 그날 시간표와 같으면 바꾼 것이 아니다 (시간표를 나중에 고쳤다 - 빈 칸에 ✎가 남았다, P11-1)
    const written = typeof doc?.subject === 'string' ? doc.subject.trim() : null;
    if (hideOld && written !== null) hiddenOld.push(String(n));
    const stored = hideOld ? null : written;
    const changed = stored !== null && stored !== base;
    cells.push({
      n,
      subject: stored ?? base,
      base,
      changed,
      attachments: doc?.attachments ?? EMPTY,
      linkIds: doc?.linkIds ?? EMPTY,
      doc,
    });
  }
  // 숨긴 옛 과목이 뒤 교시(V4 7교시)에만 있으면 그 칸은 그리지 않았다 - 걷을 자리로는 남긴다
  if (hideOld) {
    for (const [key, doc] of Object.entries(day?.periods ?? {})) {
      if (Number(key) > count && typeof doc?.subject === 'string') hiddenOld.push(key);
    }
  }
  return { date, off, timetable, cells, hiddenOld };
}

/** 날짜 → (교시 → 과목) - 과목이 있는 칸만 (지난 시간·진도 세기가 받는다 - V4 progress scheduleSubjects) */
export function subjectsBetween(from: string, to: string, src: LessonSource): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const row: Record<string, string> = {};
    for (const c of lessonsOn(d, src).cells) if (c.subject) row[String(c.n)] = c.subject;
    if (Object.keys(row).length) out[d] = row;
  }
  return out;
}
