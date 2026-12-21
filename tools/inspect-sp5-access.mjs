// P65 SP5 사용 권한 흐름을 크롬으로: 승인 없는 새 계정 = 권한 화면 → 신청 → 관리자(?as=5) 안내·탭 점·승인 → 새 계정 화면이 저절로 열림 →
//   빼기 → 쓰던 화면이 곧바로 '⛔ SP5 사용 승인이 거절되었습니다' 권한 화면(P90) · 다시 열어도 '빠짐' · seed 계정은 그대로 · 기다리는 동안 이 기기에 신청 메일(P89-8 'sp5-asked' - SPL5 계정 칸 '승인됐는지 확인'), 들어오면 걷음. 끝나면 기다리는 신청이 남지 않는다(승인한 뒤 뺀다 - 다른 점검의 관리자 화면에 안내가 뜨지 않게).
//   승인 받기를 끈 동안(P102 src/domain/appSwitches SP5_APPROVAL = false)은 '누구나': 새 계정이 곧바로 껍데기 · 개인 공간 · 권한 문서를 쓰지 않음 ·
//   관리자 탭은 한 줄 · 로그인 화면에 '승인한 계정'·'SPL5로 쓰기'가 없다(SPL5를 고르기 전 기본 = 끔) · 이 기기에 SPL5 자료가 있으면 그렇다는 한 줄. 다시 켜면 위 승인 흐름을 본다.
//   P104: 슈퍼 관리자(?as=5) 관리자 탭 맨 위 'SPL5 쓰기' = 서버 설정 sharedConfig/appSwitches → 켜면 로그인 화면에 '로그인 없이 SPL5로 쓰기'(SPL5 자료 한 줄 대신) · 끄면 다시 없다. 끝에 그 문서를 걷는다.
//   npm run emu · npm run seed · npm run dev:emu 뒤에 node tools/inspect-sp5-access.mjs
import { emulatorAdmin, launch, newPage, open, report, SITE, sel, waitFor } from './lib/probe.mjs';
import { SP5_APPROVAL, SPL5_DEFAULT } from './lib/switches.mjs';
import { ownerDelete } from './lib/sp5Emu.mjs';

const r = report();
// 그림은 SHOTS_DIR이 있을 때만 (눈으로 볼 때)
const SHOT = process.env.SHOTS_DIR ? process.env.SHOTS_DIR + '/' : null;
const shot = (target, name) => (SHOT ? target.screenshot({ path: SHOT + name }) : null);
const who = `new-sp5-${Date.now().toString(36)}`;
const email = `${who}@example.com`;
const made = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password: 'test1234', returnSecureToken: true }),
});
const uid = (await made.json()).localId;
await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/schoolplannerv3/accounts:update', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
  body: JSON.stringify({ localId: uid, emailVerified: true }),
});

// 슈퍼 관리자가 고른 SPL5 켜기·끄기(P104)는 점검 앞뒤로 걷는다 - 고르기 전(기본값)에서 시작하고 다른 점검에 남기지 않는다
await ownerDelete('sharedConfig/appSwitches');
const browser = await launch();
try {
  if (!SP5_APPROVAL) await checkOpen();
  else await checkApproval();
  await checkSpl5Switch();
} finally {
  await browser.close();
  await ownerDelete('sharedConfig/appSwitches');
}
r.done();
process.exit(r.fail ? 1 : 0);

