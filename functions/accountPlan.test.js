// node --test functions/accountPlan.test.js (npm run test:functions) - 🚪 탈퇴 셈 (P88-2)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RECENT_LOGIN_MS, SUPER_ADMIN_EMAIL, isSuperEmail, ownStorageObjects, recentLoginProblem, roomCleanup, storageObjectOf } from './accountPlan.js';

test('슈퍼 관리자 - 대소문자·띄어쓰기 무시, 비슷한 메일은 아니다', () => {
  assert.equal(isSuperEmail(SUPER_ADMIN_EMAIL), true);
  assert.equal(isSuperEmail(' Admin.SchoolPlanner@Gmail.com '), true);
  assert.equal(isSuperEmail(`x${SUPER_ADMIN_EMAIL}`), false);
  assert.equal(isSuperEmail(undefined), false);
});

test('로그인 5분 안만 - 지났거나 시각이 없거나 너무 앞서면 막는다', () => {
  const now = 1_800_000_000_000;
  const sec = (ms) => Math.floor(ms / 1000);
  assert.equal(recentLoginProblem(sec(now - 60_000), now), null);
  assert.equal(recentLoginProblem(sec(now - RECENT_LOGIN_MS + 2000), now), null);
  assert.equal(recentLoginProblem(sec(now - RECENT_LOGIN_MS - 2000), now), 'old');
  assert.equal(recentLoginProblem(sec(now + 30_000), now), null);
  assert.equal(recentLoginProblem(sec(now + 10 * 60_000), now), 'no-auth-time');
  assert.equal(recentLoginProblem(undefined, now), 'no-auth-time');
  assert.equal(recentLoginProblem('123', now), 'no-auth-time');
});

test('옛 저장소 주소 → 버킷·경로 (우리 버킷만, 인코딩 풀기)', () => {
  const url = 'https://firebasestorage.googleapis.com/v0/b/schoolplannerv3.firebasestorage.app/o/users%2Fu1%2Fattach%2Fa%20b.png?alt=media&token=t';
  assert.deepEqual(storageObjectOf(url), { bucket: 'schoolplannerv3.firebasestorage.app', path: 'users/u1/attach/a b.png' });
  assert.deepEqual(storageObjectOf('gs://schoolplannerv3.appspot.com/u1/x.jpg'), { bucket: 'schoolplannerv3.appspot.com', path: 'u1/x.jpg' });
  assert.equal(storageObjectOf('https://firebasestorage.googleapis.com/v0/b/other.appspot.com/o/u1%2Fx'), null);
  assert.equal(storageObjectOf('https://drive.google.com/file/d/abc'), null);
  assert.equal(storageObjectOf('https://firebasestorage.googleapis.com/v0/b/schoolplannerv3.appspot.com/o/%E0%A4%A'), null);
  assert.equal(storageObjectOf('gs://schoolplannerv3.appspot.com/u1/../u2/x'), null);
});

test('자료 안의 내 파일만 - 경로 칸 하나가 uid, 겹치지 않게', () => {
  const f = (p) => `https://firebasestorage.googleapis.com/v0/b/schoolplannerv3.firebasestorage.app/o/${encodeURIComponent(p)}?alt=media`;
  const docs = [
    { text: '글', attachments: [{ url: f('users/u1/b.png') }, { url: f('users/u2/c.png') }] },
    { nested: { deep: [f('users/u1/a.png'), f('users/u1/b.png')] } },
    { url: f('users/u12/x.png') },
    { note: `본문 안 ${f('users/u1/z.png')}` },
  ];
  assert.deepEqual(
    ownStorageObjects(docs, 'u1').map((o) => o.path),
    ['users/u1/a.png', 'users/u1/b.png'],
  );
  assert.deepEqual(ownStorageObjects([], 'u1'), []);
});

test('남는 방에서 내 흔적 - 고른 사람 방은 나를 빼고, 1:1은 members 그대로', () => {
  const room = { kind: 'room', members: { u1: true, u2: true }, muted: { u1: true }, lastFrom: 'u1', lastText: '안녕', lastFromName: '나' };
  assert.deepEqual(roomCleanup('u1', room), { drop: ['members.u1', 'muted.u1'], set: { lastText: '', lastFromName: '' } });
  const all = { kind: 'all', lastFrom: 'u2', lastText: '네' };
  assert.equal(roomCleanup('u1', all), null);
  const dm = { kind: 'dm', members: { u1: true, u2: true }, names: { u1: '나', u2: '너' }, reads: { u1: 1, u2: 2 }, lastFrom: 'u2', lastText: 'x' };
  assert.deepEqual(roomCleanup('u1', dm, { dm: true }), { drop: ['reads.u1', 'names.u1'], set: {} });
  // 이미 걷은 방(다시 부를 때)
  assert.equal(roomCleanup('u1', { kind: 'room', members: { u2: true }, lastFrom: 'u1', lastText: '', lastFromName: '' }), null);
});
