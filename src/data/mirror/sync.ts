// 기기 사본 맞추기 (DESIGN 6-2). 로그인한 동안 공간·컬렉션마다 하나씩 돈다.
//
//   1. 사본(IndexedDB)에서 꺼내 화면 store에 넣는다 - 서버를 기다리지 않고 먼저 그린다.
//   2. 처음이면(이 기기에서 다 받은 적이 없으면) 쪽을 나눠 받는다: 항목은 이번 학년도 것 먼저, 그다음 updatedAt 차례로 모두.
//      끊기면 받은 데까지(after)부터 잇는다. 받는 동안 다른 기기가 고친 것은 updatedAt이 늦어 뒤 쪽에서 온다.
//   3. 그 뒤로는 컬렉션마다 구독 하나: updatedAt > 커서 - 1분 (겹쳐 받아도 id로 덮는다). 지운 표시도 그대로 받는다.
//   + 하루 한 번 서버의 지운 항목과 견줘 다른 기기에서 영구로 지운 것을 뺀다(영구 지우기는 구독에 보이지 않는다).
//     먼저 개수만 묻고 사본과 같으면 끝 - 휴지통 문서를 날마다 통째로 받지 않는다(P41-1).
//     앱이 꺼진 사이 지우고 영구로 지운 것은 지운 표시도 받지 못했다 - 공간의 기록을 읽어 사본에 남은 것을 서버에 물어 뺀다(P22-3).
//
// ⚠️ V4 09-22 교훈 - 사본이 고장 나도 서버 구독은 멈추지 않는다:
//   - 받은 것은 **먼저 메모리(store)에** 넣고 사본에는 뒤따라 적는다(기다리지 않는다). 사본 쓰기가 실패하면 그때부터 메모리로만.
//   - 사본을 열지 못하거나(없음·막힘·시간 넘음) 꺼내지 못해도 서버 받기는 그대로 - 커서가 없으니 처음부터 받는다.
//   - 열어 둔 동안 사본을 잃으면(브라우저가 지움·다른 탭이 지움) 이 탭은 메모리로만 이어 가고 다시 열지 않는다
//     (새로 열면 빈 DB에 커서만 앞서 적혀 다음에 앞부분을 영영 못 받는다). 다음에 앱을 열 때 다시 연다.
//   - 사본은 화면에 먼저 보이는 데만 쓴다. "있다/없다"를 판단해 쓰는 데 쓰지 않는다(쓰기는 문서 하나 - 읽고 고칠 일이 없다).
import { useEffect } from 'react';
import { Timestamp } from 'firebase/firestore';
import { addDays, todayStr } from '../../domain/dateUtils';
import { LITE } from '../lite';
import type { WriteContext, WriteOp } from '../repo/ops';
import { personalSpaceId } from '../space';
import { knownGroupsOf, useMySpaces } from '../spaceChoice';
import type { SpaceCollection } from '../types';
import { compareTime } from './codec';
import { deleteMirrorDb, emptyMeta, mergeMeta, openMirrorDb, type MirrorDb, type MirrorDrop, type MirrorMeta } from './db';
import { decodeChange, encodeChange, listenLocalChanges, localServer, postLocalChanges, type LocalChange } from './local';
import { firestoreServer, OfflineError, type MirrorServer, type ServerPage } from './server';
import {
  applyBase,
  applyWrite,
  baseDoc,
  baseDocs,
  collKey,
  dropBase,
  hasOverlay,
  isTracked,
  resetMirrorStore,
  setPersisted,
  setPurgeSink,
  setStatus,
  trackColl,
  useMirror,
  type Plain,
} from './store';

