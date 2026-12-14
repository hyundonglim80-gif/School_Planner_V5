import { describe, expect, it, vi } from 'vitest';

// 진짜 Firebase가 뜨지 않게 (CLAUDE.md 2장 - 셈만 흉내 서버로 본다)
vi.mock('./firebase', () => ({ db: {} }));

import { MIRRORED } from './mirror/sync';
import { NESTED_COLLS, PERSONAL_WIPE_COLLS, runServerWipe, WIPE_PAGE, type WipePort } from './wipe';

/** 흉내 서버: 자리('items', 'claudeRequests/a/turns') → 문서 id들 */
function fakeServer(start: Record<string, string[]>, opts: { known?: Record<string, string[]>; failOnce?: string; stuck?: string } = {}) {
  const data = new Map<string, Set<string>>(Object.entries(start).map(([k, v]) => [k, new Set(v)]));
  const removed: string[] = [];
  const reads: string[] = [];
  let failed = false;
  const port: WipePort = {
    count: async (path) => data.get(path)?.size ?? 0,
    firstIds: async (path, n) => {
      reads.push(path);
      return [...(data.get(path) ?? [])].sort().slice(0, n);
    },
    remove: async (path, ids) => {
      if (opts.failOnce === path && !failed) {
        failed = true;
        throw new Error('끊김');
      }
      if (opts.stuck === path) return;
      for (const id of ids) {
        data.get(path)?.delete(id);
        removed.push(`${path}/${id}`);
      }
    },
    knownIds: (path) => opts.known?.[path] ?? [],
  };
  const left = () => [...data.entries()].filter(([, v]) => v.size > 0).map(([k]) => k);
  return { port, data, removed, reads, left };
}

const ids = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${String(i).padStart(4, '0')}`);

describe('전체 초기화 - 지우는 컬렉션', () => {
  it('사본에 두는 것 모두 + 서버에만 있는 것, 설정은 맨 끝, 알림 기기는 남긴다', () => {
    for (const c of MIRRORED) expect(PERSONAL_WIPE_COLLS).toContain(c);
    expect(PERSONAL_WIPE_COLLS).toContain('gcalQueue');
    expect(PERSONAL_WIPE_COLLS).toContain('claudeRequests');
    expect(PERSONAL_WIPE_COLLS.at(-1)).toBe('settings');
    expect(PERSONAL_WIPE_COLLS).not.toContain('pushTokens');
    expect(NESTED_COLLS.claudeRequests).toEqual(['turns']);
  });
});

describe('runServerWipe', () => {
  it('모두 지우고 진행을 알린다 (500개씩)', async () => {
    const s = fakeServer({ items: ids('i', 1203), labels: ids('l', 7), settings: ['common', 'pc'] });
    const seen: { done: number; total: number }[] = [];
    const r = await runServerWipe(s.port, { colls: ['items', 'labels', 'settings'], onProgress: (p) => seen.push(p) });
    expect(s.left()).toEqual([]);
    expect(r).toEqual({ done: 1212, total: 1212 });
    expect(seen[0]).toEqual({ done: 0, total: 1212 });
    expect(seen.at(-1)).toEqual({ done: 1212, total: 1212 });
    // 묶음은 500개까지
    expect(seen.slice(1).every((p, i) => p.done - (i === 0 ? 0 : seen[i].done) <= WIPE_PAGE)).toBe(true);
  });

  it('남길 컬렉션은 건드리지 않는다', async () => {
    const s = fakeServer({ items: ['a'], pushTokens: ['t1'] });
    await runServerWipe(s.port, { colls: ['items'] });
    expect([...s.data.get('pushTokens')!]).toEqual(['t1']);
  });

  it('사본이 아는 id는 서버에서 받지 않고 먼저 지운다 - 사본에 없던 것은 서버에 물어 마저', async () => {
    const s = fakeServer({ items: ['a', 'b', 'c'] }, { known: { items: ['a', 'b', 'gone'] } });
    const r = await runServerWipe(s.port, { colls: ['items'] });
    expect(s.left()).toEqual([]);
    // 사본에만 남은 옛 id까지 지워 지운 수가 센 수를 넘으면 모두를 맞춘다
    expect(r.done).toBeGreaterThanOrEqual(r.total);
    expect(s.removed.slice(0, 3)).toEqual(['items/a', 'items/b', 'items/gone']);
  });

  it('문서 아래 컬렉션(Claude 요청의 턴)을 먼저 비운다', async () => {
    const s = fakeServer({ claudeRequests: ['r1', 'r2'], 'claudeRequests/r1/turns': ['1', '2'], 'claudeRequests/r2/turns': ['1'] });
    await runServerWipe(s.port, { colls: ['claudeRequests'] });
    expect(s.left()).toEqual([]);
    expect(s.removed.indexOf('claudeRequests/r1/turns/1')).toBeLessThan(s.removed.indexOf('claudeRequests/r1'));
  });

  it('끊기면 던지고, 다시 부르면 남은 것부터', async () => {
    const s = fakeServer({ items: ids('i', 600), labels: ['x'] }, { failOnce: 'labels' });
    await expect(runServerWipe(s.port, { colls: ['items', 'labels'] })).rejects.toThrow('끊김');
    expect(s.data.get('items')!.size).toBe(0);
    expect(s.left()).toEqual(['labels']);
    const r = await runServerWipe(s.port, { colls: ['items', 'labels'] });
    expect(r).toEqual({ done: 1, total: 1 });
    expect(s.left()).toEqual([]);
  });

  it('지우기가 말없이 막히면 끝없이 돌지 않고 멈춘다', async () => {
    const s = fakeServer({ items: ['a'] }, { stuck: 'items' });
    await expect(runServerWipe(s.port, { colls: ['items'] })).rejects.toThrow('지우지 못했습니다');
  });

  it('컬렉션마다 지우기 바로 앞에 부른다 (설정 앞에서 설정 맞추기 멈춤)', async () => {
    const s = fakeServer({ items: ['a'], settings: ['common'] });
    const order: string[] = [];
    const port: WipePort = { ...s.port, remove: async (p, i) => (order.push(`지움 ${p}`), s.port.remove(p, i)) };
    await runServerWipe(port, { colls: ['items', 'settings'], beforeColl: async (c) => order.push(`앞 ${c}`) });
    expect(order).toEqual(['앞 items', '지움 items', '앞 settings', '지움 settings']);
  });
});
