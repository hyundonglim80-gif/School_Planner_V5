// 백업에 학생 사진도 함께 (P67-2 - PLAN 5장 'P67 정한 것') - 순수 셈. 받기·올리기는 data/backupPhotos, 압축은 data/backupZip.
//
// 학생 사진은 그 계정 구글 드라이브의 비공개 학급 폴더에 있고(파일 이름으로 학생과 짝 - studentPhotoNames) 문서에는 없다.
// '📷 학생 사진'을 켜면 압축 파일 안 photos/<학급 폴더 이름>/<파일 이름>(드라이브 이름 그대로) + backup.json `photos`(학급 문서 id → 학생마다 한 장).
// 되살리면 되살린 명렬표의 학생(sid로 짝 - 없으면 이름이 같은 한 명)마다, 지금 계정 학급 폴더에 사진이 없는 학생만 올린다(있는 사진은 덮지 않는다).
import { uniqueFileName } from './backupFiles';
import { classFolderName, extensionOf, findPhotoFor, normalizeName, photoClassKey, type ClassKey, type PhotoCandidate } from './studentPhotoNames';

type Doc = Record<string, unknown>;

/** 압축 파일에 담은 학생 사진 한 장 (backup.json `photos`의 학급마다) */
export interface BackupPhotoEntry {
  /** 학생 id (되살릴 때 짝) */
  sid: string;
  /** 받을 때의 번호·이름 (sid로 못 찾을 때 이름으로) */
  num: number;
  name: string;
  /** 압축 파일 안 자리 ('photos/2026-3-1/2026-3-1-05-홍길동.webp') */
  path: string;
  mime: string;
  size?: number;
}

/** 학급 문서 id → 그 학급 사진 */
export type BackupPhotos = Record<string, BackupPhotoEntry[]>;

/** 압축 파일 안 학생 사진 자리 머리 */
export const PHOTOS_DIR = 'photos/';

/** 사진 셈에 쓰는 학급 (학급 문서에서) */
export interface PhotoClass {
  id: string;
  key: ClassKey;
  students: Array<{ sid: string; num: number; name: string }>;
}

/** 학급 문서 → 사진 셈 모양 (지운 학급·모양이 틀리면 null - 이름이 빈 학생은 뺀다) */
export function photoClassOf(id: string, doc: Doc | undefined): PhotoClass | null {
  if (!doc || doc.deletedAt) return null;
  const year = Number(doc.year);
  const grade = Number(doc.grade);
  const num = Number(doc.num);
  if (!year || !grade || !num) return null;
  const students = (Array.isArray(doc.students) ? doc.students : []).flatMap((s: unknown) => {
    const st = (s ?? {}) as Doc;
    return typeof st.sid === 'string' && st.sid && typeof st.name === 'string' && st.name.trim() && typeof st.num === 'number'
      ? [{ sid: st.sid, num: st.num, name: st.name }]
      : [];
  });
  return { id, key: photoClassKey({ year, grade, num }), students };
}

/** 백업에 든 학급 (지운 것 뺌, id 차례) */
export function photoClassesOf(classes: Record<string, Doc> | undefined): PhotoClass[] {
  return Object.entries(classes ?? {})
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([id, doc]) => photoClassOf(id, doc) ?? []);
}

