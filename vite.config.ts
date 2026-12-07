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

// SPL5: index.html의 이름·아이콘·설치 정보(manifest)를 라이트 것으로 (P66-2 - 아이콘은 `node tools/gen-icons.mjs lite`).
// 바꿀 글이 없으면 멈춘다(index.html을 고치다 말없이 SP5 이름·아이콘으로 나가지 않게).
const LITE_HTML: ReadonlyArray<[string, string]> = [
  ['<title>School Planner V5</title>', '<title>School Planner Lite v5</title>'],
  ['href="/favicon.svg"', 'href="/favicon-lite.svg"'],
  ['href="/icon-192.png"', 'href="/icon-lite-192.png"'],
  ['href="/manifest.json"', 'href="/manifest-lite.json"'],
]
const liteHtml = {
  name: 'spl5-html',
  transformIndexHtml: (html: string) =>
    LITE_HTML.reduce((out, [from, to]) => {
      if (!out.includes(from)) throw new Error(`[lite] index.html에 '${from}'이 없습니다 - vite.config LITE_HTML을 고치세요`)
      return out.replace(from, to)
    }, html),
}

export default defineConfig(({ mode }) => ({
  // V5는 Firebase Hosting 새 사이트의 맨 위에 선다(V3·V4의 github.io 하위 경로와 출처를 나누려고 - PLAN 2장).
  base: '/',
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
  },
  plugins: [
    react(),
    tailwindcss(),
    ...(mode === 'lite' ? [liteHtml] : []),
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
  preview: { port: 4175, strictPort: true, headers: PREVIEW_HEADERS },
}))
