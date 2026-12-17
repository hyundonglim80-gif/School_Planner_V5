// SPL5 처음 여는 기기 '어떻게 시작할까요?' (P89-1): 자료 없는 새 기기 = 뜬다(백업 안내 창은 그때 없다) · 고르면 다시 안 뜬다
//   · 자료가 있는 기기 = 묻지 않고 고른 것으로 · 자료를 아직 못 읽으면 이번에는 묻지 않는다(적지 않음) · SP5 계정 = /?sp5
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { Timestamp } from 'firebase/firestore';
import { applyBase, resetMirrorStore, setStatus, trackColl } from '../data/mirror/store';
import { useSession } from '../data/session';
import type { SpaceCollection } from '../data/types';
import { DEFAULT_TEACHING_MODE } from '../domain/teachingMode';
import { resetStartPausedForTest } from '../features/lessons/startSteps';
import { LiteRunners } from './LiteRunners';
import { FIRST_GUIDE_KEY, resetFirstGuideForTest } from './firstGuideGate';
import { LITE_WELCOME_KEY, WELCOME_DATA_COLLS } from './liteWelcome';
import { useCommonLoaded, useCommonSettings } from './prefs';

vi.mock('../data/firebase', () => ({ auth: {}, db: {} }));
vi.mock('../data/storageKeep', () => ({ requestStorageKeep: vi.fn() }));
vi.mock('../features/backup/open', () => ({ openBackup: vi.fn() }));
// 읽기가 늦을 때 기다리는 틈을 줄인다(앱은 5초)
vi.mock('./liteWelcome', async (orig) => ({ ...(await orig<typeof import('./liteWelcome')>()), WELCOME_WAIT_MS: 80 }));

const SID = 'u_me';
const t = new Timestamp(1, 0);
const base = { deletedAt: null, updatedAt: t, v: 1, createdAt: 0, authorId: 'me' };
const q = (s: string) => document.querySelector<HTMLElement>(s);
// 창은 뜰 때 나눠 받는다 - 바쁜 기기에서는 1초를 넘긴다
const LOAD = { timeout: 5000 };
const welcomeShown = () => waitFor(() => expect(q('[data-lite-welcome]')).not.toBeNull(), LOAD);
const noticeShown = () => waitFor(() => expect(q('[data-lite-notice]')).not.toBeNull(), LOAD);
const settle = () => act(() => new Promise((r) => setTimeout(r, 300)));

/** 이 기기 자료를 다 읽었다 - docs가 있으면 그 컬렉션에 하나 */
function seedAll(status: 'live' | 'loading', docs: Partial<Record<SpaceCollection, Record<string, Record<string, unknown>>>> = {}) {
  for (const coll of WELCOME_DATA_COLLS) {
    trackColl(SID, coll);
    applyBase(SID, coll, new Map(Object.entries(docs[coll] ?? {})));
    setStatus(SID, coll, status);
  }
}

beforeEach(() => {
  cleanup();
  localStorage.clear();
  // 처음 쓰는 선생님 안내 창(P97)은 닫은 기기 - 고른 뒤 그 창이 뜨는 것은 FirstGuide.test
  localStorage.setItem(FIRST_GUIDE_KEY, 'off');
  resetFirstGuideForTest();
  resetMirrorStore();
  useSession.setState({ loading: false, user: { uid: 'me', email: '', displayName: '', photoURL: '' } });
  // '👣 시작 준비' 카드(P89-5)를 닫은 계정 - 카드가 선 동안 백업 안내 창이 쉬는 것은 LiteBackupNotice.test
  resetStartPausedForTest();
  useCommonLoaded.setState({ loaded: true });
  useCommonSettings.setState({ teaching: DEFAULT_TEACHING_MODE, firstStepsDone: true });
});

describe("SPL5 처음 여는 기기 '어떻게 시작할까요?' (P89-1)", () => {
  it('자료가 없는 새 기기 = 뜬다 · 백업 안내 창은 그때 없다 · ✨ 처음 써 봐요 = 닫히고 기억 · 다음에 열면 백업 안내 창', async () => {
    seedAll('live');
    const first = render(<LiteRunners />);
    await welcomeShown();
    expect(q('[data-lite-notice]')).toBeNull();
    expect(q('[data-lite-welcome]')?.textContent).toContain('이 기기(이 브라우저)에만');
    fireEvent.click(q('[data-lite-welcome-start]')!);
    expect(q('[data-lite-welcome]')).toBeNull();
    expect(localStorage.getItem(LITE_WELCOME_KEY)).toBe('1');
    await settle();
    expect(q('[data-lite-notice]')).toBeNull();
    first.unmount();
    render(<LiteRunners />);
    await noticeShown();
    expect(q('[data-lite-welcome]')).toBeNull();
  });

  it('🔑 SP5 계정이 있어요 = SP5 로그인 주소 · 누르면 고른 것으로 친다', async () => {
    seedAll('live');
    render(<LiteRunners />);
    await welcomeShown();
    const sp5 = q('[data-lite-welcome-sp5]') as HTMLAnchorElement;
    expect(sp5.getAttribute('href')).toBe('/?sp5');
    // jsdom은 주소 옮기기를 하지 않는다 - 누르기만 본다
    sp5.addEventListener('click', (e) => e.preventDefault());
    fireEvent.click(sp5);
    expect(localStorage.getItem(LITE_WELCOME_KEY)).toBe('1');
  });

  it('✕로 닫아도 고른 것 = 로그인 없이 시작', async () => {
    seedAll('live');
    render(<LiteRunners />);
    await welcomeShown();
    fireEvent.click(q('[data-close]')!);
    expect(q('[data-lite-welcome]')).toBeNull();
    expect(localStorage.getItem(LITE_WELCOME_KEY)).toBe('1');
  });

  it('SPL5 자료가 있는 기기 = 묻지 않고 고른 것으로 적는다 · 백업 안내 창은 그대로', async () => {
    seedAll('live', { items: { e1: { ...base, kind: 'event', text: '회의', date: '2026-12-14', order: 1 } } });
    render(<LiteRunners />);
    await noticeShown();
    expect(q('[data-lite-welcome]')).toBeNull();
    expect(localStorage.getItem(LITE_WELCOME_KEY)).toBe('1');
  });

  it('자료를 아직 못 읽었으면 그동안 아무 창도 없고, 늦으면 이번에는 묻지 않는다(적지 않음 - 다음에 다시 본다)', async () => {
    seedAll('loading');
    render(<LiteRunners />);
    expect(q('[data-lite-notice]')).toBeNull();
    await noticeShown();
    expect(q('[data-lite-welcome]')).toBeNull();
    expect(localStorage.getItem(LITE_WELCOME_KEY)).toBeNull();
  });

  it('이미 고른 기기는 자료가 없어도 뜨지 않는다', async () => {
    localStorage.setItem(LITE_WELCOME_KEY, '1');
    seedAll('live');
    render(<LiteRunners />);
    await noticeShown();
    expect(q('[data-lite-welcome]')).toBeNull();
  });
});
