// 설명서 내용의 모양 (V4 lib/helpTopics.ts 앞부분 - P9-1). 장은 chapters/*.ts, 모으는 곳·자리표 풀기는 topics.ts.
//
// 세 층으로 되어 있다: 기능별 분류(장) → 세부 기능(topics) → 세부 설명(blocks)과 사용 예(examples). 첫 화면은 분류만 보여 준다.
import type { ShortcutId } from '../../domain/shortcuts';

export type HelpBlock =
  | { t: 'p'; text: string }
  /** 작은 제목 */
  | { t: 'h'; text: string }
  | { t: 'ul'; items: string[] }
  /** 차례대로 따라 하는 순서 */
  | { t: 'ol'; items: string[] }
  | { t: 'tip'; text: string }
  | { t: 'note'; text: string }
  /** 왼쪽 칸(누르는 것) / 오른쪽 칸(하는 일) 표 */
  | { t: 'table'; head: [string, string]; rows: Array<[string, string]> }
  /** 환경설정의 단축키를 그대로 펼친 표 */
  | { t: 'shortcuts' }
  /** 따라 하기 단계들 (P70): 할 일 + 해 보면 보이는 것, 그 창·화면을 곧바로 여는 '열어 보기' 단추 */
  | { t: 'steps'; items: HelpStep[] }
  /** 설명서에서 곧바로 받는 파일 단추 (P70 연습용 가상 명렬표) */
  | { t: 'download'; file: HelpDownload }
  /** 이 아래 블록은 '▸ 더 자세히'로 접어 둔다 (P112 - 긴 주제는 기본 몇 줄만 먼저) - 한 주제에 하나만 */
  | { t: 'more' };

/** 따라 하기의 한 단계 */
export interface HelpStep {
  /** 할 일 한 줄 */
  text: string;
  /** 해 보면 보이는 것 한 줄 */
  see: string;
  /** '열어 보기' 단추가 하는 일 = 그 단축키 기능 (환경설정 단축키 표의 id - 키가 없어도 된다) */
  open?: ShortcutId;
}

/** 설명서에서 받는 파일 */
export type HelpDownload = 'practice-roster';

/** 사용 예: 실제로 겪을 만한 일 하나를 처음부터 끝까지 따라 하는 순서 */
export interface HelpExample {
  title: string;
  steps: string[];
}

/** 세부 기능 */
export interface HelpTopic {
  /** 창 목록의 `help`가 이 id를 가리킨다 (app/windowList) */
  id: string;
  icon: string;
  title: string;
  /** 목록에 한 줄로 보이는 설명 */
  summary: string;
  /** 세부 설명 */
  blocks: HelpBlock[];
  /** 사용 예. 모든 기능에 하나 이상 둔다. */
  examples: HelpExample[];
  /** 함께 보면 좋은 항목 */
  related?: string[];
  /** 서버를 쓰는 기능 - SPL5(라이트)에는 없다: 라이트의 설명서는 세부 설명 위에 그렇다고 알린다 (P66-4) */
  server?: boolean;
  /** 지금 목차·분류·검색에 보이지 않는다(P112 - SPL5가 꺼진 동안의 SPL5 주제) - 창의 주제·주소로는 그대로 열린다 */
  hidden?: boolean;
}

/** 기능별 분류(장). 설명서 첫 화면에 카드로 보인다. */
export interface HelpCategory {
  id: string;
  icon: string;
  title: string;
  /** 첫 화면 카드에 보이는 한 줄 */
  summary: string;
  topics: HelpTopic[];
}
