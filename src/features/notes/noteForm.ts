// 메모 쓰는 칸이 들고 있는 것과 저장할 것 (순수 - 서버 없이 시험한다). 칸은 NotePanel.tsx.
//
// - 📅 날짜 링크(P10-3 - 메모 하나로): 메모 하나에 날짜 여러 개, 그 날마다 하루 '메모' 칸에 보인다. 날짜가 없으면 메모 화면에만.
//   적기는 domain/noteDates(date = 가장 이른 날, dates = 둘 이상일 때만). 옛 '기록 → 메모' 표시(fromDate)는 적지 않는다.
// - 첫·마지막 줄 '#라벨#'(domain/hashLabels): 저장할 때 라벨로 붙이고 그 줄은 글에서 뗀다 - 사용자가 적은 지시라 본문을 바꾸는 것이 맞다.
//   목록에 없는 이름과 '+ 새 라벨'은 저장할 때 항목과 한 묶음으로 만든다(data/labels ensureLabelOps - actions.ts).
// - 저장 = 바뀐 칸만(원칙 1). 고치던 항목의 완료·즐겨찾기는 누르는 즉시 그 칸만 저장하므로 여기 견주지 않는다(새 항목만 처음 저장 때 함께).
// - 글은 앞뒤 빈칸만 다듬어 적는다(V4 그대로).
// - 제목 칸은 없다(P35 11-13 사용자 요청 - 제목 = 글의 첫 줄, domain/noteTitle). 예전에 적은 제목은 칸을 열 때 글 첫 줄로 올리고(foldTitle),
//   글을 고쳐 저장하면 title 칸을 지운다(글에 담겼다). 글에 손대지 않으면 제목·글 모두 그대로.
// - 🧑‍🎓 학생(studentIds '{classId}/{sid}'): '@이름'·학생 고르기로 더하고 칩 ✕로 뺀다. 글에 적은 '@26040305'(학생 번호 - 12-03 #219, 옛 '#')는 저장할 때 더한다(domain/studentTag - NotePanel).
import { takeHashLabels } from '../../domain/hashLabels';
import { splitParentChild } from '../../domain/labels';
import type { Changes } from '../../data/repo/ops';
import type { LabelTree } from '../../data/select';
import { cleanDates, datesChanges, datesFields, noteDates } from '../../domain/noteDates';
import { foldTitle } from '../../domain/noteTitle';
import { keptTables } from '../../domain/tableCss';
import type { Attachment, Editable, EntryTable, YMD } from '../../data/types';
import type { ItemDoc } from '../events/eventOps';

export interface NoteForm {
  /** 글 - 첫 줄이 제목으로 보인다 (예전 제목은 첫 줄로 올려 둔다) */
  text: string;
  /** 날짜 링크 (차례대로) - 비면 날짜 없는 메모 */
  dates: YMD[];
  labelIds: string[];
  /** '+ 새 라벨'로 적은 이름 - 저장할 때 만든다 */
  newLabels: string[];
  /** 새 항목의 완료·즐겨찾기 (처음 저장할 때 함께) */
  done: boolean;
  favorite: boolean;
  attachments: Attachment[];
  tables: EntryTable[];
  /** 학생 태그 '{classId}/{sid}' */
  studentIds: string[];
}

/**
 * 새 칸 = 미리 고른 라벨(라벨로 보기에서 고른 것)이 없으면 맨 위 라벨(V4 - 기록·메모 모두 첫 라벨).
 * 안 고른 채 저장되면 라벨로 보기의 어느 갈래에도 걸리지 않는다.
 */
export function newNoteForm(date: YMD | null, tree: LabelTree, labelIds?: readonly string[], draftText = ''): NoteForm {
  const preset = labelIds?.filter((id) => tree.byId.has(id)) ?? [];
  return {
    text: draftText,
    dates: date ? [date] : [],
    labelIds: preset.length > 0 ? preset : tree.defaultId ? [tree.defaultId] : [],
    newLabels: [],
    done: false,
    favorite: false,
    attachments: [],
    tables: [],
    studentIds: [],
  };
}

