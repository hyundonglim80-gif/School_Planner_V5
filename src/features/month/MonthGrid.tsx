// 월간 달력 (V4 features/month/MonthGrid.tsx). 한 주가 한 줄 - 날짜 칸은 줄 높이를 다 차지하고(subgrid), 그 사이 줄에 기간 일정 막대.
//   1줄 = 날짜·📝·+ / 막대 줄들 / 마지막 줄 = 그날 일정. 막대가 칸을 건너 이어지도록 막대는 칸 밖(주 격자)에 있다.
//   - 일정은 접지 않고 다 보인다(V4 - '+1개'로 줄이면 무엇인지 몰라 결국 들어가 봐야 한다).
//   - 휴대폰(compact)은 칸 모양은 두고 안에 든 것만 줄인다: 라벨은 색 띠, 제목은 한 줄·칸 폭에 맞춘 글자, 일정·막대를 누르면 그날 목록.
//   - 일정·막대 조각을 끌어 다른 날 칸에 놓으면 옮긴다(P5-3 - 마우스 화면만).
//   - 구글 캘린더 일정(P36-4): 앱 일정 뒤에 읽기 전용(점선 - 하루짜리는 칸 안 줄, 여러 날은 앱 기간 막대와 한 막대 줄 배치). 누르면 그 일정 창, 휴대폰은 그날 목록.
//   - 수업 칩(P9-3 - V4 그대로): PC 칸의 날짜 줄 아래 교시마다 칩(누르면 그 교시 수정 칸). 휴대폰은 교시 둘씩 한 줄 작은 칩(LessonGrid - 10-16 사용 의견, V4는 칸에서 뺐다) + 그날 목록(MonthDaySheet).
import type { MouseEvent as ReactMouseEvent } from 'react';
import { DAY_CELL_BG, DAY_NUMBER_COLOR, dayToneOf } from '../../domain/dayTone';
import { labelColor } from '../../domain/labels';
import { layoutWeekBars, type BarCell, type WeekBar } from '../../domain/periodBars';
import { fitToWidthFontSize } from '../../domain/typeScale';
import { weekdayOrder, weekRowStart, type WeekStart } from '../../domain/dateUtils';
import type { LabelDoc, OverlaySpace } from '../../data/select';
import { DROP_TARGET_CLASS, dropTargetProps, eventDragProps, type DropHandlers } from '../events/drag';
import { useHolidayName } from '../../data/holidays';
import HolidayName from '../../ui/HolidayName';
import SchoolEventName from '../school/SchoolEventName';
import { useSchoolSchedule } from '../school/school';
import { doneOnDay, type ItemDoc } from '../events/eventOps';
import EventDoneChip, { DoneMark } from '../events/EventDoneChip';
import PeriodBar from './PeriodBar';
import { spaceTitle } from '../../domain/spaceColor';
import { LessonCount, LessonGrid, LessonStrip } from '../lessons/CalendarLessons';
import type { LessonSubjects } from '../lessons/lessonSubjects';
import EvalCountBadge from '../evaluations/EvalCountBadge';
import { pressKeys } from '../../ui/pressKeys';
import { gcalKey, type GcalBarItem, type GcalShown } from '../../domain/gcalShow';
import { GcalBar, GcalLine } from '../gcal/GcalItems';
import { Glyph } from '../../ui/Icon';

/** 화면 맞춤 높이 = 화면 - 머리줄 - 위아래 여백(PC) · 휴대폰은 아래 탭바와 둥근 ＋ 위까지 (P59-2 - 탭바까지면 마지막 줄 오른쪽 칸을 ＋가 7px 덮었다) */
const MONTH_FIT = 'flex flex-col min-h-[calc(100dvh-var(--app-header-h,64px)-2.5rem)] max-sm:min-h-[calc(100dvh-var(--app-header-h,64px)-8.25rem)]';

const WEEKDAYS = [
  { name: '일', color: 'text-red-500' },
  { name: '월', color: 'text-slate-700' },
  { name: '화', color: 'text-slate-700' },
  { name: '수', color: 'text-slate-700' },
  { name: '목', color: 'text-slate-700' },
  { name: '금', color: 'text-slate-700' },
  { name: '토', color: 'text-cobalt-500' },
];

