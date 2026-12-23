// 👥 관리자 탭 '사용자' (P111 - 12-22 사용자 '관리자 계정에서 사용자 계정을 살펴 볼 수 있을까? id, 최근 접속 등의 정보와 차단 버튼이 있으면 좋겠어').
//   셈만. 서버는 함수 v5AdminUsers(functions/userAdminPlan.js - 줄 모양·막는 것이 같다), 부르기는 data/adminUsers, 화면은 settings/UsersSection.
//   화면에 차단 단추를 보이냐 마느냐일 뿐 보안 경계가 아니다 - 막는 것은 함수다.
import { normalizeAdminEmail } from './admins';

/** 'super' 슈퍼 관리자 · 'admin' 더한 관리자 · '' 보통 */
export type UserRole = 'super' | 'admin' | '';

export interface AdminUserRow {
  uid: string;
  email: string;
  name: string;
  /** 가입 (밀리초, 0 = 모름) */
  created: number;
  /** 마지막 로그인 */
  lastSignIn: number;
  /** 최근 접속 - 앱이 로그인 표를 마지막으로 새로 받은 때(쓰는 동안 한 시간마다) */
  lastActive: number;
  /** 막힘(로그인 계정 꺼짐) */
  disabled: boolean;
  providers: string[];
  /** V5 개인 공간이 있다(같은 로그인 목록에 옛 V3·V4만 쓴 계정도 있다) */
  v5: boolean;
  role: UserRole;
  blockedBy?: string;
  blockedAt?: number;
}

export type UserFilter = 'all' | 'v5' | 'blocked';

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** 함수가 준 것 → 줄 (모양이 틀린 줄은 뺀다) */
export function readAdminUsers(data: unknown): AdminUserRow[] {
  const list = data && typeof data === 'object' ? (data as { users?: unknown }).users : undefined;
  if (!Array.isArray(list)) return [];
  const out: AdminUserRow[] = [];
  for (const v of list) {
    if (!v || typeof v !== 'object') continue;
    const d = v as Record<string, unknown>;
    const uid = str(d.uid);
    if (!uid) continue;
    const role = d.role === 'super' || d.role === 'admin' ? d.role : '';
    const row: AdminUserRow = {
      uid,
      email: str(d.email),
      name: str(d.name),
      created: num(d.created),
      lastSignIn: num(d.lastSignIn),
      lastActive: num(d.lastActive),
      disabled: d.disabled === true,
      providers: Array.isArray(d.providers) ? d.providers.filter((p): p is string => typeof p === 'string') : [],
      v5: d.v5 === true,
      role,
    };
    if (d.blockedBy !== undefined) row.blockedBy = str(d.blockedBy);
    if (d.blockedAt !== undefined) row.blockedAt = num(d.blockedAt);
    out.push(row);
  }
  return out;
}

/** 거르개 칩마다 수 */
export function countUsers(rows: readonly AdminUserRow[]): Record<UserFilter, number> {
  return { all: rows.length, v5: rows.filter((r) => r.v5).length, blocked: rows.filter((r) => r.disabled).length };
}

/** 거르기 - 칩 + 찾는 글(메일·이름·아이디 어디든, 대소문자 무시) */
export function filterUsers(rows: readonly AdminUserRow[], filter: UserFilter, query: string): AdminUserRow[] {
  const q = query.trim().toLowerCase();
  return rows.filter((r) => {
    if (filter === 'v5' && !r.v5) return false;
    if (filter === 'blocked' && !r.disabled) return false;
    if (!q) return true;
    return r.email.includes(q) || r.name.toLowerCase().includes(q) || r.uid.toLowerCase().includes(q);
  });
}

/** 이 줄에 차단 단추를 보이지 않는 까닭 (보이면 null) - 함수 blockProblem과 같게 */
export function blockLock(row: AdminUserRow, me: { uid: string; email: string | null | undefined; isSuper: boolean }): 'self' | 'super' | 'admin' | null {
  if (row.uid === me.uid) return 'self';
  if (row.role === 'super') return 'super';
  if (row.role === 'admin' && !me.isSuper) return 'admin';
  return null;
}

export const BLOCK_LOCK_TEXT = {
  self: '나',
  super: '슈퍼 관리자',
  admin: '관리자 - 슈퍼만 막습니다',
} as const;

const pad = (n: number) => String(n).padStart(2, '0');

/** 밀리초 → '2026-12-22 09:14' (0 = '-') */
export function fullWhen(ms: number): string {
  if (!ms) return '-';
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 최근 접속 짧게 - 방금 · n분 전 · n시간 전 · n일 전(일주일 안) · 올해 '12-01' · 그 전 '2025-11-02' (0 = '접속 기록 없음') */
export function agoText(ms: number, now: number): string {
  if (!ms) return '접속 기록 없음';
  const diff = Math.max(0, now - ms);
  const min = Math.floor(diff / 60_000);
  if (min < 1) return '방금';
  if (min < 60) return `${min}분 전`;
  const hour = Math.floor(min / 60);
  if (hour < 24) return `${hour}시간 전`;
  const day = Math.floor(hour / 24);
  if (day < 7) return `${day}일 전`;
  const d = new Date(ms);
  const md = `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return d.getFullYear() === new Date(now).getFullYear() ? md : `${d.getFullYear()}-${md}`;
}

const PROVIDER_TEXT: Record<string, string> = { 'google.com': '구글', password: '메일·비밀번호' };

/** 로그인 방법 글 */
export const providersText = (providers: readonly string[]): string =>
  providers.length ? providers.map((p) => PROVIDER_TEXT[p] ?? p).join(' · ') : '-';

/** 막은 사람이 나인가(메일 견주기) */
export const sameEmail = (a: string | null | undefined, b: string | null | undefined) => {
  const x = normalizeAdminEmail(a);
  return !!x && x === normalizeAdminEmail(b);
};
