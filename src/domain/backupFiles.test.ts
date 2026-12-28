import { describe, expect, it } from 'vitest';
import { BACKUP_VERSION, otherSpaceQuestion, planRestore, readBackupFile, type BackupFile, type BackupKind } from './backup';
import {
  attachmentKey,
  collectBackupFiles,
  findAttachments,
  knownSize,
  planFileRestore,
  planWithMovedFiles,
  readFileEntries,
  safeFileName,
  sizeText,
  uniqueFileName,
  urlChangesOf,
  type BackupFileEntry,
} from './backupFiles';

const ALL = new Set<BackupKind>(['events', 'lessons', 'records', 'memos', 'classes', 'evaluations']);
const STORE = 'https://firebasestorage.googleapis.com/v0/b/x.appspot.com/o/u%2F1700000000000_%EC%82%AC%EC%A7%84.png?alt=media';
const att = (id: string, name: string, extra: Record<string, unknown> = {}) => ({ id: `file_${id}`, name, url: `https://drive.google.com/thumbnail?id=${id}&sz=w1000`, type: 'image/png', driveId: id, ...extra });

describe('첨부 찾기', () => {
  it('드라이브 id(driveId 먼저 · 없으면 주소) · 옛 저장소 주소 · 다른 주소는 뺀다', () => {
    expect(attachmentKey({ url: 'https://drive.google.com/uc?export=download&id=AAA', driveId: 'BBB' })).toBe('BBB');
    expect(attachmentKey({ url: 'https://drive.google.com/uc?export=download&id=AAA' })).toBe('AAA');
    expect(attachmentKey({ url: 'https://drive.google.com/file/d/CCC/view' })).toBe('CCC');
    expect(attachmentKey({ url: STORE })).toBe(STORE);
    expect(attachmentKey({ url: 'https://docs.google.com/document/d/DDD/edit' })).toBeNull();
    expect(attachmentKey({ url: 'https://example.com/a.png' })).toBeNull();
    expect(attachmentKey({ name: 'x', driveId: 'E' })).toBeNull(); // url이 없으면 첨부 모양이 아니다
    // 연결한 것(드라이브에서 고른 원본·웹 주소 - 12-28)은 앱이 올린 파일이 아니다
    expect(attachmentKey({ url: 'https://drive.google.com/file/d/G1/view', driveId: 'G1', link: 'drive' })).toBeNull();
    expect(attachmentKey({ url: 'https://drive.google.com/file/d/G2/view', link: 'url' })).toBeNull();
  });

  it('메모·일정 attachments · 수업 칸 periods.N.attachments · 이름 없으면 주소에서', () => {
    expect(findAttachments({ text: 'a', attachments: [att('A1', '그림.png', { size: 2048 })] })).toEqual([{ path: ['attachments', 0], key: 'A1', name: '그림.png', mime: 'image/png', size: 2048 }]);
    const day = { periods: { '3': { subject: '과학', attachments: [att('L1', '실험.pdf', { type: 'application/pdf' })] }, '4': { subject: '국어' } } };
    expect(findAttachments(day)).toEqual([{ path: ['periods', '3', 'attachments', 0], key: 'L1', name: '실험.pdf', mime: 'application/pdf' }]);
    const old = findAttachments({ attachments: [{ url: STORE, type: 'image' }] });
    expect(old[0]).toMatchObject({ key: STORE, name: '사진.png', mime: '' }); // V4 'image' 꼴 type은 MIME이 아니다
  });
});

describe('압축 파일 안 이름', () => {
  it('윈도우가 못 쓰는 글자 · 끝 점 · 예약 이름 · 긴 이름', () => {
    expect(safeFileName('a/b:c*?.png')).toBe('a_b_c__.png');
    expect(safeFileName('보고서. ')).toBe('보고서');
    expect(safeFileName('con.txt')).toBe('_con.txt');
    expect(safeFileName('   ')).toBe('file');
    const long = safeFileName(`${'가'.repeat(150)}.hwpx`);
    expect(long.length).toBe(100);
    expect(long.endsWith('.hwpx')).toBe(true);
  });

  it('같은 이름은 (2) · (3) - 대소문자 가리지 않음', () => {
    const used = new Set<string>();
    expect(['a.png', 'A.PNG', 'a.png', 'b'].map((n) => uniqueFileName(n, used))).toEqual(['a.png', 'A (2).PNG', 'a (3).png', 'b']);
  });
});

