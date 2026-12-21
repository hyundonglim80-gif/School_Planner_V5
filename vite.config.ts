import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// 개발 서버·미리 보기도 Hosting과 같은 보안 헤더를 낸다 - 크롬 점검이 그 헤더 아래에서 돈다(P22-6). 값은 firebase.json 한 곳.
// `firebase serve`로는 볼 수 없다 - firebase.json 헤더를 내지 않았다(Cache-Control도, firebase-tools 15.34 - 11-06).
const hostingRules: { source?: string; headers: { key: string; value: string }[] }[] = JSON.parse(
  readFileSync(new URL('./firebase.json', import.meta.url), 'utf8'),
).hosting.headers
const SECURITY_HEADERS = Object.fromEntries((hostingRules.find((rule) => rule.source === '**')?.headers ?? []).map((h) => [h.key, h.value]))
// CSP는 미리 보기(빌드 파일)만 - 개발 서버는 빠른 고침 스크립트·웹소켓이 위반으로 콘솔을 채운다.
const DEV_HEADERS = Object.fromEntries(Object.entries(SECURITY_HEADERS).filter(([key]) => !key.startsWith('Content-Security-Policy')))
// 미리 보기는 이 PC에서 에뮬레이터 빌드(--mode emu)를 돌린다 - CSP가 막기(P26-2)라 에뮬레이터 주소를 더한다(미리 보기만, 운영 정책은 firebase.json 그대로):
// connect-src = Firestore·Auth 에뮬레이터, frame-src = Auth 에뮬레이터 로그인 iframe(운영은 같은 출처 /__/auth/iframe - 막히면 크롬 오류 페이지가 된다).
// 주소는 src/data/emulator.ts connectEmulators와 같다. tools/inspect-headers.mjs EMULATOR_CSP도 같은 글자다.
const EMULATOR_CSP: Record<string, string> = { 'connect-src': 'http://127.0.0.1:8080 http://127.0.0.1:9099', 'frame-src': 'http://127.0.0.1:9099' }
const withEmulator = (csp: string) =>
  Object.entries(EMULATOR_CSP).reduce((v, [name, add]) => v.replace(new RegExp(`(^|;\\s*)${name} ([^;]*)`), `$1${name} $2 ${add}`), csp)
const PREVIEW_HEADERS = Object.fromEntries(
  Object.entries(SECURITY_HEADERS).map(([key, value]) => [key, key === 'Content-Security-Policy' ? withEmulator(value) : value]),
)

// 지금 브라우저가 어느 빌드를 돌리고 있는지 화면에서 확인할 수 있게 한다(V4에서 가져온 규칙 -
// 이것이 없을 때 고친 것이 그 기기에서 돌고 있는지 몰라 '고쳤는데 그대로'를 여러 번 주고받았다).
// 한국 시각으로 적는다 - V4는 UTC라 화면의 빌드 번호가 9시간 앞섰다. 자동 배포(GitHub Actions)는 UTC 기기에서 빌드하므로 기기 시간대가 아니라 +9시간으로 센다.
const BUILD_ID = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 16).replace('T', ' ');

// SPL5(School Planner Lite v5 - 비용 0원 판, P66): `--mode lite`면 서버 SDK(firebase/app·auth·firestore·messaging) 대신 src/lite의 빈 대신 것을 싣고
// __LITE__가 참이 된다 - 자료는 이 기기에만(data/liteStore). SP5 빌드에서는 LITE 갈래가 통째로 빠진다(src/data/lite.ts).
const LITE_ALIAS = ['app', 'auth', 'firestore', 'messaging'].map((m) => ({
  find: new RegExp(`^firebase/${m}$`),
  replacement: fileURLToPath(new URL(`./src/lite/${m}.ts`, import.meta.url)),
}))

// SPL5 자리 (P84 12-11 사용자 'SP5와 SPL5의 접속 주소는 같게' - PLAN 5장 'P84 정한 것'):
//   기본 = SP5 사이트 안 '/lite/'(https://schoolplanner-v5.web.app/lite/ - 사이트 맨 위가 이 기기 기억으로 SP5/SPL5를 고른다, index.html) ·
//   LITE_TARGET=pages = 옛 깃허브 페이지 판('/School_Planner_V5/' - P66-4 주소, 옮기기 안내만 - .github/workflows/lite-pages.yml이 손으로 내보낸다).
const LITE_PAGES = process.env.LITE_TARGET === 'pages'

