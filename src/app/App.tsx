// 앱 맨 위: 로그인 상태에 따라 불러오는 중 / 로그인 화면 / SP5 사용 권한 화면(P65 - 들어왔지만 권한을 확인하는 중·없음) / 껍데기(Shell - 머리줄·화면·창).
// 새 창으로 옮긴 창(주소 ?popout= - ui/popout)이면 껍데기 대신 그 창 하나만(PopoutShell). 클립보드 팝업창은 목록 칸만(ClipboardPopout - #140).
import { Suspense } from 'react';
import { useSession } from '../data/session';
import { useIsAdmin } from '../data/admins';
import { useSp5PendingWatch } from '../data/sp5Access';
import { useMirrorSync } from '../data/mirror/sync';
import { useMySpacesWatch } from '../data/spaces';
import LoginScreen from '../features/auth/LoginScreen';
import { CLIPBOARD_POPOUT_ID, POPOUT } from '../ui/popout';
import Shell from './Shell';
import { useFollowToday } from './nav';
import { usePrefsSync } from './prefs';
import { useScreenPrefs } from './screenPrefs';
import { useResetSync, useSuperInitialFollow } from './settingsReset';
import { lazyWithReload } from './lazyWithReload';
import { showToast } from './toast';

// 새 창(↗)·클립보드 팝업창의 껍데기는 그 창에서만 받는다 (P44-2 첫 화면 JS - 큰 창은 Shell만)
const PopoutShell = lazyWithReload(() => import('./PopoutShell'));
const ClipboardPopout = lazyWithReload(() => import('../features/clipboard/ClipboardPopout'));
// SP5 사용 권한 화면(P65)은 막힌 계정만 받는다 (첫 화면 JS)
const Sp5AccessScreen = lazyWithReload(() => import('../features/auth/Sp5AccessScreen'));
const WAIT = <p className="p-6 text-slate-500">불러오는 중…</p>;

export default function App() {
  const loading = useSession((s) => s.loading);
  // SPL5 계정 칸에서 고른 계정으로 들어가 보는 중 (P87 - features/auth/liteHandoff) - 로그인·권한 화면이 잠깐 비치지 않게
  const handoff = useSession((s) => s.handoff);
  // 화면 구석 빌드 번호 (P59-3 - 환경설정 앱 탭에서 끈다)
  const buildId = useScreenPrefs((s) => s.buildId);
  const user = useSession((s) => s.user);
  // 구글로 들어왔지만 SP5 사용 권한을 확인하는 중이거나 없다 (P65 - 그동안 user가 없어 아래 구독이 돌지 않는다)
  const pending = useSession((s) => s.pending);
  // 관리자: 기다리는 SP5 사용 신청 - 늘면 안내 한 번, 수는 환경설정 관리자 탭 점 (P65)
  const admin = useIsAdmin();
  useSp5PendingWatch(!!user && admin && !POPOUT, (n) => showToast(`🙋 SP5 사용 신청 ${n}건이 기다립니다 - 환경설정 › 관리자`, 6000));
  // 로그인한 동안 설정(글자 크기·단축키 …)을 계정과 맞춘다
  usePrefsSync(user?.uid);
  // 내 '초기화 설정'(P33-2) - '초기화'가 가는 값
  useResetSync(user?.uid);
  // 슈퍼 관리자 설정 = 새 사용자 처음 설정 (P86 - 슈퍼일 때만, 큰 창 하나)
  useSuperInitialFollow(user?.email, !POPOUT);
  // 내가 든 공유 그룹 (P8-4 - 공간 고르기·기기 사본이 함께 본다)
  useMySpacesWatch(user?.uid);
  // 로그인한 동안 기기 사본(일정·메모·기록·라벨 …)을 서버와 맞춘다 - 화면은 data/select로 고른다
  useMirrorSync(user?.uid);
  // 켜 둔 채 자정을 넘기면 오늘을 보던 사람은 새 오늘로
  useFollowToday();

  return (
    <>
      {loading || handoff ? (
        <p data-session="loading" className="p-6 text-slate-500">
          {handoff ? 'SP5 계정인지 확인하는 중…' : '불러오는 중…'}
        </p>
      ) : !user ? (
        pending ? (
          <Suspense fallback={WAIT}>
            <Sp5AccessScreen />
          </Suspense>
        ) : (
          <LoginScreen />
        )
      ) : (
        <div data-session="signed-in" data-user={user.email}>
          {POPOUT ? (
            <Suspense fallback={WAIT}>{POPOUT.id === CLIPBOARD_POPOUT_ID ? <ClipboardPopout /> : <PopoutShell spec={POPOUT} />}</Suspense>
          ) : (
            <Shell />
          )}
        </div>
      )}
      {/* 어느 빌드가 돌고 있는지 화면에서 본다(V4 규칙). */}
      {/* 환경설정 '빌드 번호 화면 구석에도'(P59-3)를 끄면 숨긴다 - 글은 남긴다(앱 탭에는 늘) */}
      <p data-build-id hidden={!buildId} className="pointer-events-none fixed bottom-1 right-2 text-[10px] text-slate-500">
        빌드 {__BUILD_ID__}
      </p>
    </>
  );
}
