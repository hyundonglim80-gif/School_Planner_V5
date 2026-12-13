// SPL5(라이트) 머리줄 계정 칸 (P87 12-12 사용자 'SPL5에 로그아웃 및 계정 변경 버튼이 없음. SP5와 같이') - SP5 계정 칸(app/Header AccountMenu)과 같은 자리·모양.
//   라이트는 서버 로그인이 없다 → 여기 '계정' = 이 기기의 구글 계정(드라이브 백업·첨부·학생 사진·구글 캘린더 - data/google/liteAccount).
//   12-13 사용자 'SP5 계정으로 바꿨다는 안내는 뜨는데 그 계정 일정이 안 나온다' → 이름으로 둘을 가른다(PLAN 5장 'P87 정한 것'):
//   - 맨 위 'SP5 계정으로 바꾸기' = SP5 계정의 자료를 보려면 이것(환경설정 앱 탭 'SP5 로그인 · 사용 신청'과 같은 주소 - app/appRoute SP5_LOGIN_URL)
//   - 그 아래 '백업용 구글 계정': 메일(동그라미 = 메일 첫 글자, 로그인 전 사람 그림) · 백업 계정 바꾸기(로그인 전 '백업 계정 로그인')
//     = 계정 고르기 창 → 고른 계정이 이 기기 백업 계정(data/google/token pickLiteGoogleAccount) - 일정·메모는 이 기기 것 그대로
//   - 백업 계정 로그아웃 = 이 기기에서 구글 계정 연결만 끊는다(토큰·메일·받아 둔 구글 캘린더 일정) - 이 기기 자료(일정·메모…)는 그대로(본 저장소다 - CLAUDE.md 3장)
// Header가 라이트에서만 나눠 받는다 - SP5 앱 파일에서는 받지 않는다.
import { useEffect, useRef } from 'react';
import { SP5_LOGIN_URL } from './appRoute';
import { showErrorToast, showToast } from './toast';
import { LITE_PAGES, LITE_UID } from '../data/lite';
import { wipeGcalCache } from '../data/gcalOverlayStore';
import { liteGoogleEmail, onOtherTabGoogleAccount, setLiteGoogleEmail, useLiteGoogleEmail } from '../data/google/liteAccount';
import { forgetGoogleToken, GoogleAuthError, GoogleLoginClosedError, pickLiteGoogleAccount } from '../data/google/token';
import { AvatarFace } from '../ui/AvatarFace';
import { Glyph, Icon } from '../ui/Icon';
import { useDropdown } from '../ui/useDropdown';

/** 판 안 줄 단추 (SP5 계정 칸과 같은 꼴) */
const ITEM = 'w-full px-4 py-2 text-left font-bold flex items-center gap-2 text-slate-700 hover:bg-slate-50 cursor-pointer';

/** 동그라미 글자 = 메일 첫 글자 (없으면 사람 그림) */
const letterOf = (email: string) => (email ? email.charAt(0).toUpperCase() : undefined);

/** 이 기기 구글 계정을 잊는다 - 토큰(이 탭)·메일·받아 둔 구글 캘린더 일정(그 계정 것). 이 기기 자료는 건드리지 않는다 */
function forgetGoogleAccount() {
  forgetGoogleToken();
  setLiteGoogleEmail('');
  void wipeGcalCache(LITE_UID);
}