/** 사본에 두는 컬렉션 - 그 기능을 옮기는 세션이 더한다(수업 P6-1, 학급 P7-1 …). 개인·그룹 공간 같다 */
export const MIRRORED: readonly SpaceCollection[] = ['items', 'labels', 'series', 'timetables', 'lessonDays', 'progress', 'classes', 'attendance', 'notices', 'subjectAttendance', 'seating', 'classHub', 'evaluations', 'quiz'];
/** 그룹 공간이 받는 것 - 공간마다 있는 것만(DESIGN 4-1, 학급·출결·진도는 개인 공간에만) */
export const GROUP_MIRRORED: readonly SpaceCollection[] = ['items', 'labels', 'series', 'timetables', 'lessonDays', 'notices', 'evaluations'];
/** 라이트(SPL5)는 사본이 곧 본 저장소라 설정 문서도 사본에 둔다(SP5는 설정을 구독으로 따로 - data/settingsSync) */
export const LITE_MIRRORED: readonly SpaceCollection[] = [...MIRRORED, 'settings'];
const collsOf = (sid: string, lite: boolean) => (sid.startsWith('g_') ? GROUP_MIRRORED : lite ? LITE_MIRRORED : MIRRORED);
/** 지운 표시(deletedAt)가 있는 컬렉션 - 영구 지우기를 서버와 견준다 (lessonDays는 날짜 문서라 지우지 않는다) */
const WITH_TRASH = new Set<string>(['items', 'labels', 'series', 'timetables', 'progress', 'classes', 'seating', 'evaluations']);

/** 구독은 커서보다 이만큼 앞부터 (서버 시각이 앞뒤로 조금 어긋나도 놓치지 않게) */
export const OVERLAP_MS = 60_000;
export const PAGE_SIZE = 500;
export const PRIORITY_PAGE_SIZE = 300;
/**
 * 처음 받기에서 먼저 받는 항목 = 날짜가 오늘에서 이만큼 앞부터(이월 기간 최대 60일 + 2) - 오늘 화면(이월·이번 주·이번 달)이 첫 쪽에 든다.
 * 예전에는 학년도 첫날부터 날짜 차례로 받아 10월에는 오늘 항목이 일곱째 쪽에야 왔고(1만 항목 14초), 올해 항목을 모두 두 번 읽었다(P9-3).
 */
export const NEAR_DAYS = 62;
/** 서버의 지운 항목과 견주는 간격 */
export const PRUNE_EVERY_MS = 24 * 60 * 60 * 1000;
/** 받지 못하면 다시 해 보는 간격 (연결이 돌아오면 곧바로) */
const RETRY_MS = [2000, 5000, 15000, 30000, 60000];

const timeOf = (doc: Plain | undefined) => (doc?.updatedAt ?? null) as Timestamp | null;

function latest(docs: ReadonlyMap<string, Plain>): Timestamp | null {
  let max: Timestamp | null = null;
  for (const d of docs.values()) {
    const t = timeOf(d);
    if (t && compareTime(t, max) > 0) max = t;
  }
  return max;
}

export interface MirrorOptions {
  server?: MirrorServer;
  /** 받을 공간 (기본 = 개인 공간 하나 - 그룹은 P8-4) */
  spaces?: string[];
  /** 오늘 (처음 받기에서 이번 학년도 먼저) */
  today?: string;
  /** IndexedDB를 열지 않는다 (시험) */
  noDisk?: boolean;
  /** 처음 받기 한 쪽 크기 (시험) */
  pageSize?: number;
  /** 라이트(SPL5)처럼 - 빈 서버·설정 문서도 사본에·다른 창 듣기 (부품 시험만 - 앱은 라이트 빌드인가로 정한다) */
  lite?: boolean;
}

class Engine {
  stopped = false;
  db: MirrorDb | null = null;
  readonly dbReady: Promise<MirrorDb | null>;
  readonly runners: Runner[] = [];
  private readonly onOnline = () => this.runners.forEach((r) => r.wake());
  /** 라이트: 다른 창이 적은 것 듣기 끊기 */
  private readonly stopLocal: () => void;
  /** 라이트: 사본에 적기를 부른 차례대로 (commitLocal) */
  localChain: Promise<void> = Promise.resolve();

  readonly uid: string;
  readonly server: MirrorServer;
  readonly today: string;
  readonly pageSize: number;
  readonly lite: boolean;

