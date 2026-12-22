// 관리자 탭 '👥 사용자' (P111 - 12-22 사용자 '관리자 계정에서 사용자 계정을 살펴 볼 수 있을까? id, 최근 접속 등의 정보와 차단 버튼이 있으면 좋겠어').
//   로그인 계정 모두(최근 접속 차례) · 거르개 칩 모두 / V5 / 막힘 · 메일·이름·아이디로 찾기 · 줄 ▶ = 아이디·가입·마지막 로그인·로그인 방법 ·
//   줄마다 🚫 차단 / 차단 풀기(나·슈퍼·다른 관리자(슈퍼가 아니면)는 단추 없음 - 막는 것은 함수).
//   셈은 domain/adminUsers, 서버는 함수 v5AdminUsers(data/adminUsers). 구역을 열 때 한 번 읽는다(🔄 = 다시).
import { useEffect, useMemo, useState } from 'react';
import { showErrorToast, showToast } from '../../app/toast';
import { useIsSuperAdmin } from '../../data/admins';
import { loadAdminUsers, setUserBlocked } from '../../data/adminUsers';
import { useSession } from '../../data/session';
import {
  agoText,
  BLOCK_LOCK_TEXT,
  blockLock,
  countUsers,
  filterUsers,
  fullWhen,
  providersText,
  type AdminUserRow,
  type UserFilter,
} from '../../domain/adminUsers';
import { BTN_DANGER, BTN_SUB, PICK_ON } from '../../ui/buttons';
import { CHIP_BLUE, CHIP_GRAY, CHIP_INFO } from '../../ui/chips';
import { Glyph } from '../../ui/Icon';
import { Section } from './parts';

/** 처음 보이는 줄 수 - 더 보기로 늘린다 */
const PAGE = 30;
const SMALL = 'px-2.5 py-1 shrink-0 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40';
const CHIP_RED = 'bg-red-50 text-red-700';
const FILTERS: { key: UserFilter; label: string }[] = [
  { key: 'all', label: '모두' },
  { key: 'v5', label: 'V5' },
  { key: 'blocked', label: '막힘' },
];

const errText = (e: unknown) => String((e as Error)?.message || (e as { code?: string })?.code || e);