export default function LiteAccountMenu() {
  const { open, setOpen, ref } = useDropdown();
  const email = useLiteGoogleEmail();
  // 두 번 누르기는 때(0.8초)로 막는다 - 구글 창이 끝을 알리지 않으면 대답을 기다리는 잠금은 영영 풀리지 않는다(CLAUDE.md 2장)
  const lastPick = useRef(0);
  // 다른 탭이 로그아웃하거나 계정을 바꾸면 이 탭의 토큰도 잊는다 (토큰은 탭마다 - 다음 구글 일에서 바뀐 계정으로 다시 받는다)
  useEffect(() => onOtherTabGoogleAccount(forgetGoogleToken), []);
  // 구글 로그인 도구는 판을 열 때 미리 받지 않는다 - 라이트는 구글 일을 누르기 전에는 밖으로 나가지 않는다(inspect-lite).
  // 누른 뒤 받아도 창은 열린다(크롬은 누른 뒤 몇 초까지 - data/google/gis requestGisToken)

  const title = email ? `백업용 구글 계정: ${email}` : '백업용 구글 계정 (로그인하지 않음)';

  /** 고른 계정이 이 기기 계정이 됐다 - 다른 계정이면 앞 계정에서 받아 둔 구글 캘린더 일정은 지운다 (다음에 볼 때 새 계정으로 받는다) */
  const picked = (before: string, now: string) => {
    if (before && now !== before) void wipeGcalCache(LITE_UID);
    setOpen(false);
    showToast(now ? `${now} 계정으로 백업합니다. 이 기기 자료는 그대로입니다.` : '백업용 구글 계정으로 로그인했습니다.', 3500);
  };

  // 계정 고르기 창 - ⚠️ 누른 자리에서 곧바로 (앞에 await를 두면 브라우저가 창을 막는다)
  const pick = async () => {
    const at = Date.now();
    if (at - lastPick.current < 800) return;
    lastPick.current = at;
    const before = liteGoogleEmail();
    try {
      // 구글이 '창 닫힘'을 먼저 알린 뒤 고른 계정이 오면 그때 바꾼다 (12-13 사용자 '다른 계정으로 바꾸기가 안 됨')
      picked(before, await pickLiteGoogleAccount((late) => picked(before, late)));
    } catch (e) {
      // 창을 닫았다 - 앞 계정 그대로. 말없이 끝내지 않는다(12-13 사용자 '계정 변경이 안 됨' - 앱이 아무것도 하지 않은 것처럼 보였다 - PLAN 5장 'P87 정한 것')
      if (e instanceof GoogleLoginClosedError) {
        showToast('구글 창이 닫혀 백업 계정을 바꾸지 않았습니다.', 3500);
        return;
      }
      if (e instanceof GoogleAuthError) showErrorToast(e.message);
      else showErrorToast('구글 로그인을 하지 못했습니다. 다시 해 주세요.', e);
    }
  };

  const logout = () => {
    setOpen(false);
    forgetGoogleAccount();
    showToast('백업용 구글 계정에서 로그아웃했습니다. 이 기기 자료는 그대로입니다.', 3500);
  };

  // 같은 사이트면 그 자리에서 SP5 로그인으로 · 옛 깃허브 페이지 판은 SP5 사이트를 새 창에 (환경설정 'SP5로 옮기기'와 같다)
  const away = LITE_PAGES ? { target: '_blank', rel: 'noopener noreferrer' } : {};

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        data-account
        data-account-google={email ? 'on' : 'off'}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        title={title}
        aria-label={`계정: ${title}`}
        className="flex items-center justify-center rounded-full cursor-pointer"
      >
        <AvatarFace size="sm" letter={letterOf(email)} />
      </button>
      {open && (
        <div data-account-panel className="absolute right-0 top-10 w-72 bg-white rounded-xl shadow-lg border border-slate-200 py-2 z-50 text-xs">
          <a data-account-sp5 href={SP5_LOGIN_URL} {...away} onClick={() => setOpen(false)} className={`${ITEM} hover:text-primary`}>
            <Glyph e="🙋" />
            <span className="min-w-0">
              <span className="block">SP5 계정으로 바꾸기</span>
              <span className="block text-2xs font-normal text-slate-500">SP5 계정의 일정·메모 보기 · 사용 신청</span>
            </span>
          </a>
          <div className="border-t border-slate-100 mt-1 flex items-center gap-3 px-4 pt-3 pb-2">
            <AvatarFace size="lg" letter={letterOf(email)} />
            <div className="min-w-0">
              <div data-account-name className="text-sm font-black text-slate-800 truncate">
                백업용 구글 계정
              </div>
              <div data-account-email className="text-xs text-slate-500 truncate">
                {email || '백업·첨부를 쓸 때 로그인합니다'}
              </div>
            </div>
          </div>
          <div>
            <button
              type="button"
              data-account-switch
              onClick={() => void pick()}
              title="구글 계정 고르기 창이 뜹니다 - 고른 계정으로 드라이브 백업·첨부를 씁니다(이 기기 자료는 그대로)"
              className={`${ITEM} hover:text-primary`}
            >
              <Icon name="refresh-cw" /> {email ? '백업 계정 바꾸기' : '백업 계정 로그인'}
            </button>
            {email && (
              <button
                type="button"
                data-logout
                onClick={logout}
                title="이 기기에서 구글 계정 연결만 끊습니다 - 이 기기 자료는 그대로입니다"
                className={`${ITEM} hover:text-red-600`}
              >
                <Icon name="log-out" /> 백업 계정 로그아웃
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
