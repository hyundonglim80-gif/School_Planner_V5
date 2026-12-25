// 하루 화면 ⏰ 수업 칸 (V4 features/day/DaySchedule.tsx). 교시마다 카드 - 과목 굵고 크게(PC 18px·휴대폰 16px), 과목이 있으면 왼쪽 과목 색 막대(P93-5 - 같은 과목 = 같은 색).
//   - 수업 칸은 계산이다(domain/lessons): 그날 바꾼 칸(lessonDays) → 수업 없는 날 → 그 기간 시간표. '바뀜'은 그날만 바꾼 과목(과목이 보이는 칸만 - 비운 칸은 '수업 없음', P11-1 · 10-16 ✎ → 글자 '바뀜' - 휴대폰은 title이 안 보여 뜻을 몰랐다).
//   - 카드: 첫 줄 교시·반·과목·내용(쪽수), 둘째 줄 단원·차시·준비물(진도 줄)(10-22 사용자 의견). 비고는 없다(P91-2 12-14 사용자 - 수업에 메모를 잇는다, 옛 비고는 이은 메모로 옮긴다).
//   - 교시를 누르면 오른쪽 칸(LessonPanel)에서 고친다(과목 - 일정·메모와 같게, 10-22 사용자 의견). 저장·Ctrl+S는 그 칸이 한다.
//     고친 것은 lessonDays의 그 칸만(field path) - 시간표와 같은 과목은 적지 않는다(features/lessons/lessonOps).
//   - 지금 몇 교시: 교시 시각(시간표 창 '교시')을 적어 두면 오늘은 '지금 · N분 남음' / '다음 · N분 뒤'(머리줄).
//     카드에는 교시 시각을 적지 않는다(P11-1 사용자 의견 - 수업 종 설정에서만 본다, 카드 title에만).
//   - 교과 모드(전담·(중등) 전담 + 담임): 반을 크게·반 색 막대, 수정 칸은 학년-반 + 과목 두 칸, '⏪ 지난 시간' 줄(같은 반·과목의 바로 앞 수업에 이은 메모 첫 줄 - P91-2, 옛 비고 첫 줄).
//   - ▲▼ 위아래 교시와 맞바꾸기, 🔗 링크 추가, 📑 n 연결된 것. 머리줄 ⚙️(시간표 창)는 P103(12-21)에 걷었다 - ⋮ ⏰ 시간표.
//     머리줄 맨 앞 칸 접기 ▼도 P107(12-21 사용자 '수업, 일정 왼쪽 상단의 접기 아이콘은 없어도 될 것 같아. 안 사용해')에 걷었다 - 칸은 늘 펼친 채.
//     카드 ✏️는 없다(11-24 메모 요청 #200 - 교시를 누르면 곧바로 수정 칸이라 같은 일을 하는 단추가 둘이었다).
//   - 📘 진도 줄(features/progress - P6-2): 진도를 넣은 과목이면 그 교시의 차시·준비물, 수정 칸에서 진도가 없으면 '📘 진도 만들기'(개인 공간만).
//   - 🔔 종(features/bell - P6-3): '수업' 옆 단추로 수업 종 설정을 펼친다. 교시 시각이 하나도 없으면 숨긴다(P112 - 시각이 없으면 울 종이 없다, 오늘 칸은 '⏰ 교시 시각 넣기').
//   - 학급(명렬표)이 하나도 없으면 📋 출석부·📢 알림장·🎯 뽑기를 숨긴다(P112 - 새로 시작한 선생님에게는 빈 창 셋, 학급은 시작 준비 카드·학급 화면에서).
//   - 🍚 급식·📚 학사(features/school - P6-3): 카드 아래, 환경설정 '우리 학교'를 골랐을 때만.
// 교과 모드 칸의 🙋 = 그 반·그 교시 교과 출결(P7-2 - 개인 공간에서, 칸의 반이 그 학년도 명렬표에 있을 때). 교시 카드의 반 도구 = 🪑 자리표·🎯 뽑기(P7-3 - 그 반으로 연다).
// 교시마다 📊n = 그 교시 조사표(P7-4). 반 도구·🙋·📊는 적힌 것(출결·조사표 수)이 없으면 마우스를 올려야 보인다(P10-2), 수정 칸에도 같은 단추 줄.
// 카드 / 목록(11-25 메모 요청 #204 - 머리 ☰/▦, 이 기기에 기억 day/dayView): 목록은 교시 하나 = 한 줄 - 교시·반·과목·내용,
//   진도 줄·지난 시간은 카드에서(교시를 누르면 수정 칸). 누르기·▲▼·끌기·떠 있는 단추는 카드와 같다.
//   목록 줄 맨 앞 ▶/▼(11-25 메모 요청 #206 - 메모 화면 목록 줄과 같다) = 그 줄 아래에 진도 줄·지난 시간을 펴고 접는다(이 기기에 기억 - notes/entryOpen).
// 카드 열(#206 - 환경설정 화면 배치 '카드 열', 이 기기에만): 자동 = 휴대폰 2열(일정·메모 칸과 같게)·PC 1열, 1~5열을 고르면 어디서나 그 수.
//   한 줄에 둘 이상이면 카드가 좁아 첫 줄(교시·과목·내용·칩)이 줄을 바꾸고 여백이 준다.
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { lazyWithReload } from '../../app/lazyWithReload';
import { setDate } from '../../app/nav';
import { useCommonSettings } from '../../app/prefs';
import { listWindows, openWindow } from '../../app/windows';
import { academicYearOf, addDays, shortDateLabel } from '../../domain/dateUtils';
import { classLabelOf } from '../../domain/roster';
import { periodSummary, readSubjectPeriods, subjectAttendanceDocId } from '../../domain/subjectAttendance';
import { isBlankLessonDay, lessonsOn, OFF_REASON_LABEL, type LessonCell } from '../../domain/lessons';
import { periodLabel, periodRangeLabel, periodStateAt, timesOf, validPeriods } from '../../domain/periodTimes';
import { normalizeSlotText, parseSlot, previousSlotOf } from '../../domain/teachingSlot';
import { useHolidayName } from '../../data/holidays';
import { useDocs } from '../../data/select';
import { useCurrentSpaceId, usePersonalSpaceId } from '../../data/session';
import { useClock } from '../../ui/useClock';
import { useToday } from '../../ui/useToday';
import { lessonLinkId } from '../links/linkOps';
import { openLinkViewer } from '../links/open';
import { openLinkAdd } from '../links/linkAdd';
import { useClassBell } from '../bell/bell';
import DayMeals from '../school/DayMeals';
import ProgressMarkLine from '../progress/ProgressMarkLine';
import { useProgressMarks } from '../progress/useProgress';
import { slotId } from '../../domain/progress';
import { useClasses } from '../class/classes';
import { openSubjectAttendanceCell } from '../subjectAttendance/open';
import { openSeating } from '../seating/open';
import { openClassroom } from '../classroom/open';
import { ATTENDANCE_PANEL } from '../attendance/open';
import { NOTICE_PANEL } from '../notices/open';
import { openClassPhotos } from '../photos/open';
import { useLessonClassOf } from './lessonClass';
import { reorderDragProps } from '../../ui/reorderDrag';
import { swapLessons } from './actions';
import { linkedMemoLine } from './lessonMemo';
import { openLessonPanel } from './open';
import { useClassColorOf, useTeaching } from './teaching';
import { cachedSubjects, useLessonSource, useLessonsLoading } from './useLessons';
import { classEvalsOf, evalCountsByPlace, evalSubjectFilterOf } from '../../domain/evaluation';
import { useEvaluations, useEvalsOn } from '../evaluations/evalData';
import { openEvalOverview, openEvaluation } from '../evaluations/open';
import { shortcutTarget } from '../../ui/shortcutTarget';
import { isShortcutId } from '../../domain/shortcuts';
import { pressKeys } from '../../ui/pressKeys';
import { FLOAT_TOOLS_ROW, ORDER_ARROWS_EDGE } from '../../ui/cardTools';
import { useReorderToggle } from '../../ui/useReorderToggle';
import { Glyph } from '../../ui/Icon';
import { BTN_SUB, PICK_ON } from '../../ui/buttons';
import { leadGlyph } from '../../ui/glyphText';
import { useDayViewOf } from '../day/dayView';
import { GRID_COLS, useCardCols } from '../../app/cardCols';
import { cappedColumns, useFitColumns } from '../../ui/useFitColumns';
import { useIsMobile } from '../../ui/useIsMobile';
import { useElementWidth } from '../../ui/useElementWidth';
import { useDropdown } from '../../ui/useDropdown';
import { isRowExpanded } from '../../domain/entryCollapse';
import { setEntryOpen, useEntryOpen } from '../notes/entryOpen';
import DayViewToggle from '../day/DayViewToggle';
import { subjectColor } from '../../domain/subjectColor';
import { DAY_PANEL, DAY_PANEL_HEAD, EMPTY_LINE } from '../../ui/dayPanel';

