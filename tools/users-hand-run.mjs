// 👥 관리자 탭 '사용자' 함수 손 실행 (P111 - CLAUDE.md 2장 '함수를 고치면 func.run으로'). 함수 에뮬레이터 없이 v5AdminUsers.run(요청)을
// Firestore·Auth 에뮬레이터에 곧바로 돌린다.
//
//   node tools/users-hand-run.mjs            (에뮬레이터 8080·9099가 켜져 있어야 한다)
//
// 계정 넷(관리자 users-hand-admin · 보통 둘 users-hand-a(V5 자료 있음)·users-hand-b · 슈퍼는 seed 계정이 있으면 그것)을 심고:
//   막는 것(로그인 없음·관리자 아님·메일 확인 안 됨·틀린 요청) → 목록(줄 모양·V5 표시·차례) → 차단(로그인 계정 꺼짐·막은 기록) → 풀기 →
//   막을 수 없는 계정(나·슈퍼·다른 관리자는 슈퍼만) → 슈퍼는 관리자도 막고 푼다.
// 심는 자료는 users-hand 이름 아래뿐이고 끝에 걷는다(관리자 목록은 앞 값으로 되돌린다). 도중에 끄면 다음 실행이 먼저 걷는다.
import { createRequire } from 'node:module';

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
process.env.GCLOUD_PROJECT = 'schoolplannerv3';

const ADMIN = 'users-hand-admin';
const A = 'users-hand-a';
const B = 'users-hand-b';
const SUPER = 'users-hand-super';
const MAIL = { [ADMIN]: 'users-hand-admin@example.test', [A]: 'users-hand-a@example.test', [B]: 'Users-Hand-B@example.test' };
const SUPER_MAIL = 'admin.schoolplanner@gmail.com';

const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { v5AdminUsers } = await import('../functions/index.js');
const { getFirestore } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const db = getFirestore();

let fails = 0;
let checks = 0;
const out = (line) => process.stderr.write(`${line}\n`);
function check(name, ok, detail) {
  checks++;
  if (ok) return;
  fails++;
  out(`  ✗ ${name}${detail === undefined ? '' : ` - ${JSON.stringify(detail)}`}`);
}
const eq = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), { got, want });
const part = (title) => out(`■ ${title}`);

const call = (auth, data) => v5AdminUsers.run({ auth, data, rawRequest: { headers: {} } }).then(
  (result) => ({ result }),
  (error) => ({ error }),
);
const as = (uid, email, over = {}) => ({ uid, token: { email: email.toLowerCase(), email_verified: true, ...over } });
const reasonOf = (r) => r.error?.details?.reason ?? r.error?.code ?? null;

let adminsBefore = null;
let superUid = null;
async function cleanup() {
  for (const uid of [ADMIN, A, B, SUPER]) {
    await getAuth().deleteUser(uid).catch(() => {});
    await db.doc(`v5UserBlocks/${uid}`).delete();
  }
  await db.doc(`spaces/u_${A}`).delete();
}

