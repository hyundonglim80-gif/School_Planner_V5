// 하루 수업·일정 칸 보기 - 카드 / 목록(한 줄에 하나) (11-25 메모 요청 #204 '수업과 일정도 메모와 같이 카드형식과 목록형식을 선택').
// 칸 머리 ☰/▦ 단추(DayViewToggle - 메모 화면 머리줄 단추와 같은 꼴)로 바꾸고, 칸마다 이 기기에 기억한다(메모 화면 memoView와 같게).
// 하루 화면과 한눈에 화면의 하루 칸이 같은 값을 쓴다(같은 부품). 목록 = 카드의 첫 줄만 한 줄로 - 누르기·완료 칩·▲▼·끌기는 카드와 같다.
// 고른 적이 없으면 기본 = 카드, **휴대폰 일정 칸만 목록**(12-16 P93-7 사용자 결정 카드 '목록을 기본으로' - 좁은 2열 카드에서
// 긴 일정 글이 4~5줄로 꺾이고 옆 카드도 같은 높이로 늘었다). 고른 값은 그대로 따른다.
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useIsMobile } from '../../ui/useIsMobile';

export type DayView = 'card' | 'list';
/** 칸 이름 - 일정 칸(DayEvents) · 수업 칸(DayLessons) */
export type DayViewPane = 'events' | 'lessons';

/** 고른 값 (고른 적이 없는 칸은 없다) */
export const useDayView = create<Partial<Record<DayViewPane, DayView>>>()(
  persist((): Partial<Record<DayViewPane, DayView>> => ({}), {
    name: 'sp5-day-view',
    version: 1,
    // 판 0은 고르지 않아도 'card'를 함께 적었다 - 그 'card'는 고른 것인지 모르니 기본으로 돌린다(휴대폰 일정 칸이 새 기본 목록을 따르게).
    // 'list'는 누가 골라야만 생기므로 남긴다.
    migrate: (old) => {
      const prev = (old ?? {}) as Partial<Record<DayViewPane, DayView>>;
      const next: Partial<Record<DayViewPane, DayView>> = {};
      for (const pane of ['events', 'lessons'] as const) if (prev[pane] === 'list') next[pane] = 'list';
      return next;
    },
  }),
);

/** 고른 적이 없을 때 - 휴대폰 일정 칸만 목록 */
export const defaultDayView = (pane: DayViewPane, phone: boolean): DayView => (pane === 'events' && phone ? 'list' : 'card');

/** 이 칸이 지금 쓰는 보기 */
export function useDayViewOf(pane: DayViewPane): DayView {
  const picked = useDayView((s) => s[pane]);
  const phone = useIsMobile();
  return picked ?? defaultDayView(pane, phone);
}

/** ☰/▦ - 지금 보기(now)의 반대를 고른 값으로 적는다 */
export const toggleDayView = (pane: DayViewPane, now: DayView) => useDayView.setState({ [pane]: now === 'card' ? 'list' : 'card' });

/**
 * 일정 칸의 '완료 n' 줄 접기 (12-18 P98 사용자 '완료된 일정을 아래로 내리고 필요시 완료된 일정이 있는 곳을 접을 수 있도록') -
 * 이 기기에 기억(하루 화면·한눈에 하루 칸이 같은 값), 처음은 펼침.
 */
export const useEventDoneFold = create<{ folded: boolean }>()(persist((): { folded: boolean } => ({ folded: false }), { name: 'sp5-event-done-fold' }));

/**
 * 일정 칸 맨 뒤 '📅 구글 캘린더 n' 줄 접기 (12-21 P107 사용자 '일정 하단의 구글 캘린더 섹션의 항목을 완료된 일정을 접는 것과 같이 접을 수 있게') -
 * 완료 줄과 따로, 이 기기에 기억(하루 화면·한눈에 하루 칸이 같은 값), 처음은 펼침.
 */
export const useGcalFold = create<{ folded: boolean }>()(persist((): { folded: boolean } => ({ folded: false }), { name: 'sp5-gcal-fold' }));
