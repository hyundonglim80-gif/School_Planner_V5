import { describe, expect, it } from 'vitest';
import { BACKUP_VERSION, otherSpaceQuestion, readBackupFile } from './backup';
import {
  countPhotos,
  matchStudentPhotos,
  photoClassesOf,
  photoClassOf,
  photoMimeOf,
  planPhotoExport,
  planPhotoRestore,
  readPhotoEntries,
  restoredClassOf,
  type BackupPhotoEntry,
} from './backupPhotos';

const cls = (students: Array<[string, number, string]>, extra: Record<string, unknown> = {}) => ({
  year: 2027,
  grade: 3,
  num: 1,
  students: students.map(([sid, num, name]) => ({ sid, num, name, status: 'active' })),
  ...extra,
});
const photo = (id: string, name: string) => ({ id, name });
const entry = (sid: string, num: number, name: string, file = `2027-3-1-${String(num).padStart(2, '0')}-${name}.webp`): BackupPhotoEntry => ({
  sid,
  num,
  name,
  path: `photos/2027-3-1/${file}`,
  mime: 'image/webp',
});

describe('학급 모양', () => {
  it('지운 학급·학년도가 없는 것은 뺀다 · 이름이 빈 학생도 뺀다 · id 차례', () => {
    const classes = photoClassesOf({
      '2027-3-2': cls([['b', 1, '나']], { num: 2 }),
      '2027-3-1': cls([['a', 1, '가'], ['x', 2, ' ']]),
      gone: cls([['c', 1, '다']], { deletedAt: { $ts: [1, 0] } }),
      bad: { students: [] },
    });
    expect(classes.map((c) => c.id)).toEqual(['2027-3-1', '2027-3-2']);
    expect(classes[0].key).toEqual({ year: 2027, grade: '3', classNum: '1' });
    expect(classes[0].students).toEqual([{ sid: 'a', num: 1, name: '가' }]);
    expect(photoClassOf('x', undefined)).toBeNull();
  });
  it('되살린 뒤 학급 = 지금 있는 것 먼저(덮지 않는다) · 없거나 지웠으면 백업의 것', () => {
    const file = cls([['a', 1, '가']]);
    const now = cls([['n', 9, '새']]);
    expect(restoredClassOf('c', file, now)?.students[0].sid).toBe('n');
    expect(restoredClassOf('c', file, { ...now, deletedAt: { $ts: [1, 0] } })?.students[0].sid).toBe('a');
    expect(restoredClassOf('c', file, undefined)?.students[0].sid).toBe('a');
    expect(restoredClassOf('c', undefined, undefined)).toBeNull();
  });
});

describe('받을 사진 짝짓기', () => {
  const c = photoClassOf('2027-3-1', cls([['a', 1, '홍길동'], ['b', 2, '배유나'], ['c', 3, '없음']]))!;
  it('번호까지 맞는 사진 · 번호가 밀려도 이름만 맞으면 · 짝 없는 사진은 뺀다', () => {
    const got = matchStudentPhotos([photo('P1', '2027-3-1-01-홍길동.webp'), photo('P2', '2027-3-1-배유나.jpg'), photo('P9', '2027-3-1-07-모름.png'), photo('PX', '메모.txt')], c);
    expect(got.map((g) => [g.student.sid, g.file.id])).toEqual([['a', 'P1'], ['b', 'P2']]);
  });
  it('한 파일은 한 학생에게만 - 번호까지 맞는 짝이 먼저', () => {
    const twins = photoClassOf('2027-3-1', cls([['a', 1, '김하늘'], ['b', 2, '김하늘']]))!;
    // 번호 없는 사진 하나 + b의 번호가 든 사진 → b는 제 번호 사진, a는 번호 없는 사진
    const got = matchStudentPhotos([photo('LOOSE', '2027-3-1-김하늘.png'), photo('B', '2027-3-1-02-김하늘.webp')], twins);
    expect(got.map((g) => [g.student.sid, g.file.id])).toEqual([['a', 'LOOSE'], ['b', 'B']]);
  });
  it('압축 파일 안 자리 = photos/학급 폴더/드라이브 이름 · 같은 이름은 (2) · mime은 확장자로', () => {
    const plan = planPhotoExport(c, [photo('P1', '2027-3-1-01-홍길동.webp'), photo('P2', '2027-3-1-02-배유나.JPG')]);
    expect(plan).toEqual([
      { fileId: 'P1', entry: { sid: 'a', num: 1, name: '홍길동', path: 'photos/2027-3-1/2027-3-1-01-홍길동.webp', mime: 'image/webp' } },
      { fileId: 'P2', entry: { sid: 'b', num: 2, name: '배유나', path: 'photos/2027-3-1/2027-3-1-02-배유나.JPG', mime: 'image/jpeg' } },
    ]);
    expect(photoMimeOf('a.png')).toBe('image/png');
    expect(photoMimeOf('a.gif')).toBe('');
  });
});

