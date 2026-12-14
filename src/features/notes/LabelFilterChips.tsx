// 라벨로 보기 칩 (V4 features/memo/MemoScreen의 filterChip·DayJournal의 라벨 버튼 - 메모 화면과 하루 기록 칸이 함께 쓴다).
//
// - 윈도우 탐색기처럼(domain/labelTree clickFilterLabel): 그냥 누르기 = 하나만, Ctrl = 더하기·빼기, Shift = 앞서 누른 것부터 범위. ESC = 모두 떼기(부르는 화면이 건다).
//   휴대폰은 길게 누르기 = Ctrl+누르기(P57-2 ■4 - 공간 칩·일정 카드와 같은 길 ui/longPress). 범위는 휴대폰에 없다(하나씩 길게 누르면 된다).
// - 하위가 있는 상위는 칩 안 왼쪽 ▸/▾로 접고 편다 - 화면을 열면 모두 접혀 있다. 상위를 고르면 하위도 함께(하위 칩이 옅게 칠해진다).
//   하위 끝 '기타'(점선 - 진짜 라벨이 아니다) = 하위 없이 그 상위만 붙은 항목. 접었어도 고른 하위·기타는 보인다.
// - 고른 칩은 ✓와 테두리 고리, 안 고른 칩은 흐리게(색이 옅은 라벨도 구분되게 - V4). 옆 숫자는 그 칩으로 걸리는 수(부르는 화면이 센다).
import { useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { labelColor } from '../../domain/labels';
import { clickFilterLabel, filterChipOrder, isOtherKey, labelPath, otherKey, otherParentOf, type LabelFilter } from '../../domain/labelTree';
import type { LabelTree } from '../../data/select';
import { Glyph } from '../../ui/Icon';
import { useLongPress } from '../../ui/longPress';

interface ChipProps {
  /** 점검용 data-filter-chip 값 (라벨 id·'기타:상위'·'fav'·'all') */
  chipKey: string;
  text: ReactNode;
  title?: string;
  count: number;
  selected: boolean;
  /** 상위를 골라 함께 걸러지는 하위·기타 */
  included?: boolean;
  /** '기타' 칩 */
  other?: boolean;
  /** 칩 안 왼쪽에 ▸/▾가 앉는다 */
  caret?: boolean;
  row?: boolean;
  selectedStyle?: CSSProperties;
  selectedClass?: string;
  onClick: (e: MouseEvent) => void;
  /** 손가락으로 길게 누르기 (주면 - 라벨 칩은 Ctrl+누르기와 같은 더하기·빼기) */
  onLongPress?: () => void;
}

/** 칩 하나 (라벨 칩·즐겨찾기·전체 모두 같은 모양) */
export function FilterChip({ chipKey, text, title, count, selected, included, other, caret, row, selectedStyle, selectedClass = '', onClick, onLongPress }: ChipProps) {
  const empty = !!other && count === 0;
  const press = useLongPress(() => onLongPress?.());
  return (
    <button
      type="button"
      data-filter-chip={chipKey}
      aria-pressed={selected}
      {...(onLongPress ? press.handlers : {})}
      onClick={(e) => {
        if (press.consumed()) return;
        onClick(e);
      }}
      // Shift+누르기가 글자를 긁어 고르지 않게
      onMouseDown={(e) => e.shiftKey && e.preventDefault()}
      title={title ?? (typeof text === 'string' ? text : undefined)}
      className={`relative ${row ? '' : 'w-full'} flex items-center justify-between gap-1 ${empty && !selected ? 'opacity-40' : ''} ${
        caret ? 'pl-6 pr-1.5 sm:pl-7 sm:pr-3' : 'px-1.5 sm:px-3'
      } ${row ? 'py-1' : 'py-1.5 sm:py-2'} rounded-lg sm:rounded-xl text-xs text-left border transition-all cursor-pointer select-none ${
        selected
          ? `font-black ring-2 ring-slate-900/70 ring-offset-1 shadow-xs ${selectedClass}`
          : included
            ? 'font-bold bg-slate-100 text-slate-700 border-slate-400'
            : other
              ? 'font-bold bg-white text-slate-500 border-dashed border-slate-400 hover:opacity-100'
              : 'font-bold bg-slate-50 text-slate-600 border-slate-200 opacity-60 hover:opacity-100'
      }`}
      style={selected ? selectedStyle : undefined}
    >
      <span className="min-w-0 break-keep wrap-anywhere leading-tight">
        {selected && <span className="mr-0.5">✓</span>}
        {text}
      </span>
      <span
        data-filter-count
        className={`shrink-0 font-black ${
          row
            ? 'ml-1 px-1.5 rounded-full bg-black/10 text-current'
            : // 휴대폰 좁은 칸은 칩 모서리에 띄운다(칩 폭을 쓰지 않게) - 바탕색 테두리로 칩·고른 테에서 떼어 보이고, 칩 사이 간격을 넓혀 위 칩에 닿지 않는다(P89-9)
              'absolute -top-1.5 -right-1 min-w-4 h-4 px-1 rounded-full bg-slate-500 text-white text-2xs leading-4 text-center ring-2 ring-white sm:static sm:ring-0 sm:min-w-0 sm:h-auto sm:px-1.5 sm:bg-black/10 sm:text-current sm:text-xs sm:leading-normal'
        }`}
      >
        {count}
      </span>
    </button>
  );
}

interface Props {
  tree: LabelTree;
  filter: LabelFilter;
  onChange: (next: LabelFilter) => void;
  /** 칩으로 걸리는 수 (라벨 id 또는 otherKey) */
  countOf: (key: string) => number;
  /** 하루 기록 칸 - 한 줄로 */
  row?: boolean;
}

/** 라벨 칩들 (트리 차례) */
export default function LabelFilterChips({ tree, filter, onChange, countOf, row }: Props) {
  /** 펼친 상위 - 화면을 열면 모두 접혀 있다(펼친 것은 이 화면을 보는 동안만 - V4) */
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const anchor = useRef<string | null>(null);
  const isSelected = (key: string) => (isOtherKey(key) ? filter.others.includes(otherParentOf(key)) : filter.labels.includes(key));
  const order = filterChipOrder(tree.rows, (p) => !!open[p], isSelected);
  const pick = (key: string, c: { ctrl: boolean; shift: boolean }) => {
    onChange(clickFilterLabel(filter, key, c, order, anchor.current));
    if (!c.shift) anchor.current = key;
  };
  const click = (key: string, e: MouseEvent) => pick(key, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey });
  const long = (key: string) => () => pick(key, { ctrl: true, shift: false });
  const nameOf = (id: string) => tree.byId.get(id)?.name;

  const chip = (id: string, extra: { caret?: boolean; included?: boolean } = {}) => {
    const l = tree.byId.get(id);
    const c = labelColor(l?.color);
    return (
      <FilterChip
        key={id}
        chipKey={id}
        text={l?.name ?? ''}
        // 라벨 이름(상위 › 하위) + 고르는 법 - PC는 칩 아래 안내 줄 대신 마우스를 올리면 (#200)
        title={`${labelPath(id, tree.parents, nameOf)}\n${FILTER_HELP}`}
        count={countOf(id)}
        selected={isSelected(id)}
        included={extra.included}
        caret={extra.caret}
        row={row}
        selectedStyle={{ backgroundColor: c.bg, color: c.text, borderColor: c.border }}
        onClick={(e) => click(id, e)}
        onLongPress={long(id)}
      />
    );
  };

  return (
    <>
      {tree.rows
        .filter((r) => r.depth === 0)
        .map((r) => {
          if (!r.hasChildren) return chip(r.id);
          const isOpen = !!open[r.id];
          const parentOn = filter.labels.includes(r.id);
          const children = tree.rows.filter((c) => c.parent === r.id);
          const other = otherKey(r.id);
          const shown = isOpen ? children : children.filter((c) => filter.labels.includes(c.id));
          const showOther = isOpen || isSelected(other);
          const name = nameOf(r.id) ?? '';
          return (
            <div key={r.id} data-filter-group={r.id} className={row ? 'flex items-center gap-1 flex-wrap' : 'flex flex-col gap-2.5 sm:gap-1'}>
              <div className="relative">
                {chip(r.id, { caret: true })}
                <button
                  type="button"
                  data-filter-caret={r.id}
                  onClick={() => setOpen((prev) => ({ ...prev, [r.id]: !isOpen }))}
                  aria-expanded={isOpen}
                  aria-label={`${name} 하위 라벨 ${isOpen ? '접기' : '펼치기'}`}
                  title={`${name} 하위 라벨 ${isOpen ? '접기' : '펼치기'}`}
                  className="absolute left-0.5 sm:left-1 top-1/2 -translate-y-1/2 z-10 w-5 h-5 flex items-center justify-center rounded text-2xs text-slate-500 hover:bg-black/10 cursor-pointer"
                >
                  <Glyph e={isOpen ? '▾' : '▸'} />
                </button>
              </div>
              {(shown.length > 0 || showOther) && (
                <div className={row ? 'flex items-center gap-1 flex-wrap pl-1 border-l-2 border-slate-200' : 'ml-2 sm:ml-3 pl-1.5 sm:pl-2 border-l-2 border-slate-200 flex flex-col gap-2.5 sm:gap-1'}>
                  {shown.map((c) => chip(c.id, { included: parentOn }))}
                  {showOther && (
                    <FilterChip
                      chipKey={`기타:${r.id}`}
                      text="기타"
                      title={`하위 라벨 없이 ${name}만 붙은 것\n${FILTER_HELP}`}
                      count={countOf(other)}
                      selected={isSelected(other)}
                      included={parentOn}
                      other
                      row={row}
                      selectedStyle={{ backgroundColor: '#f1f5f9', color: '#334155', borderColor: '#94a3b8' }}
                      onClick={(e) => click(other, e)}
                      onLongPress={long(other)}
                    />
                  )}
                </div>
              )}
            </div>
          );
        })}
    </>
  );
}

