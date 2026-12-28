// 🔗 연결 (P110 12-22 · 12-28 사용자 요청 - '링크 추가'를 '연결'로, 먼저 열 것은 환경설정) - 날짜·먼저 열 것·탭 단추·같은 칸인가·연결 창을 고른 탭으로·고르는 창·처음 저장하면 곧바로 잇기
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import { Timestamp } from 'firebase/firestore';
import { applyBase, resetMirrorStore, setStatus, trackColl } from '../../data/mirror/store';
import type { WriteOp } from '../../data/repo';
import { setCommonSetting } from '../../app/prefs';
import type { LinkFirst } from '../../domain/linkFirst';
import { sameEventPanel } from '../events/open';
import { sameNotePanel } from '../notes/open';
import { deliverLinkTo } from './actions';
import { linkEventDate, linkFirstFor, linkMemoDate, newKindsFor, openLinkAdd, pickExistingTabs } from './linkAdd';
import LinkChooseWindow from './LinkChooseWindow';
import LinkerWindow from './LinkerWindow';
import LinkToBar from './LinkToBar';
import type { LinkWindowParams } from './open';

vi.mock('../../data/firebase', () => ({ auth: {}, db: {}, GOOGLE_SCOPES: [] }));
const written = vi.hoisted(() => ({ batches: [] as WriteOp[][] }));
vi.mock('../../data/repo', async (orig) => {
  const real = await orig<typeof import('../../data/repo')>();
  const { undoOfAll } = await import('../../data/repo/ops');
  return {
    ...real,
    batch: vi.fn(async (ops: WriteOp[]) => {
      written.batches.push(ops);
      return undoOfAll(ops);
    }),
  };
});
const opened = vi.hoisted(() => ({ notes: [] as unknown[], events: [] as unknown[], linkers: [] as unknown[], chooses: [] as unknown[] }));
vi.mock('../notes/open', async (orig) => ({ ...(await orig<typeof import('../notes/open')>()), openNotePanel: vi.fn((p: unknown) => void opened.notes.push(p)) }));
vi.mock('../events/open', async (orig) => ({ ...(await orig<typeof import('../events/open')>()), openEventPanel: vi.fn((p: unknown) => void opened.events.push(p)) }));
vi.mock('./open', async (orig) => ({
  ...(await orig<typeof import('./open')>()),
  openLinker: vi.fn((p: unknown) => void opened.linkers.push(p)),
  openLinkChoose: vi.fn((p: unknown) => void opened.chooses.push(p)),
}));

const SID = 'u_me';
const t = new Timestamp(1, 0);
const base = { deletedAt: null, updatedAt: t, v: 1, createdAt: 0, authorId: 'me', order: 'a0', labelIds: [] };
const LESSON = 'lesson:2026-10-12:3';
const PROGRESS = 'progress:pg1:0';

beforeEach(() => {
  resetMirrorStore();
  written.batches = [];
  opened.notes = [];
  opened.events = [];
  opened.linkers = [];
  opened.chooses = [];
  setCommonSetting('linkFirst', 'note');
  document.body.innerHTML = '';
  const seed = {
    items: new Map<string, Record<string, unknown>>([
      ['ev', { ...base, kind: 'event', date: '2026-10-08', text: '학부모 상담' }],
      ['gone', { ...base, kind: 'event', date: '2026-10-08', text: '지운 일정', deletedAt: t }],
      ['n1', { ...base, kind: 'note', date: '2026-10-07', text: '상담 기록' }],
      ['made', { ...base, kind: 'note', date: '2026-10-08', text: '새로 쓴 메모' }],
    ]),
    lessonDays: new Map<string, Record<string, unknown>>(),
    progress: new Map<string, Record<string, unknown>>(),
  };
  for (const [coll, docs] of Object.entries(seed) as [keyof typeof seed, Map<string, Record<string, unknown>>][]) {
    trackColl(SID, coll);
    applyBase(SID, coll, docs);
    setStatus(SID, coll, 'live');
  }
});

const qa = (s: string) => [...document.querySelectorAll<HTMLElement>(s)];
const pressedTab = () => qa('[data-linker-tab][aria-pressed="true"]').map((e) => e.dataset.linkerTab);

