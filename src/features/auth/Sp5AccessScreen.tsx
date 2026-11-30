// SP5 사용 권한 화면 (P65 - 11-30 사용자 'SP5는 관리자가 권한을 주거나 사용자가 신청해 승인받아야').
//   구글로 들어왔지만 권한을 확인하는 중이거나 권한이 없다(data/session pending·gate·access). 승인되면 data/session이 저절로 들인다.
//   상태: 신청 전 · 기다림 · 거절 · 빠짐. 신청 = 관리자에게 남길 한 줄(선택). SPL5 주소가 생기면(P66) 그리로 가는 줄.
import { useState } from 'react';
import { showErrorToast } from '../../app/toast';
import { requestSp5 } from '../../data/sp5Access';
import { useSession } from '../../data/session';
import { SP5_LIMITS, SPL5_URL, sp5When } from '../../domain/sp5Access';
import { BTN_MAIN, BTN_SUB } from '../../ui/buttons';
import { logout } from './login';

const STATUS_LINE = {
  requested: '신청했습니다. 관리자가 승인하면 이 화면이 저절로 열립니다.',
  denied: '관리자가 신청을 받지 않았습니다. 다시 신청할 수 있습니다.',
  revoked: 'SP5 사용 권한이 빠졌습니다. 다시 신청할 수 있습니다.',
} as const;

export default function Sp5AccessScreen() {
  const who = useSession((s) => s.pending);
  const gate = useSession((s) => s.gate);
  const access = useSession((s) => s.access);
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
        {status && (
          <p data-sp5-gate-status className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
            {STATUS_LINE[status]}
            {status === 'requested' && access?.at ? <span className="text-slate-500"> ({sp5When(access.at)})</span> : null}
          </p>
        )}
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
        {SPL5_URL && (
          <p data-sp5-gate-lite className="mt-5 text-sm text-slate-600">
            승인 없이 바로 쓰려면{' '}
            <a href={SPL5_URL} className="font-bold text-primary underline">
              SPL5 (School Planner Lite v5)
            </a>
            를 쓰세요 - 무료이고, 자료는 그 기기에만 둡니다.
          </p>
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