describe('백업에 담을 첨부 목록', () => {
  it('문서마다 훑고 · 같은 파일은 한 번 · 지운 문서는 빼고 · 이름 겹침', () => {
    const colls = {
      items: {
        m1: { kind: 'note', attachments: [att('A1', '그림.png', { size: 1000 }), att('A2', '그림.png')] },
        m2: { kind: 'note', attachments: [att('A1', '그림.png', { size: 1000 })] },
        gone: { kind: 'note', deletedAt: { $ts: [1, 0] }, attachments: [att('Z9', '지운.png')] },
      },
      lessonDays: { '2027-03-02': { periods: { '1': { attachments: [{ name: '옛.png', url: STORE }] } } } },
    };
    const files = collectBackupFiles(colls);
    expect(files).toEqual([
      { key: 'A1', path: 'files/그림.png', name: '그림.png', mime: 'image/png', size: 1000 },
      { key: 'A2', path: 'files/그림 (2).png', name: '그림.png', mime: 'image/png' },
      { key: STORE, path: 'files/옛.png', name: '옛.png', mime: '' },
    ]);
    expect(knownSize(files)).toEqual({ bytes: 1000, unknown: 2 });
  });

  it('크기 글', () => {
    expect(sizeText(0)).toBe('');
    expect(sizeText(1000)).toBe('약 0.1MB');
    expect(sizeText(12.34 * 1024 ** 2)).toBe('약 12.3MB');
    expect(sizeText(1.5 * 1024 ** 3)).toBe('약 1.5GB');
  });
});

describe('backup.json 파일 목록 읽기', () => {
  it('옛 파일 = 목록 없음 · 틀린 줄은 버림', () => {
    expect(readFileEntries(undefined)).toBeUndefined();
    expect(
      readFileEntries([
        { key: 'A1', path: 'files/a.png', name: 'a.png', mime: 'image/png', size: 10 },
        { key: 'A2', path: '../evil', name: 'x' },
        { key: 'A3', path: 'files/../x', name: 'x' },
        { key: 'A4', path: 'photos/x.png', name: 'x' },
        { key: 'A1', path: 'files/again.png', name: 'again' },
        { path: 'files/nokey.png', name: 'n' },
        'junk',
        { key: 'A5', path: 'files/b', name: 'b', size: -1 },
      ]),
    ).toEqual([
      { key: 'A1', path: 'files/a.png', name: 'a.png', mime: 'image/png', size: 10 },
      { key: 'A5', path: 'files/b', name: 'b', mime: '' },
    ]);
  });

  it('readBackupFile이 files 칸을 읽는다 (없으면 칸도 없다)', () => {
    const base = { version: BACKUP_VERSION, sid: 'u_a', colls: { items: {} } };
    expect(readBackupFile(base)).not.toHaveProperty('files');
    expect(readBackupFile({ ...base, files: [{ key: 'A1', path: 'files/a', name: 'a' }] })?.files).toEqual([{ key: 'A1', path: 'files/a', name: 'a', mime: '' }]);
  });
});

