// 백업에 파일도 함께 (P67 - PLAN 5장 'P67 정한 것') - 순수 셈. 받기·올리기는 data/backupFiles, 압축은 data/backupZip.
//
// 첨부·그림(메모·일정 📎, 붙여 넣은 그림, ✏️ 손글씨, Keep 그림, 수업 칸 📎)은 그 계정 구글 드라이브에 있고 문서에는 주소(url·driveId)만 있다.
// '파일도 함께'를 켜면 백업이 압축 파일(.zip) 하나: backup.json(지금 백업 파일 + 파일 목록 `files`) · files/(첨부 원본, 원래 이름).
// 되살리면 지금 계정 드라이브에서 원본이 보이지 않는 첨부만 올리고 그 문서의 주소를 새 파일로 바꾼다(같은 계정이면 그대로 - 또 올리지 않는다).
import { isStorageUrl, nameFromUrl } from './attachCollect';
import { driveFileIdOf } from './attachments';
import { BACKUP_COLLS, kindOf, type BackupColl, type BackupKind, type RestorePlan } from './backup';

type Doc = Record<string, unknown>;
type Path = (string | number)[];

/** 압축 파일에 담은 첨부 하나 (backup.json `files`) */
export interface BackupFileEntry {
  /** 원래 드라이브 파일 id, 또는 옛 저장소(Firebase Storage) 주소 */
  key: string;
  /** 압축 파일 안 자리 ('files/이름') */
  path: string;
  name: string;
  mime: string;
  size?: number;
}

/** 압축 파일 안 첨부 자리 머리 */
export const FILES_DIR = 'files/';
/** 이만큼 넘으면 기간을 나눠 받기를 권한다 */
export const BACKUP_WARN_BYTES = 1024 ** 3;
/** 이만큼 넘는 압축 파일은 만들지 않는다 (브라우저 메모리 - 기간을 나눠 받기) */
export const BACKUP_MAX_BYTES = 4 * 1024 ** 3;

/** 문서 안에서 찾은 첨부 하나 (path = 그 첨부 객체의 자리) */
export interface FoundAttachment {
  path: Path;
  key: string;
  name: string;
  mime: string;
  size?: number;
}

/** 드라이브 파일 id가 아니라 옛 저장소 주소인 key인가 */
export const isUrlKey = (key: string) => /^https?:\/\//.test(key);

/**
 * 첨부 모양이면 그 파일의 key (아니면 null): url 글이 있고 - driveId가 있으면 그것,
 * 없으면 드라이브 주소(drive.google.com - uc?export=download&id= · thumbnail?id= · file/d/)의 id, 옛 저장소 주소면 그 주소.
 * 구글 문서(docs.google.com) 같은 다른 주소·연결한 것(link)은 앱이 올린 파일이 아니라 뺀다.
 */
