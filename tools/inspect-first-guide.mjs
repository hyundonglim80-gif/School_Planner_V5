// tools/inspect-first-guide.mjs - 👣 처음 쓰는 선생님께 안내 창 (P97 - PLAN 5장 'P97 정한 것').
//
//   npx firebase emulators:exec --only auth,firestore --project schoolplannerv3 "node tools/inspect-first-guide.mjs"
//   (이미 켜 둔 연습용 서버·개발 서버(npm run dev:emu, 5175)면 그냥 node tools/inspect-first-guide.mjs)
//
// 1) 그때 만든 새 계정(자료 없음) = 하루 화면 위에 저절로 뜬다 · 다섯 줄 · 다시 보지 않기 · '👣 시작 준비' 카드 한 줄
//    · PC 1400×900·휴대폰 360×640 모두 창 본문이 스크롤 없이 한 화면(창이 화면 안)
// 2) 체크하지 않고 닫기 = 다음에 열면 또 · 체크하고 닫기 = 다시 안 뜸
// 3) 설명서 첫 화면 '처음 안내 다시 보기' = 같은 창(다시 보지 않기 없이 '닫기') · 닫아도 기억 그대로
// 4) 자료가 있는 계정(새 계정에 일정 하나를 심는다 - seed 계정은 자료가 비어 있다) = 기억이 없어도 뜨지 않는다
// probe newPage는 안내 창을 닫아 둔 기기로 연다 - 여기만 firstGuide: true.
// ⚠️ 에뮬레이터만 건드린다.
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { approveNewAccount } from './lib/sp5Emu.mjs';
import { emulator, launch, newPage, open, report, sel, waitFor } from './lib/probe.mjs';

const r = report();
const browser = await launch();
const today = new Date().toISOString().slice(0, 10);
const GUIDE = sel('first-guide');

async function newAccount(tag) {
  const who = `new-${tag}-${Date.now().toString(36)}`;
  const made = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `${who}@example.com`, password: 'test1234', returnSecureToken: true }),
  });
  r.check(made.ok, `새 계정을 만든다 (${tag})`, made.status);
  if (made.ok) await approveNewAccount((await made.json()).localId, `${who}@example.com`);
  return who;
}

/** 창 본문이 스크롤 없이 다 들고, 창이 화면 안에 있나 */
async function fitsOneScreen(page) {
  return page.evaluate(() => {
    const box = document.querySelector('[data-first-guide]');
    const scroll = box?.closest('[data-scroll-lock]');
    const frame = box?.closest('[role="dialog"]') ?? scroll?.parentElement;
    if (!box || !scroll || !frame) return { ok: false, why: '창을 못 찾음' };
    const rect = frame.getBoundingClientRect();
    const over = scroll.scrollHeight - scroll.clientHeight;
    return {
      ok: over <= 1 && rect.top >= 0 && rect.bottom <= window.innerHeight + 1,
      why: `본문 넘침 ${over}px · 창 ${Math.round(rect.top)}~${Math.round(rect.bottom)} / 화면 ${window.innerHeight}`,
    };
  });
}