export default function UsersSection() {
  const me = useSession((s) => s.user);
  const isSuper = useIsSuperAdmin();
  const [rows, setRows] = useState<AdminUserRow[] | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [failed, setFailed] = useState('');
  const [loading, setLoading] = useState(true);
  /** 🔄 누를 때마다 하나 - 읽기를 다시 연다 */
  const [round, setRound] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [filter, setFilter] = useState<UserFilter>('all');
  const [query, setQuery] = useState('');
  const [openUid, setOpenUid] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [busyUid, setBusyUid] = useState('');

  useEffect(() => {
    let live = true;
    loadAdminUsers().then(
      (got) => {
        if (!live) return;
        setRows(got.users);
        setTruncated(got.truncated);
        setFailed('');
        setNow(Date.now());
        setLoading(false);
      },
      (e: unknown) => {
        if (!live) return;
        setFailed(errText(e));
        setLoading(false);
      },
    );
    return () => {
      live = false;
    };
  }, [round]);
  const reload = () => {
    setLoading(true);
    setRound((n) => n + 1);
  };

  const counts = useMemo(() => countUsers(rows ?? []), [rows]);
  const shown = useMemo(() => filterUsers(rows ?? [], filter, query), [rows, filter, query]);
  // 거르개·찾기를 바꾸면 처음 줄 수로
  const pickFilter = (next: UserFilter) => {
    setFilter(next);
    setLimit(PAGE);
  };
  const changeQuery = (next: string) => {
    setQuery(next);
    setLimit(PAGE);
  };

  const block = async (row: AdminUserRow, next: boolean) => {
    const who = row.email || row.uid;
    const ask = next
      ? `${who}을(를) 차단할까요?\n그 계정은 다시 로그인하지 못하고, 열려 있던 기기도 한 시간 안에 끊깁니다.\n서버 자료는 지우지 않습니다(풀면 그대로 씁니다).`
      : `${who}의 차단을 풀까요?\n그 계정으로 다시 로그인할 수 있습니다.`;
    if (!window.confirm(ask)) return;
    setBusyUid(row.uid);
    try {
      await setUserBlocked(row.uid, next);
      setRows((cur) =>
        (cur ?? []).map((r) =>
          r.uid !== row.uid ? r : next ? { ...r, disabled: true, blockedBy: me?.email?.toLowerCase() ?? '', blockedAt: Date.now() } : { ...r, disabled: false, blockedBy: undefined, blockedAt: undefined },
        ),
      );
      showToast(next ? `🚫 ${who}을(를) 차단했습니다.` : `${who}의 차단을 풀었습니다.`, 3500);
    } catch (e) {
      showErrorToast(`${next ? '차단하지' : '차단을 풀지'} 못했습니다 (${errText(e)}).`, e);
    } finally {
      setBusyUid('');
    }
  };

  return (
    <Section id="users" title="👥 사용자" desc="로그인 계정 모두(옛 V4만 쓴 계정도) · 최근 접속 = 앱을 마지막으로 쓴 때(한 시간 단위) · 차단해도 서버 자료는 그대로">
      <div data-users-section data-users-loaded={rows ? 'true' : 'false'}>
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              data-user-filter={f.key}
              aria-pressed={filter === f.key}
              onClick={() => pickFilter(f.key)}
              className={`${SMALL} ${filter === f.key ? PICK_ON : BTN_SUB}`}
            >
              {f.label} {rows ? counts[f.key] : ''}
            </button>
          ))}
          <input
            data-user-search
            type="search"
            autoComplete="off"
            value={query}
            onChange={(e) => changeQuery(e.target.value)}
            placeholder="메일·이름·아이디로 찾기"
            aria-label="메일·이름·아이디로 찾기"
            className="flex-1 min-w-[10rem] px-3 py-1 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-primary pointer-coarse:min-h-[24px]"
          />
          <button
            type="button"
            data-user-reload
            disabled={loading}
            onClick={reload}
            title="다시 불러오기"
            aria-label="다시 불러오기"
            className={`${SMALL} ${BTN_SUB} tap-area`}
          >
            <Glyph e="🔄" />
          </button>
        </div>

        {rows === null && !failed && <p className="text-xs text-slate-500 mt-2">읽는 중…</p>}
        {failed && (
          <p data-users-failed className="text-xs text-red-600 mt-2">
            목록을 읽지 못했습니다 ({failed})
          </p>
        )}
        {rows !== null && shown.length === 0 && <p className="text-xs text-slate-500 mt-2">{query.trim() ? '찾는 계정이 없습니다.' : '계정이 없습니다.'}</p>}
        {truncated && <p className="text-xs text-slate-500 mt-2">계정이 많아 최근 접속한 앞의 일부만 보입니다.</p>}

        <div className="space-y-1.5 mt-2">
          {shown.slice(0, limit).map((row) => {
            const lock = me ? blockLock(row, { uid: me.uid, email: me.email, isSuper }) : 'self';
            const open = openUid === row.uid;
            return (
              <div key={row.uid} data-user-row={row.uid} data-user-blocked={row.disabled ? 'true' : 'false'} className="bg-slate-50 rounded-lg px-3 py-2 border border-slate-100">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-user-open={row.uid}
                    aria-expanded={open}
                    onClick={() => setOpenUid(open ? '' : row.uid)}
                    className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
                  >
                    <Glyph e={open ? '▼' : '▶'} />
                    <span className="min-w-0">
                      <span className="flex items-center gap-1 min-w-0">
                        <span className="text-xs font-bold text-slate-700 truncate">{row.email || row.uid}</span>
                        {row.role === 'super' && <span className={`${CHIP_INFO} ${CHIP_BLUE} shrink-0`}>슈퍼</span>}
                        {row.role === 'admin' && <span className={`${CHIP_INFO} ${CHIP_BLUE} shrink-0`}>관리자</span>}
                        {row.disabled && <span data-user-blocked-chip className={`${CHIP_INFO} ${CHIP_RED} shrink-0`}>막힘</span>}
                        {!row.v5 && <span className={`${CHIP_INFO} ${CHIP_GRAY} shrink-0`} title="V5 자료가 없는 계정(옛 V3·V4만 썼거나 아직 들어오지 않음)">V5 없음</span>}
                      </span>
                      <span className="block text-2xs text-slate-500 truncate">
                        {row.name && `${row.name} · `}
                        <span data-user-ago>최근 접속 {agoText(row.lastActive, now)}</span>
                      </span>
                    </span>
                  </button>
                  {lock ? (
                    <span className="text-2xs text-slate-500 shrink-0">{lock === 'self' ? '(나)' : ''}</span>
                  ) : row.disabled ? (
                    <button type="button" data-user-unblock={row.uid} disabled={!!busyUid} onClick={() => void block(row, false)} className={`${SMALL} ${BTN_SUB}`}>
                      차단 풀기
                    </button>
                  ) : (
                    <button type="button" data-user-block={row.uid} disabled={!!busyUid} onClick={() => void block(row, true)} className={`${SMALL} ${BTN_DANGER}`}>
                      <Glyph e="🚫" /> 차단
                    </button>
                  )}
                </div>
                {open && (
                  <dl data-user-detail={row.uid} className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 mt-1.5 pl-5 text-2xs text-slate-600">
                    <dt className="text-slate-500">아이디</dt>
                    <dd className="break-all select-all">{row.uid}</dd>
                    <dt className="text-slate-500">메일</dt>
                    <dd className="break-all">{row.email || '-'}</dd>
                    <dt className="text-slate-500">가입</dt>
                    <dd>{fullWhen(row.created)}</dd>
                    <dt className="text-slate-500">마지막 로그인</dt>
                    <dd>{fullWhen(row.lastSignIn)}</dd>
                    <dt className="text-slate-500">최근 접속</dt>
                    <dd>{fullWhen(row.lastActive)}</dd>
                    <dt className="text-slate-500">로그인 방법</dt>
                    <dd>{providersText(row.providers)}</dd>
                    <dt className="text-slate-500">V5 자료</dt>
                    <dd>{row.v5 ? '있음' : '없음'}</dd>
                    {lock && lock !== 'self' && (
                      <>
                        <dt className="text-slate-500">차단</dt>
                        <dd>못 함 ({BLOCK_LOCK_TEXT[lock]})</dd>
                      </>
                    )}
                    {row.disabled && (
                      <>
                        <dt className="text-slate-500">막음</dt>
                        <dd data-user-blocked-by>{row.blockedAt ? `${fullWhen(row.blockedAt)} · ${row.blockedBy || '-'}` : '관리자 탭 밖에서 막음'}</dd>
                      </>
                    )}
                  </dl>
                )}
              </div>
            );
          })}
        </div>
        {shown.length > limit && (
          <button type="button" data-users-more onClick={() => setLimit((n) => n + PAGE)} className={`${SMALL} ${BTN_SUB} mt-2`}>
            더 보기 (남은 {shown.length - limit})
          </button>
        )}
      </div>
    </Section>
  );
}