  constructor(uid: string, opts: MirrorOptions) {
    const { today = todayStr(), spaces = [personalSpaceId(uid)], noDisk = false, pageSize = PAGE_SIZE } = opts;
    // 앱 파일에서는 상수(LITE)라 SP5에는 라이트 갈래가 빠진다 - opts.lite는 부품 시험(MODE test)만 듣는다
    const lite = LITE || (import.meta.env.MODE === 'test' && opts.lite === true);
    const server = opts.server ?? (lite ? localServer : firestoreServer);
    this.lite = lite;
    this.uid = uid;
    this.server = server;
    this.today = today;
    this.pageSize = pageSize;
    this.dbReady = noDisk
      ? Promise.resolve(null)
      : openMirrorDb(uid, (why) => this.lose(why)).then(
          (db) => {
            if (this.stopped) {
              db.close();
              return null;
            }
            this.db = db;
            setPersisted('disk');
            return db;
          },
          (e: unknown) => {
            console.warn('[mirror] 기기 사본을 열지 못해 메모리로만 받습니다.', e);
            setPersisted('memory');
            return null;
          },
        );
    if (noDisk) setPersisted('memory');
    setPurgeSink((key, drop) => {
      const cut = key.indexOf('/');
      this.persist(key.slice(0, cut), key.slice(cut + 1), new Map(), [drop], null);
    });
    if (typeof window !== 'undefined') window.addEventListener('online', this.onOnline);
    // 라이트: 다른 창(↗ 새 창·팝업창·다른 탭)이 적은 것 - 그 창이 사본에 이미 적었다, 화면 store에만
    this.stopLocal = lite ? listenLocalChanges((changes) => applyLocalChanges(changes)) : () => {};
    for (const sid of spaces) for (const coll of collsOf(sid, lite)) this.runners.push(new Runner(this, sid, coll));
    for (const r of this.runners) void r.start();
  }

  /** 받는 공간을 맞춘다 (그룹에 들거나 나가면 - 다시 시작하지 않고 더하고 뺀다, 화면이 비었다 차지 않게). 뺀 공간의 사본은 둔다 */
  setSpaces(spaces: readonly string[]) {
    if (this.stopped) return;
    const want = new Set(spaces);
    for (let i = this.runners.length - 1; i >= 0; i--) {
      if (want.has(this.runners[i].sid)) continue;
      this.runners[i].halt();
      this.runners.splice(i, 1);
    }
    const have = new Set(this.runners.map((r) => r.sid));
    for (const sid of spaces) {
      if (have.has(sid)) continue;
      for (const coll of collsOf(sid, this.lite)) {
        const r = new Runner(this, sid, coll);
        this.runners.push(r);
        void r.start();
      }
    }
  }

  /** 사본을 잃었다 - 이 탭은 메모리로만. 다시 열지 않는다(맨 위 ⚠️) */
  lose(why: unknown) {
    if (!this.db && useMirror.getState().persisted === 'memory') return;
    console.warn('[mirror] 기기 사본을 잃어 메모리로만 받습니다(서버 구독은 그대로).', why);
    const db = this.db;
    this.db = null;
    try {
      db?.close();
    } catch {
      /* 이미 닫힘 */
    }
    setPersisted('memory');
  }

  /** 사본에 뒤따라 적는다 (기다리지 않는다 - 실패하면 메모리로만) */
  persist(sid: string, coll: string, put: ReadonlyMap<string, Plain>, drop: MirrorDrop[], meta: Partial<MirrorMeta> | null) {
    const db = this.db;
    if (!db || this.stopped || (put.size === 0 && drop.length === 0 && !meta)) return;
    db.save(sid, coll, new Map(put), drop, meta).catch((e: unknown) => this.lose(e));
  }

  stop() {
    if (this.stopped) return;
    this.stopped = true;
    for (const r of this.runners) r.stop();
    setPurgeSink(null);
    this.stopLocal();
    if (typeof window !== 'undefined') window.removeEventListener('online', this.onOnline);
    this.db?.close();
    this.db = null;
  }
}

class Runner {
  meta: MirrorMeta = emptyMeta();
  private unlisten: (() => void) | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private attempt = 0;
  private busy = false;
  private pruned = false;

  private readonly engine: Engine;
  readonly sid: string;
  readonly coll: string;

  constructor(engine: Engine, sid: string, coll: string) {
    this.engine = engine;
    this.sid = sid;
    this.coll = coll;
  }

  /** 이 공간만 그만 받는다 (그룹에서 나갔다) */
  private halted = false;

  private get stopped() {
    return this.engine.stopped || this.halted;
  }

  halt() {
    this.halted = true;
    this.stop();
  }

