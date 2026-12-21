// tools/check-rules.mjs
//
// 보안 규칙(firestore.rules)을 에뮬레이터에 올려 놓고, 되어야 하는 일과 막혀야 하는 일을
// 하나씩 해 본다. 규칙만 눈으로 읽어서는 무엇이 깨지는지 알 수 없다.
//
//   npm run emu   (다른 창 - 이 저장소에서 켜야 이 저장소의 규칙을 읽는다)
//   npm run check:rules
//
// 앞은 V3·V4 자리(users·groups·inviteCodes)가 모두 막혔는지(11-11 P31 - 규칙에서 지웠다. 예전 V4 35가지는 그 자리의 허락을 보았다)와
// 공용 문서(sharedConfig·admin), 뒤는 V5(spaces …).
//
// ⚠️ 이 스크립트는 에뮬레이터만 건드린다. 운영 데이터와는 아무 상관이 없다.
import { initializeApp, deleteApp } from 'firebase/app';
import {
  getFirestore, connectFirestoreEmulator, doc, setDoc, getDoc, getDocs, updateDoc,
  deleteDoc, collection, query, where, limit, deleteField, writeBatch, serverTimestamp,
} from 'firebase/firestore';
import {
  getAuth, connectAuthEmulator, signInWithEmailAndPassword, createUserWithEmailAndPassword,
} from 'firebase/auth';
import { readFileSync } from 'node:fs';
import { approveNewAccount, ownerDelete, ownerWrite } from './lib/sp5Emu.mjs';

