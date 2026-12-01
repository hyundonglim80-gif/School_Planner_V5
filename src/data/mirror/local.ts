// SPL5(라이트) 기기 사본 - 서버 대신 (P66-1, PLAN 5장 'P65·P66 정한 것' ②).
//
// 라이트에는 받을 서버가 없다. 기기 사본(IndexedDB)이 곧 본 저장소다:
//   - localServer: 맞추기(sync.ts)에 꽂는 '빈 서버' - 받을 것이 없으니 사본에서 꺼낸 것이 전부, 곧바로 '다 받음'·'받는 중' 끝.
//   - 쓰기는 sync.ts `commitLocal`이 화면 store에 곧바로 넣고 사본에 적는다.
//   - 같은 브라우저의 다른 창(↗ 새 창·팝업창·다른 탭)은 BroadcastChannel로 바뀐 문서를 받는다 - 서버가 없어 창끼리 직접 알린다.
import type { Timestamp } from 'firebase/firestore';
import { decodeDoc, decodeValue, encodeDoc, encodeValue } from './codec';
import type { MirrorDrop } from './db';
import type { MirrorServer } from './server';
import { collKey, useMirror } from './store';

type Plain = Record<string, unknown>;

/** 받을 것이 없는 서버 - 구독은 한 번 '받았다'(빈 소식)만 알려 받기 상태를 '받는 중'에서 꺼낸다 */
export const localServer: MirrorServer = {
  // eslint-disable-next-line require-yield
  async *pages() {},
  // eslint-disable-next-line require-yield
  async *pagesFromDate() {},
  listen(_sid, _coll, _since, onBatch) {
    const t = setTimeout(() => onBatch({ docs: new Map(), removed: [], fromCache: false, latest: null }), 0);
    return () => clearTimeout(t);
  },
  fetchOne: () => Promise.resolve(undefined),
  deletedCount: () => Promise.resolve(null),
  deletedIds: () => Promise.resolve(null),
  purgedIds: () => Promise.resolve(null),
};

// ── 창끼리 알리기 ──

/** 한 번 쓰기로 바뀐 것 (공간·컬렉션 하나) - 문서는 사본에 넣는 모양(시각 표시)으로 보낸다(구조 복제가 Timestamp 모양을 잃는다) */
export interface LocalChange {
  sid: string;
  coll: string;
  put: [string, Plain][];
  drop: { id: string; upTo: unknown }[];
}

const CHANNEL = 'sp5-lite';

export function encodeChange(sid: string, coll: string, put: ReadonlyMap<string, Plain>, drop: readonly MirrorDrop[]): LocalChange {
  return {
    sid,
    coll,
    put: [...put].map(([id, doc]) => [id, encodeDoc(doc)]),
    drop: drop.map((d) => ({ id: d.id, upTo: encodeValue(d.upTo) })),
  };
}

export function decodeChange(c: LocalChange): { sid: string; coll: string; put: Map<string, Plain>; drop: MirrorDrop[] } {
  return {
    sid: c.sid,
    coll: c.coll,
    put: new Map(c.put.map(([id, doc]) => [id, decodeDoc(doc)])),
    drop: c.drop.map((d) => ({ id: d.id, upTo: (decodeValue(d.upTo) ?? null) as Timestamp | null })),
  };
}

let channel: BroadcastChannel | null = null;

function openChannel(): BroadcastChannel | null {
  if (channel) return channel;
  if (typeof BroadcastChannel === 'undefined') return null;
  try {
    channel = new BroadcastChannel(CHANNEL);
  } catch {
    return null;
  }
  return channel;
}

/** 이 창에서 적은 것을 다른 창에 (받는 쪽이 사본에 다시 적지 않는다 - 적은 쪽이 이미 적었다) */
export function postLocalChanges(changes: readonly LocalChange[]): void {
  if (changes.length === 0) return;
  try {
    openChannel()?.postMessage(changes);
  } catch (e) {
    console.warn('[lite] 다른 창에 알리지 못했습니다.', e);
  }
}

/** 다른 창이 적은 것을 듣는다. 끊는 함수를 돌려준다 */
export function listenLocalChanges(onChanges: (changes: LocalChange[]) => void): () => void {
  const ch = openChannel();
  if (!ch) return () => {};
  const handler = (e: MessageEvent) => {
    if (Array.isArray(e.data)) onChanges(e.data as LocalChange[]);
  };
  ch.addEventListener('message', handler);
  return () => ch.removeEventListener('message', handler);
}

// ── 문서 하나 듣기 (설정 문서 - SP5는 onSnapshot) ──

/**
 * 사본(화면 store)의 문서 하나를 듣는다 - 라이트에서 설정·메모 틀·초기화 설정 문서를 onSnapshot 대신.
 * 사본에서 다 꺼낸 뒤(받기 상태가 '받는 중'을 지난 뒤) 처음 한 번, 그 뒤로는 문서가 바뀔 때마다. 없으면 null.
 * 값은 서버 문서처럼 자리(id) 칸 없이. 내가 방금 적은 것도 곧바로 온다(적는 자리에서 store가 바뀐다).
 */
export function watchLocalDoc(sid: string, coll: string, id: string, onData: (data: Plain | null) => void): () => void {
  const key = collKey(sid, coll);
  let sent = false;
  let last: Plain | null = null;
  const check = (state: ReturnType<typeof useMirror.getState>) => {
    const c = state.colls[key];
    if (!c || c.status === 'idle' || c.status === 'loading') return;
    const shown = c.docs[id] ?? null;
    if (sent && shown === last) return;
    sent = true;
    last = shown;
    if (!shown) return onData(null);
    const { id: _id, ...data } = shown;
    onData(data);
  };
  check(useMirror.getState());
  return useMirror.subscribe(check);
}
