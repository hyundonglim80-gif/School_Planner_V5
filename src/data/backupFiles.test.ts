// 압축 백업 받기·되살리기 (P67-1) - 흉내 드라이브(fetch)로: 압축 파일을 다시 풀어 목록·파일이 맞는지, 되살리면 안 보이는 것만 올리는지.
import { unzipSync } from 'fflate';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BACKUP_VERSION, planRestore, type BackupFile, type BackupKind } from '../domain/backup';
import { collectBackupFiles } from '../domain/backupFiles';

vi.mock('./firebase', () => ({ auth: {}, db: {}, GOOGLE_SCOPES: [] }));
vi.mock('./google/token', async (orig) => ({ ...(await orig<typeof import('./google/token')>()), getValidGoogleToken: vi.fn(async () => 'tok2'), forgetGoogleToken: vi.fn() }));
vi.mock('./repo', () => ({
  batch: vi.fn(async () => {}),
  writeOp: { patch: (at: unknown, changes: unknown, before: unknown) => ({ type: 'patch', at, changes, before }) },
}));

import { addBackupFiles, BackupTooBigError, tokenRunner, uploadRestoreFiles, writeFilePatches } from './backupFiles';
import { looksLikeZip, openBackupZip, startBackupZip, ZIP_JSON } from './backupZip';
import { forgetDriveFolder } from './google/drive';
import { getValidGoogleToken } from './google/token';
import { batch } from './repo';

const ALL = new Set<BackupKind>(['events', 'lessons', 'records', 'memos', 'classes', 'evaluations']);
const STORE = 'https://firebasestorage.googleapis.com/v0/b/x.appspot.com/o/u%2F1700000000000_old.png?alt=media';
const bytes = (s: string) => new TextEncoder().encode(s);
const att = (id: string, name: string, type = 'image/png') => ({ id: `f_${id}`, name, url: `https://drive.google.com/thumbnail?id=${id}&sz=w1000`, type, driveId: id });

/** 흉내 드라이브 - 파일(원본)·보이는 것·올린 것·거절할 토큰 */
function fakeDrive() {
  const d = {
    files: new Map<string, string>([['A1', '그림-원본'], ['A2', 'PDF-원본'], ['L1', '수업-원본']]),
    visible: new Set<string>(),
    uploads: [] as Array<{ name: string; body: string }>,
    expired: new Set<string>(),
    quotaAt: -1,
    calls: [] as string[],
  };
  let n = 0;
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const auth = String((init?.headers as Record<string, string> | undefined)?.Authorization ?? '');
    d.calls.push(`${init?.method ?? 'GET'} ${url.replace(/\?.*/, '')}`);
    if (d.expired.has(auth)) return new Response('expired', { status: 401 });
    if (url === STORE) return new Response(bytes('옛-원본'));
    let m = url.match(/drive\/v3\/files\/([^?/]+)\?alt=media/);
    if (m) return d.files.has(m[1]) ? new Response(bytes(d.files.get(m[1])!)) : new Response('{}', { status: 404 });
    m = url.match(/drive\/v3\/files\/([^?/]+)\?fields=id,trashed/);
    if (m) return d.visible.has(m[1]) ? Response.json({ id: m[1], trashed: false }) : new Response('{}', { status: 404 });
    if (/drive\/v3\/files\?q=/.test(url)) return Response.json({ files: [{ id: 'FOLDER' }] });
    if (/upload\/drive\/v3\/files\?uploadType=resumable/.test(url)) {
      if (d.uploads.length === d.quotaAt) return new Response('{"error":{"errors":[{"reason":"storageQuotaExceeded"}]}}', { status: 403 });
      const meta = JSON.parse(String(init?.body)) as { name: string };
      return new Response('', { status: 200, headers: { Location: `https://upload.test/${n++}?name=${encodeURIComponent(meta.name)}` } });
    }
    m = url.match(/upload\.test\/(\d+)\?name=(.*)$/);
    if (m) {
      d.uploads.push({ name: decodeURIComponent(m[2]), body: await (init!.body as Blob).text() });
      return Response.json({ id: `NEW${m[1]}`, name: decodeURIComponent(m[2]) });
    }
    if (/\/permissions$/.test(url)) return Response.json({});
    return new Response('?', { status: 500 });
  }) as typeof fetch;
  return d;
}

