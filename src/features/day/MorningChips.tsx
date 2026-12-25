// 담임 아침 확인 줄의 칩 (P93-3 · 🎂 생일 P93-6) - MorningLine이 오늘·담임일 때만 나눠 받는다(첫 화면 JS).
import { useDocs, itemsOn } from '../../data/select';
import { KIND_LABEL, KINDS, attendanceDocId, readMarks } from '../../domain/attendance';
import { academicYearOf } from '../../domain/dateUtils';
import { readNoticeLines } from '../../domain/notices';
import { isPeriod } from '../../domain/period';
import { birthdaysOn } from '../../domain/roster';
import { normalizeSlotText } from '../../domain/teachingSlot';
import { Glyph } from '../../ui/Icon';
import { pickAttendanceClass } from '../attendance/attendanceClass';
import { useMissingPapers } from '../attendance/missing';
import { openAttendance } from '../attendance/open';
import { useClasses, useHubClassId } from '../class/classes';
import { doneOnDay } from '../events/eventOps';
import { useTeaching } from '../lessons/teaching';
import { openNotices } from '../notices/open';

const CHIP = 'tap-area whitespace-nowrap px-2 py-1 rounded-lg border text-xs font-bold transition-colors';

export default function MorningChips({ today, sid }: { today: string; sid: string }) {
  const { classes } = useClasses();
  const hub = useHubClassId();
  const { mode, preset } = useTeaching();
  const cls = pickAttendanceClass(classes, {
    homeroom: preset === 'subjectHomeroom' ? normalizeSlotText(mode.homeroomClass) : null,
    remembered: hub,
    year: academicYearOf(today),
  });
  const attendance = useDocs('attendance', sid);
  const notices = useDocs('notices', sid);
  const items = useDocs('items', sid);
  const missing = useMissingPapers(cls?.id, today, cls?.year);

  const marks = cls ? readMarks(attendance[attendanceDocId(cls.id, today)]?.records) : {};
  const counts = KINDS.map((k) => [k, Object.values(marks).filter((m) => m.kind === k).length] as const).filter(([, n]) => n > 0);
  const noticeLines = readNoticeLines(notices[today]?.lines).length;
  const birthdays = cls ? birthdaysOn(cls.students ?? [], today) : [];
  const endingToday = itemsOn(items, today, 'event').filter((it) => isPeriod(it) && it.endDate === today && !doneOnDay(it, today)).length;
  // 학급(명렬표)이 하나도 없으면 줄째 없다 (P112 - 새로 시작한 선생님에게 '알림장 아직'만 덩그러니 섰다)
  if (classes.length === 0) return null;

  return (
    <div data-morning-line className="flex flex-wrap items-center gap-1.5 -mb-3">
      <span className="text-xs font-bold text-slate-500 mr-0.5">
        <Glyph e="☀" /> 아침 확인
      </span>
      {cls && (
        <button
          type="button"
          data-morning="attendance"
          onClick={() => openAttendance({ date: today, classId: cls.id })}
          className={`${CHIP} bg-white hover:bg-slate-50 text-slate-700 border-slate-200 cursor-pointer`}
          title="오늘 출석부"
        >
          <Glyph e="📋" /> 출결 {counts.length ? counts.map(([k, n]) => `${KIND_LABEL[k]} ${n}`).join(' · ') : '적힌 것 없음'}
        </button>
      )}
      <button
        type="button"
        data-morning="notice"
        data-morning-done={noticeLines > 0 ? '1' : undefined}
        onClick={() => openNotices({ sid, date: today })}
        className={`${CHIP} cursor-pointer ${noticeLines > 0 ? 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200' : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'}`}
        title="오늘 알림장"
      >
        <Glyph e="📢" /> 알림장 {noticeLines > 0 ? `${noticeLines}줄` : '아직'}
      </button>
      {cls && missing.length > 0 && (
        <button
          type="button"
          data-morning="papers"
          data-morning-count={missing.length}
          onClick={() => openAttendance({ date: today, classId: cls.id })}
          className={`${CHIP} bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200 cursor-pointer`}
          title="결석계·진단서 같은 출결 서류를 아직 받지 않은 출결 - 출석부 아래에 모여 있습니다"
        >
          <Glyph e="📄" /> 안 받은 서류 {missing.length}
        </button>
      )}
      {birthdays.length > 0 && (
        <span data-morning="birthday" data-morning-count={birthdays.length} className={`${CHIP} bg-white text-slate-700 border-slate-200`} title="오늘 생일인 학생 (명렬표 생일 칸)">
          <Glyph e="🎂" /> 생일 {birthdays.map((st) => st.name).join(' · ')}
        </span>
      )}
      {endingToday > 0 && (
        <span data-morning="ending" data-morning-count={endingToday} className={`${CHIP} bg-white text-slate-700 border-slate-200`} title="여러 날에 걸친 일정 가운데 오늘이 마지막 날이고 아직 끝내지 않은 것">
          <Glyph e="📌" /> 오늘까지인 일정 {endingToday}
        </span>
      )}
    </div>
  );
}
