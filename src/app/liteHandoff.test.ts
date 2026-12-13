// SPL5 → SP5 넘기기 맡김 (P87 고침 3 - app/liteHandoff): SPL5가 맡기고 SP5 로그인 주소로 · SP5는 한 번만 꺼낸다(features/auth/liteHandoff) · 낡거나 깨진 것은 버린다
import { afterEach, describe, expect, it, vi } from 'vitest';
import { canHandOff, handOffToSp5, hasLiteHandoff, HANDOFF_KEY, pageNav } from './liteHandoff';
import { HANDOFF_TTL_MS, takeLiteHandoff } from '../features/auth/liteHandoff';

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
});

describe('SPL5 → SP5 넘기기', () => {
  it('SP5 앱 파일(시험)에서는 넘기지 않는다 - 운영 사이트 안 SPL5만', () => {
    expect(canHandOff()).toBe(false);
  });

  it('맡기고 SP5 로그인 주소로 → SP5가 한 번만 꺼낸다 (새로고침에 다시 넘기지 않는다)', () => {
    const go = vi.spyOn(pageNav, 'assign').mockImplementation(() => {});
    expect(handOffToSp5('tok', 'me@school.kr')).toBe(true);
    expect(go).toHaveBeenCalledWith('/?sp5');
    expect(hasLiteHandoff()).toBe(true);
    const got = takeLiteHandoff();
    expect(got).toMatchObject({ token: 'tok', email: 'me@school.kr' });
    expect(hasLiteHandoff()).toBe(false);
    expect(takeLiteHandoff()).toBeNull();
  });

  it('토큰이 없으면 넘기지 않는다', () => {
    const go = vi.spyOn(pageNav, 'assign').mockImplementation(() => {});
    expect(handOffToSp5('', 'me@school.kr')).toBe(false);
    expect(go).not.toHaveBeenCalled();
    expect(hasLiteHandoff()).toBe(false);
  });

  it('맡긴 지 오래된 것(뒤로 가기로 다시 연 SP5)·깨진 것은 버린다', () => {
    const at = Date.parse('2026-12-13T10:00:00');
    sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({ token: 'tok', email: 'a@b.kr', at }));
    expect(takeLiteHandoff(at + HANDOFF_TTL_MS + 1)).toBeNull();
    expect(hasLiteHandoff()).toBe(false);
    sessionStorage.setItem(HANDOFF_KEY, '{망가진');
    expect(takeLiteHandoff(at)).toBeNull();
    sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({ email: 'a@b.kr', at }));
    expect(takeLiteHandoff(at)).toBeNull();
    sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({ token: 'tok', at }));
    expect(takeLiteHandoff(at + 1000)).toEqual({ token: 'tok', email: '', at });
  });
});
