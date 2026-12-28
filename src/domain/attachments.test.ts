// 붙임 가려내기 - V4 기록('image')·메모(MIME)·드라이브 주소(이름의 확장자)·파일 종류·크기·붙여넣은 이름·새 붙임 모양
import { describe, expect, it } from 'vitest';
import { attachmentOpenText, fileIcon, formatFileSize, isImageAttachment, isLinkedAttachment, makeAttachment, makeLinkAttachment, makePcAttachment, normalizeWebUrl, pastedImageName, urlLinkName } from './attachments';

describe('붙임', () => {
  it('그림인가: type image·MIME·주소나 이름의 확장자', () => {
    expect(isImageAttachment({ type: 'image', url: 'x', name: 'a' })).toBe(true);
    expect(isImageAttachment({ type: 'image/png', url: 'x', name: 'a' })).toBe(true);
    expect(isImageAttachment({ type: '', url: 'https://drive.google.com/file/d/abc/view', name: '사진.JPG' })).toBe(true);
    expect(isImageAttachment({ type: 'file', url: 'https://x/a.pdf', name: 'a.pdf' })).toBe(false);
    expect(isImageAttachment(null)).toBe(false);
  });

  it('파일 종류 그림과 크기', () => {
    expect(fileIcon({ name: '가정통신문.hwp', type: 'file' })).toBe('📝');
    expect(fileIcon({ name: 'a.pdf', type: '' })).toBe('📄');
    expect(fileIcon({ name: '성적.xlsx' })).toBe('📊');
    expect(fileIcon({ name: 'a.zip' })).toBe('🗜️');
    expect(fileIcon({ name: 'a.bin' })).toBe('📁');
    expect(formatFileSize(undefined)).toBe('');
    expect(formatFileSize(500)).toBe('500 B');
    expect(formatFileSize(1536)).toBe('1.5 KB');
    expect(formatFileSize(3 * 1024 * 1024)).toBe('3.0 MB');
  });

  it('붙여넣은 그림 이름 - 때·차례·확장자', () => {
    const now = new Date(2026, 9, 8, 14, 5, 9);
    expect(pastedImageName(0, 'image/png', now)).toBe('붙여넣은_이미지_20261008_140509.png');
    expect(pastedImageName(1, 'image/jpeg', now)).toBe('붙여넣은_이미지_20261008_140509_2.jpg');
    expect(pastedImageName(0, 'image/x-unknown', now)).toBe('붙여넣은_이미지_20261008_140509.png');
  });

  it('새 붙임은 값이 있는 칸만 (undefined 칸이 없다)', () => {
    const a = makeAttachment({ name: 'a.hwp', type: '' }, 'https://d/a', undefined, 2, 100);
    expect(a).toEqual({ id: 'file_100_2', name: 'a.hwp', url: 'https://d/a', type: 'application/octet-stream' });
    expect(Object.values(a).includes(undefined)).toBe(false);
    expect(makeAttachment({ name: 'p.png', type: 'image/png', size: 10 }, 'u', 'D1', 0, 1)).toEqual({ id: 'file_1_0', name: 'p.png', url: 'u', type: 'image/png', size: 10, driveId: 'D1' });
  });

  it('연결한 것(드라이브에서 고른 원본·웹 주소)은 그림으로 펼치지 않고 줄 글이 다르다 (12-28)', () => {
    const drivePic = makeLinkAttachment('drive', { name: '현장학습.jpg', url: 'https://drive.google.com/file/d/X/view', type: 'image/jpeg', driveId: 'X', size: 0 }, 1, 5);
    expect(drivePic).toEqual({ id: 'link_5_1', name: '현장학습.jpg', url: 'https://drive.google.com/file/d/X/view', type: 'image/jpeg', driveId: 'X', link: 'drive' });
    const web = makeLinkAttachment('url', { name: '학교 누리집', url: 'https://school.kr/a.png' }, 0, 5);
    expect(web.type).toBe('text/uri-list');
    expect([isLinkedAttachment(drivePic), isLinkedAttachment(web), isLinkedAttachment({ name: 'a', url: 'u' })]).toEqual([true, true, false]);
    expect([isImageAttachment(drivePic), isImageAttachment(web)]).toEqual([false, false]);
    expect([fileIcon(drivePic), fileIcon(web), fileIcon({ name: '계획', type: 'application/vnd.google-apps.spreadsheet', link: 'drive' })]).toEqual(['🖼️', '🌐', '📊']);
    expect([attachmentOpenText(drivePic), attachmentOpenText(web), attachmentOpenText({ name: 'a.hwp' })]).toEqual(['드라이브에서 열기', '열기', '다운로드']);
  });

  it('💻 PC 파일 = 위치만 잇는 첨부 (도우미 주소 · 확장자 없으면 폴더) (P113-2)', () => {
    const doc = makePcAttachment('C:\\수업\\가정통신문.hwp', 0, 7);
    expect(doc).toEqual({ id: 'link_7_0', name: '가정통신문.hwp', url: 'sp5file:C%3A%5C%EC%88%98%EC%97%85%5C%EA%B0%80%EC%A0%95%ED%86%B5%EC%8B%A0%EB%AC%B8.hwp', type: 'application/octet-stream', path: 'C:\\수업\\가정통신문.hwp', link: 'pc' });
    const dir = makePcAttachment('D:\\사진\\현장학습', 0, 7);
    expect([dir.name, dir.type]).toEqual(['현장학습', 'folder']);
    expect([isLinkedAttachment(doc), isImageAttachment(makePcAttachment('C:\\a.png'))]).toEqual([true, false]);
    expect([fileIcon(doc), fileIcon(dir), fileIcon(makePcAttachment('C:\\a.pdf'))]).toEqual(['📝', '📂', '📄']);
    expect(attachmentOpenText(doc)).toBe('이 PC에서 열기');
  });

  it('웹 주소 - http·https만, 앞을 빼고 적으면 https://, 이름을 비우면 짧은 주소', () => {
    expect(normalizeWebUrl(' naver.com ')).toBe('https://naver.com/');
    expect(normalizeWebUrl('https://www.youtube.com/watch?v=abc')).toBe('https://www.youtube.com/watch?v=abc');
    expect(normalizeWebUrl('http://localhost:5175/x')).toBe('http://localhost:5175/x');
    expect(normalizeWebUrl('school.kr:8080/notice')).toBe('https://school.kr:8080/notice');
    for (const bad of ['', 'javascript:alert(1)', 'data:text/html,hi', 'file:///C:/a.hwp', 'mailto:a@b.kr', '그냥 글', 'abc', 'C:\\a.hwp']) expect(normalizeWebUrl(bad)).toBeNull();
    expect(urlLinkName('https://www.naver.com/')).toBe('naver.com');
    expect(urlLinkName('https://school.kr/notice/%EA%B3%B5%EC%A7%80')).toBe('school.kr/notice/공지');
    expect(urlLinkName(`https://a.kr/${'x'.repeat(60)}`)).toHaveLength(40);
  });
});
