// 한눈에 화면 (P24 - 사용자 손 그림 11-06). 왼쪽 = 이번 달 작은 달력 + 한 주 요일 칸(P24-2 · 11-09 · P35 11-13), 오른쪽 = 고른 날의 수업·일정·메모(하루 화면 칸 그대로).
// 고른 날 = 둘째 줄 날짜(app/nav), ◀▶ = 한 주. 화면 탭은 맨 앞·기본 키 Space(P24-3 Shift+7 → #149 · 11-09 차례), 휴대폰 탭바·밀기에는 없다(주소로 열면 쌓아 보인다).
//
//   ┌11월┬ 월 ┬ 화 ┬ 수 ┐┃┌ 11월 6일 (금) ─────┐
//   │    │    │    │    │┃│ 수업 ┃ 일정        │   ┃ ━ = 경계선(ui/SplitPane) - 끌어서 크기, 두 번 누르면 기본. 비율은 이 기기에(app/boardPrefs)
//   │    ├ 목 ┼ 금 ┼ 토 ┤┃├━━━━━━┻━━━━━━━━━━━━━┤
//   │    │    │ ★  ├ 일 ┤┃│ 메모                │   칸마다 칸 안에서 스크롤, 화면은 창 높이에 맞춘다
//   └────┴────┴────┴────┘┃└─────────────────────┘
// 왼쪽 요일 칸 = 주간 요일 카드 그대로(week/useWeekCards - 수업 줄·일정 칩·📝 n·끌어 옮기기·여러 개 고르기·겹쳐 보기). 카드 빈 곳 = 그날 고르기(★ outline).
// 11-13 사용자 요청(P35): 달 칸은 하나 = 이번 달(고른 날의 달 - 작은 달력 + 그 달 '달력' 일정 목록, BoardMonth), 맨 앞 열 두 줄 높이. 11-09의 아래 칸 '다음 달'은 없앴다.
//   토·일은 수업이 없으니 수업 줄 없이 한 칸을 위(토)·아래(일)로 나눈다. 주말을 감추면 그 칸이 빈다(요일 칸 자리·크기는 그대로).
// 왼쪽 무리 안도 경계선 둘(12-09 사용자 요청 - ui/GridSplitHandle): 이번 달 칸 | 요일 칸(요일 셋은 남은 폭을 똑같이) · 요일 윗줄 / 아랫줄. 쌓은 모양에는 없다.
// 기준(P24-1 ■0): 본문 780px 밑이면 두 무리를 위아래로 쌓고(경계선 없이 화면이 스크롤), 오른쪽 무리 480px 밑이면 수업/일정을 위아래로.
// 수정 칸이 열리면 본문이 줄어도 비율 그대로 접힌다(5장 'P24 오른쪽 칸').
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { setBoardSplit, useBoardSplit } from '../../app/boardPrefs';
import { useLayoutPrefs } from '../../app/layoutPrefs';
import { setDate, useNav } from '../../app/nav';
import { resetBoardRatio } from '../../app/resetTargets';
import { useCurrentSpaceId } from '../../data/session';
import { DAY_NAMES, weekDates, weekdayOf } from '../../domain/dateUtils';
import { fontPercentOf } from '../../domain/fontScale';
import GridSplitHandle from '../../ui/GridSplitHandle';
import SplitPane from '../../ui/SplitPane';
import { useElementWidth } from '../../ui/useElementWidth';
import { MainWidthContext, unscaledWidth, useMainWidth } from '../../ui/useMainWidth';
import { useToday } from '../../ui/useToday';
import DayBody from '../day/DayBody';
import DayEvents from '../day/DayEvents';
import DayJournal from '../day/DayJournal';
import { journalColumnsFor } from '../day/journalColumns';
import DayLessons from '../lessons/DayLessons';
import { useWeekCards } from '../week/useWeekCards';
import BoardMonth from './BoardMonth';
import { shiftMonth } from './monthList';
import { useFitHeight } from './useFitHeight';

