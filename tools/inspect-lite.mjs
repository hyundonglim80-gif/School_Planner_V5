// tools/inspect-lite.mjs - P66-1: SPL5(라이트 - 서버 없이 기기에만)를 실제 크롬에서 본다.
//
//   LITE_SITE가 없으면 라이트 개발 서버(vite --mode lite, 5176)를 스스로 띄우고 끝에 끈다. 연습용 서버(에뮬레이터)는 쓰지 않는다.
//   빌드로 보려면: npm run build:lite → npx vite preview --mode lite --port 4176 → LITE_SITE=http://localhost:4176/ node tools/inspect-lite.mjs
//
//   1) 로그인 없이 곧바로 '이 기기 사용자'로 열린다 · 서버를 부른 곳이 없다(콘솔 '[lite]' 0) · 밖으로 나간 요청 0
//   2) 일정·메모·수업 과목·교사 유형(설정)을 쓰면 곧바로 화면에 → 새로고침해도 그대로(기기 사본 IndexedDB가 본 저장소)
//   3) 같은 브라우저의 다른 창은 새로고침 없이 따라온다(BroadcastChannel) · 지우기도
//   새 브라우저 창(Playwright context)마다 저장소가 비어 있어 되돌릴 자료가 없다.
import { spawn } from 'node:child_process';
import { launch, newPage, report, sel, waitFor } from './lib/probe.mjs';

const LITE_SITE = process.env.LITE_SITE || 'http://localhost:5176/';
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
    if (protocol.startsWith('http') && hostname !== 'localhost' && hostname !== '127.0.0.1') made.outside.push(q.url().slice(0, 120));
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

  r.section('서버를 부르지 않는다');
  const lite = [...A.lite, ...B.lite];
  const outside = [...A.outside, ...B.outside];
  r.check(lite.length === 0, `서버를 부른 곳 0 (${[...new Set(lite)].join(' / ') || '없음'})`);
  r.check(outside.length === 0, `밖으로 나간 요청 0 (${[...new Set(outside)].slice(0, 5).join(' / ') || '없음'})`);
  r.check(A.errors.length === 0 && B.errors.length === 0, `처리하지 않은 오류 0 (${[...A.errors, ...B.errors].join(' / ').slice(0, 300) || '없음'})`);
} catch (e) {
  r.bad(`점검이 멈췄다: ${e?.stack ?? e}`);
} finally {
  await browser.close();
  r.done();
  process.exit();
}
