// SPL5가 넘긴 구글 계정으로 SP5에 들어가 본다 (P87 고침 3 - 12-13 사용자 '계정이 SP5 인증 계정이니 자동으로 SPL5에서 SP5로' - app/liteHandoff).
// main이 맡긴 것이 있을 때만 나눠 받는다(첫 화면 JS). 그동안 앱 화면은 '확인하는 중'(data/session handoff).
//   로그인 창 없이: SPL5 계정 칸이 받은 구글 토큰(SP5와 같은 구글 앱 번호)으로 Firebase 로그인(signInWithCredential).
//   - SP5 승인 계정 → 그대로 SP5(그 계정 자료 · data/session admit이 이 기기를 SP5로 기억한다) · 안내 한 줄
//   - 승인 전·신청 중·거절된 계정 → 로그아웃하고 SPL5로 돌아간다(이 기기는 SPL5를 연다 - 백업 계정은 SPL5가 이미 바꿨다) ·
//     이번에 처음 만들어진 로그인 기록이면 지운다(SPL5만 쓰는 사람의 메일을 서버에 남기지 않는다)
//   - 이 기기 SP5에 다른 승인 계정이 이미 들어와 있으면 건드리지 않는다(그 계정의 쓰던 글·사본 - 로그아웃은 사람이) · 안내만
//   - 들어가지 못하면(토큰 거절·연결 없음) SPL5로 돌아가 안내 - SP5 계정이면 계정 칸 'SP5 로그인'으로
import { GoogleAuthProvider, signInWithCredential, signOut } from 'firebase/auth';
import type { User } from 'firebase/auth';
import { auth } from '../../data/firebase';
import { recallGate, useSession } from '../../data/session';
import { keepGoogleToken } from '../../data/google/token';
import { LITE_PATH, rememberApp } from '../../app/appRoute';
import { HANDOFF_KEY } from '../../app/liteHandoff';
import { showToast, showToastAfterReload } from '../../app/toast';

/** 맡긴 지 이만큼 지나면 쓰지 않는다 (뒤로 가기로 다시 열린 SP5가 옛 토큰으로 들어가지 않게) */
export const HANDOFF_TTL_MS = 2 * 60 * 1000;

export interface LiteHandoff {
  token: string;
  email: string;
  at: number;
}

/** 주소 옮기기 - 시험이 바꿔 끼운다(jsdom은 location을 바꿀 수 없다) */
export const pageNav = { replace: (url: string) => window.location.replace(url) };

/** 맡긴 것을 꺼낸다 - 한 번만(새로고침에 다시 넘기지 않는다) · 낡았거나 깨졌으면 null */
export function takeLiteHandoff(now = Date.now()): LiteHandoff | null {
  let raw: string | null = null;
  try {
    raw = sessionStorage.getItem(HANDOFF_KEY);
    sessionStorage.removeItem(HANDOFF_KEY);
  } catch {
    return null;
  }
  try {
    const h = JSON.parse(raw ?? '') as Partial<LiteHandoff>;
    if (typeof h.token !== 'string' || !h.token || typeof h.at !== 'number') return null;
    if (now - h.at > HANDOFF_TTL_MS || h.at - now > HANDOFF_TTL_MS) return null;
    return { token: h.token, email: typeof h.email === 'string' ? h.email : '', at: h.at };
  } catch {
    return null;
  }
}

/** 문지기를 이만큼 기다린다 - 넘으면 넘기기만 끝내고 SP5가 하던 대로 둔다(문지기는 확인하지 못하면 기억대로 들인다) */
const GATE_LIMIT_MS = 20000;

type Gate = 'ok' | 'blocked' | 'late';