try {
  r.section('새 계정 PC 1400 - 저절로 뜬다 · 한 화면');
  const who = await newAccount('guide-pc');
  const A = await newPage(browser, { firstGuide: true });
  await open(A.page, `#/day/${today}`, { as: who });
  const shown = await waitFor(A.page.locator(GUIDE), 15000);
  r.check(shown, '처음 연 새 계정 = 안내 창이 저절로 뜬다');
  if (shown) {
    r.check((await A.page.locator(GUIDE).getAttribute('data-first-guide')) === 'auto', '저절로 연 창');
    r.check((await A.page.locator(sel('first-guide-item')).count()) === 5, '다섯 줄');
    r.check((await A.page.locator(sel('first-guide-off')).count()) === 1, '다시 보지 않기 체크 칸');
    r.check((await A.page.locator(sel('first-guide-ok')).textContent())?.trim() === '시작하기', "단추 '시작하기'");
    r.check(await waitFor(A.page.locator(sel('first-guide-start')), 5000), "'👣 시작 준비' 카드가 선 동안 그 카드를 가리키는 한 줄");
    r.check((await A.page.locator(sel('first-guide-item', 'search')).textContent()).includes('Ctrl+F'), 'PC 글 - 검색 Ctrl+F');
    const fit = await fitsOneScreen(A.page);
    r.check(fit.ok, `PC 1400×900 한 화면 (${fit.why})`);
    // 체크하지 않고 닫기 → 다음에 열면 또
    await A.page.locator(sel('first-guide-ok')).click();
    r.check(await waitFor(async () => (await A.page.locator(GUIDE).count()) === 0, 3000), '시작하기 = 닫힌다');
    r.check((await A.page.evaluate(() => localStorage.getItem('sp5-first-guide'))) === 'again', "체크 안 함 = 기억 'again'");
    r.check(await waitFor(A.page.locator(sel('start-card')), 5000), "닫으면 하루 화면 '👣 시작 준비' 카드");
    await A.page.reload();
    r.check(await waitFor(A.page.locator(GUIDE), 15000), '다시 열면 또 뜬다');
    await A.page.locator(sel('first-guide-off')).check();
    await A.page.keyboard.press('Escape');
    r.check(await waitFor(async () => (await A.page.locator(GUIDE).count()) === 0, 3000), 'ESC = 닫힌다');
    r.check((await A.page.evaluate(() => localStorage.getItem('sp5-first-guide'))) === 'off', "체크하고 닫기 = 기억 'off'");
    await A.page.reload();
    await A.page.locator(sel('session', 'signed-in')).waitFor({ timeout: 20000 });
    r.check(!(await waitFor(A.page.locator(GUIDE), 4000)), '다시 보지 않기 뒤 = 다시 열어도 뜨지 않는다');

    r.section('설명서 첫 화면 - 처음 안내 다시 보기');
    await A.page.locator(sel('header-help')).click();
    const again = A.page.locator(sel('help-guide-open'));
    r.check(await waitFor(again, 8000), "설명서 첫 화면 '처음 안내 다시 보기'");
    await again.click();
    r.check(await waitFor(A.page.locator(sel('first-guide', 'help')), 8000), '누르면 같은 안내 창 (설명서에서 연 창)');
    r.check((await A.page.locator(sel('first-guide-off')).count()) === 0, "설명서에서 연 창은 '다시 보지 않기' 없음");
    r.check((await A.page.locator(sel('first-guide-ok')).textContent())?.trim() === '닫기', "단추 '닫기'");
    await A.page.locator(sel('first-guide-ok')).click();
    r.check(await waitFor(async () => (await A.page.locator(GUIDE).count()) === 0, 3000), '닫는다');
    r.check((await A.page.evaluate(() => localStorage.getItem('sp5-first-guide'))) === 'off', '설명서에서 연 창은 기억을 바꾸지 않는다');
  }
  r.check(A.errors.length === 0, `처리하지 않은 오류 0 (${A.errors.join(' / ').slice(0, 200) || '없음'})`);
  await A.ctx.close();

  r.section('새 계정 휴대폰 360×640 - 한 화면 · 휴대폰 글');
  const who2 = await newAccount('guide-ph');
  const B = await newPage(browser, { width: 360, height: 640, isMobile: true, hasTouch: true, deviceScaleFactor: 2, firstGuide: true });
  await open(B.page, `#/day/${today}`, { as: who2 });
  if (await waitFor(B.page.locator(GUIDE), 15000)) {
    r.ok('휴대폰도 저절로 뜬다');
    r.check((await B.page.locator(sel('first-guide-item', 'add')).textContent()).includes('둥근'), '휴대폰 글 - 아래 둥근 ＋');
    r.check((await B.page.locator(sel('first-guide-item', 'help')).textContent()).includes('⋮ 메뉴'), '휴대폰 글 - ⋮ 메뉴 설명서');
    const fit = await fitsOneScreen(B.page);
    r.check(fit.ok, `휴대폰 360×640 한 화면 (${fit.why})`);
    if (process.env.SHOT) await B.page.screenshot({ path: process.env.SHOT.replace('.png', '-phone.png') });
  } else r.bad('휴대폰도 저절로 뜬다');
  await B.ctx.close();

  r.section('자료가 있는 계정(P97 전부터 쓰던 선생님) - 기억이 없어도 뜨지 않는다');
  const who3 = await newAccount('guide-old');
  const em = emulator();
  const uid3 = await em.signIn(`${who3}@example.com`);
  await setDoc(doc(em.db, 'spaces', `u_${uid3}`, 'items', 'insp_guide'), {
    kind: 'event',
    date: today,
    text: '점검 - 전부터 쓰던 일정',
    labelIds: [],
    order: 'Zz1',
    deletedAt: null,
    updatedAt: serverTimestamp(),
    v: 1,
    createdAt: Date.now(),
    authorId: uid3,
  });
  const C = await newPage(browser, { firstGuide: true });
  await open(C.page, `#/day/${today}`, { as: who3 });
  await waitFor(C.page.locator(sel('screen', 'day')), 10000);
  r.check(!(await waitFor(C.page.locator(GUIDE), 5000)), '일정이 있는 계정 = 뜨지 않는다');
  r.check((await C.page.evaluate(() => localStorage.getItem('sp5-first-guide'))) === null, '기억도 적지 않는다');
  await C.ctx.close();
} catch (e) {
  r.bad(`점검이 멈췄다: ${e.stack ?? e}`);
} finally {
  await browser.close();
  r.done();
  process.exit();
}
