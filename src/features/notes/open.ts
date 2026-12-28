// 메모·기록 쓰는 칸 열기 (하루 화면 기록 칸·메모 화면·＋ 새로·링크가 함께 쓴다). 창 목록의 쓰는 칸 'note'.
//
// - 새로 쓰는 칸 = { sid, date } - date가 있으면 그날 기록, null이면 메모. 같은 공간·같은 자리의 새 칸이 열려 있으면 그 탭을 보인다.
//   메모 화면 + 새 메모는 { sid, date: null, newDate: 오늘 } - 자리는 메모, 📅 날짜에 오늘이 미리 달린다(12-11).
// - 수정 칸 = { sid, date, id } - 같은 항목이면 그 탭(자리는 보지 않는다 - 항목은 id로 찾는다, 원칙 2).
//   있는 메모는 먼저 보기 칸(내용만 - 11-09 사용자 요청)으로 열리고 ✏️ 수정을 누르면 수정 칸. edit: true면 곧바로 수정 칸(카드 ✏️·연결 창 ✏️ 수정·남은 글).
// - 🔗 연결 칸 = { sid, date, linkTo } - 처음 저장하면 linkTo에 잇는다(P110 links/linkAdd). 잇는 항목마다 따로 탭.
// - 저장한 새 칸은 그 항목의 수정 칸이 된다(setParams로 id를 더한다 - 적은 것은 그대로 남는다). 메모·기록 모두 같은 칸이다(V4 EntryDrawer).
import { closeWindow, getWindowDef, openWindow, useShownWindowPick, useWindows } from '../../app/windows';
import { showToast } from '../../app/toast';
import type { YMD } from '../../data/types';

export const NOTE_PANEL = 'note';

export interface NotePanelParams {
  /** 칸을 연 순간의 공간 - 저장은 여기에 (V4 규칙) */
  sid: string;
  /** 새로 쓸 자리: 날짜면 그날 기록, null이면 메모. 수정 칸은 연 때의 자리(보이기만) */
  date: YMD | null;
  /**
   * 메모 자리(date null)의 새 칸에 미리 이어 둘 날짜 - 메모 화면 + 새 메모 = 오늘(12-11 사용자 요청, 칩 ×로 뺀다).
   * 자리는 메모 그대로(같은 탭·쓰던 글 보관·메모 화면 맨 위 차례)
   */
  newDate?: YMD;
  /** 고치는 항목 (없으면 새로) */
  id?: string;
  /** 있는 메모를 보기 칸 없이 곧바로 수정 칸으로 (11-09 - 같은 칸인지는 보지 않는다) */
  edit?: boolean;
  /** 새 칸에 미리 골라 둘 라벨 (라벨로 보기에서 고른 것 - P4-1) */
  labelIds?: string[];
  /** 새 칸에 미리 적어 둘 글 (공유받은 글 - P8-3) */
  draftText?: string;
  /** 공유받은 파일 - 칸에서 '드라이브에 올려 첨부'를 눌러야 올라간다 (P8-3) */
  draftFiles?: File[];
  /** 링크 연결 창의 '+ 새 00 만들어 연결' 쪽지 - 처음 저장하면 만든 항목을 연결 창에 돌려준다(links/open deliverLinkPick) */
  pickFor?: string;
  /**
   * 🔗 연결로 연 새 칸 - 처음 저장하면 이 항목(일정·메모·수업·진도 차시)에 곧바로 잇는다(P110 links/linkAdd).
   * 쪽지(pickFor)와 달리 글자라 팝업창으로도 옮겨 간다. 칸 위 '📌 새 일정' = 같은 항목에 이을 새 일정 칸, '기존 것 고르기' = 이 항목의 연결 창
   */
  linkTo?: { sid: string; id: string };
}

/** 같은 칸인가 - 새 칸은 자리(날짜)에 더해 잇는 항목도 같아야(🔗 연결 칸은 항목마다 따로, 그냥 새 칸과도 따로 - P110) */
export const sameNotePanel = (a: NotePanelParams, b: NotePanelParams) =>
  a.sid === b.sid &&
  (a.id || b.id ? a.id === b.id : (a.date ?? null) === (b.date ?? null) && (a.linkTo?.id ?? null) === (b.linkTo?.id ?? null));

/** 연 창의 key (팝업창으로 열었으면 IN_POPUP, 못 열었으면 undefined - 🔗 연결 칸 위 단추가 빈 칸을 닫을지 본다) */
export function openNotePanel(params: NotePanelParams): number | undefined {
  if (!getWindowDef(NOTE_PANEL)) {
    showToast('🚧 아직 V5로 옮기지 않은 기능입니다.');
    return undefined;
  }
  return openWindow(NOTE_PANEL, params);
}

/** 이 항목을 고치던 칸을 모두 닫는다 (지웠을 때) */
export function closeNotePanelsFor(sid: string, id: string) {
  for (const w of useWindows.getState().windows) {
    const p = w.params as NotePanelParams | undefined;
    if (w.id === NOTE_PANEL && p?.sid === sid && p.id === id) closeWindow(w.key);
  }
}

/** 오른쪽에 보이는 수정 칸의 항목 id (카드를 파란 테두리로 짚는다 - 탭으로 열려 있기만 한 것은 아니다, 10-21) */
export function useShownNoteId(sid: string | null): string | null {
  return useShownWindowPick((w) => {
    const p = w.params as NotePanelParams;
    return w.id === NOTE_PANEL && p.id && p.sid === sid ? p.id : null;
  });
}

// ── 그날 기록 보기 (주간·월간·년간 날짜 옆 📝 n - 창 'dayNotes') ──
export const DAY_NOTES = 'dayNotes';

export interface DayNotesParams {
  sid: string;
  date: YMD;
}

export const sameDayNotes = (a: DayNotesParams, b: DayNotesParams) => a.sid === b.sid && a.date === b.date;

export function openDayNotes(params: DayNotesParams) {
  if (getWindowDef(DAY_NOTES)) openWindow(DAY_NOTES, params);
}
