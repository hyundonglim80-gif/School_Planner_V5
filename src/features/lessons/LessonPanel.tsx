// 수업 수정 칸 'N교시 수정' (V4 components/DetailEditModal.tsx 수업 갈래). 쓰는 칸 'lesson' = { sid, date, n }.
//   과목(교과 모드는 학년-반 + 과목)·비고(준비물)(P10-2 - 수업 메모와 한 칸), 🔗 링크 추가·📑 연결된 링크, 📊 조사표(P7-4 - 그 교시), 📘 진도 줄·진도 만들기(개인 공간), 삭제 = 그 교시 비우기.
//   ✕ 칸 비우기(10-29) = 칸의 글만 지운다(저장 전) - 다른 수업으로 바꿀 때.
//   칸은 그 교시의 **지금 내용**을 따라간다 - 연 채로 하루 화면이나 다른 기기에서 고치면 칸도 바뀐다(고치는 중이면 적던 것을 둔다 - V4 10-04).
//   저장·Ctrl+S, 좁은 화면에서 배경을 누르면 고친 것을 저장하고 닫는다(닫기·✕·ESC는 저장하지 않는다).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAskClose, useUnsavedCheck, type WindowProps } from '../../app/windows';
import { academicYearOf, shortDateLabel } from '../../domain/dateUtils';
import { classLabelOf } from '../../domain/roster';
import { useClasses } from '../class/classes';
import { openSeating } from '../seating/open';
import { openClassPhotos } from '../photos/open';
import { useLessonClassOf } from './lessonClass';
import { classEvalsOf, evalSubjectFilterOf } from '../../domain/evaluation';
import { openSubjectAttendanceCell } from '../subjectAttendance/open';
import { lessonsOn } from '../../domain/lessons';
import { periodLabel } from '../../domain/periodTimes';
import { normalizeSlotText, parseSlot } from '../../domain/teachingSlot';
import { useCommonSettings } from '../../app/prefs';
import { useDocs } from '../../data/select';
import { usePersonalSpaceId } from '../../data/session';
import { slotId } from '../../domain/progress';
import AutoTextarea from '../../ui/AutoTextarea';
import PopoutButton from '../../ui/PopoutButton';
import WindowHelpButton from '../../ui/WindowHelpButton';
import SidePanelFrame from '../../ui/SidePanelFrame';
import { lessonLinkId } from '../links/linkOps';
import { openLinker, openLinkViewer } from '../links/open';
import ProgressMarkLine, { ProgressCreateButton } from '../progress/ProgressMarkLine';
import { useProgressMarks } from '../progress/useProgress';
import { clearLesson, saveLesson } from './actions';
import { isEdited, type LessonEdit } from './lessonOps';
import type { LessonPanelParams } from './open';
import SlotPairInput from './SlotPairInput';
import { useSlotPairOptions, useTeaching } from './teaching';
import { useLessonSource } from './useLessons';
import { useEvaluations, useEvalsOn } from '../evaluations/evalData';
import { openEvalOverview, openEvaluation } from '../evaluations/open';
import { Glyph } from '../../ui/Icon';

const toolClass = 'px-3 py-1.5 bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100 rounded-xl text-xs font-bold transition-colors cursor-pointer';

