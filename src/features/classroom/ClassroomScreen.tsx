// 📺 교실 화면 (P93-2 - 교사 관점 추천 기능 1·2). 교실 TV·전자칠판에 띄워 학생과 함께 보는 화면 가득한 판 - Shell이 열 때만 나눠 받는다.
//   학생이 봐도 되는 것만(PLAN 5장 'P93 정한 것' ⓔ): 시계 · 지금 교시와 남은 시간 · 오늘 시간표(교시·과목) · ⏱️ 수업 타이머 ·
//   📢 오늘 알림장(담임 - 내일 준비물을 함께 본다) · 🎯 발표자 뽑기로 가기. 메모·일정·학생 특이사항·출결 이름은 없다.
//   ESC·✕ = 닫기(사진·뽑기 크게 보기처럼 이 판만), 전체 화면 = 브라우저 전체 화면(교실 TV). 타이머는 이 판이 열린 동안만 돈다.
//   PC는 브라우저 새 창(P101 - popout, app/PopoutShell이 그린다): ESC·✕ = 그 새 창 닫기 · 🎯 = 그 새 창 안에 자리표(크게 보기도 그 창 - 교실 TV),
//   자리표가 열린 동안 판은 그 칸만큼 비키고 ESC는 자리표가 받는다(닫으면 판 그대로 - 타이머도).
//   타이머 시간 직접 고치기(12-20 사용자): 멈춘 동안 분·초 숫자를 눌러 적거나, 위아래 ▲▼·마우스 휠·↑↓ 키로 조절한다.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useModalLayer } from '../../app/history';
import { useWindows } from '../../app/windows';
import { useCommonSettings } from '../../app/prefs';
import { playAlarmChime } from '../../app/sound';
import { useDocs } from '../../data/select';
import { useCurrentSpaceId } from '../../data/session';
import {
  clampTimerSeconds,
  classroomNowLine,
  shownSeconds,
  stepTimer,
  timerFromInput,
  timerPartText,
  timerText,
  TIMER_PRESETS,
  type TimerPart,
} from '../../domain/classroom';
import { DAY_NAMES, monthDayLabel, weekdayOf } from '../../domain/dateUtils';
import { OFF_REASON_LABEL } from '../../domain/lessons';
import { readNoticeLines } from '../../domain/notices';
import { periodLabel, periodRangeLabel, periodStateAt, timesOf } from '../../domain/periodTimes';
import { useBodyScrollLock } from '../../ui/useBodyScrollLock';
import { useToday } from '../../ui/useToday';
import { useVisualViewport } from '../../ui/useVisualViewport';
import { useFillRight } from '../../ui/sideColumn';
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

/** 새 창의 판을 닫기 = 그 새 창 닫기 */
const closeWindowItself = () => window.close();

