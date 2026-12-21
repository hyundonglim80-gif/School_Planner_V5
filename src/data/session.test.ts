import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// 로그인 상태 문지기 (P65 - SP5 사용 권한을 보고 들이거나 막는다). Firebase·권한 확인·개인 공간은 흉내.
vi.mock('./firebase', () => ({ auth: {}, db: {}, googleProvider: {} }));
const authCb = vi.hoisted(() => ({ fn: null as null | ((u: unknown) => void) }));
vi.mock('firebase/auth', () => ({
  onAuthStateChanged: (_auth: unknown, cb: (u: unknown) => void) => {
    authCb.fn = cb;
    return () => {};
  },
}));
const gate = vi.hoisted(() => ({
  checkSp5: vi.fn(),
  watch: null as null | ((a: unknown) => void),
  watchMyAccess: vi.fn(),
}));
vi.mock('./sp5Access', () => ({
  checkSp5: gate.checkSp5,
  watchMyAccess: (email: string, cb: (a: unknown) => void) => {
    gate.watch = cb;
    gate.watchMyAccess(email);
    return () => {};
  },
}));
// 판 스위치(P102) - 아래 시험은 승인 받기를 켠 때, 끝 묶음은 끈 때(지금 값)
const sw = vi.hoisted(() => ({ SP5_APPROVAL: true, SPL5_DEFAULT: false }));
vi.mock('../domain/appSwitches', () => sw);
const space = vi.hoisted(() => ({ ensurePersonalSpace: vi.fn() }));
vi.mock('./space', () => ({ ensurePersonalSpace: space.ensurePersonalSpace, personalSpaceId: (uid: string) => `u_${uid}` }));

import { useSession, watchSession } from './session';

const fbUser = { uid: 'u1', email: 'new@example.com', displayName: '새', photoURL: '' };
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  sw.SP5_APPROVAL = true;
  localStorage.clear();
  gate.checkSp5.mockReset();
  gate.watchMyAccess.mockReset();
  gate.watch = null;
  space.ensurePersonalSpace.mockReset().mockResolvedValue('exists');
  useSession.setState({ loading: true, user: null, pending: null, gate: null, access: null });
  watchSession();
});
afterEach(() => vi.useRealTimers());

