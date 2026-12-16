// 수업 창 아래 '수업 정보' (P92 - 12-16 사용자 '과목만 나와 허전하다 - 앞뒤 차시·그 학급 조사표 등 수업에 필요한 정보를 밑에' → 결정 카드 '여섯 모두').
//   읽기만 하는 구역 다섯 - 내용이 있는 구역만 보인다(빈 구역은 자리도 없다):
//   ⏪ 지난 시간 · ⏩ 다음 시간 = 같은 칸 글자(같은 반·과목)의 바로 앞·뒤 수업 날짜·교시 + 그 수업의 진도 차시 + 그 수업에 이은 메모 첫 줄 - 누르면 그날 하루 화면.
//   📘 반별 진도 = 같은 과목을 하는 반마다 이날까지 한 마지막 차시(반이 적힌 진도가 둘 이상일 때 - 교과 모드).
//   🙋 이날 출결 = 그 수업 학급의 출석부(그날)·교과 출결(이 교시)에 적힌 학생 - 이름과 종류만(사유는 마우스를 올리면 - 교실 TV에 띄울 때).
//   📊 이 학급 조사표 = 최근 5개(이 교시에 쓴 것은 빼고) - 체크 'O n · X n', 평가·메모 '적음 n/m', 누르면 그 조사표 · 모두 보기 = 모아 보기.
//   📝 이은 메모 = 이 수업·이 차시(진도 쪽)에 이은 메모·일정의 본문 그대로 - 제목을 누르면 그 메모 보기 칸.
//   창 머리 교시 시각(⑤)은 LessonPanel이 적는다.
import { useMemo } from 'react';
import { setDate, setScope } from '../../app/nav';
import { useCommonSettings } from '../../app/prefs';
import { isLive, useDocs } from '../../data/select';
import { usePersonalSpaceId } from '../../data/session';
import { attendanceDocId, KIND_LABEL, KINDS, readMarks, recordText } from '../../domain/attendance';
import { addDays, shortDateLabel } from '../../domain/dateUtils';
import { EVAL_TYPE_LABEL, evalBrief, evalPlaceOf, evalSubjectFilterOf, sortEvals } from '../../domain/evaluation';
import { bodyAfterHeading, noteHeading } from '../../domain/noteTitle';
import { periodLabel } from '../../domain/periodTimes';
import { classStandings, lessonPageLabel, slotId, type ProgressMark } from '../../domain/progress';
import { isActive } from '../../domain/roster';
import { readSubjectPeriods, SUBJECT_KIND_LABEL, SUBJECT_KINDS, subjectAttendanceDocId } from '../../domain/subjectAttendance';
import { nextSlotOf, parseSlot, previousSlotOf } from '../../domain/teachingSlot';
import FormattedText from '../../ui/FormattedText';
import { Glyph } from '../../ui/Icon';
import { glyphText } from '../../ui/glyphText';
import { PICK_ON } from '../../ui/buttons';
import type { EvalItem } from '../evaluations/evalData';
import { openEvalOverview, openEvaluation } from '../evaluations/open';
import { openEventPanel } from '../events/open';
import { lessonLinkId } from '../links/linkOps';
import { openNotePanel } from '../notes/open';
import { requestFocus } from '../search/focus';
import type { LessonClass } from './lessonClass';
import { linkedMemoLine } from './lessonMemo';
import { cachedSubjects, useLessonSource } from './useLessons';

/** 지난·다음 시간을 찾는 날 수 (하루 카드 ⏪와 같다) */
const AROUND_DAYS = 60;
/** 학급 조사표 줄 수 */
const EVAL_ROWS = 5;

const HEAD = 'flex items-center gap-1 mb-1.5 text-xs font-bold text-slate-500';

interface Props {
  sid: string;
  date: string;
  n: number;
  /** 저장된 칸 글자 (고치는 중인 글이 아니라) */
  subject: string;
  /** 이 교시에 이은 것 */
  linkIds: readonly string[];
  /** 이 교시의 진도 */
  mark: ProgressMark | undefined;
  /** 진도 겹침 전체 (개인 공간 - 다른 공간이면 비었다) */
  marks: Readonly<Record<string, ProgressMark>>;
  lessonClass: LessonClass | null;
  /** 그 학급 조사표 (이 교시에 쓴 것은 뺐다) */
  classEvals: readonly EvalItem[];
}

