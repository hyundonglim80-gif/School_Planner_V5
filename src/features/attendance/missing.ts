// 📄 안 받은 서류 (P93-3) - 학급 화면 출석부 카드·하루 화면 담임 아침 줄이 함께 쓴다(출석부 창은 고치는 중인 것까지 따로 센다).
//   개인 공간 attendance에서 그 학급의 학년도 처음부터 오늘까지 - 옛 출결('모름')·미인정은 세지 않는다(domain/attendance paperMissing).
import { useMemo } from 'react';
import { useDocs } from '../../data/select';
import { usePersonalSpaceId } from '../../data/session';
import { missingPapers, type MissingPaper } from '../../domain/attendance';
import { academicYearOf, academicYearRange } from '../../domain/dateUtils';

const NONE: MissingPaper[] = [];

export function useMissingPapers(classId: string | null | undefined, today: string, year?: number): MissingPaper[] {
  const personal = usePersonalSpaceId();
  const docs = useDocs('attendance', personal);
  return useMemo(() => {
    if (!classId) return NONE;
    const [from, end] = academicYearRange(year ?? academicYearOf(today));
    return missingPapers(Object.values(docs), classId, from, today < end ? today : end);
  }, [docs, classId, today, year]);
}
