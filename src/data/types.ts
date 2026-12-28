// 자료 모양 (DESIGN 4장 그대로). 이 파일과 DESIGN 4장이 다르면 같은 커밋에서 둘 다 고친다.
//
// 칸은 셋으로 나뉜다.
//   - 저장 도우미(data/repo)가 붙이는 칸: updatedAt·v (모두), createdAt·authorId·deletedAt·deletedBy (만들기·지우기)
//   - 기능이 쓰는 칸: 아래 각 모양
//   - 계산하는 것(이월·수업 칸·기간 일정의 '(2/5)' …)은 칸이 없다 - DESIGN 5장
// 기능 코드는 저장 도우미가 붙이는 칸을 직접 쓰지 않는다(`Editable<C>`가 그 칸을 뺀다).
import type { Timestamp } from 'firebase/firestore';

/** 서버 시각. 기기 사본(P2-2)이 이것으로 바뀐 것만 받는다 */
export type ServerTime = Timestamp;
/** 'YYYY-MM-DD' (이 기기 시각의 날짜 - V4 toISOString은 한국 새벽에 하루 앞날이 됐다) */
export type YMD = string;
/** 'HH:mm' */
export type HM = string;

/** 모든 문서에 저장 도우미가 붙인다 */
export interface Stamped {
  updatedAt: ServerTime;
  /** 자료 판 - 나중에 모양을 바꿀 때 판으로 가린다 */
  v: 1;
}

/** 만들기(create)로 생기는 문서에 더 붙는다. 지우기 = 지운 표시(원칙 5) */
export interface Tracked extends Stamped {
  createdAt: number;
  authorId: string;
  /** 지운 표시. 만들 때 null을 꼭 넣는다 - 없는 칸은 쿼리로 거를 수 없다 */
  deletedAt: ServerTime | null;
  deletedBy?: string;
}

// ───────────────────────── 4-1. 공간 ─────────────────────────

export type SpaceRole = 'owner' | 'member';

/** spaces/{sid} - 개인 `u_{uid}`, 그룹 `g_{id}` (data/space.ts가 만든다) */
export interface Space {
  kind: 'personal' | 'group';
  name: string;
  ownerId: string;
  members: Record<string, SpaceRole>;
  /** 있으면 초대가 열린 것 */
  inviteCode?: string;
  createdAt: ServerTime;
  updatedAt: ServerTime;
  v: 1;
}

// ───────────────────────── 4-2. 항목 (일정·메모·기록) ─────────────────────────

export type ItemKind = 'event' | 'note';

/** 이 항목만의 속성 값. 없으면 라벨 속성을 따른다 */
export interface ItemProps {
  forward?: boolean;
  calendar?: boolean;
  skip?: boolean;
  gcal?: boolean;
  /** 10분 전 알림 (P77) - 글에 적은 시각의 10분 전으로 알림을 맞춘다 */
  alarm?: boolean;
}

/* 붙인 표 - V4 lib/entryTable 모양 그대로 (읽기·고치기는 domain/entryTable) */
export interface TableCellStyle {
  /** 배경색 */
  bg?: string;
  /** 글자색 */
  c?: string;
  b?: 1;
  i?: 1;
  u?: 1;
  /** 글자 크기 (pt) */
  fs?: number;
  ha?: 'left' | 'center' | 'right';
  va?: 'top' | 'middle' | 'bottom';
  /** 칸 안에서 줄 바꿈 */
  wrap?: 1;
  /** 테두리 (위·오른쪽·아래·왼쪽). 예: '1px solid #000000' */
  bt?: string;
  br?: string;
  bb?: string;
  bl?: string;
  /** 대각선 ↘(왼쪽 위 → 오른쪽 아래)·↗(왼쪽 아래 → 오른쪽 위). 테두리와 같은 모양. 엑셀의 mso-diagonal-down/up */
  dd?: string;
  du?: string;
  /** 숫자 서식 (P48-2 - 쓰는 칸 띠 1,000·원·%): 'comma' = 1,234 · 'won' = 1,234원 · 'pct' = 12.5%. 글 칸은 서식이 있어도 그대로 */
  nf?: 'comma' | 'won' | 'pct';
  /** 소수 자리 (P48-2 - 소수 −/+, 0~10). 없으면 그 수가 가진 만큼 */
  dp?: number;
}

