// 검색 '⚙️ 기능' (P89-7 - 사용 편의 분석: 환경설정 여섯 탭에 단추·칸 168개, 설명서 83주제인데 검색은 자료만 찾았다).
// 치는 말로 세 가지를 찾는다 - 누르면 곧바로 그곳:
//   - 기능  = 단축키 목록(domain/shortcuts SHORTCUT_ACTIONS)의 창 열기·화면 이동·화면 표시 - ⋮ 메뉴·단축키와 같은 일(app/keys runFromButton)
//   - 환경설정 = 아래 SETTINGS_INDEX의 구역 하나 - 그 탭을 열고 그 구역을 짚는다(SettingsWindow section)
//   - 설명서 = 설명서 주제(제목·한 줄 설명) - 그 항목으로 연다
// 환경설정 구역은 여기 한 곳에 적는다(words = 그 구역 안 줄 이름·흔히 찾는 말). 탭 파일에 구역(Section id)을 더하면
// featureIndex.test가 이 목록에 없다고 알린다.
import { SHORTCUT_ACTIONS, type ShortcutId } from '../../domain/shortcuts';
import type { SettingsTabId } from '../settings/tabs';

export interface SettingsEntry {
  tab: SettingsTabId;
  /** 구역(`data-settings-section`) - 없으면 탭만 연다(단축키 탭) */
  section?: string;
  title: string;
  /** 그 구역 안 줄 이름·흔히 찾는 말 */
  words: string;
  /** 그 판에만 있는 구역 */
  only?: 'sp5' | 'lite';
  /** 휴대폰에만 있는 구역 */
  phone?: true;
  /** PC에만 있는 구역 (P113-2) */
  pc?: true;
  /** 관리자 탭 */
  admin?: true;
  /** 슈퍼 관리자에게만 있는 구역 (P105) */
  super?: true;
}

export const SETTINGS_INDEX: readonly SettingsEntry[] = [
  // 보기
  { tab: 'view', section: 'gcalOverlay', title: '📅 구글 캘린더 겹쳐 보기', words: '구글 캘린더 일정 함께 보기 캘린더 고르기 보이기 숨기기 끄기 켜기' },
  { tab: 'view', section: 'fontScale', title: '글자 크기', words: '글씨 크기 크게 작게 확대 축소 화면마다 퍼센트' },
  { tab: 'view', section: 'theme', title: '화면 밝기', words: '어둡게 밝게 다크 모드 어두운 화면 테마 기기 설정 따라' },
  { tab: 'view', section: 'palette', title: '🎨 색 테마', words: '색 색깔 강조색 테마 색' },
  { tab: 'view', section: 'viewAids', title: '보기 쉽게', words: '고대비 색약 배려 어둡게를 부드럽게 교실 TV 눈' },
  // 화면 배치
  { tab: 'layout', section: 'display', title: '화면 표시', words: '주말 보이기 숨기기 일정 수업 둘째 줄 단추 스크롤로 페이지 이동 휠' },
  { tab: 'layout', section: 'calendarLayout', title: '달력', words: '한 주의 시작 월요일 일요일 월간 칸 화면 높이에 맞추기 주간 수업 월간 수업 과목 칩' },
  { tab: 'layout', section: 'cardCols', title: '카드 열', words: '열 수 한 줄 카드 수 하루 수업 칸 일정 칸 메모 칸 메모 화면' },
  { tab: 'layout', section: 'phoneCards', title: '휴대폰 카드·메모', words: '카드 차례 단추 ▲▼ 순서 메모 화면 라벨 칸 쓴 시각', phone: true },
  { tab: 'layout', section: 'spaceOverlay', title: '공간 겹쳐 보기', words: '공간 칩 Ctrl 누르기 길게 누르기 개인 그룹 일정 섞어 보기 겹쳐' },
  { tab: 'layout', section: 'popupStyle', title: '창 위치', words: '오른쪽 칸 왼쪽 칸 팝업창 가운데 창 새 창 창 열리는 곳' },
  { tab: 'layout', section: 'startupScope', title: '시작 화면', words: '처음 화면 앱을 열 때 마지막에 보던 화면' },
  { tab: 'layout', section: 'linkFirst', title: '연결을 누르면', words: '연결 링크 추가 새 메모 새 일정 수업 고르는 창 잇기' },
  // 알림
  { tab: 'notify', section: 'alarm-sound', title: '알림 소리', words: '소리 알람 소리 길이 울림 미리 듣기' },
  { tab: 'notify', section: 'push', title: '일정 알림 (앱을 닫아도)', words: '푸시 알림 켜기 이 기기 알림 앱을 닫아도', only: 'sp5' },
  // 학교
  { tab: 'school', section: 'teaching', title: '교사 유형', words: '담임 전담 교과 중등' },
  { tab: 'school', section: 'forward', title: '이월', words: '지난 일정 오늘로 가져오기 이월 기간' },
  { tab: 'school', section: 'school', title: '우리 학교', words: '나이스 급식 학사일정 학교 찾기' },
  // 단축키 (탭 하나 - 구역이 없다)
  { tab: 'shortcuts', title: '단축키', words: '키보드 단축키 설정 키 바꾸기 해제' },
  // 앱
  { tab: 'app', section: 'reset', title: '초기화', words: '초기화 값 설정 되돌리기 보기 설정 저장' },
  { tab: 'app', section: 'danger', title: '전체 초기화·탈퇴', words: '전체 초기화 탈퇴 자료 모두 지우기 계정 지우기 처음부터' },
  { tab: 'app', section: 'mirror', title: '이 기기 사본', words: '사본 다시 받기 서버와 다르게 보임', only: 'sp5' },
  { tab: 'app', section: 'install', title: '앱으로 설치', words: '설치 홈 화면 바탕화면 아이콘 앱' },
  { tab: 'app', section: 'pcHelper', title: 'PC 파일 바로 열기', words: 'PC 파일 연결 도우미 바로 열기 탐색기 위치 복사 윈도우 깔기 지우기', pc: true },
  { tab: 'app', section: 'sp5-move', title: '📤 SP5로 옮기기', words: 'SP5 로그인 사용 신청 옮길 파일 받기', only: 'lite' },
  { tab: 'app', section: 'mirror', title: '이 기기 자료', words: '이 기기 저장 저장소 자료 지켜 두기', only: 'lite' },
  { tab: 'app', section: 'build', title: '빌드 번호', words: '버전 판 번호 화면 오른쪽 아래' },
  // 관리자 (관리자 계정만)
  { tab: 'dev', section: 'spl5-switch', title: '🌱 SPL5 (라이트)', words: 'SPL5 라이트 켜기 끄기 쉬기 활성 비활성', admin: true, super: true },
  { tab: 'dev', section: 'sp5-access', title: '🙋 SP5 사용 권한', words: '사용 신청 승인 거절 SP5 권한', admin: true },
  { tab: 'dev', section: 'users', title: '👥 사용자', words: '사용자 계정 목록 아이디 최근 접속 로그인 가입 차단 막기 풀기', admin: true },
  { tab: 'dev', section: 'admins', title: '관리자 계정', words: '관리자 더하기 빼기 슈퍼 관리자', admin: true },
  { tab: 'dev', section: 'dev-holidays', title: '공휴일', words: '공휴일 받기 설 추석 대체 공휴일 특일정보', admin: true },
  { tab: 'dev', section: 'dev-errors', title: '오류 기록', words: '오류 기록 에러', admin: true },
];