/** 본문이 이보다 좁으면 두 무리를 쌓는다 (왼쪽 최소 440 + 오른쪽 최소 320 + 경계선) */
const STACK_BELOW = 780;
/** 오른쪽 무리가 이보다 좁으면 수업/일정을 위아래로 */
const DAY_ROW_MIN = 480;

/** 왼쪽 무리 격자 - 이번 달 칸 몫(%) + 요일 셋이 나머지를 똑같이 · 윗줄 몫(%) + 아랫줄 나머지 */
const monthCols = (m: number) => `minmax(0,${m}fr) repeat(3,minmax(0,${(100 - m) / 3}fr))`;
const weekRows = (t: number) => `minmax(0,${t}fr) minmax(0,${100 - t}fr)`;

/**
 * 한눈에 화면 글자 크기(환경설정 '글자 크기' - 100%면 1). 위 px 경계와 칸 최소 폭에 곱한다(P57-3): 글자를 키우면 같은 글을 담을 칸도 커져야 한다 -
 * 곱하지 않으면 창 폭 900·글자 150%에서 왼쪽 무리가 최소 440px로 남아 작은 달력 날 칸이 12px, 날 숫자(19px)가 넘쳤다. CSS의 rem 경계와 같은 셈.
 */
function useBoardFontScale(): number {
  return useLayoutPrefs((s) => fontPercentOf(s.fontSizes, 'board')) / 100;
}

export default function BoardScreen() {
  const date = useNav((s) => s.date);
  const k = useBoardFontScale();
  const stacked = useMainWidth() < STACK_BELOW * k;
  const boxRef = useRef<HTMLDivElement>(null);
  const height = useFitHeight(boxRef, !stacked);
  const mainRatio = useBoardSplit('main');

  if (stacked) {
    return (
      <div ref={boxRef} data-screen="board" data-board-date={date} data-board-stacked className="animate-fade-in pb-12 flex flex-col gap-6">
        <BoardLeft fit={false} date={date} />
        <div data-board-day-group className="flex flex-col gap-3">
          <DayTitle date={date} />
          <DayBody date={date} />
        </div>
      </div>
    );
  }

  return (
    <div ref={boxRef} data-screen="board" data-board-date={date} className="animate-fade-in flex flex-col" style={height ? { height } : undefined}>
      <SplitPane
        name="board-main"
        direction="row"
        ratio={mainRatio}
        onCommit={(r) => setBoardSplit('main', r ?? resetBoardRatio('main'))}
        minFirst={440 * k}
        minSecond={320 * k}
        label="왼쪽 · 오른쪽 칸 크기"
        className="flex-1"
        first={<BoardLeft fit date={date} />}
        second={<BoardDay date={date} />}
      />
    </div>
  );
}

/**
 * 왼쪽 무리 - [이번 달][월][화][수] / [ 〃 ][목][금][토·일] (11-09 · P35 11-13 사용자 요청 - 달 칸은 두 줄 높이 하나). fit = 화면 높이에 맞춘 칸(두 줄이 반씩, 카드 안 스크롤).
 * 칸은 늘 넷 × 두 줄 - 주말을 감추면 토·일 칸만 빈다. 쌓은 모양은 좁으면(600 밑) 둘씩: [이번 달][월] / [ 〃 ][화] / [수][목] / [금][토·일].
 */
