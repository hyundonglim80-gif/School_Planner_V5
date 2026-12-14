// 모든 창의 바깥 틀 (V4 components/PopupFrame.tsx). 환경설정 '창 위치'(popupStyle)에 따라 그린다.
//
//   side + 넓은 화면(768px 이상) : 쓰는 칸처럼 화면 오른쪽 줄에 선다(sideColumn). 뒤 화면을 어둡게 덮지 않고 스크롤도 잠그지 않는다.
//   side + 좁은 화면(휴대폰)      : 어두운 배경 위로 오른쪽에서 뜨는 배너.
//   center (휴대폰 '가운데 창')   : 화면 가운데에 뜨는 창.
//   popup (PC '팝업창', 11-09)    : 창 목록이 브라우저 팝업창으로 띄운다(app/popupWindows - 그 안은 아래 '새 창').
//                                  이 창 안에 남는 것(링크 고르기처럼 값을 돌려주는 창·브라우저가 막았을 때)은 가운데.
//   새 창(ui/popout)              : 새 창으로 옮긴 그 창은 창 가득, 그 안에서 연 다른 창은 새 창 오른쪽에 나눠 선다(P43 - 큰 창 오른쪽 칸과 같다, ↗로 또 새 창).
//   오른쪽 줄에 붙은 창은 머리 ↗(ModalShell → ui/PopoutButton)로 새 창으로 옮긴다(10-28).
//
// 어느 모양이든 창 층(app/history의 useModalLayer)에 똑같이 든다. 그래서 겹쳐 연 창의 순서, ESC로 모두 닫기,
// 뒤로가기로 한 겹씩 닫기가 모양과 상관없이 그대로다.
// 화면을 덮는 모양(가운데·휴대폰 배너)은 aria-modal - 열면 초점이 안으로, Tab은 안에서 돌고, 닫으면 연 단추로(ui/useDialogFocus, P22-7).
import { useContext, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useModalLayer } from '../app/history';
import { useLayoutPrefs } from '../app/layoutPrefs';
import { useWindowSave } from '../app/windows';
import { POPOUT, PopoutTargetContext, WindowHelpContext, WindowSlotContext } from './popout';
import { getSideColumn, SideOwnerContext, sideSlotProps, useDocked, useFillRight, useSideSlot } from './sideColumn';
import { useBackdropClose } from './useBackdropClose';
import { useBodyScrollLock } from './useBodyScrollLock';
import { useDialogFocus } from './useDialogFocus';
import { useSaveKey } from './useSaveKey';
import { useVisualViewport } from './useVisualViewport';

export type ModalWidth = 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '4xl';

const CENTER_WIDTH: Record<ModalWidth, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
  '4xl': 'max-w-4xl',
};

interface PopupFrameProps {
  isOpen: boolean;
  onClose: () => void;
  /** 바뀌면 보이는 탭이 된다 (이미 열린 창을 다시 열 때 - 창 목록이 넘겨준다) */
  raise?: number;
  /** 가운데 창의 폭. 오른쪽 칸·휴대폰 배너는 폭이 모두 같다. */
  width?: ModalWidth;
  /** 배경을 눌렀을 때 할 일. 주지 않으면 열린 창을 모두 닫는다. (옆에 붙은 칸에는 배경이 없다) */
  onBackdropClose?: () => void;
  /** 가운데 창의 판에 더할 class */
  cardClassName?: string;
  /** Ctrl+S로 할 저장 (ui/useSaveKey). 주지 않으면 글을 쓰던 입력칸이 든 <form>을 제출한다. */
  onSave?: () => void;
  /** 창 이름 (탭 이름·화면 낭독기) */
  ariaLabel?: string;
  children: ReactNode;
}

