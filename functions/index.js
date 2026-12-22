// functions/index.js - V5 일정 알림 서버 푸시 (P8-2, V4 functions/index.js를 V5 자료로). 앱이 닫혀 있어도 휴대폰·PC에 알림이 가게 한다.
//   1) v5AlarmIndex     - 일정 문서(spaces/{sid}/items/{itemId})가 바뀌면 그 항목의 알림 칸(v5alarms/{itemId})을 맞춘다.
//                         앱의 어느 저장 길로 써도(하루·주간·여러 개 고르기·끌어 옮기기·가져오기 …) 여기서 한 번에 잡힌다.
//   2) v5SendDueAlarms  - 매분 pendingAt <= 지금인 칸을 골라 받는 사람의 기기 토큰(spaces/u_{uid}/pushTokens)으로 FCM을 보낸다.
//   3) v5CleanupAlarms  - 하루 한 번 30일 지난 칸을 지운다.
//   7) v5DeleteAccount  - 🚪 탈퇴(P88-2): 앱이 부른다. 내 자료(개인 공간·내 그룹·옛 대화의 내 글·승인 기록 …)를 모두 지우고 로그인 계정까지(accountPlan.js).
//   8) v5Sp5RequestPush - 🙋 SP5 사용 신청(sp5Access/{메일})이 새로 '신청'이 되면 관리자(슈퍼 + admin/admins) 기기에 '새 SP5 사용 신청 · 기다리는 n건'(P89-8 - sp5Plan.js).
//                         이름·메일·남긴 말은 싣지 않는다 · 같은 신청에 두 번 보내지 않는다(v5sp5Push/{메일} = 보낸 신청 시각 - 함수만).
//                         승인된 사람을 빼면(승인 → 뺌·거절) 그 사람 기기에 '⛔ SP5 사용 승인이 거절되었습니다'(P90 - 같은 트리거, 표시 칸 revokedAtMs = 정한 때).
//   9) v5AdminUsers     - 👥 관리자 탭 '사용자'(P111): 관리자만. 로그인 계정 목록(메일·이름·가입·마지막 로그인·최근 접속·V5 자료 있음·막힘) ·
//                         차단(로그인 계정 끄기 + 로그인 유지 표 거두기) / 풀기. 막은 기록은 v5UserBlocks/{uid}(함수만 - 규칙에 자리가 없어 앱은 못 읽고 못 쓴다).
//   (메모로 Claude 요청 v5ClaudeRequest는 12-16 P93-4에 걷었다 - 합치면 자동 내보내기가 운영에서 지운다. 옛 요청 칸 v5claude는 탈퇴가 지운다)
//   (쪽지 푸시 v5MailPush는 P41-3 11-17에 쪽지와 함께 걷었다 - 운영에서도 지웠다)
//   (💬 대화 푸시 v5ChatPush·v5DmPush(5·6번)는 12-17 P96에 대화와 함께 걷었다 - 합치면 자동 내보내기가 운영에서 지운다.
//    서버에 남은 대화 글(v5Chat·v5Dm·v5ChatReads)은 지우지 않는다 - TTL이 1년 안에 지우고, 그 전에 탈퇴하면 v5DeleteAccount가 내 글을 지운다)
// 계산은 alarmPlan.js(순수 함수, alarmPlan.test.js). v5alarms는 규칙상 앱이 못 읽고 못 쓴다(이 함수들만, 관리자 권한).
//
// ⚠️ V4와 같은 Firebase 프로젝트다 - 함수 이름이 V4(alarmIndexUser·sendDueAlarms …)와 겹치면 서로 덮는다. 그래서 이름마다 v5를 붙인다.
// ⚠️ 배포는 반드시 codebase로: `npx firebase deploy --only functions:v5 --project schoolplannerv3` (빼면 V4 함수(default)를 지우려 한다).
//    배포는 사용자에게 묻고 PC에서 한다(CLAUDE.md 1장).
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { getStorage } from 'firebase-admin/storage';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { setGlobalOptions, logger } from 'firebase-functions/v2';
import { ALARM_WINDOW_MS, eachSettled, isDeadTokenError, planItemAlarm, pushData, recipientsOf, touchesAlarm } from './alarmPlan.js';
import { chunks, isDeadPushToken } from './pushPlan.js';
import { isSuperEmail, ownStorageObjects, recentLoginProblem, roomCleanup } from './accountPlan.js';
import { isNewSp5Request, isSp5Revoke, requestAtMs, sp5AdminRecipients, sp5RequestPushData, sp5RevokedPushData } from './sp5Plan.js';
import { BLOCK_PROBLEM_TEXT, MAX_USERS, blockProblem, isAdminToken, listedAdmins, readUsersRequest, roleOf, sortUserRows, userRow } from './userAdminPlan.js';

