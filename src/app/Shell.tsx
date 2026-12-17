// 로그인한 뒤의 껍데기: 머리줄(첫 줄·둘째 줄) · 본문(지금 화면) · 휴대폰 탭바. V4 components/Layout.tsx의 틀.
//
// V4 Layout은 창 30여 개의 열림 상태와 키 처리를 모두 들고 있었다(1,200줄). V5는 창을 창 목록(windows.ts)에,
// 키를 단축키 한 곳(shortcuts.ts)에 두고, 여기는 자리만 잡는다.
import { Suspense, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import EventAlarms from '../features/events/EventAlarms';
import ForwardMarks from '../features/events/ForwardMarks';
import MultiSelectGate from '../features/events/MultiSelectGate';
import { useEventShortcuts } from '../features/events/shortcuts';
import { useNoteShortcuts } from '../features/notes/shortcuts';
import { useTimetableShortcuts } from '../features/timetable/shortcuts';
import { useProgressShortcuts } from '../features/progress/shortcuts';
import { useClassBellRunner } from '../features/bell/bell';
import { usePrintShortcut } from './printScreen';
import { useClassShortcuts } from '../features/class/view';
import { useAttendanceShortcuts } from '../features/attendance/open';
import { useNoticeShortcuts } from '../features/notices/shortcuts';
import { useBackupShortcuts } from '../features/backup/shortcuts';
import { useSeatingShortcuts } from '../features/seating/open';
import { useClassroom, useClassroomShortcut } from '../features/classroom/open';
import { useSearchFocusRunner } from '../features/search/focus';
import { useTrashAutoEmpty } from '../features/trash/auto';
import { useGcalOverlayAuto } from '../features/gcal/overlayAuto';
import { LITE } from '../data/lite';
import BigoMoveRunner from '../features/lessons/BigoMoveRunner';
import { LiteRunners } from './LiteRunners';
import { ServerRunners } from './ServerRunners';
import { useWeekShortcuts } from '../features/week/prefs';
import GoogleLoginPrompt from '../features/auth/GoogleLoginPrompt';
import { retireOldClipboard } from '../data/clipboardRetire';
import { deleteDraftsByPrefix, OLD_CHAT_DRAFT_PREFIXES } from '../data/drafts';
import { useSession } from '../data/session';
import AutoBackupBanner from '../features/backup/AutoBackupBanner';
import StorageAttachBanner from '../features/backup/StorageAttachBanner';
import DraftsBanner from '../features/drafts/DraftsBanner';
import NewYearBanner from '../features/newYear/NewYearBanner';
import { useShareReceiver } from '../features/share/receive';
import NewBuildBanner from './NewBuildBanner';
import InstallBanner from './InstallBanner';
import FirstGuideHost from './FirstGuideHost';
import { WhenStartDone } from '../features/lessons/WhenStartDone';
import PendingWritesBanner from './PendingWritesBanner';
import ShortcutRecordGate from './ShortcutRecordGate';
import { startRecordFromPopup } from './shortcutRecord';
import { usePendingWritesGuard } from './pendingWritesGuard';
import ColumnResizer from '../ui/ColumnResizer';
import { preloadLazyIcons } from '../ui/lazyIcons';
import { useImageViewer } from '../ui/imageViewerStore';
import { lazyWithReload } from './lazyWithReload';
import { RIGHT_COLUMN_CSS_WIDTH, useDocked, useSidePopups } from '../ui/sideColumn';
import SideTabs from '../ui/SideTabs';
import { MainWidthContext, unscaledWidth } from '../ui/useMainWidth';
import { startRouting } from './history';
import Header from './Header';
import { useHeaderFold } from './headerFold';
import HeaderFoldHandle from './HeaderFoldHandle';
import { runFromButton, useAppKeys } from './keys';
import { SHORTCUT_ACTIONS, type ShortcutId } from '../domain/shortcuts';
// 환경설정 값 단축키(P28-2)의 할 일을 키 처리에 단다
import './optionShortcuts';
import { useLayoutPrefs, useSideLeft } from './layoutPrefs';
import MobileTabBar from './MobileTabBar';
import { useNav, useSemesterFollow } from './nav';
import { isDatelessScope } from './route';
import { SCREEN_COMPONENTS } from './screens';
import { usePopupBridge } from './popupWindows';
import SecondRow from './SecondRow';
import { useGlobalGestures } from './useGlobalGestures';
import WindowHost from './WindowHost';
import './windowList';
import { closeAllWindows, useWindows } from './windows';
import { Glyph } from '../ui/Icon';

// 누를 때만 쓰는 부품은 그때 나눠 받는다 (P44-2 첫 화면 JS - DESIGN 10장 12). 끊겨 못 받으면 그리지 않는다.
const ImageViewer = lazyWithReload(() => import('../ui/ImageViewer'), () => null);
// 📺 교실 화면 (P93-2) - 열 때만 나눠 받는다
const ClassroomScreen = lazyWithReload(() => import('../features/classroom/ClassroomScreen'), () => null);

/** 팝업창 설명서의 '열어 보기'(P70 따라 하기) - 그 기능을 이 큰 창에서. 아는 단축키 기능만 (소식은 같은 주소의 창에서만 온다) */
function runFromPopup(id: string) {
  if (SHORTCUT_ACTIONS.some((a) => a.id === id)) runFromButton(id as ShortcutId);
}

export default function Shell() {
  const scope = useNav((s) => s.scope);
  const viewerOpen = useImageViewer((s) => s.images.length > 0);
  const classroomOpen = useClassroom((s) => s.open);

  // 주소와 맞물린다 (뒤로가기 = 앞 화면, 새로고침해도 그 자리)
  useEffect(() => startRouting(), []);
  // 창 안에서만 쓰는 선 아이콘 경로 - 첫 화면이 뜬 뒤 미리 받아 둔다(창을 처음 열 때 빈 칸이 보이지 않게 - P54-1)
  useEffect(() => {
    const t = setTimeout(() => void preloadLazyIcons(), 2000);
    return () => clearTimeout(t);
  }, []);
  useGlobalGestures();
  // 년간 학기 칩 - 학기가 바뀌면 지금 학기로 (P26-3)
  useSemesterFollow();
  useAppKeys();
  // 창 위치 '팝업창' - 팝업창에서 옮긴 화면·새로 저장한 것·단축키 설정 시작을 받는다 (app/popupWindows)
  usePopupBridge(undefined, startRecordFromPopup, undefined, runFromPopup);
  // ＋ 새로 → 새 일정 (단축키 newEvent)
  useEventShortcuts();
  useNoteShortcuts();
  useTimetableShortcuts();
  useProgressShortcuts();
  useClassBellRunner();
  usePrintShortcut();
  useClassShortcuts();
  useAttendanceShortcuts();
  useNoticeShortcuts();
  useBackupShortcuts();
  // 다른 앱에서 공유받은 것 → 새 메모 칸 (P8-3)
  useShareReceiver();
  useSeatingShortcuts();
  useClassroomShortcut();
  // 작년 이맘때 보이기 / 숨기기 (주간)
  useWeekShortcuts();
  // 검색 결과로 간 카드 짚기 (P5-4)
  useSearchFocusRunner();
  // 휴지통 자동 비우기 - 하루 한 번 (P5-4)
  useTrashAutoEmpty();
  // 겹쳐 볼 구글 캘린더 받기 (P36-3 - 고른 것이 없으면 하는 일 없음)
  useGcalOverlayAuto();
  // 구글 캘린더 자동 보내기는 서버가 있어야 한다 - 아래 <ServerRunners />(SP5만, P66-2)
  // 📋 클립보드 탭은 P93-9에 걷었다 - 이 기기에 남은 옛 복사 목록(비밀번호·캡처가 지나간 것)을 지운다
  // 💬 대화는 P96에 걷었다 - 방 글 칸이 남긴 쓰던 글·보내는 중 글(쓰던 글 보관)을 지운다(로그아웃 물음의 수에 섞이지 않게)
  const uid = useSession((s) => s.user?.uid);
  useEffect(() => {
    if (!uid) return;
    void retireOldClipboard(uid);
    void deleteDraftsByPrefix(uid, OLD_CHAT_DRAFT_PREFIXES);
  }, [uid]);
  // 서버가 아직 받지 않은 저장이 있으면 탭을 닫기 전에 묻는다 (P14-6 ■1 - 끊긴 동안 쓰기는 메모리에만)
  usePendingWritesGuard();

  // 오른쪽 줄(창·쓰는 칸)이 하나라도 서 있으면 그 폭만큼 화면을 줄인다. 폭은 모든 칸이 같다.
  // 창 위치 '왼쪽 칸'(P47-2)이면 줄이 왼쪽에 서고 화면을 오른쪽으로 민다 - 경계선·▶ 손잡이도 거울처럼
  const rightOpen = useSidePopups((s) => s.order.length > 0);
  const sideLeft = useSideLeft();
  const docked = useDocked();
  // 휴대폰은 창이 화면을 덮는다 - 그때 '저장을 기다립니다' 띠는 창 위에 뜬다
  const windowCovers = useWindows((s) => s.windows.length > 0) && !docked;
  // 머리줄 접기 - 내용만 크게 본다 (메모 요청 #142, 이 기기에 기억)
  const folded = useHeaderFold((s) => s.folded);
  // 경계선을 끌어 바꾼 폭. 칸들은 body 아래에 그려지므로(createPortal) 문서 맨 위에 건다.
  const rightPanelWidth = useLayoutPrefs((s) => s.rightPanelWidth);
  useEffect(() => {
    const root = document.documentElement.style;
    if (rightPanelWidth) root.setProperty('--right-column-w', `${rightPanelWidth}px`);
    else root.removeProperty('--right-column-w');
  }, [rightPanelWidth]);

  // 머리줄 높이를 --app-header-h로 알려 둔다. 머리줄에 붙어 따라 내려가는 칸(메모 화면의 라벨 거르개 등)이
  // 그만큼 아래에 멈춘다. 머리줄은 줄바꿈과 D-Day 표시에 따라 높이가 달라지므로 재서 쓴다.
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = headerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const root = document.documentElement;
    const ro = new ResizeObserver(() => root.style.setProperty('--app-header-h', `${el.offsetHeight}px`));
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty('--app-header-h');
    };
  }, []);

  // 본문의 실제 폭은 화면만 받는다(MainWidthBox) - 껍데기가 들면 칸이 열리며 줄어드는 동안 껍데기·창까지 다시 그린다
  const mainRef = useRef<HTMLElement>(null);

  const Screen = SCREEN_COMPONENTS[scope];

  return (
    <div
      className="min-h-screen bg-bg-body text-slate-900 transition-[padding] duration-200"
      style={rightOpen ? (sideLeft ? { paddingLeft: RIGHT_COLUMN_CSS_WIDTH } : { paddingRight: RIGHT_COLUMN_CSS_WIDTH }) : undefined}
    >
      {/*
        머리줄 접기 (메모 요청 #142 - app/headerFold): 접으면 머리줄 요소는 높이 0으로 화면 위에 붙어 남고(높이를 재는 곳 - --app-header-h·한눈에 높이·오늘로 가기 - 이 0을 받는다),
        첫 줄·둘째 줄은 그린 채 감춘다 - 지우면 휴대폰 둥근 ＋(첫 줄이 body에 그린다)가 사라지고, display:none이면 머리줄 단추에 건 '단추 대신 누르기' 키가 단추를 찾지 못한다.
      */}
      {/* data-fixed-font = 머리줄은 화면마다 다른 글자 크기를 따르지 않고 늘 100% (메모 요청 #145 - index.css) */}
      <header
        ref={headerRef}
        data-fixed-font
        data-header-folded={folded ? '' : undefined}
        className={folded ? 'sticky top-0 z-40 h-0' : 'sticky top-0 z-40 bg-white/95 backdrop-blur-sm px-4 py-3 border-b border-border shadow-xs flex flex-col gap-2.5'}
      >
        <div data-header-rows className={folded ? 'invisible relative h-0 overflow-hidden' : 'contents'}>
          <Header />
          {!isDatelessScope(scope) && <SecondRow />}
        </div>
        {/* 📴 끊겨 저장을 기다림 - 앱을 닫지 마세요 (P14-6 ■1). 휴대폰에서 창이 덮으면 창 위에, 머리줄을 접었으면 화면 위에 띄운다 */}
        <PendingWritesBanner floating={windowCovers || folded} />
        {/* ▲ 접기 / ▼ 펴기 손잡이 - 머리줄 아래 가운데, 접으면 화면 위 가운데 */}
        <HeaderFoldHandle folded={folded} />
      </header>

      {/* 아래 탭바에 내용이 가리지 않도록 아래 여백을 둔다. 한눈에 화면만 폭 제한(1280px)을 푼다 - 칸이 열하나라 넓은 모니터에서 덕을 본다(P24).
          머리줄을 접으면 위 여백을 손잡이 높이보다 넉넉히 둔다(휴대폰 12px → 20px - 맨 위에서는 손잡이가 내용을 가리지 않게) */}
      <main ref={mainRef} className={`@container px-3 py-3 sm:p-5 ${folded ? 'pt-5' : ''} ${scope === 'board' ? '' : 'max-w-7xl'} mx-auto pb-24 sm:pb-5`}>
        <NewBuildBanner />
        {/* 📱 앱으로 설치 안내 (P64 - 설치하지 않은 기기, ✕ = 이 기기에서 다시 뜨지 않음) · '👣 시작 준비' 카드가 선 동안은 쉰다(P89-5 - 카드 단계가 대신) */}
        <WhenStartDone>
          <InstallBanner place="shell" />
        </WhenStartDone>
        <AutoBackupBanner />
        {/* 📎 예전 저장소(Firebase Storage) 첨부 n개 - 드라이브로 모으기 (P32-1, PC·개인 공간) */}
        <StorageAttachBanner />
        {/* 앱을 열 때 남은 쓰던 글 '📝 저장하지 않은 글 n개 - 보기' (P14-6 ■1b) */}
        <DraftsBanner />
        <NewYearBanner />
        <MainWidthBox target={mainRef} scope={scope}>
          <Suspense fallback={<p className="p-6 text-xs text-slate-500">불러오는 중…</p>}>
            <Screen />
          </Suspense>
        </MainWidthBox>
      </main>

      <MobileTabBar />

      {/* 창·쓰는 칸 (창 목록). 화면과 따로 살아서 다른 화면으로 옮겨도 남는다. */}
      <WindowHost />
      {!LITE && <ServerRunners />}
      {LITE && <LiteRunners />}
      {/* 👣 처음 쓰는 선생님께 안내 창 (P97 - 저절로 여는 때는 위 껍데기 문 둘, 설명서 첫 화면에서도) - 열 때만 받는다 */}
      <FirstGuideHost />
      {/* 수업 비고 → 그 수업에 이은 메모 (P91-2 - 남아 있을 때만) */}
      <BigoMoveRunner />
      {/* ⏰ 일정 알림 (앱 안 - 서버 푸시는 P8-2) */}
      <EventAlarms />
      {/* 이월: 처음 따라오는 일정에 carrying 한 번 (DESIGN 5-1) */}
      <ForwardMarks />
      {/* '구글 로그인이 필요합니다' - 드라이브·캘린더를 쓰다 토큰이 만료됐는데 로그인 창이 막힐 때 (data/google) */}
      <GoogleLoginPrompt />
      {/* 사진 크게 보기 (ui/imageViewer) - 열 때만 나눠 받는다 (P44-2) */}
      {viewerOpen && (
        <Suspense fallback={null}>
          <ImageViewer />
        </Suspense>
      )}
      {/* 📺 교실 화면 (P93-2 - 교실 TV에 띄우는 시계·시간표·타이머) - 열 때만 받는다 */}
      {classroomOpen && (
        <Suspense fallback={null}>
          <ClassroomScreen />
        </Suspense>
      )}
      {/* 여러 개 고르기 - 고르는 동안 화면 아래 동작 줄 (켤 때만 받는다 - P44-2) */}
      <MultiSelectGate />
      {/* ⌨️ 단축키 설정 - 메뉴·단추를 눌러 고르는 동안 아래 띠 (P18-1 · 고르는 동안만 받는다 - P44-2) */}
      <ShortcutRecordGate />
      {/* 오른쪽 칸이 둘 이상이면 위에 탭 (V4 2026-10-07) */}
      <SideTabs />
      {rightOpen && <ColumnResizer side={sideLeft ? 'left' : 'right'} width={RIGHT_COLUMN_CSS_WIDTH} />}
      {/* 오른쪽 줄을 닫는 작은 단추 (V4 2026-09-30) - ESC와 같다(저장 안 한 글이 있으면 먼저 묻는다). 왼쪽 칸이면 ◀ - 줄 쪽을 가리킨다 */}
      {rightOpen && (
        <button
          type="button"
          data-close-column={sideLeft ? 'left' : 'right'}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => closeAllWindows()}
          title={`${sideLeft ? '왼쪽' : '오른쪽'} 칸 닫기 (ESC와 같음)`}
          aria-label={`${sideLeft ? '왼쪽' : '오른쪽'} 칸 닫기`}
          className={`tap-area-abs fixed top-1/2 -translate-y-1/2 z-[46] w-6 h-14 flex items-center justify-center bg-white/90 border border-slate-200 shadow-lg text-xs text-slate-500 hover:bg-primary/10 hover:w-7 transition-all cursor-pointer ${sideLeft ? 'rounded-r-xl border-l-0' : 'rounded-l-xl border-r-0'}`}
          style={sideLeft ? { left: RIGHT_COLUMN_CSS_WIDTH } : { right: RIGHT_COLUMN_CSS_WIDTH }}
        >
          <Glyph e={sideLeft ? '◀' : '▶'} />
        </button>
      )}
    </div>
  );
}


