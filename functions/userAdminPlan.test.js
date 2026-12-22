// node --test functions/userAdminPlan.test.js - 관리자 탭 '사용자' 셈 (P111)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SUPER_ADMIN_EMAIL } from './accountPlan.js';
import { blockProblem, isAdminToken, listedAdmins, readUsersRequest, roleOf, sortUserRows, timeMs, userRow } from './userAdminPlan.js';

test('더한 관리자 목록 - 소문자·겹침 없이, 메일 모양만', () => {
  assert.deepEqual(listedAdmins({ emails: [' A@x.kr', 'a@x.kr', 'b@y.kr', 3, 'nope'] }), ['a@x.kr', 'b@y.kr']);
  assert.deepEqual(listedAdmins(undefined), []);
  assert.deepEqual(listedAdmins({ emails: 'a@x.kr' }), []);
});

test('부른 사람이 관리자인가 - 슈퍼 · 목록 · 메일 확인 안 됨은 아니다', () => {
  assert.equal(isAdminToken({ email: SUPER_ADMIN_EMAIL.toUpperCase(), email_verified: true }, []), true);
  assert.equal(isAdminToken({ email: 'a@x.kr', email_verified: true }, ['a@x.kr']), true);
  assert.equal(isAdminToken({ email: 'a@x.kr', email_verified: false }, ['a@x.kr']), false);
  assert.equal(isAdminToken({ email: 'c@x.kr', email_verified: true }, ['a@x.kr']), false);
  assert.equal(isAdminToken({ email_verified: true }, ['a@x.kr']), false);
  assert.equal(isAdminToken(undefined, []), false);
});

test('막을 수 없는 계정 - 나 · 슈퍼 · 다른 관리자는 슈퍼만', () => {
  const base = { callerUid: 'me', callerEmail: 'a@x.kr', listed: ['a@x.kr', 'b@x.kr'] };
  assert.equal(blockProblem({ ...base, targetUid: 'me', targetEmail: 'a@x.kr' }), 'self');
  assert.equal(blockProblem({ ...base, targetUid: 's', targetEmail: SUPER_ADMIN_EMAIL }), 'super');
  assert.equal(blockProblem({ ...base, targetUid: 'b', targetEmail: 'B@x.kr' }), 'admin');
  assert.equal(blockProblem({ ...base, targetUid: 't', targetEmail: 't@x.kr' }), null);
  assert.equal(blockProblem({ ...base, targetUid: 't', targetEmail: '' }), null);
  // 슈퍼는 다른 관리자도 막는다
  assert.equal(blockProblem({ ...base, callerUid: 's', callerEmail: SUPER_ADMIN_EMAIL, targetUid: 'b', targetEmail: 'b@x.kr' }), null);
});

test('계정의 자리 - 슈퍼 · 더한 관리자 · 보통', () => {
  assert.equal(roleOf(SUPER_ADMIN_EMAIL, []), 'super');
  assert.equal(roleOf('A@x.kr', ['a@x.kr']), 'admin');
  assert.equal(roleOf('c@x.kr', ['a@x.kr']), '');
  assert.equal(roleOf(undefined, ['a@x.kr']), '');
});

test('때 글 → 밀리초', () => {
  assert.equal(timeMs('Tue, 22 Dec 2026 10:00:00 GMT'), Date.UTC(2026, 11, 22, 10, 0, 0));
  assert.equal(timeMs(null), 0);
  assert.equal(timeMs('아무거나'), 0);
});

test('한 줄 - 최근 접속은 표를 새로 받은 때와 로그인 중 늦은 것 · 실을 것만', () => {
  const user = {
    uid: 'u1',
    email: 'T@X.kr',
    displayName: '김선생',
    disabled: false,
    phoneNumber: '+821000000000',
    photoURL: 'https://x',
    providerData: [{ providerId: 'google.com' }, { providerId: 'google.com' }],
    metadata: { creationTime: 'Mon, 02 Nov 2026 01:00:00 GMT', lastSignInTime: 'Sun, 20 Dec 2026 05:00:00 GMT', lastRefreshTime: 'Tue, 22 Dec 2026 09:00:00 GMT' },
  };
  const row = userRow(user, { v5: true, role: 'admin' });
  assert.deepEqual(row, {
    uid: 'u1',
    email: 't@x.kr',
    name: '김선생',
    created: Date.UTC(2026, 10, 2, 1),
    lastSignIn: Date.UTC(2026, 11, 20, 5),
    lastActive: Date.UTC(2026, 11, 22, 9),
    disabled: false,
    providers: ['google.com'],
    v5: true,
    role: 'admin',
  });
  // 표를 받은 적이 없으면 마지막 로그인
  assert.equal(userRow({ ...user, metadata: { lastSignInTime: 'Sun, 20 Dec 2026 05:00:00 GMT', lastRefreshTime: null } }).lastActive, Date.UTC(2026, 11, 20, 5));
  // 막은 기록
  const blocked = userRow({ ...user, disabled: true }, { block: { by: 'A@x.kr', at: { toMillis: () => 77 } } });
  assert.equal(blocked.disabled, true);
  assert.equal(blocked.blockedBy, 'a@x.kr');
  assert.equal(blocked.blockedAt, 77);
});

test('차례 - 최근 접속이 늦은 것 먼저, 같으면 메일', () => {
  const rows = [
    { uid: '1', email: 'b@x', lastActive: 5 },
    { uid: '2', email: 'a@x', lastActive: 5 },
    { uid: '3', email: 'c@x', lastActive: 9 },
  ];
  assert.deepEqual(sortUserRows(rows).map((r) => r.uid), ['3', '2', '1']);
});

test('요청 읽기 - 목록 · 차단·풀기 · 틀린 것', () => {
  assert.deepEqual(readUsersRequest({}), { action: 'list' });
  assert.deepEqual(readUsersRequest({ action: 'list' }), { action: 'list' });
  assert.deepEqual(readUsersRequest({ action: 'block', uid: 'u1', block: true }), { action: 'block', uid: 'u1', block: true });
  assert.deepEqual(readUsersRequest({ action: 'block', uid: 'u1', block: false }), { action: 'block', uid: 'u1', block: false });
  assert.equal(readUsersRequest({ action: 'block', uid: 'u1' }), null);
  assert.equal(readUsersRequest({ action: 'block', uid: '', block: true }), null);
  assert.equal(readUsersRequest({ action: 'drop' }), null);
});
