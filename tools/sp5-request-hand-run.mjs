// 🙋 SP5 사용 신청 관리자 알림 함수 손 실행 (P89-8 - CLAUDE.md 2장 '함수를 고치면 func.run으로'). 함수 에뮬레이터 없이
// v5Sp5RequestPush.run(event)를 Firestore·Auth 에뮬레이터에 곧바로 돌린다 - 트랜잭션·조회는 진짜, FCM만 sendEachForMulticast를 바꾼다.
//
//   node tools/sp5-request-hand-run.mjs        (에뮬레이터 8080·9099가 켜져 있어야 한다 · functions/node_modules가 있어야 한다 - cd functions && npm ci)
//
// 관리자 둘(슈퍼 + 목록의 sp5-hand-admin)의 기기 토큰과 신청 문서를 심고: 새 신청 → 둘에게 한 번 · 같은 신청 다시 = 없음 · 승인 = 없음 ·
// 거절 뒤 다시 신청 = 또 한 번 · 관리자 기기 토큰이 없으면 보내지 않음 · 신청한 사람이 관리자면 그 사람은 뺀다.
// 승인 거둠(P90): 승인 → 뺌 = 그 사람 기기에만 한 번 · 같은 쓰기 다시 = 없음 · 승인 → 거절 = 또 한 번 · 신청 거절·탈퇴(지움) = 없음. 심은 것은 끝에 걷는다.
import { createRequire } from 'node:module';

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
process.env.GCLOUD_PROJECT = 'schoolplannerv3';
process.env.CLAUDE_GITHUB_TOKEN = 'fake';
process.env.CLAUDE_OWNER_EMAILS = 'nobody@example.test';

const SUPER = 'admin.schoolplanner@gmail.com';
const ADMIN = 'sp5-hand-admin@example.test';
const ADMIN_UID = 'sp5-hand-admin';
const REQ = 'sp5-hand-req@example.test';
const REQ_UID = 'sp5-hand-req';
const SUPER_TOKEN_DOC = 'sp5-hand-super';

const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { v5Sp5RequestPush } = await import('../functions/index.js');
const { getFirestore, Timestamp } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const { getMessaging } = require('firebase-admin/messaging');
const db = getFirestore();

// 가짜 FCM - getMessaging은 앱마다 하나라 함수가 같은 것을 부른다
const sent = [];
getMessaging().sendEachForMulticast = async ({ tokens, data }) => {
  sent.push({ tokens: [...tokens].sort(), data });
  return { successCount: tokens.length, failureCount: 0, responses: tokens.map(() => ({ success: true })) };
};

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
const doc = (path) => db.doc(path);

/** 쓰기 하나를 트리거처럼 (before → after) */
async function write(id, before, after) {
  if (after) await doc(`sp5Access/${id}`).set(after);
  else await doc(`sp5Access/${id}`).delete();
  const snap = (d) => ({ exists: !!d, data: () => d });
  await v5Sp5RequestPush.run({ params: { id }, data: { before: snap(before), after: snap(after) } });
}
const request = (email, ms) => ({ email, status: 'requested', via: 'request', uid: 'x', name: '이름', note: '', at: Timestamp.fromMillis(ms) });

let superUid = null;
let adminsBefore = null;
async function cleanup() {
  for (const id of [REQ, ADMIN]) {
    await doc(`sp5Access/${id}`).delete();
    await doc(`v5sp5Push/${id}`).delete();
  }
  await db.recursiveDelete(doc(`spaces/u_${ADMIN_UID}`));
  if (superUid) await doc(`spaces/u_${superUid}/pushTokens/${SUPER_TOKEN_DOC}`).delete();
  await getAuth().deleteUser(ADMIN_UID).catch(() => {});
  await db.recursiveDelete(doc(`spaces/u_${REQ_UID}`));
  await getAuth().deleteUser(REQ_UID).catch(() => {});
}

// 슈퍼 계정은 seed가 만든다(없으면 만들고 끝에 그대로 둔다 - 다른 점검도 쓴다)
superUid = (await getAuth().getUserByEmail(SUPER).catch(() => getAuth().createUser({ email: SUPER, emailVerified: true }))).uid;
await cleanup();
adminsBefore = (await doc('admin/admins').get()).data() ?? null;

