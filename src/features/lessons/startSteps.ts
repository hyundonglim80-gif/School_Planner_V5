// '👣 시작 준비' 카드가 서 있나 (12-14 P89-5 - PLAN 5장 'P89 정한 것' ⓕ). 첫 화면 몫은 이 셈만 - 카드는 나눠 받는다(StartCard).
//   카드 = 교사 유형 → 시간표 → 학급 → 앱으로 설치 → (SPL5) 드라이브 백업. 서는 때는 옛 두 띠(👩‍🏫 교사 유형·👣 다음)와 같다:
//   교사 유형을 아직 고르지 않았거나, 고른 뒤 (적용한) 시간표·학급 중 하나가 없고 '닫기'(계정 common.firstStepsDone)를 하지 않았을 때.
//   설치·백업은 카드 안의 단계일 뿐 카드를 세우지 않는다(P89 전부터 쓰던 선생님에게 설치만으로 카드가 새로 뜨지 않게).
//   카드가 선 동안은 첫날 띠 셋(📱 앱 설치 띠 · 💾 드라이브 백업 띠 · SPL5 💾 백업 안내 창)이 쉰다 - 카드 단계가 대신.
//   다 하거나 닫아도 이번에 연 동안은 계속 쉰다(카드를 닫자마자 다른 띠가 서지 않게) → 다음에 열 때부터 P64·P68 그대로.
//   서버에서 받기 전(모름)에는 null - 띠는 그동안 기다린다.
import { useEffect } from 'react';
import { create } from 'zustand';
import { useCommonLoaded, useCommonSettings } from '../../app/prefs';
import { isLive, useDocs, useHasLive, useMirrorStatus } from '../../data/select';
import { usePersonalSpaceId } from '../../data/session';
import { isAppliedTimetable } from '../../domain/timetableApply';
import { useTeaching } from './teaching';

/** 적용한 시간표가 있나 (P37 - 저장만 한 시간표는 수업 칸에 쓰이지 않는다) · 받기 전에는 null */
export function useHasAppliedTimetable(sid: string | null): boolean | null {
  const docs = useDocs('timetables', sid);
  const status = useMirrorStatus('timetables', sid);
  return Object.values(docs).some((t) => isLive(t) && isAppliedTimetable(t)) ? true : status === 'live' ? false : null;
}

/** 카드가 서야 하나 - 모르면 null */
export function useStartCardOn(): boolean | null {
  const loaded = useCommonLoaded((s) => s.loaded);
  const done = useCommonSettings((s) => s.firstStepsDone);
  const { chosen } = useTeaching();
  const sid = usePersonalSpaceId();
  const hasTimetable = useHasAppliedTimetable(sid);
  const hasClass = useHasLive(['classes'], sid);
  if (!loaded) return null;
  if (!chosen) return true;
  if (done) return false;
  if (hasTimetable === null || hasClass === null) return null;
  return !(hasTimetable && hasClass);
}

/** 이번에 연 동안 카드가 한 번이라도 섰나 (기기에 적지 않는다 - 다음에 열 때부터 띠가 돌아온다) */
const useStartedThisOpen = create<{ started: boolean }>(() => ({ started: false }));

/** 첫날 띠가 쉬어야 하나: 카드가 섰거나 이번에 연 동안 섰었다 · 모르면 null */
export function useStartPaused(): boolean | null {
  const on = useStartCardOn();
  const started = useStartedThisOpen((s) => s.started);
  useEffect(() => {
    if (on) useStartedThisOpen.setState({ started: true });
  }, [on]);
  return started || on === true ? true : on;
}

/** 부품 시험 */
export function resetStartPausedForTest() {
  useStartedThisOpen.setState({ started: false });
}
