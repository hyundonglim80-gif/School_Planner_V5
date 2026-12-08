// 백업에 파일도 함께 - 받기·되살리기 (P67 - PLAN 5장 'P67 정한 것'). 셈은 domain/backupFiles, 압축은 data/backupZip.
// 받기 = 첨부를 하나씩 받아 바로 압축 파일에 담는다(실패한 파일은 건너뛰고 이름을 모은다 - 그 첨부는 되살려도 원래 주소).
// 되살리기 = 지금 계정 드라이브에서 원본이 보이나 묻고 → 안 보이는 것만 올리고 → 넣을 문서의 주소를 바꾸고, 있는 문서는 첨부 칸만 고친다.
import { changesForNewUrls } from '../domain/attachCollect';
import { type BackupFile, type BackupKind, type RestorePlan } from '../domain/backup';
import {
  BACKUP_MAX_BYTES,
  isUrlKey,
  patchDepthOf,
  planFileRestore,
  planWithMovedFiles,
  urlChangesOf,
  type BackupFileEntry,
  type FileRestoreDoc,
} from '../domain/backupFiles';
import type { BackupZipReader, BackupZipWriter } from './backupZip';
import { driveFetch, driveUrlToStore, uploadToDriveWith } from './google/drive';
import { forgetGoogleToken, getValidGoogleToken, GoogleApiError, GoogleAuthError } from './google/token';
import { batch, writeOp } from './repo';
import type { SpaceCollection } from './types';

type Doc = Record<string, unknown>;
type Colls = Partial<Record<string, Record<string, Doc>>>;

/** 토큰을 들고 여러 번 부르기 - 구글이 거절하면(needsLogin) 잊고 다시 받아(로그인을 묻고) 한 번 더. 첫 토큰은 누른 자리에서 받아 둔다 */
export type TokenRun = <T>(run: (token: string) => Promise<T>) => Promise<T>;

export function tokenRunner(first: string, reason?: string): TokenRun {
  let token = first;
  return async (run) => {
    try {
      return await run(token);
    } catch (e) {
      if (!(e instanceof GoogleApiError) || !e.needsLogin) throw e;
      forgetGoogleToken();
      token = await getValidGoogleToken(reason);
      return run(token);
    }
  };
}

// 드라이브 받기·보이나 묻기는 여기(백업 창에서만 나눠 받는 조각)에 둔다 - google/drive는 첫 화면 조각이라 거기 더하면 모두가 받는다

/** 드라이브 파일 원본 받기 (앱이 올린 파일이라 drive.file로 읽힌다, 남이 올린 파일은 거절될 수 있다) - 학생 사진도(data/backupPhotos) */
export async function downloadDriveFile(token: string, id: string): Promise<Blob> {
  const res = await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?alt=media`, token);
  return res.blob();
}

/** 그 파일이 지금 계정 드라이브에서 보이나 (휴지통에 든 것은 안 보임 - 같은 계정이면 또 올리지 않는다) */
async function driveFileVisible(token: string, id: string): Promise<boolean> {
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?fields=id,trashed`, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) throw new GoogleApiError(401, '구글 드라이브가 로그인을 받지 않았습니다 (401).');
  if (!res.ok) return false; // 404 - 다른 계정·지운 파일, 403 - 이 앱이 볼 수 없는 파일
  const data = (await res.json().catch(() => ({}))) as { trashed?: boolean };
  return !data.trashed;
}

/** 첨부 원본 하나 받기 - 드라이브 파일이면 토큰으로, 옛 저장소 주소면 그 주소로 */
async function fetchOriginal(e: BackupFileEntry, run: TokenRun): Promise<Blob> {
  if (!isUrlKey(e.key)) return run((t) => downloadDriveFile(t, e.key));
  const res = await fetch(e.key);
  if (!res.ok) throw new Error(`내려받기 실패 ${res.status}`);
  return res.blob();
}

export interface FilesExportResult {
  /** 압축 파일에 담은 첨부 (backup.json `files`) */
  saved: BackupFileEntry[];
  /** 담지 못한 첨부 이름 */
  failed: string[];
  bytes: number;
}

/** 압축 파일이 너무 커 멈췄다 */
export class BackupTooBigError extends Error {
  constructor() {
    super('압축 파일이 4GB를 넘습니다. 기간을 나눠 받아 주세요.');
    this.name = 'BackupTooBigError';
  }
}

/**
 * 첨부를 하나씩 받아 압축 파일에 담는다. onStep = 진행 글('첨부 3/10').
 * 로그인을 거절하면(다시 받기를 닫음) 남은 것은 받지 않고 실패로 센다. 4GB를 넘으면 BackupTooBigError.
 */
