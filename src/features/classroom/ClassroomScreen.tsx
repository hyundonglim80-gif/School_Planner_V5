// 📺 교실 화면 (P93-2 - 교사 관점 추천 기능 1·2). 교실 TV·전자칠판에 띄워 학생과 함께 보는 화면 가득한 판 - Shell이 열 때만 나눠 받는다.
//   학생이 봐도 되는 것만(PLAN 5장 'P93 정한 것' ⓔ): 시계 · 지금 교시와 남은 시간 · 오늘 시간표(교시·과목) · ⏱️ 수업 타이머 ·
//   📢 오늘 알림장(담임 - 내일 준비물을 함께 본다) · 🎯 발표자 뽑기로 가기. 메모·일정·학생 특이사항·출결 이름은 없다.
//   ESC·✕ = 닫기(사진·뽑기 크게 보기처럼 이 판만), 전체 화면 = 브라우저 전체 화면(교실 TV). 타이머는 이 판이 열린 동안만 돈다.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useModalLayer } from '../../app/history';
import { useCommonSettings } from '../../app/prefs';
import { playAlarmChime } from '../../app/sound';
import { useDocs } from '../../data/select';
import { useCurrentSpaceId } from '../../data/session';
import { clampTimerMinutes, classroomNowLine, timerText, TIMER_PRESETS } from '../../domain/classroom';
import { DAY_NAMES, monthDayLabel, weekdayOf } from '../../domain/dateUtils';
import { OFF_REASON_LABEL } from '../../domain/lessons';
import { readNoticeLines } from '../../domain/notices';
import { periodLabel, periodRangeLabel, periodStateAt, timesOf } from '../../domain/periodTimes';
import { useBodyScrollLock } from '../../ui/useBodyScrollLock';
import { useToday } from '../../ui/useToday';
import { useVisualViewport } from '../../ui/useVisualViewport';
import { Glyph } from '../../ui/Icon';
import { useHolidayName } from '../../data/holidays';
import { openSeating } from '../seating/open';
import { useTeaching } from '../lessons/teaching';
import { useLessonsOn } from '../lessons/useLessons';
import { closeClassroom } from './open';

/** 끝나면 울리는 횟수 (2.5초마다) */
const DONE_RINGS = 3;

/**
 * 판의 색은 화면 밝기·색 테마와 따로 늘 같은 어두운 판 (교실 TV) - 어두운 화면은 --color-white 등을 뒤집어(theme.css)
 * 흰 글씨가 어두워졌다. 판 맨 위에서 쓰는 색 값을 밝은 화면 값으로 되돌린다.
 */
const BOARD_COLORS = {
  '--color-white': '#fff',
  '--color-slate-900': 'oklch(20.8% 0.042 265.755)',
  '--color-amber-300': 'oklch(87.9% 0.169 91.605)',
  '--color-amber-400': 'oklch(82.8% 0.189 84.429)',
  '--color-rose-300': 'oklch(81% 0.117 11.638)',
  backgroundColor: 'oklch(20.8% 0.042 265.755)',
  color: '#fff',
} as CSSProperties;

const CARD = 'rounded-xl bg-white/10 border border-white/10 p-4 sm:p-5';
const BTN = 'tap-area px-3 py-2 rounded-lg bg-white/15 hover:bg-white/25 font-bold cursor-pointer disabled:opacity-40 disabled:cursor-default';

