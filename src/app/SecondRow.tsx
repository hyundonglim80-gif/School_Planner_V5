// 머리줄 둘째 줄 (MENU.md 3-2 - 메모·학급 화면에는 없다). V4 그대로 + 오른쪽 공간 칩(P17-1).
import MiniCalendarPicker from '../ui/MiniCalendarPicker';
import { ddayText, primaryDDay } from '../domain/dday';
import { useToday } from '../ui/useToday';
import { runFromButton, useShortcutTitle } from './keys';
import { useCommonSettings } from './prefs';
import SpaceChips from './SpaceChips';
import GcalToggle from '../features/gcal/GcalToggle';
import { useSpacePickerShown } from '../data/session';
import { dateLabel, goToday, setDate, setSemesterFilter, setToggle, stepDate, useNav, type SemesterFilter } from './nav';
import { useScreenPrefs } from './screenPrefs';
import { shortcutTarget } from '../ui/shortcutTarget';
import { Glyph } from '../ui/Icon';

// 주말 단추는 없다(12-11 P82 사용자 '이제 없어도 되겠어') - 주말 보이기·숨기기는 환경설정 화면 배치 '화면 표시'와 단축키(toggleWeekend)로.
const VIEW_TOGGLES = [
  { key: 'showEvents', label: '일정', shortcut: 'toggleEvents' },
  { key: 'showClass', label: '수업', shortcut: 'toggleClass' },
] as const;

const SEMESTERS: Array<{ id: SemesterFilter; label: string }> = [
  { id: 'all', label: '전체' },
  { id: 1, label: '1학기' },
  { id: 2, label: '2학기' },
];

/**
 * 하루 화면 날짜 글 - 폭 400px 아래 휴대폰에서는 '2026년 '을 숨긴다(P57-2 - 360에서 글이 142px라 둘째 줄이 25px 모자랐다).
 * 숨기기만 해 글(textContent)은 그대로다 - 머리줄 접기 손잡이·점검이 견준다.
 */
function DateLabelText({ label, day, short }: { label: string; day: boolean; short: boolean }) {
  const m = day ? /^(\d{4}년 )(.+)$/.exec(label) : null;
  if (!m) return <>{label}</>;
  // 옆에 D-Day 칩이 서면 휴대폰은 '12/11 (금)'(P76 - 360에서 날짜 묶음이 아랫줄로 꺾였다). 짧은 글은 CSS content로 그려 글(textContent)은 그대로.
  const s = short ? /^(\d+)월 (\d+)일 (.+)$/.exec(m[2]) : null;
  if (s)
    return (
      <>
        <span className="max-sm:hidden">{m[1]}{m[2]}</span>
        <span data-date-short className="sm:hidden before:content-[attr(data-short)]" data-short={`${s[1]}/${s[2]} ${s[3]}`} />
      </>
    );
  return (
    <>
      <span className="max-[400px]:hidden">{m[1]}</span>
      {m[2]}
    </>
  );
}

/**
 * 둘째 줄 (메모·학급 화면에는 없다) - V4 그대로: 년간 학기 칩 · 토글(일정·수업 + 고른 구글 캘린더가 있으면 📅 구글 - P36-4) · ◀ 날짜(누르면 오늘) 📅 · D-Day · ▶ · 공간 칩(든 그룹이 있을 때 - P17-1)
 * ⚠️ 좁은 화면에서는 줄을 바꾼다. 한 줄에 밀어 넣었더니 년간의 '2학기' 칩 위에 '◀'가 올라앉아 2학기를 누르면 이전 학년도로 넘어갔다(V4).
 *    아랫줄 = 학기 칩 · 공간 칩 한 줄(넓은 화면은 그 묶음을 풀어(contents) 학기 칩은 맨 앞, 공간 칩은 맨 뒤).
 */
