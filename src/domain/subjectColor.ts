// 과목 색 (P93-5 12-16 사용자 결정 카드 '과목마다 같은 색' - 옛 '교시 색 막대'(1교시 파랑·2교시 초록 …)를 바꿈).
// 같은 과목은 어느 교시·어느 날이든 같은 색 - 교시 칩과 카드 왼쪽 막대. 과목이 없는 교시는 회색.
// 자주 쓰는 과목은 정해 둔 색(서로 다르게), 그 밖은 과목 이름으로 고른 색(늘 같은 색).
// Tailwind 클래스는 통째로 적는다(이어 붙이면 만들지 않는다) · 어두운 화면은 theme.css가 같은 이름을 바꾼다.

export interface SubjectColor {
  /** 색 이름 'rose' (점검·data-*) */
  name: string;
  /** 교시 칩 (바탕·글자·테) */
  chip: string;
  /** 카드 왼쪽 막대 */
  bar: string;
}

export const SUBJECT_COLORS: readonly SubjectColor[] = [
  { name: 'rose', chip: 'bg-rose-50 text-rose-700 border-rose-200', bar: 'border-l-rose-400' },
  { name: 'cobalt', chip: 'bg-cobalt-50 text-cobalt-700 border-cobalt-200', bar: 'border-l-cobalt-400' },
  { name: 'amber', chip: 'bg-amber-50 text-amber-700 border-amber-200', bar: 'border-l-amber-400' },
  { name: 'emerald', chip: 'bg-emerald-50 text-emerald-700 border-emerald-200', bar: 'border-l-emerald-400' },
  { name: 'violet', chip: 'bg-violet-50 text-violet-700 border-violet-200', bar: 'border-l-violet-400' },
  { name: 'orange', chip: 'bg-orange-50 text-orange-700 border-orange-200', bar: 'border-l-orange-400' },
  { name: 'teal', chip: 'bg-teal-50 text-teal-700 border-teal-200', bar: 'border-l-teal-400' },
  { name: 'pink', chip: 'bg-pink-50 text-pink-700 border-pink-200', bar: 'border-l-pink-400' },
  { name: 'indigo', chip: 'bg-indigo-50 text-indigo-700 border-indigo-200', bar: 'border-l-indigo-400' },
  { name: 'lime', chip: 'bg-lime-50 text-lime-700 border-lime-200', bar: 'border-l-lime-400' },
  { name: 'cyan', chip: 'bg-cyan-50 text-cyan-700 border-cyan-200', bar: 'border-l-cyan-400' },
];

/** 과목이 없는 교시 */
export const NO_SUBJECT_COLOR: SubjectColor = { name: 'slate', chip: 'bg-slate-50 text-slate-700 border-slate-200', bar: 'border-l-slate-400' };

const byName = (name: string) => SUBJECT_COLORS.find((c) => c.name === name) ?? NO_SUBJECT_COLOR;

/** 자주 쓰는 과목 (초·중등) - 앞 글자로 맞춘다('국어(듣기)'·'수학익힘'도) */
const KNOWN: readonly [string, string][] = [
  ['국어', 'rose'],
  ['수학', 'cobalt'],
  ['사회', 'amber'],
  ['역사', 'amber'],
  ['과학', 'emerald'],
  ['영어', 'violet'],
  ['체육', 'orange'],
  ['음악', 'teal'],
  ['미술', 'pink'],
  ['도덕', 'indigo'],
  ['바른', 'indigo'],
  ['실과', 'lime'],
  ['기술', 'lime'],
  ['가정', 'lime'],
  ['정보', 'cyan'],
  ['창체', 'cyan'],
  ['창의', 'cyan'],
  ['슬기', 'emerald'],
  ['즐거', 'orange'],
];

/** 색을 고를 과목 이름 - 앞뒤 빈칸·반 이름('5-2 과학'의 '5-2')을 걷는다 */
export function subjectKey(subject: string | null | undefined): string {
  const s = String(subject ?? '').trim();
  return s.replace(/^\d+\s*[-–]\s*\d+\s+/, '').trim();
}

/** 과목의 색 - 같은 과목은 늘 같은 색, 빈 과목은 회색 */
export function subjectColor(subject: string | null | undefined): SubjectColor {
  const key = subjectKey(subject);
  if (!key) return NO_SUBJECT_COLOR;
  const known = KNOWN.find(([head]) => key.startsWith(head));
  if (known) return byName(known[1]);
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return SUBJECT_COLORS[h % SUBJECT_COLORS.length];
}
