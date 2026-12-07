// SPL5(라이트)에서만 도는 뒤 일 (P66-3): 껍데기(Shell)가 라이트에서만 그린다 - ServerRunners의 거꾸로.
// 쓰는 모듈은 import()로 - 정적 import면 SP5 첫 화면 조각에 실려(죽은 갈래를 걷기 전에 조각을 나눈다) 환경설정 조각이 그것을 계속 가져다 쓴다.
import { useEffect } from 'react';

/** 기기 자료 지키기 요청 - 앱을 열 때 한 번, 앱으로 설치했을 때 한 번 더(크롬은 설치한 앱을 지켜 준다) */
export function LiteRunners() {
  useEffect(() => {
    const ask = () => void import('../data/storageKeep').then((m) => m.requestStorageKeep());
    ask();
    window.addEventListener('appinstalled', ask);
    return () => window.removeEventListener('appinstalled', ask);
  }, []);
  return null;
}
