// 창 등록 한 곳 (DESIGN 7-2). 창을 만드는 세션이 여기에 한 줄씩 더한다 - ⋮ 구역·학급 도구·수업 머리줄은 MENU.md대로.
import { EVENT_PANEL, sameEventPanel, type EventPanelParams } from '../features/events/open';
import { LINK_VIEWER, LINKER, sameLinkWindow, type LinkWindowParams } from '../features/links/open';
import { DAY_NOTES, NOTE_PANEL, sameDayNotes, sameNotePanel, type DayNotesParams, type NotePanelParams } from '../features/notes/open';
import { LESSON_PANEL, sameLessonPanel, type LessonPanelParams } from '../features/lessons/open';
import type { WeeklyGuideParams } from '../features/weeklyGuide/WeeklyGuideWindow';
import type { BackupParams } from '../features/backup/open';
import type { PrintParams } from '../features/print/types';
import type { HelpParams } from '../features/help/HelpWindow';
import type { NewYearParams } from '../features/newYear/NewYearWindow';
import { SCHOOL_EVENT_WINDOW, type SchoolEventParams } from '../features/school/open';
import { GCAL_EVENT_WINDOW, type GcalEventParams } from '../features/gcal/open';
import { ATTENDANCE_PANEL, type AttendancePanelParams } from '../features/attendance/open';
import { NOTICE_PANEL, sameNoticePanel, type NoticePanelParams } from '../features/notices/open';
import { SUBJECT_ATT_CELL, SUBJECT_ATT_SUMMARY, sameSubjectCell, type SubjectAttendanceCellParams, type SubjectAttendanceSummaryParams } from '../features/subjectAttendance/open';
import { SEATING_WINDOW, type SeatingParams } from '../features/seating/open';
import { CLASS_PHOTOS, type ClassPhotosParams } from '../features/photos/open';
import { STUDENT_RECORD, type StudentRecordParams } from '../features/studentRecord/open';
import { EVAL_OVERVIEW, EVAL_WINDOW, sameEvalWindow, type EvalOverviewParams, type EvaluationParams } from '../features/evaluations/open';
import { CHAT_WINDOW, type ChatParams } from '../features/chat/open';
import { LITE } from '../data/lite';
import { runShortcut } from './keys';
import { closeAllWindows, openWindow, registerWindow } from './windows';

// 쓰는 칸 (오른쪽 줄 - 어느 화면에서나 같은 칸)
registerWindow<EventPanelParams>({
  id: EVENT_PANEL,
  title: '일정',
  icon: '📅',
  kind: 'panel',
  help: 'event-add',
  sameAs: sameEventPanel,
  load: () => import('../features/events/EventPanel'),
});
registerWindow<NotePanelParams>({
  id: NOTE_PANEL,
  title: '메모',
  icon: '📝',
  kind: 'panel',
  help: 'journal',
  sameAs: sameNotePanel,
  load: () => import('../features/notes/NotePanel'),
});

// 수업 수정 칸 'N교시 수정' (P6-1) - 주간 수업 줄·링크 보기·검색에서 (하루 화면은 카드 자리에서 바로 고친다)
registerWindow<LessonPanelParams>({
  id: LESSON_PANEL,
  title: '수업',
  icon: '⏰',
  kind: 'panel',
  help: 'detail-popup',
  sameAs: sameLessonPanel,
  load: () => import('../features/lessons/LessonPanel'),
});

// 📋 출석부 (P7-2) - 쓰는 칸 하나(다시 열면 그 날·학급으로). 하루 수업 머리줄·학급 도구 카드·단축키 '출석부'. 담임 도구(전담은 숨긴다)
registerWindow<AttendancePanelParams>({
  id: ATTENDANCE_PANEL,
  title: '출석부',
  icon: '📋',
  kind: 'panel',
  classTool: true,
  lessonHeader: true,
  show: ({ homeroom }) => homeroom,
  help: 'attendance',
  sameAs: () => true,
  load: () => import('../features/attendance/AttendancePanel'),
});

// 📢 알림장 (P7-2) - 쓰는 칸, 공간마다 하나(칸을 연 공간에 저장). 하루 수업 머리줄·학급 도구 카드·단축키 '알림장 모아 보기'. 담임 도구
registerWindow<NoticePanelParams>({
  id: NOTICE_PANEL,
  title: '알림장',
  icon: '📢',
  kind: 'panel',
  classTool: true,
  lessonHeader: true,
  show: ({ homeroom }) => homeroom,
  help: 'notice',
  sameAs: sameNoticePanel,
  load: () => import('../features/notices/NoticePanel'),
});