export async function addBackupFiles(zip: BackupZipWriter, entries: readonly BackupFileEntry[], run: TokenRun, onStep?: (msg: string) => void): Promise<FilesExportResult> {
  const out: FilesExportResult = { saved: [], failed: [], bytes: 0 };
  let loginGone = false;
  for (const [i, e] of entries.entries()) {
    onStep?.(`첨부 ${i + 1}/${entries.length} 받는 중… · ${e.name}`);
    if (loginGone) {
      out.failed.push(e.name);
      continue;
    }
    let blob: Blob;
    try {
      blob = await fetchOriginal(e, run);
    } catch (err) {
      if (err instanceof GoogleAuthError) loginGone = true;
      console.warn('백업에 담지 못한 첨부:', e.name, err);
      out.failed.push(e.name);
      continue;
    }
    out.bytes += blob.size;
    if (out.bytes > BACKUP_MAX_BYTES) throw new BackupTooBigError();
    zip.add(e.path, new Uint8Array(await blob.arrayBuffer()));
    out.saved.push({ ...e, mime: e.mime || blob.type, size: blob.size });
  }
  return out;
}

export interface FilesRestoreResult {
  /** 첨부 주소를 새 파일로 바꾼 되살리기 셈 (writeRestore에) */
  plan: RestorePlan;
  /** 지금 있는 문서 - 첨부 칸만 고칠 것 (writeFilePatches에) */
  keep: FileRestoreDoc[];
  moved: Map<string, { url: string; driveId: string }>;
  /** 올린 수 */
  uploaded: number;
  /** 원본이 보여 그대로 둔 수 (같은 계정) */
  visible: number;
  /** 올리지 못한 첨부 이름 */
  failed: string[];
  /** 드라이브 저장 공간이 가득 차 멈췄다 */
  full: boolean;
}

/**
 * 되살릴 첨부 올리기: 후보(넣을 문서·아직 옛 id인 있는 문서의 첨부)마다 지금 계정에서 원본이 보이나 묻고, 안 보이는 것만 압축 파일에서 꺼내 올린다.
 * 같은 파일은 한 번 · 올리다 실패한 첨부는 옛 주소 그대로 · 저장 공간이 가득 차면 거기서 멈춘다(남은 것은 같은 파일로 다시 되살리기).
 */
export async function uploadRestoreFiles(
  file: BackupFile,
  include: ReadonlySet<BackupKind>,
  plan: RestorePlan,
  current: Colls,
  zip: BackupZipReader,
  run: TokenRun,
  onStep?: (msg: string) => void,
): Promise<FilesRestoreResult> {
  const entries = file.files ?? [];
  const first = planFileRestore(file.colls, entries, include, plan, current, new Set());
  const ask = first.uploads.filter((e) => !isUrlKey(e.key));
  const visible = new Set<string>();
  for (const [i, e] of ask.entries()) {
    onStep?.(`첨부 원본 확인 ${i + 1}/${ask.length}…`);
    if (await run((t) => driveFileVisible(t, e.key))) visible.add(e.key);
  }
  const fp = visible.size ? planFileRestore(file.colls, entries, include, plan, current, visible) : first;
  const moved = new Map<string, { url: string; driveId: string }>();
  const failed: string[] = [];
  let full = false;
  for (const [i, e] of fp.uploads.entries()) {
    onStep?.(`첨부 ${i + 1}/${fp.uploads.length} 올리는 중… · ${e.name}`);
    const data = zip.get(e.path);
    if (!data) {
      failed.push(e.name);
      continue;
    }
    try {
      const blob = new Blob([data as BlobPart], { type: e.mime || 'application/octet-stream' });
      const drive = await run((t) => uploadToDriveWith(t, blob, e.name));
      moved.set(e.key, { url: driveUrlToStore(blob.type, drive), driveId: drive.id });
    } catch (err) {
      failed.push(e.name);
      if (err instanceof GoogleApiError && /가득/.test(err.message)) {
        full = true;
        failed.push(...fp.uploads.slice(i + 1).map((x) => x.name));
        break;
      }
      // 로그인을 거절했으면 남은 것도 못 올린다
      if (err instanceof GoogleAuthError) {
        failed.push(...fp.uploads.slice(i + 1).map((x) => x.name));
        break;
      }
      console.warn('되살리며 올리지 못한 첨부:', e.name, err);
    }
  }
  return { plan: planWithMovedFiles(plan, fp.docs, moved), keep: fp.docs.filter((d) => !d.put), moved, uploaded: moved.size, visible: visible.size, failed, full };
}

/** 지금 있는 문서의 첨부 칸만 새 파일로 (되살리기 쓰기와 같은 저장 도우미 - 400개씩). 고친 문서 수 */
export async function writeFilePatches(sid: string, docs: readonly FileRestoreDoc[], moved: FilesRestoreResult['moved'], current: Colls): Promise<number> {
  const ops = docs.flatMap((d) => {
    const before = current[d.coll]?.[d.id];
    const changes = urlChangesOf(d, moved);
    if (!before || changes.length === 0) return [];
    const patch = changesForNewUrls(before, changes, patchDepthOf(d.coll));
    return Object.keys(patch).length ? [writeOp.patch({ sid, coll: d.coll as SpaceCollection, id: d.id }, patch as never, before as never)] : [];
  });
  for (let i = 0; i < ops.length; i += 400) {
    await batch(ops.slice(i, i + 400), { fail: '드라이브에는 올렸지만 첨부 주소를 다 바꾸지 못했습니다. 같은 파일로 다시 되살려 주세요(남은 것만 합니다).' });
  }
  return ops.length;
}