// Firestore 위치와 같은 지역 (V4와 같다)
const REGION = 'asia-northeast3';
setGlobalOptions({ region: REGION, maxInstances: 5 });

initializeApp();
const db = getFirestore();
const ALARMS = 'v5alarms';
// 옛 메모 Claude 요청 칸 (P93-4에 기능을 걷었다 - 남은 칸은 탈퇴가 지운다)
const CLAUDE = 'v5claude';
export const v5AlarmIndex = onDocumentWritten('spaces/{sid}/items/{itemId}', async (event) => {
  const { sid, itemId } = event.params;
  const before = event.data?.before?.exists ? event.data.before.data() : null;
  const after = event.data?.after?.exists ? event.data.after.data() : null;
  // 대부분의 저장(순서·라벨·글만 바꾼 메모)은 여기서 끝난다 - 알림 칸을 읽지도 않는다
  if (!touchesAlarm(before, after)) return;
  const ref = db.collection(ALARMS).doc(itemId);
  const snap = await ref.get();
  const existing = snap.exists ? snap.data() : null;
  // 받는 사람: 그룹 공간은 늘 지금 구성원 안에서 (그 공간 문서의 members)
  let members = null;
  if (!sid.startsWith('u_')) {
    const space = await db.collection('spaces').doc(sid).get();
    members = space.data()?.members ?? null;
  }
  const plan = planItemAlarm({ sid, itemId, item: after, existing, recipients: recipientsOf(sid, after, members), nowMs: Date.now() });
  if (!plan) return;
  if (plan.remove) await ref.delete();
  else await ref.set({ ...plan.set, updatedAt: Date.now() });
  logger.info('알림 칸 맞춤', { sid, itemId, remove: !!plan.remove });
});

async function tokensOf(uid) {
  const snap = await db.collection('spaces').doc(`u_${uid}`).collection('pushTokens').get();
  return snap.docs.map((d) => ({ ref: d.ref, token: d.data().token })).filter((t) => typeof t.token === 'string' && t.token);
}

export const v5SendDueAlarms = onSchedule(
  { schedule: 'every 1 minutes', timeZone: 'Asia/Seoul', retryCount: 0 },
  async () => {
    await sendDueAlarms().catch((err) => logger.error('알림 회차 실패', { error: String(err?.message || err) }));
  },
);

async function sendDueAlarms() {
  const now = Date.now();
  const due = await db.collection(ALARMS).where('pendingAt', '<=', now).limit(300).get();
  if (due.empty) return;
  const messaging = getMessaging();
  // 하나가 던져도 그 회차의 뒤 알림은 보낸다. 던진 알림은 이미 '보냄'이라 다시 보내지 않는다 - 로그로 찾는다
  await eachSettled(
    due.docs,
    (doc) => sendAlarm(doc, now, messaging),
    (doc, err) => logger.error('알림 실패', { id: doc.id, error: String(err?.message || err) }),
  );
}

