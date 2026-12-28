// 붙임 파일 가려내기·이름·크기 (V4 lib/attachments.ts + EntryDrawer의 getFileIcon·formatFileSize + usePasteImageUpload의 이름).
// 그림인지 가리는 규칙은 여기 한 곳에만 둔다(V4: 세 화면에 같은 정규식이 복사돼 한 곳만 고치고 나머지를 잊었다).
import type { Attachment, AttachmentLink } from '../data/types';
import { pcFileExt, pcFileName, pcFileUrl } from './pcFile';

/** 화면에 걸 그림 (크게 보기) */
export interface ViewerImage {
  url: string;
  name: string;
}

const IMAGE_EXT = /\.(jpg|jpeg|png|gif|webp|bmp|heic|avif|svg)(\?.*)?$/i;

/**
 * 연결한 것인가 (12-28 - 드라이브에서 고른 원본·웹 주소). 앱이 파일을 갖지 않는다 - 휴지통 비우기가 드라이브에서 지우지 않고(trash/trashList),
 * 백업이 받아 담지 않는다(domain/backupFiles attachmentKey). 화면에는 늘 파일 줄(그림으로 펼치지 않는다 - 원본 공유가 드라이브 설정대로라
 * 볼 수 없는 사람에게 깨진 그림이 된다, 웹 주소 그림은 보안 규칙 img-src 밖)
 */
export function isLinkedAttachment(att: Partial<Attachment> | null | undefined): boolean {
  return att?.link === 'drive' || att?.link === 'url' || att?.link === 'pc';
}

/**
 * 붙임 하나가 그림인가 (연결한 것은 아니다 - 파일 줄로).
 * V4 기록은 type에 'image', 메모는 'image/png' 같은 MIME을 적었다 - 둘 다 받는다.
 * type이 비어 있는 옛 자료는 확장자를 본다. 드라이브 주소에는 확장자가 없어 이름도 본다.
 */
export function isImageAttachment(att: Partial<Attachment> | null | undefined): boolean {
  if (!att) return false;
  if (att.link) return false;
  const type = att.type || '';
  if (type === 'image' || type.startsWith('image/')) return true;
  return IMAGE_EXT.test(att.url || '') || IMAGE_EXT.test(att.name || '');
}

/** 파일 종류 그림 (V4 EntryDrawer getFileIcon) - 웹 주소는 🌐, 드라이브 구글 문서·시트·슬라이드는 그 종류 */
export function fileIcon(att: Partial<Attachment>): string {
  const name = att.name || '';
  const type = att.type || '';
  if (att.link === 'url') return '🌐';
  // 💻 PC 파일 - 확장자가 없으면 폴더 (P113-2)
  if (att.link === 'pc' && !pcFileExt(att.path || name)) return '📂';
  if (type === 'application/vnd.google-apps.document') return '📝';
  if (type === 'application/vnd.google-apps.spreadsheet') return '📊';
  if (type === 'application/vnd.google-apps.presentation') return '📽️';
  if (type.startsWith('image/')) return '🖼️';
  if (isImageAttachment(att)) return '🖼️';
  if (type.includes('pdf') || /\.pdf$/i.test(name)) return '📄';
  if (/\.(doc|docx|hwp|hwpx|txt)$/i.test(name)) return '📝';
  if (/\.(xls|xlsx|csv)$/i.test(name)) return '📊';
  if (/\.(zip|7z|tar|gz|rar)$/i.test(name)) return '🗜️';
  return '📁';
}

/** 주소에서 드라이브 파일 id (없으면 null) - data/google/drive가 다시 내보낸다(P67 백업 셈도 쓴다) */
export function driveFileIdOf(url: string | undefined | null): string | null {
  if (!url) return null;
  const m = url.match(/[?&]id=([A-Za-z0-9_-]+)/) || url.match(/\/file\/d\/([A-Za-z0-9_-]+)/) || url.match(/\/d\/([A-Za-z0-9_-]+)/);
  return m ? m[1] : null;
}