/**
 * 본문의 실제 폭을 재서 화면에만 준다 (ui/useMainWidth) - 오른쪽 칸이 열려 좁아지면 화면들이 그에 맞춰 칸 수를 줄인다.
 * 껍데기(Shell)가 이 값을 들면 칸이 열리며 본문이 줄어드는 0.2초 동안 껍데기 전체와 열린 창까지 폭이 바뀔 때마다 다시 그렸다 -
 * 그 사이 누른 체크 칸은 다시 그리기가 앱 값으로 되돌려 눌리지 않았다(P60-3 - 환경설정 고대비 칸, inspect-shortcut-record).
 * 이 안만 다시 그리고, 화면(children)은 같은 요소라 폭을 읽는 부품만 따라 그린다.
 */
function MainWidthBox({ target, scope, children }: { target: RefObject<HTMLElement | null>; scope: string; children: ReactNode }) {
  const [mainWidth, setMainWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const el = target.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    // 안쪽 여백을 뺀 폭 (CSS의 @container 가 재는 폭과 같게) - PC 한눈에 글자 바탕(90%)은 걷는다 (unscaledWidth).
    // 화면이 바뀌면 다시 잰다 - 바탕(한눈에 90%·다른 화면 100%)이 바뀌면 폭이 같아도 걷는 값이 다르다
    const measure = () => {
      const cs = getComputedStyle(el);
      setMainWidth(unscaledWidth(el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, [target, scope]);
  return <MainWidthContext.Provider value={mainWidth}>{children}</MainWidthContext.Provider>;
}
