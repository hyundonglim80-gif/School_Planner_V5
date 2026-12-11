// SP5 사용 권한 읽기·쓰기 (P65 - 모양·셈은 domain/sp5Access, 막는 것은 firestore.rules hasSp5).
//   들어올 때 한 번 checkSp5 → 로그인 상태(data/session)가 들이거나 막는다. 막힌 동안은 내 문서를 듣다가 승인되면 들인다.
//   권한 문서를 못 읽으면(permission-denied - 옛 규칙 = 규칙 배포 전, 또는 메일 확인 안 된 계정) 지금처럼 들인다: 막는 것은 규칙이라
//   화면이 열려도 서버 자료는 규칙이 지킨다. 그래서 이 화면을 규칙보다 먼저 내보내도 된다(PLAN 5장 'P65·P66 정한 것' ⑥).
//   관리자 쓰기(승인·거절·빼기·메일로 주기·목록 듣기)는 data/sp5Admin - 관리자 탭에서만 받는다(첫 화면 JS).
import { collection, doc, getDoc, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { useEffect } from 'react';
import { create } from 'zustand';
import { isSuperAdmin } from '../domain/admins';
import { readSp5Access, sp5Key, trimSp5Name, trimSp5Note, type Sp5Access } from '../domain/sp5Access';
import { loadAdmins } from './admins';
import { db } from './firebase';

export const accessRef = (key: string) => doc(db, 'sp5Access', key);

/** 서버 시각(Timestamp) → 밀리초 */
export const plain = (data: Record<string, unknown>): Record<string, unknown> => {
  const out: Record<string, unknown> = { ...data };
  for (const k of ['at', 'decidedAt']) {
    const v = data[k] as { toMillis?: () => number } | undefined;
    if (v && typeof v.toMillis === 'function') out[k] = v.toMillis();
  }
  return out;
};

const denied = (e: unknown) => (e as { code?: string })?.code === 'permission-denied';

export type Sp5Check = { kind: 'ok' } | { kind: 'blocked'; access: Sp5Access | null };

interface Who {
  uid: string;
  email: string;
  displayName: string;
}

/** 더한 관리자인가 - 목록은 관리자만 읽는다(막히면 아니다). 관리자는 권한 문서 없이도 SP5를 쓴다(규칙 isAdmin) */
async function listedAdmin(key: string): Promise<boolean> {
  try {
    return (await loadAdmins()).includes(key);
  } catch {
    return false;
  }
}

/** 기다리다 만다 - 쓰기는 서버가 받을 때까지 끝나지 않아(끊기면 영영) 들어오기를 붙잡지 않게 */
const within = <T,>(p: Promise<T>, ms: number): Promise<T | 'late'> =>
  Promise.race([p, new Promise<'late'>((r) => setTimeout(() => r('late'), ms))]);

/**
 * 들어올 때 한 번: SP5를 써도 되나.
 * 슈퍼 관리자는 곧바로 · 승인 문서면 됨 · 다른 상태면 막힘 · 문서가 없으면 기존 사용자로 올려 본다(규칙이 개인 공간이 있을 때만 받는다) →
 * 안 되면 더한 관리자인지 → 아니면 막힘(신청 전). 연결이 없으면 던진다 - 부르는 쪽이 이 기기 기억을 따른다.
 */
export async function checkSp5(who: Who): Promise<Sp5Check> {
  const key = sp5Key(who.email);
  if (!key || isSuperAdmin(key)) return { kind: 'ok' };
  let access: Sp5Access | null = null;
  try {
    const snap = await getDoc(accessRef(key));
    if (snap.exists()) access = readSp5Access(key, plain(snap.data()));
    else {
      const made = await within(
        setDoc(accessRef(key), { email: key, status: 'approved', via: 'existing', uid: who.uid, name: trimSp5Name(who.displayName), at: serverTimestamp() })
          .then(() => 'made' as const)
          .catch((e: unknown) => {
            if (denied(e)) return 'denied' as const;
            throw e;
          }),
        8000,
      );
      // 늦으면(서버 대답이 없다) 들인다 - 막는 것은 규칙
      if (made !== 'denied') return { kind: 'ok' };
    }
  } catch (e) {
    if (denied(e)) return { kind: 'ok' };
    throw e;
  }
  if (access?.status === 'approved') return { kind: 'ok' };
  if (await listedAdmin(key)) return { kind: 'ok' };
  return { kind: 'blocked', access };
}

/** 내 권한 문서를 듣는다 (막힌 동안 - 승인되면 들인다). 문서가 없으면 null */
export function watchMyAccess(email: string, onAccess: (a: Sp5Access | null) => void): () => void {
  const key = sp5Key(email);
  if (!key) return () => {};
  return onSnapshot(
    accessRef(key),
    (snap) => onAccess(snap.exists() ? readSp5Access(key, plain(snap.data())) : null),
    (e) => console.warn('[sp5] 내 권한 문서를 듣지 못했습니다', e),
  );
}

/** SP5 사용 신청 (처음 · 거절되거나 빠진 뒤 다시) */
export async function requestSp5(who: Who, note: string): Promise<void> {
  const key = sp5Key(who.email);
  if (!key) throw new Error('메일이 없는 계정');
  await setDoc(accessRef(key), {
    email: key,
    status: 'requested',
    via: 'request',
    uid: who.uid,
    name: trimSp5Name(who.displayName),
    note: trimSp5Note(note),
    at: serverTimestamp(),
  });
}

// ── 관리자에게 '기다리는 신청' 수 (환경설정 관리자 탭 이름·앱 안내) ─────────

export const useSp5Pending = create<{ count: number }>(() => ({ count: 0 }));

/** 관리자가 앱을 연 동안 기다리는 신청 수를 듣는다 - 늘면 onMore(늘어난 뒤 수) */
export function useSp5PendingWatch(admin: boolean, onMore: (count: number) => void) {
  useEffect(() => {
    if (!admin) {
      useSp5Pending.setState({ count: 0 });
      return;
    }
    let last = -1;
    const stop = onSnapshot(
      query(collection(db, 'sp5Access'), where('status', '==', 'requested')),
      (snap) => {
        const count = snap.size;
        useSp5Pending.setState({ count });
        if (last >= 0 ? count > last : count > 0) onMore(count);
        last = count;
      },
      // 규칙을 아직 내보내지 않았으면(옛 규칙) 막힌다 - 수는 0
      () => useSp5Pending.setState({ count: 0 }),
    );
    return stop;
    // onMore는 그릴 때마다 새 함수다 - 듣기를 다시 열지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admin]);
}
