import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import GridSplitHandle from './GridSplitHandle';

const cols = (m: number) => `${m}fr ${100 - m}fr`;

function setup(ratio = 50, onCommit = vi.fn()) {
  render(
    <div data-testid="grid" style={{ display: 'grid', padding: 0, columnGap: 0 }}>
      <GridSplitHandle name="g" axis="col" ratio={ratio} onCommit={onCommit} template={cols} gaps={0} minFirst={100} minSecond={100} label="시험 경계선" />
    </div>,
  );
  const grid = screen.getByTestId('grid');
  // jsdom은 자리를 재지 않는다 - 1000px 격자로 세운다
  grid.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 600, right: 1000, bottom: 600, x: 0, y: 0, toJSON: () => ({}) });
  Object.defineProperty(grid, 'clientWidth', { value: 1000 });
  return { grid, handle: screen.getByRole('separator'), onCommit };
}

describe('GridSplitHandle - 격자 칸 사이 경계선', () => {
  it('크기 조절 화살표 커서 · 읽어 주는 이름 · 지금 몫', () => {
    const { handle } = setup(25);
    expect(handle.className).toContain('cursor-col-resize');
    expect(handle.getAttribute('aria-valuenow')).toBe('25');
    expect(handle.getAttribute('aria-label')).toBe('시험 경계선');
    expect(handle.getAttribute('data-split-handle')).toBe('g');
  });

  it('끄는 동안은 격자 틀만 바꾸고 놓을 때 한 번 알린다', () => {
    const { grid, handle, onCommit } = setup(50);
    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientX: 500 });
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 300 });
    expect(grid.style.gridTemplateColumns).toBe('30fr 70fr');
    expect(onCommit).not.toHaveBeenCalled();
    fireEvent.pointerUp(handle, { pointerId: 1, clientX: 300 });
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith(30);
  });

  it('최소 크기를 넘어 끌면 거기서 멈춘다', () => {
    const { handle, onCommit } = setup(50);
    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientX: 500 });
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 10 });
    fireEvent.pointerUp(handle, { pointerId: 1, clientX: 10 });
    expect(onCommit).toHaveBeenCalledWith(10);
  });

  it('누르기만 하면 알리지 않고, 두 번 누르면 기본(null)', () => {
    const { handle, onCommit } = setup(50);
    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientX: 500 });
    fireEvent.pointerUp(handle, { pointerId: 1, clientX: 500 });
    expect(onCommit).not.toHaveBeenCalled();
    fireEvent.doubleClick(handle);
    expect(onCommit).toHaveBeenCalledWith(null);
  });

  it('키: 화살표 ±2% · 수식키와 함께면 듣지 않는다', () => {
    const { handle, onCommit } = setup(50);
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(onCommit).toHaveBeenLastCalledWith(52);
    onCommit.mockClear();
    fireEvent.keyDown(handle, { key: 'ArrowLeft', ctrlKey: true });
    expect(onCommit).not.toHaveBeenCalled();
  });
});
