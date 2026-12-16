import { describe, expect, it } from 'vitest';
import { clampTimerMinutes, classroomNowLine, timerText } from './classroom';

const name = (n: number) => `${n}교시`;
const subject = (n: number) => (n === 3 ? '5-2 과학' : '');

describe('교실 화면 지금 한 줄', () => {
  it('교시 시각이 없으면 빈 글', () => expect(classroomNowLine(null, name, subject)).toBe(''));
  it('수업 중', () => expect(classroomNowLine({ kind: 'during', period: 3, minutesLeft: 18 }, name, subject)).toBe('3교시 5-2 과학 · 18분 남음'));
  it('쉬는 시간', () => expect(classroomNowLine({ kind: 'break', next: 4, minutes: 7 }, name, subject)).toBe('쉬는 시간 · 다음 4교시 7분 뒤'));
  it('첫 교시 전', () => expect(classroomNowLine({ kind: 'before', next: 1, minutes: 12 }, name, subject)).toBe('1교시 12분 뒤 시작'));
  it('수업 끝', () => expect(classroomNowLine({ kind: 'after' }, name, subject)).toBe('오늘 수업이 끝났습니다'));
});

describe('타이머 글자', () => {
  it('분:초, 올림', () => {
    expect(timerText(5 * 60_000)).toBe('5:00');
    expect(timerText(245_000)).toBe('4:05');
    expect(timerText(200)).toBe('0:01');
    expect(timerText(0)).toBe('0:00');
    expect(timerText(-3000)).toBe('0:00');
  });
  it('분은 1~99', () => {
    expect(clampTimerMinutes(0)).toBe(1);
    expect(clampTimerMinutes(120)).toBe(99);
    expect(clampTimerMinutes(7)).toBe(7);
  });
});
