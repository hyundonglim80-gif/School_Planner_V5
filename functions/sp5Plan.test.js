// node --test functions/sp5Plan.test.js (npm run test:functions) - SP5 사용 신청 관리자 알림 셈 (P89-8)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isNewSp5Request, requestAtMs, sp5AdminRecipients, sp5RequestPushData } from './sp5Plan.js';
import { isReservedDataKey } from './pushPlan.js';
import { SUPER_ADMIN_EMAIL } from './accountPlan.js';

test('새 신청만 - 처음 신청 · 거절·빠진 뒤 다시 신청', () => {
  assert.equal(isNewSp5Request(undefined, { status: 'requested' }), true);
  assert.equal(isNewSp5Request({ status: 'denied' }, { status: 'requested' }), true);
  assert.equal(isNewSp5Request({ status: 'revoked' }, { status: 'requested' }), true);
});

test('새 신청이 아닌 것 - 승인·거절·지움·같은 신청', () => {
  assert.equal(isNewSp5Request({ status: 'requested' }, { status: 'approved' }), false);
  assert.equal(isNewSp5Request({ status: 'requested' }, { status: 'denied' }), false);
  assert.equal(isNewSp5Request({ status: 'requested' }, undefined), false);
  assert.equal(isNewSp5Request({ status: 'requested' }, { status: 'requested' }), false);
  assert.equal(isNewSp5Request(undefined, { status: 'approved', via: 'admin' }), false);
  assert.equal(isNewSp5Request(undefined, { status: 'approved', via: 'existing' }), false);
});

test('신청 시각 - Timestamp·숫자·없음', () => {
  assert.equal(requestAtMs({ toMillis: () => 1234 }), 1234);
  assert.equal(requestAtMs(99), 99);
  assert.equal(requestAtMs(undefined), 0);
  assert.equal(requestAtMs('x'), 0);
});

test('받는 관리자 - 슈퍼 + 목록, 소문자·겹침 없이, 신청한 사람은 빼고', () => {
  assert.deepEqual(sp5AdminRecipients(['A@x.test', 'a@x.test', ' b@y.test ', 42, 'nomail'], 'B@Y.test'), [SUPER_ADMIN_EMAIL, 'a@x.test']);
  assert.deepEqual(sp5AdminRecipients(undefined, ''), [SUPER_ADMIN_EMAIL]);
  assert.deepEqual(sp5AdminRecipients([SUPER_ADMIN_EMAIL.toUpperCase()], 'c@z.test'), [SUPER_ADMIN_EMAIL]);
});

test('알림 data - 글자만 · 이름·메일 없음 · 기다리는 수는 1 이상', () => {
  const d = sp5RequestPushData(3);
  assert.deepEqual(d, { type: 'sp5-request', count: '3' });
  assert.ok(Object.keys(d).every((k) => !isReservedDataKey(k)));
  assert.equal(sp5RequestPushData(0).count, '1');
  assert.equal(sp5RequestPushData(undefined).count, '1');
});