function BoardLeft({ fit, date }: { fit: boolean; date: string }) {
  const sid = useCurrentSpaceId();
  const showWeekend = useNav((s) => s.showWeekend);
  const week = useMemo(() => weekDates(date), [date]);
  const shown = showWeekend ? week : week.slice(0, 5);
  const cards = useWeekCards(sid, date, week);
  // 넘겨 보는 달 - 고른 날이 바뀌면 그 달로 (고른 날과 함께 기억한다)
  const [peek, setPeek] = useState<{ base: string; ym: string } | null>(null);
  const ym = peek?.base === date ? peek.ym : date.slice(0, 7);
  const step = (n: 1 | -1) => setPeek({ base: date, ym: shiftMonth(ym, n) });
  const [mon, tue, wed, thu, fri, sat, sun] = week;
  const k = useBoardFontScale();
  const monthRatio = useBoardSplit('month');
  const weekRatio = useBoardSplit('week');
  // 경계선 둘 (화면 높이에 맞춘 모양에서만) - 격자의 자식으로 떠서 칸 사이 틈에 놓인다
  const handles = fit
    ? [
        <GridSplitHandle
          key="split-month"
          name="board-month"
          axis="col"
          ratio={monthRatio}
          onCommit={(r) => setBoardSplit('month', r ?? resetBoardRatio('month'))}
          template={monthCols}
          gaps={3}
          minFirst={120 * k}
          minSecond={3 * 80 * k}
          label="이번 달 칸 · 요일 칸 크기"
        />,
        <GridSplitHandle
          key="split-week"
          name="board-week"
          axis="row"
          ratio={weekRatio}
          onCommit={(r) => setBoardSplit('week', r ?? resetBoardRatio('week'))}
          template={weekRows}
          gaps={1}
          minFirst={80 * k}
          minSecond={80 * k}
          label="요일 칸 윗줄 · 아랫줄 크기"
          // 이번 달 칸은 두 줄 높이라 요일 칸 위에만 (여백 + 달 칸 + 틈부터)
          span={{ start: `calc(0.25rem + (100% - 0.5rem - 3 * 0.5rem) * ${monthRatio} / 100 + 0.5rem)`, end: '0.25rem' }}
        />,
      ]
    : [];
  const common = {
    arrange: (card: (day: string, o?: { noLessons?: boolean; half?: boolean }) => ReactNode) => [
      // 달 칸은 두 줄 높이(row-span-2) - 아랫줄은 목·금·토/일부터
      <BoardMonth key="month" date={date} week={week} fit={fit} ym={ym} onStep={step} />,
      card(mon),
      card(tue),
      card(wed),
      card(thu),
      card(fri),
      // 토·일 = 한 칸을 위·아래로 (수업 줄 없이 - 주말에는 수업이 없다)
      showWeekend && (
        <div key="weekend" data-board-weekend className={fit ? 'grid grid-rows-2 gap-2 min-h-0' : 'flex flex-col gap-2'}>
          {card(sat, { noLessons: true, half: true })}
          {card(sun, { noLessons: true, half: true })}
        </div>
      ),
      ...handles,
    ],
    selected: date,
    onOpenDay: setDate,
    openDayTitle: '누르면 이 날을 고른다 - 오른쪽에 그날 수업·일정·메모',
  };
  return (
    <div
      data-board-left
      data-board-pane={fit ? 'left' : undefined}
      data-today-area={week.includes(cards.today) ? 'true' : undefined}
      className={fit ? 'flex-1 min-h-0 overflow-y-auto overscroll-contain' : '@container'}
    >
      {fit
        ? cards.grid(shown, {
            ...common,
            fill: true,
            className: 'relative grid gap-2 h-full min-h-80 p-1',
            style: { gridTemplateColumns: monthCols(monthRatio), gridTemplateRows: weekRows(weekRatio) },
          })
        : cards.grid(shown, { ...common, className: 'grid grid-cols-2 @min-[37.5rem]:grid-cols-4 gap-2 p-1' })}
      {cards.dialogs}
    </div>
  );
}

/** 고른 날 이름 (둘째 줄은 주 이름이라 여기에) */
function DayTitle({ date }: { date: string }) {
  const today = useToday();
  const [, m, d] = date.split('-').map(Number);
  return (
    <h2 data-board-day-title={date} className="flex items-center gap-2 px-1 text-sm font-extrabold text-slate-700">
      {m}월 {d}일 ({DAY_NAMES[weekdayOf(date)]})
      {date === today && <span className="px-1.5 py-0.5 rounded-full bg-primary/10 text-primary text-2xs font-bold">오늘</span>}
    </h2>
  );
}

