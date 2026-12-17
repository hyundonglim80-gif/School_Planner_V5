// 처음 쓰는 선생님 안내 창 (P97): 새 계정(적은 자료 없음)만 저절로 · SPL5는 '어떻게 시작할까요?' 뒤 · 그동안 백업 안내 창은 기다린다
//   · 다시 보지 않기 체크 = 'off'(다시 안 뜸) · 체크 안 함 = 'again'(자료가 있어도 다음에 또) · 설명서에서 연 창은 기억을 바꾸지 않는다
//   · SP5는 'SPL5 자료 옮기기'를 물을지 정해진 뒤 · 휴대폰은 둥근 ＋·⋮ 설명서 글
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { Timestamp } from 'firebase/firestore';
import { applyBase, resetMirrorStore, setStatus, trackColl } from '../data/mirror/store';
import { useSession } from '../data/session';
import type { SpaceCollection } from '../data/types';
import { DEFAULT_TEACHING_MODE } from '../domain/teachingMode';
import { resetStartPausedForTest } from '../features/lessons/startSteps';
import { FIRST_GUIDE_KEY, openFirstGuide, readGuideMemory, resetFirstGuideForTest, useFirstGuide } from './firstGuideGate';
import FirstGuideHost from './FirstGuideHost';
import { LiteRunners } from './LiteRunners';
import { ServerRunners } from './ServerRunners';
import { LITE_WELCOME_KEY, WELCOME_DATA_COLLS } from './liteWelcome';
import { useCommonLoaded, useCommonSettings } from './prefs';

vi.mock('../data/firebase', () => ({ auth: {}, db: {} }));
vi.mock('../data/storageKeep', () => ({ requestStorageKeep: vi.fn() }));
vi.mock('../features/backup/open', () => ({ openBackup: vi.fn() }));
vi.mock('../features/gcal/useGcalAuto', () => ({ useGcalAuto: () => {} }));
vi.mock('../data/liteMirror', () => ({ hasLiteMirror: () => Promise.resolve(false) }));

const SID = 'u_me';
const t = new Timestamp(1, 0);
const base = { deletedAt: null, updatedAt: t, v: 1, createdAt: 0, authorId: 'me' };
const q = (s: string) => document.querySelector<HTMLElement>(s);
// 창은 뜰 때 나눠 받는다 - 바쁜 기기에서는 1초를 넘긴다
const LOAD = { timeout: 5000 };
const guideShown = () => waitFor(() => expect(q('[data-first-guide]')).not.toBeNull(), LOAD);
const noticeShown = () => waitFor(() => expect(q('[data-lite-notice]')).not.toBeNull(), LOAD);
const settle = () => act(() => new Promise((r) => setTimeout(r, 300)));

/** 이 기기 자료를 다 읽었다 - withItem이면 일정 하나 */
function seedAll(withItem = false) {
  for (const coll of WELCOME_DATA_COLLS) {
    trackColl(SID, coll);
    const docs: Record<string, Record<string, unknown>> = withItem && coll === ('items' satisfies SpaceCollection) ? { e1: { ...base, kind: 'event', text: '회의' } } : {};
    applyBase(SID, coll, new Map(Object.entries(docs)));
    setStatus(SID, coll, 'live');
  }
}

/** 앱을 다시 연 것처럼 (이번에 연 동안의 기억만 지운다 - 이 기기 기억은 그대로) */
function reopen() {
  cleanup();
  resetFirstGuideForTest();
  resetStartPausedForTest();
}

const realMatchMedia = window.matchMedia;

beforeEach(() => {
  cleanup();
  localStorage.clear();
  resetMirrorStore();
  resetFirstGuideForTest();
  resetStartPausedForTest();
  window.matchMedia = realMatchMedia;
  useSession.setState({ loading: false, user: { uid: 'me', email: '', displayName: '', photoURL: '' } });
  // '👣 시작 준비' 카드를 닫은 계정 - 카드가 선 동안 백업 안내 창이 쉬는 것은 LiteBackupNotice.test
  useCommonLoaded.setState({ loaded: true });
  useCommonSettings.setState({ teaching: DEFAULT_TEACHING_MODE, firstStepsDone: true });
});

afterAll(() => {
  window.matchMedia = realMatchMedia;
});

