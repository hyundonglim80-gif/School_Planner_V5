// tools/inspect-reset.mjs - P88-1 🧹 전체 초기화를 크롬으로 본다 (PLAN 6장 'P88' ■4).
//   1) SP5 - 그때 만든 새 계정(?as=new-…)에 자료를 심고 기기 셋(이 기기 두 탭 · 다른 기기)으로 연다
//      앱 탭 '⚠️ 위험 구역' → 창: '초기화'를 적어야 단추가 켜진다 · 끊긴 채 누르면 시작하지 않고 까닭 · 백업 파일 받기
//      → 전체 초기화 → 다시 열림 + 안내 · 서버의 개인 공간 아래가 모두 비고(Claude 요청의 턴까지) 알림 기기·공간 문서(표시)·공유 그룹은 남는다
//      · 설정은 처음 설정으로 · 이 기기 칸 설정은 지워지고 이어 주는 값은 남는다 · 같은 기기 다른 탭은 다시 열림 · 다른 기기는 비우고 다시 열림 + 안내
//      · 그 뒤 처음 들어온 기기는 비우지 않는다
//   2) SP5 🚪 탈퇴(P88-2) - 새 계정 + 친구 계정 · 내가 만든 그룹(친구가 구성원)·친구 그룹(내가 구성원, 내 글·친구 글)을 심고
//      창에 내 그룹·사람 수 · '탈퇴'를 적어야 켜짐 · 함수가 '로그인 5분 지남'으로 거절하면 '구글 로그인 다시 하고 탈퇴' → 다시 로그인 → 탈퇴
//      → 로그인 화면 + '탈퇴했습니다' · 서버에 내 것 0(개인 공간·내 그룹·친구 그룹의 내 칸·내 글·승인 기록·로그인 계정), 친구 것 그대로
//      · 친구 화면에서 내 그룹이 사라진다 · 같은 메일로 다시 오면 SP5 승인 화면(승인 받기를 끈 동안은 새 사용자처럼 곧바로 - P102)
//      함수는 함수 에뮬레이터 없이 - 앱이 부르는 함수 주소를 가로채 이 점검이 functions/index.js v5DeleteAccount.run을 돌린다(로그인 표는 Auth 에뮬레이터로 확인).
//      functions/node_modules가 있어야 한다(npm ci --prefix functions) · SKIP_LEAVE=1이면 건너뛴다
//   3) SPL5 - 이 기기 자료(본 저장소)를 지우고 다시 연다 · 구글 연결 기억은 남는다 · 같은 기기 다른 탭도 · '탈퇴할 것이 없다' 한 줄
//      (LITE_SITE가 없으면 라이트 개발 서버 5176을 스스로 띄우고 끝에 끈다 - inspect-lite와 같게 · SKIP_LITE=1이면 건너뛴다)
//
//   npm run emu · npm run seed · npm run dev:emu (켜 둔다) → node tools/inspect-reset.mjs
// ⚠️ 에뮬레이터만. 계정은 그때 만든 새 계정이라 되돌릴 자료가 없다(심은 그룹은 끝에 지운다).
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc } from 'firebase/firestore';
import { emulator, launch, newPage, open, report, restorer, sel, serverUntil, waitFor } from './lib/probe.mjs';
import { approveNewAccount } from './lib/sp5Emu.mjs';
import { SP5_APPROVAL } from './lib/switches.mjs';

const r = report();
const undo = restorer();
const DAY = '2026-10-08';

/** Auth 에뮬레이터에 새 계정 + 메일 확인 + SP5 승인 (inspect-initial-settings와 같게) */
async function makeAccount(tag) {
  const who = `new-${tag}-${Date.now().toString(36)}`;
  const email = `${who}@example.com`;
  const res = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'test1234', returnSecureToken: true }),
  });
  const body = await res.json();
  if (res.ok) await approveNewAccount(body.localId, email);
  return { who, email, uid: body.localId, ok: res.ok };
}

