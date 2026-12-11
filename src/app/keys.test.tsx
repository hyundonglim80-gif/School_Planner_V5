import { describe, it, expect, beforeEach, vi } from 'vitest';
import { formatActionBinding, SHORTCUT_ACTIONS } from '../domain/shortcuts';
import { handleAppKeyDown, runShortcut, setShortcutAction, setShortcutOverrides, setTabShortcuts } from './keys';
import { useNav } from './nav';
import { trackPointerPress } from '../ui/pointerPress';
import { todayStr } from '../domain/dateUtils';
import { registerWindow, resetWindowsForTest, useWindows } from './windows';

const press = (init: KeyboardEventInit, target: EventTarget = document.body) => {
  const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
  Object.defineProperty(e, 'target', { value: target });
  handleAppKeyDown(e);
  return e;
};

beforeEach(() => {
  resetWindowsForTest();
  setShortcutOverrides({});
  setTabShortcuts({});
  useNav.setState({ scope: 'day', date: '2026-10-08', showWeekend: true, showEvents: true, showClass: true });
});

describe('단축키 (기본값 - 11-11 메모 요청 #149 사용자 업무 계정 키, 전에는 V4 Shift+1~7)', () => {
  it('2 → 주간, Shift+← / → → 이전·다음 화면', () => {
    press({ key: '2', code: 'Digit2' });
    expect(useNav.getState().scope).toBe('week');
    press({ key: 'ArrowRight', code: 'ArrowRight', shiftKey: true });
    expect(useNav.getState().scope).toBe('month');
    press({ key: 'ArrowLeft', code: 'ArrowLeft', shiftKey: true });
    expect(useNav.getState().scope).toBe('week');
    // 숫자 키패드도 같은 숫자
    press({ key: '5', code: 'Numpad5' });
    expect(useNav.getState().scope).toBe('memo');
  });

  it('Space → 한눈에 (P24-3 처음엔 Shift+7), 그 다음 화면은 하루 · Shift+1은 이제 아무것도 아니다', () => {
    const e = press({ key: ' ', code: 'Space' });
    expect(useNav.getState().scope).toBe('board');
    expect(e.defaultPrevented).toBe(true);
    press({ key: 'ArrowRight', code: 'ArrowRight', shiftKey: true });
    expect(useNav.getState().scope).toBe('day');
    press({ key: 'ArrowLeft', code: 'ArrowLeft', shiftKey: true });
    expect(useNav.getState().scope).toBe('board');
    press({ key: '!', code: 'Digit1', shiftKey: true });
    expect(useNav.getState().scope).toBe('board');
    press({ key: '1', code: 'Digit1' });
    expect(useNav.getState().scope).toBe('day');
  });

  it('단추·누르는 카드·체크 상자에 초점이 있으면 Space·Enter는 그것을 누르기 - 한눈에로 가지 않는다 (#149)', () => {
    const card = document.createElement('div');
    card.setAttribute('role', 'button');
    for (const target of [document.createElement('button'), card, Object.assign(document.createElement('input'), { type: 'checkbox' })]) {
      const e = press({ key: ' ', code: 'Space' }, target);
      expect(useNav.getState().scope).toBe('day');
      expect(e.defaultPrevented).toBe(false);
    }
    // 숫자 키는 단추 위에서도 화면 이동 (누르기 키가 아니다)
    press({ key: '2', code: 'Digit2' }, document.createElement('button'));
    expect(useNav.getState().scope).toBe('week');
    // 수식키가 붙은 Space(오늘로 Ctrl+Space)는 단추 위에서도
    useNav.setState({ date: '2026-10-01' });
    press({ key: ' ', code: 'Space', ctrlKey: true }, document.createElement('button'));
    expect(useNav.getState().date).not.toBe('2026-10-01');
  });

  it('#217 마우스로 누른 단추에 남은 초점 위의 Space는 단축키 - Tab으로 온 초점은 전처럼 누르기', () => {
    const stop = trackPointerPress();
    // 선생님 키: 0 = 한눈에, Space = 오늘로
    setShortcutOverrides({ scopeBoard: { ctrl: false, alt: false, shift: false, key: '0' }, dateToday: { ctrl: false, alt: false, shift: false, key: 'Space' } });
    const monthTab = document.createElement('button');
    const other = document.createElement('button');
    document.body.append(monthTab, other);
    try {
      // 월간 탭을 마우스로 누른다 - 초점이 탭에 남는다
      monthTab.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      monthTab.focus();
      useNav.setState({ scope: 'month' });
      press({ key: '1', code: 'Digit1' }, monthTab);
      expect(useNav.getState().scope).toBe('day');
      // Space = 오늘로 (전에는 초점이 남은 월간 탭을 다시 눌러 월간으로 돌아갔다)
      const e = press({ key: ' ', code: 'Space' }, monthTab);
      expect(useNav.getState().date).toBe(todayStr());
      expect(useNav.getState().scope).toBe('day');
      expect(e.defaultPrevented).toBe(true);
      // Tab으로 다른 곳에 갔다가 돌아온 초점은 키보드 초점 - Space는 그 단추 누르기
      other.focus();
      monthTab.focus();
      useNav.setState({ date: '2026-10-01' });
      const e2 = press({ key: ' ', code: 'Space' }, monthTab);
      expect(useNav.getState().date).toBe('2026-10-01');
      expect(e2.defaultPrevented).toBe(false);
    } finally {
      stop();
      monthTab.remove();
      other.remove();
    }
  });

  it('Ctrl+→ 다음 날짜, Shift+↑/↓ 주말 토글', () => {
    const e = press({ key: 'ArrowRight', code: 'ArrowRight', ctrlKey: true });
    expect(useNav.getState().date).toBe('2026-10-09');
    expect(e.defaultPrevented).toBe(true);
    press({ key: 'ArrowDown', code: 'ArrowDown', shiftKey: true });
    expect(useNav.getState().showWeekend).toBe(false);
  });

  it('글을 칠 때는 Ctrl·Alt 없는 단축키를 듣지 않는다 (2는 글자 2 · Space는 띄어쓰기)', () => {
    const ta = document.createElement('textarea');
    expect(press({ key: ' ', code: 'Space' }, ta).defaultPrevented).toBe(false);
    const e = press({ key: '2', code: 'Digit2' }, ta);
    expect(useNav.getState().scope).toBe('day');
    expect(e.defaultPrevented).toBe(false);
  });

  it('P34: Backspace·Tab·F5도 단축키 - 글 칸 안에서는 Backspace(Ctrl과 함께여도)·Tab은 글 고치기, F5는 단축키', () => {
    setShortcutOverrides({
      scopeYear: { ctrl: false, alt: false, shift: false, key: 'Backspace' },
      scopeMemo: { ctrl: true, alt: false, shift: false, key: 'Backspace' },
      scopeWeek: { ctrl: false, alt: false, shift: false, key: 'Tab' },
      scopeMonth: { ctrl: false, alt: false, shift: false, key: 'F5' },
    });
    const ta = document.createElement('textarea');
    for (const init of [{ key: 'Backspace', code: 'Backspace' }, { key: 'Backspace', code: 'Backspace', ctrlKey: true }, { key: 'Tab', code: 'Tab' }]) {
      expect(press(init, ta).defaultPrevented, JSON.stringify(init)).toBe(false);
      expect(useNav.getState().scope).toBe('day');
    }
    // F5는 글자를 치지 않는다 - 글 칸 안에서도 단축키(브라우저 새로고침을 막는다)
    expect(press({ key: 'F5', code: 'F5' }, ta).defaultPrevented).toBe(true);
    expect(useNav.getState().scope).toBe('month');
    // 글 칸 밖에서는 모두 단축키
    expect(press({ key: 'Backspace', code: 'Backspace' }).defaultPrevented).toBe(true);
    expect(useNav.getState().scope).toBe('year');
    press({ key: 'Tab', code: 'Tab' });
    expect(useNav.getState().scope).toBe('week');
    press({ key: 'Backspace', code: 'Backspace', ctrlKey: true });
    expect(useNav.getState().scope).toBe('memo');
  });

  it('되돌리기(Ctrl+Z)는 글 칸 안에서는 글 되돌리기에 맡긴다', () => {
    const run = vi.fn();
    const off = setShortcutAction('undo', run);
    const e = press({ key: 'z', code: 'KeyZ', ctrlKey: true }, document.createElement('textarea'));
    expect(e.defaultPrevented).toBe(false);
    expect(run).not.toHaveBeenCalled();
    press({ key: 'z', code: 'KeyZ', ctrlKey: true });
    expect(run).toHaveBeenCalledTimes(1);
    off();
  });

  it('바꾼 키를 따른다', () => {
    setShortcutOverrides({ scopeYear: { ctrl: false, alt: true, shift: false, key: 'Y' } });
    press({ key: 'y', code: 'KeyY', altKey: true });
    expect(useNav.getState().scope).toBe('year');
    // 기본 키(4 - #149)는 더 이상 년간이 아니다
    useNav.setState({ scope: 'day' });
    press({ key: '4', code: 'Digit4' });
    expect(useNav.getState().scope).toBe('day');
  });

  it('창 단축키는 창 목록의 같은 id 창을 연다', () => {
    registerWindow({ id: 'trash', title: '휴지통', icon: '🗑️', kind: 'side', load: () => import('../features/dev/TestWindow') });
    setShortcutOverrides({ trash: { ctrl: true, alt: true, shift: false, key: 'T' } });
    press({ key: 't', code: 'KeyT', ctrlKey: true, altKey: true });
    expect(useWindows.getState().windows.map((w) => w.id)).toEqual(['trash']);
  });

  it('아직 없는 기능은 브라우저 기본 동작을 막지 않는다 (Ctrl+F = 브라우저 찾기 - 검색은 P5-4)', () => {
    const e = press({ key: 'f', code: 'KeyF', ctrlKey: true });
    expect(e.defaultPrevented).toBe(false);
    expect(runShortcut('search')).toBe(false);
  });

  it('Ctrl+S는 늘 브라우저 저장을 막는다 (저장은 칸·창이 받는다)', () => {
    expect(press({ key: 's', code: 'KeyS', ctrlKey: true }).defaultPrevented).toBe(true);
  });

  it('ESC는 줄 전체를 닫는다', () => {
    useWindows.setState({ windows: [{ key: 1, id: 'x', params: null, openedAt: 1, raisedAt: 1 }] });
    press({ key: 'Escape' });
    expect(useWindows.getState().windows).toEqual([]);
  });
});

