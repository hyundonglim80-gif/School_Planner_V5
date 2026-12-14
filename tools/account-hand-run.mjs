// 🚪 탈퇴 함수 손 실행 (P88-2 - CLAUDE.md 2장 '함수를 고치면 func.run으로'). 함수 에뮬레이터 없이 v5DeleteAccount.run(요청)을
// Firestore·Auth 에뮬레이터에 곧바로 돌린다. 옛 저장소(Storage)만 흉내(File.prototype.delete) - 운영 코드에 시험용 길을 넣지 않는다.
//
//   node tools/account-hand-run.mjs            (에뮬레이터 8080·9099가 켜져 있어야 한다)
//
// 두 계정 acct-hand-a(탈퇴하는 사람)·acct-hand-b(남는 사람)의 자료를 심고, 막는 셋(로그인 없음·슈퍼·5분 지남) → 탈퇴 → 남는 사람 자료 그대로 → 다시 부르기.
// 심는 자료는 hand 이름 아래뿐이고 끝에 걷는다(관리자 목록은 앞 값으로 되돌린다). 도중에 끄면 다음 실행이 먼저 걷는다.
import { createRequire } from 'node:module';

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
process.env.GCLOUD_PROJECT = 'schoolplannerv3';
process.env.CLAUDE_GITHUB_TOKEN = 'fake';
process.env.CLAUDE_OWNER_EMAILS = 'nobody@example.test';

const A = 'acct-hand-a';
const B = 'acct-hand-b';
const A_MAIL = 'Acct-Hand-A@example.test';
const B_MAIL = 'acct-hand-b@example.test';
const SA = `u_${A}`;
const SB = `u_${B}`;
const G_A = 'g_accthandA'; // A가 주인
const G_B = 'g_accthandB'; // B가 주인, A는 구성원
const PAIR = A < B ? `d_${A}_${B}` : `d_${B}_${A}`;
const BUCKET = 'schoolplannerv3.firebasestorage.app';
const fileUrl = (path) => `https://firebasestorage.googleapis.com/v0/b/${BUCKET}/o/${encodeURIComponent(path)}?alt=media&token=t`;

const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { v5DeleteAccount } = await import('../functions/index.js');
const { getFirestore, Timestamp } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const { File } = require('@google-cloud/storage');
const db = getFirestore();

