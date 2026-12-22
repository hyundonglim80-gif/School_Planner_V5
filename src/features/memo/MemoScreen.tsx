// 메모 화면 (V4 features/memo/MemoScreen.tsx·MemoCard.tsx). 모든 메모 - 날짜 없는 메모와 날짜 링크 메모(P10-3 - 옛 기록도).
//
// - 왼쪽: '+ 새 메모'(📅 날짜에 오늘을 미리 - 12-11, 칩 ×로 날짜 없는 메모)와 '🏷️ 라벨 관리'(제목을 누르면 라벨 관리 창 - P10-5, 아래 칩 = ⭐ 즐겨찾기 → 라벨(트리 차례) → 전체 메모). 라벨은 여러 개 고르기(LabelFilterChips - 하루 기록 칸과 같은 부품).
//   고른 것은 이 기기에 기억한다(features/notes/labelFilter). 처음은 즐겨찾기 - 즐겨찾기한 메모가 하나도 없으면 화면을 열 때 전체로(빈 화면 대신, V4).
//   옆 숫자는 진행 중 메모 수. ESC = 고른 라벨 모두 떼기(오른쪽 칸도 함께 닫힌다). 고르는 법은 라벨 칩에 마우스를 올리면(#200 - PC의 칩 아래 안내 줄 대신), 휴대폰은 칩 아래 '길게 누르기 = 여러 개'.
// - 오른쪽: 진행 / 완료 두 구역(제목을 누르면 접고 편다). 카드는 가장 짧은 열부터 쌓는다(ui/Masonry - 칸 폭으로 2~4열, 휴대폰도 2열).
//   머리줄 ☰ / ▦(메모 화면에서만)로 목록 보기 - 한 줄에 메모 하나(MemoListRow, P10-5 사용자 의견 5e), ▶로 그 줄의 본문을 펴고 접는다(P11-1).
//   차례 = 즐겨찾기 → 날짜 없는 메모(새 메모는 맨 위, P11-1) → 날짜 링크 메모(가장 늦은 날이 최근인 것부터, 카드에 📅 날짜 칩 = 그날 하루 화면).
//   ▲▼·끌어 놓기는 모든 메모(#140 - 날짜 링크 메모를 옮기면 메모 화면 차례 memoOrder만 적어 하루 메모 칸 차례는 그대로 - notes/noteOps memoReorderOps).
//   한 구역에 처음 PAGE장, '더 보기'로 더 (가져온 V4 기록이 많다). 카드는 하루 메모 칸과 같은 EntryCard(완료·★·▲▼·체크 줄·접기·✏️·🗑️).
// - 완료 구역 '🗑️ 전체 비우기' = 지운 표시 여럿 한 묶음 + 안내의 되돌리기(V4는 묻고 휴지통으로).
// - 라벨이 없는 메모가 있으면 위에 안내 - '메모' 라벨 붙이기(라벨로 보기에서도 찾게, V4).
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { addEscapeAction } from '../../app/keys';
import { setDate, setScope } from '../../app/nav';
import { todayStr } from '../../domain/dateUtils';
import { openWindow } from '../../app/windows';
import { isCardCollapsed, isRowExpanded } from '../../domain/entryCollapse';
import { isEmptyFilter, isOtherKey, labelPath, matchLabels, otherParentOf, pruneFilter, type LabelFilter } from '../../domain/labelTree';
import { noteDates } from '../../domain/noteDates';
import { itemLabels, useAllNotes, useLabelTree, useMirrorStatus } from '../../data/select';
import { useCurrentSpaceId } from '../../data/session';
import Masonry from '../../ui/Masonry';
import { useIsMobile } from '../../ui/useIsMobile';
import type { ItemDoc } from '../events/eventOps';
import { reorderDragProps } from '../../ui/reorderDrag';
import { deleteNote, deleteNotes, labelNotes, moveMemoOnScreen, setNoteDone, setNoteFavorite, toggleNoteCheckLine } from '../notes/actions';
import { setEntryOpen, useEntryOpen } from '../notes/entryOpen';
import EntryCard from '../notes/EntryCard';
import MemoListRow from './MemoListRow';
import { PANE_WIDTH_LIMITS, setPaneWidth, usePaneWidth } from '../../app/paneWidths';
import { resetPaneWidthOf } from '../../app/resetTargets';
import WidthHandle from '../../ui/WidthHandle';
import { useMemoView } from './memoView';
import type { MemoSortKey } from './memoSort';
import { openLinkViewer } from '../links/open';
import { openLinkAdd } from '../links/linkAdd';
import { useProgressNoteLinks } from '../links/useProgressLinks';
import LabelFilterChips, { FILTER_HELP, FilterChip, FilterHint } from '../notes/LabelFilterChips';
import { setMemoFilter, useLabelFilters, type MemoFilter } from '../notes/labelFilter';
import { emptyText } from './memoEmpty';
import { canMoveNote, createdFullLabel, createdShortLabel } from '../notes/noteOps';
import { MEMO_SORT_OPTIONS, setMemoSortKey, sortMemos, toggleMemoSortDir, useMemoSort } from './memoSort';
import { openNotePanel, useShownNoteId } from '../notes/open';
import { useFocusReveal } from '../search/focus';
import { shortcutTarget } from '../../ui/shortcutTarget';
import { Glyph } from '../../ui/Icon';
import { glyphText } from '../../ui/glyphText';
import { BTN_DANGER } from '../../ui/buttons';
import { useScreenPrefs } from '../../app/screenPrefs';
import { useCardCols } from '../../app/cardCols';
import { cardColumns } from '../../domain/cardCols';
import { MIN_PICKED_NOTE_PX, cappedColumns, fitColumns } from '../../ui/useFitColumns';
import { useReorderToggle } from '../../ui/useReorderToggle';

