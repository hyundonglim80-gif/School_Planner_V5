// 🚪 탈퇴 (P88-2 - PLAN 5장 'P88 정한 것' ⓒ·ⓓ) - 셈만(순수 함수). 함수 v5DeleteAccount(index.js)가 쓴다. 시험 accountPlan.test.js.

/** 슈퍼 관리자 - 탈퇴를 막는다(관리자가 아무도 없게 되지 않게). src/domain/superAdmin.ts·firestore.rules isSuper()와 같게(src/domain/superAdmin.test가 지킨다) */
export const SUPER_ADMIN_EMAIL = 'admin.schoolplanner@gmail.com';

/** 탈퇴는 로그인한 지 이만큼 안에만 - 자리를 비운 사이 남이 누르지 못하게(로그인 표의 로그인 시각 auth_time) */
export const RECENT_LOGIN_MS = 5 * 60 * 1000;
/** 기기 시계가 조금 앞선 것은 받아 준다 */
const CLOCK_SKEW_MS = 60 * 1000;

/** 옛 저장소(Firebase Storage) 버킷 - V4가 첨부를 올렸다(docs/OPS.md) */
export const STORAGE_BUCKETS = ['schoolplannerv3.firebasestorage.app', 'schoolplannerv3.appspot.com'];

export function isSuperEmail(email) {
  return typeof email === 'string' && email.trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

/** 로그인 시각(초)이 너무 오래되었나 - 문제가 없으면 null */
export function recentLoginProblem(authTimeSec, nowMs) {
  if (typeof authTimeSec !== 'number' || !Number.isFinite(authTimeSec)) return 'no-auth-time';
  const at = authTimeSec * 1000;
  if (at > nowMs + CLOCK_SKEW_MS) return 'no-auth-time';
  return nowMs - at > RECENT_LOGIN_MS ? 'old' : null;
}

/**
 * 옛 저장소 주소 → { bucket, path } (우리 버킷이 아니면 null).
 * 꼴: https://firebasestorage.googleapis.com/v0/b/<버킷>/o/<경로(인코딩)>?alt=media&token=… · gs://<버킷>/<경로>
 */
export function storageObjectOf(url, buckets = STORAGE_BUCKETS) {
  if (typeof url !== 'string') return null;
  let bucket;
  let path;
  const http = /^https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/([^/]+)\/o\/([^?#]+)/.exec(url);
  const gs = /^gs:\/\/([^/]+)\/(.+)$/.exec(url);
  try {
    if (http) [bucket, path] = [http[1], decodeURIComponent(http[2])];
    else if (gs) [bucket, path] = [gs[1], gs[2]];
    else return null;
  } catch {
    return null;
  }
  if (!buckets.includes(bucket) || !path || path.includes('..')) return null;
  return { bucket, path };
}

/**
 * 자료(문서 값들) 안의 옛 저장소 파일 가운데 이 사람 것 - 경로 칸 하나가 uid인 것만(남이 올린 파일을 지우지 않게).
 * 겹치지 않게, 차례대로.
 */
export function ownStorageObjects(values, uid, buckets = STORAGE_BUCKETS) {
  const found = new Map();
  const seen = new Set();
  const walk = (v, depth) => {
    if (depth > 20 || v == null) return;
    if (typeof v === 'string') {
      const o = storageObjectOf(v, buckets);
      if (o && o.path.split('/').includes(uid)) found.set(`${o.bucket}/${o.path}`, o);
      return;
    }
    if (typeof v !== 'object' || seen.has(v)) return;
    seen.add(v);
    for (const x of Array.isArray(v) ? v : Object.values(v)) walk(x, depth + 1);
  };
  walk(values, 0);
  return [...found.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, o]) => o);
}

/**
 * 남는 대화 방(구성원인 그룹의 방 · 1:1 방)에서 내 흔적을 걷는 고치기 - 지울 칸 경로 목록과 적을 값.
 * 방 사람(고른 사람 방)·🔕·읽음·이름에서 내 칸을 빼고, 마지막 글이 내 글이면 미리 보기를 비운다(글은 따로 지운다).
 * 1:1 방의 members는 그대로 둔다 - 상대가 지난 글을 읽는 규칙이 그것을 본다(보내기는 함께 든 그룹이 없어 막힌다).
 * 바꿀 것이 없으면 null.
 */
export function roomCleanup(uid, room, { dm = false } = {}) {
  if (!room || typeof room !== 'object') return null;
  const drop = [];
  const set = {};
  const has = (field) => room[field] && typeof room[field] === 'object' && uid in room[field];
  if (!dm && room.kind === 'room' && has('members')) drop.push(`members.${uid}`);
  for (const field of ['muted', 'reads', 'names']) if (has(field)) drop.push(`${field}.${uid}`);
  if (room.lastFrom === uid && (room.lastText || room.lastFromName)) Object.assign(set, { lastText: '', lastFromName: '' });
  return drop.length || Object.keys(set).length ? { drop, set } : null;
}