/** 칸 하나 - 칸 안에서 스크롤, 휠·위아래 밀기는 날짜를 넘기지 않는다(app/useGlobalGestures) */
function Pane({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div data-board-pane={name} className="@container flex-1 min-h-0 overflow-y-auto overscroll-contain rounded-xl">
      {children}
    </div>
  );
}

/** 메모 칸 - 메모 열 수는 이 칸 폭으로(하루 화면은 본문 폭). 열 수가 바뀔 때만 다시 그린다.
 *  이 칸은 스크롤 칸이라 카드 밖을 자른다 - 카드 왼쪽 테두리에 걸친 ▲▼ 손잡이(#202)가 잘리지 않게 카드 줄만 왼쪽 여백(edgeRoom - 머리 상자는 위 수업 칸과 맞춘 그대로) */
function MemoPane({ date }: { date: string }) {
  const ref = useRef<HTMLDivElement>(null);
  // PC 한눈에 글자 바탕(90%)은 걷고 견준다 - 하루 화면(바탕 100%) 본문 폭과 같게 (ui/useMainWidth unscaledWidth)
  const width = unscaledWidth(useElementWidth(ref, (w) => journalColumnsFor(unscaledWidth(w)), 360));
  return (
    <div ref={ref} data-board-pane="memo" className="@container flex-1 min-h-0 overflow-y-auto overscroll-contain rounded-xl">
      <MainWidthContext.Provider value={width}>
        <DayJournal date={date} edgeRoom />
      </MainWidthContext.Provider>
    </div>
  );
}

/** 오른쪽 무리 - 고른 날 이름 + 위(수업 | 일정) / 메모. 토글을 끄면 남은 쪽이 다 쓴다(하루 화면과 같다) */
function BoardDay({ date }: { date: string }) {
  const showEvents = useNav((s) => s.showEvents);
  const showClass = useNav((s) => s.showClass);
  const dayRatio = useBoardSplit('day');
  const memoRatio = useBoardSplit('memo');
  const groupRef = useRef<HTMLDivElement>(null);
  const rowMin = DAY_ROW_MIN * useBoardFontScale();
  const dayRow = unscaledWidth(useElementWidth(groupRef, (w) => unscaledWidth(w) >= rowMin, rowMin, rowMin)) >= rowMin;

  const lessons = (
    <Pane name="lessons">
      <DayLessons date={date} />
    </Pane>
  );
  const events = (
    <Pane name="events">
      <DayEvents date={date} />
    </Pane>
  );
  const top =
    showClass && showEvents ? (
      <SplitPane
        name="board-day"
        direction={dayRow ? 'row' : 'column'}
        ratio={dayRatio}
        onCommit={(r) => setBoardSplit('day', r ?? resetBoardRatio('day'))}
        minFirst={dayRow ? 200 : 100}
        minSecond={dayRow ? 160 : 100}
        label="수업 · 일정 칸 크기"
        className="flex-1"
        first={lessons}
        second={events}
      />
    ) : showClass ? (
      lessons
    ) : showEvents ? (
      events
    ) : null;

  return (
    <div ref={groupRef} data-board-day-group className="flex-1 min-h-0 flex flex-col gap-2">
      <DayTitle date={date} />
      {top ? (
        <SplitPane
          name="board-memo"
          direction="column"
          ratio={memoRatio}
          onCommit={(r) => setBoardSplit('memo', r ?? resetBoardRatio('memo'))}
          minFirst={120}
          minSecond={120}
          label="위 칸 · 메모 칸 크기"
          className="flex-1"
          first={top}
          second={<MemoPane date={date} />}
        />
      ) : (
        <MemoPane date={date} />
      )}
    </div>
  );
}
