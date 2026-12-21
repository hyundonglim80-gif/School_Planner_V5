import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('../../data/firebase', () => ({ auth: {}, db: {}, googleProvider: {} }));
const api = vi.hoisted(() => ({ requestSp5: vi.fn(), logout: vi.fn(), openLite: vi.fn() }));
vi.mock('../../data/sp5Access', () => ({ requestSp5: api.requestSp5 }));
vi.mock('./login', () => ({ logout: api.logout }));
vi.mock('../../app/appRoute', () => ({ openLite: api.openLite, rememberApp: vi.fn() }));
// 판 스위치(P102) - 이 화면은 승인 받기를 켠 때만 뜬다. 'SPL5로 쓰기'는 SPL5를 켠 때만(P104 - 슈퍼 관리자가 켜고 끄는 서버 설정)
const sw = vi.hoisted(() => ({ SP5_APPROVAL: true, SPL5_DEFAULT: false, spl5: true }));
vi.mock('../../domain/appSwitches', () => ({ SP5_APPROVAL: sw.SP5_APPROVAL, SPL5_DEFAULT: sw.SPL5_DEFAULT }));
vi.mock('../../app/spl5Switch', () => ({ useSpl5On: () => sw.spl5 }));

import { useSession } from '../../data/session';
import Sp5AccessScreen from './Sp5AccessScreen';

const who = { uid: 'u1', email: 'new@example.com', displayName: '새', photoURL: '' };

beforeEach(() => {
  sw.spl5 = true;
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

  it("SPL5를 쉬는 동안(P102)은 'SPL5로 쓰기'가 없다 - 신청·다른 계정은 그대로", () => {
    sw.spl5 = false;
    useSession.setState({ loading: false, user: null, pending: who, gate: 'blocked', access: null });
    const { container } = render(<Sp5AccessScreen />);
    expect(container.querySelector('[data-sp5-gate-lite]')).toBeNull();
    expect(container.querySelector('[data-open-lite]')).toBeNull();
    expect(container.querySelector('[data-sp5-request]')).toBeInTheDocument();
    expect(container.querySelector('[data-sp5-logout]')).toBeInTheDocument();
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

  it("승인을 거두면 붉은 상자 '⛔ SP5 사용 승인이 거절되었습니다' + 정한 때 (P90) · 신청 거절도 같은 꼴", () => {
    useSession.setState({
      loading: false,
      user: null,
      pending: who,
      gate: 'blocked',
      access: { email: who.email, status: 'revoked', via: 'request', decidedAt: new Date(2026, 11, 15, 9, 5).getTime() },
    });
    const { container, unmount } = render(<Sp5AccessScreen />);
    const box = container.querySelector('[data-sp5-gate-status]')!;
    expect(box).toHaveAttribute('role', 'alert');
    expect(container.querySelector('[data-sp5-gate-head]')).toHaveTextContent('⛔ SP5 사용 승인이 거절되었습니다 (12-15 09:05)');
    expect(box).toHaveTextContent('자료는 지우지 않았고, 다시 신청할 수 있습니다');
    unmount();
    useSession.setState({ access: { email: who.email, status: 'denied', via: 'request' } });
    const r = render(<Sp5AccessScreen />);
    expect(r.container.querySelector('[data-sp5-gate-head]')).toHaveTextContent('⛔ SP5 사용 신청이 거절되었습니다');
    expect(r.container.querySelector('[data-sp5-gate-status]')).toHaveTextContent('관리자가 신청을 받지 않았습니다');
    r.unmount();
    // 기다림은 붉은 상자가 아니다
    useSession.setState({ access: { email: who.email, status: 'requested', via: 'request', at: 1 } });
    const w = render(<Sp5AccessScreen />);
    expect(w.container.querySelector('[data-sp5-gate-head]')).toBeNull();
    expect(w.container.querySelector('[data-sp5-gate-status]')).not.toHaveAttribute('role');
  });

  it('다른 계정으로 로그인 = 로그아웃', () => {
    useSession.setState({ loading: false, user: null, pending: who, gate: 'blocked', access: null });
    render(<Sp5AccessScreen />);
    fireEvent.click(screen.getByText('다른 계정으로 로그인'));
    expect(api.logout).toHaveBeenCalled();
  });
});