/** 들어간 계정을 SP5 문지기(data/session)가 들였나 막았나 */
export function waitGate(uid: string, limitMs = GATE_LIMIT_MS): Promise<Gate> {
  return new Promise((resolve) => {
    let stop: (() => void) | null = null;
    let done = false;
    const finish = (g: Gate) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      stop?.();
      resolve(g);
    };
    const look = (s: ReturnType<typeof useSession.getState>) => {
      if (s.user?.uid === uid) finish('ok');
      else if (s.pending?.uid === uid && s.gate === 'blocked') finish('blocked');
    };
    const timer = setTimeout(() => finish('late'), limitMs);
    look(useSession.getState());
    if (!done) stop = useSession.subscribe(look);
  });
}

/**
 * 이번 로그인으로 처음 만들어진 로그인 기록인가 - 만든 때 = 마지막 로그인 때.
 * (getAdditionalUserInfo는 쓰지 않는다 - Firebase 묶음(vendor)은 첫 화면이라 그 함수가 첫 화면 JS를 0.4KB 늘렸다)
 */
export const isNewUser = (u: Pick<User, 'metadata'>): boolean => {
  const { creationTime, lastSignInTime } = u.metadata;
  return !!creationTime && creationTime === lastSignInTime;
};

const sameEmail = (a: string | null | undefined, b: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/** SPL5로 돌아간다 - 이 기기는 맨 위 주소에서 SPL5를 연다 · 안내는 SPL5가 뜬 뒤(app/toast) · 뒤로 가기로 이 화면에 다시 오지 않게 replace */
function backToLite(message: string) {
  showToastAfterReload(message);
  rememberApp('lite');
  pageNav.replace(LITE_PATH);
}

/** main이 맡긴 것이 있을 때 한 번 */
export async function runLiteHandoff(): Promise<void> {
  const h = takeLiteHandoff();
  const end = () => useSession.setState({ handoff: false });
  if (!h) return end();
  const who = h.email || '고른';
  try {
    await auth.authStateReady();
    const now = auth.currentUser;
    if (now) {
      if (sameEmail(now.email, h.email)) {
        // 이미 그 계정 - 받은 토큰만 (드라이브 등)
        keepGoogleToken(h.token);
        return end();
      }
      if (recallGate(now.uid) === 'ok') {
        // 다른 승인 계정이 들어와 있다 - 그 계정의 쓰던 글·사본을 지우는 로그아웃은 사람이 (features/auth/login logout)
        end();
        showToast(`이 기기 SP5는 ${now.email ?? '다른'} 계정으로 들어와 있습니다. ${who} 계정으로 바꾸려면 SP5에서 로그아웃한 뒤 로그인해 주세요.`, 7000);
        return;
      }
      // 승인받지 못한 계정이 남아 있다(권한 화면에서 'SPL5로 쓰기'를 누른 뒤 등) - 들인 적이 없어 지울 사본도 없다
      await signOut(auth);
    }
    const cred = await signInWithCredential(auth, GoogleAuthProvider.credential(null, h.token));
    const fresh = isNewUser(cred.user);
    const gate = await waitGate(cred.user.uid);
    if (gate !== 'blocked') {
      keepGoogleToken(h.token);
      end();
      if (gate === 'ok') showToast(`${cred.user.email || who} 계정으로 SP5에 들어왔습니다.`, 3500);
      return;
    }
    // 승인 전 - 이번에 처음 만들어진 로그인 기록이면 지우고(지우지 못하면 로그아웃만), 아니면 로그아웃
    if (fresh) await cred.user.delete().catch(() => signOut(auth));
    else await signOut(auth);
    backToLite(`${who} 계정은 아직 SP5 승인 계정이 아니어서 SPL5 백업 계정만 바꿨습니다.`);
  } catch (e) {
    console.warn('[handoff] SPL5에서 고른 계정으로 SP5에 들어가지 못했습니다.', e);
    backToLite("SP5로 곧바로 들어가지 못해 SPL5 백업 계정만 바꿨습니다. SP5 계정이면 계정 칸 'SP5 로그인'을 눌러 주세요.");
  }
}
