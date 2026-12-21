// 관리자 탭 'SPL5 (라이트)' 켜기·끄기 (P105) - 슈퍼 관리자만 보이고, 누르면 곧바로 서버에 쓰고, 못 쓰면 되돌린다.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';

vi.mock('../../data/firebase', () => ({ auth: {}, db: {}, googleProvider: {} }));
const api = vi.hoisted(() => ({ isSuper: true, write: vi.fn(), refresh: vi.fn(), toast: vi.fn(), error: vi.fn() }));
vi.mock('../../data/admins', () => ({ useIsSuperAdmin: () => api.isSuper }));
vi.mock('../../data/appSwitchDoc', () => ({ writeSpl5Switch: api.write }));
vi.mock('../../app/toast', () => ({ showToast: api.toast, showErrorToast: api.error }));
vi.mock('../../app/spl5Switch', async (orig) => ({ ...(await orig<typeof import('../../app/spl5Switch')>()), refreshSpl5: api.refresh }));

import { setSpl5Here, spl5On } from '../../app/spl5Switch';
import { useSession } from '../../data/session';
import Spl5SwitchSection from './Spl5SwitchSection';

beforeEach(() => {
  api.isSuper = true;
  api.write.mockReset().mockResolvedValue(undefined);
  api.refresh.mockReset().mockResolvedValue(null);
  api.toast.mockReset();
  api.error.mockReset();
  setSpl5Here(false);
  useSession.setState({ user: { uid: 's', email: 'Super@Example.com', displayName: '', photoURL: '' } as never });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-21T10:00:00'));
});
afterEach(() => vi.useRealTimers());

const box = () => document.querySelector('[data-spl5-switch]');
const toggle = () => document.querySelector<HTMLInputElement>('[data-spl5-switch] input[type="checkbox"]')!;

describe('SPL5 켜기·끄기 (P105)', () => {
  it('슈퍼 관리자가 아니면 구역이 없다', () => {
    api.isSuper = false;
    render(<Spl5SwitchSection />);
    expect(box()).toBeNull();
    expect(api.refresh).not.toHaveBeenCalled();
  });

  it('열면 서버 값을 한 번 더 읽고, 누르면 이 기기 값을 바꾸고 서버에 쓴다', async () => {
    render(<Spl5SwitchSection />);
    expect(api.refresh).toHaveBeenCalledWith(true);
    expect(box()).toHaveAttribute('data-spl5-switch', 'off');
    await act(async () => {
      fireEvent.click(toggle());
    });
    expect(box()).toHaveAttribute('data-spl5-switch', 'on');
    expect(spl5On()).toBe(true);
    expect(api.write).toHaveBeenCalledWith(true, 'Super@Example.com');
    expect(api.toast.mock.calls[0][0]).toContain('SPL5를 켰습니다');
  });

  it('곧바로 두 번 누르면 한 번만 (0.8초)', async () => {
    render(<Spl5SwitchSection />);
    await act(async () => {
      fireEvent.click(toggle());
      fireEvent.click(toggle());
    });
    expect(api.write).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date('2026-12-21T10:00:01'));
    await act(async () => {
      fireEvent.click(toggle());
    });
    expect(api.write).toHaveBeenLastCalledWith(false, 'Super@Example.com');
    expect(box()).toHaveAttribute('data-spl5-switch', 'off');
  });

  it('서버에 쓰지 못하면 되돌리고 알린다', async () => {
    api.write.mockRejectedValue(new Error('permission-denied'));
    render(<Spl5SwitchSection />);
    await act(async () => {
      fireEvent.click(toggle());
    });
    expect(box()).toHaveAttribute('data-spl5-switch', 'off');
    expect(spl5On()).toBe(false);
    expect(api.error).toHaveBeenCalledTimes(1);
  });
});
