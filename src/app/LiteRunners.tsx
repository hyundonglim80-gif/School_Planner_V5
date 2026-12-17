// SPL5(라이트)에서만 도는 뒤 일 (P66-3): 껍데기(Shell)가 라이트에서만 그린다 - ServerRunners의 거꾸로.
// 쓰는 모듈은 import()로 - 정적 import면 SP5 첫 화면 조각에 실려(죽은 갈래를 걷기 전에 조각을 나눈다) 환경설정 조각이 그것을 계속 가져다 쓴다.
import { Suspense, useEffect, useState } from 'react';
import { LITE_PAGES } from '../data/lite';
import { useHasLive } from '../data/select';
import { usePersonalSpaceId } from '../data/session';
import { useStartPaused } from '../features/lessons/startSteps';
import { useFirstGuideAuto } from './firstGuideGate';
import { lazyWithReload } from './lazyWithReload';
import { liteNoticeOff } from './liteNotice';
import { liteWelcomeDone, markLiteWelcomeDone, WELCOME_DATA_COLLS, WELCOME_WAIT_MS } from './liteWelcome';

// 첫 화면 '자료 백업' 안내 창 (P68) - 뜰 때만 받는다. 끊겨 받지 못하면 띄우지 않는다(다음에 열 때 또).
// SP5 앱 파일에도 쓰지 않는 이 조각(1.2KB)이 생긴다 - 빌드가 상수 갈래를 걷기 전에 조각을 나눠서(LITE 갈래로 감싸도 그대로, gis와 같다). SP5는 그리지 않는다
const LiteBackupNotice = lazyWithReload(
  () => import('./LiteBackupNotice'),
  () => null,
);

// 처음 여는 기기 '어떻게 시작할까요?' 창 (P89-1) - SPL5 자료가 없는 기기에서 처음 한 번만 받는다
const LiteWelcome = lazyWithReload(
  () => import('./LiteWelcome'),
  () => null,
);

// 옛 깃허브 페이지 주소의 '주소가 바뀌었습니다' 안내 창 (P84) - 그 판에서만, 앱을 열 때마다(백업 안내 창 대신)
const LitePagesMoved = lazyWithReload(
  () => import('./LitePagesMoved'),
  () => null,
);

/**
 * 기기 자료 지키기 요청 - 앱을 열 때 한 번, 앱으로 설치했을 때 한 번 더(크롬은 설치한 앱을 지켜 준다) · 첫 화면 '자료 백업' 안내 창
 * · 처음 여는 기기는 그 앞에 '어떻게 시작할까요?'(P89-1 - 고른 그때는 백업 안내 창을 띄우지 않는다, 다음에 열 때부터)
 * · '👣 시작 준비' 카드가 서 있는 동안은 백업 안내 창도 쉰다(P89-5)
 * · '어떻게 시작할까요?'를 고른 뒤 '👣 처음 쓰는 선생님께' 안내 창(P97 - 새로 시작하는 기기·'다시 보지 않기'를 체크하지 않은 기기) - 정하는 동안·떠 있는 동안 백업 안내 창은 기다린다
 */
export function LiteRunners() {
  useEffect(() => {
    const ask = () => void import('../data/storageKeep').then((m) => m.requestStorageKeep());
    ask();
    window.addEventListener('appinstalled', ask);
    return () => window.removeEventListener('appinstalled', ask);
  }, []);
  // 앱을 열 때마다 한 번 - '다시 보지 않기'를 골랐으면 뜨지 않는다(이 기기) · 옛 주소는 늘 '주소가 바뀌었습니다'
  const [notice, setNotice] = useState(() => LITE_PAGES || !liteNoticeOff());
  const [welcome, endWelcome] = useLiteWelcome();
  // '👣 시작 준비' 카드가 선 동안(이번에 연 동안 섰었으면 내내)은 백업 안내 창을 쉰다 - 카드의 💾 드라이브 백업·📱 설치 단계가 대신(P89-5)
  const startPaused = useStartPaused();
  // 처음 쓰는 선생님 안내 창(P97) - 고르기 창이 끝난 뒤(옛 주소 판은 '주소가 바뀌었습니다'만) · 창 자리는 껍데기(FirstGuideHost)
  const guideBusy = useFirstGuideAuto(!LITE_PAGES && welcome === 'done');
  if (welcome === 'wait') return null;
  if (welcome === 'ask') {
    const start = () => {
      endWelcome();
      setNotice(false);
    };
    return (
      <Suspense fallback={null}>
        <LiteWelcome onStart={start} />
      </Suspense>
    );
  }
  if (!notice || (!LITE_PAGES && (startPaused !== false || guideBusy))) return null;
  return (
    <Suspense fallback={null}>
      {LITE_PAGES ? <LitePagesMoved onClose={() => setNotice(false)} /> : <LiteBackupNotice onClose={() => setNotice(false)} />}
    </Suspense>
  );
}

/**
 * 처음 여는 기기인가 (P89-1): 'ask' = 창을 띄운다 · 'wait' = 이 기기 자료를 아직 읽는 중(백업 안내 창도 기다린다) · 'done' = 지나간다.
 * SPL5 자료(일정·메모·시간표·학급 …)가 있으면 묻지 않고 고른 것으로 적는다 - P89 전부터 쓰던 기기·되살린 기기.
 * 읽기가 늦으면(WELCOME_WAIT_MS) 이번에는 묻지 않는다 - 적지 않으니 다음에 열 때 다시 본다.
 */
function useLiteWelcome(): ['ask' | 'wait' | 'done', () => void] {
  const [chosen, setChosen] = useState(() => LITE_PAGES || liteWelcomeDone());
  const [late, setLate] = useState(false);
  const sid = usePersonalSpaceId();
  const hasData = useHasLive(WELCOME_DATA_COLLS, sid);
  const found = !chosen && hasData === true;
  useEffect(() => {
    if (found) markLiteWelcomeDone();
  }, [found]);
  const reading = !chosen && hasData === null && !late;
  useEffect(() => {
    if (!reading) return;
    const t = window.setTimeout(() => setLate(true), WELCOME_WAIT_MS);
    return () => window.clearTimeout(t);
  }, [reading]);
  const end = () => setChosen(true);
  if (chosen || found || late) return ['done', end];
  return [hasData === false ? 'ask' : 'wait', end];
}

