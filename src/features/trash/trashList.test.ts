// 휴지통 목록 - 종류·탭·지운 때 차례, 자동 비우기 기간, 드라이브 첨부 정리(V5에서 올린 것만·남는 항목이 쓰면 남김)
import { describe, expect, it, vi } from 'vitest';
import { driveFilesToClean, expiredOf, tabOf, trashEntries } from './trashList';

vi.mock('../../data/firebase', () => ({ auth: {}, db: {} }));

const ts = (ms: number) => ({ toMillis: () => ms });
const DAY = 86_400_000;
const NOW = 100 * DAY;

describe('휴지통 목록', () => {
  const entries = trashEntries({
    items: {
      a: { id: 'a', kind: 'event', date: '2026-10-07', endDate: '2026-10-09', text: '기간 일정', deletedAt: ts(NOW - DAY) },
      b: { id: 'b', kind: 'note', date: '2026-10-07', text: '기록', deletedAt: ts(NOW - 10 * DAY), deletedBy: 'v4-import' },
      c: { id: 'c', kind: 'note', date: null, text: '', deletedAt: ts(NOW - 2 * DAY), attachments: [{ name: '사진.png' }] },
      live: { id: 'live', kind: 'event', date: '2026-10-07', text: '살아 있음', deletedAt: null },
    },
    labels: { l1: { id: 'l1', name: '회의', kind: 'note', deletedAt: ts(NOW - 3 * DAY) } },
    ddays: [{ id: 'd1', title: '수능', date: '2026-11-19', deletedAt: NOW - 4 * DAY }, { id: 'd2', title: '살아 있음', date: '2026-12-01' }],
    now: NOW,
  });

  it('지운 것만, 지운 때 차례 (최근 먼저)', () => {
    expect(entries.map((e) => e.key)).toEqual(['event:a', 'memo:c', 'label:l1', 'dday:d1', 'journal:b']);
    expect(entries[0]).toMatchObject({ when: '2026-10-07 ~ 10.9', text: '기간 일정' });
    expect(entries[1].text).toBe('📎 사진.png');
    expect(entries.find((e) => e.id === 'b')?.byV4).toBe(true);
  });

  it('탭: 라벨·D-Day는 기타', () => {
    expect(entries.map((e) => tabOf(e.kind))).toEqual(['event', 'memo', 'etc', 'etc', 'memo']);
  });

  it('시간표(P6-1)도 기타 탭에', () => {
    const t = trashEntries({
      items: {},
      labels: {},
      ddays: [],
      timetables: {
        t1: { id: 't1', name: '2학기', from: '2026-08-17', to: '2027-02-28', deletedAt: ts(NOW) },
        t2: { id: 't2', name: '살아 있음', from: '2026-03-01', to: '2027-02-28' },
        s1: { id: 's1', name: '1학기', kind: 'saved', from: '', to: '', deletedAt: ts(NOW - 1000) },
      },
      now: NOW,
    });
    // 적용된 것은 그 기간 · 저장된 시간표(P37 - 이름·표만)는 '저장된 시간표'
    expect(t.map((e) => [e.key, e.text, tabOf(e.kind)])).toEqual([
      ['timetable:t1', '⏰ 2학기 (8.17~2.28 적용)', 'etc'],
      ['timetable:s1', '⏰ 1학기 (저장된 시간표)', 'etc'],
    ]);
  });

  it('진도(P6-2)도 기타 탭에 - 과정은 과목 · 반', () => {
    const t = trashEntries({
      items: {},
      labels: {},
      ddays: [],
      progress: {
        p1: { id: 'p1', key: '국어', lessons: [{}, {}], deletedAt: ts(NOW) },
        p2: { id: 'p2', key: '5-2 과학', subject: '과학', classes: ['5-2', '5-3'], lessons: [{}], deletedAt: ts(NOW - 1000) },
        p3: { id: 'p3', key: '수학', lessons: [] },
      },
      now: NOW,
    });
    expect(t.map((e) => tabOf(e.kind))).toEqual(['etc', 'etc']);
    expect(t.find((e) => e.id === 'p1')?.text).toBe('📘 국어 진도 (2차시)');
    expect(t.find((e) => e.id === 'p2')?.text).toContain('과학');
  });

  it('자동 비우기: 기간보다 먼저 지운 것만, 0은 끄기', () => {
    expect(expiredOf(entries, 7, NOW).map((e) => e.id)).toEqual(['b']);
    expect(expiredOf(entries, 0, NOW)).toEqual([]);
  });

  it('드라이브 정리: V5에서 올린 것만, 남는 항목이 쓰면 남긴다', () => {
    const purged = [
      { id: 'p1', kind: 'note', attachments: [{ name: 'a', driveId: 'F1' }, { name: 'b', url: 'https://drive.google.com/uc?export=download&id=F2' }, { name: 'c', driveId: 'F3' }] },
      { id: 'p2', kind: 'note', src: { path: 'x' }, attachments: [{ name: 'd', driveId: 'F4' }] },
    ];
    const rest = [{ id: 'r', kind: 'note', attachments: [{ name: 'c', driveId: 'F3' }] }];
    expect(driveFilesToClean(purged, rest)).toEqual(['F1', 'F2']);
  });

  it('드라이브 정리: 연결한 것(드라이브에서 고른 원본·웹 주소)은 지우지 않고, 남는 항목이 연결한 파일도 남긴다 (12-28)', () => {
    const purged = [
      {
        id: 'p1',
        kind: 'note',
        attachments: [
          { name: '원본.hwp', driveId: 'G1', url: 'https://drive.google.com/file/d/G1/view', link: 'drive' },
          { name: '누리집', url: 'https://drive.google.com/file/d/G2/view', link: 'url' },
          { name: '올린 것', driveId: 'F5' },
        ],
      },
    ];
    const rest = [{ id: 'r', kind: 'note', attachments: [{ name: '올린 것', driveId: 'F5', link: 'drive' }] }];
    expect(driveFilesToClean(purged, [])).toEqual(['F5']);
    expect(driveFilesToClean(purged, rest)).toEqual([]);
  });
});