// 승인 받기 스위치 (P102 - firestore.rules sp5Open, src/domain/appSwitches SP5_APPROVAL): 켠 동안은 아래 SP5 묶음이 승인 흐름을, 끈 동안은 '누구나'를 본다
const SP5_OPEN = /function sp5Open\(\) \{\s*return true;/.test(readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'));

let pass = 0;
let fail = 0;

function client(name) {
  const app = initializeApp({ projectId: 'schoolplannerv3', apiKey: 'fake-api-key' }, name);
  const db = getFirestore(app);
  const auth = getAuth(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  return { app, db, auth };
}

// approve = 메일 확인됨 + SP5 승인(P65 - 승인 없이는 서버 자료를 쓰지 못한다). 메일 확인이 안 된 계정 시험·SP5 묶음만 false
async function login(c, email, { approve = true } = {}) {
  try { await createUserWithEmailAndPassword(c.auth, email, 'test1234'); } catch { /* 이미 있음 */ }
  const cred = await signInWithEmailAndPassword(c.auth, email, 'test1234');
  if (approve) {
    await approveNewAccount(cred.user.uid, email);
    await c.auth.currentUser.getIdToken(true);
  }
  return cred.user.uid;
}

/** 구글 로그인처럼 '메일 확인됨'으로 - 에뮬레이터 비밀번호 계정은 확인 안 됨이고, 규칙 isSuper·isAdmin이 그것을 본다 */
async function verifyEmail(c, uid, verified = true) {
  const res = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/schoolplannerv3/accounts:update', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ localId: uid, emailVerified: verified }),
  });
  if (!res.ok) throw new Error(`메일 확인 표시 실패 ${res.status}`);
  await c.auth.currentUser.getIdToken(true);
}

/** 되어야 하는 일 */
async function must(what, fn) {
  try {
    await fn();
    console.log(`  ✔ ${what}`);
    pass++;
  } catch (e) {
    console.log(`  ✘ ${what} — 막혔다 (${e.code || e.message})`);
    fail++;
  }
}

/** 막혀야 하는 일 */
async function mustNot(what, fn) {
  try {
    await fn();
    console.log(`  ✘ ${what} — 그런데 됐다!`);
    fail++;
  } catch (e) {
    const denied = e.code === 'permission-denied';
    console.log(`  ${denied ? '✔' : '△'} ${what} — ${denied ? '막혔다' : '다른 이유로 실패: ' + (e.code || e.message)}`);
    if (denied) pass++;
    else fail++;
  }
}

// '기기 시각' 시험 값 - 지금보다 5초 앞. 에뮬레이터 request.time은 밀리초까지라 같은 PC에서 new Date()가 20번에 한 번쯤 같은 밀리초에 떨어져 통과한다(P19-1 ■1)
const deviceTime = () => new Date(Date.now() - 5000);

const p2 = (n) => String(n).padStart(2, '0');
const t = new Date();
const today = `${t.getFullYear()}-${p2(t.getMonth() + 1)}-${p2(t.getDate())}`;

async function run() {
  const A = client('owner');     // 그룹장
  const B = client('member');    // 초대 코드로 들어올 사람
  const X = client('outsider');  // 아무 관계 없는 사람

  const aUid = await login(A, 'teacher@example.com');
  const bUid = await login(B, 'teacher2@example.com');
  const xUid = await login(X, 'stranger@example.com');

  console.log('\n[V3·V4 자리] — 규칙에서 지웠다(P31): 내 것이어도 모두 막힌다');
  await mustNot('내 V4 개인 자료 읽기 (users/{나})', () => getDoc(doc(A.db, 'users', aUid, 'settings', 'labels')));
  await mustNot('내 V4 개인 자료 쓰기', () => setDoc(doc(A.db, 'users', aUid, 'journals', today), { entries: [], updatedAt: Date.now() }));
  await mustNot('V4 그룹 만들기 (groups)', () => setDoc(doc(A.db, 'groups', 'grp_rulecheck'), { name: '규칙 점검', ownerId: aUid, members: [aUid], createdAt: Date.now() }));
  await mustNot('내가 든 V4 그룹 목록', () => getDocs(query(collection(A.db, 'groups'), where('members', 'array-contains', aUid))));
  await mustNot('V4 그룹 아래 자료 읽기', () => getDoc(doc(A.db, 'groups', 'grp_rulecheck', 'journals', today)));
  await mustNot('V4 초대 코드 읽기 (inviteCodes)', () => getDoc(doc(B.db, 'inviteCodes', 'RULECHK')));
  await mustNot('V4 초대 코드 만들기', () => setDoc(doc(A.db, 'inviteCodes', 'RULECHK'), { groupId: 'grp_rulecheck', ownerId: aUid, createdAt: Date.now() }));

  console.log('\n[나이스 키 sharedConfig] — 로그인하면 읽고, 쓰기는 관리자만');
  // D = 슈퍼 관리자(P84-2 - 옛 개발자 셋 자리. 아래 '개발자'라 적힌 시험은 슈퍼로 본다)
  // 슈퍼 메일은 하나라 '메일 확인이 안 된 슈퍼 메일'은 확인 표시 전의 같은 계정으로 먼저 본다(다시 돌려도 되게 먼저 '확인 안 됨'으로 둔다)
  const D = client('developer');
  const dUid = await login(D, 'admin.schoolplanner@gmail.com', { approve: false });
  await verifyEmail(D, dUid, false);
  await mustNot('메일 확인이 안 된 계정은 슈퍼 메일이어도 오류 기록을 읽지 못한다', () => getDocs(query(collection(D.db, 'v5Errors'), limit(1))));
  await mustNot('메일 확인이 안 된 계정은 슈퍼 메일이어도 공휴일을 쓰지 못한다', () => setDoc(doc(D.db, 'holidays', '1999'), { days: [] }));
  await mustNot('메일 확인이 안 된 계정은 슈퍼 메일이어도 관리자 목록을 쓰지 못한다', () =>
    setDoc(doc(D.db, 'admin', 'admins'), { emails: [], updatedAt: Date.now(), updatedBy: 'admin.schoolplanner@gmail.com' }));
  await approveNewAccount(dUid, 'admin.schoolplanner@gmail.com'); // 메일 확인 + 승인 문서(다른 계정과 같게)
  await D.auth.currentUser.getIdToken(true);
  await must('개발자가 키를 저장한다', async () => {
    await setDoc(doc(D.db, 'sharedConfig', 'neis'), { key: 'RULECHECK-KEY', updatedAt: Date.now() });
  });
  await must('아무 사용자나 키를 읽는다', async () => {
    const d = await getDoc(doc(X.db, 'sharedConfig', 'neis'));
    if (d.data()?.key !== 'RULECHECK-KEY') throw new Error('키를 못 읽었다');
  });
  await mustNot('개발자가 아니면 키를 못 바꾼다', async () => {
    await setDoc(doc(X.db, 'sharedConfig', 'neis'), { key: 'HIJACK' });
  });
  await mustNot('개발자가 아니면 admin/config는 못 읽는다', async () => {
    const d = await getDoc(doc(X.db, 'admin', 'config'));
    if (!d.exists()) throw Object.assign(new Error('없음'), { code: 'permission-denied' });
  });
  await must('개발자가 점검용 키를 지운다', async () => {
    await deleteDoc(doc(D.db, 'sharedConfig', 'neis'));
  });

  await runV5({ A, B, X, D, aUid, bUid, xUid });
  await runSp5({ D, X });

  console.log(`\n───────── ${pass}개 통과 / ${fail}개 실패 ─────────`);
  for (const c of [A, B, X, D]) await deleteApp(c.app).catch(() => {});
  process.exit(fail === 0 ? 0 : 1);
}

// ─── SP5 사용 권한 (P65 - sp5Access · hasSp5) ─────────────────────────
// 새 계정은 승인 전에는 서버 자료를 쓰지 못하고, 신청·관리자 결정·메일로 주기·빼기가 모양대로만 된다.
// P65 전에 들어온 기존 사용자(개인 공간만 있다)는 그대로 쓰고, 빠지면 막힌다. 계정 메일은 돌릴 때마다 새로(권한 문서가 남는다).
async function runSp5({ D, X }) {
  if (SP5_OPEN) return runSp5Open({ D });
  const DEV = D.auth.currentUser.email.toLowerCase();
  const tag = Date.now().toString(36);
  const access = (c, email) => doc(c.db, 'sp5Access', email);
  const personalOf = (uid) => ({ kind: 'personal', name: '', ownerId: uid, members: { [uid]: 'owner' }, createdAt: Date.now(), updatedAt: Date.now(), v: 1 });
  const memo = (text) => ({ kind: 'note', date: null, text, labelIds: [], order: 'a0', createdAt: Date.now(), authorId: 'rc', deletedAt: null, updatedAt: serverTimestamp(), v: 1 });
  const decide = (status, by = DEV) => ({ status, decidedBy: by, decidedAt: serverTimestamp() });
  const existingOf = (email, uid, extra = {}) => ({ email, status: 'approved', via: 'existing', uid, name: '', at: serverTimestamp(), ...extra });

  console.log('\n[SP5 사용 권한 sp5Access] — 승인한 계정만 서버를 쓴다 · 기존 사용자는 그대로 (P65)');
  const Y = client('sp5New');
  const yEmail = `rc-sp5-${tag}@example.com`;
  const yUid = await login(Y, yEmail, { approve: false });
  await verifyEmail(Y, yUid);
  const ys = `u_${yUid}`;
  const yItem = doc(Y.db, 'spaces', ys, 'items', 'rc_y');
  const req = (extra = {}) => ({ email: yEmail, status: 'requested', via: 'request', uid: yUid, name: '새 선생님', note: '3학년 담임입니다', at: serverTimestamp(), ...extra });

  await must('새 계정: 내 권한 문서를 읽어 본다 (없어도 된다)', () => getDoc(access(Y, yEmail)));
  await mustNot('새 계정: 승인 없이 개인 공간을 만든다', () => setDoc(doc(Y.db, 'spaces', ys), personalOf(yUid)));
  await mustNot('새 계정: 승인 없이 내 공간에 항목을 쓴다', () => setDoc(yItem, memo('몰래')));
  await mustNot('새 계정: 승인 없이 내 공간 설정을 읽는다', () => getDoc(doc(Y.db, 'spaces', ys, 'settings', 'common')));
  await mustNot('새 계정: 승인 없이 공휴일을 읽는다', () => getDoc(doc(Y.db, 'holidays', '2026')));
  await mustNot('새 계정: 승인 없이 나이스 키를 읽는다', () => getDoc(doc(Y.db, 'sharedConfig', 'neis')));
  await mustNot('새 계정: 승인 없이 오류를 보낸다', () => setDoc(doc(Y.db, 'v5Errors', `rc_sp5_${tag}`), { kind: 'error' }));
  await mustNot('새 계정: 스스로 승인 문서를 만든다', () => setDoc(access(Y, yEmail), { email: yEmail, status: 'approved', via: 'admin', decidedBy: yEmail, decidedAt: serverTimestamp() }));
  await mustNot('새 계정: 기존 사용자라며 승인 문서를 만든다 (개인 공간 없음)', () => setDoc(access(Y, yEmail), existingOf(yEmail, yUid)));
  await mustNot('새 계정: 남의 메일로 신청한다', () => setDoc(access(Y, `rc-other-${tag}@example.com`), req({ email: `rc-other-${tag}@example.com` })));
  await mustNot('새 계정: 신청에 모르는 칸', () => setDoc(access(Y, yEmail), req({ extra: 1 })));
  await mustNot('새 계정: 남길 말 301자', () => setDoc(access(Y, yEmail), req({ note: 'x'.repeat(301) })));
  await mustNot('새 계정: 신청 시각을 기기 시각으로', () => setDoc(access(Y, yEmail), req({ at: deviceTime() })));
  await mustNot('새 계정: 신청을 승인 상태로', () => setDoc(access(Y, yEmail), req({ status: 'approved' })));
  await mustNot('새 계정: 권한 목록을 읽는다', () => getDocs(collection(Y.db, 'sp5Access')));
  await must('새 계정: SP5 사용을 신청한다', () => setDoc(access(Y, yEmail), req()));
  await mustNot('새 계정: 기다리는 동안 스스로 승인으로 바꾼다', () => updateDoc(access(Y, yEmail), { status: 'approved' }));
  await mustNot('새 계정: 기다리는 동안 신청을 덮어쓴다', () => setDoc(access(Y, yEmail), req({ note: '다시' })));
  await mustNot('새 계정: 신청을 지운다', () => deleteDoc(access(Y, yEmail)));
  await mustNot('신청만으로는 개인 공간을 만들지 못한다', () => setDoc(doc(Y.db, 'spaces', ys), personalOf(yUid)));

  await mustNot('관리자가 아닌 계정이 권한 목록을 읽는다', () => getDocs(collection(X.db, 'sp5Access')));
  await mustNot('관리자가 아닌 계정이 남의 신청을 읽는다', () => getDoc(access(X, yEmail)));
  await mustNot('관리자가 아닌 계정이 승인한다', () => updateDoc(access(X, yEmail), decide('approved', 'stranger@example.com')));
  await must('관리자가 권한 목록을 읽는다', async () => {
    const snap = await getDocs(collection(D.db, 'sp5Access'));
    if (!snap.docs.some((d) => d.id === yEmail)) throw new Error('신청이 목록에 없다');
  });
  await must('관리자가 기다리는 신청만 묻는다', () => getDocs(query(collection(D.db, 'sp5Access'), where('status', '==', 'requested'))));
  await mustNot('관리자: 결정하며 신청 글을 바꾼다', () => updateDoc(access(D, yEmail), { ...decide('approved'), note: '바꿈' }));
  await mustNot('관리자: 누가를 남으로', () => updateDoc(access(D, yEmail), decide('approved', 'someone@example.com')));
  await mustNot('관리자: 모르는 상태', () => updateDoc(access(D, yEmail), decide('maybe')));
  await mustNot('관리자: 결정 시각을 기기 시각으로', () => updateDoc(access(D, yEmail), { status: 'approved', decidedBy: DEV, decidedAt: deviceTime() }));
  await must('관리자가 신청을 승인한다', () => updateDoc(access(D, yEmail), decide('approved')));
  await must('승인되면 개인 공간을 만들고 항목을 쓰고 읽는다', async () => {
    await setDoc(doc(Y.db, 'spaces', ys), personalOf(yUid));
    await setDoc(yItem, memo('승인 뒤 메모'));
    if (!(await getDoc(yItem)).exists()) throw new Error('못 읽었다');
  });
  await must('승인되면 공휴일을 읽는다', () => getDoc(doc(Y.db, 'holidays', '2026')));
  await mustNot('승인된 계정도 남의 권한 문서를 읽지 못한다', () => getDoc(access(Y, DEV)));
  await must('관리자가 뺀다', () => updateDoc(access(D, yEmail), decide('revoked')));
  await mustNot('빠지면 개인 공간이 있어도 항목을 읽지 못한다', () => getDoc(yItem));
  await mustNot('빠지면 개인 공간 문서도 읽지 못한다', () => getDoc(doc(Y.db, 'spaces', ys)));
  await mustNot('빠지면 스스로 기존 사용자로 다시 오르지 못한다', () => setDoc(access(Y, yEmail), existingOf(yEmail, yUid)));
  await must('빠진 뒤 다시 신청한다', () => setDoc(access(Y, yEmail), req({ note: '다시 부탁드립니다' })));
  await mustNot('다시 신청해도 승인 전에는 막힌다', () => getDoc(yItem));
  await must('관리자가 거절한다', () => updateDoc(access(D, yEmail), decide('denied')));
  await must('거절된 뒤 다시 신청한다', () => setDoc(access(Y, yEmail), req()));
  await mustNot('관리자도 권한 문서를 지우지 못한다 (지우면 기존 사용자처럼 되살아난다)', () => deleteDoc(access(D, yEmail)));

  console.log('\n[SP5 메일로 곧바로 주기] — 관리자만, 아직 신청하지 않은 사람에게');
  const zEmail = `rc-sp5z-${tag}@example.com`;
  const grant = (extra = {}) => ({ email: zEmail, status: 'approved', via: 'admin', decidedBy: DEV, decidedAt: serverTimestamp(), ...extra });
  await mustNot('관리자가 아닌 계정이 메일로 권한을 준다', () => setDoc(access(X, zEmail), grant({ decidedBy: 'stranger@example.com' })));
  await mustNot('관리자: 대문자가 든 메일 문서', () => setDoc(access(D, `RC-SP5Z-${tag}@example.com`), grant({ email: `RC-SP5Z-${tag}@example.com` })));
  await mustNot('관리자: 메일 모양이 아닌 문서', () => setDoc(access(D, `rc-sp5z-${tag}`), grant({ email: `rc-sp5z-${tag}` })));
  await mustNot('관리자: 주면서 거절 상태', () => setDoc(access(D, zEmail), grant({ status: 'denied' })));
  await mustNot('관리자: 주면서 신청 칸을 꾸민다', () => setDoc(access(D, zEmail), grant({ note: '꾸민 글' })));
  await must('관리자가 메일로 곧바로 권한을 준다', () => setDoc(access(D, zEmail), grant()));
  const Z = client('sp5Granted');
  const zUid = await login(Z, zEmail, { approve: false });
  await verifyEmail(Z, zUid);
  await must('받은 계정이 처음 들어와 개인 공간을 만든다', () => setDoc(doc(Z.db, 'spaces', `u_${zUid}`), personalOf(zUid)));
  await must('받은 계정이 내 권한 문서를 읽는다', async () => {
    if ((await getDoc(access(Z, zEmail))).data()?.status !== 'approved') throw new Error('승인이 아니다');
  });

  console.log('\n[SP5 기존 사용자] — P65 전에 개인 공간이 있던 계정은 승인 없이 그대로, 빠지면 막힌다');
  const gEmail = `rc-sp5g-${tag}@example.com`;
  const G = client('sp5Existing');
  const gUid = await login(G, gEmail, { approve: false });
  await verifyEmail(G, gUid);
  await ownerWrite(`spaces/u_${gUid}`, { kind: 'personal', name: '', ownerId: gUid, members: { [gUid]: 'owner' }, v: 1 });
  const gItem = doc(G.db, 'spaces', `u_${gUid}`, 'items', 'rc_g');
  await must('기존 사용자: 권한 문서 없이 제 공간을 쓰고 읽는다', async () => {
    await setDoc(gItem, memo('기존 사용자 메모'));
    if (!(await getDoc(gItem)).exists()) throw new Error('못 읽었다');
  });
  await mustNot('기존 사용자: 올리며 모르는 칸', () => setDoc(access(G, gEmail), existingOf(gEmail, gUid, { note: 'x' })));
  await mustNot('기존 사용자: 남의 uid로 올린다', () => setDoc(access(G, gEmail), existingOf(gEmail, 'someone')));
  await must('기존 사용자: 스스로 승인 목록에 오른다 (via existing)', () => setDoc(access(G, gEmail), existingOf(gEmail, gUid, { name: '기존 선생님' })));
  await must('기존 사용자: 오른 뒤에도 제 공간을 쓴다', () => getDoc(gItem));
  await must('관리자가 기존 사용자를 뺀다', () => updateDoc(access(D, gEmail), decide('revoked')));
  await mustNot('빠진 기존 사용자는 제 공간을 쓰지 못한다', () => getDoc(gItem));

  console.log('\n[SP5 메일 확인 안 된 계정] — 승인 문서는 메일 확인된 계정에서만 듣는다');
  const hEmail = `rc-sp5h-${tag}@example.com`;
  const H = client('sp5Unverified');
  const hUid = await login(H, hEmail, { approve: false });
  await mustNot('메일 확인이 안 된 계정은 신청하지 못한다', () =>
    setDoc(access(H, hEmail), { email: hEmail, status: 'requested', via: 'request', uid: hUid, name: '', note: '', at: serverTimestamp() }));
  await must('관리자가 그 메일에 권한을 준다', () => setDoc(access(D, hEmail), { email: hEmail, status: 'approved', via: 'admin', decidedBy: DEV, decidedAt: serverTimestamp() }));
  await mustNot('메일 확인이 안 된 계정은 승인 문서가 있어도 개인 공간을 만들지 못한다', () => setDoc(doc(H.db, 'spaces', `u_${hUid}`), personalOf(hUid)));

  for (const c of [Y, Z, G, H]) await deleteApp(c.app).catch(() => {});
}

// 승인 받기를 끈 동안 (P102 - sp5Open() = true): 메일 확인된 계정이면 누구나 서버를 쓴다 · 뺀 사람도 · 메일 확인이 안 된 계정은 그대로 막힘 ·
// 권한 문서·목록 자리는 그대로(남의 문서는 못 읽고 목록은 관리자만 - 다시 켜면 그대로 쓴다)
async function runSp5Open({ D }) {
  const DEV = D.auth.currentUser.email.toLowerCase();
  const tag = Date.now().toString(36);
  const access = (c, email) => doc(c.db, 'sp5Access', email);
  const personalOf = (uid) => ({ kind: 'personal', name: '', ownerId: uid, members: { [uid]: 'owner' }, createdAt: Date.now(), updatedAt: Date.now(), v: 1 });
  const memo = (text) => ({ kind: 'note', date: null, text, labelIds: [], order: 'a0', createdAt: Date.now(), authorId: 'rc', deletedAt: null, updatedAt: serverTimestamp(), v: 1 });

  console.log('\n[SP5 사용 권한 - 승인 받기를 끈 동안] — 메일 확인된 계정이면 누구나 (P102)');
  const Y = client('sp5OpenNew');
  const yEmail = `rc-sp5o-${tag}@example.com`;
  const yUid = await login(Y, yEmail, { approve: false });
  await verifyEmail(Y, yUid);
  const ys = `u_${yUid}`;
  const yItem = doc(Y.db, 'spaces', ys, 'items', 'rc_yo');
  await must('새 계정: 승인 없이 개인 공간을 만들고 항목을 쓰고 읽는다', async () => {
    await setDoc(doc(Y.db, 'spaces', ys), personalOf(yUid));
    await setDoc(yItem, memo('승인 없이 메모'));
    if (!(await getDoc(yItem)).exists()) throw new Error('못 읽었다');
  });
  await must('새 계정: 승인 없이 공휴일을 읽는다', () => getDoc(doc(Y.db, 'holidays', '2026')));
  await must('새 계정: 승인 없이 내 공간 설정을 읽는다', () => getDoc(doc(Y.db, 'spaces', ys, 'settings', 'common')));
  await mustNot('새 계정: 권한 목록을 읽는다 (목록은 그대로 관리자만)', () => getDocs(collection(Y.db, 'sp5Access')));
  await mustNot('새 계정: 남의 권한 문서를 읽는다', () => getDoc(access(Y, DEV)));
  await mustNot('새 계정: 스스로 승인 문서를 만든다', () => setDoc(access(Y, yEmail), { email: yEmail, status: 'approved', via: 'admin', decidedBy: yEmail, decidedAt: serverTimestamp() }));
  await mustNot('새 계정: 남의 개인 공간을 읽는다', () => getDoc(doc(Y.db, 'spaces', `u_${D.auth.currentUser.uid}`)));
  await must('관리자는 권한 목록을 그대로 읽는다', () => getDocs(collection(D.db, 'sp5Access')));
  await must('관리자가 메일로 권한을 주고 뺀다 (다시 켤 때를 위해 자리는 그대로)', async () => {
    await setDoc(access(D, yEmail), { email: yEmail, status: 'approved', via: 'admin', decidedBy: DEV, decidedAt: serverTimestamp() });
    await updateDoc(access(D, yEmail), { status: 'revoked', decidedBy: DEV, decidedAt: serverTimestamp() });
  });
  await must('끈 동안은 뺀 사람도 제 공간을 쓴다', () => getDoc(yItem));

  console.log('\n[SP5 메일 확인 안 된 계정 - 승인 받기를 끈 동안] — 그대로 막힌다');
  const H = client('sp5OpenUnverified');
  const hEmail = `rc-sp5oh-${tag}@example.com`;
  const hUid = await login(H, hEmail, { approve: false });
  await mustNot('메일 확인이 안 된 계정은 개인 공간을 만들지 못한다', () => setDoc(doc(H.db, 'spaces', `u_${hUid}`), personalOf(hUid)));
  await mustNot('메일 확인이 안 된 계정은 공휴일을 읽지 못한다', () => getDoc(doc(H.db, 'holidays', '2026')));

  for (const c of [Y, H]) await deleteApp(c.app).catch(() => {});
}

// ─── V5: spaces · spaceInvites · v5alarms · v5Errors · v5Mail · 대화(P96에 걷음) ─
//
// '문서가 없으면 막힌 것으로 친다'를 쓰지 않는다. 읽기 시험은 문서가 있는 데서만
// 하므로, 규칙이 열려 있으면 그대로 '그런데 됐다'가 나온다.
async function runV5({ A, B, X, D, aUid, bUid, xUid }) {
  const now = () => Date.now();
  const space = (c, sid) => doc(c.db, 'spaces', sid);
  const item = (c, sid, id) => doc(c.db, 'spaces', sid, 'items', id);
  const invite = (c, code) => doc(c.db, 'spaceInvites', code);
  // 저장 도우미(src/data/repo)가 적는 모양 - 서버 시각·지운 표시 null·판
  const note = (text) => ({
    kind: 'note', date: null, text, labelIds: [], order: 'a0',
    createdAt: now(), authorId: 'rc', deletedAt: null, updatedAt: serverTimestamp(), v: 1,
  });

  // 개인 공간 시험은 점검 전용 계정 X로 한다(teacher의 개인 공간은 앱·seed가 만든다).
  const xs = `u_${xUid}`;
  const personal = { kind: 'personal', name: '', ownerId: xUid, members: { [xUid]: 'owner' }, createdAt: now(), updatedAt: now(), v: 1 };

  console.log('\n══════════ V5 ══════════');
  console.log('\n[V5 개인 공간] — 그 사람만');
  await must('내 개인 공간 문서를 읽어 본다 (없어도 된다)', async () => {
    await getDoc(space(X, xs));
  });
  await must('내 개인 공간을 만든다', async () => {
    await setDoc(space(X, xs), personal);
  });
  await must('내 공간에 항목을 쓰고 읽는다', async () => {
    await setDoc(item(X, xs, 'rc_x'), note('X의 메모'));
    if (!(await getDoc(item(X, xs, 'rc_x'))).exists()) throw new Error('못 읽었다');
  });
  await mustNot('남의 이름(u_다른 uid)으로 개인 공간을 만든다', async () => {
    await setDoc(space(X, 'u_somebody_else'), personal);
  });
  await mustNot('남의 개인 공간 문서를 읽는다', async () => {
    await getDoc(space(A, xs));
  });
  await mustNot('남의 개인 공간 항목을 읽는다', async () => {
    await getDoc(item(A, xs, 'rc_x'));
  });
  await mustNot('남의 개인 공간 항목을 목록으로 읽는다', async () => {
    await getDocs(collection(A.db, 'spaces', xs, 'items'));
  });
  await mustNot('남의 개인 공간에 항목을 쓴다', async () => {
    await setDoc(item(A, xs, 'rc_a'), note('A가 몰래 씀'));
  });
  await mustNot('개인 공간에 남을 구성원으로 넣는다', async () => {
    await updateDoc(space(X, xs), { [`members.${aUid}`]: 'member' });
  });
  await mustNot('남이 내 개인 공간에 스스로 들어온다', async () => {
    await updateDoc(space(A, xs), { [`members.${aUid}`]: 'member' });
  });
  await mustNot('개인 공간을 그룹으로 바꾼다', async () => {
    await updateDoc(space(X, xs), { kind: 'group' });
  });
  await mustNot('개인 공간 문서를 지운다', async () => {
    await deleteDoc(space(X, xs));
  });
  await must('내 항목을 지운다', async () => {
    await deleteDoc(item(X, xs, 'rc_x'));
  });

  console.log('\n[V5 항목·라벨 모양] — 종류·지운 표시·판·서버 시각만 본다');
  const label = (name) => ({
    kind: 'note', name, color: '#888', parentId: null, order: 'a0',
    createdAt: now(), authorId: 'rc', deletedAt: null, updatedAt: serverTimestamp(), v: 1,
  });
  const label1 = doc(X.db, 'spaces', xs, 'labels', 'rc_l');
  await must('저장 도우미 모양으로 항목을 만든다', async () => {
    await setDoc(item(X, xs, 'rc_m'), note('모양 점검'));
  });
  await must('칸을 고치며 서버 시각을 붙인다', async () => {
    await updateDoc(item(X, xs, 'rc_m'), { text: '고침', updatedAt: serverTimestamp() });
  });
  await must('지운 표시를 붙인다', async () => {
    await updateDoc(item(X, xs, 'rc_m'), { deletedAt: serverTimestamp(), deletedBy: xUid, updatedAt: serverTimestamp() });
  });
  await must('되살린다 (지운 표시 null)', async () => {
    await updateDoc(item(X, xs, 'rc_m'), { deletedAt: null, deletedBy: deleteField(), updatedAt: serverTimestamp() });
  });
  await mustNot('서버 시각을 빠뜨리고 칸만 고친다 (다른 기기에 가지 않는다)', async () => {
    await updateDoc(item(X, xs, 'rc_m'), { text: '서버 시각 없이' });
  });
  await mustNot('기기 시각(ms)을 updatedAt에 쓴다', async () => {
    await setDoc(item(X, xs, 'rc_m2'), { ...note('기기 시각'), updatedAt: now() });
  });
  await mustNot('deletedAt 칸 없이 만든다 (쿼리로 거를 수 없다)', async () => {
    const { deletedAt: _omit, ...rest } = note('지운 표시 없음');
    await setDoc(item(X, xs, 'rc_m2'), rest);
  });
  await mustNot('deletedAt에 글자를 쓴다', async () => {
    await setDoc(item(X, xs, 'rc_m2'), { ...note('틀린 지운 표시'), deletedAt: 'yes' });
  });
  await mustNot("종류가 'event'·'note'가 아닌 항목", async () => {
    await setDoc(item(X, xs, 'rc_m2'), { ...note('틀린 종류'), kind: 'task' });
  });
  await mustNot('판(v)이 없는 항목', async () => {
    const { v: _omit, ...rest } = note('판 없음');
    await setDoc(item(X, xs, 'rc_m2'), rest);
  });
  await must('라벨을 만든다', async () => {
    await setDoc(label1, label('수업'));
  });
  await mustNot('종류 없는 라벨', async () => {
    const { kind: _omit, ...rest } = label('종류 없음');
    await setDoc(doc(X.db, 'spaces', xs, 'labels', 'rc_l2'), rest);
  });
  await must('설정 문서는 모양을 보지 않는다', async () => {
    await setDoc(doc(X.db, 'spaces', xs, 'settings', 'rc_settings'), { fontScale: 1.1 });
  });
  await must('영구 지우기 (모양과 상관없이)', async () => {
    await deleteDoc(item(X, xs, 'rc_m'));
    await deleteDoc(label1);
    await deleteDoc(doc(X.db, 'spaces', xs, 'settings', 'rc_settings'));
  });

  const gs = 'g_rulecheck';
  const code = 'V5RULECHK';
  const code2 = 'V5RULECK2';
  const code3 = 'V5RULECK3';
  const group = {
    kind: 'group', name: '규칙 점검 그룹', ownerId: aUid, members: { [aUid]: 'owner' },
    inviteCode: code, createdAt: now(), updatedAt: now(), v: 1,
  };

  console.log('\n[V5 그룹 만들기·초대 코드]');
  await mustNot('처음부터 남을 구성원으로 넣어 그룹을 만든다', async () => {
    await setDoc(space(A, 'g_rulecheck_bad'), { ...group, members: { [aUid]: 'owner', [bUid]: 'member' } });
  });
  await mustNot('g_로 시작하지 않는 이름으로 그룹을 만든다', async () => {
    await setDoc(space(A, 'rulecheck'), group);
  });
  await must('그룹 공간과 초대 코드를 한 묶음으로 만든다 (getAfter)', async () => {
    const b = writeBatch(A.db);
    b.set(space(A, gs), group);
    b.set(invite(A, code), { sid: gs, ownerId: aUid });
    await b.commit();
  });
  await must('주인이 그룹에 항목을 쓴다', async () => {
    await setDoc(item(A, gs, 'rc_g1'), note('그룹 메모'));
  });
  await mustNot('남이 내 그룹을 가리키는 초대 코드를 만든다', async () => {
    await setDoc(invite(X, 'V5HIJACK'), { sid: gs, ownerId: xUid });
  });
  await mustNot('남이 이미 있는 초대 코드를 덮는다', async () => {
    await setDoc(invite(X, code), { sid: xs, ownerId: xUid });
  });
  await mustNot('초대 코드를 목록으로 훑는다', async () => {
    await getDocs(collection(X.db, 'spaceInvites'));
  });

  console.log('\n[V5 참여] — 나만, member로만, 지금 열린 코드를 joinCodes.<나>에 (P14-1)');
  await must('코드를 아는 사람은 초대 코드 하나를 읽는다', async () => {
    const d = await getDoc(invite(B, code));
    if (d.data()?.sid !== gs) throw new Error('초대 코드를 못 읽었다');
  });
  await mustNot('참여 전에는 그룹 문서를 읽지 못한다', async () => {
    await getDoc(space(B, gs));
  });
  await mustNot('참여 전에는 그룹 항목을 읽지 못한다', async () => {
    await getDoc(item(B, gs, 'rc_g1'));
  });
  await mustNot('공간 전체를 목록으로 훑는다', async () => {
    await getDocs(collection(X.db, 'spaces'));
  });
  await mustNot("스스로 'owner'로 참여한다", async () => {
    await updateDoc(space(X, gs), { [`members.${xUid}`]: 'owner', [`joinCodes.${xUid}`]: code });
  });
  await mustNot('참여하면서 남도 함께 넣는다', async () => {
    await updateDoc(space(X, gs), { [`members.${xUid}`]: 'member', [`members.${bUid}`]: 'member', [`joinCodes.${xUid}`]: code });
  });
  await mustNot('참여하면서 그룹 이름도 바꾼다', async () => {
    await updateDoc(space(X, gs), { [`members.${xUid}`]: 'member', [`joinCodes.${xUid}`]: code, name: 'X가 바꿈' });
  });
  await mustNot('코드 없이 그룹 이름(sid)만 알고 참여한다', async () => {
    await updateDoc(space(X, gs), { [`members.${xUid}`]: 'member', updatedAt: now() });
  });
  await mustNot('틀린 코드로 참여한다', async () => {
    await updateDoc(space(X, gs), { [`members.${xUid}`]: 'member', [`joinCodes.${xUid}`]: 'WRONG1', updatedAt: now() });
  });
  await mustNot('참여하면서 남의 joinCodes 칸도 적는다', async () => {
    await updateDoc(space(X, gs), { [`members.${xUid}`]: 'member', [`joinCodes.${xUid}`]: code, [`joinCodes.${bUid}`]: code, updatedAt: now() });
  });
  await must('맞는 코드로 나만 member로 참여한다', async () => {
    await updateDoc(space(B, gs), { [`members.${bUid}`]: 'member', [`joinCodes.${bUid}`]: code, updatedAt: now() });
  });
  await mustNot('앞사람이 맞는 코드로 들어온 뒤 코드 없이 참여한다 (남은 joinCodes 값)', async () => {
    await updateDoc(space(X, gs), { [`members.${xUid}`]: 'member', updatedAt: now() });
  });
  await must('참여한 뒤 그룹 문서를 읽는다', async () => {
    if (!(await getDoc(space(B, gs))).exists()) throw new Error('못 읽었다');
  });
  await must('참여한 뒤 그룹 항목을 읽고 쓴다', async () => {
    if (!(await getDoc(item(B, gs, 'rc_g1'))).exists()) throw new Error('못 읽었다');
    await setDoc(item(B, gs, 'rc_g2'), note('B가 남긴 메모'));
  });
  await must("내 공간 목록 (where members.<uid> in ['owner','member'])", async () => {
    const s = await getDocs(query(collection(B.db, 'spaces'), where(`members.${bUid}`, 'in', ['owner', 'member'])));
    if (!s.docs.some((d) => d.id === gs)) throw new Error('내 그룹이 안 나온다');
  });

  console.log('\n[V5 구성원이 못 하는 것]');
  await mustNot('그룹 이름을 바꾼다', async () => {
    await updateDoc(space(B, gs), { name: 'B가 바꿈' });
  });
  await mustNot('주인을 뺀다', async () => {
    await updateDoc(space(B, gs), { [`members.${aUid}`]: deleteField() });
  });
  await mustNot('스스로 owner가 된다', async () => {
    await updateDoc(space(B, gs), { [`members.${bUid}`]: 'owner' });
  });
  await mustNot('그룹을 지운다', async () => {
    await deleteDoc(space(B, gs));
  });

  // 내보내기 (P14-1 ■2 - data/spaces removeMember): 주인 갈래로 members·joinCodes·people을 지우고 코드도 바꾼다
  console.log('\n[V5 내보내기] — 주인만, 코드도 바꾼다');
  await must('(준비) 구성원 이름 people/B', async () => {
    await setDoc(doc(B.db, 'spaces', gs, 'people', bUid), { name: 'B', updatedAt: now(), v: 1 });
  });
  await must('주인이 구성원을 내보낸다 (members·joinCodes·people + 새 코드 한 묶음)', async () => {
    const b = writeBatch(A.db);
    b.update(space(A, gs), { [`members.${bUid}`]: deleteField(), [`joinCodes.${bUid}`]: deleteField(), inviteCode: code2, updatedAt: now() });
    b.set(invite(A, code2), { sid: gs, ownerId: aUid });
    b.delete(doc(A.db, 'spaces', gs, 'people', bUid));
    await b.commit();
  });
  await must('주인이 옛 코드 문서를 지운다 (묶음 밖)', async () => {
    await deleteDoc(invite(A, code));
  });
  await mustNot('내보낸 사람은 그룹 항목을 못 읽는다', async () => {
    await getDoc(item(B, gs, 'rc_g1'));
  });
  await mustNot('내보낸 사람이 옛 코드로 다시 참여한다', async () => {
    await updateDoc(space(B, gs), { [`members.${bUid}`]: 'member', [`joinCodes.${bUid}`]: code, updatedAt: now() });
  });
  await must('내보낸 사람도 새 코드를 받으면 다시 참여한다', async () => {
    await updateDoc(space(B, gs), { [`members.${bUid}`]: 'member', [`joinCodes.${bUid}`]: code2, updatedAt: now() });
  });

  console.log('\n[V5 나가기·코드 바꾸기·초대 닫기]');
  await must('구성원이 나간다', async () => {
    await updateDoc(space(B, gs), { [`members.${bUid}`]: deleteField() });
  });
  await mustNot('나간 뒤에는 그룹 항목을 못 읽는다', async () => {
    await getDoc(item(B, gs, 'rc_g1'));
  });
  await mustNot('주인은 나가지 못한다', async () => {
    await updateDoc(space(A, gs), { [`members.${aUid}`]: deleteField() });
  });
  await must('주인이 초대 코드를 바꾼다 (공간 inviteCode + 새 코드 한 묶음, 옛 코드 지우기)', async () => {
    const b = writeBatch(A.db);
    b.update(space(A, gs), { inviteCode: code3, updatedAt: now() });
    b.set(invite(A, code3), { sid: gs, ownerId: aUid });
    b.delete(invite(A, code2));
    await b.commit();
  });
  await mustNot('코드가 바뀐 뒤 옛 코드로 참여한다', async () => {
    await updateDoc(space(B, gs), { [`members.${bUid}`]: 'member', [`joinCodes.${bUid}`]: code2, updatedAt: now() });
  });
  await mustNot('코드가 바뀐 뒤 나갈 때 남은 옛 코드 칸으로 참여한다', async () => {
    await updateDoc(space(B, gs), { [`members.${bUid}`]: 'member', updatedAt: now() });
  });
  await must('새 코드로는 참여한다', async () => {
    await updateDoc(space(B, gs), { [`members.${bUid}`]: 'member', [`joinCodes.${bUid}`]: code3, updatedAt: now() });
  });
  await must('구성원이 다시 나간다', async () => {
    await updateDoc(space(B, gs), { [`members.${bUid}`]: deleteField(), updatedAt: now() });
  });
  await must('주인이 초대를 닫는다 (inviteCode 지우기)', async () => {
    await updateDoc(space(A, gs), { inviteCode: deleteField() });
  });
  await mustNot('초대가 닫히면 코드를 적어도 참여하지 못한다', async () => {
    await updateDoc(space(B, gs), { [`members.${bUid}`]: 'member', [`joinCodes.${bUid}`]: code3, updatedAt: now() });
  });

  // 예전 V4 그룹 가져오기 갈래(P8-4 ■2 - V4 구성원이 g_{V4 id}를 남까지 넣어 만들었다)는 11-11 P31에 뗐다
  console.log('\n[V5 그룹 만들기] — 나 혼자 주인으로만 (V4 그룹 가져오기 갈래 없음 - P31)');
  const v4like = { kind: 'group', name: 'V4 그룹', ownerId: aUid, members: { [aUid]: 'owner', [bUid]: 'member' }, createdAt: now(), updatedAt: now(), v: 1 };
  await mustNot('구성원이 남(A)을 주인으로 넣어 만든다 (옛 V4 가져오기 모양)', () => setDoc(space(B, 'g_v4grpRulecheck'), v4like));
  await mustNot('주인이 남(B)을 함께 넣어 만든다', () => setDoc(space(A, 'g_v4grpRulecheck'), v4like));

  console.log('\n[V5 v5alarms] — 함수만');
  await mustNot('앱이 알림 큐를 읽는다', async () => {
    await getDoc(doc(A.db, 'v5alarms', 'rc_g1'));
  });
  await mustNot('앱이 알림 큐에 쓴다', async () => {
    await setDoc(doc(A.db, 'v5alarms', 'rc_g1'), { pendingAt: now() });
  });

  console.log('\n[V5 v5Errors] — 제 오류는 만들기만, 읽기·지우기는 개발자 (P14-2)');
  // src/data/errorReport.ts가 보내는 모양 (expireAt = 30일 뒤)
  const report = (uid, extra = {}) => ({
    kind: 'error', message: 'TypeError: x is undefined', stack: 'at f (A.tsx:1:2)', note: '', build: 'rc', scope: 'day',
    device: 'pc', standalone: false, ua: 'rule-check', uid, at: serverTimestamp(), expireAt: new Date(now() + 30 * 86400000), ...extra,
  });
  const errDoc = (c, id) => doc(c.db, 'v5Errors', id);
  await must('로그인한 사람이 제 오류를 보낸다', async () => {
    await setDoc(errDoc(A, 'rc_e1'), report(aUid));
  });
  await mustNot('남의 uid로 보낸다', async () => {
    await setDoc(errDoc(A, 'rc_e2'), report(bUid));
  });
  await mustNot('긴 문장 (301자)', async () => {
    await setDoc(errDoc(A, 'rc_e3'), report(aUid, { message: 'x'.repeat(301) }));
  });
  await mustNot('긴 스택 (1501자)', async () => {
    await setDoc(errDoc(A, 'rc_e3'), report(aUid, { stack: 'x'.repeat(1501) }));
  });
  await mustNot('모르는 칸 (메모 글)', async () => {
    await setDoc(errDoc(A, 'rc_e3'), report(aUid, { text: '김철수 상담' }));
  });
  await mustNot('모르는 종류', async () => {
    await setDoc(errDoc(A, 'rc_e3'), report(aUid, { kind: 'log' }));
  });
  await mustNot('서버 시각이 아닌 at', async () => {
    await setDoc(errDoc(A, 'rc_e3'), report(aUid, { at: deviceTime() }));
  });
  await mustNot('먼 expireAt (40일 - TTL을 피해 오래 남기기)', async () => {
    await setDoc(errDoc(A, 'rc_e3'), report(aUid, { expireAt: new Date(now() + 40 * 86400000) }));
  });
  await mustNot('칸을 빼고 보낸다 (stack 없이)', async () => {
    const { stack: _s, ...rest } = report(aUid);
    await setDoc(errDoc(A, 'rc_e3'), rest);
  });
  await mustNot('보낸 사람도 제 오류를 읽지 못한다', async () => {
    await getDoc(errDoc(A, 'rc_e1'));
  });
  await mustNot('개발자 아닌 사람의 목록', async () => {
    await getDocs(collection(B.db, 'v5Errors'));
  });
  await mustNot('보낸 오류를 고친다', async () => {
    await updateDoc(errDoc(A, 'rc_e1'), { message: 'changed' });
  });
  await mustNot('개발자 아닌 사람이 지운다', async () => {
    await deleteDoc(errDoc(A, 'rc_e1'));
  });
  // (메일 확인이 안 된 슈퍼 메일 시험은 [나이스 키] 첫머리 - P84-2 슈퍼 메일이 하나라 확인 표시 전의 같은 계정으로)
  await must('개발자가 목록을 읽는다', async () => {
    const snap = await getDocs(collection(D.db, 'v5Errors'));
    if (!snap.docs.some((d) => d.id === 'rc_e1')) throw new Error('보낸 오류가 목록에 없다');
  });
  await must('개발자가 지운다', async () => {
    await deleteDoc(errDoc(D, 'rc_e1'));
  });

  console.log('\n[관리자 더하기 admin/admins] — 슈퍼 + 슈퍼가 더한 계정, 목록은 관리자가 읽고 슈퍼만 고친다 (P33-1 · P84-2)');
  const E = client('extraAdmin');
  await verifyEmail(E, await login(E, 'rc-admin@example.com'));
  const adminsDoc = (c) => doc(c.db, 'admin', 'admins');
  const adminsOf = (emails, by = 'admin.schoolplanner@gmail.com', extra = {}) => ({ emails, updatedAt: Date.now(), updatedBy: by, ...extra });
  await mustNot('더하기 전: 확인된 일반 계정이 공휴일을 쓴다', () => setDoc(doc(E.db, 'holidays', '1999'), { days: [] }));
  await mustNot('더하기 전: 일반 계정이 관리자 목록을 읽는다', () => getDoc(adminsDoc(E)));
  await mustNot('일반 계정이 스스로 관리자 목록에 든다', () => setDoc(adminsDoc(E), adminsOf(['rc-admin@example.com'], 'rc-admin@example.com')));
  await mustNot('관리자: 목록에 모르는 칸', () => setDoc(adminsDoc(D), adminsOf(['rc-admin@example.com'], undefined, { note: 'x' })));
  await mustNot('관리자: 적은 사람을 남으로', () => setDoc(adminsDoc(D), adminsOf(['rc-admin@example.com'], 'someone@example.com')));
  await mustNot('관리자: emails가 목록이 아니다', () => setDoc(adminsDoc(D), adminsOf('rc-admin@example.com')));
  await mustNot('관리자: 51명', () => setDoc(adminsDoc(D), adminsOf(Array.from({ length: 51 }, (_, i) => `a${i}@example.com`))));
  await must('슈퍼가 계정을 더한다', () => setDoc(adminsDoc(D), adminsOf(['rc-admin@example.com', 'rc-admin2@example.com'])));
  await must('더한 관리자가 목록을 읽는다', async () => {
    const d = await getDoc(adminsDoc(E));
    if (!d.data()?.emails?.includes('rc-admin@example.com')) throw new Error('목록에 내가 없다');
  });
  await must('더한 관리자가 공휴일을 쓴다', () => setDoc(doc(E.db, 'holidays', '1999'), { days: [] }));
  await must('더한 관리자가 모두가 읽는 설정을 쓴다', () => setDoc(doc(E.db, 'sharedConfig', 'rc_admin'), { v: 1 }));
  await must('더한 관리자가 오류 기록을 읽는다', () => getDocs(query(collection(E.db, 'v5Errors'), limit(1))));
  await must('더한 관리자가 관리자 설정(admin/config)을 읽는다', () => getDoc(doc(E.db, 'admin', 'config')));
  await mustNot('관리자가 아니면 목록을 읽지 못한다', () => getDoc(adminsDoc(X)));
  await mustNot('관리자가 아니면 목록을 지우지 못한다', () => deleteDoc(adminsDoc(X)));
  const E2 = client('extraAdminUnverified');
  await login(E2, 'rc-admin2@example.com', { approve: false });
  await mustNot('메일 확인이 안 된 계정은 목록에 있어도 오류 기록을 읽지 못한다', () => getDocs(query(collection(E2.db, 'v5Errors'), limit(1))));
  await mustNot('메일 확인이 안 된 계정은 목록에 있어도 공휴일을 쓰지 못한다', () => setDoc(doc(E2.db, 'holidays', '1998'), { days: [] }));
  // P84-2: 더한 관리자는 목록을 보기만 - 더하기·빼기·지우기는 슈퍼만
  await mustNot('더한 관리자가 다른 관리자를 뺀다', () => setDoc(adminsDoc(E), adminsOf(['rc-admin@example.com'], 'rc-admin@example.com')));
  await mustNot('더한 관리자가 관리자를 더한다', () => setDoc(adminsDoc(E), adminsOf(['rc-admin@example.com', 'rc-admin2@example.com', 'rc-admin3@example.com'], 'rc-admin@example.com')));
  await mustNot('더한 관리자가 스스로 빠진다', () => setDoc(adminsDoc(E), adminsOf(['rc-admin2@example.com'], 'rc-admin@example.com')));
  await mustNot('더한 관리자가 목록 문서를 지운다', () => deleteDoc(adminsDoc(E)));
  // P86: 새 사용자 처음 설정 = 슈퍼 관리자 설정을 따른다 - 처음 설정(sharedConfig/initialSettings)과 기록(admin/initialSettings) 쓰기·지우기는 슈퍼만
  const initialDoc = (c) => doc(c.db, 'sharedConfig', 'initialSettings');
  const initialLogDoc = (c) => doc(c.db, 'admin', 'initialSettings');
  const initialBefore = (await getDoc(initialDoc(D))).data() ?? null;
  const initialLogBefore = (await getDoc(initialLogDoc(D))).data() ?? null;
  const RC_INITIAL = { common: { forwardDays: 21 }, at: Date.now(), pc: { prefs: {}, local: {}, at: Date.now() } };
  await mustNot('더한 관리자가 새 사용자 처음 설정을 쓴다', () => setDoc(initialDoc(E), RC_INITIAL));
  await mustNot('더한 관리자가 처음 설정 기록을 쓴다', () => setDoc(initialLogDoc(E), { pc: { by: 'rc-admin@example.com', at: Date.now() } }, { merge: true }));
  await must('슈퍼가 새 사용자 처음 설정과 기록을 쓴다', async () => {
    await setDoc(initialDoc(D), RC_INITIAL);
    await setDoc(initialLogDoc(D), { pc: { by: 'admin.schoolplanner@gmail.com', at: RC_INITIAL.at } }, { merge: true });
  });
  await must('더한 관리자는 처음 설정과 기록을 읽는다', async () => {
    if ((await getDoc(initialDoc(E))).data()?.common?.forwardDays !== 21) throw new Error('처음 설정을 못 읽었다');
    await getDoc(initialLogDoc(E));
  });
  await must('아무 사용자나 처음 설정을 읽는다 (새 사용자가 깐다)', () => getDoc(initialDoc(X)));
  await mustNot('더한 관리자가 처음 설정을 지운다', () => deleteDoc(initialDoc(E)));
  await mustNot('더한 관리자가 처음 설정 기록을 지운다', () => deleteDoc(initialLogDoc(E)));
  await mustNot('관리자가 아니면 처음 설정을 쓰지 못한다', () => setDoc(initialDoc(X), RC_INITIAL));
  await must('슈퍼가 처음 설정을 점검 전으로 되돌린다', async () => {
    await (initialBefore ? setDoc(initialDoc(D), initialBefore) : deleteDoc(initialDoc(D)));
    await (initialLogBefore ? setDoc(initialLogDoc(D), initialLogBefore) : deleteDoc(initialLogDoc(D)));
  });
  // P105: SPL5 켜기·끄기(sharedConfig/appSwitches) - 누구나 읽고(로그인 전 SPL5도 주소 하나로 읽는다) 슈퍼만 정한 모양으로 쓴다, 지우기는 없다
  const switchDoc = (c) => doc(c.db, 'sharedConfig', 'appSwitches');
  // 앱이 읽는 길 그대로 = batchGet(app/spl5Switch - 문서가 없어도 200 + missing)
  const batchRead = (id) =>
    fetch('http://127.0.0.1:8080/v1/projects/schoolplannerv3/databases/(default)/documents:batchGet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ documents: [`projects/schoolplannerv3/databases/(default)/documents/sharedConfig/${id}`] }),
    });
  const switchOf = (spl5On, by = 'admin.schoolplanner@gmail.com', extra = {}) => ({ spl5On, by, at: serverTimestamp(), ...extra });
  await ownerDelete('sharedConfig/appSwitches');
  await must('고르기 전(문서 없음)도 로그인 없이 읽으면 200 + missing (콘솔 404 없음)', async () => {
    const res = await batchRead('appSwitches');
    if (!res.ok) throw new Error(`읽기 ${res.status}`);
    if (!(await res.json())?.[0]?.missing) throw new Error('missing이 아니다');
  });
  await mustNot('더한 관리자가 SPL5 켜기·끄기를 쓴다', () => setDoc(switchDoc(E), switchOf(true, 'rc-admin@example.com')));
  await mustNot('일반 계정이 SPL5 켜기·끄기를 쓴다', () => setDoc(switchDoc(X), switchOf(true, 'x@example.com')));
  await mustNot('슈퍼: 모르는 칸', () => setDoc(switchDoc(D), switchOf(true, undefined, { note: 'x' })));
  await mustNot('슈퍼: 켜짐이 참거짓이 아니다', () => setDoc(switchDoc(D), switchOf('yes')));
  await mustNot('슈퍼: 적은 사람을 남으로', () => setDoc(switchDoc(D), switchOf(true, 'someone@example.com')));
  await mustNot('슈퍼: 때가 서버 시각이 아니다', () => setDoc(switchDoc(D), { spl5On: true, by: 'admin.schoolplanner@gmail.com', at: Date.now() }));
  await mustNot('슈퍼: 칸이 빠졌다', () => setDoc(switchDoc(D), { spl5On: true, at: serverTimestamp() }));
  await must('슈퍼가 SPL5를 켠다', () => setDoc(switchDoc(D), switchOf(true)));
  await must('로그인 없이 주소 하나로 읽는다 (SPL5·로그인 화면)', async () => {
    const res = await batchRead('appSwitches');
    if (!res.ok) throw new Error(`읽기 ${res.status}`);
    if ((await res.json())?.[0]?.found?.fields?.spl5On?.booleanValue !== true) throw new Error('켜짐이 아니다');
  });
  await must('일반 계정도 읽는다', () => getDoc(switchDoc(X)));
  await must('슈퍼가 SPL5를 끈다', () => setDoc(switchDoc(D), switchOf(false)));
  await mustNot('슈퍼도 지우지 못한다 (고른 값이 사라지면 기본값으로 돌아간다)', () => deleteDoc(switchDoc(D)));
  await mustNot('더한 관리자가 지운다', () => deleteDoc(switchDoc(E)));
  await mustNot('로그인 없이 다른 공용 설정(나이스 키 자리)은 읽지 못한다', async () => {
    const res = await batchRead('neis');
    if (!res.ok) throw Object.assign(new Error(`읽기 ${res.status}`), { code: res.status === 403 ? 'permission-denied' : String(res.status) });
  });
  await ownerDelete('sharedConfig/appSwitches');
  await must('더한 관리자는 다른 관리자 문서(admin/rc_other)를 쓰고 지운다 - 목록 밖은 그대로', async () => {
    await setDoc(doc(E.db, 'admin', 'rc_other'), { v: 1 });
    await deleteDoc(doc(E.db, 'admin', 'rc_other'));
  });
  await must('슈퍼가 더한 관리자를 뺀다', () => setDoc(adminsDoc(D), adminsOf([])));
  await mustNot('빠진 뒤: 공휴일을 쓴다', () => setDoc(doc(E.db, 'holidays', '1999'), { days: ['x'] }));
  await mustNot('빠진 뒤: 목록을 읽는다', () => getDoc(adminsDoc(E)));
  await must('슈퍼가 점검 자료를 걷는다', async () => {
    await deleteDoc(adminsDoc(D));
    await deleteDoc(doc(D.db, 'sharedConfig', 'rc_admin'));
    await deleteDoc(doc(D.db, 'holidays', '1999'));
  });
  await mustNot('목록 문서가 없으면 일반 계정은 관리자가 아니다', () => setDoc(doc(E.db, 'holidays', '1999'), { days: [] }));
  for (const c of [E, E2]) await deleteApp(c.app).catch(() => {});

  console.log('\n[V5 그룹장이 남 넣기] — 구성원은 스스로만 들어온다 (P15-1)');
  await mustNot('그룹장이 남을 구성원으로 넣는다', async () => {
    await updateDoc(space(A, gs), { [`members.${xUid}`]: 'member', updatedAt: now() });
  });

  // 쪽지(P15 v5Mail)는 P41-3(11-17)에 걷었다 - 규칙에 match가 없어 앱이 읽지도 쓰지도 못한다(남은 문서는 TTL이 지운다).
  // 목록 묻기는 문서가 없어도 규칙으로 가린다 - 열려 있으면 빈 목록이 와서 '그런데 됐다'가 나온다.
  console.log('\n[V5 쪽지 자리] — 걷었다: 받은 상자·보낸 사본이 모두 닫혔다 (P41-3)');
  const mid = `m_${now().toString(36)}`;
  await mustNot('B가 제 받은 쪽지 상자를 읽는다', () => getDocs(collection(B.db, 'v5Mail', bUid, 'mailIn')));
  await mustNot('B가 제 보낸 사본 상자를 읽는다', () => getDocs(collection(B.db, 'v5Mail', bUid, 'mailSent')));
  await mustNot('B가 제 받은 쪽지 하나를 지운다', () => deleteDoc(doc(B.db, 'v5Mail', bUid, 'mailIn', mid)));
  await mustNot('A가 B에게 쪽지를 쓴다', () => setDoc(doc(A.db, 'v5Mail', bUid, 'mailIn', mid), { from: aUid, text: '내일 협의회는 3시입니다' }));
  await mustNot('A가 제 보낸 사본을 쓴다', () => setDoc(doc(A.db, 'v5Mail', aUid, 'mailSent', mid), { text: '내일 협의회는 3시입니다' }));

  await mustNot('v5Mail/{나} 문서 자신에 쓴다', () => setDoc(doc(B.db, 'v5Mail', bUid), { x: 1 }));
  await mustNot('v5Mail/{나} 아래 다른 상자에 쓴다', () => setDoc(doc(B.db, 'v5Mail', bUid, 'other', 'x'), { x: 1 }));

  // 💬 대화(P19 - 옛 runChat)는 P96(12-17)에 걷었다 - match가 없어 앱은 읽지도 쓰지도 못한다(남은 글은 TTL·탈퇴 함수가 지운다)
  console.log('\n[V5 대화 걷음] — 규칙에 대화 자리가 없다 (P96)');
  const pairId = `d_${[aUid, bUid].sort().join('_')}`;
  await mustNot('B가 그룹 전체 방을 읽는다', () => getDoc(doc(B.db, 'v5Chat', gs, 'chatRooms', 'all')));
  await mustNot('B가 그룹 전체 방 글 목록을 읽는다', () => getDocs(collection(B.db, 'v5Chat', gs, 'chatRooms', 'all', 'chatMsgs')));
  await mustNot('A가 그룹 전체 방에 글을 쓴다', () => setDoc(doc(A.db, 'v5Chat', gs, 'chatRooms', 'all', 'chatMsgs', 'm1'), { from: aUid, text: '안녕' }));
  await mustNot('B가 제 1:1 방 목록을 읽는다', () => getDocs(query(collection(B.db, 'v5Dm'), where(`members.${bUid}`, '==', true))));
  await mustNot('A가 1:1 방을 만든다', () => setDoc(doc(A.db, 'v5Dm', pairId), { kind: 'dm', members: { [aUid]: true, [bUid]: true }, sid: gs, v: 1 }));
  await mustNot('B가 제 읽음을 읽는다', () => getDoc(doc(B.db, 'v5ChatReads', bUid)));
  await mustNot('B가 제 읽음을 쓴다', () => setDoc(doc(B.db, 'v5ChatReads', bUid), { rooms: {}, v: 1 }));

  console.log('\n[V5 정리]');
  await must('주인이 그룹 항목을 비운다', async () => {
    await deleteDoc(item(A, gs, 'rc_g1'));
    await deleteDoc(item(A, gs, 'rc_g2'));
  });
  await must('주인이 초대 코드를 지운다', async () => {
    await deleteDoc(invite(A, code3));
  });
  await must('주인이 그룹을 지운다', async () => {
    await deleteDoc(space(A, gs));
  });
}

run().catch((e) => { console.error(e); process.exit(1); });
