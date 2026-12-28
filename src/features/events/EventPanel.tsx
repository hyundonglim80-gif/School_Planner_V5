// 일정을 쓰는 칸 (V4 components/EventDrawer.tsx). 메모·기록 칸과 같은 자리(오른쪽 줄)에 같은 방식으로 뜬다 - 쓰는 칸 'event'.
//
// - 어느 화면에서든 이 칸 하나로 새로 쓰고 고친다(V4 그대로). 칸을 연 순간의 공간에 저장한다.
// - 내용 칸이 맨 위(열면 곧바로 적는다) → 빠른 입력 칩(새 일정만) → 날짜·기한 → ⏰ 알림·🔗 링크 → 라벨 → 속성.
// - 날짜: 새 일정은 저장할 날짜가 곧바로 바뀐다. 고치던 일정은 저장할 때 그 날짜로 옮긴다 = date만(되돌리기는 날짜만).
// - 속성: 라벨이 정한 값 먼저, 이 일정만 다른 것만 적는다(eventForm). 기간·반복은 '끝 날'·'🔁 반복' 줄(P3-3).
// - 기간(DESIGN 5-3): '끝 날' 줄 - 끝 날이 날짜보다 뒤면 한 문서의 기간 일정, 주말 빼기 기본 켬(V4). 시작 날을 옮기면 기간을 통째로 옮긴다(끝 날이 따라간다).
//   라벨 속성 '기간'이 켜진 라벨을 고른 새 일정 칸은 끝 날 줄을 펴 둔다. 지우기는 어디까지 묻는다(EventDeleteChooser).
// - 반복(DESIGN 4-4): 새 일정의 '📆 끝 날' 줄 안 요일 칩(RecurRow - P10-1) - 요일을 고르면 시작 날 ~ 끝 날의 그 요일만,
//   저장하면 반복 문서 하나 + 날마다 항목(한 묶음), 칸은 첫 항목의 수정 칸이 된다. 요일을 안 고르면 기간 일정 하나.
//   반복 일정을 고치면 어디까지 묻는다(이 일정만·이 날부터·전부 - 바꾼 칸만 그 항목들에, 날짜는 같은 날 수만큼). 기간과 반복은 함께 쓰지 않는다.
// - 저장하면 칸은 닫히지 않고 그 일정의 수정 칸이 된다(V4 사용자 결정 - 기록·메모와 같다). 저장 = 바뀐 칸만, 문서 하나.
// - 저장이 안 되면 칸을 닫지 않는다(적은 것은 그대로). ESC는 저장 안 한 글이 있으면 먼저 묻는다, 좁은 화면 배경 = 저장하고 닫기.
// - 이 칸이 열린 동안 다른 기기에서 고친 것은, 손대기 전이면 따라간다(손댔으면 적던 것을 덮지 않는다).
// - 쓰던 글은 2초 뒤 이 기기에 남긴다(data/drafts) - 다시 열면 '저장하지 않은 글이 있습니다 - 되살리기'.
// - 맨 아래 '📝 이은 메모' = 이 일정에 이은 메모의 제목·본문(EventLinkedMemos - 12-16, 없으면 없다).
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { IN_POPUP, useUnsavedCheck, type WindowProps } from '../../app/windows';
import { detectDeviceKind } from '../../app/deviceKind';
import { showToast } from '../../app/toast';
import { addDays, daysBetween, shortDateLabel } from '../../domain/dateUtils';
import { carriedSince } from '../../domain/forward';
import { labelProps } from '../../domain/labels';
import { isWeekend, MAX_PERIOD_DAYS, onPeriodDay, spanCount } from '../../domain/period';
import { MAX_SERIES_ITEMS, recurFormDates, recurFormFor, ruleLabel, ruleOf, type RecurForm } from '../../domain/recur';
import { parseQuickInput, stripMatch, type QuickMatch } from '../../domain/quickInput';
import { useDraft } from '../../data/drafts';
import { LITE } from '../../data/lite';
import { useHolidayName } from '../../data/holidays';
import { itemsOn, useDocs, useItemsOn, useLabelTree, useMirrorStatus, useOverlaySpaceIds } from '../../data/select';
import { useMySpaces } from '../../data/spaceChoice';
import { spaceTone } from '../../domain/spaceColor';
import AutoTextarea from '../../ui/AutoTextarea';
import DraftOffer from '../../ui/DraftOffer';
import PopoutButton from '../../ui/PopoutButton';
import WindowHelpButton from '../../ui/WindowHelpButton';
import SidePanelFrame from '../../ui/SidePanelFrame';
import LabelPicker from '../labels/LabelPicker';
import { createEvent, createSeriesEvents, deleteEvent, saveEvent, saveSeriesEvents } from './actions';
import { ensureGcalLogin, runGcalAuto } from '../gcal/auto';
import EventScopeWindow from './EventScopeWindow';
import RecurRow from './RecurRow';
import { useSeriesOf } from './series';
import { useCarried } from './forward';
import DueBadge from './DueBadge';
import EventAlarmWindow from './EventAlarmWindow';
import PushHint from './PushHint';
import EventDeleteChooser from './EventDeleteChooser';
import EventLinkedMemos from './EventLinkedMemos';
import { editChanges, effectiveAttrs, eventTextClash, formOf, minutesBefore, newForm, QUICK_ALARM_LEAD_MIN, periodOf, sameForm, withAttr, withLabels, withStartDate, type AttrKey, type EventForm } from './eventForm';
import { isGrouped, orderAfter } from './eventOps';
import type { EventPanelParams } from './open';
import { deliverLinkPick, deliverLinkTo } from '../links/actions';
import { openLinker, openLinkViewer, type LinkerTab } from '../links/open';
import { openLinkAdd, openLinkNew } from '../links/linkAdd';
import type { LinkKind } from '../links/linkOps';
import LinkToBar from '../links/LinkToBar';
import { WindowSlotContext } from '../../ui/popout';
import QuickInputChips, { type QuickChip } from './QuickInputChips';
import { Glyph } from '../../ui/Icon';
import { glyphText } from '../../ui/glyphText';

