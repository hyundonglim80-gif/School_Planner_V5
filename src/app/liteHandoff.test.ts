// SPL5 → SP5 넘기기 맡김 (P87 고침 3 - app/liteHandoff): SPL5가 맡기고 SP5 로그인 주소로 · SP5는 한 번만 꺼낸다(features/auth/liteHandoff) · 낡거나 깨진 것은 버린다
import { afterEach, describe, expect, it, vi } from 'vitest';
// 꺼내기(takeLiteHandoff)는 SP5 조각 - 그 시험은 features/auth/liteHandoff.test (Firebase를 흉내 내는 곳 - 여기서 부르면 진짜 Firebase가 뜬다)
import { canHandOff, handOffToSp5, hasLiteHandoff, pageNav } from './liteHandoff';

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
});

describe('SPL5 → SP5 넘기기', () => {
  it('SP5 앱 파일(시험)에서는 넘기지 않는다 - 운영 사이트 안 SPL5만', () => {
    expect(canHandOff()).toBe(false);
  });

  it('맡기고 SP5 로그인 주소로', () => {
    const go = vi.spyOn(pageNav, 'assign').mockImplementation(() => {});
    expect(handOffToSp5('tok', 'me@school.kr')).toBe(true);
    expect(go).toHaveBeenCalledWith('/?sp5');
    expect(hasLiteHandoff()).toBe(true);
  });

  it('토큰이 없으면 넘기지 않는다', () => {
    const go = vi.spyOn(pageNav, 'assign').mockImplementation(() => {});
    expect(handOffToSp5('', 'me@school.kr')).toBe(false);
    expect(go).not.toHaveBeenCalled();
    expect(hasLiteHandoff()).toBe(false);
  });
});
