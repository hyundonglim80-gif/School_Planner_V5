// 📺 교실 화면 셈 (P93-2) - 지금 교시 한 줄·수업 타이머 글자. 화면은 features/classroom/ClassroomScreen.
import type { PeriodState } from './periodTimes';

/** 교시 이름·과목으로 지금 한 줄 - 교시 시각을 적지 않았으면 '' */
export function classroomNowLine(state: PeriodState | null, nameOf: (n: number) => string, subjectOf: (n: number) => string): string {
  if (!state) return '';
  const what = (n: number) => `${nameOf(n)}${subjectOf(n) ? ' ' + subjectOf(n) : ''}`;
  if (state.kind === 'during') return `${what(state.period)} · ${state.minutesLeft}분 남음`;
  if (state.kind === 'break') return `쉬는 시간 · 다음 ${what(state.next)} ${state.minutes}분 뒤`;
  if (state.kind === 'before') return `${what(state.next)} ${state.minutes}분 뒤 시작`;
  return '오늘 수업이 끝났습니다';
}

/** 남은 ms → '4:05' (올림 - 0.2초 남아도 0:01, 끝나면 0:00) */
export function timerText(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** 타이머 고르는 분 */
export const TIMER_PRESETS = [1, 3, 5, 10] as const;

/** 타이머 가장 긴 시간 (99:59) - 시간은 초로 셈한다, 0:00이면 시작을 끈다 */
export const TIMER_MAX_SEC = 99 * 60 + 59;
export const clampTimerSeconds = (s: number) => Math.min(TIMER_MAX_SEC, Math.max(0, Math.round(s)));

/** 남은 ms → 보이는 초 (timerText와 같이 올림) */
export const shownSeconds = (ms: number) => Math.max(0, Math.ceil(ms / 1000));

/** 분 칸·초 칸 */
export type TimerPart = 'm' | 's';

/** 그 칸에 보이는 글 - 분 '5'·초 '05' */
export const timerPartText = (sec: number, part: TimerPart) => (part === 'm' ? String(Math.floor(sec / 60)) : String(sec % 60).padStart(2, '0'));

/**
 * 분 칸·초 칸에 적은 글 → 새 시간(초) (12-20 사용자 '타이머 시간을 직접 고치기')
 * 숫자만 읽고 두 자리까지 · 분은 99까지, 초는 59까지 · 숫자가 없으면 그대로 · 다른 칸은 그대로.
 */
export function timerFromInput(part: TimerPart, text: string, sec: number): number {
  const digits = text.replace(/\D/g, '').slice(0, 2);
  if (!digits) return clampTimerSeconds(sec);
  const n = Number(digits);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return clampTimerSeconds(part === 'm' ? Math.min(99, n) * 60 + s : m * 60 + Math.min(59, n));
}

/** ▲▼·마우스 휠·↑↓ 한 번 = 분 칸 1분, 초 칸 5초 */
export const TIMER_STEP: Record<TimerPart, number> = { m: 60, s: 5 };

/**
 * 한 칸 올리기·내리기 - 초 칸은 5초 눈금에 맞춘다(3:12 ▲ = 3:15, ▼ = 3:10), 59초를 넘으면 분이 오른다.
 * 분 칸은 초를 그대로 둔다(3:12 ▲ = 4:12). 0:00 아래·99:59 위로는 가지 않는다.
 */
export function stepTimer(sec: number, part: TimerPart, dir: 1 | -1): number {
  const step = TIMER_STEP[part];
  if (part === 'm') return clampTimerSeconds(sec + dir * step);
  const next = dir > 0 ? (Math.floor(sec / step) + 1) * step : (Math.ceil(sec / step) - 1) * step;
  return clampTimerSeconds(next);
}
