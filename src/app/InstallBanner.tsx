// 앱으로 설치 안내 띠 (P64 - 주소로 처음 들어온 선생님이 크롬 메뉴나 환경설정을 찾지 않고 한 번에 설치하게).
//   로그인 화면(place='login')과 첫 화면 위(place='shell')에 뜬다. 이미 설치한 앱으로 열었거나 설치를 지원하지 않는 브라우저면 뜨지 않는다.
//   크롬·엣지 = '앱으로 설치' 단추(설치 창) · 아이폰·아이패드 = 공유 → 홈 화면에 추가 안내 · 카카오톡 등 앱 안 브라우저 = 크롬(사파리)으로 열기.
//   첫 화면 띠는 ✕로 닫으면 이 기기에서 다시 뜨지 않는다(환경설정 '앱' 탭 단추는 그대로). 로그인 화면은 닫지 않는다(로그인 전 한 번뿐).
import { hideInstallHint, installApp, installWay, isAndroid, isKakaoTalk, openInBrowser, useInstall } from './install';
import { Glyph } from '../ui/Icon';
import { BTN_MAIN } from '../ui/buttons';

export default function InstallBanner({ place }: { place: 'login' | 'shell' }) {
  const { canPrompt, standalone, hintOff } = useInstall();
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  const way = installWay({ canPrompt, standalone }, ua, typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints);
  if (!way) return null;
  // 첫 화면에서는 앱 안 브라우저 안내를 하지 않는다 - 로그인까지 했으면 그 브라우저로 쓰는 것이다
  if (place === 'shell' && (hintOff || way === 'inapp')) return null;
  const canOpenOut = way === 'inapp' && (isKakaoTalk(ua) || isAndroid(ua));

  return (
    <div
      role="note"
      data-install-banner={way}
      className={`flex items-center gap-2 flex-wrap rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900 ${place === 'login' ? 'mt-4 max-w-md text-left' : 'mb-3'}`}
    >
      <span className="font-bold">
        <Glyph e="📱" />{' '}
        {way === 'prompt' && '앱으로 설치하면 주소창 없이 아이콘으로 바로 엽니다.'}
        {way === 'ios' && "앱처럼 쓰려면 아래 공유 단추 → '홈 화면에 추가'를 누르세요."}
        {way === 'inapp' && '이 창(앱 안 브라우저)에서는 구글 로그인과 설치가 되지 않습니다.'}
      </span>
      {way === 'inapp' && !canOpenOut && (
        <span>오른쪽 위 메뉴 → '다른 브라우저로 열기'로 크롬(사파리)에서 열어 주세요.</span>
      )}
      <span className="ml-auto flex items-center gap-1.5">
        {way === 'prompt' && (
          <button
            type="button"
            data-install-banner-go
            onClick={() => void installApp()}
            className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${BTN_MAIN}`}
          >
            앱으로 설치
          </button>
        )}
        {canOpenOut && (
          <button
            type="button"
            data-install-banner-open
            onClick={() => openInBrowser(ua, window.location.href)}
            className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${BTN_MAIN}`}
          >
            {isKakaoTalk(ua) ? '다른 브라우저로 열기' : '크롬으로 열기'}
          </button>
        )}
        {place === 'shell' && (
          <button
            type="button"
            data-install-banner-close
            aria-label="설치 안내 닫기"
            title="닫기 - 이 기기에서 다시 뜨지 않습니다(환경설정 '앱' 탭에서 설치할 수 있습니다)"
            onClick={hideInstallHint}
            className="tap-area px-1.5 py-0.5 rounded-sm text-blue-900 hover:bg-blue-100 cursor-pointer"
          >
            ✕
          </button>
        )}
      </span>
    </div>
  );
}
