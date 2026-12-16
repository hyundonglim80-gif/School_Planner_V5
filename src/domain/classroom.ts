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

/** 타이머 고르는 분 (1~99) */
export const TIMER_PRESETS = [1, 3, 5, 10] as const;
export const clampTimerMinutes = (m: number) => Math.min(99, Math.max(1, Math.round(m)));
