import { afterEach, describe, expect, it, vi } from 'vitest';

const user = { email: 'a@example.com', getIdToken: vi.fn(async () => 'TOKEN') };
const fb = vi.hoisted(() => ({ auth: { currentUser: null as unknown }, googleProvider: { setCustomParameters: vi.fn() } }));
vi.mock('./firebase', () => fb);

import { callDeleteAccount, DELETE_ACCOUNT_URL, DeleteAccountError } from './deleteAccount';

const reply = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));

describe('탈퇴 함수 부르기 (P88-2)', () => {
  afterEach(() => {
    fb.auth.currentUser = null;
    vi.restoreAllMocks();
  });

  it('로그인 표를 새로 받아 함수 꼴({ data })로 보내고 지운 수를 돌려준다', async () => {
    fb.auth.currentUser = user;
    const fetcher = reply(200, { result: { ok: true, counts: { personal: 3 } } });
    expect(await callDeleteAccount(fetcher as unknown as typeof fetch)).toEqual({ personal: 3 });
    expect(user.getIdToken).toHaveBeenCalledWith(true);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(DELETE_ACCOUNT_URL);
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer TOKEN');
    expect(JSON.parse(String(init.body))).toEqual({ data: {} });
  });

  it('함수의 거절 = 까닭(reason)과 글 그대로', async () => {
    fb.auth.currentUser = user;
    const fetcher = reply(400, { error: { status: 'FAILED_PRECONDITION', message: '로그인 5분', details: { reason: 'recent-login' } } });
    const e = await callDeleteAccount(fetcher as unknown as typeof fetch).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(DeleteAccountError);
    expect(e).toMatchObject({ status: 'FAILED_PRECONDITION', reason: 'recent-login', message: '로그인 5분' });
  });

  it('알 수 없는 답 = 다시 하면 남은 것부터 지운다는 안내', async () => {
    fb.auth.currentUser = user;
    const fetcher = vi.fn(async () => new Response('oops', { status: 500 }));
    await expect(callDeleteAccount(fetcher as unknown as typeof fetch)).rejects.toMatchObject({ status: 'HTTP_500', reason: '' });
  });

  it('닿지 못함 = 인터넷 안내 · 로그인 전 = 함수를 부르지 않는다', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const never = vi.fn();
    await expect(callDeleteAccount(never as unknown as typeof fetch)).rejects.toMatchObject({ status: 'UNAUTHENTICATED' });
    expect(never).not.toHaveBeenCalled();
    fb.auth.currentUser = user;
    const down = vi.fn(async () => Promise.reject(new TypeError('Failed to fetch')));
    await expect(callDeleteAccount(down as unknown as typeof fetch)).rejects.toMatchObject({ status: 'UNAVAILABLE' });
  });
});