// 🙋 교과 출결 (P7-2) - 교과 모드 하루 수업 칸의 🙋 = 그 반·그 교시 쓰는 칸 / 누계 창 = 학급 도구 카드·단축키 '교과 출결 누계'
registerWindow<SubjectAttendanceCellParams>({
  id: SUBJECT_ATT_CELL,
  title: '교과 출결',
  icon: '🙋',
  kind: 'panel',
  help: 'subject-attendance',
  sameAs: sameSubjectCell,
  load: () => import('../features/subjectAttendance/SubjectAttendancePanel'),
});
registerWindow<SubjectAttendanceSummaryParams | undefined>({
  id: SUBJECT_ATT_SUMMARY,
  title: '교과 출결 누계',
  icon: '🙋',
  kind: 'side',
  classTool: true,
  show: ({ classUnit }) => classUnit,
  help: 'subject-attendance',
  load: () => import('../features/subjectAttendance/SubjectAttendanceWindow'),
});

// 🪑 자리표 (P7-3) - 학급 도구 카드 🪑·🎯, 하루 수업 머리줄 🎯 뽑기(담임 - DayLessons), 교과 모드 교시 카드의 반 도구, 단축키 '자리표'·'발표자 뽑기 (자리표)'.
//   창은 하나 - 다시 열면 그 탭을 보이고 학급·뽑기 칸을 맞춘다(features/seating/open)
registerWindow<SeatingParams | undefined>({
  id: SEATING_WINDOW,
  title: '자리표',
  icon: '🪑',
  kind: 'side',
  classTool: true,
  help: 'seating',
  load: () => import('../features/seating/SeatingWindow'),
});

// 📷 학생 사진 (P79) - 수업 카드에 올리면 뜨는 📷·N교시 수정 칸 '📷 사진'이 그 수업의 학급으로(교과 모드 반·담임반 - features/lessons/lessonClass).
//   창은 하나 - 다시 열면 그 탭을 보이고 학급을 맞춘다(features/photos/open)
registerWindow<ClassPhotosParams | undefined>({
  id: CLASS_PHOTOS,
  title: '학생 사진',
  icon: '📷',
  kind: 'side',
  help: 'class-cell',
  load: () => import('../features/photos/ClassPhotosWindow'),
});

// 📊 조사표 (P7-4) - 하루 수업 칸 📊n(그 교시)·기록 칸 머리 📊(기록 칸)·주간·월간·년간 📊 n(그날 전체)·자리표 학생 칸·조사표 모아 보기·학생 기록·검색.
//   같은 공간·날·자리면 그 탭 (features/evaluations/open)
registerWindow<EvaluationParams>({
  id: EVAL_WINDOW,
  title: '조사표',
  icon: '📊',
  kind: 'side',
  help: 'evaluation',
  sameAs: sameEvalWindow,
  load: () => import('../features/evaluations/EvaluationWindow'),
});
// 📊 조사표 모아 보기 (P7-4) - 학급 도구 카드·단축키 '조사표 모아 보기'
registerWindow<EvalOverviewParams | undefined>({
  id: EVAL_OVERVIEW,
  title: '조사표 모아 보기',
  icon: '📊',
  kind: 'side',
  classTool: true,
  help: 'evaluation',
  load: () => import('../features/evaluations/EvalOverviewWindow'),
});
// 🧑‍🎓 학생 기록(누가기록) (P7-4) - 학급 화면 학생 이름·도구 카드, 자리표 학생 칸, 단축키
registerWindow<StudentRecordParams | undefined>({
  id: STUDENT_RECORD,
  title: '학생 기록(누가기록)',
  icon: '🧑‍🎓',
  kind: 'side',
  classTool: true,
  help: 'student-record',
  load: () => import('../features/studentRecord/StudentRecordWindow'),
});

// 그날 메모 보기 (P5-1) - 주간·월간·년간 날짜 옆 📝 n
registerWindow<DayNotesParams>({
  id: DAY_NOTES,
  title: '그날 메모',
  icon: '📝',
  kind: 'side',
  help: 'badges',
  sameAs: sameDayNotes,
  load: () => import('../features/notes/DayNotesWindow'),
});

// 링크 (P4-3) - 쓰는 칸의 '🔗 링크 추가'·카드의 '🔗 n'에서 연다. 같은 항목이면 그 탭
registerWindow<LinkWindowParams>({
  id: LINKER,
  title: '링크 연결',
  icon: '🔗',
  kind: 'side',
  help: 'links',
  sameAs: sameLinkWindow,
  load: () => import('../features/links/LinkerWindow'),
});
registerWindow<LinkWindowParams>({
  id: LINK_VIEWER,
  title: '연결된 데이터',
  icon: '📑',
  kind: 'side',
  help: 'link-viewer',
  sameAs: sameLinkWindow,
  load: () => import('../features/links/LinkViewerWindow'),
});

