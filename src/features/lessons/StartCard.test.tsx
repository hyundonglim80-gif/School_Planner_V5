// '👣 시작 준비' 카드 (P89-5 - 옛 교사 유형 띠·'다음' 띠(P22-7)를 하나로): 서는 때 · 단계 ✓ · 지금 할 것 · 교사 유형 고르기 · 닫기 · 첫날 띠 쉬기
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook } from '@testing-library/react';
import { Timestamp } from 'firebase/firestore';
import { useInstall } from '../../app/install';
import { useNav } from '../../app/nav';
import { useCommonLoaded, useCommonSettings } from '../../app/prefs';
import { applyBase, resetMirrorStore, setStatus, trackColl } from '../../data/mirror/store';
import { useHasLive } from '../../data/select';
import { useSession } from '../../data/session';
import { DEFAULT_TEACHING_MODE } from '../../domain/teachingMode';
import { useBackupLog } from '../backup/auto';
import StartCard from './StartCard';
import { resetStartPausedForTest, useStartCardOn } from './startSteps';
import { WhenStartDone } from './WhenStartDone';

vi.mock('../../data/firebase', () => ({ auth: {}, db: {} }));
const flags = vi.hoisted(() => ({ lite: false }));
vi.mock('../../data/lite', async (orig) => ({
  ...(await orig<typeof import('../../data/lite')>()),
  get LITE() {
    return flags.lite;
  },
}));
// 백업 기록 듣기는 서버를 부른다 - 기록은 시험이 넣는다
vi.mock('../../data/backupLog', () => ({ watchBackupLog: () => () => {} }));
const opened = vi.hoisted(() => [] as string[]);
const openedParams = vi.hoisted(() => [] as unknown[]);
vi.mock('../../app/windows', async (orig) => ({
  ...(await orig<typeof import('../../app/windows')>()),
  openWindow: vi.fn((id: string, params?: unknown) => {
    opened.push(id);
    openedParams.push(params);
  }),
}));

const SID = 'u_me';
const t = new Timestamp(1, 0);
const base = { deletedAt: null, updatedAt: t, v: 1, createdAt: 0, authorId: 'me' };
const q = (s: string) => document.querySelector<HTMLElement>(s);
const step = (id: string) => q(`[data-first-step="${id}"]`);
/** 교시 시각이 든 교시 (P112 - 시작 준비 🕘 교시 시각 단계) */
const PERIODS = [{ n: 1, name: '1교시', start: '09:00', end: '09:40' }];
const DEFAULT_PERIODS_FOR_TEST = [{ n: 1, name: '1교시', start: '', end: '' }];
const APPLIED = { ...base, name: '1학기', from: '2026-03-01', to: '2027-02-28', grid: {}, saveId: 's' };

function seed(coll: 'timetables' | 'classes', docs: Record<string, Record<string, unknown>>, status: 'live' | 'loading' | 'copy' = 'live') {
  trackColl(SID, coll);
  applyBase(SID, coll, new Map(Object.entries(docs)));
  setStatus(SID, coll, status);
}

/** 하루 화면 자리(DayScreen StartCardSlot)와 같게 - 서야 할 때만 카드 */
function Slot() {
  return useStartCardOn() ? <StartCard /> : null;
}

beforeEach(() => {
  resetMirrorStore();
  resetStartPausedForTest();
  flags.lite = false;
  opened.length = 0;
  openedParams.length = 0;
  document.body.innerHTML = '';
  useSession.setState({ loading: false, user: { uid: 'me', email: '', displayName: '', photoURL: '' } });
  useCommonLoaded.setState({ loaded: true });
  useCommonSettings.setState({ teaching: DEFAULT_TEACHING_MODE, firstStepsDone: false, periods: DEFAULT_PERIODS_FOR_TEST, school: null });
  useInstall.setState({ canPrompt: false, standalone: false, installed: false });
  useBackupLog.setState({ log: {}, loaded: true });
  seed('timetables', {});
  seed('classes', {});
});

