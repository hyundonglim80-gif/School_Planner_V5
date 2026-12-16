// 일정 수정 칸 아래 '📝 이은 메모' (12-16 사용자 '일정 수정창 하단에 공간이 남는데 일정 링크 메모를 보여 주면' → '적용해줘').
//   수업 창의 '📝 이은 메모'(lessons/LessonInfo - P92)와 같은 꼴: 이 일정에 이은 메모마다 제목(글 첫 줄) + 본문.
//   본문은 처음 다섯 줄만(아래 끝 흐림) - 넘치면 '더 보기'로 펴고 '접기'로 접는다. 편 것은 이 칸이 열려 있는 동안만
//   (메모 카드의 펼침 기억 notes/entryOpen을 쓰면 그 모듈이 첫 화면에서 조각으로 갈라져 첫 화면 JS가 0.2KB 는다 - 미리 보기라 칸마다로 충분).
//   제목을 누르면 그 메모 보기 칸(오른쪽 칸 새 탭). 이은 메모가 없으면 구역째 없다(자리도 없다).
//   메모만 - 이은 일정·수업은 위 '📑 연결 n개'에서 본다. 읽기만 한다(본문을 바꾸지 않는다).
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { isLive } from '../../data/select';
import type { Stored } from '../../data/types';
import { bodyAfterHeading, noteHeading } from '../../domain/noteTitle';
import FormattedText from '../../ui/FormattedText';
import { Glyph } from '../../ui/Icon';
import { openNotePanel } from '../notes/open';

/** 접혔을 때 보이는 본문 줄 수 (줄 간격 leading-relaxed = 1.625 - 높이는 본문 글자 크기(em)로 잰다: 글자 크기 %를 바꿔도 다섯 줄) */
const FOLD_LINES = 5;
const LINE_EM = 1.625;
const FOLD_EM = FOLD_LINES * LINE_EM;
const FADE = 'linear-gradient(to bottom, #000 calc(100% - 1.5rem), transparent)';

interface Props {
  sid: string;
  /** 이 일정에 이은 것 (메모·일정·수업 id) */
  linkIds: readonly string[] | undefined;
  /** 이 공간의 항목 표 (일정 칸이 이미 읽은 것) */
  items: Readonly<Record<string, Stored<'items'>>>;
}

export default function EventLinkedMemos({ sid, linkIds, items }: Props) {
  const memos = useMemo(
    () => [...new Set(linkIds ?? [])].map((id) => items[id]).filter((it): it is Stored<'items'> => !!it && isLive(it) && it.kind === 'note'),
    [linkIds, items],
  );
  if (memos.length === 0) return null;
  return (
    <section data-event-memos={memos.length}>
      <h4 className="flex items-center gap-1 mb-1.5 text-xs font-bold text-slate-500">
        <Glyph e="📝" /> 이은 메모 {memos.length}
      </h4>
      <div className="space-y-2">
        {memos.map((it) => (
          <MemoCard key={it.id} sid={sid} item={it} />
        ))}
      </div>
    </section>
  );
}

function MemoCard({ sid, item }: { sid: string; item: Stored<'items'> }) {
  const head = noteHeading(item);
  const body = bodyAfterHeading(item.text, head.line).trimEnd();
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  /** 본문이 접힌 높이를 넘는다 (넘을 때만 더 보기·접기) */
  const [long, setLong] = useState(false);

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = () => {
      const em = parseFloat(getComputedStyle(box).fontSize) || 12;
      setLong(box.scrollHeight > FOLD_EM * em + 1);
    };
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(box);
    return () => ro?.disconnect();
  }, [body]);

  const folded = long && !open;
  const extras = [(item.attachments?.length ?? 0) > 0 && `📎 첨부 ${item.attachments!.length}`, (item.tables?.length ?? 0) > 0 && `표 ${item.tables!.length}`]
    .filter(Boolean)
    .join(' · ');

  return (
    <div data-event-memo={item.id} className={`rounded-xl border border-slate-200 bg-white px-3 py-2 ${item.done ? 'opacity-70' : ''}`}>
      <button
        type="button"
        data-event-memo-open={item.id}
        onClick={() => openNotePanel({ sid, date: item.date ?? null, id: item.id })}
        title="메모를 엽니다"
        className="w-full text-left flex items-start gap-1.5 text-sm font-bold text-slate-800 hover:text-primary transition-colors cursor-pointer"
      >
        <Glyph e="📝" className="shrink-0 mt-0.5" />
        <span className={`min-w-0 flex-1 break-words ${item.done ? 'line-through' : ''}`}>{head.title || '메모'}</span>
      </button>
      {body.trim() && (
        <div
          ref={boxRef}
          data-event-memo-body
          data-folded={folded ? '1' : '0'}
          className={`mt-1 text-xs text-slate-700 whitespace-pre-wrap break-words leading-relaxed ${folded ? 'overflow-hidden' : ''}`}
          style={folded ? { maxHeight: `${FOLD_EM}em`, maskImage: FADE, WebkitMaskImage: FADE } : undefined}
        >
          <FormattedText text={body} />
        </div>
      )}
      {(long || extras) && (
        <div className="mt-1 flex items-center gap-2 flex-wrap">
          {long && (
            <button
              type="button"
              data-event-memo-more={item.id}
              data-open={open ? '1' : '0'}
              onClick={() => setOpen((o) => !o)}
              className="tap-area text-2xs font-bold text-primary hover:underline cursor-pointer"
            >
              {open ? '접기' : '더 보기'} <Glyph e={open ? '▲' : '▼'} />
            </button>
          )}
          {extras && <span className="text-2xs text-slate-500">{extras} - 열어서 봅니다</span>}
        </div>
      )}
    </div>
  );
}
