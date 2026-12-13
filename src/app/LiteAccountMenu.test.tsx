// SPL5 머리줄 계정 칸 (P87): 맨 위 SP5 계정으로 바꾸기 · 백업용 구글 계정 - 로그인 전 = '백업 계정 로그인' · 로그인 뒤 = 메일·백업 계정 바꾸기·백업 계정 로그아웃
//   로그아웃 = 토큰·메일·받아 둔 구글 캘린더 일정만 잊는다 · 바꾸기 = 계정 고르기 창 · 다른 탭이 바꾸면 이 탭 토큰도 잊는다
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import LiteAccountMenu from './LiteAccountMenu';
import { LITE_GOOGLE_EMAIL_KEY, setLiteGoogleEmail } from '../data/google/liteAccount';

const g = vi.hoisted(() => ({ pick: vi.fn(), forget: vi.fn(), wipe: vi.fn(async () => {}), toast: vi.fn(), err: vi.fn() }));
vi.mock('../data/google/token', () => {
  class GoogleAuthError extends Error {}
  class GoogleLoginClosedError extends GoogleAuthError {}
  return { pickLiteGoogleAccount: g.pick, forgetGoogleToken: g.forget, GoogleAuthError, GoogleLoginClosedError };
});
vi.mock('../data/gcalOverlayStore', () => ({ wipeGcalCache: g.wipe }));
vi.mock('./toast', () => ({ showToast: g.toast, showErrorToast: g.err }));

const q = (s: string) => document.querySelector<HTMLElement>(s);
const openPanel = () => fireEvent.click(q('[data-account]')!);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-13T10:00:00'));
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
  localStorage.clear();
  for (const f of Object.values(g)) f.mockClear();
  g.pick.mockReset();
});

