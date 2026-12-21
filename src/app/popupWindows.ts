// 환경설정 '창 위치' = 팝업창 (11-09 사용자 요청 - PC의 '가운데 창 (예전 방식)'을 바꿨다).
//
//   - PC에서 고르면 모든 창(검색·환경설정 … 메모·일정을 쓰는 칸까지)이 **브라우저 팝업창**으로 뜬다 - 오른쪽 칸 ↗(app/popout)와 같은 창이라
//     브라우저 밖·다른 모니터로 옮길 수 있다. 창 목록(app/windows.openWindow)이 열기 전에 여기로 넘긴다.
//   - 팝업창은 같은 앱을 주소 ?popout= 로 따로 띄운다(app/PopoutShell) - 그래서 열 때 1~2초 걸린다.
//   - 이 창 안에 띄우는 것(앱 안 가운데 창, 쓰는 칸은 오른쪽 칸):
//       · 연 창으로 값을 돌려주는 창(링크 고르기 pickFor·공유받은 파일처럼 글자로 옮길 수 없는 것 - portableParams)
//       · 방금 누르지 않았을 때(알림을 눌러 열기 등) - 브라우저가 막으므로 열어 보지 않는다
//       · 브라우저가 팝업을 막았을 때 - 한 번 알린다
//   - 이미 연 팝업창의 같은 창을 다시 열면 새로 띄우지 않고 그 팝업창을 앞으로(그 안에서 다시 연다).
//   - 팝업창 안에서 화면을 옮기는 일(검색 결과 누르기·그날로 가기)은 연 창(큰 창)으로 보낸다(sendNavToOpener).
//   - 팝업창의 설명서 '열어 보기'(P70 따라 하기)는 그 기능(단축키 id)을 연 창(큰 창)에서 돌린다(sendRunToOpener).
//   - 팝업창의 자리·크기는 창마다 이 기기에 남겨 다음에 그 자리에 연다(rememberPopupRect).
// 창 목록을 import하지 않는다(창 목록이 이것을 부른다) - 팝업창 안에서 다시 열기는 부르는 쪽이 넘긴다.
import { useEffect } from 'react';
import type { PressTarget } from '../domain/pressTarget';
import type { ShortcutId } from '../domain/shortcuts';
import { POPOUT, popoutUrl } from '../ui/popout';
import { useNav, type NavState } from './nav';
import { SCOPES } from './route';
import { showToast } from './toast';

const MSG = 'sp5-popup';

type BridgeMessage =
  | { kind: typeof MSG; type: 'open'; id: string; params: unknown }
  | { kind: typeof MSG; type: 'params'; id: string; params: unknown }
  | { kind: typeof MSG; type: 'nav'; nav: Pick<NavState, 'scope' | 'date' | 'classId'> }
  /** 단축키 설정 띠는 큰 창에만 있다 - 팝업창의 환경설정에서 시작하면 큰 창으로(id = 그것의 키만 받기, P28-1) */
  | { kind: typeof MSG; type: 'record'; id?: string }
  /** 설명서 '열어 보기'(P70) - 그 기능을 큰 창에서 (팝업창 안 설명서는 큰 창의 화면·창을 연다) */
  | { kind: typeof MSG; type: 'run'; id: string }
  /** 단추 대신 누르기(P28-3) - 큰 창의 키가 팝업창 안의 단추를 누르게 한다(nonce = 같은 부탁을 두 번 누르지 않게) · 팝업창의 답 */
  | { kind: typeof MSG; type: 'press'; target: PressTarget; nonce: string }
  | { kind: typeof MSG; type: 'pressed'; nonce: string; ok: boolean };

interface OpenedPopup {
  id: string;
  /** 지금 그 팝업창이 그린 창의 params (새 메모가 저장되면 그 메모 id로 바뀐다 - 팝업창이 알린다) */
  params: unknown;
  win: Window;
}

/** 이 창이 연 팝업창 (닫힌 것은 열 때 걷는다) */
const opened: OpenedPopup[] = [];

/**
 * 팝업창으로 옮길 수 있는 params인가 - 글자(JSON)로 옮겨도 뜻이 그대로여야 한다.
 * 함수·파일(Blob)이 들었거나 연결 창 쪽지(pickFor - 이 창의 연결 창에만 돌아간다)가 있으면 아니다.
 */
