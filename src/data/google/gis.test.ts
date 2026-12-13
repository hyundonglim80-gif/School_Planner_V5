// SPL5 구글 토큰 창 (P66-3 · P87 · 12-13 사용자 '다른 계정으로 바꾸기가 안 됨'): 구글 꾸러미를 흉내 내 창에 넘기는 값과 대답 처리를 본다
//   - 일반 구글 일 = 기억한 계정(login_hint)·고르기 없음 · 계정 고르기(pick) = login_hint 없이 select_account
//   - 계정 고르기는 메일만 있으면 끝(드라이브 칸을 빼도) · 일반 일은 그 일의 권한이 없으면 'scope'
//   - '창 닫힘'으로 끝낸 뒤 온 토큰은 버리지 않고 late로
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GisError, NEED_SCOPES, requestGisToken } from './gis';
import { LITE_GOOGLE_EMAIL_KEY } from './liteAccount';

type Cfg = {
  scope: string;
  login_hint?: string;
  callback: (r: { access_token?: string; scope?: string; error?: string }) => void;
  error_callback?: (e: { type?: string }) => void;
};
let cfg: Cfg;
let asked: { prompt?: string; login_hint?: string } | undefined;

beforeEach(() => {
  asked = undefined;
  vi.stubGlobal('google', {
    accounts: {
      oauth2: {
        initTokenClient: (c: Cfg) => {
          cfg = c;
          return { requestAccessToken: (o?: { prompt?: string; login_hint?: string }) => (asked = o) };
        },
      },
    },
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

/** 창이 열릴 때까지 (꾸러미 받기를 기다린 뒤 연다) */
const opened = async () => vi.waitFor(() => expect(asked).toBeDefined());

describe('구글 토큰 창에 넘기는 값', () => {
  it('일반 구글 일 = 기억한 계정을 login_hint로 · 고르기 창 없음', async () => {
    localStorage.setItem(LITE_GOOGLE_EMAIL_KEY, 'me@school.kr');
    const got = requestGisToken('drive');
    await opened();
    expect(cfg.login_hint).toBe('me@school.kr');
    expect(asked).toEqual({ prompt: '', login_hint: 'me@school.kr' });
    expect(cfg.scope.split(' ')).not.toContain('profile');
    cfg.callback({ access_token: 't', scope: NEED_SCOPES.drive });
    await expect(got).resolves.toEqual({ token: 't', scope: NEED_SCOPES.drive });
  });

  it('계정 고르기(pick) = login_hint 없이 계정 고르기 창 · 이름·사진(profile)도 묻는다 (SP5 승인 계정이면 그 토큰으로 SP5에 들어간다)', async () => {
    localStorage.setItem(LITE_GOOGLE_EMAIL_KEY, 'me@school.kr');
    const got = requestGisToken('drive', { pick: true });
    await opened();
    expect(cfg.login_hint).toBeUndefined();
    expect(asked).toEqual({ prompt: 'select_account', login_hint: undefined });
    expect(cfg.scope.split(' ')).toEqual(expect.arrayContaining([NEED_SCOPES.drive, 'email', 'profile']));
    cfg.callback({ access_token: 't', scope: NEED_SCOPES.drive });
    await got;
  });
});

describe('대답 처리', () => {
  it('계정 고르기는 드라이브 칸을 빼고 허용해도 끝난다 (메일만) · 일반 일은 scope 오류', async () => {
    const pick = requestGisToken('drive', { pick: true });
    await opened();
    cfg.callback({ access_token: 'only-email', scope: 'email openid' });
    await expect(pick).resolves.toEqual({ token: 'only-email', scope: 'email openid' });

    asked = undefined;
    const normal = requestGisToken('drive');
    await opened();
    cfg.callback({ access_token: 'only-email', scope: 'email openid' });
    await expect(normal).rejects.toMatchObject({ fail: 'scope' });
  });

  it("'창 닫힘' 뒤에 온 토큰은 late로 (앞 약속은 closed 그대로) · 두 번째 오류는 무시", async () => {
    const late = vi.fn();
    const got = requestGisToken('drive', { pick: true, late });
    await opened();
    cfg.error_callback!({ type: 'popup_closed' });
    await expect(got).rejects.toBeInstanceOf(GisError);
    await expect(got).rejects.toMatchObject({ fail: 'closed' });
    cfg.callback({ access_token: 'late-token', scope: 'email' });
    expect(late).toHaveBeenCalledWith({ token: 'late-token', scope: 'email' });
    cfg.error_callback!({ type: 'popup_closed' });
    expect(late).toHaveBeenCalledTimes(1);
  });

  it('일반 일의 늦은 토큰은 그 일의 권한이 있을 때만 late로 · 늦은 거절은 버린다', async () => {
    const late = vi.fn();
    const got = requestGisToken('calendar', { late });
    await opened();
    cfg.error_callback!({ type: 'popup_closed' });
    await expect(got).rejects.toMatchObject({ fail: 'closed' });
    cfg.callback({ access_token: 'no-cal', scope: NEED_SCOPES.drive });
    cfg.callback({ error: 'access_denied' });
    expect(late).not.toHaveBeenCalled();
    cfg.callback({ access_token: 'cal', scope: `${NEED_SCOPES.drive} ${NEED_SCOPES.calendar}` });
    expect(late).toHaveBeenCalledWith({ token: 'cal', scope: `${NEED_SCOPES.drive} ${NEED_SCOPES.calendar}` });
  });

  it('창이 막히면 blocked · 거절하면 denied', async () => {
    const blocked = requestGisToken('drive');
    await opened();
    cfg.error_callback!({ type: 'popup_failed_to_open' });
    await expect(blocked).rejects.toMatchObject({ fail: 'blocked' });

    asked = undefined;
    const denied = requestGisToken('drive');
    await opened();
    cfg.callback({ error: 'access_denied' });
    await expect(denied).rejects.toMatchObject({ fail: 'denied' });
  });
});