// SPL5: index.html의 이름·아이콘을 라이트 것으로 (P66-2 - 아이콘은 `node tools/gen-icons.mjs lite`).
// SP5 사이트 안 SPL5(P84)는 설치 앱이 SP5와 하나다 - 설치 정보·홈 화면 아이콘은 SP5 것 그대로(아래 liteSiteHtml이 맨 위 manifest로) · 옛 깃허브 페이지 판만 라이트 설치 정보.
// 바꿀 글이 없으면 멈춘다(index.html을 고치다 말없이 SP5 이름·아이콘으로 나가지 않게).
const LITE_HTML: ReadonlyArray<[string, string]> = [
  ['<title>School Planner V5</title>', '<title>School Planner Lite v5</title>'],
  ['href="/favicon.svg"', 'href="/favicon-lite.svg"'],
  ...(LITE_PAGES
    ? ([
        ['href="/icon-192.png"', 'href="/icon-lite-192.png"'],
        ['href="/manifest.json"', 'href="/manifest-lite.json"'],
      ] satisfies Array<[string, string]>)
    : []),
]
const liteHtml = {
  name: 'spl5-html',
  // 'pre' = vite가 주소에 base를 붙이기 전에 바꾼다(뒤에 하면 '/favicon.svg'가 이미 '/School_Planner_V5/favicon.svg'라 못 찾는다 - P66-4)
  transformIndexHtml: {
    order: 'pre' as const,
    handler: (html: string) =>
      LITE_HTML.reduce((out, [from, to]) => {
        if (!out.includes(from)) throw new Error(`[lite] index.html에 '${from}'이 없습니다 - vite.config LITE_HTML을 고치세요`)
        return out.replace(from, to)
      }, html),
  },
}

// SPL5 보안 규칙(CSP - P66-4): 깃허브 페이지는 응답 머리(헤더)를 정할 수 없어 앱 파일의 index.html에 <meta>로 싣는다(개발 서버는 싣지 않는다 - SP5와 같다).
// 값은 firebase.json의 SP5 규칙에서 만든다(한 곳): + 구글 자체 로그인 도구(GIS - data/google/gis GIS_SRC, 그 도구가 쓰는 /gsi/ 자리) · − frame-ancestors(<meta>로는 듣지 않고 콘솔에 경고를 남긴다).
// 머리 안 인라인 스크립트(테마)의 sha256은 SP5와 같은 글이라 그대로 맞는다 - 그 스크립트를 고치면 firebase.json의 값을 고친다(inspect-headers·inspect-lite가 본다).
// SPL5 켜기·끄기 설정(P105 app/spl5Switch)을 연습용 서버에서 읽는 점검 라이트 앱 파일(SP5_SWITCH_EMU=1 - inspect-lite)은 그 서버 주소도 허락한다
const SWITCH_EMU_LITE = process.env.SP5_SWITCH_EMU === '1'
const LITE_CSP_ADD: Record<string, string> = {
  'script-src': 'https://accounts.google.com/gsi/client',
  'style-src': 'https://accounts.google.com/gsi/style',
  'connect-src': SWITCH_EMU_LITE ? 'https://accounts.google.com/gsi/ http://127.0.0.1:8080' : 'https://accounts.google.com/gsi/',
}
// SP5 사이트(firebase.json)에는 P84부터 GIS가 이미 있다(같은 응답 머리가 /lite/에도 붙는다) - 없을 때만 더한다
const liteCsp = (csp: string) =>
  csp
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part && !part.startsWith('frame-ancestors'))
    .map((part) => {
      const name = part.split(' ')[0]
      const add = LITE_CSP_ADD[name]
      const more = add?.split(' ').filter((a) => !part.split(' ').includes(a)) ?? []
      return more.length ? `${part} ${more.join(' ')}` : part
    })
    .join('; ')
