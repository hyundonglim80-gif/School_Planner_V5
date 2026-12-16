import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./firebase', () => ({ auth: {}, db: {} }));
const calls: string[] = [];
vi.mock('./mirror/sync', () => ({
  wipeMirror: vi.fn(async (uid: string) => void calls.push(`사본 지움 ${uid}`)),
  eraseMirrorForReset: vi.fn(async (uid: string) => void calls.push(`사본 통째로 ${uid}`)),
}));
vi.mock('./drafts', () => ({ wipeDrafts: vi.fn(async (uid: string) => void calls.push(`쓰던 글 ${uid}`)) }));
vi.mock('./clipboardRetire', () => ({ retireOldClipboard: vi.fn(async () => new Promise(() => {})) }));
vi.mock('./gcalOverlayStore', () => ({ wipeGcalCache: vi.fn(async () => Promise.reject(new Error('막힘'))) }));
vi.mock('./google/studentPhotos', () => ({ wipePhotoCache: vi.fn(async () => void calls.push('사진')) }));

import { applyWipeMark, clearAccountKeys, clearDeviceSettings, isKeptLocalKey, stopWipeMarks } from './deviceReset';
import { wipeDeviceStores } from './deviceWipe';

describe('이 기기 칸 설정 지우기 (전체 초기화)', () => {
  afterEach(() => localStorage.clear());

  it('계정과 기기를 잇는 값은 남기고 나머지 앱 값은 지운다', () => {
    for (const k of ['sp5-app', 'sp5-access:u1', 'sp5-push', 'sp5-push-token', 'sp5-lite-google-email', 'sp5-lite-handoff', 'sp5-settings-owner', 'sp5-wipe-seen-u1', 'sp5-chunk-reloaded', 'other-app'])
      expect(isKeptLocalKey(k), k).toBe(true);
    for (const k of ['sp5-common', 'sp5-layout', 'sp5-view', 'sp5_theme', 'sp5_dim', 'sp5-card-cols', 'sp5-lite-notice-off', 'sp5-drafts-seen-u1', 'sp5-appx', 'sp5-pushy'])
      expect(isKeptLocalKey(k), k).toBe(false);
  });

  it('지운 수를 돌려준다', () => {
    localStorage.setItem('sp5-common', '{}');
    localStorage.setItem('sp5_theme', 'dark');
    localStorage.setItem('sp5-app', 'sp5');
    localStorage.setItem('else', '1');
    expect(clearDeviceSettings()).toBe(2);
    expect(Object.keys(localStorage).sort()).toEqual(['else', 'sp5-app']);
  });
});

describe('wipeDeviceStores', () => {
  it('로그아웃 = 사본만 · 전체 초기화 = 본 저장소까지, 막힌 단계가 있어도 다른 단계는 끝낸다', async () => {
    vi.useFakeTimers();
    calls.length = 0;
    const logout = wipeDeviceStores('u1', 'logout');
    await vi.advanceTimersByTimeAsync(6000);
    await logout;
    expect(calls.sort()).toEqual(['사본 지움 u1', '사진', '쓰던 글 u1']);
    calls.length = 0;
    const reset = wipeDeviceStores('u1', 'reset');
    await vi.advanceTimersByTimeAsync(6000);
    await reset;
    expect(calls).toContain('사본 통째로 u1');
    vi.useRealTimers();
  });

  it('로그인 전이면 학생 사진만', async () => {
    calls.length = 0;
    await wipeDeviceStores(undefined, 'logout');
    expect(calls).toEqual(['사진']);
  });
});

describe('탈퇴 - 그 계정 열쇠 (P88-2)', () => {
  afterEach(() => localStorage.clear());

  it('그 계정 id가 든 앱 열쇠와 그 계정이 주인인 설정 주인 표시만 지운다', () => {
    for (const k of ['sp5-access:u1', 'sp5-wipe-seen-u1', 'sp5-drafts-seen-u1', 'sp5-access:u2', 'sp5-app', 'other-u1']) localStorage.setItem(k, '1');
    localStorage.setItem('sp5-settings-owner', 'u1');
    expect(clearAccountKeys('u1')).toBe(4);
    expect(Object.keys(localStorage).sort()).toEqual(['other-u1', 'sp5-access:u2', 'sp5-app']);
  });

  it('설정 주인이 다른 계정이면 그대로 · 빈 id는 아무것도 지우지 않는다', () => {
    localStorage.setItem('sp5-settings-owner', 'u2');
    localStorage.setItem('sp5-x', '1');
    expect(clearAccountKeys('u1')).toBe(0);
    expect(clearAccountKeys('')).toBe(0);
    expect(localStorage.getItem('sp5-settings-owner')).toBe('u2');
  });

  it('탈퇴 중에는 표시 소식을 따르지 않는다 - 지운 본 표시를 다시 적지 않는다', async () => {
    stopWipeMarks();
    expect(await applyWipeMark('u1', null, null, false)).toBe(true);
    expect(localStorage.getItem('sp5-wipe-seen-u1')).toBeNull();
  });
});