/** 검색에서 누를 수 있는 단축키 동작 - 지금 쓰는 칸·보는 칸에 하는 것(체크리스트·칸 닫기·새 창으로)과 앞뒤 넘기기는 뺀다 */
const RUN_GROUPS = new Set(['열기', '화면 이동', '화면 표시', '메뉴 열기']);
const RUN_SKIP = new Set<ShortcutId>(['search', 'scopePrev', 'scopeNext', 'popOut']);

/** 설명서 주제 (검색 창이 설명서를 처음 찾을 때 나눠 받아 넘긴다) */
export interface TopicRef {
  id: string;
  icon: string;
  title: string;
  summary: string;
}

export type FeatureHit =
  | { t: 'run'; key: string; id: ShortcutId; title: string }
  | { t: 'setting'; key: string; entry: SettingsEntry; title: string }
  | { t: 'help'; key: string; topic: TopicRef; title: string };

export interface FeatureContext {
  /** 이 판에서 할 일이 있는 단축키인가 (app/keys canRun + SPL5는 서버 기능 뺌) */
  runnable: (id: ShortcutId) => boolean;
  lite: boolean;
  phone: boolean;
  admin: boolean;
  /** 슈퍼 관리자 (P105 - 없으면 아니다) */
  super?: boolean;
  /** 아직 받지 않았으면 빈 목록 */
  topics: readonly TopicRef[];
}

/** 견주기 좋게 - 작은 글자로, 띄어쓰기·가운뎃점·괄호 같은 나눔표는 뺀다(낱말 사이를 띄우든 붙이든 찾는다) */
export const foldText = (s: string): string => s.toLowerCase().replace(/[\s·/()[\]\-,.'"~]+/g, '');

/** 치는 말의 낱말이 모두 들어 있나 - 이름에 있으면 0, 그 밖(설명·찾는 말)이면 1, 없으면 null */
function rank(terms: readonly string[], title: string, rest: string): number | null {
  const t = foldText(title);
  const all = t + foldText(rest);
  if (!terms.every((w) => all.includes(w))) return null;
  return terms.every((w) => t.includes(w)) ? 0 : 1;
}

const KIND_ORDER: Record<FeatureHit['t'], number> = { run: 0, setting: 1, help: 2 };

/** 치는 말로 기능·환경설정·설명서를 찾는다. 이름에 든 것 먼저, 같으면 기능 → 환경설정 → 설명서 */
export function findFeatures(term: string, ctx: FeatureContext): FeatureHit[] {
  const terms = term.split(/\s+/).map(foldText).filter(Boolean);
  if (!terms.length) return [];
  const found: Array<{ hit: FeatureHit; score: number; i: number }> = [];
  const push = (hit: FeatureHit, score: number | null) => {
    if (score !== null) found.push({ hit, score, i: found.length });
  };
  for (const a of SHORTCUT_ACTIONS) {
    if (!RUN_GROUPS.has(a.group) || RUN_SKIP.has(a.id) || (ctx.lite && a.server) || !ctx.runnable(a.id)) continue;
    push({ t: 'run', key: `run:${a.id}`, id: a.id, title: a.label }, rank(terms, a.label, ''));
  }
  for (const e of SETTINGS_INDEX) {
    if ((e.only === 'lite' && !ctx.lite) || (e.only === 'sp5' && ctx.lite) || (e.phone && !ctx.phone) || (e.pc && ctx.phone) || (e.admin && !ctx.admin) || (e.super && !ctx.super)) continue;
    push({ t: 'setting', key: `setting:${e.tab}:${e.section ?? ''}`, entry: e, title: e.title }, rank(terms, e.title, e.words));
  }
  for (const topic of ctx.topics) {
    push({ t: 'help', key: `help:${topic.id}`, topic, title: topic.title }, rank(terms, topic.title, topic.summary));
  }
  return found
    .sort((a, b) => a.score - b.score || KIND_ORDER[a.hit.t] - KIND_ORDER[b.hit.t] || a.i - b.i)
    .map((f) => f.hit);
}
