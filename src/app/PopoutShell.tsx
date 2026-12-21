// 새 창으로 옮긴 창·팝업창의 껍데기 (10-28 사용자 요청 - ui/popout, 11-09 창 위치 '팝업창' - app/popupWindows). 화면·머리줄 없이 그 창 하나만 창 가득 그린다.
//   - 팝업창에서 화면을 옮기는 일(검색 결과·그날로 가기)은 연 창(큰 창)이 한다 · 자리·크기는 창마다 이 기기에 남긴다.
//   - 그 창을 닫으면(✕·닫기·저장 뒤 닫히는 창) 새 창도 닫힌다.
//   - 그 안에서 연 다른 창(링크 보기·링크 연결·라벨 관리 …)은 **오른쪽 분할 칸**에 선다(P43 11-17 사용자 요청 - 전에는 가운데에 떠 처음 칸을 가렸다):
//     큰 창 오른쪽 칸과 같은 틀(여럿이면 탭·경계선·✕·↗로 또 새 창). 분할 칸이 서면 새 창을 옆으로 넓히고, 모두 닫히면 넓힌 만큼 되돌린다.
//   - 키: Ctrl+S는 칸이 받는다(ui/useSaveKey), ESC = 분할 칸이 있으면 그것만·없으면 모두 닫기(저장 안 한 글은 먼저 묻는다),
//     되돌리기·보고 있는 칸 닫기·체크리스트·글자 크기(팝업창 줄 - #145)·보고 있는 칸 새 창으로 빼기(분할 칸 - P43).
//   - 브라우저 ✕로 닫을 때 저장 안 한 글·서버가 아직 받지 않은 저장이 있으면 브라우저가 묻는다(쓰던 글은 보관에도 남는다 - data/drafts).
//   - 큰 창(Shell)의 일 가운데 쓰기에 따라오는 것만 여기서도 한다: 구글 캘린더 보내기(저장한 일정)·Claude 요청 표시.
//     알림·이월 표시·자동 백업·휴지통 비우기는 큰 창이 한다(두 번 하지 않게).
//   - 📺 교실 화면(P101 - 주소 ?popout={"id":"classroom"}, 창 목록 창이 아니다): 창 대신 교실 화면 판을 창 가득 바탕으로 그린다.
//     판의 ✕·ESC = 이 새 창 닫기 · 🎯 자리표는 이 안 오른쪽 분할 칸(새 창을 넓히지 않는다 - 교실 TV 전체 화면) · 자리는 전체 화면이 아닐 때만 남긴다.
import { Suspense, useCallback, useEffect, useState } from 'react';
import GoogleLoginPrompt from '../features/auth/GoogleLoginPrompt';
import { APP_NAME, LITE } from '../data/lite';
import { PopoutServerRunners } from './ServerRunners';
import ImageViewer from '../ui/ImageViewer';
import ColumnResizer from '../ui/ColumnResizer';
import { setPopoutRoot, SPLIT_DEFAULT_WIDTH, type PopoutSpec } from '../ui/popout';
import { RIGHT_COLUMN_CSS_WIDTH, useSidePopups } from '../ui/sideColumn';
import SideTabs from '../ui/SideTabs';
import { handleAppKeyDown, POPOUT_KEYS } from './keys';
import PendingWritesBanner from './PendingWritesBanner';
import { usePendingWritesGuard } from './pendingWritesGuard';
import WindowHost from './WindowHost';
import FirstGuideHost from './FirstGuideHost';
import { useNav } from './nav';
import { useSplitWindowSize } from './popoutSplit';
import { rememberPopupRect, sendNavToOpener, sendParamsToOpener, usePopupBridge } from './popupWindows';
import { pressInThisWindow } from './pressShortcuts';
import './windowList';
import { anyWindowUnsaved, closeSplitWindows, getWindowDef, openWindow, useWindows } from './windows';
import { Glyph } from '../ui/Icon';
import { CLASSROOM_POPOUT } from '../features/classroom/open';
import { lazyWithReload } from './lazyWithReload';

// 교실 화면 판은 그 새 창에서만 받는다 (다른 새 창의 조각에 끼지 않게)
const ClassroomScreen = lazyWithReload(() => import('../features/classroom/ClassroomScreen'));

