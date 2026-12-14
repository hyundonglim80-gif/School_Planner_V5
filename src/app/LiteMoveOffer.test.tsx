// SP5 '이 기기의 SPL5 자료' 안내 창 (P89-2): 몇 개인지 · 옮기기 = 옮기고 기억 'done' · 옮기지 않기 = 기억 'no' · 나중에 = 기억 없음 · 옮길 것 없으면 그리지 않고 닫는다
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import LiteMoveOffer from './LiteMoveOffer';
import { liteMoveDecided } from './liteMoveAsk';

const api = vi.hoisted(() => ({ found: null as unknown, move: vi.fn() }));
vi.mock('../features/backup/liteMove', () => ({
  readLiteToMove: () => Promise.resolve(api.found),
  moveLiteToSp5: api.move,
}));

const q = (s: string) => document.querySelector<HTMLElement>(s);
const FILE = { version: 'SP5-BACKUP', sid: 'u_lite', colls: {} };

afterEach(() => {
  cleanup();
  localStorage.clear();
  api.found = null;
  api.move.mockReset();
});

describe("SP5 '이 기기의 SPL5 자료' 안내 창 (P89-2)", () => {
  it('옮길 것이 없으면 그리지 않고 닫는다 (기억 없음)', async () => {
    const onClose = vi.fn();
    render(<LiteMoveOffer uid="me" sid="u_me" onClose={onClose} />);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(q('[data-lite-move]')).toBeNull();
    expect(liteMoveDecided('me')).toBe(false);
  });

  it('몇 개인지 보이고 · 옮기기 = 개인 공간에 넣고 기억 done · 닫는다', async () => {
    api.found = { file: FILE, text: '일정 3 · 날짜 메모 2' };
    api.move.mockResolvedValue('일정 3 · 날짜 메모 2');
    const onClose = vi.fn();
    render(<LiteMoveOffer uid="me" sid="u_me" onClose={onClose} />);
    await waitFor(() => expect(q('[data-lite-move-count]')?.textContent).toBe('일정 3 · 날짜 메모 2'));
    fireEvent.click(q('[data-lite-move-go]')!);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(api.move).toHaveBeenCalledWith('u_me', FILE, expect.any(Function));
    expect(localStorage.getItem('sp5-lite-move:me')).toBe('done');
  });

  it('옮기다 실패하면 창이 남고 기억하지 않는다', async () => {
    api.found = { file: FILE, text: '일정 1' };
    api.move.mockRejectedValue(new Error('offline'));
    const onClose = vi.fn();
    render(<LiteMoveOffer uid="me" sid="u_me" onClose={onClose} />);
    await waitFor(() => expect(q('[data-lite-move-go]')).not.toBeNull());
    fireEvent.click(q('[data-lite-move-go]')!);
    await waitFor(() => expect((q('[data-lite-move-go]') as HTMLButtonElement).disabled).toBe(false));
    expect(onClose).not.toHaveBeenCalled();
    expect(liteMoveDecided('me')).toBe(false);
  });

  it('옮기지 않기 = 기억 no (다시 묻지 않는다) · 나중에 = 기억 없음', async () => {
    api.found = { file: FILE, text: '일정 1' };
    const first = vi.fn();
    const a = render(<LiteMoveOffer uid="me" sid="u_me" onClose={first} />);
    await waitFor(() => expect(q('[data-lite-move-later]')).not.toBeNull());
    fireEvent.click(q('[data-lite-move-later]')!);
    expect(first).toHaveBeenCalled();
    expect(liteMoveDecided('me')).toBe(false);
    a.unmount();
    const second = vi.fn();
    render(<LiteMoveOffer uid="me" sid="u_me" onClose={second} />);
    await waitFor(() => expect(q('[data-lite-move-no]')).not.toBeNull());
    fireEvent.click(q('[data-lite-move-no]')!);
    expect(second).toHaveBeenCalled();
    expect(localStorage.getItem('sp5-lite-move:me')).toBe('no');
    expect(api.move).not.toHaveBeenCalled();
  });
});