/** 라벨 없는 메모에 붙여 주는 라벨 (V4 그대로) */
const FALLBACK_LABEL = '메모';
/** 카드 한 장이 이보다 좁아지면 열을 줄인다. 휴대폰에서도 두 열은 지킨다 */
const MIN_CARD_WIDTH = 170;
const MIN_COLUMNS = 2;
const MAX_COLUMNS = 4;
/** 한 구역에 처음 그리는 카드 수 ('더 보기'로 이만큼씩 더) */
const PAGE = 60;

const quiet = () => {
  /* 실패 안내는 저장 도우미가 이미 했다 */
};

/** 목록 칸의 실제 폭으로 열 수 (왼쪽 라벨 칸이 있어 화면 폭이 아니라 칸 폭을 잰다 - V4) */
function useColumnCount(ref: React.RefObject<HTMLElement | null>, min: number) {
  const [count, setCount] = useState(min);
  // 카드 열을 골랐을 때 드는 수 (P61 - 고른 수라도 카드가 ui/useFitColumns 최소 폭보다 좁아지면 줄인다)
  const [fit, setFit] = useState(Infinity);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => {
      const fit = Math.floor((entry.contentRect.width + 16) / (MIN_CARD_WIDTH + 16));
      setCount(Math.min(MAX_COLUMNS, Math.max(min, fit)));
      setFit(fitColumns(entry.contentRect.width, 16, MIN_PICKED_NOTE_PX));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, min]);
  return { count, fit };
}

