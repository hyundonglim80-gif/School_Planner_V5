// tools/inspect-lite.mjs - P66-1: SPL5(라이트 - 서버 없이 기기에만)를 실제 크롬에서 본다.
//
//   LITE_SITE가 없으면 라이트 개발 서버(vite --mode lite, 5176)를 스스로 띄우고 끝에 끈다. 1)~5)는 연습용 서버(에뮬레이터)를 쓰지 않는다 - 6)은 SPL5 켜기·끄기를 연습용 서버에 적는다(P104).
//   빌드로 보려면: npm run build:lite → npx vite preview --mode lite → LITE_SITE=http://localhost:4176/lite/ node tools/inspect-lite.mjs
//   주소는 SP5 사이트 안 자리 그대로(vite.config LITE_BASE - P84 '/lite/'): 개발 서버도 http://localhost:5176/lite/
//
//   1) 로그인 없이 곧바로 '이 기기 사용자'로 열린다 · 서버를 부른 곳이 없다(콘솔 '[lite]' 0) · 밖으로 나간 요청 0
//      P89-1 처음 여는 기기 '어떻게 시작할까요?': 처음 = 뜬다(백업 안내 창은 그때 없다) · SP5 계정 = '/?sp5' · ✨ 처음 써 봐요 = 기억 · 자료가 있으면 묻지 않는다
//      P68 첫 화면 '자료 백업' 안내 창: 열 때마다 뜬다 · 확인 = 또 뜬다 · ☁️ 드라이브 백업 켜기 = 백업 창 자동 백업 칸 · 다시 보지 않기 = 안 뜬다
//   2) 일정·메모·수업 과목·교사 유형(설정)을 쓰면 곧바로 화면에 → 새로고침해도 그대로(기기 사본 IndexedDB가 본 저장소)
//   3) 같은 브라우저의 다른 창은 새로고침 없이 따라온다(BroadcastChannel) · 지우기도
//   4) P66-2: 이름 SPL5·라이트 설치 정보 · 서버 기능(계정 칸·💬·일정 구글 캘린더·메모 🤖·관리자·서버 푸시·사본 다시 받기)이 없다 · 공휴일은 앱 안 표
//   5) P66-3: 브라우저 자료 지키기 요청 결과 · SP5 로그인 = 같은 사이트 '/?sp5'(P84) · 옮길 파일(서버 없이 이 기기 자료) → 메모를 지우고 그 파일로 되살리기 · 드라이브 백업 띠(한 번도 안 했으면 곧바로 · 나중에)
//   6) P84 SP5 사이트에 내보내는 모양: SP5 에뮬레이터 앱 파일(고르기 켬 SP5_ROUTE=1) + 라이트 앱 파일(연습용 서버의 켜기·끄기를 읽음 SP5_SWITCH_EMU=1)을 dist/lite에 합쳐(tools/merge-lite)
//      SP5 미리 보기(4178 - 사이트와 같은 응답 머리)로 연다. SPL5 켜기·끄기(P104 슈퍼 관리자 - 서버 설정 sharedConfig/appSwitches)를 연습용 서버에 차례로 적으며 본다(끝에 걷는다):
//      6') 고르기 전(문서 없음 = src/domain/appSwitches SPL5_DEFAULT = 끔): 처음 오는 기기·옛 SPL5 기기(기억 'lite') = 맨 위 SP5 ·
//          '/lite/'를 열면 SP5로 넘어간다(# 그대로 · 기억 'sp5') · 서비스 워커 기억이 'lite'여도 SP5로 돌아온다 · SPL5 자료가 있는 기기 = 로그인 화면 한 줄.
//      6) 켬: '/lite/'를 곧바로 연 처음 기기 = SPL5(서버 설정을 읽어 이 기기에 '켜짐') · 보안 규칙 위반 0·구글 로그인 도구 허락 · 설치 정보 = SP5 것 하나 ·
//          서비스 워커 = 맨 위 하나(SPL5 파일·맨 위 문서 담기) · 다시 열면 맨 위가 곧바로 SPL5(SP5 앱 파일 받지 않음) · 끊긴 채 맨 위·/lite/ · SPL5가 서버에 묻는 것 = 켜기·끄기 하나 ·
//          맨 위 주소: 처음 오는 기기 = SP5 로그인 화면 + '로그인 없이 SPL5로 쓰기'(P84 '처음 = SPL5'는 P104에 걷었다) · 기억 'sp5' → 'SPL5로 쓰기' → 맨 위가 SPL5 · '?sp5'
//      6'') 끔: SPL5를 쓰던 기기가 다음에 열면 SP5로(?·# 그대로 · 기억·서비스 워커 기억 'sp5' · 자료 한 줄) · 그다음 '/lite/'는 그리기 전에 SP5로.
//      LITE_BUILT_SITE=주소면 그 주소를(만들지도 띄우지도 않는다 - 연습용 서버의 켜기·끄기를 읽는 이 모양 그대로 만든 것이어야 한다) · SKIP_BUILT=1이면 건너뛴다
//      1)~5)(라이트 개발 서버)는 그대로 돈다 - 다시 켤 때 라이트 앱이 그대로 되게.
//   새 브라우저 창(Playwright context)마다 저장소가 비어 있어 되돌릴 자료가 없다.
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { launch, newPage, report, sel, waitFor } from './lib/probe.mjs';
import { SPL5_DEFAULT } from './lib/switches.mjs';
import { ownerDelete, ownerWrite } from './lib/sp5Emu.mjs';
/** 수업 칸이 섰다 = 교시 카드 또는 시간표가 없는 날 한 줄 안내 (P93-7) */
const LESSONS_SHOWN = '[data-lesson-card], [data-lessons-no-timetable]';

const BASE = '/lite/'; // vite.config LITE_BASE (P84 - SP5 사이트 안)
const LITE_SITE = process.env.LITE_SITE || `http://localhost:5176${BASE}`;
/** SP5 사이트 맨 위 (P84 - 같은 주소에서 고른다) */
const BUILT_SITE = process.env.LITE_BUILT_SITE || 'http://localhost:4178/';
const DAY = '2027-09-06';
const r = report();

async function up(url, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      if ((await fetch(url)).ok) return true;
    } catch {
      /* 아직 */
    }
    await new Promise((res) => setTimeout(res, 500));
  }
  return false;
}

let server = null;
if (!process.env.LITE_SITE && !(await up(LITE_SITE, 500))) {
  // npx 없이 vite를 곧바로 (npx로 띄우면 끌 때 포트가 남는다 - PROBES.md)
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--mode', 'lite', '--port', '5176'], { stdio: 'ignore' });
  process.on('exit', () => server?.kill());
  if (!(await up(LITE_SITE, 60000))) {
    console.log('✘ 라이트 개발 서버가 60초 안에 뜨지 않았다');
    process.exit(1);
  }
}

/** 라이트 창 하나 - 서버를 부른 콘솔('[lite]')·밖으로 나간 요청을 센다 */
async function litePage(browser, ctx) {
  const made = ctx ? { ctx, page: await ctx.newPage(), errors: [] } : await newPage(browser);
  const { page } = made;
  if (ctx) page.on('pageerror', (e) => made.errors.push(String(e)));
  made.lite = [];
  made.outside = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && m.text().includes('[lite]')) made.lite.push(m.text().slice(0, 200));
  });
  page.on('request', (q) => {
    const { hostname, protocol } = new URL(q.url());
    if (protocol.startsWith('http') && hostname !== 'localhost' && hostname !== '127.0.0.1' && hostname !== new URL(BUILT_SITE).hostname) made.outside.push(q.url().slice(0, 120));
  });
  return made;
}

