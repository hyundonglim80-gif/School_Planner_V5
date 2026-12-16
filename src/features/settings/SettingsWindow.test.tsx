import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, fireEvent, act, waitFor } from '@testing-library/react';
import { resetHistoryForTest } from '../../app/history';
import { setPopupStyle, useLayoutPrefs } from '../../app/layoutPrefs';
import { useNav } from '../../app/nav';
import { useCardCols } from '../../app/cardCols';
import { CARD_COLS_DEFAULTS } from '../../domain/cardCols';
import { useCommonSettings } from '../../app/prefs';
import { handleAppKeyDown, setCustomShortcuts, setShortcutOverrides, setTabShortcuts, useShortcutOverrides } from '../../app/keys';
import { anyWindowUnsaved, getWindowDef, openWindow, registerWindow, useWindows } from '../../app/windows';
import { overridesFromBindings, resolveBindings, SHORTCUT_ACTIONS } from '../../domain/shortcuts';
import { useMirror } from '../../data/mirror/store';
import { useSession } from '../../data/session';
import SettingsWindow from './SettingsWindow';
import { NO_BUTTON } from './ShortcutsTab';
import { useResetTargets } from '../../app/resetTargets';
import { receiveMyReset, useResetSnapshots } from '../../app/settingsReset';
import { LOCAL_PREFS } from '../../domain/settingsSnapshot';
import { readSettings } from '../../domain/settings';
import { cancelShortcutRecord, onRecordClick, startShortcutRecord, useShortcutRecord } from '../../app/shortcutRecord';
import { loadInitialSettingsLog } from '../../data/settingsReset';

// 진짜 Firebase 앱을 띄우지 않는다 - 띄우면 시험이 끝난 뒤 Firebase가 IndexedDB를 열다 jsdom이 걷혀 '처리하지 않은 오류'가 가끔 남는다(PLAN 5장 'P3-1 테스트와 Firebase')
vi.mock('../../data/firebase', () => ({ auth: {}, db: {}, googleProvider: {} }));

// '이 기기 사본 다시 받기'는 Firebase를 부른다 - 창 시험에서는 흉내만
const resetMirror = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock('../../data/mirror/sync', () => ({ resetMirror }));

// 관리자 탭 '오류 기록'은 서버를 읽는다 - 창 시험에서는 빈 목록 (칸은 DevErrorsSection.test)
vi.mock('../../data/errorReport', () => ({ loadErrorReports: vi.fn(async () => []), deleteErrorReports: vi.fn() }));
// 관리자 계정 목록도 서버를 읽는다 - 더한 관리자 없음 (관리자인가는 data/admins.test)
vi.mock('../../data/admins', async (orig) => ({ ...(await orig<typeof import('../../data/admins')>()), loadAdmins: vi.fn(async () => []) }));
// SP5 사용 권한 목록(P65)도 서버를 듣는다 - 빈 목록 (칸은 Sp5AccessSection.test)
vi.mock('../../data/sp5Admin', async (orig) => ({ ...(await orig<typeof import('../../data/sp5Admin')>()), watchAllAccess: (onList: (l: never[]) => void) => (onList([]), () => {}) }));
// 내 초기화 설정(P33-2)은 서버에 적는다 - 받은 것만 모은다
const savedReset = vi.hoisted(() => [] as Array<{ uid: string; data: Record<string, unknown> }>);
// 관리자 '처음 설정'(P33-3)도 - 적은 것만 모으고, 누가 저장했나 기록은 비어 있다
const savedInitial = vi.hoisted(() => [] as Array<{ kind: string; data: { common: Record<string, unknown>; at: number; part: Record<string, unknown> }; by: string }>);
vi.mock('../../data/settingsReset', () => ({
  RESET_DOC_ID: 'reset',
  saveMyReset: vi.fn(async (uid: string, data: Record<string, unknown>) => {
    savedReset.push({ uid, data });
  }),
  watchMyReset: () => () => {},
  watchInitialSettings: () => () => {},
  loadInitialSettings: vi.fn(async () => null),
  loadInitialSettingsLog: vi.fn(async () => ({})),
  saveInitialSettings: vi.fn(async (kind: string, data: { common: Record<string, unknown>; at: number; part: Record<string, unknown> }, by: string) => {
    savedInitial.push({ kind, data, by });
  }),
}));
// '공휴일'도 서버를 읽는다 - 빈 표 (칸은 DevHolidaysSection.test)
vi.mock('../../data/govHolidays', () => ({
  loadGovApiKey: vi.fn(async () => ''),
  loadHolidayYearStatus: vi.fn(async (year: number) => ({ year, count: 0, updatedAt: 0, updatedBy: '' })),
  fetchGovHolidays: vi.fn(),
  saveGovApiKey: vi.fn(),
  saveSharedHolidays: vi.fn(),
}));

const q = (s: string) => document.querySelector<HTMLElement>(s)!;
const qa = (s: string) => [...document.querySelectorAll<HTMLElement>(s)];

beforeEach(() => {
  resetHistoryForTest();
  // 가운데 창으로 그린다 (오른쪽 줄 없이)
  setPopupStyle('center');
  useLayoutPrefs.setState({ fontSizes: {}, sideAt: 'right' });
  useNav.setState({ scope: 'day', showWeekend: true, startupScope: 'last' });
  setShortcutOverrides({});
  setTabShortcuts({});
  setCustomShortcuts({});
  useCardCols.setState({ ...CARD_COLS_DEFAULTS });
  // 앞 시험의 안내(되돌리기 단추)를 걷는다
  document.getElementById('sp5-toast-container')?.remove();
});

const openSettings = (tab?: 'view' | 'school' | 'shortcuts' | 'app' | 'dev') => render(<SettingsWindow params={tab ? { tab } : undefined} close={vi.fn()} raise={0} setParams={vi.fn()} />);