// 🔔 수업 종 설정은 머리의 '종' 단추로 펼 때 받는다 (P49-3 첫 화면 JS - 끊겨서 못 받으면 판 없이)
const BellSettings = lazyWithReload(() => import('../bell/BellSettings'), () => null);

// 교시 칩·카드 왼쪽 막대 = 과목 색 (P93-5 사용자 결정 카드 '과목마다 같은 색' - 옛 교시 차례 색) · 교과 모드 반이 있으면 막대는 반 색

/** 카드 단추 (P41-2 - 예전 P10-2 '마우스를 올렸을 때만'은 안 보여도 자리를 차지했다): 🙋 출결·🪑·🎯·📊·🔗는 PC에서 카드 오른쪽 위에 떠서(ui/cardTools),
 *  적힌 것이 있는 것(출결 요약·📊 n·📑 n)만 카드 줄에 늘. 휴대폰은 적힌 것만 - 나머지는 교시를 눌러 연 수정 칸에서(그 칸에 모두 있다) */
const TOOL_BTN = 'text-slate-500 hover:text-blue-600 p-1 rounded hover:bg-slate-100 text-xs cursor-pointer';
/** 그 반 작성한 조사표 n (12-11 사용자 '새 조사표 만들기와 모양이 같아 구별이 안 된다 - 색을 달리') - 보라 칩, 숫자만 */
const PAST_EVALS_COLOR = 'text-violet-700 bg-violet-50 border border-violet-200 hover:bg-violet-100';
const PAST_EVALS_CHIP = `whitespace-nowrap text-xs font-bold rounded-full px-1.5 py-0.5 cursor-pointer ${PAST_EVALS_COLOR}`;
/**
 * 카드 모양 - 한 줄에 카드가 하나(wide)인가 둘 이상(narrow)인가 (#206). 좁은 카드는 첫 줄을 접어 내리고 여백을 줄인다
 * (휴대폰 360 2열 = 카드 144px - 여백·▲▼를 빼고 남는 93px에 교시 칩과 두 글자 과목이 한 줄에, 긴 과목은 다음 줄에서 말줄임).
 * 교과 모드 반·과목 묶음(slot)은 넓은 카드에서 줄지 않고(11-17 - 줄면 반 이름이 넘쳐 내용 글과 겹쳤다), 좁은 카드에서는 그 줄에 혼자 서서 긴 과목 이름만 말줄임
 * (줄을 바꾸므로 내용 글은 다음 줄 - 묶음이 카드보다 넓으면 카드 밖으로 나갔다: 휴대폰 390·글자 140%에서 글 폭 75px < 묶음 83px).
 * phone = 자동(휴대폰 sm 아래만 2열) · Tailwind가 글을 읽어 만들므로 sm: 갈래도 통째로 적는다
 */
const CARD_LOOK = {
  wide: { grid: 'grid-cols-1 gap-3', row: '', gap: 'gap-3', pad: 'p-3.5', padShort: 'px-3.5 py-2', slot: 'shrink-0' },
  phone: { grid: 'grid-cols-2 gap-2 sm:grid-cols-1 sm:gap-3', row: 'flex-wrap gap-y-1 sm:flex-nowrap', gap: 'gap-1.5 sm:gap-3', pad: 'px-2 py-2.5 sm:px-3.5 sm:py-3.5', padShort: 'px-2 py-2 sm:px-3.5', slot: 'min-w-0 sm:shrink-0' },
  narrow: { grid: 'gap-2 pointer-fine:gap-x-3', row: 'flex-wrap gap-y-1', gap: 'gap-1.5', pad: 'px-2 py-2.5', padShort: 'px-2 py-2', slot: 'min-w-0' },
} as const;
/** 수업 머리 단추 글 - 좁은 칸(휴대폰 · 37.5rem 아래)은 그림만 한 줄 (P93-7 - 다섯 단추가 두 줄을 차지해 첫 화면에 수업 카드가 덜 보였다. 이름은 title·aria-label) */
const NARROW_HIDE = 'hidden @min-[37.5rem]:inline';
/** 머리 도구 단추 꼴 (넓은 줄) */
const HEAD_TOOL_BTN = 'tap-area whitespace-nowrap px-1.5 @min-[37.5rem]:px-2 py-1 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-bold transition-colors cursor-pointer';
/** 머리 도구 하나 - 넓으면 단추, 좁으면 '도구 ▾' 목록의 줄 (P112) */
interface HeadTool {
  key: string;
  /** data-* (사용자 단축키·점검이 찾는 이름 - 단추와 목록 줄이 같다) */
  attrs: Record<string, string | boolean>;
  icon: string;
  /** 넓은 줄의 글 ('' = 그림만) */
  label: string;
  /** 목록 줄의 글 */
  menu: string;
  aria: string;
  title: string;
  run: () => void;
  className?: string;
}
/** 머리 도구를 '도구 ▾'로 접는 섹션 안쪽 폭 (36.5rem - 글자 크기를 따른다) */
const narrowEdgePx = () => 36.5 * (typeof document === 'undefined' ? 16 : parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);
/** 학급(명렬표)이 있어야 쓸 수 있는 머리줄 창 (P112) */
const NEEDS_CLASS = new Set<string>([ATTENDANCE_PANEL, NOTICE_PANEL]);
/** 지난 시간을 거슬러 찾는 날 수 */
const PREV_LOOKBACK_DAYS = 60;

