// 🔗 링크 추가 = 그 항목에 이을 새 메모 칸 (P110 12-22 사용자 요청) - 날짜·탭 단추·같은 칸인가·연결 창을 고른 탭으로·처음 저장하면 곧바로 잇기
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import { Timestamp } from 'firebase/firestore';
import { applyBase, resetMirrorStore, setStatus, trackColl } from '../../data/mirror/store';
import type { WriteOp } from '../../data/repo';
import { sameNotePanel } from '../notes/open';
import { deliverLinkTo } from './actions';
import { linkMemoDate, openLinkAdd, pickExistingTabs } from './linkAdd';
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
const opened = vi.hoisted(() => ({ notes: [] as unknown[] }));
vi.mock('../notes/open', async (orig) => ({ ...(await orig<typeof import('../notes/open')>()), openNotePanel: vi.fn((p: unknown) => opened.notes.push(p)) }));

const SID = 'u_me';
const t = new Timestamp(1, 0);
const base = { deletedAt: null, updatedAt: t, v: 1, createdAt: 0, authorId: 'me', order: 'a0', labelIds: [] };
const LESSON = 'lesson:2026-10-12:3';
const PROGRESS = 'progress:pg1:0';

beforeEach(() => {
  resetMirrorStore();
  written.batches = [];
  opened.notes = [];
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

describe('🔗 링크 추가 = 새 메모 칸', () => {
  it('일정·수업은 그 날짜, 메모·진도 차시·지운 항목은 날짜 없이', () => {
    const dateOf = (id: string) => linkMemoDate({ sid: SID, id });
    expect([dateOf('ev'), dateOf(LESSON), dateOf('n1'), dateOf(PROGRESS), dateOf('gone')]).toEqual(['2026-10-08', '2026-10-12', null, null, null]);
    openLinkAdd({ sid: SID, id: 'ev' });
    expect(opened.notes).toEqual([{ sid: SID, date: '2026-10-08', linkTo: { sid: SID, id: 'ev' } }]);
  });

  it('잇는 항목마다 따로 칸 - 그냥 새 메모 칸(쓰던 글)을 가져다 쓰지 않는다', () => {
    const plain = { sid: SID, date: null };
    const toA = { ...plain, linkTo: { sid: SID, id: 'n1' } };
    expect(sameNotePanel(toA, { ...toA })).toBe(true);
    expect(sameNotePanel(toA, plain)).toBe(false);
    expect(sameNotePanel(toA, { ...plain, linkTo: { sid: SID, id: 'n2' } })).toBe(false);
    expect(sameNotePanel(plain, { ...plain })).toBe(true);
  });

  it('칸 위 단추 = 일정·메모·수업 (수업에서는 수업 없이, 진도 차시에서는 메모만)', () => {
    expect([pickExistingTabs('ev'), pickExistingTabs(LESSON), pickExistingTabs(PROGRESS)]).toEqual([['event', 'note', 'lesson'], ['event', 'note'], ['note']]);
    const picked: string[] = [];
    render(<LinkToBar at={{ sid: SID, id: 'ev' }} onPickExisting={(k) => picked.push(k)} />);
    expect(qa('[data-note-link-to-name]')[0].textContent).toContain('학부모 상담');
    for (const b of qa('[data-note-link-pick]')) fireEvent.click(b);
    expect(picked).toEqual(['event', 'note', 'lesson']);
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