/** 사진 파일 확장자로 mime (모르면 빈 글) */
export const photoMimeOf = (fileName: string): string =>
  ({ webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' })[extensionOf(fileName)] ?? '';

/**
 * 학급 폴더의 사진을 명렬표 학생과 짝짓는다 (화면과 같은 규칙 findPhotoFor - 번호까지 맞는 것 먼저, 없으면 이름만).
 * 한 파일은 한 학생에게만 - 번호까지 맞는 짝을 먼저 다 정한 뒤 이름만 맞는 짝. 짝 없는 사진은 뺀다.
 */
export function matchStudentPhotos<F extends PhotoCandidate>(files: readonly F[], cls: PhotoClass): Array<{ student: PhotoClass['students'][number]; file: F }> {
  const used = new Set<string>();
  const out: Array<{ student: PhotoClass['students'][number]; file: F }> = [];
  const done = new Set<string>();
  for (const exactOnly of [true, false]) {
    for (const st of cls.students) {
      if (done.has(st.sid)) continue;
      const hit = findPhotoFor(files.filter((f) => !used.has(f.id)), cls.key, st.num, st.name);
      if (!hit || (exactOnly && !hit.exact)) continue;
      const file = files.find((f) => f.id === hit.id);
      if (!file) continue;
      used.add(file.id);
      done.add(st.sid);
      out.push({ student: st, file });
    }
  }
  return out.sort((a, b) => a.student.num - b.student.num);
}

/** 받을 사진 목록 (학급 하나): 짝지은 사진마다 드라이브 파일 id와 압축 파일 안 자리 */
export function planPhotoExport(cls: PhotoClass, files: readonly PhotoCandidate[]): Array<{ fileId: string; entry: BackupPhotoEntry }> {
  const used = new Set<string>();
  const dir = `${PHOTOS_DIR}${classFolderName(cls.key)}/`;
  return matchStudentPhotos(files, cls).map(({ student, file }) => ({
    fileId: file.id,
    entry: { sid: student.sid, num: student.num, name: student.name, path: dir + uniqueFileName(file.name, used), mime: photoMimeOf(file.name) },
  }));
}

/** backup.json의 `photos` 읽기 - 모양이 틀린 줄은 버린다(자리는 photos/ 아래만, '..' 없음, 학급 안 같은 학생은 한 번). 없으면 undefined(옛 파일·사진 없는 백업) */
export function readPhotoEntries(raw: unknown): BackupPhotos | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: BackupPhotos = {};
  for (const [classId, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!Array.isArray(list)) continue;
    const sids = new Set<string>();
    const entries: BackupPhotoEntry[] = [];
    for (const x of list) {
      if (!x || typeof x !== 'object') continue;
      const e = x as Doc;
      const { sid, num, name, path } = e;
      if (typeof sid !== 'string' || !sid || typeof num !== 'number' || !Number.isFinite(num) || typeof name !== 'string' || typeof path !== 'string') continue;
      if (!path.startsWith(PHOTOS_DIR) || path.length <= PHOTOS_DIR.length || path.split('/').some((p) => p === '..' || p === '.' || p === '')) continue;
      if (sids.has(sid)) continue;
      sids.add(sid);
      entries.push({ sid, num, name, path, mime: typeof e.mime === 'string' ? e.mime : '', ...(typeof e.size === 'number' && e.size > 0 ? { size: e.size } : {}) });
    }
    if (entries.length) out[classId] = entries;
  }
  return out;
}

/** 사진 수 */
export const countPhotos = (photos: BackupPhotos | undefined): number => Object.values(photos ?? {}).reduce((n, list) => n + list.length, 0);

// ── 되살리기 ──

/** 되살린 뒤의 학급 - 지금 있는 학급(지우지 않은)이면 그것(되살리기가 덮지 않는다), 없으면 백업의 학급(되살리기가 넣는다) */
export function restoredClassOf(id: string, fileDoc: Doc | undefined, currentDoc: Doc | undefined): PhotoClass | null {
  return currentDoc && !currentDoc.deletedAt ? photoClassOf(id, currentDoc) : photoClassOf(id, fileDoc);
}

export interface PhotoRestoreClass {
  classId: string;
  key: ClassKey;
  /** 올릴 사진 - 학생의 지금 번호·이름으로 파일 이름을 짓는다 */
  uploads: Array<{ entry: BackupPhotoEntry; num: number; name: string }>;
  /** 이미 사진이 있어 그대로 둔 학생 수 */
  had: number;
  /** 명렬표에 그 학생이 없어 뺀 사진 수 */
  gone: number;
}

/**
 * 되살릴 사진 셈 (학급 하나): 사진마다 되살린 명렬표의 학생을 찾고(sid - 없으면 이름이 같은 학생이 한 명일 때),
 * 지금 계정 학급 폴더(existing)에 그 학생 사진이 이미 있으면 뺀다(덮지 않는다 - 같은 파일로 다시 되살리면 남은 것만).
 */
export function planPhotoRestore(entries: readonly BackupPhotoEntry[], cls: PhotoClass, existing: readonly PhotoCandidate[]): PhotoRestoreClass {
  const out: PhotoRestoreClass = { classId: cls.id, key: cls.key, uploads: [], had: 0, gone: 0 };
  const taken = new Set<string>();
  for (const e of entries) {
    let st = cls.students.find((s) => s.sid === e.sid);
    if (!st) {
      const same = cls.students.filter((s) => normalizeName(s.name) === normalizeName(e.name));
      if (same.length === 1) st = same[0];
    }
    if (!st || taken.has(st.sid)) {
      out.gone++;
      continue;
    }
    taken.add(st.sid);
    if (findPhotoFor([...existing], cls.key, st.num, st.name)) out.had++;
    else out.uploads.push({ entry: e, num: st.num, name: st.name });
  }
  return out;
}