/** 목록 줄의 쓴 때 'n월 n일 오후 3:20' (V4 MemoCard · P99-3 앞 0을 뺐다). 카드는 짧게 한 줄 - noteOps createdShortLabel */
const createdText = (ms: number | undefined) =>
  ms ? new Date(ms).toLocaleDateString('ko-KR', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';

/** 날짜 칩을 누르면 그날 하루 화면 */
const openDay = (d: string) => {
  setDate(d);
  setScope('day');
};

export default function MemoScreen() {
  const sid = useCurrentSpaceId();
  // 이 메모를 이은 진도 차시 수 (🔗 n에 더한다 - P10-4)
  const progressLinks = useProgressNoteLinks(sid);
  const memos = useAllNotes();
  const tree = useLabelTree('note');
  const status = useMirrorStatus('items');
  const labelStatus = useMirrorStatus('labels');
  const shownId = useShownNoteId(sid);
  const remembered = useLabelFilters((s) => s.memo);
  const loaded = status !== 'idle' && status !== 'loading';
  const isMobile = useIsMobile();
  // 화면 배치 (P59-1 - 휴대폰 폭에서만): 라벨 칸 위치 · 카드 열(#206 - PC에서도, 이 기기에만 - 자동 = 칸 폭에 따라 2~4열)
  const memoNavAt = useScreenPrefs((s) => s.memoNavAt);
  const cardCols = useCardCols((s) => s.memoCols);
  const navTop = isMobile && memoNavAt === 'top';
  const { reorderAttr, reorderButton } = useReorderToggle('memo');
  // 카드 / 목록 (머리줄 그림 단추 - 이 기기 기억)
  const view = useMemoView((s) => s.view);
  const listRef = useRef<HTMLElement>(null);
  // 왼쪽 라벨 칸 폭 (P73-2 - PC, 경계선을 끌어 바꾼 폭 · 이 기기에)
  const navRef = useRef<HTMLDivElement>(null);
  const navWidth = usePaneWidth('memoNav');
  const counted = useColumnCount(listRef, MIN_COLUMNS);
  const columns = cardColumns(cappedColumns(cardCols, counted.fit, counted.count), counted.count);
  const [activeOpen, setActiveOpen] = useState(true);
  const [doneOpen, setDoneOpen] = useState(true);
  // 검색 결과로 메모를 짚으러 오면 그 메모가 든 칸(진행/완료)을 편다
  const [limit, setLimit] = useState({ active: PAGE, done: PAGE });
  useFocusReveal(
    (t) => t.kind === 'note' && t.date === null,
    (t) => {
      const doneOne = !!memos.find((m) => m.id === t.id)?.done;
      if (doneOne) setDoneOpen(true);
      else setActiveOpen(true);
      // '더 보기' 뒤에 있어도 보이게
      setLimit((l) => ({ ...l, [doneOne ? 'done' : 'active']: Infinity }));
    },
  );
  // 펼침·접힘 = 누른 것만 이 기기에 기억 (11-23 - 카드·목록 줄·하루 메모 칸이 같은 값). 누른 적 없으면 카드는 길이로, 목록 줄은 한 줄(P11-1)
  const opened = useEntryOpen((s) => s.open);

  // 즐겨찾기가 하나도 없으면 즐겨찾기 대신 전체로 연다 - 메모를 받은 뒤 화면을 열 때 한 번만 정한다
  // (보던 중에 마지막 ☆를 떼도 화면이 바뀌지 않고, 기억한 것도 그대로라 ☆를 붙이면 다음에는 즐겨찾기로 - V4)
  const [noFavOnOpen, setNoFavOnOpen] = useState<boolean | null>(null);
  if (noFavOnOpen === null && loaded) setNoFavOnOpen(!memos.some((m) => m.favorite));

  const favOrAll: 'fav' | 'all' = noFavOnOpen ? 'all' : 'fav';
  const current: MemoFilter = (() => {
    const f = remembered ?? 'fav';
    if (f === 'all') return f;
    if (f === 'fav') return favOrAll;
    // 라벨을 아직 못 받았으면 판단을 미룬다(없는 라벨로 단정하지 않는다)
    if (labelStatus === 'idle' || labelStatus === 'loading') return f;
    const pruned = pruneFilter(f, tree.list.map((l) => l.id));
    return isEmptyFilter(pruned) ? favOrAll : pruned;
  })();
  const labelFilter: LabelFilter | null = typeof current === 'string' ? null : current;
  // 고른 것이 바뀌면 '더 보기'는 처음부터 (그리는 중에 맞춘다)
  const filterKey = JSON.stringify(current);
  const [seenFilter, setSeenFilter] = useState(filterKey);
  if (filterKey !== seenFilter) {
    setSeenFilter(filterKey);
    setLimit({ active: PAGE, done: PAGE });
  }
  const choose = (f: MemoFilter) => {
    // 손으로 고른 것은 그대로 보인다(즐겨찾기가 없어도 ⭐를 누르면 빈 즐겨찾기와 안내)
    setNoFavOnOpen(false);
    setMemoFilter(typeof f !== 'string' && isEmptyFilter(f) ? 'all' : f);
  };

  // ESC: 고른 라벨을 모두 뗀다 (오른쪽 칸·창은 키 처리 한 곳이 함께 닫는다)
  useEffect(
    () =>
      addEscapeAction(() => {
        const f = useLabelFilters.getState().memo;
        if (f && typeof f !== 'string') setMemoFilter('all');
      }),
    [],
  );

  const matches = (m: ItemDoc, f: MemoFilter) => (f === 'all' ? true : f === 'fav' ? !!m.favorite : matchLabels(m.labelIds, f, tree.parents));
  const sortKey = useMemoSort((s) => s.key);
  const sortDir = useMemoSort((s) => s.dir);
  const rankOf = new Map(tree.rows.map((r, i) => [r.id, i]));
  const shown = sortMemos(memos.filter((m) => matches(m, current)), sortKey, sortDir, (id) => rankOf.get(id) ?? -1);
  const active = shown.filter((m) => !m.done);
  const done = shown.filter((m) => m.done);
  const allActive = memos.filter((m) => !m.done);
  const countOf = (key: string) =>
    allActive.filter((m) => matchLabels(m.labelIds, isOtherKey(key) ? { labels: [], others: [otherParentOf(key)] } : { labels: [key], others: [] }, tree.parents)).length;

  // 라벨 붙이기 안내는 날짜 없는 메모만 (날짜 링크 메모는 그날 칸에서 찾는다 - 옛 기록 수천 개를 한꺼번에 고치지 않게)
  const unlabeled = memos.filter((m) => noteDates(m).length === 0 && itemLabels(tree, m.labelIds).length === 0);
  const [busy, setBusy] = useState(false);
  const run = async (job: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await job();
    } catch {
      quiet();
    } finally {
      setBusy(false);
    }
  };

  // 새 메모 = 📅 날짜에 오늘을 미리(12-11 사용자 요청 - 칩 ×로 빼면 날짜 없는 메모). 자리는 메모 화면 그대로(맨 위 차례)
  const openCreate = () =>
    sid && openNotePanel({ sid, date: null, newDate: todayStr(), ...(labelFilter?.labels[0] ? { labelIds: [labelFilter.labels[0]] } : {}) });
  const pathOf = (id: string) => labelPath(id, tree.parents, (x) => tree.byId.get(x)?.name);

  const grid = (key: 'active' | 'done', list: ItemDoc[]) => {
    // ▲▼·끌어 놓기는 '내 차례'에서 모든 메모 (#140 - 날짜 링크 메모도. 그 메모는 메모 화면 자리만 바뀌고 하루 메모 칸 차례는 그대로)
    const movable = sortKey === 'manual' ? list : [];
    const move = (from: number, to: number) => {
      if (sid) void moveMemoOnScreen(sid, movable, from, to).catch(quiet);
    };
    const page = list.slice(0, limit[key]);
    return (
      <>
        {view === 'list' ? (
          <ul data-memo-list={key} className="flex flex-col gap-1.5">
            {page.map((m) => {
              const dates = noteDates(m);
              const i = movable.indexOf(m);
              return (
                <MemoListRow
                  key={m.id}
                  dragProps={sid && i >= 0 ? reorderDragProps(`note:memo:${key}`, i, move) : undefined}
                  onMoveUp={sid && i >= 0 && canMoveNote(movable, i, -1) ? () => move(i, i - 1) : undefined}
                  onMoveDown={sid && i >= 0 && canMoveNote(movable, i, 1) ? () => move(i, i + 1) : undefined}
                  item={m}
                  labels={itemLabels(tree, m.labelIds)}
                  pathOf={pathOf}
                  dates={dates}
                  dateText={createdText(m.createdAt)}
                  editing={shownId === m.id}
                  expanded={isRowExpanded(opened, m.id)}
                  onToggleExpand={() => setEntryOpen(m.id, !isRowExpanded(opened, m.id))}
                  onToggleCheckLine={(idx, line) => (sid ? toggleNoteCheckLine(sid, m, idx, line) : Promise.resolve(false))}
                  onOpen={() => sid && openNotePanel({ sid, date: dates[0] ?? null, id: m.id })}
                  onOpenDate={openDay}
                  onToggleDone={() => sid && void setNoteDone(sid, m, !m.done).catch(quiet)}
                  onToggleFavorite={() => sid && void setNoteFavorite(sid, m, !m.favorite).catch(quiet)}
                />
              );
            })}
          </ul>
        ) : (
          <Masonry
            items={page}
            getKey={(m) => m.id}
            columns={columns}
            gap={isMobile ? 8 : 16}
            renderItem={(m) => {
              const i = movable.indexOf(m);
              const dates = noteDates(m);
              const isCollapsed = isCardCollapsed(opened, m.id, m.text);
              return (
                <EntryCard
                  item={m}
                  labels={itemLabels(tree, m.labelIds)}
                  pathOf={pathOf}
                  dateText={createdShortLabel(m.createdAt)}
                  dateTitle={createdFullLabel(m.createdAt)}
                  dates={dates}
                  onOpenDate={openDay}
                  editing={shownId === m.id}
                  collapsed={isCollapsed}
                  onToggleCollapse={() => setEntryOpen(m.id, isCollapsed)}
                  dragProps={sid && i >= 0 ? reorderDragProps(`note:memo:${key}`, i, move) : undefined}
                  onMoveUp={sid && i >= 0 && canMoveNote(movable, i, -1) ? () => move(i, i - 1) : undefined}
                  onMoveDown={sid && i >= 0 && canMoveNote(movable, i, 1) ? () => move(i, i + 1) : undefined}
                  onOpen={() => sid && openNotePanel({ sid, date: dates[0] ?? null, id: m.id })}
                  onOpenLinks={() => sid && openLinkViewer({ sid, id: m.id })}
                  moreLinks={progressLinks.get(m.id)?.length}
                  onAddLink={() => sid && openLinkAdd({ sid, id: m.id })}
                  onToggleDone={() => sid && void setNoteDone(sid, m, !m.done).catch(quiet)}
                  onToggleFavorite={() => sid && void setNoteFavorite(sid, m, !m.favorite).catch(quiet)}
                  onDelete={() => sid && void deleteNote(sid, m).catch(quiet)}
                  onToggleCheckLine={(idx, line) => (sid ? toggleNoteCheckLine(sid, m, idx, line) : Promise.resolve(false))}
                />
              );
            }}
          />
        )}
        {list.length > page.length && (
          <div className="flex justify-center mt-4">
            <button
              type="button"
              data-memo-more={key}
              onClick={() => setLimit((l) => ({ ...l, [key]: l[key] + PAGE }))}
              className="px-4 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
            >
              더 보기 ({list.length - page.length}개 남음)
            </button>
          </div>
        )}
      </>
    );
  };

  const sectionTitle = (key: 'active' | 'done', text: ReactNode, open: boolean, toggle: () => void) => (
    <button
      type="button"
      data-memo-section-toggle={key}
      onClick={toggle}
      aria-expanded={open}
      className="tap-area flex items-center gap-1.5 px-1 text-sm sm:text-base font-extrabold text-slate-900 cursor-pointer select-none"
    >
      <span>{text}</span>
      <span className="text-xs text-slate-500"><Glyph e={open ? '▲' : '▼'} /></span>
    </button>
  );

  const specialChip = (key: 'fav' | 'all', text: string, cls: string, title: string) => (
    <FilterChip
      chipKey={key}
      text={glyphText(text)}
      title={title}
      count={key === 'fav' ? allActive.filter((m) => m.favorite).length : allActive.length}
      selected={current === key}
      selectedClass={cls}
      row={navTop}
      onClick={(_e: ReactMouseEvent) => choose(key)}
    />
  );

  return (
    <div data-screen="memo" data-memo-screen className="animate-fade-in pb-12 flex flex-col gap-3 sm:gap-5">
      <div data-memo-nav-at={navTop ? 'top' : 'side'} className={navTop ? 'flex flex-col gap-2' : 'flex items-start gap-2 sm:gap-4'}>
        {/* 왼쪽 칸: 목록이 길어도 머리줄 바로 아래 멈춰 서고, 라벨이 많으면 그 안에서만 스크롤 (V4).
            휴대폰에서 '위 칩 줄'(P59-1 환경설정 화면 배치)이면 카드 위에 칩을 한 흐름으로 - 카드가 화면 폭을 다 쓴다 */}
        <div
          ref={navRef}
          data-memo-nav
          style={navWidth && !navTop ? ({ '--memo-nav-w': `${navWidth}px` } as CSSProperties) : undefined}
          className={
            navTop
              ? 'flex items-start gap-2'
              : 'w-29 sm:w-[var(--memo-nav-w,11rem)] shrink-0 flex flex-col gap-2 sm:gap-3 sticky top-[calc(var(--app-header-h,64px)+12px)] max-h-[calc(100dvh-var(--app-header-h,64px)-96px)] sm:max-h-[calc(100dvh-var(--app-header-h,64px)-32px)]'
          }
        >
          <button
            type="button"
            data-memo-new
            {...shortcutTarget('newNote')}
            onClick={openCreate}
            className={`${navTop ? 'px-3 py-2' : 'w-full px-2 py-2 sm:py-2.5'} flex items-center justify-center gap-1 sm:gap-1.5 bg-primary hover:bg-blue-600 active:scale-98 text-white rounded-xl sm:rounded-xl text-xs sm:text-sm font-bold shadow-xs hover:shadow-lg transition-all cursor-pointer shrink-0`}
            title="새 메모 쓰기 (오른쪽 칸)"
          >
            <span className="font-extrabold leading-none">+</span>
            <span>새 메모</span>
          </button>
          <nav
            data-memo-filter-nav
            aria-label="메모 라벨로 보기"
            className={`${navTop ? 'flex-1 flex flex-wrap items-center gap-1.5' : 'min-h-0 flex flex-col gap-2.5 sm:gap-1.5 overflow-y-auto overscroll-contain'} bg-white rounded-xl border border-slate-200/80 shadow-xs p-1.5 sm:p-3`}
          >
            <div
              className={
                navTop
                  ? 'flex items-center text-xs font-extrabold text-blue-800 pr-1'
                  : 'sticky -top-1.5 sm:-top-3 z-10 -mt-1.5 sm:-mt-3 pt-1.5 sm:pt-3 bg-white flex items-center justify-between gap-1 text-xs font-extrabold text-blue-800 border-b-2 border-slate-100 pb-1.5 mb-0.5 px-0.5'
              }
            >
              {/* 제목 = 라벨 관리 창 (P10-5 사용자 의견 5a - 옛 '📁 라벨로 보기'). 칩 고르기는 그대로 */}
              <button
                type="button"
                data-memo-labels-settings
                {...shortcutTarget('labels')}
                onClick={() => openWindow('labels', { tab: 'note' })}
                className="tap-area flex items-center gap-1 px-0.5 -mx-0.5 rounded-lg hover:bg-slate-100 hover:text-blue-900 cursor-pointer min-w-0"
                title="메모 라벨 관리 (이름·색·상위 라벨·차례)"
              >
                <Glyph e="🏷" /> 라벨<span className="hidden sm:inline"> 관리</span>
              </button>
            </div>
            {specialChip('fav', '⭐ 즐겨찾기', 'bg-amber-100 text-amber-900 border-amber-300', '즐겨찾기한 메모만 보기')}
            <LabelFilterChips tree={tree} filter={labelFilter ?? { labels: [], others: [] }} onChange={(f) => choose(f)} countOf={countOf} row={navTop} />
            {specialChip('all', '전체 메모', 'bg-slate-800 text-white border-slate-800', '모든 메모 보기')}
            {/* 여러 개 고르기 안내 - 휴대폰만 보이는 글로('길게 누르기' - P57-2 ■4 · 옛 '?'는 무슨 뜻인지 몰랐다 - P11-1).
                PC는 라벨 칩에 마우스를 올리면 이름 아래에 (11-24 메모 요청 #200 - 늘 보이는 안내 줄 대신) */}
            <p data-filter-help title={FILTER_HELP} className={`hidden pointer-coarse:block px-1 text-2xs leading-snug text-slate-500 ${navTop ? 'basis-full' : 'pt-1'}`}>
              <FilterHint />
            </p>
          </nav>
        </div>
        {!navTop && (
          // 라벨 칸 | 카드 경계선 - PC만(휴대폰은 좁아 라벨 칸 폭 그대로). 두 칸 사이 간격(gap)을 당겨 경계선이 그 간격 가운데에 선다
          <WidthHandle
            name="memo-nav"
            target={navRef}
            cssVar="--memo-nav-w"
            min={PANE_WIDTH_LIMITS.memoNav.min}
            max={PANE_WIDTH_LIMITS.memoNav.max}
            onCommit={(px) => setPaneWidth('memoNav', px ?? resetPaneWidthOf('memoNav'))}
            label="라벨 칸 · 메모 칸 크기"
            className="hidden sm:flex self-stretch -mx-3"
            barClassName="sticky top-[calc(var(--app-header-h,64px)+48px)]"
          />
        )}

        <section ref={listRef} {...reorderAttr} className="flex-1 min-w-0 bg-white rounded-xl border border-slate-200/80 shadow-xs p-2 sm:p-5">
          {!loaded && memos.length === 0 ? (
            <p data-memo-waiting className="py-24 text-center text-xs text-slate-500">
              메모를 받는 중…
            </p>
          ) : (
            <>
              {unlabeled.length > 0 && (
                <div data-memo-unlabeled={unlabeled.length} className="flex items-center justify-between gap-2 flex-wrap mb-3 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  <span className="font-bold"><Glyph e="🏷" /> 라벨이 없는 메모 {unlabeled.length}개</span>
                  <button
                    type="button"
                    data-memo-label-unlabeled
                    disabled={busy}
                    onClick={() => sid && void run(() => labelNotes(sid, unlabeled, FALLBACK_LABEL, tree))}
                    title={`라벨이 없는 메모(완료된 것 포함)에 '${FALLBACK_LABEL}' 라벨을 붙여 라벨로 보기에서도 찾게 합니다`}
                    className="tap-area px-2.5 py-1 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    &apos;{FALLBACK_LABEL}&apos; 라벨 붙이기
                  </button>
                </div>
              )}

              <div className="mb-2 sm:mb-3 flex flex-wrap items-center justify-between gap-2" data-memo-active={active.length}>
                {sectionTitle('active', `진행 (${active.length})`, activeOpen, () => setActiveOpen(!activeOpen))}
                {/* 정렬 - 이 기기 기억. '내 차례'가 아니면 ▲▼ 차례 바꾸기는 숨는다 */}
                <div data-memo-sort-bar className="flex items-center gap-1 shrink-0">
                  {/* 휴대폰 카드 ▲▼ '⇅ 누를 때만'(P59-1) - ▲▼는 '내 차례'에서만 */}
                  {sortKey === 'manual' && reorderButton}
                  <select
                    data-memo-sort={sortKey}
                    value={sortKey}
                    onChange={(e) => setMemoSortKey(e.target.value as MemoSortKey)}
                    aria-label="메모 정렬 기준"
                    title="정렬 기준 (이 기기에 기억합니다)"
                    className="px-1.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    {MEMO_SORT_OPTIONS.map((o) => (
                      <option key={o.key} value={o.key}>
                        정렬: {o.text}
                      </option>
                    ))}
                  </select>
                  {sortKey !== 'manual' && (
                    <button
                      type="button"
                      data-memo-sort-dir={sortDir}
                      onClick={toggleMemoSortDir}
                      title={sortDir === 'asc' ? '오름차순 (누르면 내림차순)' : '내림차순 (누르면 오름차순)'}
                      aria-label={sortDir === 'asc' ? '오름차순' : '내림차순'}
                      className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Glyph e={sortDir === 'asc' ? '▲' : '▼'} />
                    </button>
                  )}
                </div>
              </div>
              {activeOpen &&
                (active.length > 0 ? (
                  grid('active', active)
                ) : (
                  <p data-memo-empty className="text-center text-slate-500 text-sm py-6">
                    {emptyText(current, memos.length, done.length)}
                  </p>
                ))}

              <div data-memo-done={done.length} className="flex items-center justify-between gap-2 mt-6 sm:mt-8 mb-2 sm:mb-3 pb-1.5 border-b-2 border-slate-100">
                {sectionTitle('done', `완료 (${done.length})`, doneOpen, () => setDoneOpen(!doneOpen))}
                {done.length > 0 && (
                  <button
                    type="button"
                    data-memo-clear-done
                    disabled={busy}
                    onClick={() => sid && void run(() => deleteNotes(sid, done))}
                    className={`px-2 sm:px-2.5 py-1 ${BTN_DANGER} rounded-lg text-xs font-bold cursor-pointer shrink-0 disabled:opacity-50`}
                    title="완료된 메모 모두 삭제 (안내의 되돌리기로 되살립니다)"
                  >
                    <Glyph e="🗑" /><span className="hidden sm:inline"> 전체 비우기</span>
                  </button>
                )}
              </div>
              {doneOpen &&
                (done.length > 0 ? grid('done', done) : <p className="text-center text-slate-500 text-sm py-4">아직 완료된 항목이 없습니다.</p>)}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
