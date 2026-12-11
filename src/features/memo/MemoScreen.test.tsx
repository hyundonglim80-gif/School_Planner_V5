// 메모 화면 - 날짜 링크 메모도(차례·📅 칩·더 보기 - P10-3)·즐겨찾기로 열기(없으면 전체)·라벨로 보기(여러 개·상위 → 하위·기타)·숫자·진행/완료·전체 비우기·라벨 없는 메모·새 메모에 고른 라벨·ESC
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import { Timestamp } from 'firebase/firestore';
import { handleAppKeyDown } from '../../app/keys';
import { useWindows } from '../../app/windows';
import { applyBase, resetMirrorStore, setStatus, trackColl } from '../../data/mirror/store';
import { useSession } from '../../data/session';
import type { WriteOp } from '../../data/repo';
import { useLabelFilters } from '../notes/labelFilter';
import MemoScreen from './MemoScreen';
import { useMemoView } from './memoView';
import { useEntryOpen } from '../notes/entryOpen';

vi.mock('../../data/firebase', () => ({ auth: {}, db: {} }));
const written = vi.hoisted(() => ({ batches: [] as WriteOp[][] }));
vi.mock('../../data/repo', async (orig) => {
  const real = await orig<typeof import('../../data/repo')>();
  const record = async (ops: WriteOp[]) => {
    written.batches.push(ops);
    return ops;
  };
  return { ...real, batch: vi.fn(record), patch: vi.fn((at, c, b) => record([real.writeOp.patch(at, c, b)])), remove: vi.fn((at) => record([real.writeOp.remove(at)])) };
});
const opened = vi.hoisted(() => ({ calls: [] as unknown[] }));
vi.mock('../notes/open', async (orig) => {
  const real = await orig<typeof import('../notes/open')>();
  return { ...real, openNotePanel: vi.fn((p: unknown) => opened.calls.push(p)) };
});

const SID = 'u_me';
const t = new Timestamp(1, 0);
const base = { deletedAt: null, updatedAt: t, v: 1, createdAt: 0, authorId: 'me' };
const labels = new Map<string, Record<string, unknown>>([
  ['P', { ...base, kind: 'note', name: '학교', color: 'blue', parentId: null, order: 'a0' }],
  ['C', { ...base, kind: 'note', name: 'A초', color: 'green', parentId: 'P', order: 'a1' }],
  ['U', { ...base, kind: 'note', name: '개인', color: 'red', parentId: null, order: 'a2' }],
]);
const memo = (id: string, order: string, more: Record<string, unknown> = {}) =>
  [id, { ...base, kind: 'note', date: null, text: `메모 ${id}`, labelIds: [], order, ...more }] as const;
const all = new Map<string, Record<string, unknown>>([
  memo('m1', 'a0', { labelIds: ['P'] }),
  memo('m2', 'a1', { labelIds: ['C'], favorite: true }),
  memo('m3', 'a2', { labelIds: ['U'] }),
  memo('m4', 'a3', { labelIds: ['U'], done: true }),
  memo('m5', 'a4'),
  ['rec', { ...base, kind: 'note', date: '2026-10-08', text: '기록', labelIds: [], order: 'a0' }],
]);

const q = (s: string) => document.querySelector<HTMLElement>(s);
const cards = () => [...document.querySelectorAll<HTMLElement>('[data-entry-card]')].map((c) => c.dataset.entryCard);

function seed(docs = all) {
  for (const [coll, d] of [
    ['labels', labels],
    ['items', docs],
  ] as const) {
    trackColl(SID, coll);
    applyBase(SID, coll, d);
    setStatus(SID, coll, 'live');
  }
}

beforeEach(() => {
  resetMirrorStore();
  useLabelFilters.setState({ memo: null });
  written.batches = [];
  opened.calls = [];
  useWindows.setState({ windows: [] });
  document.body.innerHTML = '';
  useSession.setState({ loading: false, user: { uid: 'me', email: '', displayName: '', photoURL: '' } });
});

