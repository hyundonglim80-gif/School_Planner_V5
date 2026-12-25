// 주간 요일 카드 하나 (V4 features/week/WeekGrid.tsx의 카드). 주간 화면이 이번 주·다음 주 줄에 쓴다.
//   머리: 요일 · 날짜(토 파랑·일 빨강) · 📝 기록 수(누르면 그날 기록 창 - 하루 화면으로 가지 않는다).
//   수업: 교시 줄(features/lessons/WeekLessonRows - P6-1) - 누르면 'N교시 수정' 칸.
//   일정: 라벨 칩 누르기 = 완료, 글 누르기 = 오른쪽 일정 칸, 마우스를 올리면 ✕, 🔗 n = 연결된 데이터. 오늘 카드에는 이월로 따라오는 일정도(↪).
//   일정 줄 = 한 줄 목록(P104 12-21 사용자 '한 줄 목록으로 보여지는 것을 기본으로 하고 펼칠 수 있게' - 글은 말줄임 …), 줄 맨 앞 ▶/▼ = 그 줄만 펴서 글 전체.
//     누른 것만 이 기기에 기억(하루 일정 칸 목록 줄 ▶/▼와 같은 곳 - notes/entryOpen, 일정 id) · 종이(인쇄)에는 글 전체.
//   차례(P104 - '완료된 일정은 하루 페이지와 같이 하단에'): 끝내지 않은 것(그날 것 → ↪ 따라오는 것 → 겹친 공간 것) 다음 끝낸 것(그날 것 → 겹친 공간 것) - 보이는 자리만, 차례 값은 그대로.
//   접기(P106 12-21 사용자 '하루 페이지에서 완료 일정 접을 수 있는 것과 같이 다른 페이지에서도'): 끝낸 것 앞 '▼ 완료 n' 줄 - 누르면 모든 요일 칸의 끝낸 일정을 접고 편다.
//     하루 일정 칸과 같은 값(day/dayView useEventDoneFold - 이 기기에): 한 곳에서 접으면 하루·주간·한눈에가 함께 접힌다.
//   겹쳐 보기(P17-2): 겹친 공간 일정은 이월 뒤에 공간 색 배경으로(끌기·✕·고르기 없음 - 누르기·완료는 부르는 쪽이 그 공간으로).
//   구글 캘린더 겹쳐 보기(P36-4): 겹친 공간 것 뒤에 읽기 전용 줄(점선 - 누르면 그 일정 창, 수에 넣지 않는다).
//   카드 빈 곳 = 그날 하루 화면(한눈에는 그날 고르기 - P24-2, 고른 날은 outline). + = 그날 새 일정. 일정을 끌어 다른 요일 카드에 놓으면 옮긴다(P5-3 - 마우스 화면만).
import type { ReactNode, MouseEvent as ReactMouseEvent } from 'react';
import { DAY_CELL_BG, DAY_NUMBER_COLOR, dayToneOf } from '../../domain/dayTone';
import { DAY_NAMES, parseDateStr } from '../../domain/dateUtils';
import { periodPosition } from '../../domain/period';
import EventDoneChip, { DoneMark } from '../events/EventDoneChip';
import { useIsMobile } from '../../ui/useIsMobile';
import type { LabelDoc, OverlaySpace } from '../../data/select';
import DueBadge from '../events/DueBadge';
import { spaceTitle } from '../../domain/spaceColor';
import { DROP_TARGET_CLASS, dropTargetProps, eventDragProps, type DropHandlers } from '../events/drag';
import { useHolidayName } from '../../data/holidays';
import HolidayName from '../../ui/HolidayName';
import SchoolEventName from '../school/SchoolEventName';
import { useSchoolSchedule } from '../school/school';
import { doneOnDay, type ItemDoc } from '../events/eventOps';
import EvalCountBadge from '../evaluations/EvalCountBadge';
import { pressKeys } from '../../ui/pressKeys';
import { gcalKey, type GcalShown } from '../../domain/gcalShow';
import { GcalLine } from '../gcal/GcalItems';
import { Glyph } from '../../ui/Icon';
import { isRowExpanded } from '../../domain/entryCollapse';
import { setEntryOpen, useEntryOpen } from '../notes/entryOpen';
import { useEventDoneFold } from '../day/dayView';

