// 관리자 탭 'SP5 사용 권한' (P65 - 11-30 사용자 'SP5는 관리자가 권한을 주거나 사용자가 신청해 승인받아야').
//   기다리는 신청(승인·거절) · 메일로 곧바로 주기 · 승인된 사람(빼기, 접힘 - 많아지면 탭이 길어진다) · 거절·뺀 사람(다시 승인, 접힘).
//   셈은 domain/sp5Access, 서버는 data/sp5Access, 막는 것은 규칙 hasSp5. 누르는 즉시 서버에 쓴다(저장 단추 없음).
import { useEffect, useMemo, useState } from 'react';
import { showErrorToast, showToast } from '../../app/toast';
import { useSession } from '../../data/session';
import { decideSp5, grantSp5, watchAllAccess } from '../../data/sp5Admin';
import { isSuperAdmin } from '../../domain/admins';
import { groupSp5Access, sp5Key, SP5_VIA_TEXT, sp5When, type Sp5Access } from '../../domain/sp5Access';
import { BTN_DANGER, BTN_MAIN, BTN_SUB } from '../../ui/buttons';
import { Glyph } from '../../ui/Icon';
import { SP5_APPROVAL } from '../../domain/appSwitches';
import { Section } from './parts';

const errText = (e: unknown) => String((e as { code?: string })?.code || (e as Error)?.message || e);
const ROW = 'flex items-center gap-2 bg-slate-50 rounded-lg px-3 py-2 border border-slate-100';
const SMALL = 'px-2.5 py-1 shrink-0 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40';
const HEAD = 'text-xs font-bold text-slate-600 mt-3 mb-1.5';

/** 승인 받기를 끈 동안(P102 domain/appSwitches SP5_APPROVAL)은 한 줄만 - 목록을 듣지 않는다(빼기를 눌러도 막히지 않고 그 사람 기기에 '거절' 알림만 가서) */
export default function Sp5AccessSection() {
  if (!SP5_APPROVAL)
    return (
      <Section id="sp5-access" title="🙋 SP5 사용 권한">
        <p data-sp5-open className="text-xs text-slate-600">
          지금은 승인 받기를 꺼 두어 <b>구글 계정이면 누구나</b> 곧바로 SP5를 씁니다(다시 켜면 전 목록이 그대로 돌아옵니다).
        </p>
      </Section>
    );
  return <Sp5AccessLists />;
}

