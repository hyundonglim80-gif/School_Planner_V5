// 내 '초기화 설정' 저장·초기화 (P33-2 - 환경설정 앱 탭 '초기화' 절이 부른다).
//   💾 초기화 설정 = 지금 값(기기 칸·계정 칸·이 기기 값)을 모아 내 settings/reset의 이 기기 종류 몫 + 계정 몫에.
//   ↩️ 초기화     = 초기화 값(내 것 → 관리자 → 앱 기본 - app/resetTargets)을 같은 store 함수로 입힌다 → 계정 맞추기가 1초 뒤 올린다.
//   👑 처음 설정  = 지금 값을 새 사용자 기본값 sharedConfig/initialSettings에(P33-3) - 12-12 P86부터 단추 없이 슈퍼 관리자 설정을 저절로(app/superInitialFollow).
//                  새 사용자에 깔기는 app/prefs가 이 파일을 나눠 받아 부른다.
//   사람마다 다른 자료(학교·교시·D-Day …)와 학기 칩은 묶음에 없어 건드리지 않는다(domain/settingsSnapshot).
import {
  LOCAL_PREFS,
  readSnapshot,
  resolveResetValues,
  saveIntoSnapshot,
  snapshotDoc,
  type CurrentValues,
  type Fields,
  type LocalPrefs,
  type SettingsSnapshot,
} from '../domain/settingsSnapshot';
import { readSettings } from '../domain/settings';
import { loadInitialSettings, saveInitialSettings, saveMyReset } from '../data/settingsReset';
import {
  applyDevicePrefs,
  currentDevicePrefs,
  detectDeviceKind,
  subscribeDevicePrefs,
  useCommonSettings,
  type CommonSettings,
  type DeviceKind,
  type DevicePrefs,
  type InitialSeed,
} from './prefs';
import { RESET_SPECS, useResetSnapshots } from './settingsReset';
import { useResetTargets } from './resetTargets';
import { setBoardSplit, useBoardPrefs } from './boardPrefs';
import { setPaneWidth, usePaneWidths } from './paneWidths';
import { setRightPanelWidth, useLayoutPrefs } from './layoutPrefs';
import { readThemeMode, setThemeMode, THEME_CHANGED_EVENT } from './theme';
import { readContrast, readDim, setContrast, setDim, VIEW_AIDS_CHANGED_EVENT } from './viewAids';
import { setHeaderFolded, useHeaderFold } from './headerFold';
import { useMemoView } from '../features/memo/memoView';
import { useMemoSort } from '../features/memo/memoSort';
import { useCardCols } from './cardCols';
import { setYearView, useYearView } from '../features/year/prefs';
import { useShowLastYear } from '../features/week/prefs';

/** 지금 이 기기에만 둔 값 */
export function currentLocalPrefs(): LocalPrefs {
  const board = useBoardPrefs.getState();
  const panes = usePaneWidths.getState();
  const layout = useLayoutPrefs.getState();
  const sort = useMemoSort.getState();
  const cols = useCardCols.getState();
  return {
    boardMain: board.main,
    boardDay: board.day,
    boardMemo: board.memo,
    boardMonth: board.month,
    boardWeek: board.week,
    dayPage: board.dayPage,
    memoNavWidth: panes.memoNav,
    helpTocWidth: panes.helpToc,
    dayTopHeight: panes.dayTop,
    rightPanelWidth: layout.rightPanelWidth,
    theme: readThemeMode(),
    contrast: readContrast(),
    dim: readDim(),
    headerFold: useHeaderFold.getState().folded,
    memoView: useMemoView.getState().view,
    memoSortKey: sort.key,
    memoSortDir: sort.dir,
    lessonCols: cols.lessonCols,
    eventCols: cols.eventCols,
    journalCols: cols.journalCols,
    memoCols: cols.memoCols,
    yearView: useYearView.getState().view,
    lastYear: useShowLastYear.getState().on,
  };
}