async function sendAlarm(doc, now, messaging) {
  const alarm = doc.data();
  // 먼저 '보냄'으로 바꾼다 - 앞 회차가 아직 돌고 있어도 두 번 보내지 않게(그 사이 바뀌었으면 건너뛴다)
  // 건너뛸 때도 까닭을 남긴다 - 휴대폰에 안 왔을 때 로그만 보고 가려내게(10-14 '보냄'이 없어 운영 자료를 읽어야 했다)
  try {
    await doc.ref.update({ sent: true, pendingAt: null, sentAt: now }, { lastUpdateTime: doc.updateTime });
  } catch (err) {
    logger.info('알림 건너뜀 - 그 사이 바뀜', { id: doc.id, error: String(err?.message || err) });
    return;
  }
  if (typeof alarm.atMs === 'number' && alarm.atMs < now - ALARM_WINDOW_MS) {
    logger.info('알림 건너뜀 - 너무 늦음', { id: doc.id, atMs: alarm.atMs });
    return;
  }
  const tokens = (await Promise.all((alarm.recipients || []).map(tokensOf))).flat();
  if (tokens.length === 0) {
    logger.info('알림 건너뜀 - 받는 사람 기기 토큰 없음', { id: doc.id, recipients: (alarm.recipients || []).length });
    return;
  }
  const res = await messaging.sendEachForMulticast({
    tokens: tokens.map((t) => t.token),
    data: pushData(alarm),
    webpush: { headers: { Urgency: 'high', TTL: '3600' } },
    android: { priority: 'high', ttl: 3600 * 1000 },
  });
  const dead = [];
  res.responses.forEach((r, i) => {
    if (!r.success && isDeadTokenError(r.error?.code)) dead.push(tokens[i].ref);
  });
  await Promise.all(dead.map((ref) => ref.delete().catch(() => {})));
  const errors = res.responses.filter((r) => !r.success).map((r) => r.error?.code || 'unknown');
  logger.info('알림 보냄', { id: doc.id, tokens: tokens.length, ok: res.successCount, fail: res.failureCount, removed: dead.length, errors });
}

/**
 * SP5 신청·승인 거둠 푸시 - 토큰 500개씩 보내고 앱을 지웠거나 알림을 끈 기기 토큰만 지운다(invalid-argument는 두기 - pushPlan isDeadPushToken).
 * 글자 data만 싣는다(sw.js가 알림을 그린다). 돌려주는 것 = 받은 수·지운 토큰 수·오류 코드.
 */
async function multicast(tokens, data) {
  const messaging = getMessaging();
  let ok = 0;
  const dead = [];
  const errors = [];
  for (const part of chunks(tokens)) {
    const res = await messaging.sendEachForMulticast({
      tokens: part.map((t) => t.token),
      data,
      webpush: { headers: { Urgency: 'high', TTL: '86400' } },
      android: { priority: 'high', ttl: 86400 * 1000 },
    });
    ok += res.successCount;
    res.responses.forEach((r, i) => {
      if (r.success) return;
      errors.push(r.error?.code || 'unknown');
      if (isDeadPushToken(r.error?.code)) dead.push(part[i].ref);
    });
  }
  await Promise.all(dead.map((ref) => ref.delete().catch(() => {})));
  return { ok, dead: dead.length, errors };
}

// 🙋 SP5 사용 신청 관리자 알림 (P89-8 - 사용 편의 분석: 새 신청은 관리자가 앱을 열어야 알았다).
// 받는 사람 = 슈퍼 + 관리자 목록의 메일 → 로그인 계정(uid) → 그 개인 공간의 기기 토큰. 앱을 보고 있는 관리자는 앱 안내(useSp5PendingWatch)가 알린다(sw.js).
// 같은 신청(같은 신청 시각)에는 한 번만 - 트리거가 두 번 와도(최소 한 번 보내기) 표시 문서를 트랜잭션으로 먼저 적는다. 다시 시도하지 않는다(놓쳐도 앱을 열면 안내).
const SP5_PUSH = 'v5sp5Push';

async function uidsOfEmails(emails) {
  const auth = getAuth();
  const found = await Promise.all(
    emails.map((email) =>
      auth.getUserByEmail(email).then(
        (u) => u.uid,
        () => null,
      ),
    ),
  );
  return found.filter(Boolean);
}