  async start() {
    trackColl(this.sid, this.coll);
    setStatus(this.sid, this.coll, 'loading');
    const db = await this.engine.dbReady;
    if (this.stopped) return;
    if (db) {
      try {
        const { docs, meta } = await db.load(this.sid, this.coll);
        if (this.stopped) return;
        this.meta = meta;
        if (docs.size > 0) {
          applyBase(this.sid, this.coll, docs);
          setStatus(this.sid, this.coll, 'copy');
        }
      } catch (e) {
        // 꺼내지 못하는 사본은 다음에 새로 받게 지워 둔다(이 탭은 메모리로만, 처음부터 받는다)
        this.engine.lose(e);
        this.meta = emptyMeta();
        // 라이트는 사본이 본 저장소다 - 지우면 자료를 잃는다. 두고 메모리로만(다음에 열 때 다시 꺼내 본다)
        if (!this.engine.lite) void deleteMirrorDb(this.engine.uid).catch(() => {});
      }
    }
    await this.catchUp();
  }

  /** 끊겼던 받기를 곧바로 다시 (연결이 돌아왔을 때) */
  wake() {
    if (this.stopped || this.unlisten || this.busy) return;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    void this.catchUp();
  }

  private async catchUp() {
    if (this.stopped || this.busy) return;
    this.busy = true;
    try {
      if (!this.meta.complete) {
        // 처음: 오늘 가까운 항목 먼저(NEAR_DAYS) - 커서는 옮기지 않는다(updatedAt 차례가 아니다). 그다음 모두 받기가 나머지를
        if (this.coll === 'items' && !this.meta.after && !this.meta.cursor) {
          const first = addDays(this.engine.today, -NEAR_DAYS);
          for await (const page of this.engine.server.pagesFromDate(this.sid, this.coll, first, Math.min(PRIORITY_PAGE_SIZE, this.engine.pageSize))) {
            if (this.stopped) return;
            this.take(page.docs, null);
          }
        }
        for await (const page of this.engine.server.pages(this.sid, this.coll, this.meta.after?.at ?? null, this.engine.pageSize)) {
          if (this.stopped) return;
          this.takePage(page);
        }
        if (this.stopped) return;
        this.take(new Map(), { complete: true });
      }
      this.listen();
    } catch (e) {
      if (this.stopped) return;
      if (!(e instanceof OfflineError)) console.warn(`[mirror] ${this.coll} 받기 실패 - 다시 해 봅니다.`, e);
      setStatus(this.sid, this.coll, e instanceof OfflineError ? 'offline' : 'error');
      this.retry();
    } finally {
      this.busy = false;
    }
  }

