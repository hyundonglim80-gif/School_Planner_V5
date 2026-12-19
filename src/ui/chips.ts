// 칩 꼴 셋 (P93-8 보고서 디자인 4 - 단추 꼴 `ui/buttons`처럼 한 곳에서 정하고 chips.test가 지킨다).
//   라벨 칩 = 라벨 색 바탕(EventDoneChip - 라벨 색이 곧 뜻이라 그대로) · 교시 칩은 과목 색(domain/subjectColor).
//   정보 칩 = 적힌 것을 알리는 작은 칩(⏰ 알림 시각 · ☑ 체크 n/m) - 테두리 없이 옅은 바탕, 모서리는 라벨 칩과 같은 작은 모서리.
//   개수 배지 = 칸 제목 옆 숫자(일정 4 · 메모 3) - 회색 동그라미.
// 크기(글자·여백)도 담는다 - 같은 줄에 나란히 서는 칩이 높이가 같게.

/** 정보 칩 모양 (색은 아래 셋 가운데 하나를 붙인다) */
export const CHIP_INFO = 'inline-flex items-center gap-0.5 align-middle text-xs font-bold px-1.5 py-0.5 rounded leading-tight';
/** 정보 칩 색 - 보통 */
export const CHIP_GRAY = 'bg-slate-100 text-slate-600';
/** 정보 칩 색 - 켜짐(울릴 알림 등) */
export const CHIP_BLUE = 'bg-blue-50 text-blue-700';
/** 정보 칩 색 - 다 됨(체크 모두) */
export const CHIP_GREEN = 'bg-emerald-50 text-emerald-700';
/** 개수 배지 */
export const COUNT_BADGE = 'text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600';
/**
 * 출결 '출석' 켜짐 (P99-3 - 반 전체가 꽉 찬 초록이라 결석·지각이 묻혔다): 옅게 · 결석·지각 같은 예외만 진하게(꽉 찬 빨강 그대로).
 * 출석부 · 교과 출결 · 자리표 학생 카드가 함께 쓴다.
 */
export const PRESENT_ON = 'bg-emerald-50 text-emerald-700 border-emerald-200';