/** 1.5 MB처럼 (모르면 빈 글) */
export function formatFileSize(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const EXT_BY_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

/**
 * 캡처를 Ctrl+V로 붙였을 때의 파일 이름 - '붙여넣은_이미지_20261008_142530.png' (여러 장이면 _2, _3).
 * 클립보드 그림은 이름이 없거나 모두 'image.png'라 그대로 두면 구분이 안 된다.
 */
export function pastedImageName(index: number, mimeType: string, now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}_${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`;
  const suffix = index > 0 ? `_${index + 1}` : '';
  return `붙여넣은_이미지_${stamp}${suffix}.${EXT_BY_MIME[mimeType] || 'png'}`;
}

/**
 * 새 붙임의 모양. V5는 type에 MIME을 적는다(V4 메모 모양 - 기록 모양 'image'/'file'도 isImageAttachment가 읽는다).
 * 값이 없는 칸은 넣지 않는다(undefined 칸 하나로 저장이 통째로 막히던 V4).
 */
export function makeAttachment(file: { name: string; type?: string; size?: number }, url: string, driveId?: string, seq = 0, now = Date.now()): Attachment {
  return {
    id: `file_${now}_${seq}`,
    name: file.name,
    url,
    type: file.type || 'application/octet-stream',
    ...(typeof file.size === 'number' ? { size: file.size } : {}),
    ...(driveId ? { driveId } : {}),
  };
}

/** 파일 줄 오른쪽 글 - 올린 것 = 다운로드, 드라이브에서 고른 것 = 드라이브에서 열기, 웹 주소 = 열기 */
export function attachmentOpenText(att: Partial<Attachment>): string {
  if (att.link === 'drive') return '드라이브에서 열기';
  if (att.link === 'url') return '열기';
  if (att.link === 'pc') return '이 PC에서 열기';
  return '다운로드';
}

/**
 * 적은 웹 주소를 고쳐 받는다 - http·https만(javascript: data: file: 같은 것은 null). 'naver.com'처럼 앞을 빼고 적으면 https://를 붙인다.
 * 빈칸이 든 것·점이 없는 이름은 주소가 아니라 null (localhost는 받는다 - 학교 안 기기 주소)
 */
export function normalizeWebUrl(input: string): string | null {
  const raw = input.trim();
  if (!raw || /\s/.test(raw)) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^[^:/]+:\d+(\/|$)/.test(raw) ? raw : `https://${raw.replace(/^\/+/, '')}`;
  let u: URL;
  try {
    u = new URL(withScheme);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (!u.hostname || (!u.hostname.includes('.') && u.hostname !== 'localhost')) return null;
  return u.href;
}

/** 웹 주소 첨부 이름을 비워 두었을 때 - 'www.'를 뗀 주소 + 길(40자까지, 넘으면 …) */
export function urlLinkName(url: string): string {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, '');
    const rest = decodeURIComponent(`${u.pathname === '/' ? '' : u.pathname}${u.search}`);
    const full = `${host}${rest}`;
    return full.length > 40 ? `${full.slice(0, 39)}…` : full;
  } catch {
    return url.slice(0, 40);
  }
}

/** 💻 PC 파일 연결 하나 (P113-2 - path는 domain/pcFile normalizePcPath를 거친 것, url = 도우미 주소 sp5file:) */
export function makePcAttachment(path: string, seq = 0, now = Date.now()): Attachment {
  return makeLinkAttachment('pc', { name: pcFileName(path), url: pcFileUrl(path), type: pcFileExt(path) ? 'application/octet-stream' : 'folder', path }, seq, now);
}

/** 연결한 첨부의 모양 (웹 주소·드라이브에서 고른 파일 - 값이 없는 칸은 넣지 않는다, makeAttachment와 같다) */
export function makeLinkAttachment(
  link: AttachmentLink,
  file: { name: string; url: string; type?: string; size?: number; driveId?: string; path?: string },
  seq = 0,
  now = Date.now(),
): Attachment {
  return {
    id: `link_${now}_${seq}`,
    name: file.name,
    url: file.url,
    type: file.type || (link === 'url' ? 'text/uri-list' : 'application/octet-stream'),
    ...(typeof file.size === 'number' && file.size > 0 ? { size: file.size } : {}),
    ...(file.driveId ? { driveId: file.driveId } : {}),
    ...(file.path ? { path: file.path } : {}),
    link,
  };
}
