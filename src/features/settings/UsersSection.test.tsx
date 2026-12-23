// 관리자 탭 '👥 사용자' (P111) - 열면 한 번 읽고, 거르개·찾기, 줄 ▶ 자세히, 차단·풀기(묻고 → 함수 → 줄만 바꿈), 막을 수 없는 줄은 단추 없음.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, waitFor } from '@testing-library/react';

vi.mock('../../data/firebase', () => ({ auth: {}, db: {}, googleProvider: {} }));
const api = vi.hoisted(() => ({ isSuper: false, load: vi.fn(), block: vi.fn(), toast: vi.fn(), error: vi.fn() }));
vi.mock('../../data/admins', () => ({ useIsSuperAdmin: () => api.isSuper }));
vi.mock('../../data/adminUsers', () => ({ loadAdminUsers: api.load, setUserBlocked: api.block }));
vi.mock('../../app/toast', () => ({ showToast: api.toast, showErrorToast: api.error }));

import { useSession } from '../../data/session';
import type { AdminUserRow } from '../../domain/adminUsers';
import UsersSection from './UsersSection';

const NOW = new Date('2026-12-22T12:00:00').getTime();
const row = (over: Partial<AdminUserRow>): AdminUserRow => ({
  uid: 'u',
  email: 'u@x.kr',
  name: '',
  created: NOW - 30 * 86400_000,
  lastSignIn: NOW - 2 * 86400_000,
  lastActive: NOW - 3 * 3600_000,
  disabled: false,
  providers: ['google.com'],
  v5: true,
  role: '',
  ...over,
});
const ROWS = [
  row({ uid: 'me', email: 'me@x.kr' }),
  row({ uid: 'super', email: 'admin.schoolplanner@gmail.com', role: 'super' }),
  row({ uid: 'adm', email: 'adm@x.kr', role: 'admin' }),
  row({ uid: 'kim', email: 'kim@school.kr', name: '김선생' }),
  row({ uid: 'old', email: 'old@x.kr', v5: false, lastActive: 0 }),
  row({ uid: 'park', email: 'park@x.kr', disabled: true, blockedBy: 'me@x.kr', blockedAt: NOW - 3600_000 }),
];

const q = <T extends Element = HTMLElement>(s: string) => document.querySelector<T>(s);
const qa = (s: string) => [...document.querySelectorAll(s)];

