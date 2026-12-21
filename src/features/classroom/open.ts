// 📺 교실 화면 (P93-2 - 교사 관점 추천 기능 1·2) - 교실 TV·전자칠판에 띄워 학생과 함께 보는 화면 가득한 판.
//   학생이 봐도 되는 것만: 시계·지금 교시와 남은 시간·오늘 시간표·⏱️ 수업 타이머·📢 오늘 알림장(담임)·🎯 발표자 뽑기로 가기.
//   메모·일정·학생 특이사항·출결 이름은 없다(PLAN 5장 'P93 정한 것' ⓔ).
//   여는 곳: 하루 수업 머리줄 📺 · 단축키 '교실 화면'.
//   **PC = 브라우저 새 창**(P101 12-21 사용자 '독립창으로 띄워서 다른 모니터에') - 같은 앱을 주소 ?popout={"id":"classroom"}로 띄워
//   판 하나만 창 가득(app/PopoutShell). 다른 모니터(교실 TV)로 끌어 두고 전체 화면 · 자리·크기는 이 기기에 남는다(popupWindows).
//   이미 떠 있으면 그 창을 앞으로(타이머 그대로). 휴대폰·태블릿과 브라우저가 새 창을 막았을 때는 화면을 덮는 판(Shell이 열 때만 나눠 받는다).
//   창 목록 창이 아니다(사진·뽑기 크게 보기처럼 화면 가운데를 덮는다) - 이 파일은 data/session을 부르지 않는다.
import { useEffect } from 'react';
import { create } from 'zustand';
import { detectDeviceKind } from '../../app/deviceKind';
import { setShortcutAction } from '../../app/keys';
import { openPopupWindow, type PopupSize } from '../../app/popupWindows';

/** 새 창 주소의 창 id (?popout={"id":"classroom"}) - 창 목록에는 없다 */
export const CLASSROOM_POPOUT = 'classroom';

/** 새 창을 처음 여는 크기 (판이 두 줄로 서는 폭 - 그 뒤로는 옮겨 둔 자리·크기) */
export const CLASSROOM_POPUP_SIZE: PopupSize = { width: 1280, height: 800 };

export const useClassroom = create<{ open: boolean }>(() => ({ open: false }));

/** 교실 화면 열기 - PC는 새 창(못 띄우면 이 화면 안에), 휴대폰·태블릿은 화면을 덮는 판. 누른 일(click·키) 안에서 부른다 */
export function openClassroom() {
  if (detectDeviceKind() === 'pc' && openPopupWindow(CLASSROOM_POPOUT, undefined, () => true, CLASSROOM_POPUP_SIZE)) return;
  useClassroom.setState({ open: true });
}
export const closeClassroom = () => useClassroom.setState({ open: false });

/** 껍데기에서 한 번 - 단축키 '교실 화면' */
export function useClassroomShortcut() {
  useEffect(() => setShortcutAction('classroom', openClassroom), []);
}