export interface WeekDayCardProps {
  date: string;
  today: string;
  events: readonly ItemDoc[];
  /** 오늘 카드에만 - 이월로 따라오는 일정 */
  carried?: readonly ItemDoc[];
  /** 겹쳐 본 다른 공간의 그날 일정 (P17-2 - 수에 넣지 않는다) */
  overlay?: readonly ItemDoc[];
  /** 구글 캘린더 일정 (P36-4 - 그날 차례, 수에 넣지 않는다) */
  gcal?: readonly GcalShown[];
  /** 겹친 일정 → 그 공간 */
  spaceOf?: (ev: ItemDoc) => OverlaySpace | undefined;
  /** 그날 기록 수 */
  noteCount: number;
  /** 그날 조사표 수 (📊 n - P7-4) */
  evalCount?: number;
  /** 조사표 창을 열 공간 */
  sid?: string | null;
  showEvents: boolean;
  /** 일정을 처음 받는 중 (P32-2 - 빈 날도 '일정이 없습니다' 대신 '받는 중') */
  eventsWaiting?: boolean;
  /** 수업 줄 (둘째 줄 '수업'을 켰을 때만) */
  lessons?: ReactNode;
  labelsOf: (ev: ItemDoc) => LabelDoc[];
  pickedIds: ReadonlySet<string>;
  multiOn: boolean;
  /** 고른 날 (한눈에 - 테두리 밖 outline, 오늘 칸 테두리와 겹쳐도 보인다) */
  selected?: boolean;
  /** 칸 높이에 맞추고 넘치면 카드 안에서 스크롤 (한눈에 - 두 줄이 반씩) */
  fill?: boolean;
  /** 한 칸을 둘이 나눠 쓴다 (한눈에 토·일 - 쌓은 모양의 최소 높이 반) */
  half?: boolean;
  /** 카드 빈 곳 title (주지 않으면 '누르면 그날 하루 화면') */
  openDayTitle?: string;
  onOpenDay: () => void;
  onAdd: () => void;
  onOpenNotes: () => void;
  onEventClick: (ev: ItemDoc, e: ReactMouseEvent) => void;
  onToggleDone: (ev: ItemDoc, carried: boolean) => void;
  onDelete: (ev: ItemDoc) => void;
  onOpenLinks: (ev: ItemDoc) => void;
  /** 작년 이맘때 칸 (켰을 때만) */
  lastYear?: ReactNode;
  /** 끌어 옮기기 (drag.useEventDrop) - 놓을 칸·짚은 날·일정에 끌기를 붙일지 */
  drop?: { handlers: DropHandlers; over: boolean; dragEnabled: boolean; onDragEnd: () => void };
}

const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();