describe('useHasLive (P22-7)', () => {
  it('서버에서 받기 전에는 모른다(null), 받았는데 없으면 false, 살아 있는 문서가 있으면 true', () => {
    resetMirrorStore();
    seed('timetables', {}, 'copy');
    const { result, rerender } = renderHook(() => useHasLive(['timetables', 'classes'], SID));
    expect(result.current).toBeNull(); // 사본만 · 학급은 아직 없음
    act(() => {
      setStatus(SID, 'timetables', 'live');
      seed('classes', {}, 'loading');
    });
    rerender();
    expect(result.current).toBeNull();
    act(() => setStatus(SID, 'classes', 'live'));
    rerender();
    expect(result.current).toBe(false);
    act(() => seed('classes', { gone: { ...base, deletedAt: t } }));
    rerender();
    expect(result.current).toBe(false); // 지운 것은 세지 않는다
    act(() => seed('timetables', { tt: { ...base } }, 'loading'));
    rerender();
    expect(result.current).toBe(true); // 받는 중이어도 있는 것은 있다
  });
});

describe('서는 때', () => {
  it('교사 유형을 고르기 전 = 곧바로(계정 설정을 받은 뒤) · 고른 뒤 = 시간표·학급을 받기 전에는 모른다', () => {
    useCommonSettings.setState({ teaching: null });
    useCommonLoaded.setState({ loaded: false });
    seed('classes', {}, 'loading');
    const { result, rerender } = renderHook(() => useStartCardOn());
    expect(result.current).toBeNull();
    act(() => useCommonLoaded.setState({ loaded: true }));
    rerender();
    expect(result.current).toBe(true);
    act(() => useCommonSettings.setState({ teaching: DEFAULT_TEACHING_MODE }));
    rerender();
    expect(result.current).toBeNull();
    act(() => setStatus(SID, 'classes', 'live'));
    rerender();
    expect(result.current).toBe(true);
  });

  it('적용한 시간표와 학급이 다 있으면 서지 않는다 - 설치·백업만 남아도(P89 전부터 쓰던 선생님) · 닫았으면 서지 않는다', () => {
    useInstall.setState({ canPrompt: true });
    seed('timetables', { tt: APPLIED });
    seed('classes', { c: { ...base } });
    const { result, rerender } = renderHook(() => useStartCardOn());
    expect(result.current).toBe(false);
    act(() => seed('classes', { c: { ...base, deletedAt: t } }));
    rerender();
    expect(result.current).toBe(true);
    act(() => useCommonSettings.setState({ firstStepsDone: true }));
    rerender();
    expect(result.current).toBe(false);
  });
});