/** 같은 일에 한 번만 - 표시 문서(v5sp5Push/{메일})의 그 칸이 이미 이 시각이면 false, 아니면 적고 true (트랜잭션) */
async function firstTime(id, field, ms) {
  const mark = db.collection(SP5_PUSH).doc(id);
  return db.runTransaction(async (tx) => {
    const m = await tx.get(mark);
    if (m.exists && m.data()?.[field] === ms) return false;
    tx.set(mark, { [field]: ms, [`${field}SentAt`]: FieldValue.serverTimestamp() }, { merge: true });
    return true;
  });
}

// ⛔ 승인 거둠 알림 (P90 - 12-15 사용자 '승인된 사용자를 승인 거절했을 때 사용자 화면에 승인이 거절되었음을 알리는 알림').
// 승인 → 뺌·거절이 되면 그 사람(메일 → 로그인 계정) 기기에 한 번. 앱을 보고 있으면 sw.js는 띄우지 않는다 - 앱이 곧바로 권한 화면으로 바뀐다(data/session).
async function pushSp5Revoked(id, after) {
  const decidedMs = requestAtMs(after.decidedAt);
  if (!(await firstTime(id, 'revokedAtMs', decidedMs))) {
    logger.info('승인 거둠 알림 건너뜀 - 이미 보냄', { decidedMs });
    return;
  }
  const uids = await uidsOfEmails([String(after.email || id).toLowerCase()]);
  const tokens = (await Promise.all(uids.map((uid) => tokensOf(uid)))).flat();
  if (tokens.length === 0) {
    logger.info('승인 거둠 알림 건너뜀 - 그 사람 기기 토큰 없음', { users: uids.length });
    return;
  }
  const { ok, dead, errors } = await multicast(tokens, sp5RevokedPushData());
  logger.info('승인 거둠 알림 보냄', { tokens: tokens.length, ok, removed: dead, errors });
}

export const v5Sp5RequestPush = onDocumentWritten({ document: 'sp5Access/{id}', retry: false }, async (event) => {
  const { id } = event.params;
  const before = event.data?.before?.exists ? event.data.before.data() : undefined;
  const after = event.data?.after?.exists ? event.data.after.data() : undefined;
  if (isSp5Revoke(before, after)) {
    await pushSp5Revoked(id, after);
    return;
  }
  if (!isNewSp5Request(before, after)) return;
  const atMs = requestAtMs(after.at);
  const fresh = await firstTime(id, 'atMs', atMs);
  if (!fresh) {
    logger.info('SP5 신청 알림 건너뜀 - 이미 보냄', { atMs });
    return;
  }
  const listed = (await db.collection('admin').doc('admins').get()).data()?.emails;
  const uids = await uidsOfEmails(sp5AdminRecipients(listed, after.email || id));
  const tokens = (await Promise.all(uids.map((uid) => tokensOf(uid)))).flat();
  if (tokens.length === 0) {
    logger.info('SP5 신청 알림 건너뜀 - 관리자 기기 토큰 없음', { admins: uids.length });
    return;
  }
  const pending = (await db.collection('sp5Access').where('status', '==', 'requested').count().get()).data().count;
  const { ok, dead, errors } = await multicast(tokens, sp5RequestPushData(pending));
  logger.info('SP5 신청 알림 보냄', { admins: uids.length, tokens: tokens.length, pending, ok, removed: dead, errors });
});

// 오래된 칸 정리 (알림 시각이 30일 넘게 지난 것) - 하루 한 번
export const v5CleanupAlarms = onSchedule({ schedule: 'every day 04:10', timeZone: 'Asia/Seoul', retryCount: 0 }, async () => {
  const old = await db.collection(ALARMS).where('atMs', '<', Date.now() - 30 * 24 * ALARM_WINDOW_MS).limit(400).get();
  if (old.empty) return;
  const batch = db.batch();
  old.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
  logger.info('지난 알림 칸 지움', { count: old.size });
});