const liteCspMeta = {
  name: 'spl5-csp',
  apply: 'build' as const,
  transformIndexHtml: (html: string) => {
    const csp = SECURITY_HEADERS['Content-Security-Policy']
    if (!csp || !html.includes('<meta charset="UTF-8" />')) throw new Error('[lite] 보안 규칙을 실을 자리(firebase.json CSP·index.html charset)가 없습니다')
    // charset 바로 뒤 = 머리의 어떤 스크립트보다 앞(뒤에 두면 그 앞 스크립트는 규칙 밖에서 돈다)
    return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${liteCsp(csp)}" />`)
  },
}

// SPL5 자리(위 LITE_PAGES): SP5 사이트 안 '/lite/'(P84) · 옛 깃허브 페이지 하위 경로(P66-4 - https://hyundonglim80-gif.github.io/School_Planner_V5/).
// 개발 서버·미리 보기·앱 파일 모두 같은 경로로 - 점검한 것 = 내보내는 것(주소는 src/app/appRoute LITE_PATH와 같게).
// 앱·설치 정보는 맨 위 '/'를 적지 않고 이 경로를 따른다(import.meta.env.BASE_URL · manifest 상대 주소) - 서비스 워커는 SP5 사이트에서는 맨 위 '/sw.js' 하나(app/install).
const LITE_BASE = LITE_PAGES ? '/School_Planner_V5/' : '/lite/'

// SP5 사이트 안 SPL5(P84): 설치 정보는 사이트 맨 위 SP5 것(설치 앱 하나 - start_url '/'가 SP5/SPL5를 고른다). vite가 '/manifest.json'에 base를 붙인 뒤 되돌린다.
const liteSiteHtml = {
  name: 'spl5-site-html',
  // 앱 파일만 - 개발 서버는 '/lite/' 밖을 내지 않아 그대로('/lite/manifest.json' = 같은 SP5 설치 정보)
  apply: 'build' as const,
  transformIndexHtml: {
    order: 'post' as const,
    handler: (html: string) => {
      // 개발 서버는 base를 붙이지 않을 수도 있다 - 둘 다 없으면 멈춘다(index.html을 고치다 말없이 설치 정보가 빠지지 않게)
      if (!html.includes(`href="${LITE_BASE}manifest.json"`) && !html.includes('href="/manifest.json"'))
        throw new Error(`[lite] index.html에 설치 정보 줄이 없습니다 - vite.config liteSiteHtml을 고치세요`)
      return html.replace(`href="${LITE_BASE}manifest.json"`, 'href="/manifest.json"').replace(`href="${LITE_BASE}icon-192.png"`, 'href="/icon-192.png"')
    },
  },
}

// 같은 주소에서 SP5/SPL5 고르기(P84 - index.html 머리 스크립트)는 운영 SP5 앱 파일에서만 켠다: 이 표시가 있어야 사이트 맨 위가 SPL5로 넘긴다
// (P105부터 SPL5가 켜졌는지는 앱이 적어 둔 이 기기 값 'sp5-spl5'로 머리 스크립트가 본다 - 꺼진 동안은 표시가 있어도 SP5).
// 개발 서버·에뮬레이터 빌드는 고르지 않는다(크롬 점검이 새 창마다 SP5를 연다) - 고르기 점검(inspect-lite)은 SP5_ROUTE=1로 에뮬레이터 빌드에 켠다.
const routeMeta = {
  name: 'sp5-route-meta',
  apply: 'build' as const,
  transformIndexHtml: (html: string) => {
    if (!html.includes('<meta charset="UTF-8" />')) throw new Error('[route] index.html에 charset 줄이 없습니다')
    return html.replace('<meta charset="UTF-8" />', '<meta charset="UTF-8" />\n    <meta name="sp5-route" content="on" />')
  },
}