beforeEach(() => {
  api.isSuper = false;
  api.load.mockReset().mockResolvedValue({ users: ROWS, truncated: false });
  api.block.mockReset().mockResolvedValue(undefined);
  api.toast.mockReset();
  api.error.mockReset();
  useSession.setState({ user: { uid: 'me', email: 'me@x.kr', displayName: '', photoURL: '' } as never });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const shown = () => qa('[data-user-row]').map((e) => e.getAttribute('data-user-row'));
async function opened() {
  render(<UsersSection />);
  await waitFor(() => expect(q('[data-users-section]')).toHaveAttribute('data-users-loaded', 'true'));
}

describe('👥 사용자 (P111)', () => {
  it('열면 한 번 읽어 최근 접속과 칩 수를 보인다', async () => {
    await opened();
    expect(api.load).toHaveBeenCalledTimes(1);
    expect(shown()).toEqual(['me', 'super', 'adm', 'kim', 'old', 'park']);
    expect(q('[data-user-row="kim"] [data-user-ago]')?.textContent).toBe('최근 접속 3시간 전');
    expect(q('[data-user-row="old"] [data-user-ago]')?.textContent).toBe('최근 접속 접속 기록 없음');
    expect(q('[data-user-filter="all"]')?.textContent).toBe('모두 6');
    expect(q('[data-user-filter="v5"]')?.textContent).toBe('V5 5');
    expect(q('[data-user-filter="blocked"]')?.textContent).toBe('막힘 1');
  });

  it('거르개 칩·찾기', async () => {
    await opened();
    fireEvent.click(q('[data-user-filter="blocked"]')!);
    expect(shown()).toEqual(['park']);
    fireEvent.click(q('[data-user-filter="all"]')!);
    fireEvent.change(q('[data-user-search]')!, { target: { value: '김선' } });
    expect(shown()).toEqual(['kim']);
  });

  it('줄 ▶ = 아이디·가입·마지막 로그인·막은 사람', async () => {
    await opened();
    expect(q('[data-user-detail]')).toBeNull();
    fireEvent.click(q('[data-user-open="park"]')!);
    const detail = q('[data-user-detail="park"]')!;
    expect(detail.textContent).toContain('park');
    expect(detail.textContent).toContain('구글');
    expect(q('[data-user-blocked-by]')?.textContent).toBe('2026-12-22 11:00 · me@x.kr');
  });

  it('차단 단추 - 나·슈퍼·다른 관리자(슈퍼가 아니면)는 없다', async () => {
    await opened();
    expect(q('[data-user-block="me"]')).toBeNull();
    expect(q('[data-user-block="super"]')).toBeNull();
    expect(q('[data-user-block="adm"]')).toBeNull();
    expect(q('[data-user-block="kim"]')).not.toBeNull();
    expect(q('[data-user-unblock="park"]')).not.toBeNull();
  });

  it('슈퍼는 다른 관리자도 막는다', async () => {
    api.isSuper = true;
    useSession.setState({ user: { uid: 'super', email: 'admin.schoolplanner@gmail.com', displayName: '', photoURL: '' } as never });
    await opened();
    expect(q('[data-user-block="adm"]')).not.toBeNull();
    expect(q('[data-user-block="super"]')).toBeNull();
  });

  it('차단 - 물어서 그렇다면 함수를 부르고 그 줄만 막힘으로 (다시 읽지 않는다)', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    await opened();
    await act(async () => {
      fireEvent.click(q('[data-user-block="kim"]')!);
    });
    expect(confirm.mock.calls[0][0]).toContain('한 시간 안에');
    expect(api.block).toHaveBeenCalledWith('kim', true);
    expect(q('[data-user-row="kim"]')).toHaveAttribute('data-user-blocked', 'true');
    expect(q('[data-user-unblock="kim"]')).not.toBeNull();
    expect(q('[data-user-filter="blocked"]')?.textContent).toBe('막힘 2');
    expect(api.load).toHaveBeenCalledTimes(1);
    expect(api.toast.mock.calls[0][0]).toContain('차단했습니다');
  });

  it('묻는 창에서 취소하면 아무것도 하지 않는다 · 풀기', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await opened();
    fireEvent.click(q('[data-user-block="kim"]')!);
    expect(api.block).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    await act(async () => {
      fireEvent.click(q('[data-user-unblock="park"]')!);
    });
    expect(api.block).toHaveBeenCalledWith('park', false);
    expect(q('[data-user-row="park"]')).toHaveAttribute('data-user-blocked', 'false');
  });

  it('함수가 거절하면 줄은 그대로 · 까닭 알림', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    api.block.mockRejectedValue(new Error('다른 관리자는 슈퍼 관리자만 막을 수 있습니다.'));
    await opened();
    await act(async () => {
      fireEvent.click(q('[data-user-block="kim"]')!);
    });
    expect(q('[data-user-row="kim"]')).toHaveAttribute('data-user-blocked', 'false');
    expect(api.error.mock.calls[0][0]).toContain('슈퍼 관리자만');
  });

  it('읽지 못하면 까닭 한 줄 · 🔄 다시', async () => {
    api.load.mockRejectedValueOnce(new Error('관리자만 볼 수 있습니다.'));
    render(<UsersSection />);
    await waitFor(() => expect(q('[data-users-failed]')?.textContent).toContain('관리자만'));
    await act(async () => {
      fireEvent.click(q('[data-user-reload]')!);
    });
    await waitFor(() => expect(shown()).toHaveLength(6));
    expect(q('[data-users-failed]')).toBeNull();
  });

  it('많으면 30줄 + 더 보기', async () => {
    api.load.mockResolvedValue({ users: Array.from({ length: 45 }, (_, i) => row({ uid: `p${i}`, email: `p${i}@x.kr` })), truncated: false });
    await opened();
    expect(shown()).toHaveLength(30);
    fireEvent.click(q('[data-users-more]')!);
    expect(shown()).toHaveLength(45);
    expect(q('[data-users-more]')).toBeNull();
  });
});
