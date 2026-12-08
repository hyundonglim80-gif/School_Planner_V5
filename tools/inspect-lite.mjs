// tools/inspect-lite.mjs - P66-1: SPL5(라이트 - 서버 없이 기기에만)를 실제 크롬에서 본다.
//
//   LITE_SITE가 없으면 라이트 개발 서버(vite --mode lite, 5176)를 스스로 띄우고 끝에 끈다. 연습용 서버(에뮬레이터)는 쓰지 않는다.
//   빌드로 보려면: npm run build:lite → npx vite preview --mode lite → LITE_SITE=http://localhost:4176/School_Planner_V5/ node tools/inspect-lite.mjs
//   주소는 깃허브 페이지 하위 경로 그대로(vite.config LITE_BASE - P66-4): 개발 서버도 http://localhost:5176/School_Planner_V5/
//
//   1) 로그인 없이 곧바로 '이 기기 사용자'로 열린다 · 서버를 부른 곳이 없다(콘솔 '[lite]' 0) · 밖으로 나간 요청 0
//      P68 첫 화면 '자료 백업' 안내 창: 열 때마다 뜬다 · 확인 = 또 뜬다 · ☁️ 드라이브 백업 켜기 = 백업 창 자동 백업 칸 · 다시 보지 않기 = 안 뜬다
//   2) 일정·메모·수업 과목·교사 유형(설정)을 쓰면 곧바로 화면에 → 새로고침해도 그대로(기기 사본 IndexedDB가 본 저장소)
//   3) 같은 브라우저의 다른 창은 새로고침 없이 따라온다(BroadcastChannel) · 지우기도
//   4) P66-2: 이름 SPL5·라이트 설치 정보 · 서버 기능(계정 칸·💬·일정 구글 캘린더·메모 🤖·관리자·서버 푸시·사본 다시 받기)이 없다 · 공휴일은 앱 안 표
//   5) P66-3: 브라우저 자료 지키기 요청 결과 · SP5 사용 신청 = SP5 사이트 · 옮길 파일(서버 없이 이 기기 자료) → 메모를 지우고 그 파일로 되살리기 · 드라이브 백업 띠(한 번도 안 했으면 곧바로 · 나중에)
//   6) P66-4 무료 사이트에 내보내는 앱 파일: 라이트 앱 파일을 만들어(dist-lite) 미리 보기(4176 - 깃허브 페이지처럼 응답 머리 없음)로 연다 -
//      하위 경로에서 열림 · 보안 규칙(<meta>) 위반 0·구글 로그인 도구 허락 · 설치 정보(상대 주소)·아이콘 · 서비스 워커 범위 = 하위 경로 · 담아 두고 끊긴 채 다시 열기
//      LITE_BUILT_SITE=주소면 그 주소를(만들지도 띄우지도 않는다 - 실제 깃허브 페이지도 된다) · SKIP_BUILT=1이면 건너뛴다
//   새 브라우저 창(Playwright context)마다 저장소가 비어 있어 되돌릴 자료가 없다.
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { launch, newPage, report, sel, waitFor } from './lib/probe.mjs';

