// 같은 기기 SPL5 사본 읽기 (P89-2): 읽기만 · 없으면 null이고 만들지도 않는다 · SPL5 개인 공간 줄만 · 시각은 표시 모양 그대로(백업 파일 꼴)
import { afterEach, describe, expect, it } from 'vitest';
import { Timestamp } from 'firebase/firestore';
import { deleteMirrorDb, openMirrorDb } from './mirror/db';
import { LITE_SPACE_ID } from '../domain/backup';
import { hasLiteMirror, LITE_MIRROR_DB } from './liteMirror';
import { readLiteMirrorRows } from './liteMirrorRows';

const names = async () => (await indexedDB.databases()).map((d) => d.name);

afterEach(async () => {
  await deleteMirrorDb('lite');
});

describe('같은 기기 SPL5 사본 읽기 (P89-2)', () => {
  it("DB 이름 = SPL5 사본 'sp5-mirror-lite' · 공간 = domain/backup LITE_SPACE_ID", async () => {
    expect(LITE_MIRROR_DB).toBe('sp5-mirror-lite');
    const db = await openMirrorDb('lite', () => {});
    await db.save(LITE_SPACE_ID, 'items', new Map([['a', { text: '하나', updatedAt: new Timestamp(5, 0), deletedAt: null }]]), [], null);
    db.close();
    expect((await readLiteMirrorRows())?.map((r) => r.sid)).toEqual([LITE_SPACE_ID]);
  });

  it('없으면 null이고 사본 DB를 만들지 않는다', async () => {
    expect(await hasLiteMirror()).toBe(false);
    expect(await readLiteMirrorRows()).toBeNull();
    expect(await names()).not.toContain('sp5-mirror-lite');
  });

  it('SPL5 개인 공간 줄을 다 읽는다 (지운 표시 포함 - 거르기는 옮기는 쪽) · 시각은 표시 모양 그대로 · 사본은 그대로 남는다', async () => {
    const db = await openMirrorDb('lite', () => {});
    await db.save(LITE_SPACE_ID, 'items', new Map([
      ['e1', { kind: 'event', text: '회의', date: '2026-12-14', updatedAt: new Timestamp(10, 0), deletedAt: null }],
      ['e2', { kind: 'event', text: '지운 것', date: '2026-12-14', updatedAt: new Timestamp(11, 0), deletedAt: new Timestamp(11, 0) }],
    ]), [], null);
    await db.save(LITE_SPACE_ID, 'labels', new Map([['dflt_e1', { name: '업무', updatedAt: new Timestamp(1, 0), deletedAt: null }]]), [], null);
    await db.save('u_other', 'items', new Map([['x', { text: '다른 공간', updatedAt: new Timestamp(3, 0), deletedAt: null }]]), [], null);
    const rows = (await readLiteMirrorRows())!;
    expect(rows.map((r) => `${r.coll}/${r.id}`).sort()).toEqual(['items/e1', 'items/e2', 'labels/dflt_e1']);
    expect(rows.find((r) => r.id === 'e1')!.data.updatedAt).toEqual({ $ts: [10, 0] });
    // 읽은 뒤에도 SPL5는 그대로 연다
    const { docs } = await db.load(LITE_SPACE_ID, 'items');
    expect([...docs.keys()].sort()).toEqual(['e1', 'e2']);
    db.close();
  });
});