function EventChip({
  ev,
  space,
  day,
  today,
  labels,
  picked,
  multiOn,
  carried,
  onClick,
  onToggle,
  onDelete,
  onLinks,
  drag,
  dot = false,
}: {
  drag?: { enabled: boolean; onEnd: () => void };
  /** 접힌 줄의 라벨을 빛깔 점으로 (P112 - 휴대폰) */
  dot?: boolean;
  ev: ItemDoc;
  space?: OverlaySpace;
  day: string;
  today: string;
  labels: LabelDoc[];
  picked: boolean;
  multiOn: boolean;
  carried: boolean;
  onClick: (e: ReactMouseEvent) => void;
  onToggle: () => void;
  onDelete: () => void;
  onLinks: () => void;
}) {
  const done = doneOnDay(ev, day);
  const label = labels[0];
  const pos = periodPosition(ev, day);
  const links = ev.linkIds?.length ?? 0;
  // 한 줄 목록 (P104) - 누르면 그 줄만 편다. 누른 것만 이 기기에 (하루 목록 줄 ▶/▼와 같은 값 - 같은 일정은 같이 펴진다)
  const open = useEntryOpen((s) => isRowExpanded(s.open, ev.id));
  return (
    <div
      data-week-event={ev.id}
      data-week-event-open={open ? '1' : '0'}
      role="button"
      tabIndex={0}
      onKeyDown={pressKeys}
      data-week-event-done={done ? '1' : '0'}
      data-week-carried={carried ? '1' : undefined}
      data-event-picked={picked ? '1' : undefined}
      data-event-space={space?.sid}
      style={space?.tone}
      {...eventDragProps(ev, day, !space && !!drag?.enabled, drag?.onEnd)}
      onClick={(e) => {
        stop(e);
        onClick(e);
      }}
      title={
        space
          ? `${spaceTitle(space)} 일정 - 누르면 오른쪽 칸에서 고치기 (겹쳐 보기)`
          : `누르면 오른쪽 칸에서 고치기 (Ctrl·Shift와 함께 누르면 여러 개 고르기)${drag?.enabled ? ' · 끌어서 다른 날로 옮기기' : ''}`
      }
      className={`group relative flex ${open ? 'items-start' : 'items-center'} gap-0.5 pointer-coarse:gap-1.5 pl-0.5 pr-1.5 py-1 rounded-lg text-xs leading-snug transition-all border hover:shadow-xs cursor-pointer min-w-0 ${
        picked
          ? 'bg-primary/10 border-primary text-primary'
          : carried
              ? 'bg-amber-50/60 border-amber-100 text-slate-800 font-medium'
              : 'bg-blue-50/60 border-blue-100 text-slate-800 font-medium'
      }`}
    >
      {/* 줄 맨 앞 ▶/▼ - 누르면 이 줄만 펴고 접는다 (오른쪽 일정 칸은 열지 않는다 · 종이에는 없다).
          휴대폰은 하루 목록 줄 ▶와 같은 크기·간격(w-5 · gap-1.5) - 넓힌 누르는 자리(tap-area 24px)가 옆 라벨 칩에 닿지 않게 */}
      <button
        type="button"
        data-week-event-expand={ev.id}
        aria-expanded={open}
        onClick={(e) => {
          stop(e);
          setEntryOpen(ev.id, !open);
        }}
        title={open ? '접기' : '펼치기'}
        aria-label={open ? '접기' : '펼치기'}
        className={`tap-area shrink-0 w-4 h-4 pointer-coarse:w-5 pointer-coarse:h-5 flex items-center justify-center rounded text-2xs text-slate-500 hover:text-slate-700 hover:bg-white/80 cursor-pointer ${open ? 'mt-px' : ''}`}
        data-print-hide
      >
        <Glyph e={open ? '▼' : '▶'} />
      </button>
      {/* 접힌 줄 = 한 줄(글만 줄어 …, 칩·🔗 n은 그대로) · 편 줄 = 글이 줄을 바꾼다 */}
      <div data-week-event-line className={`min-w-0 flex-1 ${open ? 'break-words' : 'flex items-center whitespace-nowrap'}`}>
        {multiOn && !space && <input type="checkbox" checked={picked} readOnly tabIndex={-1} className="inline-block align-middle mr-1.5 pointer-events-none" />}
        {carried && (
          <span className="inline-block align-middle mr-1 text-2xs font-bold text-amber-700" title="지난 날에서 이월로 따라오는 일정">
            <Glyph e="↪" />
          </span>
        )}
        {/* 라벨 칩을 누르면 완료 - 끝내면 칩 앞에 ✓ (P10-1, 라벨이 없으면 회색 ○ 칩). 여러 개 고르는 동안은 칩 대신 ✓만 */}
        {multiOn ? (
          done && <DoneMark />
        ) : (
          <EventDoneChip
            label={label ?? null}
            done={done}
            onToggle={onToggle}
            forward={!!label?.props?.forward}
            // 휴대폰 접힌 줄은 라벨을 빛깔 점으로 (P112 - 170px 남짓한 요일 칸에서 칩이 글을 두세 글자로 밀었다) · 편 줄은 이름까지
            dot={dot && !open}
            className={dot && !open ? 'tap-area mr-1 text-2xs' : `mr-1.5 text-2xs px-1.5 py-0.5 ${open ? '' : 'shrink-0 max-w-[5rem]'}`}
            data={{ 'data-week-event-chip': ev.id }}
          />
        )}
        <DueBadge due={ev.due} today={today} completed={done} small />
        <span data-week-event-text title={open ? undefined : ev.text} className={open ? 'inline align-middle' : 'min-w-0 truncate'}>
          {ev.text}
        </span>
        {pos && <span className="inline align-middle shrink-0 ml-1 text-2xs font-bold text-slate-500">({pos.k}/{pos.n})</span>}
        {links > 0 && (
          <button
            type="button"
            data-week-event-links={links}
            onClick={(e) => {
              stop(e);
              onLinks();
            }}
            className="inline-flex align-middle ml-1 whitespace-nowrap bg-yellow-100 text-yellow-800 text-2xs px-1 py-0.5 rounded font-bold border border-yellow-300 shrink-0 hover:bg-yellow-200 cursor-pointer"
            title={`링크된 항목 ${links}개`}
          >
            <Glyph e="🔗" /> {links}
          </button>
        )}
      </div>
      {!multiOn && !space && (
        <button
          type="button"
          data-week-event-delete={ev.id}
          onClick={(e) => {
            stop(e);
            onDelete();
          }}
          title="일정 삭제"
          aria-label="일정 삭제"
          className="absolute -top-1.5 -right-1.5 w-5 h-5 hidden pointer-fine:group-hover:flex items-center justify-center rounded-full bg-white border border-slate-200 shadow-xs text-2xs text-slate-500 hover:text-rose-600 hover:border-rose-200 cursor-pointer"
          data-print-hide
        >
          ✕
        </button>
      )}
    </div>
  );
}

