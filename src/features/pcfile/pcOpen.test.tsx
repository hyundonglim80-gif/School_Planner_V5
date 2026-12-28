// 💻 PC 파일 줄 누르기 (P113-2) - 늘 위치 복사, 도우미를 깐 윈도우 PC만 도우미 주소로 간다
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { setPcHelper } from '../../app/pcHelper';
import { fileAnchorProps } from './pcOpen';

const toast = vi.hoisted(() => ({ info: [] as string[], error: [] as string[] }));
vi.mock('../../app/toast', () => ({ showToast: (m: string) => void toast.info.push(m), showErrorToast: (m: string) => void toast.error.push(m) }));
const kind = vi.hoisted(() => ({ v: 'pc' as 'pc' | 'mobile' }));
vi.mock('../../app/deviceKind', () => ({ detectDeviceKind: () => kind.v }));

const pc = { url: 'sp5file:C%3A%5Ca.hwp', link: 'pc' as const, path: 'C:\\a.hwp' };
let written: string[] = [];
const ua = navigator.userAgent;

beforeEach(() => {
  written = [];
  toast.info = [];
  toast.error = [];
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn(async (t: string) => void written.push(t)) } });
  Object.defineProperty(navigator, 'userAgent', { configurable: true, value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131' });
});
afterEach(() => {
  setPcHelper(false);
  kind.v = 'pc';
  Object.defineProperty(navigator, 'userAgent', { configurable: true, value: ua });
  document.body.innerHTML = '';
});

function click(file: Parameters<typeof fileAnchorProps>[0], before?: () => void) {
  render(<a {...fileAnchorProps(file, before)}>줄</a>);
  const ev = new MouseEvent('click', { bubbles: true, cancelable: true });
  fireEvent(document.querySelector('a')!, ev);
  return ev.defaultPrevented;
}

describe('PC 파일 줄', () => {
  it('도우미가 없으면 주소로 가지 않고 위치만 복사 · 탐색기 주소 칸 안내', async () => {
    expect(click(pc)).toBe(true);
    await vi.waitFor(() => expect(toast.info).toHaveLength(1));
    expect(written).toEqual(['C:\\a.hwp']);
    expect(toast.info[0]).toContain('탐색기 주소 칸');
  });

  it('도우미를 깐 윈도우 PC = 도우미 주소로 (새 탭 없이) + 위치도 복사', async () => {
    setPcHelper(true);
    const before = vi.fn();
    expect(click(pc, before)).toBe(false);
    expect(before).toHaveBeenCalledTimes(1);
    expect(document.querySelector('a')!.getAttribute('target')).toBeNull();
    expect(document.querySelector('a')!.getAttribute('href')).toBe(pc.url);
    await vi.waitFor(() => expect(toast.info[0]).toContain('도우미로 엽니다'));
    expect(written).toEqual(['C:\\a.hwp']);
  });

  it('휴대폰은 도우미를 켰어도 열지 않는다 - 그 PC에서만 열린다고', async () => {
    setPcHelper(true);
    kind.v = 'mobile';
    expect(click(pc)).toBe(true);
    await vi.waitFor(() => expect(toast.info[0]).toContain('그 파일이 있는 윈도우 PC에서만'));
  });

  it('PC 파일이 아닌 첨부는 새 탭', () => {
    expect(click({ url: 'https://school.kr/', link: 'url' })).toBe(false);
    expect(document.querySelector('a')!.getAttribute('target')).toBe('_blank');
  });
});
