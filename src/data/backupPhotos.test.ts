// 압축 백업 학생 사진 받기·되살리기 (P67-2) - 흉내 드라이브(fetch - 폴더·파일 나무)로: 학급 폴더를 훑어 짝지은 사진만 담는지,
// 되살리면 지금 계정 학급 폴더에 사진이 없는 학생만 지금 번호·이름으로 올리는지, 다시 되살리면 0인지.
import { unzipSync } from 'fflate';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BACKUP_MAX_BYTES } from '../domain/backupFiles';
import { photoClassOf, type BackupPhotos, type PhotoClass } from '../domain/backupPhotos';

vi.mock('./firebase', () => ({ auth: {}, db: {}, GOOGLE_SCOPES: [] }));
vi.mock('./google/token', async (orig) => ({ ...(await orig<typeof import('./google/token')>()), getValidGoogleToken: vi.fn(async () => 'tok2'), forgetGoogleToken: vi.fn() }));
vi.mock('./repo', () => ({ batch: vi.fn(async () => {}), writeOp: {} }));

import { BackupTooBigError, tokenRunner } from './backupFiles';
import { addBackupPhotos, scanBackupPhotos, uploadRestorePhotos } from './backupPhotos';
import { openBackupZip, startBackupZip } from './backupZip';
import { forgetDriveFolder } from './google/drive';
import { folderCacheGen, forgetFolderCache } from './google/studentPhotos';

const FOLDER = 'application/vnd.google-apps.folder';
const bytes = (s: string) => new TextEncoder().encode(s);
type Node = { name: string; parent: string; folder: boolean; body?: string };

/** 흉내 드라이브 - 폴더·파일 나무(id → 이름·부모). APP = School_Planner. denied = 읽으면 403인 폴더 · broken = 받으면 404인 파일 */
function fakeDrive(seed: Record<string, Node> = {}) {
  const d = {
    nodes: new Map<string, Node>([['APP', { name: 'School_Planner', parent: 'root', folder: true }], ...Object.entries(seed)]),
    uploads: [] as Array<{ name: string; parent: string; body: string }>,
    denied: new Set<string>(),
    broken: new Set<string>(),
    quotaAt: -1,
  };
  let n = 0;
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(String(input));
    const method = init?.method ?? 'GET';
    let m = u.pathname.match(/^\/drive\/v3\/files\/([^/]+)$/);
    if (m && u.searchParams.get('alt') === 'media') {
      const f = d.nodes.get(m[1]);
      return f && !f.folder && !d.broken.has(m[1]) ? new Response(bytes(f.body ?? '')) : new Response('{}', { status: 404 });
    }
    if (u.pathname === '/drive/v3/files' && method === 'GET') {
      const q = u.searchParams.get('q') ?? '';
      if (q.startsWith('mimeType=')) return Response.json({ files: [{ id: 'APP' }] }); // School_Planner 찾기
      const parent = q.match(/^'([^']+)' in parents/)?.[1] ?? '';
      if (d.denied.has(parent)) return new Response('{}', { status: 403 });
      const names = [...q.matchAll(/name='((?:[^'\\]|\\.)*)'/g)].map((x) => x[1].replace(/\\(.)/g, '$1'));
      const folderOnly = q.includes(`mimeType='${FOLDER}'`);
      const files = [...d.nodes]
        .filter(([, v]) => v.parent === parent && (!folderOnly || v.folder) && (names.length === 0 || names.includes(v.name)))
        .map(([id, v]) => ({ id, name: v.name, mimeType: v.folder ? FOLDER : 'image/webp', modifiedTime: '2027-03-02T00:00:00Z' }));
      return Response.json({ files });
    }
    if (u.pathname === '/drive/v3/files' && method === 'POST') {
      const meta = JSON.parse(String(init?.body)) as { name: string; parents: string[] };
      const id = `DIR${n++}`;
      d.nodes.set(id, { name: meta.name, parent: meta.parents[0], folder: true });
      return Response.json({ id });
    }
    if (u.pathname === '/upload/drive/v3/files' && method === 'POST') {
      if (d.uploads.length === d.quotaAt) return new Response('{"error":{"errors":[{"reason":"storageQuotaExceeded"}]}}', { status: 403 });
      const form = init?.body as FormData;
      const meta = JSON.parse(await (form.get('metadata') as Blob).text()) as { name: string; parents: string[] };
      const body = await (form.get('file') as Blob).text();
      const id = `NEW${n++}`;
      d.nodes.set(id, { name: meta.name, parent: meta.parents[0], folder: false, body });
      d.uploads.push({ name: meta.name, parent: meta.parents[0], body });
      return Response.json({ id, name: meta.name, modifiedTime: 'x' });
    }
    return new Response('?', { status: 500 });
  }) as typeof fetch;
  return d;
}