describe('backup.json photos 읽기', () => {
  it('옛 파일 = 칸 없음 · 틀린 줄은 버린다 · 같은 학생은 한 번 · 빈 학급은 뺀다', () => {
    expect(readPhotoEntries(undefined)).toBeUndefined();
    expect(readPhotoEntries([])).toBeUndefined();
    const got = readPhotoEntries({
      c1: [
        entry('a', 1, '가'),
        { ...entry('a', 1, '가'), path: 'photos/2027-3-1/다른.webp' },
        { ...entry('b', 2, '나'), path: 'files/x.webp' },
        { ...entry('c', 3, '다'), path: 'photos/../x.webp' },
        { ...entry('d', 4, '라'), path: 'photos/' },
        { ...entry('e', 5, '마'), num: '5' },
        { sid: 'f', num: 6, name: '바', path: 'photos/2027-3-1/f.png', size: 1200 },
        null,
      ],
      c2: [{ ...entry('z', 1, '하'), sid: '' }],
      c3: 'x',
    });
    expect(got).toEqual({ c1: [entry('a', 1, '가'), { sid: 'f', num: 6, name: '바', path: 'photos/2027-3-1/f.png', mime: '', size: 1200 }] });
    expect(countPhotos(got)).toBe(2);
    expect(countPhotos(undefined)).toBe(0);
  });
  it('readBackupFile이 읽는다 · 사진이 없으면 칸이 없다 · 다른 공간 물음에 사진 수', () => {
    const raw = { version: BACKUP_VERSION, exportedAt: '2027-03-02', sid: 'u_old', spaceName: '개인', colls: {}, photos: { c1: [entry('a', 1, '가'), entry('b', 2, '나')] } };
    const file = readBackupFile(raw)!;
    expect(countPhotos(file.photos)).toBe(2);
    expect('photos' in readBackupFile({ ...raw, photos: { c1: [] } })!).toBe(false);
    expect(otherSpaceQuestion([{ name: 'a.zip', file }], 'u_new', '개인 공간')).toContain('학생 사진 2장도 지금 계정 구글 드라이브에 올립니다');
    const both = readBackupFile({ ...raw, files: [{ key: 'K', path: 'files/a.png', name: 'a.png' }] })!;
    expect(otherSpaceQuestion([{ name: 'a.zip', file: both }], 'u_new', '개인 공간')).toContain('첨부 1개 · 학생 사진 2장도');
  });
});

describe('되살릴 사진', () => {
  const now = photoClassOf('2027-3-1', cls([['a', 1, '홍길동'], ['b', 5, '배유나'], ['c', 3, '김철수']]))!;
  it('sid로 짝 - 지금 번호·이름으로 · 명렬표에 없는 학생은 뺀다', () => {
    const plan = planPhotoRestore([entry('a', 1, '홍길동'), entry('b', 2, '배유나'), entry('z', 9, '전학')], now, []);
    expect(plan.uploads.map((u) => [u.entry.sid, u.num, u.name])).toEqual([['a', 1, '홍길동'], ['b', 5, '배유나']]);
    expect(plan.gone).toBe(1);
    expect(plan.had).toBe(0);
  });
  it('sid가 다르면 이름이 같은 한 명에게 (둘이면 뺀다) · 한 학생에 두 장이면 한 장만', () => {
    expect(planPhotoRestore([entry('other', 3, '김 철수')], now, []).uploads.map((u) => u.num)).toEqual([3]);
    const twins = photoClassOf('2027-3-1', cls([['a', 1, '김하늘'], ['b', 2, '김하늘']]))!;
    expect(planPhotoRestore([entry('x', 1, '김하늘')], twins, []).gone).toBe(1);
    expect(planPhotoRestore([entry('a', 1, '홍길동'), entry('q', 7, '홍길동')], now, []).uploads).toHaveLength(1);
  });
  it('지금 계정 폴더에 그 학생 사진이 있으면 덮지 않는다 (번호가 달라도 이름이 같으면 있는 것) = 다시 되살리면 남은 것만', () => {
    const plan = planPhotoRestore([entry('a', 1, '홍길동'), entry('b', 2, '배유나'), entry('c', 3, '김철수')], now, [photo('X', '2027-3-1-01-홍길동.webp'), photo('Y', '2027-3-1-배유나.png')]);
    expect(plan.uploads.map((u) => u.entry.sid)).toEqual(['c']);
    expect(plan.had).toBe(2);
  });
});