// 머리줄 🔍 검색 (P5-4) - 단축키 'search'
registerWindow({
  id: 'search',
  title: '검색',
  icon: '🔍',
  kind: 'side',
  help: 'search',
  load: () => import('../features/search/SearchWindow'),
});

// 📋 클립보드 = 창 칸의 탭 하나 (P47-1 11-19 - 왼쪽 클립보드 칸을 없앰). 단축키 'clipboard'는 열기/닫기(features/clipboard/capture toggleClipboard)
registerWindow({
  id: 'clipboard',
  title: '클립보드',
  icon: '📋',
  kind: 'side',
  help: 'clipboard',
  load: () => import('../features/clipboard/ClipboardWindow'),
});

// 머리줄 🗑️ 휴지통 (P5-4) - 단축키 'trash'
registerWindow({
  id: 'trash',
  title: '휴지통',
  icon: '🗑️',
  kind: 'side',
  help: 'trash',
  load: () => import('../features/trash/TrashWindow'),
});

// 앱을 열 때 '📝 저장하지 않은 글 n개 - 보기' (P14-6 ■1b - 이 기기의 쓰던 글 보관, features/drafts)
registerWindow({
  id: 'drafts',
  title: '저장하지 않은 글',
  icon: '📝',
  kind: 'side',
  help: 'popups',
  load: () => import('../features/drafts/DraftsWindow'),
});

// ⋮ 자료 - 💾 백업 · 가져오기 · 보내기 (P8-3) - 단축키 'backup', '구글 캘린더로 보내기'(calendar)는 '보내기' 탭(features/backup/shortcuts)
registerWindow<BackupParams | undefined>({
  id: 'backup',
  title: '백업 · 가져오기 · 보내기',
  icon: '💾',
  menu: '자료',
  kind: 'side',
  help: 'backup',
  load: () => import('../features/backup/BackupWindow'),
});

// ⋮ 자료 - 🖨️ 이 화면 인쇄 (10-23 사용자 요청) - 화면(하루·주간·월간·년간)·구간·용지 방향·미리보기. 단축키 'print'는 보던 화면·날짜로 연다(app/printScreen)
registerWindow<PrintParams | undefined>({
  id: 'print',
  title: '인쇄',
  icon: '🖨️',
  menu: '자료',
  kind: 'side',
  help: 'print',
  load: () => import('../features/print/PrintWindow'),
});

// 👥 공유 그룹 (P8-4) - 계정 칸·공간 고르기 끝 '그룹 관리…', 단축키 'group'(창 목록 id라 저절로 열린다)
// SPL5(라이트 - P66-2): 공유 그룹·대화는 서버 기능이라 창을 등록하지 않는다(단축키·?chat= 주소로도 열리지 않는다)
if (!LITE) registerWindow({
  id: 'group',
  title: '공유 그룹',
  icon: '👥',
  kind: 'side',
  help: 'groups',
  load: () => import('../features/groups/GroupsWindow'),
});

// 💬 대화 (P19-2) - 같은 그룹 구성원끼리 1:1 · 그룹 전체 · 고른 사람 방(서버에만 - 기기 사본·백업 없음). ⋮에는 넣지 않는다 (P41-3 - 같은 일을 하던 쪽지는 걷었다)
if (!LITE) registerWindow<ChatParams | undefined>({
  id: CHAT_WINDOW,
  title: '대화',
  icon: '💬',
  kind: 'side',
  help: 'chat',
  load: () => import('../features/chat/ChatWindow'),
});

// 머리줄 ⏳ D-Day (P5-3) - 단축키 'dday'
registerWindow({
  id: 'dday',
  title: 'D-Day',
  icon: '⏳',
  kind: 'side',
  help: 'dday',
  load: () => import('../features/dday/DDayWindow'),
});

// ⋮ 일정
registerWindow({
  id: 'labels',
  title: '라벨 관리',
  icon: '🏷️',
  menu: '일정',
  kind: 'side',
  help: 'labels',
  load: () => import('../features/labels/LabelsWindow'),
});

// 주간학습안내 (P6-3) - 주간 화면 단추(보는 주, 담임)·단축키 '주간학습안내'(다음 주). ⋮에서는 뺐다(MENU)
registerWindow<WeeklyGuideParams | undefined>({
  id: 'weeklyGuide',
  title: '주간학습안내',
  icon: '📰',
  kind: 'side',
  help: 'weekly-guide',
  load: () => import('../features/weeklyGuide/WeeklyGuideWindow'),
});