/** 이 칸을 고치는 동안 다른 기기가 같은 일정 글을 바꿨을 때 (P14-6 ■3) */
const CLASH_ASK =
  '이 칸을 고치는 동안 다른 기기에서 이 일정의 글을 바꿨습니다.\n\n확인 = 내가 적은 글로 덮어 저장\n취소 = 저장하지 않음 (적은 글은 칸에 그대로 - 칸을 닫고 다시 열면 다른 기기의 글이 보입니다)';

/** 빠른 입력 칩 글자 */
const quickLabels = {
  date: (date: string) => `${shortDateLabel(date)}에 넣기`,
  due: (date: string) => `기한 ${shortDateLabel(date)}`,
  time: (hhmm: string) => `${hhmm} 알림`,
};

const ATTR_ROW: ReadonlyArray<{ key: AttrKey; name: string; title: string; color: string }> = [
  { key: 'calendar', name: '달력', title: '월간/년간 달력에 표시', color: 'accent-blue-600' },
  { key: 'forward', name: '이월', title: '끝내지 못하면 다음 날로 따라온다', color: 'accent-emerald-600' },
  { key: 'skip', name: '수업X', title: '그날은 수업이 없는 날로 본다', color: 'accent-amber-600' },
  {
    key: 'gcal',
    name: '구글 캘린더',
    title: '저장·완료·옮기기·지우기를 구글 캘린더에도 반영 - 라벨 관리에서 라벨마다 기본값을 정합니다',
    color: 'accent-sky-600',
  },
  { key: 'alarm', name: '10분 전 알림', title: '글에 적은 시각(예: 14:00)의 10분 전으로 알림을 맞춘다 - 알림 시각은 ⏰ 단추에서 고친다', color: 'accent-rose-600' },
];