export function portableParams(v: unknown, depth = 0): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v === 'function' || typeof v === 'symbol') return false;
  if (typeof v !== 'object') return true;
  if (typeof Blob !== 'undefined' && v instanceof Blob) return false;
  if (depth > 6) return true;
  if (Array.isArray(v)) return v.every((x) => portableParams(x, depth + 1));
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
    if (k === 'pickFor' && x !== undefined && x !== null) return false;
    if (!portableParams(x, depth + 1)) return false;
  }
  return true;
}

/** 같은 창·같은 params면 같은 이름 - 큰 창을 새로고침한 뒤 다시 열어도 그 팝업창을 찾는다 */
export function popupName(id: string, params: unknown): string {
  const s = JSON.stringify(params ?? null);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return `sp5-pop-${id}-${h.toString(36)}`;
}

// ── 자리·크기 (창마다 이 기기에) ──

const RECT_KEY = 'sp5-popup-rects';
interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function readRects(): Record<string, Rect> {
  try {
    const v = JSON.parse(localStorage.getItem(RECT_KEY) || '{}') as unknown;
    return v && typeof v === 'object' ? (v as Record<string, Rect>) : {};
  } catch {
    return {};
  }
}

const okRect = (r: Rect | undefined): r is Rect =>
  !!r && [r.x, r.y, r.w, r.h].every((n) => typeof n === 'number' && Number.isFinite(n)) && r.w >= 200 && r.h >= 200;

/** 처음 여는 큰 팝업창의 크기 (📺 교실 화면 - 오른쪽 칸 폭으로는 판이 좁다) */
export interface PopupSize {
  width: number;
  height: number;
}

/**
 * 새 팝업창 자리 - 남겨 둔 자리, 없으면 큰 창 오른쪽에 오른쪽 칸 폭으로(여럿이면 조금씩 비켜).
 * size를 주면 남겨 둔 자리가 없을 때 그 크기로 큰 창 가운데에(화면보다 크면 화면만큼).
 */
export function popupFeatures(id: string, size?: PopupSize): string {
  const saved = readRects()[id];
  if (okRect(saved)) return `popup=yes,width=${Math.round(saved.w)},height=${Math.round(saved.h)},left=${Math.round(saved.x)},top=${Math.round(saved.y)}`;
  if (size) {
    const scr = window.screen as Screen & { availLeft?: number; availTop?: number };
    const w = Math.round(Math.min(size.width, scr.availWidth || size.width));
    const h = Math.round(Math.min(size.height, scr.availHeight || size.height));
    const left = Math.max(scr.availLeft ?? 0, Math.round(window.screenX + ((window.outerWidth || w) - w) / 2));
    const top = Math.max(scr.availTop ?? 0, Math.round(window.screenY + ((window.outerHeight || h) - h) / 2));
    return `popup=yes,width=${w},height=${h},left=${left},top=${top}`;
  }
  const shift = 28 * (opened.filter((p) => !p.win.closed).length % 8);
  const width = 528;
  const height = Math.max(480, (window.outerHeight || 800) - 80);
  const left = Math.max(0, window.screenX + (window.outerWidth || 1400) - width - 8 - shift);
  const top = Math.max(0, window.screenY + 40 + shift);
  return `popup=yes,width=${width},height=${height},left=${left},top=${top}`;
}

/**
 * 팝업창 안에서 - 이 창의 자리·크기를 남긴다(옮기기는 알림이 없어 잠깐마다 본다). 그만두는 함수를 돌려준다.
 * skip이 true인 동안은 남기지 않는다(P43 - 분할 칸 때문에 넓힌 크기를 다음에 열 자리로 기억하지 않게).
 */
export function rememberPopupRect(id: string, skip?: () => boolean): () => void {
  let last = '';
  const save = () => {
    if (skip?.()) return;
    const r: Rect = { x: window.screenX, y: window.screenY, w: window.outerWidth, h: window.outerHeight };
    if (!okRect(r)) return;
    const s = JSON.stringify(r);
    if (s === last) return;
    last = s;
    try {
      localStorage.setItem(RECT_KEY, JSON.stringify({ ...readRects(), [id]: r }));
    } catch {
      /* 남기지 못하면 다음에 기본 자리 */
    }
  };
  const timer = window.setInterval(save, 1500);
  window.addEventListener('pagehide', save);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener('pagehide', save);
  };
}

// ── 열기 ──

let toldBlocked = false;

function post(win: Window | null | undefined, msg: BridgeMessage) {
  try {
    if (win && !win.closed) win.postMessage(msg, window.location.origin);
  } catch {
    /* 닫히는 중 */
  }
}