// 단축키는 세 곳이 어긋나기 쉬웠다 - 키 처리 / 단추 툴팁 / 사용 설명서 (V4 viewToggles.test). 지금은 domain/shortcuts 한 곳을 같이 본다.
describe('단축키는 한 곳에서만 정한다', () => {
  const sources = import.meta.glob(['./*.tsx', './*.ts', '../ui/*.tsx', '../features/**/*.tsx'], {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>;
  const files = Object.entries(sources).filter(([p]) => !p.includes('.test.'));

  it('키 조합을 손으로 판정하지 않는다 (e.key === "ArrowUp" 같은 것)', () => {
    const bad = files.filter(([, src]) => /e\.key === 'Arrow(Up|Down|Left|Right)'|e\.code === 'Digit[0-9]'/.test(src)).map(([p]) => p);
    expect(bad).toEqual([]);
  });

  // 날짜 ◀▶ 툴팁('Ctrl + ←')과 환경설정 안내('Shift + ↑/↓')가 글로 박혀 있어서, 단축키를 바꾸면 안내만 옛 키를 가리켰다(V4).
  it('화면 글에 기본 단축키를 적어 두지 않는다 (툴팁은 useShortcutTitle로)', () => {
    // 수식키 없는 기본 키(1 · + · Space … - #149)는 아무 글에나 든 글자라 찾을 수 없다 - 수식키가 붙은 것만 본다
    const defaults = SHORTCUT_ACTIONS.filter((a) => a.def.key && (a.def.ctrl || a.def.alt || a.def.shift)).flatMap((a) => {
      const text = formatActionBinding(a, a.def);
      return text.includes(' / ') ? [text, text.replace(' / ', '/'), text.replace(' / ↓', '')] : [text];
    });
    const bad = files.flatMap(([p, src]) => defaults.filter((t) => src.includes(t)).map((t) => `${p}: ${t}`));
    expect(bad).toEqual([]);
  });

  it('둘째 줄 토글 둘(일정·수업)은 단축키 설정을 따른다 - 주말 단추는 없다 (P82)', () => {
    const row = files.find(([p]) => p.endsWith('/SecondRow.tsx'))![1];
    for (const id of ['toggleEvents', 'toggleClass', 'datePrev', 'dateNext', 'dateToday']) expect(row).toContain(`'${id}'`);
    expect(row).not.toContain(`'showWeekend'`);
  });
});

describe('창 안 탭 키 (P18-2)', () => {
  const settings = () => registerWindow({ id: 'settings', title: '환경설정', icon: '⚙️', kind: 'side', load: () => import('../features/dev/TestWindow') });

  it('키를 누르면 그 창을 그 탭으로 연다', () => {
    settings();
    setTabShortcuts({ 'settings:notify': { ctrl: true, alt: true, shift: false, key: 'N' } });
    const e = press({ key: 'n', code: 'KeyN', ctrlKey: true, altKey: true });
    expect(e.defaultPrevented).toBe(true);
    expect(useWindows.getState().windows.map((w) => [w.id, w.params])).toEqual([['settings', { tab: 'notify' }]]);
  });

  it('Ctrl·Alt 없는 탭 키는 글 칸 안에서 듣지 않는다', () => {
    settings();
    setTabShortcuts({ 'settings:notify': { ctrl: false, alt: false, shift: true, key: 'N' } });
    press({ key: 'N', code: 'KeyN', shiftKey: true }, document.createElement('input'));
    expect(useWindows.getState().windows).toEqual([]);
    press({ key: 'N', code: 'KeyN', shiftKey: true });
    expect(useWindows.getState().windows).toHaveLength(1);
  });

  it('새 창으로 옮긴 창(only)에서는 탭 키를 듣지 않는다', () => {
    settings();
    setTabShortcuts({ 'settings:notify': { ctrl: true, alt: true, shift: false, key: 'N' } });
    const e = new KeyboardEvent('keydown', { key: 'n', code: 'KeyN', ctrlKey: true, altKey: true, cancelable: true });
    handleAppKeyDown(e, new Set(['closePanel']));
    expect(useWindows.getState().windows).toEqual([]);
  });

  it('등록하지 않은 창의 탭이면 브라우저 기본 동작을 막지 않는다', () => {
    setTabShortcuts({ 'settings:notify': { ctrl: true, alt: true, shift: false, key: 'N' } });
    const e = press({ key: 'n', code: 'KeyN', ctrlKey: true, altKey: true });
    expect(e.defaultPrevented).toBe(false);
  });
});