export interface TableCell {
  /** 보이는 값 (줄 바꿈은 \n). 숫자 서식을 입힌 칸은 입힌 글('1,234원') - 카드·검색·옛 판 앱은 이것만 읽는다 */
  v: string;
  /** 식 (P48-3 - '='로 시작, 친 그대로 '=SUM(B2:B5)' · 함수 이름·칸 주소만 대문자). 있으면 v·n은 쓰는 칸이 표를 고칠 때마다 다시 셈한 결과 */
  f?: string;
  /** 숫자 서식을 입힌 칸의 원래 수 (P48-2 - 보이는 값이 수의 바탕 글과 다를 때만: '1,234원' → 1234, 소수 2자리 '1.23' → 1.23456) */
  n?: number;
  /** 병합: 가로·세로로 차지하는 칸 수 (1이면 없다) */
  cs?: number;
  rs?: number;
  /** 병합으로 가려진 자리 */
  x?: 1;
  /** styles의 번호 */
  s?: number;
}

export interface TableRow {
  /** 줄 높이 (px) */
  h?: number;
  cells: TableCell[];
}

export interface EntryTable {
  id: string;
  rows: TableRow[];
  /** 열 너비 (px). 모르면 0 */
  cols?: number[];
  styles?: TableCellStyle[];
  createdAt: number;
}

/**
 * 연결한 파일 (12-28 사용자 - '파일' 단추의 고르기): 앱이 파일을 갖지 않고 자리만 적는다 - 휴지통을 비워도 지우지 않고 백업에 담지 않는다.
 *   drive = 구글 드라이브에서 고른 원본(driveId - 공유는 드라이브 설정대로) · url = 웹 주소
 */
export type AttachmentLink = 'drive' | 'url' | 'pc';

/** 드라이브 파일 (V4 모양) - link가 없으면 앱이 드라이브(School_Planner 폴더)에 올린 사본 */
export interface Attachment {
  id?: string;
  name: string;
  url: string;
  type: string;
  size?: number;
  driveId?: string;
  /** 연결한 것 (없으면 올린 것) - domain/attachments isLinkedAttachment */
  link?: AttachmentLink;
  /** 💻 PC 파일 연결의 윈도우 경로 (link 'pc' - url은 도우미 주소 sp5file: · domain/pcFile) */
  path?: string;
}

/** 가져온 문서의 V4 자리 (DESIGN 8장). V4 가져오기는 11-11 P31에 뗐다 - 이미 가져온 문서에 남은 표시를 읽기만 한다(구글 캘린더 이어 맡기·새 학년도 옛 과목·휴지통 첨부) */
export interface ImportSource {
  from: 'v4';
  /** V4 문서 자리 (공간 밑 - 'settings/labels', 'events/2026-03-02') */
  path: string;
  /** 그 안의 V4 id (id가 없던 것은 가져오기가 셈한 차례 키) */
  id: string;
  /** 가져올 때 적은 칸의 지문 (다시 가져오기에 썼다 - 11-11 P31에 가져오기를 뗐다, 옛 문서에 남아 있다) */
  h?: string;
}

