// 수업 '비고' → 메모 옮기기를 부르는 자리 (P91-2 - 껍데기에 하나, SP5·SPL5 모두). 셈·쓰기(bigoMove)는 비고가 남아 있을 때만 나눠 받는다.
//   지금 공간의 항목·라벨·수업 칸 사본이 서버와 맞춰진 뒤(live - 끊긴 때 온 빈 목록·반쯤 받은 목록으로 옮기지 않는다) 한 번.
//   자주 바뀌는 사본을 듣는 것은 이 작은 부품만 - 껍데기가 다시 그려지지 않게(CLAUDE.md 2장 P60-3).
import { useEffect, useMemo, useRef } from 'react';
import { useCurrentSpaceId } from '../../data/session';
import { useDocs, useMirrorStatus } from '../../data/select';
import { hasBigo } from '../../domain/lessons';

export default function BigoMoveRunner() {
  const sid = useCurrentSpaceId();
  const days = useDocs('lessonDays', sid);
  const itemsLive = useMirrorStatus('items', sid) === 'live';
  const labelsLive = useMirrorStatus('labels', sid) === 'live';
  const daysLive = useMirrorStatus('lessonDays', sid) === 'live';
  const live = itemsLive && labelsLive && daysLive;
  const pending = useMemo(() => hasBigo(days), [days]);
  const busy = useRef(false);
  useEffect(() => {
    if (!sid || !live || !pending || busy.current) return;
    busy.current = true;
    import('./bigoMove')
      .then(({ runBigoMove }) => runBigoMove(sid))
      // 끊김·권한 - 이번에는 건너뛴다(사본이 다시 맞춰지거나 다음에 열 때 다시)
      .catch((e) => console.warn('[bigo] 수업 비고를 메모로 옮기지 못했습니다 - 다음에 다시 해 봅니다.', e))
      .finally(() => {
        busy.current = false;
      });
  }, [sid, live, pending]);
  return null;
}