const backup = (): BackupFile => ({
  version: BACKUP_VERSION,
  exportedAt: '2027-03-02T00:00:00Z',
  sid: 'u_old',
  spaceName: '개인',
  period: 'all',
  include: [...ALL],
  colls: {
    items: {
      m1: { kind: 'note', text: '메모', attachments: [att('A1', '그림.png'), att('A2', '자료.pdf', 'application/pdf')] },
      m2: { kind: 'note', text: '옛 첨부', attachments: [{ name: 'old.png', url: STORE, type: 'image' }] },
      m3: { kind: 'note', text: '없어진 파일', attachments: [att('GONE', '없음.png')] },
    },
    lessonDays: { '2027-03-02': { periods: { '3': { subject: '과학', attachments: [att('L1', '수업.png')] }, '4': { subject: '국어' } } } },
  },
});

beforeEach(() => {
  forgetDriveFolder();
  vi.mocked(batch).mockClear();
});

describe('압축 파일', () => {
  it('만들고 다시 열기 - 파일은 그대로(0단계)·backup.json만 줄임·한글 이름', async () => {
    const zip = await startBackupZip();
    zip.add('files/그림.png', bytes('그림'));
    const blob = zip.finish('{"version":"SP5-BACKUP"}');
    expect(await looksLikeZip(blob)).toBe(true);
    expect(await looksLikeZip(new Blob(['{"a":1}']))).toBe(false);
    const opened = await openBackupZip(blob);
    expect(opened?.json).toBe('{"version":"SP5-BACKUP"}');
    expect(new TextDecoder().decode(opened!.get('files/그림.png')!)).toBe('그림');
    expect(opened!.get('files/없음.png')).toBeNull();
    const kinds: Record<string, number> = {};
    unzipSync(new Uint8Array(await blob.arrayBuffer()), { filter: (f) => ((kinds[f.name] = f.compression), false) });
    expect(kinds).toEqual({ 'files/그림.png': 0, [ZIP_JSON]: 8 });
  });

  it('backup.json이 없는 압축 파일은 백업이 아니다', async () => {
    const zip = await startBackupZip();
    zip.add('files/a.txt', bytes('a'));
    const blob = zip.finish('{}');
    const raw = unzipSync(new Uint8Array(await blob.arrayBuffer()), { filter: (f) => f.name !== ZIP_JSON });
    const { zipSync } = await import('fflate');
    expect(await openBackupZip(new Blob([zipSync(raw) as BlobPart]))).toBeNull();
  });
});

describe('받기 - 첨부 담기', () => {
  it('드라이브·옛 저장소 첨부를 담고 · 받지 못한 것은 이름만 · 크기·종류는 받은 것으로', async () => {
    const drive = fakeDrive();
    const entries = collectBackupFiles(backup().colls);
    const zip = await startBackupZip();
    const steps: string[] = [];
    const got = await addBackupFiles(zip, entries, tokenRunner('tok'), (m) => steps.push(m));
    expect(got.failed).toEqual(['없음.png']);
    expect(got.saved.map((e) => [e.key, e.path, e.size])).toEqual([
      ['A1', 'files/그림.png', bytes('그림-원본').length],
      ['A2', 'files/자료.pdf', bytes('PDF-원본').length],
      [STORE, 'files/old.png', bytes('옛-원본').length],
      ['L1', 'files/수업.png', bytes('수업-원본').length],
    ]);
    expect(steps[0]).toBe('첨부 1/5 받는 중… · 그림.png');
    const opened = await openBackupZip(zip.finish(JSON.stringify({ files: got.saved })));
    expect(new TextDecoder().decode(opened!.get('files/자료.pdf')!)).toBe('PDF-원본');
    expect(drive.calls.filter((c) => c.includes('alt=media') || c.startsWith('GET https://www.googleapis.com/drive/v3/files/')).length).toBe(4);
  });

  it('토큰이 만료되면 다시 받아 한 번 더', async () => {
    const drive = fakeDrive();
    drive.expired.add('Bearer tok');
    const zip = await startBackupZip();
    const got = await addBackupFiles(zip, collectBackupFiles({ items: { m1: backup().colls.items!.m1 } }), tokenRunner('tok'));
    expect(got.saved.length).toBe(2);
    expect(getValidGoogleToken).toHaveBeenCalledTimes(1); // 다시 받은 토큰을 그 뒤로도 쓴다
  });

  it('4GB를 넘으면 멈춘다', async () => {
    const huge = { size: 5 * 1024 ** 3, type: '', arrayBuffer: async () => new ArrayBuffer(1) };
    globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, blob: async () => huge })) as unknown as typeof fetch;
    const zip = await startBackupZip();
    const big = { key: 'A1', path: 'files/a', name: 'a', mime: '' };
    await expect(addBackupFiles(zip, [big], tokenRunner('tok'))).rejects.toBeInstanceOf(BackupTooBigError);
  });
});

