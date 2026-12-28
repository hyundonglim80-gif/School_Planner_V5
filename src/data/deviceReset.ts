// 🧹 전체 초기화 - 이 기기 마무리 (P88-1). 나눠 받는다(첫 화면 JS) - 초기화 창(features/reset/fullReset)과 다른 기기 표시(data/wipeMark)가 부른다.
//   이 기기 칸 설정(localStorage)을 지우고(로그인·SP5/SPL5 고르기·알림 기기·구글 연결처럼 계정과 기기를 잇는 값은 남긴다 - KEEP_KEYS)
//   같은 기기의 다른 탭·새 창에 알린 뒤 다시 연다.
import { showToastAfterReload } from '../app/toast';
import { wipeDeviceStores } from './deviceWipe';
import { LITE } from './lite';
import { WIPE_CHANNEL, wipeSeenKey } from './wipeMark';

/**
 * 전체 초기화에서도 남기는 이 기기 값 - 앞이 같으면(그 뒤 '-'·':'로 이어지는 계정별 값도) 남긴다.
 * 고르기(SP5/SPL5) · SP5 승인 기억 · 알림 기기 · SPL5 구글 연결 · 설정 주인 · 전체 초기화 표시 · 앱 파일 다시 받기 표시 · SPL5 처음 '어떻게 시작할까요?'(P89-1) · SP5 'SPL5 자료 옮길까요?'(P89-2) · SP5 신청을 기다리는 기기(P89-8) · 처음 쓰는 선생님 안내 창을 닫은 기억(P97 - 초기화해도 다시 띄우지 않는다) · PC 파일 도우미를 깔았다는 기억(P113-2 - 도우미는 PC에 남는다).
 */
export const KEEP_KEYS: readonly string[] = [
  'sp5-app',
  'sp5-access',
  'sp5-asked',
  'sp5-push',
  'sp5-lite-google-email',
  'sp5-lite-handoff',
  'sp5-lite-welcome',
  'sp5-lite-move',
  'sp5-settings-owner',
  'sp5-wipe-seen',
  'sp5-chunk-reloaded',
  'sp5-first-guide',
  'sp5-pc-helper',
];

/** 전체 초기화에서 남기는 localStorage 열쇠인가 - 앱 열쇠(sp5- · sp5_)가 아니면 건드리지 않는다 */
export function isKeptLocalKey(key: string): boolean {
  if (!/^sp5[-_]/.test(key)) return true;
  return KEEP_KEYS.some((k) => key === k || key.startsWith(`${k}-`) || key.startsWith(`${k}:`));
}

/**
 * 이 기기 칸 설정을 모두 지운다 (전체 초기화 - 다시 열면 처음 설정으로). 지운 열쇠 수를 돌려준다.
 * 곧바로 다시 연다 - 그 사이 화면이 값을 바꾸면 다시 적힐 수 있다.
 */
export function clearDeviceSettings(): number {
  try {
    const drop: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && !isKeptLocalKey(key)) drop.push(key);
    }
    for (const key of drop) localStorage.removeItem(key);
    return drop.length;
  } catch {
    return 0;
  }
}

/**
 * 🚪 탈퇴 뒤 (P88-2 - features/reset/leave): 남겨 두던 열쇠 가운데 그 계정 것까지 지운다 - 열쇠에 uid가 든 것(SP5 승인 기억 sp5-access:<uid> · 본 표시 sp5-wipe-seen-<uid> …)과
 * 설정 주인이 그 계정이면 그 열쇠. 계정은 다시 만들어도 uid가 새로 나서 다시 쓸 일이 없다. 지운 열쇠 수.
 */
export function clearAccountKeys(uid: string): number {
  if (!uid) return 0;
  try {
    const drop: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !/^sp5[-_]/.test(key)) continue;
      if (key.includes(uid) || (key === 'sp5-settings-owner' && localStorage.getItem(key) === uid)) drop.push(key);
    }
    for (const key of drop) localStorage.removeItem(key);
    return drop.length;
  } catch {
    return 0;
  }
}