describe('🔗 연결', () => {
  it('일정·수업은 그 날짜, 메모·진도 차시·지운 항목은 날짜 없이', () => {
    const dateOf = (id: string) => linkMemoDate({ sid: SID, id });
    expect([dateOf('ev'), dateOf(LESSON), dateOf('n1'), dateOf(PROGRESS), dateOf('gone')]).toEqual(['2026-10-08', '2026-10-12', null, null, null]);
    openLinkAdd({ sid: SID, id: 'ev' });
    expect(opened.notes).toEqual([{ sid: SID, date: '2026-10-08', linkTo: { sid: SID, id: 'ev' } }]);
  });

  it('먼저 열 것 = 환경설정 (새 메모·새 일정·수업 고르기·고르는 창) - 이을 수 없는 자리는 새 메모', () => {
    expect(newKindsFor('ev')).toEqual(['note', 'event']);
    expect(newKindsFor(PROGRESS)).toEqual(['note']);
    const firsts = (want: LinkFirst) => ['ev', LESSON, PROGRESS].map((id) => linkFirstFor(id, want));
    expect(firsts('note')).toEqual(['note', 'note', 'note']);
    expect(firsts('event')).toEqual(['event', 'event', 'note']);
    expect(firsts('lesson')).toEqual(['lesson', 'note', 'note']);
    expect(firsts('choose')).toEqual(['choose', 'choose', 'choose']);
    // 새 일정 날 = 일정·수업은 그 날, 날짜를 단 메모는 그 날, 그 밖은 오늘
    expect([linkEventDate({ sid: SID, id: 'ev' }), linkEventDate({ sid: SID, id: LESSON }), linkEventDate({ sid: SID, id: 'n1' })]).toEqual(['2026-10-08', '2026-10-12', '2026-10-07']);

    setCommonSetting('linkFirst', 'event');
    openLinkAdd({ sid: SID, id: 'ev' });
    openLinkAdd({ sid: SID, id: PROGRESS });
    expect(opened.events).toEqual([{ sid: SID, date: '2026-10-08', linkTo: { sid: SID, id: 'ev' } }]);
    expect(opened.notes).toEqual([{ sid: SID, date: null, linkTo: { sid: SID, id: PROGRESS } }]);
    setCommonSetting('linkFirst', 'lesson');
    openLinkAdd({ sid: SID, id: 'n1' });
    expect(opened.linkers).toEqual([{ sid: SID, id: 'n1', tab: 'lesson' }]);
    setCommonSetting('linkFirst', 'choose');
    openLinkAdd({ sid: SID, id: LESSON });
    expect(opened.chooses).toEqual([{ sid: SID, id: LESSON }]);
  });

  it('고르는 창 = 새 메모·새 일정 / 기존 일정·메모·수업 - 누르면 그것을 열고 닫는다', () => {
    let closed = 0;
    const win = (id: string) => <LinkChooseWindow params={{ sid: SID, id }} close={() => void closed++} raise={0} setParams={() => {}} />;
    const r = render(win('ev'));
    expect(qa('[data-link-choose-target]')[0].textContent).toContain('학부모 상담');
    expect(qa('[data-link-choose-new]').map((e) => e.dataset.linkChooseNew)).toEqual(['note', 'event']);
    expect(qa('[data-link-choose-pick]').map((e) => e.dataset.linkChoosePick)).toEqual(['event', 'note', 'lesson']);
    fireEvent.click(document.querySelector('[data-link-choose-new="event"]')!);
    fireEvent.click(document.querySelector('[data-link-choose-pick="lesson"]')!);
    expect(opened.events).toEqual([{ sid: SID, date: '2026-10-08', linkTo: { sid: SID, id: 'ev' } }]);
    expect(opened.linkers).toEqual([{ sid: SID, id: 'ev', tab: 'lesson' }]);
    expect(closed).toBe(2);
    r.unmount();
    // 진도 차시 = 새 메모 · 기존 메모만
    render(win(PROGRESS));
    expect(qa('[data-link-choose-new]').map((e) => e.dataset.linkChooseNew)).toEqual(['note']);
    expect(qa('[data-link-choose-pick]').map((e) => e.dataset.linkChoosePick)).toEqual(['note']);
  });

  it('잇는 항목마다 따로 칸 - 그냥 새 메모 칸(쓰던 글)을 가져다 쓰지 않는다', () => {
    const plain = { sid: SID, date: null };
    const toA = { ...plain, linkTo: { sid: SID, id: 'n1' } };
    expect(sameNotePanel(toA, { ...toA })).toBe(true);
    expect(sameNotePanel(toA, plain)).toBe(false);
    expect(sameNotePanel(toA, { ...plain, linkTo: { sid: SID, id: 'n2' } })).toBe(false);
    expect(sameNotePanel(plain, { ...plain })).toBe(true);
    // 일정 칸도 같다
    const ev = { sid: SID, date: '2026-10-08' };
    const evTo = { ...ev, linkTo: { sid: SID, id: 'n1' } };
    expect([sameEventPanel(evTo, { ...evTo }), sameEventPanel(evTo, ev), sameEventPanel(ev, { ...ev })]).toEqual([true, false, true]);
  });

  it('칸 위 단추 = 다른 새 것 + 기존 일정·메모·수업 (수업에서는 수업 없이, 진도 차시에서는 메모만)', () => {
    expect([pickExistingTabs('ev'), pickExistingTabs(LESSON), pickExistingTabs(PROGRESS)]).toEqual([['event', 'note', 'lesson'], ['event', 'note'], ['note']]);
    const picked: string[] = [];
    const made: string[] = [];
    const r = render(<LinkToBar at={{ sid: SID, id: 'ev' }} here="note" onNewOther={(k) => made.push(k)} onPickExisting={(k) => picked.push(k)} />);
    expect(qa('[data-note-link-to-name]')[0].textContent).toContain('학부모 상담');
    for (const b of qa('[data-note-link-pick]')) fireEvent.click(b);
    for (const b of qa('[data-link-to-new]')) fireEvent.click(b);
    expect(picked).toEqual(['event', 'note', 'lesson']);
    expect(made).toEqual(['event']);
    r.unmount();
    // 일정 칸 위는 📝 새 메모 · 진도 차시는 다른 새 것 없음
    const r2 = render(<LinkToBar at={{ sid: SID, id: 'ev' }} here="event" onNewOther={() => {}} onPickExisting={() => {}} />);
    expect(qa('[data-link-to-new]').map((e) => e.dataset.linkToNew)).toEqual(['note']);
    r2.unmount();
    render(<LinkToBar at={{ sid: SID, id: PROGRESS }} here="note" onNewOther={() => {}} onPickExisting={() => {}} />);
    expect(qa('[data-link-to-new]')).toHaveLength(0);
  });

  it('연결 창은 고른 탭으로 열리고, 이미 열려 있어도 다시 고른 탭으로', () => {
    const win = (params: LinkWindowParams) => <LinkerWindow params={params} close={() => {}} raise={0} setParams={() => {}} />;
    const r = render(win({ sid: SID, id: 'ev', tab: 'lesson' }));
    expect(pressedTab()).toEqual(['lesson']);
    r.rerender(win({ sid: SID, id: 'ev', tab: 'event' }));
    expect(pressedTab()).toEqual(['event']);
    // 창 안에서 옮긴 뒤 같은 단추를 다시 눌러도 그 탭
    fireEvent.click(document.querySelector('[data-linker-tab="note"]')!);
    expect(pressedTab()).toEqual(['note']);
    r.rerender(win({ sid: SID, id: 'ev', tab: 'event' }));
    expect(pressedTab()).toEqual(['event']);
    r.unmount();
    // 그 창에 없는 탭이면 처음 탭 그대로
    render(win({ sid: SID, id: LESSON, tab: 'lesson' }));
    expect(pressedTab()).toEqual(['note']);
  });

  it('처음 저장하면 곧바로 양쪽에 잇는다 (일정·수업), 그새 지운 항목이면 알리기만', async () => {
    await act(async () => void (await deliverLinkTo({ sid: SID, id: 'ev' }, 'made')));
    const ops = written.batches[0] as unknown as { at: { id: string }; changes: { linkIds: string[] } }[];
    expect(ops.map((o) => [o.at.id, o.changes.linkIds])).toEqual([
      ['ev', ['made']],
      ['made', ['ev']],
    ]);
    expect(document.querySelector('[data-toast]')?.textContent).toContain('새 메모를 저장하고 연결했습니다');
    await act(async () => void (await deliverLinkTo({ sid: SID, id: LESSON }, 'made')));
    expect(JSON.stringify(written.batches[1])).toContain(LESSON);
    expect(await deliverLinkTo({ sid: SID, id: 'gone' }, 'made')).toBe(false);
    expect(await deliverLinkTo(undefined, 'made')).toBe(false);
    expect(written.batches).toHaveLength(2);
  });
});
