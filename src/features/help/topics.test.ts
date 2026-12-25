import { describe, it, expect } from 'vitest';
import '../../app/windowList';
import { listWindows } from '../../app/windows';
import { formatActionBinding, SHORTCUT_ACTIONS } from '../../domain/shortcuts';
import { ALL_HELP_TOPICS, HELP_CATEGORIES, INLINE_TOKEN, findHelpTopic, topicText, type HelpBlock } from './topics';

// 설명서 내용 (V4 lib/helpTopics.test.ts에서 옮김 - P9-1). 장 파일의 글은 ?raw로 읽는다.
const chapterSources = import.meta.glob('./chapters/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const helpSource = Object.values(chapterSources).join('\n');

/** 한 항목 안의 모든 글 조각 */
const textsOf = (blocks: HelpBlock[]): string[] =>
  blocks.flatMap((b) => {
    switch (b.t) {
      case 'p':
      case 'h':
      case 'tip':
      case 'note':
        return [b.text];
      case 'ul':
      case 'ol':
        return b.items;
      case 'table':
        return [...b.head, ...b.rows.flat()];
      case 'shortcuts':
      case 'download':
      case 'more':
        return [];
      case 'steps':
        return b.items.flatMap((step) => [step.text, step.see]);
    }
  });

/** 사용 예의 글 */
const exampleTexts = (t: (typeof ALL_HELP_TOPICS)[number]) => t.examples.flatMap((ex) => [ex.title, ...ex.steps]);

const allTexts = ALL_HELP_TOPICS.flatMap((t) => [t.title, t.summary, ...textsOf(t.blocks), ...exampleTexts(t)]);
const topicIds = new Set(ALL_HELP_TOPICS.map((t) => t.id));

describe('설명서 내용', () => {
  it('장 파일을 모두 모았다 (chapters/*.ts = 분류)', () => {
    expect(Object.keys(chapterSources)).toHaveLength(HELP_CATEGORIES.length);
  });

  it('항목 id가 겹치지 않는다', () => {
    expect(topicIds.size).toBe(ALL_HELP_TOPICS.length);
  });

  it('분류마다 세부 기능과 한 줄 설명이 있다', () => {
    for (const category of HELP_CATEGORIES) {
      expect(category.topics.length, category.title).toBeGreaterThan(0);
      expect(category.summary.trim(), category.title).not.toBe('');
    }
  });

  it('모든 세부 기능에 세부 설명과 사용 예가 있다', () => {
    const lacking = ALL_HELP_TOPICS.filter(
      (t) => t.blocks.length === 0 || t.examples.length === 0 || t.examples.some((ex) => !ex.title.trim() || ex.steps.length === 0),
    ).map((t) => t.id);
    expect(lacking).toEqual([]);
  });

  it('분류 id가 겹치지 않는다', () => {
    expect(new Set(HELP_CATEGORIES.map((c) => c.id)).size).toBe(HELP_CATEGORIES.length);
  });

  it('SPL5가 꺼진 동안 SPL5 주제는 목차·검색에서 빠지고 주소·연결로는 열린다 (P112)', () => {
    expect(ALL_HELP_TOPICS.some((t) => t.id === 'lite')).toBe(false);
    expect(HELP_CATEGORIES.find((c) => c.id === 'start')?.topics.some((t) => t.id === 'lite')).toBe(false);
    expect(findHelpTopic('lite')?.category.id).toBe('start');
  });

  // 숨긴 주제(P112 - SPL5가 꺼진 동안의 lite)도 [[연결]]로는 열리므로 findHelpTopic으로 본다
  it('다른 항목으로 가는 연결은 모두 있는 항목을 가리킨다', () => {
    const broken: string[] = [];
    for (const topic of ALL_HELP_TOPICS) {
      for (const id of topic.related || []) {
        if (!findHelpTopic(id)) broken.push(`${topic.id} → related:${id}`);
      }
      for (const text of [...textsOf(topic.blocks), ...exampleTexts(topic)]) {
        for (const m of text.matchAll(/\[\[([a-z0-9-]+)\|/g)) {
          if (!findHelpTopic(m[1])) broken.push(`${topic.id} → [[${m[1]}]]`);
        }
      }
    }
    expect(broken).toEqual([]);
  });

  it('창의 설명서 주제(창 목록 help)는 있는 항목을 가리킨다', () => {
    const broken = listWindows()
      .filter((w) => w.help && !topicIds.has(w.help))
      .map((w) => `${w.id} → ${w.help}`);
    expect(broken).toEqual([]);
  });

  it('단축키 자리표는 있는 기능만 가리킨다', () => {
    const ids = new Set<string>(SHORTCUT_ACTIONS.map((a) => a.id));
    const unknown = allTexts.flatMap((text) => [...text.matchAll(/\{key:([A-Za-z]+)\}/g)].map((m) => m[1])).filter((id) => !ids.has(id));
    expect(unknown).toEqual([]);
  });

  it('꾸밈 기호가 짝이 맞는다 (자리표로 풀리지 않은 기호가 남지 않는다)', () => {
    const leftovers = allTexts
      .map((text) => text.split(INLINE_TOKEN).filter((_, i) => i % 2 === 0).join(''))
      .filter((rest) => /\*\*|\{key:|\{lookback|\[\[|\]\]/.test(rest));
    expect(leftovers).toEqual([]);
  });

  // 바꿀 수 있는 단축키를 글로 적어 두면, 환경설정에서 바꾸는 순간 설명서가 틀린다 (고정 단축키 - #149 - 는 바뀌지 않아 적어도 된다)
  it('바꿀 수 있는 단축키를 글로 적어 두지 않는다', () => {
    // 수식키 없는 기본 키(1 · + · Space … - #149)는 아무 글에나 든 글자라 찾을 수 없다 - 수식키가 붙은 것만 본다
    const written = SHORTCUT_ACTIONS.filter((a) => a.def.key && !a.fixed && (a.def.ctrl || a.def.alt || a.def.shift))
      .map((a) => formatActionBinding(a, a.def))
      .flatMap((text) => (text.includes(' / ') ? [text, text.replace(' / ↓', '')] : [text]))
      .filter((text) => helpSource.includes(text));
    expect(written).toEqual([]);
  });

  it('이월 기간을 숫자로 적어 두지 않는다', () => {
    expect(helpSource).not.toMatch(/최근 \d+일|지난 \d+일/);
  });

  it('따라 하기(P70)는 시작하기 바로 뒤 - 준비 + 일곱 날, 날마다 단계와 열어 보기가 있다', () => {
    expect(HELP_CATEGORIES.map((c) => c.id).slice(0, 2)).toEqual(['start', 'tour']);
    const tour = HELP_CATEGORIES.find((c) => c.id === 'tour')!;
    expect(tour.topics.map((t) => t.id)).toEqual(['tour-start', ...[1, 2, 3, 4, 5, 6, 7].map((d) => `tour-day${d}`)]);
    for (const t of tour.topics.slice(1)) {
      const steps = t.blocks.flatMap((b) => (b.t === 'steps' ? b.items : []));
      expect(steps.length, t.id).toBeGreaterThanOrEqual(4);
      expect(steps.every((s) => s.text && s.see), t.id).toBe(true);
      expect(steps.some((s) => s.open), t.id).toBe(true);
    }
    // 연습용 명렬표 받기는 둘째 날에
    const day2 = tour.topics.find((t) => t.id === 'tour-day2')!;
    expect(day2.blocks.some((b) => b.t === 'download' && b.file === 'practice-roster')).toBe(true);
  });

  it('열어 보기는 있는 단축키 기능만 부른다 (SPL5에 없는 서버 기능·고정 키 기능은 쓰지 않는다)', () => {
    const actions = new Map(SHORTCUT_ACTIONS.map((a) => [a.id, a]));
    const bad = ALL_HELP_TOPICS.flatMap((t) => t.blocks.flatMap((b) => (b.t === 'steps' ? b.items : [])).flatMap((s) => (s.open ? [[t.id, s.open] as const] : [])))
      .filter(([, id]) => !actions.has(id) || actions.get(id)!.server || actions.get(id)!.fixed)
      .map(([t, id]) => `${t} → ${id}`);
    expect(bad).toEqual([]);
  });

  it('자리표가 실제 값으로 풀린다', () => {
    const topic = ALL_HELP_TOPICS.find((t) => t.id === 'forwarding')!;
    const text = topicText(topic, { keyOf: () => 'Alt + Q', lookback: 21 });
    expect(text).toContain('지난 21일');
    expect(text).toContain('Alt + Q');
    expect(text).not.toContain('{lookback}');
  });
});