// ───────────────────────── 🚪 탈퇴 (P88-2 - PLAN 5장 'P88 정한 것' ⓒ·ⓓ·ⓙ) ─────────────────────────
// 앱이 부르는 함수(onCall - 로그인 표를 함수 틀이 확인한다). 계정까지 지우므로 막는 것 셋: 로그인 없음 · 슈퍼 관리자 · 로그인한 지 5분이 지남.
// 지우는 차례(중간에 끊겨도 다시 부르면 남은 것부터 - 단계마다 '지금 남은 것'을 찾아 지운다):
//   ① 옛 저장소(Firebase Storage)의 내 파일 - 개인 공간 자료가 가리키는 것이라 공간보다 먼저
//   ② 함수 칸(알림 큐 v5alarms · Claude 요청 v5claude) ③ 개인 공간 통째 ④ 내가 주인인 그룹 통째(그룹 대화째) + 내 초대 코드
//   ⑤ 구성원인 그룹: 사람 칸·이름 문서·방 사람에서 나를 빼고, 그 방에 남긴 내 글을 지운다 ⑥ 1:1 방: 내 글을 지우고 내 칸(이름·🔕·읽음)을 걷는다
//   ⑦ 내 읽음 · 내 오류 보고 ⑧ SP5 승인 기록·관리자 목록의 내 메일 ⑨ 마지막에 로그인 계정
// 앞서 나간 그룹(지금 구성원이 아닌 그룹)의 내 글은 찾을 길이 없어 남는다 - 1년 뒤 TTL이 지운다(설명서에 적었다).
// 시험: tools/account-hand-run.mjs(연습용 서버에 v5DeleteAccount.run).
const APP_ORIGINS = ['https://schoolplanner-v5.web.app', 'https://schoolplanner-v5.firebaseapp.com'];

/** 쿼리에 걸린 문서를 모두 지운다(한 번에 400개씩) - 지운 수 */
async function deleteQuery(query) {
  let n = 0;
  for (;;) {
    const snap = await query.limit(400).get();
    if (snap.empty) return n;
    const batch = db.batch();
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    n += snap.size;
    if (snap.size < 400) return n;
  }
}

/** 문서와 그 아래 모두 - 지운 수 */
async function deleteTree(ref) {
  let n = 0;
  const writer = db.bulkWriter();
  writer.onWriteResult(() => n++);
  await db.recursiveDelete(ref, writer);
  await writer.close();
  return n;
}

/** ① 개인 공간 자료가 가리키는 옛 저장소 파일 가운데 내 것(경로에 내 uid) - 지운 수·못 지운 수. 파일 하나가 막혀도 탈퇴는 이어 간다 */
async function deleteStorageFiles(uid, sid) {
  const values = [];
  for (const coll of await db.collection('spaces').doc(sid).listCollections()) {
    (await coll.get()).docs.forEach((d) => values.push(d.data()));
  }
  const files = ownStorageObjects(values, uid);
  let deleted = 0;
  let failed = 0;
  for (const { bucket, path } of files) {
    try {
      await getStorage().bucket(bucket).file(path).delete({ ignoreNotFound: true });
      deleted++;
    } catch (err) {
      failed++;
      logger.warn('탈퇴 - 옛 저장소 파일을 지우지 못함', { uid, error: String(err?.message || err) });
    }
  }
  return { deleted, failed };
}

/** 남는 방 문서에서 내 칸을 걷는다 (accountPlan roomCleanup) */
async function cleanRoom(uid, ref, data, dm) {
  const plan = roomCleanup(uid, data, { dm });
  if (!plan) return;
  const update = { ...plan.set };
  for (const field of plan.drop) update[field] = FieldValue.delete();
  await ref.update(update);
}

/** 방 하나에 남긴 내 글을 지우고 방 문서에서 내 칸을 걷는다 - 지운 글 수 */
async function leaveRoom(uid, roomRef, dm) {
  const n = await deleteQuery(roomRef.collection('chatMsgs').where('from', '==', uid));
  const room = await roomRef.get();
  if (room.exists) await cleanRoom(uid, roomRef, room.data(), dm);
  return n;
}

