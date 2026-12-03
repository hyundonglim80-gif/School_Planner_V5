// 메모·기록 글의 첫 줄·마지막 줄 '#라벨#' (V4 lib/hashLabels.ts - 첫 줄은 V4 2026-10-07 사용자 요청) - 순수 셈.
// 기호(12-03 메모 요청 #219): 이름 앞뒤를 '#'로 감싼다 '#회의#'. 처음엔 V4 그대로 '#회의', #215에 '@회의', #219에 지금 꼴 -
//   '#글'(한쪽만) = 글로 남아 검색 · '#이름#' = 라벨 만들기 · '@이름' = 학생 이름(domain/studentTag) · '@26040305' = 학생 번호.
//   이름(hashLabels·data-hash-*)은 단축키·점검이 쓰는 자리라 그대로 둔다.
// 저장할 때 첫 줄이나 마지막 줄(비지 않은 줄)이 '#이름#'들로만 되어 있으면(띄어쓰기·쉼표·슬래시로 여럿, 예 '#111# #555#', '#111#, #555#/#777#') 그 이름들을 라벨로 붙이고
// 그 줄을 글에서 지운다 - 남겨 두면 칩으로 뗀 라벨이 다시 저장할 때 또 붙는다. 감싸므로 이름에 빈칸이 들어도 된다('#회의 자료#').
// 다만 쉼표는 이름에 들지 않는다(12-03 메모 요청 #221): '#000, #000'은 쉼표 앞까지가 낱말 하나인 '#글' 둘(검색) - '#000, #'를 이름 '000,'인 라벨로 읽지 않는다.
// '@26040305'(숫자 8자리)는 학생 태그(domain/studentTag)라 라벨로 보지 않고 그 줄에 남긴다('#라벨#'과 한 줄에 있어도 된다).
// 줄을 지우고 나서 글이 비면 그대로 둔다(글이 비면 안 되므로).
// 다만 메모에 글 말고도 남는 것(제목·첨부·표)이 있으면 `emptyOk` - 글이 '#업무-출장#' 한 줄뿐이어도 라벨로 떼고 글은 빈다(10-19 사용자 보고).

/** 라벨 이름 길이 한도 */
export const HASH_LABEL_MAX = 20;
/** '#이름#' 하나 - 이름 안에는 '#'과 쉼표(#221 - 쉼표 앞에서 '#글'이 끝난다)를 쓸 수 없다 */
const LABEL_TOKEN = /#([^#,，、\n]*)#/g;
const STUDENT_TAG = /^@\d{8}$/;
/** 라벨 사이·끝에 둘 수 있는 것 - 빈칸·쉼표·슬래시와 문장 끝 부호 ('#회의#, #업무#.') */
const GAP = /[\s,，、/·.!?;:…。！？]+/u;

export interface HashLabelResult {
  /** 줄을 지운(또는 학생 태그만 남긴) 글. 라벨이 없으면 받은 글 그대로 */
  text: string;
  /** 붙일 라벨 이름 (첫 줄 → 마지막 줄 차례, 중복 없이) */
  names: string[];
}

/** 한 줄 → '#이름#'들(+ 학생 태그)뿐이면 { names, keep(학생 태그) }, 아니면 null */
function parseHashLine(line: string): { names: string[]; keep: string[] } | null {
  const names: string[] = [];
  let empty = false;
  const rest = line.replace(LABEL_TOKEN, (_, inner: string) => {
    const name = inner.trim().slice(0, HASH_LABEL_MAX).trim();
    // '##'·'# #'처럼 이름이 빈 것이 끼어 있으면 라벨 줄로 보지 않는다
    if (!name) empty = true;
    else if (!names.includes(name)) names.push(name);
    return ' ';
  });
  if (empty || names.length === 0) return null;
  // 라벨을 걷고 남은 것은 학생 태그뿐이어야 한다 (글이 섞인 줄 '#회의# 했다'·한쪽만 '#회의'는 글)
  const keep = rest.split(GAP).filter(Boolean);
  if (!keep.every((t) => STUDENT_TAG.test(t))) return null;
  return { names, keep };
}

/** 글 → 첫 줄·마지막 줄의 '#라벨#'과 그것을 뗀 글 */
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