const BASE = '/School_Planner_V5/'; // vite.config LITE_BASE
const LITE_SITE = process.env.LITE_SITE || `http://localhost:5176${BASE}`;
const BUILT_SITE = process.env.LITE_BUILT_SITE || `http://localhost:4176${BASE}`;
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
  r.check(await waitFor(page.locator(sel('lesson-card')).first(), 15000), '수업 칸이 뜬다');
  r.check(await page.evaluate(async () => (await indexedDB.databases()).some((d) => d.name === 'sp5-mirror-lite')), "기기 사본 'sp5-mirror-lite'를 연다");

  // P68 - 열 때마다 뜨고(다시 보지 않기 전까지) 창이 누르기를 막으므로 아래 점검 앞에서 '다시 보지 않기'로 닫는다
  r.section("첫 화면 '자료 백업' 안내 창 (P68)");
  const notice = page.locator(sel('lite-notice'));
  r.check(await waitFor(notice, 10000), '처음 열면 안내 창이 뜬다');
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

  await page.locator(sel('lesson-card', 1)).click();
  const lp = page.locator(sel('lesson-panel'));
  r.check(await waitFor(lp), '1교시 → 수정 칸');
  await lp.locator(sel('lesson-panel-subject')).fill('국어');
  await page.keyboard.press('Control+s');
  const subject1 = () => page.locator(`${sel('lesson-card', 1)} [data-lesson-subject]`).first().getAttribute('data-lesson-subject');
  r.check(await waitFor(async () => (await subject1()) === '국어'), "1교시 과목 '국어'");
  await page.keyboard.press('Escape');

  const banner = page.locator(sel('teacher-mode-banner'));
  if (await waitFor(banner, 3000)) {
    await page.locator(sel('banner-preset')).first().click();
    r.check(await waitFor(async () => (await banner.count()) === 0), '교사 유형 고르기 → 띠가 사라진다 (설정 문서)');
  } else r.bad('교사 유형 띠 (처음 쓰는 기기)');
  // 설정은 1초 뒤 적는다(data/settingsSync)
  await page.waitForTimeout(1500);

  r.section('새로고침 - 기기 사본에서 그대로');
  await page.reload();
  await page.locator(sel('session', 'signed-in')).waitFor({ timeout: 30000 });
  r.check(await waitFor(eventCard, 8000), '일정 카드가 남는다');
  r.check(await waitFor(page.locator(sel('entry-card', noteId))), '메모 카드가 남는다');
  r.check(await waitFor(async () => (await subject1()) === '국어'), "1교시 '국어'가 남는다");
  r.check(!(await waitFor(banner, 1500)), '교사 유형도 남는다 (띠가 다시 뜨지 않는다)');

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
  r.check(head.title === 'School Planner Lite v5' && head.manifest === `${BASE}manifest-lite.json`, `탭 이름·설치 정보 라이트 (${head.title} · ${head.manifest})`);
  r.check((await page.locator(sel('account')).count()) === 0, '계정 사진 칸(공유 그룹·대화·로그아웃) 없음');
  r.check((await page.locator(sel('header-chat')).count()) === 0, '머리줄 💬 대화 없음');
  await page.locator(sel('event-add')).click();
  // 앞에서 저장한 일정 칸도 오른쪽 칸 탭으로 남아 있다 - 보이는 칸(새 일정)만
  await page.locator(`${sel('event-text-input')}:visible`).waitFor({ timeout: 15000 });
  r.check(await waitFor(page.locator(`${sel('event-attr', 'calendar')}:visible`), 15000), '새 일정 칸 속성 줄');
  r.check((await page.locator(sel('event-attr', 'gcal')).count()) === 0, "일정 속성에 '구글 캘린더' 없음");
  await page.keyboard.press('Escape');
  await page.locator(sel('entry-card', noteId)).click();
  r.check(await waitFor(panel), '메모 칸');
  r.check((await page.locator(sel('note-claude-ask')).count()) === 0, '메모 🤖 Claude 요청 단추 없음');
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
  r.check((await page.locator(sel('sp5-apply')).getAttribute('href')) === 'https://schoolplanner-v5.web.app/', 'SP5 사용 신청 = SP5 사이트');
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