  private retry() {
    if (this.stopped) return;
    const ms = RETRY_MS[Math.min(this.attempt, RETRY_MS.length - 1)];
    this.attempt++;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.catchUp();
    }, ms);
  }

  private takePage(page: ServerPage) {
    this.take(page.docs, page.last ? { after: page.last, cursor: latest(page.docs) } : null);
  }

  /** 받은 것: 먼저 화면(store), 사본에는 뒤따라 */
  private take(docs: ReadonlyMap<string, Plain>, meta: Partial<MirrorMeta> | null) {
    if (docs.size > 0) applyBase(this.sid, this.coll, docs);
    if (meta) this.meta = mergeMeta(this.meta, meta);
    this.engine.persist(this.sid, this.coll, docs, [], meta);
  }

  private listen() {
    if (this.stopped || this.unlisten) return;
    const since = this.meta.cursor ? Timestamp.fromMillis(this.meta.cursor.toMillis() - OVERLAP_MS) : null;
    this.unlisten = this.engine.server.listen(
      this.sid,
      this.coll,
      since,
      (batch) => {
        if (this.stopped) return;
        // 캐시에서 온 것은 문서만 믿고 커서는 옮기지 않는다. 서버가 확인한 소식이면 결과 전체에서 가장 늦은 판이 커서
        const moved = !batch.fromCache && batch.latest && compareTime(batch.latest, this.meta.cursor) > 0;
        this.take(batch.docs, moved ? { cursor: batch.latest } : null);
        for (const id of batch.removed) {
          // 내가 쓰는 중이면 서버 시각을 기다리느라 잠깐 빠진 것이다 - 덧칠이 보이고 있다
          if (!hasOverlay(this.sid, this.coll, id)) void this.confirmGone(id);
        }
        if (!batch.fromCache) {
          this.attempt = 0;
          setStatus(this.sid, this.coll, 'live');
          void this.maybePrune();
        }
      },
      (e) => {
        if (this.stopped) return;
        console.warn(`[mirror] ${this.coll} 구독이 끊겼습니다 - 다시 해 봅니다.`, e);
        this.unlisten = null;
        setStatus(this.sid, this.coll, 'error');
        this.retry();
      },
    );
  }

  /** 구독에서 빠진 문서가 정말 서버에서 없어졌나 (영구 지우기) - 서버에 물어 본다. 답을 받지 못했으면 false */
  private async confirmGone(id: string): Promise<boolean> {
    const upTo = timeOf(baseDoc(this.sid, this.coll, id));
    let got: Plain | null | undefined;
    try {
      got = await this.engine.server.fetchOne(this.sid, this.coll, id);
    } catch (e) {
      console.warn('[mirror] 빠진 문서를 확인하지 못했습니다.', e);
      return false;
    }
    if (this.stopped || got === undefined) return false;
    if (got === null) {
      const drop = [{ id, upTo }];
      dropBase(this.sid, this.coll, drop);
      this.engine.persist(this.sid, this.coll, new Map(), drop, null);
    } else {
      this.take(new Map([[id, got]]), null);
    }
    return true;
  }

  /**
   * 하루 한 번: 사본의 지운 항목 가운데 서버에 없는 것(다른 기기에서 영구로 지운 것)을 뺀다.
   * 지운 표시가 없는 항목은 기록으로 찾는다 - 앱이 꺼진 사이 지우고 영구로 지웠다. 방금 처음 받은 사본(prunedAt 0)에는 그런 것이 없다.
   */
  private async maybePrune() {
    if (this.pruned || !WITH_TRASH.has(this.coll) || Date.now() - this.meta.prunedAt < PRUNE_EVERY_MS) return;
    this.pruned = true;
    // 묻기 전의 판을 잡아 둔다 - 그 사이 바뀐 것(되살림·방금 지움)은 건드리지 않는다
    const candidates: MirrorDrop[] = [];
    for (const [id, doc] of baseDocs(this.sid, this.coll)) if (doc.deletedAt) candidates.push({ id, upTo: timeOf(doc) });
    const since = this.meta.prunedAt;
    const now = Date.now();
    // 개수 먼저(P41-1): 구독이 따라잡은 뒤라 서버의 지운 항목 수가 사본과 같으면 영구로 지운 것이 없다 - 휴지통 문서를 받지 않는다.
    // 다르면(다른 기기가 영구로 지웠다·막 지운 것이 아직 오는 중) 예전처럼 id를 모두 받아 견준다
    let onServer: Set<string> | null | 'same';
    let purged: Set<string> | null;
    try {
      const count = await this.engine.server.deletedCount(this.sid, this.coll);
      onServer = count === null ? null : count === candidates.length ? 'same' : await this.engine.server.deletedIds(this.sid, this.coll);
      purged = since ? await this.engine.server.purgedIds(this.sid, this.coll, since) : new Set();
    } catch (e) {
      console.warn('[mirror] 지운 항목을 견주지 못했습니다.', e);
      return;
    }
    if (this.stopped || !onServer || !purged) {
      this.pruned = false;
      return;
    }
    if (onServer !== 'same') {
      const drop = candidates.filter((c) => !onServer.has(c.id));
      dropBase(this.sid, this.coll, drop);
      this.engine.persist(this.sid, this.coll, new Map(), drop, null);
    }
    const left = [...purged].filter((id) => baseDoc(this.sid, this.coll, id));
    const answered = await Promise.all(left.map((id) => this.confirmGone(id)));
    // 답을 못 받은 것이 있으면 견준 때를 옮기지 않는다 - 다음에 그 기록을 다시 읽는다
    if (this.stopped || answered.includes(false)) return;
    this.meta = mergeMeta(this.meta, { prunedAt: now });
    this.engine.persist(this.sid, this.coll, new Map(), [], { prunedAt: now });
  }

  stop() {
    this.unlisten?.();
    this.unlisten = null;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
  }
}

let running: Engine | null = null;