/**
 * 묶음에 드는 값(기기 칸·계정 칸·이 기기 값 - collectCurrentValues)이 바뀔 수 있을 때 부른다 (P86 슈퍼 관리자 설정 따르기).
 * 위 currentLocalPrefs가 읽는 store를 더하면 여기도 더한다. 끊는 함수를 돌려준다.
 */
export function subscribeCurrentValues(onChange: () => void): () => void {
  const stores = [useCommonSettings, useBoardPrefs, usePaneWidths, useLayoutPrefs, useHeaderFold, useMemoView, useMemoSort, useCardCols, useYearView, useShowLastYear];
  const subs = [subscribeDevicePrefs(onChange), ...stores.map((s) => (s as { subscribe: (f: () => void) => () => void }).subscribe(onChange))];
  // 밝기·고대비·부드럽게는 store가 아니라 기기 저장소 + 알림
  for (const ev of [THEME_CHANGED_EVENT, VIEW_AIDS_CHANGED_EVENT]) {
    window.addEventListener(ev, onChange);
    subs.push(() => window.removeEventListener(ev, onChange));
  }
  return () => subs.forEach((u) => u());
}

/** 이 기기에만 둔 값을 입힌다 (바뀐 것만) */
function applyLocalPrefs(p: LocalPrefs) {
  const now = currentLocalPrefs();
  if (p.boardMain !== now.boardMain) setBoardSplit('main', p.boardMain);
  if (p.boardDay !== now.boardDay) setBoardSplit('day', p.boardDay);
  if (p.boardMemo !== now.boardMemo) setBoardSplit('memo', p.boardMemo);
  if (p.boardMonth !== now.boardMonth) setBoardSplit('month', p.boardMonth);
  if (p.boardWeek !== now.boardWeek) setBoardSplit('week', p.boardWeek);
  if (p.dayPage !== now.dayPage) setBoardSplit('dayPage', p.dayPage);
  if (p.memoNavWidth !== now.memoNavWidth) setPaneWidth('memoNav', p.memoNavWidth);
  if (p.helpTocWidth !== now.helpTocWidth) setPaneWidth('helpToc', p.helpTocWidth);
  if (p.dayTopHeight !== now.dayTopHeight) setPaneWidth('dayTop', p.dayTopHeight);
  if (p.rightPanelWidth !== now.rightPanelWidth) setRightPanelWidth(p.rightPanelWidth);
  if (p.theme !== now.theme) setThemeMode(p.theme);
  if (p.contrast !== now.contrast) setContrast(p.contrast);
  if (p.dim !== now.dim) setDim(p.dim);
  if (p.headerFold !== now.headerFold) setHeaderFolded(p.headerFold);
  if (p.memoView !== now.memoView) useMemoView.setState({ view: p.memoView });
  if (p.memoSortKey !== now.memoSortKey || p.memoSortDir !== now.memoSortDir) useMemoSort.setState({ key: p.memoSortKey, dir: p.memoSortDir });
  const cols = { lessonCols: p.lessonCols, eventCols: p.eventCols, journalCols: p.journalCols, memoCols: p.memoCols };
  if ((Object.keys(cols) as Array<keyof typeof cols>).some((k) => cols[k] !== now[k])) useCardCols.setState(cols);
  if (p.yearView !== now.yearView) setYearView(p.yearView);
  if (p.lastYear !== now.lastYear) useShowLastYear.setState({ on: p.lastYear });
}

/** 지금 값 (모든 칸) */
export function collectCurrentValues(): CurrentValues {
  return {
    device: currentDevicePrefs() as unknown as Fields,
    common: useCommonSettings.getState() as unknown as Fields,
    local: currentLocalPrefs(),
  };
}