export default function WeekDayCard(props: WeekDayCardProps) {
  const { date, today, events, carried = [], overlay = [], gcal = [], noteCount, showEvents } = props;
  const holiday = useHolidayName()(date);
  // 우리 학교 학사일정 (P6-3 - 나이스, 학교·달마다 담아 둔다)
  const { byDate: schoolEvents } = useSchoolSchedule([date.slice(0, 7)]);
  const tone = dayToneOf(date, holiday);
  const [, m, d] = date.split('-').map(Number);
  const isToday = date === today;
  const count = events.length + carried.length;
  // 끝낸 것은 아래로 (P104 - 하루 일정 칸과 같다): 끝내지 않은 것(그날 것 → ↪ 따라오는 것 → 겹친 공간 것) → 끝낸 것(그날 것 → 겹친 공간 것)
  //   ↪ 따라오는 것은 늘 끝내지 않은 것(끝내면 오늘 일정으로 옮겨 적는다) - 겹친 공간 것은 그 공간 색이라 섞여도 알아본다
  const isDone = (ev: ItemDoc) => doneOnDay(ev, date);
  const mine = (list: readonly ItemDoc[], isCarried = false) => list.map((ev) => ({ ev, isCarried, space: undefined }));
  const others = (list: readonly ItemDoc[]) => list.map((ev) => ({ ev, isCarried: false, space: props.spaceOf?.(ev) ?? null }));
  const undoneRows = [...mine(events.filter((ev) => !isDone(ev))), ...mine(carried, true), ...others(overlay.filter((ev) => !isDone(ev)))];
  const doneRows = [...mine(events.filter(isDone)), ...others(overlay.filter(isDone))];
  // '▼ 완료 n' 줄 접기 (P106 - 하루 일정 칸과 같은 값, 이 기기에)
  const doneFolded = useEventDoneFold((s) => s.folded);
  // 휴대폰은 접힌 일정 줄의 라벨을 빛깔 점으로 (P112)
  const dot = useIsMobile();
  const row = ({ ev, isCarried, space }: { ev: ItemDoc; isCarried: boolean; space: OverlaySpace | null | undefined }) =>
    space === undefined ? (
      <EventChip
        key={ev.id}
        ev={ev}
        day={date}
        today={today}
        labels={props.labelsOf(ev)}
        picked={props.pickedIds.has(ev.id)}
        multiOn={props.multiOn}
        carried={isCarried}
        onClick={(e) => props.onEventClick(ev, e)}
        onToggle={() => props.onToggleDone(ev, isCarried)}
        onDelete={() => props.onDelete(ev)}
        onLinks={() => props.onOpenLinks(ev)}
        dot={dot}
        drag={props.drop ? { enabled: props.drop.dragEnabled, onEnd: props.drop.onDragEnd } : undefined}
      />
    ) : (
      <EventChip
        key={`${space?.sid ?? ''}/${ev.id}`}
        ev={ev}
        space={space ?? undefined}
        day={date}
        today={today}
        labels={props.labelsOf(ev)}
        picked={false}
        multiOn={props.multiOn}
        carried={false}
        onClick={(e) => props.onEventClick(ev, e)}
        onToggle={() => props.onToggleDone(ev, false)}
        onDelete={() => {}}
        onLinks={() => props.onOpenLinks(ev)}
        dot={dot}
      />
    );

  return (
    <div
      data-week-day={date}
      role="button"
      tabIndex={0}
      onKeyDown={pressKeys}
      data-today={isToday ? 'true' : undefined}
      data-board-day-selected={props.selected ? 'true' : undefined}
      aria-current={props.selected ? 'date' : undefined}
      onClick={props.onOpenDay}
      {...(props.drop ? dropTargetProps(props.drop.handlers, date) : {})}
      className={`${DAY_CELL_BG[tone]} rounded-xl border p-2.5 flex flex-col transition-all cursor-pointer group/day hover:shadow-lg hover:border-primary/50 min-w-0 ${
        props.fill ? 'h-full min-h-0 overflow-y-auto overscroll-contain' : `${props.half ? 'min-h-[120px]' : 'min-h-[250px]'} overflow-hidden`
      } ${props.selected ? 'outline-2 outline-offset-2 outline-primary' : ''} ${
        isToday ? 'border-primary ring-2 ring-primary/20 shadow-xs' : 'border-slate-200/80 shadow-xs'
      } ${props.drop?.over ? DROP_TARGET_CLASS : ''}`}
      title={props.openDayTitle ?? '누르면 그날 하루 화면'}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-1 gap-y-1 pb-2.5 border-b border-slate-100 mb-3">
        <div className="flex items-center gap-1 min-w-0 min-h-9">
          {/* 오늘이 아닐 때만 흰 바탕 - 둘을 함께 두면 흰 바탕이 이겨 오늘 요일 글자가 사라졌다(V4) */}
          <span className={`w-6 h-6 shrink-0 rounded-lg flex items-center justify-center font-black text-xs ${isToday ? 'bg-primary text-white shadow-xs' : `bg-white/70 ${DAY_NUMBER_COLOR[tone]}`}`}>
            {DAY_NAMES[parseDateStr(date).getDay()]}
          </span>
          <span className={`text-xs font-bold ${DAY_NUMBER_COLOR[tone]}`} data-week-day-label>
            {m}.{d}
          </span>
          {holiday && <HolidayName name={holiday} tier="week" fill={false} />}
          <SchoolEventName items={schoolEvents[date]} />
        </div>
        {noteCount > 0 && (
          <button
            type="button"
            data-week-notes={noteCount}
            onClick={(e) => {
              stop(e);
              props.onOpenNotes();
            }}
            title={`메모 ${noteCount}건 보기`}
            aria-label={`메모 ${noteCount}건 보기`}
            className="tap-area inline-flex items-center gap-px px-1 py-0.5 rounded border border-amber-200 bg-amber-50 text-amber-700 text-2xs font-bold leading-none hover:bg-amber-100 transition-colors shrink-0 cursor-pointer"
          >
            <span aria-hidden><Glyph e="📝" /></span>
            <span>{noteCount}</span>
          </button>
        )}
        <EvalCountBadge sid={props.sid ?? null} date={date} count={props.evalCount ?? 0} tag="week-evals" />
      </div>

      {props.lessons}

      {showEvents && (
        <div>
          <div className="h-5 text-xs font-extrabold text-slate-500 mb-2 flex items-center justify-between">
            <span>일정</span>
            <div className="flex items-center gap-1">
              {count > 0 && (
                <span data-week-count={count} className="text-xs bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded-full font-bold">
                  {count}
                </span>
              )}
              <button
                type="button"
                data-week-add={date}
                data-print-hide
                onClick={(e) => {
                  stop(e);
                  props.onAdd();
                }}
                className="tap-area ml-1 w-5 h-5 rounded hover:bg-slate-200 text-slate-500 hover:text-primary flex items-center justify-center transition-colors text-xs font-bold leading-none cursor-pointer"
                title="이 날 새 일정 (오른쪽 칸)"
                aria-label="이 날 새 일정"
              >
                +
              </button>
            </div>
          </div>
          {count + overlay.length + gcal.length > 0 ? (
            <div className="space-y-1">
              {undoneRows.map(row)}
              {/* '▼ 완료 n ----' 줄 (P106 - 하루 일정 칸 P98과 같은 꼴) - 누르면 끝낸 일정을 접고 편다. 값은 날짜(칸마다 있는 단추 - 단추 대신 누르기 키는 걸 수 없다) */}
              {doneRows.length > 0 && (
                <button
                  type="button"
                  data-week-done-fold={date}
                  data-week-done-folded={doneFolded ? '1' : '0'}
                  data-week-done-count={doneRows.length}
                  aria-expanded={!doneFolded}
                  onClick={(e) => {
                    stop(e);
                    useEventDoneFold.setState({ folded: !doneFolded });
                  }}
                  title={doneFolded ? '끝낸 일정 펼치기' : '끝낸 일정 접기 (모든 요일·하루 화면 함께 - 이 기기에 기억)'}
                  className="tap-area w-full flex items-center gap-1 pt-1 text-2xs font-bold text-slate-500 hover:text-slate-700 min-w-0 cursor-pointer select-none"
                >
                  <Glyph e={doneFolded ? '▶' : '▼'} />
                  <span>완료</span>
                  <span className="px-1.5 rounded-full bg-slate-100 text-slate-500 shrink-0">{doneRows.length}</span>
                  <span className="flex-1 border-t border-dashed border-slate-200" />
                </button>
              )}
              {!doneFolded && doneRows.map(row)}
              {gcal.map((g) => (
                <GcalLine key={gcalKey(g)} s={g} date={date} at="week" />
              ))}
            </div>
          ) : (
            <div {...(props.eventsWaiting ? { 'data-week-events-waiting': '' } : {})} className="text-xs text-slate-300 py-1 pl-1">
              {props.eventsWaiting ? '일정을 받는 중…' : '일정이 없습니다.'}
            </div>
          )}
        </div>
      )}
      {props.lastYear}
    </div>
  );
}