describe('로그인 상태 문지기 - SP5 사용 권한 (P65)', () => {
  it('처음 보는 계정: 확인하는 동안 user 없이 pending · 권한이 있으면 들이고 개인 공간을 챙긴다', async () => {
    let done!: (v: unknown) => void;
    gate.checkSp5.mockReturnValue(new Promise((r) => (done = r)));
    authCb.fn!(fbUser);
    expect(useSession.getState()).toMatchObject({ loading: false, user: null, gate: 'checking' });
    expect(useSession.getState().pending?.email).toBe('new@example.com');
    expect(space.ensurePersonalSpace).not.toHaveBeenCalled();
    done({ kind: 'ok' });
    await flush();
    expect(useSession.getState()).toMatchObject({ user: { uid: 'u1' }, pending: null, gate: null });
    expect(space.ensurePersonalSpace).toHaveBeenCalledWith('u1');
    expect(localStorage.getItem('sp5-access:u1')).toBe('ok');
  });

  it('막히면 권한 화면 상태로 - 개인 공간을 만들지 않고, 내 문서를 듣다가 승인되면 들인다', async () => {
    gate.checkSp5.mockResolvedValue({ kind: 'blocked', access: null });
    authCb.fn!(fbUser);
    await flush();
    expect(useSession.getState()).toMatchObject({ user: null, gate: 'blocked', access: null });
    expect(space.ensurePersonalSpace).not.toHaveBeenCalled();
    expect(gate.watchMyAccess).toHaveBeenCalledWith('new@example.com');
    gate.watch!({ email: 'new@example.com', status: 'requested', via: 'request' });
    expect(useSession.getState().access?.status).toBe('requested');
    gate.watch!({ email: 'new@example.com', status: 'approved', via: 'request' });
    expect(useSession.getState()).toMatchObject({ user: { uid: 'u1' }, pending: null, gate: null });
    expect(space.ensurePersonalSpace).toHaveBeenCalledWith('u1');
  });

  it('신청을 기다리면 이 기기에 그 메일을 적고(SPL5 \'승인됐는지 확인\' - P89-8), 승인돼 들어오면 걷는다', async () => {
    gate.checkSp5.mockResolvedValue({ kind: 'blocked', access: null });
    authCb.fn!(fbUser);
    await flush();
    expect(localStorage.getItem('sp5-asked')).toBeNull();
    gate.watch!({ email: 'new@example.com', status: 'requested', via: 'request', at: 1765700000000 });
    expect(JSON.parse(localStorage.getItem('sp5-asked')!)).toEqual({ email: 'new@example.com', at: 1765700000000 });
    gate.watch!({ email: 'new@example.com', status: 'approved', via: 'request' });
    expect(localStorage.getItem('sp5-asked')).toBeNull();
  });

  it('처음부터 기다림이면 곧바로 적고, 거절을 보면 걷는다', async () => {
    gate.checkSp5.mockResolvedValue({ kind: 'blocked', access: { email: 'new@example.com', status: 'requested', via: 'request' } });
    authCb.fn!(fbUser);
    await flush();
    expect(JSON.parse(localStorage.getItem('sp5-asked')!).email).toBe('new@example.com');
    gate.watch!({ email: 'new@example.com', status: 'denied', via: 'request' });
    expect(localStorage.getItem('sp5-asked')).toBeNull();
  });

  it('이 기기에서 들어온 적 있는 계정은 곧바로 들이고 뒤에서 다시 본다 - 빠졌으면 그때 막는다', async () => {
    localStorage.setItem('sp5-access:u1', 'ok');
    gate.checkSp5.mockResolvedValue({ kind: 'blocked', access: { email: 'new@example.com', status: 'revoked', via: 'request' } });
    authCb.fn!(fbUser);
    expect(useSession.getState().user?.uid).toBe('u1');
    await flush();
    expect(useSession.getState()).toMatchObject({ user: null, gate: 'blocked', access: { status: 'revoked' } });
    expect(localStorage.getItem('sp5-access:u1')).toBe('blocked');
  });

  it('들어와 쓰는 동안 관리자가 승인을 거두면 곧바로 권한 화면으로 (P90) - 한 번 더 확인하고', async () => {
    gate.checkSp5.mockResolvedValue({ kind: 'ok' });
    authCb.fn!(fbUser);
    await flush();
    expect(useSession.getState().user?.uid).toBe('u1');
    expect(gate.watchMyAccess).toHaveBeenCalledWith('new@example.com');
    gate.watch!({ email: 'new@example.com', status: 'approved', via: 'request' });
    expect(useSession.getState().user?.uid).toBe('u1');
    const revoked = { email: 'new@example.com', status: 'revoked', via: 'request', decidedAt: 5 };
    gate.checkSp5.mockResolvedValue({ kind: 'blocked', access: revoked });
    gate.watch!(revoked);
    await flush();
    expect(gate.checkSp5).toHaveBeenCalledTimes(2);
    expect(useSession.getState()).toMatchObject({ user: null, gate: 'blocked', access: { status: 'revoked' } });
    expect(localStorage.getItem('sp5-access:u1')).toBe('blocked');
    // 다시 승인되면 다시 들인다
    gate.watch!({ ...revoked, status: 'approved' });
    expect(useSession.getState().user?.uid).toBe('u1');
  });

  it('승인이 거두어져도 관리자 목록에 있으면(다시 확인 = ok) 그대로 쓴다 · 처음부터 뺌인데 들어온 관리자는 건드리지 않는다', async () => {
    gate.checkSp5.mockResolvedValue({ kind: 'ok' });
    authCb.fn!(fbUser);
    await flush();
    gate.watch!({ email: 'new@example.com', status: 'revoked', via: 'request' });
    await flush();
    expect(gate.checkSp5).toHaveBeenCalledTimes(1);
    expect(useSession.getState().user?.uid).toBe('u1');
    gate.watch!({ email: 'new@example.com', status: 'approved', via: 'request' });
    gate.watch!({ email: 'new@example.com', status: 'revoked', via: 'request' });
    await flush();
    expect(gate.checkSp5).toHaveBeenCalledTimes(2);
    expect(useSession.getState().user?.uid).toBe('u1');
  });

  it('슈퍼 관리자는 권한 문서를 듣지 않는다', async () => {
    gate.checkSp5.mockResolvedValue({ kind: 'ok' });
    authCb.fn!({ ...fbUser, uid: 'su', email: 'Admin.SchoolPlanner@gmail.com' });
    await flush();
    expect(useSession.getState().user?.uid).toBe('su');
    expect(gate.watchMyAccess).not.toHaveBeenCalled();
  });

  it('확인하지 못하면(연결 없음) 이 기기 기억대로 - 기억이 없으면 들인다(서버 자료는 규칙이 지킨다)', async () => {
    gate.checkSp5.mockRejectedValue(Object.assign(new Error('x'), { code: 'unavailable' }));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    authCb.fn!(fbUser);
    await flush();
    expect(useSession.getState().user?.uid).toBe('u1');

    authCb.fn!(null);
    localStorage.setItem('sp5-access:u1', 'blocked');
    authCb.fn!(fbUser);
    await flush();
    expect(useSession.getState()).toMatchObject({ user: null, gate: 'blocked' });
  });

  it('로그아웃하면 모두 비운다', async () => {
    gate.checkSp5.mockResolvedValue({ kind: 'blocked', access: null });
    authCb.fn!(fbUser);
    await flush();
    authCb.fn!(null);
    expect(useSession.getState()).toMatchObject({ loading: false, user: null, pending: null, gate: null, access: null });
  });
});

describe('승인 받기를 끈 동안 (P102 - 지금)', () => {
  it('구글로 들어오면 곧바로 들인다 - 권한 문서를 읽지도 듣지도 않고 개인 공간을 챙긴다', async () => {
    sw.SP5_APPROVAL = false;
    authCb.fn!(fbUser);
    expect(useSession.getState()).toMatchObject({ loading: false, user: { uid: 'u1' }, pending: null, gate: null });
    await flush();
    expect(gate.checkSp5).not.toHaveBeenCalled();
    expect(gate.watchMyAccess).not.toHaveBeenCalled();
    expect(space.ensurePersonalSpace).toHaveBeenCalledWith('u1');
    expect(localStorage.getItem('sp5-access:u1')).toBe('ok');
  });

  it('전에 막혔던 기기 기억이 있어도 들인다', async () => {
    sw.SP5_APPROVAL = false;
    localStorage.setItem('sp5-access:u1', 'blocked');
    authCb.fn!(fbUser);
    expect(useSession.getState()).toMatchObject({ user: { uid: 'u1' }, gate: null });
    await flush();
    expect(gate.checkSp5).not.toHaveBeenCalled();
  });
});
