// 📷 학생 사진 열기 (P79 사용자 요청 '수업에 그 학급 학생들의 사진을 볼 수 있는 버튼 - 전담이 수업하는 반 학생 이름을 빨리 찾게').
//   창 'classPhotos' = { classId?, at? }. 수업 카드 칩 '📷 사진'(P80 - 칩 줄에 늘)·N교시 수정 칸 '📷 사진'이 그 수업의 학급(features/lessons/lessonClass)으로 연다.
//   창은 하나 - 다시 열면 그 탭을 보이고 학급을 바꾼다(at). 학급을 주지 않으면 학급 화면에서 고른 학급 → 올해 학급.
import { showToast } from '../../app/toast';
import { getWindowDef, openWindow } from '../../app/windows';

export const CLASS_PHOTOS = 'classPhotos';

export interface ClassPhotosParams {
  classId?: string;
  /** 수업의 📷처럼 '사진을 보겠다'고 누른 자리 - 구글 연결이 끊겼으면 곧바로 이어 사진까지 (P80 사용자 '누르면 사진이 바로') */
  ask?: boolean;
  /** 연 때 - 다시 열면 학급을 다시 맞추고 찾기 칸을 비운다 */
  at?: number;
}

export function openClassPhotos(params: Omit<ClassPhotosParams, 'at'> = {}) {
  if (!getWindowDef(CLASS_PHOTOS)) return showToast('🚧 아직 V5로 옮기지 않은 기능입니다.');
  openWindow(CLASS_PHOTOS, { ...params, at: Date.now() });
}
