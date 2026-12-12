// SPL5 이 기기 구글 계정 메일 (P87): 메일 꼴만 적는다 · 빈 값 = 지운다 · 같은 탭은 바로, 다른 탭은 storage로 알린다
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LITE_GOOGLE_EMAIL_KEY, liteGoogleEmail, onOtherTabGoogleAccount, setLiteGoogleEmail } from './liteAccount';

afterEach(() => localStorage.clear());

describe('이 기기 구글 계정 메일', () => {
  it('P66-3 hint 자리 그대로 - 전에 로그인한 기기는 곧바로 보인다', () => {
    localStorage.setItem('sp5-lite-google-email', 'me@school.kr');
    expect(LITE_GOOGLE_EMAIL_KEY).toBe('sp5-lite-google-email');
    expect(liteGoogleEmail()).toBe('me@school.kr');
  });

  it('메일 꼴만 적고, 빈 값은 지운다 (로그아웃)', () => {
    setLiteGoogleEmail('me@school.kr');
    expect(liteGoogleEmail()).toBe('me@school.kr');
    setLiteGoogleEmail(undefined);
    setLiteGoogleEmail('메일 아님');
    expect(liteGoogleEmail()).toBe('me@school.kr');
    setLiteGoogleEmail('');
    expect(liteGoogleEmail()).toBe('');
    expect(localStorage.getItem(LITE_GOOGLE_EMAIL_KEY)).toBeNull();
  });

  it('다른 탭이 바꾸면 알린다 (다른 열쇠는 듣지 않는다)', () => {
    const cb = vi.fn();
    const off = onOtherTabGoogleAccount(cb);
    window.dispatchEvent(new StorageEvent('storage', { key: 'sp5-app', newValue: 'lite' }));
    expect(cb).not.toHaveBeenCalled();
    window.dispatchEvent(new StorageEvent('storage', { key: LITE_GOOGLE_EMAIL_KEY, newValue: 'b@school.kr' }));
    expect(cb).toHaveBeenCalledTimes(1);
    off();
    window.dispatchEvent(new StorageEvent('storage', { key: LITE_GOOGLE_EMAIL_KEY, newValue: null }));
    expect(cb).toHaveBeenCalledTimes(1);
  });
});