describe('처음 쓰는 선생님 안내 창 (P97)', () => {
  it("SPL5 새 기기 = '어떻게 시작할까요?' 뒤에 뜬다 · 다섯 줄 · 다시 보지 않기 · 그동안 백업 안내 창 없음", async () => {
    seedAll();
    render(
      <>
        <LiteRunners />
        <FirstGuideHost />
      </>,
    );
    await waitFor(() => expect(q('[data-lite-welcome]')).not.toBeNull(), LOAD);
    expect(q('[data-first-guide]')).toBeNull();
    fireEvent.click(q('[data-lite-welcome-start]')!);
    await guideShown();
    expect(q('[data-first-guide]')?.getAttribute('data-first-guide')).toBe('auto');
    expect(document.querySelectorAll('[data-first-guide-item]')).toHaveLength(5);
    expect([...document.querySelectorAll('[data-first-guide-item]')].map((el) => el.getAttribute('data-first-guide-item'))).toEqual(['timetable', 'today', 'add', 'search', 'help']);
    expect(q('[data-first-guide-off]')).not.toBeNull();
    expect(q('[data-first-guide-ok]')?.textContent).toBe('시작하기');
    expect(q('[data-lite-notice]')).toBeNull();
    // 체크하지 않고 닫으면 다음에 열 때 또 - 이번 열기에는 다시 뜨지 않는다
    fireEvent.click(q('[data-first-guide-ok]')!);
    expect(q('[data-first-guide]')).toBeNull();
    expect(readGuideMemory()).toBe('again');
    await settle();
    expect(q('[data-first-guide]')).toBeNull();
  });

  it("'again' = 자료가 생겨도 다음에 열면 또 뜨고, 백업 안내 창은 닫은 뒤에 · 다시 보지 않기 체크 = 더는 안 뜸", async () => {
    localStorage.setItem(LITE_WELCOME_KEY, '1');
    localStorage.setItem(FIRST_GUIDE_KEY, 'again');
    seedAll(true);
    render(
      <>
        <LiteRunners />
        <FirstGuideHost />
      </>,
    );
    await guideShown();
    // 백업 안내 창은 나눠 받는다 - 받을 틈을 준 뒤에도 없어야 한다
    await settle();
    expect(q('[data-lite-notice]')).toBeNull();
    fireEvent.click(q('[data-first-guide-off]')!);
    fireEvent.click(q('[data-first-guide-ok]')!);
    expect(readGuideMemory()).toBe('off');
    await noticeShown();

    reopen();
    render(
      <>
        <LiteRunners />
        <FirstGuideHost />
      </>,
    );
    await noticeShown();
    expect(q('[data-first-guide]')).toBeNull();
  });

  it('기억이 없어도 자료가 있는 기기(P97 전부터 쓰던 선생님)는 뜨지 않는다 · 백업 안내 창은 그대로', async () => {
    localStorage.setItem(LITE_WELCOME_KEY, '1');
    seedAll(true);
    render(
      <>
        <LiteRunners />
        <FirstGuideHost />
      </>,
    );
    await noticeShown();
    expect(q('[data-first-guide]')).toBeNull();
    expect(readGuideMemory()).toBeNull();
  });

  it("설명서에서 연 창 = '다시 보지 않기' 없이 닫기 · 기억을 바꾸지 않는다", async () => {
    localStorage.setItem(FIRST_GUIDE_KEY, 'off');
    render(<FirstGuideHost />);
    act(() => openFirstGuide());
    await guideShown();
    expect(q('[data-first-guide]')?.getAttribute('data-first-guide')).toBe('help');
    expect(q('[data-first-guide-off]')).toBeNull();
    expect(q('[data-first-guide-ok]')?.textContent).toBe('닫기');
    fireEvent.click(q('[data-first-guide-ok]')!);
    expect(q('[data-first-guide]')).toBeNull();
    expect(readGuideMemory()).toBe('off');
    expect(useFirstGuide.getState().open).toBe(false);
  });

  it("SP5 새 계정 = 'SPL5 자료 옮기기'를 물을지 정해진 뒤에 뜬다 (이미 고른 계정은 곧바로)", async () => {
    localStorage.setItem('sp5-lite-move:me', 'no');
    seedAll();
    render(
      <>
        <ServerRunners />
        <FirstGuideHost />
      </>,
    );
    await guideShown();
    expect(q('[data-first-guide]')?.getAttribute('data-first-guide')).toBe('auto');
  });

  it('SP5 자료가 있는 계정은 뜨지 않는다', async () => {
    localStorage.setItem('sp5-lite-move:me', 'no');
    seedAll(true);
    render(
      <>
        <ServerRunners />
        <FirstGuideHost />
      </>,
    );
    await settle();
    expect(q('[data-first-guide]')).toBeNull();
    expect(useFirstGuide.getState().open).toBe(false);
  });

  it('휴대폰 = 둥근 ＋ · ⋮ 메뉴 설명서 글 (PC는 + 추가 · Ctrl+F · 머리줄 ?)', async () => {
    render(<FirstGuideHost />);
    act(() => openFirstGuide());
    await guideShown();
    expect(q('[data-first-guide-item="search"]')?.textContent).toContain('Ctrl+F');
    expect(q('[data-first-guide-item="add"]')?.textContent).not.toContain('둥근');
    fireEvent.click(q('[data-first-guide-ok]')!);

    window.matchMedia = ((query: string) => ({ matches: query.includes('coarse'), media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    act(() => openFirstGuide());
    await guideShown();
    expect(q('[data-first-guide-item="add"]')?.textContent).toContain('둥근');
    expect(q('[data-first-guide-item="help"]')?.textContent).toContain('⋮ 메뉴');
    expect(q('[data-first-guide-item="search"]')?.textContent).not.toContain('Ctrl+F');
  });
});
