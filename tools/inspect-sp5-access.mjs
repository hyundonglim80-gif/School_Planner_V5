// P65 SP5 사용 권한 흐름을 크롬으로: 승인 없는 새 계정 = 권한 화면 → 신청 → 관리자(?as=5) 안내·탭 점·승인 → 새 계정 화면이 저절로 열림 →
//   빼기 → 쓰던 화면이 곧바로 '⛔ SP5 사용 승인이 거절되었습니다' 권한 화면(P90) · 다시 열어도 '빠짐' · seed 계정은 그대로 · 기다리는 동안 이 기기에 신청 메일(P89-8 'sp5-asked' - SPL5 계정 칸 '승인됐는지 확인'), 들어오면 걷음. 끝나면 기다리는 신청이 남지 않는다(승인한 뒤 뺀다 - 다른 점검의 관리자 화면에 안내가 뜨지 않게).
//   npm run emu · npm run seed · npm run dev:emu 뒤에 node tools/inspect-sp5-access.mjs
import { launch, newPage, open, report, SITE, sel, waitFor } from './lib/probe.mjs';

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

const browser = await launch();
try {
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
} finally {
  await browser.close();
}
r.done();
process.exit(r.fail ? 1 : 0);
