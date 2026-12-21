import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import type { Sp5Access } from '../../domain/sp5Access';

vi.mock('../../data/firebase', () => ({ auth: {}, db: {}, googleProvider: {} }));
const api = vi.hoisted(() => ({
  push: null as null | ((l: Sp5Access[]) => void),
  decideSp5: vi.fn(),
  grantSp5: vi.fn(),
}));
vi.mock('../../data/sp5Admin', () => ({
  watchAllAccess: (onList: (l: Sp5Access[]) => void) => {
    api.push = onList;
    return () => {};
  },
  decideSp5: api.decideSp5,
  grantSp5: api.grantSp5,
}));

// 판 스위치(P102) - 목록은 승인 받기를 켠 때, 끝 시험은 끈 때(지금 값)
const sw = vi.hoisted(() => ({ SP5_APPROVAL: true, SPL5_DEFAULT: false }));
vi.mock('../../domain/appSwitches', () => sw);

import { useSession } from '../../data/session';
import Sp5AccessSection from './Sp5AccessSection';

const ME = 'boss@example.com';
const list: Sp5Access[] = [
  { email: 'wait@example.com', status: 'requested', via: 'request', name: '기다림', note: '3학년 담임입니다', at: 1 },
  { email: 'ok@example.com', status: 'approved', via: 'existing' },
  { email: 'no@example.com', status: 'denied', via: 'request', decidedAt: 2 },
];

beforeEach(() => {
  sw.SP5_APPROVAL = true;
  api.push = null;
  api.decideSp5.mockReset().mockResolvedValue(undefined);
  api.grantSp5.mockReset().mockResolvedValue('made');
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  useSession.setState({ loading: false, user: { uid: 'a', email: ME, displayName: '', photoURL: '' } });
});

const shown = () => {
  const r = render(<Sp5AccessSection />);
  act(() => api.push!(list));
  return r.container;
};

describe("관리자 탭 'SP5 사용 권한' (P65)", () => {
  it('기다리는 신청(남긴 말) · 승인된 사람(어떻게)·거절·뺀 사람은 접힘', () => {
    const c = shown();
    expect(c.querySelector('[data-sp5-row="ok@example.com"]')).toBeNull();
    fireEvent.click(c.querySelector('[data-sp5-approved-toggle]')!);
    const wait = c.querySelector('[data-sp5-row="wait@example.com"]')!;
    expect(wait).toHaveAttribute('data-sp5-status', 'requested');
    expect(wait).toHaveTextContent('3학년 담임입니다');
    expect(c.querySelector('[data-sp5-row="ok@example.com"]')).toHaveTextContent('기존 사용자');
    expect(c.querySelector('[data-sp5-row="no@example.com"]')).toBeNull();
    fireEvent.click(c.querySelector('[data-sp5-closed-toggle]')!);
    expect(c.querySelector('[data-sp5-row="no@example.com"]')).toHaveAttribute('data-sp5-status', 'denied');
  });

  it('승인·거절·빼기·다시 승인 = 그 상태로, 누가 = 나', async () => {
    const c = shown();
    await act(async () => fireEvent.click(c.querySelector('[data-sp5-approve="wait@example.com"]')!));
    expect(api.decideSp5).toHaveBeenLastCalledWith('wait@example.com', 'approved', ME);
    await act(async () => fireEvent.click(c.querySelector('[data-sp5-deny="wait@example.com"]')!));
    expect(api.decideSp5).toHaveBeenLastCalledWith('wait@example.com', 'denied', ME);
    fireEvent.click(c.querySelector('[data-sp5-approved-toggle]')!);
    await act(async () => fireEvent.click(c.querySelector('[data-sp5-revoke="ok@example.com"]')!));
    expect(api.decideSp5).toHaveBeenLastCalledWith('ok@example.com', 'revoked', ME);
    fireEvent.click(c.querySelector('[data-sp5-closed-toggle]')!);
    await act(async () => fireEvent.click(c.querySelector('[data-sp5-approve="no@example.com"]')!));
    expect(api.decideSp5).toHaveBeenLastCalledWith('no@example.com', 'approved', ME);
  });

  it('빼기는 묻고, 아니라면 그대로', async () => {
    vi.mocked(window.confirm).mockReturnValue(false);
    const c = shown();
    fireEvent.click(c.querySelector('[data-sp5-approved-toggle]')!);
    await act(async () => fireEvent.click(c.querySelector('[data-sp5-revoke="ok@example.com"]')!));
    expect(api.decideSp5).not.toHaveBeenCalled();
  });

  it('메일로 주기 - 소문자로, 틀린 메일·이미 승인은 안내만', async () => {
    const c = shown();
    const input = c.querySelector<HTMLInputElement>('[data-sp5-grant-email]')!;
    const give = async (v: string) => {
      fireEvent.change(input, { target: { value: v } });
      await act(async () => fireEvent.click(c.querySelector('[data-sp5-grant]')!));
    };
    await give('not-mail');
    await give('OK@example.com');
    expect(api.grantSp5).not.toHaveBeenCalled();
    await give(' New@Example.com ');
    expect(api.grantSp5).toHaveBeenCalledWith('new@example.com', ME);
  });
});

describe('승인 받기를 끈 동안 (P102 - 지금)', () => {
  it('누구나 쓴다는 한 줄만 - 목록을 듣지 않고 승인·빼기 단추가 없다', () => {
    sw.SP5_APPROVAL = false;
    const { container } = render(<Sp5AccessSection />);
    expect(container.querySelector('[data-sp5-open]')).toHaveTextContent('구글 계정이면 누구나');
    expect(api.push).toBeNull();
    expect(container.querySelector('[data-sp5-access-section]')).toBeNull();
    expect(container.querySelector('[data-sp5-revoke], [data-sp5-approve], [data-sp5-grant]')).toBeNull();
  });
});