export default defineConfig(({ mode }) => ({
  // V5는 Firebase Hosting 새 사이트의 맨 위에 선다(V3·V4의 github.io 하위 경로와 출처를 나누려고 - PLAN 2장).
  // SPL5는 SP5 사이트 안 '/lite/'(P84 - 같은 출처라 기기 저장소를 함께 쓴다: 라이트 사본·쓰던 글·클립보드는 uid 'lite' 이름이라 겹치지 않는다) ·
  // 옛 깃허브 페이지 판은 그 하위 경로(P66-4, 출처는 V3·V4와 같다: 기기 저장소 이름이 모두 sp5 머리라 겹치지 않는다).
  base: mode === 'lite' ? LITE_BASE : '/',
  // re2js(Firestore 파이프라인 정규식 엔진 - 첫 화면 gzip 44KB)를 빈 대신 것으로 (P25-1 첫 화면 JS). 까닭·지킴은 src/data/re2jsStub.ts·.test.ts.
  resolve: {
    alias: [
      { find: /^re2js$/, replacement: fileURLToPath(new URL('./src/data/re2jsStub.ts', import.meta.url)) },
      ...(mode === 'lite' ? LITE_ALIAS : []),
    ],
  },
  define: {
    __BUILD_ID__: JSON.stringify(BUILD_ID),
    // 점검용 에뮬레이터에 붙는 빌드인가(`--mode emu` 또는 VITE_USE_EMULATOR=1 - V4와 같은 변수).
    // 상수라 운영 빌드에서는 에뮬레이터 코드가 통째로 빠진다(src/data/emulator.ts).
    __USE_EMULATOR__: JSON.stringify(mode !== 'lite' && (mode === 'emu' || process.env.VITE_USE_EMULATOR === '1')),
    // SPL5 빌드인가 (위 LITE_ALIAS)
    __LITE__: JSON.stringify(mode === 'lite'),
    // 옛 깃허브 페이지 판인가 (위 LITE_PAGES - 옮기기 안내 띠·서비스 워커 자리)
    __LITE_PAGES__: JSON.stringify(mode === 'lite' && LITE_PAGES),
    // SPL5 켜기·끄기 설정(P105 app/spl5Switch)을 연습용 서버에서 읽나 - 에뮬레이터 빌드 · 점검 라이트 앱 파일(SP5_SWITCH_EMU=1)
    __SWITCH_EMU__: JSON.stringify(mode === 'emu' || process.env.VITE_USE_EMULATOR === '1' || (mode === 'lite' && SWITCH_EMU_LITE)),
  },
  plugins: [
    react(),
    tailwindcss(),
    ...(mode === 'lite' ? [liteHtml, liteCspMeta, ...(LITE_PAGES ? [] : [liteSiteHtml])] : []),
    ...(mode === 'production' || (mode === 'emu' && process.env.SP5_ROUTE === '1') ? [routeMeta] : []),
  ],
  // 서비스 워커가 이 판의 앱 파일을 미리 담을 목록 (public/sw.js precache - P8-3 오프라인 앱).
  // 점(.)으로 시작하는 기본 자리(.vite/)는 Firebase Hosting이 올리지 않아 맨 위에 둔다.
  // 첫 화면 조각 묶기 (P44-2 첫 화면 JS): 처음부터 받는 모듈($initial)은 라이브러리 한 조각(vendor - 앱 코드가 바뀌어도 이름이 같아
  // 배포 뒤 다시 받지 않는다) + 앱 한 조각으로. 그냥 두면 나눠 받는 창이 처음 모듈을 함께 쓸 때마다 그 모듈이 작은 조각으로 쪼개져
  // 파일마다 gzip이 따로라 나눠 받기로 덜어 낸 만큼 다시 늘었다(11-17 - 하루 화면까지 394.8 → 395.0KB). 묶은 뒤 376.9KB.
  build: {
    // SPL5는 따로 (SP5 dist와 섞이지 않게 - 내보내기는 P66-4)
    outDir: mode === 'lite' ? 'dist-lite' : 'dist',
    manifest: 'asset-manifest.json',
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor', tags: ['$initial'], test: /node_modules[\\/]/, priority: 2 },
            { name: 'initial', tags: ['$initial'], priority: 1 },
          ],
        },
      },
    },
  },
  // V4 개발 서버(5173)·미리 보기(4173)와 같이 켜 둘 수 있게 번호를 비킨다.
  server: { port: 5175, strictPort: true, headers: DEV_HEADERS },
  // 라이트 미리 보기는 응답 머리를 내지 않는다 - 깃허브 페이지처럼(보안 규칙은 index.html <meta>, 위 liteCspMeta) · 4176(inspect-lite)
  preview: mode === 'lite' ? { port: 4176, strictPort: true } : { port: 4175, strictPort: true, headers: PREVIEW_HEADERS },
}))
