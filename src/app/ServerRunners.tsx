// 서버가 있어야 도는 뒤 일 (P66-2): 껍데기(Shell)·팝업창(PopoutShell)이 SP5에서만 그린다 - SPL5(라이트)는 서버에 닿지 않아 그리지 않는다.
// 훅을 껍데기에서 `if (LITE)`로 건너뛰지 않고 부품으로 묶었다(훅 차례 규칙 · SP5 빌드에서는 LITE가 상수라 `{!LITE && …}`가 그대로 남는다).
import { Suspense, useCallback, useEffect, useState } from 'react';
import { hasLiteMirror } from '../data/liteMirror';
import { useSession } from '../data/session';
import { personalSpaceId } from '../data/space';
import { useGcalAuto } from '../features/gcal/useGcalAuto';
import { useFirstGuideAuto } from './firstGuideGate';
import { lazyWithReload } from './lazyWithReload';
import { liteMoveDecided } from './liteMoveAsk';

// '이 기기의 SPL5 자료' 안내 창 (P89-2) - 이 기기에 SPL5 사본이 있고 그 계정이 아직 고르지 않았을 때만 받는다
const LiteMoveOffer = lazyWithReload(
  () => import('./LiteMoveOffer'),
  () => null,
);
/** 첫 화면이 자리 잡은 뒤에 본다 (다른 첫 안내·받기와 겹치지 않게) */
const LITE_MOVE_DELAY_MS = 2000;

/** 껍데기 몫: 구글 캘린더 자동 보내기(서버 큐) · 이 기기 SPL5 자료 옮기기 안내(P89-2) · 처음 쓰는 선생님 안내 창(P97 - 옮기기 안내가 끝난 뒤) - 💬 대화 듣기는 P96에 대화와 함께 걷었다 */
export function ServerRunners() {
  // 구글 캘린더 자동 보내기 (P8-1)
  useGcalAuto();
  // 이 기기의 SPL5 자료 → SP5 (P89-2)
  const { ask, settled } = useLiteMoveAsk();
  // 창을 닫으면(나중에·옮김·옮기지 않기) 이번 열기 동안은 다시 띄우지 않는다
  const [closed, setClosed] = useState<string | null>(null);
  const close = useCallback(() => setClosed(ask), [ask]);
  const offerOpen = !!ask && ask !== closed;
  // 처음 쓰는 선생님 안내 창(P97) - 옮기기 안내를 볼지 정해지고 그 창이 닫힌 뒤(옮겼으면 자료가 있어 뜨지 않는다) · 창 자리는 껍데기(FirstGuideHost)
  useFirstGuideAuto(settled && !offerOpen);
  if (!offerOpen) return null;
  return (
    <Suspense fallback={null}>
      <LiteMoveOffer uid={ask} sid={personalSpaceId(ask)} onClose={close} />
    </Suspense>
  );
}

/**
 * 물어볼 계정 - 그 계정이 이 기기에서 아직 고르지 않았고 이 기기에 SPL5 사본이 있을 때 (첫 화면 뒤 LITE_MOVE_DELAY_MS)
 * · settled = 물을지 정해졌다(이미 골랐거나 사본을 다 봤다) - 처음 안내 창(P97)이 그 뒤에 뜬다
 */
function useLiteMoveAsk(): { ask: string | null; settled: boolean } {
  const uid = useSession((s) => s.user?.uid ?? null);
  const [checked, setChecked] = useState<{ uid: string; has: boolean } | null>(null);
  const decided = !uid || liteMoveDecided(uid);
  useEffect(() => {
    if (decided || !uid) return;
    let live = true;
    const t = window.setTimeout(() => {
      void hasLiteMirror().then((has) => {
        if (live) setChecked({ uid, has });
      });
    }, LITE_MOVE_DELAY_MS);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [uid, decided]);
  const mine = !!uid && checked?.uid === uid;
  return { ask: !decided && mine && checked?.has ? uid : null, settled: !!uid && (decided || mine) };
}

/** 팝업창 몫: 구글 캘린더 자동 보내기 (메모 Claude 요청은 P93-4에 걷었다) */
export function PopoutServerRunners() {
  useGcalAuto();
  return null;
}