/**
 * 창을 팝업창으로 연다. 띄웠으면(이미 열린 팝업창을 앞으로 가져왔으면) true. 못 띄웠으면 false - 부르는 쪽이 이 창 안에 띄운다.
 * same = 창 목록의 '같은 창인가'(그 창 id의 sameAs). 누른 일(click·키) 안에서 불러야 브라우저가 막지 않는다.
 * size = 처음(남겨 둔 자리가 없을 때) 여는 크기 - 주지 않으면 오른쪽 칸 폭(popupFeatures).
 */
export function openPopupWindow(id: string, params: unknown, same: (p: unknown) => boolean, size?: PopupSize): boolean {
  for (let i = opened.length - 1; i >= 0; i--) if (opened[i].win.closed) opened.splice(i, 1);
  const live = opened.find((p) => p.id === id && same(p.params));
  if (live) {
    post(live.win, { kind: MSG, type: 'open', id, params });
    live.win.focus();
    return true;
  }
  // 방금 누르지 않았으면 브라우저가 막는다 - 열어 보지 않고 이 창 안에 (막힘 표시가 주소창에 남지 않게)
  const act = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
  if (act && !act.isActive) return false;
  let win: Window | null = null;
  try {
    win = window.open('', popupName(id, params), popupFeatures(id, size));
  } catch {
    win = null;
  }
  if (!win) {
    if (!toldBlocked) {
      toldBlocked = true;
      showToast('브라우저가 팝업창을 막아 이 창 안에 띄웠습니다. 주소창 오른쪽의 팝업 차단 표시를 눌러 이 사이트를 허용해 주세요.', 6000);
    }
    return false;
  }
  // 같은 이름의 팝업창이 이미 있으면(큰 창을 새로고침했을 때) 새로 읽지 않고 그 안에서 다시 연다 - 적던 글이 남는다
  let already = false;
  try {
    already = win.location.href !== 'about:blank' && new URL(win.location.href).origin === window.location.origin;
  } catch {
    already = false;
  }
  if (already) {
    post(win, { kind: MSG, type: 'open', id, params });
  } else {
    try {
      win.document.title = '여는 중…';
      win.document.body.style.cssText = 'margin:0;font:14px sans-serif;color:#64748b;display:flex;align-items:center;justify-content:center;height:100vh';
      win.document.body.textContent = '여는 중…';
    } catch {
      // 빈 창에 글을 못 써도 여는 데는 지장이 없다
    }
    win.location.replace(popoutUrl(id, params, window.location.href));
  }
  opened.push({ id, params, win });
  win.focus();
  return true;
}

// ── 팝업창 ↔ 연 창 ──

/** 팝업창 안에서 - 그린 창이 가리키는 것이 바뀌었다고 연 창에 알린다(새 메모가 저장되어 그 메모의 수정 칸이 됐을 때) */
export function sendParamsToOpener(id: string, params: unknown) {
  if (POPOUT && portableParams(params)) post(window.opener as Window | null, { kind: MSG, type: 'params', id, params });
}

/** 팝업창 안에서 - 화면을 옮긴다(검색 결과·그날로 가기). 연 창이 팝업창이면 그 창이 다시 제 연 창으로 보낸다 */
export function sendNavToOpener(nav: Pick<NavState, 'scope' | 'date' | 'classId'>) {
  if (POPOUT) post(window.opener as Window | null, { kind: MSG, type: 'nav', nav });
}

/** 팝업창 안에서 - 단축키 설정(눌러서 고르기·키 바꾸기)을 큰 창에서 시작하게 한다 (띠는 큰 창의 껍데기에만 - app/ShortcutRecordBar) */
export function sendRecordToOpener(id?: string) {
  if (POPOUT) post(window.opener as Window | null, { kind: MSG, type: 'record', id });
}

/** 팝업창 안에서 - 그 기능(단축키 id)을 연 창에서 돌리게 한다 (설명서 '열어 보기' - P70). 연 창이 팝업창이면 그 창이 다시 제 연 창으로 보낸다 */
export function sendRunToOpener(id: ShortcutId) {
  if (POPOUT) post(window.opener as Window | null, { kind: MSG, type: 'run', id });
}

const isBridge = (d: unknown): d is BridgeMessage => !!d && typeof d === 'object' && (d as { kind?: unknown }).kind === MSG;

/** 그 창을 그린 팝업창이 열려 있나 (여럿이면 맨 나중에 연 것) */
function livePopupOf(id: string): OpenedPopup | undefined {
  for (let i = opened.length - 1; i >= 0; i--) if (opened[i].id === id && !opened[i].win.closed) return opened[i];
  return undefined;
}