/** 저장된 항목 → 칸 */
export function noteFormOf(item: ItemDoc): NoteForm {
  return {
    text: foldTitle(item),
    dates: noteDates(item),
    labelIds: [...(item.labelIds ?? [])],
    newLabels: [],
    done: !!item.done,
    favorite: !!item.favorite,
    attachments: [...(item.attachments ?? [])],
    tables: [...(item.tables ?? [])],
    studentIds: [...(item.studentIds ?? [])],
  };
}

const keyOf = (f: NoteForm, isNew: boolean) =>
  JSON.stringify([
    f.text.trim(),
    cleanDates(f.dates),
    f.labelIds,
    f.newLabels,
    f.attachments.map((a) => a.url),
    // 칸이 모두 빈 표(▦ 표로 만들기만 한 것)는 저장하지 않으니 손댄 것도 아니다 (P48-1)
    keptTables(f.tables),
    f.studentIds,
    // 고치던 항목의 완료·즐겨찾기는 칸이 아니라 항목에 곧바로 저장한다
    isNew ? [f.done, f.favorite] : null,
  ]);

/** 저장할 것이 같은가 (칸을 손댔나 - ESC 묻기·배경 누르기 저장) */
export function sameNoteForm(a: NoteForm, b: NoteForm, isNew: boolean): boolean {
  return keyOf(a, isNew) === keyOf(b, isNew);
}

/**
 * 저장이 끝났을 때 칸에 둘 모습 (P22-2 - 저장에 넘긴 모습으로 칸을 덮어 그새 친 글이 사라졌다. Ctrl+S 하고 이어 치는 것이 흔한 습관이라 칸을 잠그지 않는다).
 * now = 지금 칸 · sent = 저장에 넘긴 칸 · saved = 저장된 모습('#라벨#' 줄을 뗀 글, 새 라벨까지 이은 라벨).
 * 그새 손대지 않은 칸만 저장된 모습으로 바꾼다 - 고친 칸은 그대로 남아 저장 안 한 고침이 된다.
 */
export function noteFormAfterSave(now: NoteForm, sent: NoteForm, saved: NoteForm): NoteForm {
  const out: Record<string, unknown> = { ...now };
  for (const k of Object.keys(saved) as (keyof NoteForm)[]) {
    if (JSON.stringify(now[k]) === JSON.stringify(sent[k])) out[k] = saved[k];
  }
  return out as unknown as NoteForm;
}

/** 저장할 것이 있나 (글·첨부·표 가운데 하나 - 칸이 모두 빈 표(▦ 표로 만들고 비워 둔 것)는 없는 것, P48-1) */
export const hasContent = (f: Pick<NoteForm, 'text' | 'attachments' | 'tables'>) => !!f.text.trim() || f.attachments.length > 0 || keptTables(f.tables).length > 0;

export interface SavePlan {
  /** 적을 글 ('#라벨#' 줄을 뗀 뒤 앞뒤 빈칸을 다듬은 것) */
  text: string;
  /** 붙일 라벨 이름 - '+ 새 라벨'과 '#라벨#' (있는 이름이면 그 라벨에 잇는다) */
  names: string[];
}

/** 저장 직전: 첫·마지막 줄 '#라벨#'을 떼고 붙일 이름을 모은다 */
export function savePlanOf(form: NoteForm): SavePlan {
  // 글 말고 남는 것(첨부·표)이 있으면 글이 '#라벨#' 한 줄뿐이어도 뗀다
  const hash = takeHashLabels(form.text, { emptyOk: hasContent({ ...form, text: '' }) });
  const names = [...form.newLabels];
  for (const n of hash.names) if (!names.includes(n)) names.push(n);
  return { text: (hash.names.length > 0 ? hash.text : form.text).trim(), names };
}

/** 라벨 이름 → 있는 라벨인가 ('#라벨#' 미리 보기 - 새로 만들 이름은 '(새로 만듦)') */
export function isKnownLabel(tree: LabelTree, name: string): boolean {
  const has = (n: string) => tree.list.some((l) => l.name.trim() === n);
  if (has(name)) return true;
  // 'AAA-BBB' = 상위 AAA 아래 하위 BBB (저장 때 ensureLabelOps가 풀어 만든다)
  const pair = splitParentChild(name);
  return !!pair && has(pair.parent) && has(pair.child);
}

