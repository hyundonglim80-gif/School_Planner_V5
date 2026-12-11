import { beforeEach, describe, expect, it, vi } from 'vitest';

// 진짜 Firebase를 띄우지 않는다 (CLAUDE.md 2장 - 단위 시험이 data 모듈을 부르면 firebase 흉내)
vi.mock('./firebase', () => ({ auth: {}, db: {}, googleProvider: {} }));
const fs = vi.hoisted(() => ({
  getDoc: vi.fn(),
  setDoc: vi.fn(),
}));
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, coll: string, id: string) => ({ path: `${coll}/${id}` }),
  collection: () => ({}),
  query: () => ({}),
  where: () => ({}),
  onSnapshot: () => () => {},
  runTransaction: vi.fn(),
  updateDoc: vi.fn(),
  serverTimestamp: () => 'SERVER_TIME',
  getDoc: fs.getDoc,
  setDoc: fs.setDoc,
}));
const admins = vi.hoisted(() => ({ loadAdmins: vi.fn() }));
vi.mock('./admins', () => admins);

import { SUPER_ADMIN_EMAIL } from '../domain/admins';
import { checkSp5, requestSp5 } from './sp5Access';

const who = { uid: 'u1', email: 'New@Example.com', displayName: '새 선생님' };
const snap = (data: Record<string, unknown> | null) => ({ exists: () => data !== null, data: () => data ?? undefined });
const err = (code: string) => Object.assign(new Error(code), { code });

beforeEach(() => {
  fs.getDoc.mockReset();
  fs.setDoc.mockReset();
  admins.loadAdmins.mockReset().mockRejectedValue(err('permission-denied'));
});

describe('들어올 때 SP5 사용 권한 확인 checkSp5 (P65)', () => {
  it('슈퍼 관리자는 서버를 보지 않고 들인다 (P84-2)', async () => {
    expect(await checkSp5({ ...who, email: SUPER_ADMIN_EMAIL })).toEqual({ kind: 'ok' });
    expect(fs.getDoc).not.toHaveBeenCalled();
  });

  it('승인 문서면 들인다 · 기다림·거절·빠짐은 막는다(그 문서를 함께)', async () => {
    fs.getDoc.mockResolvedValueOnce(snap({ email: 'new@example.com', status: 'approved', via: 'request' }));
    expect(await checkSp5(who)).toEqual({ kind: 'ok' });
    for (const status of ['requested', 'denied', 'revoked']) {
      fs.getDoc.mockResolvedValueOnce(snap({ email: 'new@example.com', status, via: 'request', at: { toMillis: () => 7 } }));
      const r = await checkSp5(who);
      expect(r.kind).toBe('blocked');
      if (r.kind === 'blocked') expect(r.access).toMatchObject({ status, at: 7 });
    }
    // 소문자 메일로 찾는다
    expect(fs.getDoc.mock.calls[0][0]).toEqual({ path: 'sp5Access/new@example.com' });
  });

  it('문서가 없으면 기존 사용자로 올려 본다 - 규칙이 받으면 들이고, 막으면 신청 전', async () => {
    fs.getDoc.mockResolvedValue(snap(null));
    fs.setDoc.mockResolvedValueOnce(undefined);
    expect(await checkSp5(who)).toEqual({ kind: 'ok' });
    expect(fs.setDoc.mock.calls[0][1]).toEqual({ email: 'new@example.com', status: 'approved', via: 'existing', uid: 'u1', name: '새 선생님', at: 'SERVER_TIME' });

    fs.setDoc.mockRejectedValueOnce(err('permission-denied'));
    expect(await checkSp5(who)).toEqual({ kind: 'blocked', access: null });
  });

  it('더한 관리자는 권한 문서가 없어도·막힌 상태여도 들인다', async () => {
    admins.loadAdmins.mockResolvedValue(['new@example.com']);
    fs.getDoc.mockResolvedValueOnce(snap(null));
    fs.setDoc.mockRejectedValueOnce(err('permission-denied'));
    expect(await checkSp5(who)).toEqual({ kind: 'ok' });
    fs.getDoc.mockResolvedValueOnce(snap({ status: 'revoked', via: 'admin' }));
    expect(await checkSp5(who)).toEqual({ kind: 'ok' });
  });

  it('권한 문서를 못 읽으면(옛 규칙 = 배포 전) 지금처럼 들인다 · 연결이 없으면 던진다(부르는 쪽이 기기 기억대로)', async () => {
    fs.getDoc.mockRejectedValueOnce(err('permission-denied'));
    expect(await checkSp5(who)).toEqual({ kind: 'ok' });
    fs.getDoc.mockRejectedValueOnce(err('unavailable'));
    await expect(checkSp5(who)).rejects.toMatchObject({ code: 'unavailable' });
  });

  it('올리기 쓰기가 서버 대답 없이 늦으면 붙잡지 않고 들인다', async () => {
    vi.useFakeTimers();
    try {
      fs.getDoc.mockResolvedValueOnce(snap(null));
      fs.setDoc.mockReturnValueOnce(new Promise(() => {}));
      const r = checkSp5(who);
      await vi.advanceTimersByTimeAsync(8000);
      expect(await r).toEqual({ kind: 'ok' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('신청 = 신청 모양 그대로(남길 말은 걷고 자른다)', async () => {
    fs.setDoc.mockResolvedValueOnce(undefined);
    await requestSp5(who, '  3학년 담임입니다  ');
    expect(fs.setDoc.mock.calls[0][0]).toEqual({ path: 'sp5Access/new@example.com' });
    expect(fs.setDoc.mock.calls[0][1]).toEqual({ email: 'new@example.com', status: 'requested', via: 'request', uid: 'u1', name: '새 선생님', note: '3학년 담임입니다', at: 'SERVER_TIME' });
  });
});
