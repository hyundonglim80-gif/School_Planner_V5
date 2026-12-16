// 일정 수정 칸 아래 '📝 이은 메모' - 이은 메모만(일정·수업·지운 것 빼고) · 제목 = 첫 줄, 본문 = 그 아래 · 없으면 구역째 없음 ·
// 길면 접힌 채(더 보기 → 펴고 접기 → 접는다) · 제목을 누르면 그 메모 보기 칸
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import { Timestamp } from 'firebase/firestore';
import type { Stored } from '../../data/types';
import EventLinkedMemos from './EventLinkedMemos';

vi.mock('../../data/firebase', () => ({ auth: {}, db: {} }));
const opened = vi.hoisted(() => ({ calls: [] as unknown[] }));
vi.mock('../notes/open', async (orig) => ({
  ...(await orig<typeof import('../notes/open')>()),
  openNotePanel: (p: unknown) => opened.calls.push(p),
}));

const SID = 'u_me';
const t = new Timestamp(1, 0);
const base = { deletedAt: null, updatedAt: t, v: 1, createdAt: 0, authorId: 'me', labelIds: [], order: 'a0' };
const doc = (id: string, d: Record<string, unknown>) => ({ ...base, id, ...d }) as unknown as Stored<'items'>;
const items: Record<string, Stored<'items'>> = {
  n1: doc('n1', { kind: 'note', text: '준비물\n색연필\n가위' }),
  n2: doc('n2', { kind: 'note', date: '2026-10-08', text: '☐ 체크 줄로 시작', attachments: [{ id: 'a' }] }),
  e2: doc('e2', { kind: 'event', date: '2026-10-09', text: '다른 일정' }),
  gone: doc('gone', { kind: 'note', text: '지운 메모', deletedAt: t }),
};
const q = (s: string) => document.querySelector<HTMLElement>(s);

beforeEach(() => {
  opened.calls = [];
});
afterEach(() => vi.restoreAllMocks());

describe('일정 칸 이은 메모', () => {
  it('이은 메모가 없으면 구역째 없다 (일정·수업·지운 메모만 이었어도)', () => {
    render(<EventLinkedMemos sid={SID} linkIds={['e2', 'lesson:2026-10-08:3', 'gone', 'nope']} items={items} />);
    expect(q('[data-event-memos]')).toBeNull();
  });

  it('메모만 이은 차례로 - 제목은 첫 줄, 본문은 그 아래 줄부터 · 체크 줄로 시작하면 제목 없이 본문 전체', () => {
    render(<EventLinkedMemos sid={SID} linkIds={['n1', 'e2', 'n2', 'gone']} items={items} />);
    expect(q('[data-event-memos]')!.dataset.eventMemos).toBe('2');
    const cards = [...document.querySelectorAll<HTMLElement>('[data-event-memo]')];
    expect(cards.map((c) => c.dataset.eventMemo)).toEqual(['n1', 'n2']);
    expect(q('[data-event-memo-open="n1"]')!.textContent).toContain('준비물');
    expect(cards[0].querySelector('[data-event-memo-body]')!.textContent).toBe('색연필\n가위');
    expect(q('[data-event-memo-open="n2"]')!.textContent).toContain('메모');
    expect(cards[1].querySelector('[data-event-memo-body]')!.textContent).toBe('☐ 체크 줄로 시작');
    expect(cards[1].textContent).toContain('📎 첨부 1');
    // 짧으면 더 보기 없음
    expect(q('[data-event-memo-more]')).toBeNull();
  });

  it('제목을 누르면 그 메모 보기 칸 (메모의 날짜 자리로)', () => {
    render(<EventLinkedMemos sid={SID} linkIds={['n1', 'n2']} items={items} />);
    fireEvent.click(q('[data-event-memo-open="n2"]')!);
    fireEvent.click(q('[data-event-memo-open="n1"]')!);
    expect(opened.calls).toEqual([
      { sid: SID, date: '2026-10-08', id: 'n2' },
      { sid: SID, date: null, id: 'n1' },
    ]);
  });

  it('본문이 다섯 줄을 넘으면 접힌 채 - 더 보기로 펴고 접기로 접는다 (메모마다 따로)', () => {
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.hasAttribute('data-event-memo-body') ? 400 : 0;
    });
    render(<EventLinkedMemos sid={SID} linkIds={['n1', 'n2']} items={items} />);
    const body = q('[data-event-memo="n1"] [data-event-memo-body]')!;
    expect(body.dataset.folded).toBe('1');
    const more = q('[data-event-memo-more="n1"]')!;
    expect(more.dataset.open).toBe('0');
    expect(more.textContent).toContain('더 보기');
    act(() => fireEvent.click(more));
    expect(q('[data-event-memo="n1"] [data-event-memo-body]')!.dataset.folded).toBe('0');
    expect(q('[data-event-memo="n2"] [data-event-memo-body]')!.dataset.folded).toBe('1');
    expect(q('[data-event-memo-more="n1"]')!.textContent).toContain('접기');
    act(() => fireEvent.click(q('[data-event-memo-more="n1"]')!));
    expect(q('[data-event-memo="n1"] [data-event-memo-body]')!.dataset.folded).toBe('1');
  });
});