// 그날 학사일정 (P6-3) - 날짜 칸의 학사일정 이름·하루 '📚 학사' 줄. D-Day로·일정으로 담기
registerWindow<SchoolEventParams>({
  id: SCHOOL_EVENT_WINDOW,
  title: '학사일정',
  icon: '📚',
  kind: 'side',
  help: 'neis',
  load: () => import('../features/school/SchoolEventWindow'),
});

// 구글 캘린더 일정 (P36-4) - 겹쳐 그린 구글 일정을 누르면. 보기만(구글에서 열기·일정으로 담기)
registerWindow<GcalEventParams>({
  id: GCAL_EVENT_WINDOW,
  title: '구글 캘린더 일정',
  icon: '📅',
  kind: 'side',
  help: 'calendar-sync',
  load: () => import('../features/gcal/GcalEventWindow'),
});

// ⋮ 수업 - 진도 관리(P6-2). 하루 수업 머리줄 📘에도(주간·월간·메모 화면에서도 열려고 ⋮에도 - MENU 규칙 3의 예외).
//   수업 칸의 진도 줄 = 그 진도 · '📘 진도 만들기' = 그 칸 글자로 새 진도 · 단축키 '진도 만들기 (여러 반)' = 새 과정(features/progress/shortcuts)
registerWindow({
  id: 'progress',
  title: '진도 관리',
  icon: '📘',
  menu: '수업',
  lessonHeader: true,
  kind: 'side',
  help: 'progress',
  load: () => import('../features/progress/ProgressWindow'),
});

// ⋮ 수업 - 시간표(교사 유형·시간표·교시·학기). 하루 수업 칸 ⚙️, 단축키 '시간표'·'교사 유형 바꾸기'(교사 유형 탭)
registerWindow({
  id: 'timetable',
  title: '시간표',
  icon: '⏰',
  menu: '수업',
  kind: 'side',
  help: 'timetable',
  load: () => import('../features/timetable/TimetableWindow'),
});

// 3월 안내 띠 · 시간표 창 머리줄 🌱 - 새 학년도 준비(새 학급·시간표·방학·담임반, P9-2). `{ year }`으로 그 학년도. ⋮에는 넣지 않는다(MENU 3-4 8항목)
registerWindow<NewYearParams | undefined>({
  id: 'newYear',
  title: '새 학년도 준비',
  icon: '🌱',
  kind: 'side',
  help: 'new-year',
  load: () => import('../features/newYear/NewYearWindow'),
});

// ⋮ 설정
registerWindow({
  id: 'settings',
  title: '환경설정',
  icon: '⚙️',
  menu: '설정',
  kind: 'side',
  help: 'settings',
  load: () => import('../features/settings/SettingsWindow'),
});

// 🧹 전체 초기화 (P88-1) - 환경설정 앱 탭 '⚠️ 위험 구역'에서만 연다(⋮·단축키 없음 - 실수로 열지 않게). SPL5는 이 기기 자료만
registerWindow({
  id: 'fullReset',
  title: '전체 초기화',
  icon: '🧹',
  kind: 'side',
  help: 'full-reset',
  load: () => import('../features/reset/ResetWindow'),
});

// 🚪 탈퇴 (P88-2) - 같은 위험 구역에서만(SP5만 - SPL5는 서버에 계정이 없다, 라이트 앱 파일에 함수 주소가 실리지 않게). 서버 함수가 계정까지 지운다
if (!LITE) registerWindow({
  id: 'leaveAccount',
  title: '탈퇴',
  icon: '🚪',
  kind: 'side',
  help: 'full-reset',
  load: () => import('../features/reset/LeaveWindow'),
});

// ⋮ 설정 · 머리줄 ? - 사용 설명서 (P9-1). `{ topic }`으로 열면 그 항목을 연다(창의 `help`)
registerWindow<HelpParams | undefined>({
  id: 'help',
  title: '사용 설명서',
  icon: '💡',
  menu: '설정',
  kind: 'side',
  load: () => import('../features/help/HelpWindow'),
});

// 점검용 창 둘 (개발·에뮬레이터 빌드에만 - 운영 빌드에서는 통째로 빠진다)
if (import.meta.env.DEV || __USE_EMULATOR__) {
  registerWindow({ id: 'devWindow', title: '시험 창', icon: '🧪', kind: 'side', dev: true, load: () => import('../features/dev/TestWindow') });
  registerWindow({
    id: 'devPanel',
    title: '시험 쓰는 칸',
    icon: '🧪',
    kind: 'panel',
    dev: true,
    load: () => import('../features/dev/TestPanel'),
  });
  // 점검 스크립트(tools/inspect-*.mjs)가 창을 열고 키가 없는 단축키 일을 부른다
  (window as unknown as { sp5: unknown }).sp5 = { openWindow, closeAllWindows, runShortcut };
}