/** 옛 계정 - Students_Poto/2027-3-1에 사진 셋(둘은 짝, 하나는 짝 없음) · 2027-3-2는 고른 폴더(PICK)에 사진 하나 */
const oldAccount = () =>
  fakeDrive({
    SP: { name: 'Students_Poto', parent: 'APP', folder: true },
    C1: { name: '2027-3-1', parent: 'SP', folder: true },
    P1: { name: '2027-3-1-01-홍길동.webp', parent: 'C1', folder: false, body: '홍길동-얼굴' },
    P2: { name: '2027-3-1-02-배유나.webp', parent: 'C1', folder: false, body: '배유나-얼굴' },
    P9: { name: '2027-3-1-09-모르는.webp', parent: 'C1', folder: false, body: '?' },
    PICK: { name: '내 사진', parent: 'root', folder: true },
    Q1: { name: '2027-3-2-01-김하늘.png', parent: 'PICK', folder: false, body: '김하늘-얼굴' },
  });

const classDoc = (num: number, students: Array<[string, number, string]>) => ({ year: 2027, grade: 3, num, students: students.map(([sid, n, name]) => ({ sid, num: n, name, status: 'active' })) });
const c1 = photoClassOf('2027-3-1', classDoc(1, [['a', 1, '홍길동'], ['b', 2, '배유나'], ['c', 3, '김철수']]))!;
const c2 = photoClassOf('2027-3-2', classDoc(2, [['k', 1, '김하늘']]))!;
const NO_FOLDERS = { root: null, byClass: {} };
const PICKED = { root: null, byClass: { '2027-3-2': { id: 'PICK' } } };

beforeEach(() => {
  forgetDriveFolder();
  forgetFolderCache();
});

describe('받기 - 학생 사진 담기', () => {
  it('학급마다 폴더를 훑어(고른 폴더 먼저) 짝지은 사진만 · 학급 폴더가 없으면 0 · 폴더를 읽지 못한 학급은 이름', async () => {
    const drive = oldAccount();
    const steps: string[] = [];
    const got = await scanBackupPhotos([c1, c2], PICKED, tokenRunner('tok'), (m) => steps.push(m));
    expect(got.planned.map((p) => [p.classId, p.fileId, p.entry.path])).toEqual([
      ['2027-3-1', 'P1', 'photos/2027-3-1/2027-3-1-01-홍길동.webp'],
      ['2027-3-1', 'P2', 'photos/2027-3-1/2027-3-1-02-배유나.webp'],
      ['2027-3-2', 'Q1', 'photos/2027-3-2/2027-3-2-01-김하늘.png'],
    ]);
    expect(got.failedClasses).toEqual([]);
    expect(steps[0]).toContain('학생 사진 찾는 중… 1/2');
    // 고른 폴더가 없으면 앱 폴더(Students_Poto/2027-3-2)를 보는데 없다 = 0장
    expect((await scanBackupPhotos([c2], NO_FOLDERS, tokenRunner('tok'))).planned).toEqual([]);
    drive.denied.add('PICK');
    expect((await scanBackupPhotos([c1, c2], PICKED, tokenRunner('tok'))).failedClasses).toEqual(['2027-3-2']);
  });

  it('받아 압축 파일에 담고 · 받지 못한 사진은 학급·번호·이름 · 크기·종류 · 4GB는 첨부와 합으로 막는다', async () => {
    const drive = oldAccount();
    drive.broken.add('P2');
    const { planned } = await scanBackupPhotos([c1, c2], PICKED, tokenRunner('tok'));
    const zip = await startBackupZip();
    const got = await addBackupPhotos(zip, planned, tokenRunner('tok'));
    expect(got.count).toBe(2);
    expect(got.failed).toEqual(['2027-3-1 2번 배유나']);
    expect(got.saved).toEqual({
      '2027-3-1': [{ sid: 'a', num: 1, name: '홍길동', path: 'photos/2027-3-1/2027-3-1-01-홍길동.webp', mime: 'image/webp', size: bytes('홍길동-얼굴').length }],
      '2027-3-2': [{ sid: 'k', num: 1, name: '김하늘', path: 'photos/2027-3-2/2027-3-2-01-김하늘.png', mime: 'image/png', size: bytes('김하늘-얼굴').length }],
    });
    const unz = unzipSync(new Uint8Array(await zip.finish('{}').arrayBuffer()));
    expect(new TextDecoder().decode(unz['photos/2027-3-1/2027-3-1-01-홍길동.webp'])).toBe('홍길동-얼굴');
    expect(Object.keys(unz).sort()).toEqual(['backup.json', 'photos/2027-3-1/2027-3-1-01-홍길동.webp', 'photos/2027-3-2/2027-3-2-01-김하늘.png']);
    await expect(addBackupPhotos(await startBackupZip(), planned, tokenRunner('tok'), BACKUP_MAX_BYTES)).rejects.toBeInstanceOf(BackupTooBigError);
  });
});

