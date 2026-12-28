// 🔗 연결 (12-28 사용자 - '링크 추가'를 '연결'로. 옛 P110 '링크를 추가할 때 기본적으로 새 메모를 추가하는 창이 나오고
//   그 창에서 기존의 일정, 메모, 수업을 선택할 수 있는 버튼').
//   openLinkAdd({ sid, id }) - 일정·메모 카드·쓰는 칸, 수업 카드·N교시 수정 칸('lesson:날짜:교시'), 진도 차시('progress:진도:행')가 함께 쓴다.
//   누르면 환경설정 '연결을 누르면'(common.linkFirst - domain/linkFirst)이 먼저 열린다: 새 메모(기본) · 새 일정 · 수업 고르기 · 고르는 창.
//   새 메모·새 일정 칸은 처음 저장하면 곧바로 그 항목에 잇는다(links/actions deliverLinkTo - 연결 창 '+ 새 메모 만들어 연결'과 같다).
//   칸 위 띠(links/LinkToBar) = 다른 새 것(📌 새 일정 / 📝 새 메모) + '기존 것 고르기' 📌 일정 · 📝 메모 · 🏫 수업(연결 창을 그 탭으로).
// open.ts가 아니라 여기에 둔다 - 창 목록(app/windowList)이 부르는 open.ts는 data/select를 부르지 않는다(CLAUDE.md 2장).
import { useCommonSettings } from '../../app/prefs';
import { todayStr } from '../../domain/dateUtils';
import type { LinkFirst } from '../../domain/linkFirst';
import { docsNow } from '../../data/select';
import type { YMD } from '../../data/types';
import { openEventPanel } from '../events/open';
import { openNotePanel } from '../notes/open';
import { linkKindOf, parseLessonLink, parseProgressLink, type LinkKind } from './linkOps';
import { openLinkChoose, openLinker, type LinkerTab, type LinkWindowParams } from './open';

/** 잇는 쪽 항목 (일정·메모 - 수업·진도 차시면 undefined) */
function itemOf(at: LinkWindowParams) {
  if (parseLessonLink(at.id) || parseProgressLink(at.id)) return undefined;
  const item = docsNow('items', at.sid)[at.id];
  return item && !item.deletedAt ? item : undefined;
}

/**
 * 새 메모에 미리 달 날짜 - 일정·수업에서 열면 그 날(칸에서 빼거나 바꿀 수 있다), 메모·진도 차시는 없음
 * (연결 창 '+ 새 메모 만들어 연결'과 같다 - #90 · P91-2. 날짜가 없어도 이으면 잇는 쪽 날 메모 칸에 보인다 - P10-4)
 */
export function linkMemoDate(at: LinkWindowParams): YMD | null {
  const lesson = parseLessonLink(at.id);
  if (lesson) return lesson.date;
  const item = itemOf(at);
  return item && linkKindOf(item) === 'event' ? (item.date ?? null) : null;
}

/** 새 일정 날짜 - 일정·수업은 그 날, 날짜를 단 메모는 그 날, 그 밖은 오늘 (일정은 날짜가 늘 있다) */
export function linkEventDate(at: LinkWindowParams): YMD {
  const lesson = parseLessonLink(at.id);
  if (lesson) return lesson.date;
  return itemOf(at)?.date ?? todayStr();
}

/** 이 자리에서 새로 만들어 이을 수 있는 것 - 진도 차시는 메모만(진도 쪽 그 행에만 적는다 - P10-4) */
export function newKindsFor(id: string): LinkKind[] {
  return parseProgressLink(id) ? ['note'] : ['note', 'event'];
}

/**
 * 기존 것 고르기 단추 - 잇는 쪽마다 연결 창 탭이 다르다(수업 → 수업 없음, 진도 차시 → 메모만 - links/LinkerWindow 탭과 같게).
 * 메모에서 연 연결 창의 📘 진도표 탭은 창 안에서 고른다(단추는 사용자가 고른 셋)
 */
export function pickExistingTabs(id: string): LinkerTab[] {
  if (parseProgressLink(id)) return ['note'];
  if (parseLessonLink(id)) return ['event', 'note'];
  return ['event', 'note', 'lesson'];
}

/** 연결 단추가 먼저 열 것 - 고른 것을 이 자리에서 이을 수 없으면(수업 → 수업, 진도 차시 → 일정·수업) 새 메모 */
export function linkFirstFor(id: string, want: LinkFirst): LinkFirst {
  if (want === 'event' && !newKindsFor(id).includes('event')) return 'note';
  if (want === 'lesson' && !pickExistingTabs(id).includes('lesson')) return 'note';
  return want;
}

/** 그 항목에 이을 새 메모·새 일정 칸 (같은 항목이면 그 탭 - notes/open sameNotePanel · events/open sameEventPanel). 연 창의 key */
export function openLinkNew(at: LinkWindowParams, kind: LinkKind): number | undefined {
  const linkTo = { sid: at.sid, id: at.id };
  if (kind === 'event' && newKindsFor(at.id).includes('event')) return openEventPanel({ sid: at.sid, date: linkEventDate(at), linkTo });
  return openNotePanel({ sid: at.sid, date: linkMemoDate(at), linkTo });
}

/** 🔗 연결 - 환경설정 '연결을 누르면'이 고른 것을 연다 */
export function openLinkAdd(at: LinkWindowParams) {
  const first = linkFirstFor(at.id, useCommonSettings.getState().linkFirst);
  if (first === 'lesson') openLinker({ sid: at.sid, id: at.id, tab: 'lesson' });
  else if (first === 'choose') openLinkChoose(at);
  else openLinkNew(at, first);
}
