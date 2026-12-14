// 🚪 탈퇴 차례 (P88-2 - PLAN 5장 'P88 정한 것' ⓒ·ⓓ·ⓙ). 창(LeaveWindow)이 나눠 받는다 - SP5만(SPL5는 서버에 계정이 없다).
//   로그인 5분 안인지 이 기기에서 먼저 본다(지났으면 창이 '구글 로그인 다시 하기') → 설정 맞추기를 멈춘다(지워진 설정 문서를 다시 만들지 않게)
//   → 서버 함수가 내 자료와 로그인 계정을 지운다(data/deleteAccount - 함수가 다시 본다) → 이 기기도 비우고(전체 초기화와 같은 차례 + 그 계정 열쇠)
//   → 로그아웃 → 다시 열면 로그인 화면 '탈퇴했습니다'.
import { signOut } from 'firebase/auth';
import { stopPrefsSync } from '../../app/prefs';
import { showToastAfterReload } from '../../app/toast';
import { callDeleteAccount, DeleteAccountError, type DeleteCounts } from '../../data/deleteAccount';
import { announceWiped, clearAccountKeys, clearDeviceSettings, pageReload, stopWipeMarks } from '../../data/deviceReset';
import { wipeDeviceStores } from '../../data/deviceWipe';
import { auth } from '../../data/firebase';

/** 함수가 받는 로그인 시각(5분 - functions/accountPlan RECENT_LOGIN_MS)보다 조금 짧게 - 부르는 사이 넘지 않게 */
export const LEAVE_LOGIN_MS = 4.5 * 60 * 1000;

/** 지금 시작할 수 없는 까닭 */
export function leaveBlockedReason(): string | null {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return '인터넷 연결이 없습니다. 연결한 뒤 다시 해 주세요.';
  return null;
}

/** 로그인한 지 오래되었나 (로그인 표의 로그인 시각) - 알 수 없으면 함수에 맡긴다 */
export async function loginTooOld(now = Date.now()): Promise<boolean> {
  const result = await auth.currentUser?.getIdTokenResult().catch(() => null);
  const at = result ? Date.parse(result.authTime) : NaN;
  return Number.isFinite(at) && now - at > LEAVE_LOGIN_MS;
}

/** 탈퇴. 끝나면 다시 연다(돌아오지 않는다). 실패하면 DeleteAccountError - reason 'recent-login'이면 창이 다시 로그인을 묻는다 */
export async function runLeave(uid: string): Promise<DeleteCounts> {
  const blocked = leaveBlockedReason();
  if (blocked) throw new DeleteAccountError('OFFLINE', blocked);
  if (await loginTooOld()) throw new DeleteAccountError('FAILED_PRECONDITION', '로그인한 지 5분이 지났습니다. 구글 로그인을 한 번 더 한 뒤 탈퇴해 주세요.', 'recent-login');
  // 서버가 설정 문서를 지우면 설정 맞추기가 '문서 없음'을 보고 처음 설정을 다시 쓰려 한다 - 그 전에 멈춘다(실패하면 다시 열 때까지 멈춘 채)
  await Promise.race([stopPrefsSync(), new Promise((r) => setTimeout(r, 3000))]);
  const counts = await callDeleteAccount();
  await finishLeave(uid);
  return counts;
}

/** 서버에서 지운 뒤 이 기기 - 사본·쓰던 글·클립보드·받은 캘린더·학생 사진·이 기기 칸 설정·그 계정 열쇠 → 로그아웃 → 다른 탭 알림 → 다시 열기 */
async function finishLeave(uid: string): Promise<void> {
  stopWipeMarks();
  await wipeDeviceStores(uid, 'reset');
  clearDeviceSettings();
  await signOut(auth).catch((e: unknown) => console.warn('[leave] 로그아웃하지 못했습니다(계정은 이미 지워졌다).', e));
  clearAccountKeys(uid); // 로그아웃 뒤 - 그새 듣기·설정이 그 계정 열쇠를 다시 적지 않게
  announceWiped();
  showToastAfterReload('🚪 탈퇴했습니다 - 계정과 자료를 모두 지웠습니다.');
  pageReload.run();
}
