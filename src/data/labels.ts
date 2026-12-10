// 라벨 쓰기 (DESIGN 4-3). 라벨 관리 창·쓰는 칸('+ 새 라벨')이 이것으로 라벨을 만들고 고친다 - 저장 도우미(repo)를 거친다.
//
// - 라벨 하나 = 문서 하나. 이름·색·상위·속성·차례를 바꾸면 **그 라벨 문서의 바뀐 칸만** 고친다
//   (V4는 라벨 목록 문서 하나를 통째로 다시 쓰고, 이름을 바꾸면 그 라벨이 붙은 항목을 모두 돌며 고쳐 썼다 - 항목은 id로 가리키므로 그럴 일이 없다).
// - 차례는 옮긴 라벨만 새 값(domain/order rekeyOrders). 새 라벨은 그 종류의 맨 뒤.
// - 지우기 = 지운 표시(휴지통에서 되살린다). 지운 상위의 하위는 고쳐 쓰지 않는다 - 맨 위 단계로 보이다가 상위를 되살리면 돌아온다(domain/labelTree).
// - 이름은 같은 종류 안에서 겹치지 않게 저장 때 본다(labelNameProblem).
// 쓰기 묶음(WriteOp)을 짓는 부분은 순수 함수라 서버 없이 시험한다. 적기·안내·되돌리기는 아래 save… 함수.
import { cleanLabelName, DEFAULT_LABELS, labelProps, splitParentChild } from '../domain/labels';
import { isOrderKey, orderBetween, ordersBetween, rekeyOrders } from '../domain/order';
import { batch, newPath, writeOp, type Changes, type WriteOp } from './repo';
import { recordUndo } from './undo';
import type { Editable, ItemKind, LabelProps, Stored } from './types';

type LabelDoc = Stored<'labels'>;

/** 라벨 관리 창이 들고 고치는 한 줄 */
export interface LabelDraft {
  id: string;
  name: string;
  color: string;
  parentId: string | null;
  props?: LabelProps;
}

/** 새 라벨에 적는 것 */
export interface NewLabel {
  name: string;
  color: string;
  parentId?: string | null;
  props?: LabelProps;
}

/** 이름 검사 - 빈 이름, 같은 종류 안에서 겹치는 이름. 문제가 없으면 null */
export function labelNameProblem(labels: ReadonlyArray<{ name: string }>): string | null {
  const seen = new Set<string>();
  for (const l of labels) {
    const name = cleanLabelName(l.name);
    if (!name) return '이름이 빈 라벨이 있습니다. 이름을 적거나 지워 주세요.';
    if (seen.has(name)) return `'${name}' 라벨이 둘 있습니다. 이름을 다르게 해 주세요.`;
    seen.add(name);
  }
  return null;
}

/** 그 종류에서 가장 뒤 차례 값 (틀린 값은 건너뛴다) */
function lastOrder(live: readonly LabelDoc[]): string | null {
  let last: string | null = null;
  for (const l of live) if (isOrderKey(l.order) && (last === null || l.order > last)) last = l.order;
  return last;
}

function newLabelData(kind: ItemKind, fields: NewLabel, order: string): Editable<'labels'> {
  const data: Editable<'labels'> = {
    kind,
    name: cleanLabelName(fields.name),
    color: fields.color,
    // 상위/하위는 메모·기록 라벨만 (DESIGN 4-3)
    parentId: kind === 'note' ? (fields.parentId ?? null) : null,
    order,
  };
  // 속성은 일정 라벨만 - 모두 채워 적는다(읽는 쪽은 labelProps로 같게 읽는다)
  if (kind === 'event') data.props = labelProps(fields.props);
  return data;
}

/** 새 라벨 하나 (그 종류의 맨 뒤). live = 그 공간·그 종류의 살아 있는 라벨 */
export function createLabelOp(sid: string, kind: ItemKind, fields: NewLabel, live: readonly LabelDoc[]): { op: WriteOp; id: string } {
  const at = newPath(sid, 'labels');
  return { op: writeOp.create(at, newLabelData(kind, fields, orderBetween(lastOrder(live), null))), id: at.id };
}

/**
 * 이름으로 라벨 찾기·만들기 (쓰는 칸의 '+ 새 라벨'·첫·마지막 줄 '#라벨#' - 저장할 때 항목과 한 묶음으로 적는다).
 * 같은 이름(다듬은 뒤)이 있으면 그 라벨, 없으면 새로(그 종류의 맨 뒤에 차례대로). ids는 names 차례대로(겹친 이름은 하나).
 */
