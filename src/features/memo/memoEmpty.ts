// 메모 화면 진행 칸이 비었을 때 글 (P89-9 - MemoScreen)
import type { MemoFilter } from '../notes/labelFilter';

/**
 * 진행 칸이 비었을 때 글 (P89-9 - 메모가 하나도 없는데 '조건에 맞는 메모가 없습니다'가 떠 거르개를 잘못 고른 줄 알았다):
 * 처음(메모 0) = 첫 메모 안내 · 즐겨찾기 = ☆ 안내 · 다 끝냈다 = 완료 칸 · 라벨 = 고른 라벨
 */
export function emptyText(current: MemoFilter, total: number, doneShown: number): string {
  if (total === 0) return '아직 메모가 없습니다. 위 + 새 메모로 첫 메모를 적어 보세요.';
  if (current === 'fav') return '즐겨찾기한 메모가 없습니다. 메모의 ☆를 눌러 놓으면 여기 모입니다.';
  if (doneShown > 0) return current === 'all' ? '진행 중인 메모가 없습니다. 끝낸 메모는 아래 완료에 있습니다.' : '고른 라벨의 진행 중인 메모가 없습니다. 끝낸 메모는 아래 완료에 있습니다.';
  return current === 'all' ? '진행 중인 메모가 없습니다.' : '고른 라벨이 붙은 메모가 없습니다.';
}