/** 탈퇴 - 서버의 내 자료를 모두 지운다(로그인 계정은 부른 쪽이 마지막에). 지운 수를 돌려준다 */
async function deleteAccountData(uid, email) {
  const sid = `u_${uid}`;
  const counts = {};
  counts.files = await deleteStorageFiles(uid, sid);
  counts.alarms = await deleteQuery(db.collection(ALARMS).where('sid', '==', sid));
  counts.claude = await deleteQuery(db.collection(CLAUDE).where('sid', '==', sid));
  counts.personal = await deleteTree(db.collection('spaces').doc(sid));

  // ④ 내가 주인인 그룹 - 그룹 자료·대화째
  const owned = (await db.collection('spaces').where('ownerId', '==', uid).get()).docs.filter((d) => d.data().kind === 'group');
  counts.groups = 0;
  for (const g of owned) {
    counts.groups += await deleteTree(db.collection('v5Chat').doc(g.id));
    counts.groups += await deleteTree(g.ref);
  }
  counts.invites = await deleteQuery(db.collection('spaceInvites').where('ownerId', '==', uid));

  // ⑤ 구성원인 그룹 - 나를 빼고 내 글을 지운다
  const joined = await db.collection('spaces').where(`members.${uid}`, '==', 'member').get();
  counts.left = joined.size;
  counts.messages = 0;
  for (const g of joined.docs) {
    for (const room of (await db.collection('v5Chat').doc(g.id).collection('chatRooms').get()).docs) {
      counts.messages += await leaveRoom(uid, room.ref, false);
    }
    await g.ref.collection('people').doc(uid).delete();
    await g.ref.update({ [`members.${uid}`]: FieldValue.delete(), [`joinCodes.${uid}`]: FieldValue.delete(), updatedAt: FieldValue.serverTimestamp() });
  }

  // ⑥ 1:1 방 - 상대 글은 남긴다(상대 자료)
  const dms = await db.collection('v5Dm').where(`members.${uid}`, '==', true).get();
  for (const room of dms.docs) counts.messages += await leaveRoom(uid, room.ref, true);

  // ⑦ 내 읽음 · 내 오류 보고
  await db.collection('v5ChatReads').doc(uid).delete();
  counts.errors = await deleteQuery(db.collection('v5Errors').where('uid', '==', uid));

  // ⑧ SP5 승인 기록(지우면 다시 와도 새 사용자 - 승인을 다시 받는다) · 관리자 목록
  if (typeof email === 'string' && email) {
    const key = email.trim().toLowerCase();
    await db.collection('sp5Access').doc(key).delete();
    const admins = db.collection('admin').doc('admins');
    const list = (await admins.get()).data()?.emails;
    if (Array.isArray(list) && list.some((e) => String(e).trim().toLowerCase() === key)) {
      await admins.update({ emails: list.filter((e) => String(e).trim().toLowerCase() !== key) });
    }
  }
  return counts;
}

export const v5DeleteAccount = onCall({ cors: APP_ORIGINS, timeoutSeconds: 300, memory: '512MiB', maxInstances: 2 }, async (request) => {
  const uid = request.auth?.uid;
  const token = request.auth?.token ?? {};
  if (!uid) throw new HttpsError('unauthenticated', '로그인한 뒤 다시 해 주세요.');
  if (isSuperEmail(token.email)) throw new HttpsError('permission-denied', '슈퍼 관리자 계정은 탈퇴할 수 없습니다.', { reason: 'super' });
  if (recentLoginProblem(token.auth_time, Date.now())) {
    throw new HttpsError('failed-precondition', '로그인한 지 5분이 지났습니다. 구글 로그인을 한 번 더 한 뒤 탈퇴해 주세요.', { reason: 'recent-login' });
  }
  const counts = await deleteAccountData(uid, token.email);
  await getAuth()
    .deleteUser(uid)
    .catch((err) => {
      if (err?.code !== 'auth/user-not-found') throw err;
    });
  logger.info('탈퇴', { uid, ...counts });
  return { ok: true, counts };
});