describe('메모 화면', () => {
  it('처음은 즐겨찾기, 즐겨찾기가 없으면 전체로 연다', () => {
    seed();
    const { unmount } = render(<MemoScreen />);
    expect(q('[data-filter-chip="fav"]')?.getAttribute('aria-pressed')).toBe('true');
    expect(cards()).toEqual(['m2']);
    unmount();
    resetMirrorStore();
    seed(new Map([memo('x', 'a0'), memo('y', 'a1')]));
    render(<MemoScreen />);
    expect(q('[data-filter-chip="all"]')?.getAttribute('aria-pressed')).toBe('true');
    expect(cards()).toEqual(['x', 'y']);
  });

  it('라벨로 보기: 상위 = 하위 것도, Ctrl = 더하기, 기억, 숫자는 진행 중만, ESC = 전체', () => {
    seed();
    render(<MemoScreen />);
    expect(q('[data-filter-chip="U"]')?.textContent).toContain('1');
    fireEvent.click(q('[data-filter-chip="P"]')!);
    expect(cards()).toEqual(['m2', 'm1']);
    fireEvent.click(q('[data-filter-chip="U"]')!, { ctrlKey: true });
    expect(cards()).toEqual(['m2', 'm1', 'm3', 'm4']);
    expect(useLabelFilters.getState().memo).toEqual({ labels: ['P', 'U'], others: [] });
    act(() => handleAppKeyDown(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(useLabelFilters.getState().memo).toBe('all');
  });

  it('라벨로 보기: 휴대폰 길게 누르기 = Ctrl+누르기 (P57-2 ■4) · 안내 글은 손가락 화면 몫도', () => {
    seed();
    vi.useFakeTimers();
    try {
      render(<MemoScreen />);
      fireEvent.click(q('[data-filter-chip="P"]')!);
      const b = q('[data-filter-chip="U"]')!;
      fireEvent.pointerDown(b, { pointerType: 'touch', clientX: 5, clientY: 5 });
      act(() => vi.advanceTimersByTime(600));
      fireEvent.pointerUp(b, { pointerType: 'touch' });
      fireEvent.click(b);
      expect(useLabelFilters.getState().memo).toEqual({ labels: ['P', 'U'], others: [] });
      // 마우스 길게 누르기는 듣지 않는다 (그냥 누르기 = 하나만)
      fireEvent.pointerDown(b, { pointerType: 'mouse', clientX: 5, clientY: 5 });
      act(() => vi.advanceTimersByTime(600));
      fireEvent.pointerUp(b, { pointerType: 'mouse' });
      fireEvent.click(b);
      expect(useLabelFilters.getState().memo).toEqual({ labels: ['U'], others: [] });
      expect(q('[data-filter-help]')?.textContent).toContain('길게 누르기 = 여러 개');
    } finally {
      vi.useRealTimers();
    }
  });

  it("하위는 접혀 있고 ▸로 펴면 하위·'기타'(상위만 붙은 것)", () => {
    seed();
    render(<MemoScreen />);
    expect(q('[data-filter-chip="C"]')).toBeNull();
    fireEvent.click(q('[data-filter-caret="P"]')!);
    expect(q('[data-filter-chip="C"]')).not.toBeNull();
    fireEvent.click(q('[data-filter-chip="기타:P"]')!);
    expect(cards()).toEqual(['m1']);
  });

  it('진행·완료 구역, 완료 전체 비우기 = 한 묶음 지운 표시 + 되돌리기', async () => {
    useLabelFilters.setState({ memo: 'all' });
    seed();
    render(<MemoScreen />);
    expect(q('[data-memo-active]')?.dataset.memoActive).toBe('5');
    // 날짜 링크 메모(옛 기록)도 - 날짜 없는 메모 뒤에, 📅 칩
    expect(cards().indexOf('rec')).toBe(4);
    expect(q('[data-entry-card="rec"] [data-entry-date-chip="2026-10-08"]')).not.toBeNull();
    // 날짜 링크 메모도 ▲▼로 옮긴다 (#140)
    expect((q('[data-entry-card="rec"] [data-entry-up]') as HTMLButtonElement | null)?.disabled ?? true).toBe(false);
    expect(q('[data-memo-done]')?.dataset.memoDone).toBe('1');
    await act(async () => fireEvent.click(q('[data-memo-clear-done]')!));
    expect(written.batches[0]).toEqual([{ type: 'remove', at: { sid: SID, coll: 'items', id: 'm4' } }]);
    expect(q('[data-toast-action="되돌리기"]')).not.toBeNull();
    // ▲ = 메모 화면 차례(memoOrder)만 - 하루 메모 칸 차례(order)는 그대로
    await act(async () => fireEvent.click(q('[data-entry-card="rec"] [data-entry-up]')!));
    const [move, ...rest] = written.batches.at(-1) as { type: string; at: { id: string }; changes: Record<string, unknown> }[];
    expect(rest).toEqual([]);
    expect(move).toMatchObject({ type: 'patch', at: { id: 'rec' } });
    expect(Object.keys(move.changes)).toEqual(['memoOrder']);
    const key = move.changes.memoOrder as string;
    expect(key > 'a2' && key < 'a4').toBe(true);
  });

  it('날짜 링크 메모: 가장 늦은 날이 최근인 것부터, 칩을 누르면 그날 하루 화면, 처음 60장 + 더 보기', async () => {
    const { useNav } = await import('../../app/nav');
    useLabelFilters.setState({ memo: 'all' });
    const many = new Map<string, Record<string, unknown>>([memo('m1', 'a0')]);
    for (let i = 1; i <= 70; i++) {
      const d = `2026-0${1 + (i % 9)}-${String(1 + (i % 28)).padStart(2, '0')}`;
      many.set(`r${i}`, { ...base, kind: 'note', date: d, text: `기록 ${i}`, labelIds: ['U'], order: 'a0' });
    }
    many.set('two', { ...base, createdAt: new Date(2026, 11, 1, 9, 5).getTime(), kind: 'note', date: '2026-01-01', dates: ['2026-01-01', '2026-12-01'], text: '두 날', labelIds: ['U'], order: 'a0' });
    seed(many);
    render(<MemoScreen />);
    expect(cards().slice(0, 2)).toEqual(['m1', 'two']);
    expect(cards()).toHaveLength(60);
    fireEvent.click(q('[data-memo-more="active"]')!);
    expect(cards()).toHaveLength(72);
    expect(q('[data-memo-more]')).toBeNull();
    // 고른 것이 바뀌면 '더 보기'는 처음부터
    fireEvent.click(q('[data-filter-chip="U"]')!);
    expect(cards()).toHaveLength(60);
    // 날짜 둘인 메모 = 칩 하나(가장 늦은 날 + '외 1'), 머리줄 묶음 맨 끝(ml-auto = 그 줄 오른쪽 끝 - 줄을 따로 차지하지 않는다, 12-11)
    const twoChips = document.querySelectorAll('[data-entry-card="two"] [data-entry-date-chip]');
    expect(twoChips).toHaveLength(1);
    expect(twoChips[0].textContent).toContain('외 1');
    expect(twoChips[0].parentElement?.contains(q('[data-entry-card="two"] [data-entry-chip]'))).toBe(true);
    expect(twoChips[0].parentElement?.lastElementChild).toBe(twoChips[0]);
    // 쓴 시각(PC)은 마우스를 올리면 뜨는 묶음 안
    expect(q('[data-entry-card="two"] [data-entry-tools] [data-entry-date-hover]')).not.toBeNull();
    fireEvent.click(q('[data-entry-card="two"] [data-entry-date-chip="2026-12-01"]')!);
    expect(useNav.getState()).toMatchObject({ scope: 'day', date: '2026-12-01' });
  });

  it("라벨 없는 메모 → '메모' 라벨을 만들어 붙인다 (한 묶음)", async () => {
    seed();
    render(<MemoScreen />);
    expect(q('[data-memo-unlabeled]')?.dataset.memoUnlabeled).toBe('1');
    await act(async () => fireEvent.click(q('[data-memo-label-unlabeled]')!));
    const [create, p] = written.batches[0] as { type: string; at: { coll: string; id: string }; data?: { name: string }; changes?: { labelIds: string[] } }[];
    expect(create).toMatchObject({ type: 'create', at: { coll: 'labels' }, data: { name: '메모' } });
    expect(p).toMatchObject({ type: 'patch', at: { id: 'm5' }, changes: { labelIds: [create.at.id] } });
  });

  it('목록 보기 (P10-5) - 한 줄에 메모 하나(첫 줄·라벨·날짜), 누르면 쓰는 칸, 라벨 칩 완료는 그 칸만', async () => {
    useMemoView.setState({ view: 'list' });
    seed(new Map([memo('x', 'a0', { text: '첫 줄\n둘째 줄' }), memo('y', 'a1')]));
    render(<MemoScreen />);
    expect(cards()).toEqual([]);
    const rows = [...document.querySelectorAll<HTMLElement>('[data-memo-row]')];
    expect(rows.map((r) => r.dataset.memoRow)).toEqual(['x', 'y']);
    expect(rows[0].querySelector('[data-memo-row-text]')?.textContent).toBe('첫 줄');
    fireEvent.click(rows[0]);
    expect(opened.calls.at(-1)).toMatchObject({ sid: SID, id: 'x' });
    // ☐ 체크 칸 대신 라벨 칩(라벨이 없으면 회색 ○ 칩) = 완료 (11-09)
    expect(rows[1].querySelector('input[type="checkbox"]')).toBeNull();
    await act(async () => fireEvent.click(rows[1].querySelector('[data-memo-row-chip][data-note-done-chip]')!));
    expect(written.batches.at(-1)?.[0]).toMatchObject({ at: { id: 'y' }, changes: { done: true } });
    expect(opened.calls).toHaveLength(1);
    useMemoView.setState({ view: 'card' });
  });

  it('목록 줄 ▶ 펼침은 기억하고 카드와 같은 값 - 다시 열어도 펼친 채, 카드 보기에서도 (11-23)', () => {
    useEntryOpen.setState({ open: {} });
    useMemoView.setState({ view: 'list' });
    const LONG = '첫 줄\n' + '긴 글 '.repeat(40);
    seed(new Map([memo('x', 'a0', { text: LONG }), memo('y', 'a1', { text: '짧은 글' })]));
    const first = render(<MemoScreen />);
    const row = (id: string) => q(`[data-memo-row="${id}"]`)!;
    expect(row('x').dataset.memoRowExpanded).toBe('0');
    fireEvent.click(row('x').querySelector('[data-memo-row-expand]')!);
    expect(row('x').querySelector('[data-memo-row-body] [data-entry-scroll="x"]')).not.toBeNull();
    first.unmount();
    const second = render(<MemoScreen />);
    expect(row('x').dataset.memoRowExpanded).toBe('1');
    expect(row('y').dataset.memoRowExpanded).toBe('0');
    second.unmount();
    // 카드 보기: 긴 x는 목록에서 펼쳤으니 펼친 채, 짧은 y는 길이대로 펼친 채
    useMemoView.setState({ view: 'card' });
    render(<MemoScreen />);
    expect(q('[data-entry-card="x"]')!.dataset.entryCollapsed).toBe('0');
    expect(q('[data-entry-card="y"]')!.dataset.entryCollapsed).toBe('0');
    useEntryOpen.setState({ open: {} });
  });

  it('+ 새 메모 = 메모 자리 칸에 오늘 날짜를 미리 (12-11), 고른 라벨을 미리', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 11, 9, 0));
    try {
      useLabelFilters.setState({ memo: { labels: ['U'], others: [] } });
      seed();
      render(<MemoScreen />);
      fireEvent.click(q('[data-memo-new]')!);
      expect(opened.calls).toEqual([{ sid: SID, date: null, newDate: '2026-12-11', labelIds: ['U'] }]);
      // 단축키 설정에서 이 단추 = '그날 새 메모'(메모 화면에서는 오늘) - '날짜 없는 새 메모'가 아니다
      expect(q('[data-memo-new]')!.dataset.shortcutTarget).toBe('newNote');
    } finally {
      vi.useRealTimers();
    }
  });
});