export default function PopoutShell({ spec }: { spec: PopoutSpec }) {
  const def = getWindowDef(spec.id);
  // 📺 교실 화면 새 창 (P101) - 창 대신 판을 바탕으로
  const board = spec.id === CLASSROOM_POPOUT;
  const [root, setRoot] = useState<number | null>(null);
  const rootOpen = useWindows((s) => root !== null && s.windows.some((w) => w.key === root));

  useEffect(() => {
    if (!getWindowDef(spec.id)) return;
    // 같은 창이 이미 열려 있으면(개발 StrictMode가 두 번 부른다) 그 창의 key가 온다
    const key = openWindow(spec.id, spec.params, { here: true });
    setPopoutRoot(key);
    // 창의 key는 창 목록(바깥)이 연 그때 정한다
    // oxlint-disable-next-line react/set-state-in-effect
    setRoot(key);
  }, [spec]);

  // 그 창이 닫히면 새 창도
  useEffect(() => {
    if (root !== null && !rootOpen) window.close();
  }, [root, rootOpen]);

  // 그린 창이 가리키는 것이 바뀌면(새 메모 저장) 연 창에 알린다 - 그 메모를 다시 열면 이 팝업창을 앞으로
  const rootParams = useWindows((s) => s.windows.find((w) => w.key === root)?.params);
  useEffect(() => {
    if (root !== null) sendParamsToOpener(spec.id, rootParams);
  }, [root, rootParams, spec.id]);

  // 연 창이 같은 창을 다시 열면 여기서(그 창을 앞으로 · 가리키는 것을 바꾼다)
  // 큰 창의 단추 대신 누르기 키(P28-3)가 이 창 안의 단추를 눌러 달라고 하면 여기서 누른다
  // (교실 화면처럼 창 목록에 없는 것은 이미 이 창이 그리고 있다 - 앞으로 오기는 연 창이 한다)
  usePopupBridge(
    useCallback((id: string, params: unknown) => {
      if (getWindowDef(id)) openWindow(id, params, { here: true });
    }, []),
    undefined,
    pressInThisWindow,
  );

  // 오른쪽 분할 칸 (P43) - 서면 새 창을 넓힌다 · 폭은 이 새 창 안에서만(경계선 - 기억하지 않는다, 두 번 누르면 반)
  const splitOpen = useSidePopups((s) => s.order.length > 0);
  // 교실 화면은 넓히지 않는다 - 교실 TV에 전체 화면으로 두고 쓴다(판이 자리표만큼 비킨다)
  const grown = useSplitWindowSize(splitOpen && !board);
  const [splitPx, setSplitPx] = useState<number | null>(null);
  useEffect(() => {
    document.documentElement.style.setProperty('--right-column-w', splitPx ? `${splitPx}px` : SPLIT_DEFAULT_WIDTH);
  }, [splitPx]);

  // 넓힌 동안의 크기는 다음에 열 자리로 남기지 않는다
  // 교실 화면은 전체 화면인 동안도 남기지 않는다 - 다음에 그 모니터의 창 자리로 열고 전체 화면은 다시 누른다
  useEffect(() => rememberPopupRect(spec.id, () => grown() || (board && !!document.fullscreenElement)), [spec.id, grown, board]);
  // 화면 옮기기는 연 창으로 (이 창에는 화면이 없다)
  useEffect(
    () =>
      useNav.subscribe((s, prev) => {
        if (s.scope !== prev.scope || s.date !== prev.date || s.classId !== prev.classId) sendNavToOpener({ scope: s.scope, date: s.date, classId: s.classId });
      }),
    [],
  );

  useEffect(() => {
    document.title = board ? `📺 교실 화면 - ${APP_NAME}` : def ? `${def.icon} ${def.title} - ${APP_NAME}` : APP_NAME;
  }, [def, board]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => handleAppKeyDown(e, POPOUT_KEYS);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  // 저장 안 한 칸 · 서버가 아직 받지 않은 저장(P14-6 ■1)이 있으면 브라우저 ✕ 전에 묻는다
  usePendingWritesGuard(anyWindowUnsaved);

  if (!def && !board) {
    return (
      <div data-popout-missing className="min-h-screen bg-bg-body p-6 text-sm text-slate-500">
        이 창을 열 수 없습니다. 창을 닫고 오른쪽 칸에서 다시 옮겨 주세요.
      </div>
    );
  }
  return (
    <div data-popout={spec.id} className="min-h-screen bg-bg-body text-slate-900">
      {/* 📴 끊겨 저장을 기다림 (P14-6 ■1) - 창 위에 */}
      <PendingWritesBanner floating />
      {board && (
        <Suspense fallback={<p className="p-6 text-slate-500">불러오는 중…</p>}>
          <ClassroomScreen popout />
        </Suspense>
      )}
      <WindowHost />
      {/* 팝업창 안 설명서의 '처음 안내 다시 보기' (P97) - 저절로 열지는 않는다 */}
      <FirstGuideHost />
      {/* 구글 캘린더 자동 보내기 · Claude 요청 진행 - 서버가 있어야 한다(SP5만, P66-2) */}
      {!LITE && <PopoutServerRunners />}
      {/* 오른쪽 분할 칸이 둘 이상이면 위에 탭 · 경계선 · ▶ 분할 칸 닫기 (P43 - 큰 창 오른쪽 칸과 같다). 창 가득 칸(창 층 z)보다 위에 */}
      <SideTabs />
      {splitOpen && (
        <div className="relative z-[5000]">
          <ColumnResizer side="right" width={RIGHT_COLUMN_CSS_WIDTH} onWidth={setSplitPx} />
          <button
            type="button"
            data-close-column
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => closeSplitWindows()}
            title="오른쪽 분할 칸 닫기 (ESC와 같음)"
            aria-label="오른쪽 분할 칸 닫기"
            className="fixed top-1/2 -translate-y-1/2 w-6 h-14 flex items-center justify-center rounded-l-xl bg-white/90 border border-r-0 border-slate-200 shadow-lg text-xs text-slate-500 hover:bg-primary/10 hover:w-7 transition-all cursor-pointer"
            style={{ right: RIGHT_COLUMN_CSS_WIDTH }}
          >
            <Glyph e="▶" />
          </button>
        </div>
      )}
      {/* 드라이브·캘린더를 쓰다 구글 로그인이 만료됐을 때 · 그림 크게 보기 */}
      <GoogleLoginPrompt />
      <ImageViewer />
    </div>
  );
}