describe('SPL5 계정 칸', () => {
  it('로그인 전: 사람 그림 · 맨 위 SP5 계정으로 바꾸기 · 백업용 구글 계정 · 백업 계정 로그인 · 로그아웃 없음', () => {
    render(<LiteAccountMenu />);
    expect(q('[data-account]')?.dataset.accountGoogle).toBe('off');
    expect(q('[data-account-panel]')).toBeNull();
    openPanel();
    expect(q('[data-account-name]')).toHaveTextContent('백업용 구글 계정');
    expect(q('[data-account-email]')).toHaveTextContent('백업·첨부를 쓸 때 로그인합니다');
    expect(q('[data-account-switch]')).toHaveTextContent('백업 계정 로그인');
    expect(q('[data-account-sp5]')).toHaveTextContent('SP5 계정으로 바꾸기');
    // SP5 계정 자료를 보려는 사람이 먼저 보게 - 판 맨 위 (12-13 사용자 'SP5 계정으로 바꿨는데 그 계정 일정이 안 나온다')
    expect(q('[data-account-panel]')?.firstElementChild).toBe(q('[data-account-sp5]'));
    expect(q('[data-account-sp5]')?.getAttribute('href')).toBe('/?sp5');
    expect(q('[data-logout]')).toBeNull();
  });

  it('로그인 뒤: 메일 첫 글자 · 메일 · 백업 계정 바꾸기 · 백업 계정 로그아웃 → 이 기기 구글 계정만 잊는다', () => {
    localStorage.setItem(LITE_GOOGLE_EMAIL_KEY, 'teacher@school.kr');
    localStorage.setItem('sp5-mirror-keep', '그대로');
    render(<LiteAccountMenu />);
    expect(q('[data-account]')).toHaveTextContent('T');
    expect(q('[data-account]')?.title).toContain('teacher@school.kr');
    openPanel();
    expect(q('[data-account-email]')).toHaveTextContent('teacher@school.kr');
    expect(q('[data-account-switch]')).toHaveTextContent('백업 계정 바꾸기');
    expect(q('[data-logout]')).toHaveTextContent('백업 계정 로그아웃');
    fireEvent.click(q('[data-logout]')!);
    expect(g.forget).toHaveBeenCalled();
    expect(g.wipe).toHaveBeenCalledWith('lite');
    expect(localStorage.getItem(LITE_GOOGLE_EMAIL_KEY)).toBeNull();
    expect(localStorage.getItem('sp5-mirror-keep')).toBe('그대로');
    expect(q('[data-account-panel]')).toBeNull();
    expect(q('[data-account]')?.dataset.accountGoogle).toBe('off');
    expect(g.toast.mock.calls[0][0]).toContain('이 기기 자료는 그대로');
  });

  it('다른 계정으로 바꾸기: 계정 고르기 창 → 새 메일이 보이고 앞 계정의 구글 캘린더 일정은 지운다', async () => {
    localStorage.setItem(LITE_GOOGLE_EMAIL_KEY, 'old@school.kr');
    g.pick.mockImplementation(async () => {
      setLiteGoogleEmail('new@school.kr');
      return 'new@school.kr';
    });
    render(<LiteAccountMenu />);
    openPanel();
    fireEvent.click(q('[data-account-switch]')!);
    await waitFor(() => expect(q('[data-account-panel]')).toBeNull());
    expect(g.pick).toHaveBeenCalledTimes(1);
    expect(g.wipe).toHaveBeenCalledWith('lite');
    expect(q('[data-account]')?.title).toContain('new@school.kr');
    expect(g.toast.mock.calls[0][0]).toContain('new@school.kr');
    expect(g.toast.mock.calls[0][0]).toContain('이 기기 자료는 그대로');
  });

  it('창을 닫으면 아무것도 바뀌지 않고 그렇다고 안내한다 (말없이 끝나지 않는다) · 막힘은 그 까닭을 안내', async () => {
    localStorage.setItem(LITE_GOOGLE_EMAIL_KEY, 'old@school.kr');
    const { GoogleLoginClosedError, GoogleAuthError } = await import('../data/google/token');
    g.pick.mockRejectedValueOnce(new GoogleLoginClosedError());
    render(<LiteAccountMenu />);
    openPanel();
    fireEvent.click(q('[data-account-switch]')!);
    await waitFor(() => expect(g.toast).toHaveBeenCalled());
    expect(g.err).not.toHaveBeenCalled();
    expect(g.toast.mock.calls[0][0]).toContain('계정을 바꾸지 않았습니다');
    expect(g.wipe).not.toHaveBeenCalled();
    expect(q('[data-account-email]')).toHaveTextContent('old@school.kr');
    g.pick.mockRejectedValueOnce(new GoogleAuthError('팝업이 차단되었습니다.'));
    vi.setSystemTime(Date.now() + 1000);
    fireEvent.click(q('[data-account-switch]')!);
    await waitFor(() => expect(g.err).toHaveBeenCalledWith('팝업이 차단되었습니다.'));
  });

  it('두 번 누르기는 0.8초만 막는다 - 구글 창이 끝을 알리지 않아도 다시 누를 수 있다', async () => {
    g.pick.mockImplementation(() => new Promise(() => {})); // 대답이 오지 않는 창
    render(<LiteAccountMenu />);
    openPanel();
    fireEvent.click(q('[data-account-switch]')!);
    fireEvent.click(q('[data-account-switch]')!);
    expect(g.pick).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + 1000);
    fireEvent.click(q('[data-account-switch]')!);
    expect(g.pick).toHaveBeenCalledTimes(2);
  });

  it('구글이 창 닫힘을 먼저 알린 뒤 고른 계정이 오면 그때 그 계정으로 바꾼다', async () => {
    localStorage.setItem(LITE_GOOGLE_EMAIL_KEY, 'old@school.kr');
    const { GoogleLoginClosedError } = await import('../data/google/token');
    let late: (email: string) => void = () => {};
    g.pick.mockImplementation(async (onLate: (email: string) => void) => {
      late = onLate;
      throw new GoogleLoginClosedError();
    });
    render(<LiteAccountMenu />);
    openPanel();
    fireEvent.click(q('[data-account-switch]')!);
    await waitFor(() => expect(g.toast).toHaveBeenCalledTimes(1));
    act(() => {
      setLiteGoogleEmail('new@school.kr');
      late('new@school.kr');
    });
    expect(g.toast.mock.calls[1][0]).toContain('new@school.kr');
    expect(g.wipe).toHaveBeenCalledWith('lite');
    expect(q('[data-account]')?.title).toContain('new@school.kr');
  });

  it('다른 탭이 로그아웃하거나 계정을 바꾸면 이 탭 토큰도 잊고 계정 칸이 따라 바뀐다', () => {
    localStorage.setItem(LITE_GOOGLE_EMAIL_KEY, 'old@school.kr');
    render(<LiteAccountMenu />);
    localStorage.removeItem(LITE_GOOGLE_EMAIL_KEY);
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: LITE_GOOGLE_EMAIL_KEY, oldValue: 'old@school.kr', newValue: null }));
    });
    expect(g.forget).toHaveBeenCalled();
    expect(q('[data-account]')?.dataset.accountGoogle).toBe('off');
  });
});
