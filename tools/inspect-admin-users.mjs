// 👥 관리자 탭 '사용자' (P111)를 크롬으로: 슈퍼 관리자(?as=5) 환경설정 관리자 탭 → 목록(최근 접속·V5 없음 칩·거르개 칩) → 찾기 → ▶ 자세히(아이디) →
//   🚫 차단(묻는 창) → 그 계정 로그인 꺼짐·막힘 칩·'막힘' 칩 수 → 그 계정으로 로그인하면 거절(USER_DISABLED) → 차단 풀기 → 다시 로그인 됨.
//   함수는 함수 에뮬레이터 없이 - 앱이 부르는 함수 주소를 가로채 이 점검이 functions/index.js v5AdminUsers.run을 돌린다(로그인 표는 Auth 에뮬레이터로 확인 - inspect-reset과 같은 길).
//   npm run emu · npm run seed · npm run dev:emu 뒤에 node tools/inspect-admin-users.mjs   (SHOTS_DIR=폴더 - 그림을 남긴다)
import { createRequire } from 'node:module';
import { launch, newPage, open, report, sel, waitFor } from './lib/probe.mjs';

process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099';
process.env.GCLOUD_PROJECT ||= 'schoolplannerv3';

const r = report();
const SHOT = process.env.SHOTS_DIR ? process.env.SHOTS_DIR + '/' : null;
const DAY = '2026-12-22';
const FN_URL = 'http://127.0.0.1:5001/schoolplannerv3/asia-northeast3/v5AdminUsers';

const need = createRequire(new URL('../functions/package.json', import.meta.url));
const { v5AdminUsers } = await import('../functions/index.js');
const adminDb = need('firebase-admin/firestore').getFirestore();
const adminAuth = need('firebase-admin/auth').getAuth();

const stamp = Date.now().toString(36);
const target = { uid: `users-probe-${stamp}`, email: `users-probe-${stamp}@example.com`, password: 'test1234' };
const old = { uid: `users-probe-old-${stamp}`, email: `users-probe-old-${stamp}@example.com` };

/** 연습용 Auth에 비밀번호로 로그인 - 성공이면 '', 막히면 오류 글(USER_DISABLED 등) */
async function signIn(email, password) {
  const res = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const body = await res.json();
  return res.ok ? '' : String(body?.error?.message ?? res.status);
}

