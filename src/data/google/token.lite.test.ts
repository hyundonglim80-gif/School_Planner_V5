// SPL5(라이트) 구글 토큰 (P66-3 ■4) - 서버 로그인 대신 구글 토큰 창(GIS), 그 일의 권한이 없는 토큰은 없는 것으로, 창의 실패는 앱의 구글 오류로
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../firebase', () => ({ auth: { currentUser: null }, GOOGLE_SCOPES: [] }));
vi.mock('../lite', async (orig) => ({ ...(await orig<typeof import('../lite')>()), LITE: true }));
const gis = vi.hoisted(() => ({ next: null as null | (() => Promise<{ token: string; scope: string }>), needs: [] as string[], picks: [] as boolean[], late: undefined as undefined | ((got: { token: string; scope: string }) => void) }));
vi.mock('./gis', async (orig) => {
  const real = await orig<typeof import('./gis')>();
  return {
    ...real,
    loadGis: vi.fn(async () => {}),
    rememberGoogleEmail: vi.fn(),
    requestGisToken: vi.fn(async (need: string, opts?: { pick?: boolean; late?: (got: { token: string; scope: string }) => void }) => {
      gis.needs.push(need);
      gis.late = opts?.late;
      gis.picks.push(!!opts?.pick);
      return gis.next ? gis.next() : { token: `gis-${need}`, scope: real.NEED_SCOPES[need as 'drive'] };
    }),
  };
});

const { finishGoogleLogin, registerGoogleLoginHost, useGoogleLoginPrompt } = await import('./prompt');
const { forgetGoogleToken, getGoogleTokenQuietly, getValidGoogleToken, GoogleAuthError, GoogleLoginClosedError, GooglePopupBlockedError, keepGoogleToken, pickLiteGoogleAccount, renewGoogleToken } = await import('./token');
const { LITE_GOOGLE_EMAIL_KEY, liteGoogleEmail } = await import('./liteAccount');
const { GisError, NEED_SCOPES, rememberGoogleEmail } = await import('./gis');

const fetchMock = vi.fn();
let active = true;
beforeEach(() => {
  forgetGoogleToken();
  gis.next = null;
  gis.needs = [];
  gis.picks = [];
  gis.late = undefined;
  localStorage.removeItem(LITE_GOOGLE_EMAIL_KEY);
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  active = true;
  Object.defineProperty(navigator, 'userActivation', { configurable: true, get: () => ({ isActive: active }) });
});
afterEach(() => {
  vi.unstubAllGlobals();
  finishGoogleLogin(null);
});

const info = (scope: string, email = 'me@school.kr') => ({ ok: true, status: 200, json: async () => ({ scope, email }) });

describe('라이트 조용한 토큰 - 그 일의 권한을 담았나', () => {
  it('드라이브 권한만 있는 토큰: 드라이브는 그대로, 캘린더는 없는 것으로 (메일은 다음 창 계정으로 기억)', async () => {
    keepGoogleToken('t1');
    fetchMock.mockResolvedValue(info(`${NEED_SCOPES.drive} email`));
    expect(await getGoogleTokenQuietly()).toBe('t1');
    expect(await getGoogleTokenQuietly('calendar')).toBeNull();
    expect(rememberGoogleEmail).toHaveBeenCalledWith('me@school.kr');
  });
});

describe('라이트 쓸 수 있는 토큰 - 구글 토큰 창', () => {
  it('방금 누른 때면 그 일의 권한으로 창 → 토큰을 챙긴다 (서버 로그인은 부르지 않는다)', async () => {
    fetchMock.mockResolvedValue(info(''));
    expect(await getValidGoogleToken(undefined, 'sheets')).toBe('gis-sheets');
    expect(gis.needs).toEqual(['sheets']);
    expect(sessionStorage.getItem('sp5-google-token')).toBe('gis-sheets');
  });

  it('드라이브 토큰이 있어도 캘린더 일이면 권한을 더 묻는다', async () => {
    keepGoogleToken('drive-only');
    fetchMock.mockResolvedValue(info(NEED_SCOPES.drive));
    expect(await getValidGoogleToken(undefined, 'calendar')).toBe('gis-calendar');
    expect(gis.needs).toEqual(['calendar']);
  });

  it("방금 누른 때가 아니면 '구글 로그인이 필요합니다' 창이 그 권한을 들고 열린다 - 단추가 그 권한으로 창을 연다", async () => {
    active = false;
    const off = registerGoogleLoginHost();
    const p = getValidGoogleToken('캘린더 때문에', 'calendar');
    await vi.waitFor(() => expect(useGoogleLoginPrompt.getState()).toEqual({ open: true, reason: '캘린더 때문에', need: 'calendar' }));
    expect(gis.needs).toEqual([]);
    finishGoogleLogin(await renewGoogleToken(useGoogleLoginPrompt.getState().need));
    expect(await p).toBe('gis-calendar');
    off();
  });

  it('창의 실패 → 앱의 구글 오류 (닫음은 다시 묻지 않는다 · 막힘·권한 칸 뺌·도구 못 받음)', async () => {
    gis.next = () => Promise.reject(new GisError('closed'));
    await expect(renewGoogleToken()).rejects.toBeInstanceOf(GoogleLoginClosedError);
    gis.next = () => Promise.reject(new GisError('blocked'));
    await expect(renewGoogleToken()).rejects.toBeInstanceOf(GooglePopupBlockedError);
    gis.next = () => Promise.reject(new GisError('scope'));
    await expect(renewGoogleToken()).rejects.toThrow('권한 칸을 체크');
    gis.next = () => Promise.reject(new GisError('load'));
    await expect(renewGoogleToken()).rejects.toBeInstanceOf(GoogleAuthError);
    const off = registerGoogleLoginHost();
    gis.next = () => Promise.reject(new GisError('closed'));
    await expect(getValidGoogleToken()).rejects.toBeInstanceOf(GoogleLoginClosedError);
    expect(useGoogleLoginPrompt.getState().open).toBe(false);
    off();
  });
});