export function attachmentKey(node: Doc): string | null {
  if (typeof node.url !== 'string') return null;
  // 연결한 것(드라이브에서 고른 원본·웹 주소 - 12-28)은 앱이 올린 파일이 아니다 - 자리(주소)만 백업 글에 남는다
  if (typeof node.link === 'string' && node.link) return null;
  if (typeof node.driveId === 'string' && node.driveId) return node.driveId;
  if (isStorageUrl(node.url)) return node.url;
  if (/^https:\/\/drive\.google\.com\//.test(node.url)) return driveFileIdOf(node.url);
  return null;
}

/** 문서 하나의 첨부를 모두 (어떤 모양이든 통째로 내려가며 - 메모·일정 attachments, 수업 칸 periods.N.attachments, 그 밖 어디든) */
export function findAttachments(data: unknown): FoundAttachment[] {
  const found: FoundAttachment[] = [];
  const walk = (node: unknown, path: Path) => {
    if (Array.isArray(node)) return node.forEach((v, i) => walk(v, [...path, i]));
    if (!node || typeof node !== 'object') return;
    const obj = node as Doc;
    const key = attachmentKey(obj);
    if (key) {
      const url = obj.url as string;
      const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name : nameFromUrl(url);
      const mime = typeof obj.type === 'string' && obj.type.includes('/') ? obj.type : '';
      found.push({ path, key, name, mime, ...(typeof obj.size === 'number' && obj.size > 0 ? { size: obj.size } : {}) });
      return;
    }
    for (const [k, v] of Object.entries(obj)) walk(v, [...path, k]);
  };
  walk(data, []);
  return found;
}

// ── 압축 파일 안 이름 ──

const BAD_CHARS = new Set('<>:"/\\|?*');
/** 못 쓰는 글자·제어 글자 → '_' */
const cleanChars = (s: string) => Array.from(s, (c) => (BAD_CHARS.has(c) || c.charCodeAt(0) < 32 ? '_' : c)).join('');
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i;
const MAX_NAME = 100;

/** 윈도우 탐색기에서 풀 수 있는 이름 (못 쓰는 글자는 '_', 끝 점·빈칸 뗌, 예약 이름 앞 '_', 너무 길면 확장자를 두고 줄임) */
export function safeFileName(name: string): string {
  let n = cleanChars(name.normalize('NFC')).trim().replace(/[. ]+$/, '');
  if (!n || /^\.+$/.test(n)) n = 'file';
  if (RESERVED.test(n)) n = `_${n}`;
  if (n.length > MAX_NAME) {
    const ext = n.match(/\.[^.]{1,10}$/)?.[0] ?? '';
    n = n.slice(0, MAX_NAME - ext.length) + ext;
  }
  return n;
}

/** 같은 이름이 있으면 '이름 (2).png' (윈도우는 대소문자를 가리지 않는다). used에 더한다 */
export function uniqueFileName(name: string, used: Set<string>): string {
  const safe = safeFileName(name);
  const ext = safe.match(/\.[^.]{1,10}$/)?.[0] ?? '';
  const stem = ext ? safe.slice(0, -ext.length) : safe;
  let out = safe;
  for (let i = 2; used.has(out.toLowerCase()); i++) out = `${stem} (${i})${ext}`;
  used.add(out.toLowerCase());
  return out;
}

/**
 * 백업에 담을 첨부 목록 (받기 전): 담은 문서의 첨부를 모두 - 지운 문서는 빼고, 같은 파일(key)은 한 번, 압축 파일 안 자리를 짓는다.
 * size는 문서에 적힌 것(모르면 없음 - 받으며 셈한다).
 */
export function collectBackupFiles(colls: Partial<Record<BackupColl, Record<string, Doc>>>): BackupFileEntry[] {
  const out: BackupFileEntry[] = [];
  const seen = new Set<string>();
  const used = new Set<string>();
  for (const coll of BACKUP_COLLS) {
    for (const doc of Object.values(colls[coll] ?? {})) {
      if (doc.deletedAt) continue;
      for (const a of findAttachments(doc)) {
        if (seen.has(a.key)) continue;
        seen.add(a.key);
        out.push({ key: a.key, path: FILES_DIR + uniqueFileName(a.name, used), name: a.name, mime: a.mime, ...(a.size ? { size: a.size } : {}) });
      }
    }
  }
  return out;
}

/** 받기 전 크기 셈: 문서에 적힌 크기 합과 모르는 수 */
export function knownSize(entries: ReadonlyArray<{ size?: number }>): { bytes: number; unknown: number } {
  let bytes = 0;
  let unknown = 0;
  for (const e of entries) {
    if (e.size) bytes += e.size;
    else unknown++;
  }
  return { bytes, unknown };
}

/** '약 12.3MB' · '약 1.2GB' (0이면 빈 글) */
export function sizeText(bytes: number): string {
  if (bytes <= 0) return '';
  if (bytes >= 1024 ** 3) return `약 ${(bytes / 1024 ** 3).toFixed(1)}GB`;
  return `약 ${Math.max(0.1, bytes / 1024 ** 2).toFixed(1)}MB`;
}

/** backup.json의 `files` 읽기 - 모양이 틀린 줄은 버린다(자리는 files/ 아래만, '..' 없음). 목록이 없으면 undefined(옛 파일·.json) */
export function readFileEntries(raw: unknown): BackupFileEntry[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: BackupFileEntry[] = [];
  const keys = new Set<string>();
  for (const x of raw) {
    if (!x || typeof x !== 'object') continue;
    const e = x as Record<string, unknown>;
    const { key, path, name } = e;
    if (typeof key !== 'string' || !key || typeof path !== 'string' || typeof name !== 'string') continue;
    if (!path.startsWith(FILES_DIR) || path.length <= FILES_DIR.length || path.split('/').some((p) => p === '..' || p === '.')) continue;
    if (keys.has(key)) continue;
    keys.add(key);
    out.push({ key, path, name, mime: typeof e.mime === 'string' ? e.mime : '', ...(typeof e.size === 'number' && e.size > 0 ? { size: e.size } : {}) });
  }
  return out;
}

// ── 되살리기 ──

/** 첨부를 고칠 문서 하나 */
export interface FileRestoreDoc {
  coll: BackupColl;
  id: string;
  /** true = 되살리기가 넣는 문서(넣기 전에 주소를 바꾼다) · false = 지금 있는 문서(첨부 칸만 고친다) */
  put: boolean;
  /** 고칠 첨부 (자리 = 첨부 객체 · 원래 파일 key) */
  atts: Array<{ path: Path; key: string }>;
}

export interface FileRestorePlan {
  /** 지금 계정 드라이브에 올릴 파일 (같은 파일은 한 번) */
  uploads: BackupFileEntry[];
  docs: FileRestoreDoc[];
}

/**
 * 되살릴 첨부 셈: 되살리기가 넣는 문서(plan.puts)의 첨부 + 지금 있는 문서(그대로 둔 것) 가운데 첨부가 아직 압축 파일의 옛 드라이브 id인 것
 * (끊겼거나 실패한 뒤 같은 파일로 다시 되살리면 남은 것만) → 압축 파일에 있고 지금 계정에서 보이지 않는(visible에 없는) 파일만 올린다.
 * 옛 저장소 주소 첨부는 넣는 문서에서만(있는 문서는 '첨부 모으기'가 옮긴다). visible을 비워 부르면 물어볼 후보가 나온다.
 */
export function planFileRestore(
  colls: Partial<Record<BackupColl, Record<string, Doc>>>,
  entries: readonly BackupFileEntry[],
  include: ReadonlySet<BackupKind>,
  plan: RestorePlan,
  current: Partial<Record<BackupColl, Record<string, Doc>>>,
  visible: ReadonlySet<string>,
): FileRestorePlan {
  const byKey = new Map(entries.map((e) => [e.key, e]));
  const need = new Set<string>();
  const docs: FileRestoreDoc[] = [];
  const add = (coll: BackupColl, id: string, put: boolean, data: Doc) => {
    const atts = findAttachments(data)
      .filter((a) => byKey.has(a.key) && !visible.has(a.key) && (put || !isUrlKey(a.key)))
      .map((a) => ({ path: a.path, key: a.key }));
    if (atts.length === 0) return;
    for (const a of atts) need.add(a.key);
    docs.push({ coll, id, put, atts });
  };
  const putting = new Set<string>();
  for (const p of plan.puts) {
    putting.add(`${p.coll}/${p.id}`);
    add(p.coll, p.id, true, p.data);
  }
  for (const coll of BACKUP_COLLS) {
    for (const [id, data] of Object.entries(colls[coll] ?? {})) {
      const kind = kindOf(coll, data);
      if ((kind && !include.has(kind)) || putting.has(`${coll}/${id}`)) continue;
      const cur = current[coll]?.[id];
      if (cur && !cur.deletedAt) add(coll, id, false, cur);
    }
  }
  return { uploads: entries.filter((e) => need.has(e.key)), docs };
}

/** 올린 파일 (원래 key → 새 주소·드라이브 id) */
export type MovedFiles = ReadonlyMap<string, { url: string; driveId: string }>;

/** 그 문서에서 바꿀 자리 (올리지 못한 첨부는 빼서 옛 주소 그대로) */
export function urlChangesOf(doc: FileRestoreDoc, moved: MovedFiles): Array<{ path: Path; url: string; driveId: string }> {
  return doc.atts.flatMap((a) => {
    const m = moved.get(a.key);
    return m ? [{ path: [...a.path, 'url'], ...m }] : [];
  });
}

/** 찾은 자리의 주소를 새 주소로 갈아 끼운 **문서 사본 통째로** - 원본은 건드리지 않는다. 'url' 칸이면 driveId도 단다(attachCollect changesForNewUrls와 같은 바꾸기) */
export function withNewUrls(data: Doc, changes: ReadonlyArray<{ path: Path; url: string; driveId: string }>): Doc {
  const clone = JSON.parse(JSON.stringify(data)) as Doc;
  for (const c of changes) {
    let node: Record<string | number, unknown> = clone;
    for (let i = 0; i < c.path.length - 1; i++) node = node?.[c.path[i]] as Record<string | number, unknown>;
    if (!node || typeof node !== 'object') continue;
    const last = c.path[c.path.length - 1];
    node[last] = c.url;
    if (last === 'url') node.driveId = c.driveId;
  }
  return clone;
}

/** 되살리기가 넣을 문서들의 첨부 주소를 새 파일로 바꾼 plan (원본은 그대로) */
export function planWithMovedFiles(plan: RestorePlan, docs: readonly FileRestoreDoc[], moved: MovedFiles): RestorePlan {
  const byDoc = new Map(docs.filter((d) => d.put).map((d) => [`${d.coll}/${d.id}`, d]));
  return {
    ...plan,
    puts: plan.puts.map((p) => {
      const d = byDoc.get(`${p.coll}/${p.id}`);
      const changes = d ? urlChangesOf(d, moved) : [];
      return changes.length ? { ...p, data: withNewUrls(p.data, changes) } : p;
    }),
  };
}

/** 지금 있는 문서의 첨부 칸만 고칠 때 바꾼 칸의 깊이 - 수업 칸은 그 교시만('periods.3') */
export const patchDepthOf = (coll: BackupColl) => (coll === 'lessonDays' ? 2 : 1);
