import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('../../data/firebase', () => ({ auth: {}, db: {}, googleProvider: {} }));
const api = vi.hoisted(() => ({ requestSp5: vi.fn(), logout: vi.fn(), openLite: vi.fn() }));
vi.mock('../../data/sp5Access', () => ({ requestSp5: api.requestSp5 }));
vi.mock('./login', () => ({ logout: api.logout }));
vi.mock('../../app/appRoute', () => ({ openLite: api.openLite, rememberApp: vi.fn() }));

import { useSession } from '../../data/session';
import Sp5AccessScreen from './Sp5AccessScreen';

const who = { uid: 'u1', email: 'new@example.com', displayName: '새', photoURL: '' };

beforeEach(() => {
  api.requestSp5.mockReset().mockResolvedValue(undefined);
  api.logout.mockReset();
  api.openLite.mockReset();
});

describe('SP5 사용 권한 화면 (P65)', () => {
  it('확인하는 동안은 한 줄만', () => {
    useSession.setState({ loading: false, user: null, pending: who, gate: 'checking', access: null });
    const { container } = render(<Sp5AccessScreen />);
    expect(container.querySelector('[data-session="checking"]')).toBeInTheDocument();
    expect(container.querySelector('[data-sp5-request]')).toBeNull();
  });

  it('신청 전: 메일·남길 말·신청 단추 - 누르면 그 말로 신청한다', async () => {
    useSession.setState({ loading: false, user: null, pending: who, gate: 'blocked', access: null });
    const { container } = render(<Sp5AccessScreen />);
    expect(container.querySelector('[data-sp5-gate]')).toHaveAttribute('data-sp5-gate', 'none');
    expect(container.querySelector('[data-sp5-gate-email]')).toHaveTextContent('new@example.com');
    expect(container.querySelector('[data-sp5-gate-status]')).toBeNull();
    fireEvent.change(container.querySelector('[data-sp5-note]')!, { target: { value: '3학년 담임' } });
    fireEvent.click(screen.getByText('SP5 사용 신청'));
    await waitFor(() => expect(api.requestSp5).toHaveBeenCalledWith(who, '3학년 담임'));
    // 승인을 기다리는 동안 같은 사이트의 SPL5로 (P84 - 이 기기는 이제 맨 위 주소에서 SPL5)
    fireEvent.click(container.querySelector('[data-sp5-gate-lite] [data-open-lite]')!);
    expect(api.openLite).toHaveBeenCalledTimes(1);
  });

  it('기다리는 동안은 상태만(다시 신청하지 않는다) · 거절·빠짐은 다시 신청할 수 있다', () => {
    useSession.setState({ loading: false, user: null, pending: who, gate: 'blocked', access: { email: who.email, status: 'requested', via: 'request', at: 1 } });
    const { container, unmount } = render(<Sp5AccessScreen />);
    expect(container.querySelector('[data-sp5-gate-status]')).toHaveTextContent('승인하면 이 화면이 저절로 열립니다');
    expect(container.querySelector('[data-sp5-request]')).toBeNull();
    unmount();
    for (const status of ['denied', 'revoked'] as const) {
      useSession.setState({ access: { email: who.email, status, via: 'request' } });
      const r = render(<Sp5AccessScreen />);
      expect(r.container.querySelector('[data-sp5-gate]')).toHaveAttribute('data-sp5-gate', status);
      expect(r.container.querySelector('[data-sp5-request]')).toBeInTheDocument();
      r.unmount();
    }
  });

  it('다른 계정으로 로그인 = 로그아웃', () => {
    useSession.setState({ loading: false, user: null, pending: who, gate: 'blocked', access: null });
    render(<Sp5AccessScreen />);
    fireEvent.click(screen.getByText('다른 계정으로 로그인'));
    expect(api.logout).toHaveBeenCalled();
  });
});
