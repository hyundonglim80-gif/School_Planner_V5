// SPL5(라이트) 빌드에서 'firebase/firestore' 대신 실리는 것 (vite.config.ts alias - `--mode lite`, PLAN 5장 'P65·P66 정한 것' ②).
//
// 라이트는 서버에 한 번도 닿지 않는다 - 자료는 이 기기 사본(data/mirror)에만 있고 쓰기는 data/liteStore가 받는다.
// 그래서 Firestore SDK를 싣지 않고 이것을 싣는다:
//   - Timestamp: 진짜와 같은 모양의 시각 (기기 사본·고르기·셈·되돌리기가 쓴다)
//   - 자리·물음 만들기(doc·collection·query·where …): 빈 모양만 돌려준다 - 만들기만 해서는 아무 일도 없다
//   - 읽기·쓰기·구독(getDoc·setDoc·onSnapshot·writeBatch().commit …): 곧바로 던진다.
//     라이트 길(LITE 갈래)을 거치지 않고 서버를 부르는 곳이 남아 있으면 점검(tools/inspect-lite.mjs)이 콘솔 오류로 잡는다.
// 타입은 진짜 SDK 것을 그대로 쓴다(tsc는 alias를 보지 않는다) - 여기는 실행할 때의 값만.

const NO_SERVER = 'SPL5(라이트)는 서버를 쓰지 않습니다';

/** 라이트에서 서버를 부르려 했다 - 부른 이름을 함께 */
export class LiteNoServerError extends Error {
  readonly code = 'unavailable';
  constructor(what: string) {
    super(`${NO_SERVER}: ${what}`);
    this.name = 'LiteNoServerError';
  }
}

function noServer(what: string): never {
  const e = new LiteNoServerError(what);
  console.error('[lite]', e.message);
  throw e;
}

function rejectNoServer(what: string): Promise<never> {
  const e = new LiteNoServerError(what);
  console.error('[lite]', e.message);
  return Promise.reject(e);
}

const MS_PER_SECOND = 1000;
const NS_PER_MS = 1_000_000;

/** Firestore Timestamp와 같은 모양 (seconds·nanoseconds·toMillis·toDate·isEqual·valueOf) */
export class Timestamp {
  readonly seconds: number;
  readonly nanoseconds: number;

  constructor(seconds: number, nanoseconds: number) {
    this.seconds = seconds;
    this.nanoseconds = nanoseconds;
  }

  static now(): Timestamp {
    return Timestamp.fromMillis(Date.now());
  }

  static fromDate(date: Date): Timestamp {
    return Timestamp.fromMillis(date.getTime());
  }

  static fromMillis(ms: number): Timestamp {
    const seconds = Math.floor(ms / MS_PER_SECOND);
    return new Timestamp(seconds, Math.floor((ms - seconds * MS_PER_SECOND) * NS_PER_MS));
  }

  toMillis(): number {
    return this.seconds * MS_PER_SECOND + this.nanoseconds / NS_PER_MS;
  }

  toDate(): Date {
    return new Date(this.toMillis());
  }

  isEqual(other: Timestamp): boolean {
    return other instanceof Timestamp && other.seconds === this.seconds && other.nanoseconds === this.nanoseconds;
  }

  /** 견주기(<·>)가 되게 - 진짜와 같이 자리 맞춘 글자 */
  valueOf(): string {
    const s = this.seconds - -62135596800;
    return `${String(s).padStart(12, '0')}.${String(this.nanoseconds).padStart(9, '0')}`;
  }

  toJSON(): { seconds: number; nanoseconds: number } {
    return { seconds: this.seconds, nanoseconds: this.nanoseconds };
  }

  toString(): string {
    return `Timestamp(seconds=${this.seconds}, nanoseconds=${this.nanoseconds})`;
  }
}

// ── 빈 모양 (만들기만 - 서버에 닿지 않는다) ──
type Ref = { readonly lite: true; readonly path: string };
const refOf = (parts: unknown[]): Ref => ({
  lite: true,
  path: parts
    .map((p) => (typeof p === 'string' ? p : (p as Partial<Ref> | null)?.path))
    .filter((p): p is string => typeof p === 'string' && p !== '')
    .join('/'),
});

export const initializeFirestore = (): Ref => refOf([]);
export const getFirestore = (): Ref => refOf([]);
export const memoryLocalCache = (): Record<string, never> => ({});
export const connectFirestoreEmulator = (): void => {};
export const doc = (...parts: unknown[]): Ref => refOf(parts);
export const collection = (...parts: unknown[]): Ref => refOf(parts);
export const query = (ref: Ref): Ref => ref;
export const where = (): Record<string, never> => ({});
export const orderBy = (): Record<string, never> => ({});
export const limit = (): Record<string, never> => ({});
export const startAt = (): Record<string, never> => ({});
export const startAfter = (): Record<string, never> => ({});

// 자리 표시 값 - 라이트 쓰기는 data/repo가 SERVER_TIME·DELETE_FIELD로 받으므로 여기 값이 서버로 가지 않는다
export const serverTimestamp = (): Record<string, string> => ({ lite: 'serverTimestamp' });
export const deleteField = (): Record<string, string> => ({ lite: 'deleteField' });
export const arrayUnion = (...items: unknown[]): Record<string, unknown> => ({ lite: 'arrayUnion', items });

// ── 서버를 부르는 것 = 던진다 ──
const pathOf = (ref: unknown) => (ref as Partial<Ref> | null)?.path ?? '';
export const getDoc = (ref: unknown): Promise<never> => rejectNoServer(`getDoc ${pathOf(ref)}`);
export const getDocFromServer = (ref: unknown): Promise<never> => rejectNoServer(`getDocFromServer ${pathOf(ref)}`);
export const getDocs = (ref: unknown): Promise<never> => rejectNoServer(`getDocs ${pathOf(ref)}`);
export const getDocsFromServer = (ref: unknown): Promise<never> => rejectNoServer(`getDocsFromServer ${pathOf(ref)}`);
export const getCountFromServer = (ref: unknown): Promise<never> => rejectNoServer(`getCountFromServer ${pathOf(ref)}`);
export const setDoc = (ref: unknown): Promise<never> => rejectNoServer(`setDoc ${pathOf(ref)}`);
export const updateDoc = (ref: unknown): Promise<never> => rejectNoServer(`updateDoc ${pathOf(ref)}`);
export const deleteDoc = (ref: unknown): Promise<never> => rejectNoServer(`deleteDoc ${pathOf(ref)}`);
export const addDoc = (ref: unknown): Promise<never> => rejectNoServer(`addDoc ${pathOf(ref)}`);
export const runTransaction = (): Promise<never> => rejectNoServer('runTransaction');
export const terminate = (): Promise<void> => Promise.resolve();
export const writeBatch = () => noServer('writeBatch');
export const onSnapshot = (ref: unknown) => noServer(`onSnapshot ${pathOf(ref)}`);
