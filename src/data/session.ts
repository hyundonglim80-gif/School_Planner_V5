// 로그인 상태. 구독은 앱 전체에 하나(main.tsx의 watchSession) - V4는 useAuth를 부르는 곳마다 구독했다.
import { create } from 'zustand';
import { onAuthStateChanged } from 'firebase/auth';
import type { User } from 'firebase/auth';
import { auth } from './firebase';
import { ensurePersonalSpace, personalSpaceId } from './space';
import { chooseSpace, useMySpaces, useSpaceChoice } from './spaceChoice';
import { rememberApp } from '../app/appRoute';
import { forgetSp5Asked, noteSp5Gate } from '../app/sp5Asked';
import { showErrorToast } from '../app/toast';
import type { Sp5Access } from '../domain/sp5Access';
import { checkSp5, watchMyAccess } from './sp5Access';
import { LITE, LITE_USER } from './lite';

export interface SessionUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
}

interface SessionState {
  /** 새로고침 직후 로그인 상태를 아직 모른다 */
  loading: boolean;
  /** SP5에 들어온 사람 - 이 값이 있어야 서버 구독(설정·사본·그룹·대화 …)이 돈다 */
  user: SessionUser | null;
  /**
   * 구글로 들어왔지만 SP5 사용 권한을 아직 모르거나 없다(P65) - 이 동안 user는 없다(막힌 계정은 서버를 하나도 부르지 않는다).
   * gate: 'checking' = 확인하는 중 · 'blocked' = 권한 없음(권한 화면). access = 막혔을 때 내 권한 문서(없으면 신청 전)
   */
  pending?: SessionUser | null;
  gate?: 'checking' | 'blocked' | null;
  access?: Sp5Access | null;
  /** SPL5 계정 칸에서 고른 구글 계정으로 들어가 보는 중(P87 - features/auth/liteHandoff) - 그동안 화면은 '확인하는 중' */
  handoff?: boolean;
}

export const useSession = create<SessionState>(() => ({ loading: true, user: null, pending: null, gate: null, access: null }));

const toSessionUser = (u: User): SessionUser => ({
  uid: u.uid,
  email: u.email ?? '',
  displayName: u.displayName ?? '',
  photoURL: u.photoURL ?? '',
});

/** 지금 공간 - 개인 공간 또는 이 기기에서 고른 공유 그룹(P8-4 `spaceChoice`). 로그인하지 않았으면 null */
export function currentSpaceId(): string | null {
  const uid = useSession.getState().user?.uid;
  return uid ? chooseSpace(uid, useSpaceChoice.getState(), useMySpaces.getState()) : null;
}

export function useCurrentSpaceId(): string | null {
  const uid = useSession((s) => s.user?.uid);
  const choice = useSpaceChoice();
  const mine = useMySpaces();
  return uid ? chooseSpace(uid, choice, mine) : null;
}

/** 공간 고르기(둘째 줄 공간 칩·메모·학급 화면 📂)를 보이나 - 든 그룹이 있을 때(또는 그룹을 보고 있을 때 - P17-1) */
export function useSpacePickerShown(): boolean {
  const uid = useSession((s) => s.user?.uid);
  const hasGroups = useMySpaces((s) => s.groups.length > 0);
  const current = useCurrentSpaceId();
  return !!uid && (hasGroups || !!current?.startsWith('g_'));
}

/** 개인 공간 (진도·학급처럼 개인 공간에만 있는 것 - 그룹 공간을 보고 있어도 여기) */
export function usePersonalSpaceId(): string | null {
  const uid = useSession((s) => s.user?.uid);
  return uid ? personalSpaceId(uid) : null;
}

// ── SP5 사용 권한 문지기 (P65 - PLAN 5장 'P65·P66 정한 것' ⑥) ─────────────
// 이 기기에서 들어온 적 있는 계정은 곧바로 들이고 뒤에서 다시 본다(첫 화면이 늦지 않게·끊겨도 쓰게). 빠졌으면 그때 권한 화면으로.
const GATE_KEY = (uid: string) => `sp5-access:${uid}`;
export function recallGate(uid: string): 'ok' | 'blocked' | null {
  try {
    const v = localStorage.getItem(GATE_KEY(uid));
    return v === 'ok' || v === 'blocked' ? v : null;
  } catch {
    return null;
  }
}
function rememberGate(uid: string, v: 'ok' | 'blocked') {
  try {
    localStorage.setItem(GATE_KEY(uid), v);
  } catch {
    /* 사생활 보호 창 - 다음에 다시 본다 */
  }
}