describe('되살리기 - 첨부 올리기', () => {
  async function zipOf(file: BackupFile) {
    fakeDrive();
    const zip = await startBackupZip();
    const got = await addBackupFiles(zip, collectBackupFiles(file.colls), tokenRunner('tok'));
    return { reader: (await openBackupZip(zip.finish('{}')))!, files: got.saved };
  }

  it('다른 계정 = 안 보이는 것을 모두 올리고 넣을 문서의 주소를 새 파일로 · 수업 칸은 그 교시만', async () => {
    const file = backup();
    const { reader, files } = await zipOf(file);
    file.files = files;
    const drive = fakeDrive();
    const plan = planRestore(file, ALL, {});
    const up = await uploadRestoreFiles(file, ALL, plan, {}, reader, tokenRunner('tok'));
    expect(drive.uploads.map((u) => `${u.name}=${u.body}`)).toEqual(['그림.png=그림-원본', '자료.pdf=PDF-원본', 'old.png=옛-원본', '수업.png=수업-원본']); // 목록 차례(메모 먼저)
    expect(up.uploaded).toBe(4);
    expect(up.failed).toEqual([]);
    const m1 = up.plan.puts.find((p) => p.id === 'm1')!.data as { attachments: Array<{ driveId: string; url: string }> };
    expect(m1.attachments.map((a) => a.driveId)).toEqual(['NEW0', 'NEW1']);
    expect(m1.attachments[0].url).toBe('https://drive.google.com/thumbnail?id=NEW0&sz=w1000');
    expect(m1.attachments[1].url).toBe('https://drive.google.com/uc?export=download&id=NEW1');
    const m3 = up.plan.puts.find((p) => p.id === 'm3')!.data as { attachments: Array<{ driveId: string }> };
    expect(m3.attachments[0].driveId).toBe('GONE'); // 압축 파일에 없던 첨부는 옛 주소 그대로
  });

  it('같은 계정(원본이 보임) = 올림 0 (옛 저장소 첨부만)', async () => {
    const file = backup();
    const { reader, files } = await zipOf(file);
    file.files = files;
    const drive = fakeDrive();
    for (const id of ['A1', 'A2', 'L1']) drive.visible.add(id);
    const up = await uploadRestoreFiles(file, ALL, planRestore(file, ALL, {}), {}, reader, tokenRunner('tok'));
    expect(drive.uploads.map((u) => u.name)).toEqual(['old.png']);
    expect(up.visible).toBe(3);
  });

  it('있는 문서는 첨부 칸만 고친다 (수업 칸 periods.3)', async () => {
    const file = backup();
    const { reader, files } = await zipOf(file);
    file.files = files;
    fakeDrive();
    const current = { items: file.colls.items, lessonDays: file.colls.lessonDays } as Record<string, Record<string, Record<string, unknown>>>;
    const up = await uploadRestoreFiles(file, ALL, planRestore(file, ALL, current), current, reader, tokenRunner('tok'));
    expect(up.plan.puts).toEqual([]);
    expect(up.keep.map((d) => d.id)).toEqual(['m1', '2027-03-02']);
    expect(await writeFilePatches('u_new', up.keep, up.moved, current)).toBe(2);
    const ops = vi.mocked(batch).mock.calls[0][0] as unknown as Array<{ at: { id: string }; changes: Record<string, unknown> }>;
    expect(ops.map((o) => [o.at.id, Object.keys(o.changes)])).toEqual([['m1', ['attachments']], ['2027-03-02', ['periods.3']]]);
    expect((ops[1].changes['periods.3'] as { subject: string; attachments: Array<{ driveId: string }> }).attachments[0].driveId).toBe('NEW2');
  });

  it('저장 공간이 가득 차면 거기서 멈추고 남은 것은 옛 주소', async () => {
    const file = backup();
    const { reader, files } = await zipOf(file);
    file.files = files;
    const drive = fakeDrive();
    drive.quotaAt = 1;
    const up = await uploadRestoreFiles(file, ALL, planRestore(file, ALL, {}), {}, reader, tokenRunner('tok'));
    expect(up.full).toBe(true);
    expect(up.uploaded).toBe(1);
    expect(up.failed).toEqual(['자료.pdf', 'old.png', '수업.png']);
    const m1 = up.plan.puts.find((p) => p.id === 'm1')!.data as { attachments: Array<{ driveId: string }> };
    expect(m1.attachments.map((a) => a.driveId)).toEqual(['NEW0', 'A2']);
  });
});