export default function ClassroomScreen() {
  useBodyScrollLock(true);
  const vv = useVisualViewport(true);
  const zIndex = useModalLayer(true, closeClassroom);

  // ESC는 이 판만 닫는다 - 앱 키 처리(window 거품 단계)보다 먼저 받아 멈춘다 (발표자 뽑기 크게 보기와 같다)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      e.preventDefault();
      closeClassroom();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  // 1초마다 - 시계와 타이머 (판이 열린 동안만)
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  // 전체 화면 - 이 판이 켠 것이면 닫을 때 끈다
  const [full, setFull] = useState(() => !!document.fullscreenElement);
  const enteredFull = useRef(false);
  useEffect(() => {
    const onChange = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      if (enteredFull.current && document.fullscreenElement) void document.exitFullscreen?.().catch(() => {});
    };
  }, []);
  const toggleFull = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
      return;
    }
    const req = document.documentElement.requestFullscreen?.();
    if (!req) return;
    enteredFull.current = true;
    void req.catch(() => {});
  };

  const d = new Date(now);
  const clock = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

  return createPortal(
    <div
      role="dialog"
      aria-label="교실 화면"
      data-classroom
      className="fixed inset-0 flex flex-col gap-4 p-4 sm:p-6 overflow-y-auto"
      style={{ ...BOARD_COLORS, left: vv.left, top: vv.top, width: vv.width, height: vv.height, zIndex }}
    >
      <div className="flex items-center gap-2 shrink-0">
        <span className="text-lg sm:text-xl font-black">
          <Glyph e="📺" /> 교실 화면
        </span>
        <span className="flex-1" />
        <button type="button" data-classroom-full={full ? 'on' : 'off'} onClick={toggleFull} className={`${BTN} text-sm`}>
          {full ? '전체 화면 끄기' : '전체 화면'}
        </button>
        <button type="button" data-classroom-close onClick={closeClassroom} className={`${BTN} text-sm w-10`} title="닫기 (ESC)" aria-label="교실 화면 닫기">
          ✕
        </button>
      </div>

      <div className="flex-1 grid gap-4 lg:grid-cols-[3fr_2fr] min-h-0">
        <div className="flex flex-col gap-4 min-w-0">
          <NowCard clock={clock} now={now} />
          <TimerCard now={now} />
        </div>
        <div className="flex flex-col gap-4 min-w-0">
          <TodayCard now={now} />
          <NoticeCard />
          <button
            type="button"
            data-classroom-draw
            onClick={() => {
              closeClassroom();
              openSeating({ draw: true });
            }}
            className={`${BTN} text-base py-3`}
            title="자리표가 뽑기 칸을 펴서 열립니다 - 거기서 크게 보기"
          >
            <Glyph e="🎯" /> 발표자 뽑기
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** 오늘 수업 칸과 교시 - 지금 한 줄·시간표가 함께 쓴다 */
function useTodayLessons() {
  const today = useToday();
  const sid = useCurrentSpaceId();
  const view = useLessonsOn(today, sid);
  const periods = useCommonSettings((s) => s.periods);
  const times = useMemo(() => timesOf(periods), [periods]);
  return { today, view, periods, times };
}

function NowCard({ clock, now }: { clock: string; now: number }) {
  const { today, view, periods, times } = useTodayLessons();
  const subjectOf = (n: number) => (view.off ? '' : (view.cells.find((c) => c.n === n)?.subject ?? ''));
  const state = view.off ? null : periodStateAt(times, new Date(now), view.cells.length);
  const line = classroomNowLine(state, (n) => periodLabel(periods, n), subjectOf);
  return (
    <div className={`${CARD} flex flex-col items-center justify-center text-center gap-2 py-6`}>
      <div className="text-lg sm:text-2xl font-bold text-white/70">
        {monthDayLabel(today)} ({DAY_NAMES[weekdayOf(today)]})
      </div>
      <div data-classroom-clock className="font-black leading-none tabular-nums" style={{ fontSize: 'clamp(64px, 14vw, 200px)' }}>
        {clock}
      </div>
      {line && (
        <div data-classroom-now={state?.kind ?? ''} className="text-xl sm:text-3xl font-black text-amber-300">
          {line}
        </div>
      )}
    </div>
  );
}

function TimerCard({ now }: { now: number }) {
  const [minutes, setMinutes] = useState(5);
  // 도는 중이면 끝나는 때, 멈춘 동안은 남은 ms
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [left, setLeft] = useState(5 * 60_000);
  const remaining = endsAt !== null ? endsAt - now : left;
  const done = endsAt !== null && remaining <= 0;
  const running = endsAt !== null && !done;

  // 끝나면 울린다 (판이 열린 동안 - 닫으면 타이머도 멈춘다)
  const rang = useRef(false);
  useEffect(() => {
    if (!done) {
      rang.current = false;
      return;
    }
    if (rang.current) return;
    rang.current = true;
    playAlarmChime();
    const timers = Array.from({ length: DONE_RINGS - 1 }, (_, i) => setTimeout(playAlarmChime, (i + 1) * 2500));
    return () => timers.forEach(clearTimeout);
  }, [done]);

  const pick = (m: number) => {
    const v = clampTimerMinutes(m);
    setMinutes(v);
    setEndsAt(null);
    setLeft(v * 60_000);
  };
  const start = () => setEndsAt(Date.now() + (done ? minutes * 60_000 : left));
  const pause = () => {
    if (endsAt === null) return;
    setLeft(Math.max(0, endsAt - Date.now()));
    setEndsAt(null);
  };
  const reset = () => pick(minutes);
  // 도는 중에 ± = 남은 시간에 1분 더하기·빼기
  const nudge = (delta: number) => {
    if (running && endsAt !== null) setEndsAt(Math.max(Date.now() + 1000, endsAt + delta * 60_000));
    else pick(minutes + delta);
  };

  return (
    <div data-classroom-timer className={`${CARD} flex flex-col items-center gap-3`}>
      <div className="self-start text-base sm:text-lg font-black text-white/80">
        <Glyph e="⏱" /> 타이머
      </div>
      <div
        data-timer-left={timerText(remaining)}
        data-timer-done={done ? '1' : undefined}
        className={`font-black leading-none tabular-nums ${done ? 'text-rose-300 animate-pulse' : running ? 'text-white' : 'text-white/80'}`}
        style={{ fontSize: 'clamp(56px, 10vw, 160px)' }}
        aria-live="polite"
      >
        {done ? '끝!' : timerText(remaining)}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {TIMER_PRESETS.map((m) => (
          <button
            key={m}
            type="button"
            data-timer-preset={m}
            onClick={() => pick(m)}
            className={`${BTN} text-sm ${!running && minutes === m ? 'ring-2 ring-amber-300' : ''}`}
          >
            {m}분
          </button>
        ))}
        <button type="button" data-timer-minus onClick={() => nudge(-1)} className={`${BTN} text-sm`} aria-label="1분 빼기" title="1분 빼기">
          −1분
        </button>
        <button type="button" data-timer-plus onClick={() => nudge(1)} className={`${BTN} text-sm`} aria-label="1분 더하기" title="1분 더하기">
          +1분
        </button>
      </div>
      <div className="flex items-center gap-2">
        {running ? (
          <button type="button" data-timer-pause onClick={pause} className={`${BTN} text-base px-6`}>
            멈춤
          </button>
        ) : (
          <button type="button" data-timer-start onClick={start} className="tap-area px-6 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-900 font-black text-base cursor-pointer">
            {done ? '다시 시작' : '시작'}
          </button>
        )}
        <button type="button" data-timer-reset onClick={reset} className={`${BTN} text-base`}>
          처음으로
        </button>
      </div>
    </div>
  );
}

function TodayCard({ now }: { now: number }) {
  const { today, view, periods, times } = useTodayLessons();
  const holidayName = useHolidayName();
  const state = view.off ? null : periodStateAt(times, new Date(now), view.cells.length);
  const current = state?.kind === 'during' ? state.period : state?.kind === 'break' || state?.kind === 'before' ? state.next : null;
  const rows = view.off ? [] : view.cells.filter((c) => c.subject);
  const offText = view.off ? (view.off === 'holiday' ? (holidayName(today) ?? OFF_REASON_LABEL.holiday) : OFF_REASON_LABEL[view.off]) : '';
  return (
    <div data-classroom-today className={CARD}>
      <div className="text-base sm:text-lg font-black text-white/80 mb-2">
        <Glyph e="⏰" /> 오늘 시간표
      </div>
      {rows.length === 0 ? (
        <p className="text-base text-white/60">{offText ? `오늘은 수업이 없습니다 · ${offText}` : '오늘 시간표가 없습니다'}</p>
      ) : (
        <ol className="flex flex-col gap-1">
          {rows.map((c) => {
            const on = c.n === current;
            return (
              <li
                key={c.n}
                data-classroom-period={c.n}
                data-now={on ? (state?.kind === 'during' ? 'during' : 'next') : undefined}
                className={`flex items-baseline gap-3 rounded-lg px-3 py-1.5 ${on ? 'bg-amber-300 text-slate-900' : ''}`}
              >
                <span className={`shrink-0 w-16 text-base font-bold ${on ? '' : 'text-white/60'}`}>{periodLabel(periods, c.n)}</span>
                <span className="min-w-0 flex-1 truncate text-xl sm:text-2xl font-black">{c.subject}</span>
                <span className={`shrink-0 text-sm tabular-nums ${on ? '' : 'text-white/50'}`}>{periodRangeLabel(times, c.n)}</span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

/** 📢 오늘 알림장 - 담임(알림장을 쓰는 사람)만, 보는 공간의 오늘 알림장에 적은 줄이 있을 때만 */
function NoticeCard() {
  const today = useToday();
  const sid = useCurrentSpaceId();
  const { showHomeroomTools } = useTeaching();
  const doc = useDocs('notices', sid)[today];
  const lines = doc ? readNoticeLines(doc.lines) : [];
  if (!showHomeroomTools || lines.length === 0) return null;
  return (
    <div data-classroom-notice className={CARD}>
      <div className="text-base sm:text-lg font-black text-white/80 mb-2">
        <Glyph e="📢" /> 오늘 알림장
      </div>
      <ol className="flex flex-col gap-1 text-lg sm:text-xl font-bold">
        {lines.map((l, i) => (
          <li key={i} className="flex gap-2">
            <span className="shrink-0 text-white/50 tabular-nums">{i + 1}.</span>
            <span className="min-w-0 break-words">{l}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