export const popupOpenFor = (id: string): boolean => !!livePopupOf(id);

/** 누르기 부탁을 다시 보내는 사이·횟수 - 막 띄운 팝업창은 앱을 읽는 1~2초 동안 소식을 받지 못한다 */
const PRESS_RETRY_MS = 400;
const PRESS_TRIES = 20;

/**
 * 큰 창에서 - 그 창을 그린 팝업창 안의 단추를 누르게 한다(P28-3). 팝업창이 답할 때까지 다시 보낸다(같은 nonce - 팝업창은 한 번만 누른다).
 * 답: true = 눌렀다 · false = 팝업창이 단추를 찾지 못했다 · null = 팝업창이 없거나 답이 없었다
 */
export function pressInPopup(id: string, target: PressTarget): Promise<boolean | null> {
  const nonce = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return new Promise((resolve) => {
    let tries = 0;
    let timer = 0;
    const finish = (v: boolean | null) => {
      window.clearInterval(timer);
      window.removeEventListener('message', onMessage);
      resolve(v);
    };
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || !isBridge(e.data)) return;
      if (e.data.type === 'pressed' && e.data.nonce === nonce) finish(e.data.ok === true);
    };
    const send = () => {
      const p = livePopupOf(id);
      if (!p || ++tries > PRESS_TRIES) return finish(null);
      post(p.win, { kind: MSG, type: 'press', target, nonce });
    };
    window.addEventListener('message', onMessage);
    timer = window.setInterval(send, PRESS_RETRY_MS);
    send();
  });
}

/** 팝업창 안에서 받은 누르기 부탁 (다시 온 같은 부탁은 건너뛴다) */
const seenPress = new Set<string>();

/**
 * 팝업창과 주고받기 (큰 창의 껍데기·팝업창 껍데기에서 한 번). openHere = 팝업창 안에서 '그 창을 다시 열기'(창 목록의 openWindow를 이 창 안에).
 * onRecord = 큰 창에서 - 팝업창이 단축키 설정을 시작해 달라고 했다(팝업창 안의 팝업창이면 제 연 창으로 이어 보낸다).
 * onPress = 팝업창 안에서 - 큰 창의 단축키가 이 창 안의 단추를 눌러 달라고 했다(P28-3, 눌렀으면 true). 답은 보낸 창에.
 * onRun = 큰 창에서 - 팝업창의 설명서가 그 기능을 돌려 달라고 했다(P70 - 팝업창 안의 팝업창이면 제 연 창으로 이어 보낸다).
 */
export function usePopupBridge(
  openHere?: (id: string, params: unknown) => void,
  onRecord?: (id?: string) => void,
  onPress?: (target: PressTarget) => Promise<boolean>,
  onRun?: (id: string) => void,
) {
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || !isBridge(e.data)) return;
      const m = e.data;
      if (m.type === 'open') {
        openHere?.(m.id, m.params);
      } else if (m.type === 'params') {
        const p = opened.find((x) => x.win === e.source);
        if (p && p.id === m.id) p.params = m.params;
      } else if (m.type === 'nav') {
        const { scope, date, classId } = m.nav;
        if (!SCOPES.includes(scope) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
        if (POPOUT) sendNavToOpener({ scope, date, classId: classId ?? null });
        else useNav.setState({ scope, date, classId: classId ?? null });
      } else if (m.type === 'record') {
        const id = typeof m.id === 'string' ? m.id : undefined;
        if (POPOUT) sendRecordToOpener(id);
        else onRecord?.(id);
      } else if (m.type === 'run') {
        if (typeof m.id !== 'string') return;
        if (POPOUT) post(window.opener as Window | null, { kind: MSG, type: 'run', id: m.id });
        else onRun?.(m.id);
      } else if (m.type === 'press') {
        if (!onPress || typeof m.nonce !== 'string' || !m.target || seenPress.has(m.nonce)) return;
        seenPress.add(m.nonce);
        const source = e.source as Window | null;
        void onPress(m.target).then(
          (ok) => post(source, { kind: MSG, type: 'pressed', nonce: m.nonce, ok }),
          () => post(source, { kind: MSG, type: 'pressed', nonce: m.nonce, ok: false }),
        );
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [openHere, onRecord, onPress, onRun]);
}

/** 시험에서만 */
export function resetPopupWindowsForTest() {
  opened.length = 0;
  toldBlocked = false;
  seenPress.clear();
}
