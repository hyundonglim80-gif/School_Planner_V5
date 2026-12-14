// 알림을 맞출 때 '이 기기 알림' 한 줄 (P89-4) - 켜짐이면 없음 · 꺼짐 = 한 줄 + 켜기 · 막힘·아이폰 설치·안 되는 브라우저 = 까닭만 · SPL5 = 앱을 열어 둔 동안만
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { showErrorToast, showToast } from '../../app/toast';
import { enablePush, readPushState, type PushState } from '../../data/push';
import PushHint from './PushHint';

const flags = vi.hoisted(() => ({ lite: false }));
vi.mock('../../data/lite', async (orig) => ({
  ...(await orig<typeof import('../../data/lite')>()),
  get LITE() {
    return flags.lite;
  },
}));
vi.mock('../../data/push', () => ({ readPushState: vi.fn(), enablePush: vi.fn() }));
vi.mock('../../app/toast', async (orig) => ({ ...(await orig<typeof import('../../app/toast')>()), showToast: vi.fn(), showErrorToast: vi.fn() }));

const hint = () => document.querySelector<HTMLElement>('[data-push-hint]');
const onButton = () => document.querySelector<HTMLButtonElement>('[data-push-hint-on]');
const settle = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });

let state: PushState = 'off';
beforeEach(() => {
  flags.lite = false;
  state = 'off';
  vi.mocked(readPushState).mockImplementation(async () => state);
  vi.mocked(enablePush).mockReset();
  vi.mocked(showToast).mockReset();
  vi.mocked(showErrorToast).mockReset();
});
afterEach(cleanup);

describe('PushHint', () => {
  it('이 기기 알림이 켜져 있으면 아무것도 그리지 않는다', async () => {
    state = 'on';
    render(<PushHint />);
    await settle();
    expect(hint()).toBeNull();
  });

  it('꺼져 있으면 한 줄 + [이 기기 알림 켜기] - 누르면 그 자리에서 켜고 줄이 사라진다', async () => {
    vi.mocked(enablePush).mockImplementation(async () => {
      state = 'on';
    });
    render(<PushHint />);
    await waitFor(() => expect(hint()?.dataset.pushHint).toBe('off'));
    expect(hint()!.textContent).toContain('앱을 닫으면 알림이 오지 않습니다');
    fireEvent.click(onButton()!);
    // 두 번 눌러도 한 번만 켠다 (단추를 끄지 않고 막는다 - 초점이 빠지지 않게)
    fireEvent.click(onButton()!);
    expect(onButton()!.disabled).toBe(false);
    await waitFor(() => expect(hint()).toBeNull());
    expect(enablePush).toHaveBeenCalledTimes(1);
    expect(showToast).toHaveBeenCalledWith(expect.stringContaining('앱을 닫아도 알려 줍니다'));
  });

  it('한 줄이 둘이면(일정 칸 + ⏰ 창) 하나에서 켜도 둘 다 사라진다', async () => {
    vi.mocked(enablePush).mockImplementation(async () => {
      state = 'on';
    });
    render(
      <>
        <PushHint />
        <PushHint />
      </>,
    );
    await waitFor(() => expect(document.querySelectorAll('[data-push-hint=off]')).toHaveLength(2));
    fireEvent.click(document.querySelectorAll<HTMLButtonElement>('[data-push-hint-on]')[1]);
    await waitFor(() => expect(hint()).toBeNull());
  });

  it('켜지 못하면 까닭을 알리고 줄은 남는다', async () => {
    vi.mocked(enablePush).mockRejectedValue(new Error('알림이 허용되지 않았습니다.'));
    render(<PushHint />);
    await waitFor(() => expect(onButton()).not.toBeNull());
    fireEvent.click(onButton()!);
    await waitFor(() => expect(showErrorToast).toHaveBeenCalledWith('알림이 허용되지 않았습니다.', expect.any(Error)));
    expect(hint()?.dataset.pushHint).toBe('off');
    expect(onButton()).not.toBeNull();
  });

  it.each([
    ['blocked', '설정의 사이트 알림에서 허용'],
    ['ios-install', '홈 화면에 추가'],
    ['unsupported', '앱을 열어 둔 동안만'],
  ] as const)('%s면 까닭 한 줄만 (켜기 단추 없음)', async (s, text) => {
    state = s;
    render(<PushHint />);
    await waitFor(() => expect(hint()?.dataset.pushHint).toBe(s));
    expect(hint()!.textContent).toContain(text);
    expect(onButton()).toBeNull();
  });

  it('SPL5는 서버 알림이 없어 기기 상태를 읽지 않고 "앱을 열어 둔 동안만"', async () => {
    flags.lite = true;
    render(<PushHint />);
    await settle();
    expect(hint()?.dataset.pushHint).toBe('lite');
    expect(hint()!.textContent).toContain('앱(이 탭)을 열어 둔 동안만');
    expect(readPushState).not.toHaveBeenCalled();
  });
});