function Sp5AccessLists() {
  const me = useSession((s) => s.user?.email) ?? '';
  const [list, setList] = useState<Sp5Access[] | null>(null);
  const [failed, setFailed] = useState('');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [showApproved, setShowApproved] = useState(false);
  const [showClosed, setShowClosed] = useState(false);

  useEffect(
    () =>
      watchAllAccess(
        (l) => {
          setList(l);
          setFailed('');
        },
        (e) => setFailed(errText(e)),
      ),
    [],
  );
  const { pending, approved, closed } = useMemo(() => groupSp5Access(list ?? []), [list]);

  const run = async (fn: () => Promise<unknown>, done: string, fail: string) => {
    setBusy(true);
    try {
      await fn();
      showToast(done);
    } catch (e) {
      showErrorToast(`${fail} (${errText(e)}).`, e);
    } finally {
      setBusy(false);
    }
  };
  const approve = (a: Sp5Access) =>
    run(() => decideSp5(a.email, 'approved', me), `${a.email}을(를) 승인했습니다 - 그 계정의 권한 화면이 저절로 열립니다.`, '승인하지 못했습니다');
  const deny = (a: Sp5Access) => {
    if (!window.confirm(`${a.email}의 신청을 거절할까요?\n그 계정은 다시 신청할 수 있습니다.`)) return;
    void run(() => decideSp5(a.email, 'denied', me), `${a.email}의 신청을 거절했습니다.`, '거절하지 못했습니다');
  };
  const revoke = (a: Sp5Access) => {
    if (!window.confirm(`${a.email}의 SP5 사용 권한을 뺄까요?\n그 계정은 서버 자료를 쓰지 못하고, 곧바로 권한 화면이 뜹니다(알림을 켠 기기에는 알림 · 자료는 지우지 않습니다).`)) return;
    void run(() => decideSp5(a.email, 'revoked', me), `${a.email}의 SP5 사용 권한을 뺐습니다.`, '빼지 못했습니다');
  };
  const grant = () => {
    const key = sp5Key(input);
    if (!key) return showToast('메일 모양이 아닙니다.');
    if (isSuperAdmin(key)) return showToast('슈퍼 관리자는 늘 SP5를 씁니다.');
    if (approved.some((a) => a.email === key)) return showToast('이미 승인된 계정입니다.');
    void run(
      async () => {
        await grantSp5(key, me);
        setInput('');
      },
      `${key}에게 SP5 사용 권한을 주었습니다 - 그 계정으로 들어오면 곧바로 씁니다.`,
      '권한을 주지 못했습니다',
    );
  };

  return (
    <Section
      id="sp5-access"
      title="🙋 SP5 사용 권한"
      desc="승인한 계정만 SP5 서버를 씁니다(빼도 자료는 그대로). 새 신청은 관리자 기기에, 뺀 것은 그 사람 기기에 알립니다(알림을 켠 기기)."
    >
      <div data-sp5-access-section>
        {list === null && !failed && <p className="text-xs text-slate-500">읽는 중…</p>}
        {failed && (
          <p data-sp5-access-failed className="text-xs text-red-500">
            목록을 읽지 못했습니다 ({failed}) - 서버 규칙을 아직 내보내지 않았으면 이렇게 보입니다.
          </p>
        )}
        {list !== null && (
          <>
            <p className={HEAD}>기다리는 신청 {pending.length}</p>
            {pending.length === 0 && <p className="text-xs text-slate-500">기다리는 신청이 없습니다.</p>}
            <div className="space-y-1.5">
              {pending.map((a) => (
                <div key={a.email} data-sp5-row={a.email} data-sp5-status="requested" className={`${ROW} flex-wrap`}>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-slate-700 truncate">
                      {a.email}
                      {a.name && <span className="font-normal text-slate-500"> · {a.name}</span>}
                    </p>
                    {a.note && <p className="text-xs text-slate-600 break-words whitespace-pre-wrap">{a.note}</p>}
                    {a.at ? <p className="text-2xs text-slate-500">{sp5When(a.at)} 신청</p> : null}
                  </div>
                  <button type="button" data-sp5-approve={a.email} disabled={busy} onClick={() => void approve(a)} className={`${SMALL} ${BTN_MAIN}`}>
                    승인
                  </button>
                  <button type="button" data-sp5-deny={a.email} disabled={busy} onClick={() => deny(a)} className={`${SMALL} ${BTN_DANGER}`}>
                    거절
                  </button>
                </div>
              ))}
            </div>

            <form
              noValidate
              className="flex gap-2 mt-3"
              onSubmit={(e) => {
                e.preventDefault();
                grant();
              }}
            >
              <input
                data-sp5-grant-email
                type="email"
                autoComplete="off"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="권한을 줄 구글 메일"
                aria-label="SP5 사용 권한을 줄 구글 메일"
                className="flex-1 min-w-0 px-3 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-primary"
              />
              <button type="submit" data-sp5-grant disabled={busy || !input.trim()} className={`${SMALL} ${BTN_SUB} py-1.5`}>
                + 권한 주기
              </button>
            </form>

            <button
              type="button"
              data-sp5-approved-toggle
              aria-expanded={showApproved}
              onClick={() => setShowApproved((v) => !v)}
              className={`${HEAD} flex items-center gap-1 cursor-pointer hover:text-slate-800`}
            >
              <Glyph e={showApproved ? '▼' : '▶'} /> 승인된 사람 {approved.length}
            </button>
            <div className="space-y-1.5">
              {showApproved && approved.map((a) => (
                <div key={a.email} data-sp5-row={a.email} data-sp5-status="approved" className={ROW}>
                  <span className="text-xs font-bold text-slate-700 flex-1 min-w-0 truncate">
                    {a.email}
                    {a.email === sp5Key(me) && <span className="text-slate-500 font-normal"> (나)</span>}
                  </span>
                  <span className="text-2xs text-slate-500 shrink-0">{SP5_VIA_TEXT[a.via]}</span>
                  <button type="button" data-sp5-revoke={a.email} disabled={busy} onClick={() => revoke(a)} className={`${SMALL} ${BTN_DANGER}`}>
                    빼기
                  </button>
                </div>
              ))}
            </div>

            {closed.length > 0 && (
              <>
                <button
                  type="button"
                  data-sp5-closed-toggle
                  aria-expanded={showClosed}
                  onClick={() => setShowClosed((v) => !v)}
                  className={`${HEAD} flex items-center gap-1 cursor-pointer hover:text-slate-800`}
                >
                  <Glyph e={showClosed ? '▼' : '▶'} /> 거절·뺀 사람 {closed.length}
                </button>
                {showClosed && (
                  <div className="space-y-1.5">
                    {closed.map((a) => (
                      <div key={a.email} data-sp5-row={a.email} data-sp5-status={a.status} className={ROW}>
                        <span className="text-xs font-bold text-slate-700 flex-1 min-w-0 truncate">{a.email}</span>
                        <span className="text-2xs text-slate-500 shrink-0">
                          {a.status === 'denied' ? '거절' : '뺌'} {sp5When(a.decidedAt)}
                        </span>
                        <button type="button" data-sp5-approve={a.email} disabled={busy} onClick={() => void approve(a)} className={`${SMALL} ${BTN_SUB}`}>
                          다시 승인
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </Section>
  );
}
