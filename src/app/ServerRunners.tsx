// 서버가 있어야 도는 뒤 일 (P66-2): 껍데기(Shell)·팝업창(PopoutShell)이 SP5에서만 그린다 - SPL5(라이트)는 서버에 닿지 않아 그리지 않는다.
// 훅을 껍데기에서 `if (LITE)`로 건너뛰지 않고 부품으로 묶었다(훅 차례 규칙 · SP5 빌드에서는 LITE가 상수라 `{!LITE && …}`가 그대로 남는다).
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useClaudeRequestsWatch } from '../data/claudeRequests';
import { hasLiteMirror } from '../data/liteMirror';
import { useSession } from '../data/session';
import { personalSpaceId } from '../data/space';
import { useChatReceiver } from '../features/chat/receive';
import { useGcalAuto } from '../features/gcal/useGcalAuto';
import { useClaudeReceiver } from '../features/notes/claudeReceive';
import { lazyWithReload } from './lazyWithReload';
import { liteMoveDecided } from './liteMoveAsk';

// '이 기기의 SPL5 자료' 안내 창 (P89-2) - 이 기기에 SPL5 사본이 있고 그 계정이 아직 고르지 않았을 때만 받는다
const LiteMoveOffer = lazyWithReload(
  () => import('./LiteMoveOffer'),
  () => null,
);
/** 첫 화면이 자리 잡은 뒤에 본다 (다른 첫 안내·받기와 겹치지 않게) */
const LITE_MOVE_DELAY_MS = 2000;

/** 껍데기 몫: 구글 캘린더 자동 보내기(서버 큐) · 메모 Claude 요청 진행·답 · 💬 대화 듣기 · 이 기기 SPL5 자료 옮기기 안내(P89-2) */
export function ServerRunners() {
  // 구글 캘린더 자동 보내기 (P8-1)
  useGcalAuto();
  // 메모로 보낸 Claude 요청의 진행 (메모 카드 표시 - 10-16)
  useClaudeRequestsWatch();
  // 💬 대화 - 내가 든 방 듣기 → 대화 창 목록 (P19-2 - 새 창은 대화 창이 스스로)
  useChatReceiver();
  // 🤖 Claude 답 - 답 안내·푸시 알림으로 연 메모 (P23-3 - 새 창은 하지 않는다)
  useClaudeReceiver();
  // 이 기기의 SPL5 자료 → SP5 (P89-2)
  const ask = useLiteMoveAsk();
  // 창을 닫으면(나중에·옮김·옮기지 않기) 이번 열기 동안은 다시 띄우지 않는다
  const [closed, setClosed] = useState<string | null>(null);
  const close = useCallback(() => setClosed(ask), [ask]);
  if (!ask || ask === closed) return null;
  return (
    <Suspense fallback={null}>
      <LiteMoveOffer uid={ask} sid={personalSpaceId(ask)} onClose={close} />
    </Suspense>
  );
}

/** 물어볼 계정 - 그 계정이 이 기기에서 아직 고르지 않았고 이 기기에 SPL5 사본이 있을 때 (첫 화면 뒤 LITE_MOVE_DELAY_MS) */
function useLiteMoveAsk(): string | null {
  const uid = useSession((s) => s.user?.uid ?? null);
  const [found, setFound] = useState<string | null>(null);
  useEffect(() => {
    if (!uid || liteMoveDecided(uid)) return;
    let live = true;
    const t = window.setTimeout(() => {
      void hasLiteMirror().then((has) => {
        if (live && has) setFound(uid);
      });
    }, LITE_MOVE_DELAY_MS);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [uid]);
  return found === uid ? found : null;
}

/** 팝업창 몫: 구글 캘린더 자동 보내기 · 메모 Claude 요청 진행 */
export function PopoutServerRunners() {
  useGcalAuto();
  useClaudeRequestsWatch();
  return null;
}
