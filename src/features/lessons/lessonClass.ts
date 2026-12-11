// 수업 칸의 학급 (P79 - 수업 카드·N교시 수정 칸의 📷 사진·📊 학급 조사표 칩이 이 학급으로 연다).
//   칸 글자에 반이 있으면('5-2 과학') 그 학년도 명렬표의 그 반(교과 출결·🪑·🎯와 같은 셈 - 12-10부터 담임 모드도, 그 반 명렬표가 없으면 없음).
//   반이 없는 칸은 담임 도구를 쓰는 교사(담임 · (중등) 전담 + 담임)의 담임반 - 전담 + 담임은 시간표 창의 담임반,
//   담임은 학급 화면에서 고른 학급 → 그 학년도에 학생이 있는 첫 학급(자리표·출석부가 처음 고르는 것과 같다).
//   개인 공간에서만 (명렬표·조사표가 개인 공간에 있다). 과목은 조사표에 적는 모양(반을 뺀 과목 - EvalCreateForm과 같다).
import { useMemo } from 'react';
import { usePersonalSpaceId } from '../../data/session';
import { academicYearOf } from '../../domain/dateUtils';
import { classLabelOf } from '../../domain/roster';
import { normalizeSlotText, parseSlot } from '../../domain/teachingSlot';
import { useClasses, useHubClassId, type ClassItem } from '../class/classes';
import { useTeaching } from './teaching';

export interface LessonClass {
  cls: ClassItem;
  /** 조사표에 적는 과목 (반을 뺀 것 - '과학') */
  subject: string;
  /** 칸 글자에 적힌 반인가 (아니면 담임반) */
  fromSlot: boolean;
}

/** 그날 수업 칸 글자 → 그 수업의 학급 (없으면 null) */
export function useLessonClassOf(date: string, sid: string | null | undefined): (subjectText: string) => LessonClass | null {
  const { isClassUnit, showHomeroomTools, preset, mode } = useTeaching();
  const { classes } = useClasses();
  const hubClass = useHubClassId();
  const personal = usePersonalSpaceId();
  const inPersonal = !!sid && sid === personal;
  const year = academicYearOf(date);
  const homeroomLabel = mode.homeroomClass;
  return useMemo(() => {
    const ofYear = classes.filter((k) => k.year === year);
    const homeroom = !showHomeroomTools
      ? undefined
      : preset === 'subjectHomeroom'
        ? ofYear.find((k) => classLabelOf(k) === normalizeSlotText(homeroomLabel))
        : (ofYear.find((k) => k.id === hubClass) ?? ofYear.find((k) => k.students.length > 0));
    return (text: string) => {
      const t = text.trim();
      if (!inPersonal || !t) return null;
      // 칸 글자에 반이 적혔으면 교사 유형과 상관없이 그 반 (12-10 사용자 보고 - 담임 모드에서 '3-3' 수업의 📷가 담임반 4-1 사진을 열었다:
      //   담임은 반을 읽지 않고 늘 담임반으로 갔다). 그 반 명렬표가 없으면 없음 - 엉뚱한 반(담임반)을 열지 않는다.
      //   반 도구·교과 출결(fromSlot)은 전처럼 교과 모드에서만.
      const slot = parseSlot(t);
      if (slot.cls) {
        const cls = ofYear.find((k) => classLabelOf(k) === slot.cls);
        return cls ? { cls, subject: slot.subject, fromSlot: isClassUnit } : null;
      }
      return homeroom ? { cls: homeroom, subject: isClassUnit ? slot.subject : t, fromSlot: false } : null;
    };
  }, [classes, year, showHomeroomTools, preset, homeroomLabel, hubClass, inPersonal, isClassUnit]);
}
