// 담임 아침 확인 줄 (P93-3 - 교사 관점 추천 UI 2). 하루 화면 맨 위 한 줄 - 오늘·담임·개인 공간·평일에만, 학급이 하나라도 있을 때(P112 - MorningChips가 거른다).
//   📋 오늘 출결(적힌 것) · 📢 알림장(오늘 적었나) · 📄 안 받은 서류 n(있을 때만) · 📌 오늘 끝나는 기간 일정 n(있을 때만).
//   누르면 그 창(출석부·알림장). 일정은 바로 아래 일정 칸에 있어 글만. 칩(MorningChips)은 설 때만 나눠 받는다(첫 화면 JS).
import { Suspense } from 'react';
import { lazyWithReload } from '../../app/lazyWithReload';
import { useCurrentSpaceId, usePersonalSpaceId } from '../../data/session';
import { weekdayOf } from '../../domain/dateUtils';
import { useToday } from '../../ui/useToday';
import { useTeaching } from '../lessons/teaching';

const MorningChips = lazyWithReload(() => import('./MorningChips'), () => null);

export default function MorningLine({ date }: { date: string }) {
  const today = useToday();
  const sid = useCurrentSpaceId();
  const personal = usePersonalSpaceId();
  const { showHomeroomTools } = useTeaching();
  const weekday = weekdayOf(date);
  if (date !== today || !showHomeroomTools || !sid || sid !== personal || weekday === 0 || weekday === 6) return null;
  return (
    <Suspense fallback={null}>
      <MorningChips today={today} sid={sid} />
    </Suspense>
  );
}
