// 처음 쓰는 사람의 띠 차례 (P22-7): 📥 V4 가져오기 → 👩‍🏫 교사 유형 → 👣 다음(⏰ 시간표 → 🏫 학급) · 받기 전(모름)에는 띄우지 않는다 · useHasLive
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook } from '@testing-library/react';
import { Timestamp } from 'firebase/firestore';
import { useNav } from '../../app/nav';
import { useCommonLoaded, useCommonSettings } from '../../app/prefs';
import { applyBase, resetMirrorStore, setStatus, trackColl } from '../../data/mirror/store';
import { useHasLive } from '../../data/select';
import { useSession } from '../../data/session';
import { DEFAULT_TEACHING_MODE } from '../../domain/teachingMode';
import FirstStepsBanner from './FirstStepsBanner';
import TeachingBanner from './TeachingBanner';

vi.mock('../../data/firebase', () => ({ auth: {}, db: {} }));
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

function seed(coll: 'timetables' | 'classes', docs: Record<string, Record<string, unknown>>, status: 'live' | 'loading' | 'copy' = 'live') {
  trackColl(SID, coll);
  applyBase(SID, coll, new Map(Object.entries(docs)));
  setStatus(SID, coll, status);
}

beforeEach(() => {
  resetMirrorStore();
  opened.length = 0;
  openedParams.length = 0;
  document.body.innerHTML = '';
  useSession.setState({ loading: false, user: { uid: 'me', email: '', displayName: '', photoURL: '' } });
  useCommonLoaded.setState({ loaded: true });
  useCommonSettings.setState({ teaching: DEFAULT_TEACHING_MODE, firstStepsDone: false });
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

describe('다음 할 일 띠 (P22-7)', () => {
  it('시간표·학급이 없으면 ⏰ 시간표 넣기가 먼저, 누르면 시간표 창', () => {
    render(<FirstStepsBanner />);
    expect(q('[data-first-steps-banner]')).not.toBeNull();
    expect(q('[data-first-step="timetable"]')!.dataset.done).toBe('false');
    expect(q('[data-first-step="class"]')!.dataset.done).toBe('false');
    fireEvent.click(q('[data-first-step="timetable"]')!);
    expect(opened).toEqual(['timetable']);
  });

  it("'처음이면 따라 하기' = 설명서 따라 하기 첫 항목 (P70)", () => {
    render(<FirstStepsBanner />);
    fireEvent.click(q('[data-first-steps-tour]')!);
    expect(opened).toEqual(['help']);
    expect(openedParams).toEqual([{ topic: 'tour-start' }]);
  });

  it('저장만 한 시간표는 아직, 적용하면 ✓ (P37) · 학급 만들기 = 학급 화면 · 둘 다 하면 사라진다', () => {
    seed('timetables', { s: { ...base, kind: 'saved', name: '1학기', from: '', to: '', grid: {} } });
    const { rerender } = render(<FirstStepsBanner />);
    expect(q('[data-first-step="timetable"]')!.dataset.done).toBe('false');
    act(() => seed('timetables', { tt: { ...base, name: '1학기', from: '2026-03-01', to: '2027-02-28', grid: {}, saveId: 's' } }));
    rerender(<FirstStepsBanner />);
    expect(q('[data-first-step="timetable"]')!.dataset.done).toBe('true');
    expect(q('[data-first-step="timetable"]')!.textContent).toContain('✓');
    fireEvent.click(q('[data-first-step="class"]')!);
    expect(useNav.getState().scope).toBe('class');
    act(() => seed('classes', { c: { ...base } }));
    expect(q('[data-first-steps-banner]')).toBeNull();
  });

  it('받기 전·교사 유형을 고르기 전·닫았으면 띄우지 않는다', () => {
    seed('classes', {}, 'loading');
    const { rerender } = render(<FirstStepsBanner />);
    expect(q('[data-first-steps-banner]')).toBeNull();
    act(() => setStatus(SID, 'classes', 'live'));
    rerender(<FirstStepsBanner />);
    expect(q('[data-first-steps-banner]')).not.toBeNull();
    act(() => useCommonSettings.setState({ teaching: null }));
    expect(q('[data-first-steps-banner]')).toBeNull();
    act(() => useCommonSettings.setState({ teaching: DEFAULT_TEACHING_MODE }));
    expect(q('[data-first-steps-banner]')).not.toBeNull();
  });

  it("'닫기' = 계정에 적고 사라진다", () => {
    render(<FirstStepsBanner />);
    fireEvent.click(q('[data-first-steps-close]')!);
    expect(useCommonSettings.getState().firstStepsDone).toBe(true);
    expect(q('[data-first-steps-banner]')).toBeNull();
  });
});

describe('교사 유형 띠', () => {
  it('계정 설정을 받기 전·이미 고른 계정은 띄우지 않는다', () => {
    useCommonSettings.setState({ teaching: null });
    useCommonLoaded.setState({ loaded: false });
    render(<TeachingBanner />);
    expect(q('[data-teacher-mode-banner]')).toBeNull();
    act(() => useCommonLoaded.setState({ loaded: true }));
    expect(q('[data-teacher-mode-banner]')).not.toBeNull();
    act(() => useCommonSettings.setState({ teaching: DEFAULT_TEACHING_MODE }));
    expect(q('[data-teacher-mode-banner]')).toBeNull();
  });
});