describe('카드', () => {
  it('교사 유형이 지금이면 고르기 단추 - 누르면 저장하고 다음 단계(시간표)로', () => {
    useCommonSettings.setState({ teaching: null });
    render(<Slot />);
    expect(q('[data-start-card]')!.dataset.startCard).toBe('teacher');
    expect(q('[data-start-count]')!.textContent).toContain('0/5');
    expect(q('[data-teacher-mode-banner]')).not.toBeNull();
    fireEvent.click(q('[data-banner-preset="subject"]')!);
    expect(useCommonSettings.getState().teaching?.unit).toBe('class');
    expect(q('[data-start-card]')!.dataset.startCard).toBe('timetable');
    expect(step('teacher')!.dataset.done).toBe('true');
    expect(q('[data-teacher-mode-banner]')).toBeNull();
  });

  it('저장만 한 시간표는 아직, 적용하면 ✓ (P37) · 시간표 = 시간표 창 · 학급 = 학급 화면 · 둘 다 하면 사라진다', () => {
    seed('timetables', { s: { ...base, kind: 'saved', name: '1학기', from: '', to: '', grid: {} } });
    render(<Slot />);
    expect(step('timetable')!.dataset.done).toBe('false');
    fireEvent.click(step('timetable')!);
    expect(opened).toEqual(['timetable']);
    act(() => seed('timetables', { tt: APPLIED }));
    expect(step('timetable')!.dataset.done).toBe('true');
    expect(step('timetable')!.textContent).toContain('✓');
    // 교시 시각(P112)은 시간표 다음 - 넣으면 학급으로
    expect(q('[data-start-card]')!.dataset.startCard).toBe('periods');
    act(() => useCommonSettings.setState({ periods: PERIODS }));
    expect(q('[data-start-card]')!.dataset.startCard).toBe('class');
    fireEvent.click(step('class')!);
    expect(useNav.getState().scope).toBe('class');
    act(() => seed('classes', { c: { ...base } }));
    expect(q('[data-start-card]')).toBeNull();
  });

  it('📱 앱으로 설치 = 설치할 수 있는 브라우저만 단계로 센다 · 설치하면 ✓', () => {
    render(<Slot />);
    expect(step('install')).toBeNull();
    act(() => useInstall.setState({ canPrompt: true }));
    expect(step('install')!.dataset.done).toBe('false');
    expect(q('[data-start-count]')!.textContent).toContain('1/6');
    act(() => useInstall.setState({ canPrompt: false, installed: true }));
    expect(step('install')!.dataset.done).toBe('true');
    expect(q('[data-start-count]')!.textContent).toContain('2/6');
  });

  it('💾 드라이브 백업 = SPL5만 · 한 번 백업하면 ✓ · 누르면 백업 창 드라이브 자동 백업 칸', () => {
    render(<Slot />);
    expect(step('backup')).toBeNull();
    cleanup();
    flags.lite = true;
    render(<Slot />);
    expect(step('backup')!.dataset.done).toBe('false');
    fireEvent.click(step('backup')!);
    expect(opened).toEqual(['backup']);
    expect(openedParams).toEqual([{ tab: 'backup', section: 'auto-backup' }]);
    act(() => useBackupLog.setState({ log: { lastAt: 1 } }));
    expect(step('backup')!.dataset.done).toBe('true');
  });

  it('🕘 교시 시각·🍚 우리 학교 (P112) = 시간표 창 교시 탭·환경설정 학교 칸 · 넣으면 ✓ · 둘만 남으면 카드는 서지 않는다', () => {
    render(<Slot />);
    expect(step('periods')!.dataset.done).toBe('false');
    expect(step('school')!.dataset.done).toBe('false');
    fireEvent.click(step('periods')!);
    fireEvent.click(step('school')!);
    expect(opened).toEqual(['timetable', 'settings']);
    expect(openedParams).toEqual([{ tab: 'periods' }, { tab: 'school', section: 'school' }]);
    act(() => useCommonSettings.setState({ periods: PERIODS, school: { officeCode: 'B10', schoolCode: '1', officeName: '서울', name: '점검초', kind: '초등학교', grade: 0 } }));
    expect(step('periods')!.dataset.done).toBe('true');
    expect(step('school')!.dataset.done).toBe('true');
    cleanup();
    act(() => useCommonSettings.setState({ periods: DEFAULT_PERIODS_FOR_TEST, school: null }));
    seed('timetables', { tt: APPLIED });
    seed('classes', { c: { ...base } });
    render(<Slot />);
    expect(q('[data-start-card]')).toBeNull();
  });

  it("'처음이면 따라 하기' = 설명서 따라 하기 첫 항목 (P70)", () => {
    render(<Slot />);
    fireEvent.click(q('[data-first-steps-tour]')!);
    expect(opened).toEqual(['help']);
    expect(openedParams).toEqual([{ topic: 'tour-start' }]);
  });

  it("'닫기' = 계정에 적고 사라진다 · 교사 유형을 안 골랐으면 (초등) 담임으로 둔다", () => {
    useCommonSettings.setState({ teaching: null });
    render(<Slot />);
    fireEvent.click(q('[data-first-steps-close]')!);
    expect(useCommonSettings.getState().firstStepsDone).toBe(true);
    expect(useCommonSettings.getState().teaching).not.toBeNull();
    expect(q('[data-start-card]')).toBeNull();
  });
});

describe('첫날 띠 쉬기 (WhenStartDone)', () => {
  it('카드가 선 동안 쉬고, 다 하거나 닫아도 이번에 연 동안은 계속 쉰다 · 처음부터 카드가 없으면 그대로', () => {
    const { rerender } = render(
      <WhenStartDone>
        <p data-paused-banner />
      </WhenStartDone>,
    );
    expect(q('[data-paused-banner]')).toBeNull();
    act(() => useCommonSettings.setState({ firstStepsDone: true }));
    rerender(
      <WhenStartDone>
        <p data-paused-banner />
      </WhenStartDone>,
    );
    expect(q('[data-paused-banner]')).toBeNull();
    cleanup();
    resetStartPausedForTest();
    render(
      <WhenStartDone>
        <p data-paused-banner />
      </WhenStartDone>,
    );
    expect(q('[data-paused-banner]')).not.toBeNull();
  });
});
