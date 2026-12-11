// SPL5(라이트)에서만 도는 뒤 일 (P66-3): 껍데기(Shell)가 라이트에서만 그린다 - ServerRunners의 거꾸로.
// 쓰는 모듈은 import()로 - 정적 import면 SP5 첫 화면 조각에 실려(죽은 갈래를 걷기 전에 조각을 나눈다) 환경설정 조각이 그것을 계속 가져다 쓴다.
import { Suspense, useEffect, useState } from 'react';
import { LITE_PAGES } from '../data/lite';
import { lazyWithReload } from './lazyWithReload';
import { liteNoticeOff } from './liteNotice';

// 첫 화면 '자료 백업' 안내 창 (P68) - 뜰 때만 받는다. 끊겨 받지 못하면 띄우지 않는다(다음에 열 때 또).
// SP5 앱 파일에도 쓰지 않는 이 조각(1.2KB)이 생긴다 - 빌드가 상수 갈래를 걷기 전에 조각을 나눠서(LITE 갈래로 감싸도 그대로, gis와 같다). SP5는 그리지 않는다
const LiteBackupNotice = lazyWithReload(
  () => import('./LiteBackupNotice'),
  () => null,
);

// 옛 깃허브 페이지 주소의 '주소가 바뀌었습니다' 안내 창 (P84) - 그 판에서만, 앱을 열 때마다(백업 안내 창 대신)
const LitePagesMoved = lazyWithReload(
  () => import('./LitePagesMoved'),
  () => null,
);

/** 기기 자료 지키기 요청 - 앱을 열 때 한 번, 앱으로 설치했을 때 한 번 더(크롬은 설치한 앱을 지켜 준다) · 첫 화면 '자료 백업' 안내 창 */
export function LiteRunners() {
  useEffect(() => {
    const ask = () => void import('../data/storageKeep').then((m) => m.requestStorageKeep());
    ask();
    window.addEventListener('appinstalled', ask);
    return () => window.removeEventListener('appinstalled', ask);
  }, []);
  // 앱을 열 때마다 한 번 - '다시 보지 않기'를 골랐으면 뜨지 않는다(이 기기) · 옛 주소는 늘 '주소가 바뀌었습니다'
  const [notice, setNotice] = useState(() => LITE_PAGES || !liteNoticeOff());
  if (!notice) return null;
  return (
    <Suspense fallback={null}>
      {LITE_PAGES ? <LitePagesMoved onClose={() => setNotice(false)} /> : <LiteBackupNotice onClose={() => setNotice(false)} />}
    </Suspense>
  );
}