export function ensureLabelOps(
  sid: string,
  kind: ItemKind,
  names: readonly string[],
  live: readonly LabelDoc[],
  opts: { splitParent?: boolean } = {},
): { ids: string[]; ops: WriteOp[] } {
  const byName = new Map(live.map((l) => [cleanLabelName(l.name), l.id]));
  const ids: string[] = [];
  const ops: WriteOp[] = [];
  let last = lastOrder(live);
  const find = (name: string, parentId: string | null): string => {
    let id = byName.get(name);
    if (!id) {
      const at = newPath(sid, 'labels');
      last = orderBetween(last, null);
      ops.push(writeOp.create(at, newLabelData(kind, { name, color: kind === 'event' ? 'blue' : 'green', parentId }, last)));
      byName.set(name, at.id);
      id = at.id;
    }
    return id;
  };
  for (const raw of names) {
    const name = cleanLabelName(raw);
    if (!name) continue;
    const pair = splitParentChild(name);
    // 'AAA-BBB' = 상위 AAA 아래 하위 BBB (그 이름의 라벨이 이미 있으면 그대로 그 라벨) - 메모 라벨만
    if (opts.splitParent && kind === 'note' && pair && !byName.has(name)) {
      const parent = find(pair.parent, null);
      // 붙는 것은 하위뿐 - 상위는 트리로만 이어진다(상위를 따로 붙이지 않는다)
      const child = find(pair.child, parent);
      if (!ids.includes(child)) ids.push(child);
      continue;
    }
    const id = find(name, null);
    if (!ids.includes(id)) ids.push(id);
  }
  return { ids, ops };
}

/** 기본 라벨 (그 종류에 라벨이 하나도 없을 때 - domain/labels DEFAULT_LABELS, id를 정해 두었다) */
export function defaultLabelOps(sid: string, kind: ItemKind): WriteOp[] {
  const list = DEFAULT_LABELS[kind];
  const keys = ordersBetween(null, null, list.length);
  return list.map((d, i) =>
    writeOp.create({ sid, coll: 'labels', id: d.id }, newLabelData(kind, { name: d.name, color: d.color, props: d.props }, keys[i])),
  );
}

const sameProps = (a: LabelProps | undefined, b: LabelProps | undefined) => {
  const x = labelProps(a);
  const y = labelProps(b);
  return (Object.keys(x) as (keyof LabelProps)[]).every((k) => x[k] === y[k]);
};

/**
 * 라벨 관리 창의 저장 → 쓰기 묶음. 바뀐 칸만 고치고(라벨마다 patch 하나), 지운 것은 지운 표시, 차례는 옮긴 것만 새 값.
 *   live    = 그 종류의 살아 있는 라벨 (지금 사본)
 *   next    = 창에서 고친 줄 (보이는 차례대로 - 상위/하위면 평평하게 늘어놓은 차례, 지운 것은 빼고)
 *   removed = 창에서 지운 라벨 id
 */
export function labelSaveOps(
  sid: string,
  kind: ItemKind,
  live: readonly LabelDoc[],
  next: readonly LabelDraft[],
  removed: readonly string[],
): WriteOp[] {
  const byId = new Map(live.map((l) => [l.id, l]));
  const rows = next.filter((d) => byId.has(d.id));
  const keys = rekeyOrders(rows.map((d) => byId.get(d.id)!.order));
  const ops: WriteOp[] = [];
  rows.forEach((d, i) => {
    const before = byId.get(d.id)!;
    const changes: Changes<'labels'> = {};
    const name = cleanLabelName(d.name);
    if (name !== before.name) changes.name = name;
    if (d.color !== before.color) changes.color = d.color;
    if (kind === 'note' && (d.parentId ?? null) !== (before.parentId ?? null)) changes.parentId = d.parentId ?? null;
    if (kind === 'event' && !sameProps(d.props, before.props)) changes.props = labelProps(d.props);
    if (keys[i] !== before.order) changes.order = keys[i];
    if (Object.keys(changes).length > 0) ops.push(writeOp.patch({ sid, coll: 'labels', id: d.id }, changes, before));
  });
  for (const id of removed) {
    if (byId.has(id)) ops.push(writeOp.remove({ sid, coll: 'labels', id }));
  }
  return ops;
}

// ─────────────── 겹친 'Claude요청' 라벨 합치기 (12-10 - 관리자 계정에 잠긴 라벨이 둘) ───────────────

