import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import InstallBanner from './InstallBanner';
import { installWay, isInAppBrowser, isIos, useInstall } from './install';

const CHROME_PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const KAKAO = 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36 KAKAOTALK 25.8.0';
const NAVER = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36 NAVER(inapp; search; 2000; 12.0.0)';

describe('installWay - 어떤 길로 설치하나', () => {
  it('설치한 앱으로 열렸으면 안내 없음', () => {
    expect(installWay({ canPrompt: true, standalone: true }, CHROME_PC)).toBeNull();
  });
  it('크롬이 설치 창을 줄 수 있으면 prompt', () => {
    expect(installWay({ canPrompt: true, standalone: false }, CHROME_PC)).toBe('prompt');
  });
  it('이미 설치했거나 설치를 지원하지 않는 PC 브라우저면 안내 없음', () => {
    expect(installWay({ canPrompt: false, standalone: false }, CHROME_PC)).toBeNull();
  });
  it('아이폰·아이패드(맥처럼 알리는 손가락 화면)는 ios', () => {
    expect(installWay({ canPrompt: false, standalone: false }, IPHONE)).toBe('ios');
    expect(installWay({ canPrompt: false, standalone: false }, IPAD, 5)).toBe('ios');
    expect(isIos(IPAD, 0)).toBe(false);
  });
  it('카카오톡·네이버 앱 안 브라우저는 inapp(설치 창보다 먼저)', () => {
    expect(isInAppBrowser(KAKAO)).toBe(true);
    expect(isInAppBrowser(NAVER)).toBe(true);
    expect(isInAppBrowser(CHROME_PC)).toBe(false);
    expect(installWay({ canPrompt: true, standalone: false }, KAKAO)).toBe('inapp');
  });
});

describe('InstallBanner', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    localStorage.clear();
    useInstall.setState({ canPrompt: false, standalone: false, hintOff: false });
  });

  it('설치 창을 줄 수 있으면 첫 화면에 단추, ✕ = 이 기기에서 다시 뜨지 않음', () => {
    useInstall.setState({ canPrompt: true, standalone: false, hintOff: false });
    const { container, rerender } = render(<InstallBanner place="shell" />);
    expect(container.querySelector('[data-install-banner="prompt"]')).not.toBeNull();
    expect(container.querySelector('[data-install-banner-go]')).not.toBeNull();
    fireEvent.click(container.querySelector('[data-install-banner-close]')!);
    rerender(<InstallBanner place="shell" />);
    expect(container.querySelector('[data-install-banner]')).toBeNull();
    expect(localStorage.getItem('sp5-install-hint-off')).toBe('1');
  });

  it('닫았어도 로그인 화면에는 뜬다(닫기 단추 없음)', () => {
    useInstall.setState({ canPrompt: true, standalone: false, hintOff: true });
    const { container } = render(<InstallBanner place="login" />);
    expect(container.querySelector('[data-install-banner="prompt"]')).not.toBeNull();
    expect(container.querySelector('[data-install-banner-close]')).toBeNull();
  });

  it('지원하지 않는 브라우저면 아무것도 그리지 않는다', () => {
    const { container } = render(<InstallBanner place="shell" />);
    expect(container.innerHTML).toBe('');
  });

  it('카카오톡 안이면 로그인 화면에 바깥 브라우저로 열기, 첫 화면에는 없음', () => {
    vi.stubGlobal('navigator', { ...navigator, userAgent: KAKAO, maxTouchPoints: 5 });
    const login = render(<InstallBanner place="login" />);
    expect(login.container.querySelector('[data-install-banner="inapp"]')).not.toBeNull();
    expect(login.container.querySelector('[data-install-banner-open]')).not.toBeNull();
    login.unmount();
    const shell = render(<InstallBanner place="shell" />);
    expect(shell.container.innerHTML).toBe('');
  });
});
