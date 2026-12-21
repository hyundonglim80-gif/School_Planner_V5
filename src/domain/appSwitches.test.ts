import { describe, it, expect } from 'vitest';
import { SP5_APPROVAL, SPL5_DEFAULT } from './appSwitches';
import rules from '../../firestore.rules?raw';
import viteConfig from '../../vite.config.ts?raw';

describe('판 스위치 (P102 · P104)', () => {
  it('규칙 sp5Open()이 승인 받기 스위치와 맞다 - 화면만 열고 규칙이 막거나, 규칙만 열고 화면이 권한 화면을 띄우지 않게', () => {
    const block = rules.match(/function sp5Open\(\) \{([\s\S]*?)\n {4}\}/);
    expect(block).not.toBeNull();
    expect(block![1].trim()).toBe(`return ${!SP5_APPROVAL};`);
  });

  it('hasSp5() 맨 앞이 sp5Open() - 메일 확인된 계정만', () => {
    const block = rules.match(/function hasSp5\(\) \{([\s\S]*?)\n {4}\}/)![1];
    expect(block.trim().startsWith('return (sp5Open() && verifiedEmail())')).toBe(true);
  });

  it('SPL5 켜기·끄기 설정(sharedConfig/appSwitches)은 누구나 읽고 슈퍼만 쓴다 (P104 - 로그인 전·SPL5도 읽는다)', () => {
    const block = rules.match(/match \/sharedConfig\/\{doc\} \{([\s\S]*?)\n {4}\}/)![1];
    expect(block).toContain("allow read: if hasSp5() || doc == 'appSwitches';");
    expect(block).toContain("allow create, update: if doc == 'appSwitches' && isSuper() && appSwitchesOk();");
    expect(block).toMatch(/!\(doc in \['initialSettings', 'appSwitches'\]\) && isAdmin\(\)/);
  });

  it('맨 위 주소 고르기 표시는 운영 SP5 앱 파일에 늘 (P104 - SPL5 켜짐은 앱이 적어 둔 이 기기 값으로 머리 스크립트가 본다)', () => {
    expect(viteConfig).not.toContain('appSwitches');
    expect(viteConfig).toMatch(/\.\.\.\(mode === 'production' \|\| \(mode === 'emu' && process\.env\.SP5_ROUTE === '1'\) \? \[routeMeta\] : \[\]\)/);
  });

  it('값은 참·거짓 (승인은 이 파일만 바꾼다 · SPL5는 아직 고른 적이 없을 때의 값)', () => {
    expect(typeof SPL5_DEFAULT).toBe('boolean');
    expect(typeof SP5_APPROVAL).toBe('boolean');
  });
});
