/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHIP_BLUE, CHIP_GRAY, CHIP_GREEN, CHIP_INFO, COUNT_BADGE } from './chips';

// P93-8 칩 꼴 셋 - 정보 칩·개수 배지는 테두리 없이 한 모양, 쓰는 곳은 이 값으로만
const src = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('칩 꼴 (P93-8)', () => {
  it('정보 칩·개수 배지는 테두리가 없다', () => {
    for (const c of [CHIP_INFO, CHIP_GRAY, CHIP_BLUE, CHIP_GREEN, COUNT_BADGE]) expect(c).not.toMatch(/(^|\s)border/);
  });

  it('정보 칩은 라벨 칩과 같은 작은 모서리, 개수 배지는 동그라미', () => {
    expect(CHIP_INFO.split(/\s+/)).toContain('rounded');
    expect(COUNT_BADGE.split(/\s+/)).toContain('rounded-full');
  });

  it('하루 칸 개수 배지·⏰ 알림 칩·☑ 체크 칩은 이 값을 쓴다', () => {
    const events = src('../features/day/DayEvents.tsx');
    expect(events).toContain('data-event-count={count} className={COUNT_BADGE}');
    expect(events).toMatch(/data-event-alarm[\s\S]{0,200}\$\{CHIP_INFO\}/);
    expect(src('../features/day/DayJournal.tsx')).toContain('className={COUNT_BADGE}');
    expect(src('../features/notes/EntryCard.tsx')).toMatch(/data-entry-checks[\s\S]{0,200}\$\{CHIP_INFO\}/);
  });
});
