import { describe, expect, it } from 'vitest';
import { neisBytes } from './neisBytes';

describe('생기부 바이트 (P93-6)', () => {
  it('한글 3 · 영문·숫자·빈칸 1', () => {
    expect(neisBytes('성실함')).toBe(9);
    expect(neisBytes('AI 2개')).toBe(1 + 1 + 1 + 1 + 3);
    expect(neisBytes('')).toBe(0);
  });
  it('줄바꿈 2 (\\r\\n도 2)', () => {
    expect(neisBytes('가\n나')).toBe(8);
    expect(neisBytes('가\r\n나')).toBe(8);
  });
  it('라벨 줄과 앞뒤 빈 줄은 세지 않는다', () => {
    expect(neisBytes('#생기부#\n\n가\n\n')).toBe(3);
    expect(neisBytes('가\n#행특# #1학기#')).toBe(3);
  });
});
