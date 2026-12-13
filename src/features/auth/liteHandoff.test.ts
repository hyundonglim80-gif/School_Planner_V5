// SPL5가 넘긴 구글 계정으로 SP5에 들어가 보기 (P87 고침 3 - 12-13 사용자 '계정이 SP5 인증 계정이니 자동으로 SPL5에서 SP5로'):
//   승인 계정 → 그대로 SP5 · 승인 전 → 로그아웃(처음 만든 로그인 기록은 지움)하고 SPL5로 · 다른 승인 계정이 이미 있으면 건드리지 않음 · 실패 → SPL5로
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const f = vi.hoisted(() => ({
  current: null as null | { uid: string; email: string },
  signIn: vi.fn(),
  signOut: vi.fn(async () => {}),
  isNew: false,
  credential: vi.fn((_id: null, token: string) => ({ token })),
}));
vi.mock('firebase/auth', () => ({
  GoogleAuthProvider: { credential: f.credential },
  signInWithCredential: f.signIn,
  signOut: f.signOut,
}));
vi.mock('../../data/firebase', () => ({
  auth: {
    authStateReady: async () => {},
    get currentUser() {
      return f.current;
    },
  },
}));
vi.mock('../../data/session', async () => {
  const { create } = await import('zustand');
  const useSession = create<{ loading: boolean; user: { uid: string } | null; pending: { uid: string } | null; gate: string | null; handoff?: boolean }>(() => ({
    loading: false,
    user: null,
    pending: null,
    gate: null,
  }));
  return { useSession, recallGate: (uid: string) => localStorage.getItem(`sp5-access:${uid}`) };
});
const t = vi.hoisted(() => ({ keep: vi.fn(), toast: vi.fn(), later: vi.fn(), remember: vi.fn() }));
vi.mock('../../data/google/token', () => ({ keepGoogleToken: t.keep }));
vi.mock('../../app/toast', () => ({ showToast: t.toast, showToastAfterReload: t.later }));
vi.mock('../../app/appRoute', () => ({ LITE_PATH: '/lite/', rememberApp: t.remember }));

const { pageNav, runLiteHandoff, waitGate, isNewUser, takeLiteHandoff, HANDOFF_TTL_MS } = await import('./liteHandoff');
const { useSession } = await import('../../data/session');
const { HANDOFF_KEY } = await import('../../app/liteHandoff');

let replaced: string | null = null;
const su = (uid: string) => ({ uid, email: 'sp5@school.kr', displayName: '', photoURL: '' });
const handOff = (email = 'sp5@school.kr') =>
  sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({ token: 'tok', email, at: Date.now() }));
/** 로그인하면 문지기가 들이거나 막는다 (data/session 흉내) */
const gateWill = (result: 'ok' | 'blocked', uid = 'u-new') => {
  const del = vi.fn(async () => {});
  f.signIn.mockImplementation(async () => {
    f.current = { uid, email: 'sp5@school.kr' };
    setTimeout(() =>
      useSession.setState(result === 'ok' ? { user: su(uid) } : { pending: su(uid), gate: 'blocked' }),
    );
    const made = 'Sun, 13 Dec 2026 10:00:00 GMT';
    return { user: { uid, email: 'sp5@school.kr', delete: del, metadata: { creationTime: made, lastSignInTime: f.isNew ? made : 'Sun, 13 Dec 2026 12:00:00 GMT' } } };
  });
  return del;
};

beforeEach(() => {
  replaced = null;
  vi.spyOn(pageNav, 'replace').mockImplementation((u) => void (replaced = u));
  useSession.setState({ loading: false, user: null, pending: null, gate: null, handoff: true });
});
afterEach(() => {
  vi.restoreAllMocks();
  for (const fn of [f.signIn, f.signOut, f.credential, t.keep, t.toast, t.later, t.remember]) fn.mockClear();
  f.signIn.mockReset();
  f.current = null;
  f.isNew = false;
  sessionStorage.clear();
  localStorage.clear();
});