/**
 * 새 항목 문서 (labelIds는 #라벨#·새 라벨까지 합친 것).
 * memoOrder = 메모 화면에서 연 칸에 날짜를 단 메모의 메모 화면 차례(맨 위 - 12-11). 날짜가 없으면 order가 메모 화면 차례라 적지 않는다.
 */
export function createNoteData(form: NoteForm, text: string, labelIds: string[], order: string, now = Date.now(), memoOrder?: string): Editable<'items'> {
  return {
    kind: 'note',
    ...datesFields(form.dates),
    text,
    labelIds,
    order,
    ...(memoOrder && cleanDates(form.dates).length > 0 ? { memoOrder } : {}),
    ...(form.done ? { done: true, doneAt: now } : {}),
    ...(form.favorite ? { favorite: true } : {}),
    ...(form.attachments.length > 0 ? { attachments: form.attachments } : {}),
    ...(keptTables(form.tables).length > 0 ? { tables: keptTables(form.tables) } : {}),
    ...(form.studentIds.length > 0 ? { studentIds: form.studentIds } : {}),
  };
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** 고친 항목 → 바뀐 칸만. 바뀐 것이 없으면 빈 객체. 날짜 링크는 domain/noteDates datesChanges(date·dates) */
export function noteEditChanges(item: ItemDoc, form: NoteForm, text: string, labelIds: string[], only?: ReadonlySet<string>): Changes<'items'> {
  const out: Changes<'items'> = {};
  // 견줄 글 = 칸이 열린 모습(예전 제목을 첫 줄로 올린 글). 글을 적으면 예전 제목 칸은 지운다 - 글에 담겼다 (P35)
  if (text !== foldTitle(item)) {
    out.text = text;
    if (item.title !== undefined) out.title = undefined;
  }
  if (!sameJson(labelIds, item.labelIds ?? [])) out.labelIds = labelIds;
  if (!sameJson(form.attachments, item.attachments ?? [])) out.attachments = form.attachments.length > 0 ? form.attachments : undefined;
  // 칸이 모두 빈 표는 적지 않는다 (P48-1)
  const tables = keptTables(form.tables);
  if (!sameJson(tables, item.tables ?? [])) out.tables = tables.length > 0 ? tables : undefined;
  if (!sameJson(form.studentIds, item.studentIds ?? [])) out.studentIds = form.studentIds.length > 0 ? form.studentIds : undefined;
  Object.assign(out, datesChanges(item, form.dates));
  // 이 기기가 바꾼 칸만 (P14-6 ■3) - 값이 undefined(칸 지우기)인 것도 남긴다
  return only ? (Object.fromEntries(Object.entries(out).filter(([k]) => only.has(k))) as Changes<'items'>) : out;
}

/**
 * 칸을 연 때(또는 마지막으로 저장한 때 - base)와 견줘 **이 기기가 바꾼** 항목 칸 (P14-6 ■3 - 두 기기).
 * 저장은 이 칸만 적는다 - 손대는 동안 다른 기기가 고친 칸(제목·라벨·날짜 …)을 옛 값으로 되돌리지 않게.
 * ('#라벨#' 줄·'+ 새 라벨'로 붙는 라벨은 saveNote가 더한다)
 */
export function noteEditedKeys(base: NoteForm, form: NoteForm): Set<string> {
  const keys = new Set<string>();
  // 글을 고치면 예전 제목 칸도 (글 첫 줄로 올라가 있다 - P35)
  if (form.text !== base.text) {
    keys.add('text');
    keys.add('title');
  }
  if (!sameJson(form.labelIds, base.labelIds)) keys.add('labelIds');
  if (!sameJson(form.attachments, base.attachments)) keys.add('attachments');
  if (!sameJson(keptTables(form.tables), keptTables(base.tables))) keys.add('tables');
  if (!sameJson(form.studentIds, base.studentIds)) keys.add('studentIds');
  if (!sameJson(form.dates, base.dates)) {
    keys.add('date');
    keys.add('dates');
  }
  return keys;
}

/** 이 기기도 바꾼 글을 다른 기기가 그새 바꿨나 (theirs = 지금 서버 판 - 예전 제목은 글 첫 줄에 들어 있다) - 덮기 전에 묻는다 (P14-6 ■3) */
export function noteTextClash(base: NoteForm, theirs: NoteForm, edited: ReadonlySet<string>): boolean {
  return edited.has('text') && theirs.text !== base.text;
}