describe('라이트 계정 칸 - 다른 계정으로 바꾸기 (P87)', () => {
  it('계정 고르기 창(pick)으로 드라이브 토큰을 받고, 고른 계정 메일이 이 기기 계정이 된다', async () => {
    localStorage.setItem(LITE_GOOGLE_EMAIL_KEY, 'old@school.kr');
    keepGoogleToken('old-token');
    fetchMock.mockResolvedValue(info(NEED_SCOPES.drive, 'new@school.kr'));
    expect(await pickLiteGoogleAccount()).toBe('new@school.kr');
    expect(gis.needs).toEqual(['drive']);
    expect(gis.picks).toEqual([true]);
    expect(sessionStorage.getItem('sp5-google-token')).toBe('gis-drive');
    expect(liteGoogleEmail()).toBe('new@school.kr');
  });

  it('창을 닫으면 앞 계정·토큰 그대로', async () => {
    localStorage.setItem(LITE_GOOGLE_EMAIL_KEY, 'old@school.kr');
    keepGoogleToken('old-token');
    gis.next = () => Promise.reject(new GisError('closed'));
    await expect(pickLiteGoogleAccount()).rejects.toBeInstanceOf(GoogleLoginClosedError);
    expect(liteGoogleEmail()).toBe('old@school.kr');
    expect(sessionStorage.getItem('sp5-google-token')).toBe('old-token');
  });

  it('구글이 창 닫힘을 먼저 알린 뒤 고른 계정 토큰이 오면 그 계정으로 바꾸고 알린다 (12-13)', async () => {
    localStorage.setItem(LITE_GOOGLE_EMAIL_KEY, 'old@school.kr');
    keepGoogleToken('old-token');
    gis.next = () => Promise.reject(new GisError('closed'));
    const onLate = vi.fn();
    await expect(pickLiteGoogleAccount(onLate)).rejects.toBeInstanceOf(GoogleLoginClosedError);
    expect(liteGoogleEmail()).toBe('old@school.kr');
    fetchMock.mockResolvedValue(info('email', 'new@school.kr'));
    gis.late!({ token: 'late-token', scope: 'email' });
    await vi.waitFor(() => expect(onLate).toHaveBeenCalledWith('new@school.kr'));
    expect(sessionStorage.getItem('sp5-google-token')).toBe('late-token');
    expect(liteGoogleEmail()).toBe('new@school.kr');
  });

  it('일반 구글 일에서 늦게 온 토큰도 챙긴다 (다음 일은 창 없이 - 계정 칸 메일은 기억만)', async () => {
    gis.next = () => Promise.reject(new GisError('closed'));
    await expect(renewGoogleToken('drive')).rejects.toBeInstanceOf(GoogleLoginClosedError);
    fetchMock.mockResolvedValue(info(NEED_SCOPES.drive, 'me@school.kr'));
    gis.late!({ token: 'late-drive', scope: NEED_SCOPES.drive });
    expect(sessionStorage.getItem('sp5-google-token')).toBe('late-drive');
    await vi.waitFor(() => expect(rememberGoogleEmail).toHaveBeenCalledWith('me@school.kr'));
  });

  it('메일을 읽지 못하면 계정 칸은 로그인 안 함으로 (앞 계정 메일을 남기지 않는다)', async () => {
    localStorage.setItem(LITE_GOOGLE_EMAIL_KEY, 'old@school.kr');
    fetchMock.mockRejectedValue(new Error('끊김'));
    expect(await pickLiteGoogleAccount()).toBe('');
    expect(liteGoogleEmail()).toBe('');
  });

  it('일반 구글 일의 창은 계정 고르기를 건너뛴다 (pick 아님)', async () => {
    fetchMock.mockResolvedValue(info(''));
    await getValidGoogleToken();
    expect(gis.picks).toEqual([false]);
  });
});