/** 화면 안 기기 사본 store에서 그 공간 문서 수 */
const mirrorCount = (page, sid, base = '/') =>
  page.evaluate(
    async ([s, b]) => {
      const { useMirror } = await import(window.__appModule(`${b}src/data/mirror/store.ts`));
      let n = 0;
      for (const [key, c] of Object.entries(useMirror.getState().colls)) if (key.startsWith(`${s}/`)) n += Object.keys(c.docs).length;
      return n;
    },
    [sid, base],
  );

/** 다시 열렸나 - 열기 전에 심은 표시가 사라지고 로그인한 껍데기가 다시 선다 */
async function markPage(page) {
  await page.evaluate(() => (window.__beforeReset = 1));
}
async function reloaded(page, ms = 60000) {
  const ok = await waitFor(async () => {
    try {
      return (await page.evaluate(() => window.__beforeReset)) === undefined;
    } catch {
      return false; // 다시 여는 중
    }
  }, ms);
  if (!ok) return false;
  return waitFor(page.locator(sel('session', 'signed-in')), 30000);
}
const local = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
const toast = (page, text) => page.locator('[data-toast]', { hasText: text });

const browser = await launch();
try {
  r.section('SP5 - 자료를 심은 새 계정');
  const acc = await makeAccount('reset');
  r.check(acc.ok, '새 계정을 만든다');
  const em = emulator('reset-user');
  const uid = await em.signIn(acc.email);
  const sid = `u_${uid}`;
  const at = (...p) => doc(em.db, 'spaces', sid, ...p);
  const tracked = (i, kind) => ({ kind, date: DAY, text: `초기화 점검 ${kind} ${i}`, labelIds: [], order: `a${String(i).padStart(3, '0')}`, createdAt: Date.now(), authorId: uid, deletedAt: null, v: 1, updatedAt: serverTimestamp() });
  for (let i = 0; i < 24; i++) await setDoc(at('items', `rn${i}`), tracked(i, 'note'));
  for (let i = 0; i < 3; i++) await setDoc(at('items', `re${i}`), tracked(i, 'event'));
  await setDoc(at('classes', 'c1'), { name: '초기화 점검 반', updatedAt: serverTimestamp(), v: 1 });
  await setDoc(at('settings', 'common'), { palette: 'forest', updatedAt: serverTimestamp(), v: 1 });
  await setDoc(at('pushTokens', 't1'), { token: 'reset-probe', updatedAt: serverTimestamp(), v: 1 });
  await setDoc(at('claudeRequests', 'r1'), { state: 'done', updatedAt: serverTimestamp() });
  await setDoc(at('claudeRequests', 'r1', 'turns', '1'), { n: 1 });
  // 내가 주인인 공유 그룹 - 전체 초기화는 건드리지 않는다
  const gid = `g_reset${Date.now().toString(36)}`;
  await setDoc(doc(em.db, 'spaces', gid), { kind: 'group', name: '초기화 점검 그룹', ownerId: uid, members: { [uid]: 'owner' }, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), v: 1 });
  await setDoc(doc(em.db, 'spaces', gid, 'items', 'g1'), tracked(0, 'event'));
  undo.add(async () => {
    await deleteDoc(doc(em.db, 'spaces', gid, 'items', 'g1'));
    await deleteDoc(doc(em.db, 'spaces', gid));
  });
  const initial = (await getDoc(doc(em.db, 'sharedConfig', 'initialSettings'))).data() ?? null;

  // 이 기기 두 탭 + 다른 기기
  const d1 = await newPage(browser);
  await open(d1.page, `#/day/${DAY}`, { as: acc.who });
  r.check(await waitFor(async () => (await mirrorCount(d1.page, sid)) >= 28, 15000), `이 기기가 자료를 받았다 (${await mirrorCount(d1.page, sid)})`);
  await d1.page.evaluate(() => {
    localStorage.setItem('sp5-memo-view', '{"state":{"view":"list"},"version":0}');
    localStorage.setItem('sp5_dim', '1');
  });
  const d1b = await d1.ctx.newPage();
  await open(d1b, `#/day/${DAY}`, { as: acc.who });
  const d2 = await newPage(browser);
  await open(d2.page, `#/day/${DAY}`, { as: acc.who });
  r.check(await waitFor(async () => (await mirrorCount(d2.page, sid)) >= 28, 15000), '다른 기기도 자료를 받았다');
  r.check(await waitFor(async () => (await local(d2.page, `sp5-wipe-seen-${uid}`)) === '', 10000), "다른 기기는 '표시 없음'을 봐 두었다");

  r.section('위험 구역 · 창');
  await d1.page.evaluate(() => window.sp5.openWindow('settings', { tab: 'app' }));
  const danger = d1.page.locator(sel('settings-section', 'danger'));
  r.check(await waitFor(danger, 8000), "앱 탭 맨 아래 '⚠️ 위험 구역'");
  r.check((await danger.locator(sel('open-full-reset')).count()) === 1, '🧹 전체 초기화 단추');
  await danger.locator(sel('open-full-reset')).click();
  const win = d1.page.locator(sel('full-reset'));
  r.check(await waitFor(win, 8000), '전체 초기화 창');
  const go = d1.page.locator(sel('full-reset-go'));
  r.check(await go.isDisabled(), '적기 전에는 단추가 꺼져 있다');
  await d1.page.locator(sel('full-reset-word')).fill('초기');
  r.check(await go.isDisabled(), "'초기'만으로는 꺼져 있다");
  await d1.page.locator(sel('full-reset-word')).fill('초기화');
  r.check(await go.isEnabled(), "'초기화'를 적으면 켜진다");
  const href = await d1.page.locator(`${sel('full-reset-google')} a`).getAttribute('href');
  r.check(href?.startsWith('https://drive.google.com/') === true, `구글 자료 안내 + 드라이브 링크 (${href})`);

  const [download] = await Promise.all([d1.page.waitForEvent('download', { timeout: 20000 }), d1.page.locator(sel('full-reset-backup')).click()]);
  const name = download.suggestedFilename();
  r.check(/초기화_전_백업|download/.test(name), `먼저 백업 파일 받기 (${name})`);
  r.check(await waitFor(d1.page.locator(sel('full-reset-backed-up'))), '받았다는 표시');

  // 끊긴 채 누르면 시작하지 않는다
  await d1.ctx.setOffline(true);
  await go.click();
  r.check(await waitFor(d1.page.locator(sel('full-reset-error'), { hasText: '인터넷 연결이 없습니다' })), '끊긴 채 누르면 시작하지 않고 까닭을 보인다');
  r.check((await serverUntil(() => getDocs(collection(em.db, 'spaces', sid, 'items')), (s) => s.size === 27, 2000)).size === 27, '서버 자료는 그대로');
  await d1.ctx.setOffline(false);
  r.check(((await go.textContent()) ?? '').includes('다시 하기'), "단추가 '다시 하기'");

  r.section('전체 초기화');
  for (const p of [d1.page, d1b, d2.page]) await markPage(p);
  await go.click();
  r.check(await reloaded(d1.page), '다 지우면 다시 열린다');
  r.check(await waitFor(toast(d1.page, '전체 초기화를 마쳤습니다'), 8000), '안내: 전체 초기화를 마쳤습니다');

  const size = async (...p) => (await getDocs(collection(em.db, 'spaces', sid, ...p))).size;
  for (const c of ['items', 'classes', 'claudeRequests']) r.check((await size(c)) === 0, `서버 ${c} 0`);
  r.check((await size('claudeRequests', 'r1', 'turns')) === 0, 'Claude 요청 아래 턴도 0');
  r.check((await size('pushTokens')) === 1, '알림 기기는 남는다');
  const space = (await getDoc(doc(em.db, 'spaces', sid))).data();
  r.check(space?.kind === 'personal' && typeof space.wipeId === 'string' && space.wipeId.length > 10, '공간 문서는 남고 표시(wipeId)가 적혔다');
  const wipeId = space?.wipeId;
  r.check((await getDoc(doc(em.db, 'spaces', gid))).exists() && (await getDocs(collection(em.db, 'spaces', gid, 'items'))).size === 1, '공유 그룹과 그 자료는 그대로');
  const common = await serverUntil(
    async () => (await getDoc(at('settings', 'common'))).data() ?? null,
    () => true,
    1000,
  );
  const wantPalette = initial?.common?.palette ?? 'default';
  r.check((common?.palette ?? 'default') === wantPalette, `설정은 처음 설정으로 (색 테마 ${common?.palette ?? '기본'} = ${wantPalette})`);
  r.check((await d1.page.evaluate(() => document.documentElement.getAttribute('data-palette') ?? 'default')) !== 'forest', '화면도 옛 색 테마가 아니다');

  r.check((await local(d1.page, 'sp5-memo-view')) === null && (await local(d1.page, 'sp5_dim')) === null, '이 기기 칸 설정은 지워졌다');
  r.check((await local(d1.page, 'sp5-settings-owner')) === uid, '설정 주인(이어 주는 값)은 남는다');
  r.check((await local(d1.page, `sp5-wipe-seen-${uid}`)) === wipeId, '이 기기는 제 표시를 봐 두었다 (두 번 비우지 않는다)');
  r.check(await waitFor(async () => (await mirrorCount(d1.page, sid)) === 0, 8000), `이 기기 사본 0 (${await mirrorCount(d1.page, sid)})`);
  r.check(
    await waitFor(async () => d1.page.evaluate(async (g) => (await import(window.__appModule('/src/data/spaceChoice.ts'))).useMySpaces.getState().groups.some((x) => x.id === g), gid), 10000),
    '공유 그룹은 내 그룹 목록에 그대로',
  );

  r.section('같은 기기 다른 탭 · 다른 기기');
  r.check(await reloaded(d1b, 20000), '같은 기기 다른 탭은 다시 열린다');
  r.check(await waitFor(async () => (await mirrorCount(d1b, sid)) === 0, 8000), '그 탭 사본도 0');
  r.check(await reloaded(d2.page, 30000), '다른 기기는 표시를 보고 비운 뒤 다시 열린다');
  r.check(await waitFor(toast(d2.page, '다른 기기에서 전체 초기화'), 8000), '안내: 다른 기기에서 전체 초기화를 해서 이 기기의 자료도 비웠습니다');
  r.check(await waitFor(async () => (await mirrorCount(d2.page, sid)) === 0, 8000), '다른 기기 사본 0');
  r.check((await local(d2.page, `sp5-wipe-seen-${uid}`)) === wipeId, '다른 기기도 표시를 봐 두었다');
  const d3 = await newPage(browser);
  await open(d3.page, `#/day/${DAY}`, { as: acc.who });
  await d3.page.evaluate(() => (window.__beforeReset = 1));
  r.check(await waitFor(async () => (await local(d3.page, `sp5-wipe-seen-${uid}`)) === wipeId, 10000), '그 뒤 처음 들어온 기기는 표시를 적어만 둔다');
  await d3.page.waitForTimeout(1500);
  r.check((await d3.page.evaluate(() => window.__beforeReset)) === 1 && (await toast(d3.page, '다른 기기에서').count()) === 0, '처음 들어온 기기는 비우지도 다시 열지도 않는다');
  for (const x of [d1, d2, d3]) r.check(x.errors.length === 0, `화면 오류 0 (${x.errors.slice(0, 2).join(' / ')})`);
  await Promise.all([d1.ctx.close(), d2.ctx.close(), d3.ctx.close()]);

  if (process.env.SKIP_LEAVE !== '1') await leaveSection();
  if (process.env.SKIP_LITE !== '1') await liteSection();
} catch (e) {
  r.bad(`점검이 멈췄다: ${e?.stack ?? e}`);
} finally {
  await undo.run();
  await browser.close();
  r.done();
  process.exit();
}

