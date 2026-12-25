// 사용 설명서 (V4 components/HelpModal.tsx - P9-1). 머리줄 ?·⋮ '사용 설명서'·단축키 'help'. 창 'help' `{ topic? }`(그 항목을 열고 연다).
//
// 첫 화면은 기능별 분류만 카드로 보여 준다. 분류를 누르면 그 안의 세부 기능 목록, 기능을 누르면 세부 설명과 사용 예가 나온다.
// 왼쪽에는 분류 › 기능 목차(트리)가 늘 서 있어 어디서든 다른 기능으로 곧장 간다(V4 2026-10-02 사용자 요청).
// 지금 보는 분류는 펼쳐 두고 지금 기능은 짚는다. 칸이 좁으면(휴대폰) 머리말의 📚 목차 단추로 위에 펼친다.
// 내용은 topics.ts(장은 chapters/*.ts)에 있고 여기서는 그리기만 한다.
// 👣 따라 하기(P70 chapters/tour)의 단계마다 '열어 보기' = 그 단축키 기능을 돌린다(키가 없어도). 팝업창 안의 설명서는 큰 창에서 돌리고,
//   설명서가 화면을 덮는 칸(휴대폰 배너·가운데 창)이면 화면을 옮기는 단계에서 설명서를 닫는다 - 다시 열면(주제 없이) 보던 날이 열린다.
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { PANE_WIDTH_LIMITS, setPaneWidth, usePaneWidth } from '../../app/paneWidths';
import { resetPaneWidthOf } from '../../app/resetTargets';
import WidthHandle from '../../ui/WidthHandle';
import { runFromButton, useShortcutOverrides } from '../../app/keys';
import { useLayoutPrefs, windowMode } from '../../app/layoutPrefs';
import { sendRunToOpener } from '../../app/popupWindows';
import { showToast } from '../../app/toast';
import { openFirstGuide } from '../../app/firstGuideGate';
import { useCommonSettings } from '../../app/prefs';
import type { WindowProps } from '../../app/windows';
import {
  FIXED_SHORTCUTS,
  formatActionBinding,
  formatBinding,
  resolveBindings,
  SHORTCUT_ACTIONS,
  type Binding,
  type CustomShortcutId,
  type ShortcutId,
} from '../../domain/shortcuts';
import { TAB_SHORTCUTS } from '../../app/tabShortcuts';
import { customShortcutOf } from '../../app/customShortcuts';
// 환경설정 값 키의 이름을 단다(팝업창에서 설명서만 열어도)
import '../../app/optionShortcuts';
import ModalShell, { ModalCloseButton } from '../../ui/ModalShell';
import {
  ALL_HELP_TOPICS,
  findHelpTopic,
  HELP_CATEGORIES,
  INLINE_TOKEN,
  topicText,
  type HelpBlock,
  type HelpCategory,
  type HelpTopic,
  type HelpValues,
} from './topics';
import { glyphText } from '../../ui/glyphText';
import { Glyph } from '../../ui/Icon';
import { APP_FULL_NAME, LITE } from '../../data/lite';
import { academicYearOf, todayStr } from '../../domain/dateUtils';
import { PRACTICE_FILE, PRACTICE_SIZE, practiceRosterRows } from '../../domain/practiceRoster';
import { BTN_MAIN, BTN_SUB } from '../../ui/buttons';
import { downloadCsv } from '../../ui/download';
import { POPOUT } from '../../ui/popout';
import { useDocked } from '../../ui/sideColumn';

/** SPL5(라이트)에서 서버 기능 항목 위에 (P66-4 - 항목은 그대로 두어 다른 항목의 연결이 끊기지 않게) */
const LITE_SERVER_NOTE: HelpBlock = {
  t: 'note',
  text: '**SPL5(라이트)에는 이 기능이 없습니다** - 서버를 쓰는 기능이라 SP5(관리자가 승인한 계정)에서 씁니다. [[lite|SPL5 (라이트)]]',
};

export interface HelpParams {
  /** 이 항목을 열고 연다 (설명서 주제 id - 창 목록의 `help`) */
  topic?: string;
}

/** 지금 보고 있는 층: 첫 화면(기능별 분류) → 한 분류의 세부 기능 → 한 기능의 설명과 사용 예 */
type HelpView = { kind: 'home' } | { kind: 'category'; id: string } | { kind: 'topic'; id: string };

/** 그 층이 든 분류 (첫 화면은 없음) */
const categoryIdOf = (view: HelpView): string | null =>
  view.kind === 'category' ? view.id : view.kind === 'topic' ? (findHelpTopic(view.id)?.category.id ?? null) : null;

const viewOf = (params: HelpParams | undefined): HelpView =>
  params?.topic && findHelpTopic(params.topic) ? { kind: 'topic', id: params.topic } : { kind: 'home' };

/**
 * 화면을 덮는 칸에서 '열어 보기'로 화면을 옮기며 닫은 따라 하기 항목 (P70) - 설명서를 주제 없이 다시 열면 그 항목으로 연다(한 번만).
 * 이 탭에만 (모듈 값 - 새로 고치면 처음 화면).
 */
let resumeTopic: string | null = null;

/** 화면을 옮기는 기능 - 설명서가 화면을 덮고 있으면 닫아야 옮긴 화면이 보인다 */
const SCREEN_MOVES = new Set<ShortcutId>(['scopeDay', 'scopeWeek', 'scopeMonth', 'scopeYear', 'scopeBoard', 'scopeMemo', 'scopeClass', 'roster']);