// ───────────────────────── 👥 관리자 탭 '사용자' (P111 - PLAN 5장 'P111 정한 것') ─────────────────────────
// 앱이 부르는 함수(onCall). 관리자(슈퍼 + admin/admins 목록, 메일 확인)만 - 셈은 userAdminPlan.js.
//   { action: 'list' } → { users: [한 줄…], truncated } · { action: 'block', uid, block } → { ok, disabled }
// 차단: 로그인 계정을 끄고(다시 로그인 못 함) 로그인 유지 표를 거둔다(열린 기기는 지금 쓰는 표가 끝나면 - 한 시간 안 - 끊긴다).
//   서버 자료는 그대로 · 막은 사람·때는 v5UserBlocks/{uid}(풀면 지운다). 시험: tools/users-hand-run.mjs.
const BLOCKS = 'v5UserBlocks';

/** V5 개인 공간이 있는 uid (같은 Firebase 프로젝트라 옛 V3·V4 계정도 로그인 목록에 있다) */
async function v5Uids(uids) {
  const has = new Set();
  for (const part of chunks(uids, 300)) {
    const snaps = await db.getAll(...part.map((uid) => db.collection('spaces').doc(`u_${uid}`)), { fieldMask: ['kind'] });
    snaps.forEach((s, i) => s.exists && has.add(part[i]));
  }
  return has;
}

async function listUserRows(listed) {
  const users = [];
  let pageToken;
  do {
    const page = await getAuth().listUsers(1000, pageToken);
    users.push(...page.users);
    pageToken = page.pageToken;
  } while (pageToken && users.length < MAX_USERS);
  const v5 = users.length ? await v5Uids(users.map((u) => u.uid)) : new Set();
  const blocks = new Map((await db.collection(BLOCKS).get()).docs.map((d) => [d.id, d.data()]));
  return { users: sortUserRows(users.map((u) => userRow(u, { v5: v5.has(u.uid), block: blocks.get(u.uid), role: roleOf(u.email, listed) }))), truncated: !!pageToken };
}

export const v5AdminUsers = onCall({ cors: APP_ORIGINS, timeoutSeconds: 120, memory: '512MiB', maxInstances: 2 }, async (request) => {
  const uid = request.auth?.uid;
  const token = request.auth?.token ?? {};
  if (!uid) throw new HttpsError('unauthenticated', '로그인한 뒤 다시 해 주세요.');
  const listed = listedAdmins((await db.collection('admin').doc('admins').get()).data());
  if (!isAdminToken(token, listed)) throw new HttpsError('permission-denied', '관리자만 볼 수 있습니다.', { reason: 'not-admin' });
  const req = readUsersRequest(request.data);
  if (!req) throw new HttpsError('invalid-argument', '요청 모양이 틀렸습니다.');
  if (req.action === 'list') return listUserRows(listed);

  const target = await getAuth()
    .getUser(req.uid)
    .catch((err) => {
      if (err?.code === 'auth/user-not-found') throw new HttpsError('not-found', '그 계정이 없습니다(탈퇴했을 수 있습니다).', { reason: 'not-found' });
      throw err;
    });
  const problem = blockProblem({ callerUid: uid, callerEmail: token.email, targetUid: target.uid, targetEmail: target.email, listed });
  if (problem) throw new HttpsError('permission-denied', BLOCK_PROBLEM_TEXT[problem], { reason: problem });
  await getAuth().updateUser(target.uid, { disabled: req.block });
  const blockRef = db.collection(BLOCKS).doc(target.uid);
  if (req.block) {
    await getAuth().revokeRefreshTokens(target.uid);
    await blockRef.set({ email: String(target.email ?? '').toLowerCase(), by: String(token.email ?? '').toLowerCase(), at: FieldValue.serverTimestamp() });
  } else {
    await blockRef.delete();
  }
  logger.info(req.block ? '사용자 차단' : '사용자 차단 풀기', { by: uid, target: target.uid });
  return { ok: true, disabled: req.block };
});
