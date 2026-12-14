// SP5 신청을 기다리는 기기 기억 (P89-8) - 문지기가 본 상태대로 적고 걷는다
import { afterEach, describe, expect, it } from 'vitest';
import { forgetSp5Asked, noteSp5Gate, rememberSp5Asked, sp5Asked, SP5_ASKED_KEY } from './sp5Asked';

afterEach(() => localStorage.clear());

describe('sp5Asked', () => {
  it('기다림 = 적기 · 거절·빠짐·승인 = 걷기 · 모름(상태 없음)은 그대로', () => {
    noteSp5Gate('a@b.kr', 'requested', 123);
    expect(sp5Asked()).toEqual({ email: 'a@b.kr', at: 123 });
    noteSp5Gate('a@b.kr', undefined);
    expect(sp5Asked()?.email).toBe('a@b.kr');
    for (const st of ['denied', 'revoked', 'approved']) {
      rememberSp5Asked('a@b.kr');
      noteSp5Gate('a@b.kr', st);
      expect(sp5Asked()).toBeNull();
    }
  });

  it('때를 모르면 0 · 메일이 아니거나 깨진 값은 없는 것으로', () => {
    rememberSp5Asked('a@b.kr');
    expect(sp5Asked()).toEqual({ email: 'a@b.kr', at: 0 });
    rememberSp5Asked('메일 아님');
    expect(sp5Asked()?.email).toBe('a@b.kr');
    localStorage.setItem(SP5_ASKED_KEY, '{깨짐');
    expect(sp5Asked()).toBeNull();
    localStorage.setItem(SP5_ASKED_KEY, JSON.stringify({ email: 3 }));
    expect(sp5Asked()).toBeNull();
    forgetSp5Asked();
    expect(localStorage.getItem(SP5_ASKED_KEY)).toBeNull();
  });
});
