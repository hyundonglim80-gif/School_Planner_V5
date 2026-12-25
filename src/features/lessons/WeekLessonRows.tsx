// 주간 요일 카드의 수업 줄 (V4 features/week/WeekGrid.tsx 수업 부분). 모든 요일에 같은 수의 교시 줄 - 같은 교시가 옆 요일과 나란히 선다.
//   빈 교시도 같은 높이(h-7)의 자리. 교시를 누르면 'N교시 수정' 칸(features/lessons/LessonPanel). 🔗 n = 연결된 것.
//   교과 모드는 반을 반 색 칩으로('5-2'), 과목은 작게. 오늘 카드는 지금 교시를 짚는다. 진도가 있으면 'k/n'(민 교시는 '밀림') 배지(P6-2).
//   그 주에 시간표도 적은 것도 없으면(blank) 교시 줄 대신 '⏰ 시간표 넣기' 한 줄 (P112 - 요일마다 '1교시 -' 여섯 줄이 섰다).
//   비고는 없다(P91-2 - 수업에 이은 메모는 🔗 n · 옛 P10-2 '과목 뒤 비고 첫 줄').
//   '바뀜' = 그날만 바꾼 과목(10-16 ✎에서 글자로) - 과목이 보이는 줄만(비운 칸은 title에 '이날만 비움', P11-1 - 빈 칸에 표시가 남았다).
import { openWindow } from '../../app/windows';
import type { LessonDayView } from '../../domain/lessons';
import { slotId, type ProgressMark } from '../../domain/progress';
import { parseSlot, type ClassColorClasses } from '../../domain/teachingSlot';
import { subjectColor } from '../../domain/subjectColor';
import { pressKeys } from '../../ui/pressKeys';
import { Glyph } from '../../ui/Icon';
import { LessonWraps } from './CalendarLessons';
import { hasLessons, lessonSubjects } from './lessonSubjects';

interface Props {
  date: string;
  view: LessonDayView;
  /** 이 주의 교시 줄 수 (요일끼리 같게) */
  rows: number;
  nowPeriod: number | null;
  isClassUnit: boolean;
  classColorOf: (cls: string) => ClassColorClasses;
  /** 교시마다 진도 (slotId → 진도) */
  marks: Record<string, ProgressMark>;
  onOpen: (n: number) => void;
  onLinks: (n: number) => void;
  /** 시간표를 아직 받지 못함 (P32-2) - 빈 교시 줄 대신 '받는 중', 높이는 교시 줄과 같게(받은 뒤 카드가 출렁이지 않게) */
  loading?: boolean;
  /** 과목 칩으로 (P59-2 - 환경설정 화면 배치 주간 수업) */
  chips?: boolean;
  /** 그 주(수업 줄이 서는 날 모두)에 시간표도 적은 것도 없다 - 교시 줄 대신 한 줄 (P112) */
  blank?: boolean;
}

const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();

