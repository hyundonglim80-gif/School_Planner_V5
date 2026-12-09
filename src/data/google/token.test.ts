// 구글 토큰 - 조용한 토큰(창 없음)·방금 누른 때만 로그인 창·막히면 '구글 로그인이 필요합니다'·닫으면 실패·401이면 잊고 한 번 더
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { finishGoogleLogin, registerGoogleLoginHost, useGoogleLoginPrompt } from './prompt';
import { forgetGoogleToken, GoogleApiError, GoogleAuthError, GoogleLoginClosedError, getGoogleTokenQuietly, getValidGoogleToken, googleFetch, keepGoogleToken, renewGoogleToken, withGoogleToken } from './token';
import { NEED_SCOPES } from './scopes';
import { reauthenticateWithPopup } from 'firebase/auth';

vi.mock('../firebase', () => ({ auth: { currentUser: { email: 'me@example.com' } }, GOOGLE_SCOPES: ['drive.file'] }));
const popup = vi.hoisted(() => ({ next: null as null | (() => Promise<unknown>), calls: 0 }));
vi.mock('firebase/auth', () => {
  class GoogleAuthProvider {
    scopes: string[] = [];
    params: Record<string, string> = {};
    addScope(s: string) {
      this.scopes.push(s);
    }
    setCustomParameters(p: Record<string, string>) {
      this.params = p;
    }
    static credentialFromResult(r: { token?: string }) {
      return r.token ? { accessToken: r.token } : null;
    }
  }
  const run = () => {
    popup.calls += 1;
    return popup.next ? popup.next() : Promise.resolve({ token: 'fresh' });
  };
  return { GoogleAuthProvider, reauthenticateWithPopup: vi.fn(run), signInWithPopup: vi.fn(run) };
});

const fetchMock = vi.fn();
let active = true;
beforeEach(() => {
  forgetGoogleToken();
  popup.next = null;
  popup.calls = 0;
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  active = true;
  Object.defineProperty(navigator, 'userActivation', { configurable: true, get: () => ({ isActive: active }) });
});
afterEach(() => {
  vi.unstubAllGlobals();
  finishGoogleLogin(null);
});

const ok = (body: unknown = {}) => ({ ok: true, status: 200, json: async () => body });
const fail = (status: number) => ({ ok: false, status, json: async () => ({ error: { message: 'no' } }) });

