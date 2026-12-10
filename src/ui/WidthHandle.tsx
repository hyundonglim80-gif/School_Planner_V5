// 왼쪽 칸 폭 경계선 (P73-2 - 메모 화면 라벨 칸·설명서 차례). 한눈에·하루 화면 경계선(ui/SplitPane)과 같은 모양·같은 동작:
//   끌어서 폭 · 두 번 누르면 기본(onCommit(null)) · 초점을 두고 화살표 ±8px · PageUp/PageDown ±40px · Home/End 끝까지 (role="separator").
//   SplitPane은 두 칸의 비율(%)이고, 이것은 왼쪽 칸 하나의 폭(px)이다 - 오른쪽 본문은 남은 폭을 다 쓴다.
//   끄는 동안은 왼쪽 칸(target)의 CSS 변수(cssVar)만 바꾸고 놓을 때 한 번 알린다 - 칸 안 목록이 끌 때마다 다시 그려지지 않게.
//   axis 'y' = 위 칸 하나의 높이(px) - 하루 화면 위 칸(수업·일정) | 메모 칸(P73-3). 가로 경계선, 위아래로 끈다.
//   본문은 keepPx 이상 남긴다(폭만 - 높이는 화면이 스크롤하므로 max까지). data-split-handle을 달아 경계선에서 시작한 밀기가 화면을 넘기지 않는다(app/useGlobalGestures).
import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { SPLIT_HANDLE_PX } from './splitRatio';

interface Props {
  /** data-split-handle 이름 (점검이 찾는다) */
  name: string;
  /** 폭을 바꿀 왼쪽 칸 */
  target: RefObject<HTMLElement | null>;
  /** 왼쪽 칸이 폭으로 쓰는 CSS 변수 (예: --memo-nav-w) */
  cssVar: string;
  min: number;
  max: number;
  /** 오른쪽 본문에 남길 폭(px) */
  keepPx?: number;
  /** 놓았을 때·키로 바꿨을 때 (px). null = 두 번 눌러 기본으로 */
  onCommit: (px: number | null) => void;
  /** 경계선 이름 (읽어 주는 글) */
  label: string;
  className?: string;
  /** 가운데 가는 줄의 자리 (긴 칸에서는 sticky로 화면 안에 둔다) */
  barClassName?: string;
  style?: CSSProperties;
  /** 'x' = 왼쪽 칸 폭(기본) · 'y' = 위 칸 높이 */
  axis?: 'x' | 'y';
}

const STEP: Record<string, number> = { ArrowLeft: -8, ArrowUp: -8, ArrowRight: 8, ArrowDown: 8, PageUp: -40, PageDown: 40, Home: -10000, End: 10000 };

export default function WidthHandle({ name, target, cssVar, min, max, keepPx = 320, onCommit, label, className = '', barClassName = '', style, axis = 'x' }: Props) {
  const y = axis === 'y';
  const handleRef = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; w: number } | null>(null);
  const at = (e: { clientX: number; clientY: number }) => (y ? e.clientY : e.clientX);
  const drag = useRef<number | null>(null);

  const widthNow = () => {
    const r = target.current?.getBoundingClientRect();
    return r ? (y ? r.height : r.width) : min;
  };
  const clamp = (px: number) => {
    const box = target.current?.parentElement;
    const room = box && !y ? box.clientWidth - keepPx : max;
    return Math.round(Math.max(min, Math.min(max, room, px)));
  };
  const show = (px: number) => {
    target.current?.style.setProperty(cssVar, `${px}px`);
    handleRef.current?.setAttribute('aria-valuenow', String(px));
  };

  const end = (e: PointerEvent<HTMLDivElement>) => {
    if (!start.current) return;
    start.current = null;
    const px = drag.current;
    drag.current = null;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    document.body.style.userSelect = '';
    if (px !== null) onCommit(px);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = STEP[e.key];
    if (step === undefined || e.ctrlKey || e.altKey || e.shiftKey || e.metaKey) return;
    // 화면 단축키·스크롤로 가지 않게
    e.preventDefault();
    e.stopPropagation();
    onCommit(clamp(widthNow() + step));
  };

  return (
    <div
      ref={handleRef}
      role="separator"
      tabIndex={0}
      aria-orientation={y ? 'horizontal' : 'vertical'}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      title="끌어서 크기 조절 · 두 번 눌러 기본 크기"
      data-split-handle={name}
      className={`group shrink-0 touch-none flex justify-center rounded-full outline-none ${y ? 'cursor-row-resize items-center' : 'cursor-col-resize'} focus-visible:bg-primary/15 focus-visible:ring-2 focus-visible:ring-primary/50 ${className}`}
      style={{ [y ? 'height' : 'width']: SPLIT_HANDLE_PX, ...style }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        start.current = { x: at(e), w: widthNow() };
        drag.current = null;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        document.body.style.userSelect = 'none';
        e.preventDefault();
      }}
      onPointerMove={(e) => {
        const s = start.current;
        if (!s) return;
        const px = clamp(s.w + at(e) - s.x);
        drag.current = px;
        show(px);
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onKeyDown={onKeyDown}
      onDoubleClick={() => {
        // 끌며 직접 적은 값도 걷는다 - 기본 폭(null)이던 칸은 React가 지울 값이 없다고 본다
        target.current?.style.removeProperty(cssVar);
        onCommit(null);
      }}
    >
      <div className={`${y ? 'h-0.5 w-10' : 'w-0.5 h-10'} rounded-full bg-slate-200 group-hover:bg-primary/60 group-focus-visible:bg-primary transition-colors ${barClassName}`} />
    </div>
  );
}
