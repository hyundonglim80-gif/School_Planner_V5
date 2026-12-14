// 이 기기 SPL5 자료를 SP5 개인 공간으로 (P89-2 - PLAN 5장 'P89 정한 것' ⓒ): 옮길 파일 없이 단추 하나로.
//   읽기 = 같은 기기 SPL5 사본(data/liteMirror - 읽기만, SPL5 자료는 그대로 남는다) · 넣기 = '백업 파일로 되살리기'와 같은 길
//   (domain/backup planRestore - 없는 것(지운 것 포함)만, SP5에 있는 것은 덮지 않는다 · 라벨은 늘, 설정은 없을 때만).
//   SP5에서만 부른다(첫 화면 안내 창 app/LiteMoveOffer · 백업 창 '이 기기의 SPL5 자료' - 둘 다 나눠 받는다).
import { BACKUP_COLLS, BACKUP_KINDS, BACKUP_VERSION, countBackup, describeCounts, keepInBackup, LITE_SPACE_ID, planRestore, type BackupColl, type BackupFile, type BackupKind } from '../../domain/backup';
import { readCurrentFor, writeRestore } from '../../data/backup';
import { readLiteMirrorRows, type LiteMirrorRow } from '../../data/liteMirrorRows';

const ALL_KINDS = new Set<BackupKind>(BACKUP_KINDS.map((k) => k.key));
const total = (c: Record<BackupKind, number>) => Object.values(c).reduce((a, b) => a + b, 0);
const isBackupColl = (coll: string): coll is BackupColl => (BACKUP_COLLS as readonly string[]).includes(coll);

/** 사본 줄들 → 백업 파일 (SPL5 개인 공간 · 지운 것과 담지 않는 설정은 뺀다 - keepInBackup). 사본 줄은 이미 백업과 같은 표시 모양(codec) */
export function liteBackupOf(rows: readonly LiteMirrorRow[], exportedAt = new Date().toISOString()): BackupFile {
  const colls: BackupFile['colls'] = {};
  for (const { sid, coll, id, data } of rows) {
    if (sid !== LITE_SPACE_ID || !isBackupColl(coll) || !data || typeof data !== 'object') continue;
    if (!keepInBackup(coll, id, data, ALL_KINDS, null)) continue;
    (colls[coll] ??= {})[id] = data;
  }
  return { version: BACKUP_VERSION, exportedAt, sid: LITE_SPACE_ID, spaceName: '개인', period: 'all', include: [...ALL_KINDS], colls };
}

/** 이 기기 SPL5 자료 - 일정·메모·수업·학급·조사표가 하나라도 있을 때만(라벨·설정만이면 null: 앱이 저절로 만든 것) */
export async function readLiteToMove(): Promise<{ file: BackupFile; text: string } | null> {
  const rows = await readLiteMirrorRows();
  if (!rows) return null;
  const file = liteBackupOf(rows);
  const counts = countBackup(file.colls);
  return total(counts) > 0 ? { file, text: describeCounts(counts) } : null;
}

/** 옮긴 결과 한 줄 ('일정 3 · 날짜 메모 2 (SP5에 이미 있는 1개는 그대로)') */
export function movedText(file: BackupFile, added: Record<BackupKind, number>): string {
  const kept = total(countBackup(file.colls)) - total(added);
  return `${describeCounts(added) || '새로 넣은 것 없음'}${kept > 0 ? ` (SP5에 이미 있는 ${kept}개는 그대로 두었습니다)` : ''}`;
}

/** 옮기기 - 넣은 결과 한 줄. 실패는 던진다(쓰기 실패는 저장 도우미가 이미 안내 - ShownError) */
export async function moveLiteToSp5(sid: string, file: BackupFile, onProgress?: (done: number, total: number) => void): Promise<string> {
  const current = await readCurrentFor(sid, file);
  const plan = planRestore(file, ALL_KINDS, current);
  await writeRestore(sid, plan, onProgress);
  return movedText(file, plan.added);
}
