import { beforeEach, describe, expect, it } from 'vitest';
import { setPaneWidth, usePaneWidths } from './paneWidths';

beforeEach(() => {
  localStorage.clear();
  usePaneWidths.setState({ memoNav: null, helpToc: null, dayTop: null });
});

describe('화면 안 왼쪽 칸 폭 (이 기기에만 - sp5-pane-widths)', () => {
  it('처음은 기본 폭(null)', () => {
    expect(usePaneWidths.getState()).toMatchObject({ memoNav: null, helpToc: null });
  });

  it('끌어 바꾼 폭을 정수로 남기고, null이면 기본으로', () => {
    setPaneWidth('memoNav', 233.6);
    expect(usePaneWidths.getState().memoNav).toBe(234);
    expect(JSON.parse(localStorage.getItem('sp5-pane-widths')!).state.memoNav).toBe(234);
    setPaneWidth('memoNav', null);
    expect(usePaneWidths.getState().memoNav).toBeNull();
  });

  it('하루 화면 위 칸 높이(dayTop)도 같은 곳에 - 160~2000px', () => {
    setPaneWidth('dayTop', 300);
    expect(usePaneWidths.getState().dayTop).toBe(300);
    setPaneWidth('dayTop', 100);
    expect(usePaneWidths.getState().dayTop).toBeNull();
  });

  it('끌 수 있는 폭 밖의 값은 기본으로', async () => {
    setPaneWidth('helpToc', 5000);
    expect(usePaneWidths.getState().helpToc).toBeNull();
    localStorage.setItem('sp5-pane-widths', JSON.stringify({ state: { memoNav: 10, helpToc: 200 }, version: 0 }));
    await usePaneWidths.persist.rehydrate();
    expect(usePaneWidths.getState()).toMatchObject({ memoNav: null, helpToc: 200 });
  });
});
