// tools/merge-lite.mjs - P84: SPL5(라이트) 앱 파일을 SP5 사이트 안 '/lite/'에 넣는다 (같은 주소에서 고르기 - PLAN 5장 'P84 정한 것').
//
//   npm run build:site  (= SP5 앱 파일 dist + 라이트 앱 파일 dist-lite → dist/lite) - 실제 사이트에 내보내는 워크플로가 이것으로 만든다.
//   SP5_ROUTE=1 vite build --mode emu → vite build --mode lite → node tools/merge-lite.mjs - 고르기 점검(inspect-lite)이 에뮬레이터 빌드로 같은 모양을 만든다.
//
// 빼는 것: sw.js(서비스 워커는 맨 위 '/sw.js' 하나 - 두 앱을 담는다, app/install) · 라이트 설치 정보·아이콘(설치 앱은 SP5와 하나 - 맨 위 manifest.json).
// 라이트 앱 파일이 SP5 사이트 자리('/lite/')로 만들어졌는지도 본다(옛 깃허브 페이지 판 LITE_TARGET=pages를 넣지 않게).
import { cpSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { basename, join } from 'node:path';

const FROM = 'dist-lite';
const TO = join('dist', 'lite');
const SKIP = new Set(['sw.js', 'manifest.json', 'manifest-lite.json']);
const SKIP_RE = /^icon-lite-.*\.png$/;

if (!existsSync(join('dist', 'index.html'))) {
  console.log('✘ dist/index.html이 없다 - 먼저 SP5 앱 파일(npm run build)');
  process.exit(1);
}
if (!existsSync(join(FROM, 'index.html'))) {
  console.log(`✘ ${FROM}/index.html이 없다 - 먼저 라이트 앱 파일(npx vite build --mode lite)`);
  process.exit(1);
}
const html = readFileSync(join(FROM, 'index.html'), 'utf8');
if (!html.includes('src="/lite/assets/') || !html.includes('href="/manifest.json"')) {
  console.log(`✘ ${FROM}가 SP5 사이트 자리('/lite/')로 만들어지지 않았다 - LITE_TARGET 없이 npx vite build --mode lite`);
  process.exit(1);
}
rmSync(TO, { recursive: true, force: true });
cpSync(FROM, TO, {
  recursive: true,
  filter: (src) => {
    const name = basename(src);
    // 맨 위(dist-lite 바로 아래) 파일만 거른다 - assets/ 안은 모두
    if (src.split(/[\\/]/).length !== FROM.split(/[\\/]/).length + 1) return true;
    return !SKIP.has(name) && !SKIP_RE.test(name);
  },
});
console.log(`✔ ${FROM} → ${TO} (서비스 워커·라이트 설치 정보 빼고)`);