describe('조용한 토큰', () => {
  it('챙겨 둔 것이 없으면 null (창을 띄우지 않는다)', async () => {
    expect(await getGoogleTokenQuietly()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(popup.calls).toBe(0);
  });

  it('tokeninfo가 받으면 그 토큰, 거절하면 null, 묻지 못하면 있는 것으로 친다', async () => {
    keepGoogleToken('t1');
    expect(sessionStorage.getItem('sp5-google-token')).toBe('t1');
    fetchMock.mockResolvedValueOnce(ok());
    expect(await getGoogleTokenQuietly()).toBe('t1');
    fetchMock.mockResolvedValueOnce(fail(400));
    expect(await getGoogleTokenQuietly()).toBeNull();
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    expect(await getGoogleTokenQuietly()).toBe('t1');
  });
});

describe('쓸 수 있는 토큰', () => {
  it('조용한 토큰이 있으면 그대로', async () => {
    keepGoogleToken('t1');
    fetchMock.mockResolvedValue(ok());
    expect(await getValidGoogleToken()).toBe('t1');
    expect(popup.calls).toBe(0);
  });

  it('방금 누른 때면 로그인 창 → 새 토큰을 챙긴다', async () => {
    expect(await getValidGoogleToken()).toBe('fresh');
    expect(popup.calls).toBe(1);
    expect(sessionStorage.getItem('sp5-google-token')).toBe('fresh');
  });

  it("방금 누른 때가 아니면 '구글 로그인이 필요합니다' 창 - 단추로 받은 토큰을 이어서 쓴다", async () => {
    active = false;
    const off = registerGoogleLoginHost();
    const p = getValidGoogleToken('캘린더 때문에');
    await vi.waitFor(() => expect(useGoogleLoginPrompt.getState()).toEqual({ open: true, reason: '캘린더 때문에', need: 'drive' }));
    expect(popup.calls).toBe(0);
    finishGoogleLogin('from-prompt');
    expect(await p).toBe('from-prompt');
    expect(useGoogleLoginPrompt.getState().open).toBe(false);
    off();
  });

  it('창이 막히면 묻는 창으로, 묻는 창을 닫으면 GoogleAuthError', async () => {
    popup.next = () => Promise.reject({ code: 'auth/popup-blocked' });
    const off = registerGoogleLoginHost();
    const p = getValidGoogleToken();
    await vi.waitFor(() => expect(useGoogleLoginPrompt.getState().open).toBe(true));
    finishGoogleLogin(null);
    await expect(p).rejects.toBeInstanceOf(GoogleAuthError);
    off();
  });

  it('사용자가 로그인 창을 닫으면 다시 묻지 않는다', async () => {
    popup.next = () => Promise.reject({ code: 'auth/popup-closed-by-user' });
    const off = registerGoogleLoginHost();
    await expect(getValidGoogleToken()).rejects.toBeInstanceOf(GoogleLoginClosedError);
    expect(useGoogleLoginPrompt.getState().open).toBe(false);
    off();
  });

  it('창을 그릴 곳이 없으면 기다리지 않고 실패', async () => {
    active = false;
    await expect(getValidGoogleToken()).rejects.toBeInstanceOf(GoogleAuthError);
  });

  it('다른 계정을 고르면 지금 계정을 고르라고', async () => {
    popup.next = () => Promise.reject({ code: 'auth/user-mismatch' });
    await expect(renewGoogleToken()).rejects.toThrow('me@example.com');
  });
});

describe('withGoogleToken', () => {
  it('구글이 401로 거절하면 토큰을 잊고 다시 받아 한 번 더', async () => {
    keepGoogleToken('old');
    fetchMock.mockResolvedValue(ok());
    const seen: string[] = [];
    const out = await withGoogleToken(undefined, async (t) => {
      seen.push(t);
      if (t === 'old') throw new GoogleApiError(401, '만료');
      return 'done';
    });
    expect(out).toBe('done');
    expect(seen).toEqual(['old', 'fresh']);
  });

  it('다른 거절은 그대로 던진다', async () => {
    keepGoogleToken('t1');
    fetchMock.mockResolvedValue(ok());
    await expect(
      withGoogleToken(undefined, async () => {
        throw new GoogleApiError(500, '서버');
      }),
    ).rejects.toThrow('서버');
  });
});

describe('권한은 쓸 때 묻는다 (P71-1 - 로그인은 드라이브만, 캘린더·시트는 처음 쓸 때)', () => {
  const scoped = (...needs: Array<keyof typeof NEED_SCOPES>) => ok({ scope: ['openid', ...needs.map((n) => NEED_SCOPES[n])].join(' ') });
  /** 마지막 로그인 창이 물은 권한과 함께 보낸 값 */
  const lastProvider = () => vi.mocked(reauthenticateWithPopup).mock.lastCall?.[1] as unknown as { scopes: string[]; params: Record<string, string> };

  it('드라이브만 담은 토큰: 드라이브 일은 그대로, 캘린더·시트 일은 없는 것으로 (창은 띄우지 않는다)', async () => {
    keepGoogleToken('drive-only');
    fetchMock.mockResolvedValue(scoped('drive'));
    expect(await getGoogleTokenQuietly()).toBe('drive-only');
    expect(await getGoogleTokenQuietly('calendar')).toBeNull();
    expect(await getGoogleTokenQuietly('sheets')).toBeNull();
    expect(popup.calls).toBe(0);
  });

  it('전에 허락해 캘린더·시트도 담은 토큰이면 그대로 쓴다 (다시 묻지 않는다)', async () => {
    keepGoogleToken('all');
    fetchMock.mockResolvedValue(scoped('drive', 'calendar', 'sheets'));
    expect(await getValidGoogleToken(undefined, 'calendar')).toBe('all');
    expect(await getValidGoogleToken(undefined, 'sheets')).toBe('all');
    expect(popup.calls).toBe(0);
  });

  it('드라이브 토큰으로 캘린더 일을 누르면 로그인 창이 드라이브 + 캘린더만 묻고, 전에 허락한 권한도 담게 한다', async () => {
    keepGoogleToken('drive-only');
    fetchMock.mockResolvedValueOnce(scoped('drive')).mockResolvedValueOnce(scoped('drive', 'calendar'));
    expect(await getValidGoogleToken(undefined, 'calendar')).toBe('fresh');
    expect(popup.calls).toBe(1);
    expect(lastProvider().scopes).toEqual([NEED_SCOPES.drive, NEED_SCOPES.calendar]);
    expect(lastProvider().params).toEqual({ include_granted_scopes: 'true', login_hint: 'me@example.com' });
    expect(sessionStorage.getItem('sp5-google-token')).toBe('fresh');
  });

  it('드라이브 일의 로그인 창은 드라이브만 묻고 받은 토큰을 다시 묻지 않는다', async () => {
    expect(await renewGoogleToken()).toBe('fresh');
    expect(lastProvider().scopes).toEqual([NEED_SCOPES.drive]);
    expect(lastProvider().params.include_granted_scopes).toBe('true');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('로그인 창에서 시트 칸을 빼고 허용하면 권한 칸을 체크하라고 (받은 토큰은 챙긴다) · 구글에 묻지 못하면 그대로', async () => {
    fetchMock.mockResolvedValueOnce(scoped('drive'));
    await expect(renewGoogleToken('sheets')).rejects.toThrow('권한 칸을 체크');
    expect(sessionStorage.getItem('sp5-google-token')).toBe('fresh');
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    expect(await renewGoogleToken('sheets')).toBe('fresh');
  });

  it("구글 API의 403 '권한 모자람'은 다시 묻기(needsLogin), 다른 403은 아니다", async () => {
    const forbid = (message: string) => ({ ok: false, status: 403, json: async () => ({ error: { message } }) });
    fetchMock.mockResolvedValueOnce(forbid('Request had insufficient authentication scopes.'));
    const short = await googleFetch('https://x', 'GET', 't').catch((e: unknown) => e);
    expect(short).toBeInstanceOf(GoogleApiError);
    expect((short as GoogleApiError).needsLogin).toBe(true);
    fetchMock.mockResolvedValueOnce(forbid('The caller does not have permission'));
    expect(((await googleFetch('https://x', 'GET', 't').catch((e: unknown) => e)) as GoogleApiError).needsLogin).toBe(false);
  });
});