const calls = [];
async function route(rt) {
  const req = rt.request();
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
  if (req.method() === 'OPTIONS') return rt.fulfill({ status: 204, headers: cors });
  const reply = (status, body) => rt.fulfill({ status, headers: { ...cors, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try {
    const token = (req.headers().authorization ?? '').replace(/^Bearer /, '');
    const decoded = await adminAuth.verifyIdToken(token);
    const data = JSON.parse(req.postData() ?? '{}').data ?? {};
    calls.push(data.action);
    const result = await v5AdminUsers.run({ auth: { uid: decoded.uid, token: decoded }, data, rawRequest: { headers: req.headers() } });
    return reply(200, { result });
  } catch (e) {
    const err = e?.toJSON?.() ?? { status: 'INTERNAL', message: String(e?.message ?? e) };
    return reply(e?.httpErrorCode?.status ?? 500, { error: err });
  }
}

const browser = await launch();
try {
  r.section('심기');
  await adminAuth.createUser({ uid: target.uid, email: target.email, password: target.password, emailVerified: true, displayName: '점검 선생' });
  await adminAuth.createUser({ uid: old.uid, email: old.email, emailVerified: true });
  await adminDb.doc(`spaces/u_${target.uid}`).set({ kind: 'personal', ownerId: target.uid, members: { [target.uid]: 'owner' } });
  r.check((await signIn(target.email, target.password)) === '', '차단 전에는 로그인된다');

  r.section('PC 1400 - 관리자 탭 👥 사용자');
  const d = await newPage(browser, { deviceScaleFactor: SHOT ? 2 : 1 });
  await d.page.route(FN_URL, route);
  await open(d.page, `#/day/${DAY}`, { as: 5 });
  await d.page.evaluate(() => window.sp5.openWindow('settings', { tab: 'dev' }));
  const section = d.page.locator('[data-settings-section="users"]');
  r.check(await waitFor(section.locator('[data-users-section][data-users-loaded="true"]'), 15000), '구역을 열면 목록을 읽는다');
  // 개발 서버는 React StrictMode라 처음 그릴 때 두 번 부른다(앱 파일에서는 한 번) - 부른 것만 본다
  const lists = () => calls.filter((c) => c === 'list').length;
  r.check(lists() >= 1, `함수를 불렀다 (${calls.join(',')})`);
  const row = section.locator(sel('user-row', target.uid));
  r.check(await waitFor(row), '심은 계정 줄이 있다');
  r.check(((await row.textContent()) ?? '').includes(target.email), '줄에 메일(아이디)');
  r.check(((await row.locator(sel('user-ago')).textContent()) ?? '').startsWith('최근 접속 방금'), `최근 접속 '방금' (${await row.locator(sel('user-ago')).textContent()})`);
  const oldRow = section.locator(sel('user-row', old.uid));
  r.check(((await oldRow.textContent()) ?? '').includes('V5 없음'), "개인 공간이 없는 계정 = 'V5 없음' 칩");
  // '접속 기록 없음'은 부품 시험이 본다 - 연습용 Auth는 만든 때를 마지막 로그인으로 적는다
  r.check((await section.locator('[data-user-row] [data-user-block]').count()) > 0, '차단 단추가 있다');
  const superRow = section.locator('[data-user-row]').filter({ hasText: 'admin.schoolplanner@gmail.com' });
  r.check((await superRow.count()) === 1 && (await superRow.locator('[data-user-block]').count()) === 0, '슈퍼(나) 줄에는 차단 단추가 없다');
  if (SHOT) await section.screenshot({ path: SHOT + 'PC-관리자탭-사용자.png' });

  await section.locator(sel('user-search')).fill(`${stamp}@example`);
  r.check(await waitFor(async () => (await section.locator('[data-user-row]').count()) === 2), '찾기 - 심은 두 계정만');
  await section.locator(sel('user-search')).fill(target.email.toUpperCase());
  r.check(await waitFor(async () => (await section.locator('[data-user-row]').count()) === 1), '찾기는 대소문자를 가리지 않는다');
  await row.locator(sel('user-open', target.uid)).click();
  const detail = section.locator(sel('user-detail', target.uid));
  r.check(await waitFor(detail), '▶ 누르면 자세히');
  const detailText = (await detail.textContent()) ?? '';
  r.check(detailText.includes(target.uid) && detailText.includes('가입') && detailText.includes('마지막 로그인') && detailText.includes('메일·비밀번호'), '자세히 - 아이디·가입·마지막 로그인·로그인 방법');
  if (SHOT) await section.screenshot({ path: SHOT + 'PC-사용자-자세히.png' });

  r.section('차단');
  d.dialogs.answer = false;
  await row.locator(sel('user-block', target.uid)).click();
  await d.page.waitForTimeout(500);
  r.check(d.dialogs.seen.at(-1)?.includes('한 시간 안에'), '묻는 창 (열린 기기는 한 시간 안에)');
  r.check(!(await adminAuth.getUser(target.uid)).disabled, '취소하면 그대로');
  d.dialogs.answer = true;
  await row.locator(sel('user-block', target.uid)).click();
  r.check(await waitFor(section.locator(`[data-user-row="${target.uid}"][data-user-blocked="true"]`), 10000), "줄이 '막힘'으로");
  r.check((await adminAuth.getUser(target.uid)).disabled === true, '로그인 계정이 꺼졌다');
  r.check((await adminDb.doc(`v5UserBlocks/${target.uid}`).get()).data()?.by === 'admin.schoolplanner@gmail.com', '막은 사람 기록');
  r.check((await signIn(target.email, target.password)) === 'USER_DISABLED', '막힌 계정은 로그인이 거절된다');
  r.check(((await section.locator(sel('user-blocked-by')).textContent()) ?? '').includes('admin.schoolplanner@gmail.com'), '자세히에 막은 때·사람');
  await section.locator(sel('user-search')).fill('');
  await section.locator(sel('user-filter', 'blocked')).click();
  r.check(await waitFor(async () => (await section.locator(sel('user-row', target.uid)).count()) === 1 && (await section.locator(`[data-user-row][data-user-blocked="false"]`).count()) === 0), "'막힘' 칩 = 막힌 계정만");
  if (SHOT) await section.screenshot({ path: SHOT + 'PC-사용자-막힘.png' });

  r.section('차단 풀기');
  await section.locator(sel('user-unblock', target.uid)).click();
  r.check(await waitFor(async () => (await adminAuth.getUser(target.uid)).disabled === false, 10000), '로그인 계정이 다시 켜졌다');
  r.check((await signIn(target.email, target.password)) === '', '다시 로그인된다');
  r.check(!(await adminDb.doc(`v5UserBlocks/${target.uid}`).get()).exists, '막은 기록을 지웠다');
  await section.locator(sel('user-filter', 'all')).click();
  const before = lists();
  await section.locator(sel('user-reload')).click();
  r.check(await waitFor(async () => lists() === before + 1, 8000), '🔄 = 다시 읽기');
  r.check(await waitFor(section.locator(`[data-user-row="${target.uid}"][data-user-blocked="false"]`), 8000), '다시 읽어도 풀린 채');
  r.check(d.errors.length === 0, `화면 오류 없음 ${d.errors.join(' | ')}`);
  await d.ctx.close();

  r.section('휴대폰 390 - 줄이 넘치지 않는다');
  const m = await newPage(browser, { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: SHOT ? 3 : 1 });
  await m.page.route(FN_URL, route);
  await open(m.page, `#/day/${DAY}`, { as: 5 });
  await m.page.evaluate(() => window.sp5.openWindow('settings', { tab: 'dev' }));
  const ms = m.page.locator('[data-settings-section="users"]');
  r.check(await waitFor(ms.locator('[data-users-section][data-users-loaded="true"]'), 15000), '휴대폰도 목록을 읽는다');
  await ms.scrollIntoViewIfNeeded();
  const over = await ms.evaluate((box) => {
    const edge = box.getBoundingClientRect().right + 1;
    return [...box.querySelectorAll('[data-user-row] button')].filter((b) => b.getBoundingClientRect().right > edge).length;
  });
  r.check(over === 0, `단추가 칸 밖으로 넘치지 않는다 (${over})`);
  if (SHOT) await ms.screenshot({ path: SHOT + '휴대폰-사용자.png' });
  r.check(m.errors.length === 0, `화면 오류 없음 ${m.errors.join(' | ')}`);
  await m.ctx.close();
} catch (e) {
  r.bad(`점검이 멈췄다: ${e?.stack ?? e}`);
} finally {
  for (const u of [target, old]) {
    await adminAuth.deleteUser(u.uid).catch(() => {});
    await adminDb.doc(`v5UserBlocks/${u.uid}`).delete();
    await adminDb.recursiveDelete(adminDb.doc(`spaces/u_${u.uid}`));
  }
  await browser.close();
  r.done();
  process.exit(r.fail ? 1 : 0);
}