/**
 * 서버가 만든 잠긴 라벨(system)이 둘 이상이면 하나로 합치는 쓰기 묶음. 겹침이 없으면 null.
 * 남길 것 = 살아 있는 잠긴 라벨 중 가장 먼저 만든 것. 다른 잠긴 라벨(살아 있든 지웠든)이 붙은 항목은 남길 라벨로 옮겨 붙이고,
 * 살아 있는 나머지는 지운 표시. 잠긴 라벨은 이름을 바꾸거나 지울 수 없어 같은 이름 둘이면 라벨 관리 저장이 늘 막혔다.
 * 생긴 길: 휴지통·'삭제된 라벨 복구'가 옛 잠긴 라벨을 되살릴 때 서버가 이미 새 라벨에 표시를 달아 둔 경우(아래 systemPeerOf가 막는다).
 */
export function systemLabelMergeOps(
  sid: string,
  labels: readonly LabelDoc[],
  items: readonly Stored<'items'>[],
): { keepId: string; removed: number; moved: number; ops: WriteOp[] } | null {
  const sys = labels.filter((l) => l.kind === 'note' && l.system);
  const live = sys.filter((l) => !l.deletedAt);
  if (live.length === 0) return null;
  const keep = [...live].sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0) || (a.id < b.id ? -1 : 1))[0];
  const others = new Set(sys.filter((l) => l.id !== keep.id).map((l) => l.id));
  const ops: WriteOp[] = [];
  let moved = 0;
  for (const it of items) {
    if (it.deletedAt) continue;
    const ids = it.labelIds ?? [];
    if (!ids.some((id) => others.has(id))) continue;
    const next = [...new Set(ids.map((id) => (others.has(id) ? keep.id : id)))];
    ops.push(writeOp.patch({ sid, coll: 'items', id: it.id }, { labelIds: next }, it));
    moved += 1;
  }
  const extra = live.filter((l) => l.id !== keep.id);
  for (const l of extra) ops.push(writeOp.remove({ sid, coll: 'labels', id: l.id }));
  if (extra.length === 0 && moved === 0) return null;
  return { keepId: keep.id, removed: extra.length, moved, ops };
}

/** 지운 잠긴 라벨을 되살리려는데 같은 종류의 잠긴 라벨이 이미 살아 있으면 그 라벨 (되살리면 겹친다) */
export function systemPeerOf(label: LabelDoc | undefined, labels: readonly LabelDoc[]): LabelDoc | null {
  if (!label?.system) return null;
  return labels.find((l) => l.id !== label.id && !l.deletedAt && l.kind === label.kind && l.system === label.system) ?? null;
}

/** 겹친 잠긴 라벨 합치기 (라벨 관리 '하나로 합치기'). 실패는 안내하고 던진다 */
export async function mergeSystemLabels(ops: WriteOp[], sid: string): Promise<void> {
  if (ops.length === 0) return;
  const undo = await batch(ops);
  recordUndo(sid, "🏷️ 겹친 'Claude요청' 라벨을 하나로 합쳤습니다.", undo, { what: '라벨 합치기' });
}

// ─────────────── 적기 (안내·되돌리기) ───────────────

/** 새 라벨을 만들고 안내(되돌리기 = 지운 표시). 새 id를 돌려준다. 실패는 안내하고 던진다 */
export async function addLabel(sid: string, kind: ItemKind, fields: NewLabel, live: readonly LabelDoc[]): Promise<string> {
  const { op, id } = createLabelOp(sid, kind, fields, live);
  const undo = await batch([op]);
  recordUndo(sid, `🏷️ '${cleanLabelName(fields.name)}' 라벨을 더했습니다.`, undo, { what: '라벨 더하기' });
  return id;
}

/** 라벨 관리 창의 저장. 바뀐 것이 없으면 쓰지 않는다. 실패는 안내하고 던진다 */
export async function saveLabels(sid: string, ops: WriteOp[], message = '🏷️ 라벨을 저장했습니다.'): Promise<void> {
  if (ops.length === 0) return;
  const undo = await batch(ops);
  recordUndo(sid, message, undo, { what: '라벨 저장' });
}

export async function addDefaultLabels(sid: string, kind: ItemKind): Promise<void> {
  const undo = await batch(defaultLabelOps(sid, kind));
  recordUndo(sid, '🏷️ 기본 라벨을 넣었습니다.', undo, { what: '기본 라벨 넣기' });
}

/** 지운 라벨 되살리기 (라벨 관리 '삭제된 라벨 복구') */
export async function restoreLabels(sid: string, ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  const undo = await batch(ids.map((id) => writeOp.restore({ sid, coll: 'labels', id })));
  recordUndo(sid, `🏷️ 라벨 ${ids.length}개를 되살렸습니다.`, undo, { what: '라벨 되살리기' });
}