export interface Item extends Tracked {
  kind: ItemKind;
  /** 일정은 늘 있다. 메모는 날짜 링크의 가장 이른 날(없으면 null) - 날짜 링크는 domain/noteDates noteDates(item) */
  date: YMD | null;
  /** 메모의 날짜 링크 (P10-3 - 차례대로·겹침 없이, **둘 이상일 때만** 적는다. 하나면 date만 - 옛 기록과 같은 모양) */
  dates?: YMD[];
  /** 기간 일정의 끝 날 (일정만) */
  endDate?: YMD;
  /** 기간 일정: 주말·공휴일은 빼고 센다 (V4 '주말과 공휴일 제외' - domain/period) */
  workdays?: boolean;
  /** 기간 일정: '이 날만 지우기'로 뺀 날 */
  skipDates?: YMD[];
  /** 본문. 읽기·저장 길에서 바꾸지 않는다 */
  text: string;
  /** 메모 제목 (적었을 때만). 없으면 비워 둔다 - 정렬·검색처럼 제목이 기준이면 첫 줄을 쓴다(domain/noteTitle) */
  title?: string;
  labelIds: string[];
  done?: boolean;
  doneAt?: number;
  /** 기간 일정의 날마다 완료 */
  doneDates?: YMD[];
  favorite?: boolean;
  /** 같은 날·같은 목록 안 차례 (domain/order - 분수 인덱스) */
  order: string;
  /**
   * 날짜 링크 메모의 메모 화면 차례 (#140 - 메모 화면에서 ▲▼·끌어 놓아 옮겼을 때만 적는다). order는 하루 메모 칸 차례라 그대로 둔다.
   * 날짜 없는 메모는 order가 곧 메모 화면 차례다(features/notes/noteOps memoKey).
   */
  memoOrder?: string;
  /** 알림 시각 (그 항목의 date 기준) */
  time?: HM;
  alarmDone?: boolean;
  due?: YMD;
  props?: ItemProps;
  /** 이월로 따라오는 중 (처음 따라올 때 한 번 쓴다) */
  carrying?: boolean;
  /** 이월을 끝낼 때 그날로 옮겨 적으며 남기는 처음 날 */
  carriedFrom?: YMD;
  seriesId?: string;
  seriesIndex?: number;
  /** 기록에서 메모로 뺄 때 그 날 ('📅 10/6에서') */
  fromDate?: YMD;
  /** 구글 Keep에서 가져온 메모의 열쇠 (V4 lib/keepImport - 다시 가져올 때 겹치지 않게) */
  keepId?: string;
  tables?: EntryTable[];
  /** 학생 태그 '{classId}/{sid}' */
  studentIds?: string[];
  attachments?: Attachment[];
  /** 메모로 Claude 요청 - '🤖 요청'을 누른 때(ms). 이 값이 바뀌면 서버 함수가 줄에 세운다 (P13, 'Claude요청' 라벨 메모만) */
  claudeAskAt?: number;
  /** 메모 칸에서 이어 쓴 말 (P23). at = 함께 적은 claudeAskAt - 짝이 맞을 때만 함수가 메모 글 대신 이 글을 보낸다 */
  claudeFollow?: { at: number; text: string };
  /** 고른 모델·노력 (11-08 사용자 요청). at = 함께 적은 claudeAskAt - 짝이 맞을 때만 함수가 이슈에 싣는다, 빈 값 = 기본 */
  claudeRun?: { at: number; model: string; effort: string };
  /** 이은 항목 id. 수업은 'lesson:{date}:{교시}' */
  linkIds?: string[];
  src?: ImportSource;
}

// ───────────────────────── 4-3. 라벨 ─────────────────────────

/** 일정 라벨만. 화면 이름은 달력·이월·수업X·구글 캘린더 */
export interface LabelProps {
  calendar?: boolean;
  forward?: boolean;
  skip?: boolean;
  gcal?: boolean;
  /** 10분 전 알림 (P77) - 이 라벨 새 일정은 글에 적은 시각의 10분 전으로 알림을 맞춘다 */
  alarm?: boolean;
  /** 새 일정 칸을 열 때 끝 날 줄을 펴 둔다 */
  period?: boolean;
  /** 새 일정 칸을 열 때 끝 날 줄(요일을 고르면 반복)을 펴 둔다 - P10-1 */
  recur?: boolean;
}