export default function DayLessons({ date }: { date: string }) {
  const sid = useCurrentSpaceId();
  const src = useLessonSource(sid);
  const view = useMemo(() => lessonsOn(date, src), [date, src]);
  // 시간표를 받기 전에는 교시 카드 대신 '받는 중' (P32-2 - 새 기기에서 모든 교시가 '과목 미등록'으로 보였다)
  const loading = useLessonsLoading(sid);
  const dayDoc = useDocs('lessonDays', sid)[date];
  // 지난 시간 줄 = 그 수업에 이은 메모 (P91-2)
  const items = useDocs('items', sid);
  const periods = useCommonSettings((s) => s.periods);
  const times = useMemo(() => timesOf(periods), [periods]);
  const holidayName = useHolidayName();
  const today = useToday();
  const isToday = date === today;
  const nowMs = useClock(isToday);
  const nowState = isToday && !loading ? periodStateAt(times, new Date(nowMs), view.cells.length) : null;
  // 교시 시각이 하나도 없으면 오늘 칸에 '⏰ 교시 시각 넣기' (P99-1 - 처음 교시는 이름만이라 지금 교시·남은 시간·수업 종·교실 화면 시계가 꺼진 채 시작한다)
  const [bellHintOff, setBellHintOff] = useState(() => readBellHintOff());
  const { isClassUnit, showHomeroomTools, preset, mode } = useTeaching();
  const classColorOf = useClassColorOf(date, sid);

  const { reorderAttr, reorderButton } = useReorderToggle('lessons');
  const isMobile = useIsMobile();
  // 카드 / 목록 (#204 - 목록은 한 줄에 교시 하나)
  const look = useDayViewOf('lessons');
  const list = look === 'list';
  // 카드 열 (#206) - 목록은 늘 한 줄에 하나
  const pickedCols = useCardCols((s) => s.lessonCols);
  // 고른 열이라도 칸 폭에 드는 만큼만 (P61)
  const [gridRef, fitCols] = useFitColumns(12, pickedCols > 0 && !list);
  const cardCols = cappedColumns(pickedCols, fitCols);
  const shape = list || cardCols === 1 ? CARD_LOOK.wide : cardCols ? CARD_LOOK.narrow : CARD_LOOK.phone;
  const gridClass = list ? 'grid-cols-1 gap-1.5' : cardCols > 1 ? `${GRID_COLS[cardCols]} ${shape.grid}` : shape.grid;
  // 좁은 카드인가 - 진도 줄 끝 단추(🔗 잇기·이 교시 밀기)는 카드 폭에 들지 않아 수정 칸에서 (자동이면 휴대폰 폭 = sm 아래에서만 2열)
  const narrowCard = !list && (cardCols > 1 || (cardCols === 0 && isMobile));
  // 목록 줄 펴기 (#206 - 누른 것만 이 기기에, 메모 펼침과 같은 곳 - 수업 링크 id 'lesson:날짜:교시')
  const opened = useEntryOpen((s) => s.open);
  // 수업 종 설정 - '⏰ 수업' 옆 🔔 단추로 펼친다 (V4 10-07 사용자 요청 - 시간표 창에서 옮김)
  const bell = useClassBell();
  const [bellOpen, setBellOpen] = useState(false);
  // 좁은 칸(휴대폰·한눈에·옆 칸이 열린 PC)인가 - 머리 도구를 '도구 ▾' 하나로 (P112 - 그림만인 단추 여섯이 무엇인지 몰랐다).
  //   CSS 경계(@container 37.5rem)와 맞춘다: 재는 것은 섹션 안쪽 폭이라 그 여백(1rem)만큼 뺀 36.5rem
  const sectionRef = useRef<HTMLElement>(null);
  const headWidth = useElementWidth(sectionRef, (w) => w < narrowEdgePx(), isMobile ? 0 : 9999);
  const toolsNarrow = headWidth < narrowEdgePx();
  const { open: toolsOpen, setOpen: setToolsOpen, ref: toolsRef, portalRef: toolsPortalRef } = useDropdown();
  const [menuAt, setMenuAt] = useState({ top: 0, left: 0 });
  // 목록이 떠 있는 동안 굴리면 닫는다 (자리가 단추와 어긋나지 않게)
  useEffect(() => {
    if (!toolsOpen) return;
    const close = (e: Event) => {
      if (!toolsPortalRef.current?.contains(e.target as Node)) setToolsOpen(false);
    };
    window.addEventListener('scroll', close, true);
    return () => window.removeEventListener('scroll', close, true);
  }, [toolsOpen, setToolsOpen, toolsPortalRef]);
  // 휴대폰 카드 ⋯ 도구 메뉴 (12-10 사용자 요청 - PC에서 마우스를 올리면 뜨는 단추를 모아) - 연 교시 하나, 메뉴 밖을 누르면 닫힌다
  const [menuFor, setMenuFor] = useState<number | null>(null);
  useEffect(() => {
    if (menuFor === null) return;
    const close = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (!t?.closest?.(`[data-lesson-menu="${menuFor}"], [data-lesson-menu-open="${menuFor}"]`)) setMenuFor(null);
    };
    document.addEventListener('pointerdown', close, true);
    return () => document.removeEventListener('pointerdown', close, true);
  }, [menuFor]);

  // 교과 모드: 같은 반·과목의 바로 앞 수업 (그 수업에 이은 메모 첫 줄을 보인다 - P91-2, 옛 비고 첫 줄)
  const recent = isClassUnit ? cachedSubjects(src, addDays(date, -PREV_LOOKBACK_DAYS), date) : null;
  // 진도는 개인 공간 수업으로 센다 - 그룹 공간에서는 겹치지 않는다
  const { marks } = useProgressMarks(date);
  // PC 자동 열에서 진도가 없는 날은 두 열 (P93-7 - 과목만 있는 교시가 칸 폭 전체를 한 줄씩 써 오른쪽이 비었다). 교과 모드는 지난 시간 줄이 붙어 그대로
  const roomy = cardCols === 0 && !list && !isMobile && !isClassUnit && view.cells.every((c) => !marks[slotId(date, c.n)]);
  const personalSid = usePersonalSpaceId();
  const inPersonal = !!sid && sid === personalSid;
  // 교시마다 조사표 수 (📊n - P7-4)
  const evalCounts = evalCountsByPlace(useEvalsOn(date, sid));
  // 수업의 학급 (P79 - 📷 사진·📊 학급 n 칩): 교과 모드 칸의 반, 반이 없으면 담임반
  const lessonClassOf = useLessonClassOf(date, sid);
  // 학급 도구는 개인 공간에서만이라 내 조사표만 센다
  const myEvals = useEvaluations(personalSid);
  // 교과 출결 (P7-2): 칸의 반 → 그 학년도 명렬표의 학급
  const { classes } = useClasses();
  const subjectAtt = useDocs('subjectAttendance', personalSid ?? '');
  const schoolYear = academicYearOf(date);
  // 🎯 뽑기(담임)의 학급: 교과 + 담임은 담임반, 담임은 학급 화면에서 고른 학급(자리표가 고른다)
  const homeroomClass = preset === 'subjectHomeroom' ? classes.find((k) => k.year === schoolYear && classLabelOf(k) === normalizeSlotText(mode.homeroomClass)) : undefined;
  // 학급이 하나라도 있나 (P112 - 없으면 출석부·알림장·뽑기를 숨긴다)
  const hasClass = classes.length > 0;
  // 🔔 종 - 교시 시각이 있을 때만(P112). 켜 두었거나 펼친 동안은 끌 수 있게 그대로
  const showBell = validPeriods(times).length > 0 || bell.enabled || bellOpen;

  const cellOf = (n: number) => view.cells.find((c) => c.n === n);
  // 시간표가 없는 날 (P93-7 - '과목 미등록' 여섯 줄 대신 한 줄 안내): 쉬는 날이 아니고, 그날 시간표가 없고, 어느 교시에도 적은 것이 없다
  const noTimetable = !view.off && isBlankLessonDay(view);
  const showBellHint = isToday && !loading && !bellHintOff && !view.off && !noTimetable && validPeriods(times).length === 0;
  const [blankShownFor, setBlankShownFor] = useState<string | null>(null);
  const blankFolded = noTimetable && blankShownFor !== date;

  /** 교시를 누르면 오른쪽 칸에서 고친다 (일정·메모와 같게) - 칸을 연 순간의 공간·날짜에 저장 */
  const startEdit = (c: LessonCell) => {
    if (!sid) return;
    openLessonPanel({ sid, date, n: c.n });
  };

  const swap = (a: number, b: number) => {
    const ca = cellOf(a);
    const cb = cellOf(b);
    if (!sid || !ca || !cb) return;
    void swapLessons(sid, date, dayDoc, ca, cb).catch(() => {});
  };

  const subjectOf = (n: number) => cellOf(n)?.subject ?? '';
  /** 머리줄에 적는 한 줄 - 지금 교시 / 다음 교시까지 */
  const nowLine = (() => {
    if (!nowState) return '';
    if (nowState.kind === 'during') {
      return `지금 ${nowState.period}교시${subjectOf(nowState.period) ? ' ' + subjectOf(nowState.period) : ''} · ${nowState.minutesLeft}분 남음`;
    }
    if (nowState.kind === 'break' || nowState.kind === 'before') {
      const p = nowState.next;
      return (nowState.kind === 'break' ? '쉬는 시간 · ' : '') + `다음 ${p}교시${subjectOf(p) ? ' ' + subjectOf(p) : ''} ${nowState.minutes}분 뒤`;
    }
    return '';
  })();

  const offText = view.off ? (view.off === 'holiday' ? `🎌 ${holidayName(date) ?? OFF_REASON_LABEL.holiday}` : view.off === 'vacation' ? '🏖️ 방학' : `🚫 ${OFF_REASON_LABEL.skip}`) : '';
  // 하루 수업 머리줄 단추 (창 목록의 lessonHeader - 알림장·출석부·진도·뽑기는 그 기능을 옮기는 세션이 등록한다)
  const headerWindows = listWindows().filter(
    (d) => d.lessonHeader && (d.show?.({ homeroom: showHomeroomTools, classUnit: isClassUnit }) ?? true) && (hasClass || !NEEDS_CLASS.has(d.id)),
  );
  // 머리 도구 (종·출석부·알림장·진도·뽑기·교실 화면) - 넓으면 단추 줄, 좁으면 '도구 ▾' 하나에 이름과 함께 (P112)
  const headTools: HeadTool[] = [
    ...(showBell
      ? [
          {
            key: 'bell',
            attrs: { 'data-day-bell': true, 'aria-expanded': bellOpen },
            icon: bell.enabled ? '🔔' : '🔕',
            label: '종',
            menu: bell.enabled ? '수업 종 (켜짐)' : '수업 종',
            aria: '수업 종',
            title: '수업 종 - 교시 시작·끝 시각에 종을 울립니다',
            run: () => setBellOpen((v) => !v),
            className: `tap-area whitespace-nowrap px-1.5 @min-[37.5rem]:px-2 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
              bell.enabled ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200' : 'bg-white hover:bg-slate-50 text-slate-500 border-slate-200'
            }`,
          },
        ]
      : []),
    ...headerWindows.map((d) => ({
      key: d.id,
      attrs: { 'data-lessons-tool': d.id, ...(isShortcutId(d.id) ? shortcutTarget(d.id) : {}) },
      icon: d.icon,
      label: d.title,
      menu: d.title,
      aria: d.title,
      title: d.title,
      run: () => openWindow(d.id, { date, ...(sid ? { sid } : {}) }),
    })),
    ...(showHomeroomTools && inPersonal && hasClass
      ? [
          {
            key: 'drawStudent',
            attrs: { 'data-lessons-tool': 'drawStudent', ...shortcutTarget('drawStudent') },
            icon: '🎯',
            label: '뽑기',
            menu: '발표자 뽑기',
            aria: '뽑기',
            title: '발표자 뽑기 - 자리표가 뽑기 칸을 펴서 열립니다',
            run: () => openSeating({ draw: true, classId: homeroomClass?.id }),
          },
        ]
      : []),
    {
      key: 'classroom',
      attrs: { 'data-lessons-tool': 'classroom', ...shortcutTarget('classroom') },
      icon: '📺',
      // 넓은 줄에서는 그림만 (P93-2 - 머리줄 단추가 이미 여섯이라 넓은 꼴 한 줄에서 칸 밖으로 3px 나갔다)
      label: '',
      menu: '교실 화면',
      aria: '교실 화면',
      title: '교실 화면 - 시계·오늘 시간표·타이머 (학생이 봐도 되는 것만) · PC는 새 창으로 열려 다른 모니터(교실 TV)로 옮길 수 있습니다',
      run: openClassroom,
    },
  ];
  const inlineTool = (t: HeadTool) => (
    <button key={t.key} type="button" {...t.attrs} onClick={t.run} title={t.title} aria-label={t.aria} className={t.className ?? HEAD_TOOL_BTN}>
      <Glyph e={t.icon} />
      {t.label && (
        <>
          {' '}
          <span className={NARROW_HIDE}>{t.label}</span>
        </>
      )}
    </button>
  );

  return (
    <section ref={sectionRef} data-day-lessons={date} data-lessons-view={look} {...reorderAttr} className={DAY_PANEL}>
      <div className={`flex flex-wrap items-start @min-[37.5rem]:items-center justify-between gap-2 ${DAY_PANEL_HEAD} mb-4`}>
        {/* 제목은 줄어들지 않는다. 좁으면 오른쪽의 '지금' 안내만 줄어든다 (V4 - '수업'이 '수/업'으로 꺾였다).
            휴대폰은 단추(종·출석부·알림장·진도·뽑기)가 제목 뒤에서 줄을 바꾼다 - 한 줄이면 390px 화면 밖으로 나갔다(P9-3).
            휴대폰의 ☰ 묶음(P103 전에는 ⚙️도)은 첫 줄 오른쪽 끝, '지금' 안내는 그 아래 한 줄(P22-7 - ⚙️가 혼자 한 줄을 차지했다). 넓으면 단추 | 지금 … ☰ 그대로.
            '좁다'는 창 폭(sm)이 아니라 둘레 칸 폭(@container 37.5rem = 글자 100%에서 600px - 하루 화면은 본문 = 창 폭 − 여백이라 sm과 같다): 한눈에 화면의 수업 칸(P24)·수정 칸이 열린 좁은 본문에서도 줄을 바꾼다.
            rem이라 글자를 키우면 경계도 함께 커진다(P57-3 - 600px이면 글자 150%에서 단추 줄이 칸 밖으로 140px 나가 옆 일정 칸 머리의 접기·⚙를 덮었다).
            넓은 꼴에서도 줄은 바꿀 수 있다(P61 - 가로 휴대폰은 둘레가 844px라 넓은 꼴인데 수업 칸은 460px 남짓, 휴대폰 ⇅까지 서면 ⚙가 칸 밖 9px - 넘칠 때만 ⇅☰⚙가 다음 줄) */}
        <div className="flex flex-wrap items-center gap-x-1.5 @min-[37.5rem]:gap-x-2 gap-y-1.5 min-w-0 flex-1 basis-0 @min-[37.5rem]:flex-none @min-[37.5rem]:basis-auto @min-[37.5rem]:shrink-0">
          <div className="flex items-center gap-1.5 @min-[37.5rem]:gap-2 shrink-0 whitespace-nowrap">
            <span className="flex text-primary" aria-hidden>
              <Glyph e="⏰" className="w-5 h-5" />
            </span>
            <h3 className="text-base font-extrabold text-slate-800">수업</h3>
          </div>
          {!toolsNarrow && headTools.filter((t) => t.key === 'bell').map(inlineTool)}
          {offText && (
            <span data-lessons-off={view.off} className="whitespace-nowrap text-2xs font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-600 border border-rose-100" title="이날은 시간표 수업이 없습니다 (그날 따로 적은 과목은 보입니다)">
              {leadGlyph(offText)}
            </span>
          )}
          {toolsNarrow ? (
            headTools.length > 0 && (
              <div ref={toolsRef} className="shrink-0">
                <button
                  type="button"
                  data-lessons-tools-menu
                  aria-expanded={toolsOpen}
                  aria-haspopup="menu"
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    setMenuAt({ top: r.bottom + 4, left: Math.max(8, Math.min(r.left, window.innerWidth - 232)) });
                    setToolsOpen((v) => !v);
                  }}
                  title={headTools.map((t) => t.menu).join(' · ')}
                  className={HEAD_TOOL_BTN}
                >
                  도구 <Glyph e="▾" />
                </button>
                {toolsOpen &&
                  createPortal(
                    <div
                      ref={toolsPortalRef}
                      role="menu"
                      data-lessons-tools-list
                      style={{ top: menuAt.top, left: menuAt.left }}
                      className="fixed z-50 w-56 max-w-[calc(100vw-1rem)] bg-white border border-slate-200 rounded-xl shadow-lg p-1 flex flex-col"
                    >
                      {headTools.map((t) => (
                        <button
                          key={t.key}
                          type="button"
                          role="menuitem"
                          {...t.attrs}
                          onClick={() => {
                            setToolsOpen(false);
                            t.run();
                          }}
                          title={t.title}
                          className="tap-area w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-bold text-slate-700 hover:bg-slate-100 text-left whitespace-nowrap cursor-pointer"
                        >
                          <Glyph e={t.icon} /> {t.menu}
                        </button>
                      ))}
                    </div>,
                    document.body,
                  )}
              </div>
            )
          ) : (
            headTools.filter((t) => t.key !== 'bell').map(inlineTool)
          )}
        </div>
        {nowLine && (
          <div className="order-3 @min-[37.5rem]:order-2 basis-full @min-[37.5rem]:basis-auto flex items-center @min-[37.5rem]:justify-end min-w-0 @min-[37.5rem]:flex-1">
            <span data-now-line className="min-w-0 truncate text-xs font-bold text-primary bg-blue-50 border border-blue-100 rounded-lg px-2 py-1" title={nowLine}>
              <Glyph e="🕘" /> {nowLine}
            </span>
          </div>
        )}
        {showBellHint && (
          <div className="order-3 @min-[37.5rem]:order-2 basis-full @min-[37.5rem]:basis-auto flex items-center gap-0.5 @min-[37.5rem]:justify-end min-w-0 @min-[37.5rem]:flex-1">
            <button
              type="button"
              data-bell-hint
              onClick={() => openWindow('timetable', { tab: 'periods' })}
              title="교시 시각을 넣으면 지금 몇 교시인지·남은 시간·수업 종·교실 화면 시계가 맞춰집니다"
              className={`tap-area min-w-0 truncate px-2 py-1 rounded-lg text-xs font-bold ${BTN_SUB} cursor-pointer`}
            >
              <Glyph e="⏰" /> 교시 시각 넣기
            </button>
            <button
              type="button"
              data-bell-hint-off
              onClick={() => {
                writeBellHintOff();
                setBellHintOff(true);
              }}
              title="이 기기에서 다시 보지 않기"
              aria-label="교시 시각 안내 닫기"
              className="tap-area shrink-0 w-6 h-6 flex items-center justify-center rounded-lg text-xs text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}
        <div className="order-2 @min-[37.5rem]:order-3 shrink-0 flex items-center gap-1">
          {/* 휴대폰 카드 ▲▼ '⇅ 누를 때만'(P59-1)이면 ⇅ */}
          {reorderButton}
          {/* 카드 / 목록 (#204 - 메모 화면 머리줄 ☰/▦와 같은 꼴) */}
          {/* 끝 ⚙️(시간표 창)는 P103(12-21 사용자 '더보기 메뉴에 다 있는 기능이니 없어도 될 것 같아')에 걷었다 - ⋮ ⏰ 시간표 */}
          <DayViewToggle pane="lessons" />
        </div>
      </div>

      {bellOpen && (
        <div className="mb-3 relative" data-day-bell-panel>
          <button
            type="button"
            data-day-bell-close
            onClick={() => setBellOpen(false)}
            className="absolute -top-2 -right-2 z-10 w-6 h-6 flex items-center justify-center bg-white border border-slate-200 rounded-full shadow-xs text-slate-500 hover:text-slate-700 text-xs hover:bg-slate-100 cursor-pointer"
            title="수업 종 설정 닫기"
            aria-label="수업 종 설정 닫기"
          >
            ✕
          </button>
          <Suspense fallback={null}>
            <BellSettings hasTimes={validPeriods(times).length > 0} />
          </Suspense>
        </div>
      )}

      {loading && (
        <p data-lessons-loading className="py-10 text-center text-xs text-slate-500">
          수업을 받는 중…
        </p>
      )}
      {!loading && blankFolded && (
        <div data-lessons-no-timetable className={EMPTY_LINE}>
          <span>이날은 시간표가 없습니다.</span>
          <button type="button" data-lessons-add-timetable onClick={() => openWindow('timetable')} className={`tap-area px-2.5 py-1 rounded-lg text-xs font-bold ${BTN_SUB} cursor-pointer`}>
            <Glyph e="⏰" /> 시간표 넣기
          </button>
          <button type="button" data-lessons-show-blank onClick={() => setBlankShownFor(date)} title="이날만 과목을 적을 교시 칸을 펼칩니다" className="tap-area px-1.5 py-1 rounded-lg text-xs font-bold text-slate-500 hover:text-primary cursor-pointer">
            이날만 적기
          </button>
        </div>
      )}
      {!loading && !blankFolded && (
        <div ref={gridRef} data-lessons-roomy={roomy || undefined} className={`grid ${roomy ? 'grid-cols-1 gap-3 @min-[37.5rem]:grid-cols-2' : gridClass}`}>
          {view.cells.map((c) => {
            const n = c.n;
            const subjectTone = subjectColor(c.subject);
            const colorClass = subjectTone.chip;
            const accentClass = subjectTone.bar;
            const name = periodLabel(periods, n);
            const linkCount = c.linkIds.length;
            const id = lessonLinkId(date, n);
            // 교과 모드에서 칸 글자에 반이 있으면('5-2 과학') 반을 크게, 막대는 반 색. 반이 없는 칸('창체')은 그대로
            const slot = isClassUnit && c.subject ? parseSlot(c.subject) : null;
            // 수업의 학급 (P79): 칸에 적힌 반이면 반 도구·교과 출결도 그 반 (lessonClass - 같은 셈)
            const lessonClass = lessonClassOf(c.subject);
            const slotClass = lessonClass?.fromSlot ? lessonClass.cls : undefined;
            const attSummary = slotClass ? periodSummary(readSubjectPeriods(subjectAtt[subjectAttendanceDocId(slotClass.id, date)]?.periods)[String(n)]) : '';
            const evalCount = evalCounts[String(n)] ?? 0;
            const openAtt = () => slotClass && openSubjectAttendanceCell({ classId: slotClass.id, date, n, subject: slot?.subject });
            const openEval = () => sid && openEvaluation({ sid, date, place: String(n), slot: c.subject });
            const classLabel = lessonClass ? `${lessonClass.cls.grade}-${lessonClass.cls.num}` : '';
            // 그 반의 조사표 (P79 사용자 요청 '수업에서 그 학급의 이전 작성 조사표를 볼 수 있는 칩' · P80 '칩이 안 보임' - 과목·날짜를 가리지 않고, 이 수업에 쓴 것만 뺀다)
            const classEvals = lessonClass ? classEvalsOf(myEvals, { classId: lessonClass.cls.id, date, period: n }) : [];
            const pastEvalCount = classEvals.length;
            const openPastEvals = () => lessonClass && openEvalOverview({ classId: lessonClass.cls.id, subject: evalSubjectFilterOf(classEvals, lessonClass.subject) });
            const openPhotos = () => lessonClass && openClassPhotos({ classId: lessonClass.cls.id, ask: true });
            // 휴대폰 ⋯ 메뉴 줄 = PC 떠 있는 묶음과 같은 것 (이름을 붙여)
            const menuItems: (readonly [key: string, glyph: string, label: string, run: () => unknown])[] = [
              ...(slotClass && !attSummary ? [['attendance', '🙋', '출결', openAtt] as const] : []),
              ...(slotClass
                ? [
                    ['seating', '🪑', '자리표', () => openSeating({ classId: slotClass.id })] as const,
                    ['drawStudent', '🎯', '뽑기', () => openSeating({ classId: slotClass.id, draw: true })] as const,
                  ]
                : []),
              ...(sid && !evalCount ? [['evaluation', '📊', '+ 새 조사표', openEval] as const] : []),
              ...(lessonClass && pastEvalCount > 0 ? [['pastEvals', '📊', `작성한 조사표 ${pastEvalCount}`, openPastEvals] as const] : []),
              ...(lessonClass ? [['photos', '📷', '학생 사진', openPhotos] as const] : []),
              ['link', '🔗', '링크', () => sid && openLinkAdd({ sid, id })] as const,
            ];

            const isNow = nowState?.kind === 'during' && nowState.period === n;
            const isNext = (nowState?.kind === 'break' || nowState?.kind === 'before') && nowState.next === n;
            const range = periodRangeLabel(times, n);
            const slotColor = slot?.cls ? classColorOf(slot.cls) : null;
            const prev = slot?.cls && recent ? previousSlotOf(recent, c.subject, date, n) : null;
            const prevNote = prev ? linkedMemoLine(src.days[prev.date]?.periods?.[prev.period]?.linkIds, items) : '';
            const mark = marks[slotId(date, n)];
            const hasDetails = !!(prevNote || mark);
            // 목록 줄을 폈나 (#206) - 편 줄은 카드처럼 진도 줄·지난 시간
            const open = list && hasDetails && isRowExpanded(opened, id);
            const oneLine = list && !open;
            return (
              <div
                key={n}
                data-lesson-card={n}
                role="button"
                tabIndex={0}
                onKeyDown={pressKeys}
                data-lesson-id={id}
                data-now={isNow ? 'true' : isNext ? 'next' : undefined}
                data-slot-color={slotColor?.name}
                {...reorderDragProps(`lesson:${date}`, n, swap)}
                onClick={() => startEdit(c)}
                title={`${range ? `${range} · ` : ''}눌러서 고치기`}
                className={`group relative ${list ? 'px-3 py-1 rounded-lg' : `${hasDetails ? shape.pad : shape.padShort} rounded-xl min-h-[40px]`} border border-slate-200/70 transition-all flex flex-col justify-between hover:border-primary/50 hover:bg-slate-50/50 cursor-pointer ${
                  c.subject ? `border-l-4 ${slotColor ? slotColor.bar : accentClass}` : ''
                } ${isNow ? 'ring-2 ring-primary/60 bg-blue-50/40' : isNext ? 'ring-1 ring-primary/30' : ''}`}
              >
                <div className={`flex ${list ? 'gap-2' : shape.gap} h-full items-stretch`}>
                  {/* 목록 줄 맨 앞 ▶/▼ (#206) - 펼 것(진도 줄·지난 시간)이 없는 교시는 자리만 (줄 머리를 맞춘다) */}
                  {list && (
                    <button
                      type="button"
                      data-lesson-row-expand={id}
                      aria-expanded={open}
                      disabled={!hasDetails}
                      aria-hidden={hasDetails ? undefined : true}
                      tabIndex={hasDetails ? undefined : -1}
                      onClick={(e) => {
                        e.stopPropagation();
                        setEntryOpen(id, !open);
                      }}
                      title={open ? '접기' : '펼치기 (진도 줄·지난 시간)'}
                      aria-label={open ? '접기' : '펼치기'}
                      className={`tap-area text-slate-500 hover:text-slate-700 text-xs w-5 h-5 -ml-1 flex items-center justify-center rounded hover:bg-slate-100 shrink-0 cursor-pointer ${open ? 'self-start mt-0.5' : 'self-center'} ${hasDetails ? '' : 'invisible'}`}
                    >
                      <Glyph e={open ? '▼' : '▶'} />
                    </button>
                  )}
                  {/* ▲▼ - PC는 카드 왼쪽 여백 안에 떠서 자리를 차지하지 않는다 (P58-1 · 휴대폰은 글 앞 칸에 늘 - 목록은 줄이 높아지지 않게 가로로) */}
                  <div className={`flex ${list ? 'pointer-fine:flex-col' : 'flex-col'} items-center justify-center gap-1 pointer-coarse:gap-1.5 shrink-0 px-1 ${ORDER_ARROWS_EDGE}`}>
                    <button
                      type="button"
                      data-lesson-up={n}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (n > 1) swap(n, n - 1);
                      }}
                      disabled={n <= 1}
                      title="위 교시와 맞바꾸기"
                      aria-label="위 교시와 맞바꾸기"
                      className="tap-area text-slate-500 hover:text-primary disabled:opacity-30 disabled:hover:text-slate-500 p-0.5 pointer-fine:px-0 leading-none text-xs cursor-pointer"
                    >
                      <Glyph e="▲" />
                    </button>
                    <button
                      type="button"
                      data-lesson-down={n}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (n < view.cells.length) swap(n, n + 1);
                      }}
                      disabled={n >= view.cells.length}
                      title="아래 교시와 맞바꾸기"
                      aria-label="아래 교시와 맞바꾸기"
                      className="tap-area text-slate-500 hover:text-primary disabled:opacity-30 disabled:hover:text-slate-500 p-0.5 pointer-fine:px-0 leading-none text-xs cursor-pointer"
                    >
                      <Glyph e="▼" />
                    </button>
                  </div>
                  <div className="flex-1 flex flex-col min-w-0">
                    <div className={`relative flex items-center justify-between gap-1 ${hasDetails && !oneLine ? 'mb-2' : ''}`}>
                      <div className={`flex items-center gap-1.5 min-w-0 flex-1 ${list ? '' : shape.row}`}>
                        <span data-period-color={subjectTone.name} className={`px-2 py-0.5 shrink-0 rounded-lg text-xs font-bold border ${colorClass}`}>{name}</span>
                        {slot?.cls ? (
                          // 반·과목 묶음은 줄지 않는다(좁은 카드 #206는 CARD_LOOK slot) - 좁으면 내용 글이 먼저 준다 (11-17 PC: min-w-0이라 묶음이 반 이름보다 좁아져
                          //   반 이름이 넘쳐 내용 글과 겹쳤다 - 한눈에 오른쪽 하루 칸·하루 화면 + 오른쪽 칸 + 글자 140%). 긴 과목 이름만 10em에서 줄임
                          <span data-lesson-subject={c.subject} className={`flex items-baseline gap-1.5 leading-tight ${list ? 'shrink-0' : shape.slot}`}>
                            <span data-slot-class className="shrink-0 font-extrabold text-base sm:text-lg text-slate-900 tabular-nums">
                              {slot.cls}
                            </span>
                            {slot.subject && (
                              <span data-slot-subject className="truncate max-w-[10em] text-xs sm:text-sm font-bold text-slate-500">
                                {slot.subject}
                              </span>
                            )}
                          </span>
                        ) : (
                          <span data-lesson-subject={c.subject} className={`truncate leading-tight ${c.subject ? 'font-extrabold text-base sm:text-lg text-slate-900' : 'text-sm'}`}>
                            {c.subject || (
                              <span className="text-slate-300 font-normal" title={c.changed ? `이날만 비움 (시간표: ${c.base})` : undefined}>
                                {view.off || c.changed ? '수업 없음' : '과목 미등록'}
                              </span>
                            )}
                          </span>
                        )}
                        {/* 교사에게 가장 필요한 것 = 수업 내용·쪽수: 첫 줄에 교시/반/과목 다음으로 (진도 단원·준비물은 다음 줄) */}
                        {mark && !mark.bumped && mark.lesson?.content && (
                          <span data-lesson-content className="min-w-0 truncate text-sm sm:text-base font-extrabold text-indigo-700">
                            {mark.lesson.content}
                          </span>
                        )}
                        {slotClass && attSummary && (
                          <button
                            type="button"
                            data-subject-attendance={n}
                            onClick={(e) => {
                              e.stopPropagation();
                              openAtt();
                            }}
                            title={`${slot?.cls} ${n}교시 교과 출결 (결과·지각·조퇴)`}
                            className="shrink-0 text-2xs font-bold rounded-full px-1.5 py-0.5 border transition-all cursor-pointer text-rose-700 bg-rose-50 border-rose-200 hover:bg-rose-100"
                          >
                            <span data-subject-att-chip>{attSummary}</span>
                          </button>
                        )}
                        {isNow && nowState?.kind === 'during' && (
                          <span className="shrink-0 text-2xs font-black text-white bg-primary rounded-full px-1.5 py-0.5">지금 · {nowState.minutesLeft}분 남음</span>
                        )}
                        {isNext && (nowState?.kind === 'break' || nowState?.kind === 'before') && (
                          <span className="shrink-0 text-2xs font-bold text-primary bg-blue-50 border border-blue-200 rounded-full px-1.5 py-0.5">다음 · {nowState.minutes}분 뒤</span>
                        )}
                        {linkCount > 0 && (
                          <button
                            type="button"
                            data-lesson-links={n}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (sid) openLinkViewer({ sid, id });
                            }}
                            className="bg-yellow-100 text-yellow-800 text-xs px-1.5 py-0.5 rounded font-bold border border-yellow-300 shrink-0 hover:bg-yellow-200 cursor-pointer"
                            title="연결된 항목 보기"
                          >
                            <Glyph e="📑" /> {linkCount}
                          </button>
                        )}
                        {/* 적힌 것이 있는 📊만 카드 줄에 늘 (P41-2) - 칩들 뒤에 붙인다: 오른쪽 끝에 두면 마우스를 올렸을 때 떠 있는 단추 묶음이 덮는다 */}
                        {sid && evalCount > 0 && (
                          <button
                            type="button"
                            data-lesson-evals={n}
                            data-eval-count={evalCount}
                            onClick={(e) => {
                              e.stopPropagation();
                              openEval();
                            }}
                            className="shrink-0 px-1 py-0.5 rounded hover:bg-slate-100 text-xs transition-all cursor-pointer text-emerald-700 font-bold"
                            title={`조사표 ${evalCount}건`}
                            aria-label={`조사표 ${evalCount}건`}
                          >
                            <Glyph e="📊" />{evalCount}
                          </button>
                        )}
                      </div>
                      {/* 휴대폰 ⋯ = PC에서 마우스를 올리면 뜨는 단추를 모은 메뉴 (12-10 사용자 요청) · 손가락 화면(태블릿·전자칠판)도 (P93-1 - 올릴 마우스가 없다) */}
                      <button
                        type="button"
                        data-lesson-menu-open={n}
                        aria-expanded={menuFor === n}
                        onClick={(e) => {
                          e.stopPropagation();
                          setMenuFor(menuFor === n ? null : n);
                        }}
                        title="도구 (출결·조사표·학생 사진·링크)"
                        aria-label={`${n}교시 도구`}
                        className={`sm:pointer-fine:hidden tap-area shrink-0 px-1.5 py-0.5 rounded-lg text-xs font-black leading-none border cursor-pointer ${menuFor === n ? PICK_ON : 'text-slate-500 bg-white border-slate-200'}`}
                      >
                        ⋯
                      </button>
                      {/* 떠 있는 단추 묶음 (P41-2 - PC만, 마우스를 올리거나 키보드 초점일 때 - 자리를 차지하지 않는다 · P58-1 첫 줄 가운데에 불투명 바탕으로 겹쳐 그 줄을 덮는다) */}
                      <div data-lesson-tools={n} className={FLOAT_TOOLS_ROW}>
                        {slotClass && !attSummary && (
                          <button
                            type="button"
                            data-subject-attendance={n}
                            onClick={(e) => {
                              e.stopPropagation();
                              openAtt();
                            }}
                            title={`${slot?.cls} ${n}교시 교과 출결 (결과·지각·조퇴)`}
                            aria-label={`${slot?.cls} ${n}교시 교과 출결`}
                            className={TOOL_BTN}
                          >
                            <Glyph e="🙋" />
                          </button>
                        )}
                        {/* 교과 모드: 이 반으로 바로 가는 학급 도구 (V4 S8) */}
                        {slotClass && (
                          <span data-class-tools={slotClass.id} className="flex items-center gap-0.5">
                            {(
                              [
                                ['seating', '🪑', '자리표'],
                                ['drawStudent', '🎯', '발표자 뽑기'],
                              ] as const
                            ).map(([tool, icon, label]) => (
                              <button
                                key={tool}
                                type="button"
                                data-class-tool-btn={tool}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openSeating({ classId: slotClass.id, draw: tool === 'drawStudent' });
                                }}
                                title={`${slot?.cls} ${label}`}
                                aria-label={`${slot?.cls} ${label}`}
                                className={TOOL_BTN}
                              >
                                <Glyph e={icon} />
                              </button>
                            ))}
                          </span>
                        )}
                        {sid && !evalCount && (
                          <button
                            type="button"
                            data-lesson-evals={n}
                            data-eval-count={0}
                            onClick={(e) => {
                              e.stopPropagation();
                              openEval();
                            }}
                            className={`${TOOL_BTN} whitespace-nowrap hover:text-emerald-600`}
                            title={slot?.cls ? `${slot.cls} 새 조사표 만들기` : '새 조사표 만들기'}
                            aria-label="새 조사표 만들기"
                          >
                            {/* '+' = 새로 만들기 (12-11 사용자 - 옆 '작성한 조사표 n'과 모양이 같아 구별이 안 됐다) */}
                            <span className="font-black">+</span>
                            <Glyph e="📊" />
                          </button>
                        )}
                        {/* 그 반 조사표 모아 보기 · 학생 사진 (P79·P80 → 12-10 사용자 요청 '새 조사표 만들기처럼 마우스를 올리면') */}
                        {lessonClass && pastEvalCount > 0 && (
                          <button
                            type="button"
                            data-lesson-past-evals={n}
                            data-past-eval-count={pastEvalCount}
                            onClick={(e) => {
                              e.stopPropagation();
                              openPastEvals();
                            }}
                            className={`${PAST_EVALS_CHIP} mx-0.5`}
                            title={`${classLabel} 작성한 조사표 ${pastEvalCount}건 - 모아 보기`}
                            aria-label={`${classLabel} 작성한 조사표 ${pastEvalCount}건 모아 보기`}
                          >
                            <Glyph e="📊" /> {pastEvalCount}
                          </button>
                        )}
                        {lessonClass && (
                          <button
                            type="button"
                            data-lesson-photos={n}
                            onClick={(e) => {
                              e.stopPropagation();
                              openPhotos();
                            }}
                            title={`${classLabel} 학생 사진`}
                            aria-label={`${classLabel} 학생 사진`}
                            className={TOOL_BTN}
                          >
                            <Glyph e="📷" />
                          </button>
                        )}
                        <button
                          type="button"
                          data-lesson-link={n}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (sid) openLinkAdd({ sid, id });
                          }}
                          className={TOOL_BTN}
                          title="링크 추가"
                          aria-label="링크 추가"
                        >
                          <Glyph e="🔗" />
                        </button>
                      </div>
                    </div>

                    {menuFor === n && (
                      <div data-lesson-menu={n} role="menu" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} className="sm:pointer-fine:hidden flex flex-wrap gap-1.5 mt-1.5 mb-1">
                        {menuItems.map(([key, glyph, label, run]) => (
                          <button
                            key={key}
                            type="button"
                            role="menuitem"
                            data-lesson-menu-item={key}
                            onClick={() => {
                              setMenuFor(null);
                              run();
                            }}
                            className={`tap-area shrink-0 whitespace-nowrap px-2 py-1 rounded-lg text-xs font-bold cursor-pointer ${key === 'pastEvals' ? PAST_EVALS_COLOR : BTN_SUB}`}
                          >
                            <Glyph e={glyph} /> {label}
                          </button>
                        ))}
                      </div>
                    )}
                    {!oneLine && prevNote && prev && (
                      <button
                        type="button"
                        data-lesson-prev={prev.date}
                        onClick={(e) => {
                          e.stopPropagation();
                          setDate(prev.date);
                        }}
                        title={`지난 시간에 이은 메모 - 누르면 ${shortDateLabel(prev.date)}로 갑니다`}
                        className={`self-start max-w-full truncate text-left text-xs text-slate-500 hover:text-primary hover:underline cursor-pointer ${mark ? 'mb-1.5' : ''}`}
                      >
                        <Glyph e="⏪" /> 지난 시간 {shortDateLabel(prev.date)} {prev.period}교시: <span className="text-slate-700">{prevNote}</span>
                      </button>
                    )}

                    {/* 차례: 교시·반·과목·내용 / 단원·준비물(진도 줄) */}
                    {!oneLine && mark && <ProgressMarkLine mark={mark} date={date} period={n} hideContent narrow={narrowCard} />}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {/* 우리 학교의 그날 학사일정·급식 (P6-3 - 학교를 고르지 않았으면 없다) */}
      <DayMeals date={date} />
    </section>
  );
}

/** '⏰ 교시 시각 넣기'를 닫았나 (P99-1 - 이 기기에. 시각을 넣으면 저절로 사라지니 닫기는 시각 없이 쓰려는 선생님 몫) */
const BELL_HINT_KEY = 'sp5-bell-hint-off';
function readBellHintOff(): boolean {
  try {
    return localStorage.getItem(BELL_HINT_KEY) === '1';
  } catch {
    return false;
  }
}
function writeBellHintOff() {
  try {
    localStorage.setItem(BELL_HINT_KEY, '1');
  } catch {
    /* 기억 못 해도 이번엔 닫힌다 */
  }
}
