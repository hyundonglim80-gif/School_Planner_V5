// 🧹 전체 초기화 차례 (P88-1 - PLAN 5장 'P88 정한 것' ⓑ·ⓓ·ⓕ). 창(ResetWindow)이 나눠 받는다.
//   SP5: 설정 맞추기를 멈춤 → 서버의 개인 공간 아래를 모두 지움(data/wipe - 진행 n/m) → 공간 문서에 표시(다른 기기가 보고 비운다)
//        → 이 기기 저장(사본·쓰던 글·클립보드·받은 캘린더·학생 사진·이 기기 칸 설정)을 비움 → 다시 열기(설정 문서가 없으니 처음 설정 = 슈퍼 관리자 설정 - P86).
//   SPL5: 서버가 없다 - 이 기기 저장(본 저장소인 사본까지)만 비우고 다시 연다. 구글 연결은 그대로(끊기는 계정 동그라미 → 로그아웃).
//   중간에 끊겨도 다시 하면 남은 것부터(표시는 다 지운 뒤에만 적는다).
import { stopPrefsSync } from '../../app/prefs';
import { showToastAfterReload } from '../../app/toast';
import { clearDeviceSettings, wipeDeviceStores } from '../../data/deviceWipe';
import { newId } from '../../data/id';
import { LITE } from '../../data/lite';
import { usePendingWrites } from '../../data/pendingWrites';
import { firestoreWipePort, markWiped, runServerWipe, type WipeProgress } from '../../data/wipe';
import { announceWiped, rememberWipeSeen } from '../../data/wipeMark';

/** 시작하지 못하는 까닭 (화면에 그대로 보인다) */
export class ResetBlocked extends Error {}

/** 지금 시작할 수 있나 - 못 하면 까닭 */
export function resetBlockedReason(): string | null {
  if (LITE) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return '인터넷 연결이 없습니다. 연결한 뒤 다시 해 주세요.';
  const pending = usePendingWrites.getState().count;
  if (pending > 0) return `서버에 아직 올라가지 않은 저장이 ${pending}개 있습니다. 올라간 뒤(머리줄 안내가 사라진 뒤) 다시 해 주세요.`;
  return null;
}

/** 이 기기를 비우고 다시 연다 (초기화한 기기) */
function finishOnThisDevice(uid: string, message: string): Promise<void> {
  return wipeDeviceStores(uid, 'reset').then(() => {
    clearDeviceSettings();
    announceWiped(uid);
    showToastAfterReload(message);
    location.reload();
  });
}

/**
 * 전체 초기화. 끝나면 다시 연다(돌아오지 않는다). 실패하면 던진다 - 창이 '다시 하기'를 보인다.
 * uid = SP5 로그인한 사람 · SPL5 '이 기기 사용자'(LITE_UID).
 */
export async function runFullReset(uid: string, onProgress: (p: WipeProgress) => void): Promise<void> {
  if (LITE) {
    await finishOnThisDevice(uid, '🧹 전체 초기화를 마쳤습니다 - 이 기기의 자료를 모두 지웠습니다.');
    return;
  }
  const blocked = resetBlockedReason();
  if (blocked) throw new ResetBlocked(blocked);
  // 설정은 맨 끝에 지운다 - 그 바로 앞에서 설정 맞추기를 멈춘다(1초 뒤 올리려던 것은 먼저 올리고). 지운 뒤에 이 기기 값으로 설정 문서를 다시 만들지 않게.
  // 앞 컬렉션에서 끊기면 설정은 그대로 맞춘 채 '다시 하기'를 기다린다
  const result = await runServerWipe(firestoreWipePort(uid), {
    onProgress,
    beforeColl: (coll) => (coll === 'settings' ? Promise.race([stopPrefsSync(), new Promise((r) => setTimeout(r, 3000))]) : Promise.resolve()),
  });
  // 표시 - 제 표시를 다시 받아 두 번 비우지 않게 먼저 적어 둔다
  const wipeId = newId();
  rememberWipeSeen(uid, wipeId);
  await markWiped(uid, wipeId);
  await finishOnThisDevice(uid, `🧹 전체 초기화를 마쳤습니다 (${result.done}개 지움) - 처음 설정으로 다시 열었습니다.`);
}
