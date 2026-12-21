// tools/lite-check.mjs - P66-1: SPL5(라이트) 앱 파일에 서버 SDK가 없나 (자동 검사 check - 틀리면 배포 멈춤).
//
//   npx vite build --mode lite && node tools/lite-check.mjs
//
// 라이트는 서버에 한 번도 닿지 않아야 비용이 0원이다(PLAN 5장 'P65·P66 정한 것' ②). vite.config.ts가 firebase/app·auth·firestore·messaging을
// src/lite의 빈 대신 것으로 바꾸는데, 누가 새 Firebase 모듈(예 firebase/storage·functions)을 부르면 그것은 바뀌지 않고 실린다.
// 그래서 dist-lite의 앱 프로그램 파일에 Firebase 서버 주소가 하나라도 있으면 틀린다. 고치는 법: 그 모듈도 LITE_ALIAS에 더하거나, LITE 갈래에서 부르지 않게.
// 예외 하나(P105): SPL5 켜기·끄기 공용 설정(sharedConfig - app/spl5Switch)을 SDK 없이 주소 하나로 읽는 것 - 열 때 한 번, 로그인 없이(무료 읽기 한도 안).
//   그 주소(ALLOWED_READ) 글자만 걷고 본다 - SDK는 서버 이름만 따로 적어 두므로 그대로 잡힌다.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// LITE_DIR = 다른 자리(옛 깃허브 페이지 판 - P84 LITE_TARGET=pages)
const DIR = `${process.env.LITE_DIR || 'dist-lite'}/assets`;
// Firebase SDK가 부르는 서버 주소 (Firestore·로그인·토큰·설치·푸시·저장소·함수)
const SERVER_MARKS = [
  'firestore.googleapis.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'firebaseinstallations.googleapis.com',
  'fcmregistrations.googleapis.com',
  'firebasestorage.googleapis.com',
  'cloudfunctions.net',
];

// 공용 설정 문서 읽기 주소 (src/app/spl5Switch SWITCH_URL과 같은 글자 - batchGet 하나)
const ALLOWED_READ = 'https://firestore.googleapis.com/v1/projects/schoolplannerv3/databases/(default)/documents:batchGet';

let files;
try {
  files = readdirSync(DIR).filter((f) => f.endsWith('.js'));
} catch {
  console.log(`✘ ${DIR}가 없다 - 먼저 npx vite build --mode lite`);
  process.exit(1);
}
if (files.length === 0) {
  console.log(`✘ ${DIR}에 앱 프로그램 파일이 없다`);
  process.exit(1);
}

const found = [];
for (const f of files) {
  const text = readFileSync(join(DIR, f), 'utf8').split(ALLOWED_READ).join('');
  for (const mark of SERVER_MARKS) if (text.includes(mark)) found.push(`${f}: ${mark}`);
}

if (found.length) {
  console.log('✘ SPL5(라이트) 앱 파일에 서버 SDK가 실렸다:');
  for (const line of found) console.log(`  ${line}`);
  process.exit(1);
}
console.log(`✔ SPL5(라이트) 앱 파일 ${files.length}개에 서버 SDK 없음`);