export default function PopupFrame({
  isOpen,
  onClose,
  width = 'md',
  onBackdropClose,
  cardClassName = '',
  onSave,
  raise,
  ariaLabel,
  children,
}: PopupFrameProps) {
  const cardRef = useRef<HTMLElement | null>(null);
  useSaveKey(isOpen, cardRef, onSave);
  const win = useContext(WindowSlotContext);
  // 어느 창의 틀인가 (창 목록의 key - 단추 대신 누르기가 자리를 찾는다, P28-3). 창 안에서 띄운 작은 창도 그 창의 것
  const owner = useContext(SideOwnerContext) ?? undefined;
  useWindowSave(isOpen ? win?.key : null, onSave);
  const fill = !!win?.fill;
  // 새 창 안에서는 창 위치와 상관없이 붙는다(P43 - 창 가득 그린 처음 칸만 빼고)
  const side = useLayoutPrefs((s) => s.popupStyle) === 'side' || !!POPOUT;
  const wide = useDocked();
  const docked = isOpen && side && wide && !fill;
  // 새 창의 창 가득 칸 - 분할 칸이 서면 그 폭만큼 비킨다
  const fillRight = useFillRight();

  // 옆에 붙은 칸은 왼쪽 화면과 함께 쓰므로 본문 스크롤을 잠그지 않는다
  useBodyScrollLock(isOpen && !docked);
  const vv = useVisualViewport(isOpen);
  const zIndex = useModalLayer(isOpen, onClose, raise);
  const backdrop = useBackdropClose(onBackdropClose);
  const slot = useSideSlot(docked, raise);
  // 화면을 덮는 창(가운데·휴대폰 배너)만 초점을 안으로 옮기고 가둔다 - 오른쪽 줄·새 창 가득은 화면을 같이 쓴다 (P22-7)
  useDialogFocus(isOpen && !docked && !fill, cardRef);

  if (!isOpen) return null;

  // 안쪽: 창 안에서 띄운 작은 창은 '그 창'이 아니다(null) · 머리 ↗는 오른쪽 줄에 붙은 창의 맨 바깥 틀에서만(새 창의 분할 칸도 - P43) · 머리 ?는 맨 바깥 틀이면 어디서나(P89-6)
  const inner = (
    <WindowSlotContext.Provider value={null}>
      <PopoutTargetContext.Provider value={docked && win ? win.key : null}>
        <WindowHelpContext.Provider value={win?.help ?? null}>{children}</WindowHelpContext.Provider>
      </PopoutTargetContext.Provider>
    </WindowSlotContext.Provider>
  );

  if (fill) {
    return (
      <div className="fixed inset-0 flex" style={{ zIndex, right: fillRight }} data-popup-frame="window" data-window-key={owner}>
        <div
          ref={cardRef as RefObject<HTMLDivElement>}
          role="dialog"
          aria-label={ariaLabel}
          data-popup-card
          className="relative bg-white h-full w-full flex flex-col overflow-y-auto overscroll-contain"
        >
          {inner}
        </div>
      </div>
    );
  }

  if (docked) {
    const { className, style, 'data-side-slot': slotId } = sideSlotProps(slot);
    return createPortal(
      <section
        ref={cardRef}
        role="dialog"
        aria-label={ariaLabel}
        data-popup-card
        data-popup-frame="side"
        data-window-key={owner}
        data-side-slot={slotId}
        className={className}
        style={style}
      >
        {inner}
      </section>,
      getSideColumn(),
    );
  }

  if (side) {
    return (
      <div
        className="fixed inset-0 flex justify-end"
        style={{ left: vv.left, top: vv.top, width: vv.width, height: vv.height, zIndex }}
        data-popup-frame="banner"
        data-window-key={owner}
      >
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" {...backdrop} />
        <div
          ref={cardRef as RefObject<HTMLDivElement>}
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          tabIndex={-1}
          data-popup-card
          className="relative bg-white h-full w-full max-w-lg shadow-lg flex flex-col overflow-y-auto overscroll-contain outline-none"
        >
          {inner}
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 flex items-start justify-center overflow-y-auto p-4 bg-slate-900/40 backdrop-blur-sm"
      style={{ left: vv.left, top: vv.top, width: vv.width, height: vv.height, zIndex }}
      data-popup-frame="center"
      data-window-key={owner}
      {...backdrop}
    >
      {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- 창 판 - 배경으로 누르기가 새지 않게 막기만 (P22-7) */}
      <div
        ref={cardRef as RefObject<HTMLDivElement>}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        tabIndex={-1}
        data-popup-card
        className={`outline-none bg-white w-full ${CENTER_WIDTH[width]} max-h-full rounded-xl shadow-lg border border-slate-200 flex flex-col overflow-hidden ${cardClassName}`}
        onClick={(e) => e.stopPropagation()}
      >
        {inner}
      </div>
    </div>
  );
}