/** 연습용 가상 명렬표 받기 (P70 둘째 날 - 오늘의 학년도로) */
function downloadPracticeRoster() {
  downloadCsv(practiceRosterRows(academicYearOf(todayStr())), PRACTICE_FILE);
  showToast('연습용 가상 명렬표를 받았습니다. 명렬표의 ↑ CSV로 올립니다.');
}

/**
 * 왼쪽 목차를 세울 만큼 넓은가 (설명서 칸의 폭 - 창이 아니라 칸이다).
 * 오른쪽 칸(기본 폭 약 500px)에서도 서고, 휴대폰 배너(약 390px)에서는 머리말의 📚 단추로 위에 펼친다.
 */
const TREE_MIN_WIDTH = 480;

/** 넓은 칸에서 목차를 접어 둔 것은 이 기기에 기억한다 (칸이 좁아 거추장스러우면 접어 둔다) */
const TREE_HIDDEN_KEY = 'sp5-help-tree-hidden';
function readTreeHidden(): boolean {
  try {
    return localStorage.getItem(TREE_HIDDEN_KEY) === '1';
  } catch {
    return false;
  }
}
function writeTreeHidden(hidden: boolean) {
  try {
    localStorage.setItem(TREE_HIDDEN_KEY, hidden ? '1' : '0');
  } catch {
    // 저장소를 못 쓰면(사생활 보호 창 등) 다음에 기억하지 못할 뿐이다
  }
}

