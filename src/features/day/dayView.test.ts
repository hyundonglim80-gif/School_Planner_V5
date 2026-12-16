import { describe, expect, it } from 'vitest';
import { defaultDayView, useDayView } from './dayView';

// P93-7 사용자 결정 카드 '목록을 기본으로' - 고른 적이 없으면 휴대폰 일정 칸만 목록
describe('하루 칸 보기 기본 (P93-7)', () => {
  it('휴대폰 일정 칸만 목록, 나머지는 카드', () => {
    expect(defaultDayView('events', true)).toBe('list');
    expect(defaultDayView('events', false)).toBe('card');
    expect(defaultDayView('lessons', true)).toBe('card');
    expect(defaultDayView('lessons', false)).toBe('card');
  });

  it("옛 판(0)의 'card'는 고른 것인지 몰라 기본으로 돌리고, 'list'는 남긴다", () => {
    const migrate = useDayView.persist.getOptions().migrate!;
    expect(migrate({ events: 'card', lessons: 'card' }, 0)).toEqual({});
    expect(migrate({ events: 'list', lessons: 'card' }, 0)).toEqual({ events: 'list' });
    expect(migrate({ events: 'card', lessons: 'list' }, 0)).toEqual({ lessons: 'list' });
  });
});
