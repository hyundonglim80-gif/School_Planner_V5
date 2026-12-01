// SPL5(라이트) 기기 사본 - 서버 대신 (P66-1). fake-indexeddb 위에서:
// commitLocal(쓰기 = 화면 store에 곧바로 + 사본에 다 적으면 풀림 · 없는 문서 고치기는 하나도 적지 않음 · 같은 문서 여러 번 · 영구 지우기 · 시계가 뒤로 가도) ·
// localServer(받을 것 없이 곧바로 '받음') · watchLocalDoc(설정 문서 듣기) · 창끼리 알리기 모양(시각을 잃지 않는다).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Timestamp } from 'firebase/firestore';
import { writeOp, type WriteOp } from '../repo/ops';
import type { DocPath } from '../types';
import { openMirrorDb } from './db';
import { decodeChange, encodeChange, localServer, watchLocalDoc } from './local';
import { useMirror, type Plain } from './store';
import { commitLocal, LITE_MIRRORED, startMirror, stopMirror } from './sync';

// 진짜 Firebase 앱을 띄우지 않는다(sync.test와 같은 까닭 - PLAN 5장 'P3-1 테스트와 Firebase')
vi.mock('../firebase', () => ({ auth: {}, db: {}, googleProvider: {} }));

let n = 0;
const freshUid = () => `lite-test-${++n}-${Date.now()}`;
const sidOf = (uid: string) => `u_${uid}`;
const docsOf = (uid: string, coll = 'items') => useMirror.getState().colls[`${sidOf(uid)}/${coll}`]?.docs ?? {};
const statusOf = (uid: string, coll = 'items') => useMirror.getState().colls[`${sidOf(uid)}/${coll}`]?.status;
const ctx = (uid: string) => ({ uid, now: Date.now() });
const itemAt = (uid: string, id: string): DocPath<'items'> => ({ sid: sidOf(uid), coll: 'items', id });
const item = (text: string) => ({ kind: 'event' as const, date: '2027-09-06', text, labelIds: [], order: 'a0' });

async function until(test: () => boolean, ms = 3000) {
  const end = Date.now() + ms;
  while (!test()) {
    if (Date.now() > end) throw new Error('기다리다 시간이 다 됐다');
    await new Promise((r) => setTimeout(r, 10));
  }
}

async function readCopy(uid: string, coll = 'items') {
  const db = await openMirrorDb(uid, () => {});
  try {
    return (await db.load(sidOf(uid), coll)).docs;
  } finally {
    db.close();
  }
}

/** 라이트처럼 시작 - 빈 서버, 사본은 fake-indexeddb */
async function startLite(uid: string) {
  startMirror(uid, { lite: true, spaces: [sidOf(uid)] });
  await until(() => statusOf(uid) === 'live' && statusOf(uid, 'settings') === 'live');
}

const write = (uid: string, ops: WriteOp[]) => commitLocal(ops, ctx(uid));

afterEach(() => {
  stopMirror();
  vi.useRealTimers();
});

describe('localServer', () => {
  it('받을 것이 없다 - 사본에서 꺼낸 것만으로 곧바로 받음(live), 설정 문서도 사본에', async () => {
    const uid = freshUid();
    await startLite(uid);
    expect(await localServer.fetchOne(sidOf(uid), 'items', 'x')).toBeUndefined();
    expect(LITE_MIRRORED).toContain('settings');
    expect(docsOf(uid)).toEqual({});
  });
});

