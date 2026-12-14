// 같은 기기 SPL5 사본 읽기 (P89-2): SPL5 개인 공간의 줄을 **읽기만** - 있나·이름은 data/liteMirror(첫 화면), 이것은 옮길 때만 나눠 받는다(features/backup/liteMove).
//   사본이 없으면 만들지 않는다: 먼저 hasLiteMirror로 보고, 그 사이 사라져 새로 만들어지게 되면 판 올리기를 끊어(abort) 만들지 않는다.
import { openDB } from 'idb';
import { LITE_UID } from './lite';
import { hasLiteMirror, LITE_MIRROR_DB } from './liteMirror';

/** 사본의 줄 하나 (data/mirror/db DocRow - data는 표시 모양 codec 그대로 = 백업 파일과 같은 모양) */
export interface LiteMirrorRow {
  sid: string;
  coll: string;
  id: string;
  data: Record<string, unknown>;
}

/** SPL5 개인 공간 (domain/backup LITE_SPACE_ID와 같다 - 시험이 본다) */
const LITE_SID = `u_${LITE_UID}`;

/** SPL5 개인 공간의 사본 줄 모두 (없거나 읽지 못하면 null) */
export async function readLiteMirrorRows(): Promise<LiteMirrorRow[] | null> {
  if (!(await hasLiteMirror())) return null;
  let db;
  try {
    // 판을 주지 않는다 = 있는 판 그대로 연다. 없어서 새로 만들게 되면(old 0) 끊는다 - 빈 DB가 남으면 SPL5가 저장소 없는 사본을 연다
    db = await openDB(LITE_MIRROR_DB, undefined, {
      upgrade(_db, old, _new, tx) {
        void tx.done.catch(() => {});
        if (old === 0) tx.abort();
      },
    });
  } catch {
    return null;
  }
  try {
    if (!db.objectStoreNames.contains('docs')) return null;
    const tx = db.transaction('docs', 'readonly');
    const [rows] = await Promise.all([tx.store.getAll(IDBKeyRange.bound([LITE_SID], [LITE_SID, []])), tx.done]);
    return rows as LiteMirrorRow[];
  } catch {
    return null;
  } finally {
    db.close();
  }
}
