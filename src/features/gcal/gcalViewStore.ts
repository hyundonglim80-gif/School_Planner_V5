// 구글 캘린더 겹쳐 그리기 켜고 끄기 - 이 기기에(sp5-gcal-view, 기본 켬 - 겹친 공간 기억(P17)과 같다).
//   고르는 곳 = 환경설정 보기 탭 '📅 구글 캘린더 겹쳐 보기'의 '이 기기에서 보이기'·값 단축키 opt.gcalView(P107 12-21 -
//   전에는 둘째 줄 토글 '📅 구글'이었다. 사용자 '상단 두번째 줄 왼쪽에 있는 구글 버튼은 없어도 될 것 같고'로 걷었다).
//   서버·세션을 부르지 않는다(app/optionShortcuts가 부른다 - 부품 시험이 Firebase를 띄우지 않게).
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useGcalView = create<{ on: boolean }>()(persist((): { on: boolean } => ({ on: true }), { name: 'sp5-gcal-view' }));

export const setGcalShown = (on: boolean) => useGcalView.setState({ on });