// ── 🚪 탈퇴 (P88-2) ──
async function leaveSection() {
  r.section('SP5 - 🚪 탈퇴');
  process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8080';
  process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099';
  process.env.GCLOUD_PROJECT ||= 'schoolplannerv3';
  const { v5DeleteAccount } = await import('../functions/index.js');
  const need = createRequire(new URL('../functions/package.json', import.meta.url));
  const adminDb = need('firebase-admin/firestore').getFirestore();
  const adminAuth = need('firebase-admin/auth').getAuth();
  const FieldValue = need('firebase-admin/firestore').FieldValue;
  const FN_URL = 'http://127.0.0.1:5001/schoolplannerv3/asia-northeast3/v5DeleteAccount';

  const me = await makeAccount('leave');
  const friend = await makeAccount('leavefr');
  r.check(me.ok && friend.ok, '새 계정 둘 (나·친구)');
  const sid = `u_${me.uid}`;
  const stamp = Date.now().toString(36);
  const myGroup = `g_leave${stamp}`;
  const frGroup = `g_leavefr${stamp}`;
  const tracked = (i) => ({ kind: 'note', date: DAY, text: `탈퇴 점검 메모 ${i}`, labelIds: [], order: `a${i}`, createdAt: Date.now(), authorId: me.uid, deletedAt: null, v: 1, updatedAt: FieldValue.serverTimestamp() });
  await adminDb.doc(`spaces/${sid}`).set({ kind: 'personal', ownerId: me.uid, members: { [me.uid]: 'owner' }, updatedAt: FieldValue.serverTimestamp() });
  for (let i = 0; i < 3; i++) await adminDb.doc(`spaces/${sid}/items/ln${i}`).set(tracked(i));
  await adminDb.doc(`spaces/u_${friend.uid}`).set({ kind: 'personal', ownerId: friend.uid, members: { [friend.uid]: 'owner' }, updatedAt: FieldValue.serverTimestamp() });
  const group = (name, owner, member) => ({ kind: 'group', name, ownerId: owner, members: { [owner]: 'owner', [member]: 'member' }, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), v: 1 });
  await adminDb.doc(`spaces/${myGroup}`).set(group('탈퇴 점검 내 그룹', me.uid, friend.uid));
  await adminDb.doc(`spaces/${myGroup}/items/g1`).set({ ...tracked(9), text: '내 그룹 메모' });
  await adminDb.doc(`spaces/${frGroup}`).set(group('탈퇴 점검 친구 그룹', friend.uid, me.uid));
  await adminDb.doc(`spaces/${frGroup}/people/${me.uid}`).set({ name: '나' });
  const year = new Date(Date.now() + 365 * 24 * 3600_000);
  await adminDb.doc(`v5Chat/${frGroup}/chatRooms/all`).set({ kind: 'all', lastId: 'm2', lastFrom: friend.uid, lastText: '친구 글', lastFromName: '친구', expireAt: year, v: 1 });
  await adminDb.doc(`v5Chat/${frGroup}/chatRooms/all/chatMsgs/m1`).set({ from: me.uid, fromName: '나', text: '내 글', at: new Date(), expireAt: year, v: 1 });
  await adminDb.doc(`v5Chat/${frGroup}/chatRooms/all/chatMsgs/m2`).set({ from: friend.uid, fromName: '친구', text: '친구 글', at: new Date(), expireAt: year, v: 1 });
  undo.add(async () => {
    for (const path of [`spaces/${sid}`, `spaces/u_${friend.uid}`, `spaces/${myGroup}`, `spaces/${frGroup}`, `v5Chat/${myGroup}`, `v5Chat/${frGroup}`]) await adminDb.recursiveDelete(adminDb.doc(path));
    for (const email of [me.email, friend.email]) await adminDb.doc(`sp5Access/${email}`).delete();
    for (const uid of [me.uid, friend.uid]) await adminAuth.deleteUser(uid).catch(() => {});
    await adminAuth.getUserByEmail(me.email).then((u) => adminAuth.deleteUser(u.uid)).catch(() => {});
  });

  // 함수 가로채기 - 첫 번째는 '로그인 5분 지남'으로 거절(창의 다시 로그인 길), 그다음은 진짜 함수
  const calls = [];
  const route = async (rt) => {
    const req = rt.request();
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
    if (req.method() === 'OPTIONS') return rt.fulfill({ status: 204, headers: cors });
    calls.push(req.method());
    const reply = (status, body) => rt.fulfill({ status, headers: { ...cors, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (calls.length === 1) return reply(400, { error: { status: 'FAILED_PRECONDITION', message: '로그인한 지 5분이 지났습니다. 구글 로그인을 한 번 더 한 뒤 탈퇴해 주세요.', details: { reason: 'recent-login' } } });
    try {
      const token = (req.headers().authorization ?? '').replace(/^Bearer /, '');
      const decoded = await adminAuth.verifyIdToken(token);
      const result = await v5DeleteAccount.run({ auth: { uid: decoded.uid, token: decoded }, data: JSON.parse(req.postData() ?? '{}').data ?? {}, rawRequest: { headers: req.headers() } });
      return reply(200, { result });
    } catch (e) {
      const err = e?.toJSON?.() ?? { status: 'INTERNAL', message: String(e?.message ?? e) };
      return reply(e?.httpErrorCode?.status ?? 500, { error: err });
    }
  };

  const fr = await newPage(browser);
  await open(fr.page, `#/day/${DAY}`, { as: friend.who });
  const frHas = (g) => fr.page.evaluate(async (x) => (await import(window.__appModule('/src/data/spaceChoice.ts'))).useMySpaces.getState().groups.some((y) => y.id === x), g);
  r.check(await waitFor(() => frHas(myGroup), 10000), '친구 화면에 내 그룹이 보인다 (탈퇴 전)');

  const m = await newPage(browser);
  await m.page.route(FN_URL, route);
  await open(m.page, `#/day/${DAY}`, { as: me.who });
  r.check(await waitFor(async () => (await mirrorCount(m.page, sid)) >= 3, 15000), `내 자료를 받았다 (${await mirrorCount(m.page, sid)})`);
  await m.page.evaluate(() => window.sp5.openWindow('settings', { tab: 'app' }));
  await m.page.locator(sel('open-leave')).click();
  r.check(await waitFor(m.page.locator(sel('leave-account'))), '🚪 탈퇴 창');
  r.check(await waitFor(m.page.locator(`[data-leave-group="${myGroup}"]`), 8000), '내가 만든 그룹이 창에 보인다');
  r.check(((await m.page.locator(`[data-leave-group="${myGroup}"]`).textContent()) ?? '').includes('나 말고 1명'), "그 그룹을 함께 쓰는 사람 수 ('나 말고 1명')");
  r.check((await m.page.locator(`[data-leave-group="${frGroup}"]`).count()) === 0, '들어간 그룹은 그 목록에 없다');
  r.check(await m.page.locator(sel('leave-go')).isDisabled(), "'탈퇴'를 적기 전에는 단추가 꺼져 있다");
  await m.page.locator(sel('leave-word')).fill('탈퇴');
  r.check(!(await m.page.locator(sel('leave-go')).isDisabled()), "'탈퇴'를 적으면 켜진다");
  await m.page.locator(sel('leave-go')).click();
  r.check(await waitFor(m.page.locator(sel('leave-reauth')), 15000), "함수가 '로그인 5분 지남'이면 '구글 로그인 다시 하고 탈퇴'");
  r.check(((await m.page.locator(sel('full-reset-error')).textContent()) ?? '').includes('5분'), '까닭 한 줄 (5분)');
  r.check((await adminDb.doc(`spaces/${sid}/items/ln0`).get()).exists, '거절된 동안 아무것도 지우지 않았다');
  await markPage(m.page);
  await m.page.locator(sel('leave-reauth')).click();
  const gone = await waitFor(async () => {
    try {
      return (await m.page.evaluate(() => window.__beforeReset)) === undefined;
    } catch {
      return false;
    }
  }, 60000);
  r.check(gone && calls.length === 2, `다시 로그인 → 탈퇴 → 다시 열림 (함수 부름 ${calls.length}번)`);
  r.check(await waitFor(m.page.locator('[data-login-google]'), 20000), '로그인 화면');
  r.check(await waitFor(toast(m.page, '탈퇴했습니다'), 8000), '안내: 탈퇴했습니다');
  const leftKeys = await m.page.evaluate((u) => Object.keys(localStorage).filter((k) => /^sp5[-_]/.test(k) && (k.includes(u) || (k === 'sp5-settings-owner' && localStorage.getItem(k) === u))), me.uid);
  r.check(leftKeys.length === 0, `이 기기에 그 계정 열쇠가 남지 않았다 (${leftKeys.join(', ')})`);

  // 서버
  r.check(!(await adminDb.doc(`spaces/${sid}`).get()).exists && (await adminDb.collection(`spaces/${sid}/items`).get()).empty, '서버: 내 개인 공간 문서·자료 0');
  r.check(!(await adminDb.doc(`spaces/${myGroup}`).get()).exists && (await adminDb.collection(`spaces/${myGroup}/items`).get()).empty, '서버: 내가 만든 그룹 통째');
  const frg = (await adminDb.doc(`spaces/${frGroup}`).get()).data();
  r.check(frg && !(me.uid in frg.members) && frg.members[friend.uid] === 'owner', '서버: 친구 그룹에서 나만 빠짐');
  const msgs = (await adminDb.collection(`v5Chat/${frGroup}/chatRooms/all/chatMsgs`).get()).docs.map((d) => d.id);
  r.check(msgs.length === 1 && msgs[0] === 'm2', `서버: 친구 방의 내 글만 지움 (${msgs.join(',')})`);
  r.check(!(await adminDb.doc(`sp5Access/${me.email}`).get()).exists && (await adminDb.doc(`sp5Access/${friend.email}`).get()).exists, '서버: 내 SP5 승인 기록만 지움');
  r.check(!(await adminAuth.getUser(me.uid).catch(() => null)), '서버: 내 로그인 계정 없음');
  r.check(await waitFor(async () => !(await frHas(myGroup)), 15000), '친구 화면에서 내 그룹이 사라진다');
  r.check(fr.errors.length === 0 && m.errors.length === 0, `화면 오류 0 (${[...m.errors, ...fr.errors].slice(0, 2).join(' / ')})`);

  // 같은 메일로 다시 - 새 사용자처럼 승인 화면
  const again = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: me.email, password: 'test1234', returnSecureToken: true }),
  });
  r.check(again.ok, '같은 메일로 계정을 다시 만든다');
  // 구글 로그인처럼 '메일 확인됨'만 (승인은 하지 않는다 - 승인 기록이 지워졌는지 보려고)
  const newUid = (await again.json()).localId;
  await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/schoolplannerv3/accounts:update', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ localId: newUid, emailVerified: true }),
  });
  // 탈퇴 뒤 다시 열린 화면은 지워진 계정으로 자동 로그인하다 실패한 로그인 화면이다 - 주소가 같아 goto는 다시 열지 않으므로 reload
  await m.page.reload();
  // 승인 받기를 끈 동안(P102 SP5_APPROVAL = false)은 새 사용자도 곧바로 껍데기 - 승인 기록을 지운 것은 위 서버 확인이 본다
  const want = SP5_APPROVAL ? 'blocked' : 'signed-in';
  const seen = await waitFor(m.page.locator(`[data-session="${want}"]`), 20000);
  const sessionNow = seen ? want : await m.page.evaluate(() => [...document.querySelectorAll('[data-session]')].map((e) => e.getAttribute('data-session')).join(',') || '없음');
  r.check(seen, `같은 메일로 다시 오면 새 사용자처럼 ${SP5_APPROVAL ? 'SP5 승인 화면' : '곧바로 (승인 받기를 끈 동안)'} - ${sessionNow}`);
  if (!SP5_APPROVAL) await adminDb.doc(`spaces/u_${newUid}`).delete().catch(() => {});
  await adminAuth.deleteUser(newUid).catch(() => {});
  await Promise.all([m.ctx.close(), fr.ctx.close()]);
}