export default function EventPanel({ params, close, raise, setParams }: WindowProps<EventPanelParams>) {
  const { sid } = params;
  const isEditing = !!params.id;
  // 손가락 화면(휴대폰·태블릿)에서 있는 일정을 열면 글 칸에 커서를 넣지 않는다 (P99-1 - 읽거나 완료만 하려 해도 자판이 올라와 칸 절반을 가렸다). 새 일정은 곧바로 적게 그대로.
  const [touchFirst] = useState(() => detectDeviceKind() === 'mobile');
  const items = useDocs('items', sid);
  const stored = params.id ? items[params.id] : undefined;
  const item = stored && !stored.deletedAt ? stored : undefined;
  const status = useMirrorStatus('items', sid);
  const tree = useLabelTree('event', sid);
  const personal = sid.startsWith('u_');
  // 개인 공간 일정만 구글 캘린더로 보낸다 (V4 1차 - 그룹은 P8-4) · SPL5(라이트)는 보내기 큐가 서버라 없다 (P66-2)
  const gcalOk = personal && !LITE;

  const [form, setForm] = useState<EventForm>(() => (item ? formOf(item) : newForm(params.date, tree, params.draftText)));
  /** 열었을 때(또는 마지막으로 저장했을 때)의 모습 - 이것과 다르면 '손댄 것' */
  const [base, setBase] = useState<EventForm>(form);
  const untouched = sameForm(form, base, tree);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [alarmOpen, setAlarmOpen] = useState(false);
  /** 알림을 직접 고르거나 껐다 - '10분 전 알림'이 더 따라 맞추지 않는다 (P77 사용자 '최종적으로 수정할 수 있게') */
  const alarmTouched = useRef(false);
  /** '10분 전 알림'으로 저절로 맞춘 시각 (속성을 끄거나 글의 시각을 지우면 이것만 걷는다) */
  const [autoAlarm, setAutoAlarm] = useState<string | null>(null);
  // 기한 줄은 기한이 있거나 '⏳ 기한 추가'를 눌렀을 때만 (P61 - 빈 날짜 칸이 늘 보여 날짜·끝 날·기한 세 날짜가 한꺼번에 보였다)
  const [dueOpen, setDueOpen] = useState(false);
  const [deleteAsk, setDeleteAsk] = useState(false);
  // 끝 날 줄: 끝 날이 있거나, 눌러 폈거나, 새 일정에서 '기간'·'반복' 속성 라벨을 골랐으면
  const [periodPicked, setPeriodPicked] = useState(false);
  // 반복 (새 일정만 - 끝 날 줄 안 요일 칩). 단축키 '반복 일정'은 시작 날 요일을 골라 둔 채로
  const [recur, setRecur] = useState<RecurForm>(() => recurFormFor(params.date, params.recur && !params.id ? 'weekly' : 'none'));
  const [recurPicked, setRecurPicked] = useState(!!params.recur);
  // 반복 일정을 고칠 때 어디까지 묻기
  const [saveAsk, setSaveAsk] = useState(false);
  const seriesInfo = useSeriesOf(sid, item);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const dayEvents = useItemsOn(form.date, 'event', sid);
  const carried = useCarried(sid);
  const today = carried.today;
  // 이월로 오늘에 따라오는 중인가 (날짜 칸은 처음 날 그대로 - DESIGN 5-1)
  const carriedNow = !!item && carried.ids.has(item.id);
  // 쓰던 글 보관 (이 기기 - data/drafts). 새 칸은 공간·날짜(🔗 연결 칸은 잇는 항목마다 - 메모 칸과 같다), 고치는 칸은 일정마다
  const draft = useDraft<EventForm>(`event:${sid}:${params.id ?? (params.linkTo ? `new:link:${params.linkTo.id}` : `new:${form.date}`)}`, form, !untouched);
  /** 지금 칸 - 저장이 끝난 때 그새 친 것이 있는지 본다 */
  const formRef = useRef(form);
  useEffect(() => {
    formRef.current = form;
  });
  /** 저장했다 - 보관을 지운다. 저장하는 동안 친 글이 있으면 그 글은 아직 저장 안 한 글이라 둔다 (P22-2) */
  const clearDraftOf = (sent: EventForm) => {
    if (formRef.current === sent) draft.clear();
  };
  const restoreDraft = () => {
    const kept = draft.take();
    if (!kept) return;
    alarmTouched.current = true;
    setForm(kept);
    if (!isEditing && kept.date !== form.date) setParams({ ...params, date: kept.date });
  };

  // 라벨·일정은 사본에서 오므로 칸을 여는 순간에는 아직 없을 수 있다. 도착하면 채운다.
  // 다른 기기에서 고친 것도 따라간다 - 단, 손대기 시작했으면 적던 것을 덮지 않는다. (바뀐 때 그리는 중에 맞춘다 - effect로 미루지 않는다)
  const itemKey = item ? JSON.stringify(formOf(item)) : '';
  const [seenItem, setSeenItem] = useState(itemKey);
  if (itemKey !== seenItem) {
    setSeenItem(itemKey);
    if (untouched && itemKey) {
      const f = JSON.parse(itemKey) as EventForm;
      setForm(f);
      setBase(f);
    } else if (itemKey && seenItem) {
      // 손댄 칸이라도 그 일정이 다른 데서 옮겨졌으면(끌어 옮기기 등) 날짜는 따라간다 - 그대로 두면 저장이 옛 날로 되돌린다(V4 retarget)
      const before = JSON.parse(seenItem) as EventForm;
      const now = JSON.parse(itemKey) as EventForm;
      if (now.date !== before.date && form.date === before.date) {
        setForm(withStartDate(form, now.date));
        setBase(now);
      }
    }
  }
  // 새 일정 칸을 연 뒤에 라벨이 도착했으면 맨 위 라벨을 골라 둔다
  const [seenDefault, setSeenDefault] = useState(tree.defaultId);
  if (tree.defaultId !== seenDefault) {
    setSeenDefault(tree.defaultId);
    if (!isEditing && untouched && tree.defaultId && form.labelIds.length === 0 && !form.text) {
      const f = { ...form, labelIds: [tree.defaultId] };
      setForm(f);
      setBase(f);
    }
  }

  const dateChanged = isEditing && !!item && form.date !== item.date;
  const attrs = effectiveAttrs(form, tree);
  const labelWants = (key: 'period' | 'recur') => !isEditing && form.labelIds.some((id) => labelProps(tree.byId.get(id)?.props)[key]);
  const recurOn = !isEditing && recur.kind !== 'none';
  // 끝 날 줄 하나에 기간과 반복이 함께 (요일을 고르면 반복 - P10-1)
  const periodOpen = periodPicked || recurPicked || recurOn || !!form.endDate || labelWants('period') || labelWants('recur');
  const period = periodOf(form);
  const span = period.endDate ? spanCount(form.date, period.endDate, period.workdays) : null;
  // 주말 빼기 기간에서 빠지는 공휴일 이름 (평일에 든 것만 - V4 '빠지는 공휴일 이름을 확인')
  const holidayOf = useHolidayName();
  const skippedHolidays =
    span && period.workdays && span.off > 0
      ? Array.from({ length: Math.min(daysBetween(form.date, period.endDate) + 1, MAX_PERIOD_DAYS) }, (_, i) => addDays(form.date, i))
          .filter((d) => !isWeekend(d) && !!holidayOf(d))
          .map((d) => `${holidayOf(d)}(${Number(d.slice(5, 7))}.${Number(d.slice(8, 10))})`)
      : [];
  const periodTooLong = !recurOn && !!period.endDate && daysBetween(form.date, period.endDate) >= MAX_PERIOD_DAYS;

  /** 날짜 칸: 새 일정은 저장할 날짜가 곧바로 바뀐다(같은 날 새 일정 칸 찾기도 그날로), 고치던 일정은 저장할 때 옮긴다 */
  const pickDate = (next: string) => {
    if (!next) return;
    // 기간이면 끝 날·뺀 날이 함께 옮겨 간다 (길이는 그대로)
    setForm((f) => withStartDate(f, next));
    // 반복을 아직 고르지 않았으면 요일·며칠을 새 시작 날에 맞춘다
    if (!isEditing && recur.kind === 'none') setRecur((r) => ({ ...recurFormFor(next), until: r.until }));
    if (!isEditing) {
      setBase((b) => ({ ...b, date: next }));
      setParams({ ...params, date: next });
    }
  };

  // ─── 빠른 입력 (새 일정만) ───
  const quick = !isEditing && form.text.trim() ? parseQuickInput(form.text, form.date, tree.list.map((l) => l.name)) : null;
  const labelIdOf = (name: string) => tree.list.find((l) => l.name === name)?.id;
  // ⏰ 칩 = 글에 적은 시각의 10분 앞 (12-10 P74 사용자 요청 - 그 시각에 맞추던 것을 바꿈)
  const quickAlarm = quick?.time ? minutesBefore(quick.time.hhmm, QUICK_ALARM_LEAD_MIN) : null;
  // 속성 '10분 전 알림' (P77 사용자 요청): 켜져 있으면 글의 시각 10분 전으로 알림을 맞춘다 - 새 일정, 또는 고치는 일정에서 이 칸에서 켰을 때.
  // ⏰ 단추로 직접 고치거나 끄면(alarmTouched) 그 값을 그대로 둔다(사용자 '10분 전 알림의 시간을 최종적으로 수정할 수 있게').
  const leadOn = attrs.alarm && (!isEditing || !effectiveAttrs(base, tree).alarm);
  const textTime = leadOn && form.text.trim() ? parseQuickInput(form.text, form.date).time?.hhmm : undefined;
  const leadAlarm = textTime ? minutesBefore(textTime, QUICK_ALARM_LEAD_MIN) : null;
  useEffect(() => {
    if (alarmTouched.current) return;
    if (leadAlarm) {
      if (form.time !== leadAlarm && (!form.time || form.time === autoAlarm)) {
        // 속성·글이 바뀐 결과를 알림 칸에 옮긴다 (바뀌는 곳이 글 칸·라벨·속성 칸 셋이라 한 곳에서)
        // oxlint-disable-next-line react/set-state-in-effect
        setAutoAlarm(leadAlarm);
        setForm((f) => ({ ...f, time: leadAlarm }));
      }
    } else if (autoAlarm && form.time === autoAlarm) {
      // oxlint-disable-next-line react/set-state-in-effect
      setAutoAlarm(null);
      setForm((f) => ({ ...f, time: '' }));
    }
  }, [leadAlarm, form.time, autoAlarm]);
  const autoAlarmShown = attrs.alarm && !!form.time && form.time === autoAlarm;

  /** 고른 칩을 칸에 넣는다. 날짜·기한·라벨은 그 말을 글에서 빼고, 시각은 알림으로 넣고 글에는 둔다 (V4 그대로) */
  const applyQuick = (keys: string[]) => {
    if (!quick) return;
    const strips: QuickMatch[] = [];
    let next = form;
    if (keys.includes('date') && quick.date) {
      next = { ...next, date: quick.date.date };
      strips.push(quick.date.match);
    }
    if (keys.includes('due') && quick.due) {
      next = { ...next, due: quick.due.date };
      strips.push(quick.due.match);
    }
    if (keys.includes('time') && quickAlarm) {
      alarmTouched.current = true;
      next = { ...next, time: quickAlarm };
    }
    if (keys.includes('recur') && quick.recur) {
      // '매주 화' → 끝 날 줄을 펴고 그 요일을 고른다 (끝 날은 줄에서 정한다)
      setRecur((r) => ({ ...r, kind: quick.recur!.biweekly ? 'biweekly' : 'weekly', weekdays: quick.recur!.days }));
      setRecurPicked(true);
      strips.push(quick.recur.match);
    }
    const add = quick.labels.filter((l) => keys.includes(`label:${l.name}`));
    if (add.length > 0) {
      strips.push(...add.map((l) => l.match));
      const ids = add.map((l) => labelIdOf(l.name)).filter((id): id is string => !!id);
      // 일정 라벨은 하나만(#92) - 그 라벨로 바꾸고 그 라벨 속성을 따른다 (라벨 고르기와 같다)
      if (ids.length > 0) next = withLabels(next, [ids[0]]);
    }
    let text = next.text;
    for (const m of [...strips].sort((a, b) => b.start - a.start)) text = stripMatch(text, m);
    next = { ...next, text };
    setForm(next);
    if (next.date !== form.date) {
      setBase((b) => ({ ...b, date: next.date }));
      setParams({ ...params, date: next.date });
    }
    textRef.current?.focus();
  };

  const quickChips: QuickChip[] = [];
  if (quick?.date && quick.date.date !== form.date) {
    quickChips.push({
      key: 'date',
      icon: '📅',
      label: quickLabels.date(quick.date.date),
      title: `저장할 날짜를 ${quick.date.date}로 바꾸고 글에서 '${quick.date.match.text}'를 뺍니다`,
    });
  }
  if (quick?.due && quick.due.date !== form.due) {
    quickChips.push({
      key: 'due',
      icon: '⏳',
      label: quickLabels.due(quick.due.date),
      title: `기한을 ${quick.due.date}로 정하고 글에서 '${quick.due.match.text}'를 뺍니다`,
    });
  }
  if (quick?.time && quickAlarm && form.time !== quickAlarm) {
    quickChips.push({
      key: 'time',
      icon: '⏰',
      label: quickLabels.time(quickAlarm),
      title: `${quick.time.hhmm}의 ${QUICK_ALARM_LEAD_MIN}분 전 ${quickAlarm}에 알림을 맞춥니다 (글은 그대로)`,
    });
  }
  for (const l of quick?.labels ?? []) {
    quickChips.push({
      key: `label:${l.name}`,
      icon: '🏷️',
      label: l.name,
      title: `라벨 '${l.name}'을(를) 고르고 글에서 '${l.match.text}'를 뺍니다`,
    });
  }
  if (quick?.recur) {
    const rl = ruleLabel({ freq: 'weekly', interval: quick.recur.biweekly ? 2 : 1, weekdays: quick.recur.days });
    quickChips.push({ key: 'recur', icon: '🔁', label: rl, title: `끝 날 줄을 펴고 '${rl}'(으)로 고른 뒤 글에서 '${quick.recur.match.text}'를 뺍니다` });
  }

  // ─── 저장 ───
  /** 저장한다. 저장했거나 저장할 것이 없으면 true */
  /** 처음 저장해 만든 일정 (🔗 연결이 새 일정을 먼저 저장한 뒤 그 일정에 잇는다) */
  const savedId = useRef<string | null>(null);
  /**
   * 🔗 연결 - 고치던 일정은 곧바로 환경설정 '연결을 누르면'이 고른 것(기본 이을 새 메모 칸 - links/linkAdd),
   * 새 일정은 먼저 저장하고(그 일정의 수정 칸이 된다) 그다음
   */
  const addLink = async () => {
    if (isEditing && params.id) {
      openLinkAdd({ sid, id: params.id });
      return;
    }
    if (await save()) {
      if (savedId.current) openLinkAdd({ sid, id: savedId.current });
    }
  };

  /**
   * 🔗 연결로 연 새 일정 칸 위 단추(📝 새 메모 · 기존 것 고르기) - 같은 항목에 이을 다른 칸·연결 창. 글을 적지 않은 칸은 닫고 그 자리에
   * (메모 칸 NotePanel leaveFor와 같다 - 새 창을 가득 채운 칸은 다음 창이 또 다른 팝업창으로 열렸을 때만 닫는다)
   */
  const fillsWindow = useContext(WindowSlotContext)?.fill ?? false;
  const leaveFor = (openNext: (at: { sid: string; id: string }) => number | undefined) => {
    const at = params.linkTo;
    if (!at) return;
    const empty = !form.text.trim();
    if (empty && !fillsWindow) close();
    const opened = openNext(at);
    if (empty && fillsWindow && opened === IN_POPUP) close();
  };
  const pickExisting = (tab: LinkerTab) => leaveFor((at) => openLinker({ sid: at.sid, id: at.id, tab }));
  const newOther = (kind: LinkKind) => leaveFor((at) => openLinkNew(at, kind));

  /** '구글 캘린더' 일정(켰거나 방금 끈 것)을 저장했으면 구글 로그인을 확인한다 - 없으면 묻는다 (V4 ensureGcalLogin, P8-1) */
  const checkGcalLogin = (before: EventForm) => {
    if (gcalOk && (effectiveAttrs(before, tree).gcal || attrs.gcal)) void ensureGcalLogin();
  };

  /** '구글 캘린더' 일정을 쓰기 앞에서 보내기를 세운다 (P55-1 - 일정 칸에서 따로 켠 일정이 이 공간의 첫 '구글 캘린더' 일정이면 보내는 몫이 아직 서지 않았다. 이 쓰기도 지켜보게 - 이미 섰으면 그대로) */
  const startGcalBefore = (before: EventForm) => {
    if (gcalOk && (effectiveAttrs(before, tree).gcal || attrs.gcal)) runGcalAuto(sid);
  };

  const save = async (): Promise<boolean> => {
    const before = base;
    if (!form.text.trim()) {
      // 지우기는 삭제 단추로만 한다. 내용을 다 지운 채 저장해도 일정은 남는다
      showToast('일정 내용을 입력하세요.');
      return false;
    }
    if (periodTooLong) {
      showToast(`기간은 ${MAX_PERIOD_DAYS}일까지 정할 수 있습니다. 끝 날을 앞당겨 주세요.`);
      return false;
    }
    // 반복이 끝나는 날 = 끝 날 칸
    const rule = recurOn ? ruleOf(recur) : null;
    if (recurOn) {
      const dates = recurFormDates(form.date, { ...recur, until: form.endDate });
      const problem = !rule
        ? '반복할 요일(날)을 고르세요.'
        : !form.endDate
          ? '반복이 끝나는 날(끝 날)을 고르세요.'
          : dates.length === 0
            ? '반복 조건에 맞는 날이 없습니다.'
            : dates.length > MAX_SERIES_ITEMS
              ? `반복 일정은 한 번에 ${MAX_SERIES_ITEMS}개까지 만들 수 있습니다.`
              : '';
      if (problem) {
        showToast(problem);
        return false;
      }
    }
    // 반복 일정을 고치면 어디까지 먼저 묻는다 (고른 뒤 saveScoped)
    if (isEditing && item && seriesInfo && seriesInfo.list.length > 1 && Object.keys(editChanges(item, form, tree)).length > 0) {
      setSaveAsk(true);
      return false;
    }
    // 앞선 저장이 끝나기 전에 또 들어오면 같은 일정이 두 개 생긴다
    if (savingRef.current) return false;
    savingRef.current = true;
    setSaving(true);
    startGcalBefore(before);
    try {
      if (!isEditing && rule) {
        const made = await createSeriesEvents(sid, form, tree, { rule, until: form.endDate }, (date) => orderAfter(itemsOn(items, date, 'event')));
        if (!made) return false;
        clearDraftOf(form);
        // 첫 항목의 수정 칸이 된다 (적은 것은 그대로 - 날짜는 첫 항목의 날로 따라간다)
        setBase(form);
        // 🔗 연결 칸(linkTo - 12-28)·연결 창 '+ 새 일정 만들어 연결'(쪽지) - 처음 저장하면 곧바로 잇는다
        void (params.linkTo ? deliverLinkTo(params.linkTo, made.firstId) : deliverLinkPick(params.pickFor, made.firstId));
        savedId.current = made.firstId;
        setParams({ sid, date: made.firstDate, id: made.firstId });
      } else if (!isEditing) {
        const id = await createEvent(sid, form, tree, orderAfter(dayEvents));
        clearDraftOf(form);
        // 저장한 뒤에도 적은 것이 남고 그 일정의 수정 칸이 된다 (V4 사용자 결정)
        setBase(form);
        void (params.linkTo ? deliverLinkTo(params.linkTo, id) : deliverLinkPick(params.pickFor, id));
        savedId.current = id;
        setParams({ sid, date: form.date, id });
      } else {
        if (!item) {
          showToast('일정을 찾지 못했습니다. 그 사이 지워졌을 수 있습니다.');
          return false;
        }
        // 이 기기가 바꾼 칸만 적는다 - 다른 기기가 그새 같은 글을 고쳤으면 덮기 전에 묻는다 (P14-6 ■3)
        if (eventTextClash(base, formOf(item), form) && !window.confirm(CLASH_ASK)) return false;
        const wrote = await saveEvent(sid, item, form, tree, base);
        clearDraftOf(form);
        setBase(form);
        if (!wrote) showToast('바뀐 것이 없습니다.');
      }
      checkGcalLogin(before);
      return true;
    } catch {
      // 저장이 안 됐다 (안내는 저장 도우미가 했다). 적은 것은 칸에 그대로 두고 '저장된 것'으로 여기지 않는다
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  /** 반복 일정 고치기 - 고른 범위로 (이 일정만 = saveEvent). 실패하면 던진다(묻는 창이 그대로 남는다) */
  const saveScoped = async (scope: 'only' | 'after' | 'all') => {
    if (!item || savingRef.current) return;
    const before = base;
    savingRef.current = true;
    setSaving(true);
    startGcalBefore(before);
    try {
      const wrote = scope === 'only' ? await saveEvent(sid, item, form, tree, before) : await saveSeriesEvents(sid, item, form, tree, scope, seriesInfo?.list ?? [item], seriesInfo?.series);
      clearDraftOf(form);
      setBase(form);
      if (!wrote) showToast('바뀐 것이 없습니다.');
      checkGcalLogin(before);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  /** 지우기 = 지운 표시 (칸은 deleteEvent가 닫는다). 못 지웠으면 칸을 닫지 않는다 */
  const remove = async () => {
    if (!item || savingRef.current) return;
    // 묶인 일정(기간)은 어디까지 지울지 먼저 묻는다 - 그 칸을 연 날 기준
    if (isGrouped(item)) {
      setDeleteAsk(true);
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      await deleteEvent(sid, item);
    } catch {
      // 안내는 저장 도우미가 했다
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const saveIfChanged = async (): Promise<boolean> => {
    // 내용을 다 지운 것은 '지우기'로 보지 않는다 - 저장하지 않고 넘어간다
    if (untouched || !form.text.trim()) return true;
    return save();
  };

  // ESC로 모두 닫기 전에 저장 안 한 글을 묻는다
  const unsaved = useRef<(() => boolean) | null>(null);
  useEffect(() => {
    unsaved.current = () => !untouched && !!form.text.trim();
  });
  useUnsavedCheck(unsaved);

  const title = isEditing ? '일정 수정' : '새 일정';
  // 겹쳐 보는 동안에는 '· 개인/공유' 대신 공간 색 배경 칩 - 어느 공간에 들어가는지 보이게 (P17-2)
  const overlayOn = useOverlaySpaceIds().length > 0;
  const groupName = useMySpaces((s) => s.groups.find((g) => g.id === sid)?.name);
  const subtitle = useMemo(
    () =>
      `${period.endDate ? `${shortDateLabel(form.date)}~${shortDateLabel(period.endDate)} ${recurOn ? '반복' : '기간'}` : `${shortDateLabel(form.date)}${recurOn ? ' 반복' : ''}`} 일정${overlayOn ? '' : ` · ${personal ? '개인' : '공유'}`}`,
    [form.date, period.endDate, recurOn, personal, overlayOn],
  );

  return (
    <SidePanelFrame
      ariaLabel={title}
      onClose={close}
      onBackdropClose={() => void saveIfChanged().then((ok) => ok && close())}
      onSave={() => void save()}
      raise={raise}
    >
      <div data-event-panel={isEditing ? 'edit' : 'new'} data-event-id={params.id ?? ''} className="flex flex-col h-full min-h-0">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-slate-800">{title}</h3>
            <p className="text-xs font-bold text-primary mt-0.5 truncate">
              {subtitle}
              {overlayOn && (
                <span data-event-panel-space={sid} className="inline-block ml-1.5 px-1.5 py-px rounded-lg border text-slate-700 align-middle" style={spaceTone(sid)}>
                  {glyphText(personal ? '🔒 개인' : `👥 공유 · ${groupName ?? '그룹'}`)}
                </span>
              )}
            </p>
          </div>
          <div className="ml-auto flex items-center shrink-0">
            <WindowHelpButton />
            <PopoutButton />
          </div>
          <button
            type="button"
            data-close
            title="닫기"
            onClick={close}
            className="w-8 h-8 flex items-center justify-center rounded-full text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {isEditing && !item ? (
          <div data-event-missing className="flex-1 flex items-center justify-center px-6 text-center text-xs text-slate-500">
            {stored?.deletedAt
              ? '지운 일정입니다. 휴지통에서 되살릴 수 있습니다.'
              : status === 'live'
                ? '일정을 찾지 못했습니다. 그 사이 지워졌을 수 있습니다.'
                : '일정을 불러오는 중...'}
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-6 space-y-5" data-scroll-lock>
            {!isEditing && params.linkTo && <LinkToBar at={params.linkTo} here="event" onNewOther={newOther} onPickExisting={pickExisting} />}
            {draft.offer && <DraftOffer savedAt={draft.offer.savedAt} onRestore={restoreDraft} onDiscard={draft.discard} />}
            {/* 일정 내용: 칸을 열면 곧바로 적게 맨 위에 둔다 */}
            <div>
              <span className="block text-xs font-bold text-slate-500 mb-1">일정 내용</span>
              <AutoTextarea
                ref={textRef}
                autoFocus={!isEditing || !touchFirst}
                data-event-text-input
                value={form.text}
                onChange={(e) => setForm((f) => ({ ...f, text: e.target.value }))}
                placeholder={isEditing ? '새로운 일정을 입력하세요...' : '새 일정 (내일·10/15·15:00·#라벨도 됩니다)'}
                className="w-full min-h-[84px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary placeholder-slate-400"
              />
              {!isEditing && quickChips.length > 0 && (
                <QuickInputChips chips={quickChips} onApply={(key) => applyQuick([key])} onApplyAll={() => applyQuick(quickChips.map((c) => c.key))} />
              )}
            </div>

            {/* 날짜: 새 일정은 저장할 날짜가 곧바로 바뀌고, 고치던 일정은 저장할 때 그 날짜로 옮긴다 */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-bold text-slate-500 mr-1">{periodOpen ? '시작' : '날짜'}</span>
                <button
                  type="button"
                  data-event-date-prev
                  onClick={() => pickDate(addDays(form.date, -1))}
                  title="전날로"
                  className="tap-area w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-black cursor-pointer"
                >
                  <Glyph e="◀" />
                </button>
                <input
                  type="date"
                  data-event-date
                  value={form.date}
                  onChange={(e) => pickDate(e.target.value)}
                  aria-label="일정 날짜"
                  className="px-2 py-1 text-sm border border-slate-200 rounded-lg font-bold text-slate-700 bg-white"
                />
                <button
                  type="button"
                  data-event-date-next
                  onClick={() => pickDate(addDays(form.date, 1))}
                  title="다음 날로"
                  className="tap-area w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-black cursor-pointer"
                >
                  <Glyph e="▶" />
                </button>
                {!periodOpen && (
                  <button
                    type="button"
                    data-event-period-open
                    onClick={() => setPeriodPicked(true)}
                    title={isEditing ? '여러 날에 걸친 일정 (끝 날 정하기)' : '여러 날에 걸친 일정 (끝 날 정하기) - 요일을 고르면 그 요일만 반복'}
                    className="tap-area ml-1 px-2 py-1 rounded-lg text-xs font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 cursor-pointer"
                  >
                    <Glyph e="📆" /> 끝 날{isEditing ? '' : <> · <Glyph e="🔁" /> 반복</>}
                  </button>
                )}
              </div>
              {/* 끝 날: 요일을 안 고르면 기간(한 문서 - 날마다 '(2/5)'는 센다), 고르면 그 요일만 반복 (새 일정만 - P10-1) */}
              {periodOpen && (
                <div data-event-period-row className="space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold text-slate-500 mr-1">끝</span>
                    <input
                      type="date"
                      data-event-end
                      value={form.endDate}
                      min={addDays(form.date, 1)}
                      onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
                      aria-label="끝 날"
                      className="px-2 py-1 text-sm border border-slate-200 rounded-lg font-bold text-slate-700 bg-white"
                    />
                    {!recurOn && (
                      <label className="flex items-center gap-1 text-xs font-semibold text-slate-600 cursor-pointer select-none" title="토·일과 공휴일은 빼고 셉니다 - 수업하는 날에만">
                        <input
                          type="checkbox"
                          data-event-workdays
                          checked={form.workdays}
                          onChange={(e) => setForm((f) => ({ ...f, workdays: e.target.checked }))}
                          className="w-3.5 h-3.5 rounded accent-indigo-600 cursor-pointer"
                        />
                        주말·공휴일 빼기
                      </label>
                    )}
                    <button
                      type="button"
                      data-event-end-clear
                      onClick={() => {
                        setForm((f) => ({ ...f, endDate: '', skipDates: [] }));
                        setPeriodPicked(false);
                        setRecurPicked(false);
                        setRecur((r) => ({ ...r, kind: 'none', weekdays: [] }));
                      }}
                      title={recurOn ? '끝 날·반복 빼기 (하루 일정)' : '끝 날 빼기 (하루 일정)'}
                      aria-label="끝 날 빼기"
                      className="w-6 h-6 rounded-full text-slate-500 hover:text-red-500 hover:bg-slate-100 text-xs cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                  {!isEditing && <RecurRow start={form.date} end={form.endDate} recur={recur} onChange={setRecur} />}
                  {recurOn ? null : span ? (
                    <p data-event-period-count={span.days} className={`text-2xs ${periodTooLong ? 'text-red-500 font-bold' : 'text-slate-500'}`}>
                      {periodTooLong
                        ? `기간은 ${MAX_PERIOD_DAYS}일까지 정할 수 있습니다.`
                        : `${span.days}일${span.off ? ` (주말·공휴일 ${span.off}일 빼고)` : span.allOff ? ' (모두 쉬는 날이라 빼지 않습니다)' : ''}${period.skipDates.length ? ` · 뺀 날 ${period.skipDates.length}일` : ''} - 날마다 '(2/${span.days})'처럼 보입니다.`}
                      {!periodTooLong && skippedHolidays.length > 0 && (
                        <span data-event-period-holidays className="block text-red-500 font-semibold">
                          <Glyph e="🎌" /> 빠지는 공휴일: {skippedHolidays.join(', ')}
                        </span>
                      )}
                      {!periodTooLong && period.skipDates.length > 0 && (
                        <button
                          type="button"
                          data-event-skip-restore
                          onClick={() => setForm((f) => ({ ...f, skipDates: [] }))}
                          className="ml-1 underline font-bold text-indigo-600 cursor-pointer"
                        >
                          뺀 날 다시 넣기
                        </button>
                      )}
                    </p>
                  ) : (
                    <p className="text-2xs text-slate-500">
                      끝 날을 고르면 여러 날 일정 하나가 됩니다.{isEditing ? '' : ' 요일도 고르면 그 요일만 반복합니다.'}
                    </p>
                  )}
                </div>
              )}
              {dateChanged && item?.date && (
                <p data-event-move-note className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                  저장하면 {shortDateLabel(item.date)}
                  {item.endDate && period.endDate ? `~${shortDateLabel(item.endDate)}` : ''} → <b>{shortDateLabel(form.date)}</b>
                  {item.endDate && period.endDate ? <b>~{shortDateLabel(period.endDate)}</b> : ''}로 옮깁니다.{' '}
                  {!item.done && form.date < today && attrs.forward && '이월 일정이라 끝내지 않으면 오늘 칸에 따라옵니다. '}
                  <button type="button" data-event-move-keep onClick={() => pickDate(item.date!)} className="underline cursor-pointer">
                    그대로 두기
                  </button>
                </p>
              )}
              {carriedNow && !dateChanged && item && (
                <p data-event-carry-note className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                  <Glyph e="↪" /> {shortDateLabel(carriedSince(item))}부터 끝내지 않아 오늘 칸에 따라오는 일정입니다. 오늘 칸에서 끝내면 오늘 일정이 됩니다.
                </p>
              )}
              {isEditing && seriesInfo && (
                <p data-event-series-info={seriesInfo.list.length} className="text-xs font-bold text-purple-800 bg-purple-50 border border-purple-200 rounded-lg px-2.5 py-1.5">
                  <Glyph e="🔁" /> {ruleLabel(seriesInfo.series?.rule)} · {seriesInfo.list.length}개 가운데 {seriesInfo.index + 1}번째
                  {seriesInfo.series?.until ? ` (${shortDateLabel(seriesInfo.series.until)}까지)` : ''} - 고치거나 지우면 어디까지 할지 묻습니다.
                </p>
              )}
              {(form.due || dueOpen) && (
              <div className="flex items-center gap-1.5 flex-wrap" data-event-due>
                <span className="text-xs font-bold text-slate-500 mr-1">기한</span>
                <input
                  type="date"
                  data-event-due-input
                  value={form.due}
                  onChange={(e) => setForm((f) => ({ ...f, due: e.target.value }))}
                  // '⏳ 기한 추가'로 막 연 칸이면 곧바로 고르게
                  autoFocus={dueOpen && !form.due}
                  aria-label="기한"
                  className="px-2 py-1 text-sm border border-slate-200 rounded-lg font-bold text-slate-700 bg-white"
                />
                {form.due && (
                  <>
                    <DueBadge due={form.due} today={today} />
                    <button
                      type="button"
                      data-event-due-clear
                      onClick={() => {
                        setForm((f) => ({ ...f, due: '' }));
                        setDueOpen(false);
                      }}
                      title="기한 빼기"
                      aria-label="기한 빼기"
                      className="w-6 h-6 rounded-full text-slate-500 hover:text-red-500 hover:bg-slate-100 text-xs cursor-pointer"
                    >
                      ✕
                    </button>
                  </>
                )}
              </div>
              )}
              {form.due && !attrs.forward && <p className="text-2xs text-slate-500">이월을 켜면 끝낼 때까지 날마다 따라오며 D-day가 줄어듭니다.</p>}
            </div>

            {/* 단추 줄: 알림 · 링크 */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                data-event-alarm-open
                data-event-alarm-auto={autoAlarmShown ? 'lead' : undefined}
                title={autoAlarmShown ? `'10분 전 알림' 속성으로 글의 시각 ${QUICK_ALARM_LEAD_MIN}분 전에 맞췄습니다 - 눌러서 고칩니다` : undefined}
                onClick={() => setAlarmOpen(true)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  form.time
                    ? form.time === item?.time && item?.alarmDone
                      ? 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                      : 'text-primary bg-blue-50 hover:bg-blue-100'
                    : 'text-slate-600 bg-slate-100 hover:bg-slate-200'
                }`}
              >
                <Glyph e="⏰" /> {form.time ? `${shortDateLabel(form.date)} ${form.time}${autoAlarmShown ? ` (${QUICK_ALARM_LEAD_MIN}분 전)` : ''}` : '알림 추가'}
              </button>
              {/* 기한 - 고르면 위 날짜 줄 아래에 기한 줄이 서고, 끝내지 않은 동안 ⏳ D-3 (P61 - 늘 보이던 빈 날짜 칸을 단추로) */}
              {!form.due && !dueOpen && (
                <button
                  type="button"
                  data-event-due-open
                  onClick={() => setDueOpen(true)}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer text-slate-600 bg-slate-100 hover:bg-slate-200"
                >
                  <Glyph e="⏳" /> 기한 추가
                </button>
              )}
              {/* 링크 - 새 일정은 먼저 저장한다 */}
              <button
                type="button"
                data-event-link-add
                onClick={() => void addLink()}
                disabled={saving}
                title={isEditing ? '이 일정에 메모·다른 일정·수업을 잇습니다' : '먼저 저장하고 이 일정에 메모·다른 일정·수업을 잇습니다'}
                className="px-3 py-1.5 bg-yellow-50 text-yellow-600 hover:bg-yellow-100 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Glyph e="🔗" /> 연결
              </button>
              {(item?.linkIds?.length ?? 0) > 0 && (
                <button
                  type="button"
                  data-event-links-open={item?.linkIds?.length}
                  onClick={() => item && openLinkViewer({ sid, id: item.id })}
                  className="px-3 py-1.5 bg-yellow-100 text-yellow-800 hover:bg-yellow-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Glyph e="📑" /> 연결된 항목 {item?.linkIds?.length}개
                </button>
              )}
            </div>
            {/* 이 칸에서 알림을 맞췄는데(⏰ 창·빠른 입력 ⏰ 칩·속성 '10분 전 알림') 이 기기가 앱을 닫아도 오는 알림을 받지 않으면 한 줄 + 켜기 (P89-4) */}
            {!!form.time && form.time !== (item?.time ?? '') && <PushHint />}

            <LabelPicker kind="event" tree={tree} selected={form.labelIds} onChange={(ids) => setForm((f) => withLabels(f, ids))} />

            {/* 이 일정만의 속성 (라벨을 고르면 라벨 속성이 먼저 채워진다) */}
            <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl space-y-1.5">
              <span className="block text-xs font-bold text-slate-600">
                속성 설정 <span className="text-xs font-normal text-slate-500">(개별 일정 맞춤 조정)</span>
              </span>
              <div className="flex items-center gap-3.5 pt-0.5 text-xs font-medium text-slate-700 flex-wrap">
                {ATTR_ROW.filter((a) => gcalOk || a.key !== 'gcal').map((a) => (
                  <label key={a.key} className="flex items-center gap-1.5 cursor-pointer select-none hover:text-slate-900" title={a.title}>
                    <input
                      type="checkbox"
                      data-event-attr={a.key}
                      checked={attrs[a.key]}
                      onChange={(e) => setForm((f) => withAttr(f, a.key, e.target.checked))}
                      className={`rounded ${a.color} focus:ring-0 w-3.5 h-3.5 cursor-pointer`}
                    />
                    <span className="font-semibold text-xs">{a.name}</span>
                  </label>
                ))}
              </div>
              {attrs.alarm && !leadAlarm && !form.time && (
                <p data-event-alarm-lead-hint className="text-2xs text-slate-500">
                  글에 시각(예: 14:00)을 적으면 그 {QUICK_ALARM_LEAD_MIN}분 전으로 알림이 맞춰집니다.
                </p>
              )}
            </div>

            {/* 이 일정에 이은 메모 - 제목 + 본문 다섯 줄쯤(더 보기), 없으면 구역째 없다 (12-16 사용자 요청) */}
            {item && <EventLinkedMemos sid={sid} linkIds={item.linkIds} items={items} />}
          </div>
        )}

        <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between gap-3 bg-slate-50/50">
          {isEditing && item ? (
            <button
              type="button"
              data-event-delete
              onClick={() => void remove()}
              disabled={saving}
              className="px-4 py-2 text-sm font-semibold text-rose-600 hover:bg-rose-100 rounded-xl transition-colors cursor-pointer"
            >
              삭제
            </button>
          ) : (
            <div />
          )}
          <div className="flex gap-2">
            <button
              type="button"
              data-event-close
              onClick={close}
              disabled={saving}
              className="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"
            >
              닫기
            </button>
            <button
              type="button"
              data-event-save
              onClick={() => void save()}
              disabled={saving || !form.text.trim() || (isEditing && !item)}
              className="px-5 py-2 text-sm font-bold text-white bg-primary hover:bg-blue-600 rounded-xl shadow-xs transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {saving ? '저장 중...' : dateChanged ? '옮기고 저장' : '저장'}
            </button>
          </div>
        </div>
      </div>

      {saveAsk && item && seriesInfo && (
        <EventScopeWindow
          title="🔁 반복 일정 고치기"
          intro={`'${item.text}'은(는) 반복(${ruleLabel(seriesInfo.series?.rule)})으로 ${seriesInfo.list.length}개가 연결되어 있습니다. 어디까지 고칠까요? (바꾼 칸만 적습니다${dateChanged ? ' - 날짜는 같은 날 수만큼 옮깁니다' : ''})`}
          choices={[
            { key: 'only', title: '이 일정만', desc: `${shortDateLabel(item.date ?? form.date)}의 1개만 고칩니다.` },
            {
              key: 'after',
              title: `이 날짜와 이후 일정 모두 (${seriesInfo.list.filter((d) => (d.date ?? '') >= (item.date ?? '')).length}개)`,
              desc: `${shortDateLabel(item.date ?? form.date)}부터 뒤쪽을 고칩니다. 지난 것은 그대로 둡니다.`,
            },
            { key: 'all', title: `연결된 일정 전체 (${seriesInfo.list.length}개)`, desc: '지난 것까지 모두 고칩니다.' },
          ]}
          onPick={saveScoped}
          onClose={() => setSaveAsk(false)}
          mood="change"
        />
      )}
      {deleteAsk && item && (
        <EventDeleteChooser sid={sid} item={item} day={onPeriodDay(item, params.date) ? params.date : (item.date ?? params.date)} onClose={() => setDeleteAsk(false)} />
      )}
      {alarmOpen && (
        <EventAlarmWindow
          onClose={() => setAlarmOpen(false)}
          date={form.date}
          initialTime={form.time}
          // 여기서는 칸에만 담는다 - 알림은 일정을 저장할 때 걸린다
          savedMessage="⏰ 알림 시각을 정했습니다. 일정을 저장하면 알림이 걸립니다."
          onSave={(time) => {
            alarmTouched.current = true;
            setForm((f) => ({ ...f, time }));
          }}
          onTurnOff={() => {
            alarmTouched.current = true;
            setForm((f) => ({ ...f, time: '' }));
          }}
        />
      )}
    </SidePanelFrame>
  );
}