export default function SecondRow() {
  const nav = useNav();
  const headerToggles = useScreenPrefs((s) => s.headerToggles);
  const withShortcut = useShortcutTitle();
  const today = useToday();
  const primary = useCommonSettings((st) => primaryDDay({ list: st.ddays, pick: st.ddayPick }));
  const dayDDay = nav.scope === 'day' && nav.date !== today ? primary : null;
  const chips = useSpacePickerShown();
  const isYear = nav.scope === 'year';

  return (
    <div
      data-second-row
      className="flex flex-wrap sm:flex-nowrap items-center justify-between border-t border-dashed border-slate-200 pt-2.5 mt-0.5 max-w-7xl mx-auto w-full gap-2 sm:overflow-x-auto"
    >
      {/* 년간 학기 칩 · 공간 칩 - 좁은 화면에서는 아랫줄로 (토글·날짜 이동만으로 360px가 꽉 찬다) */}
      {(isYear || chips) && (
        <div className="order-3 w-full flex items-center gap-2 sm:contents">
          {isYear && (
            <div className="flex-none sm:order-1">
              <div className="inline-flex bg-slate-100 p-0.5 rounded-xl gap-0.5">
                {SEMESTERS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    data-semester={s.id}
                    aria-pressed={nav.semesterFilter === s.id}
                    onClick={() => setSemesterFilter(s.id)}
                    className={`tap-area px-1.5 py-0.5 text-2xs sm:px-2 sm:py-1 sm:text-xs rounded-lg font-bold whitespace-nowrap transition-all ${
                      nav.semesterFilter === s.id ? 'bg-white text-primary shadow-xs' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          {chips && (
            <div className="min-w-0 ml-auto sm:order-4 sm:flex-none">
              <SpaceChips />
            </div>
          )}
        </div>
      )}

      {/* 일정·수업 토글 - 늘 쓰는 것이라 휴대폰에서도 ⋮에 넣지 않고 작게 줄여 날짜와 한 줄에 둔다 (V4) */}
      <div className="flex order-1 sm:order-2 items-center gap-1 sm:gap-1.5 flex-none">
        {/* 환경설정 화면 배치 '머리줄 단추' 끄기(P59-3)면 숨긴다 - 값은 화면 표시·단축키로 그대로 바꾼다 */}
        {headerToggles && VIEW_TOGGLES.map((t) => {
          const on = nav[t.key];
          return (
            <button
              key={t.key}
              type="button"
              data-view-toggle={t.key}
              {...shortcutTarget(t.shortcut)}
              aria-pressed={on}
              onClick={() => setToggle(t.key, !on)}
              title={withShortcut(`${t.label} ${on ? '숨기기' : '보이기'}`, t.shortcut)}
              className={`px-1.5 py-0.5 text-2xs sm:px-3 sm:py-1 sm:text-xs rounded-lg font-bold border transition-all whitespace-nowrap ${
                // 켜짐 = 흰 바탕 + 강조색 글·테(P53-1 - 꽉 찬 파랑 셋이 화면에서 내용보다 먼저 눈에 들어왔다), 꺼짐 = 회색·줄긋기 그대로.
                // 바탕은 불투명하게 - 비치는 옅은 바탕(bg-primary/10)은 꾸미기 띠(P93-4에 걷었다) 위에서 글 대비가 2.1~3.6:1로 떨어졌다
                on ? 'bg-white text-primary border-primary/50' : 'bg-white text-slate-500 border-slate-200 line-through decoration-slate-300'
              }`}
            >
              {t.label}
            </button>
          );
        })}
        {/* 구글 캘린더 겹쳐 보기 (P36-4 - 고른 캘린더가 있을 때만, 이 기기) */}
        <GcalToggle />
      </div>

      {/* ◀ 날짜(누르면 오늘) 📅 ▶ - min-w-0을 두지 않는다(P57-2: 360에서 묶음이 내용보다 좁아져 가운데 맞춤 내용이 양쪽으로 넘쳐
          ◀가 '수업'을 6px 덮고 ▶가 화면 밖으로 잘렸다). 모자라면(D-Day 칩 등) 겹치지 않고 다음 줄로 */}
      <div className="flex items-center justify-center gap-1.5 sm:gap-4 flex-1 order-2 sm:order-3">
        <button
          type="button"
          data-date-prev
          {...shortcutTarget('datePrev')}
          onClick={() => stepDate(-1)}
          className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-black text-xs sm:text-sm transition-all shadow-xs cursor-pointer"
          title={withShortcut('이전 날짜', 'datePrev')}
        >
          <Glyph e="◀" />
        </button>
        <div className="flex items-center">
          <button
            type="button"
            data-date-label
            {...shortcutTarget('dateToday')}
            onClick={goToday}
            className="text-sm sm:text-base font-extrabold text-slate-800 hover:text-primary transition-colors cursor-pointer select-none text-center whitespace-nowrap px-1"
            title={withShortcut('오늘 날짜로 돌아가기', 'dateToday')}
          >
            <DateLabelText label={dateLabel(nav.scope, nav.date)} day={nav.scope === 'day'} short={!!dayDDay} />
          </button>
          <MiniCalendarPicker date={nav.date} onSelectDate={setDate} />
        </div>
        {/* 보는 날 기준 D-Day 남은 날 (하루 화면에서 오늘이 아닐 때 - 날짜 바로 옆이라 무엇 기준인지는 자리가 말한다, V4) */}
        {dayDDay && (
          <button
            type="button"
            data-date-dday
            {...shortcutTarget('dday')}
            onClick={() => runFromButton('dday')}
            title={`${dayDDay.title} (${dayDDay.date})까지, 지금 보고 있는 날 기준`}
            className="px-2 py-0.5 rounded-full text-2xs sm:text-xs font-bold bg-slate-100 text-rose-700 border border-slate-200 whitespace-nowrap shrink-0 cursor-pointer hover:bg-slate-200 transition-colors"
          >
            {ddayText(dayDDay.date, nav.date).text}
          </button>
        )}
        <button
          type="button"
          data-date-next
          {...shortcutTarget('dateNext')}
          onClick={() => stepDate(1)}
          className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-black text-xs sm:text-sm transition-all shadow-xs cursor-pointer"
          title={withShortcut('다음 날짜', 'dateNext')}
        >
          <Glyph e="▶" />
        </button>
      </div>
    </div>
  );
}