/** 로그인한 동안 기기 사본을 맞춘다. 같은 사람으로 두 번 부르면 하나만 돈다 */
export function startMirror(uid: string, opts: MirrorOptions = {}): void {
  if (running && running.uid === uid && !running.stopped) return;
  stopMirror();
  running = new Engine(uid, opts);
}

/** 멈추고 화면 store를 비운다 (사본은 둔다) */
export function stopMirror(): void {
  running?.stop();
  running = null;
  resetMirrorStore();
}

/** 이 계정의 사본을 지운다 (로그아웃 - 공용 PC에 학생 자료를 남기지 않는다). 돌고 있으면 먼저 멈춘다 */
export async function wipeMirror(uid: string): Promise<void> {
  // 라이트는 사본이 본 저장소 - 로그아웃이 없고, 지우면 되돌릴 곳이 없다
  if (LITE) throw new Error('SPL5(라이트)는 기기 사본을 지우지 않습니다');
  if (running?.uid === uid) stopMirror();
  await deleteMirrorDb(uid);
}

/**
 * 🧹 전체 초기화(P88-1): 이 계정의 기기 사본을 지운다 - SPL5(라이트)도. 라이트에서 본 저장소를 지우는 길은 이것 하나다
 * (사용자가 '초기화'를 쳐서 고른 때만 - 창이 먼저 백업 파일 받기를 권한다. data/deviceWipe).
 */
export async function eraseMirrorForReset(uid: string): Promise<void> {
  if (running?.uid === uid) stopMirror();
  await deleteMirrorDb(uid);
}

/**
 * '이 기기 사본 다시 받기' (환경설정 '앱' 탭): 사본을 지우고 처음부터 받는다.
 * 다른 탭은 사본을 비켜 주고 메모리로만 이어 간다(새로고침하면 새 사본을 쓴다).
 */
export async function resetMirror(opts: MirrorOptions = {}): Promise<void> {
  // 라이트는 다시 받을 서버가 없다 - 지우면 자료를 잃는다
  if (LITE) throw new Error('SPL5(라이트)는 기기 사본을 다시 받지 않습니다');
  if (!running) return;
  const { uid } = running;
  // 받던 공간 그대로 - useMirrorSync는 그룹 목록이 바뀔 때만 맞추므로, 개인 공간만 다시 시작하면 그룹 화면이 새로고침할 때까지 빈다
  const spaces = [...new Set(running.runners.map((r) => r.sid))];
  stopMirror();
  try {
    await deleteMirrorDb(uid);
  } finally {
    startMirror(uid, { spaces, ...opts });
  }
}

// ─────────────── 라이트(SPL5) 쓰기 - 서버 대신 이 기기 사본에 ───────────────

const timeOfDoc = (doc: Plain | null | undefined) => (doc?.updatedAt ?? null) as Timestamp | null;

/** 판은 늘 앞의 판보다 늦게 - 기기 시계가 뒤로 가도(시간대·손으로 바꿈) 쓴 것이 '늦은 판이 이긴다'에 밀려 버려지지 않게 */
function stampAfter(doc: Plain, before: Plain | null): Plain {
  const prev = timeOfDoc(before);
  const t = timeOfDoc(doc);
  if (!prev || !t || compareTime(t, prev) > 0) return doc;
  return { ...doc, updatedAt: Timestamp.fromMillis(prev.toMillis() + 1) };
}

/** 다른 창이 적은 것을 화면 store에 (사본에는 그 창이 이미 적었다) */
function applyLocalChanges(changes: readonly LocalChange[]) {
  for (const c of changes) {
    const { sid, coll, put, drop } = decodeChange(c);
    if (!isTracked(sid, coll)) continue;
    if (put.size > 0) applyBase(sid, coll, put);
    if (drop.length > 0) dropBase(sid, coll, drop);
  }
}

