// SP5 사용 권한 - 관리자 쓰기 (P65 - 환경설정 관리자 탭 Sp5AccessSection에서만 받는다: 트랜잭션이 첫 화면 JS에 들지 않게).
//   막는 것은 규칙 sp5DecideOk·sp5GrantOk - 관리자만, 상태·누가·언제만 바꾼다.
import { collection, onSnapshot, runTransaction, serverTimestamp, updateDoc } from 'firebase/firestore';
import { readSp5Access, sp5Key, type Sp5Access, type Sp5Status } from '../domain/sp5Access';
import { db } from './firebase';
import { accessRef, plain } from './sp5Access';

/** 권한 문서 모두 (관리자만 - 규칙이 막으면 onError) */
export function watchAllAccess(onList: (list: Sp5Access[]) => void, onError: (e: unknown) => void): () => void {
  return onSnapshot(
    collection(db, 'sp5Access'),
    (snap) => onList(snap.docs.map((d) => readSp5Access(d.id, plain(d.data()))).filter((a): a is Sp5Access => !!a)),
    onError,
  );
}

/** 승인·거절·빼기 (신청 글은 그대로) */
export async function decideSp5(email: string, status: Exclude<Sp5Status, 'requested'>, me: string): Promise<void> {
  const key = sp5Key(email);
  if (!key) throw new Error('메일 모양이 아니다');
  await updateDoc(accessRef(key), { status, decidedBy: sp5Key(me), decidedAt: serverTimestamp() });
}

/** 메일로 곧바로 주기 - 문서가 있으면(신청·거절·빠짐) 승인으로, 없으면 새로 */
export async function grantSp5(email: string, me: string): Promise<'made' | 'approved'> {
  const key = sp5Key(email);
  if (!key) throw new Error('메일 모양이 아니다');
  const by = sp5Key(me);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(accessRef(key));
    if (snap.exists()) {
      tx.update(accessRef(key), { status: 'approved', decidedBy: by, decidedAt: serverTimestamp() });
      return 'approved' as const;
    }
    tx.set(accessRef(key), { email: key, status: 'approved', via: 'admin', decidedBy: by, decidedAt: serverTimestamp() });
    return 'made' as const;
  });
}
