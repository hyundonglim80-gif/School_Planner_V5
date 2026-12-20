import { describe, expect, it } from 'vitest';
import { clampTimerSeconds, classroomNowLine, shownSeconds, stepTimer, timerFromInput, timerPartText, timerText } from './classroom';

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
  it('시간은 0:00~99:59 (초)', () => {
    expect(clampTimerSeconds(-5)).toBe(0);
    expect(clampTimerSeconds(120 * 60)).toBe(99 * 60 + 59);
    expect(clampTimerSeconds(192.4)).toBe(192);
  });
  it('보이는 초 = 올림', () => {
    expect(shownSeconds(191_200)).toBe(192);
    expect(shownSeconds(-10)).toBe(0);
  });
  it('칸 글 - 분은 그대로, 초는 두 자리', () => {
    expect(timerPartText(192, 'm')).toBe('3');
    expect(timerPartText(192, 's')).toBe('12');
    expect(timerPartText(65, 's')).toBe('05');
    expect(timerPartText(99 * 60, 'm')).toBe('99');
  });
});

describe('타이머 시간 직접 고치기', () => {
  it('분 칸에 적으면 초는 그대로', () => {
    expect(timerFromInput('m', '12', 192)).toBe(12 * 60 + 12);
    expect(timerFromInput('m', '0', 300)).toBe(0);
  });
  it('초 칸에 적으면 분은 그대로', () => {
    expect(timerFromInput('s', '30', 0)).toBe(30);
    expect(timerFromInput('s', '7', 300)).toBe(307);
  });
  it('분은 99·초는 59까지, 숫자만 두 자리', () => {
    expect(timerFromInput('m', '150', 0)).toBe(15 * 60);
    expect(timerFromInput('s', '75', 60)).toBe(60 + 59);
    expect(timerFromInput('m', '1a2', 0)).toBe(12 * 60);
  });
  it('숫자가 없으면 그대로', () => {
    expect(timerFromInput('m', '', 192)).toBe(192);
    expect(timerFromInput('s', '분', 192)).toBe(192);
  });
  it('분 ▲▼ = 1분, 초는 그대로', () => {
    expect(stepTimer(192, 'm', 1)).toBe(252);
    expect(stepTimer(192, 'm', -1)).toBe(132);
    expect(stepTimer(30, 'm', -1)).toBe(0);
    expect(stepTimer(99 * 60 + 30, 'm', 1)).toBe(99 * 60 + 59);
  });
  it('초 ▲▼ = 5초 눈금, 59초를 넘으면 분이 오른다', () => {
    expect(stepTimer(192, 's', 1)).toBe(195);
    expect(stepTimer(192, 's', -1)).toBe(190);
    expect(stepTimer(195, 's', 1)).toBe(200);
    expect(stepTimer(55, 's', 1)).toBe(60);
    expect(stepTimer(60, 's', -1)).toBe(55);
    expect(stepTimer(3, 's', -1)).toBe(0);
    expect(stepTimer(0, 's', -1)).toBe(0);
    expect(stepTimer(99 * 60 + 58, 's', 1)).toBe(99 * 60 + 59);
  });
});
