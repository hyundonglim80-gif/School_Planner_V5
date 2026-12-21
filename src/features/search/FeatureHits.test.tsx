import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { textWithGlyphs } from '../../ui/glyphText';

// 검색 '⚙️ 기능' 묶음 (P89-7). 여는 일은 흉내만 - 무엇을 열었나 본다
vi.mock('../../data/firebase', () => ({ auth: {}, db: {}, googleProvider: {} }));
vi.mock('../../data/admins', () => ({ useIsAdmin: () => false, useIsSuperAdmin: () => false }));
const opened = vi.hoisted(() => [] as unknown[][]);
vi.mock('../../app/windows', async (orig) => ({
  ...(await orig<typeof import('../../app/windows')>()),
  openWindow: (...a: unknown[]) => void opened.push(['open', ...a]),
}));
vi.mock('../../app/keys', async (orig) => ({
  ...(await orig<typeof import('../../app/keys')>()),
  canRun: () => true,
  runFromButton: (id: string) => void opened.push(['run', id]),
}));

import FeatureHits from './FeatureHits';

const rows = () => [...document.querySelectorAll<HTMLElement>('[data-search-feature]')];

beforeEach(() => {
  opened.length = 0;
});

describe('검색 기능 묶음', () => {
  it('검색 항목을 따른다 (P91) - 설명서만이면 설명서 줄만 모두, 빈 안내 · 설명서를 빼면 설명서 줄이 없다', async () => {
    const { container, rerender } = render(
      <FeatureHits term="" onPicked={vi.fn()} show={{ features: false, help: true }} expand empty={<p data-empty>빈 안내</p>} />,
    );
    expect(container.querySelector('[data-empty]')).not.toBeNull();
    rerender(<FeatureHits term="시간표" onPicked={vi.fn()} show={{ features: false, help: true }} expand empty={<p data-empty>빈 안내</p>} />);
    await waitFor(() => expect(document.querySelector('[data-search-feature="help:timetable"]')).not.toBeNull());
    expect(rows().every((r) => r.dataset.searchFeature!.startsWith('help:'))).toBe(true);
    expect(rows()).toHaveLength(Number(document.querySelector('[data-search-features]')!.getAttribute('data-search-features')));
    expect(document.querySelector('[data-search-features-more]')).toBeNull();
    expect(textWithGlyphs(document.querySelector('[data-search-features]')!)).toContain('설명서');
    rerender(<FeatureHits term="시간표" onPicked={vi.fn()} show={{ features: true, help: false }} />);
    expect(rows().some((r) => r.dataset.searchFeature!.startsWith('help:'))).toBe(false);
    expect(rows()[0].dataset.searchFeature).toBe('run:timetable');
    rerender(<FeatureHits term="시간표" onPicked={vi.fn()} show={{ features: false, help: false }} />);
    expect(rows()).toHaveLength(0);
  });

  it('치는 말이 없거나 찾은 것이 없으면 서지 않는다', () => {
    const { container, rerender } = render(<FeatureHits term="" onPicked={vi.fn()} />);
    expect(container.innerHTML).toBe('');
    rerender(<FeatureHits term="없는말없는말" onPicked={vi.fn()} />);
    expect(container.innerHTML).toBe('');
  });

  it('환경설정 줄 = 탭 이름 배지 · 누르면 그 탭의 그 구역으로 (onPicked 먼저)', () => {
    const picked = vi.fn();
    render(<FeatureHits term="다크" onPicked={picked} />);
    const row = document.querySelector<HTMLElement>('[data-search-feature="setting:view:theme"]')!;
    expect(textWithGlyphs(row)).toContain('환경설정 · 보기');
    expect(textWithGlyphs(row)).toContain('화면 밝기');
    fireEvent.click(row);
    expect(picked).toHaveBeenCalled();
    expect(opened).toEqual([['open', 'settings', { tab: 'view', section: 'theme' }]]);
  });

  it('앞 세 줄 + 더 보기 · 기능은 단축키와 같은 일 · 설명서는 처음 칠 때 받아 그 항목으로', async () => {
    render(<FeatureHits term="시간표" onPicked={vi.fn()} />);
    expect(rows()[0].dataset.searchFeature).toBe('run:timetable');
    // 설명서 주제를 받으면 '시간표' 항목이 더해진다
    await waitFor(() => expect(document.querySelector('[data-search-features]')!.getAttribute('data-search-features')).not.toBe('1'));
    const total = Number(document.querySelector('[data-search-features]')!.getAttribute('data-search-features'));
    expect(rows()).toHaveLength(Math.min(3, total));
    if (total > 3) {
      fireEvent.click(document.querySelector('[data-search-features-more]')!);
      expect(rows()).toHaveLength(total);
    }
    fireEvent.click(document.querySelector('[data-search-feature="help:timetable"]')!);
    fireEvent.click(rows()[0]);
    expect(opened).toEqual([
      ['open', 'help', { topic: 'timetable' }],
      ['run', 'timetable'],
    ]);
  });
});
