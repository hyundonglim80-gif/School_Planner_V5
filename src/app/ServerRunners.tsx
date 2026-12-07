// 서버가 있어야 도는 뒤 일 (P66-2): 껍데기(Shell)·팝업창(PopoutShell)이 SP5에서만 그린다 - SPL5(라이트)는 서버에 닿지 않아 그리지 않는다.
// 훅을 껍데기에서 `if (LITE)`로 건너뛰지 않고 부품으로 묶었다(훅 차례 규칙 · SP5 빌드에서는 LITE가 상수라 `{!LITE && …}`가 그대로 남는다).
import { useClaudeRequestsWatch } from '../data/claudeRequests';
import { useChatReceiver } from '../features/chat/receive';
import { useGcalAuto } from '../features/gcal/useGcalAuto';
import { useClaudeReceiver } from '../features/notes/claudeReceive';

/** 껍데기 몫: 구글 캘린더 자동 보내기(서버 큐) · 메모 Claude 요청 진행·답 · 💬 대화 듣기 */
export function ServerRunners() {
  // 구글 캘린더 자동 보내기 (P8-1)
  useGcalAuto();
  // 메모로 보낸 Claude 요청의 진행 (메모 카드 표시 - 10-16)
  useClaudeRequestsWatch();
  // 💬 대화 - 내가 든 방 듣기 → 대화 창 목록 (P19-2 - 새 창은 대화 창이 스스로)
  useChatReceiver();
  // 🤖 Claude 답 - 답 안내·푸시 알림으로 연 메모 (P23-3 - 새 창은 하지 않는다)
  useClaudeReceiver();
  return null;
}

/** 팝업창 몫: 구글 캘린더 자동 보내기 · 메모 Claude 요청 진행 */
export function PopoutServerRunners() {
  useGcalAuto();
  useClaudeRequestsWatch();
  return null;
}
