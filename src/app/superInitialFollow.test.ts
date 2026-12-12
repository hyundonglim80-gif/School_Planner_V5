// 슈퍼 관리자 설정 따르기 (P86) - 서버 없이: 처음 설정 쓰기는 흉내로 받고, 받은 문서는 receiveInitialSettings로 넣는다.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from '@testing-library/react';

vi.mock('../data/firebase', () => ({ auth: {}, db: {}, googleProvider: {} }));
const savedInitial: Array<{ kind: string; data: { common: Record<string, unknown>; at: number; part: Record<string, unknown> }; by: string }> = [];
let failNext = false;
vi.mock('../data/settingsReset', () => ({
  RESET_DOC_ID: 'reset',
  saveMyReset: async () => {},
  watchMyReset: () => () => {},
  watchInitialSettings: () => () => {},
  loadInitialSettings: async () => null,
  saveInitialSettings: async (kind: string, data: { common: Record<string, unknown>; at: number; part: Record<string, unknown> }, by: string) => {
    if (failNext) {
      failNext = false;
      throw new Error('끊김');
    }
    savedInitial.push({ kind, data, by });
  },
}));

import { DEFAULT_PALETTE } from '../domain/palette';
import { useCommonLoaded, useCommonSettings, useDeviceLoaded } from './prefs';
import { receiveInitialSettings, useResetSnapshots } from './settingsReset';
import { differsFromInitial, FOLLOW_WAIT_MS, startSuperInitialFollow } from './superInitialFollow';
import { useLayoutPrefs } from './layoutPrefs';
import { useNav } from './nav';
import { useShortcutOverrides } from './keys';
import { useBoardPrefs } from './boardPrefs';

const SUPER = 'admin.schoolplanner@gmail.com';

/** 서버가 돌려준 것처럼 - 마지막으로 올린 것을 처음 설정으로 받는다 */
function echoLast() {
  const last = savedInitial.at(-1)!;
  act(() => receiveInitialSettings({ common: last.data.common, at: last.data.at, [last.kind]: last.data.part }));
}

let stop: (() => void) | null = null;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  savedInitial.length = 0;
  failNext = false;
  localStorage.clear();
  useLayoutPrefs.setState({ fontSizes: {}, popupStyle: 'side', sideAt: 'right', rightPanelWidth: null });
  useNav.setState({ showWeekend: true, showEvents: true, showClass: true, semesterFilter: 'all', semesterFilterAt: '', enableScrollNav: false, startupScope: 'last' });
  useShortcutOverrides.setState({ overrides: {}, tabs: {}, custom: {} });
  useCommonSettings.setState({ forwardDays: 14, palette: DEFAULT_PALETTE, teaching: null, newYearDone: 0 });
  useBoardPrefs.setState({ main: null, day: null, memo: null });
  useCommonLoaded.setState({ loaded: false });
  useDeviceLoaded.setState({ loaded: false });
  act(() => useResetSnapshots.setState({ mine: null, admin: null, loaded: false, adminLoaded: false }));
});

afterEach(() => {
  stop?.();
  stop = null;
  vi.useRealTimers();
});

/** 서버 값을 다 받았다 (내 설정 문서 둘 + 처음 설정) */
function serverReady(initial: unknown = null) {
  act(() => {
    useCommonLoaded.setState({ loaded: true });
    useDeviceLoaded.setState({ loaded: true });
    receiveInitialSettings(initial);
  });
}

async function wait(ms = FOLLOW_WAIT_MS) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

describe('슈퍼 관리자 설정 → 새 사용자 처음 설정 (P86)', () => {
  it('서버 값을 받기 전에는 올리지 않는다 · 받은 뒤 다르면 한 번 맞춘다', async () => {
    useLayoutPrefs.setState({ fontSizes: { day: 120 } });
    stop = startSuperInitialFollow(SUPER);
    await wait();
    expect(savedInitial).toHaveLength(0);
    serverReady(null);
    await wait();
    expect(savedInitial).toHaveLength(1);
    expect(savedInitial[0]).toMatchObject({ kind: 'pc', by: SUPER, data: { part: { prefs: { fontSizes: { day: 120 } } } } });
  });

  it('같으면 쓰지 않는다 - 앱을 열 때마다 쓰지 않는다 (서버가 돌려준 모양 그대로 견준다)', async () => {
    useLayoutPrefs.setState({ fontSizes: { day: 120 } });
    useCommonSettings.setState({ forwardDays: 30 });
    stop = startSuperInitialFollow(SUPER);
    serverReady(null);
    await wait();
    expect(savedInitial).toHaveLength(1);
    echoLast();
    expect(differsFromInitial()).toBe(false);
    stop();
    // 다시 열기 (같은 값)
    stop = startSuperInitialFollow(SUPER);
    await wait();
    expect(savedInitial).toHaveLength(1);
  });

  it('바꾸면 조용해진 뒤 한 번 - 여러 번 바꿔도 마지막 값 하나 · 기본으로 되돌린 칸은 처음 설정에서도 빠진다', async () => {
    stop = startSuperInitialFollow(SUPER);
    serverReady({ common: {}, at: 1, pc: { prefs: { fontSizes: { day: 120 } }, local: {}, at: 1 } });
    await wait();
    expect(savedInitial).toHaveLength(1); // 지금(기본) ≠ 처음 설정(120) → 맞춘다
    expect(savedInitial[0].data.part).toMatchObject({ prefs: {} });
    expect(savedInitial[0].data.part.prefs).not.toHaveProperty('fontSizes');
    echoLast();

    act(() => useLayoutPrefs.setState({ fontSizes: { day: 105 } }));
    await wait(1000);
    act(() => useLayoutPrefs.setState({ fontSizes: { day: 110 } }));
    await wait(1000);
    act(() => useBoardPrefs.setState({ main: 40 }));
    expect(savedInitial).toHaveLength(1);
    await wait();
    expect(savedInitial).toHaveLength(2);
    expect(savedInitial[1].data.part).toMatchObject({ prefs: { fontSizes: { day: 110 } }, local: { boardMain: 40 } });
  });

  it('계정 몫(이월 기간 같은 공통 설정)도 따른다', async () => {
    stop = startSuperInitialFollow(SUPER);
    serverReady(null);
    await wait();
    // 처음 설정이 아직 없으면 (모두 기본이라도) 한 번 적어 둔다 - 관리자 탭에 '언제 · 누가'가 보이게
    expect(savedInitial).toHaveLength(1);
    expect(savedInitial[0].data).toMatchObject({ common: {}, part: { prefs: {}, local: {} } });
    echoLast();
    act(() => useCommonSettings.setState({ forwardDays: 30 }));
    await wait();
    expect(savedInitial).toHaveLength(2);
    expect(savedInitial[1].data.common).toEqual({ forwardDays: 30 });
  });

  it('못 올리면 다시 이어질 때(online) 다시 해 본다 · 끊은 뒤에는 쓰지 않는다', async () => {
    stop = startSuperInitialFollow(SUPER);
    serverReady(null);
    failNext = true;
    act(() => useLayoutPrefs.setState({ fontSizes: { day: 130 } }));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await wait();
    expect(savedInitial).toHaveLength(0);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
    act(() => window.dispatchEvent(new Event('online')));
    await wait();
    expect(savedInitial).toHaveLength(1);
    echoLast();

    stop();
    stop = null;
    act(() => useLayoutPrefs.setState({ fontSizes: { day: 90 } }));
    await wait();
    expect(savedInitial).toHaveLength(1);
  });
});