// ── SPL5 ──
async function liteSection() {
  const LITE_SITE = process.env.LITE_SITE || 'http://localhost:5176/lite/';
  const up = async (url, ms) => {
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
  };
  let server = null;
  if (!process.env.LITE_SITE && !(await up(LITE_SITE, 500))) {
    server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--mode', 'lite', '--port', '5176'], { stdio: 'ignore' });
    process.on('exit', () => server?.kill());
    if (!(await up(LITE_SITE, 60000))) return r.bad('라이트 개발 서버가 60초 안에 뜨지 않았다');
  }
  r.section('SPL5 - 이 기기 자료만');
  const l = await newPage(browser);
  const openLite = async (page) => {
    await page.goto(`${LITE_SITE}#/day/2027-09-06`, { timeout: 180000 });
    await page.locator(sel('session', 'signed-in')).waitFor({ timeout: 30000 });
    // 처음 여는 기기 '어떻게 시작할까요?'(P89-1) · 첫 화면 '자료 백업' 안내 창 (P68)
    const welcome = page.locator(sel('lite-welcome-start'));
    if (await waitFor(welcome, 4000)) await welcome.click();
    const notice = page.locator(sel('lite-notice-ok'));
    if (await waitFor(notice, 2000)) await notice.click();
  };
  await openLite(l.page);
  await l.page.locator(sel('event-add')).click();
  await l.page.locator(sel('event-text-input')).fill('초기화 라이트 일정');
  await l.page.locator(sel('event-save')).click();
  const card = (p) => p.locator(sel('event-card')).filter({ hasText: '초기화 라이트 일정' });
  r.check(await waitFor(card(l.page)), '라이트 일정 카드');
  await l.page.keyboard.press('Escape');
  await l.page.evaluate(() => {
    localStorage.setItem('sp5-lite-google-email', 'reset-probe@example.com');
    localStorage.setItem('sp5-memo-view', '{"state":{"view":"list"},"version":0}');
  });
  const lb = await l.ctx.newPage();
  await openLite(lb);
  r.check(await waitFor(card(lb)), '같은 기기 다른 탭에도 카드');
  await l.page.evaluate(() => window.sp5.openWindow('settings', { tab: 'app' }));
  const danger = l.page.locator(sel('settings-section', 'danger'));
  r.check(await waitFor(danger, 8000), '라이트에도 위험 구역');
  r.check(((await danger.textContent()) ?? '').includes('탈퇴할 것이 없습니다'), "'탈퇴할 것이 없다' 한 줄");
  await danger.locator(sel('open-full-reset')).click();
  r.check(await waitFor(l.page.locator(sel('full-reset'))), '라이트 전체 초기화 창');
  await l.page.locator(sel('full-reset-word')).fill('초기화');
  for (const p of [l.page, lb]) await markPage(p);
  await l.page.locator(sel('full-reset-go')).click();
  r.check(await reloaded(l.page, 30000), '다시 열린다');
  r.check(await waitFor(toast(l.page, '전체 초기화를 마쳤습니다'), 8000), '안내: 전체 초기화를 마쳤습니다');
  const notice = l.page.locator(sel('lite-notice-ok'));
  if (await waitFor(notice, 3000)) await notice.click();
  r.check(!(await waitFor(card(l.page), 3000)), '라이트 일정이 사라졌다 (본 저장소까지)');
  r.check(await waitFor(async () => (await mirrorCount(l.page, 'u_lite', '/lite/')) === 0, 5000), `라이트 사본 0 (${await mirrorCount(l.page, 'u_lite', '/lite/')})`);
  r.check((await local(l.page, 'sp5-lite-google-email')) === 'reset-probe@example.com', '구글 연결 기억은 남는다');
  r.check((await local(l.page, 'sp5-lite-welcome')) === '1' && (await l.page.locator(sel('lite-welcome')).count()) === 0, "'어떻게 시작할까요?'를 고른 기억도 남는다 (P89-1)");
  r.check((await local(l.page, 'sp5-memo-view')) === null, '이 기기 칸 설정은 지워졌다');
  r.check(await reloaded(lb, 20000), '같은 기기 다른 탭도 다시 열린다');
  r.check(!(await waitFor(card(lb), 3000)), '그 탭에도 카드가 없다');
  r.check(l.errors.length === 0, `화면 오류 0 (${l.errors.slice(0, 2).join(' / ')})`);
  await l.ctx.close();
}
