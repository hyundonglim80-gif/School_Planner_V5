import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// 비우기(사본·쓰던 글…)와 다시 열기는 흉내 - 셈과 표시 적기만 본다
const wipeDeviceStores = vi.fn(async () => {});
vi.mock('./deviceWipe', () => ({ wipeDeviceStores }));
vi.mock('../app/toast', () => ({ showToastAfterReload: vi.fn() }));
const reload = vi.fn();

describe('wipeDecision - 다른 기기에서 한 전체 초기화를 보고 할 일', () => {
  it('표시가 없으면 - 처음 본 것만 적어 둔다', async () => {
    const { wipeDecision } = await import('./deviceReset');
    expect(wipeDecision({ mark: null, seen: null, usedBefore: true })).toBe('record');
    expect(wipeDecision({ mark: null, seen: '', usedBefore: true })).toBe('none');
    expect(wipeDecision({ mark: null, seen: 'old', usedBefore: true })).toBe('none');
  });

  it('본 표시와 같으면 그대로 (초기화한 기기 자신)', async () => {
    const { wipeDecision } = await import('./deviceReset');
    expect(wipeDecision({ mark: 'w1', seen: 'w1', usedBefore: true })).toBe('none');
  });

  it('새 표시 - 이 기기가 앞서 본 것이 있으면 비운다', async () => {
    const { wipeDecision } = await import('./deviceReset');
    expect(wipeDecision({ mark: 'w2', seen: 'w1', usedBefore: true })).toBe('wipe');
    expect(wipeDecision({ mark: 'w1', seen: '', usedBefore: false })).toBe('wipe');
  });

  it('본 적이 없는 기기 - 이 계정을 쓴 적이 있으면 비우고(옛 판을 쓰던 기기), 처음 들어온 기기면 적어만 둔다', async () => {
    const { wipeDecision } = await import('./deviceReset');
    expect(wipeDecision({ mark: 'w1', seen: null, usedBefore: true })).toBe('wipe');
    expect(wipeDecision({ mark: 'w1', seen: null, usedBefore: false })).toBe('record');
  });
});

describe('noteWipeMark (첫 화면) → applyWipeMark (나눠 받음)', () => {
  beforeEach(() => {
    localStorage.clear();
    wipeDeviceStores.mockClear();
    reload.mockClear();
  });
  /** 모듈을 새로 받는다(앱을 연 때 설정 주인을 다시 읽게) - 다시 열기는 흉내로 바꿔 끼운다(wipeMark가 나눠 받는 deviceReset도 같은 것) */
  async function fresh() {
    vi.resetModules();
    (await import('./deviceReset')).pageReload.run = reload;
    return import('./wipeMark');
  }
  afterEach(() => {
    localStorage.clear();
  });

  it('처음 들어온 기기는 표시를 적어만 두고, 다음 표시에 비우고 다시 연다', async () => {
    const { noteWipeMark } = await fresh();
    noteWipeMark('u1', 'w1');
    await vi.waitFor(() => expect(localStorage.getItem('sp5-wipe-seen-u1')).toBe('w1'));
    expect(wipeDeviceStores).not.toHaveBeenCalled();
    await new Promise((r) => setTimeout(r, 10));
    noteWipeMark('u1', 'w1');
    noteWipeMark('u1', 'w2');
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(wipeDeviceStores).toHaveBeenCalledWith('u1', 'reset');
    expect(localStorage.getItem('sp5-wipe-seen-u1')).toBe('w2');
  });

  it('이 계정을 쓰던 기기(앱을 열 때 설정 주인)가 처음 보는 표시면 비운다 - 한 번만, 이 기기 칸 설정도', async () => {
    localStorage.setItem('sp5-settings-owner', 'u1');
    localStorage.setItem('sp5-common', '{}');
    const { noteWipeMark } = await fresh();
    noteWipeMark('u1', 'w1');
    noteWipeMark('u1', 'w1');
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(wipeDeviceStores).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('sp5-common')).toBeNull();
    expect(localStorage.getItem('sp5-settings-owner')).toBe('u1');
    expect(localStorage.getItem('sp5-wipe-seen-u1')).toBe('w1');
  });

  it('표시 없음을 본 기기는 다음에 온 표시에 비운다', async () => {
    const { noteWipeMark } = await fresh();
    noteWipeMark('u1', undefined);
    await vi.waitFor(() => expect(localStorage.getItem('sp5-wipe-seen-u1')).toBe(''));
    await new Promise((r) => setTimeout(r, 10));
    noteWipeMark('u1', 'w1');
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  });

  it('초기화한 기기는 제 표시를 먼저 적어 두어 다시 비우지 않는다', async () => {
    const { noteWipeMark } = await fresh();
    const { rememberWipeSeen } = await import('./deviceReset');
    rememberWipeSeen('u1', 'mine');
    noteWipeMark('u1', 'mine');
    await new Promise((r) => setTimeout(r, 20));
    expect(wipeDeviceStores).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('같은 기기의 다른 탭', () => {
  it('같은 앱의 다른 탭이 비웠다고 알리면 다시 연다 - 다른 앱(SPL5)의 알림은 듣지 않는다', async () => {
    const { listenWiped, WIPE_CHANNEL } = await import('./wipeMark');
    const onReload = vi.fn();
    const stop = listenWiped(onReload);
    const ch = new BroadcastChannel(WIPE_CHANNEL);
    ch.postMessage({ app: 'lite' });
    ch.postMessage({ app: 'sp5' });
    await vi.waitFor(() => expect(onReload).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 50));
    expect(onReload).toHaveBeenCalledTimes(1);
    ch.close();
    stop();
  });

  it('비운 탭이 알린다 (announceWiped → listenWiped)', async () => {
    const { listenWiped } = await import('./wipeMark');
    const { announceWiped } = await import('./deviceReset');
    const onReload = vi.fn();
    const stop = listenWiped(onReload);
    announceWiped();
    await vi.waitFor(() => expect(onReload).toHaveBeenCalledTimes(1));
    stop();
  });
});
