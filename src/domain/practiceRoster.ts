// 따라 하기 연습용 가상 명렬표 (P70) - 설명서 '👣 따라 하기'의 둘째 날에서 받는다. 진짜 학생 정보 없이 연습하게 가짜 학생 25명.
//   이름은 모두 '가상'으로 시작한다 - 실제 사람 이름과 겹치지 않고, 연습 자료인 것이 명렬표·자리표·뽑기에서 늘 드러난다(7일째에 지울 때도 찾기 쉽다).
//   모양은 명렬표 ↓ CSV와 같다(ROSTER_CSV_HEADER - 학년도·학년·반 칸이 든 모양) - ↑ CSV가 그대로 읽어 3학년 2반을 만든다.
import { ROSTER_CSV_HEADER } from './roster';

/** 따라 하기 이야기의 학급 - 가상의 ○○초등학교 3학년 2반 */
export const PRACTICE_GRADE = 3;
export const PRACTICE_CLASS = 2;
export const PRACTICE_SIZE = 25;
export const PRACTICE_FILE = '연습용_가상_명렬표_3학년_2반.csv';

/** [이름, 성별] - 남녀가 번갈아 (이름 뒤 낱말은 자연에서) */
const STUDENTS: ReadonlyArray<readonly [string, '남' | '여']> = [
  ['가상하늘', '여'],
  ['가상바다', '남'],
  ['가상구름', '여'],
  ['가상나무', '남'],
  ['가상이슬', '여'],
  ['가상노을', '남'],
  ['가상새벽', '여'],
  ['가상들판', '남'],
  ['가상별빛', '여'],
  ['가상솔잎', '남'],
  ['가상봄비', '여'],
  ['가상산들', '남'],
  ['가상단풍', '여'],
  ['가상호수', '남'],
  ['가상햇살', '여'],
  ['가상시내', '남'],
  ['가상꽃잎', '여'],
  ['가상바람', '남'],
  ['가상달빛', '여'],
  ['가상언덕', '남'],
  ['가상물결', '여'],
  ['가상숲길', '남'],
  ['가상은하', '여'],
  ['가상폭포', '남'],
  ['가상새싹', '여'],
];

/** 특이사항 몇 줄 - 명렬표의 특이사항 칸·자리표 앞자리 고정을 연습할 거리 */
const NOTES: Readonly<Record<number, string>> = {
  4: '우유 알레르기 (가상)',
  12: '안경 - 앞자리 (가상)',
  19: '방과후 수업 (가상)',
};

/** 연습용 명렬표 표 (그 학년도로) - 첫 줄은 머리말 */
export function practiceRosterRows(year: number): string[][] {
  return [
    [...ROSTER_CSV_HEADER],
    ...STUDENTS.map(([name, gender], i) => [String(year), String(PRACTICE_GRADE), String(PRACTICE_CLASS), String(i + 1), name, gender, '재학', NOTES[i + 1] ?? '', '']),
  ];
}
