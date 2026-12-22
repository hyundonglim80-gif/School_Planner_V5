// 한눈에 달 칸 목록 - 맞출 날(오늘)의 줄이 목록 가운데쯤 오게 저절로 스크롤 (P109 12-22 사용자 요청 - 줄이 많으면 오늘 일정이 아래로 넘어가 안 보였다).
//   맞추는 때: 처음 그릴 때 · 줄이 바뀔 때(받기·구글 일정이 늦게 와도) · 목록 높이가 바뀔 때(화면 높이 맞춤·경계선) · 맞출 날이 바뀔 때.
//   사용자가 목록을 만지면(휠·누르기·손가락·키) 그 달이 바뀌거나 날이 넘어갈 때(resetKey)까지 더 맞추지 않는다 -
//   줄을 눌러 완료하거나 일정을 고쳐 줄이 바뀌어도 보던 자리가 튀지 않는다. 날 묶음은 줄의 data-board-month-day로 찾는다.
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { centerScrollTop } from './monthList';

const TOUCH = ['wheel', 'pointerdown', 'touchstart', 'keydown'] as const;

/**
 * @param on 목록이 제 안에서 스크롤하는 모양(화면 높이 맞춤)일 때만 - 쌓은 모양은 화면이 스크롤해 건드리지 않는다
 * @param anchor 맞출 날 - 없으면 맨 위
 * @param resetKey 바뀌면 '만졌음'을 지우고 다시 맞춘다 (보는 달·오늘)
 * @param content 줄이 바뀌면 다시 맞춘다 (그린 줄 목록)
 */
export function useCenterDay(listRef: RefObject<HTMLElement | null>, on: boolean, anchor: string | null, resetKey: string, content: unknown) {
  const touched = useRef(false);
  // 맞추는 effect보다 먼저 (같은 그리기에서 차례대로 돈다)
  useLayoutEffect(() => {
    touched.current = false;
  }, [resetKey]);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!on || !list) return;
    const center = () => {
      if (touched.current || !list.isConnected) return;
      const base = list.getBoundingClientRect().top + list.clientTop - list.scrollTop;
      const rows = Array.from(list.querySelectorAll<HTMLElement>('[data-board-month-day]'), (e) => {
        const b = e.getBoundingClientRect();
        return { day: e.dataset.boardMonthDay ?? '', top: b.top - base, bottom: b.bottom - base };
      });
      list.scrollTop = anchor ? centerScrollTop(rows, anchor, list.clientHeight) : 0;
    };
    center();
    const touch = () => {
      touched.current = true;
    };
    for (const t of TOUCH) list.addEventListener(t, touch, { passive: true });
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(center);
    ro?.observe(list);
    return () => {
      ro?.disconnect();
      for (const t of TOUCH) list.removeEventListener(t, touch);
    };
  }, [listRef, on, anchor, resetKey, content]);
}
