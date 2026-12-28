// 🔗 연결로 연 새 메모·새 일정 칸 위 띠 (P110 · 12-28 - links/linkAdd): 무엇에 이을 것인지 + 다른 새 것(📌 새 일정 / 📝 새 메모)
//   + 기존 것 고르기 📌 일정 · 📝 메모 · 🏫 수업 (사용자 결정 카드 '고르기 단추를 셋으로' - 누르면 연결 창이 그 탭으로)
// 메모·일정 쓰는 칸(notes/NotePanel · events/EventPanel)만 쓴다 - 그 칸은 나눠 받으니 이 띠도 첫 화면에 들지 않는다.
import { shortDateLabel } from '../../domain/dateUtils';
import { lessonsOn } from '../../domain/lessons';
import { titleKey } from '../../domain/noteTitle';
import { useDocs } from '../../data/select';
import { Glyph } from '../../ui/Icon';
import { BTN_SUB } from '../../ui/buttons';
import { useLessonSource } from '../lessons/useLessons';
import { newKindsFor, pickExistingTabs } from './linkAdd';
import { LINK_KIND_ICON, LINK_KIND_NAME, linkKindOf, parseLessonLink, parseProgressLink, progressEndOf, type LinkKind } from './linkOps';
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

/** 잇는 쪽 이름 한 줄 (그림 + 이름) - 이 띠와 고르는 창(links/LinkChooseWindow)이 함께 쓴다 */
export function LinkTargetName({ at }: { at: LinkWindowParams }) {
  const lesson = parseLessonLink(at.id);
  if (lesson) return <LessonName sid={at.sid} date={lesson.date} period={lesson.period} />;
  if (parseProgressLink(at.id)) return <ProgressName sid={at.sid} id={at.id} />;
  return <ItemName sid={at.sid} id={at.id} />;
}

interface Props {
  at: LinkWindowParams;
  /** 이 띠가 선 칸 - 메모 칸이면 '📌 새 일정', 일정 칸이면 '📝 새 메모'를 낸다 */
  here: LinkKind;
  /** 다른 새 것 칸으로 (같은 항목에 잇는다) */
  onNewOther: (kind: LinkKind) => void;
  onPickExisting: (tab: LinkerTab) => void;
}

export default function LinkToBar({ at, here, onNewOther, onPickExisting }: Props) {
  const others = newKindsFor(at.id).filter((k) => k !== here);
  const btn = `tap-area px-2.5 py-1 ${BTN_SUB} rounded-lg text-xs font-bold transition-colors cursor-pointer`;
  return (
    <div data-note-link-to={at.id} data-link-to-here={here} className="flex flex-col gap-1.5 rounded-xl border border-yellow-200 bg-yellow-50 px-3 py-2 text-xs text-yellow-900">
      <span className="min-w-0 truncate" data-note-link-to-name>
        <span className="font-bold">
          <Glyph e="🔗" /> 저장하면 이어집니다:
        </span>{' '}
        <LinkTargetName at={at} />
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        {others.map((k) => (
          <button
            key={k}
            type="button"
            data-link-to-new={k}
            onClick={() => onNewOther(k)}
            title={`${LINK_KIND_NAME[here]} 대신 새 ${LINK_KIND_NAME[k]}${k === 'event' ? '을' : '를'} 적어 잇습니다`}
            className={btn}
          >
            <Glyph e={LINK_KIND_ICON[k]} /> 새 {LINK_KIND_NAME[k]}
          </button>
        ))}
        {others.length > 0 && <span className="w-px h-4 bg-yellow-300 mx-0.5" aria-hidden />}
        <span className="font-bold" title="새로 만들지 않고 이미 있는 것을 골라 잇습니다 (연결 창이 그 탭으로 열립니다)">
          기존 것 고르기
        </span>
        {pickExistingTabs(at.id).map((k) => (
          <button key={k} type="button" data-note-link-pick={k} onClick={() => onPickExisting(k)} className={btn}>
            <Glyph e={LINK_KIND_ICON[k]} /> {LINK_KIND_NAME[k]}
          </button>
        ))}
      </div>
    </div>
  );
}