/** 숨은 조작 안내 (V4 UX-AUDIT H4 - 키 조합은 글로 박지 않는다는 규칙의 예외: 마우스 누르기 방법이라 단축키가 아니다) - 라벨 칩에 마우스를 올리면 이름 아래 줄에 (#200) */
export const FILTER_HELP = '누르기: 그 라벨 하나만 · Ctrl+누르기(휴대폰은 길게 누르기): 더하기·빼기 · Shift+누르기: 범위 · ESC: 모두 떼기 · 상위를 고르면 하위도 함께 (▸로 펴서 \'기타\' = 상위만)';
/** 칩 아래(옆)에 보이던 짧은 안내 (P11-1 사용자 의견 - 옛 '?'는 뜻을 몰랐다) - 11-24 메모 요청 #200부터 PC(마우스)는 늘 적지 않고 칩에 마우스를 올리면 FILTER_HELP */
export const FILTER_HINT = 'Ctrl·Shift+누르기 = 여러 개';
/** 손가락 화면의 같은 안내 (P57-2 ■4 - 휴대폰에는 Ctrl·Shift가 없다) */
export const FILTER_HINT_TOUCH = '길게 누르기 = 여러 개';

/** 여러 개 고르기 안내 글 - 마우스 화면은 FILTER_HINT(감춘 채 - 부르는 쪽 `hidden pointer-coarse:…`, 칩 title이 대신), 손가락 화면(pointer: coarse)은 FILTER_HINT_TOUCH */
export function FilterHint() {
  return (
    <>
      <span className="pointer-coarse:hidden">{FILTER_HINT}</span>
      <span className="hidden pointer-coarse:inline">{FILTER_HINT_TOUCH}</span>
    </>
  );
}
