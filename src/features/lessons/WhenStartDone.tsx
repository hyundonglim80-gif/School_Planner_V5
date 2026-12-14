// '👣 시작 준비' 카드(P89-5)가 쉬게 하는 띠를 감싼다 - 껍데기가 그 셈을 들지 않게(시간표·학급이 바뀔 때마다 껍데기 전체가 다시 그려지지 않게)
import type { ReactNode } from 'react';
import { useStartPaused } from './startSteps';

export function WhenStartDone({ children }: { children: ReactNode }) {
  return useStartPaused() === false ? children : null;
}