export default function WeekLessonRows({ date, view, rows, nowPeriod, isClassUnit, classColorOf, marks, onOpen, onLinks, loading = false, chips = false, blank = false }: Props) {
  if (blank && !loading)
    return (
      <div className="mb-4" data-week-lessons={date} data-week-lessons-blank>
        <div className="text-xs font-extrabold text-slate-500 mb-2">수업</div>
        <button
          type="button"
          data-week-add-timetable
          onClick={(e) => {
            stop(e);
            openWindow('timetable');
          }}
          title="이 주는 시간표가 없습니다 - 눌러서 시간표 넣기 (이날만 적을 과목은 하루 화면 수업 칸에서)"
          className="tap-area w-full h-7 flex items-center justify-center gap-1 rounded-lg border border-dashed border-slate-200 text-xs text-slate-500 hover:bg-slate-50 hover:text-primary cursor-pointer"
        >
          <Glyph e="⏰" /> <span className="truncate">시간표 넣기</span>
        </button>
      </div>
    );
  // 과목 칩 (P59-2 - 환경설정 화면 배치 '주간 수업: 과목 칩'): 든 교시만 번호와 함께 줄바꿈(월간 그날 목록과 같은 꼴) - 빈 교시·진도·링크·비고는 수업 칸에서
  if (chips)
    return (
      <div className="mb-4" data-week-lessons={date} data-week-lessons-chips>
        <div className="text-xs font-extrabold text-slate-500 mb-2">수업</div>
        {loading ? (
          <div data-week-lessons-loading className="h-7 flex items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-500">
            수업을 받는 중…
          </div>
        ) : hasLessons(lessonSubjects(view)) ? (
          <LessonWraps date={date} subjects={lessonSubjects(view)} tag="week-chip" onOpen={(_d, n) => onOpen(n)} />
        ) : (
          <p className="text-xs text-slate-300">-</p>
        )}
      </div>
    );
  return (
    <div className="mb-4" data-week-lessons={date}>
      <div className="text-xs font-extrabold text-slate-500 mb-2 flex items-center gap-1">
        <span>수업</span>
      </div>
      {loading ? (
        <div
          data-week-lessons-loading
          // 줄 높이 h-7(1.75rem) × 줄 수 + 줄 사이 space-y-1(0.25rem)
          style={{ height: `${rows * 1.75 + Math.max(rows - 1, 0) * 0.25}rem` }}
          className="flex items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-500"
        >
          수업을 받는 중…
        </div>
      ) : (
        <div className="space-y-1">
          {Array.from({ length: rows }, (_, i) => i + 1).map((n) => {
            const c = view.cells.find((x) => x.n === n);
            const filled = !!c?.subject;
            const text = c?.subject ?? '';
            const links = c?.linkIds.length ?? 0;
            const slot = isClassUnit && c?.subject ? parseSlot(c.subject) : null;
            const now = nowPeriod === n;
            const mark = marks[slotId(date, n)];
            return (
              <div
                key={n}
                data-week-lesson={n}
                role="button"
                tabIndex={0}
                onKeyDown={pressKeys}
                data-now={now ? 'true' : undefined}
                onClick={(e) => {
                  stop(e);
                  onOpen(n);
                }}
                title={
                  filled
                    ? `${n}교시 ${c?.subject || ''}`
                    : `${n}교시 (비어 있음${c?.changed ? ` - 이날만 비움, 시간표: ${c.base}` : ''}) - 눌러서 수업 적기`
                }
                className={`h-7 flex items-center gap-1.5 px-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                  // 과목 색 왼쪽 막대 (P99-2 - 하루 수업 카드와 같은 색 · 교과 모드는 반 칩이 색이라 막대 없이) · 교시 글은 회색(옛 파랑 - 일정보다 먼저 눈에 들어왔다)
                  filled ? `bg-slate-50 border-slate-100 hover:bg-slate-100 ${slot?.cls ? '' : `border-l-2 ${subjectColor(text).bar}`}` : 'bg-white/40 border-dashed border-slate-200 hover:bg-slate-50'
                } ${now ? 'ring-2 ring-primary/60 bg-blue-50' : ''}`}
              >
                <span className={`font-bold text-xs shrink-0 ${filled ? 'text-slate-500' : 'text-slate-300'}`}>{n}교시</span>
                <span className="flex-1 min-w-0 flex items-center gap-1">
                  {slot?.cls ? (
                    <>
                      <span data-slot-class className={`shrink-0 px-1 rounded font-black text-xs tabular-nums ${classColorOf(slot.cls).chip}`}>
                        {slot.cls}
                      </span>
                      {slot.subject && <span className="shrink-0 max-w-[60%] truncate text-2xs font-semibold text-slate-600">{slot.subject}</span>}
                    </>
                  ) : (
                    <span data-week-lesson-text className={`truncate text-xs flex-1 ${filled ? 'font-semibold text-slate-700' : 'text-slate-300'}`}>
                      {filled ? text : '-'}
                    </span>
                  )}
                </span>
                {mark && (
                  <span
                    data-week-progress={mark.bumped ? 'bumped' : (mark.index ?? 0) + 1}
                    className={`shrink-0 text-2xs leading-none px-1 py-0.5 rounded font-bold border tabular-nums ${
                      mark.bumped ? 'text-amber-700 bg-amber-50 border-amber-200' : 'text-indigo-700 bg-indigo-50 border-indigo-100'
                    }`}
                    title={
                      mark.bumped
                        ? `${mark.key} 진도 - 이 교시는 밀어서 차시가 없습니다`
                        : `${mark.key} ${mark.run.k}/${mark.run.n}차시 (전체 ${(mark.index ?? 0) + 1}/${mark.total}차시)` +
                          (mark.lesson?.content ? ` · ${mark.lesson.content}` : '') +
                          (mark.lesson?.supplies ? ` · 준비물 ${mark.lesson.supplies}` : '')
                    }
                  >
                    {mark.bumped ? '밀림' : `${mark.run.k}/${mark.run.n}`}
                  </span>
                )}
                {links > 0 && (
                  <button
                    type="button"
                    data-week-lesson-links={n}
                    onClick={(e) => {
                      stop(e);
                      onLinks(n);
                    }}
                    className="bg-yellow-100 text-yellow-800 text-2xs leading-none px-1 py-0.5 rounded font-bold border border-yellow-300 shrink-0 hover:bg-yellow-200 cursor-pointer"
                    title={`링크된 항목 ${links}개`}
                  >
                    <Glyph e="🔗" /> {links}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
