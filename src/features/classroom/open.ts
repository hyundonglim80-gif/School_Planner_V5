// 📺 교실 화면 (P93-2 - 교사 관점 추천 기능 1·2) - 교실 TV·전자칠판에 띄워 학생과 함께 보는 화면 가득한 판.
//   학생이 봐도 되는 것만: 시계·지금 교시와 남은 시간·오늘 시간표·⏱️ 수업 타이머·📢 오늘 알림장(담임)·🎯 발표자 뽑기로 가기.
//   메모·일정·학생 특이사항·출결 이름은 없다(PLAN 5장 'P93 정한 것' ⓔ).
//   여는 곳: 하루 수업 머리줄 📺 · 단축키 '교실 화면'. 판은 Shell이 열 때만 나눠 받는다(ClassroomScreen).
//   창 목록 창이 아니다(사진·뽑기 크게 보기처럼 화면 가운데를 덮는다) - 이 파일은 data/session을 부르지 않는다.
import { useEffect } from 'react';
import { create } from 'zustand';
import { setShortcutAction } from '../../app/keys';

export const useClassroom = create<{ open: boolean }>(() => ({ open: false }));

export const openClassroom = () => useClassroom.setState({ open: true });
export const closeClassroom = () => useClassroom.setState({ open: false });

/** 껍데기에서 한 번 - 단축키 '교실 화면' */
export function useClassroomShortcut() {
  useEffect(() => setShortcutAction('classroom', openClassroom), []);
}