/** 승인 받기를 끈 동안 (P102) */
async function checkOpen() {
  const admin = emulatorAdmin();
  r.section('승인 받기를 끈 동안 - 새 계정이 곧바로 (P102)');
  const n = await newPage(browser);
  await n.page.goto(`${SITE}?as=${who}#/day/2026-11-30`);
  r.check(await waitFor(n.page.locator(sel('session', 'signed-in')), 20000), '승인 없는 새 계정이 곧바로 껍데기');
  r.check((await n.page.locator(sel('session', 'blocked')).count()) === 0, '권한 화면이 없다');
  r.check(await waitFor(async () => (await admin.get(`spaces/u_${uid}`)) !== null, 10000), '서버에 개인 공간을 만든다 (규칙이 받는다)');
  r.check((await admin.get(`sp5Access/${email}`)) === null, '권한 문서를 쓰지 않는다 (다시 켜면 개인 공간이 있어 기존 사용자)');
  r.check((await n.page.evaluate(() => localStorage.getItem('sp5-asked'))) === null, "이 기기에 기다리는 신청을 적지 않는다");
  await n.page.waitForTimeout(1500);
  r.check(n.errors.length === 0, `화면 오류 없음 ${n.errors.join(' | ')}`);
  await shot(n.page, 'sp5-open-new.png');
  await n.ctx.close();

  r.section('관리자 탭 - 누구나 쓴다는 한 줄 (P102)');
  const d = await newPage(browser);
  await open(d.page, '#/day/2026-11-30', { as: 5 });
  await d.page.waitForTimeout(1500);
  r.check(!(await d.page.locator(sel('toast')).allTextContents()).some((t) => t.includes('SP5 사용 신청')), '새 신청 안내가 뜨지 않는다');
  await d.page.evaluate(() => window.sp5.openWindow('settings', { tab: 'dev' }));
  r.check(await waitFor(d.page.locator(sel('sp5-open')), 8000), "'지금은 승인 받기를 꺼 두어 … 누구나' 한 줄");
  r.check((await d.page.locator(`${sel('sp5-access-section')}, ${sel('sp5-revoke')}, ${sel('sp5-grant')}, ${sel('sp5-pending-dot')}`).count()) === 0, '목록·빼기·권한 주기·탭 점이 없다');
  await shot(d.page.locator(sel('settings-window')), 'sp5-open-admin.png');
  r.check(d.errors.length === 0, `관리자 화면 오류 없음 ${d.errors.join(' | ')}`);
  await d.ctx.close();

  r.section('로그인 화면 (P102)');
  const l = await newPage(browser);
  // 연습용 서버 계정으로 저절로 들어가지 않게 로그인 서버를 막는다 (inspect-lite noAutoLogin과 같게)
  for (const host of ['127.0.0.1', 'localhost']) await l.ctx.route(`http://${host}:9099/**`, (route) => route.abort());
  await l.page.goto(SITE);
  r.check(await waitFor(l.page.locator(sel('login-google')), 20000), '로그인 화면');
  r.check((await l.page.locator(sel('open-lite')).count()) === 0 || SPL5_DEFAULT, "'로그인 없이 SPL5로 쓰기'가 없다 (SPL5를 쉰다)");
  r.check((await l.page.locator(sel('login-lite')).count()) === 0 || SPL5_DEFAULT, "'관리자가 승인한 계정' 줄이 없다");
  r.check((await l.page.locator(sel('login-lite-data')).count()) === 0, '이 기기에 SPL5 자료가 없으면 그 줄도 없다');
  // 이 기기에 SPL5 자료(라이트 사본 sp5-mirror-lite)가 있는 기기
  await l.page.evaluate(() => new Promise((done) => { const q = indexedDB.open('sp5-mirror-lite'); q.onsuccess = () => { q.result.close(); done(); }; q.onerror = () => done(); }));
  await l.page.reload();
  const liteLine = l.page.locator(sel('login-lite-data'));
  r.check(SPL5_DEFAULT || (await waitFor(liteLine, 10000)), "SPL5 자료가 있는 기기 = '그대로 있습니다 · 로그인하면 옮길지 묻습니다' 한 줄");
  await shot(l.page, 'sp5-open-login.png');
  r.check(l.errors.length === 0, `로그인 화면 오류 없음 ${l.errors.join(' | ')}`);
  await l.ctx.close();
}

