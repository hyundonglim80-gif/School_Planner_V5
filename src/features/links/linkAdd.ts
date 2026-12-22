// 🔗 링크 추가 = 그 항목에 이을 새 메모 쓰는 칸 (12-22 P110 사용자 요청 - '링크를 추가할 때 기본적으로 새 메모를 추가하는 창이 나오고
//   그 창에서 기존의 일정, 메모, 수업을 선택할 수 있는 버튼이 있어 그 버튼을 누르면 연결이 가능하게').
//   openLinkAdd({ sid, id }) - 일정·메모 카드·쓰는 칸, 수업 카드·N교시 수정 칸('lesson:날짜:교시'), 진도 차시('progress:진도:행')가 함께 쓴다.
//   새 메모 칸은 처음 저장하면 곧바로 그 항목에 잇는다(links/actions deliverLinkTo - 연결 창 '+ 새 메모 만들어 연결'과 같다).
//   칸 위 📌 일정 · 📝 메모 · 🏫 수업 단추 = 연결 창을 그 탭으로(openLinker - links/LinkToBar · 사용자 결정 카드 '고르기 단추를 셋으로').
// open.ts가 아니라 여기에 둔다 - 창 목록(app/windowList)이 부르는 open.ts는 data/select를 부르지 않는다(CLAUDE.md 2장).
import { docsNow } from '../../data/select';
import type { YMD } from '../../data/types';
import { openNotePanel } from '../notes/open';
import { linkKindOf, parseLessonLink, parseProgressLink } from './linkOps';
import type { LinkerTab, LinkWindowParams } from './open';

/**
 * 새 메모에 미리 달 날짜 - 일정·수업에서 열면 그 날(칸에서 빼거나 바꿀 수 있다), 메모·진도 차시는 없음
 * (연결 창 '+ 새 메모 만들어 연결'과 같다 - #90 · P91-2. 날짜가 없어도 이으면 잇는 쪽 날 메모 칸에 보인다 - P10-4)
 */
export function linkMemoDate(at: LinkWindowParams): YMD | null {
  const lesson = parseLessonLink(at.id);
  if (lesson) return lesson.date;
  if (parseProgressLink(at.id)) return null;
  const item = docsNow('items', at.sid)[at.id];
  return item && !item.deletedAt && linkKindOf(item) === 'event' ? (item.date ?? null) : null;
}

/** 🔗 링크 추가 - 그 항목에 이을 새 메모 칸 (같은 항목이면 그 탭 - notes/open sameNotePanel) */
export function openLinkAdd(at: LinkWindowParams) {
  openNotePanel({ sid: at.sid, date: linkMemoDate(at), linkTo: { sid: at.sid, id: at.id } });
}

/**
 * 칸 위 기존 것 고르기 단추 - 잇는 쪽마다 연결 창 탭이 다르다(수업 → 수업 없음, 진도 차시 → 메모만 - links/LinkerWindow 탭과 같게).
 * 메모에서 연 연결 창의 📘 진도표 탭은 창 안에서 고른다(단추는 사용자가 고른 셋)
 */
export function pickExistingTabs(id: string): LinkerTab[] {
  if (parseProgressLink(id)) return ['note'];
  if (parseLessonLink(id)) return ['event', 'note'];
  return ['event', 'note', 'lesson'];
}