await cleanup();
adminsBefore = (await db.doc('admin/admins').get()).data() ?? null;
try {
  part('심기');
  await getAuth().createUser({ uid: ADMIN, email: MAIL[ADMIN], emailVerified: true, displayName: '관리 선생' });
  await getAuth().createUser({ uid: A, email: MAIL[A], emailVerified: true, displayName: '에이 선생' });
  await getAuth().createUser({ uid: B, email: MAIL[B].toLowerCase(), emailVerified: true });
  // 슈퍼 - seed 계정이 있으면 그것, 없으면 만든다
  superUid = await getAuth()
    .getUserByEmail(SUPER_MAIL)
    .then((u) => u.uid)
    .catch(async () => (await getAuth().createUser({ uid: SUPER, email: SUPER_MAIL, emailVerified: true })).uid);
  await db.doc(`spaces/u_${A}`).set({ kind: 'personal', ownerId: A, members: { [A]: 'owner' } });
  await db.doc('admin/admins').set({ emails: [...new Set([...(adminsBefore?.emails ?? []), MAIL[ADMIN]])] });

  part('막는 것');
  const anon = await call(undefined, { action: 'list' });
  eq('로그인 없음', anon.error?.code, 'unauthenticated');
  eq('관리자 아님', reasonOf(await call(as(A, MAIL[A]), { action: 'list' })), 'not-admin');
  eq('메일 확인 안 된 관리자 메일', reasonOf(await call(as(ADMIN, MAIL[ADMIN], { email_verified: false }), { action: 'list' })), 'not-admin');
  eq('틀린 요청', (await call(as(ADMIN, MAIL[ADMIN]), { action: 'drop' })).error?.code, 'invalid-argument');
  eq('관리자 아닌 사람의 차단', reasonOf(await call(as(A, MAIL[A]), { action: 'block', uid: B, block: true })), 'not-admin');

  part('목록');
  const listed = await call(as(ADMIN, MAIL[ADMIN]), { action: 'list' });
  check('관리자는 목록을 받는다', !!listed.result?.users, listed.error?.message);
  const rows = listed.result?.users ?? [];
  const rowA = rows.find((r) => r.uid === A);
  const rowB = rows.find((r) => r.uid === B);
  check('보통 계정 둘이 있다', !!rowA && !!rowB);
  eq('한 줄 칸 이름', Object.keys(rowA ?? {}).sort(), ['created', 'disabled', 'email', 'lastActive', 'lastSignIn', 'name', 'providers', 'role', 'uid', 'v5'].sort());
  eq('메일·이름', [rowA?.email, rowA?.name], [MAIL[A], '에이 선생']);
  eq('메일은 소문자', rowB?.email, MAIL[B].toLowerCase());
  eq('V5 자료 있음 - 개인 공간이 있는 사람만', [rowA?.v5, rowB?.v5], [true, false]);
  eq('자리 - 관리자 · 슈퍼 · 보통', [rows.find((r) => r.uid === ADMIN)?.role, rows.find((r) => r.uid === superUid)?.role, rowA?.role], ['admin', 'super', '']);
  check('가입 때가 있다', (rowA?.created ?? 0) > Date.now() - 600_000, rowA?.created);
  check('최근 접속 차례(늦은 것 먼저)', rows.every((r, i) => i === 0 || rows[i - 1].lastActive >= r.lastActive));
  eq('잘리지 않았다', listed.result?.truncated, false);

  part('차단·풀기');
  const blocked = await call(as(ADMIN, MAIL[ADMIN]), { action: 'block', uid: B, block: true });
  eq('차단', blocked.result, { ok: true, disabled: true });
  eq('로그인 계정이 꺼졌다', (await getAuth().getUser(B)).disabled, true);
  const rec = (await db.doc(`v5UserBlocks/${B}`).get()).data();
  eq('막은 기록 - 누가·누구', [rec?.by, rec?.email], [MAIL[ADMIN], MAIL[B].toLowerCase()]);
  const afterBlock = (await call(as(ADMIN, MAIL[ADMIN]), { action: 'list' })).result?.users?.find((r) => r.uid === B);
  eq('목록에 막힘·막은 사람', [afterBlock?.disabled, afterBlock?.blockedBy], [true, MAIL[ADMIN]]);
  check('막은 때', (afterBlock?.blockedAt ?? 0) > Date.now() - 600_000, afterBlock?.blockedAt);
  eq('다른 사람은 그대로', (await getAuth().getUser(A)).disabled, false);
  const unblocked = await call(as(ADMIN, MAIL[ADMIN]), { action: 'block', uid: B, block: false });
  eq('풀기', unblocked.result, { ok: true, disabled: false });
  eq('로그인 계정이 다시 켜졌다', (await getAuth().getUser(B)).disabled, false);
  eq('막은 기록을 지웠다', (await db.doc(`v5UserBlocks/${B}`).get()).exists, false);
  eq('없는 계정', reasonOf(await call(as(ADMIN, MAIL[ADMIN]), { action: 'block', uid: 'users-hand-none', block: true })), 'not-found');

  part('막을 수 없는 계정');
  eq('나 자신', reasonOf(await call(as(ADMIN, MAIL[ADMIN]), { action: 'block', uid: ADMIN, block: true })), 'self');
  eq('슈퍼 관리자', reasonOf(await call(as(ADMIN, MAIL[ADMIN]), { action: 'block', uid: superUid, block: true })), 'super');
  eq('슈퍼도 슈퍼(자신)는 못 막는다', reasonOf(await call(as(superUid, SUPER_MAIL), { action: 'block', uid: superUid, block: true })), 'self');
  // 관리자 둘째를 더해 '다른 관리자는 슈퍼만'
  await db.doc('admin/admins').set({ emails: [...new Set([...(adminsBefore?.emails ?? []), MAIL[ADMIN], MAIL[A]])] });
  eq('다른 관리자는 슈퍼만', reasonOf(await call(as(ADMIN, MAIL[ADMIN]), { action: 'block', uid: A, block: true })), 'admin');
  eq('그동안 꺼지지 않았다', (await getAuth().getUser(A)).disabled, false);
  eq('슈퍼는 관리자도 막는다', (await call(as(superUid, SUPER_MAIL), { action: 'block', uid: A, block: true })).result?.disabled, true);
  eq('슈퍼가 푼다', (await call(as(superUid, SUPER_MAIL), { action: 'block', uid: A, block: false })).result?.disabled, false);
  eq('다시 켜졌다', (await getAuth().getUser(A)).disabled, false);
} catch (e) {
  fails++;
  out(`  ✗ 멈췄다: ${e?.stack ?? e}`);
} finally {
  await cleanup();
  if (adminsBefore) await db.doc('admin/admins').set(adminsBefore);
  else await db.doc('admin/admins').delete();
}
out(fails ? `✗ ${fails}/${checks} 틀림` : `✔ 모두 통과 (${checks})`);
process.exit(fails ? 1 : 0);
