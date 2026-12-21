import { describe, it, expect } from 'vitest';
import { SP5_APPROVAL, SPL5_ON } from './appSwitches';
import rules from '../../firestore.rules?raw';
import viteConfig from '../../vite.config.ts?raw';

describe('판 스위치 (P102)', () => {
  it('규칙 sp5Open()이 승인 받기 스위치와 맞다 - 화면만 열고 규칙이 막거나, 규칙만 열고 화면이 권한 화면을 띄우지 않게', () => {
    const block = rules.match(/function sp5Open\(\) \{([\s\S]*?)\n {4}\}/);
    expect(block).not.toBeNull();
    expect(block![1].trim()).toBe(`return ${!SP5_APPROVAL};`);
  });

  it('hasSp5() 맨 앞이 sp5Open() - 메일 확인된 계정만', () => {
    const block = rules.match(/function hasSp5\(\) \{([\s\S]*?)\n {4}\}/)![1];
    expect(block.trim().startsWith('return (sp5Open() && verifiedEmail())')).toBe(true);
  });

  it('vite.config가 같은 스위치로 맨 위 주소 고르기 표시를 정한다', () => {
    expect(viteConfig).toContain("from './src/domain/appSwitches.ts'");
    expect(viteConfig).toMatch(/SPL5_ON && \(mode === 'production'/);
  });

  it('값은 참·거짓 (다시 켤 때 이 파일만 바꾼다)', () => {
    expect(typeof SPL5_ON).toBe('boolean');
    expect(typeof SP5_APPROVAL).toBe('boolean');
  });
});