export interface MonthGridProps {
  /** 한 주의 시작 (P59-2 - 없으면 일요일). dates도 이 요일부터 */
  weekStart?: WeekStart;
  /** 수업을 '수업 n' 한 칩으로 (P59-2 - 환경설정 화면 배치 월간 수업) */
  lessonCount?: boolean;
  /** 화면 높이에 맞추기 (P59-2 - 환경설정 화면 배치): 달력이 머리줄 아래 화면을 채우고, 남는 높이를 주마다 나눈다(내용이 많으면 그만큼 더) */
  fit?: boolean;
  /** 달력의 날 (한 주의 시작 요일부터 주 단위) */
  dates: readonly string[];
  /** 그 달 'YYYY-MM' */
  month: string;
  today: string;
  showWeekend: boolean;
  showEvents: boolean;
  compact: boolean;
  /** 휴대폰에서 그날 목록을 띄운 날 (칸에 테) */
  selectedDate: string | null;
  eventsOn: (date: string) => ItemDoc[];
  periods: readonly ItemDoc[];
  /** 그날 구글 캘린더 하루짜리 일정 (P36-4 - 읽기 전용) */
  gcalOn?: (date: string) => readonly GcalShown[] | undefined;
  /** 구글 캘린더 여러 날 일정 (막대) */
  gcalPeriods?: readonly GcalBarItem[];
  noteCount: (date: string) => number;
  /** 그날 조사표 수 (📊 n - P7-4) */
  evalCount?: (date: string) => number;
  /** 조사표 창을 열 공간 */
  sid?: string | null;
  labelsOf: (ev: ItemDoc) => LabelDoc[];
  /** 겹쳐 본 다른 공간 일정이면 그 공간 (P17-2 - 공간 색 배경, 끌기·✕·고르기 없음) */
  spaceOf?: (ev: ItemDoc) => OverlaySpace | undefined;
  pickedOn: (date: string) => ReadonlySet<string>;
  multiOn: boolean;
  onSelectDate: (date: string) => void;
  onAdd: (date: string) => void;
  onOpenNotes: (date: string) => void;
  onEventClick: (ev: ItemDoc, date: string, e: ReactMouseEvent) => void;
  onToggleDone: (ev: ItemDoc, date: string) => void;
  /** 기간 막대의 라벨 칩 = 기간 전체 완료·풀기 (10-30) */
  onTogglePeriodDone: (ev: ItemDoc) => void;
  onDelete: (ev: ItemDoc, date: string) => void;
  onOpenLinks: (ev: ItemDoc) => void;
  /** 그날 교시마다 과목 (둘째 줄 '수업'을 끄면 넘기지 않는다) */
  lessonsOn?: (date: string) => LessonSubjects | undefined;
  /** 수업 칩 = 그 교시 수정 칸 */
  onOpenLesson?: (date: string, n: number) => void;
  /** 끌어 옮기기 (drag.useEventDrop) */
  drop?: { handlers: DropHandlers; overDate: string | null; dragEnabled: boolean; onDragEnd: () => void };
}

const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
const NO_GCAL: readonly GcalShown[] = [];
const isGcalBar = (b: WeekBar<ItemDoc | GcalBarItem>): b is WeekBar<GcalBarItem> => 'gcal' in b.item;