async function openLite(page, path = `#/day/${DAY}`) {
  // 개발 서버는 처음 열 때 모듈을 묶는다(1분 넘게 걸릴 수 있다 - PROBES.md)
  await page.goto(LITE_SITE + path, { timeout: 180000 });
  return waitFor(page.locator(sel('session', 'signed-in')), 30000);
}

const browser = await launch();
try {
  r.section('열기 - 로그인 없이');
  const A = await litePage(browser);
  const { page, ctx } = A;
  r.check(await openLite(page), '로그인 화면 없이 곧바로 하루 화면');
  r.check(await waitFor(page.locator(LESSONS_SHOWN).first(), 15000), '수업 칸이 뜬다');
  r.check(await page.evaluate(async () => (await indexedDB.databases()).some((d) => d.name === 'sp5-mirror-lite')), "기기 사본 'sp5-mirror-lite'를 연다");

  r.section("처음 여는 기기 '어떻게 시작할까요?' (P89-1)");
  const welcome = page.locator(sel('lite-welcome'));
  const notice = page.locator(sel('lite-notice'));
  r.check(await waitFor(welcome, 10000), "처음 열면 '어떻게 시작할까요?' 창이 뜬다");
  r.check((await notice.count()) === 0, '그때는 백업 안내 창이 없다');
  const welcomeSp5 = await page.locator(sel('lite-welcome-sp5')).getAttribute('href');
  r.check(welcomeSp5 === '/?sp5', `🔑 SP5 계정이 있어요 = 같은 사이트 '/?sp5' (${welcomeSp5})`);
  await page.locator(sel('lite-welcome-start')).click();
  r.check(await waitFor(async () => (await welcome.count()) === 0), '✨ 처음 써 봐요 → 닫힌다');
  r.check((await page.evaluate(() => localStorage.getItem('sp5-lite-welcome'))) === '1', '이 기기에 기억');
  r.check(!(await waitFor(notice, 2500)), '고른 그때는 백업 안내 창을 띄우지 않는다');

  // P68 - 열 때마다 뜨고(다시 보지 않기 전까지) 창이 누르기를 막으므로 아래 점검 앞에서 '다시 보지 않기'로 닫는다
  // P89-5: 처음 쓰는 기기는 '👣 시작 준비' 카드 - 카드가 선 동안 백업 안내 창은 쉬고(카드의 💾 드라이브 백업 단계가 대신), 닫은 뒤 다음에 열 때부터 P68
  r.section("'👣 시작 준비' 카드 (P89-5) · 첫 화면 '자료 백업' 안내 창 (P68)");
  const card = page.locator(sel('start-card'));
  r.check((await waitFor(card, 15000)) && (await card.getAttribute('data-start-card')) === 'teacher', "처음 쓰는 기기 = 하루 화면 '👣 시작 준비' 카드 (교사 유형부터)");
  r.check((await page.locator(sel('first-step', 'backup')).count()) === 1, "SPL5 카드에 '💾 드라이브 백업' 단계");
  await page.reload();
  r.check(await waitFor(card, 15000), '다음에 열어도 카드');
  r.check((await welcome.count()) === 0, "'어떻게 시작할까요?'는 다시 뜨지 않는다");
  r.check(!(await waitFor(notice, 2500)), '카드가 선 동안은 백업 안내 창이 쉰다');
  await page.locator(sel('first-steps-close')).click();
  r.check(await waitFor(async () => (await card.count()) === 0), '카드 닫기 → 사라진다');
  r.check(!(await waitFor(notice, 1500)), '닫은 그때도 백업 안내 창은 서지 않는다 (이번에 연 동안)');
  // 설정은 1초 뒤 적는다(data/settingsSync)
  await page.waitForTimeout(1500);
  await page.reload();
  r.check(await waitFor(notice, 15000), '닫은 뒤 다음에 열면 안내 창이 뜬다');
  r.check((await card.count()) === 0, "닫은 카드는 다시 뜨지 않는다 (설정 문서 - 교사 유형은 '(초등) 담임'으로 둠)");
  const noticeText = (await notice.textContent()) ?? '';
  r.check(
    (await notice.locator('li').count()) === 3 && noticeText.includes('이 기기(이 브라우저)에만') && !noticeText.includes('SP5'),
    `안내 세 줄 · SP5를 쓰라는 글 없음 (${noticeText.slice(0, 30)}…)`,
  );
  r.check((await page.locator(sel('lite-notice-backup')).count()) === 1 && (await page.locator(sel('lite-notice-off')).count()) === 1, "'☁️ 드라이브 백업 켜기' · '다시 보지 않기'");
  await page.locator(sel('lite-notice-ok')).click();
  r.check(await waitFor(async () => (await notice.count()) === 0), '확인 → 닫힌다');
  await page.reload();
  r.check(await waitFor(notice, 15000), '다시 열면 또 뜬다');
  await page.locator(sel('lite-notice-backup')).click();
  const autoBackup = page.locator('[data-settings-section="auto-backup"]');
  r.check((await waitFor(autoBackup, 8000)) && (await notice.count()) === 0, '☁️ 드라이브 백업 켜기 → 안내 창이 닫히고 백업 창');
  r.check(
    await waitFor(() => autoBackup.evaluate((el) => {
      const b = el.getBoundingClientRect();
      return b.top >= 0 && b.top < window.innerHeight;
    })),
    '드라이브 자동 백업 칸이 보인다',
  );
  await page.keyboard.press('Escape');
  await page.reload();
  r.check(await waitFor(notice, 15000), '다시 보지 않기를 체크하지 않았으면 또 뜬다');
  await page.locator(sel('lite-notice-off')).check();
  await page.locator(sel('lite-notice-ok')).click();
  r.check((await page.evaluate(() => localStorage.getItem('sp5-lite-notice-off'))) === '1', '다시 보지 않기 → 이 기기에 기억');
  await page.reload();
  await page.locator(sel('session', 'signed-in')).waitFor({ timeout: 30000 });
  r.check(!(await waitFor(notice, 2500)), '다시 보지 않기 뒤에는 열어도 뜨지 않는다');

  r.section('쓰기 - 곧바로 화면에');
  await page.locator(sel('event-add')).click();
  await page.locator(sel('event-text-input')).fill('라이트 점검 일정');
  await page.locator(sel('event-save')).click();
  const eventCard = page.locator(sel('event-card')).filter({ hasText: '라이트 점검 일정' });
  r.check(await waitFor(eventCard), '일정 저장 → 카드');

  await page.locator(sel('journal-add')).first().click();
  const panel = page.locator(sel('note-panel'));
  r.check(await waitFor(panel), '메모 + 추가 → 새 메모 칸');
  await page.keyboard.type('라이트 점검 메모');
  await page.keyboard.press('Control+s');
  r.check(await waitFor(async () => (await panel.getAttribute('data-note-panel')) === 'edit'), 'Ctrl+S → 수정 칸(저장됨)');
  const noteId = await panel.getAttribute('data-note-id');
  await page.keyboard.press('Escape');
  r.check(await waitFor(page.locator(sel('entry-card', noteId))), '메모 카드');
  // P89-1 - P89 전부터 쓰던 기기(고른 기억 없이 자료만): 묻지 않고 고른 것으로 적는다
  await page.evaluate(() => localStorage.removeItem('sp5-lite-welcome'));
  await page.reload();
  await page.locator(sel('session', 'signed-in')).waitFor({ timeout: 30000 });
  r.check(
    (await waitFor(async () => (await page.evaluate(() => localStorage.getItem('sp5-lite-welcome'))) === '1', 10000)) && (await page.locator(sel('lite-welcome')).count()) === 0,
    "SPL5 자료가 있는 기기 = '어떻게 시작할까요?'를 묻지 않고 고른 것으로 (P89-1)",
  );

  // 시간표가 없는 새 기기 = '이날만 적기'로 교시 칸을 편다 (P93-7)
  await page.locator(LESSONS_SHOWN).first().waitFor({ timeout: 30000 });
  if (await page.locator('[data-lessons-show-blank]').count()) await page.locator('[data-lessons-show-blank]').click();
  await page.locator(sel('lesson-card', 1)).click();
  const lp = page.locator(sel('lesson-panel'));
  r.check(await waitFor(lp), '1교시 → 수정 칸');
  await lp.locator(sel('lesson-panel-subject')).fill('국어');
  await page.keyboard.press('Control+s');
  const subject1 = () => page.locator(`${sel('lesson-card', 1)} [data-lesson-subject]`).first().getAttribute('data-lesson-subject');
  r.check(await waitFor(async () => (await subject1()) === '국어'), "1교시 과목 '국어'");
  await page.keyboard.press('Escape');
  // 화면 store는 곧바로, 기기 사본(IndexedDB) 적기는 뒤따른다 - 느린 자동 검사에서 곧바로 새로고침하면 적기 전에 끊겨
  // '남는다'가 틀렸다(12-14 #296 - 같은 커밋 다른 실행은 통과). 사본에 닿은 것을 보고 새로고침한다.
  const lessonOnDisk = () =>
    page.evaluate(
      () =>
        new Promise((done) => {
          const open = indexedDB.open('sp5-mirror-lite');
          open.onerror = () => done(false);
          open.onsuccess = () => {
            const db = open.result;
            try {
              const all = db.transaction('docs', 'readonly').objectStore('docs').getAll();
              all.onsuccess = () => {
                done(all.result.some((d) => d.coll === 'lessonDays' && JSON.stringify(d).includes('국어')));
                db.close();
              };
              all.onerror = () => (done(false), db.close());
            } catch {
              done(false);
              db.close();
            }
          };
        }),
    );
  r.check(await waitFor(lessonOnDisk, 10000), "1교시 '국어'가 기기 사본에 닿는다");

  // 교사 유형·시작 준비 닫기는 위 '👣 시작 준비' 카드 묶음에서 설정 문서에 적었다 (P89-5)

  r.section('새로고침 - 기기 사본에서 그대로');
  await page.reload();
  await page.locator(sel('session', 'signed-in')).waitFor({ timeout: 30000 });
  r.check(await waitFor(eventCard, 8000), '일정 카드가 남는다');
  r.check(await waitFor(page.locator(sel('entry-card', noteId))), '메모 카드가 남는다');
  r.check(await waitFor(async () => (await subject1()) === '국어'), "1교시 '국어'가 남는다");
  r.check(!(await waitFor(card, 1500)), "교사 유형·'시작 준비' 닫기도 남는다 (카드가 다시 뜨지 않는다)");

  r.section('다른 창이 따라온다 (같은 브라우저)');
  const B = await litePage(browser, ctx);
  r.check(await openLite(B.page), '둘째 창');
  r.check(await waitFor(B.page.locator(sel('event-card')).filter({ hasText: '라이트 점검 일정' })), '둘째 창도 같은 일정');
  await page.locator(sel('event-add')).click();
  await page.locator(sel('event-text-input')).fill('첫 창에서 더한 일정');
  await page.locator(sel('event-save')).click();
  r.check(await waitFor(B.page.locator(sel('event-card')).filter({ hasText: '첫 창에서 더한 일정' }), 5000), '첫 창에서 더한 일정이 새로고침 없이 둘째 창에');
  await eventCard.hover();
  await eventCard.locator(sel('event-delete')).click();
  r.check(await waitFor(async () => (await eventCard.count()) === 0), '첫 창에서 지움');
  r.check(
    await waitFor(async () => (await B.page.locator(sel('event-card')).filter({ hasText: '라이트 점검 일정' }).count()) === 0, 5000),
    '둘째 창에서도 사라진다',
  );

  r.section('서버 기능이 없다 · 이름 SPL5 (P66-2)');
  r.check((await page.locator(sel('app-name')).getAttribute('data-app-name')) === 'SPL5', '머리줄 이름 SPL5');
  const head = await page.evaluate(() => ({ title: document.title, manifest: document.querySelector('link[rel=manifest]')?.getAttribute('href') }));
  // 설치 정보는 SP5와 하나(P84 - 앱 파일은 맨 위 '/manifest.json', 개발 서버는 그 자리 안 같은 파일)
  r.check(head.title === 'School Planner Lite v5' && /^(\/lite)?\/manifest\.json$/.test(head.manifest ?? ''), `탭 이름 라이트·설치 정보 SP5와 하나 (${head.title} · ${head.manifest})`);
  // 계정 칸 = SP5와 같은 자리의 SPL5 것 (P87 - 구글 계정·다른 계정으로 바꾸기·로그아웃·SP5 로그인, 공유 그룹·대화는 없다)
  r.check(await waitFor(page.locator(sel('account')), 10000), '머리줄 계정 칸 (P87)');
  await page.locator(sel('account')).click();
  r.check(await waitFor(page.locator(sel('account-panel'))), '누르면 계정 판');
  r.check(
    (await page.locator(sel('account-groups')).count()) === 0 && (await page.locator(sel('account-chat')).count()) === 0,
    '계정 판에 공유 그룹·대화 없음',
  );
  const sp5Href = await page.locator(sel('account-sp5')).getAttribute('href');
  r.check(sp5Href === '/?sp5', `SP5 로그인 · 사용 신청 = 맨 위 '?sp5' (${sp5Href})`);
  r.check(
    /구글 계정으로 로그인|다른 계정으로 바꾸기/.test((await page.locator(sel('account-switch')).textContent()) ?? ''),
    '구글 계정 로그인·바꾸기 단추',
  );
  // 로그인한 것처럼(이 기기 메일만) - 로그아웃은 메일만 잊고 이 기기 자료(일정)는 그대로
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    localStorage.setItem('sp5-lite-google-email', 'probe@school.kr');
    window.dispatchEvent(new StorageEvent('storage', { key: 'sp5-lite-google-email', newValue: 'probe@school.kr' }));
  });
  r.check(await waitFor(page.locator('[data-account][data-account-google="on"]'), 5000), '구글 계정이 이어지면 계정 칸에 보인다');
  await page.locator(sel('account')).click();
  r.check((await page.locator(sel('account-email')).textContent())?.includes('probe@school.kr'), '계정 판에 메일');
  await page.locator(sel('logout')).click();
  r.check(await waitFor(page.locator('[data-account][data-account-google="off"]'), 5000), '로그아웃 → 구글 계정 연결 끊김');
  r.check((await page.evaluate(() => localStorage.getItem('sp5-lite-google-email'))) === null, '이 기기 구글 계정 메일을 지운다');
  // P89-8: 이 기기에서 SP5 신청을 기다리면(같은 사이트의 SP5 권한 화면이 적는다 - 개발 서버는 주소가 달라 손으로) 동그라미 점 + '승인됐는지 확인'
  await page.evaluate(() => {
    const v = JSON.stringify({ email: 'wait@school.kr', at: Date.now() });
    localStorage.setItem('sp5-asked', v);
    window.dispatchEvent(new StorageEvent('storage', { key: 'sp5-asked', newValue: v }));
  });
  r.check(await waitFor(page.locator(sel('sp5-asked-dot')), 5000), 'SP5 신청을 기다리면 계정 동그라미에 점');
  await page.locator(sel('account')).click();
  const askedLine = page.locator(`${sel('account-sp5')}[data-sp5-asked]`);
  r.check(await waitFor(askedLine, 3000), "계정 판 SP5 줄 = '승인됐는지 확인'");
  r.check(((await askedLine.textContent()) ?? '').includes('wait@school.kr'), '신청한 메일이 보인다');
  r.check((await askedLine.getAttribute('href')) === '/?sp5', '같은 SP5 로그인 주소');
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    localStorage.removeItem('sp5-asked');
    window.dispatchEvent(new StorageEvent('storage', { key: 'sp5-asked', newValue: null }));
  });
  r.check(await waitFor(async () => (await page.locator(sel('sp5-asked-dot')).count()) === 0, 5000), 'SP5에 들어가 걷으면 점도 사라진다');
  r.check(await waitFor(page.locator(sel('entry-card', noteId))), '이 기기 자료(메모)는 그대로');
  r.check((await page.locator(sel('header-chat')).count()) === 0, '머리줄 💬 대화 없음');
  await page.locator(sel('event-add')).click();
  // 앞에서 저장한 일정 칸도 오른쪽 칸 탭으로 남아 있다 - 보이는 칸(새 일정)만
  await page.locator(`${sel('event-text-input')}:visible`).waitFor({ timeout: 15000 });
  r.check(await waitFor(page.locator(`${sel('event-attr', 'calendar')}:visible`), 15000), '새 일정 칸 속성 줄');
  r.check((await page.locator(sel('event-attr', 'gcal')).count()) === 0, "일정 속성에 '구글 캘린더' 없음");
  // P89-4: SPL5는 서버 알림이 없다 - 알림을 맞추면 '앱을 열어 둔 동안만' 한 줄(켜기 단추 없음)
  await page.locator(`${sel('event-text-input')}:visible`).fill('라이트 23:50 알림');
  await page.locator(`${sel('quick-chip', 'time')}:visible`).click();
  r.check(await waitFor(page.locator('[data-push-hint="lite"]:visible'), 5000), "알림을 맞추면 'SPL5 알림은 앱을 열어 둔 동안만' 한 줄 (P89-4)");
  r.check((await page.locator('[data-push-hint-on]').count()) === 0, "SPL5에는 '이 기기 알림 켜기' 없음");
  await page.locator(`${sel('event-text-input')}:visible`).fill('');
  await page.keyboard.press('Escape');
  await page.locator(sel('entry-card', noteId)).click();
  r.check(await waitFor(panel), '메모 칸');
  await page.keyboard.press('Escape');
  await page.click(sel('more-menu'));
  await page.click(sel('menu-item', 'settings'));
  r.check(await waitFor(page.locator(sel('settings-window'))), '⋮ → 환경설정');
  const tabs = await page.locator(sel('settings-tab')).evaluateAll((els) => els.map((e) => e.dataset.settingsTab));
  r.check(!tabs.includes('dev'), `관리자 탭 없음 (${tabs.join()})`);
  await page.click(sel('settings-tab', 'notify'));
  r.check(await waitFor(page.locator('[data-settings-panel="notify"]')), '알림 탭');
  r.check((await page.locator(sel('push-alarm')).count()) === 0, '서버 푸시 알림(앱을 닫아도) 없음');
  await page.click(sel('settings-tab', 'app'));
  r.check(await waitFor(page.locator(sel('mirror-state'))), "앱 탭 '이 기기 자료'");
  r.check((await page.locator(sel('mirror-reset')).count()) === 0, "'이 기기 사본 다시 받기' 없음");

  r.section('지키기 · SP5로 옮기기 (P66-3)');
  const keepState = () => page.evaluate(() => document.querySelector('[data-storage-keep]')?.getAttribute('data-storage-keep') ?? null);
  r.check(await waitFor(async () => ['kept', 'not', 'unknown'].includes(await keepState()), 5000), `자료 지키기 요청 결과 (${await keepState()})`);
  r.check((await page.locator(sel('sp5-apply')).getAttribute('href')) === '/?sp5', "SP5 로그인 · 사용 신청 = 같은 사이트 맨 위 '?sp5' (P84)");
  const [moveDl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.locator(sel('sp5-move')).click()]);
  const moveFile = await moveDl.path();
  const moved = JSON.parse(readFileSync(moveFile, 'utf8'));
  const movedTexts = Object.values(moved.colls?.items ?? {}).map((d) => d.text);
  r.check(
    moved.sid === 'u_lite' && movedTexts.includes('라이트 점검 메모') && movedTexts.includes('첫 창에서 더한 일정') && !movedTexts.includes('라이트 점검 일정'),
    `옮길 파일 = 서버 없이 이 기기 자료 (${moved.sid} · ${movedTexts.join(' / ')} - 지운 일정 빠짐)`,
  );
  r.check(!!moved.colls?.lessonDays && !!moved.colls?.settings, `수업·설정도 담긴다 (${Object.keys(moved.colls ?? {}).join()})`);
  await page.keyboard.press('Escape');
  // 되살리기 - 메모를 지우고 그 파일로 (같은 SPL5 파일이라 묻지 않는다)
  const noteCard = page.locator(sel('entry-card', noteId));
  await page.goto(LITE_SITE + `#/day/${DAY}`);
  await noteCard.hover();
  await noteCard.locator(sel('entry-delete')).click();
  r.check(await waitFor(async () => (await noteCard.count()) === 0), '메모를 지움');
  await page.click(sel('more-menu'));
  await page.click(sel('menu-item', 'backup'));
  r.check(await waitFor(page.locator(sel('backup-window')), 8000), '⋮ → 백업 창');
  await page.locator(sel('restore-file')).setInputFiles(moveFile);
  await page.locator(sel('restore-run')).click();
  r.check(await waitFor(page.locator(sel('restore-result')), 20000), `되살리기 결과 (${(await page.locator(sel('restore-result')).textContent().catch(() => '')) ?? ''})`);
  await page.keyboard.press('Escape');
  r.check(await waitFor(noteCard, 8000), '지운 메모가 돌아온다');
  await page.keyboard.press('Escape');
  // 드라이브 자동 백업 띠 (■5) - 자료가 있고 한 번도 백업하지 않았으면 곧바로(SP5는 3일 밀린 뒤·PC만). '지금 백업'은 구글 창이라 누르지 않는다
  const backupBanner = page.locator(sel('auto-backup-banner'));
  r.check(await waitFor(backupBanner, 8000), '드라이브 백업 띠 - 한 번도 하지 않았으면 곧바로');
  await page.locator(sel('auto-backup-banner-later')).click();
  r.check(await waitFor(async () => (await backupBanner.count()) === 0), "'나중에' → 띠가 사라진다");
  // 공휴일은 앱 안 표 (서버 holidays를 읽지 않는다) - 2027-09 추석 셋
  await page.goto(LITE_SITE + '#/month/2027-09');
  r.check(
    await waitFor(async () => (await page.locator('[data-holiday-name="추석"]').count()) >= 3, 15000),
    `월간 2027-09 추석 셋 (${await page.locator('[data-holiday-name="추석"]').count()})`,
  );
  await page.goto(LITE_SITE + '#/month/2027-10');
  r.check(await waitFor(page.locator('[data-holiday-name="대체공휴일(한글날)"]').first(), 10000), '월간 2027-10 대체공휴일(한글날)');

  r.section('설명서 - 서버 기능 안내 · SPL5 항목 (P66-4)');
  await page.evaluate(() => window.sp5.openWindow('help', { topic: 'groups' }));
  r.check(await waitFor(page.locator(sel('help-detail', 'groups')), 8000), "설명서 '공유 그룹' 항목");
  r.check(await waitFor(page.locator(sel('help-server-only')), 3000), '서버 기능 항목 위에 SPL5에는 없다는 안내');
  await page.locator(`${sel('help-server-only')} ${sel('help-link', 'lite')}`).click();
  r.check(await waitFor(page.locator(sel('help-detail', 'lite')), 5000), "안내의 연결 → 'SPL5 (라이트)' 항목");
  r.check((await page.locator(sel('help-server-only')).count()) === 0, 'SPL5 항목에는 그 안내가 없다');
  await page.keyboard.press('Escape');

  r.section('서버를 부르지 않는다');
  const lite = [...A.lite, ...B.lite];
  const outside = [...A.outside, ...B.outside];
  r.check(lite.length === 0, `서버를 부른 곳 0 (${[...new Set(lite)].join(' / ') || '없음'})`);
  r.check(outside.length === 0, `밖으로 나간 요청 0 (${[...new Set(outside)].slice(0, 5).join(' / ') || '없음'})`);
  r.check(A.errors.length === 0 && B.errors.length === 0, `처리하지 않은 오류 0 (${[...A.errors, ...B.errors].join(' / ').slice(0, 300) || '없음'})`);

  if (!process.env.SKIP_BUILT) await checkBuilt();
} catch (e) {
  r.bad(`점검이 멈췄다: ${e?.stack ?? e}`);
} finally {
  await browser.close();
  r.done();
  process.exit();
}

