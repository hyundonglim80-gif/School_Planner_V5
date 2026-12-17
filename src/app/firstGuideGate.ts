// 처음 쓰는 선생님 안내 창 (P97 - 12-17 사용자 '처음 사용하는 사용자(교사)가 꼭 알아야 하는 기능 및 사용법을 처음에 팝업으로 (한 화면이 넘어가지 않는 범위에서)'
//   → 조율 권장 '다섯 가지·처음 한 번·다시 보지 않기·설명서에서 다시 열기' → '그렇게 해줘' · PLAN 5장 'P97 정한 것').
//   첫 화면 몫은 이 파일(기억·열림 상태·저절로 열기 셈)과 창 자리 FirstGuideHost - 창 글(FirstGuide)은 열 때만 받는다.
//   기억 = 이 기기(localStorage FIRST_GUIDE_KEY - SPL5 '어떻게 시작할까요?'·백업 안내 창과 같은 꼴):
//     없음 = 아직 닫은 적 없음 → **새 계정(적은 자료가 없다)일 때만** 저절로 연다(P97 전부터 쓰던 선생님에게 뜨지 않게)
//     'again' = '다시 보지 않기'를 체크하지 않고 닫았다 → 다음에 열 때 또 (자료가 생겨도)
//     'off' = '다시 보지 않기'를 체크하고 닫았다 → 저절로 열지 않는다(설명서 첫 화면 '처음 안내 다시 보기'는 언제든)
//   저절로 여는 때는 껍데기 문이 정한다: SPL5 = '어떻게 시작할까요?'를 고른 뒤(LiteRunners) · SP5 = 'SPL5 자료 옮기기' 안내 창이 없거나 닫힌 뒤(ServerRunners).
//   안내 창이 정하는 동안·떠 있는 동안은 SPL5 '자료 백업' 안내 창이 기다린다(창이 겹치지 않게).
import { useEffect } from 'react';
import { create } from 'zustand';
import { useHasLive } from '../data/select';
import { usePersonalSpaceId } from '../data/session';
import { WELCOME_DATA_COLLS } from './liteWelcome';

export const FIRST_GUIDE_KEY = 'sp5-first-guide';

export type GuideMemory = 'again' | 'off' | null;

export function readGuideMemory(): GuideMemory {
  try {
    const v = localStorage.getItem(FIRST_GUIDE_KEY);
    return v === 'again' || v === 'off' ? v : null;
  } catch {
    return 'off'; // 저장이 막힌 창(사생활 보호) - 열 때마다 띄우지 않는다
  }
}

function writeGuideMemory(v: 'again' | 'off') {
  try {
    localStorage.setItem(FIRST_GUIDE_KEY, v);
  } catch {
    /* 저장이 막혀도 이번에는 닫는다 */
  }
}

interface GuideState {
  /** 창이 떠 있나 */
  open: boolean;
  /** 저절로 연 창인가 - 그때만 '다시 보지 않기'를 보이고 닫을 때 기억을 적는다(설명서에서 연 창은 기억을 바꾸지 않는다) */
  auto: boolean;
  /** 이번에 연 동안 저절로 열기를 이미 했나 (닫은 뒤 같은 열기에서 다시 뜨지 않게) */
  autoTried: boolean;
}

export const useFirstGuide = create<GuideState>(() => ({ open: false, auto: false, autoTried: false }));

/** 설명서 첫 화면 '처음 안내 다시 보기' */
export function openFirstGuide() {
  useFirstGuide.setState({ open: true, auto: false });
}

/** 창 닫기 - 저절로 연 창이면 '다시 보지 않기' 체크대로 이 기기에 적는다 */
export function closeFirstGuide(off: boolean) {
  if (useFirstGuide.getState().auto) writeGuideMemory(off ? 'off' : 'again');
  useFirstGuide.setState({ open: false, auto: false });
}

/**
 * 껍데기 문(LiteRunners·ServerRunners)이 부른다: ready(앞의 첫 안내 창이 끝났다)면 이번 열기에 한 번 저절로 연다.
 * 돌려주는 값 = 정하는 중이거나 떠 있다 - 그동안 다른 첫 안내 창(SPL5 백업 안내)이 기다린다.
 */
export function useFirstGuideAuto(ready: boolean): boolean {
  const sid = usePersonalSpaceId();
  const hasData = useHasLive(WELCOME_DATA_COLLS, sid);
  const { open, autoTried } = useFirstGuide();
  const memory = autoTried ? 'off' : readGuideMemory();
  // 띄울까: 'again'이면 띄운다 · 기억이 없으면 새 계정일 때만(자료를 다 읽기 전에는 모름 = null)
  const want: boolean | null = memory === 'off' ? false : memory === 'again' ? true : hasData === null ? null : !hasData;
  useEffect(() => {
    if (!ready || want !== true || useFirstGuide.getState().autoTried) return;
    useFirstGuide.setState({ open: true, auto: true, autoTried: true });
  }, [ready, want]);
  return open || (want !== false && !autoTried);
}

/** 부품 시험 */
export function resetFirstGuideForTest() {
  useFirstGuide.setState({ open: false, auto: false, autoTried: false });
}
