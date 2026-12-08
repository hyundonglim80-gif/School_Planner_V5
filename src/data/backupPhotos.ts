// 백업에 학생 사진도 함께 - 받기·되살리기 (P67-2 - PLAN 5장 'P67 정한 것'). 셈은 domain/backupPhotos, 압축은 data/backupZip.
// 받기 = 학급마다 사진 폴더를 훑어(학급마다 고른 폴더 먼저 - scanClassPhotos) 명렬표 학생과 짝지은 사진만 받아 압축 파일에 담는다.
// 되살리기 = 자료를 넣은 뒤, 학급마다 지금 계정 학급 폴더를 훑어 사진이 없는 학생만 올린다(uploadStudentPhoto - 이름 짓기·폴더 만들기 그대로).
import { BACKUP_MAX_BYTES } from '../domain/backupFiles';
import { planPhotoExport, planPhotoRestore, type BackupPhotoEntry, type BackupPhotos, type PhotoClass } from '../domain/backupPhotos';
import { classFolderName } from '../domain/studentPhotoNames';
import { BackupTooBigError, downloadDriveFile, type TokenRun } from './backupFiles';
import type { BackupZipReader, BackupZipWriter } from './backupZip';
import { ensureClassFolderId, forgetFolderCache, scanClassPhotos, uploadStudentPhoto } from './google/studentPhotos';
import { GoogleAuthError } from './google/token';

/** 계정 설정 common.photoFolders 모양 (예전에 고른 위쪽 폴더 · 학급마다 고른 폴더 - '2026-3-1' → 폴더) */
export interface PhotoFolderIds {
  root: { id: string } | null;
  byClass: Record<string, { id: string }>;
}

/** 받을 사진 하나 */
export interface PlannedPhoto {
  classId: string;
  /** 학급 폴더 이름 ('2026-3-1' - 안내) */
  className: string;
  fileId: string;
  entry: BackupPhotoEntry;
}

/** 학생 이름이 든 짧은 이름 ('2026-3-1 5번 홍길동') */
const who = (cls: PhotoClass | string, num: number, name: string) => `${typeof cls === 'string' ? cls : classFolderName(cls.key)} ${num}번 ${name}`;
const isFull = (e: unknown) => e instanceof Error && /가득|storageQuotaExceeded/i.test(e.message);

/**
 * 받을 사진 찾기: 학급마다 그 학급 사진 폴더를 훑어 명렬표 학생과 짝지은 사진만 (짝 없는 사진은 뺀다).
 * 폴더를 읽지 못한 학급은 이름을 모은다. 로그인을 거절하면 남은 학급도 못 읽은 것으로 센다.
 */
export async function scanBackupPhotos(
  classes: readonly PhotoClass[],
  folders: PhotoFolderIds,
  run: TokenRun,
  onStep?: (msg: string) => void,
): Promise<{ planned: PlannedPhoto[]; failedClasses: string[] }> {
  const planned: PlannedPhoto[] = [];
  const failedClasses: string[] = [];
  let loginGone = false;
  for (const [i, c] of classes.entries()) {
    const name = classFolderName(c.key);
    onStep?.(`학생 사진 찾는 중… ${i + 1}/${classes.length} · ${name}`);
    if (loginGone) {
      failedClasses.push(name);
      continue;
    }
    try {
      const scan = await run((t) => scanClassPhotos(folders.root?.id ?? null, c.key, t, folders.byClass[name]?.id));
      for (const p of planPhotoExport(c, scan.files)) planned.push({ classId: c.id, className: name, ...p });
    } catch (e) {
      if (e instanceof GoogleAuthError) loginGone = true;
      console.warn('사진 폴더를 읽지 못한 학급:', name, e);
      failedClasses.push(name);
    }
  }
  return { planned, failedClasses };
}

export interface PhotosExportResult {
  /** 압축 파일에 담은 사진 (backup.json `photos`) */
  saved: BackupPhotos;
  count: number;
  /** 담지 못한 사진 ('2026-3-1 5번 홍길동') */
  failed: string[];
  bytes: number;
}

/**
 * 사진을 하나씩 받아 압축 파일에 담는다. before = 이미 담은 첨부 크기(4GB는 합으로 막는다). onStep = 진행 글('사진 3/25').
 * 받다 실패한 사진은 건너뛰고 이름을 모은다. 로그인을 거절하면 남은 것은 받지 않는다.
 */