describe('환경설정 창', () => {
  it('지금 있는 탭만 (보기·화면 배치·알림·학교·단축키·앱 - 가져오기는 백업 창으로) - 아직 옮기지 않은 기능의 탭은 숨긴다', () => {
    openSettings();
    expect(qa('[data-settings-tab]').map((b) => b.dataset.settingsTab)).toEqual(['view', 'layout', 'notify', 'school', 'shortcuts', 'app']);
    expect(q('[data-settings-tab="view"]')).toHaveAttribute('aria-selected', 'true');
  });

  it('관리자 탭(P33-1 - 옛 개발자 탭)은 관리자 계정에만 (일반 계정은 관리자 탭으로 열어도 보기 탭)', () => {
    useSession.setState({ loading: false, user: { uid: 'u1', email: 'teacher@example.com', displayName: '', photoURL: '' } });
    const plain = openSettings('dev');
    expect(document.querySelector('[data-settings-tab="dev"]')).toBeNull();
    expect(document.querySelector('[data-settings-panel="dev"]')).toBeNull();
    expect(q('[data-settings-tab="view"]')).toHaveAttribute('aria-selected', 'true');
    plain.unmount();

    useSession.setState({ loading: false, user: { uid: 'u2', email: 'Admin.SchoolPlanner@gmail.com', displayName: '', photoURL: '' } });
    openSettings('dev');
    expect(qa('[data-settings-tab]').map((b) => b.dataset.settingsTab)).toEqual(['view', 'layout', 'notify', 'school', 'shortcuts', 'app', 'dev']);
    expect(q('[data-settings-panel="dev"]')).toBeVisible();
    expect(q('[data-dev-tab] [data-settings-section="dev-errors"]')).toBeInTheDocument();
    expect(q('[data-dev-tab] [data-settings-section="dev-holidays"]')).toBeInTheDocument();
    expect(q('[data-settings-tab="dev"]')).toHaveTextContent('관리자');
    // 관리자 계정 절 - 슈퍼 한 줄 👑(빼기 단추 없음 - P84-2), 옛 기본 셋 🔒 줄은 없다
    expect(qa('[data-admins-section] [data-admin-super]')).toHaveLength(1);
    expect(q('[data-admins-section] [data-admin-super]')).toHaveTextContent('admin.schoolplanner@gmail.com (나)');
    expect(qa('[data-admins-section] [data-admin-base]')).toHaveLength(0);
    expect(document.querySelector('[data-admins-section] [data-admin-super] [data-admin-remove]')).toBeNull();
    useSession.setState({ loading: true, user: null });
  });

  it('학교: 이월 기간 - 1~60일, 적는 즉시 계정 설정에 (칸을 떠나면 범위로 맞춘다)', () => {
    useCommonSettings.setState({ forwardDays: 14 });
    openSettings('school');
    const input = q('[data-forward-days]') as HTMLInputElement;
    expect(input.value).toBe('14');
    fireEvent.change(input, { target: { value: '30' } });
    expect(useCommonSettings.getState().forwardDays).toBe(30);
    // 지우고 새로 적는 동안은 바꾸지 않는다
    fireEvent.change(input, { target: { value: '' } });
    expect(useCommonSettings.getState().forwardDays).toBe(30);
    fireEvent.change(input, { target: { value: '99' } });
    expect(useCommonSettings.getState().forwardDays).toBe(30);
    fireEvent.blur(input);
    expect(useCommonSettings.getState().forwardDays).toBe(60);
    expect(input.value).toBe('60');
    useCommonSettings.setState({ forwardDays: 14 });
  });

  it('열 때 탭을 고를 수 있다', () => {
    openSettings('shortcuts');
    expect(q('[data-settings-panel="shortcuts"]')).toBeVisible();
    expect(q('[data-settings-panel="view"]')).not.toBeVisible();
  });

  it('열려 있는 창을 다른 탭으로 다시 열면 그 탭으로', () => {
    const { rerender } = openSettings('view');
    rerender(<SettingsWindow params={{ tab: 'app' }} close={vi.fn()} raise={0} setParams={vi.fn()} />);
    expect(q('[data-settings-panel="app"]')).toBeVisible();
    expect(q('[data-settings-tab="app"]')).toHaveAttribute('aria-selected', 'true');
  });

  it('구역을 정해 열면 그 탭의 그 구역을 짚는다 (검색 기능 묶음 - P89-7) · 다시 열어도 또', async () => {
    const { rerender } = render(<SettingsWindow params={{ tab: 'layout', section: 'popupStyle' }} close={vi.fn()} raise={0} setParams={vi.fn()} />);
    expect(q('[data-settings-panel="layout"]')).toBeVisible();
    await waitFor(() => expect(q('[data-settings-panel="layout"] [data-settings-section="popupStyle"]')).toHaveAttribute('data-settings-focus', '1'));
    expect(qa('[data-settings-focus]')).toHaveLength(1);
    rerender(<SettingsWindow params={{ tab: 'view', section: 'theme' }} close={vi.fn()} raise={1} setParams={vi.fn()} />);
    expect(q('[data-settings-panel="view"]')).toBeVisible();
    await waitFor(() => expect(q('[data-settings-section="theme"]')).toHaveAttribute('data-settings-focus', '1'));
  });

  it('같은 탭으로 다시 열어도 그새 다른 탭을 눌렀으면 그 탭으로 (창 안 탭 단축키 P18-2 - 열 때마다 새 params)', () => {
    const { rerender } = render(<SettingsWindow params={{ tab: 'notify' }} close={vi.fn()} raise={0} setParams={vi.fn()} />);
    fireEvent.click(q('[data-settings-tab="view"]'));
    expect(q('[data-settings-panel="view"]')).toBeVisible();
    rerender(<SettingsWindow params={{ tab: 'notify' }} close={vi.fn()} raise={1} setParams={vi.fn()} />);
    expect(q('[data-settings-panel="notify"]')).toBeVisible();
  });

  it('보기: 누르는 즉시 바뀐다 (저장 단추가 없다)', () => {
    openSettings();
    fireEvent.click(q('[data-settings-toggle="showWeekend"]'));
    expect(useNav.getState().showWeekend).toBe(false);
    fireEvent.click(q('[data-font-step="day:up"]'));
    expect(useLayoutPrefs.getState().fontSizes).toEqual({ day: 105 });
    expect(document.documentElement.style.getPropertyValue('--font-scale')).toBe('1.05');
    fireEvent.click(q('[data-choice="startupScope:memo"]'));
    expect(useNav.getState().startupScope).toBe('memo');
    expect(document.querySelector('[data-shortcut-save]')).toBeNull();
    fireEvent.click(q('[data-font-step="day:reset"]'));
    expect(document.documentElement.style.getPropertyValue('--font-scale')).toBe('');
  });

  it('카드 열 (#206): PC에서도 칸 넷마다 자동 · 1~5열 - 누르는 즉시, 이 기기에만', () => {
    openSettings();
    const section = '[data-settings-section="cardCols"]';
    expect(q(`${section} [data-settings-saved]`).dataset.settingsSaved).toBe('device');
    expect(qa(`${section} [data-settings-row]`).map((r) => r.dataset.settingsRow)).toEqual(['lessonCols', 'eventCols', 'journalCols', 'memoCols']);
    expect(qa('[data-settings-row="memoCols"] [data-choice]').map((b) => b.textContent)).toEqual(['자동', '1열', '2열', '3열', '4열', '5열']);
    expect(q('[data-choice="lessonCols:0"]')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(q('[data-choice="lessonCols:3"]'));
    expect(useCardCols.getState()).toMatchObject({ lessonCols: 3, memoCols: 0 });
    expect(q('[data-choice="lessonCols:3"]')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(q('[data-choice="lessonCols:0"]'));
    expect(useCardCols.getState().lessonCols).toBe(0);
    // 옛 휴대폰 '카드 열 2열 / 1열'은 없다
    expect(document.querySelector('[data-settings-row="phoneCols"]')).toBeNull();
  });

  it('창 위치 (P47-2): PC = 오른쪽 칸 · 왼쪽 칸 · 팝업창 한 줄 - 왼쪽 칸 = 오른쪽 칸 모양 + 창 칸 쪽 왼쪽', () => {
    openSettings('view');
    expect(qa('[data-settings-section="popupStyle"] [data-choice]').map((b) => b.dataset.choice)).toEqual(['popupStyle:side', 'popupStyle:left', 'popupStyle:popup']);
    expect(q('[data-choice="popupStyle:popup"]')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(q('[data-choice="popupStyle:left"]'));
    expect(useLayoutPrefs.getState()).toMatchObject({ popupStyle: 'side', sideAt: 'left' });
    expect(q('[data-choice="popupStyle:left"]')).toHaveAttribute('aria-pressed', 'true');
    expect(q('[data-choice="popupStyle:side"]')).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(q('[data-choice="popupStyle:side"]'));
    expect(useLayoutPrefs.getState()).toMatchObject({ popupStyle: 'side', sideAt: 'right' });
  });

  it('기본 / 고급 (P93-7): 접힌 동안 고급 구역은 숨고 글자 크기는 지금 화면 한 줄 - 펼침은 이 기기에', () => {
    localStorage.setItem('sp5-settings-advanced', '0');
    openSettings('view');
    expect(q('[data-settings-advanced]').hidden).toBe(true);
    expect(q('[data-settings-advanced] [data-settings-section="viewAids"]')).not.toBeNull();
    expect(qa('[data-font-page]').map((el) => el.dataset.fontPage)).toEqual(['day']);
    fireEvent.click(q('[data-font-all-pages]'));
    expect(q('[data-settings-advanced]').hidden).toBe(false);
    expect(qa('[data-font-page]').length).toBe(8);
    expect(localStorage.getItem('sp5-settings-advanced')).toBe('1');
    fireEvent.click(q('[data-settings-advanced-toggle]'));
    expect(q('[data-settings-advanced]').hidden).toBe(true);
    expect(localStorage.getItem('sp5-settings-advanced')).toBe('0');
  });

  it('글자 크기 (메모 요청 #145): 화면마다 한 줄 · − / 초기화 / + 는 5%씩 쌓이고 그 화면만 · 지금 화면 줄이 단축키와 같다', () => {
    localStorage.setItem('sp5-settings-advanced', '1');
    openSettings('view');
    // 화면 일곱 + 팝업창(PC)
    expect(qa('[data-font-page]').map((el) => el.dataset.fontPage)).toEqual(['board', 'day', 'week', 'month', 'year', 'memo', 'class', 'popout']);
    expect(q('[data-font-current]').dataset.fontPage).toBe('day');
    expect(q('[data-font-percent="day"]')).toHaveTextContent('100%');
    // 누를 때마다 쌓인다
    for (let i = 0; i < 3; i++) fireEvent.click(q('[data-font-step="day:down"]'));
    expect(q('[data-font-percent="day"]')).toHaveTextContent('85%');
    expect(document.documentElement.style.getPropertyValue('--font-scale')).toBe('0.85');
    // 다른 화면 줄은 그 화면만 - 지금 화면의 크기는 그대로
    fireEvent.click(q('[data-font-step="month:up"]'));
    expect(useLayoutPrefs.getState().fontSizes).toEqual({ day: 85, month: 105 });
    expect(document.documentElement.style.getPropertyValue('--font-scale')).toBe('0.85');
    // 지금 화면 줄 단추만 단축키 표시
    expect(q('[data-font-step="day:down"]')).toHaveAttribute('data-shortcut-target', 'fontSmaller');
    expect(q('[data-font-step="day:reset"]')).toHaveAttribute('data-shortcut-target', 'fontReset');
    expect(q('[data-font-step="day:up"]')).toHaveAttribute('data-shortcut-target', 'fontLarger');
    expect(q('[data-font-step="month:up"]')).not.toHaveAttribute('data-shortcut-target');
    // 화면을 옮기면 그 화면이 기억한 크기로, 지금 화면 줄도 따라간다
    act(() => useNav.setState({ scope: 'month' }));
    expect(document.documentElement.style.getPropertyValue('--font-scale')).toBe('1.05');
    expect(q('[data-font-current]').dataset.fontPage).toBe('month');
    fireEvent.click(q('[data-font-step="month:reset"]'));
    expect(useLayoutPrefs.getState().fontSizes).toEqual({ day: 85 });
    expect(document.documentElement.style.getPropertyValue('--font-scale')).toBe('');
    act(() => useNav.setState({ scope: 'day' }));
    expect(document.documentElement.style.getPropertyValue('--font-scale')).toBe('0.85');
    fireEvent.click(q('[data-font-step="day:reset"]'));
  });

  it('보기 🎨 색 테마(P20-1): 견본 칩을 누르면 계정 값이 바뀌고 그 칩이 눌린 것', () => {
    useCommonSettings.setState({ palette: 'default' });
    openSettings();
    expect(q('[data-palette-pick="default"]').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(q('[data-palette-pick="forest"]'));
    expect(useCommonSettings.getState().palette).toBe('forest');
    expect(q('[data-palette-pick="forest"]').getAttribute('aria-pressed')).toBe('true');
    expect(q('[data-palette-pick="default"]').getAttribute('aria-pressed')).toBe('false');
    act(() => useCommonSettings.setState({ palette: 'default' }));
  });

  it('보기 쉽게(P20-2): 고대비·어둡게를 부드럽게는 이 기기, 색약 배려는 계정 값', () => {
    useCommonSettings.setState({ cvd: false });
    localStorage.removeItem('sp5_contrast');
    localStorage.removeItem('sp5_dim');
    openSettings();
    const box = (id: string) => q(`[data-settings-toggle="${id}"]`) as HTMLInputElement;
    expect(box('contrast').checked).toBe(false);
    fireEvent.click(box('contrast'));
    expect(localStorage.getItem('sp5_contrast')).toBe('1');
    expect(box('contrast').checked).toBe(true);
    fireEvent.click(box('dim'));
    expect(localStorage.getItem('sp5_dim')).toBe('1');
    fireEvent.click(box('cvd'));
    expect(useCommonSettings.getState().cvd).toBe(true);
    expect(box('cvd').checked).toBe(true);
    act(() => useCommonSettings.setState({ cvd: false }));
    localStorage.removeItem('sp5_contrast');
    localStorage.removeItem('sp5_dim');
    document.documentElement.classList.remove('hc', 'dim');
  });

  it('어디에 남나 (P44-3): 칸 제목 옆 같은 모양 표시 - 실제로 남는 곳과 같고, 글로 되풀이하지 않는다', () => {
    openSettings();
    const saved = (sel: string) => q(`${sel} [data-settings-saved]`).dataset.settingsSaved;
    // 기기 종류마다 계정에(app/prefs DevicePrefs - 위 시험의 주말·시작 화면·글자 크기)
    for (const id of ['display', 'fontScale', 'popupStyle', 'startupScope']) expect(saved(`[data-settings-section="${id}"]`), id).toBe('split');
    // 계정에 하나(common) - 색 테마·겹쳐 볼 캘린더 (꾸미기는 P93-4에 걷었다)
    for (const id of ['palette', 'gcalOverlay']) expect(saved(`[data-settings-section="${id}"]`), id).toBe('all');
    // 이 기기에만(localStorage) - 화면 밝기·고대비·어둡게를 부드럽게 / 색약 배려는 계정(위 시험)
    expect(saved('[data-settings-section="theme"]')).toBe('device');
    const rowSaved = (id: string) => q(`[data-settings-toggle="${id}"]`).closest('label')!.querySelector<HTMLElement>('[data-settings-saved]')!.dataset.settingsSaved;
    expect([rowSaved('contrast'), rowSaved('cvd'), rowSaved('dim')]).toEqual(['device', 'all', 'device']);
    // 보기·화면 배치 두 탭 글 (P59-1 - 화면 표시·창 위치·시작 화면을 화면 배치 탭으로)
    const text = (q('[data-settings-panel="view"]').textContent ?? '') + (q('[data-settings-panel="layout"]').textContent ?? '');
    expect(text).not.toContain('이 기기에만 남습니다');
    expect(text).not.toContain('계정에 저장해');
    expect(text.match(/인쇄/g) ?? []).toHaveLength(1);
  });

  // ── 단축키 탭 (P28-1 - 키가 걸린 것만, 줄마다 키 바꾸기·해제, 누르는 즉시 저장) ──
  const NONE = { ctrl: false, alt: false, shift: false, key: '' };
  const rowIds = () => qa('[data-shortcut-row]').map((r) => r.dataset.shortcutRow);
  const keyText = (id: string) => q(`[data-shortcut-row="${id}"] [data-shortcut-key]`).textContent;

  it('단축키 탭 = 키가 걸린 것만 (기본 키 + 바꾼 것) · 키 칸·저장 단추 없음', () => {
    setShortcutOverrides({ help: { ctrl: true, alt: true, shift: false, key: 'H' } });
    openSettings('shortcuts');
    expect(rowIds()).toContain('scopeDay');
    expect(rowIds()).toContain('help');
    // 기본값이 비어 있는 기능(시간표 등)은 줄이 없다 - 더하기는 '⌨️ 단축키 설정'으로만
    expect(rowIds()).not.toContain('timetable');
    // 키가 있는 것만 (11-12 사용자 - 누를 단추가 없는 기능도 키가 없으면 줄이 없다)
    expect(rowIds()).toHaveLength(SHORTCUT_ACTIONS.filter((a) => !a.fixed && a.def.key).length + 1);
    expect(qa('[data-shortcut-key]').every((k) => k.textContent !== '없음')).toBe(true);
    expect(keyText('scopeDay')).toBe('1'); // #149 - 전에는 Shift + 1
    expect(keyText('toggleWeekend')).toBe('Shift + ↑ / ↓');
    expect(q('[data-shortcut-row="scopeDay"] [data-shortcut-default]')).toBeInTheDocument();
    expect(document.querySelector('[data-shortcut-row="help"] [data-shortcut-default]')).toBeNull();
    expect(document.querySelector('[data-shortcut-row] input')).toBeNull();
    expect(document.querySelector('[data-shortcut-save]')).toBeNull();
    expect(anyWindowUnsaved()).toBe(false);
  });

  it('해제 = 바로 저장(그 줄이 빠진다) + 안내의 되돌리기', () => {
    openSettings('shortcuts');
    fireEvent.click(q('[data-shortcut-clear="scopeMemo"]'));
    expect(useShortcutOverrides.getState().overrides).toEqual({ scopeMemo: NONE });
    expect(rowIds()).not.toContain('scopeMemo');
    expect(q('[data-toast]').textContent).toContain("'메모 화면' 단축키(5)를 해제했습니다");
    act(() => fireEvent.click(q('[data-toast-action="되돌리기"]')));
    expect(useShortcutOverrides.getState().overrides).toEqual({});
    expect(rowIds()).toContain('scopeMemo');
  });

  it('누를 단추가 없는 기능은 키가 없으면 줄이 없고 고르기 칸에서 키를 건다 (해제해도 다시 걸 수 있게)', () => {
    openSettings('shortcuts');
    const options = () => qa('[data-shortcut-nobutton] option').map((o) => (o as HTMLOptionElement).value).filter(Boolean);
    expect(rowIds()).not.toContain('recurring');
    expect(options()).toContain('recurring');
    expect(options()).not.toContain('checklist'); // 기본 키(Ctrl + L)가 있다
    fireEvent.click(q('[data-shortcut-clear="checklist"]'));
    expect(rowIds()).not.toContain('checklist');
    expect(options()).toContain('checklist');
    fireEvent.change(q('[data-shortcut-nobutton]'), { target: { value: 'checklist' } });
    expect(useShortcutRecord.getState()).toMatchObject({ stage: 'key', picked: 'checklist' });
    act(() => cancelShortcutRecord());
  });

  it('고정 단축키(#149 - 검색·인쇄·되돌리기)는 줄이 없고 맨 아래 고정 묶음에 · 예전에 바꿔 둔 키는 보지 않는다', () => {
    setShortcutOverrides({ search: { ctrl: true, alt: true, shift: false, key: 'K' } });
    openSettings('shortcuts');
    for (const id of ['search', 'print', 'undo']) {
      expect(rowIds()).not.toContain(id);
      expect(document.querySelector(`[data-shortcut-change="${id}"]`)).toBeNull();
    }
    const fixed = qa('[data-shortcut-fixed]').map((r) => r.dataset.shortcutFixed);
    expect(fixed).toEqual(['ESC', 'Ctrl + S', 'search', 'print', 'undo']);
    expect(q('[data-shortcut-fixed="search"] kbd')).toHaveTextContent('Ctrl + F');
    expect(q('[data-shortcut-fixed="print"] kbd')).toHaveTextContent('Ctrl + P');
    expect(q('[data-shortcut-fixed="undo"] kbd')).toHaveTextContent('Ctrl + Z');
  });

  it('키 바꾸기 = 띠의 키 단계로 곧바로 (환경설정 창은 그대로)', () => {
    const close = vi.fn();
    render(<SettingsWindow params={{ tab: 'shortcuts' }} close={close} raise={0} setParams={vi.fn()} />);
    fireEvent.click(q('[data-shortcut-change="scopeDay"]'));
    expect(useShortcutRecord.getState()).toMatchObject({ stage: 'key', picked: 'scopeDay', binding: null });
    expect(close).not.toHaveBeenCalled();
    act(() => cancelShortcutRecord());
  });

  it('⌨️ 단축키 설정 (P18-1) = 창을 닫고 눌러서 고르기 시작 (고치던 것이 없어 묻지 않는다)', () => {
    const close = vi.fn();
    const ask = vi.spyOn(window, 'confirm');
    render(<SettingsWindow params={{ tab: 'shortcuts' }} close={close} raise={0} setParams={vi.fn()} />);
    fireEvent.click(q('[data-shortcut-record-start]'));
    expect(close).toHaveBeenCalled();
    expect(useShortcutRecord.getState().stage).toBe('pick');
    expect(ask).not.toHaveBeenCalled();
    ask.mockRestore();
    act(() => cancelShortcutRecord());
  });

  it('기본값으로 = 묻고 바로 (창 안 탭 키도 빠진다) + 되돌리기', () => {
    setShortcutOverrides({ help: { ctrl: true, alt: true, shift: false, key: 'H' } });
    setTabShortcuts({ 'backup:tidy': { ctrl: false, alt: true, shift: false, key: 'I' } });
    openSettings('shortcuts');
    const ask = vi.spyOn(window, 'confirm').mockReturnValueOnce(false);
    fireEvent.click(q('[data-shortcut-reset]'));
    expect(useShortcutOverrides.getState().overrides).toHaveProperty('help');
    ask.mockReturnValueOnce(true);
    fireEvent.click(q('[data-shortcut-reset]'));
    expect(useShortcutOverrides.getState()).toMatchObject({ overrides: {}, tabs: {} });
    expect(rowIds()).not.toContain('help');
    act(() => fireEvent.click(q('[data-toast-action="되돌리기"]')));
    expect(useShortcutOverrides.getState().tabs).toHaveProperty('backup:tidy');
    ask.mockRestore();
  });

  it("기본값으로 = 초기화 값 (내 '초기화 설정'이 있으면 그 키 - P33-2)", () => {
    const J = { ctrl: true, alt: true, shift: false, key: 'J' };
    const R = { ctrl: false, alt: true, shift: false, key: 'R' };
    act(() =>
      useResetTargets.setState({
        values: {
          device: { shortcutOverrides: { scopeMemo: J }, tabShortcuts: {}, customShortcuts: { 'opt.contrast': R }, pressTargets: {} },
          common: {},
          local: readSettings(LOCAL_PREFS, {}),
          deviceFrom: 'mine',
          commonFrom: 'mine',
        },
      }),
    );
    setShortcutOverrides({ help: { ctrl: true, alt: true, shift: false, key: 'H' } });
    openSettings('shortcuts');
    const ask = vi.spyOn(window, 'confirm').mockReturnValueOnce(true);
    fireEvent.click(q('[data-shortcut-reset]'));
    expect(ask.mock.calls[0][0]).toContain("내 '초기화 설정'");
    expect(useShortcutOverrides.getState()).toMatchObject({ overrides: { scopeMemo: J }, custom: { 'opt.contrast': R } });
    expect(keyText('scopeMemo')).toBe('Ctrl + Alt + J');
    expect(q('[data-toast]').textContent).toContain('초기화 값으로 되돌렸습니다');
    ask.mockRestore();
    act(() => useResetTargets.setState({ values: null }));
    setCustomShortcuts({});
  });

  it('눌러서 정한 뒤 열면(focus) 그 줄을 짚는다', () => {
    setShortcutOverrides({ timetable: { ctrl: true, alt: true, shift: false, key: 'T' } });
    render(<SettingsWindow params={{ tab: 'shortcuts', focus: 'timetable' }} close={vi.fn()} raise={0} setParams={vi.fn()} />);
    expect(q('[data-shortcut-row="timetable"]')).toHaveAttribute('data-shortcut-row-focus');
    expect(q('[data-shortcut-row="timetable"]')).toHaveClass('search-focus');
    expect(q('[data-shortcut-row="scopeDay"]')).not.toHaveAttribute('data-shortcut-row-focus');
  });

  it("내가 만든 단축키(창 안 탭 - P18-2)는 기능 뒤 한 묶음 · 해제하면 빠진다", () => {
    setTabShortcuts({ 'settings:notify': { ctrl: true, alt: true, shift: false, key: 'N' } });
    render(<SettingsWindow params={{ tab: 'shortcuts', focus: 'settings:notify' }} close={vi.fn()} raise={0} setParams={vi.fn()} />);
    const groups = qa('[data-shortcut-group]').map((g) => g.dataset.shortcutGroup);
    expect(groups.at(-1)).toBe('창 안 탭');
    expect(qa('[data-shortcut-group="창 안 탭"] [data-shortcut-row]').map((r) => r.dataset.shortcutRow)).toEqual(['settings:notify']);
    expect(q('[data-shortcut-row="settings:notify"]')).toHaveTextContent('환경설정 → 알림');
    expect(keyText('settings:notify')).toBe('Ctrl + Alt + N');
    expect(q('[data-shortcut-row="settings:notify"]')).toHaveAttribute('data-shortcut-row-focus');
    fireEvent.click(q('[data-shortcut-clear="settings:notify"]'));
    expect(useShortcutOverrides.getState().tabs).toEqual({});
    expect(document.querySelector('[data-shortcut-group="창 안 탭"]')).toBeNull();
  });

  it('환경설정 값 단추에 단축키 설정 표시 (P28-2) - 값마다 opt.<이름>.<값> · 켜기/끄기 줄 · 주말·일정·수업은 둘째 줄 단축키 · 키가 있으면 툴팁', () => {
    setCustomShortcuts({ 'opt.popupStyle.popup': { ctrl: false, alt: true, shift: false, key: 'P' } });
    openSettings('view');
    expect(q('[data-choice="popupStyle:popup"]')).toHaveAttribute('data-shortcut-target', 'opt.popupStyle.popup');
    expect(q('[data-choice="popupStyle:popup"]')).toHaveAttribute('title', '단축키: Alt + P');
    expect(q('[data-choice="popupStyle:side"]')).toHaveAttribute('data-shortcut-target', 'opt.popupStyle.side');
    expect(q('[data-choice="popupStyle:side"]')).not.toHaveAttribute('title');
    expect(q('[data-choice="theme:light"]')).toHaveAttribute('data-shortcut-target', 'opt.theme.light');
    expect(q('[data-choice="startupScope:week"]')).toHaveAttribute('data-shortcut-target', 'opt.startupScope.week');
    expect(q('[data-palette-pick="default"]')).toHaveAttribute('data-shortcut-target', 'opt.palette.default');
    expect(q('[data-decor-pick]')).toBeNull();
    expect(q('[data-settings-toggle="contrast"]').closest('label')).toHaveAttribute('data-shortcut-target', 'opt.contrast');
    expect(q('[data-settings-toggle="enableScrollNav"]').closest('label')).toHaveAttribute('data-shortcut-target', 'opt.enableScrollNav');
    expect(q('[data-settings-toggle="showWeekend"]').closest('label')).toHaveAttribute('data-shortcut-target', 'toggleWeekend');
  });

  it('눌러서 고르기 (P28-2): 값 단추·켜기/끄기 줄을 누르면 그것을 고른다(값도 평소처럼 바뀐다)', () => {
    openSettings('view');
    document.addEventListener('click', onRecordClick, true);
    try {
      startShortcutRecord();
      fireEvent.click(q('[data-choice="startupScope:week"]'));
      expect(useShortcutRecord.getState()).toMatchObject({ stage: 'pick', picked: 'opt.startupScope.week', miss: null });
      expect(useNav.getState().startupScope).toBe('week');
      // 글자 크기 − 단추(지금 화면 줄)는 단축키 '글자 작게'를 고른다 - 값도 평소처럼 바뀐다 (메모 요청 #145)
      fireEvent.click(q('[data-font-step="day:down"]'));
      expect(useShortcutRecord.getState()).toMatchObject({ stage: 'pick', picked: 'fontSmaller', miss: null });
      expect(useLayoutPrefs.getState().fontSizes).toEqual({ day: 95 });
      fireEvent.click(q('[data-settings-toggle="dim"]'));
      expect(useShortcutRecord.getState().picked).toBe('opt.dim');
      fireEvent.click(q('[data-settings-toggle="showClass"]'));
      expect(useShortcutRecord.getState().picked).toBe('toggleClass');
    } finally {
      document.removeEventListener('click', onRecordClick, true);
      cancelShortcutRecord();
    }
  });

  it('고르는 동안 창은 팝업창이 아니라 이 창 안에 (P28-2 - 팝업창 안을 누른 것은 띠가 못 본다), 끝나면 팝업창', () => {
    useWindows.setState({ windows: [] });
    if (!getWindowDef('p28probe')) registerWindow({ id: 'p28probe', title: '시험', icon: '🧪', kind: 'side', dev: true, load: () => import('../dev/TestWindow') });
    // 팝업창은 방금 누른 때만 연다(navigator.userActivation) - 누른 것으로
    const had = Object.getOwnPropertyDescriptor(navigator, 'userActivation');
    Object.defineProperty(navigator, 'userActivation', { value: { isActive: true }, configurable: true });
    // 막힌 것으로(null) - 안내 뒤 이 창 안에 뜬다. 여기서는 열어 보려 했는지만 본다
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    try {
      setPopupStyle('popup');
      startShortcutRecord();
      openWindow('p28probe');
      expect(open).not.toHaveBeenCalled();
      expect(useWindows.getState().windows.map((w) => w.id)).toEqual(['p28probe']);
      cancelShortcutRecord();
      openWindow('p28probe', { again: 1 });
      expect(open).toHaveBeenCalledTimes(1);
    } finally {
      open.mockRestore();
      if (had) Object.defineProperty(navigator, 'userActivation', had);
      else delete (navigator as { userActivation?: unknown }).userActivation;
      useWindows.setState({ windows: [] });
    }
  });

  it('내가 만든 단축키(환경설정 값 - P28-2)는 창 안 탭 뒤 한 묶음 · 이름 = 제목 → 값 · 해제하면 빠진다', () => {
    setCustomShortcuts({ 'opt.popupStyle.popup': { ctrl: false, alt: true, shift: false, key: 'P' }, 'opt.contrast': { ctrl: false, alt: true, shift: false, key: 'H' } });
    openSettings('shortcuts');
    expect(qa('[data-shortcut-group]').map((g) => g.dataset.shortcutGroup).at(-1)).toBe('환경설정 값');
    expect(q('[data-shortcut-group="환경설정 값"] h3')).toHaveTextContent('내가 만든 단축키 (환경설정 값)');
    expect(q('[data-shortcut-row="opt.popupStyle.popup"]')).toHaveTextContent('창 위치 → 팝업창');
    expect(q('[data-shortcut-row="opt.contrast"]')).toHaveTextContent('고대비 켜기 / 끄기');
    expect(keyText('opt.popupStyle.popup')).toBe('Alt + P');
    fireEvent.click(q('[data-shortcut-clear="opt.popupStyle.popup"]'));
    expect(useShortcutOverrides.getState().custom).toEqual({ 'opt.contrast': { ctrl: false, alt: true, shift: false, key: 'H' } });
    fireEvent.click(q('[data-shortcut-clear="opt.contrast"]'));
    expect(document.querySelector('[data-shortcut-group="환경설정 값"]')).toBeNull();
  });

  it('겹친 키(옛 자료)는 두 줄 모두 ⚠ · 키가 하나도 없으면 줄 없이 안내 + 고르기 칸에 단추 없는 기능', () => {
    // 하루 화면(1 - #149)과 같은 키를 주간 화면에 - 눌러서 정하면 생기지 않는다(겹친 쪽에서 뺀다)
    setShortcutOverrides({ scopeWeek: { ctrl: false, alt: false, shift: false, key: '1' } });
    const first = openSettings('shortcuts');
    expect(q('[data-shortcut-row="scopeDay"]')).toHaveAttribute('data-conflict');
    expect(q('[data-shortcut-row="scopeWeek"]')).toHaveAttribute('data-conflict');
    first.unmount();
    // 키를 모두 비우면 줄이 없고, 누를 단추가 없는 기능은 모두 고르기 칸에
    setShortcutOverrides(Object.fromEntries(SHORTCUT_ACTIONS.map((a) => [a.id, NONE])));
    openSettings('shortcuts');
    expect(rowIds()).toEqual([]);
    expect(q('[data-shortcut-empty]')).toBeInTheDocument();
    const options = qa('[data-shortcut-nobutton] option').map((o) => (o as HTMLOptionElement).value).filter(Boolean);
    expect(new Set(options)).toEqual(new Set(NO_BUTTON));
  });

  it('다른 기기에서 키가 바뀌면 따라간다', () => {
    openSettings('shortcuts');
    act(() => setShortcutOverrides({ help: { ctrl: true, alt: true, shift: false, key: 'Q' } }));
    expect(keyText('help')).toBe('Ctrl + Alt + Q');
  });

  it('창 밖 Ctrl 단축키는 그대로 돈다 (창이 열려 있어도)', () => {
    openSettings();
    handleAppKeyDown(new KeyboardEvent('keydown', { key: '3', code: 'Digit3' })); // 월간 3 (#149)
    expect(useNav.getState().scope).toBe('month');
  });
});

describe('바꾼 키 고르기', () => {
  it('기본값과 같은 것은 빼고 다른 것만', () => {
    const b = resolveBindings({ help: { ctrl: true, alt: false, shift: false, key: 'H' } });
    expect(overridesFromBindings(b)).toEqual({ help: { ctrl: true, alt: false, shift: false, key: 'H' } });
    expect(overridesFromBindings(resolveBindings())).toEqual({});
  });

  it('앱: 이 기기 사본 - 어디에 두나·몇 개, 다시 받기', async () => {
    useMirror.setState({
      persisted: 'memory',
      colls: { 'u_a/items': { status: 'live', docs: { a: { id: 'a' }, b: { id: 'b' } } }, 'u_a/labels': { status: 'live', docs: { l: { id: 'l' } } } },
    });
    openSettings('app');
    expect(q('[data-mirror-state]').dataset.mirrorState).toBe('memory');
    expect(q('[data-mirror-count]').dataset.mirrorCount).toBe('3');
    await act(async () => {
      fireEvent.click(q('[data-mirror-reset]'));
    });
    expect(resetMirror).toHaveBeenCalledTimes(1);
    useMirror.setState({ persisted: null, colls: {} });
  });

  it("앱: 초기화 (P33-2) - 💾 지금 값을 내 초기화 값으로 · ↩️ 묻고 그 값으로 + 되돌리기", async () => {
    useSession.setState({ loading: false, user: { uid: 'u1', email: 'teacher@example.com', displayName: '', photoURL: '' } });
    useLayoutPrefs.setState({ fontSizes: { day: 115 } });
    openSettings('app');
    // 맨 위 절 · 아직 저장한 값이 없다
    expect(qa('[data-settings-panel="app"] [data-settings-section]')[0].dataset.settingsSection).toBe('reset');
    expect(q('[data-reset-section]').dataset.resetSection).toBe('app');
    expect(q('[data-reset-saved-at]').textContent).toContain('앱 처음 값');
    await act(async () => {
      fireEvent.click(q('[data-reset-save]'));
    });
    expect(savedReset).toHaveLength(1);
    expect(savedReset[0]).toMatchObject({ uid: 'u1', data: { pc: { prefs: { fontSizes: { day: 115 } } } } });
    expect(q('[data-toast]').textContent).toContain('초기화 값으로 저장했습니다 (PC)');
    // 서버가 돌려주면 (흉내) 저장한 때가 보인다
    act(() => receiveMyReset(savedReset[0].data));
    expect(q('[data-reset-section]').dataset.resetSection).toBe('mine');
    expect(q('[data-reset-saved-at]').textContent).toMatch(/PC 초기화 값: \d{4}-\d{2}-\d{2} \d{2}:\d{2}에 저장/);

    useLayoutPrefs.setState({ fontSizes: { day: 80 } });
    const ask = vi.spyOn(window, 'confirm').mockReturnValueOnce(false);
    fireEvent.click(q('[data-reset-apply]'));
    expect(useLayoutPrefs.getState().fontSizes).toEqual({ day: 80 });
    ask.mockReturnValueOnce(true);
    fireEvent.click(q('[data-reset-apply]'));
    expect(ask.mock.calls[1][0]).toContain("내 '초기화 설정'");
    expect(useLayoutPrefs.getState().fontSizes).toEqual({ day: 115 });
    act(() => fireEvent.click([...qa('[data-toast-action="되돌리기"]')].at(-1)!));
    expect(useLayoutPrefs.getState().fontSizes).toEqual({ day: 80 });
    ask.mockRestore();
    act(() => useResetSnapshots.setState({ mine: null, admin: null, loaded: false }));
    savedReset.length = 0;
  });

  it("앱: 초기화 (P33-3 → P86) - 👑 처음 설정은 관리자에게 상태만 · 단추 없이 슈퍼 관리자 설정을 따른다 · 저장한 때·누가", async () => {
    // 관리자가 아니면 처음 설정 줄이 없다
    useSession.setState({ loading: false, user: { uid: 'u1', email: 'teacher@example.com', displayName: '', photoURL: '' } });
    const view = openSettings('app');
    expect(document.querySelector('[data-reset-admin]')).toBeNull();
    view.unmount();

    // 슈퍼 관리자: 단추 없이 '이 계정 설정을 따른다'는 한 줄 (저장은 app/superInitialFollow가 저절로)
    useSession.setState({ loading: false, user: { uid: 'u2', email: 'admin.schoolplanner@gmail.com', displayName: '', photoURL: '' } });
    openSettings('app');
    expect(q('[data-reset-admin-at]').textContent).toContain('처음 설정(새 사용자)이 없습니다');
    expect(q('[data-reset-admin-follow]').dataset.resetAdminFollow).toBe('self');
    expect(q('[data-reset-admin-follow]').textContent).toContain('몇 초 뒤 새 사용자 처음 설정도 같은 값');
    expect(document.querySelector('[data-reset-admin-save]')).toBeNull();
    expect(savedInitial).toHaveLength(0);

    // 서버가 새 처음 설정을 돌려주면 (흉내) 저장한 때 + 누가 기록을 다시 읽어 붙인다 · 내 '↩️ 초기화'도 처음 설정으로
    const at = Date.now();
    vi.mocked(loadInitialSettingsLog).mockResolvedValue({ pc: { by: 'admin.schoolplanner@gmail.com', at } });
    act(() => useResetSnapshots.setState({ admin: { common: {}, at, pc: { prefs: { fontSizes: { day: 90 } }, local: {}, at } } }));
    await waitFor(() =>
      expect(q('[data-reset-admin-at]').textContent).toMatch(/PC 처음 설정\(새 사용자\): \d{4}-\d{2}-\d{2} \d{2}:\d{2}에 저장 · admin\.schoolplanner@gmail\.com/),
    );
    expect(q('[data-reset-section]').dataset.resetSection).toBe('admin');
    // 내 초기화 값은 그대로 (따로 저장한다)
    expect(savedReset).toHaveLength(0);
    vi.mocked(loadInitialSettingsLog).mockResolvedValue({});
    act(() => useResetSnapshots.setState({ mine: null, admin: null, loaded: false }));
    savedInitial.length = 0;
  });
});
