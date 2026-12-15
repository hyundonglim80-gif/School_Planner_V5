// 수업 '비고' → 그 수업에 이은 메모 (P91-2 12-14 사용자 '수업에 메모를 링크시킬 수 있으니 비고칸이 필요 없을 것 같아' → 결정 카드 '비고를 메모로 옮기고 없애기').
//   비고가 남은 교시(supplies·옛 수업 메모 memo - domain/lessons lessonNote)마다 메모 하나: 글 = 비고 글 그대로(첫 줄이 제목 - 카드에 보이던 그대로),
//   날짜 = 그날(하루 메모 칸에도 보인다), 라벨 '수업 비고'(어느 메모가 옮긴 것인지·한꺼번에 찾고 고르게), 그 교시와 링크(🔗 - 수업 카드에서 그 메모로).
//   그 교시 칸에서는 supplies·memo를 지우고 링크를 더한다 - 메모 만들기와 같은 묶음(날마다 - 반쯤 옮긴 채 남지 않게).
//   메모 id는 날짜·교시로 정한다(bigo-날짜-교시): 두 기기가 함께 옮겨도 메모가 둘이 되지 않는다. 그 자리에 같은 글의 메모가 있으면 잇기만,
//   다른 글이면(옛 판 기기가 다시 적은 비고) -2, -3 …
//   부르는 곳은 BigoMoveRunner(껍데기 - 사본이 서버와 맞춰진 뒤 비고가 남아 있을 때만 이 파일을 나눠 받는다).
import { showToast } from '../../app/toast';
import { ensureLabelOps } from '../../data/labels';
import { writeOps, writeOp, type WriteOp } from '../../data/repo';
import { docsNow, itemsOn, labelTreeOf, type Docs } from '../../data/select';
import type { Stored } from '../../data/types';
import { lessonNote } from '../../domain/lessons';
import { ordersBetween } from '../../domain/order';
import { itemPath } from '../events/eventOps';
import { lessonDayPath } from './lessonOps';

/** 옮긴 메모에 붙이는 라벨 */
export const BIGO_LABEL = '수업 비고';

/** 한 번에 적는 쓰기 수 (저장 도우미 묶음 500 아래 - 날 하나는 쪼개지 않는다) */
const CHUNK = 400;

type Day = Stored<'lessonDays'>;

/** 비고가 남은 교시 하나 */
export interface BigoCell {
  date: string;
  n: number;
  /** 비고 글 (준비물 + 옛 수업 메모) */
  note: string;
  linkIds: readonly string[];
}

/** 비고가 남은 교시들 - 날짜·교시 차례 */
export function bigoCells(days: Readonly<Record<string, Day>>): BigoCell[] {
  const out: BigoCell[] = [];
  for (const day of Object.values(days)) {
    if ((day as { deletedAt?: unknown }).deletedAt) continue;
    for (const [key, cell] of Object.entries(day.periods ?? {})) {
      const n = Number(key);
      const note = lessonNote(cell);
      if (!Number.isInteger(n) || !note) continue;
      out.push({ date: day.id, n, note, linkIds: cell?.linkIds ?? [] });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.n - b.n);
}

/** 정한 메모 id (bigo-날짜-교시, 둘째부터 -2 …) */
export const bigoId = (date: string, n: number, k = 1) => `bigo-${date}-${n}${k > 1 ? `-${k}` : ''}`;

/**
 * 옮기는 쓰기 - 날마다 한 묶음(그날 메모들 만들기 + 그날 칸 고치기), 라벨 만들기는 첫 묶음에.
 */
export function bigoMoveOps(
  sid: string,
  days: Readonly<Record<string, Day>>,
  items: Docs<'items'>,
  labels: Docs<'labels'>,
): { groups: WriteOp[][]; count: number } {
  const cells = bigoCells(days);
  if (cells.length === 0) return { groups: [], count: 0 };
  const label = ensureLabelOps(sid, 'note', [BIGO_LABEL], labelTreeOf(labels, 'note').list);
  const byDate = new Map<string, BigoCell[]>();
  for (const c of cells) byDate.set(c.date, [...(byDate.get(c.date) ?? []), c]);
  const groups: WriteOp[][] = [];
  for (const [date, list] of byDate) {
    const ops: WriteOp[] = [];
    // 그날 메모 목록 맨 뒤에 교시 차례대로
    const last = itemsOn(items, date, 'note').reduce<string | null>((m, d) => (d.order && (m === null || d.order > m) ? d.order : m), null);
    const orders = ordersBetween(last, null, list.length);
    const changes: Record<string, unknown> = {};
    list.forEach((c, i) => {
      const text = c.note;
      // 같은 글이 이미 그 자리에 있으면(다른 기기가 먼저 옮겼다) 잇기만
      let k = 1;
      let id = bigoId(date, c.n);
      while (items[id] && items[id].text !== text) id = bigoId(date, c.n, ++k);
      if (!items[id]) {
        ops.push(
          writeOp.create(itemPath(sid, id), {
            kind: 'note',
            date,
            text,
            labelIds: label.ids,
            order: orders[i],
            linkIds: [`lesson:${date}:${c.n}`],
          }),
        );
      }
      changes[`periods.${c.n}.supplies`] = undefined;
      changes[`periods.${c.n}.memo`] = undefined;
      if (!c.linkIds.includes(id)) changes[`periods.${c.n}.linkIds`] = [...c.linkIds, id];
    });
    ops.push(writeOp.merge(lessonDayPath(sid, date), changes, days[date] ?? null));
    groups.push(ops);
  }
  if (label.ops.length) groups[0] = [...label.ops, ...groups[0]];
  return { groups, count: cells.length };
}

/** 쓰기 묶음을 CHUNK 아래로 모은다 (날 하나는 쪼개지 않는다 - 그날 메모와 칸 고침이 함께 서거나 함께 실패) */
export function chunksOf(groups: readonly WriteOp[][]): WriteOp[][] {
  const out: WriteOp[][] = [];
  let cur: WriteOp[] = [];
  for (const g of groups) {
    if (cur.length && cur.length + g.length > CHUNK) {
      out.push(cur);
      cur = [];
    }
    cur = [...cur, ...g];
  }
  if (cur.length) out.push(cur);
  return out;
}

/** 이 공간의 비고를 옮긴다 (사본에서 읽어). 옮긴 수 - 실패하면 던진다(다음에 열 때 다시) */
export async function runBigoMove(sid: string): Promise<number> {
  const days = docsNow('lessonDays', sid);
  const { groups, count } = bigoMoveOps(sid, days, docsNow('items', sid), docsNow('labels', sid));
  if (count === 0) return 0;
  for (const ops of chunksOf(groups)) await writeOps(ops);
  showToast(`📝 수업 비고 ${count}개를 그 수업에 이은 메모로 옮겼습니다 (라벨 '${BIGO_LABEL}').`, 5000);
  return count;
}

