// 일정 칸 열기 (하루·주간·월간·년간·＋ 새로가 함께 쓴다). 창 목록의 쓰는 칸 'event'.
//
// - 새 일정 칸 = { sid, date } - 같은 공간·같은 날의 새 일정 칸이 열려 있으면 그 탭을 보인다.
// - 수정 칸 = { sid, date, id } - 같은 일정이면 그 탭(날짜는 보지 않는다 - 항목은 id로 찾는다, 원칙 2).
// - 저장한 새 일정 칸은 그 일정의 수정 칸이 된다(setParams로 id를 더한다 - 적은 것은 그대로 남는다).
import { closeWindow, getWindowDef, openWindow, useShownWindowPick, useWindows } from '../../app/windows';
import { showToast } from '../../app/toast';
import type { YMD } from '../../data/types';

export const EVENT_PANEL = 'event';

export interface EventPanelParams {
  /** 칸을 연 순간의 공간 - 저장은 여기에 (V4 규칙) */
  sid: string;
  /** 새 일정: 저장할 날. 수정: 연 날 */
  date: YMD;
  /** 고치는 일정 (없으면 새 일정) */
  id?: string;
  /** 새 일정 칸에 미리 적어 둘 글 (학사일정 '일정으로 담기' - P6-3) */
  draftText?: string;
  /** 새 일정 칸을 '🔁 반복' 줄을 편 채로 (단축키 '반복 일정' - MENU 3-8) */
  recur?: boolean;
  /** 연결 창의 '+ 새 00 만들어 연결' 쪽지 - 처음 저장하면 만든 항목을 연결 창에 돌려준다(links/open deliverLinkPick) */
  pickFor?: string;
  /**
   * 🔗 연결로 연 새 일정 칸 - 처음 저장하면 이 항목(일정·메모·수업)에 곧바로 잇는다(12-28 links/linkAdd - 메모 칸 linkTo와 같다).
   * 칸 위 '📝 새 메모' = 같은 항목에 이을 새 메모 칸, '기존 것 고르기' = 이 항목의 연결 창
   */
  linkTo?: { sid: string; id: string };
}

/** 같은 칸인가 - 새 칸은 날짜에 더해 잇는 항목도 같아야(🔗 연결 칸은 항목마다 따로, 그냥 새 칸과도 따로 - 메모 칸과 같다) */
export const sameEventPanel = (a: EventPanelParams, b: EventPanelParams) =>
  a.sid === b.sid && (a.id || b.id ? a.id === b.id : a.date === b.date && (a.linkTo?.id ?? null) === (b.linkTo?.id ?? null));

/** 연 창의 key (팝업창으로 열었으면 IN_POPUP, 못 열었으면 undefined) */
export function openEventPanel(params: EventPanelParams): number | undefined {
  if (!getWindowDef(EVENT_PANEL)) {
    showToast('🚧 아직 V5로 옮기지 않은 기능입니다.');
    return undefined;
  }
  return openWindow(EVENT_PANEL, params);
}

/** 이 일정을 고치던 칸을 모두 닫는다 (지웠을 때) */
export function closeEventPanelsFor(sid: string, id: string) {
  for (const w of useWindows.getState().windows) {
    const p = w.params as EventPanelParams | undefined;
    if (w.id === EVENT_PANEL && p?.sid === sid && p.id === id) closeWindow(w.key);
  }
}

/** 오른쪽에 보이는 수정 칸의 일정 id (목록에서 파란 테두리로 짚는다 - 탭으로 열려 있기만 한 것은 아니다, 10-21) */
export function useShownEventId(sid: string | null): string | null {
  return useShownWindowPick((w) => {
    const p = w.params as EventPanelParams;
    return w.id === EVENT_PANEL && p.id && p.sid === sid ? p.id : null;
  });
}

/** 오른쪽에 보이는 수정 칸의 '공간/일정 id' (겹쳐 본 다른 공간 일정을 짚는다 - P17-2) */
export const shownEventKey = (sid: string, id: string) => `${sid}/${id}`;
export function useShownEventKey(): string | null {
  return useShownWindowPick((w) => {
    const p = w.params as EventPanelParams;
    return w.id === EVENT_PANEL && p.id ? shownEventKey(p.sid, p.id) : null;
  });
}
