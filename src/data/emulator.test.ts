import { describe, it, expect } from 'vitest';
import { emulatorEmail, USING_EMULATOR } from './emulator';

describe('에뮬레이터', () => {
  it('테스트·운영 빌드에서는 붙지 않는다', () => {
    expect(USING_EMULATOR).toBe(false);
  });

  it('?as=2|3|5 로 seed 계정을 고른다 (V4와 같은 계정)', () => {
    expect(emulatorEmail('')).toBe('teacher@example.com');
    expect(emulatorEmail('?as=2')).toBe('teacher2@example.com');
    expect(emulatorEmail('?as=3')).toBe('teacher3@example.com');
    expect(emulatorEmail('?as=5')).toBe('admin.schoolplanner@gmail.com');
    expect(emulatorEmail('?as=9')).toBe('teacher@example.com');
    expect(emulatorEmail('?as=new-p227-1')).toBe('new-p227-1@example.com'); // 점검이 만든 새 계정 (P22-7)
    expect(emulatorEmail('?as=new-A B')).toBe('teacher@example.com');
  });
});
