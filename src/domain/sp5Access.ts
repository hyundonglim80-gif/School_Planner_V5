// SP5 사용 권한 (P65 - 11-30 사용자 'SP5는 관리자가 권한을 주거나 사용자가 신청해 승인받아야' · PLAN 5장 'P65·P66 정한 것').
//   서버 문서 sp5Access/{소문자 메일} - 모양·길이는 firestore.rules(sp5RequestOk·sp5ExistingOk·sp5GrantOk·sp5DecideOk)와 같게.
//   화면에 보이냐 마느냐일 뿐 보안 경계가 아니다 - 막는 것은 규칙 hasSp5()다.
import { normalizeAdminEmail } from './admins';

export type Sp5Status = 'requested' | 'approved' | 'denied' | 'revoked';
/** 어떻게 생긴 문서인가: 사용자 신청 · 관리자가 메일로 줌 · P65 전 기존 사용자가 스스로 올림 */
export type Sp5Via = 'request' | 'admin' | 'existing';

export interface Sp5Access {
  email: string;
  status: Sp5Status;
  via: Sp5Via;
  uid?: string;
  /** 신청한 사람의 구글 이름 */
  name?: string;
  /** 관리자에게 남긴 말 */
  note?: string;
  /** 신청·올린 때 (밀리초) */
  at?: number;
  decidedBy?: string;
  /** 관리자가 정한 때 (밀리초) */
  decidedAt?: number;
}

/** SP5 주소 - SPL5(라이트) 앱 탭 'SP5 사용 신청'이 연다(P66-3 - 거기서 구글 로그인 → 이 권한 화면) */
export const SP5_URL = 'https://schoolplanner-v5.web.app/';

/** SPL5(School Planner Lite v5 - 비용 0원 라이트) 주소 = 이 저장소의 깃허브 페이지(P66-4 - .github/workflows/lite-pages.yml이 내보낸다).
 *  경로는 vite.config LITE_BASE와 같다 · 라이트 자료는 이 주소(출처)의 브라우저 저장소에만 있어 주소를 바꾸면 쓰던 자료가 따라오지 않는다 - 바꾸지 않는다 */
export const SPL5_URL = 'https://hyundonglim80-gif.github.io/School_Planner_V5/';

/** 규칙과 같은 길이 */
export const SP5_LIMITS = { name: 100, note: 300 } as const;

const STATUSES: readonly Sp5Status[] = ['requested', 'approved', 'denied', 'revoked'];
const VIAS: readonly Sp5Via[] = ['request', 'admin', 'existing'];

/** 문서 id = 소문자 메일 (메일 모양이 아니면 null) */
export const sp5Key = (email: unknown): string | null => normalizeAdminEmail(email);

const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/** 서버 문서(시각은 밀리초로 바꾼 것) → 권한. 모양이 틀리면 null */
export function readSp5Access(id: string, data: unknown): Sp5Access | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  const status = d.status as Sp5Status;
  const via = d.via as Sp5Via;
  if (!STATUSES.includes(status) || !VIAS.includes(via)) return null;
  return {
    email: str(d.email) ?? id,
    status,
    via,
    uid: str(d.uid),
    name: str(d.name),
    note: str(d.note),
    at: num(d.at),
    decidedBy: str(d.decidedBy),
    decidedAt: num(d.decidedAt),
  };
}

/** 관리자에게 남길 말 - 앞뒤 띄어쓰기를 걷고 규칙 길이까지 */
export const trimSp5Note = (v: string): string => v.trim().slice(0, SP5_LIMITS.note);
export const trimSp5Name = (v: string): string => v.trim().slice(0, SP5_LIMITS.name);

export const SP5_VIA_TEXT: Record<Sp5Via, string> = {
  request: '신청',
  admin: '관리자가 줌',
  existing: '기존 사용자',
};

/** 관리자 목록 나누기: 기다리는 신청(오래된 것부터) · 승인된 사람(메일 차례) · 거절·뺀 사람(최근 것부터) */
export function groupSp5Access(list: readonly Sp5Access[]): { pending: Sp5Access[]; approved: Sp5Access[]; closed: Sp5Access[] } {
  const pending = list.filter((a) => a.status === 'requested').sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
  const approved = list.filter((a) => a.status === 'approved').sort((a, b) => a.email.localeCompare(b.email));
  const closed = list
    .filter((a) => a.status === 'denied' || a.status === 'revoked')
    .sort((a, b) => (b.decidedAt ?? 0) - (a.decidedAt ?? 0));
  return { pending, approved, closed };
}

/** 밀리초 → '11-30 14:05' (관리자 목록·권한 화면) */
export function sp5When(ms: number | undefined): string {
  if (!ms) return '';
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