/** '5/12차시 · 비유 표현 · 📖 12~13쪽 · 🎒 색연필' (민 교시는 '밀린 교시') */
function progressText(m: ProgressMark | undefined): string {
  if (!m) return '';
  if (m.index === null || !m.lesson) return m.bumped ? '밀린 교시' : '';
  const page = lessonPageLabel(m.lesson.page);
  return [`${m.index + 1}/${m.total}차시`, m.lesson.content.trim(), page && `📖 ${page}`, m.lesson.supplies.trim() && `🎒 ${m.lesson.supplies.trim()}`].filter(Boolean).join(' · ');
}

export default function LessonInfo({ sid, date, n, subject, linkIds, mark, marks, lessonClass, classEvals }: Props) {
  const src = useLessonSource(sid);
  const items = useDocs('items', sid);
  const periods = useCommonSettings((s) => s.periods);
  const personal = usePersonalSpaceId();
  const attDocs = useDocs('attendance', personal ?? '');
  const subjectAttDocs = useDocs('subjectAttendance', personal ?? '');

  // ① 지난·다음 시간 (같은 칸 글자 - 반·과목)
  const around = useMemo(() => {
    if (!subject.trim()) return { prev: null, next: null };
    const prev = previousSlotOf(cachedSubjects(src, addDays(date, -AROUND_DAYS), date), subject, date, n);
    const next = nextSlotOf(cachedSubjects(src, date, addDays(date, AROUND_DAYS)), subject, date, n);
    return { prev, next };
  }, [src, subject, date, n]);

  // ⑥ 반별 진도 (반이 적힌 칸만)
  const standings = useMemo(() => (parseSlot(subject).cls ? classStandings(marks, subject, date) : []), [marks, subject, date]);
  const myClass = parseSlot(subject).cls;

  // ④ 이날 출결 (그 수업 학급)
  const cls = lessonClass?.cls;
  const attendance = useMemo(() => {
    if (!cls) return { homeroom: [] as Array<{ kind: string; names: string[] }>, period: [] as Array<{ kind: string; names: string[] }>, full: [] as string[] };
    const bySid = new Map(cls.students.map((s) => [s.sid, s]));
    const nameOf = (sid: string) => bySid.get(sid)?.name ?? '(지운 학생)';
    const numOf = (sid: string) => bySid.get(sid)?.num ?? 999;
    const full: string[] = [];
    const day = readMarks(attDocs[attendanceDocId(cls.id, date)]?.records);
    const homeroom = KINDS.map((k) => {
      const sids = Object.keys(day)
        .filter((s) => day[s].kind === k)
        .sort((a, b) => numOf(a) - numOf(b));
      for (const s of sids) full.push(`${nameOf(s)} ${recordText(day[s])}`);
      return { kind: KIND_LABEL[k], names: sids.map(nameOf) };
    }).filter((g) => g.names.length > 0);
    const here = readSubjectPeriods(subjectAttDocs[subjectAttendanceDocId(cls.id, date)]?.periods)[String(n)] ?? {};
    const period = SUBJECT_KINDS.map((k) => {
      const sids = Object.keys(here)
        .filter((s) => here[s].kind === k)
        .sort((a, b) => numOf(a) - numOf(b));
      for (const s of sids) full.push(`${nameOf(s)} 이 교시 ${SUBJECT_KIND_LABEL[k]}${here[s].note ? ` - ${here[s].note}` : ''}`);
      return { kind: `이 교시 ${SUBJECT_KIND_LABEL[k]}`, names: sids.map(nameOf) };
    }).filter((g) => g.names.length > 0);
    return { homeroom, period, full };
  }, [cls, attDocs, subjectAttDocs, date, n]);
  const attGroups = [...attendance.homeroom, ...attendance.period];

  // ③ 이 학급 조사표 (최근 것부터)
  const sids = useMemo(() => (cls ? cls.students.filter(isActive).map((s) => s.sid) : []), [cls]);
  const recentEvals = useMemo(() => sortEvals(classEvals).reverse().slice(0, EVAL_ROWS), [classEvals]);

  // ② 이은 메모 (이 교시 + 진도 쪽 이 차시 - 겹치면 하나)
  const linked = useMemo(() => {
    const fromRow = new Set(mark?.lesson?.linkIds ?? []);
    const ids = [...new Set([...linkIds, ...fromRow])];
    return ids.map((id) => ({ id, item: items[id], row: fromRow.has(id) && !linkIds.includes(id) })).filter(({ item }) => !!item && isLive(item));
  }, [linkIds, mark, items]);

  const goToLesson = (d: string, p: string) => {
    setDate(d);
    setScope('day');
    requestFocus({ kind: 'lesson', id: lessonLinkId(d, p), date: d });
  };

  const aroundRow = (which: 'prev' | 'next', at: { date: string; period: string } | null) => {
    if (!at) return null;
    const prog = progressText(marks[slotId(at.date, at.period)]);
    const memo = linkedMemoLine(src.days[at.date]?.periods?.[at.period]?.linkIds, items);
    const label = which === 'prev' ? '지난 시간' : '다음 시간';
    return (
      <button
        type="button"
        data-lesson-info-around={which}
        data-around-date={at.date}
        onClick={() => goToLesson(at.date, at.period)}
        title={`누르면 ${shortDateLabel(at.date)} 하루 화면으로 갑니다`}
        className="w-full text-left px-3 py-2 rounded-xl border border-slate-200 bg-white hover:border-primary/50 hover:bg-slate-50 transition-colors cursor-pointer"
      >
        <span className="flex items-center gap-1 text-xs font-bold text-slate-700">
          <Glyph e={which === 'prev' ? '⏪' : '⏩'} /> {label}
          <span className="font-medium text-slate-500">· {shortDateLabel(at.date)} {periodLabel(periods, Number(at.period))}</span>
        </span>
        {prog && (
          <span data-around-progress className="mt-0.5 flex items-start gap-1 text-xs text-slate-600 break-words">
            <Glyph e="📘" className="shrink-0 mt-0.5" /> <span className="min-w-0">{glyphText(prog)}</span>
          </span>
        )}
        {memo && (
          <span data-around-memo className="mt-0.5 flex items-start gap-1 text-xs text-slate-700 break-words">
            <Glyph e="📝" className="shrink-0 mt-0.5" /> <span className="min-w-0">{memo}</span>
          </span>
        )}
      </button>
    );
  };

  const hasAround = !!(around.prev || around.next);
  const showStandings = standings.length >= 2;
  const showEvals = !!cls && classEvals.length > 0;
  if (!hasAround && !showStandings && attGroups.length === 0 && !showEvals && linked.length === 0) return null;

  return (
    <div data-lesson-info className="space-y-4 pt-4 border-t border-slate-100">
      {hasAround && (
        <section data-lesson-info-section="around" className="space-y-1.5">
          {aroundRow('prev', around.prev)}
          {aroundRow('next', around.next)}
        </section>
      )}

      {showStandings && (
        <section data-lesson-info-section="standings" data-standings={standings.length}>
          <h4 className={HEAD}>
            <Glyph e="📘" /> 반별 진도 <span className="font-medium">(이날까지 한 차시)</span>
          </h4>
          <div className="flex flex-wrap gap-1.5">
            {standings.map((s) => (
              <span
                key={s.cls}
                data-standing={s.cls}
                data-standing-done={s.done}
                title={`${s.cls}: ${shortDateLabel(s.date)}에 ${s.done}차시`}
                className={`px-2 py-0.5 rounded-full text-xs font-bold ${s.cls === myClass ? PICK_ON : 'bg-slate-50 text-slate-700 border border-slate-200'}`}
              >
                {s.cls} {s.done}/{s.total}
              </span>
            ))}
          </div>
        </section>
      )}

      {attGroups.length > 0 && (
        <section data-lesson-info-section="attendance" data-att-count={attendance.full.length} title={attendance.full.join('\n')}>
          <h4 className={HEAD}>
            <Glyph e="🙋" /> 이날 출결
          </h4>
          <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-700">
            {attGroups.map((g) => (
              <span key={g.kind}>
                <b className="font-bold text-rose-600">{g.kind}</b> {g.names.join('·')}
              </span>
            ))}
          </p>
        </section>
      )}

      {showEvals && cls && (
        <section data-lesson-info-section="evals">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <h4 className={`${HEAD} mb-0`}>
              <Glyph e="📊" /> 이 학급 조사표
            </h4>
            <button
              type="button"
              data-lesson-panel-tool="pastEvals"
              data-past-eval-count={classEvals.length}
              onClick={() => openEvalOverview({ classId: cls.id, subject: evalSubjectFilterOf(classEvals, lessonClass?.subject ?? '') })}
              className="tap-area px-2 py-0.5 rounded-lg text-xs font-bold text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer"
              title={`${cls.grade}-${cls.num} 조사표 모아 보기`}
            >
              모두 보기 ({classEvals.length})
            </button>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-clip">
            {recentEvals.map((ev) => {
              const brief = evalBrief(ev, sids);
              return (
                <button
                  key={ev.id}
                  type="button"
                  data-lesson-info-eval={ev.id}
                  onClick={() => openEvaluation({ sid, date: ev.date, place: evalPlaceOf(ev), evalId: ev.id })}
                  className="w-full text-left flex items-center gap-2 px-3 py-1.5 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <span className="shrink-0 text-2xs text-slate-500">{shortDateLabel(ev.date)}</span>
                  <span className="shrink-0 px-1.5 rounded-full text-2xs font-bold bg-emerald-50 text-emerald-700">{EVAL_TYPE_LABEL[ev.type]}</span>
                  <span className="flex-1 min-w-0 truncate text-xs font-bold text-slate-700">
                    {ev.title || '(제목 없음)'}
                    {ev.subject ? <span className="font-medium text-slate-500"> · {ev.subject}</span> : null}
                  </span>
                  {brief && <span data-eval-brief className="shrink-0 text-2xs font-bold text-slate-500">{brief}</span>}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {linked.length > 0 && (
        <section data-lesson-info-section="memos" data-memo-count={linked.length}>
          <h4 className={HEAD}>
            <Glyph e="📝" /> 이은 메모
          </h4>
          <div className="space-y-2">
            {linked.map(({ id, item, row }) => {
              const it = item!;
              const head = noteHeading(it);
              const body = bodyAfterHeading(it.text, head.line);
              const isEvent = it.kind === 'event';
              const open = () => (isEvent ? openEventPanel({ sid, date: it.date ?? date, id }) : openNotePanel({ sid, date: it.date ?? null, id }));
              const extras = [(it.attachments?.length ?? 0) > 0 && `📎 첨부 ${it.attachments!.length}`, (it.tables?.length ?? 0) > 0 && `표 ${it.tables!.length}`].filter(Boolean).join(' · ');
              return (
                <div key={id} data-lesson-info-memo={id} className="rounded-xl border border-slate-200 bg-white px-3 py-2">
                  <button
                    type="button"
                    data-lesson-info-memo-open={id}
                    onClick={open}
                    title={isEvent ? '일정 칸을 엽니다' : '메모를 엽니다'}
                    className="w-full text-left flex items-start gap-1.5 text-sm font-bold text-slate-800 hover:text-primary transition-colors cursor-pointer"
                  >
                    <Glyph e={isEvent ? '📌' : '📝'} className="shrink-0 mt-0.5" />
                    <span className="min-w-0 flex-1 break-words">{head.title || (isEvent ? '일정' : '메모')}</span>
                    {row && <span className="shrink-0 px-1.5 rounded-full text-2xs font-bold bg-blue-50 text-blue-700" title="진도표의 이 차시에 이은 메모">차시</span>}
                  </button>
                  {body.trim() && (
                    <div data-lesson-info-memo-body className="mt-1 text-xs text-slate-700 whitespace-pre-wrap break-words leading-relaxed">
                      <FormattedText text={body} />
                    </div>
                  )}
                  {extras && <p className="mt-1 text-2xs text-slate-500">{extras} - 열어서 봅니다</p>}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
