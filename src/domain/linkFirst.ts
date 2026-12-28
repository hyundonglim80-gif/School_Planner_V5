// 🔗 연결 단추를 누르면 먼저 열 것 (12-28 사용자 - '링크 추가'를 '연결'로, 환경설정에서 메모·일정·수업·고르는 창을 고른다).
//   note = 이을 새 메모 칸(기본 - P110 그대로) · event = 이을 새 일정 칸 · lesson = 연결 창 🏫 수업 탭(있는 수업 고르기) · choose = 고르는 창.
//   그 자리에서 이을 수 없는 것(수업 → 수업, 진도 차시 → 일정·수업)을 골라 두면 새 메모 - features/links/linkAdd linkFirstFor.
//   계정에 하나(app/prefs common.linkFirst) - 사람을 따른다.

export type LinkFirst = 'note' | 'event' | 'lesson' | 'choose';

export const LINK_FIRST_VALUES: readonly LinkFirst[] = ['note', 'event', 'lesson', 'choose'];

export const DEFAULT_LINK_FIRST: LinkFirst = 'note';
