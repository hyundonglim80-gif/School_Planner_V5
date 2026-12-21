import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './theme.css'
import App from './app/App.tsx'
import { applyTheme, watchSystemTheme } from './app/theme'
import { watchPalette } from './app/palette'
import { watchViewAids } from './app/viewAids'
import { startInstall } from './app/install'
import { flushPendingToast } from './app/toast'
import { auth } from './data/firebase'
import { autoSignIn } from './data/emulator'
import { useSession, watchSession } from './data/session'
import { LITE } from './data/lite'
import { hasLiteHandoff } from './app/liteHandoff'
import { leaveClosedLite, liteClosedHere } from './app/appRoute'
import { setMyHolidays, startHolidays } from './data/holidays'
import { undoLast, watchUndoOwner } from './data/undo'
import { setShortcutAction } from './app/keys'
import { useCommonSettings } from './app/prefs'
import { watchAccountChange } from './features/auth/accountChange'
import { finishRedirectLogin } from './features/auth/login'
import { reportReactError, startErrorReports } from './data/errorCatch'
import ErrorBoundary from './ui/ErrorBoundary'
import { guardWindowFileDrop } from './ui/fileDrop'
import { listenWiped } from './data/wipeMark'

// 오류 알림(P14-2): 잡지 못한 오류·약속 거절·오류 안내를 개발자에게 (글 내용 없이 - data/errorReport, 듣기는 data/errorCatch). 다른 시작보다 먼저
startErrorReports()
// 로그인 상태 구독은 앱 전체에 하나.
watchSession()
// 주말 빼기 기간·달력 색이 공휴일 표를 쓴다 (data/holidays)
startHolidays()
// 개인 공휴일(계정 설정)도 공휴일 표에
setMyHolidays(useCommonSettings.getState().myHolidays)
useCommonSettings.subscribe((s) => setMyHolidays(s.myHolidays))
// 팝업이 막혀 리디렉션으로 돌아온 로그인을 마무리한다(구글 토큰을 챙긴다).
finishRedirectLogin()
// SPL5 계정 칸에서 고른 구글 계정으로 들어가 본다 - 승인 계정이면 SP5, 아니면 SPL5로 (P87 - app/liteHandoff, 맡긴 것이 있을 때만 받는다)
if (!LITE && hasLiteHandoff()) {
  useSession.setState({ handoff: true })
  import('./features/auth/liteHandoff').then(
    (m) => m.runLiteHandoff(),
    () => useSession.setState({ handoff: false }),
  )
}
// 점검용 에뮬레이터에서만 seed 계정으로 들어간다(운영 빌드에서는 통째로 빠진다).
autoSignIn(auth)
// 화면 밝기 (index.html이 먼저 붙인 것을 이어받고, '시스템 따라'면 기기 설정을 따라간다)
applyTheme()
watchSystemTheme()
// 색 테마 (계정 값을 따르고, 받으면 이 기기 사본·화면을 바꾼다 - P20-1)
watchPalette()
// 보기 쉽게 (고대비·어둡게를 부드럽게는 이 기기, 색약 배려는 계정 값 - P20-2)
watchViewAids()
// 새로고침 앞에서 맡겨 둔 안내 (백업 복원 등)
flushPendingToast()
// 되돌리기 Ctrl+Z(글 칸 밖에서) - 지금 공간의 마지막 쓰기. 로그인한 사람이 바뀌면 더미를 비운다
setShortcutAction('undo', () => void undoLast())
watchUndoOwner()
// 로그인한 사람이 바뀌면 앞 사람의 구글 토큰·명렬표 임시본·창 목록을 이 탭에서도 비운다 (공용 PC)
watchAccountChange()
// 놓는 칸 밖에 떨어뜨린 파일을 브라우저가 열어 쓰던 글을 잃지 않게 (P21-1)
guardWindowFileDrop()
// 🧹 전체 초기화 - 같은 기기의 다른 탭이 이 기기를 비웠으면 다시 연다 (P88-1 data/wipeMark)
listenWiped()
// 앱으로 설치 - 서비스 워커 등록, 크롬의 설치 이벤트는 화면보다 먼저 올 수 있어 여기서 듣는다
startInstall()

// SPL5가 꺼진 동안(P102 · P104 슈퍼 관리자가 켜고 끈다) SP5 사이트의 '/lite/'를 열면 그리지 않고 SP5로 넘긴다 (app/appRoute - 이 기기의 SPL5 자료는 그대로)
if (liteClosedHere()) void leaveClosedLite()
// 그리기 오류: 바깥 경계(ErrorBoundary)가 흰 화면 대신 안내를 보이고, 잡은 오류는 onCaughtError로 알린다
else createRoot(document.getElementById('root')!, {
  onCaughtError: (error, info) => {
    console.error(error)
    reportReactError(error, info)
  },
  onUncaughtError: (error, info) => {
    console.error(error)
    reportReactError(error, info)
  },
}).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
