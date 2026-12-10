// 격자(grid) 칸 사이 경계선 (12-09 사용자 요청 - 한눈에 왼쪽 무리의 이번 달 칸 폭·요일 칸 윗줄/아랫줄 높이).
//   SplitPane은 칸 둘을 감싸는 틀이라, 칸이 한 격자에 든 곳(요일 카드 줄)에는 이것을 격자의 자식으로 넣는다 - 흐름 밖(absolute)에 떠서 칸 사이 틈에 놓인다.
//   격자 = 앞 몫(%)·뒤 몫(나머지)을 fr로 나눈 줄 - 틀(template)은 쓰는 화면이 짓고(template), 끄는 동안은 이 부품이 격자 style만 바꾼다(놓을 때 한 번 onCommit).
//   SplitPane과 같다: 마우스를 올리면 크기 조절 화살표 · 두 번 누르면 기본(null) · 화살표 ±2% · PageUp/PageDown ±10% · Home/End · data-split-handle(화면 넘기기가 아니다).
//   자리 = 격자 안쪽 여백 + (안쪽 폭 − 틈 합) × 앞 몫 - 셈은 CSS calc로 해서 격자 크기가 바뀌어도 따라간다.
import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { MAX_RATIO, MIN_RATIO, ratioAt, SPLIT_HANDLE_PX } from './splitRatio';

interface Props {
  name: string;
  /** col = 열 사이(세로 경계선 - 폭을 바꾼다), row = 줄 사이(가로 경계선 - 높이를 바꾼다) */
  axis: 'col' | 'row';
  /** 앞 몫(%) */
  ratio: number;
  onCommit: (ratio: number | null) => void;
  /** 격자 template(gridTemplateColumns 또는 gridTemplateRows) - 몫을 넣으면 */
  template: (ratio: number) => string;
  /** 그 축의 틈 수(열 넷이면 셋) - 몫은 틈을 뺀 길이에 대한 것 */
  gaps: number;
  /** 앞·뒤 몫 최소 길이(px, 틈을 뺀 줄 길이) */
  minFirst: number;
  minSecond: number;
  label: string;
  /** 경계선이 걸치는 자리 (다른 축 - 예: 가로 경계선을 요일 칸 위에만) */
  span?: { start: string; end: string };
}

const px = (v: string) => Number.parseFloat(v) || 0;

export default function GridSplitHandle({ name, axis, ratio, onCommit, template, gaps, minFirst, minSecond, label, span }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const pressing = useRef(false);
  const drag = useRef<number | null>(null);
  const col = axis === 'col';

  /** 격자와 그 축의 줄 길이(틈·여백을 뺀) · 줄 시작 자리 */
  const measure = () => {
    const grid = ref.current?.parentElement;
    if (!grid) return null;
    const cs = getComputedStyle(grid);
    const rect = grid.getBoundingClientRect();
    const padStart = px(col ? cs.paddingLeft : cs.paddingTop);
    const padEnd = px(col ? cs.paddingRight : cs.paddingBottom);
    const gap = px(col ? cs.columnGap : cs.rowGap);
    const outer = col ? grid.clientWidth : grid.clientHeight;
    const start = (col ? rect.left + grid.clientLeft : rect.top + grid.clientTop) + padStart;
    return { grid, gap, start, tracks: outer - padStart - padEnd - gap * gaps };
  };

  const show = (r: number) => {
    const m = measure();
    if (!m) return;
    m.grid.style.setProperty(col ? 'grid-template-columns' : 'grid-template-rows', template(r));
    ref.current?.style.setProperty('--grid-split', String(r));
    ref.current?.setAttribute('aria-valuenow', String(Math.round(r)));
  };

  const at = (e: PointerEvent) => {
    const m = measure();
    if (!m) return null;
    // 손 자리 = 앞 몫 끝 + 틈 반
    return ratioAt((col ? e.clientX : e.clientY) - m.start - m.gap / 2, m.tracks, minFirst, minSecond);
  };

  const end = (e: PointerEvent<HTMLDivElement>) => {
    if (!pressing.current) return;
    pressing.current = false;
    const r = drag.current;
    drag.current = null;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    document.body.style.userSelect = '';
    if (r !== null) onCommit(r);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowLeft: -2, ArrowUp: -2, ArrowRight: 2, ArrowDown: 2, PageUp: -10, PageDown: 10, Home: -100, End: 100 }[e.key];
    if (step === undefined || e.ctrlKey || e.altKey || e.shiftKey || e.metaKey) return;
    e.preventDefault();
    e.stopPropagation();
    const m = measure();
    const size = m?.tracks ?? 0;
    const next = ratioAt(((ratio + step) / 100) * size, size, minFirst, minSecond);
    if (next !== null) onCommit(next);
  };

  // 앞 몫 끝 = 여백 + (안쪽 길이 − 틈 합) × 몫, 거기서 틈 가운데에 경계선 가운데를 맞춘다 (100% = 격자의 여백 상자)
  const pad = 'var(--grid-pad, 0.25rem)';
  const gap = 'var(--grid-gap, 0.5rem)';
  const along = `calc(${pad} + (100% - 2 * ${pad} - ${gaps} * ${gap}) * var(--grid-split) / 100 + ${gap} / 2 - ${SPLIT_HANDLE_PX / 2}px)`;
  const style = {
    ['--grid-split' as string]: ratio,
    position: 'absolute',
    ...(col
      ? { left: along, width: SPLIT_HANDLE_PX, top: span?.start ?? pad, bottom: span?.end ?? pad }
      : { top: along, height: SPLIT_HANDLE_PX, left: span?.start ?? pad, right: span?.end ?? pad }),
  } as CSSProperties;

  return (
    <div
      ref={ref}
      role="separator"
      tabIndex={0}
      aria-orientation={col ? 'vertical' : 'horizontal'}
      aria-label={label}
      aria-valuemin={MIN_RATIO}
      aria-valuemax={MAX_RATIO}
      aria-valuenow={Math.round(ratio)}
      title="끌어서 크기 조절 · 두 번 눌러 기본 크기"
      data-split-handle={name}
      className={`group z-10 print:hidden touch-none flex items-center justify-center rounded-full outline-none focus-visible:bg-primary/15 focus-visible:ring-2 focus-visible:ring-primary/50 ${
        col ? 'cursor-col-resize' : 'cursor-row-resize'
      }`}
      style={style}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        pressing.current = true;
        drag.current = null;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        document.body.style.userSelect = 'none';
        e.preventDefault();
        // 카드 끌기·누르기로 가지 않게
        e.stopPropagation();
      }}
      onPointerMove={(e) => {
        if (!pressing.current) return;
        const r = at(e);
        if (r === null) return;
        drag.current = r;
        show(r);
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={onKeyDown}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onCommit(null);
      }}
    >
      <div
        className={`rounded-full bg-slate-200 group-hover:bg-primary/60 group-focus-visible:bg-primary transition-colors ${col ? 'w-0.5 h-10' : 'h-0.5 w-10'}`}
      />
    </div>
  );
}
