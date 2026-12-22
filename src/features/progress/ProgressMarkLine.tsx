// 수업 칸에 겹쳐 보이는 진도 한 줄 (V4 components/ProgressMarkLine). 하루 수업 칸·'N교시 수정' 칸이 쓴다.
//   📘 단원 · 5/12차시 · 비유 표현 · 📖 12~13쪽   🎒 준비물   [이 교시 밀기]
// 진도는 화면에만 겹친다 - 수업 칸(lessonDays)에는 쓰지 않는다. 밀기는 진도 문서의 bumps 한 칸만 바꾼다.
// 줄을 누르면 진도 관리 창이 그 진도로(과정이면 그 반 탭) 열린다.
// 그 차시에 이은 메모가 있으면 🔗 n(누르면 이은 메모 보기), 마우스를 올리면 🔗 = 그 차시에 메모 잇기(P10-4 - 진도 쪽 그 행에만 적는다).
// 🔗 잇기·이 교시 밀기는 PC 하루 카드에서 올렸을 때만 줄 끝에 겹쳐 뜬다 - 안 보일 때 자리를 차지하지 않는다(P58-1 사용자 요청, ui/cardTools FLOAT_LINE).
import { useState, type MouseEvent } from 'react';
import { lessonPageLabel, type ProgressMark } from '../../domain/progress';
import { useDocs } from '../../data/select';
import { usePersonalSpaceId } from '../../data/session';
import { setProgressBump } from './actions';
import { progressLinkId } from '../links/linkOps';
import { openLinkViewer } from '../links/open';
import { openLinkAdd } from '../links/linkAdd';
import { openProgress } from './open';
import { Glyph } from '../../ui/Icon';
import { FLOAT_LINE } from '../../ui/cardTools';
import { BTN_SUB } from '../../ui/buttons';

interface Props {
  mark: ProgressMark;
  date: string;
  period: number;
  /** 밀기 단추를 늘 보인다 (수정 칸). 아니면 PC에서는 마우스를 올렸을 때만 줄 끝에 겹쳐 (밀린 교시의 되돌리기는 늘) */
  alwaysShowAction?: boolean;
  /** 내용·쪽수는 다른 줄(하루 수업 카드 첫 줄)에 보이니 빼고 단원·차시·준비물만 */
  hideContent?: boolean;
  /** 생략하지 않고 줄을 바꿔 다 보인다 (수정 칸 - 아래 여유가 있다) */
  wrap?: boolean;
  /**
   * 좁은 카드(한 줄에 카드 둘 이상 - 메모 요청 #206 카드 열): 줄 끝 묶음을 아래 줄로 내리고, 🔗 잇기·이 교시 밀기는 빼서 교시를 눌러 연 수정 칸에서 한다
   * ('이 교시 밀기' 하나가 휴대폰 2열 카드의 글 폭 93px보다 넓어 카드 밖으로 나갔다). 🔗 n·밀린 교시의 되돌리기는 그대로
   */
  narrow?: boolean;
}

