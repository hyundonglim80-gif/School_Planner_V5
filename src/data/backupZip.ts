// 압축 백업 파일 (.zip - P67). 압축 도구 fflate는 여기서만 나눠 받는다(백업 창에서만 - 첫 화면 JS 그대로, `check:size`).
// 안 = backup.json(지금 백업 파일 + 파일 목록) · files/(첨부 원본) · photos/(학생 사진 - P67-2). 풀면 그대로 열어 볼 수 있다.
// 그림·PDF는 이미 줄인 파일이라 그대로 담고(압축 0단계) backup.json만 줄인다. 한글 이름은 fflate가 UTF-8 표시를 단다(윈도우 탐색기에서 깨지지 않게).

/** 압축 파일 안 백업 자료 자리 */
export const ZIP_JSON = 'backup.json';

const loadFflate = () => import('fflate');

/** 압축 파일을 하나씩 채워 만든다 - 받은 파일을 바로 넣어 메모리에 원본과 사본이 둘 다 쌓이지 않게 */
export interface BackupZipWriter {
  /** 파일 하나 (그대로 담는다) */
  add(path: string, data: Uint8Array): void;
  /** backup.json을 넣고 닫는다 */
  finish(json: string): Blob;
}

export async function startBackupZip(): Promise<BackupZipWriter> {
  const { Zip, ZipDeflate, ZipPassThrough, strToU8 } = await loadFflate();
  const chunks: Uint8Array[] = [];
  let failed: Error | null = null;
  const zip = new Zip((err, chunk) => {
    if (err) failed = err;
    else chunks.push(chunk);
  });
  const mtime = new Date();
  return {
    add(path, data) {
      const f = new ZipPassThrough(path);
      f.mtime = mtime;
      zip.add(f);
      f.push(data, true);
    },
    finish(json) {
      const f = new ZipDeflate(ZIP_JSON, { level: 6 });
      f.mtime = mtime;
      zip.add(f);
      f.push(strToU8(json), true);
      zip.end();
      if (failed) throw failed;
      return new Blob(chunks as BlobPart[], { type: 'application/zip' });
    },
  };
}

/** 압축 파일인가 (앞 네 바이트 'PK\x03\x04') */
export async function looksLikeZip(file: Blob): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  return head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04;
}

/** 연 압축 파일 - backup.json 글과 그 안 파일을 하나씩 꺼내기 */
export interface BackupZipReader {
  json: string;
  /** 그 자리 파일 (없으면 null) */
  get(path: string): Uint8Array | null;
}

/** 압축 파일을 연다 - backup.json이 없으면 null. 파일은 꺼낼 때 하나씩(통째로 풀지 않는다) */
export async function openBackupZip(file: Blob): Promise<BackupZipReader | null> {
  const { unzipSync, strFromU8 } = await loadFflate();
  const data = new Uint8Array(await file.arrayBuffer());
  const pick = (path: string): Uint8Array | null => unzipSync(data, { filter: (f) => f.name === path })[path] ?? null;
  const json = pick(ZIP_JSON);
  if (!json) return null;
  return { json: strFromU8(json), get: pick };
}