/** 묶음의 값을 입힌다 - 기기·계정 칸은 묶음에 든 칸만(나머지는 지금 그대로) */
function applyValues(v: { device: Fields; common: Fields; local: LocalPrefs }) {
  applyDevicePrefs({ ...currentDevicePrefs(), ...(v.device as Partial<DevicePrefs>) });
  const now = useCommonSettings.getState() as unknown as Fields;
  const changed = Object.fromEntries(Object.entries(v.common).filter(([k, val]) => JSON.stringify(val) !== JSON.stringify(now[k])));
  if (Object.keys(changed).length > 0) useCommonSettings.setState(changed as Partial<CommonSettings>);
  applyLocalPrefs(readSettings(LOCAL_PREFS, v.local));
}

/** 💾 초기화 설정 - 지금 값을 내 초기화 값으로 (이 기기 종류 몫 + 계정 몫). 만든 묶음을 돌려준다 */
export async function saveMyResetSnapshot(uid: string, at = Date.now()): Promise<SettingsSnapshot> {
  const next = saveIntoSnapshot(useResetSnapshots.getState().mine, detectDeviceKind(), RESET_SPECS, collectCurrentValues(), at);
  await saveMyReset(uid, snapshotDoc(next));
  return next;
}

/**
 * 👑 '처음 설정' 저장 (P33-3) - 지금 값을 새 사용자 기본값으로(이 기기 종류 몫 + 계정 몫, 다른 기기 종류 몫은 그대로).
 * 12-12 P86부터 슈퍼 관리자만(규칙) - app/superInitialFollow가 슈퍼의 설정이 바뀔 때 부른다. 저장한 묶음(이 기기 종류 몫이 든)을 돌려준다.
 */
export async function saveInitialSnapshot(by: string, at = Date.now()): Promise<SettingsSnapshot> {
  const kind = detectDeviceKind();
  const next = saveIntoSnapshot(null, kind, RESET_SPECS, collectCurrentValues(), at);
  const part = next[kind]!;
  await saveInitialSettings(kind, { common: next.common, at, part: part as unknown as Fields }, by);
  return next;
}

/**
 * 이 기기 값 가운데 기본 그대로인 것에만 입힌다 (P33-3 새 사용자 - PLAN 5장 'P33-3'): 이 기기에서 바꾼 값(앞 사람이 쓰던 기기의 화면 비율 …)은 그대로.
 */
export function applyUnsetLocalPrefs(local: Fields) {
  const now = currentLocalPrefs();
  const want = readSettings(LOCAL_PREFS, local);
  const next: LocalPrefs = { ...now };
  const keys = Object.keys(local).filter((k): k is keyof LocalPrefs => k in LOCAL_PREFS);
  for (const k of keys) {
    if (JSON.stringify(now[k]) === JSON.stringify(LOCAL_PREFS[k].def)) (next as unknown as Fields)[k] = want[k];
  }
  applyLocalPrefs(next);
}

/** 새 사용자에게 깔 관리자 '처음 설정' (그 기기 종류 몫). 처음 설정이 없으면 null, 못 읽으면 던진다 */
export async function loadInitialSeed(kind: DeviceKind): Promise<InitialSeed | null> {
  const snap = readSnapshot(await loadInitialSettings(), RESET_SPECS);
  if (!snap) return null;
  const part = snap[kind];
  return {
    common: snap.common,
    device: part?.prefs ?? null,
    applyLocal: () => {
      if (part) applyUnsetLocalPrefs(part.local);
    },
  };
}

/**
 * ↩️ 초기화 - 초기화 값(내 것 → 관리자 → 앱 기본)으로. 되돌릴 함수(바꾸기 전 값으로)를 돌려준다.
 * 묶음에 든 칸만 바꾸고(계정 칸 가운데 보기·쓰는 법만) 사람마다 다른 자료는 그대로.
 */
export function resetToInitial(): () => void {
  const before = collectCurrentValues();
  // 받은 묶음이 없으면(로그인 전·받기 전) 앱 기본값 - 묶음에 드는 칸만
  applyValues(useResetTargets.getState().values ?? resolveResetValues(detectDeviceKind(), RESET_SPECS, null, null));
  return () => applyValues(before);
}