describe('되살릴 첨부', () => {
  const entries: BackupFileEntry[] = [
    { key: 'A1', path: 'files/a.png', name: 'a.png', mime: 'image/png' },
    { key: 'A2', path: 'files/b.pdf', name: 'b.pdf', mime: 'application/pdf' },
    { key: 'L1', path: 'files/l.png', name: 'l.png', mime: 'image/png' },
    { key: STORE, path: 'files/old.png', name: 'old.png', mime: '' },
  ];
  const file: BackupFile = {
    version: BACKUP_VERSION,
    exportedAt: '',
    sid: 'u_old',
    spaceName: '개인',
    period: 'all',
    include: [...ALL],
    files: entries,
    colls: {
      items: {
        m1: { kind: 'note', text: '새로 들어갈 메모', attachments: [att('A1', 'a.png'), att('A2', 'b.pdf', { type: 'application/pdf' })] },
        m2: { kind: 'note', text: '있는 메모', attachments: [att('A1', 'a.png')] },
        m3: { kind: 'note', text: '옛 저장소', attachments: [{ name: 'old.png', url: STORE }] },
        m4: { kind: 'note', text: '목록에 없는 첨부', attachments: [att('X1', 'x.png')] },
      },
      lessonDays: { '2027-03-02': { periods: { '3': { subject: '과학', attachments: [att('L1', 'l.png')] } } } },
    },
  };

  it('다른 계정(원본이 안 보임) = 넣는 문서 + 아직 옛 id인 있는 문서 · 같은 파일은 한 번 · 목록에 없는 것은 그대로', () => {
    const current = { items: { m2: { kind: 'note', text: '있는 메모', attachments: [att('A1', 'a.png')] } } };
    const plan = planRestore(file, ALL, current);
    const fp = planFileRestore(file.colls, entries, ALL, plan, current, new Set());
    expect(fp.uploads.map((e) => e.key)).toEqual(['A1', 'A2', 'L1', STORE]); // 목록 차례
    expect(fp.docs.map((d) => `${d.coll}/${d.id}:${d.put}:${d.atts.length}`)).toEqual(['items/m1:true:2', 'items/m3:true:1', 'lessonDays/2027-03-02:true:1', 'items/m2:false:1']);
  });

  it('같은 계정(원본이 보임) = 올림 0 · 옛 저장소 첨부는 넣는 문서에서만', () => {
    const plan = planRestore(file, ALL, {});
    const fp = planFileRestore(file.colls, entries, ALL, plan, {}, new Set(['A1', 'A2', 'L1']));
    expect(fp.uploads.map((e) => e.key)).toEqual([STORE]);
    const keptStore = { items: { m3: { kind: 'note', attachments: [{ name: 'old.png', url: STORE }] } } };
    const again = planFileRestore(file.colls, entries, ALL, planRestore(file, ALL, keptStore), keptStore, new Set(['A1', 'A2', 'L1']));
    expect(again.uploads).toEqual([]); // 있는 문서의 옛 저장소 첨부는 '첨부 모으기'가 옮긴다
  });

  it('다시 되살리기 = 남은 것만 (이미 새 id로 바뀐 문서는 건너뜀) · 고르지 않은 갈래는 보지 않는다', () => {
    const current = {
      items: {
        m1: { kind: 'note', attachments: [att('NEW1', 'a.png'), att('A2', 'b.pdf')] }, // A2는 지난번에 올리다 실패
        m2: { kind: 'note', attachments: [att('NEW1', 'a.png')] },
        m3: { kind: 'note', attachments: [{ name: 'old.png', url: 'https://drive.google.com/uc?export=download&id=NEW2', driveId: 'NEW2' }] },
        m4: { kind: 'note', attachments: [att('X1', 'x.png')] },
      },
      lessonDays: { '2027-03-02': { periods: { '3': { attachments: [att('L1', 'l.png')] } } } },
    };
    const lessonsOnly = new Set<BackupKind>(['memos']);
    const fp = planFileRestore(file.colls, entries, lessonsOnly, planRestore(file, lessonsOnly, current), current, new Set());
    expect(fp.uploads.map((e) => e.key)).toEqual(['A2']);
    expect(fp.docs).toEqual([{ coll: 'items', id: 'm1', put: false, atts: [{ path: ['attachments', 1], key: 'A2' }] }]);
  });

  it('올린 파일로 주소 바꾸기 - 넣는 문서는 사본 통째로, 올리지 못한 첨부는 옛 주소 그대로', () => {
    const plan = planRestore(file, ALL, {});
    const fp = planFileRestore(file.colls, entries, ALL, plan, {}, new Set());
    const moved = new Map([['A1', { url: 'https://drive.google.com/thumbnail?id=N1&sz=w1000', driveId: 'N1' }], ['L1', { url: 'https://drive.google.com/thumbnail?id=N3&sz=w1000', driveId: 'N3' }]]);
    const next = planWithMovedFiles(plan, fp.docs, moved);
    const m1 = next.puts.find((p) => p.id === 'm1')!.data as { attachments: Array<{ driveId: string; url: string; name: string }> };
    expect(m1.attachments.map((a) => a.driveId)).toEqual(['N1', 'A2']);
    expect(m1.attachments[0]).toMatchObject({ name: 'a.png', url: 'https://drive.google.com/thumbnail?id=N1&sz=w1000' });
    const day = next.puts.find((p) => p.coll === 'lessonDays')!.data as { periods: Record<string, { attachments: Array<{ driveId: string }> }> };
    expect(day.periods['3'].attachments[0].driveId).toBe('N3');
    expect((file.colls.items!.m1 as { attachments: Array<{ driveId: string }> }).attachments[0].driveId).toBe('A1'); // 원본 그대로
    const m3 = fp.docs.find((d) => d.id === 'm3')!;
    expect(urlChangesOf(m3, moved)).toEqual([]);
  });

  it('다른 공간 물음에 첨부 수 한 줄', () => {
    expect(otherSpaceQuestion([{ name: 'a.zip', file }], 'u_new', '개인 공간')).toContain('첨부 4개도 지금 계정 구글 드라이브에 올립니다');
    expect(otherSpaceQuestion([{ name: 'a.json', file: { ...file, files: undefined } }], 'u_new', '개인 공간')).not.toContain('첨부');
  });
});
