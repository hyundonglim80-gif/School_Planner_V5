import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const wipeThisDeviceAndReload = vi.fn(async () => {});
vi.mock('./deviceWipe', () => ({ wipeThisDeviceAndReload }));

describe('wipeDecision - 다른 기기에서 한 전체 초기화를 보고 할 일', () => {
  it('표시가 없으면 - 처음 본 것만 적어 둔다', async () => {
    const { wipeDecision } = await import('./wipeMark');
    expect(wipeDecision({ mark: null, seen: null, usedBefore: true })).toBe('record');
    expect(wipeDecision({ mark: null, seen: '', usedBefore: true })).toBe('none');
    expect(wipeDecision({ mark: null, seen: 'old', usedBefore: true })).toBe('none');
  });

  it('본 표시와 같으면 그대로 (초기화한 기기 자신)', async () => {
    const { wipeDecision } = await import('./wipeMark');
    expect(wipeDecision({ mark: 'w1', seen: 'w1', usedBefore: true })).toBe('none');
  });

  it('새 표시 - 이 기기가 앞서 본 것이 있으면 비운다', async () => {
    const { wipeDecision } = await import('./wipeMark');
    expect(wipeDecision({ mark: 'w2', seen: 'w1', usedBefore: true })).toBe('wipe');
    expect(wipeDecision({ mark: 'w1', seen: '', usedBefore: false })).toBe('wipe');
  });

  it('본 적이 없는 기기 - 이 계정을 쓴 적이 있으면 비우고(옛 판을 쓰던 기기), 처음 들어온 기기면 적어만 둔다', async () => {
    const { wipeDecision } = await import('./wipeMark');
    expect(wipeDecision({ mark: 'w1', seen: null, usedBefore: true })).toBe('wipe');
    expect(wipeDecision({ mark: 'w1', seen: null, usedBefore: false })).toBe('record');
  });
});

describe('noteWipeMark', () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
    wipeThisDeviceAndReload.mockClear();
  });
  afterEach(() => localStorage.clear());

  it('처음 들어온 기기는 표시를 적어만 두고, 다음 표시에 비운다', async () => {
    const { noteWipeMark } = await import('./wipeMark');
    noteWipeMark('u1', 'w1');
    expect(localStorage.getItem('sp5-wipe-seen-u1')).toBe('w1');
    expect(wipeThisDeviceAndReload).not.toHaveBeenCalled();
    noteWipeMark('u1', 'w1');
    expect(wipeThisDeviceAndReload).not.toHaveBeenCalled();
    noteWipeMark('u1', 'w2');
    await vi.waitFor(() => expect(wipeThisDeviceAndReload).toHaveBeenCalledTimes(1));
    expect(localStorage.getItem('sp5-wipe-seen-u1')).toBe('w2');
  });

  it('이 계정을 쓰던 기기(앱을 열 때 설정 주인)가 처음 보는 표시면 비운다 - 한 번만', async () => {
    localStorage.setItem('sp5-settings-owner', 'u1');
    const { noteWipeMark } = await import('./wipeMark');
    noteWipeMark('u1', 'w1');
    noteWipeMark('u1', 'w1');
    await vi.waitFor(() => expect(wipeThisDeviceAndReload).toHaveBeenCalledTimes(1));
    expect(wipeThisDeviceAndReload).toHaveBeenCalledWith('u1', expect.stringContaining('다른 기기에서 전체 초기화'));
  });

  it('표시 없음을 본 기기는 다음에 온 표시에 비운다', async () => {
    const { noteWipeMark } = await import('./wipeMark');
    noteWipeMark('u1', undefined);
    expect(localStorage.getItem('sp5-wipe-seen-u1')).toBe('');
    noteWipeMark('u1', 'w1');
    await vi.waitFor(() => expect(wipeThisDeviceAndReload).toHaveBeenCalledTimes(1));
  });

  it('초기화한 기기는 제 표시를 먼저 적어 두어 다시 비우지 않는다', async () => {
    const { noteWipeMark, rememberWipeSeen } = await import('./wipeMark');
    noteWipeMark('u1', null);
    rememberWipeSeen('u1', 'mine');
    noteWipeMark('u1', 'mine');
    expect(wipeThisDeviceAndReload).not.toHaveBeenCalled();
  });
});

describe('같은 기기의 다른 탭', () => {
  it('같은 앱의 다른 탭이 비웠다고 알리면 다시 연다', async () => {
    const { announceWiped, listenWiped } = await import('./wipeMark');
    const reload = vi.fn();
    const stop = listenWiped(reload);
    announceWiped('u1');
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    stop();
  });
});