/** popout = 브라우저 새 창에 창 가득 (P101 - 판은 그 창의 바탕, 그 안에서 연 자리표가 위에 선다) */
export default function ClassroomScreen({ popout = false }: { popout?: boolean }) {
  useBodyScrollLock(!popout);
  const vv = useVisualViewport(!popout);
  const close = popout ? closeWindowItself : closeClassroom;
  const zIndex = useModalLayer(!popout, close);
  // 새 창 안에서 연 자리표(오른쪽 분할 칸)만큼 비킨다
  const fillRight = useFillRight();

  // ESC는 이 판만 닫는다 - 앱 키 처리(window 거품 단계)보다 먼저 받아 멈춘다 (발표자 뽑기 크게 보기와 같다)
  // 타이머 분·초 칸에 적는 중이면 그 칸이 받는다(적던 것 버리기 - TimePart)
  // 새 창 안에 자리표가 열려 있으면 그것이 받는다(크게 보기 → 자리표 차례로 닫는다 - 판은 남는다)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (e.target instanceof HTMLElement && e.target.closest('[data-timer-part]')) return;
      if (popout && useWindows.getState().windows.length > 0) return;
      e.stopPropagation();
      e.preventDefault();
      if (popout) closeWindowItself();
      else closeClassroom();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [popout]);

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

  const board = (
    <div
      role={popout ? 'main' : 'dialog'}
      aria-label="교실 화면"
      data-classroom={popout ? 'popout' : 'overlay'}
      className="@container fixed inset-0 flex flex-col gap-4 p-4 sm:p-6 overflow-y-auto"
      style={popout ? { ...BOARD_COLORS, right: fillRight } : { ...BOARD_COLORS, left: vv.left, top: vv.top, width: vv.width, height: vv.height, zIndex }}
    >
      <div className="flex items-center gap-2 shrink-0">
        <span className="text-lg sm:text-xl font-black">
          <Glyph e="📺" /> 교실 화면
        </span>
        <span className="flex-1" />
        <button type="button" data-classroom-full={full ? 'on' : 'off'} onClick={toggleFull} className={`${BTN} text-sm`}>
          {full ? '전체 화면 끄기' : '전체 화면'}
        </button>
        <button
          type="button"
          data-classroom-close
          onClick={close}
          className={`${BTN} text-sm w-10`}
          title={popout ? '이 창 닫기 (ESC)' : '닫기 (ESC)'}
          aria-label="교실 화면 닫기"
        >
          ✕
        </button>
      </div>

      {/* 두 줄·글자 크기는 창이 아니라 판 폭으로 - 새 창 안에 자리표가 서면 판이 좁아진다 (P101) */}
      <div className="flex-1 grid gap-4 @min-[64rem]:grid-cols-[3fr_2fr] min-h-0">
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
              // 새 창은 그 창 안에 (판은 그대로 - 크게 보기가 교실 TV에 뜬다), 화면을 덮는 판은 닫고 자리표로
              if (popout) return openSeating({ draw: true }, { here: true });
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
    </div>
  );
  // 새 창은 그 창의 바탕 그대로(그 안에서 연 자리표·크게 보기가 위에 선다), 화면을 덮는 판은 body 위에
  return popout ? board : createPortal(board, document.body);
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
      <div data-classroom-clock className="font-black leading-none tabular-nums" style={{ fontSize: 'clamp(64px, 14cqw, 200px)' }}>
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
  // 고른 시간(초) - 처음으로·다시 시작이 이것으로
  const [setSec, setSetSec] = useState(5 * 60);
  // 도는 중이면 끝나는 때, 멈춘 동안은 남은 ms
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [left, setLeft] = useState(5 * 60_000);
  const remaining = endsAt !== null ? endsAt - now : left;
  const done = endsAt !== null && remaining <= 0;
  const running = endsAt !== null && !done;
  // 분·초 칸은 멈춘 동안만 고친다 (끝! 동안은 처음으로·고르기·다시 시작)
  const editable = endsAt === null;
  const shown = shownSeconds(remaining);
  const secRef = useRef<HTMLInputElement>(null);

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

  /** 시간 정하기 (초) - 고르기·적기·▲▼ 모두 */
  const pick = (sec: number) => {
    const v = clampTimerSeconds(sec);
    setSetSec(v);
    setEndsAt(null);
    setLeft(v * 1000);
  };
  const startMs = done ? setSec * 1000 : left;
  const start = () => {
    if (startMs <= 0) return;
    setEndsAt(Date.now() + startMs);
  };
  const pause = () => {
    if (endsAt === null) return;
    setLeft(Math.max(0, endsAt - Date.now()));
    setEndsAt(null);
  };
  const reset = () => pick(setSec);
  // 도는 중에 ± = 남은 시간에 1분 더하기·빼기, 멈춘 동안은 보이는 시간에서 (끝! 이면 고른 시간에서)
  const nudge = (delta: 1 | -1) => {
    if (running && endsAt !== null) setEndsAt(Math.max(Date.now() + 1000, endsAt + delta * 60_000));
    else pick(stepTimer(done ? setSec : shown, 'm', delta));
  };

  const partProps = { sec: shown, editable, onSet: pick };
  return (
    <div data-classroom-timer className={`${CARD} flex flex-col items-center gap-3`}>
      <div className="self-start text-base sm:text-lg font-black text-white/80">
        <Glyph e="⏱" /> 타이머
      </div>
      <div
        data-timer-left={timerText(remaining)}
        data-timer-done={done ? '1' : undefined}
        className={`grid grid-cols-[auto_auto_auto] items-center justify-items-center font-black leading-none tabular-nums ${done ? 'text-rose-300' : running ? 'text-white' : 'text-white/80'}`}
        style={{ fontSize: 'clamp(56px, 10cqw, 160px)' }}
        aria-live="polite"
      >
        <StepButton part="m" dir={1} sec={shown} shown={editable} onSet={pick} />
        <span />
        <StepButton part="s" dir={1} sec={shown} shown={editable} onSet={pick} />
        {done ? (
          <span className="col-span-3 animate-pulse">끝!</span>
        ) : (
          <>
            <TimePart part="m" {...partProps} onFull={() => secRef.current?.focus()} />
            <span className="px-[0.05em]">:</span>
            <TimePart part="s" {...partProps} inputRef={secRef} />
          </>
        )}
        <StepButton part="m" dir={-1} sec={shown} shown={editable} onSet={pick} />
        <span />
        <StepButton part="s" dir={-1} sec={shown} shown={editable} onSet={pick} />
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {TIMER_PRESETS.map((m) => (
          <button
            key={m}
            type="button"
            data-timer-preset={m}
            onClick={() => pick(m * 60)}
            className={`${BTN} text-sm ${!running && setSec === m * 60 ? 'ring-2 ring-amber-300' : ''}`}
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
          <button
            type="button"
            data-timer-start
            onClick={start}
            disabled={startMs <= 0}
            className="tap-area px-6 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-900 font-black text-base cursor-pointer disabled:opacity-40 disabled:cursor-default"
          >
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

const PART_NAME: Record<TimerPart, string> = { m: '분', s: '초' };
const STEP_NAME: Record<TimerPart, string> = { m: '1분', s: '5초' };
/** 분·초 칸 안 ↑↓ = 한 칸 (단축키가 아니라 칸 안 키 - 칸 손잡이 GridSplitHandle과 같은 꼴) */
const ARROW_STEP: Record<string, 1 | -1 | undefined> = { ArrowUp: 1, ArrowDown: -1 };

/** 분·초 위아래 ▲▼ - 도는 동안은 자리만 두고 숨긴다(숫자가 위아래로 움직이지 않게) */
function StepButton({ part, dir, sec, shown, onSet }: { part: TimerPart; dir: 1 | -1; sec: number; shown: boolean; onSet: (sec: number) => void }) {
  const label = `${STEP_NAME[part]} ${dir > 0 ? '더하기' : '빼기'}`;
  return (
    <button
      type="button"
      data-timer-step={`${part}${dir > 0 ? '+' : '-'}`}
      onClick={() => onSet(stepTimer(sec, part, dir))}
      tabIndex={shown ? undefined : -1}
      aria-hidden={shown ? undefined : true}
      className={`tap-area w-full min-w-[1.2em] px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white/80 text-2xl sm:text-3xl leading-none cursor-pointer ${dir > 0 ? 'mb-2' : 'mt-2'} ${shown ? '' : 'invisible'}`}
      aria-label={label}
      title={label}
    >
      <Glyph e={dir > 0 ? '▲' : '▼'} />
    </button>
  );
}

/**
 * 분 칸·초 칸 - 멈춘 동안 눌러서 적는다(누르면 숫자를 모두 골라 바로 덮어 쓴다, 휴대폰·전자칠판은 숫자 자판).
 * Enter·다른 곳 누르기 = 정하기, ESC = 적던 것 버리기, ↑↓·마우스 휠 = 한 칸씩(분 1분·초 5초). 분을 두 자리 적으면 초 칸으로.
 */
function TimePart({
  part,
  sec,
  editable,
  onSet,
  onFull,
  inputRef,
}: {
  part: TimerPart;
  sec: number;
  editable: boolean;
  onSet: (sec: number) => void;
  onFull?: () => void;
  inputRef?: RefObject<HTMLInputElement | null>;
}) {
  const ownRef = useRef<HTMLInputElement>(null);
  const ref = inputRef ?? ownRef;
  // 적는 중인 글 (초점이 든 동안만 - 없으면 시간 그대로). ref에도 둔다 - 분 두 자리에서 초 칸으로 옮길 때
  // blur가 같은 순간(다시 그리기 전)에 와서, 상태만 보면 마지막 글자 앞 글로 정해졌다.
  const [draft, setDraftState] = useState<string | null>(null);
  const draftRef = useRef<string | null>(null);
  const setDraft = (v: string | null) => {
    draftRef.current = v;
    setDraftState(v);
  };
  const value = timerPartText(sec, part);
  const text = draft ?? value;

  const commit = () => {
    const d = draftRef.current;
    if (d === null) return;
    setDraft(null);
    onSet(timerFromInput(part, d, sec));
  };
  const step = (dir: 1 | -1) => {
    const d = draftRef.current;
    const base = d === null ? sec : timerFromInput(part, d, sec);
    setDraft(null);
    onSet(stepTimer(base, part, dir));
  };

  // ↑↓·휠로 바뀐 숫자도 모두 골라 둔다 - 이어 적으면 덮어 쓴다 (커서는 그린 뒤 곧바로 - 미루면 그새 친 글자와 어긋난다)
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && editable && document.activeElement === el && draft === null) el.select();
  }, [value, editable, draft, ref]);

  // 마우스 휠 = 한 칸씩 - 판 스크롤·날짜 넘기기로 새지 않게 막는다 (React onWheel은 막을 수 없어 직접 듣는다)
  const stepRef = useRef(step);
  useEffect(() => {
    stepRef.current = step;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el || !editable) return;
    let acc = 0;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      // 마우스 한 칸(100px 안팎) = 한 번, 터치패드의 잔 움직임은 모아서
      acc += e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY;
      if (Math.abs(acc) < 40) return;
      stepRef.current(acc < 0 ? 1 : -1);
      acc = 0;
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [editable, ref]);

  const name = PART_NAME[part];
  return (
    <input
      ref={ref}
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      enterKeyHint="done"
      autoComplete="off"
      spellCheck={false}
      data-timer-part={part}
      aria-label={`타이머 ${name}`}
      title={editable ? `눌러서 ${name}를 적거나 ▲▼·마우스 휠·↑↓ 키로 조절` : '멈춘 뒤 고칠 수 있습니다'}
      readOnly={!editable}
      tabIndex={editable ? undefined : -1}
      value={text}
      style={{ width: `${Math.max(part === 's' ? 2 : 1, text.length) + 0.25}ch` }}
      className={`bg-transparent text-center tabular-nums font-black leading-none rounded-xl outline-none p-0 ${editable ? 'cursor-text hover:bg-white/10 focus:bg-white/15 focus:ring-4 focus:ring-amber-300' : 'cursor-default'}`}
      // 처음 누르면 숫자를 모두 고른다 (그냥 두면 마우스를 뗄 때 고른 것이 풀리고 커서만 남는다)
      onMouseDown={(e) => {
        if (!editable || document.activeElement === e.currentTarget) return;
        e.preventDefault();
        e.currentTarget.focus();
      }}
      onFocus={(e) => {
        if (editable) e.currentTarget.select();
      }}
      onChange={(e) => {
        if (!editable) return;
        const digits = e.target.value.replace(/\D/g, '').slice(0, 2);
        setDraft(digits);
        if (part === 'm' && digits.length === 2) onFull?.();
      }}
      onBlur={commit}
      onKeyDown={(e) => {
        if (!editable) return;
        const arrow = ARROW_STEP[e.key];
        if (arrow) {
          e.preventDefault();
          e.stopPropagation();
          step(arrow);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          // 버린 뒤 나간다 - blur의 정하기는 적던 글이 없어 아무것도 하지 않는다
          setDraft(null);
          e.currentTarget.blur();
        }
      }}
    />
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