export default function MonthGrid(p: MonthGridProps) {
  const cols = p.showWeekend ? 7 : 5;
  const shown = p.showWeekend ? p.dates : p.dates.filter((d) => ![0, 6].includes(new Date(`${d}T00:00:00`).getDay()));
  const weeks: string[][] = [];
  for (let i = 0; i < shown.length; i += cols) weeks.push(shown.slice(i, i + cols));
  const weekStart = p.weekStart ?? 0;
  const sundayOf = (d: string) => weekRowStart(d, weekStart);
  const todayWeek = sundayOf(p.today);
  const weekdays = weekdayOrder(weekStart)
    .filter((d) => p.showWeekend || (d !== 0 && d !== 6))
    .map((d) => WEEKDAYS[d]);
  const holidayOf = useHolidayName();
  // 우리 학교 학사일정 (P6-3)
  const { byDate: schoolEvents } = useSchoolSchedule(shown.map((d) => d.slice(0, 7)));

  return (
    <div
      className={`bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden ${p.fit ? MONTH_FIT : ''}`}
      data-month-grid={p.month}
      data-month-fit={p.fit ? 'true' : undefined}
    >
      <div className={`grid ${p.showWeekend ? 'grid-cols-7' : 'grid-cols-5'} border-b border-slate-200 bg-slate-50/70 text-center py-2.5`}>
        {weekdays.map((w) => (
          <div key={w.name} className={`text-xs font-black ${w.color}`}>
            {w.name}
          </div>
        ))}
      </div>
      <div className={`divide-y divide-slate-100 ${p.fit ? 'flex-1 flex flex-col' : ''}`}>
        {weeks.map((week) => {
          // 앱 기간 일정과 구글 여러 날 일정을 한 막대 줄 배치로 (겹치지 않게)
          const layout = p.showEvents ? layoutWeekBars<ItemDoc | GcalBarItem>(week, p.gcalPeriods?.length ? [...p.periods, ...p.gcalPeriods] : p.periods) : { bars: [], lanes: 0 };
          const lanes = layout.lanes;
          return (
            <div
              key={week[0]}
              data-month-week={week[0]}
              // 둘째 줄 날짜를 누르면 오늘로 (app/todayScroll) - 오늘 칸이 없으면(주말을 감춘 토·일) 이 줄
              data-today-area={sundayOf(week[0]) === todayWeek ? 'true' : undefined}
              className={`grid ${p.showWeekend ? 'grid-cols-7' : 'grid-cols-5'} ${p.compact ? 'min-h-[64px] gap-y-[2px]' : 'min-h-[74px] gap-y-1'} ${p.fit ? 'flex-1' : ''}`}
              style={{ gridTemplateRows: `auto${lanes ? ` repeat(${lanes}, auto)` : ''} 1fr` }}
            >
              {week.map((date, col) => {
                const inMonth = date.startsWith(p.month);
                const holiday = holidayOf(date);
                const tone = dayToneOf(date, holiday);
                const isToday = date === p.today;
                const day = Number(date.slice(8, 10));
                const notes = p.noteCount(date);
                const picked = p.pickedOn(date);
                return (
                  <div
                    key={date}
                    data-month-day={date}
                    role="button"
                    tabIndex={0}
                    onKeyDown={pressKeys}
                    data-today={isToday ? 'true' : undefined}
                    data-selected={p.selectedDate === date ? 'true' : undefined}
                    onClick={() => p.onSelectDate(date)}
                    {...(p.drop ? dropTargetProps(p.drop.handlers, date) : {})}
                    style={{ gridColumn: col + 1, gridRow: '1 / -1', gridTemplateRows: 'subgrid' }}
                    className={`${p.compact ? 'p-1' : 'p-2'} grid transition-all cursor-pointer group hover:brightness-98 min-w-0 overflow-hidden ${col > 0 ? 'border-l border-slate-100' : ''} ${
                      !inMonth ? 'bg-slate-50/40 opacity-40' : DAY_CELL_BG[tone]
                    } ${p.selectedDate === date ? 'ring-2 ring-inset ring-primary' : isToday ? 'ring-2 ring-inset ring-primary/40' : ''} ${p.drop?.overDate === date ? DROP_TARGET_CLASS : ''}`}
                  >
                    <div className="min-w-0" style={{ gridRow: 1 }}>
                      <div className={`flex flex-wrap items-center justify-between gap-x-1 gap-y-0.5 ${p.compact ? 'mb-0.5' : 'mb-1.5'}`}>
                        <span
                          data-month-day-number
                          className={`text-xs font-black shrink-0 inline-flex items-center justify-center w-5 h-5 rounded-full ${isToday ? 'bg-primary text-white shadow-xs' : DAY_NUMBER_COLOR[tone]}`}
                        >
                          {day}
                        </span>
                        {holiday && !p.compact && <HolidayName name={holiday} tier="month" />}
                        {!p.compact && <SchoolEventName items={schoolEvents[date]} />}
                        <div className="flex items-center gap-0.5 pointer-coarse:gap-1.5 shrink-0">
                          {notes > 0 && (
                            <button
                              type="button"
                              data-month-notes={notes}
                              onClick={(e) => {
                                stop(e);
                                p.onOpenNotes(date);
                              }}
                              title={`메모 ${notes}건 보기`}
                              aria-label={`메모 ${notes}건 보기`}
                              className="inline-flex items-center gap-px px-1 py-0.5 rounded border border-amber-200 bg-amber-50 text-amber-700 text-2xs font-bold leading-none hover:bg-amber-100 transition-colors shrink-0 cursor-pointer"
                            >
                              <span aria-hidden><Glyph e="📝" /></span>
                              <span>{notes}</span>
                            </button>
                          )}
                          <EvalCountBadge sid={p.sid ?? null} date={date} count={p.evalCount?.(date) ?? 0} tag="month-evals" />
                          {!p.compact && (
                            <button
                              type="button"
                              data-month-add={date}
                              onClick={(e) => {
                                stop(e);
                                p.onAdd(date);
                              }}
                              className="tap-area w-5 h-5 rounded hover:bg-slate-200 text-slate-500 hover:text-primary flex items-center justify-center transition-colors text-xs font-bold leading-none opacity-0 group-hover:opacity-100 pointer-coarse:opacity-100 cursor-pointer"
                              title="이 날 새 일정 (오른쪽 칸)"
                              aria-label="이 날 새 일정"
                            >
                              +
                            </button>
                          )}
                        </div>
                      </div>
                      {holiday && p.compact && (
                        <div data-holiday-name={holiday} title={holiday} className="font-bold text-red-600 leading-tight whitespace-nowrap overflow-hidden mb-[2px] [container-type:inline-size]">
                          <span style={{ fontSize: fitToWidthFontSize(holiday) }}>{holiday}</span>
                        </div>
                      )}
                      {p.lessonsOn &&
                        (p.lessonCount ? (
                          <LessonCount date={date} subjects={p.lessonsOn(date) ?? []} tag="month" />
                        ) : p.compact ? (
                          <LessonGrid date={date} subjects={p.lessonsOn(date) ?? []} tag="month" />
                        ) : (
                          <LessonStrip date={date} subjects={p.lessonsOn(date) ?? []} tag="month" onOpen={p.onOpenLesson} />
                        ))}
                    </div>
                    {p.showEvents && (
                      <div className={`min-w-0 ${p.compact ? 'space-y-[2px]' : 'space-y-1'}`} style={{ gridRow: lanes + 2 }}>
                        {p.eventsOn(date).map((ev) => {
                          const space = p.spaceOf?.(ev);
                          const label = p.labelsOf(ev)[0];
                          const c = label ? labelColor(label.color) : null;
                          const done = doneOnDay(ev, date);
                          const links = ev.linkIds?.length ?? 0;
                          const isPicked = picked.has(ev.id);
                          return (
                            <div
                              key={space ? `${space.sid}/${ev.id}` : ev.id}
                              data-month-event={ev.id}
                              role="button"
                              tabIndex={0}
                              onKeyDown={pressKeys}
                              data-month-event-done={done ? '1' : '0'}
                              data-event-picked={isPicked ? '1' : undefined}
                              data-event-space={space?.sid}
                              {...eventDragProps(ev, date, !space && !!p.drop?.dragEnabled && !p.compact, p.drop?.onDragEnd)}
                              onClick={(e) => {
                                stop(e);
                                p.onEventClick(ev, date, e);
                              }}
                              style={{ ...space?.tone, ...(p.compact && c ? { borderLeftWidth: '3px', borderLeftColor: c.border } : {}) }}
                              title={space ? `${spaceTitle(space)} 일정 - 누르면 오른쪽 칸에서 고치기` : '누르면 오른쪽 칸에서 고치기'}
                              className={`group/ev relative rounded text-2xs font-medium leading-tight transition-all border block hover:shadow-xs cursor-pointer ${
                                p.compact ? 'px-1 py-[1px] truncate whitespace-nowrap [container-type:inline-size]' : 'px-1.5 py-0.5 break-words'
                              } ${isPicked ? 'bg-primary/10 border-primary text-primary' : space ? 'text-slate-800' : 'bg-blue-50 text-blue-800 border-blue-100'}`}
                            >
                              {p.multiOn && !space && <input type="checkbox" checked={isPicked} readOnly tabIndex={-1} className="inline-block align-middle mr-1 pointer-events-none" />}
                              {/* 휴대폰은 라벨 이름 대신 왼쪽 색 띠 (이름이 칸의 절반을 먹었다 - V4). 칩 = 완료, 끝내면 칩 앞에 ✓ (P10-1).
                                  칩이 없는 자리(휴대폰·여러 개 고르기)는 글 앞에 ✓만 */}
                              {!p.multiOn && !p.compact ? (
                                <EventDoneChip
                                  label={label ?? null}
                                  done={done}
                                  onToggle={() => p.onToggleDone(ev, date)}
                                  forward={!!label?.props?.forward}
                                  className="mr-1 text-2xs px-1.5 py-0.5"
                                  data={{ 'data-month-event-chip': ev.id }}
                                />
                              ) : (
                                done && <DoneMark className={p.compact ? 'mr-0.5' : ''} />
                              )}
                              <span data-month-event-text className="inline align-middle" style={p.compact ? { fontSize: fitToWidthFontSize(ev.text) } : undefined}>
                                {ev.text}
                              </span>
                              {links > 0 && !p.compact && (
                                <button
                                  type="button"
                                  data-month-event-links={links}
                                  onClick={(e) => {
                                    stop(e);
                                    p.onOpenLinks(ev);
                                  }}
                                  className="inline-flex align-middle ml-1 bg-yellow-100 text-yellow-800 text-2xs px-1 py-0.5 rounded font-bold border border-yellow-300 hover:bg-yellow-200 cursor-pointer"
                                  title={`링크된 항목 ${links}개`}
                                >
                                  <Glyph e="🔗" /> {links}
                                </button>
                              )}
                              {!p.multiOn && !p.compact && !space && (
                                <button
                                  type="button"
                                  data-month-event-delete={ev.id}
                                  onClick={(e) => {
                                    stop(e);
                                    p.onDelete(ev, date);
                                  }}
                                  title="일정 삭제"
                                  aria-label="일정 삭제"
                                  className="absolute -top-1.5 -right-1 w-4 h-4 hidden group-hover/ev:flex items-center justify-center rounded-full bg-white border border-slate-200 shadow-xs text-2xs text-slate-500 hover:text-rose-600 cursor-pointer"
                                >
                                  ✕
                                </button>
                              )}
                            </div>
                          );
                        })}
                        {(p.gcalOn?.(date) ?? NO_GCAL).map((g) => (
                          <GcalLine key={gcalKey(g)} s={g} date={date} at={p.compact ? 'compact' : 'month'} instead={p.compact ? () => p.onSelectDate(date) : undefined} />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
              {layout.bars.map((one) => {
                if (isGcalBar(one))
                  return (
                    <GcalBar
                      key={`${one.item.id}@${one.start}`}
                      bar={one}
                      compact={p.compact}
                      isCurrentMonth={(d) => d.startsWith(p.month)}
                      instead={p.compact ? p.onSelectDate : undefined}
                      style={{ gridColumn: `${one.start + 1} / span ${one.len}`, gridRow: one.lane + 2 }}
                    />
                  );
                // 구글 막대가 아니면 앱 기간 일정
                const bar = one as WeekBar<ItemDoc>;
                const label = p.labelsOf(bar.item)[0];
                const space = p.spaceOf?.(bar.item);
                return (
                  <PeriodBar
                    key={`${space?.sid ?? ''}/${bar.item.id}@${bar.start}`}
                    bar={bar}
                    space={space}
                    label={label ?? null}
                    compact={p.compact}
                    multiOn={p.multiOn}
                    picked={(cell: BarCell) => p.pickedOn(cell.date).has(bar.item.id)}
                    isCurrentMonth={(d) => d.startsWith(p.month)}
                    onOpen={(cell, e) => p.onEventClick(bar.item, cell.date, e)}
                    onOpenLinks={() => p.onOpenLinks(bar.item)}
                    onToggleDone={p.multiOn ? undefined : () => p.onTogglePeriodDone(bar.item)}
                    drag={p.drop && !p.compact && !space ? { enabled: p.drop.dragEnabled, onEnd: p.drop.onDragEnd } : undefined}
                    style={{ gridColumn: `${bar.start + 1} / span ${bar.len}`, gridRow: bar.lane + 2 }}
                  />
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
