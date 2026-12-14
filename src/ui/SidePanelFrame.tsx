// 쓰는 칸(메모·기록·일정·알림장·출석부)의 바깥 틀 (V4 components/SidePanelFrame.tsx).
//
//   넓은 화면 : 화면 옆 오른쪽 줄에 붙는 칸. 팝업이 아니다 - 뒤 화면을 잠그지 않고, 팝업 층(배경 누르기로 모두 닫기)에도
//              들지 않는다. 뒤로가기는 받는다(useBackLayer). ESC는 껍데기가 오른쪽 줄 전체를 닫는다(저장 안 한 글은 먼저 묻는다).
//              머리 ↗(ui/PopoutButton)로 새 창으로 옮긴다(10-28).
//   좁은 화면 : 어두운 배경 위로 오른쪽에서 뜬다. 배경을 누르면 고친 것을 저장하고 닫는다(닫기·✕·ESC는 저장하지 않는다).
//   새 창     : 새 창으로 옮긴 그 칸은 창 가득 (ui/popout - 배경 없음). 그 안에서 연 칸은 새 창 오른쪽에 나눠 선다(P43 - 위 '넓은 화면'과 같다).
// 창 위치가 '가운데 창'이어도 쓰는 칸은 오른쪽에 붙는다(V4 그대로 - 글을 쓰며 왼쪽 화면을 본다).
import { useContext, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useBackLayer, useModalLayer } from '../app/history';
import { useWindowSave } from '../app/windows';
import { PopoutTargetContext, WindowHelpContext, WindowSlotContext } from './popout';
import { getSideColumn, SideOwnerContext, sideSlotProps, useDocked, useFillRight, useSideSlot } from './sideColumn';
import { useBackdropClose } from './useBackdropClose';
import { useBodyScrollLock } from './useBodyScrollLock';
import { useSaveKey } from './useSaveKey';
import { useVisualViewport } from './useVisualViewport';

interface SidePanelFrameProps {
  /** 닫기 (저장 없이) */
  onClose: () => void;
  /** 배경을 눌렀을 때 (좁은 화면에서만). 고친 것을 저장하고 닫는다. */
  onBackdropClose: () => void;
  /** Ctrl+S - 커서가 든 칸, 없으면 보이는 탭 */
  onSave?: () => void;
  /** 칸 이름 (예: '기록 쓰기') - 탭 이름·화면 낭독기 */
  ariaLabel: string;
  /** 이미 열린 칸을 다시 열면 바뀐다 (창 목록의 raisedAt) */
  raise?: number;
  children: ReactNode;
}

export default function SidePanelFrame({ onClose, onBackdropClose, onSave, ariaLabel, raise, children }: SidePanelFrameProps) {
  const win = useContext(WindowSlotContext);
  // 어느 창의 틀인가 (창 목록의 key - 단추 대신 누르기가 자리를 찾는다, P28-3)
  const owner = useContext(SideOwnerContext) ?? undefined;
  const fill = !!win?.fill;
  // 새 창이 창 가득 그린 칸은 붙지 않는다 (P43 - 새 창 안에서는 그 밖의 칸이 모두 붙는다)
  const docked = useDocked() && !fill;
  const fillRight = useFillRight();
  const panelRef = useRef<HTMLElement | null>(null);
  useSaveKey(true, panelRef, onSave);
  useWindowSave(win?.key, onSave);
  useBodyScrollLock(!docked);
  const vv = useVisualViewport(true);
  // 휴대폰(덮는 배너)에서도 다시 연 칸이 맨 앞으로 오게 층에 다시 선다
  const zIndex = useModalLayer(!docked, onClose, raise);
  // 옆에 붙은 칸은 팝업이 아니지만 휴대폰 뒤로가기는 칸을 닫아야 한다 (안 그러면 크롬이 닫힌다)
  useBackLayer(docked, onClose);
  const slot = useSideSlot(docked, raise);
  const backdrop = useBackdropClose(onBackdropClose);
  // 안쪽: 창 안에서 띄운 작은 창은 '그 창'이 아니다(null) · 머리 ↗는 오른쪽 줄에 붙은 창의 맨 바깥 틀에서만 · 머리 ?는 맨 바깥 틀이면 어디서나(P89-6)
  const inner = (
    <WindowSlotContext.Provider value={null}>
      <PopoutTargetContext.Provider value={docked && win ? win.key : null}>
        <WindowHelpContext.Provider value={win?.help ?? null}>{children}</WindowHelpContext.Provider>
      </PopoutTargetContext.Provider>
    </WindowSlotContext.Provider>
  );

  if (docked) {
    const { className, style, 'data-side-slot': slotId } = sideSlotProps(slot);
    return createPortal(
      <aside ref={panelRef} aria-label={ariaLabel} data-panel-frame="side" data-window-key={owner} className={className} style={style} data-side-slot={slotId}>
        {inner}
      </aside>,
      getSideColumn(),
    );
  }

  if (fill) {
    return (
      <div className="fixed inset-0 flex" style={{ zIndex, right: fillRight }} data-panel-frame="window" data-window-key={owner}>
        <aside ref={panelRef as RefObject<HTMLElement>} aria-label={ariaLabel} className="relative bg-white h-full w-full flex flex-col">
          {inner}
        </aside>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 flex justify-end"
      style={{ left: vv.left, top: vv.top, width: vv.width, height: vv.height, zIndex }}
      data-panel-frame="banner"
      data-window-key={owner}
    >
      <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity duration-300" {...backdrop} />
      <aside
        ref={panelRef as RefObject<HTMLElement>}
        aria-label={ariaLabel}
        className="relative bg-white h-full w-full max-w-lg shadow-lg z-10 flex flex-col"
      >
        {inner}
      </aside>
    </div>
  );
}
