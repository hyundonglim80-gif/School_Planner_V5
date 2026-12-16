// 하루 화면(·한눈에 하루 칸)의 큰 칸 - 수업 · 일정 · 메모 (P93-8 보고서 디자인 5 '상자 안 상자 줄이기').
// 큰 칸은 테두리·그림자·바탕 없이 제목 줄 아래 가는 줄만 - 카드(테두리 + 그림자)만 상자로 보여 카드가 또렷해진다.
// 여백은 카드가 테두리에 걸쳐 내미는 것(위 -top-3 묶음 · 왼쪽 ▲▼ 손잡이)이 잘리지 않을 만큼만 남긴다.

/** 큰 칸 둘레 */
export const DAY_PANEL = 'px-1.5 sm:px-2 py-2';
/** 제목 줄 아래 나눔 줄 (접혔을 때도 - 제목만 남아도 칸 자리가 보인다) */
export const DAY_PANEL_HEAD = 'pb-2 border-b border-slate-200';
/** 빈 칸 안내 한 모양 (P93-8 보고서 디자인 6) - 회색 글 한 줄 + 할 일 단추가 있으면 그 뒤에. 수업·일정·메모 칸이 같다 */
export const EMPTY_LINE = 'flex flex-wrap items-center gap-2 py-2 text-xs text-slate-500';