export interface Label extends Tracked {
  kind: ItemKind;
  name: string;
  color: string;
  /** 메모·기록 라벨만 (2단계) */
  parentId: string | null;
  order: string;
  props?: LabelProps;
  /** V4에서 가져온 라벨 */
  src?: ImportSource;
  /** 서버 함수가 만든 라벨 - 이름을 바꾸거나 지울 수 없다. 'claudeRequest' = 메모로 Claude 요청(P13, 정한 계정만) */
  system?: 'claudeRequest';
}

// ───────────────────────── 4-4. 반복 ─────────────────────────

/** 반복 규칙 (domain/recur - 매일·매주·격주(interval 2)·매월 n째 주 요일·매월 n일 여럿) */
export interface SeriesRule {
  freq: 'daily' | 'weekly' | 'monthly';
  interval: number;
  /** 0(일) ~ 6(토) */
  weekdays?: number[];
  /** 매월 n째 주 (1~5) */
  monthWeek?: number;
  /** 매월 n일 (여럿 - V4 '매월(특정 일)') */
  monthDays?: number[];
}

export interface Series extends Tracked {
  /** V4에서 가져온 반복은 규칙을 모른다(imported) */
  rule?: SeriesRule;
  start: YMD;
  until?: YMD;
  count?: number;
  template: { text: string; labelIds: string[]; time?: HM; props?: ItemProps };
  imported?: true;
  /** V4에서 가져온 반복 묶음 (V4 groupId) */
  src?: ImportSource;
}

// ───────────────────────── 4-5. 수업 ─────────────────────────

/** 요일 '1'~'5' → 교시 → '국어' | '5-2 과학' */
export type TimetableGrid = Record<string, Record<string, string>>;

/** 기간별 시간표. 기간이 겹치면 늦게 시작한 것이 이긴다 */
/**
 * 시간표 한 장 (P37 - domain/timetableApply): 두 가지다.
 * 저장된 시간표 = `kind: 'saved'`, 이름·표만(from·to ''). 적용된 시간표 = 기간 + 그때의 표 - 수업 칸은 이것만 따른다.
 */
export interface Timetable extends Tracked {
  name: string;
  /** 'saved' = 저장된 시간표(시간표 창 칩 - 날짜에 쓰이지 않는다). 없으면 적용된 시간표 */
  kind?: 'saved';
  /** '' = 기간 없음(저장된 시간표, 또는 V4에서 가져왔는데 어느 학기에도 쓰지 않은 표) */
  from: YMD;
  to: YMD;
  grid: TimetableGrid;
  /** 적용된 시간표가 어느 저장된 시간표에서 왔나 (그 저장된 시간표를 지워도 이 문서는 그대로) */
  saveId?: string;
  /** V4 timetable_v5에서 가져온 것 (P6-4) */
  src?: ImportSource;
}

export interface LessonPeriod {
  /** 있으면 그 과목, ''이면 그 교시 수업 없음 */
  subject?: string;
  memo?: string;
  supplies?: string;
  attachments?: Attachment[];
  linkIds?: string[];
}

/** lessonDays/{date} - 그날 바꾼 칸만. 칸이 없으면 시간표를 따른다 */
export interface LessonDay extends Stamped {
  periods: Record<string, LessonPeriod>;
  /** V4 schedules에서 가져온 것 (P6-4) */
  src?: ImportSource;
}

// ───────────────────────── 4-6. 학급 (개인 공간) ─────────────────────────

export interface Student {
  /** 학생 id - 번호가 바뀌어도 기록이 따라간다 */
  sid: string;
  num: number;
  name: string;
  gender?: string;
  status: 'active' | 'out';
  outDate?: YMD;
  /** 특이사항 (V4 note - 명렬표 관리 칸) */
  note?: string;
  /** 생일 'MM-DD' (P93-6 - domain/roster normalizeBirthday) */
  birthday?: string;
}

/** classes/{classId} - classId = '{학년도}-{학년}-{반}'. 지우기 = 지운 표시(휴지통 '기타'에 '학급') */
export interface ClassDoc extends Tracked {
  year: number;
  grade: number;
  num: number;
  name?: string;
  students: Student[];
  /** V4 settings/rosters에서 가져온 것 (P7-5) */
  src?: ImportSource;
}