// 가짜 옛 저장소 - 지운 경로만 적는다
const storage = { deleted: [], failPath: null };
File.prototype.delete = async function fakeDelete() {
  if (this.name === storage.failPath) throw new Error('fake storage failure');
  storage.deleted.push(`${this.bucket.name}/${this.name}`);
  return [{}];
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
const exists = async (path) => (await doc(path).get()).exists;
const data = async (path) => (await doc(path).get()).data() ?? null;
const count = async (path) => (await db.collection(path).get()).size;

const nowSec = () => Math.floor(Date.now() / 1000);
const call = (auth) => v5DeleteAccount.run({ auth, data: {}, rawRequest: { headers: {} } }).then(
  (result) => ({ result }),
  (error) => ({ error }),
);
const tokenA = (over = {}) => ({ uid: A, token: { email: A_MAIL, email_verified: true, auth_time: nowSec() - 30, ...over } });

let adminsBefore = null;
async function cleanup() {
  for (const p of [`spaces/${SA}`, `spaces/${SB}`, `spaces/${G_A}`, `spaces/${G_B}`, `v5Chat/${G_A}`, `v5Chat/${G_B}`, `v5Dm/${PAIR}`]) await db.recursiveDelete(doc(p));
  for (const p of [`v5ChatReads/${A}`, `v5ChatReads/${B}`, 'v5Errors/acct-hand-ea', 'v5Errors/acct-hand-eb', 'v5alarms/acct-hand-ia', 'v5alarms/acct-hand-ib', 'v5claude/acct-hand-ia', 'spaceInvites/ACCTHANDA', 'spaceInvites/ACCTHANDB', `sp5Access/${A_MAIL.toLowerCase()}`, `sp5Access/${B_MAIL}`]) {
    await doc(p).delete();
  }
  for (const uid of [A, B]) await getAuth().deleteUser(uid).catch(() => {});
}

await cleanup();
adminsBefore = await data('admin/admins');

// ───────────── 심기 ─────────────
part('심기');
await getAuth().createUser({ uid: A, email: A_MAIL.toLowerCase(), emailVerified: true });
await getAuth().createUser({ uid: B, email: B_MAIL, emailVerified: true });
const now = Timestamp.now();
const year = Timestamp.fromMillis(Date.now() + 365 * 24 * 3600 * 1000);
// A 개인 공간 - 메모 셋(첨부 = 내 옛 저장소 파일 둘·남의 것 하나) · 라벨 · 설정 · 알림 기기 · Claude 요청 대화
await doc(`spaces/${SA}`).set({ kind: 'personal', ownerId: A, members: { [A]: 'owner' }, wipeId: 'w1' });
await doc(`spaces/${SA}/items/n1`).set({ kind: 'note', text: '하나', attachments: [{ url: fileUrl(`users/${A}/a.png`) }, { url: fileUrl(`users/${B}/b.png`) }] });
await doc(`spaces/${SA}/items/n2`).set({ kind: 'note', text: '둘', attachments: [{ url: fileUrl(`users/${A}/c.png`) }] });
await doc(`spaces/${SA}/items/e1`).set({ kind: 'event', text: '일정' });
await doc(`spaces/${SA}/labels/l1`).set({ kind: 'note', name: '라벨' });
await doc(`spaces/${SA}/settings/common`).set({ palette: 'forest' });
await doc(`spaces/${SA}/pushTokens/t1`).set({ token: 'tok' });
await doc(`spaces/${SA}/claudeRequests/r1`).set({ state: 'deployed' });
await doc(`spaces/${SA}/claudeRequests/r1/turns/1`).set({ n: 1 });
await doc('v5alarms/acct-hand-ia').set({ sid: SA, itemId: 'e1', atMs: Date.now() + 3600_000 });
await doc('v5claude/acct-hand-ia').set({ sid: SA, open: false });
// B 개인 공간 (그대로 남아야)
await doc(`spaces/${SB}`).set({ kind: 'personal', ownerId: B, members: { [B]: 'owner' } });
await doc(`spaces/${SB}/items/n1`).set({ kind: 'note', text: 'B 메모' });
await doc('v5alarms/acct-hand-ib').set({ sid: SB, itemId: 'x', atMs: Date.now() + 3600_000 });
// A가 주인인 그룹 (B는 구성원) - 그룹째 지운다
await doc(`spaces/${G_A}`).set({ kind: 'group', name: 'A 그룹', ownerId: A, members: { [A]: 'owner', [B]: 'member' }, inviteCode: 'ACCTHANDA' });
await doc(`spaces/${G_A}/items/g1`).set({ kind: 'note', text: '그룹 메모' });
await doc(`spaces/${G_A}/people/${A}`).set({ name: 'A' });
await doc(`spaces/${G_A}/people/${B}`).set({ name: 'B' });
await doc('spaceInvites/ACCTHANDA').set({ sid: G_A, ownerId: A });
await doc(`v5Chat/${G_A}/chatRooms/all`).set({ kind: 'all', lastFrom: B, lastText: 'B 글' });
await doc(`v5Chat/${G_A}/chatRooms/all/chatMsgs/m1`).set({ from: B, text: 'B 글', at: now, expireAt: year });
// B가 주인인 그룹 (A는 구성원) - 그룹은 남고 A만 빠진다
await doc(`spaces/${G_B}`).set({ kind: 'group', name: 'B 그룹', ownerId: B, members: { [B]: 'owner', [A]: 'member' }, joinCodes: { [A]: 'ACCTHANDB' }, inviteCode: 'ACCTHANDB' });
await doc(`spaces/${G_B}/items/g1`).set({ kind: 'note', text: 'B 그룹 메모', authorId: A });
await doc(`spaces/${G_B}/people/${A}`).set({ name: 'A' });
await doc(`spaces/${G_B}/people/${B}`).set({ name: 'B' });
await doc('spaceInvites/ACCTHANDB').set({ sid: G_B, ownerId: B });
await doc(`v5Chat/${G_B}/chatRooms/all`).set({ kind: 'all', lastFrom: A, lastText: 'A 둘째', lastFromName: 'A', muted: { [A]: true, [B]: false } });
await doc(`v5Chat/${G_B}/chatRooms/all/chatMsgs/m1`).set({ from: A, text: 'A 첫째', at: now, expireAt: year });
await doc(`v5Chat/${G_B}/chatRooms/all/chatMsgs/m2`).set({ from: B, text: 'B 답', at: now, expireAt: year });
await doc(`v5Chat/${G_B}/chatRooms/all/chatMsgs/m3`).set({ from: A, text: 'A 둘째', at: now, expireAt: year });
await doc(`v5Chat/${G_B}/chatRooms/r_accthand`).set({ kind: 'room', name: '둘', members: { [A]: true, [B]: true }, lastFrom: B, lastText: 'B 방 글' });
await doc(`v5Chat/${G_B}/chatRooms/r_accthand/chatMsgs/m1`).set({ from: A, text: 'A 방 글', at: now, expireAt: year });
await doc(`v5Chat/${G_B}/chatRooms/r_accthand/chatMsgs/m2`).set({ from: B, text: 'B 방 글', at: now, expireAt: year });
// 1:1
await doc(`v5Dm/${PAIR}`).set({ kind: 'dm', sid: G_B, members: { [A]: true, [B]: true }, names: { [A]: 'A', [B]: 'B' }, reads: { [A]: now, [B]: now }, lastFrom: A, lastText: 'A 1:1', lastFromName: 'A' });
await doc(`v5Dm/${PAIR}/chatMsgs/m1`).set({ from: B, text: 'B 1:1', at: now, expireAt: year });
await doc(`v5Dm/${PAIR}/chatMsgs/m2`).set({ from: A, text: 'A 1:1', at: now, expireAt: year });
// 읽음·오류·승인·관리자 목록
await doc(`v5ChatReads/${A}`).set({ rooms: { [`${G_B}~all`]: now }, v: 1 });
await doc(`v5ChatReads/${B}`).set({ rooms: { [`${G_B}~all`]: now }, v: 1 });
await doc('v5Errors/acct-hand-ea').set({ uid: A, message: 'x' });
await doc('v5Errors/acct-hand-eb').set({ uid: B, message: 'y' });
await doc(`sp5Access/${A_MAIL.toLowerCase()}`).set({ email: A_MAIL.toLowerCase(), status: 'approved', via: 'admin' });
await doc(`sp5Access/${B_MAIL}`).set({ email: B_MAIL, status: 'approved', via: 'admin' });
await doc('admin/admins').set({ ...(adminsBefore ?? {}), emails: [...(adminsBefore?.emails ?? []), A_MAIL, B_MAIL] });

// ───────────── 막는 셋 ─────────────
part('막는 셋');
let r = await call(undefined);
eq('로그인 없음 = unauthenticated', r.error?.code, 'unauthenticated');
r = await call({ uid: B, token: { email: 'Admin.SchoolPlanner@gmail.com', email_verified: true, auth_time: nowSec() } });
eq('슈퍼 관리자 = permission-denied', r.error?.code, 'permission-denied');
eq('슈퍼 막힘 까닭', r.error?.details?.reason, 'super');
r = await call(tokenA({ auth_time: nowSec() - 6 * 60 }));
eq('로그인 6분 전 = failed-precondition', r.error?.code, 'failed-precondition');
eq('다시 로그인 까닭', r.error?.details?.reason, 'recent-login');
r = await call(tokenA({ auth_time: undefined }));
eq('로그인 시각 없음 = failed-precondition', r.error?.code, 'failed-precondition');
check('막힌 동안 아무것도 지우지 않았다', (await exists(`spaces/${SA}/items/n1`)) && (await exists(`spaces/${G_A}`)) && storage.deleted.length === 0);
check('막힌 동안 로그인 계정 그대로', !!(await getAuth().getUser(A).catch(() => null)));

// ───────────── 탈퇴 ─────────────
part('탈퇴');
storage.failPath = `users/${A}/c.png`;
r = await call(tokenA());
storage.failPath = null;
check('탈퇴 성공', r.result?.ok === true, r.error && { code: r.error.code, message: r.error.message });
const counts = r.result?.counts ?? {};
eq('옛 저장소 - 내 파일만 지움(남의 것 b.png 빼고)', storage.deleted, [`${BUCKET}/users/${A}/a.png`]);
eq('옛 저장소 - 하나가 막혀도 이어 감(못 지운 수)', counts.files, { deleted: 1, failed: 1 });
check('개인 공간 문서째 없음', !(await exists(`spaces/${SA}`)));
eq('개인 공간 아래 0 (메모·라벨·설정·알림 기기·Claude 요청)', [await count(`spaces/${SA}/items`), await count(`spaces/${SA}/labels`), await count(`spaces/${SA}/settings`), await count(`spaces/${SA}/pushTokens`), await count(`spaces/${SA}/claudeRequests`), await count(`spaces/${SA}/claudeRequests/r1/turns`)], [0, 0, 0, 0, 0, 0]);
check('내 알림 큐·Claude 칸 지움', !(await exists('v5alarms/acct-hand-ia')) && !(await exists('v5claude/acct-hand-ia')));
check('내가 주인인 그룹 통째(자료·사람·대화)', !(await exists(`spaces/${G_A}`)) && (await count(`spaces/${G_A}/items`)) === 0 && (await count(`v5Chat/${G_A}/chatRooms`)) === 0 && (await count(`v5Chat/${G_A}/chatRooms/all/chatMsgs`)) === 0);
check('내 초대 코드 지움 · 남의 초대 코드 그대로', !(await exists('spaceInvites/ACCTHANDA')) && (await exists('spaceInvites/ACCTHANDB')));
const gb = await data(`spaces/${G_B}`);
eq('구성원 그룹 - 나만 빠짐', gb?.members, { [B]: 'owner' });
eq('구성원 그룹 - 내 참여 코드 칸 걷음', gb?.joinCodes, {});
check('구성원 그룹 - 내 이름 문서 지움·남의 것 그대로', !(await exists(`spaces/${G_B}/people/${A}`)) && (await exists(`spaces/${G_B}/people/${B}`)));
check('구성원 그룹 자료는 그대로(그룹 것)', await exists(`spaces/${G_B}/items/g1`));
eq('그룹 방 - 내 글만 지움', (await db.collection(`v5Chat/${G_B}/chatRooms/all/chatMsgs`).get()).docs.map((d) => d.id), ['m2']);
const allRoom = await data(`v5Chat/${G_B}/chatRooms/all`);
eq('그룹 방 - 마지막 글이 내 글이면 미리 보기 비움·🔕 내 칸 걷음', [allRoom?.lastText, allRoom?.lastFromName, allRoom?.muted], ['', '', { [B]: false }]);
const rRoom = await data(`v5Chat/${G_B}/chatRooms/r_accthand`);
eq('고른 사람 방 - 방 사람에서 빠짐·남의 미리 보기 그대로', [rRoom?.members, rRoom?.lastText], [{ [B]: true }, 'B 방 글']);
eq('고른 사람 방 - 내 글만 지움', (await db.collection(`v5Chat/${G_B}/chatRooms/r_accthand/chatMsgs`).get()).docs.map((d) => d.id), ['m2']);
const dm = await data(`v5Dm/${PAIR}`);
eq('1:1 - 상대 글만 남음', (await db.collection(`v5Dm/${PAIR}/chatMsgs`).get()).docs.map((d) => d.id), ['m1']);
eq('1:1 - 내 이름·읽음 칸 걷음, 방 사람 그대로(상대가 지난 글을 읽는다)', [Object.keys(dm?.names ?? {}), Object.keys(dm?.reads ?? {}), Object.keys(dm?.members ?? {}).sort(), dm?.lastText], [[B], [B], [A, B].sort(), '']);
check('내 읽음 지움 · 남의 읽음 그대로', !(await exists(`v5ChatReads/${A}`)) && (await exists(`v5ChatReads/${B}`)));
check('내 오류 보고 지움 · 남의 것 그대로', !(await exists('v5Errors/acct-hand-ea')) && (await exists('v5Errors/acct-hand-eb')));
check('SP5 승인 기록 지움(대소문자 무시) · 남의 것 그대로', !(await exists(`sp5Access/${A_MAIL.toLowerCase()}`)) && (await exists(`sp5Access/${B_MAIL}`)));
eq('관리자 목록에서 내 메일만 빠짐', (await data('admin/admins'))?.emails, [...(adminsBefore?.emails ?? []), B_MAIL]);
check('로그인 계정 지움', !(await getAuth().getUser(A).catch(() => null)));
check('남는 사람: 개인 공간·알림 큐·로그인 그대로', (await exists(`spaces/${SB}/items/n1`)) && (await exists('v5alarms/acct-hand-ib')) && !!(await getAuth().getUser(B).catch(() => null)));

// ───────────── 다시 부르기 (끊겼다 다시 - 남은 것이 없어도 끝난다) ─────────────
part('다시 부르기');
await doc(`spaces/${SA}/items/late`).set({ kind: 'note', text: '끊긴 사이 남은 것' });
r = await call(tokenA());
check('다시 불러도 끝난다(로그인 계정이 이미 없어도)', r.result?.ok === true, r.error && { code: r.error.code, message: r.error.message });
check('남은 것을 마저 지움', !(await exists(`spaces/${SA}/items/late`)));

// ───────────── 걷기 ─────────────
await cleanup();
if (adminsBefore) await doc('admin/admins').set(adminsBefore);
else await doc('admin/admins').delete();
out(`\n${fails === 0 ? '통과' : `틀림 ${fails}개`} (${checks}개 봄)`);
process.exit(fails === 0 ? 0 : 1);