/** 6) P66-4 - 무료 사이트(깃허브 페이지)에 내보내는 앱 파일을 그 하위 경로로 연다 */
async function checkBuilt() {
  r.section('무료 사이트 앱 파일 - 하위 경로 · 보안 규칙 · 서비스 워커 (P66-4)');
  if (!process.env.LITE_BUILT_SITE && !(await up(BUILT_SITE, 500))) {
    const built = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--mode', 'lite', '--logLevel', 'warn'], { stdio: 'inherit' });
    if (built.status !== 0) return r.bad('라이트 앱 파일을 만들지 못했다 (vite build --mode lite)');
    const preview = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--mode', 'lite'], { stdio: 'ignore' });
    process.on('exit', () => preview.kill());
    if (!(await up(BUILT_SITE, 30000))) return r.bad('라이트 미리 보기(4176)가 30초 안에 뜨지 않았다');
  }
  const C = await litePage(browser);
  const { page, ctx } = C;
  // 보안 규칙 위반을 모은다(그리기 전부터) · 구글 로그인 도구는 밖에 나가지 않게 빈 글로 대신 준다
  await ctx.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  await ctx.route('https://accounts.google.com/gsi/client', (route) => route.fulfill({ contentType: 'text/javascript', body: 'window.__gsiStub = true;' }));
  await page.goto(BUILT_SITE + `#/day/${DAY}`);
  r.check(await waitFor(page.locator(sel('session', 'signed-in')), 30000), `${BUILT_SITE} 에서 로그인 없이 열린다`);
  r.check(await waitFor(page.locator(sel('lesson-card')).first(), 15000), '수업 칸이 뜬다 (앱 파일·글꼴을 하위 경로에서 받는다)');
  r.check(await waitFor(page.locator(sel('lite-notice')), 10000), "'자료 백업' 안내 창 - 나눠 받는 조각도 하위 경로에서 (P68)");
  const csp = await page.evaluate(() => document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content') ?? '');
  r.check(csp.includes("script-src 'self'") && csp.includes('https://accounts.google.com/gsi/client') && !csp.includes('frame-ancestors'), `보안 규칙 <meta> (${csp.slice(0, 60)}…)`);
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
  r.check(gsi, '보안 규칙이 구글 로그인 도구(accounts.google.com/gsi/client)를 막지 않는다');

  const res = await page.evaluate(async (base) => {
    const man = await (await fetch(`${base}manifest-lite.json`)).json();
    const at = (u) => new URL(u, new URL(`${base}manifest-lite.json`, location.href)).pathname;
    const icons = await Promise.all(man.icons.map(async (i) => (await fetch(new URL(i.src, new URL(`${base}manifest-lite.json`, location.href)))).ok));
    return { start: at(man.start_url), scope: at(man.scope), share: at(man.share_target.action), icons };
  }, BASE);
  r.check(
    res.start === BASE && res.scope === BASE && res.share === `${BASE}share-target` && res.icons.every(Boolean),
    `설치 정보가 하위 경로를 가리킨다 (시작 ${res.start} · 범위 ${res.scope} · 공유 ${res.share} · 아이콘 ${res.icons.filter(Boolean).length}/${res.icons.length})`,
  );
  const cdp = await ctx.newCDPSession(page);
  const man = await cdp.send('Page.getAppManifest');
  r.check(man.url.endsWith(`${BASE}manifest-lite.json`) && man.errors.length === 0, `크롬이 읽은 설치 정보 오류 없음 (${JSON.stringify(man.errors)})`);

  // 서비스 워커 - 범위 = 하위 경로, 앱이 이 판의 파일을 담는다(3초 뒤 'sp5-precache')
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  r.check(scope === new URL(BUILT_SITE).origin + BASE, `서비스 워커 범위 = 하위 경로 (${scope})`);
  const cached = async () =>
    page.evaluate(async (base) => {
      const keys = (await (await caches.open('sp5-app-v1')).keys()).map((q) => new URL(q.url).pathname);
      return { assets: keys.filter((p) => p.startsWith(`${base}assets/`)).length, top: keys.includes(base), outside: keys.filter((p) => !p.startsWith(base)).length };
    }, BASE);
  r.check(await waitFor(async () => { const c = await cached(); return c.assets > 50 && c.top; }, 30000), `이 판의 앱 파일을 담는다 (${JSON.stringify(await cached())})`);
  r.check((await cached()).outside === 0, '하위 경로 밖의 주소는 담지 않는다');
  await ctx.setOffline(true);
  await page.reload();
  r.check(await waitFor(page.locator(sel('session', 'signed-in')), 20000), '인터넷이 끊긴 채 다시 열어도 앱이 열린다');
  r.check(await waitFor(page.locator(sel('lesson-card')).first(), 15000), '끊긴 채 수업 칸');
  await ctx.setOffline(false);

  const violations = await page.evaluate(() => window.__csp);
  r.check(violations.length === 0, `보안 규칙 위반 0 (${violations.join(' / ') || '없음'})`);
  const outside = C.outside.filter((u) => !u.startsWith('https://accounts.google.com/gsi/client'));
  r.check(C.lite.length === 0 && outside.length === 0, `서버 부름·밖으로 나간 요청 0 (${[...C.lite, ...outside].slice(0, 5).join(' / ') || '없음'})`);
  r.check(C.errors.length === 0, `처리하지 않은 오류 0 (${C.errors.join(' / ').slice(0, 300) || '없음'})`);
}
