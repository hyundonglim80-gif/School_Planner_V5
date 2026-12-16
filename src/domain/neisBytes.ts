// 생기부(나이스) 바이트 세기 (P93-6 12-16 - 교사 관점 추천 기능 4). 학생 칩이 붙은 메모 쓰는 칸에 '생기부 n바이트'.
// 나이스 셈: 한글·한자·특수 문자 3바이트 · 영문·숫자·빈칸·문장 부호(ASCII) 1바이트 · 줄바꿈 2바이트.
// 라벨만 적은 줄('#이름#')은 저장할 때 떼는 줄이라 세지 않는다.

const LABEL_LINE = /^\s*(#[^#\n]+#\s*)+$/;

/** 나이스 기준 바이트 (줄바꿈 \r\n·\n = 2) */
export function neisBytes(text: string): number {
  const lines = String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((l) => !LABEL_LINE.test(l));
  // 앞뒤 빈 줄은 붙여 넣을 때 빠진다
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  let n = Math.max(0, lines.length - 1) * 2;
  for (const line of lines) {
    for (const ch of line) n += (ch.codePointAt(0) ?? 0) < 0x80 ? 1 : 3;
  }
  return n;
}
