// 메모 화면 빈 칸 글 (P89-9) - 처음·즐겨찾기·다 끝냄·라벨
import { describe, expect, it } from 'vitest';
import { emptyText } from './memoEmpty';

const label = { labels: ['l1'], others: [] };

describe('메모 화면 빈 칸 글', () => {
  it('메모가 하나도 없으면 거르개와 상관없이 첫 메모 안내', () => {
    for (const f of ['all', 'fav', label] as const) expect(emptyText(f, 0, 0)).toContain('아직 메모가 없습니다');
  });
  it('즐겨찾기 · 다 끝냄(완료 칸 안내) · 라벨', () => {
    expect(emptyText('fav', 3, 0)).toContain('☆');
    expect(emptyText('all', 3, 3)).toBe('진행 중인 메모가 없습니다. 끝낸 메모는 아래 완료에 있습니다.');
    expect(emptyText(label, 3, 1)).toContain('고른 라벨의 진행 중인 메모가 없습니다');
    expect(emptyText(label, 3, 0)).toBe('고른 라벨이 붙은 메모가 없습니다.');
  });
});