/**
 * SP5 연습용 앱 파일은 연습용 서버에 계정이 있으면 스스로 로그인한다(data/emulator autoSignIn - 자동 검사는 seed를 넣는다).
 * 로그인 화면을 보는 묶음은 로그인 서버(9099)를 막아 사람이 처음 연 모습으로 (P84-1 - 자동 검사에서만 '?sp5'가 로그인된 하루 화면이었다)
 */
async function noAutoLogin(ctx) {
  for (const host of ['127.0.0.1', 'localhost']) await ctx.route(`http://${host}:9099/**`, (route) => route.abort());
}

/** 6) P84 - SP5 사이트에 내보내는 모양(SP5 맨 위 + SPL5 '/lite/')을 맨 위 주소로 연다 */
async function checkBuilt() {
  r.section('SP5 사이트 - 같은 주소에서 고르기 · 보안 규칙 · 서비스 워커 (P84)');
  if (!process.env.LITE_BUILT_SITE && !(await up(BUILT_SITE, 500))) {
    const vite = (args, env = {}) =>
      spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', ...args, '--logLevel', 'warn'], { stdio: 'inherit', env: { ...process.env, ...env } });
    // SP5는 에뮬레이터 앱 파일(운영 서버에 닿지 않게) + 고르기 켬 - 운영 앱 파일만 켜는 머리 표시(vite.config routeMeta)
    if (vite(['build', '--mode', 'emu'], { SP5_ROUTE: '1' }).status !== 0) return r.bad('SP5 앱 파일을 만들지 못했다 (SP5_ROUTE=1 vite build --mode emu)');
    // 라이트는 연습용 서버의 SPL5 켜기·끄기를 읽는다(P104 - 보안 규칙 <meta>에도 그 주소를 더한다, vite.config SP5_SWITCH_EMU)
    if (vite(['build', '--mode', 'lite'], { LITE_TARGET: '', SP5_SWITCH_EMU: '1' }).status !== 0) return r.bad('라이트 앱 파일을 만들지 못했다 (SP5_SWITCH_EMU=1 vite build --mode lite)');
    if (spawnSync(process.execPath, ['tools/merge-lite.mjs'], { stdio: 'inherit' }).status !== 0) return r.bad('dist/lite로 합치지 못했다 (tools/merge-lite)');
    // SP5 미리 보기 = 사이트와 같은 응답 머리(firebase.json 보안 규칙이 /lite/에도 붙는다)
    const preview = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', '4178'], { stdio: 'ignore' });
    process.on('exit', () => preview.kill());
    if (!(await up(BUILT_SITE, 30000))) return r.bad('SP5 미리 보기(4178)가 30초 안에 뜨지 않았다');
  }
  const origin = new URL(BUILT_SITE).origin;
  // SPL5 켜기·끄기(P104) = 연습용 서버 sharedConfig/appSwitches - 고르기 전(문서 없음 = 기본값) → 켬 → 끔 차례로 본다. 끝에 걷는다
  await setSwitch(null);
  try {
    if (!SPL5_DEFAULT) await checkBuiltClosed(origin);
    await setSwitch(true);
    await checkBuiltOpen(origin);
    await checkBuiltTurnOff(origin);
  } finally {
    await setSwitch(null);
  }
}

