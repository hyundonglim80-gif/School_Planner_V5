// SP5 사용 권한 화면 (P65 - 11-30 사용자 'SP5는 관리자가 권한을 주거나 사용자가 신청해 승인받아야').
//   구글로 들어왔지만 권한을 확인하는 중이거나 권한이 없다(data/session pending·gate·access). 승인되면 data/session이 저절로 들인다.
//   상태: 신청 전 · 기다림 · 거절 · 빠짐. 신청 = 관리자에게 남길 한 줄(선택).
//   거절·빠짐은 붉은 상자에 '⛔ … 거절되었습니다' 제목 (P90 - 쓰는 중에 승인이 거두어지면 이 화면으로 곧바로 바뀐다 - data/session, 앱을 닫아 두었으면 휴대폰 알림 - sw.js).
//   'SPL5로 쓰기'(P84) = 같은 사이트의 SPL5('/lite/') - 이 기기는 이제 맨 위 주소에서 SPL5를 연다(app/appRoute). 승인되면 SPL5의 'SP5 로그인'으로 다시 온다.
import { useState } from 'react';
import { showErrorToast } from '../../app/toast';
import { requestSp5 } from '../../data/sp5Access';
import { useSession } from '../../data/session';
import { openLite } from '../../app/appRoute';
import { useSpl5On } from '../../app/spl5Switch';
import { SP5_LIMITS, sp5When } from '../../domain/sp5Access';
import { BTN_MAIN, BTN_SUB } from '../../ui/buttons';
import { logout } from './login';

const STATUS_LINE = {
  requested: '신청했습니다. 관리자가 승인하면 이 화면이 저절로 열립니다.',
  denied: '관리자가 신청을 받지 않았습니다. 다시 신청할 수 있습니다.',
  revoked: '관리자가 승인을 거두어 SP5 서버를 쓸 수 없습니다. 자료는 지우지 않았고, 다시 신청할 수 있습니다.',
} as const;
/** 거절·빠짐은 눈에 띄게 - 제목 줄 (P90) */
const STATUS_HEAD: Partial<Record<keyof typeof STATUS_LINE, string>> = {
  denied: '⛔ SP5 사용 신청이 거절되었습니다',
  revoked: '⛔ SP5 사용 승인이 거절되었습니다',
};

export default function Sp5AccessScreen() {
  const who = useSession((s) => s.pending);
  const gate = useSession((s) => s.gate);
  const access = useSession((s) => s.access);
  const spl5 = useSpl5On();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  if (!who) return null;
  if (gate !== 'blocked') {
    return (
      <p data-session="checking" className="p-6 text-slate-500">
        SP5 사용 권한을 확인하는 중…
      </p>
    );
  }
  const status = access?.status === 'approved' ? undefined : access?.status;
  const canRequest = !status || status === 'denied' || status === 'revoked';

  const send = async () => {
    setBusy(true);
    try {
      await requestSp5(who, note);
      setNote('');
    } catch (e) {
      showErrorToast('신청하지 못했습니다. 네트워크를 확인하고 다시 눌러 주세요.', e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-session="blocked" data-sp5-gate={status ?? 'none'} className="flex min-h-screen flex-col items-center justify-center bg-bg-body p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-8 shadow-lg">
        <h1 className="text-center text-3xl font-bold text-primary">SP5</h1>
        <p className="mt-1 text-center text-sm text-slate-500">School Planner v5</p>
        <p className="mt-6 font-bold text-slate-800">SP5는 관리자가 승인한 계정만 씁니다.</p>
        <p data-sp5-gate-email className="mt-1 truncate text-sm text-slate-600">
          {who.email}
        </p>
        {status && STATUS_HEAD[status] ? (
          <div data-sp5-gate-status role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            <p data-sp5-gate-head className="font-bold">
              {STATUS_HEAD[status]}
              {access?.decidedAt ? <span className="font-normal"> ({sp5When(access.decidedAt)})</span> : null}
            </p>
            <p className="mt-0.5">{STATUS_LINE[status]}</p>
          </div>
        ) : status ? (
          <p data-sp5-gate-status className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
            {STATUS_LINE[status]}
            {status === 'requested' && access?.at ? <span className="text-slate-500"> ({sp5When(access.at)})</span> : null}
          </p>
        ) : null}
        {canRequest && (
          <form
            className="mt-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy) void send();
            }}
          >
            <textarea
              data-sp5-note
              value={note}
              maxLength={SP5_LIMITS.note}
              rows={2}
              onChange={(e) => setNote(e.target.value)}
              placeholder="관리자에게 남길 말 (학교·학년 등, 쓰지 않아도 됩니다)"
              aria-label="관리자에게 남길 말"
              className="w-full resize-none rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-primary focus:outline-none"
            />
            <button
              type="submit"
              data-sp5-request
              disabled={busy}
              className={`${BTN_MAIN} mt-2 w-full cursor-pointer rounded-lg px-4 py-2.5 font-bold disabled:cursor-not-allowed disabled:opacity-60`}
            >
              {busy ? '신청하는 중…' : 'SP5 사용 신청'}
            </button>
          </form>
        )}
        {/* SPL5가 꺼진 동안(P104 슈퍼 관리자가 켜고 끈다)은 없다 */}
        {spl5 && (
          <div data-sp5-gate-lite className="mt-5 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
            <p>승인을 기다리는 동안 SPL5를 쓸 수 있습니다 - 같은 화면이고, 자료는 이 기기에만 둡니다.</p>
            <button type="button" data-open-lite onClick={openLite} className={`${BTN_SUB} mt-2 w-full cursor-pointer rounded-lg px-4 py-2 text-sm font-bold`}>
              SPL5로 쓰기
            </button>
          </div>
        )}
        <button
          type="button"
          data-sp5-logout
          onClick={() => void logout()}
          className={`${BTN_SUB} mt-5 w-full cursor-pointer rounded-lg px-4 py-2 text-sm font-bold`}
        >
          다른 계정으로 로그인
        </button>
      </div>
    </div>
  );
}
