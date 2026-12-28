// 💻 PC 파일 위치 고르기 (P113-2) - 쓰는 칸의 위치 줄(notes/AttachMenu PcPathForm)·도우미 파일(features/pcfile/helperScripts)에서만 부른다
//   (domain/pcFile과 나눈 까닭 = 첫 화면 JS - 첨부 줄 그리기는 이 목록·글이 필요 없다).
//   도우미가 여는 종류(PC_OPEN_EXTS)와 이을 수 없는 종류(PC_BLOCKED_EXTS)는 여기 한 곳 - 도우미 스크립트도 이 목록으로 만든다.
import { pcFileExt } from './pcFile';

/**
 * 도우미가 여는 파일 종류 (그 밖은 도우미가 열지 않고 안내만 - 위치 복사는 된다).
 * 문서(한글·오피스·PDF·글)·그림·소리·영상·압축만. 매크로를 담는 오피스 파일(xlsm·docm …)·웹 문서(html)는 넣지 않는다.
 */
export const PC_OPEN_EXTS: readonly string[] = [
  // 한컴
  'hwp', 'hwpx', 'hwt', 'hml', 'cell', 'nxl', 'show', 'hpt',
  // 오피스·문서
  'doc', 'docx', 'dot', 'dotx', 'rtf', 'odt', 'xls', 'xlsx', 'xlt', 'xltx', 'csv', 'ods', 'ppt', 'pptx', 'pps', 'ppsx', 'pot', 'potx', 'odp',
  'pdf', 'txt', 'md',
  // 그림
  'jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'heic', 'tif', 'tiff',
  // 소리·영상
  'mp3', 'wav', 'm4a', 'wma', 'ogg', 'flac', 'mp4', 'mov', 'avi', 'wmv', 'mkv', 'webm', 'm4v',
  // 압축
  'zip', '7z', 'egg', 'alz', 'rar',
];

/** 이을 수 없는 종류 - 프로그램·스크립트·바로 가기·매크로 문서·웹 문서 (눌러서 실행되면 위험하다) */
export const PC_BLOCKED_EXTS: readonly string[] = [
  'exe', 'com', 'bat', 'cmd', 'scr', 'pif', 'msi', 'msp', 'msc', 'cpl', 'gadget', 'appref-ms', 'application',
  'ps1', 'psm1', 'psd1', 'ps1xml', 'vbs', 'vbe', 'js', 'jse', 'wsf', 'wsh', 'hta', 'jar', 'reg', 'inf', 'sct', 'scf',
  'lnk', 'url', 'website', 'library-ms', 'settingcontent-ms', 'xll',
  'docm', 'dotm', 'xlsm', 'xltm', 'xlam', 'pptm', 'potm', 'ppam', 'ppsm', 'sldm',
  'html', 'htm', 'mht', 'mhtml', 'xhtml', 'svg', 'xml', 'iso', 'img', 'vhd', 'vhdx',
];

/** 윈도우 장치 이름 (확장자가 붙어도 장치) - 도우미 스크립트도 같은 규칙 */
export const RESERVED_NAME = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;

export type PcPathCheck = { ok: true; path: string } | { ok: false; reason: string };

/**
 * 붙여 넣은 위치 → 윈도우 경로. 탐색기 '경로로 복사'의 따옴표("C:\…")·file:/// 주소·'/' 나눔도 받는다.
 * 드라이브 문자 경로만 (네트워크 위치 \\서버\… 는 막는다 - 도우미도 막는다).
 */
export function normalizePcPath(raw: string): PcPathCheck {
  let s = raw.trim();
  if (!s) return { ok: false, reason: '파일 위치를 붙여 넣어 주세요. 예) C:\\수업\\3월\\가정통신문.hwp' };
  if (s.includes('\n')) s = s.split('\n')[0].trim();
  if (/^(["']).*\1$/.test(s)) s = s.slice(1, -1).trim();
  if (/^file:/i.test(s)) {
    try {
      s = decodeURIComponent(s.replace(/^file:\/*/i, ''));
    } catch {
      return { ok: false, reason: '파일 위치를 읽지 못했습니다. 탐색기에서 파일을 오른쪽 단추로 누르고 \'경로로 복사\'한 것을 붙여 넣어 주세요.' };
    }
  }
  s = s.replace(/\//g, '\\');
  if (s.startsWith('\\\\')) return { ok: false, reason: '네트워크 위치(\\\\서버\\…)의 파일은 이을 수 없습니다. 이 PC 드라이브(C:\\ 등)에 있는 파일만 됩니다.' };
  if (!/^[A-Za-z]:\\/.test(s)) return { ok: false, reason: '윈도우 파일 위치(C:\\…)를 붙여 넣어 주세요. 탐색기에서 파일을 오른쪽 단추로 누르고 \'경로로 복사\'를 고르면 됩니다.' };
  const rest = s.slice(3);
  // eslint 대신 글자 견주기 - 윈도우 경로에 쓸 수 없는 글자(제어 글자 포함)
  if (/[<>"|?*:]/.test(rest) || [...rest].some((c) => c.charCodeAt(0) < 32)) return { ok: false, reason: '파일 위치에 쓸 수 없는 글자가 있습니다.' };
  const parts = rest.split('\\').filter(Boolean);
  if (parts.some((p) => p === '.' || p === '..')) return { ok: false, reason: '\'..\'가 든 위치는 이을 수 없습니다. 파일의 전체 위치를 붙여 넣어 주세요.' };
  // 윈도우가 끝의 점·빈칸을 떼고 여는 이름(가짜 확장자)과 장치 이름(CON·NUL …)은 도우미도 막는다
  if (parts.some((p) => /[. ]$/.test(p) || RESERVED_NAME.test(p))) return { ok: false, reason: '이 이름의 파일·폴더는 이을 수 없습니다. 이름 끝의 점·빈칸을 지우거나 이름을 바꿔 주세요.' };
  const path = `${s.slice(0, 1).toUpperCase()}:\\${parts.join('\\')}`;
  if (path.length > 1000) return { ok: false, reason: '파일 위치가 너무 깁니다.' };
  if (PC_BLOCKED_EXTS.includes(pcFileExt(path))) return { ok: false, reason: '프로그램·스크립트·바로 가기 같은 파일은 이을 수 없습니다. 문서·사진·소리·영상·압축 파일과 폴더만 됩니다.' };
  return { ok: true, path };
}
