// 🧹 전체 초기화 - 서버 쪽 (P88-1 ■1 - PLAN 5장 'P88 정한 것' ⓑ). 계정은 그대로, 내 개인 공간 아래 자료만 처음처럼.
//   - 개인 공간 spaces/u_{uid} 아래 컬렉션(PERSONAL_WIPE_COLLS)의 문서를 모두 지운다 - 공간 문서는 남긴다(규칙 '개인 공간 문서는 지우지 않는다').
//   - 남는 것: 알림 기기 등록(pushTokens) · 공유 그룹 · 옛 대화 글(P96에 걷음) · SP5 승인 · 로그인 계정 · 구글 쪽 자료(드라이브·캘린더 - 앱이 지우지 않는다).
//   - 읽기를 아낀다: 먼저 기기 사본이 아는 id로 지우고(문서를 받지 않는다), 그다음 서버에 남은 것을 500개씩 물어 지운다(끝까지 비었나 확인).
//   - 끊겨도 다시 부르면 남은 것부터 - 표시(wipeId)는 다 지운 뒤에만 공간 문서에 적는다(다른 기기가 그것을 보고 비운다 - data/wipeMark).
// 셈(runServerWipe)과 서버와 이야기하는 부분(port)을 나눠 셈은 흉내 서버로 시험한다(data/wipe.test).
import { collection, doc, getCountFromServer, getDocsFromServer, limit, query, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import { baseDocs } from './mirror/store';
import { MIRRORED } from './mirror/sync';
import { ensurePersonalSpace, personalSpaceId } from './space';

/**
 * 개인 공간에서 지우는 컬렉션 - 기기 사본에 두는 것(MIRRORED) + 서버에만 있는 것. 설정은 맨 끝(지우는 동안 앱이 설정을 다시 적지 않게 - 지우기 바로 앞에서 설정 맞추기를 멈춘다).
 * 남기는 것: pushTokens(이 계정의 알림 기기 - 초기화해도 알림은 그대로 온다).
 */
export const PERSONAL_WIPE_COLLS: readonly string[] = [...MIRRORED, 'gcalQueue', 'claudeRequests', 'settings'];
/** 문서 아래에 또 컬렉션이 있는 것 - 그 문서를 지우기 전에 비운다(Firestore는 문서를 지워도 아래 컬렉션이 남는다) */
export const NESTED_COLLS: Readonly<Record<string, readonly string[]>> = { claudeRequests: ['turns'] };

/** 한 묶음 (Firestore 쓰기 묶음은 500개까지) */
export const WIPE_PAGE = 500;

/** 서버와 이야기하는 부분 - path = 공간 아래 컬렉션 자리('items', 'claudeRequests/{id}/turns') */
export interface WipePort {
  /** 문서 수 (진행 셈 - 세지 못하면 0) */
  count(path: string): Promise<number>;
  /** 서버에 남은 문서 id를 앞에서부터 n개 */
  firstIds(path: string, n: number): Promise<string[]>;
  /** 한 묶음 지우기 (없는 문서를 지워도 된다) */
  remove(path: string, ids: readonly string[]): Promise<void>;
  /** 기기 사본이 아는 id (서버에서 받지 않고 지운다 - 없으면 빈 목록) */
  knownIds?(path: string): readonly string[];
}

export interface WipeProgress {
  done: number;
  total: number;
}

/** 컬렉션 하나를 비운다 (아래 컬렉션 먼저). 지운 수는 묶음마다 onRemoved로 */
async function wipePath(port: WipePort, path: string, nested: readonly string[], onRemoved: (n: number) => void): Promise<void> {
  const removeChunk = async (ids: readonly string[]) => {
    for (const sub of nested) for (const id of ids) await wipePath(port, `${path}/${id}/${sub}`, [], () => {});
    await port.remove(path, ids);
    onRemoved(ids.length);
  };
  const known = port.knownIds?.(path) ?? [];
  for (let i = 0; i < known.length; i += WIPE_PAGE) await removeChunk(known.slice(i, i + WIPE_PAGE));
  let last = '';
  for (;;) {
    const ids = await port.firstIds(path, WIPE_PAGE);
    if (ids.length === 0) return;
    // 지웠는데도 같은 것이 다시 오면(지우기가 말없이 막힘) 끝없이 돌지 않게 멈춘다
    if (ids[0] === last) throw new Error(`${path}의 문서를 지우지 못했습니다`);
    last = ids[0];
    await removeChunk(ids);
  }
}

export interface WipeOptions {
  colls?: readonly string[];
  nested?: Readonly<Record<string, readonly string[]>>;
  /** 지운 수, 모두 - 모두는 처음에 센 서버 문서 수(사본에만 남은 옛 id까지 지우면 지운 수가 넘을 수 있어 맞춘다) */
  onProgress?: (p: WipeProgress) => void;
  /** 컬렉션 하나를 지우기 바로 앞에 (설정 앞에서 설정 맞추기를 멈춘다) */
  beforeColl?: (coll: string) => Promise<unknown>;
}

/** 개인 공간 아래를 모두 지운다. 실패하면 던진다 - 다시 부르면 남은 것부터 */
export async function runServerWipe(port: WipePort, opts: WipeOptions = {}): Promise<WipeProgress> {
  const { colls = PERSONAL_WIPE_COLLS, nested = NESTED_COLLS, onProgress, beforeColl } = opts;
  const counts = await Promise.all(colls.map((c) => port.count(c).catch(() => 0)));
  let total = counts.reduce((a, b) => a + b, 0);
  let done = 0;
  onProgress?.({ done, total });
  for (const coll of colls) {
    await beforeColl?.(coll);
    await wipePath(port, coll, nested[coll] ?? [], (n) => {
      done += n;
      total = Math.max(total, done);
      onProgress?.({ done, total });
    });
  }
  return { done, total };
}

/** 내 개인 공간의 Firestore (규칙: 내 개인 공간 아래는 읽고 지운다 - firestore.rules spaces/{sid}/{sub}/{document=**}) */
export function firestoreWipePort(uid: string): WipePort {
  const sid = personalSpaceId(uid);
  const col = (path: string) => collection(db, 'spaces', sid, ...(path.split('/') as [string]));
  return {
    async count(path) {
      return (await getCountFromServer(col(path))).data().count;
    },
    async firstIds(path, n) {
      return (await getDocsFromServer(query(col(path), limit(n)))).docs.map((d) => d.id);
    },
    async remove(path, ids) {
      const b = writeBatch(db);
      for (const id of ids) b.delete(doc(col(path), id));
      await b.commit();
    },
    // 맨 위 컬렉션만 - 사본에 두는 것(MIRRORED)이면 아는 id로 먼저 지운다
    knownIds(path) {
      return path.includes('/') ? [] : [...baseDocs(sid, path).keys()];
    },
  };
}

/**
 * 다 지웠다는 표시를 공간 문서에 (다른 기기가 보고 그 기기의 사본·쓰던 글·설정을 비운다 - data/wipeMark).
 * 규칙: 개인 공간 주인은 종류·주인·구성원 밖의 칸을 고친다. 공간 문서가 없으면(로그인 때 만들지 못함) 먼저 만든다.
 */
export async function markWiped(uid: string, wipeId: string): Promise<void> {
  await ensurePersonalSpace(uid);
  await updateDoc(doc(db, 'spaces', personalSpaceId(uid)), { wipeId, wipedAt: serverTimestamp(), updatedAt: serverTimestamp() });
}
