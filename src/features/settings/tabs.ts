// 환경설정 창의 탭 이름 (SettingsWindow가 그리고, 검색 '⚙️ 기능'(P89-7 features/search/featureIndex)이 탭 이름을 적는다 -
// 검색 창이 환경설정 창 전체를 받지 않게 이름만 여기 둔다).
export type SettingsTabId = 'view' | 'layout' | 'notify' | 'school' | 'shortcuts' | 'app' | 'dev';

export const SETTINGS_TABS: ReadonlyArray<{ id: SettingsTabId; label: string; ready: boolean; dev?: true }> = [
  { id: 'view', label: '보기', ready: true },
  { id: 'layout', label: '화면 배치', ready: true },
  // 일정 알림(앱을 닫아도) - P8-2 서버 푸시
  { id: 'notify', label: '알림', ready: true },
  // 이월 기간(P3-3) · 교사 유형 → 시간표 창 P6-1 · 우리 학교 P6-3
  { id: 'school', label: '학교', ready: true },
  { id: 'shortcuts', label: '단축키', ready: true },
  { id: 'app', label: '앱', ready: true },
  // 관리자 계정만(P14-2 '개발자' → P33-1 '관리자', 탭 id는 그대로 - 단축키·점검이 쓴다) - 관리자 계정 P33-1 · - 공휴일 받기 P14-3 · 오류 기록 P14-2 ■5 (나이스 키·공유 그룹 점검은 V4 그대로. 라벨 상태는 '앱' 탭 '이 기기 사본'이 맡는다 - P2-3,
  // V4 labelDiagnostics는 라벨 문서를 못 읽어 기본값으로 때웠는지를 가리던 것 - V5는 라벨이 문서마다라 그런 때우기가 없다)
  { id: 'dev', label: '관리자', ready: true, dev: true },
];

export const settingsTabLabel = (id: SettingsTabId): string => SETTINGS_TABS.find((t) => t.id === id)?.label ?? id;
