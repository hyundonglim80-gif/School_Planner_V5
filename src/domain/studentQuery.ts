// 학생 찾기 글 하나 (P79 📷 학생 사진 창의 찾기 칸): 숫자만이면 번호, 아니면 이름(초성도 - hangul matchesName).
import { matchesName } from './hangul';

export function studentQueryMatches(st: { num: number; name: string }, query: string): boolean {
  const q = query.trim();
  if (!q) return true;
  if (/^\d+$/.test(q)) return st.num === Number(q);
  return matchesName(st.name, q);
}
