// 하루 화면 (V4 features/day/DayScreen.tsx).
//
// 몸통(수업 | 일정 / 메모)은 DayBody - 한눈에 화면(P24)도 함께 쓴다.
// 보는 날은 둘째 줄 날짜(app/nav). 자료는 기기 사본에서 고른다(data/select) - V4처럼 '불러오는 중'으로 화면을 막지 않는다.
// 수업 칸은 P6-1(features/lessons/DayLessons), 급식·학사일정은 P6-3. 처음 쓰는 사람은 맨 위에 '👣 시작 준비' 카드(P89-5 - 옛 교사 유형·'다음' 띠 둘을 하나로, 서는 때는 startSteps · 카드는 그때만 받는다).
// printAt = 인쇄 창(features/print)의 쪽 하나 - 그날로 그리고 띠는 뺀다.
import { useNav } from '../../app/nav';
import { Suspense } from 'react';
import { lazyWithReload } from '../../app/lazyWithReload';
import { useStartCardOn } from '../lessons/startSteps';
import DayBody from './DayBody';
import MorningLine from './MorningLine';

// 끊겨 받지 못하면 그리지 않는다(다음에 열 때 또)
const StartCard = lazyWithReload(
  () => import('../lessons/StartCard'),
  () => null,
);

export default function DayScreen({ printAt }: { printAt?: string }) {
  const navDate = useNav((s) => s.date);
  const date = printAt ?? navDate;

  return (
    <div data-screen="day" className="pb-12 flex flex-col gap-6">
      {!printAt && <StartCardSlot />}
      {/* 담임 아침 확인 줄 (P93-3 - 오늘·담임·개인 공간·평일) */}
      {!printAt && <MorningLine date={date} />}
      <DayBody date={date} />
    </div>
  );
}

/** 카드 자리 - 서는 셈(시간표·학급을 본다)이 바뀌어도 하루 몸통은 다시 그리지 않게 따로 */
function StartCardSlot() {
  const on = useStartCardOn();
  if (!on) return null;
  return (
    <Suspense fallback={null}>
      <StartCard />
    </Suspense>
  );
}
