// SPL5(라이트) 빌드에서 'firebase/auth' 대신 실리는 것 (vite.config.ts alias - `--mode lite`, PLAN 5장 'P65·P66 정한 것' ②).
//
// 라이트는 로그인하지 않는다 - '이 기기 사용자'로 곧바로 들어간다(data/session LITE 갈래). SP5 서버의 로그인(Firebase Auth)은
// 사용자가 아주 많으면 요금이 붙을 수 있어 쓰지 않는다. 드라이브 백업의 구글 로그인은 구글 자체 창으로 따로(P66-3).
// 그래서 Auth SDK를 싣지 않는다: 만들기(getAuth·GoogleAuthProvider)는 빈 모양, 로그인·구독은 던진다.
// 타입은 진짜 SDK 것(tsc는 alias를 보지 않는다).
import { LiteNoServerError } from './firestore';

function rejectNoServer(what: string): Promise<never> {
  const e = new LiteNoServerError(what);
  console.error('[lite]', e.message);
  return Promise.reject(e);
}

/** 빈 Auth - 들어온 사람이 없다 */
export const getAuth = () => ({ lite: true, currentUser: null });
export const connectAuthEmulator = (): void => {};

export class GoogleAuthProvider {
  readonly scopes: string[] = [];
  addScope(scope: string): this {
    this.scopes.push(scope);
    return this;
  }
  setCustomParameters(): this {
    return this;
  }
  static credentialFromResult(): null {
    return null;
  }
  static credential(): null {
    return null;
  }
}

export const onAuthStateChanged = (): (() => void) => {
  console.error('[lite]', new LiteNoServerError('onAuthStateChanged').message);
  return () => {};
};
export const getRedirectResult = (): Promise<null> => Promise.resolve(null);
export const signInWithPopup = () => rejectNoServer('signInWithPopup');
export const signInWithRedirect = () => rejectNoServer('signInWithRedirect');
export const reauthenticateWithPopup = () => rejectNoServer('reauthenticateWithPopup');
export const signInWithEmailAndPassword = () => rejectNoServer('signInWithEmailAndPassword');
export const signOut = (): Promise<void> => Promise.resolve();
// SPL5가 넘긴 계정으로 SP5에 들어가기(features/auth/liteHandoff - P87)는 SP5 앱 파일에서만 돈다
export const signInWithCredential = () => rejectNoServer('signInWithCredential');
export const getAdditionalUserInfo = (): null => null;
// 🚪 탈퇴 다시 로그인(data/deleteAccount - P88-2)은 SP5 앱 파일에서만 돈다
export const reauthenticateWithCredential = () => rejectNoServer('reauthenticateWithCredential');
export class EmailAuthProvider {
  static credential(): null {
    return null;
  }
}