/** 승인 받기를 켠 동안 (P65·P90) */
async function checkApproval() {
  r.section('승인 없는 새 계정 → 권한 화면');
  const n = await newPage(browser);
  await n.page.goto(`${SITE}?as=${who}#/day/2026-11-30`);
  const gate = n.page.locator(sel('session', 'blocked'));
  r.check(await waitFor(gate, 20000), '권한 화면이 뜬다');
  r.check((await gate.getAttribute('data-sp5-gate')) === 'none', '신청 전');
  r.check((await n.page.locator(sel('session', 'signed-in')).count()) === 0, '껍데기는 없다');
  await n.page.waitForTimeout(1500);
  r.check(n.errors.length === 0, `화면 오류 없음 ${n.errors.join(' | ')}`);
  await shot(n.page, 'sp5-gate-none.png');
  await n.page.locator(sel('sp5-note')).fill('3학년 담임입니다');
  await n.page.locator(sel('sp5-request')).click();
  r.check(await waitFor(n.page.locator(sel('sp5-gate', 'requested')), 8000), '신청하면 기다림으로');
  const asked = () => n.page.evaluate(() => localStorage.getItem('sp5-asked'));
  r.check(await waitFor(async () => (JSON.parse((await asked()) ?? '{}').email ?? '') === email, 3000), "이 기기에 기다리는 신청을 적는다 (P89-8 SPL5 '승인됐는지 확인')");
  await shot(n.page, 'sp5-gate-requested.png');

  r.section('관리자 - 안내·탭 점·승인');
  const d = await newPage(browser);
  await open(d.page, '#/day/2026-11-30', { as: 5 });
  r.check(
    await waitFor(async () => (await d.page.locator(sel('toast')).allTextContents()).some((t) => t.includes('SP5 사용 신청')), 10000),
    '관리자에게 신청 안내',
  );
  await d.page.evaluate(() => window.sp5.openWindow('settings', { tab: 'dev' }));
  r.check(await waitFor(d.page.locator(sel('sp5-pending-dot')), 8000), '관리자 탭에 점');
  r.check(((await d.page.locator(sel('settings-tab', 'dev')).textContent()) ?? '').trim() === '관리자', "탭 이름은 '관리자' 그대로");
  const row = d.page.locator(sel('sp5-row', email));
  r.check(await waitFor(row, 8000), '기다리는 신청 줄');
  r.check(((await row.textContent()) ?? '').includes('3학년 담임입니다'), '남긴 말이 보인다');
  await shot(d.page.locator(sel('settings-window')), 'sp5-admin.png');
  await d.page.locator(sel('sp5-approve', email)).click();
  await d.page.locator(sel('sp5-approved-toggle')).click();
  r.check(await waitFor(d.page.locator(`${sel('sp5-row', email)}[data-sp5-status="approved"]`), 8000), '승인된 사람으로 옮긴다 (펴면)');

  r.section('승인되면 저절로 열린다');
  r.check(await waitFor(n.page.locator(sel('session', 'signed-in')), 15000), '새 계정 화면이 저절로 껍데기로');
  r.check((await asked()) === null, '들어오면 기다리는 신청 표시를 걷는다');
  await n.page.waitForTimeout(2500);
  r.check(n.errors.length === 0, `화면 오류 없음 ${n.errors.join(' | ')}`);

  r.section('빼면 쓰던 화면이 곧바로 권한 화면으로 (P90)');
  d.dialogs.answer = true;
  await d.page.locator(sel('sp5-revoke', email)).click();
  r.check(await waitFor(d.page.locator(sel('sp5-closed-toggle')), 8000), '거절·뺀 사람 줄');
  r.check(await waitFor(n.page.locator(sel('sp5-gate', 'revoked')), 15000), "새로 열지 않아도 '빠짐' 권한 화면으로 바뀐다");
  r.check(((await n.page.locator(sel('sp5-gate-head')).textContent()) ?? '').includes('SP5 사용 승인이 거절되었습니다'), "'⛔ SP5 사용 승인이 거절되었습니다' 제목");
  r.check((await n.page.locator(sel('sp5-gate-status')).getAttribute('role')) === 'alert', '붉은 알림 상자 (role=alert)');
  r.check((await n.page.locator(sel('session', 'signed-in')).count()) === 0, '껍데기는 닫힌다');
  r.check(await waitFor(n.page.locator(sel('sp5-request')), 3000), '다시 신청할 수 있다');
  await shot(n.page, 'sp5-gate-revoked.png');
  await n.page.reload();
  r.check(await waitFor(n.page.locator(sel('sp5-gate', 'revoked')), 20000), "다시 열면 '빠짐' 권한 화면");
  r.check(d.errors.length === 0, `관리자 화면 오류 없음 ${d.errors.join(' | ')}`);
  await n.ctx.close();
  await d.ctx.close();

  r.section('기존 계정(seed)은 그대로');
  const t = await newPage(browser);
  await open(t.page, '#/day/2026-11-30');
  r.check(await waitFor(t.page.locator(sel('session', 'signed-in')), 5000), 'teacher 계정은 곧바로 껍데기');
  await t.ctx.close();
}

