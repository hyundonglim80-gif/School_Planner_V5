// SPL5(라이트) 백업 읽기 (P66-3) - 서버 대신 기기 사본에서 꺼낸 화면 store의 판을, 다 꺼낸 뒤에
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Timestamp } from 'firebase/firestore';

vi.mock('./firebase', () => ({ db: {}, auth: {} }));
vi.mock('./lite', async (orig) => ({ ...(await orig<typeof import('./lite')>()), LITE: true }));

const { buildBackup, readCurrentFor, LITE_LOAD_WAIT_MS } = await import('./backup');
const { applyBase, resetMirrorStore, setStatus, trackColl } = await import('./mirror/store');

const SID = 'u_lite';
const t = (s: number) => new Timestamp(s, 0);
const memo = (text: string, extra: Record<string, unknown> = {}) => ({ kind: 'note', date: null, text, labelIds: [], order: 'a0', updatedAt: t(100), deletedAt: null, ...extra });

beforeEach(() => {
  resetMirrorStore();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('라이트 백업 - 기기 사본에서 읽는다', () => {
  it('꺼낸 문서를 모두 (지운 표시 문서도) 시각 표시 모양으로 담는다', async () => {
    trackColl(SID, 'items');
    applyBase(SID, 'items', new Map([
      ['a', memo('남길 메모')],
      ['b', memo('지운 메모', { deletedAt: t(200) })],
    ]));
    setStatus(SID, 'items', 'copy');
    for (const coll of ['labels', 'settings', 'series', 'timetables', 'lessonDays', 'progress', 'notices', 'classes', 'attendance', 'subjectAttendance', 'seating', 'classHub', 'quiz', 'evaluations']) {
      trackColl(SID, coll);
      setStatus(SID, coll, 'live');
    }
    const file = await buildBackup(SID, '개인 공간', ['memos'], null);
    expect(file.sid).toBe(SID);
    expect(Object.keys(file.colls.items ?? {})).toEqual(['a']);
    expect(file.colls.items?.a?.updatedAt).toEqual({ $ts: [100, 0] });
    const now = await readCurrentFor(SID, file);
    // 되살리기 견주기는 지운 것까지
    expect(Object.keys(now.items ?? {}).sort()).toEqual(['a', 'b']);
  });

  it('아직 꺼내는 중이면 다 꺼낼 때까지 기다린다', async () => {
    trackColl(SID, 'items');
    setStatus(SID, 'items', 'loading');
    let done = false;
    const read = readCurrentFor(SID, { colls: { items: {} } } as never).then((r) => {
      done = true;
      return r;
    });
    await Promise.resolve();
    expect(done).toBe(false);
    applyBase(SID, 'items', new Map([['a', memo('늦게 꺼낸 메모')]]));
    setStatus(SID, 'items', 'copy');
    expect(Object.keys((await read).items ?? {})).toEqual(['a']);
  });

  it('끝내 꺼내지 못하면 빈 백업을 만들지 않고 멈춘다', async () => {
    vi.useFakeTimers();
    trackColl(SID, 'items');
    setStatus(SID, 'items', 'loading');
    const read = readCurrentFor(SID, { colls: { items: {} } } as never);
    const caught = read.catch((e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(LITE_LOAD_WAIT_MS + 1);
    expect(await caught).toContain('다 꺼내지 못했습니다');
  });
});