describe('commitLocal', () => {
  it('화면 store에는 부른 자리에서 곧바로, 사본에는 다 적은 뒤 풀린다 - 다시 열면 사본에서', async () => {
    const uid = freshUid();
    await startLite(uid);
    const done = write(uid, [writeOp.create(itemAt(uid, 'a'), item('첫 일정'))]);
    // 기다리기 전에 이미 화면에
    expect(docsOf(uid).a?.text).toBe('첫 일정');
    expect(docsOf(uid).a?.updatedAt).toBeInstanceOf(Timestamp);
    expect(docsOf(uid).a?.deletedAt).toBeNull();
    await done;
    const copy = await readCopy(uid);
    expect(copy.get('a')?.text).toBe('첫 일정');
    // 껐다 켜면 사본에서 그대로
    stopMirror();
    expect(docsOf(uid)).toEqual({});
    await startLite(uid);
    await until(() => docsOf(uid).a?.text === '첫 일정');
  });

  it('없는 문서를 고치는 쓰기가 섞이면 하나도 적지 않고 던진다 (묶음은 다 되거나 하나도 안 되거나)', async () => {
    const uid = freshUid();
    await startLite(uid);
    await expect(
      write(uid, [writeOp.create(itemAt(uid, 'ok'), item('적힐 뻔')), writeOp.patch(itemAt(uid, 'none'), { text: '없는 문서' }, {})]),
    ).rejects.toMatchObject({ code: 'not-found' });
    expect(docsOf(uid).ok).toBeUndefined();
    expect((await readCopy(uid)).size).toBe(0);
  });

  it('한 묶음에서 같은 문서를 여러 번 고치면 앞 결과 위에 - 마지막 모양이 사본에', async () => {
    const uid = freshUid();
    await startLite(uid);
    const at = itemAt(uid, 'b');
    await write(uid, [writeOp.create(at, item('하나')), writeOp.patch(at, { text: '둘' }, {}), writeOp.patch(at, { order: 'b0' }, {})]);
    expect(docsOf(uid).b).toMatchObject({ text: '둘', order: 'b0' });
    expect((await readCopy(uid)).get('b')).toMatchObject({ text: '둘', order: 'b0' });
  });

  it('잇달아 부른 쓰기는 부른 차례대로 사본에 (기다리지 않고 불러도 뒤 것이 남는다)', async () => {
    const uid = freshUid();
    await startLite(uid);
    const at = itemAt(uid, 'c');
    const p1 = write(uid, [writeOp.create(at, item('처음'))]);
    const p2 = write(uid, [writeOp.patch(at, { text: '고침 1' }, {})]);
    const p3 = write(uid, [writeOp.patch(at, { text: '고침 2' }, {})]);
    await Promise.all([p1, p2, p3]);
    expect((await readCopy(uid)).get('c')?.text).toBe('고침 2');
  });

  it('지우기 = 지운 표시 · 되살리기 · 영구 지우기 = 화면과 사본에서 뺀다', async () => {
    const uid = freshUid();
    await startLite(uid);
    const at = itemAt(uid, 'd');
    await write(uid, [writeOp.create(at, item('지울 일정'))]);
    await write(uid, [writeOp.remove(at)]);
    expect(docsOf(uid).d?.deletedAt).toBeInstanceOf(Timestamp);
    await write(uid, [writeOp.restore(at)]);
    expect(docsOf(uid).d?.deletedAt).toBeNull();
    const before = { ...docsOf(uid).d } as Plain;
    await write(uid, [writeOp.purge(at, before as never)]);
    expect(docsOf(uid).d).toBeUndefined();
    expect((await readCopy(uid)).has('d')).toBe(false);
  });

  it('기기 시계가 뒤로 가도 쓴 것이 버려지지 않는다 (판은 늘 앞 판보다 늦게)', async () => {
    const uid = freshUid();
    await startLite(uid);
    const at = itemAt(uid, 'e');
    await write(uid, [writeOp.create(at, item('지금'))]);
    const first = docsOf(uid).e?.updatedAt as Timestamp;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(first.toMillis() - 3_600_000); // 한 시간 뒤로
    await write(uid, [writeOp.patch(at, { text: '시계를 돌린 뒤' }, {})]);
    expect(docsOf(uid).e?.text).toBe('시계를 돌린 뒤');
    const second = docsOf(uid).e.updatedAt as Timestamp;
    expect(second.toMillis()).toBeGreaterThan(first.toMillis());
    vi.useRealTimers();
    expect((await readCopy(uid)).get('e')?.text).toBe('시계를 돌린 뒤');
  });

  it('맞추기가 돌지 않으면(들어오기 전) 던진다', async () => {
    const uid = freshUid();
    await expect(write(uid, [writeOp.create(itemAt(uid, 'f'), item('x'))])).rejects.toMatchObject({ code: 'unavailable' });
  });
});

describe('watchLocalDoc', () => {
  it('사본에서 다 꺼낸 뒤 처음 한 번(없으면 null), 쓰면 곧바로 - 자리(id) 칸 없이', async () => {
    const uid = freshUid();
    const got: (Plain | null)[] = [];
    const stop = watchLocalDoc(sidOf(uid), 'settings', 'common', (d) => got.push(d));
    expect(got).toEqual([]); // 아직 사본을 열지 않았다
    await startLite(uid);
    expect(got).toEqual([null]);
    await write(uid, [writeOp.put({ sid: sidOf(uid), coll: 'settings', id: 'common' }, { teacherType: 'homeroom' } as never)]);
    expect(got).toHaveLength(2);
    expect(got[1]).toMatchObject({ teacherType: 'homeroom' });
    expect(got[1]).not.toHaveProperty('id');
    // 다른 컬렉션이 바뀌어도 다시 오지 않는다
    await write(uid, [writeOp.create(itemAt(uid, 'g'), item('일정'))]);
    expect(got).toHaveLength(2);
    stop();
  });
});

describe('창끼리 알리기 모양', () => {
  it('문서의 시각(Timestamp)·뺄 판을 잃지 않고 오간다 (구조 복제는 Timestamp 모양을 잃는다)', () => {
    const at = new Timestamp(1_800_000_000, 5);
    const c = encodeChange('u_x', 'items', new Map([['a', { text: '글', updatedAt: at, deep: { when: at } }]]), [{ id: 'b', upTo: at }]);
    const back = decodeChange(structuredClone(c));
    expect(back.put.get('a')?.updatedAt).toBeInstanceOf(Timestamp);
    const a = back.put.get('a') as Plain;
    expect((a.updatedAt as Timestamp).isEqual(at)).toBe(true);
    expect(((a.deep as Plain).when as Timestamp).isEqual(at)).toBe(true);
    expect(back.drop[0].upTo?.isEqual(at)).toBe(true);
  });
});