export async function addBackupPhotos(
  zip: BackupZipWriter,
  planned: readonly PlannedPhoto[],
  run: TokenRun,
  before = 0,
  onStep?: (msg: string) => void,
): Promise<PhotosExportResult> {
  const out: PhotosExportResult = { saved: {}, count: 0, failed: [], bytes: 0 };
  let loginGone = false;
  for (const [i, p] of planned.entries()) {
    const label = who(p.className, p.entry.num, p.entry.name);
    onStep?.(`사진 ${i + 1}/${planned.length} 받는 중…`);
    if (loginGone) {
      out.failed.push(label);
      continue;
    }
    let blob: Blob;
    try {
      blob = await run((t) => downloadDriveFile(t, p.fileId));
    } catch (e) {
      if (e instanceof GoogleAuthError) loginGone = true;
      console.warn('백업에 담지 못한 사진:', label, e);
      out.failed.push(label);
      continue;
    }
    out.bytes += blob.size;
    if (before + out.bytes > BACKUP_MAX_BYTES) throw new BackupTooBigError();
    zip.add(p.entry.path, new Uint8Array(await blob.arrayBuffer()));
    (out.saved[p.classId] ??= []).push({ ...p.entry, mime: p.entry.mime || blob.type, size: blob.size });
    out.count++;
  }
  return out;
}

export interface PhotosRestoreResult {
  /** 올린 수 */
  uploaded: number;
  /** 이미 사진이 있어 그대로 둔 학생 수 */
  had: number;
  /** 명렬표에 그 학생이 없어 뺀 사진 수 */
  gone: number;
  /** 올리지 못한 사진 */
  failed: string[];
  /** 드라이브 저장 공간이 가득 차 멈췄다 */
  full: boolean;
}

/**
 * 되살릴 사진 올리기 (자료를 넣은 뒤): classes = 되살린 뒤의 학급(restoredClassOf). 학급마다 지금 계정 학급 폴더를 훑어
 * 사진이 없는 학생만 압축 파일에서 꺼내 올린다(학급마다 고른 폴더가 있으면 거기, 없으면 School_Planner/Students_Poto/학급).
 * 폴더를 읽지 못한 학급은 그 학급 사진을 실패로 · 저장 공간이 가득 차거나 로그인을 거절하면 거기서 멈춘다(남은 것은 같은 파일로 다시 되살리기).
 */
export async function uploadRestorePhotos(
  photos: BackupPhotos,
  classes: readonly PhotoClass[],
  zip: BackupZipReader,
  folders: PhotoFolderIds,
  run: TokenRun,
  onStep?: (msg: string) => void,
): Promise<PhotosRestoreResult> {
  const out: PhotosRestoreResult = { uploaded: 0, had: 0, gone: 0, failed: [], full: false };
  let stop = false;
  for (const c of classes) {
    const entries = photos[c.id] ?? [];
    if (entries.length === 0) continue;
    const name = classFolderName(c.key);
    if (stop) {
      out.failed.push(...entries.map((e) => who(c, e.num, e.name)));
      continue;
    }
    const picked = folders.byClass[name]?.id;
    onStep?.(`학생 사진 맞춰 보는 중… · ${name}`);
    let plan;
    try {
      const scan = await run((t) => scanClassPhotos(folders.root?.id ?? null, c.key, t, picked));
      plan = planPhotoRestore(entries, c, scan.files);
    } catch (e) {
      console.warn('사진 폴더를 읽지 못해 되살리지 못한 학급:', name, e);
      out.failed.push(...entries.map((x) => who(c, x.num, x.name)));
      if (e instanceof GoogleAuthError) stop = true;
      continue;
    }
    out.had += plan.had;
    out.gone += plan.gone;
    if (plan.uploads.length === 0) continue;
    let folderId = '';
    for (const [i, u] of plan.uploads.entries()) {
      const label = who(c, u.num, u.name);
      if (stop) {
        out.failed.push(label);
        continue;
      }
      onStep?.(`사진 ${i + 1}/${plan.uploads.length} 올리는 중… · ${name}`);
      const data = zip.get(u.entry.path);
      if (!data) {
        out.failed.push(label);
        continue;
      }
      try {
        const file = new File([data as BlobPart], u.entry.path.split('/').pop() || 'photo', { type: u.entry.mime || 'image/webp' });
        await run(async (t) => {
          folderId ||= await ensureClassFolderId(c.key, t, picked);
          return uploadStudentPhoto(c.key, { num: u.num, name: u.name }, file, picked, { token: t, folderId });
        });
        out.uploaded++;
      } catch (e) {
        out.failed.push(label);
        if (isFull(e)) out.full = true;
        if (isFull(e) || e instanceof GoogleAuthError) stop = true;
        else console.warn('되살리며 올리지 못한 사진:', label, e);
      }
    }
  }
  // 올린 사진이 명렬표에 곧바로 보이게 - 폴더 기억·훑어 둔 학급 폴더를 버린다
  if (out.uploaded) forgetFolderCache();
  return out;
}
