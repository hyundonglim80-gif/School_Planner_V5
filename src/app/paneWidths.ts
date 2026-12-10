// 화면 안 왼쪽 칸 폭 (P73-2 사용자 요청 '다른 화면에서도 통일성 있게 크기 조절') - 경계선(ui/WidthHandle)을 끌어 바꾼 폭(px).
// 이 기기에만(sp5-pane-widths) - 기기마다 화면이 달라 계정에 올리지 않는다(한눈에 비율 sp5-board·창 칸 폭 sp5-layout과 같다). null = 기본 폭.
//   memoNav = 메모 화면 왼쪽 라벨 칸(PC - 기본 11rem) · helpToc = 설명서 창 왼쪽 차례(넓은 창 - 기본 14rem)
//   dayTop = 하루 화면 위 칸(수업·일정)의 **높이** - 그 아래 메모 칸이 올라오고 내려간다(P73-3 사용자 '하루 페이지 메모 섹션도 한눈에처럼'). 기본 = 내용만큼
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type PaneKey = 'memoNav' | 'helpToc' | 'dayTop';

/** 끌 수 있는 폭(px) - 이보다 좁으면 라벨·차례 이름이 다 잘리고, 넓으면 본문이 모자란다 */
export const PANE_WIDTH_LIMITS: Record<PaneKey, { min: number; max: number }> = {
  memoNav: { min: 120, max: 420 },
  helpToc: { min: 140, max: 420 },
  dayTop: { min: 160, max: 2000 },
};

type PaneWidths = Record<PaneKey, number | null>;

const okWidth = (key: PaneKey, v: unknown): number | null => {
  const { min, max } = PANE_WIDTH_LIMITS[key];
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? Math.round(v) : null;
};

export const usePaneWidths = create<PaneWidths>()(
  persist((): PaneWidths => ({ memoNav: null, helpToc: null, dayTop: null }), {
    name: 'sp5-pane-widths',
    // 옛 값·손댄 값이 끌 수 있는 폭 밖이면 기본으로
    merge: (persisted, current) => {
      const p = (persisted ?? {}) as Partial<PaneWidths>;
      return { ...current, memoNav: okWidth('memoNav', p.memoNav), helpToc: okWidth('helpToc', p.helpToc), dayTop: okWidth('dayTop', p.dayTop) };
    },
  }),
);

/** 놓았을 때·키로 바꿨을 때 한 번 (끄는 동안은 WidthHandle이 CSS 변수만 바꾼다). null = 기본 폭 */
export function setPaneWidth(key: PaneKey, px: number | null) {
  usePaneWidths.setState({ [key]: px === null ? null : okWidth(key, px) });
}

export const usePaneWidth = (key: PaneKey) => usePaneWidths((s) => s[key]);
