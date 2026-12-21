// 📺 교실 화면 열기 (P101 - 12-21 사용자 '독립창으로 띄워서 다른 모니터에'): PC = 브라우저 새 창 · 휴대폰·태블릿·막혔을 때 = 화면을 덮는 판.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { popupFeatures, resetPopupWindowsForTest } from '../../app/popupWindows';
import { readPopoutSpec } from '../../ui/popout';
import { CLASSROOM_POPOUT, CLASSROOM_POPUP_SIZE, closeClassroom, openClassroom, useClassroom } from './open';

const device = vi.hoisted(() => ({ kind: 'pc' as 'pc' | 'mobile' }));
vi.mock('../../app/deviceKind', () => ({ detectDeviceKind: () => device.kind }));

/** window.open이 돌려줄 빈 새 창 흉내 */
function fakePopup() {
  const win = {
    closed: false,
    location: { href: 'about:blank', replace: vi.fn() },
    document: { title: '', body: { style: {}, textContent: '' } },
    focus: vi.fn(),
    postMessage: vi.fn(),
  };
  const open = vi.spyOn(window, 'open').mockReturnValue(win as unknown as Window);
  return { win, open };
}

const activate = (isActive: boolean) => Object.defineProperty(navigator, 'userActivation', { value: { isActive }, configurable: true });

afterEach(() => {
  closeClassroom();
  resetPopupWindowsForTest();
  localStorage.clear();
  device.kind = 'pc';
  vi.restoreAllMocks();
});

describe('교실 화면 열기', () => {
  it('PC = 새 창에 교실 화면 주소 (이 화면에는 판을 띄우지 않는다)', () => {
    activate(true);
    const { win, open } = fakePopup();
    openClassroom();
    expect(open).toHaveBeenCalledTimes(1);
    expect(String(open.mock.calls[0][2])).toContain(`width=${CLASSROOM_POPUP_SIZE.width}`);
    const url = new URL(String(win.location.replace.mock.calls[0][0]));
    expect(readPopoutSpec(url.search)?.id).toBe(CLASSROOM_POPOUT);
    expect(useClassroom.getState().open).toBe(false);
  });

  it('이미 띄운 새 창이 있으면 또 띄우지 않고 앞으로 (타이머 그대로)', () => {
    activate(true);
    const { win, open } = fakePopup();
    openClassroom();
    openClassroom();
    expect(open).toHaveBeenCalledTimes(1);
    expect(win.location.replace).toHaveBeenCalledTimes(1);
    expect(win.focus).toHaveBeenCalledTimes(2);
  });

  it('브라우저가 새 창을 막으면 이 화면 안에 판', () => {
    activate(true);
    vi.spyOn(window, 'open').mockReturnValue(null);
    openClassroom();
    expect(useClassroom.getState().open).toBe(true);
  });

  it('방금 누르지 않았으면(막힐 테니) 열어 보지 않고 이 화면 안에 판', () => {
    activate(false);
    const { open } = fakePopup();
    openClassroom();
    expect(open).not.toHaveBeenCalled();
    expect(useClassroom.getState().open).toBe(true);
  });

  it('휴대폰·태블릿 = 화면을 덮는 판 (새 창이 없다)', () => {
    device.kind = 'mobile';
    activate(true);
    const { open } = fakePopup();
    openClassroom();
    expect(open).not.toHaveBeenCalled();
    expect(useClassroom.getState().open).toBe(true);
  });
});

describe('새 창 자리', () => {
  it('처음 = 준 크기로 큰 창 가운데, 화면보다 크면 화면만큼', () => {
    vi.spyOn(window.screen, 'availWidth', 'get').mockReturnValue(1920);
    vi.spyOn(window.screen, 'availHeight', 'get').mockReturnValue(1040);
    const f = popupFeatures(CLASSROOM_POPOUT, { width: 99999, height: 600 });
    expect(f).toContain('width=1920,');
    expect(f).toContain('height=600,');
    expect(popupFeatures(CLASSROOM_POPOUT, { width: 1280, height: 5000 })).toContain('width=1280,height=1040,');
  });

  it('옮겨 둔 자리가 있으면 그 자리·크기 (다른 모니터에 둔 창)', () => {
    localStorage.setItem('sp5-popup-rects', JSON.stringify({ [CLASSROOM_POPOUT]: { x: 1920, y: 0, w: 1600, h: 900 } }));
    expect(popupFeatures(CLASSROOM_POPOUT, CLASSROOM_POPUP_SIZE)).toBe('popup=yes,width=1600,height=900,left=1920,top=0');
  });
});