/**
 * 라이트(SPL5) 쓰기 - 저장 도우미(data/repo writeOps)가 서버 대신 부른다.
 *   1. 결과를 모두 셈한다. 없는 문서를 고치는 쓰기(update)가 하나라도 있으면 아무것도 적지 않고 던진다(Firestore 묶음처럼 다 되거나 하나도 안 되거나).
 *   2. 화면 store에 곧바로 넣는다(SP5의 '내 쓰기는 화면에 먼저'와 같은 때 - 부른 그 자리에서).
 *   3. 사본(IndexedDB)에 부른 차례대로 적고, 다 적으면 풀린다. 다른 창에도 알린다.
 * 사본을 열지 못한 브라우저(사생활 보호 창 등)는 메모리에만 남는다 - 던져서 저장 실패 안내가 뜨게 한다.
 */
export function commitLocal(ops: readonly WriteOp[], ctx: WriteContext): Promise<void> {
  const engine = running;
  if (!engine || engine.stopped) return Promise.reject(Object.assign(new Error('기기 저장소가 열리지 않아 적을 수 없다'), { code: 'unavailable' }));
  // 1. 셈 (같은 문서를 여러 번 고치면 앞 결과 위에)
  const next = new Map<string, { sid: string; coll: string; docs: Map<string, Plain | null>; before: Map<string, Plain | null> }>();
  for (const op of ops) {
    const key = collKey(op.at.sid, op.at.coll);
    let group = next.get(key);
    if (!group) next.set(key, (group = { sid: op.at.sid, coll: op.at.coll, docs: new Map(), before: new Map() }));
    const before = group.docs.has(op.at.id) ? group.docs.get(op.at.id)! : (baseDoc(op.at.sid, op.at.coll, op.at.id) ?? null);
    if (!group.before.has(op.at.id)) group.before.set(op.at.id, before);
    const after = applyWrite(before, op, ctx);
    if (after === undefined) {
      return Promise.reject(Object.assign(new Error(`없는 문서를 고치려 했다: ${key}/${op.at.id}`), { code: 'not-found' }));
    }
    group.docs.set(op.at.id, after === null ? null : stampAfter(after, before));
  }
  // 2. 화면 store
  const writes: { sid: string; coll: string; put: Map<string, Plain>; drop: MirrorDrop[] }[] = [];
  for (const { sid, coll, docs, before } of next.values()) {
    const put = new Map<string, Plain>();
    const drop: MirrorDrop[] = [];
    for (const [id, doc] of docs) {
      if (doc) put.set(id, doc);
      else if (before.get(id)) drop.push({ id, upTo: null });
    }
    if (!isTracked(sid, coll)) trackColl(sid, coll);
    if (put.size > 0) applyBase(sid, coll, put);
    if (drop.length > 0) dropBase(sid, coll, drop);
    writes.push({ sid, coll, put, drop });
  }
  // 3. 사본 - 부른 차례대로 (IndexedDB 트랜잭션은 연 차례대로 돈다 - 앞 쓰기를 기다려 연다)
  const done = engine.localChain.then(async () => {
    const db = await engine.dbReady;
    if (!db || engine.db !== db) throw Object.assign(new Error('이 브라우저는 기기에 저장할 수 없어 창을 닫으면 사라집니다'), { code: 'unavailable' });
    try {
      await Promise.all(writes.map((w) => db.save(w.sid, w.coll, w.put, w.drop, null)));
    } catch (e) {
      engine.lose(e);
      throw e;
    }
    postLocalChanges(writes.map((w) => encodeChange(w.sid, w.coll, w.put, w.drop)));
  });
  engine.localChain = done.catch(() => {});
  return done;
}

/** 지금 도는 것 (시험·점검) */
export function mirrorEngine(): { uid: string; runners: readonly Runner[] } | null {
  return running;
}

export function useMirrorSync(uid: string | undefined) {
  useEffect(() => {
    if (!uid) return;
    // 지난번에 받은 그룹도 곧바로 (목록을 다시 받기 전에·오프라인에도 그룹 공간이 보이게 - P8-4)
    startMirror(uid, { spaces: [personalSpaceId(uid), ...knownGroupsOf(uid)] });
    return () => stopMirror();
  }, [uid]);
  // 그룹에 들거나 나가면 받는 공간을 맞춘다
  const groups = useMySpaces((s) => (s.loaded ? s.groups.map((g) => g.id).join(',') : null));
  useEffect(() => {
    if (!uid || groups === null || !running || running.uid !== uid) return;
    running.setSpaces([personalSpaceId(uid), ...(groups ? groups.split(',') : [])]);
  }, [uid, groups]);
}