export default function ProgressMarkLine({ mark, date, period, alwaysShowAction = false, hideContent = false, wrap = false, narrow = false }: Props) {
  const [busy, setBusy] = useState(false);
  const sid = usePersonalSpaceId();
  const docs = useDocs('progress', sid);
  const lesson = mark.lesson;
  const page = lessonPageLabel(lesson?.page);

  const openPlan = (e: MouseEvent) => {
    e.stopPropagation();
    openProgress({ planId: mark.planId, ...(mark.cls ? { cls: mark.cls } : {}) });
  };

  const toggle = async (e: MouseEvent) => {
    e.stopPropagation();
    const plan = docs[mark.planId];
    if (!sid || !plan || busy) return;
    setBusy(true);
    try {
      await setProgressBump(sid, plan, date, period, !mark.bumped, `${mark.key} `);
    } catch {
      // 안내는 저장 도우미가 띄웠다
    } finally {
      setBusy(false);
    }
  };

  // PC 하루 카드: 🔗 잇기·밀기는 올렸을 때만 겹쳐 뜬다 (밀린 교시의 되돌리기·수정 칸은 늘 흐름 안)
  const floating = !alwaysShowAction && !mark.bumped;
  const hasLinks = !mark.bumped && !!sid && mark.row !== null && (lesson?.linkIds?.length ?? 0) > 0;
  const n = (mark.index ?? 0) + 1;
  const title = mark.bumped
    ? `${mark.key} 진도 - 이 교시는 밀어서 차시가 없습니다 (누르면 진도 관리)`
    : `${mark.key} 진도 ${mark.run.k}/${mark.run.n}차시 (전체 ${n}/${mark.total}차시)` +
      (lesson?.unit ? ` · ${lesson.unit}` : '') +
      (lesson?.content ? ` · ${lesson.content}` : '') +
      (page ? ` · 교과서 ${page}` : '') +
      (lesson?.supplies ? ` · 준비물 ${lesson.supplies}` : '') +
      ' (누르면 진도 관리)';

  return (
    <div data-progress-mark={mark.bumped ? 'bumped' : n} className={`flex text-base min-w-0 ${narrow ? 'flex-col gap-1' : 'gap-2 items-start'}`}>
      {/* 단원 · 차시 · 내용 · 준비물은 항목마다 줄을 바꿔 보인다 */}
      <div className="flex-1 min-w-0 flex flex-col items-start gap-0.5">
        <button
          type="button"
          data-progress-mark-open
          onClick={openPlan}
          title={title}
          className="max-w-full text-left underline decoration-dotted decoration-slate-300 underline-offset-2 hover:decoration-solid"
        >
          {mark.bumped ? (
            <span className="block text-amber-700 font-bold"><Glyph e="⏭" /> 밀림 · 이 교시는 차시 없음</span>
          ) : (
            hideContent ? (
              // 하루 수업 카드: 단원 오른쪽에 '70-71쪽(2/2차시)' 한 줄 (같은 작은 글자)
              <span className="flex flex-col items-start gap-0.5 min-w-0 max-w-full">
                {lesson?.unit ? (
                  <span className="max-w-full min-w-0 truncate text-indigo-500"><Glyph e="📘" /> {lesson.unit}</span>
                ) : (
                  <span className="text-indigo-500"><Glyph e="📘" /></span>
                )}
                <span className="text-indigo-700 tabular-nums">
                  {page && <span data-progress-page>{page}</span>}
                  <b>
                    ({mark.run.k}/{mark.run.n}차시)
                  </b>
                </span>
              </span>
            ) : (
            <>
              {lesson?.unit && (
                <span className={`block text-indigo-500 ${wrap ? 'whitespace-normal break-words' : 'truncate'}`}><Glyph e="📘" /> {lesson.unit}</span>
              )}
              <span className="block text-indigo-700">
                {!lesson?.unit && <><Glyph e="📘" /> </>}
                <b className="tabular-nums">
                  {mark.run.k}/{mark.run.n}차시
                </b>
              </span>
              {!hideContent && lesson?.content && (
                <span className={`block text-indigo-700 ${wrap ? 'whitespace-normal break-words' : 'truncate'}`}>{lesson.content}</span>
              )}
              {!hideContent && page && <span data-progress-page className="block text-indigo-700"><Glyph e="📖" /> {page}</span>}
            </>
            )
          )}
        </button>
        {!mark.bumped && lesson?.supplies && (
          <span data-progress-supplies className={`max-w-full text-amber-600 font-medium ${wrap ? 'whitespace-normal break-words' : 'truncate'}`} title={`준비물: ${lesson.supplies}`}>
            <Glyph e="🎒" /> {lesson.supplies}
          </span>
        )}
      </div>
      {/* 줄 끝 묶음: 🔗 n(이은 메모 - 늘)은 흐름 안, 🔗 잇기·밀기는 PC 하루 카드에서 그 왼쪽에 겹쳐 뜬다(P58-1) */}
      <span className="relative shrink-0 flex items-start gap-2 empty:hidden">
        {hasLinks && (
          <button
            type="button"
            data-progress-links={lesson!.linkIds!.length}
            onClick={(e) => {
              e.stopPropagation();
              openLinkViewer({ sid, id: progressLinkId(mark.planId, mark.row!) });
            }}
            className="shrink-0 bg-yellow-100 text-yellow-800 px-1.5 py-0.5 rounded font-bold border border-yellow-300 hover:bg-yellow-200 cursor-pointer"
            title={`이 차시에 이은 메모 ${lesson!.linkIds!.length}개`}
          >
            <Glyph e="🔗" /> {lesson!.linkIds!.length}
          </button>
        )}
        {!(narrow && floating) && (
          <span data-progress-actions className={floating ? `${FLOAT_LINE} ${hasLinks ? 'sm:pointer-fine:mr-1' : 'sm:pointer-fine:-mr-1'}` : 'flex items-center gap-2'}>
            {!mark.bumped && sid && mark.row !== null && (
              <button
                type="button"
                data-progress-link-add
                onClick={(e) => {
                  e.stopPropagation();
                  openLinkAdd({ sid, id: progressLinkId(mark.planId, mark.row!) });
                }}
                className="shrink-0 px-1 py-0.5 rounded text-slate-500 hover:text-yellow-700 hover:bg-yellow-50"
                title="이 차시에 메모 잇기 - 이 차시를 하는 모든 수업 칸과 그날 메모 칸에 보입니다"
                aria-label="이 차시에 메모 잇기"
              >
                <Glyph e="🔗" />
              </button>
            )}
            <button
              type="button"
              data-progress-bump={mark.bumped ? 'undo' : 'bump'}
              onClick={toggle}
              disabled={busy}
              className={`shrink-0 px-1.5 py-0.5 rounded border font-bold disabled:opacity-50 ${
                mark.bumped ? 'text-amber-700 border-amber-300 bg-amber-50 hover:bg-amber-100' : 'text-slate-500 border-slate-200 bg-white hover:bg-slate-50'
              }`}
              title={
                mark.bumped
                  ? '밀기를 되돌립니다 - 뒤 차시가 한 칸씩 당겨집니다'
                  : '이 교시에 수업을 못 했으면 밉니다 - 이 교시는 차시 없이 두고 뒤 차시가 한 칸씩 밀립니다'
              }
            >
              {mark.bumped ? '되돌리기' : '이 교시 밀기'}
            </button>
          </span>
        )}
      </span>
    </div>
  );
}

/** 이 교시에 진도가 없을 때 그 칸 글자로 진도 만들기 (V4 ProgressCreateButton) - 부르는 쪽이 개인 공간에서만 그린다 */
export function ProgressCreateButton({ subject }: { subject: string }) {
  const text = subject.trim();
  if (!text) return null;
  return (
    <button
      type="button"
      data-progress-create
      onClick={(e) => {
        e.stopPropagation();
        openProgress({ preset: text });
      }}
      title={`'${text}' 차시 목록을 넣어 시간표를 따라 몇 차시인지 보이게 합니다 (진도 관리)`}
      className={`px-3 py-1.5 ${BTN_SUB} rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer`}
    >
      <Glyph e="📘" /> 진도 만들기
    </button>
  );
}
