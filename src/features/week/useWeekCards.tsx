// 요일 카드 줄 (P24-2 - 주간 화면 grid()를 떼어 주간·한눈에가 함께 쓴다).
//   훅 하나가 셈(일정·라벨 트리·이월·겹친 공간·조사표 수·수업 줄·진도)과 손잡이(여러 개 고르기·끌어 옮기기·지우기)를 들고,
//   grid(보이는 날들, 고를 것)가 카드 줄을 그린다 - 주간은 이번 주·다음 주 두 줄, 한눈에는 칸 차례를 스스로 놓는다(arrange - 이번 달·다음 달·토일 한 칸, 11-09).
//   끌어 옮기기는 훅 하나(useEventDrop)라 이번 주 줄에서 다음 주 줄로도 끈다. 묻는 창(지우기 범위·옮기기 범위)은 dialogs를 화면에 한 번.
//   수업 줄은 셈할 날들(days)을 한 번에 - 요일끼리 교시 줄 수가 같다(보이는 줄마다 7교시 보충이 있으면 그만큼).
//   주간만의 것(다음 주 줄·작년 이맘때·주간학습안내)은 주간 화면에 - 작년 칸은 extra로 카드 아래에 덧붙인다.
//   토·일 한 칸(stackWeekend - 11-09 사용자 요청 '한눈에처럼'): 주간도 토·일을 수업 줄 없이 한 칸에 위(토)·아래(일)로 - 칸은 월~금 + 주말 = 여섯.
import { useMemo, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { setDate, setScope, useNav } from '../../app/nav';
import { useScreenPrefs } from '../../app/screenPrefs';
import { useCommonSettings } from '../../app/prefs';
import { weekdayOf } from '../../domain/dateUtils';
import { isBlankLessonDay } from '../../domain/lessons';
import { periodStateAt, timesOf } from '../../domain/periodTimes';
import { itemLabels, itemsOn, useDocs, useFirstLoading, useHolidayVersion, useLabelTree, useOverlaySpaces, type OverlaySpace } from '../../data/select';
import { useClock } from '../../ui/useClock';
import { deleteEvent, setEventDone } from '../events/actions';
import EventDeleteChooser from '../events/EventDeleteChooser';
import { useEventDrop } from '../events/drag';
import EventMoveChooser from '../events/EventMoveChooser';
import { doneLast, doneOnDay, isGrouped, orderAfter, type ItemDoc } from '../events/eventOps';
import { useCarried } from '../events/forward';
import { pickRange, togglePick, useMulti, type EventPick } from '../events/multi';
import { openEventPanel } from '../events/open';
import { useEvalCountsByDate } from '../evaluations/evalData';
import { openLessonPanel } from '../lessons/open';
import { useClassColorOf, useTeaching } from '../lessons/teaching';
import { useLessonsFor, useLessonsLoading } from '../lessons/useLessons';
import WeekLessonRows from '../lessons/WeekLessonRows';
import { lessonLinkId } from '../links/linkOps';
import { openLinkViewer } from '../links/open';
import { openDayNotes } from '../notes/open';
import { useProgressMarks } from '../progress/useProgress';
import WeekDayCard from './WeekDayCard';
import { useEventDoneFold } from '../day/dayView';
import { gcalListOn } from '../../domain/gcalShow';
import { useGcalShown } from '../gcal/gcalView';

const quiet = () => {
  /* 안내는 저장 도우미가 했다 */
};

/**
 * 요일 수에 따라 칸 수 (본문 폭 @container - 오른쪽 칸이 열리면 그만큼 접는다, V4 그대로).
 * 경계는 rem(16px 기준 720·980·1200px)이다 - PC 글자 바탕 90%(11-09)에서 px로 두면 본문(max-w-7xl도 rem)이 1200px에 닿지 못해,
 * 다음 주 줄(JS - 바탕을 걷은 1200, ui/useMainWidth unscaledWidth)은 뜨는데 요일은 넷·셋으로 꺾였다(11-09 사용자 보고). 75rem = 바탕 90%에서 1080px = 걷은 1200.
 * 같은 날 바탕 90%는 한눈에만이 되었다(P29-1) - 주간 화면은 100%라 75rem = 1200px, 한눈에 왼쪽은 90%라 1080px. rem이라 둘 다 따라간다.
 */
export const weekGridClass = (n: number) =>
  'grid grid-cols-2 @min-[45rem]:grid-cols-3 ' +
  (n === 5 ? '@min-[75rem]:grid-cols-5' : n === 6 ? '@min-[75rem]:grid-cols-6' : '@min-[61.25rem]:grid-cols-4 @min-[75rem]:grid-cols-7') +
  ' gap-2 sm:gap-3';

/** 토요일·일요일인가 */
const isWeekendDay = (day: string) => {
  const w = weekdayOf(day);
  return w === 0 || w === 6;
};

export interface WeekGridOptions {
  /** 칸 줄 class (주지 않으면 주간 칸 수 - weekGridClass) */
  className?: string;
  /** 칸 줄 style */
  style?: CSSProperties;
  /**
   * 칸을 스스로 놓는다 (한눈에 - 11-09 [이번 달][월][화][수] / [다음 달][목][금][토·일]). card(날)은 그날 요일 카드,
   * noLessons = 수업 줄 없이, half = 한 칸을 둘이 나눠 쓴다(쌓은 모양의 최소 높이 반). 주지 않으면 보이는 날을 차례로.
   */
  arrange?: (card: (day: string, o?: { noLessons?: boolean; half?: boolean }) => ReactNode) => ReactNode;
  /** 요일 카드 빈 곳을 누르면 (주지 않으면 그날 하루 화면) */
  onOpenDay?: (day: string) => void;
  /** 요일 카드 빈 곳 title */
  openDayTitle?: string;
  /** 고른 날 (테두리 - 한눈에) */
  selected?: string;
  /** 카드가 칸 높이에 맞추고 넘치면 카드 안에서 스크롤 (한눈에 - 두 줄이 반씩) */
  fill?: boolean;
  /** 카드 아래 덧붙임 (주간 - 작년 이맘때) */
  extra?: (day: string) => ReactNode;
  /**
   * 토·일을 한 칸에 위(토)·아래(일)로, 수업 줄 없이 (주간 - 11-09 사용자 요청 '한눈에의 토·일처럼').
   * 보이는 날에 토·일이 둘 다 있을 때만(주말을 감추면 월~금 다섯 칸 그대로). arrange를 주면 쓰지 않는다.
   */
  stackWeekend?: boolean;
}

/**
 * 요일 카드 줄의 셈과 손잡이.
 * @param date 반 색(교과 모드)을 고르는 날 - 보는 날
 * @param days 셈할 날들 (수업 줄·겹친 공간 - 그리는 줄들을 모두 덮는다)
 */
export function useWeekCards(sid: string | null, date: string, days: readonly string[]) {
  const evalCounts = useEvalCountsByDate(sid);
  const showEvents = useNav((s) => s.showEvents);
  const showClass = useNav((s) => s.showClass);
  // 수업 모양 (P59-2 - 환경설정 화면 배치 주간 수업: 교시마다 한 줄 / 과목 칩)
  const weekLessons = useScreenPrefs((s) => s.weekLessons);
  const items = useDocs('items', sid);
  const eventTree = useLabelTree('event', sid);
  const carried = useCarried(sid);
  const today = carried.today;
  const overlays = useOverlaySpaces();
  const holidays = useHolidayVersion();
  const multi = useMulti();
  const drop = useEventDrop(sid);
  const [scopeFor, setScopeFor] = useState<{ item: ItemDoc; day: string } | null>(null);

  // ─── 수업 (P6-1) - 셈할 날들을 함께. 교시 줄 수는 보이는 요일끼리 같게(7교시 보충이 있으면 그만큼) ───
  const lessons = useLessonsFor(days, sid);
  const lessonsLoading = useLessonsLoading(sid);
  // 일정을 처음 받는 중이면 빈 날도 '받는 중' (P32-2 - 하루 일정 칸과 같게)
  const eventsWaiting = useFirstLoading('items', sid);
  const periodDefs = useCommonSettings((s) => s.periods);
  const times = useMemo(() => timesOf(periodDefs), [periodDefs]);
  const nowMs = useClock(showClass && days.includes(today));
  const { isClassUnit } = useTeaching();
  const classColorOf = useClassColorOf(date, sid);
  // 진도 (P6-2) - 셈하는 마지막 날까지 (개인 공간에서만 겹친다)
  const { marks } = useProgressMarks(days[days.length - 1]);
  const rowsOf = (shown: readonly string[]) => Math.max(periodDefs.length, ...shown.map((d) => lessons[d]?.cells.length ?? 0));
  const lessonRows = (day: string, rows: number, blank: boolean) => {
    const view = lessons[day];
    if (!showClass || !view || !sid) return undefined;
    const state = day === today ? periodStateAt(times, new Date(nowMs), rows) : null;
    return (
      <WeekLessonRows
        date={day}
        view={view}
        rows={rows}
        nowPeriod={state?.kind === 'during' ? state.period : null}
        isClassUnit={isClassUnit}
        classColorOf={classColorOf}
        marks={marks}
        onOpen={(n) => openLessonPanel({ sid, date: day, n })}
        onLinks={(n) => openLinkViewer({ sid, id: lessonLinkId(day, n) })}
        loading={lessonsLoading}
        chips={weekLessons === 'chips'}
        blank={blank}
      />
    );
  };

  const eventsOf = (day: string) => itemsOn(items, day, 'event');
  // 겹친 공간 그날 일정 (셈할 날들 - 공간마다 그 공간 문서에서) + 항목 → 공간
  const overlayDays = useMemo(() => {
    void holidays;
    const byDay = new Map<string, ItemDoc[]>();
    const spaceOf = new Map<ItemDoc, OverlaySpace>();
    for (const o of overlays)
      for (const day of days)
        for (const ev of itemsOn(o.items, day, 'event')) {
          spaceOf.set(ev, o);
          byDay.set(day, [...(byDay.get(day) ?? []), ev]);
        }
    return { byDay, spaceOf };
  }, [overlays, days, holidays]);
  const spaceOf = (ev: ItemDoc) => overlayDays.spaceOf.get(ev);
  // 구글 캘린더 일정 (P36-4 - 셈할 날들 첫날~끝날, 칸마다 그날 차례. 끄거나 인쇄면 없다)
  const gcalFirst = days.reduce((a, d) => (!a || d < a ? d : a), '');
  const gcalLast = days.reduce((a, d) => (d > a ? d : a), '');
  const gcal = useGcalShown(gcalFirst, gcalLast);
  const sidOf = (ev: ItemDoc) => spaceOf(ev)?.sid ?? sid;

  // ─── 일정 ───
  // Shift 범위는 보이는 차례로 - 요일 칸은 끝낸 일정을 아래로 그리고(P104), 완료 줄을 접으면 숨긴다(P106 WeekDayCard)
  const doneFolded = useEventDoneFold((s) => s.folded);
  const visiblePicks = (shown: readonly string[]): EventPick[] =>
    shown.flatMap((d) => (doneFolded ? eventsOf(d).filter((ev) => !doneOnDay(ev, d)) : doneLast(eventsOf(d), d)).map((ev) => ({ id: ev.id, day: d })));
  const eventClick = (ev: ItemDoc, day: string, shown: readonly string[], e: ReactMouseEvent) => {
    const p = { id: ev.id, day };
    const space = spaceOf(ev);
    // 겹친 일정은 고르기에 들지 않는다 - 고르는 동안은 눌러도 아무 일 없음
    if (space) {
      if (!multi.on) openEventPanel({ sid: space.sid, date: day, id: ev.id });
      return;
    }
    if (e.shiftKey) pickRange(visiblePicks(shown), p);
    else if (multi.on || e.ctrlKey || e.metaKey) togglePick(p);
    else if (sid) openEventPanel({ sid, date: day, id: ev.id });
  };
  const toggleDone = (ev: ItemDoc, day: string, isCarried: boolean) => {
    const space = spaceOf(ev);
    if (space) {
      void setEventDone(space.sid, ev, !doneOnDay(ev, day), { day }).catch(quiet);
      return;
    }
    if (!sid) return;
    // 따라오던 일정을 오늘 칸에서 끝내면 오늘로 옮겨 적는다 (하루 화면과 같다)
    if (isCarried) void setEventDone(sid, ev, true, { carried: { today, order: orderAfter(eventsOf(today)) } }).catch(quiet);
    else void setEventDone(sid, ev, !doneOnDay(ev, day), { day }).catch(quiet);
  };
  const remove = (ev: ItemDoc, day: string) => {
    if (!sid) return;
    if (isGrouped(ev)) setScopeFor({ item: ev, day });
    else void deleteEvent(sid, ev).catch(quiet);
  };

  const grid = (shown: readonly string[], opts: WeekGridOptions = {}) => {
    const weekend = opts.stackWeekend && !opts.arrange ? shown.filter(isWeekendDay) : [];
    const stacked = weekend.length === 2;
    const weekdays = stacked ? shown.filter((d) => !isWeekendDay(d)) : shown;
    // 교시 줄 수는 수업 줄이 서는 날끼리 (한 칸에 모은 토·일은 수업 줄이 없다)
    const rows = rowsOf(weekdays);
    // 수업 줄이 서는 날 모두 시간표도 적은 것도 없으면 빈 교시 줄 대신 한 줄 (P112 - 새로 시작한 선생님에게 '1교시 -' 여섯 줄이 요일마다 섰다)
    const blank = weekdays.length > 0 && weekdays.every((d) => !lessons[d] || isBlankLessonDay(lessons[d]));
    const openDay =
      opts.onOpenDay ??
      ((day: string) => {
        setDate(day);
        setScope('day');
      });
    const card = (day: string, o: { noLessons?: boolean; half?: boolean } = {}) => {
      const pickedHere = new Set(multi.picks.filter((p) => p.day === day).map((p) => p.id));
      return (
        <WeekDayCard
          key={day}
          date={day}
          today={today}
          events={eventsOf(day)}
          carried={day === today ? carried.list : undefined}
          overlay={overlayDays.byDay.get(day)}
          gcal={gcal.length ? gcalListOn(gcal, day) : undefined}
          spaceOf={spaceOf}
          noteCount={itemsOn(items, day, 'note').length}
          evalCount={evalCounts[day] ?? 0}
          sid={sid}
          showEvents={showEvents}
          eventsWaiting={eventsWaiting}
          lessons={o.noLessons ? undefined : lessonRows(day, rows, blank)}
          labelsOf={(ev) => itemLabels(spaceOf(ev)?.tree ?? eventTree, ev.labelIds)}
          pickedIds={pickedHere}
          multiOn={multi.on}
          selected={opts.selected === day}
          fill={opts.fill}
          half={o.half}
          openDayTitle={opts.openDayTitle}
          onOpenDay={() => openDay(day)}
          onAdd={() => sid && openEventPanel({ sid, date: day })}
          onOpenNotes={() => sid && openDayNotes({ sid, date: day })}
          onEventClick={(ev, e) => eventClick(ev, day, shown, e)}
          onToggleDone={(ev, isCarried) => toggleDone(ev, day, isCarried)}
          onDelete={(ev) => remove(ev, day)}
          onOpenLinks={(ev) => {
            const s = sidOf(ev);
            if (s) openLinkViewer({ sid: s, id: ev.id });
          }}
          drop={{ handlers: drop.handlers, over: drop.overDate === day, dragEnabled: drop.dragEnabled, onDragEnd: drop.clearOver }}
          lastYear={opts.extra?.(day)}
        />
      );
    };
    // 칸 수 = 열 수 (인쇄는 --week-cols 열 - index.css)
    const cells = stacked ? weekdays.length + 1 : shown.length;
    return (
      <div data-week-grid className={opts.className ?? weekGridClass(cells)} style={{ ['--week-cols' as string]: cells, ...opts.style }}>
        {opts.arrange
          ? opts.arrange(card)
          : stacked
            ? [
                ...weekdays.map((day) => card(day)),
                // 위 = 토, 아래 = 일. 두 칸은 같은 높이(줄 높이를 반씩 - 많은 쪽 일정이 다 보이게 칸이 자란다)
                <div key="weekend" data-week-weekend className="grid grid-rows-2 gap-2 sm:gap-3 min-w-0">
                  {weekend.map((day) => card(day, { noLessons: true, half: true }))}
                </div>,
              ]
            : shown.map((day) => card(day))}
      </div>
    );
  };

  const dialogs = (
    <>
      {scopeFor && sid && <EventDeleteChooser sid={sid} item={scopeFor.item} day={scopeFor.day} onClose={() => setScopeFor(null)} />}
      {drop.pending && sid && <EventMoveChooser sid={sid} {...drop.pending} onClose={drop.cancel} />}
    </>
  );

  return { grid, dialogs, today };
}