export interface AttendanceRecord {
  /** 'absent' | 'late' | 'early' | 'result' (domain/attendance) */
  kind: string;
  /** 'sick' | 'unexcused' | 'other' | 'approved' */
  reason: string;
  /** 지각·조퇴·결과의 교시 */
  periods?: number[];
  note?: string;
}

/** attendance/{classId}_{date} - 바뀐 학생 칸만 */
export interface Attendance extends Stamped {
  classId: string;
  date: YMD;
  records: Record<string, AttendanceRecord>;
  /** V4에서 가져온 것 (P7-5) */
  src?: ImportSource;
}

/** subjectAttendance/{classId}_{date} */
export interface SubjectAttendance extends Stamped {
  classId: string;
  date: YMD;
  periods: Record<string, Record<string, { kind: string; reason: string; note?: string }>>;
  /** V4에서 가져온 것 (P7-5) */
  src?: ImportSource;
}

/** seating/{id} - 자리표 한 장 (V4 v4_seating 모양, 학생은 sid - domain/seating). 지운 표시 = 휴지통 '기타' */
export interface Seating extends Tracked {
  classId: string;
  name: string;
  rows: number;
  cols: number;
  /** 분단 폭 (0 통로 없음 · 1 한 칸씩 · 2 짝 · 3) */
  groupCols: number;
  front: 'top' | 'bottom';
  /** '줄-열' → sid */
  seats: Record<string, string>;
  off: string[];
  locked: string[];
  /** 지난 짝 ('sidA|sidB') */
  history: Array<{ at: number; pairs: string[] }>;
  /** V4에서 가져온 것 (P7-5) */
  src?: ImportSource;
}
/** classHub/{classId} - 학급마다 하나: 떨어뜨릴 학생 'sidA|sidB' · 발표자 뽑기 이번 판 · 저장한 모둠(id → 한 벌) */
export interface ClassHub extends Stamped {
  apart?: string[];
  draw?: { picked: string[]; round: number };
  groupSets?: Record<string, { name: string; groups: Array<{ name: string; members: string[] }>; createdAt: number; updatedAt: number }>;
  /** V4에서 가져온 것 (P7-5) */
  src?: ImportSource;
}
/** quiz/{classId} - 그 학급의 암기 성적 (P7-5 - V4 settings/photoQuiz 하나를 학급마다 나눴다). 학생 sid → 성적 */
export interface Quiz extends Stamped {
  records: Record<string, { o: number; x: number; streak: number; seenAt?: number }>;
  /** V4에서 가져온 것 (P7-5) */
  src?: ImportSource;
}

// ───────────────────────── 4-7. 조사표·알림장·진도 ─────────────────────────

/**
 * 조사표 한 장 = 문서 하나 (P7-4 - 셈은 domain/evaluation). 학생은 sid.
 * students = 명단(만들 때 찍고 열 때 명렬표와 맞춘다 - 그룹 공간의 다른 사람도 이름을 본다), values = 학생마다 값.
 */
export interface Evaluation extends Tracked {
  date: YMD;
  /** 교시 (1부터). null = 기록 칸 */
  period: number | null;
  /** 학급 '2026-5-2' */
  classId: string;
  title: string;
  type: 'eval' | 'check' | 'memo';
  subject?: string;
  /** 평가: 개인·조별·단계 */
  indiv?: boolean;
  group?: boolean;
  steps?: string[];
  /** 평가 단계 '기타' (P46-1) - 단계 없이 학생마다 숫자·글자를 그대로 적는다(steps = []). 값은 indiv·group 칸 그대로 */
  free?: boolean;
  /** 점수로 단계 자동 매기기 (P46-2) - (i+1)단계가 되는 '이 점수 이상', 단계 수 − 1개(마지막 단계는 나머지) */
  cuts?: number[];
  groups?: Array<{ name: string; members: string[] }>;
  students: Array<{ sid: string; num: number; name: string; out?: true }>;
  /** score·groupScore = 친 점수 글자(P46-2 - 결과 indiv·group은 그 점수로 매긴 단계) */
  values: Record<string, { indiv?: string; group?: string; groupName?: string; checked?: boolean; reason?: string; memo?: string; score?: string; groupScore?: string }>;
  /** V4에서 가져온 것 (P7-5) */
  src?: ImportSource;
}