/** 슈퍼 관리자의 SPL5 켜기·끄기 (P104) - 관리자 탭 맨 위 → 서버 설정 → 로그인 화면 */
async function checkSpl5Switch() {
  const admin = emulatorAdmin();
  const switchOn = async () => (await admin.get('sharedConfig/appSwitches'))?.spl5On ?? null;
  r.section('슈퍼 관리자 - SPL5 켜기·끄기 (P104)');
  const d = await newPage(browser);
  await open(d.page, '#/day/2026-11-30', { as: 5 });
  await d.page.evaluate(() => window.sp5.openWindow('settings', { tab: 'dev' }));
  const box = d.page.locator(sel('spl5-switch'));
  r.check(await waitFor(box, 8000), "관리자 탭 맨 위 'SPL5 (라이트)' 구역");
  r.check((await box.getAttribute('data-spl5-switch')) === (SPL5_DEFAULT ? 'on' : 'off'), '고르기 전 = 기본값');
  await shot(d.page.locator(sel('settings-window')), 'spl5-switch-off.png');
  await box.locator('input[type="checkbox"]').click();
  r.check(await waitFor(async () => (await switchOn()) === !SPL5_DEFAULT, 8000), '누르면 곧바로 서버에 적는다');
  r.check((await admin.get('sharedConfig/appSwitches'))?.by === 'admin.schoolplanner@gmail.com', '적은 사람 = 슈퍼 관리자');
  r.check((await box.getAttribute('data-spl5-switch')) === (SPL5_DEFAULT ? 'off' : 'on'), '구역 표시가 따라 바뀐다');
  await shot(d.page.locator(sel('settings-window')), 'spl5-switch-on.png');

  // 로그인 화면(다른 기기)은 앱을 열 때 서버 설정을 읽는다
  const l = await newPage(browser);
  for (const host of ['127.0.0.1', 'localhost']) await l.ctx.route(`http://${host}:9099/**`, (route) => route.abort());
  await l.page.goto(SITE);
  r.check(await waitFor(l.page.locator(sel('login-google')), 20000), '다른 기기 로그인 화면');
  if (!SPL5_DEFAULT) {
    r.check(await waitFor(l.page.locator(sel('open-lite')), 8000), "켜면 '로그인 없이 SPL5로 쓰기'가 보인다");
    r.check((await l.page.evaluate(() => localStorage.getItem('sp5-spl5'))) === '1', '이 기기에 켜짐을 적는다 (다음에 열 때 맨 위 주소가 본다)');
    r.check((await l.page.locator(sel('login-lite-data')).count()) === 0, 'SPL5 자료 한 줄 대신');
    await shot(l.page, 'spl5-switch-login-on.png');
  }

  await d.page.waitForTimeout(900);
  await box.locator('input[type="checkbox"]').click();
  r.check(await waitFor(async () => (await switchOn()) === SPL5_DEFAULT, 8000), '다시 누르면 되돌린다');
  await l.page.reload();
  r.check(await waitFor(l.page.locator(sel('login-google')), 20000), '다시 연 로그인 화면');
  r.check(
    await waitFor(async () => (await l.page.evaluate(() => localStorage.getItem('sp5-spl5'))) === (SPL5_DEFAULT ? '1' : '0'), 8000),
    '다시 열면 서버 값을 따라 적는다',
  );
  r.check((await l.page.locator(sel('open-lite')).count()) === (SPL5_DEFAULT ? 1 : 0), "끄면 '로그인 없이 SPL5로 쓰기'가 다시 없다");
  r.check(d.errors.length === 0 && l.errors.length === 0, `화면 오류 없음 ${[...d.errors, ...l.errors].join(' | ')}`);
  await l.ctx.close();
  await d.ctx.close();
}
