// SPL5 처음 여는 기기 '어떻게 시작할까요?' (P89-1 - PLAN 5장 'P89 정한 것' ⓑ): 이 기기에서 고른 적이 있나(localStorage).
//   새 기기는 늘 SPL5가 열려(index.html 첫 글) 승인된 선생님이 새 휴대폰으로 와도 빈 화면 + 백업 안내 창부터 보였다 - "자료가 사라졌다".
//   SPL5 자료(일정·메모·시간표·학급 …)가 이미 있는 기기는 묻지 않고 고른 것으로 친다(LiteRunners).
//   전체 초기화도 남긴다(data/deviceReset KEEP_KEYS - SP5/SPL5 고르기 'sp5-app'과 같은 기기 값).
import type { SpaceCollection } from '../data/types';

export const LITE_WELCOME_KEY = 'sp5-lite-welcome';

/** 고르기 화면을 띄우기 전에 보는 자료 - 사용자가 적는 것만(라벨·설정은 처음 열 때 생길 수 있어 뺀다) */
export const WELCOME_DATA_COLLS: readonly SpaceCollection[] = ['items', 'series', 'timetables', 'lessonDays', 'progress', 'classes', 'evaluations', 'notices', 'attendance', 'quiz'];

/** 자료를 다 읽기까지 이만큼 기다린다 - 넘으면 이번에는 묻지 않는다(백업 안내 창은 그대로) */
export const WELCOME_WAIT_MS = 5000;

/** 이 기기에서 이미 골랐나 (처음 써 봐요 · SP5 계정이 있어요 · 자료가 있던 기기) */
export function liteWelcomeDone(): boolean {
  try {
    return localStorage.getItem(LITE_WELCOME_KEY) === '1';
  } catch {
    return true; // 저장이 막힌 창(사생활 보호) - 열 때마다 묻지 않는다
  }
}

export function markLiteWelcomeDone() {
  try {
    localStorage.setItem(LITE_WELCOME_KEY, '1');
  } catch {
    /* 저장이 막혀도 이번에는 닫는다 */
  }
}
