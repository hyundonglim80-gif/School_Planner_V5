import { useEffect, useState } from 'react';
import { useGoogleLogin } from './login';
import InstallBanner from '../../app/InstallBanner';
import { openLite } from '../../app/appRoute';
import { hasLiteMirror } from '../../data/liteMirror';
import { useSpl5On } from '../../app/spl5Switch';
import { SP5_APPROVAL } from '../../domain/appSwitches';

export default function LoginScreen() {
  const { loginWithGoogle, signingIn } = useGoogleLogin();
  // SPL5 켜짐(P105 슈퍼 관리자가 환경설정에서 켜고 끈다 - 서버 값을 읽으면 따라 바뀐다)
  const spl5 = useSpl5On();
  // SPL5가 꺼진 동안(P102) - 이 기기에 SPL5로 쓰던 자료가 있으면 그대로 있다고 알린다(들어오면 '이 기기의 SPL5 자료' 창이 옮길지 묻는다 - P89-2)
  const [liteData, setLiteData] = useState(false);
  useEffect(() => {
    if (spl5) return;
    let live = true;
    void hasLiteMirror().then((has) => live && setLiteData(has));
    return () => {
      live = false;
    };
  }, [spl5]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-bg-body p-4">
      <div className="rounded-xl bg-white p-12 text-center shadow-lg">
        <h1 className="mb-3 overflow-hidden whitespace-nowrap text-3xl font-bold text-primary md:text-4xl">SP5</h1>
        <p className="mb-10 text-lg text-slate-500">
          자료를 안전하게 저장하고 여러 기기에서 함께 쓰려면
          <br />
          구글 계정으로 시작해주세요.
        </p>
        {/* 누른 뒤 아무 반응이 없으면 한 번 더 누르게 된다. 진행 중임을 보여 주고 다시 못 누르게 막는다(V4). */}
        <button
          type="button"
          data-login-google
          onClick={loginWithGoogle}
          disabled={signingIn}
          className="mx-auto flex cursor-pointer items-center gap-3 rounded-lg border-none bg-[#4285F4] px-6 py-3 text-lg font-bold text-white shadow-xs transition-all hover:bg-cobalt-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {signingIn ? '로그인 창을 여는 중...' : 'Google 계정으로 로그인'}
        </button>
        {signingIn && (
          <p className="mt-4 text-sm text-slate-500">구글 로그인 창이 열립니다. 창이 안 보이면 팝업 차단을 확인해 주세요.</p>
        )}
        {/* 같은 주소에서 고르기(P84) - SP5는 관리자가 승인한 계정만. 로그인 없이 쓰려면 같은 사이트의 SPL5('/lite/') · 승인은 판 스위치(P102 domain/appSwitches), SPL5는 슈퍼 관리자의 켜기·끄기(P105)를 따른다 */}
        {(SP5_APPROVAL || spl5) && (
          <p data-login-lite className="mt-8 text-sm text-slate-500">
            {SP5_APPROVAL && 'SP5는 관리자가 승인한 계정으로 씁니다. '}
            {spl5 && (
              <button type="button" data-open-lite onClick={openLite} className="cursor-pointer font-bold text-primary underline">
                로그인 없이 SPL5로 쓰기
              </button>
            )}
          </p>
        )}
        {liteData && !spl5 && (
          <p data-login-lite-data className="mt-8 text-sm text-slate-500">
            이 기기에 SPL5(라이트)로 쓰던 자료가 그대로 있습니다.
            <br />
            로그인하면 SP5로 옮길지 묻습니다.
          </p>
        )}
      </div>
      {/* 📱 앱으로 설치 · 카카오톡 같은 앱 안 브라우저면 크롬으로 열기 (P64 - 앱 안 브라우저는 구글 로그인을 막는다) */}
      <InstallBanner place="login" />
    </div>
  );
}
