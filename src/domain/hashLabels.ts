// 메모·기록 글의 첫 줄·마지막 줄 '@라벨' (V4 lib/hashLabels.ts - 첫 줄은 V4 2026-10-07 사용자 요청) - 순수 셈.
// 기호는 '@'(12-03 메모 요청 #215 - 처음엔 V4 그대로 '#'). 이름(hashLabels·data-hash-*)은 단축키·점검이 쓰는 자리라 그대로 둔다.
// 저장할 때 첫 줄이나 마지막 줄(비지 않은 줄)이 '@이름'들로만 되어 있으면(띄어쓰기·쉼표·슬래시로 여럿, 예 '@111 @555', '@111, @555/@777') 그 이름들을 라벨로 붙이고
// 그 줄을 글에서 지운다 - 남겨 두면 칩으로 뗀 라벨이 다시 저장할 때 또 붙는다.
// '#26040305'(숫자 8자리)는 학생 태그(V4 lib/studentTag)라 라벨로 보지 않고 그 줄에 남긴다('@라벨'과 한 줄에 있어도 된다).
// 줄을 지우고 나서 글이 비면 그대로 둔다(글이 비면 안 되므로).
// 다만 메모에 글 말고도 남는 것(제목·첨부·표)이 있으면 `emptyOk` - 글이 '@업무-출장' 한 줄뿐이어도 라벨로 떼고 글은 빈다(10-19 사용자 보고).
// 쓰는 칸의 '@이름' 학생 목록(domain/studentTag findMention)과 기호가 같다 - 맞는 학생이 없는 라벨 줄에서는 목록을 띄우지 않는다(NotePanel `isLabelLine`).

/** 라벨 이름 길이 한도 */
export const HASH_LABEL_MAX = 20;
/** 라벨 줄의 기호 */
export const LABEL_MARK = '@';
const STUDENT_TAG = /^#\d{8}$/;
/** 이름 끝에서 떼는 문장 부호 */
const TRAILING_PUNCT = /[.,!?;:…·、。，！？)\]}'"]+$/u;

export interface HashLabelResult {
  /** 줄을 지운(또는 학생 태그만 남긴) 글. 라벨이 없으면 받은 글 그대로 */
  text: string;
  /** 붙일 라벨 이름 (첫 줄 → 마지막 줄 차례, 중복 없이) */
  names: string[];
}

/** 한 줄 → '@이름'들(+ 학생 태그)뿐이면 { names, keep(학생 태그) }, 아니면 null */
function parseHashLine(line: string): { names: string[]; keep: string[] } | null {
  // 띄어쓰기·쉼표·슬래시로 가른다 ('@AAA, @BBB/@CCC')
  const tokens = line.trim().split(/[\s,，、/]+/).filter(Boolean);
  if (!tokens.every((t) => t.startsWith(LABEL_MARK) || STUDENT_TAG.test(t))) return null;
  const names: string[] = [];
  const keep: string[] = [];
  for (const t of tokens) {
    if (STUDENT_TAG.test(t)) {
      keep.push(t);
      continue;
    }
    const name = t.slice(1).replace(TRAILING_PUNCT, '').slice(0, HASH_LABEL_MAX).trim();
    // '@' 만 있거나 문장 부호뿐인 것이 끼어 있으면 라벨 줄로 보지 않는다
    if (!name || name.includes(LABEL_MARK)) return null;
    if (!names.includes(name)) names.push(name);
  }
  return names.length > 0 ? { names, keep } : null;
}

/** 한 줄이 '@이름'들로만 된 라벨 줄인가 (첫·마지막 줄이 아니어도 - 쓰는 칸 학생 목록이 라벨을 적는 줄을 알아본다) */
export function isLabelLine(line: string): boolean {
  return parseHashLine(line) !== null;
}

/** 글 → 첫 줄·마지막 줄의 '@라벨'과 그것을 뗀 글 */
export function takeHashLabels(text: string, opts: { emptyOk?: boolean } = {}): HashLabelResult {
  const none = { text, names: [] };
  const lines = String(text || '').split('\n');
  const filled = lines.map((l, i) => (l.trim() ? i : -1)).filter((i) => i >= 0);
  if (filled.length < (opts.emptyOk ? 1 : 2)) return none;
  const targets = [...new Set([filled[0], filled[filled.length - 1]])];
  const names: string[] = [];
  const out = [...lines];
  for (const i of targets) {
    const hit = parseHashLine(lines[i]);
    if (!hit) continue;
    for (const n of hit.names) if (!names.includes(n)) names.push(n);
    out[i] = hit.keep.length > 0 ? hit.keep.join(' ') : '\u0000';
  }
  if (names.length === 0) return none;
  const kept = out.filter((l) => l !== '\u0000');
  // 줄을 지우고 나니 글이 비면(라벨 줄만 있었다) 그대로
  if (!kept.some((l) => l.trim())) return opts.emptyOk ? { text: '', names } : none;
  // 지운 첫 줄 뒤의 빈 줄, 끝의 빈 줄도 정리한다
  return { text: kept.join('\n').replace(/^\s*\n/, '').replace(/\s+$/, ''), names };
}