describe('SPL5에서 넘긴 계정으로 SP5에', () => {
  it('SP5 승인 계정 → 로그인 창 없이 그 토큰으로 들어가 그대로 SP5 · 토큰을 챙기고 안내', async () => {
    handOff();
    gateWill('ok');
    await runLiteHandoff();
    expect(f.credential).toHaveBeenCalledWith(null, 'tok');
    expect(t.keep).toHaveBeenCalledWith('tok');
    expect(useSession.getState().handoff).toBe(false);
    expect(t.toast.mock.calls[0][0]).toContain('SP5에 들어왔습니다');
    expect(replaced).toBeNull();
  });

  it('승인 전 계정(처음 만든 로그인 기록) → 그 기록을 지우고 SPL5로 · SPL5가 뜬 뒤 안내 · 이 기기는 SPL5를 연다', async () => {
    handOff('new@school.kr');
    f.isNew = true;
    const del = gateWill('blocked');
    await runLiteHandoff();
    expect(del).toHaveBeenCalled();
    expect(f.signOut).not.toHaveBeenCalled();
    expect(t.remember).toHaveBeenCalledWith('lite');
    expect(replaced).toBe('/lite/');
    expect(t.later.mock.calls[0][0]).toContain('new@school.kr 계정은 아직 SP5 승인 계정이 아니어서');
    expect(t.keep).not.toHaveBeenCalled();
  });

  it('승인 전 계정(전에 신청한 적 있음) → 지우지 않고 로그아웃만 하고 SPL5로', async () => {
    handOff();
    const del = gateWill('blocked');
    await runLiteHandoff();
    expect(del).not.toHaveBeenCalled();
    expect(f.signOut).toHaveBeenCalledTimes(1);
    expect(replaced).toBe('/lite/');
  });

  it('이 기기 SP5에 다른 승인 계정이 이미 들어와 있으면 건드리지 않는다 (쓰던 글·사본) · 안내만', async () => {
    handOff();
    f.current = { uid: 'u-other', email: 'other@school.kr' };
    localStorage.setItem('sp5-access:u-other', 'ok');
    await runLiteHandoff();
    expect(f.signIn).not.toHaveBeenCalled();
    expect(f.signOut).not.toHaveBeenCalled();
    expect(useSession.getState().handoff).toBe(false);
    expect(t.toast.mock.calls[0][0]).toContain('other@school.kr 계정으로 들어와 있습니다');
  });

  it('승인받지 못한 계정이 남아 있으면 로그아웃하고 고른 계정으로 · 이미 그 계정이면 토큰만', async () => {
    handOff();
    f.current = { uid: 'u-test', email: 'test@school.kr' };
    localStorage.setItem('sp5-access:u-test', 'blocked');
    gateWill('ok');
    await runLiteHandoff();
    expect(f.signOut).toHaveBeenCalledTimes(1);
    expect(f.signIn).toHaveBeenCalledTimes(1);

    handOff('SP5@school.kr');
    useSession.setState({ handoff: true });
    await runLiteHandoff();
    expect(f.signIn).toHaveBeenCalledTimes(1);
    expect(t.keep).toHaveBeenLastCalledWith('tok');
    expect(useSession.getState().handoff).toBe(false);
  });

  it('들어가지 못하면(토큰 거절·연결 없음) SPL5로 돌아가 SP5 로그인을 안내 · 맡긴 것이 없으면 기다림만 끝낸다', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    handOff();
    f.signIn.mockRejectedValue(Object.assign(new Error('거절'), { code: 'auth/invalid-credential' }));
    await runLiteHandoff();
    expect(replaced).toBe('/lite/');
    expect(t.later.mock.calls[0][0]).toContain('SP5 로그인');

    replaced = null;
    useSession.setState({ handoff: true });
    await runLiteHandoff();
    expect(useSession.getState().handoff).toBe(false);
    expect(replaced).toBeNull();
  });

  it('맡긴 것은 한 번만 꺼낸다 (새로고침에 다시 넘기지 않는다) · 오래된 것(뒤로 가기로 다시 연 SP5)·깨진 것은 버린다', () => {
    const at = Date.parse('2026-12-13T10:00:00');
    sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({ token: 'tok', email: 'a@b.kr', at }));
    expect(takeLiteHandoff(at + 1000)).toEqual({ token: 'tok', email: 'a@b.kr', at });
    expect(sessionStorage.getItem(HANDOFF_KEY)).toBeNull();
    expect(takeLiteHandoff(at + 1000)).toBeNull();
    sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({ token: 'tok', email: 'a@b.kr', at }));
    expect(takeLiteHandoff(at + HANDOFF_TTL_MS + 1)).toBeNull();
    expect(sessionStorage.getItem(HANDOFF_KEY)).toBeNull();
    sessionStorage.setItem(HANDOFF_KEY, '{망가진');
    expect(takeLiteHandoff(at)).toBeNull();
    sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({ email: 'a@b.kr', at }));
    expect(takeLiteHandoff(at)).toBeNull();
    sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({ token: 'tok', at }));
    expect(takeLiteHandoff(at + 1000)).toEqual({ token: 'tok', email: '', at });
  });

  it('처음 만든 로그인 기록 = 만든 때와 마지막 로그인 때가 같다 · 모르면 아니다', () => {
    expect(isNewUser({ metadata: { creationTime: 'a', lastSignInTime: 'a' } })).toBe(true);
    expect(isNewUser({ metadata: { creationTime: 'a', lastSignInTime: 'b' } })).toBe(false);
    expect(isNewUser({ metadata: {} })).toBe(false);
  });

  it('문지기가 늦으면 넘기기만 끝낸다 (SP5가 하던 대로)', async () => {
    await expect(waitGate('u-x', 10)).resolves.toBe('late');
    useSession.setState({ user: su('u-x') });
    await expect(waitGate('u-x', 10)).resolves.toBe('ok');
  });
});
