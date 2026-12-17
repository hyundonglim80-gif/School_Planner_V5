// 처음 쓰는 선생님 안내 창 자리 (P97 - 열림·기억·저절로 여는 때는 firstGuideGate). 껍데기·팝업창 껍데기가 그린다(팝업창 안 설명서에서도 다시 볼 수 있게).
import { Suspense } from 'react';
import { useFirstGuide } from './firstGuideGate';
import { lazyWithReload } from './lazyWithReload';

// 창 글 - 열 때만 받는다(끊겨 받지 못하면 그리지 않는다 - 설명서에서 다시 연다)
const FirstGuide = lazyWithReload(
  () => import('./FirstGuide'),
  () => null,
);

export default function FirstGuideHost() {
  const open = useFirstGuide((s) => s.open);
  if (!open) return null;
  return (
    <Suspense fallback={null}>
      <FirstGuide />
    </Suspense>
  );
}
