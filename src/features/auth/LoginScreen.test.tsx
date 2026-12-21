import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { signInWithPopup, signInWithRedirect } from 'firebase/auth';
import LoginScreen from './LoginScreen';
import { setSpl5Here } from '../../app/spl5Switch';

vi.mock('../../data/firebase', () => ({
  auth: {},
  googleProvider: { setCustomParameters: () => {} },
}));
vi.mock('firebase/auth', () => ({
  GoogleAuthProvider: { credentialFromResult: () => null },
  getRedirectResult: vi.fn(async () => null),
  signInWithPopup: vi.fn(),
  signInWithRedirect: vi.fn(),
  signOut: vi.fn(async () => {}),
}));

// 이 기기에 SPL5 자료가 있나 (P102 - 로그인 화면 한 줄)
const lite = vi.hoisted(() => ({ has: false }));
vi.mock('../../data/liteMirror', () => ({ hasLiteMirror: async () => lite.has }));

// 두 번 누르면 앞의 요청이 취소되며 auth/cancelled-popup-request가 나고 둘 다 실패한다(V4).
beforeEach(() => {
  vi.clearAllMocks();
  lite.has = false;
  setSpl5Here(false);
});

const never = () => new Promise<never>(() => {});

describe('로그인 - 두 번 눌러도 한 번만 시작한다', () => {
  it('진행 중에는 다시 누를 수 없다', async () => {
    vi.mocked(signInWithPopup).mockImplementation(never);
    const user = userEvent.setup();
    render(<LoginScreen />);

    const btn = screen.getByRole('button', { name: /Google|로그인 창/ });
    await user.click(btn);

    expect(btn).toBeDisabled();
    expect(screen.getByText(/로그인 창을 여는 중/)).toBeInTheDocument();
    expect(signInWithPopup).toHaveBeenCalledTimes(1);
  });

  it('팝업이 막히면 리디렉션으로 넘어간다', async () => {
    vi.mocked(signInWithPopup).mockRejectedValue({ code: 'auth/popup-blocked' });
    vi.mocked(signInWithRedirect).mockResolvedValue(undefined as never);
    const user = userEvent.setup();
    render(<LoginScreen />);

    await user.click(screen.getByRole('button', { name: /Google|로그인 창/ }));

    expect(signInWithRedirect).toHaveBeenCalledTimes(1);
  });

  it('사용자가 창을 닫은 것은 오류로 취급하지 않는다', async () => {
    vi.mocked(signInWithPopup).mockRejectedValue({ code: 'auth/popup-closed-by-user' });
    const user = userEvent.setup();
    render(<LoginScreen />);

    await user.click(screen.getByRole('button', { name: /Google|로그인 창/ }));

    expect(signInWithRedirect).not.toHaveBeenCalled();
    expect(document.querySelector('[data-toast]')).toBeNull();
    // 다시 누를 수 있어야 한다
    expect(screen.getByRole('button', { name: /Google|로그인 창/ })).not.toBeDisabled();
  });
});

describe('SPL5를 쉬고 승인 받기를 끈 동안 (P102 - 지금)', () => {
  it("'승인한 계정'·'로그인 없이 SPL5로 쓰기'가 없다", async () => {
    render(<LoginScreen />);
    await new Promise((r) => setTimeout(r, 0));
    expect(document.querySelector('[data-login-lite]')).toBeNull();
    expect(document.querySelector('[data-open-lite]')).toBeNull();
    expect(document.querySelector('[data-login-lite-data]')).toBeNull();
    expect(screen.queryByText(/승인한 계정/)).toBeNull();
  });

  it('이 기기에 SPL5 자료가 있으면 그대로 있고 들어오면 옮길지 묻는다고 알린다', async () => {
    lite.has = true;
    render(<LoginScreen />);
    expect(await screen.findByText(/SPL5\(라이트\)로 쓰던 자료가 그대로 있습니다/)).toBeInTheDocument();
    expect(document.querySelector('[data-login-lite-data]')?.textContent).toContain('로그인하면 SP5로 옮길지 묻습니다');
  });
});

describe('슈퍼 관리자가 SPL5를 켠 동안 (P105)', () => {
  it("'로그인 없이 SPL5로 쓰기'가 있고 SPL5 자료 한 줄은 없다", async () => {
    lite.has = true;
    setSpl5Here(true);
    render(<LoginScreen />);
    await new Promise((r) => setTimeout(r, 0));
    expect(document.querySelector('[data-open-lite]')).toHaveTextContent('로그인 없이 SPL5로 쓰기');
    expect(document.querySelector('[data-login-lite-data]')).toBeNull();
  });

  it('보는 동안 꺼지면 곧바로 사라진다 (서버에서 읽은 값을 따른다)', async () => {
    setSpl5Here(true);
    render(<LoginScreen />);
    expect(document.querySelector('[data-open-lite]')).not.toBeNull();
    act(() => setSpl5Here(false));
    expect(document.querySelector('[data-open-lite]')).toBeNull();
  });
});
