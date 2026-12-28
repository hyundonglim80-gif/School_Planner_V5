// 💻 PC 파일 도우미 압축 파일 받기 (P113-2) - 압축 도구(fflate)·스크립트 글은 누를 때 나눠 받는다(환경설정 앱 탭에서만).
//   이름은 영문만(압축을 풀 때 깨지지 않게) - 안 파일은 helperScripts.
import type { Zippable } from 'fflate';
import { downloadBlob } from '../../ui/download';
import { HELPER_FOLDER, pcHelperFiles } from './helperScripts';

export const HELPER_ZIP = `${HELPER_FOLDER}.zip`;

/** 압축 파일 (안 = SP5-PC-Helper/ 폴더 하나) */
export async function makePcHelperZip(): Promise<Uint8Array> {
  const { zipSync, strToU8 } = await import('fflate');
  const mtime = new Date();
  const entries: Zippable = {};
  for (const [name, text] of Object.entries(pcHelperFiles())) entries[`${HELPER_FOLDER}/${name}`] = [strToU8(text), { mtime }];
  return zipSync(entries, { level: 6 });
}

export async function downloadPcHelper(): Promise<void> {
  const zip = await makePcHelperZip();
  downloadBlob(new Blob([zip as BlobPart], { type: 'application/zip' }), HELPER_ZIP);
}
