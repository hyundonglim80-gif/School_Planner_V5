// SPL5 첫 화면 '자료 백업' 안내 창 (P68): 처음 = 뜬다 · 확인 = 다음에 또 뜬다 · 다시 보지 않기 = 안 뜬다 · 설치했으면 📱 없음 · 백업 켜기 = 백업 창 자동 백업 칸
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { DEFAULT_TEACHING_MODE } from '../domain/teachingMode';
import { resetStartPausedForTest } from '../features/lessons/startSteps';
import { LiteRunners } from './LiteRunners';
import { FIRST_GUIDE_KEY, resetFirstGuideForTest } from './firstGuideGate';
import { useInstall } from './install';
import { useCommonLoaded, useCommonSettings } from './prefs';

vi.mock('../data/firebase', () => ({ auth: {}, db: {} }));
vi.mock('../data/storageKeep', () => ({ requestStorageKeep: vi.fn() }));
const backup = vi.hoisted(() => ({ open: vi.fn() }));
vi.mock('../features/backup/open', () => ({ openBackup: backup.open }));

const q = (s: string) => document.querySelector<HTMLElement>(s);
// 창은 뜰 때 나눠 받는다 - 바쁜 기기에서는 1초를 넘긴다
const LOAD = { timeout: 5000 };
const shown = () => waitFor(() => expect(q('[data-lite-notice]')).not.toBeNull(), LOAD);

describe('SPL5 자료 백업 안내 창', () => {
  // 처음 여는 기기 '어떻게 시작할까요?'(P89-1)는 이미 고른 기기 - LiteWelcome.test
  // '👣 시작 준비' 카드(P89-5)가 선 동안은 쉰다 - 여기는 카드를 닫은 계정
  // 처음 쓰는 선생님 안내 창(P97)은 '다시 보지 않기'를 고른 기기 - 그 창을 기다리는 것은 FirstGuide.test
  beforeEach(() => {
    localStorage.setItem('sp5-lite-welcome', '1');
    localStorage.setItem(FIRST_GUIDE_KEY, 'off');
    resetFirstGuideForTest();
    resetStartPausedForTest();
    useCommonLoaded.setState({ loaded: true });
    useCommonSettings.setState({ teaching: DEFAULT_TEACHING_MODE, firstStepsDone: true });
  });
  afterEach(() => {
    cleanup();
    localStorage.clear();
    backup.open.mockClear();
    useInstall.setState({ canPrompt: false, standalone: false, hintOff: false });
  });

  it('처음 열면 뜬다 · 세 줄 · 확인 = 닫히고 다음에 열면 또 뜬다', async () => {
    const first = render(<LiteRunners />);
    await shown();
    expect(q('[data-lite-notice] ol')?.children).toHaveLength(3);
    expect(q('[data-lite-notice]')?.textContent).toContain('이 기기(이 브라우저)에만');
    expect(q('[data-lite-notice]')?.textContent).not.toContain('SP5');
    fireEvent.click(q('[data-lite-notice-ok]')!);
    expect(q('[data-lite-notice]')).toBeNull();
    first.unmount();
    render(<LiteRunners />);
    await shown();
  });

  it('다시 보지 않기를 체크하고 닫으면 이 기기에서 더는 뜨지 않는다', async () => {
    const first = render(<LiteRunners />);
    await shown();
    fireEvent.click(q('[data-lite-notice-off]')!);
    fireEvent.click(q('[data-lite-notice-ok]')!);
    expect(localStorage.getItem('sp5-lite-notice-off')).toBe('1');
    first.unmount();
    render(<LiteRunners />);
    // 받기를 기다릴 틈을 주고도 없다
    await act(() => new Promise((r) => setTimeout(r, 300)));
    expect(q('[data-lite-notice]')).toBeNull();
  });

  it('☁️ 드라이브 백업 켜기 = 닫고 백업 창 자동 백업 칸으로 (체크했으면 그것도 기억)', async () => {
    render(<LiteRunners />);
    await shown();
    fireEvent.click(q('[data-lite-notice-off]')!);
    fireEvent.click(q('[data-lite-notice-backup]')!);
    expect(backup.open).toHaveBeenCalledWith('backup', 'auto-backup');
    expect(q('[data-lite-notice]')).toBeNull();
    expect(localStorage.getItem('sp5-lite-notice-off')).toBe('1');
  });

  it('📱 앱으로 설치 = 설치 창을 줄 수 있을 때만 · 설치한 앱으로 열었으면 없다', async () => {
    render(<LiteRunners />);
    await shown();
    expect(q('[data-lite-notice-install]')).toBeNull();
    act(() => useInstall.setState({ canPrompt: true, standalone: false }));
    expect(q('[data-lite-notice-install]')).not.toBeNull();
    act(() => useInstall.setState({ canPrompt: true, standalone: true }));
    expect(q('[data-lite-notice-install]')).toBeNull();
  });

  it("'👣 시작 준비' 카드가 선 동안(교사 유형을 아직 안 고름)은 쉬고, 이번에 연 동안은 카드를 닫아도 쉰다 (P89-5)", async () => {
    useCommonSettings.setState({ teaching: null, firstStepsDone: false });
    const first = render(<LiteRunners />);
    await new Promise((r) => setTimeout(r, 300));
    expect(q('[data-lite-notice]')).toBeNull();
    act(() => useCommonSettings.setState({ teaching: DEFAULT_TEACHING_MODE, firstStepsDone: true }));
    await new Promise((r) => setTimeout(r, 300));
    expect(q('[data-lite-notice]')).toBeNull();
    first.unmount();
    // 다음에 열 때부터 P68 그대로
    resetStartPausedForTest();
    render(<LiteRunners />);
    await shown();
  });
});