try {
  part('심기');
  await getAuth().createUser({ uid: ADMIN_UID, email: ADMIN, emailVerified: true });
  await doc('admin/admins').set({ ...(adminsBefore ?? {}), emails: [...(adminsBefore?.emails ?? []).filter((e) => e !== ADMIN), ADMIN] });
  await doc(`spaces/u_${ADMIN_UID}/pushTokens/t1`).set({ token: 'tok-admin' });
  await doc(`spaces/u_${superUid}/pushTokens/${SUPER_TOKEN_DOC}`).set({ token: 'tok-super' });
  // 다른 관리자 기기 토큰(운영 에뮬레이터 seed 등)이 섞여도 이 두 토큰이 들었나만 본다
  const has = (s, t) => s?.tokens.includes(t);

  part('새 신청 = 관리자 둘에게 한 번');
  const t1 = Date.now();
  await write(REQ, undefined, request(REQ, t1));
  eq('한 번 보냄', sent.length, 1);
  check('슈퍼·목록 관리자 기기 둘 다', has(sent[0], 'tok-super') && has(sent[0], 'tok-admin'), sent[0]?.tokens);
  eq('data = 종류·기다리는 수(글자)만', Object.keys(sent[0]?.data ?? {}).sort(), ['count', 'type']);
  check('기다리는 수 1 이상', Number(sent[0]?.data.count) >= 1, sent[0]?.data);
  check('보낸 표시 = 신청 시각', (await doc(`v5sp5Push/${REQ}`).get()).data()?.atMs === t1);

  part('같은 신청이 다시 와도(트리거 두 번) 보내지 않는다');
  await v5Sp5RequestPush.run({ params: { id: REQ }, data: { before: { exists: false, data: () => undefined }, after: { exists: true, data: () => request(REQ, t1) } } });
  eq('그대로 한 번', sent.length, 1);

  part('승인·거절은 알리지 않는다');
  await write(REQ, request(REQ, t1), { ...request(REQ, t1), status: 'denied', decidedBy: SUPER, decidedAt: Timestamp.now() });
  eq('거절 = 없음', sent.length, 1);

  part('거절 뒤 다시 신청 = 또 한 번');
  const t2 = t1 + 60_000;
  await write(REQ, { ...request(REQ, t1), status: 'denied' }, request(REQ, t2));
  eq('두 번째', sent.length, 2);
  await write(REQ, request(REQ, t2), { ...request(REQ, t2), status: 'approved', decidedBy: SUPER, decidedAt: Timestamp.now() });
  eq('승인 = 없음', sent.length, 2);

  part('신청한 사람이 관리자면 그 사람 기기는 뺀다');
  await write(ADMIN, undefined, request(ADMIN, t1));
  eq('보냄', sent.length, 3);
  check('슈퍼에게만 (신청한 관리자 기기 빠짐)', has(sent[2], 'tok-super') && !has(sent[2], 'tok-admin'), sent[2]?.tokens);

  part('관리자 기기 토큰이 없으면 보내지 않는다');
  await doc(`spaces/u_${ADMIN_UID}/pushTokens/t1`).delete();
  await doc(`spaces/u_${superUid}/pushTokens/${SUPER_TOKEN_DOC}`).delete();
  const others = (await db.collection(`spaces/u_${superUid}/pushTokens`).get()).size;
  await write(REQ, { ...request(REQ, t2), status: 'revoked' }, request(REQ, t2 + 60_000));
  if (others === 0) eq('토큰 없음 = 보내지 않음', sent.length, 3);
  else out(`  (슈퍼 계정에 다른 기기 토큰 ${others}개가 있어 이 확인은 건너뜀)`);

  part('승인을 거두면 그 사람 기기에만 한 번 (P90)');
  await getAuth().createUser({ uid: REQ_UID, email: REQ, emailVerified: true });
  await doc(`spaces/u_${REQ_UID}/pushTokens/t1`).set({ token: 'tok-req' });
  const approved = { ...request(REQ, t2), status: 'approved', decidedBy: SUPER, decidedAt: Timestamp.fromMillis(t2 + 1000) };
  const base = sent.length;
  const revoked = { ...approved, status: 'revoked', decidedAt: Timestamp.fromMillis(t2 + 2000) };
  await write(REQ, approved, revoked);
  eq('한 번 보냄', sent.length, base + 1);
  eq('그 사람 기기에만', sent[base]?.tokens, ['tok-req']);
  eq('data = 종류만', sent[base]?.data, { type: 'sp5-revoked' });
  check('보낸 표시 = 정한 때', (await doc(`v5sp5Push/${REQ}`).get()).data()?.revokedAtMs === t2 + 2000);

  part('같은 쓰기가 다시 와도(트리거 두 번) 보내지 않는다');
  await v5Sp5RequestPush.run({ params: { id: REQ }, data: { before: { exists: true, data: () => approved }, after: { exists: true, data: () => revoked } } });
  eq('그대로', sent.length, base + 1);

  part('다시 승인 = 없음 · 그 뒤 거절 = 또 한 번');
  const again = { ...approved, decidedAt: Timestamp.fromMillis(t2 + 3000) };
  await write(REQ, revoked, again);
  eq('다시 승인 = 없음', sent.length, base + 1);
  await write(REQ, again, { ...again, status: 'denied', decidedAt: Timestamp.fromMillis(t2 + 4000) });
  eq('승인 → 거절 = 또 한 번', sent.length, base + 2);
  eq('그 사람 기기에만', sent[base + 1]?.tokens, ['tok-req']);

  part('신청 거절·탈퇴(지움)는 이 알림이 아니다');
  await write(REQ, { ...again, status: 'denied' }, request(REQ, t2 + 5000));
  const afterAsk = sent.length;
  await write(REQ, request(REQ, t2 + 5000), { ...request(REQ, t2 + 5000), status: 'denied', decidedBy: SUPER, decidedAt: Timestamp.fromMillis(t2 + 6000) });
  check('신청 거절 = 그 사람 기기에 없음', sent.slice(afterAsk).every((x) => !x.tokens.includes('tok-req')), sent.slice(afterAsk));
  const beforeLeave = sent.length;
  await write(REQ, { ...approved, decidedAt: Timestamp.fromMillis(t2 + 7000) }, undefined);
  eq('탈퇴(지움) = 없음', sent.length, beforeLeave);
} catch (e) {
  fails++;
  out(`  ✗ 손 실행 중 오류: ${e?.stack || e}`);
} finally {
  await cleanup();
  if (adminsBefore) await doc('admin/admins').set(adminsBefore);
  else await doc('admin/admins').delete();
}
out(`\n${fails === 0 ? '통과' : `틀림 ${fails}개`} (${checks}개 봄)`);
process.exit(fails === 0 ? 0 : 1);
