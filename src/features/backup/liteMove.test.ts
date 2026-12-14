// 이 기기 SPL5 자료 → SP5 (P89-2): 사본 줄 → 백업 꼴(SPL5 개인 공간 · 지운 것·담지 않는 설정 빼기) · 라벨·설정만이면 물을 것 없음
//   · 옮기기 = 되살리기와 같은 셈(있는 것은 덮지 않음) · 결과 한 줄은 라벨·설정을 세지 않는다
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LITE_SPACE_ID } from '../../domain/backup';
import type { LiteMirrorRow } from '../../data/liteMirrorRows';
import { liteBackupOf, moveLiteToSp5, movedText, readLiteToMove } from './liteMove';

const mirror = vi.hoisted(() => ({ rows: null as LiteMirrorRow[] | null }));
vi.mock('../../data/liteMirrorRows', () => ({ readLiteMirrorRows: () => Promise.resolve(mirror.rows) }));
const store = vi.hoisted(() => ({ current: {} as Record<string, Record<string, Record<string, unknown>>>, written: [] as unknown[] }));
vi.mock('../../data/backup', () => ({
  readCurrentFor: () => Promise.resolve(store.current),
  writeRestore: (_sid: string, plan: unknown) => {
    store.written.push(plan);
    return Promise.resolve();
  },
}));

const ts = { $ts: [5, 0] };
const row = (coll: string, id: string, data: Record<string, unknown>, sid = LITE_SPACE_ID): LiteMirrorRow => ({ sid, coll, id, data: { updatedAt: ts, deletedAt: null, ...data } });

beforeEach(() => {
  mirror.rows = null;
  store.current = {};
  store.written = [];
});

describe('사본 줄 → 백업 꼴 (liteBackupOf)', () => {
  it('SPL5 개인 공간 · 백업에 담는 컬렉션만 · 지운 것과 담지 않는 설정(자동 백업 기록 등)은 뺀다', () => {
    const file = liteBackupOf([
      row('items', 'e1', { kind: 'event', text: '회의', date: '2026-12-14' }),
      row('items', 'e2', { kind: 'event', text: '지운 것', date: '2026-12-14', deletedAt: ts }),
      row('items', 'x', { kind: 'event', text: '다른 공간', date: '2026-12-14' }, 'u_other'),
      row('settings', 'common', { teaching: 'homeroom' }),
      row('settings', 'backupLog', { at: 1 }),
      row('gcalQueue', 'q', {}),
    ]);
    expect(file.sid).toBe(LITE_SPACE_ID);
    expect(Object.keys(file.colls).sort()).toEqual(['items', 'settings']);
    expect(Object.keys(file.colls.items!)).toEqual(['e1']);
    expect(Object.keys(file.colls.settings!)).toEqual(['common']);
    expect(file.colls.items!.e1.updatedAt).toEqual(ts);
  });
});

describe('읽기 (readLiteToMove)', () => {
  it('사본이 없으면 null', async () => {
    expect(await readLiteToMove()).toBeNull();
  });
  it('라벨·설정만(앱이 저절로 만든 것)이면 물을 것 없음 = null', async () => {
    mirror.rows = [row('labels', 'dflt_e1', { name: '업무' }), row('settings', 'common', {})];
    expect(await readLiteToMove()).toBeNull();
  });
  it('일정·메모가 있으면 몇 개인지 한 줄', async () => {
    mirror.rows = [row('items', 'e1', { kind: 'event', text: '회의', date: '2026-12-14' }), row('items', 'n1', { kind: 'note', text: '메모' }), row('labels', 'l1', { name: '내 라벨' })];
    const got = await readLiteToMove();
    expect(got?.text).toBe('일정 1 · 날짜 없는 메모 1');
    expect(Object.keys(got!.file.colls.labels!)).toEqual(['l1']);
  });
});

describe('옮기기 (moveLiteToSp5)', () => {
  it('없는 것만 넣고 SP5에 있는 것은 덮지 않는다 · 결과 한 줄은 라벨·설정을 세지 않는다', async () => {
    const file = liteBackupOf([
      row('items', 'e1', { kind: 'event', text: '회의', date: '2026-12-14' }),
      row('items', 'e2', { kind: 'event', text: '이미 있는 것', date: '2026-12-15' }),
      row('labels', 'dflt_e1', { name: '업무' }),
      row('settings', 'common', {}),
    ]);
    store.current = { items: { e2: { text: 'SP5에서 고친 것', deletedAt: null } }, labels: { dflt_e1: { name: '업무', deletedAt: null } }, settings: { common: {} } };
    const text = await moveLiteToSp5('u_me', file);
    expect(text).toBe('일정 1 (SP5에 이미 있는 1개는 그대로 두었습니다)');
    const plan = store.written[0] as { puts: Array<{ coll: string; id: string }> };
    expect(plan.puts.map((p) => `${p.coll}/${p.id}`)).toEqual(['items/e1']);
  });

  it('넣을 것이 없으면 그렇다고', () => {
    const file = liteBackupOf([row('items', 'e1', { kind: 'event', text: '회의', date: '2026-12-14' })]);
    expect(movedText(file, { events: 0, lessons: 0, records: 0, memos: 0, classes: 0, evaluations: 0 })).toBe('새로 넣은 것 없음 (SP5에 이미 있는 1개는 그대로 두었습니다)');
  });
});