/** 같은 기기의 다른 탭·새 창에 알린다 - 그 탭은 다시 열기만 한다(저장소는 이 탭이 이미 비웠다 - data/wipeMark listenWiped) */
export function announceWiped(): void {
  if (typeof BroadcastChannel === 'undefined') return;
  const ch = new BroadcastChannel(WIPE_CHANNEL);
  ch.postMessage({ app: LITE ? 'lite' : 'sp5' });
  ch.close();
}

/**
 * 이 기기를 비우고 다시 연다 - 전체 초기화한 기기(features/reset/fullReset)와 다른 기기에서 초기화했다는 표시를 본 기기(data/wipeMark).
 * 사본은 다시 열면 서버(이제 빈 공간)에서 받고(SPL5는 본 저장소째 빈다), 설정은 서버에 문서가 없으면 처음 설정으로 시작한다.
 */
export async function finishWipeAndReload(uid: string, message: string): Promise<void> {
  await wipeDeviceStores(uid, 'reset');
  clearDeviceSettings();
  announceWiped();
  showToastAfterReload(message);
  pageReload.run();
}

/** 다시 열기 - 부품 시험이 바꿔 끼운다(jsdom은 location을 바꿀 수 없다) */
export const pageReload = { run: (): void => location.reload() };

// ── 다른 기기에서 한 전체 초기화 표시 (data/wipeMark가 본 것과 다를 때만 이 파일을 받아 부른다) ──

export type WipeDecision = 'wipe' | 'record' | 'none';

/**
 * 표시를 받고 할 일.
 *   mark = 서버의 표시(없으면 null) · seen = 이 기기가 본 표시(본 적 없으면 null, 표시 없음을 봤으면 '') ·
 *   usedBefore = 이 기기에 이 계정의 앞선 자료가 있을 수 있나(앱을 열 때 설정 주인이 이 계정 - 옛 판을 쓰던 기기).
 *   본 적이 없는데 앞선 자료도 없는 기기(처음 들어온 기기)는 비우지 않고 적어만 둔다.
 */
export function wipeDecision({ mark, seen, usedBefore }: { mark: string | null; seen: string | null; usedBefore: boolean }): WipeDecision {
  if (!mark) return seen === null ? 'record' : 'none';
  if (seen === mark) return 'none';
  if (seen === null && !usedBefore) return 'record';
  return 'wipe';
}

/** 이 기기가 본 표시를 적는다 (초기화한 기기는 표시를 서버에 적기 전에 - 제 표시를 다시 받고 두 번 비우지 않게) */
export function rememberWipeSeen(uid: string, mark: string | null): void {
  try {
    localStorage.setItem(wipeSeenKey(uid), mark ?? '');
  } catch {
    /* 이 기기에 남기지 못할 뿐 - 다음 소식에 다시 본다 */
  }
}

let marksStopped = false;
/** 탈퇴 중 (P88-2) - 지워지는 개인 공간 소식을 더 보지 않는다(본 표시를 다시 적어 그 계정 열쇠가 남지 않게) */
export function stopWipeMarks(): void {
  marksStopped = true;
}

/** 표시를 따른다 - 비우기 시작했으면 true(곧 다시 열린다 - 탈퇴 중에도 true라 wipeMark가 더 부르지 않는다) */
export async function applyWipeMark(uid: string, mark: string | null, seen: string | null, usedBefore: boolean): Promise<boolean> {
  if (marksStopped) return true;
  const decision = wipeDecision({ mark, seen, usedBefore });
  if (decision === 'none') return false;
  rememberWipeSeen(uid, mark);
  if (decision === 'record') return false;
  await finishWipeAndReload(uid, '🧹 다른 기기에서 전체 초기화를 해서 이 기기의 자료도 비웠습니다.');
  return true;
}