/** notices/{date} */
export interface Notice extends Stamped {
  date: YMD;
  lines: string[];
  /** V4에서 가져온 것 (P7-5) */
  src?: ImportSource;
}

/** 진도 차시 한 행 (V4 v4_progress lessons[]) */
export interface ProgressLessonRow {
  unit: string;
  /** 표에 적힌 차시 글자 그대로 ('5', '5~6' …) */
  no: string;
  content: string;
  /** 교과서 쪽 */
  page: string;
  supplies: string;
  /** 이 차시에 이은 메모 id (P10-4 - 진도 쪽에만, 비면 칸이 없다) */
  linkIds?: string[];
}

/** progress/{planId} - V4 v4_progress 모양 그대로 (개인 공간, P6-2 - 읽기는 domain/progress sanitizePlan) */
export interface Progress extends Tracked {
  /** 세는 칸 글자 (과정이면 첫 반 열쇠 '5-1 과학') */
  key: string;
  /** 과정(여러 반): 과목 */
  subject?: string;
  /** 과정(여러 반): 반 '5-2' 목록 */
  classes?: string[];
  startDate: YMD;
  lessons: ProgressLessonRow[];
  /** 민 교시 'YYYY-MM-DD#교시' */
  bumps: string[];
  /** 차시 칸 = 차시 수로 저장한 진도 (10-21~, domain/progress isOrderPlan) */
  noCount?: boolean;
  /** V4에서 가져온 진도 */
  src?: ImportSource;
}

// ───────────────────────── 4-8·4-9. 설정·그 밖 ─────────────────────────

/** settings/{common|pc|mobile} - 기본값과 다른 칸만 (칸 표는 domain/settings.ts) */
export interface SettingsDoc extends Stamped {
  [field: string]: unknown;
}

export interface PushToken extends Stamped {
  [field: string]: unknown;
}

/** gcalQueue/{itemId} - 항목 큐 */
export interface GcalQueue extends Stamped {
  at: number;
  fails: number;
}

// ───────────────────────── 컬렉션 표 ─────────────────────────

/** 공간 아래 컬렉션 → 문서 모양. 저장 도우미가 이 표로 칸을 맞춘다 */
export interface SpaceCollections {
  items: Item;
  labels: Label;
  series: Series;
  lessonDays: LessonDay;
  timetables: Timetable;
  evaluations: Evaluation;
  notices: Notice;
  classes: ClassDoc;
  attendance: Attendance;
  subjectAttendance: SubjectAttendance;
  seating: Seating;
  classHub: ClassHub;
  quiz: Quiz;
  progress: Progress;
  settings: SettingsDoc;
  pushTokens: PushToken;
  gcalQueue: GcalQueue;
}

export type SpaceCollection = keyof SpaceCollections;
export type DocOf<C extends SpaceCollection> = SpaceCollections[C];

/** 저장 도우미가 붙이는 칸 */
export type ManagedField = keyof Tracked;

/** 기능이 쓰는 칸만 (저장 도우미가 붙이는 칸을 뺀다) */
export type Editable<C extends SpaceCollection> = Omit<DocOf<C>, ManagedField>;

/** 화면이 보는 문서 = 문서 칸 + 자리(id). 기기 사본에서 고른다(data/select) - id는 칸이 아니라 저장 도우미가 적지 않는다 */
export type Stored<C extends SpaceCollection> = DocOf<C> & { id: string };

/** 문서 자리: spaces/{sid}/{coll}/{id} */
export interface DocPath<C extends SpaceCollection = SpaceCollection> {
  sid: string;
  coll: C;
  id: string;
}