/** 옛 계정에서 받은 압축 파일 → 연 것과 사진 목록 */
async function exported() {
  oldAccount();
  const { planned } = await scanBackupPhotos([c1, c2], PICKED, tokenRunner('tok'));
  const zip = await startBackupZip();
  const got = await addBackupPhotos(zip, planned, tokenRunner('tok'));
  const opened = (await openBackupZip(zip.finish('{}')))!;
  forgetDriveFolder();
  forgetFolderCache();
  return { opened, photos: got.saved as BackupPhotos };
}

describe('되살리기 - 학생 사진 올리기', () => {
  it('빈 계정 = 사진 폴더를 만들고 지금 번호·이름으로 올린다 · 같은 파일 다시 = 0 (있는 사진은 덮지 않는다)', async () => {
    const { opened, photos } = await exported();
    const drive = fakeDrive();
    // 새 계정 명렬표에서 배유나가 5번이 되었다(sid 같음)
    const now: PhotoClass[] = [photoClassOf('2027-3-1', classDoc(1, [['a', 1, '홍길동'], ['b', 5, '배유나'], ['c', 3, '김철수']]))!, c2];
    const gen = folderCacheGen();
    const r = await uploadRestorePhotos(photos, now, opened, NO_FOLDERS, tokenRunner('tok'));
    expect(r).toEqual({ uploaded: 3, had: 0, gone: 0, failed: [], full: false });
    expect(drive.uploads.map((u) => [u.name, u.body])).toEqual([
      ['2027-3-1-01-홍길동.webp', '홍길동-얼굴'],
      ['2027-3-1-05-배유나.webp', '배유나-얼굴'],
      ['2027-3-2-01-김하늘.png', '김하늘-얼굴'],
    ]);
    // School_Planner / Students_Poto / 2027-3-1 에
    const parentOf = (id: string) => drive.nodes.get(id)!;
    const first = parentOf(drive.uploads[0].parent);
    expect([first.name, parentOf(first.parent).name, parentOf(first.parent).parent]).toEqual(['2027-3-1', 'Students_Poto', 'APP']);
    expect(folderCacheGen()).toBeGreaterThan(gen); // 명렬표가 다시 훑는다
    forgetFolderCache();
    const again = await uploadRestorePhotos(photos, now, opened, NO_FOLDERS, tokenRunner('tok'));
    expect(again).toEqual({ uploaded: 0, had: 3, gone: 0, failed: [], full: false });
    expect(drive.uploads).toHaveLength(3);
  });

  it('학급마다 고른 폴더가 있으면 거기에 · 사진이 있는 학생은 빼고 · 명렬표에 없는 학생도 뺀다', async () => {
    const { opened, photos } = await exported();
    const drive = fakeDrive({
      MINE: { name: '우리 반 사진', parent: 'root', folder: true },
      OLD: { name: '2027-3-1-홍길동.jpg', parent: 'MINE', folder: false, body: '이미 있음' },
    });
    const now = [photoClassOf('2027-3-1', classDoc(1, [['a', 1, '홍길동'], ['c', 3, '김철수']]))!];
    const r = await uploadRestorePhotos(photos, now, opened, { root: null, byClass: { '2027-3-1': { id: 'MINE' } } }, tokenRunner('tok'));
    expect(r).toEqual({ uploaded: 0, had: 1, gone: 1, failed: [], full: false });
    expect(drive.uploads).toEqual([]);
  });

  it('저장 공간이 가득 차면 멈추고 남은 것은 실패 · 폴더를 읽지 못한 학급은 그 사진이 실패', async () => {
    const { opened, photos } = await exported();
    const drive = fakeDrive();
    drive.quotaAt = 1;
    const r = await uploadRestorePhotos(photos, [c1, c2], opened, NO_FOLDERS, tokenRunner('tok'));
    expect(r.uploaded).toBe(1);
    expect(r.full).toBe(true);
    expect(r.failed).toEqual(['2027-3-1 2번 배유나', '2027-3-2 1번 김하늘']);

    forgetDriveFolder();
    forgetFolderCache();
    const d2 = fakeDrive({ LOCK: { name: '잠긴 폴더', parent: 'root', folder: true } });
    d2.denied.add('LOCK');
    const r2 = await uploadRestorePhotos(photos, [c1, c2], opened, { root: null, byClass: { '2027-3-2': { id: 'LOCK' } } }, tokenRunner('tok'));
    expect(r2.uploaded).toBe(2);
    expect(r2.failed).toEqual(['2027-3-2 1번 김하늘']);
  });
});