export default function LessonPanel({ params, close, raise }: WindowProps<LessonPanelParams>) {
  const { sid, date, n } = params;
  const evalCount = useEvalsOn(date, sid).filter((e) => e.period === n).length;
  const src = useLessonSource(sid);
  const view = useMemo(() => lessonsOn(date, src), [date, src]);
  const cell = useMemo(() => view.cells.find((c) => c.n === n), [view, n]);
  const dayDoc = useDocs('lessonDays', sid)[date];
  const periods = useCommonSettings((s) => s.periods);
  const { isClassUnit } = useTeaching();
  const pairOptions = useSlotPairOptions(date, sid);
  const [saving, setSaving] = useState(false);
  // 진도는 개인 공간 수업으로 센다
  const inPersonal = sid === usePersonalSpaceId();
  const mark = useProgressMarks(date).marks[slotId(date, n)];

  const live: LessonEdit = { subject: cell?.subject ?? '', note: cell?.note ?? '' };
  // 고치기 시작하면 적던 것을 들고, 아니면 지금 내용을 따라간다
  const [typed, setTyped] = useState<LessonEdit | null>(null);
  /** 고치기 시작한 때의 내용 - 저장은 이 기기가 바꾼 칸만(P14-6 ■3: 그새 다른 기기가 고친 과목·비고를 되돌리지 않게) */
  const [typedFrom, setTypedFrom] = useState<LessonEdit | null>(null);
  const form = typed ?? live;
  const startTyping = (next: LessonEdit) => {
    if (typed === null) setTypedFrom(live);
    setTyped(next);
  };
  const set = (patch: Partial<LessonEdit>) => startTyping({ ...form, ...patch });
  const subjectToSave = (text: string) => (isClassUnit ? normalizeSlotText(text) : text.trim());
  const edit: LessonEdit = { ...form, subject: subjectToSave(form.subject) };
  const changed = !!cell && isEdited(cell, edit);

  // 교과 모드: 칸의 반이 그 학년도 명렬표에 있으면 그 반 도구 (개인 공간에서)
  const { classes } = useClasses();
  const slot = isClassUnit && form.subject ? parseSlot(form.subject) : null;
  const schoolYear = academicYearOf(date);
  const slotClass = slot?.cls && inPersonal ? classes.find((k) => k.year === schoolYear && classLabelOf(k) === slot.cls) : undefined;
  // 수업의 학급 (P79 - 📷 사진·📊 학급 조사표): 교과 모드 칸의 반, 반이 없으면 담임반
  const lessonClass = useLessonClassOf(date, sid)(subjectToSave(form.subject));
  const classLabel = lessonClass ? `${lessonClass.cls.grade}-${lessonClass.cls.num}` : '';
  const classEvals = classEvalsOf(useEvaluations(sid), { classId: lessonClass?.cls.id ?? '', date, period: n });
  const pastEvalCount = classEvals.length;

  const unsaved = useRef<(() => boolean) | null>(null);
  useEffect(() => {
    unsaved.current = () => typed !== null && changed;
  });
  useUnsavedCheck(unsaved);
  const askClose = useAskClose(close);

  const save = async (): Promise<boolean> => {
    if (!cell || saving) return false;
    setSaving(true);
    try {
      // 손대지 않은 칸은 지금 서버 판 그대로 (P14-6 ■3)
      const from = typedFrom ?? live;
      const mine: LessonEdit = {
        subject: edit.subject !== subjectToSave(from.subject) ? edit.subject : cell.subject,
        note: edit.note.trim() !== from.note.trim() ? edit.note : cell.note,
      };
      await saveLesson(sid, date, dayDoc, cell, mine, view.hiddenOld);
      // 저장한 모양을 칸에도 (적은 '403과학'이 아니라 '4-3 과학') - 이제 지금 내용을 따라간다
      setTyped(null);
      setTypedFrom(null);
      return true;
    } catch {
      return false;
    } finally {
      setSaving(false);
    }
  };

  // ✕ 칸 비우기 (10-29 메모 요청 #122·#123 - 수업을 바꿀 때 학년-반·과목·비고를 하나씩 지우지 않게): 칸에서만 지운다(저장 전 - 새로 적고 저장).
  const fieldsRef = useRef<HTMLDivElement>(null);
  const formEmpty = !form.subject.trim() && !form.note.trim();
  const clearForm = () => {
    startTyping({ subject: '', note: '' });
    fieldsRef.current?.querySelector('input')?.focus();
  };

  const remove = async () => {
    if (!cell || saving) return;
    setSaving(true);
    try {
      await clearLesson(sid, date, dayDoc, cell);
      close();
    } catch {
      // 안내는 저장 도우미가 했다
    } finally {
      setSaving(false);
    }
  };

  const id = lessonLinkId(date, n);
  const title = `${periodLabel(periods, n)} 수정`;
  const linkCount = cell?.linkIds.length ?? 0;

  return (
    <SidePanelFrame
      ariaLabel={title}
      onClose={askClose}
      onBackdropClose={() => void (changed ? save() : Promise.resolve(true)).then((ok) => ok && close())}
      onSave={() => void save()}
      raise={raise}
    >
      <div data-lesson-panel={id} className="flex flex-col h-full min-h-0">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-slate-800">{title}</h3>
            <p className="text-xs font-bold text-primary mt-0.5 truncate">
              {shortDateLabel(date)} 수업{cell?.changed ? ` · 이날만 바꾼 과목 (시간표: ${cell.base || '수업 없음'})` : ''}
            </p>
          </div>
          <div className="ml-auto flex items-center shrink-0">
            <WindowHelpButton />
            <PopoutButton />
          </div>
          <button type="button" data-close title="닫기" onClick={askClose} className="w-8 h-8 flex items-center justify-center rounded-full text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer">
            ✕
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-6 space-y-4" data-scroll-lock>
          <div className="flex flex-wrap gap-2 pb-4 border-b border-slate-100">
            <button type="button" data-lesson-panel-link onClick={() => openLinker({ sid, id })} className="px-3 py-1.5 bg-yellow-50 text-yellow-700 hover:bg-yellow-100 rounded-xl text-xs font-bold transition-colors cursor-pointer">
              <Glyph e="🔗" /> 링크 추가
            </button>
            {linkCount > 0 && (
              <button
                type="button"
                data-lesson-panel-links
                onClick={() => openLinkViewer({ sid, id })}
                className="px-3 py-1.5 bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                <Glyph e="📑" /> 연결된 링크 ({linkCount})
              </button>
            )}
            <button
              type="button"
              data-lesson-panel-evals={evalCount}
              onClick={() => openEvaluation({ sid, date, place: String(n), slot: subjectToSave(form.subject) })}
              className="px-3 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              <Glyph e="📊" /> 조사표{evalCount ? ` (${evalCount})` : ''}
            </button>
            {slotClass && (
              <>
                <button type="button" data-lesson-panel-tool="attendance" onClick={() => openSubjectAttendanceCell({ classId: slotClass.id, date, n, subject: slot?.subject })} className={toolClass} title={`${slot?.cls} ${n}교시 교과 출결`}>
                  <Glyph e="🙋" /> 출결
                </button>
                <button type="button" data-lesson-panel-tool="seating" onClick={() => openSeating({ classId: slotClass.id })} className={toolClass} title={`${slot?.cls} 자리표`}>
                  <Glyph e="🪑" /> 자리표
                </button>
                <button type="button" data-lesson-panel-tool="drawStudent" onClick={() => openSeating({ classId: slotClass.id, draw: true })} className={toolClass} title={`${slot?.cls} 발표자 뽑기`}>
                  <Glyph e="🎯" /> 뽑기
                </button>
              </>
            )}
            {lessonClass && (
              <button type="button" data-lesson-panel-tool="photos" onClick={() => openClassPhotos({ classId: lessonClass.cls.id, ask: true })} className={toolClass} title={`${classLabel} 학생 사진`}>
                <Glyph e="📷" /> 사진
              </button>
            )}
            {lessonClass && pastEvalCount > 0 && (
              <button
                type="button"
                data-lesson-panel-tool="pastEvals"
                data-past-eval-count={pastEvalCount}
                onClick={() => openEvalOverview({ classId: lessonClass.cls.id, subject: evalSubjectFilterOf(classEvals, lessonClass.subject) })}
                className="px-3 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                title={`${classLabel} 조사표 모아 보기`}
              >
                <Glyph e="📊" /> 학급 조사표 ({pastEvalCount})
              </button>
            )}
            {!mark && inPersonal && <ProgressCreateButton subject={subjectToSave(form.subject)} />}
          </div>
          {mark && <ProgressMarkLine mark={mark} date={date} period={n} alwaysShowAction wrap />}
          <div ref={fieldsRef}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-slate-500">{isClassUnit ? '학년-반 · 과목' : '과목'}</span>
              <button
                type="button"
                data-lesson-panel-reset
                onClick={clearForm}
                disabled={formEmpty}
                title={`${isClassUnit ? '학년-반·과목' : '과목'}·비고를 한 번에 지웁니다 - 새로 적고 저장하세요`}
                className="tap-area px-2 py-0.5 text-xs font-bold text-slate-500 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-default disabled:hover:bg-transparent disabled:hover:text-slate-500"
              >
                ✕ 칸 비우기
              </button>
            </div>
            {isClassUnit ? (
              <SlotPairInput
                value={form.subject}
                onValueChange={(v) => set({ subject: v })}
                classOptions={pairOptions.classes}
                subjectOptions={pairOptions.subjects}
                openOnFocus={false}
                inputClassName="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary"
              />
            ) : (
              <input
                type="text"
                data-lesson-panel-subject
                value={form.subject}
                onChange={(e) => set({ subject: e.target.value })}
                placeholder="과목"
                aria-label="과목"
                autoFocus
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary"
              />
            )}
          </div>
          <div>
            <span className="block text-xs font-bold text-slate-500 mb-1">비고</span>
            <AutoTextarea
              data-lesson-panel-note
              value={form.note}
              onChange={(e) => set({ note: e.target.value })}
              aria-label="비고"
              className="w-full min-h-[68px] px-3 py-2 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary"
            />
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between bg-slate-50">
          <button type="button" data-lesson-panel-clear onClick={() => void remove()} disabled={saving || !cell} className="px-4 py-2 text-xs font-bold text-red-500 hover:bg-red-50 rounded-xl transition-colors cursor-pointer">
            삭제
          </button>
          <div className="flex gap-2">
            <button type="button" data-lesson-panel-close onClick={askClose} disabled={saving} className="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer">
              닫기
            </button>
            <button
              type="button"
              data-lesson-panel-save
              onClick={() => void save()}
              disabled={saving || !cell}
              className="px-5 py-2 text-sm font-bold text-white bg-primary hover:bg-blue-600 rounded-xl shadow-xs transition-all disabled:opacity-50 cursor-pointer"
            >
              {saving ? '저장 중...' : '저장'}
            </button>
          </div>
        </div>
      </div>
    </SidePanelFrame>
  );
}
