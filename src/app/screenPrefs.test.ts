import { describe, expect, it } from 'vitest';
import { migrateScreenCopy, screenDefaultsFor } from './screenPrefs';

describe('화면 배치 기본 - 기기 종류마다 (P99 12-20 사용자 결정 카드)', () => {
  it('휴대폰만 메모 라벨 칸 = 위 칩 줄 · 주간 수업 = 과목 칩, 나머지는 PC와 같다', () => {
    const pc = screenDefaultsFor('pc');
    const phone = screenDefaultsFor('mobile');
    expect([pc.memoNavAt, pc.weekLessons]).toEqual(['side', 'rows']);
    expect([phone.memoNavAt, phone.weekLessons]).toEqual(['top', 'chips']);
    expect({ ...phone, memoNavAt: pc.memoNavAt, weekLessons: pc.weekLessons }).toEqual(pc);
    // 월간 수업·빌드 번호는 그대로 (사용자가 고르지 않았다)
    expect([phone.monthLessons, phone.buildId]).toEqual(['chips', true]);
  });

  it('옛 사본(판 0)은 옛 기본과 같은 두 값만 걷는다 - 고른 값·다른 칸은 그대로', () => {
    expect(migrateScreenCopy({ memoNavAt: 'side', weekLessons: 'rows', cardTime: false, buildId: true }, 0)).toEqual({ cardTime: false, buildId: true });
    expect(migrateScreenCopy({ memoNavAt: 'top', weekLessons: 'chips' }, 0)).toEqual({ memoNavAt: 'top', weekLessons: 'chips' });
    // 판 1 사본은 건드리지 않는다 (새 판에서 고른 왼쪽 칸)
    expect(migrateScreenCopy({ memoNavAt: 'side', weekLessons: 'rows' }, 1)).toEqual({ memoNavAt: 'side', weekLessons: 'rows' });
    expect(migrateScreenCopy(null, 0)).toEqual({});
  });
});
