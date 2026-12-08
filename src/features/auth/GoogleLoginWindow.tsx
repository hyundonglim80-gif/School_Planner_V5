// '구글 로그인이 필요합니다' 창 (V4 components/GoogleLoginPrompt.tsx). 구글 토큰이 만료됐는데 브라우저가 로그인 창을 막을 때
// (파일 고르기 창에서 파일을 고른 뒤 등) data/google/token이 이 창을 연다. 여기 단추를 누르는 것이 '방금 누른 것'이라
// 로그인 창이 막히지 않는다. 상태는 data/google/prompt. 묻는 동안만 그린다 - 받기도 그때(P49-3, 문은 GoogleLoginPrompt - Shell·새 창에 하나).
import { useEffect, useState } from 'react';
import { LITE } from '../../data/lite';
import { finishGoogleLogin, useGoogleLoginPrompt } from '../../data/google/prompt';
import { renewGoogleToken } from '../../data/google/token';
import ModalShell from '../../ui/ModalShell';
import { BTN_MAIN } from '../../ui/buttons';

export default function GoogleLoginWindow() {
  const open = useGoogleLoginPrompt((s) => s.open);
  const reason = useGoogleLoginPrompt((s) => s.reason);
  const need = useGoogleLoginPrompt((s) => s.need);
  // SPL5(라이트 - P66-3): 구글 로그인 도구를 미리 받아 둔다 - 단추를 누르면 곧바로 창이 열리게
  useEffect(() => {
    if (LITE && open) void import('../../data/google/gis').then((g) => g.loadGis()).catch(() => {});
  }, [open]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  /** 창을 닫으며 답한다. 다음에 열 때 지난 안내가 남지 않게 지운다. */
  const finish = (token: string | null) => {
    setBusy(false);
    setError('');
    finishGoogleLogin(token);
  };

  const login = () => {
    setBusy(true);
    setError('');
    // ⚠️ 누른 자리에서 곧바로 부른다. 앞에 await를 두면 브라우저가 로그인 창을 다시 막는다.
    renewGoogleToken(need)
      .then((token) => {
        if (token) finish(token);
        else setError('구글 권한을 받지 못했습니다. 다시 눌러 주세요.');
      })
      .catch((e: unknown) => setError((e as Error)?.message || '구글 로그인을 하지 못했습니다.'))
      .finally(() => setBusy(false));
  };

  const close = () => finish(null);

  return (
    <ModalShell
      isOpen={open}
      onClose={close}
      onBackdropClose={close}
      width="sm"
      title="구글 로그인이 필요합니다"
      footer={
        <>
          <button
            type="button"
            data-google-login-close
            onClick={close}
            className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
          >
            닫기
          </button>
          <button
            type="button"
            data-google-login
            onClick={login}
            disabled={busy}
            className={`px-4 py-2 ${BTN_MAIN} disabled:opacity-60 rounded-xl text-xs font-bold transition-colors cursor-pointer`}
          >
            {busy ? '로그인 창을 여는 중…' : '구글 로그인'}
          </button>
        </>
      }
    >
      <div className="space-y-2 text-sm text-slate-700" data-google-login-prompt>
        {reason ? (
          <p data-google-login-reason>{reason}</p>
        ) : (
          <p>
            {LITE ? '파일 첨부·학생 사진·백업처럼 ' : '구글 로그인이 만료되었습니다. 파일 첨부·학생 사진·백업처럼 '}
            <b>구글 드라이브</b>를 쓰는 일을 하려면 {LITE ? '구글 로그인이 필요합니다.' : '다시 로그인해야 합니다.'}
          </p>
        )}
        <p className="text-xs text-slate-500">
          {LITE ? (
            <>
              권한을 물으면 허용하세요 - 드라이브는 <b>이 앱이 올린 파일만</b> 봅니다.
            </>
          ) : (
            <>
              <b>지금 쓰는 계정</b>을 고르고, 권한을 물으면 모두 허용하세요.
            </>
          )}
        </p>
        {error && (
          <p className="text-xs font-bold text-red-600" role="alert" data-google-login-error>
            {error}
          </p>
        )}
      </div>
    </ModalShell>
  );
}
