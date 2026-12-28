// 💻 PC 파일 도우미 파일 (P113-2) - 윈도우에서 깨지지 않는 모양·여는 종류가 한 곳 목록과 같은지
import { describe, expect, it } from 'vitest';
import { PC_BLOCKED_EXTS, PC_OPEN_EXTS } from '../../domain/pcPath';
import { encodedCommand, pcHelperFiles } from './helperScripts';
import { makePcHelperZip } from './helperZip';

const files = pcHelperFiles();

describe('도우미 파일', () => {
  it('파일 여섯 - .cmd는 영문 글자만(명령 창이 한글을 깨뜨린다)·.ps1·.txt는 UTF-8 BOM, 모두 CRLF', () => {
    expect(Object.keys(files).sort()).toEqual(['README.txt', 'install.cmd', 'install.ps1', 'sp5-open.ps1', 'uninstall.cmd', 'uninstall.ps1']);
    for (const [name, text] of Object.entries(files)) {
      expect(text.replace(/\r\n/g, '').includes('\n'), name).toBe(false);
      if (name.endsWith('.cmd')) expect(/^[\x20-\x7e\r\n]*$/.test(text), name).toBe(true);
      else expect(text.startsWith('\uFEFF'), name).toBe(true);
    }
  });

  it('글 틀 값이 모두 채워졌다 - 바꾸지 않은 자리·PowerShell 백틱이 없다', () => {
    for (const [name, text] of Object.entries(files)) {
      expect(text.includes('${'), name).toBe(false);
      if (name.endsWith('.ps1')) expect(text.includes('`'), name).toBe(false);
    }
    expect(files['install.ps1']).toContain("$root = 'HKCU:\\Software\\Classes\\sp5file'");
    expect(files['install.ps1']).toContain("$un = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SchoolPlannerV5PcFileHelper'");
    expect(files['uninstall.ps1']).toContain("Remove-Item -Path 'HKCU:\\Software\\Classes\\sp5file' -Recurse");
    expect(files['uninstall.cmd']).toContain('set "SP5U=%LOCALAPPDATA%\\SchoolPlannerV5\\PcFileHelper\\uninstall.ps1"');
    // 이 사용자에게만 (관리자 권한 없이)
    expect(Object.values(files).some((t) => t.includes('HKLM'))).toBe(false);
  });

  it('도우미가 여는 종류 = domain/pcFile 목록 그대로 (막는 종류는 하나도 없다)', () => {
    const line = /\$Allowed = @\(([^)]*)\)/.exec(files['sp5-open.ps1'])![1];
    const allowed = line.split(',').map((s) => s.trim().replace(/^'|'$/g, ''));
    expect(allowed).toEqual([...PC_OPEN_EXTS]);
    expect(allowed.filter((e) => PC_BLOCKED_EXTS.includes(e))).toEqual([]);
    // 주소의 글자를 셸에 넘기지 않는다 - -File + 인자 하나
    expect(files['install.ps1']).toContain('-File "\' + $open + \'" "%1"');
  });

  it('📂 찾아보기 (1.1) - 주소 pick:<표>만 받아 고르기 창 · 고른 위치는 sp5pick:<표>:<위치>로 클립보드에 · 주소 명령에 -STA', () => {
    const open = files['sp5-open.ps1'];
    expect(open).toContain("if ($raw -match '^pick:([0-9a-z]{8,40})$')");
    expect(open).toContain('System.Windows.Forms.OpenFileDialog');
    expect(open).toContain("$text = 'sp5pick:' + $Token + ':' + $dlg.FileName");
    // 고르기는 파일을 열지 않는다 - Select-Sp5File 안에 Start-Shell이 없다
    const pick = open.slice(open.indexOf('function Select-Sp5File'), open.indexOf('function Start-Shell'));
    expect(pick).not.toContain('Start-Shell');
    expect(pick).not.toContain('Process');
    expect(files['install.ps1']).toContain('-NonInteractive -STA -ExecutionPolicy Bypass');
    expect(files['install.ps1']).toContain("DisplayVersion = '1.1'");
  });

  it('.cmd 안 한글 안내 = -EncodedCommand (UTF-16LE base64)', () => {
    const b64 = /-EncodedCommand ([A-Za-z0-9+/=]+)/.exec(files['install.cmd'])![1];
    const bin = atob(b64);
    let text = '';
    for (let i = 0; i < bin.length; i += 2) text += String.fromCharCode(bin.charCodeAt(i) | (bin.charCodeAt(i + 1) << 8));
    expect(text).toContain('압축 파일을 먼저 풀어 주세요');
    expect(encodedCommand('가A')).toBe(btoa('\x00\xacA\x00'));
  });

  it('압축 파일 = SP5-PC-Helper 폴더 하나에 여섯', async () => {
    const { unzipSync, strFromU8 } = await import('fflate');
    const got = unzipSync(await makePcHelperZip());
    expect(Object.keys(got).sort()).toEqual(Object.keys(files).map((n) => `SP5-PC-Helper/${n}`).sort());
    const open = got['SP5-PC-Helper/sp5-open.ps1'];
    // BOM 세 바이트 (EF BB BF) 그대로 - 글로 풀면 BOM은 떨어진다
    expect([...open.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(strFromU8(open)).toBe(files['sp5-open.ps1'].slice(1));
  });
});