/** 연습용 서버의 SPL5 켜기·끄기 - null = 문서를 걷는다(고르기 전) */
async function setSwitch(on) {
  if (on === null) await ownerDelete('sharedConfig/appSwitches');
  else await ownerWrite('sharedConfig/appSwitches', { spl5On: on, by: 'inspect-lite' });
}

/** 6) 슈퍼 관리자가 SPL5를 켠 동안 (P84 → P104) */
async function checkBuiltOpen(origin) {
  r.section('SPL5를 켠 동안 - /lite/ · 보안 규칙 · 서비스 워커 · 맨 위 주소 (P84 · P104)');
  const C = await litePage(browser);
  const { page, ctx } = C;
  // 보안 규칙 위반을 모은다(그리기 전부터) · 구글 로그인 도구는 밖에 나가지 않게 빈 글로 대신 준다
  await ctx.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  await ctx.route('https://accounts.google.com/gsi/client', (route) => route.fulfill({ contentType: 'text/javascript', body: 'window.__gsiStub = true;' }));
  // SPL5가 서버에 묻는 것 = 켜기·끄기 하나 (연습용 서버 8080 - 라이트 앱 파일 SP5_SWITCH_EMU)
  const asked = [];
  page.on('request', (q) => {
    const u = new URL(q.url());
    if (u.port === '8080') asked.push(u.pathname);
  });
  // 즐겨찾기·설치 앱처럼 '/lite/'를 곧바로 여는 처음 기기
  await page.goto(`${origin}/lite/#/day/${DAY}`);
  r.check(await waitFor(page.locator(sel('session', 'signed-in')), 30000), "'/lite/'를 곧바로 연 처음 기기 = 로그인 없이 SPL5");
  const first = new URL(page.url());
  r.check(first.pathname === BASE && first.hash === `#/day/${DAY}`, `SPL5 자리 그대로 · 주소 뒤 # 그대로 (${first.pathname}${first.hash})`);
  r.check((await page.locator(sel('app-name')).getAttribute('data-app-name')) === 'SPL5', '머리줄 SPL5');
  r.check((await page.evaluate(() => localStorage.getItem('sp5-app'))) === 'lite', "이 기기 기억 'lite'");
  r.check(await waitFor(async () => (await page.evaluate(() => localStorage.getItem('sp5-spl5'))) === '1', 8000), "서버 설정을 읽어 이 기기에 '켜짐'을 적는다 (P104)");
  r.check(await waitFor(page.locator(LESSONS_SHOWN).first(), 15000), '수업 칸이 뜬다 (앱 파일·글꼴을 /lite/에서 받는다)');
  r.check(await waitFor(page.locator(sel('lite-welcome')), 10000), "'어떻게 시작할까요?' 창 - 나눠 받는 조각도 /lite/에서 (P89-1)");
  r.check((await page.locator(sel('lite-welcome-sp5')).getAttribute('href')) === '/?sp5', "🔑 SP5 계정이 있어요 = 맨 위 '/?sp5'");
  const csp = await page.evaluate(() => document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content') ?? '');
  r.check(
    csp.includes("script-src 'self'") && csp.split('https://accounts.google.com/gsi/client').length === 2 && !csp.includes('frame-ancestors'),
    `보안 규칙 <meta> - 구글 로그인 도구 한 번 (${csp.slice(0, 60)}…)`,
  );
  const gsi = await page.evaluate(
    () =>
      new Promise((done) => {
        const s = document.createElement('script');
        s.src = 'https://accounts.google.com/gsi/client';
        s.onload = () => done(window.__gsiStub === true);
        s.onerror = () => done(false);
        document.head.appendChild(s);
      }),
  );
  r.check(gsi, '보안 규칙(응답 머리 + <meta>)이 구글 로그인 도구를 막지 않는다');

  // 설치 정보 = SP5 것 하나 (설치 앱이 하나 - 맨 위에서 시작해 고른다)
  r.check((await page.evaluate(() => document.querySelector('link[rel=manifest]')?.getAttribute('href'))) === '/manifest.json', "설치 정보 줄 = 맨 위 '/manifest.json'");
  const man = await (await ctx.newCDPSession(page)).send('Page.getAppManifest');
  const manJson = JSON.parse(man.data || '{}');
  r.check(
    man.url === `${origin}/manifest.json` && man.errors.length === 0 && manJson.start_url === '/' && manJson.scope === '/',
    `크롬이 읽은 설치 정보 = SP5 하나 (시작 ${manJson.start_url} · 범위 ${manJson.scope} · 오류 ${JSON.stringify(man.errors)})`,
  );

  // 서비스 워커 = 맨 위 하나 - SPL5 파일과 맨 위 문서를 담는다(SP5 앱 파일은 담지 않는다)
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  r.check(scope === `${origin}/`, `서비스 워커 범위 = 맨 위 (${scope})`);
  const cached = async () =>
    page.evaluate(async () => {
      const keys = (await (await caches.open('sp5-app-v1')).keys()).map((q) => new URL(q.url).pathname);
      return {
        lite: keys.filter((p) => p.startsWith('/lite/assets/')).length,
        sp5: keys.filter((p) => p.startsWith('/assets/')).length,
        liteDoc: keys.includes('/lite/'),
        topDoc: keys.includes('/'),
      };
    });
  r.check(
    await waitFor(async () => {
      const c = await cached();
      return c.lite > 50 && c.liteDoc && c.topDoc;
    }, 30000),
    `SPL5 앱 파일·/lite/·맨 위 문서를 담는다 (${JSON.stringify(await cached())})`,
  );
  r.check((await cached()).sp5 === 0, 'SP5 앱 파일은 담지 않는다');
  const route = () => page.evaluate(async () => (await (await caches.open('sp5-route')).match('/__sp5-app'))?.text() ?? null);
  r.check(await waitFor(async () => (await route()) === 'lite', 5000), `서비스 워커도 이 기기 기억을 본다 (${await route()})`);

  // 다시 열기 - 맨 위 주소가 곧바로 SPL5로(서비스 워커 · SP5 앱 파일을 받지 않는다)
  const sp5Files = [];
  const watch = (q) => {
    const u = new URL(q.url());
    if (u.origin === origin && u.pathname.startsWith('/assets/')) sp5Files.push(u.pathname);
  };
  page.on('request', watch);
  await page.goto(BUILT_SITE + '#/month/2027-10');
  r.check(await waitFor(page.locator(sel('session', 'signed-in')), 30000), '맨 위 주소를 다시 열어도 SPL5');
  const again = new URL(page.url());
  r.check(again.pathname === BASE && again.hash === '#/month/2027-10', `곧바로 /lite/ · # 그대로 (${again.pathname}${again.hash})`);
  r.check(sp5Files.length === 0, `SP5 앱 파일을 받지 않는다 (${sp5Files.slice(0, 3).join(' / ') || '없음'})`);
  page.off('request', watch);

  // 끊긴 채 - 설치 앱은 맨 위에서 시작한다 (서버 설정을 못 읽으면 이 기기에 적어 둔 값)
  await ctx.setOffline(true);
  await page.goto(BUILT_SITE + `#/day/${DAY}`).catch(() => {});
  r.check(await waitFor(page.locator(sel('session', 'signed-in')), 20000), '인터넷이 끊긴 채 맨 위 주소를 열어도 SPL5가 열린다');
  await page.reload().catch(() => {});
  r.check(await waitFor(page.locator(sel('session', 'signed-in')), 20000), '끊긴 채 /lite/ 다시 열기');
  r.check(await waitFor(page.locator(LESSONS_SHOWN).first(), 15000), '끊긴 채 수업 칸');
  r.check(new URL(page.url()).pathname === BASE, `끊긴 채로는 SP5로 넘기지 않는다 (${new URL(page.url()).pathname})`);
  await ctx.setOffline(false);

  const violations = await page.evaluate(() => window.__csp);
  r.check(violations.length === 0, `보안 규칙 위반 0 (${violations.join(' / ') || '없음'})`);
  const outside = C.outside.filter((u) => !u.startsWith('https://accounts.google.com/gsi/client'));
  r.check(C.lite.length === 0 && outside.length === 0, `서버 부름·밖으로 나간 요청 0 (${[...C.lite, ...outside].slice(0, 5).join(' / ') || '없음'})`);
  const other = asked.filter((u) => !u.endsWith('/documents/sharedConfig/appSwitches'));
  r.check(asked.length > 0 && other.length === 0, `서버에 묻는 것은 SPL5 켜기·끄기 하나 (${asked.length}번 · 그 밖 ${other.slice(0, 3).join(' / ') || '없음'})`);
  r.check(C.errors.length === 0, `처리하지 않은 오류 0 (${C.errors.join(' / ').slice(0, 300) || '없음'})`);
  await ctx.close();

  r.section("맨 위 주소 - 처음 오는 기기 · 'SPL5로 쓰기' · '?sp5' (P104)");
  // 처음 오는 기기 = SP5 로그인 화면 + '로그인 없이 SPL5로 쓰기' (P84의 '처음 = SPL5'는 P104에 걷었다)
  const F = await newPage(browser);
  await noAutoLogin(F.ctx);
  await F.page.goto(BUILT_SITE);
  r.check(await waitFor(F.page.locator(sel('login-google')), 30000), '처음 오는 기기 = 맨 위에 SP5 로그인 화면');
  r.check(new URL(F.page.url()).pathname === '/', `SPL5로 넘어가지 않는다 (${new URL(F.page.url()).pathname})`);
  r.check(await waitFor(F.page.locator(sel('open-lite')), 10000), "'로그인 없이 SPL5로 쓰기'가 보인다 (서버 설정을 읽고)");
  r.check(F.errors.length === 0, `처리하지 않은 오류 0 (${F.errors.join(' / ').slice(0, 300) || '없음'})`);
  await F.ctx.close();

  // 기억 'sp5'(SP5로 들어온 기기) = SP5 - 로그인하지 않았으면 로그인 화면
  const D = await newPage(browser);
  await noAutoLogin(D.ctx);
  await D.ctx.addInitScript(() => {
    if (!localStorage.getItem('sp5-app')) localStorage.setItem('sp5-app', 'sp5');
  });
  await D.page.goto(BUILT_SITE);
  r.check(await waitFor(D.page.locator(sel('login-google')), 30000), "기억 'sp5' = 맨 위에 SP5 로그인 화면");
  r.check(new URL(D.page.url()).pathname === '/', `넘어가지 않는다 (${new URL(D.page.url()).pathname})`);
  await D.page.locator(`${sel('login-lite')} ${sel('open-lite')}`).click();
  r.check(await waitFor(D.page.locator(sel('session', 'signed-in')), 30000), "'로그인 없이 SPL5로 쓰기' → SPL5");
  r.check(
    new URL(D.page.url()).pathname === BASE && (await D.page.evaluate(() => localStorage.getItem('sp5-app'))) === 'lite',
    `/lite/ · 이 기기 기억 'lite' (${new URL(D.page.url()).pathname})`,
  );
  r.check(!(await waitFor(D.page.locator(sel('lite-welcome')), 2500)), "SP5에서 SPL5를 고른 기기는 '어떻게 시작할까요?'를 묻지 않는다 (P89-1)");
  // 다시 맨 위 - 머리 스크립트가 곧바로 '/lite/' (적어 둔 '켜짐' + 기억 'lite')
  await D.page.goto(BUILT_SITE + '#/week/2027-10-04');
  r.check(await waitFor(D.page.locator(sel('session', 'signed-in')), 30000), '고른 기기는 맨 위 주소가 SPL5');
  r.check(new URL(D.page.url()).pathname === BASE && new URL(D.page.url()).hash === '#/week/2027-10-04', `/lite/ · # 그대로 (${new URL(D.page.url()).pathname}${new URL(D.page.url()).hash})`);
  // SPL5의 'SP5 로그인' = '?sp5' - 기억이 'lite'여도 SP5 로그인 화면
  const notes = [];
  D.page.on('console', (m) => notes.push(`콘솔 ${m.type()}: ${m.text().slice(0, 160)}`));
  D.page.on('requestfailed', (q) => notes.push(`받기 실패: ${new URL(q.url()).pathname} ${q.failure()?.errorText ?? ''}`));
  D.page.on('framenavigated', (f) => f === D.page.mainFrame() && notes.push(`옮김: ${f.url()}`));
  await D.page.goto(`${origin}/?sp5`);
  const sp5Login = await waitFor(D.page.locator(sel('login-google')), 30000);
  r.check(sp5Login, "'?sp5' = 기억이 'lite'여도 SP5 로그인 화면");
  if (!sp5Login) {
    // 자동 검사(구글 크롬)에서만 틀렸다 - 그때 화면이 무엇이었는지 남긴다
    const seen = await D.page
      .evaluate(() => ({
        url: location.href,
        ready: document.readyState,
        sw: navigator.serviceWorker?.controller?.scriptURL ?? '없음',
        marks: [...document.querySelectorAll('[data-session],[data-login-lite],[data-sp5-access]')].map((e) => e.outerHTML.slice(0, 80)),
        root: document.getElementById('root')?.innerHTML.length ?? -1,
        text: document.body.innerText.slice(0, 200),
        scripts: performance.getEntriesByType('resource').filter((e) => /\.js$/.test(e.name)).length,
      }))
      .catch((e) => ({ 못읽음: String(e) }));
    console.log(`    화면: ${JSON.stringify(seen)}`);
    for (const n of notes.slice(0, 30)) console.log(`    ${n}`);
  }
  r.check(new URL(D.page.url()).pathname === '/', `넘어가지 않는다 - 서비스 워커도 (${new URL(D.page.url()).pathname})`);
  r.check(D.errors.length === 0, `처리하지 않은 오류 0 (${D.errors.join(' / ').slice(0, 300) || '없음'})`);
  await D.ctx.close();
}

/** 6'') SPL5를 쓰던 기기에서 슈퍼 관리자가 끄면 (P104) - 다음에 열 때 서버 설정을 읽고 SP5로 · 그다음부터는 그리기 전에 */
async function checkBuiltTurnOff(origin) {
  r.section('SPL5를 쓰던 기기 - 슈퍼 관리자가 끄면 다음에 열 때 SP5로 (P104)');
  const H = await newPage(browser);
  await noAutoLogin(H.ctx);
  await H.page.goto(`${origin}/lite/#/day/${DAY}`);
  r.check(await waitFor(H.page.locator(sel('session', 'signed-in')), 30000), '켠 동안 SPL5를 쓰는 기기');
  r.check(await waitFor(async () => (await H.page.evaluate(() => localStorage.getItem('sp5-spl5'))) === '1', 8000), "이 기기에 '켜짐'");
  r.check(await waitFor(() => H.page.evaluate(() => !!navigator.serviceWorker?.controller), 20000), '서비스 워커가 맨 위를 맡는다');
  const route = () => H.page.evaluate(async () => (await (await caches.open('sp5-route')).match('/__sp5-app'))?.text() ?? null);
  r.check(await waitFor(async () => (await route()) === 'lite', 5000), `서비스 워커 기억 'lite' (${await route()})`);
  await setSwitch(false);
  // 맨 위 주소로 다시 연다 - 서비스 워커·머리 스크립트는 적어 둔 '켜짐'대로 SPL5를 열고, SPL5가 서버 설정을 읽어 SP5로 넘긴다
  await H.page.goto(BUILT_SITE + '?again=1#/month/2027-10');
  r.check(await waitFor(H.page.locator(sel('login-google')), 30000), '꺼진 뒤 처음 열면 SP5 로그인 화면으로 넘어간다');
  const moved = new URL(H.page.url());
  r.check(moved.pathname === '/' && moved.search === '?again=1' && moved.hash === '#/month/2027-10', `맨 위 · 주소 뒤 ?·# 그대로 (${moved.pathname}${moved.search}${moved.hash})`);
  r.check((await H.page.evaluate(() => localStorage.getItem('sp5-spl5'))) === '0', "이 기기에 '꺼짐'을 적는다");
  r.check((await H.page.evaluate(() => localStorage.getItem('sp5-app'))) === 'sp5', "기억 'sp5'");
  r.check(await waitFor(async () => (await route()) === 'sp5', 5000), `서비스 워커 기억도 'sp5' (${await route()})`);
  r.check(await waitFor(H.page.locator(sel('login-lite-data')), 10000), "SPL5 자료는 그대로 - '로그인하면 옮길지 묻습니다' 한 줄");
  r.check((await H.page.locator(sel('open-lite')).count()) === 0, "'로그인 없이 SPL5로 쓰기'가 없다");
  // '/lite/'를 곧바로 열어도 - 적어 둔 '꺼짐'이라 그리기 전에 SP5로
  const drawn = [];
  H.page.on('console', (m) => m.text().includes('[lite]') && drawn.push(m.text()));
  await H.page.goto(`${origin}/lite/#/week/2027-10-04`);
  r.check(await waitFor(H.page.locator(sel('login-google')), 30000), "그다음 '/lite/'를 열면 SP5로");
  r.check(new URL(H.page.url()).pathname === '/' && new URL(H.page.url()).hash === '#/week/2027-10-04', `맨 위 · # 그대로 (${new URL(H.page.url()).pathname}${new URL(H.page.url()).hash})`);
  r.check(H.errors.length === 0, `처리하지 않은 오류 0 (${H.errors.join(' / ').slice(0, 300) || '없음'})`);
  await H.ctx.close();
}

/** 6') SPL5를 쉬는 동안 (P102 · P104 고르기 전 = 끔) - 맨 위 주소가 늘 SP5, '/lite/'·서비스 워커 기억 'lite'도 SP5로 */
async function checkBuiltClosed(origin) {
  r.section('SPL5를 쉬는 동안 - 맨 위 주소가 늘 SP5 · /lite/를 열어도 SP5로 (P102)');
  const route = (page) => page.evaluate(async () => ((await caches.has('sp5-route')) ? ((await (await caches.open('sp5-route')).match('/__sp5-app'))?.text() ?? null) : null));
  const memory = (page) => page.evaluate(() => localStorage.getItem('sp5-app'));
  const csp = async (ctx) =>
    ctx.addInitScript(() => {
      window.__csp = [];
      document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
    });

  // 처음 오는 기기 = SP5 (예전에는 SPL5로 넘겼다)
  const F = await newPage(browser);
  await noAutoLogin(F.ctx);
  await csp(F.ctx);
  await F.page.goto(BUILT_SITE + `#/day/${DAY}`);
  r.check(await waitFor(F.page.locator(sel('login-google')), 30000), '처음 오는 기기 = 맨 위에 SP5 로그인 화면');
  r.check(new URL(F.page.url()).pathname === '/', `SPL5로 넘어가지 않는다 (${new URL(F.page.url()).pathname})`);
  r.check((await F.page.locator(sel('open-lite')).count()) === 0, "'로그인 없이 SPL5로 쓰기'가 없다");
  r.check(await waitFor(async () => (await F.page.evaluate(() => localStorage.getItem('sp5-spl5'))) === '0', 8000), "서버 설정(고르기 전 = 끔)을 읽어 이 기기에 '꺼짐'을 적는다 (P104)");
  r.check((await memory(F.page)) === null, `이 기기 기억을 적지 않는다 (${await memory(F.page)})`);
  r.check((await F.page.evaluate(() => window.__csp)).length === 0, `보안 규칙 위반 0 (${(await F.page.evaluate(() => window.__csp)).join(' / ') || '없음'})`);
  r.check(F.errors.length === 0, `처리하지 않은 오류 0 (${F.errors.join(' / ').slice(0, 300) || '없음'})`);
  await F.ctx.close();

  // 옛 SPL5 기기 - 기억 'lite' · 그 기기의 SPL5 자료(라이트 사본)
  const G = await newPage(browser);
  await noAutoLogin(G.ctx);
  await G.ctx.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('sp5-app', 'lite');
    }
  });
  await G.page.goto(BUILT_SITE);
  r.check(await waitFor(G.page.locator(sel('login-google')), 30000), "옛 SPL5 기기(기억 'lite') = 맨 위에 SP5 로그인 화면");
  r.check(new URL(G.page.url()).pathname === '/', `넘어가지 않는다 (${new URL(G.page.url()).pathname})`);
  r.check(await waitFor(async () => (await memory(G.page)) === 'sp5', 5000), `SP5가 기억을 'sp5'로 바꾼다 (${await memory(G.page)})`);
  // '/lite/'를 곧바로 연다 (설치 앱·즐겨찾기) - 라이트 사본이 있는 기기로
  await G.page.evaluate(() => new Promise((done) => { const q = indexedDB.open('sp5-mirror-lite'); q.onsuccess = () => { q.result.close(); done(); }; q.onerror = () => done(); }));
  await G.page.evaluate(() => localStorage.setItem('sp5-app', 'lite'));
  await G.page.goto(`${origin}/lite/#/month/2027-10`);
  r.check(await waitFor(G.page.locator(sel('login-google')), 30000), "'/lite/'를 열면 SP5로 넘어간다");
  const moved = new URL(G.page.url());
  r.check(moved.pathname === '/' && moved.hash === '#/month/2027-10', `맨 위로 · 주소 뒤 # 그대로 (${moved.pathname}${moved.hash})`);
  r.check((await memory(G.page)) === 'sp5', `기억 'sp5' (${await memory(G.page)})`);
  r.check((await G.page.locator(sel('session', 'signed-in')).count()) === 0, 'SPL5 화면을 그리지 않는다');
  r.check(await waitFor(G.page.locator(sel('login-lite-data')), 10000), "SPL5 자료가 있는 기기 = '그대로 있습니다 · 로그인하면 옮길지 묻습니다'");

  // 서비스 워커 기억이 'lite'인 기기 (예전 SPL5 기기 - 맨 위 문서를 서비스 워커가 '/lite/'로 넘기던 것)
  r.check(await waitFor(() => G.page.evaluate(() => !!navigator.serviceWorker?.controller), 20000), '서비스 워커가 맨 위를 맡는다');
  await G.page.evaluate(async () => (await caches.open('sp5-route')).put('/__sp5-app', new Response('lite')));
  const hops = [];
  const hop = (f) => f === G.page.mainFrame() && hops.push(new URL(f.url()).pathname);
  G.page.on('framenavigated', hop);
  // 주소 뒤 #만 바꾸면 다시 열지 않는다 - 물음을 붙여 새로 연다
  await G.page.goto(BUILT_SITE + '?sw=1#/week/2027-10-04');
  r.check(await waitFor(G.page.locator(sel('login-google')), 30000), "서비스 워커 기억이 'lite'여도 SP5 로그인 화면으로 돌아온다");
  const back = new URL(G.page.url());
  r.check(back.pathname === '/' && back.search === '?sw=1' && back.hash === '#/week/2027-10-04', `끝은 맨 위 · 주소 뒤 ?·# 그대로 (${hops.join(' → ')} · ${back.search}${back.hash})`);
  r.check(await waitFor(async () => (await route(G.page)) === 'sp5', 5000), `서비스 워커 기억도 'sp5'로 (${await route(G.page)})`);
  G.page.off('framenavigated', hop);
  // 한 번 더 - 이제 곧바로 맨 위
  const again = [];
  const hop2 = (f) => f === G.page.mainFrame() && again.push(new URL(f.url()).pathname);
  G.page.on('framenavigated', hop2);
  await G.page.goto(BUILT_SITE);
  r.check(await waitFor(G.page.locator(sel('login-google')), 30000) && !again.includes('/lite/'), `다시 열면 '/lite/'를 거치지 않는다 (${again.join(' → ')})`);
  r.check(G.errors.length === 0, `처리하지 않은 오류 0 (${G.errors.join(' / ').slice(0, 300) || '없음'})`);
  await G.ctx.close();
}
