// 서버가 아직 받지 않은 저장이 있는데 탭·창을 닫으면 브라우저가 묻는다 (P14-6 ■1 - data/pendingWrites).
// 큰 창(Shell)은 기다리는 저장만 묻는다 - 저장 안 한 칸은 쓰던 글 보관(data/drafts)이 남긴다. 새 창(PopoutShell)은 저장 안 한 칸도.
import { useEffect, useRef } from 'react';
import { hasPendingWrites } from '../data/pendingWrites';

// 💻 도우미 주소(sp5file:)로 가는 것은 창을 떠나지 않는데 크롬은 그 전에 beforeunload를 부른다(12-28 P113-3 - 새 창에서 저장 안 한 메모 칸의
//   📂 찾아보기가 '사이트에서 나가시겠습니까?'를 띄웠다) → 도우미를 부르는 곳이 noteExternalLaunch()를 먼저 부르면 잠깐 묻지 않는다.
let externalUntil = 0;
/** 앱 밖 프로그램 주소(sp5file: 등)로 간다 - 1.5초 동안 떠나기 묻기를 쉰다 */
export function noteExternalLaunch() {
  externalUntil = Date.now() + 1500;
}

/** 기다리는 저장이 있는데 탭·창을 닫으면(새로고침 포함) 브라우저가 묻는다. more = 그 밖에 물을 것(새 창 - 저장 안 한 칸) */
export function usePendingWritesGuard(more?: () => boolean) {
  const moreRef = useRef(more);
  useEffect(() => {
    moreRef.current = more;
  });
  useEffect(() => {
    const onLeave = (e: BeforeUnloadEvent) => {
      if (Date.now() < externalUntil) return;
      if (!hasPendingWrites() && !moreRef.current?.()) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, []);
}
