// ↓ CSV (P69 - 학급 하나·전체로 나뉘었던 ↓ 둘을 하나로): 누르면 단추 아래에 겹쳐 뜨는 작은 판 - 학급 칩 여러 개(지금 학급이 켜진 채)
//   + 빠른 고르기(이 학년 · 이 학년도 · 전체) → ↓ 받기. 저장된 학급이 하나뿐이면 판 없이 곧바로 받는다.
//   ESC = 판만 닫는다(학급 화면 오른쪽 칸 닫기로 번지지 않게), 바깥을 누르면 닫힌다.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { classIdOf, classIdsInScope, classLabelOf, type CsvScope, type RosterClass } from '../../domain/roster';
import { BTN_MAIN, PICK_ON } from '../../ui/buttons';
import type { ClassItem } from './classes';

interface Props {
  /** 저장된 학급 (고치는 중인 것이 아니라 - 파일과 계정이 같은 것을 담게) */
  classes: readonly ClassItem[];
  /** 지금 고른 학급 - 처음 켜진 칩·빠른 고르기의 기준 */
  base: Pick<RosterClass, 'year' | 'grade' | 'num'> | undefined;
  onDownload: (ids: string[]) => void;
}

const CHIP_OFF = 'bg-slate-100 text-slate-600 border border-slate-100 hover:bg-slate-200';

export default function RosterCsvDown({ classes, base, onDownload }: Props) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const goRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  /** 판이 화면 가장자리 밖으로 나가면 안으로 민 만큼 (휴대폰 - 단추가 줄의 왼쪽에 오면 오른쪽 맞춤 판이 왼쪽 밖으로 나갔다) */
  const [shift, setShift] = useState(0);

  const close = (back: boolean) => {
    setOpen(false);
    if (back) openRef.current?.focus();
  };

  // 바깥을 누르면 닫는다 (초점은 누른 곳에 둔다)
  useEffect(() => {
    if (!open) return;
    const doc = rootRef.current?.ownerDocument ?? document;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    doc.addEventListener('mousedown', onDown);
    return () => doc.removeEventListener('mousedown', onDown);
  }, [open]);

  // 연 바로 뒤 그리기 전에 재어 화면 안으로 민다
  useLayoutEffect(() => {
    const pop = popRef.current;
    if (!open || !pop) return;
    const r = pop.getBoundingClientRect();
    const width = pop.ownerDocument.documentElement.clientWidth;
    const room = 8;
    setShift(r.left < room ? room - r.left : r.right > width - room ? Math.max(room - r.left, width - room - r.right) : 0);
  }, [open]);

  // 열면 ↓ 받기에 초점 - 지금 학급이 켜져 있어 Enter 한 번이면 받는다, 판 안의 ESC를 판이 받는다
  useEffect(() => {
    if (open) goRef.current?.focus({ preventScroll: true });
  }, [open]);

  const toggleOpen = () => {
    if (open) return close(false);
    // 고를 것이 없다 - 곧바로 (없으면 받는 쪽이 안내)
    if (classes.length <= 1) return onDownload(classes.map((c) => c.id));
    const baseId = base ? classIdOf(base) : '';
    setPicked(classes.some((c) => c.id === baseId) ? [baseId] : []);
    setShift(0);
    setOpen(true);
  };

  const byYear = useMemo(() => {
    const out: Array<{ year: number; list: ClassItem[] }> = [];
    for (const c of classes) {
      const last = out[out.length - 1];
      if (last?.year === c.year) last.list.push(c);
      else out.push({ year: c.year, list: [c] });
    }
    return out;
  }, [classes]);

  const scopes: Array<{ id: CsvScope; label: string; title: string }> = [
    ...(base
      ? [
          { id: 'grade' as const, label: `${base.grade}학년`, title: `${base.year}학년도 ${base.grade}학년의 모든 반` },
          { id: 'year' as const, label: `${base.year}학년도`, title: `${base.year}학년도의 모든 학급` },
        ]
      : []),
    { id: 'all', label: '전체', title: '모든 학급' },
  ];
  const sameSet = (ids: string[]) => ids.length === picked.length && ids.every((id) => picked.includes(id));
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const students = classes.filter((c) => picked.includes(c.id)).reduce((n, c) => n + c.students.length, 0);

  const go = () => {
    // 학급 화면 차례대로 (고른 차례가 아니라)
    onDownload(classes.filter((c) => picked.includes(c.id)).map((c) => c.id));
    if (picked.length > 0) close(true);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!open || e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    close(true);
  };

  return (
    <div ref={rootRef} onKeyDown={onKeyDown} className="relative">
      <button
        ref={openRef}
        type="button"
        data-roster-csv-down
        aria-expanded={open}
        aria-haspopup="true"
        onClick={toggleOpen}
        title="명렬표를 CSV로 내려받기 - 학급을 여러 개 고를 수 있습니다 (학년도, 학년, 반, 번호, 이름, 성별, 상태, 특이사항)"
        className={`px-2 py-0.5 rounded text-xs font-bold cursor-pointer ${open ? PICK_ON : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'}`}
      >
        ↓ CSV
      </button>
      {open && (
        <div
          ref={popRef}
          style={shift ? { transform: `translateX(${shift}px)` } : undefined}
          data-roster-csv-pop
          role="group"
          aria-label="내려받을 학급"
          className="absolute right-0 top-full mt-1 z-30 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white shadow-lg p-2.5 space-y-2"
        >
          <div className="flex items-center gap-1.5 flex-wrap">
            {scopes.map((s) => {
              const ids = base ? classIdsInScope(classes, base, s.id) : classes.map((c) => c.id);
              const on = ids.length > 0 && sameSet(ids);
              return (
                <button
                  key={s.id}
                  type="button"
                  data-roster-csv-quick={s.id}
                  aria-pressed={on}
                  onClick={() => setPicked(ids)}
                  title={s.title}
                  className={`tap-area px-2 py-0.5 rounded-lg text-xs font-bold cursor-pointer ${on ? PICK_ON : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'}`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
          <div className="max-h-48 overflow-y-auto overscroll-contain space-y-1.5">
            {byYear.map(({ year, list }) => (
              <div key={year} className="flex items-start gap-1.5">
                {byYear.length > 1 && <span className="shrink-0 w-10 pt-0.5 text-2xs font-bold text-slate-500">{year}</span>}
                <div className="flex flex-wrap items-center gap-1.5">
                  {list.map((c) => {
                    const on = picked.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        data-roster-csv-pick={c.id}
                        aria-pressed={on}
                        onClick={() => toggle(c.id)}
                        title={`${c.year}학년도 ${c.grade}학년 ${c.num}반 (${c.students.length}명)`}
                        className={`tap-area px-2 py-0.5 rounded-full text-xs font-bold cursor-pointer ${on ? PICK_ON : CHIP_OFF}`}
                      >
                        {on ? '✓ ' : ''}
                        {classLabelOf(c)}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span data-roster-csv-total={picked.length} className="text-2xs font-semibold text-slate-500">
              {picked.length > 0 ? `학급 ${picked.length}개 · ${students}명` : '학급을 골라 주세요'}
            </span>
            <button ref={goRef} type="button" data-roster-csv-go onClick={go} className={`tap-area px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${BTN_MAIN}`}>
              ↓ 받기
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