export default function HelpWindow({ params, close, raise }: WindowProps<HelpParams | undefined>) {
  // 안내 문구가 실제 동작과 어긋나지 않게 환경설정 값을 그대로 읽는다 (이월 기간 - 환경설정 '학교' 탭)
  const forwardDays = useCommonSettings((s) => s.forwardDays);
  // 단축키도 마찬가지다. 여기 적어두면 환경설정에서 바꿨을 때 설명서가 거짓말을 한다.
  const overrides = useShortcutOverrides((s) => s.overrides);
  const bindings = useMemo(() => resolveBindings(overrides), [overrides]);
  // 창 안 탭 키 (P18-2) - 키를 준 탭만
  const tabKeys = useShortcutOverrides((s) => s.tabs);
  // 환경설정 값 키 (P28-2) - 이 판이 아는 것만(이름은 app/optionShortcuts가 단다)
  const customMap = useShortcutOverrides((s) => s.custom);
  const customKeys = useMemo(
    () =>
      (Object.entries(customMap) as Array<[CustomShortcutId, Binding | undefined]>)
        .flatMap(([id, key]) => {
          const known = key?.key ? customShortcutOf(id) : undefined;
          return known ? [{ id, label: known.label, key: key! }] : [];
        })
        .sort((a, b) => a.label.localeCompare(b.label, 'ko')),
    [customMap],
  );

  const values: HelpValues = useMemo(
    () => ({
      keyOf: (id: ShortcutId) => {
        const action = SHORTCUT_ACTIONS.find((a) => a.id === id);
        return action ? formatActionBinding(action, bindings[id]) : '없음';
      },
      lookback: forwardDays,
    }),
    [bindings, forwardDays],
  );

  const [query, setQuery] = useState('');
  /** '▸ 더 자세히'를 펴고 접은 주제 (P112 - 누른 적 없으면 찾는 말이 접힌 글에만 있을 때 펴 둔다) */
  const [moreOpen, setMoreOpen] = useState<Record<string, boolean>>({});
  const [view, setView] = useState<HelpView>(() => viewOf(params?.topic || !resumeTopic ? params : { topic: resumeTopic }));
  // 이어 열기는 한 번만 (그린 뒤에 걷는다 - 처음 그리기를 두 번 하는 개발 모드에서도 같은 항목)
  useEffect(() => {
    resumeTopic = null;
  }, []);
  const topRef = useRef<HTMLElement>(null);

  // ── 왼쪽 목차 ──
  // 칸의 폭과 본문(스크롤 칸)의 높이를 잰다. 폭으로 목차를 옆에 세울지 정하고, 높이만큼 목차가 따로 스크롤된다.
  const boxRef = useRef<HTMLDivElement>(null);
  const treeRef = useRef<HTMLElement>(null);
  // 넓은 창 왼쪽 차례 폭 (P73-2 - 경계선을 끌어 바꾼 폭 · 이 기기에)
  const tocWidth = usePaneWidth('helpToc');
  const [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = boxRef.current;
    const body = el?.parentElement;
    if (!el || !body) return;
    const measure = () =>
      setBox((prev) => (prev.w === el.clientWidth && prev.h === body.clientHeight ? prev : { w: el.clientWidth, h: body.clientHeight }));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    ro.observe(body);
    return () => ro.disconnect();
  }, []);
  // 폭을 모를 때(그리기 전·시험 환경)는 넓은 것으로 본다
  const wide = !box.w || box.w >= TREE_MIN_WIDTH;
  /** 넓은 칸에서 목차를 접어 두었나 (이 기기에 기억) */
  const [treeHidden, setTreeHidden] = useState(readTreeHidden);
  /** 좁은 칸에서 목차를 위에 펼쳤나 */
  const [treeDropped, setTreeDropped] = useState(false);
  /** 목차에서 펼친 분류 (항목을 열고 열었으면 그 분류) */
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    const cid = categoryIdOf(view);
    return new Set(cid ? [cid] : []);
  });
  const showTree = wide ? !treeHidden : treeDropped;
  const currentCategoryId = categoryIdOf(view);

  const selected = view.kind === 'topic' ? findHelpTopic(view.id) : undefined;
  const openedCategory = view.kind === 'category' ? HELP_CATEGORIES.find((c) => c.id === view.id) : undefined;

  const go = (next: HelpView) => {
    setView(next);
    // 목차에서 지금 보는 분류를 펼쳐 둔다 (설명 안의 연결로 다른 분류에 가도 목차가 따라간다)
    const cid = categoryIdOf(next);
    if (cid) setExpanded((prev) => (prev.has(cid) ? prev : new Set(prev).add(cid)));
    // 좁은 칸에서 위에 펼친 목차는 고르면 접는다
    setTreeDropped(false);
    // 긴 목록 아래쪽에서 눌러도 새 내용의 처음부터 보이게 한다
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ block: 'start' }));
  };

  // 열린 설명서를 항목을 정해 다시 열면(창의 설명서 주제) 그 항목으로
  const asked = useRef(raise);
  useEffect(() => {
    if (asked.current === raise) return;
    asked.current = raise;
    if (params?.topic && findHelpTopic(params.topic)) go({ kind: 'topic', id: params.topic });
    // go는 그릴 때마다 새로 만들어지지만 하는 일은 같다 - 다시 연 때(raise)만 본다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raise, params?.topic]);

  // 목차에서 지금 항목이 보이게 목차만 굴린다 (scrollIntoView는 바깥 칸까지 움직여서 쓰지 않는다)
  useEffect(() => {
    const nav = treeRef.current;
    const item = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !item) return;
    const area = nav.getBoundingClientRect();
    const r = item.getBoundingClientRect();
    if (r.top < area.top) nav.scrollTop -= area.top - r.top + 8;
    else if (r.bottom > area.bottom) nav.scrollTop += r.bottom - area.bottom + 8;
  }, [view, showTree, expanded]);

  const toggleTree = () => {
    if (wide) {
      setTreeHidden(!treeHidden);
      writeTreeHidden(!treeHidden);
    } else {
      setTreeDropped(!treeDropped);
    }
  };
  const toggleCategory = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const allExpanded = expanded.size === HELP_CATEGORIES.length;
  const openTopic = (id: string) => go({ kind: 'topic', id });
  const openCategory = (id: string) => go({ kind: 'category', id });
  const goHome = () => go({ kind: 'home' });

  // ── 따라 하기의 '열어 보기' (P70) ──
  // 설명서가 화면을 덮는가: 오른쪽 칸이 배너로 덮는 좁은 화면(휴대폰)·가운데 창. 옆에 붙은 칸·팝업창은 덮지 않는다
  const docked = useDocked();
  const popupStyle = useLayoutPrefs((s) => s.popupStyle);
  const covers = !docked || windowMode(popupStyle) === 'center';
  const runOpen = (id: ShortcutId) => {
    // 팝업창 안의 설명서 - 그 창·화면은 큰 창에 연다
    if (POPOUT) return sendRunToOpener(id);
    if (covers && SCREEN_MOVES.has(id) && view.kind === 'topic') {
      resumeTopic = view.id;
      close();
      showToast('설명서를 다시 열면 보던 따라 하기가 열립니다.');
    }
    runFromButton(id);
  };
  const actionLabel = (id: ShortcutId) => SHORTCUT_ACTIONS.find((a) => a.id === id)?.label ?? id;

  // 찾기. 띄어 쓴 낱말이 모두 들어 있는 항목만 남긴다.
  const searchIndex = useMemo(() => ALL_HELP_TOPICS.map((topic) => ({ topic, text: topicText(topic, values).toLowerCase() })), [values]);
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  // 제목에 그 말이 든 항목을 앞에 세운다. 본문에만 스친 항목이 먼저 나오면 '링크'를 찾았는데 '하루 화면 구성'부터 보게 된다.
  const titleHits = (topic: HelpTopic) => terms.filter((term) => `${topic.title} ${topic.summary}`.toLowerCase().includes(term)).length;
  const matches = terms.length
    ? searchIndex
        .filter(({ text }) => terms.every((term) => text.includes(term)))
        .map(({ topic }) => topic)
        .sort((a, b) => titleHits(b) - titleHits(a))
    : [];

  // ── 글 안의 꾸밈 ──────────────────────────────────────────────────
  const renderInline = (text: string): ReactNode[] =>
    text.split(INLINE_TOKEN).map((part, i) => {
      if (!part) return null;
      if (part.startsWith('**') && part.endsWith('**')) {
        // 굵은 글 안의 자리표도 푼다 ('**{lookback}일**' - V4는 '{lookback}'이 글자 그대로 보였다)
        return (
          <strong key={i} className="font-bold text-slate-800">
            {renderInline(part.slice(2, -2))}
          </strong>
        );
      }
      const key = /^\{key:([A-Za-z]+)\}$/.exec(part);
      if (key) {
        return (
          <kbd
            key={i}
            data-help-key={key[1]}
            className="px-1.5 py-px mx-0.5 bg-white border border-slate-300 rounded font-mono font-bold text-slate-700 shadow-xs whitespace-nowrap"
          >
            {values.keyOf(key[1] as ShortcutId)}
          </kbd>
        );
      }
      if (part === '{lookback}') {
        return (
          <strong key={i} data-help-lookback className="font-bold text-slate-800">
            {values.lookback}
          </strong>
        );
      }
      const link = /^\[\[([a-z0-9-]+)\|([^\]]+)\]\]$/.exec(part);
      if (link) {
        return (
          <button
            key={i}
            type="button"
            data-help-link={link[1]}
            onClick={() => openTopic(link[1])}
            className="font-bold text-primary hover:underline cursor-pointer"
          >
            {glyphText(link[2])}
          </button>
        );
      }
      // 화면 단추와 같은 그림 - 바꿈표 이모지는 선 아이콘으로(P53-3 ui/glyphs)
      return <Fragment key={i}>{glyphText(part)}</Fragment>;
    });

  // ── 내용 덩어리 ────────────────────────────────────────────────────
  const renderShortcutTable = () => {
    // 고정 단축키(검색·인쇄·되돌리기 - #149)는 기능 묶음이 아니라 맨 아래 '고정'에
    // SPL5(라이트)에는 서버 기능(공유 그룹·대화)이 없다 (P66-2)
    const actions = SHORTCUT_ACTIONS.filter((a) => !a.fixed && !(LITE && a.server));
    const groups = Array.from(new Set(actions.map((a) => a.group)));
    return (
      <div className="space-y-3" data-help-shortcuts>
        {groups.map((group) => (
          <div key={group}>
            <div className="text-xs font-bold text-slate-500 mb-1.5">{group}</div>
            <div className="grid grid-cols-1 @min-[480px]:grid-cols-2 gap-1.5">
              {actions.filter((a) => a.group === group).map((action) => (
                <div
                  key={action.id}
                  data-help-shortcut={action.id}
                  className="px-2.5 py-2 bg-slate-50 border border-slate-200/80 rounded-xl flex items-center justify-between gap-2"
                >
                  <span className="text-slate-600 min-w-0 break-keep">{action.label}</span>
                  <kbd
                    className={`px-2 py-0.5 shrink-0 bg-white border border-slate-300 rounded font-mono font-bold shadow-xs ${
                      bindings[action.id].key ? '' : 'text-slate-300'
                    }`}
                  >
                    {formatActionBinding(action, bindings[action.id])}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        ))}
        <div data-help-shortcut-tabs>
          <div className="text-xs font-bold text-slate-500 mb-1.5">내가 만든 단축키 (창 안 탭)</div>
          {TAB_SHORTCUTS.some((t) => tabKeys[t.id]) ? (
            <div className="grid grid-cols-1 @min-[480px]:grid-cols-2 gap-1.5">
              {TAB_SHORTCUTS.filter((t) => tabKeys[t.id]).map((t) => (
                <div
                  key={t.id}
                  data-help-shortcut={t.id}
                  className="px-2.5 py-2 bg-slate-50 border border-slate-200/80 rounded-xl flex items-center justify-between gap-2"
                >
                  <span className="text-slate-600 min-w-0 break-keep">{t.label}</span>
                  <kbd className="px-2 py-0.5 shrink-0 bg-white border border-slate-300 rounded font-mono font-bold shadow-xs">{formatBinding(tabKeys[t.id]!)}</kbd>
                </div>
              ))}
            </div>
          ) : (
            <p data-help-shortcut-tabs-empty className="text-slate-500">
              없음 - 환경설정 단축키 탭의 <Glyph e="⌨" /> 단축키 설정으로 창 안의 탭(예: 환경설정 → 알림)을 눌러 만듭니다.
            </p>
          )}
        </div>
        {/* 환경설정 값 키 (P28-2) - 이 판이 아는 것만, 이름 차례. 없으면 묶음째 감춘다(창 안 탭 묶음의 '없음' 안내가 만드는 길을 말한다) */}
        {customKeys.length > 0 && (
          <div data-help-shortcut-options>
            <div className="text-xs font-bold text-slate-500 mb-1.5">내가 만든 단축키 (환경설정 값)</div>
            <div className="grid grid-cols-1 @min-[480px]:grid-cols-2 gap-1.5">
              {customKeys.map(({ id, label, key }) => (
                <div
                  key={id}
                  data-help-shortcut={id}
                  className="px-2.5 py-2 bg-slate-50 border border-slate-200/80 rounded-xl flex items-center justify-between gap-2"
                >
                  <span className="text-slate-600 min-w-0 break-keep">{label}</span>
                  <kbd className="px-2 py-0.5 shrink-0 bg-white border border-slate-300 rounded font-mono font-bold shadow-xs">{formatBinding(key)}</kbd>
                </div>
              ))}
            </div>
          </div>
        )}
        <div>
          <div className="text-xs font-bold text-slate-500 mb-1.5">고정 (바꿀 수 없음)</div>
          <div className="grid grid-cols-1 @min-[480px]:grid-cols-2 gap-1.5">
            {FIXED_SHORTCUTS.map((fixed) => (
              <div
                key={fixed.label}
                data-help-shortcut-fixed={fixed.id ?? fixed.keys}
                className="px-2.5 py-2 bg-slate-50 border border-slate-200/80 rounded-xl flex items-center justify-between gap-2"
              >
                <span className="text-slate-600 min-w-0 break-keep">{fixed.label}</span>
                <kbd className="px-2 py-0.5 shrink-0 bg-white border border-slate-300 rounded font-mono font-bold shadow-xs">{fixed.keys}</kbd>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  const renderBlock = (block: HelpBlock, i: number) => {
    switch (block.t) {
      case 'p':
        return (
          <p key={i} className="text-slate-600">
            {renderInline(block.text)}
          </p>
        );
      case 'h':
        return (
          <h4 key={i} className="font-extrabold text-slate-800 pt-1">
            {renderInline(block.text)}
          </h4>
        );
      case 'ul':
        return (
          <ul key={i} className="list-disc pl-5 space-y-1.5 text-slate-600 marker:text-slate-300">
            {block.items.map((item, j) => (
              <li key={j}>{renderInline(item)}</li>
            ))}
          </ul>
        );
      case 'ol':
        return (
          <ol key={i} className="space-y-1.5 text-slate-600">
            {block.items.map((item, j) => (
              <li key={j} className="flex gap-2">
                <span className="w-5 h-5 shrink-0 rounded-full bg-primary/10 text-primary font-black flex items-center justify-center text-2xs mt-px">
                  {j + 1}
                </span>
                <span className="min-w-0">{renderInline(item)}</span>
              </li>
            ))}
          </ol>
        );
      case 'tip':
        return (
          <div key={i} className="p-3 bg-blue-50/70 border border-blue-100 rounded-xl text-slate-600 flex gap-2">
            <span className="shrink-0"><Glyph e="💡" /></span>
            <p className="min-w-0">{renderInline(block.text)}</p>
          </div>
        );
      case 'note':
        return (
          <div key={i} className="p-3 bg-amber-50/70 border border-amber-100 rounded-xl text-slate-600 flex gap-2">
            <span className="shrink-0"><Glyph e="⚠" /></span>
            <p className="min-w-0">{renderInline(block.text)}</p>
          </div>
        );
      case 'table':
        return (
          <div key={i} className="border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-bold w-2/5">{block.head[0]}</th>
                  <th className="px-3 py-2 font-bold">{block.head[1]}</th>
                </tr>
              </thead>
              <tbody>
                {block.rows.map(([left, right], j) => (
                  <tr key={j} className="border-t border-slate-100 align-top">
                    <td className="px-3 py-2 font-bold text-slate-700">{renderInline(left)}</td>
                    <td className="px-3 py-2 text-slate-600">{renderInline(right)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      case 'shortcuts':
        return <div key={i}>{renderShortcutTable()}</div>;
      case 'steps':
        return (
          <ol key={i} data-help-steps className="space-y-2.5 text-slate-600">
            {block.items.map((step, j) => (
              <li key={j} data-help-step={j + 1} className="flex gap-2">
                <span className="w-5 h-5 shrink-0 rounded-full bg-primary/10 text-primary font-black flex items-center justify-center text-2xs mt-px">{j + 1}</span>
                <div className="min-w-0 flex-1">
                  <p>{renderInline(step.text)}</p>
                  <p data-help-step-see className="mt-0.5 text-slate-500">
                    <Glyph e="👀" /> {renderInline(step.see)}
                  </p>
                </div>
                {step.open && (
                  <button
                    type="button"
                    data-help-open={step.open}
                    onClick={() => runOpen(step.open!)}
                    title={`${actionLabel(step.open)} 열기`}
                    className={`tap-area shrink-0 self-start px-2 py-1 rounded-lg text-2xs font-bold whitespace-nowrap cursor-pointer ${BTN_SUB}`}
                  >
                    열어 보기
                  </button>
                )}
              </li>
            ))}
          </ol>
        );
      case 'more':
        return null;
      case 'download':
        return (
          <div key={i} data-help-download-box={block.file} className="p-3 bg-sky-50/70 border border-sky-100 rounded-xl flex items-center gap-3 flex-wrap">
            <div className="min-w-0 flex-1">
              <p className="font-bold text-slate-800">
                <Glyph e="🧑‍🤝‍🧑" /> 연습용 가상 명렬표 (CSV)
              </p>
              <p className="text-slate-500">○○초등학교 3학년 2반 · 가짜 학생 {PRACTICE_SIZE}명 · 올해 학년도</p>
            </div>
            <button
              type="button"
              data-help-download={block.file}
              onClick={downloadPracticeRoster}
              className={`tap-area shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${BTN_MAIN}`}
            >
              ↓ 연습용 가상 명렬표 받기
            </button>
          </div>
        );
    }
  };

  // ── 목록의 한 줄 ───────────────────────────────────────────────────
  const topicButton = (topic: HelpTopic, categoryTitle?: string) => (
    <button
      key={topic.id}
      type="button"
      data-help-topic={topic.id}
      onClick={() => openTopic(topic.id)}
      className="w-full text-left px-3 py-2.5 bg-white hover:bg-blue-50/60 border border-slate-200/80 hover:border-primary/40 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer group"
    >
      <span className="text-base shrink-0">{topic.icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold text-slate-800 group-hover:text-primary truncate">{topic.title}</span>
        <span className="block text-slate-500 truncate">
          {categoryTitle ? `${categoryTitle} · ` : ''}
          {topic.summary}
        </span>
      </span>
      <span className="text-slate-300 group-hover:text-primary shrink-0">›</span>
    </button>
  );

  // ── 자세히 ─────────────────────────────────────────────────────────
  const renderDetail = (topic: NonNullable<typeof selected>) => {
    // 이전·다음은 같은 분류 안에서만 오간다 (분류 끝에서 다른 분류로 넘어가면 어디 있는지 헷갈린다)
    const siblings = topic.category.topics;
    const index = siblings.findIndex((t) => t.id === topic.id);
    // 숨긴 주제(P112)는 분류 목록에 없어 이전·다음 없이
    const prev = index > 0 ? siblings[index - 1] : undefined;
    const next = index >= 0 ? siblings[index + 1] : undefined;
    const related = (topic.related || []).map(findHelpTopic).filter((t): t is NonNullable<typeof t> => !!t);
    // 긴 주제는 기본 몇 줄만 먼저, 나머지는 '▸ 더 자세히' 안에 (P112)
    const foldAt = topic.blocks.findIndex((b) => b.t === 'more');
    const headBlocks = foldAt < 0 ? topic.blocks : topic.blocks.slice(0, foldAt);
    const moreBlocks = foldAt < 0 ? [] : topic.blocks.slice(foldAt + 1);
    const moreText = () => topicText({ ...topic, title: '', summary: '', examples: [], blocks: moreBlocks }, values).toLowerCase();
    const open = moreOpen[topic.id] ?? (terms.length > 0 && moreBlocks.length > 0 && terms.some((term) => moreText().includes(term)));

    return (
      <div className="space-y-4" data-help-detail={topic.id}>
        {breadcrumb(topic.category, topic)}

        <div>
          <h3 className="text-base font-black text-slate-800 flex items-center gap-2">
            <span>{topic.icon}</span>
            <span>{topic.title}</span>
          </h3>
          <p className="text-slate-500 mt-0.5">{topic.summary}</p>
        </div>

        <section aria-labelledby="help-detail-heading" className="space-y-3" data-help-blocks>
          <h4 id="help-detail-heading" className="text-sm font-extrabold text-slate-800">
            <Glyph e="📖" /> 세부 설명
          </h4>
          {LITE && topic.server && <div data-help-server-only>{renderBlock(LITE_SERVER_NOTE, -1)}</div>}
          {headBlocks.map(renderBlock)}
          {moreBlocks.length > 0 && (
            <div data-help-more={open ? 'open' : 'closed'} className="border-t border-slate-100 pt-1">
              <button
                type="button"
                data-help-more-toggle
                aria-expanded={open}
                onClick={() => setMoreOpen((prev) => ({ ...prev, [topic.id]: !open }))}
                className="w-full flex items-center gap-1.5 py-2 text-left font-bold text-slate-500 hover:text-primary cursor-pointer"
              >
                <Glyph e={open ? '▼' : '▶'} /> {open ? '접기' : '더 자세히'}
              </button>
              <div hidden={!open} className="space-y-3">
                {moreBlocks.map(renderBlock)}
              </div>
            </div>
          )}
        </section>

        <section aria-labelledby="help-example-heading" className="space-y-2.5" data-help-examples>
          <h4 id="help-example-heading" className="text-sm font-extrabold text-slate-800">
            <Glyph e="🧪" /> 사용 예
          </h4>
          {topic.examples.map((ex, i) => (
            <div key={i} data-help-example={i} className="p-3 bg-emerald-50/60 border border-emerald-100 rounded-xl">
              <div className="font-bold text-emerald-900 mb-2">
                {topic.examples.length > 1 ? `예 ${i + 1}. ` : ''}
                {renderInline(ex.title)}
              </div>
              <ol className="space-y-1.5 text-slate-600">
                {ex.steps.map((step, j) => (
                  <li key={j} className="flex gap-2">
                    <span className="w-5 h-5 shrink-0 rounded-full bg-emerald-100 text-emerald-700 font-black flex items-center justify-center text-2xs mt-px">
                      {j + 1}
                    </span>
                    <span className="min-w-0">{renderInline(step)}</span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </section>

        {related.length > 0 && (
          <div className="pt-3 border-t border-slate-100">
            <div className="font-bold text-slate-500 mb-1.5">함께 보면 좋은 항목</div>
            <div className="flex flex-wrap gap-1.5">
              {related.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  data-help-related={t.id}
                  onClick={() => openTopic(t.id)}
                  className="px-2.5 py-1 bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-primary/40 text-slate-600 hover:text-primary rounded-lg font-bold transition-colors cursor-pointer"
                >
                  {t.icon} {t.title}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-stretch justify-between gap-2 pt-3 border-t border-slate-100">
          {prev ? (
            <button
              type="button"
              data-help-prev={prev.id}
              onClick={() => openTopic(prev.id)}
              className="flex-1 min-w-0 text-left px-3 py-2 rounded-xl border border-slate-200 hover:border-primary/40 hover:bg-blue-50/50 transition-colors cursor-pointer"
            >
              <span className="block text-slate-500">‹ 이전</span>
              <span className="block font-bold text-slate-700 truncate">{prev.title}</span>
            </button>
          ) : (
            <span className="flex-1" />
          )}
          {next ? (
            <button
              type="button"
              data-help-next={next.id}
              onClick={() => openTopic(next.id)}
              className="flex-1 min-w-0 text-right px-3 py-2 rounded-xl border border-slate-200 hover:border-primary/40 hover:bg-blue-50/50 transition-colors cursor-pointer"
            >
              <span className="block text-slate-500">다음 ›</span>
              <span className="block font-bold text-slate-700 truncate">{next.title}</span>
            </button>
          ) : (
            <span className="flex-1" />
          )}
        </div>
      </div>
    );
  };

  // ── 왼쪽 목차 (분류 › 기능) ─────────────────────────────────────────
  // 제목은 자르지 않고 줄을 바꿔 다 보인다 (오른쪽 칸에서는 목차가 좁아 잘라 두면 '수업 · …'처럼 무엇인지 몰랐다)
  const treeRowClass = (active: boolean) =>
    `w-full min-w-0 text-left px-1.5 py-1 rounded-lg flex items-start gap-1.5 leading-snug break-keep transition-colors cursor-pointer ${
      active ? 'bg-primary/10 text-primary font-bold' : 'text-slate-600 hover:bg-white hover:text-primary'
    }`;

  const renderTree = () => (
    <div className="space-y-0.5">
      <div className="flex items-center justify-between gap-1 px-2 pb-1">
        <span className="text-2xs font-black text-slate-500 tracking-wide"><Glyph e="📚" /> 목차</span>
        <button
          type="button"
          data-help-tree-all
          onClick={() => setExpanded(allExpanded ? new Set() : new Set(HELP_CATEGORIES.map((c) => c.id)))}
          className="text-2xs font-bold text-slate-500 hover:text-primary cursor-pointer"
        >
          {allExpanded ? '모두 접기' : '모두 펴기'}
        </button>
      </div>
      <button
        type="button"
        data-help-tree-home
        onClick={goHome}
        aria-current={view.kind === 'home' ? 'page' : undefined}
        className={treeRowClass(view.kind === 'home')}
      >
        <span className="shrink-0"><Glyph e="🏠" /></span>
        <span className="min-w-0">처음 화면</span>
      </button>
      <button type="button" data-help-tree-shortcuts onClick={() => openTopic('shortcuts')} className={treeRowClass(false)}>
        <span className="shrink-0"><Glyph e="⌨" /></span>
        <span className="min-w-0">단축키 한눈에 보기</span>
      </button>
      <ul className="pt-1 space-y-0.5">
        {HELP_CATEGORIES.map((category) => {
          const open = expanded.has(category.id);
          const here = currentCategoryId === category.id;
          return (
            <li key={category.id}>
              <div className="flex items-start">
                <button
                  type="button"
                  data-help-tree-fold={category.id}
                  onClick={() => toggleCategory(category.id)}
                  aria-expanded={open}
                  aria-label={`${category.title} ${open ? '접기' : '펴기'}`}
                  title={`${category.title} ${open ? '접기' : '펴기'}`}
                  className="w-4 h-6 shrink-0 flex items-center justify-center rounded text-slate-500 hover:text-primary hover:bg-white cursor-pointer"
                >
                  <Glyph e={open ? '▾' : '▸'} />
                </button>
                <button
                  type="button"
                  data-help-tree-category={category.id}
                  onClick={() => openCategory(category.id)}
                  aria-current={view.kind === 'category' && view.id === category.id ? 'page' : undefined}
                  title={category.summary}
                  className={`${treeRowClass(view.kind === 'category' && view.id === category.id)} flex-1 ${here ? 'font-extrabold text-slate-800' : ''}`}
                >
                  <span className="shrink-0">{category.icon}</span>
                  <span className="min-w-0">{category.title}</span>
                  <span className="ml-auto pl-1 shrink-0 text-2xs font-bold text-slate-500 leading-5">{category.topics.length}</span>
                </button>
              </div>
              {open && (
                <ul className="ml-2 pl-1.5 border-l border-slate-200 space-y-px py-0.5">
                  {category.topics.map((topic) => {
                    const active = view.kind === 'topic' && view.id === topic.id;
                    return (
                      <li key={topic.id}>
                        <button
                          type="button"
                          data-help-tree-topic={topic.id}
                          onClick={() => openTopic(topic.id)}
                          aria-current={active ? 'page' : undefined}
                          title={topic.title}
                          className={treeRowClass(active)}
                        >
                          <span className="shrink-0">{topic.icon}</span>
                          <span className="min-w-0">{topic.title}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );

  // ── 위치 표시 (사용 설명서 › 분류 › 기능) ─────────────────────────────
  function breadcrumb(category: HelpCategory, topic?: HelpTopic) {
    return (
      <nav aria-label="설명서 위치" data-help-crumb className="flex items-center gap-1.5 flex-wrap text-slate-500">
        <button
          type="button"
          data-help-back
          onClick={topic ? () => openCategory(category.id) : goHome}
          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg font-bold transition-colors cursor-pointer"
        >
          ← {topic ? category.title : '기능별 분류'}
        </button>
        <button type="button" data-help-crumb-home onClick={goHome} className="hover:text-primary hover:underline cursor-pointer">
          사용 설명서
        </button>
        <span>›</span>
        {topic ? (
          <button
            type="button"
            data-help-crumb-category={category.id}
            onClick={() => openCategory(category.id)}
            className="hover:text-primary hover:underline cursor-pointer"
          >
            {category.icon} {category.title}
          </button>
        ) : (
          <span className="text-slate-600 font-bold">
            {category.icon} {category.title}
          </span>
        )}
        {topic && (
          <>
            <span>›</span>
            <span className="text-slate-600 font-bold truncate">{topic.title}</span>
          </>
        )}
      </nav>
    );
  }

  // ── 첫 화면: 찾기 + 기능별 분류 ─────────────────────────────────────
  const renderHome = () => (
    <div className="space-y-4" data-help-home>
      <div className="sticky top-0 z-10 -mx-5 -mt-4 px-5 pt-4 pb-2 bg-white">
        <input
          type="search"
          data-help-search
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="기능 이름이나 궁금한 것으로 찾기 (예: 캡처, 이월, 링크)"
          aria-label="설명서에서 찾기"
          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary placeholder-slate-400"
        />
      </div>

      {terms.length > 0 ? (
        matches.length > 0 ? (
          <div className="space-y-1.5" data-help-results={matches.length}>
            <div className="text-slate-500">{matches.length}개 항목</div>
            {matches.map((topic) => topicButton(topic, topic.category.title))}
          </div>
        ) : (
          <p className="text-center text-slate-500 py-8" data-help-results={0}>
            '{query.trim()}'에 대한 설명을 찾지 못했습니다.
          </p>
        )
      ) : (
        <>
          {/* 처음 쓰는 선생님 안내 창 다시 보기 (P97 - 처음 열 때 저절로 뜨는 창과 같다, '다시 보지 않기'를 골랐어도) */}
          <button
            type="button"
            data-help-guide-open
            onClick={openFirstGuide}
            className="w-full text-left px-3 py-2.5 bg-white hover:bg-sky-50 border border-sky-200 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer group"
          >
            <span className="text-base shrink-0 text-primary">
              <Glyph e="💡" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold text-slate-800 group-hover:text-primary">처음 안내 다시 보기</span>
              <span className="block text-slate-500">꼭 알아야 할 다섯 가지(시간표 · 오늘 수업 · 일정·메모 적기 · 검색 · 설명서)를 한 화면에</span>
            </span>
            <span className="text-slate-300 group-hover:text-primary shrink-0">›</span>
          </button>
          {/* 처음 쓰는 사람 - 따라 하기 (P70) */}
          <button
            type="button"
            data-help-tour-open
            onClick={() => openCategory('tour')}
            className="w-full text-left px-3 py-2.5 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer group"
          >
            <span className="text-base shrink-0">👣</span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold text-slate-800 group-hover:text-primary">처음이면 - 따라 하기</span>
              <span className="block text-slate-500">가상의 3학년 2반 담임과 3월 첫 주를 하루씩 따라 하며 자료를 넣고 기능을 익힙니다</span>
            </span>
            <span className="text-slate-300 group-hover:text-primary shrink-0">›</span>
          </button>
          <button
            type="button"
            data-help-shortcuts-open
            onClick={() => openTopic('shortcuts')}
            className="w-full px-3 py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer"
          >
            <span><Glyph e="⌨" /> 단축키 한눈에 보기</span>
            <span className="text-white/60 font-normal">지금 설정된 값 ›</span>
          </button>
          <section aria-labelledby="help-categories-heading">
            <h4 id="help-categories-heading" className="font-extrabold text-sm text-slate-800 mb-2">
              기능별 분류
            </h4>
            <div className="grid grid-cols-1 @min-[480px]:grid-cols-2 gap-2">
              {HELP_CATEGORIES.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  data-help-category={category.id}
                  onClick={() => openCategory(category.id)}
                  className="w-full text-left px-3 py-3 bg-white hover:bg-blue-50/60 border border-slate-200/80 hover:border-primary/40 rounded-xl flex items-start gap-3 transition-colors cursor-pointer group"
                >
                  <span className="text-xl shrink-0 leading-none mt-0.5">{category.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span data-help-category-title className="font-extrabold text-sm text-slate-800 group-hover:text-primary">{category.title}</span>
                      <span className="text-2xs font-bold text-slate-500">{category.topics.length}개 기능</span>
                    </span>
                    <span className="block text-slate-500 mt-0.5">{category.summary}</span>
                  </span>
                  <span className="text-slate-300 group-hover:text-primary shrink-0 self-center">›</span>
                </button>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );

  // ── 한 분류의 세부 기능 목록 ─────────────────────────────────────────
  const renderCategory = (category: HelpCategory) => (
    <div className="space-y-4" data-help-category-view={category.id}>
      {breadcrumb(category)}
      <div>
        <h3 className="text-base font-black text-slate-800 flex items-center gap-2">
          <span>{category.icon}</span>
          <span>{category.title}</span>
        </h3>
        <p className="text-slate-500 mt-0.5">{category.summary}</p>
      </div>
      <div className="space-y-1.5">{category.topics.map((topic) => topicButton(topic))}</div>
    </div>
  );

  return (
    <ModalShell
      isOpen
      onClose={close}
      raise={raise}
      // 가운데 창은 목차가 서 있을 때 그만큼 넓힌다 (오른쪽 칸·휴대폰 배너는 칸의 폭을 그대로 쓴다)
      width={wide && !treeHidden ? '4xl' : '2xl'}
      bare
      title={`💡 ${APP_FULL_NAME} 사용 설명서`}
      headerExtra={
        <button
          type="button"
          data-help-tree-toggle
          onClick={toggleTree}
          aria-pressed={showTree}
          title={wide ? (treeHidden ? '왼쪽 목차 보이기' : '왼쪽 목차 접기') : treeDropped ? '목차 닫기' : '목차 열기'}
          className={`h-8 px-2.5 flex items-center gap-1 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
            showTree ? 'bg-primary/10 text-primary hover:bg-primary/20' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          <Glyph e="📚" /> 목차
        </button>
      }
      footer={<ModalCloseButton onClose={close} />}
    >
      <div ref={boxRef} data-help-window className="@container flex items-start text-xs text-slate-700 leading-relaxed">
        {wide && showTree && (
          <nav
            ref={treeRef}
            aria-label="설명서 목차"
            data-help-tree
            className="sticky top-0 self-start shrink-0 w-[var(--help-toc-w,11rem)] @min-[640px]:w-[var(--help-toc-w,14rem)] overflow-y-auto overscroll-contain border-r border-slate-100 bg-slate-50/70 px-1 py-3"
            style={{ maxHeight: box.h || undefined, ...(tocWidth ? ({ '--help-toc-w': `${tocWidth}px` } as CSSProperties) : {}) }}
          >
            {renderTree()}
          </nav>
        )}
        {wide && showTree && (
          // 차례 | 내용 경계선 - 차례가 옆에 설 때(넓은 창)만. 차례 오른쪽 테두리에 겹쳐 선다
          <WidthHandle
            name="help-toc"
            target={treeRef}
            cssVar="--help-toc-w"
            min={PANE_WIDTH_LIMITS.helpToc.min}
            max={PANE_WIDTH_LIMITS.helpToc.max}
            keepPx={280}
            onCommit={(px) => setPaneWidth('helpToc', px ?? resetPaneWidthOf('helpToc'))}
            label="차례 · 내용 칸 크기"
            className="sticky top-0 self-start -mx-1 z-10 items-center"
            style={{ height: box.h || undefined }}
          />
        )}
        {/* 내용 칸이 제 폭으로 칸 수를 정한다(@container - P89-9: 창 폭으로 정하면 차례가 옆에 선 좁은 칸에서 분류 카드 두 줄이 '따라/하기'로 꺾였다) */}
        <section aria-label="설명서 내용" data-help-content ref={topRef} className="@container flex-1 min-w-0 px-5 py-4 scroll-mt-4">
          {!wide && showTree && (
            <nav
              ref={treeRef}
              aria-label="설명서 목차"
              data-help-tree
              className="mb-4 max-h-[55vh] overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-slate-50/70 px-1.5 py-2"
            >
              {renderTree()}
            </nav>
          )}
          {selected ? renderDetail(selected) : openedCategory ? renderCategory(openedCategory) : renderHome()}
        </section>
      </div>
    </ModalShell>
  );
}
