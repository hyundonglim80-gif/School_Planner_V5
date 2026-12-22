// 🔗 링크 추가로 연 새 메모 칸 위 띠 (P110 - links/linkAdd): 무엇에 이을 메모인지 + 기존 것 고르기 📌 일정 · 📝 메모 · 🏫 수업
//   (사용자 결정 카드 '고르기 단추를 셋으로' - 누르면 연결 창이 그 탭으로)
// 메모 쓰는 칸(notes/NotePanel)만 쓴다 - 그 칸은 나눠 받으니 이 띠도 첫 화면에 들지 않는다.
import { shortDateLabel } from '../../domain/dateUtils';
import { lessonsOn } from '../../domain/lessons';
import { titleKey } from '../../domain/noteTitle';
import { useDocs } from '../../data/select';
import { Glyph } from '../../ui/Icon';
import { BTN_SUB } from '../../ui/buttons';
import { useLessonSource } from '../lessons/useLessons';
import { pickExistingTabs } from './linkAdd';
import { LINK_KIND_ICON, LINK_KIND_NAME, linkKindOf, parseLessonLink, parseProgressLink, progressEndOf } from './linkOps';
import type { LinkerTab, LinkWindowParams } from './open';

/** 수업 한 줄 ('12/22 3교시 국어') - 연결 창 담은 것 글과 같다 */
function LessonName({ sid, date, period }: { sid: string; date: string; period: number }) {
  const src = useLessonSource(sid);
  const c = lessonsOn(date, src).cells.find((x) => x.n === period);
  return (
    <>
      <Glyph e={LINK_KIND_ICON.lesson} /> {shortDateLabel(date)} {period}교시 {c?.subject || '수업'}
    </>
  );
}

function ProgressName({ sid, id }: { sid: string; id: string }) {
  const docs = useDocs('progress', sid);
  return (
    <>
      <Glyph e="📘" /> {progressEndOf(id, docs)?.title ?? '진도 차시'}
    </>
  );
}

function ItemName({ sid, id }: { sid: string; id: string }) {
  const item = useDocs('items', sid)[id];
  if (!item || item.deletedAt) return <>{'(찾지 못한 항목)'}</>;
  return (
    <>
      <Glyph e={LINK_KIND_ICON[linkKindOf(item)]} /> {titleKey(item) || '(표·첨부만)'}
    </>
  );
}

export default function LinkToBar({ at, onPickExisting }: { at: LinkWindowParams; onPickExisting: (tab: LinkerTab) => void }) {
  const lesson = parseLessonLink(at.id);
  return (
    <div data-note-link-to={at.id} className="flex flex-col gap-1.5 rounded-xl border border-yellow-200 bg-yellow-50 px-3 py-2 text-xs text-yellow-900">
      <span className="min-w-0 truncate" data-note-link-to-name>
        <span className="font-bold">
          <Glyph e="🔗" /> 저장하면 이어집니다:
        </span>{' '}
        {lesson ? <LessonName sid={at.sid} date={lesson.date} period={lesson.period} /> : parseProgressLink(at.id) ? <ProgressName sid={at.sid} id={at.id} /> : <ItemName sid={at.sid} id={at.id} />}
      </span>
      <div className="flex flex-wrap items-center gap-1.5" title="새 메모 대신 이미 있는 것을 골라 잇습니다 (연결 창이 그 탭으로 열립니다)">
        <span className="font-bold">기존 것 고르기</span>
        {pickExistingTabs(at.id).map((k) => (
          <button
            key={k}
            type="button"
            data-note-link-pick={k}
            onClick={() => onPickExisting(k)}
            className={`tap-area px-2.5 py-1 ${BTN_SUB} rounded-lg text-xs font-bold transition-colors cursor-pointer`}
          >
            <Glyph e={LINK_KIND_ICON[k]} /> {LINK_KIND_NAME[k]}
          </button>
        ))}
      </div>
    </div>
  );
}