/** 들인다 - user를 두면 서버 구독이 돌기 시작한다. 개인 공간은 들인 뒤에 챙긴다(새 계정은 승인 뒤에야 만들 수 있다) */
function admit(su: SessionUser) {
  const was = useSession.getState().user;
  useSession.setState({ loading: false, user: su, pending: null, gate: null, access: null });
  rememberGate(su.uid, 'ok');
  // 같은 주소에서 고르기(P84): 이 기기는 이제 맨 위 주소에서 SP5를 연다(권한을 받아 들어왔다 - SPL5에서 'SP5 로그인'으로 왔어도)
  rememberApp('sp5');
  // 신청을 기다리던 기기면 SPL5 '승인됐는지 확인' 표시를 걷는다(P89-8)
  forgetSp5Asked();
  if (was?.uid === su.uid) return;
  ensurePersonalSpace(su.uid).catch((err: unknown) => {
    // 인터넷이 없으면 다음 로그인에 다시 한다. 그 밖(권한 거부 등)은 알린다.
    if ((err as { code?: string })?.code === 'unavailable') {
      console.warn('[space] 개인 공간 확인을 미룹니다(연결 없음).', err);
      return;
    }
    showErrorToast('개인 공간을 준비하지 못했습니다. 잠시 뒤 다시 들어와 주세요.', err);
  });
}

function block(su: SessionUser, access: Sp5Access | null) {
  useSession.setState({ loading: false, user: null, pending: su, gate: 'blocked', access });
  rememberGate(su.uid, 'blocked');
  // 신청을 기다리면 이 기기 SPL5 계정 칸에 '승인됐는지 확인'(P89-8 app/sp5Asked) - 거절·빠짐이면 걷는다
  noteSp5Gate(su.email, access?.status, access?.at);
}

/** 이 계정의 권한을 보고 들이거나 막는다. 막힌 동안은 내 문서를 듣다가 승인되면 들인다. 끊는 함수를 돌려준다 */
function startGate(su: SessionUser): () => void {
  let stopped = false;
  let stopWatch: (() => void) | null = null;
  const remembered = recallGate(su.uid);
  if (remembered === 'ok') admit(su);
  else useSession.setState({ loading: false, user: null, pending: su, gate: 'checking', access: null });
  checkSp5(su)
    .then((r) => {
      if (stopped) return;
      if (r.kind === 'ok') return admit(su);
      block(su, r.access);
      stopWatch = watchMyAccess(su.email, (access) => {
        if (stopped) return;
        if (access?.status === 'approved') {
          stopWatch?.();
          stopWatch = null;
          admit(su);
        } else if (!useSession.getState().user) {
          useSession.setState({ access });
          noteSp5Gate(su.email, access?.status, access?.at);
        }
      });
    })
    .catch((e: unknown) => {
      // 연결이 없거나 모르는 오류 - 이 기기 기억대로, 기억이 없으면 들인다(서버 자료는 규칙이 지킨다)
      if (stopped) return;
      console.warn('[sp5] 사용 권한을 확인하지 못했습니다 - 이 기기 기억대로 합니다.', e);
      if (remembered === 'blocked') block(su, null);
      else admit(su);
    });
  return () => {
    stopped = true;
    stopWatch?.();
  };
}

/** 로그인 상태를 store에 옮기고, SP5 권한을 보고 들인 뒤 개인 공간을 챙긴다. 끊는 함수를 돌려준다. */
export function watchSession(): () => void {
  // SPL5(라이트): 로그인 없이 '이 기기 사용자'로 곧바로 - 권한·개인 공간 문서가 없다(서버가 없다)
  if (LITE) {
    useSession.setState({ loading: false, user: LITE_USER, pending: null, gate: null, access: null });
    return () => {};
  }
  let lastUid: string | null = null;
  let stopGate: (() => void) | null = null;
  const stop = onAuthStateChanged(auth, (u) => {
    if (!u) {
      stopGate?.();
      stopGate = null;
      lastUid = null;
      useSession.setState({ loading: false, user: null, pending: null, gate: null, access: null });
      return;
    }
    const su = toSessionUser(u);
    if (u.uid === lastUid) {
      // 같은 계정 - 이름·사진만 바꾼다(들인 상태는 그대로)
      const st = useSession.getState();
      useSession.setState(st.user ? { user: su } : { pending: su });
      return;
    }
    lastUid = u.uid;
    stopGate?.();
    stopGate = startGate(su);
  });
  return () => {
    stopGate?.();
    stop();
  };
}
