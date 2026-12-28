import { describe, expect, it } from 'vitest';
import { SHORTCUT_ACTIONS } from '../../domain/shortcuts';
import { findFeatures, foldText, SETTINGS_INDEX, type FeatureContext } from './featureIndex';

// 검색 '⚙️ 기능' (P89-7). 환경설정 구역 목록이 탭 파일과 같은지는 파일 글로 본다(?raw).
const sources = import.meta.glob('../settings/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** 파일 → 그 구역이 서는 탭 */
const FILE_TAB: Record<string, string> = {
  ViewTab: 'view',
  LayoutTab: 'layout',
  NotifyTab: 'notify',
  SchoolTab: 'school',
  AppTab: 'app',
  ResetSection: 'app',
  LiteDataSections: 'app',
  PcHelperSection: 'app',
  AdminsSection: 'dev',
  DevErrorsSection: 'dev',
  DevHolidaysSection: 'dev',
  Sp5AccessSection: 'dev',
  Spl5SwitchSection: 'dev',
  UsersSection: 'dev',
};

/** 파일에 적힌 구역 id (<Section … id="…"> · data-settings-section="…") */
function sectionIdsOf(src: string): string[] {
  const ids: string[] = [];
  for (const m of src.matchAll(/<Section\b/g)) {
    const head = src.slice(m.index, m.index + 600);
    const id = /\sid="([^"]+)"/.exec(head.slice(0, head.indexOf('>') + 1 || head.length));
    if (id) ids.push(id[1]);
  }
  for (const m of src.matchAll(/data-settings-section="([^"]+)"/g)) ids.push(m[1]);
  return ids;
}

const found = Object.entries(sources)
  .filter(([path]) => !path.endsWith('.test.tsx'))
  .flatMap(([path, src]) => {
    const name = path.split('/').pop()!.replace('.tsx', '');
    return sectionIdsOf(src).map((id) => ({ name, tab: FILE_TAB[name], id }));
  });

const ctx = (over: Partial<FeatureContext> = {}): FeatureContext => ({ runnable: () => true, lite: false, phone: false, admin: false, topics: [], ...over });
const keys = (term: string, over?: Partial<FeatureContext>) => findFeatures(term, ctx(over)).map((h) => h.key);

describe('환경설정 구역 목록', () => {
  it('탭 파일의 구역은 모두 목록에 있다 (새 구역을 더하면 여기에도)', () => {
    expect(found.length).toBeGreaterThan(20);
    const missing = found.filter((f) => !f.tab || !SETTINGS_INDEX.some((e) => e.tab === f.tab && e.section === f.id)).map((f) => `${f.name}: ${f.id}`);
    expect(missing).toEqual([]);
  });

  it('목록의 구역은 탭 파일에 있다 (지운 구역이 남지 않게)', () => {
    const stale = SETTINGS_INDEX.filter((e) => e.section && !found.some((f) => f.tab === e.tab && f.id === e.section)).map((e) => `${e.tab}: ${e.section}`);
    expect(stale).toEqual([]);
  });
});

describe('findFeatures', () => {
  it('빈 말은 찾지 않는다', () => {
    expect(findFeatures('  ', ctx())).toEqual([]);
  });

  it('띄어쓰기·가운뎃점과 상관없이 찾는다', () => {
    expect(foldText('일정·알림 (앱을 닫아도)')).toBe('일정알림앱을닫아도');
    expect(keys('휴지 통')).toContain('run:trash');
  });

  it('이름에 든 것이 먼저, 같으면 기능 → 환경설정 → 설명서', () => {
    const topics = [{ id: 'timetable', icon: '🗂️', title: '시간표', summary: '저장된 시간표' }];
    const k = keys('시간표', { topics });
    expect(k.indexOf('run:timetable')).toBeLessThan(k.indexOf('help:timetable'));
    // '주말'은 단축키 '주말 보이기 / 숨기기'(이름) → 환경설정 '화면 표시'(찾는 말)
    const w = keys('주말');
    expect(w[0]).toBe('run:toggleWeekend');
    expect(w).toContain('setting:layout:display');
  });

  it('환경설정은 찾는 말로도 - 다크 = 화면 밝기, 낱말 여럿은 모두 들어야', () => {
    expect(keys('다크')).toContain('setting:view:theme');
    expect(keys('카드 열')).toContain('setting:layout:cardCols');
    expect(keys('카드 열 없는말')).toEqual([]);
  });

  it('판·기기·관리자에 따라 없는 구역은 뺀다', () => {
    expect(keys('푸시')).toContain('setting:notify:push');
    expect(keys('푸시', { lite: true })).not.toContain('setting:notify:push');
    expect(keys('SP5로 옮기기')).not.toContain('setting:app:sp5-move');
    expect(keys('SP5로 옮기기', { lite: true })).toContain('setting:app:sp5-move');
    expect(keys('카드 차례')).not.toContain('setting:layout:phoneCards');
    expect(keys('카드 차례', { phone: true })).toContain('setting:layout:phoneCards');
    expect(keys('공휴일')).not.toContain('setting:dev:dev-holidays');
    expect(keys('공휴일', { admin: true })).toContain('setting:dev:dev-holidays');
  });

  it('기능은 할 일이 있는 것만 · SPL5는 서버 기능을 뺀다 · 지금 칸에 하는 것은 없다', () => {
    expect(keys('휴지통', { runnable: (id) => id !== 'trash' })).not.toContain('run:trash');
    const server = SHORTCUT_ACTIONS.find((a) => a.server)!;
    expect(keys(server.label)).toContain(`run:${server.id}`);
    expect(keys(server.label, { lite: true })).not.toContain(`run:${server.id}`);
    expect(keys('체크리스트')).not.toContain('run:checklist');
    expect(keys('검색')).not.toContain('run:search');
  });

  it('설명서는 제목·한 줄 설명으로', () => {
    const topics = [{ id: 'alarm', icon: '⏰', title: '일정 알림', summary: '시각에 맞춰 울린다' }];
    expect(keys('울린다', { topics })).toEqual(['help:alarm']);
  });
});
