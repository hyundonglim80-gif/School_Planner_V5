// 💻 PC 파일 위치 (P113-2) - 붙여 넣은 위치 고르기·도우미 주소
import { describe, expect, it } from 'vitest';
import { pcFileExt, pcFileName, pcFileUrl } from './pcFile';
import { newPickToken, normalizePcPath, PC_BLOCKED_EXTS, PC_OPEN_EXTS, pcPickUrl, pickClipPath } from './pcPath';

const ok = (raw: string) => {
  const r = normalizePcPath(raw);
  return r.ok ? r.path : null;
};

describe('PC 파일 위치', () => {
  it('탐색기 경로로 복사(따옴표째)·file:/// 주소·/ 나눔을 윈도우 경로로', () => {
    expect(ok('"C:\\수업\\3월\\가정통신문.hwp"')).toBe('C:\\수업\\3월\\가정통신문.hwp');
    expect(ok('  d:\\사진\\현장학습\\ ')).toBe('D:\\사진\\현장학습');
    expect(ok('file:///C:/Users/교사/Documents/%EA%B3%84%ED%9A%8D.xlsx')).toBe('C:\\Users\\교사\\Documents\\계획.xlsx');
    expect(ok('C:/a//b.pdf')).toBe('C:\\a\\b.pdf');
    expect(ok('C:\\')).toBe('C:\\');
    expect(ok('"C:\\a.hwp"\n"C:\\b.hwp"')).toBe('C:\\a.hwp');
  });

  it('네트워크 위치·드라이브 없는 위치·.. ·쓸 수 없는 글자·장치 이름·끝 점은 막는다', () => {
    for (const bad of ['', '   ', '\\\\server\\share\\a.hwp', '//server/share/a.hwp', 'a.hwp', '수업\\a.hwp', 'C:a.hwp', 'C:\\a\\..\\b.pdf', 'C:\\a\\b.txt:evil.exe', 'C:\\a<b>.pdf', 'C:\\a\\nul.txt', 'C:\\com1', 'C:\\a\\b.exe.', 'C:\\a \\b.pdf', 'https://a.kr/b.pdf'])
      expect(normalizePcPath(bad).ok, bad).toBe(false);
    expect(normalizePcPath('\\\\서버\\공유\\a.hwp')).toMatchObject({ ok: false, reason: expect.stringContaining('네트워크') });
  });

  it('프로그램·스크립트·바로 가기·매크로 문서는 이을 수 없다 - 여는 종류와 겹치지 않는다', () => {
    for (const ext of ['exe', 'bat', 'cmd', 'ps1', 'vbs', 'js', 'lnk', 'url', 'msi', 'xlsm', 'docm', 'html', 'hta', 'reg', 'scr'])
      expect(normalizePcPath(`C:\\a\\b.${ext}`)).toMatchObject({ ok: false, reason: expect.stringContaining('프로그램') });
    expect(normalizePcPath('C:\\a\\B.EXE').ok).toBe(false);
    expect(PC_OPEN_EXTS.filter((e) => PC_BLOCKED_EXTS.includes(e))).toEqual([]);
    for (const ext of ['hwp', 'hwpx', 'docx', 'xlsx', 'pptx', 'pdf', 'jpg', 'png', 'mp4', 'zip']) expect(PC_OPEN_EXTS).toContain(ext);
    // 모르는 종류는 이어 두고(위치 복사는 된다) 도우미가 열지 않는다
    expect(ok('C:\\a\\b.xyz')).toBe('C:\\a\\b.xyz');
  });

  it('이름·종류·도우미 주소 (sp5file: + 경로를 주소 글자로 - 도우미가 거꾸로 푼다)', () => {
    expect([pcFileName('C:\\수업\\가정통신문.hwp'), pcFileName('D:\\사진'), pcFileName('C:\\')]).toEqual(['가정통신문.hwp', '사진', 'C:\\']);
    expect([pcFileExt('C:\\a\\b.HWPX'), pcFileExt('C:\\폴더'), pcFileExt('C:\\a.b\\c')]).toEqual(['hwpx', '', '']);
    const url = pcFileUrl('C:\\수업 자료\\a&b #1.hwp');
    expect(url.startsWith('sp5file:C%3A%5C')).toBe(true);
    expect(url).not.toMatch(/[\s"#&\\]/);
    expect(decodeURIComponent(url.slice('sp5file:'.length))).toBe('C:\\수업 자료\\a&b #1.hwp');
  });
});

describe('📂 찾아보기 (P113-3) - 도우미가 클립보드로 넘긴 위치', () => {
  it('표가 같을 때만 위치를 받는다 · 다른 표·전에 복사한 위치·빈 위치는 null', () => {
    const t = newPickToken();
    expect(t).toMatch(/^[0-9a-f]{24}$/);
    expect(newPickToken()).not.toBe(t);
    expect(pcPickUrl(t)).toBe(`sp5file:pick:${t}`);
    expect(pickClipPath(`sp5pick:${t}:C:\\수업\\3월\\가정통신문.hwp`, t)).toBe('C:\\수업\\3월\\가정통신문.hwp');
    expect(pickClipPath(`  sp5pick:${t.toUpperCase()}:D:\\a.pdf\r\n다음 줄`, t)).toBe('D:\\a.pdf');
    expect(pickClipPath('sp5pick:aaaaaaaaaaaa:C:\\a.pdf', t)).toBeNull();
    expect(pickClipPath('C:\\a.pdf', t)).toBeNull();
    expect(pickClipPath(`sp5pick:${t}:`, t)).toBeNull();
    expect(pickClipPath('sp5pick:short:C:\\a.pdf')).toBeNull();
  });

  it('손으로 붙여 넣어도 머리를 떼고 위치로 받는다 (막는 규칙은 그대로)', () => {
    expect(normalizePcPath('sp5pick:0123456789abcdef01234567:C:\\수업\\a.hwp')).toEqual({ ok: true, path: 'C:\\수업\\a.hwp' });
    expect(normalizePcPath('sp5pick:0123456789abcdef01234567:C:\\a\\setup.exe').ok).toBe(false);
    expect(normalizePcPath('sp5pick:0123456789abcdef01234567:\\\\server\\a.pdf').ok).toBe(false);
  });
});
