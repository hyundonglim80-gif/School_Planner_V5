// functions/index.js - V5 일정 알림 서버 푸시 (P8-2, V4 functions/index.js를 V5 자료로). 앱이 닫혀 있어도 휴대폰·PC에 알림이 가게 한다.
//   1) v5AlarmIndex     - 일정 문서(spaces/{sid}/items/{itemId})가 바뀌면 그 항목의 알림 칸(v5alarms/{itemId})을 맞춘다.
//                         앱의 어느 저장 길로 써도(하루·주간·여러 개 고르기·끌어 옮기기·가져오기 …) 여기서 한 번에 잡힌다.
//   2) v5SendDueAlarms  - 매분 pendingAt <= 지금인 칸을 골라 받는 사람의 기기 토큰(spaces/u_{uid}/pushTokens)으로 FCM을 보낸다.
//   3) v5CleanupAlarms  - 하루 한 번 30일 지난 칸을 지운다.
//   4) v5ClaudeRequest  - 'Claude요청' 라벨 메모의 🤖 요청 단추(claudeAskAt)를 누르면 줄에 세워 GitHub 이슈를 만든다(10-16 - Claude가 고치고 배포, claudePlan.js·docs/CLAUDE-REQUEST.md).
//                         한 번에 하나(앞 요청이 합쳐지거나 끝나야 다음) · 진행·다음 보내기·정한 계정의 'Claude요청' 라벨 챙기기는
//                         v5SendDueAlarms가 매분 함께 한다(예약 작업을 늘리지 않는다 - 늘리면 돈이 든다).
//                         끝 상태가 되면 그 계정 기기에 '🤖 Claude 답이 왔습니다'를 알린다(P23-3 - 글은 싣지 않는다).
//   5) v5ChatPush       - 그룹 대화 글(v5Chat/{sid}/chatRooms/{all | r_…}/chatMsgs/{id})이 생기면 방 사람 기기에 '💬 보낸 사람 · 방 이름'을 알린다(P19 - chatPlan.js).
//   6) v5DmPush         - 1:1 글(v5Dm/{pairId}/chatMsgs/{id})이 생기면 상대 기기에. 둘 다 🔕인 사람은 빼고, 방의 마지막 글만 알린다(잇단 글은 뒤 글이).
//                         같은 방 새 글은 앱 sw.js가 알림 하나를 소리 없이 바꾼다. 대화 쓰기는 앱이 규칙을 지나 한 묶음으로 한다 - 이 함수가 꺼져도 글은 간다.
//   7) v5DeleteAccount  - 🚪 탈퇴(P88-2): 앱이 부른다. 내 자료(개인 공간·내 그룹·대화의 내 글·승인 기록 …)를 모두 지우고 로그인 계정까지(accountPlan.js).
//   8) v5Sp5RequestPush - 🙋 SP5 사용 신청(sp5Access/{메일})이 새로 '신청'이 되면 관리자(슈퍼 + admin/admins) 기기에 '새 SP5 사용 신청 · 기다리는 n건'(P89-8 - sp5Plan.js).
//                         이름·메일·남긴 말은 싣지 않는다 · 같은 신청에 두 번 보내지 않는다(v5sp5Push/{메일} = 보낸 신청 시각 - 함수만).
//                         승인된 사람을 빼면(승인 → 뺌·거절) 그 사람 기기에 '⛔ SP5 사용 승인이 거절되었습니다'(P90 - 같은 트리거, 표시 칸 revokedAtMs = 정한 때).
//   (쪽지 푸시 v5MailPush는 P41-3 11-17에 쪽지와 함께 걷었다 - 운영에서도 지웠다. 💬 대화가 같은 일을 한다)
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
import { onDocumentCreated, onDocumentWritten } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret, defineString } from 'firebase-functions/params';
import { setGlobalOptions, logger } from 'firebase-functions/v2';
import { ALARM_WINDOW_MS, eachSettled, isDeadTokenError, planItemAlarm, pushData, recipientsOf, touchesAlarm } from './alarmPlan.js';
import {
  FINAL_STATES,
  ISSUE_LABEL,
  REPO,
  CLAUDE_LABEL_NAME,
  CLAUDE_LABEL_SYSTEM,
  claudePushData,
  followOf,
  runOf,
  isAllowedEmail,
  isClaudeLabelName,
  issueOf,
  mergeShaOf,
  askedNow,
  nextToDispatch,
  planAsk,
  planClaudeLabel,
  statusFromGithub,
  CLAUDE_REQUEST_OFF,
  claudeLabelsToRetire,
} from './claudePlan.js';
import { chunks, isDeadPushToken } from './pushPlan.js';
import { chatPushData, chatRecipients, chatTitle, isLastMsg } from './chatPlan.js';
import { isSuperEmail, ownStorageObjects, recentLoginProblem, roomCleanup } from './accountPlan.js';
import { isNewSp5Request, isSp5Revoke, requestAtMs, sp5AdminRecipients, sp5RequestPushData, sp5RevokedPushData } from './sp5Plan.js';

// Firestore 위치와 같은 지역 (V4와 같다)
const REGION = 'asia-northeast3';
setGlobalOptions({ region: REGION, maxInstances: 5 });

initializeApp();
const db = getFirestore();
const ALARMS = 'v5alarms';
// Claude 요청 - v5claude/{itemId} = { sid, issue, state, open, atMs, turn, turns, askAt, lastAskAt, askText } (함수만 - 규칙에 match가 없어 앱은 못 읽고 못 쓴다)
//   앱이 보는 표시는 spaces/{sid}/claudeRequests/{itemId} = { state, issue, url, note, sha, atMs, turns, answeredAt, seenAt } (개인 공간 - 그 사람이 읽는다, 마지막 턴 그대로)
//   answeredAt = 끝 상태가 된 때(함수) · seenAt = 앱이 본 답의 answeredAt(앱 - 다르면 카드 '새 답', P23-3)
//   대화는 그 아래 turns/{n} = { n, askText, askAt, state, issue, url, note, sha } (P23 - 턴 = 내 요청 하나 + Claude 답 하나 = 이슈 하나, state 'dropped' = 보내지 못함)
//   turn = 지금 도는 턴, turns = ⚠ 턴까지 쓴 마지막 번호. turn이 없는 칸은 P23 전에 시작한 요청이다.
const CLAUDE = 'v5claude';
// 함수만 쓰는 표시 (라벨 챙긴 때 - 규칙에 match 없음)
const CLAUDE_META = 'v5claudeMeta';
// GitHub 토큰(이 저장소만 - 이슈 쓰기·Actions 읽기)과 보내도 되는 계정 메일(쉼표로). 배포할 때 정한다(docs/CLAUDE-REQUEST.md).
// 메일 목록은 코드에 적지 않는다 - 저장소가 공개다(배포가 functions/.env.<프로젝트>에 적는다, git 무시).
const GITHUB_TOKEN = defineSecret('CLAUDE_GITHUB_TOKEN');
const OWNER_EMAILS = defineString('CLAUDE_OWNER_EMAILS', { description: 'Claude요청 메모를 보내도 되는 구글 메일 (쉼표로)' });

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
  { schedule: 'every 1 minutes', timeZone: 'Asia/Seoul', retryCount: 0, secrets: [GITHUB_TOKEN] },
  async () => {
    await sendDueAlarms().catch((err) => logger.error('알림 회차 실패', { error: String(err?.message || err) }));
    // Claude 요청 진행 - 알림이 먼저, 실패해도 알림에 번지지 않게
    await checkClaudeRequests().catch((err) => logger.warn('Claude 요청 확인 실패', { error: String(err?.message || err) }));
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
 * 대화·Claude 답 푸시 - 토큰 500개씩 보내고 앱을 지웠거나 알림을 끈 기기 토큰만 지운다(invalid-argument는 두기 - pushPlan isDeadPushToken).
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

// 대화 알림 (P19-1 ■3). 받는 사람 = 방 문서·그룹 문서로 셈(chatPlan.js) - 사람마다 설정을 읽지 않는다(🔕는 방 muted).
// 방의 마지막 글이 아니면 건너뛴다(뒤 글의 실행이 알린다 - 잇단 글마다 울리지 않게). 다시 시도하지 않는다(놓치면 앱을 열 때 머리줄 💬 n).
async function pushChat({ label, roomKey, kind, id, msg, room, spaceMembers, groupName }) {
  if (!msg || !room) {
    logger.info(`${label} 건너뜀 - 글·방 없음`, { roomKey, id });
    return;
  }
  if (!isLastMsg(room, id)) {
    logger.info(`${label} 건너뜀 - 뒤 글이 있다`, { roomKey, id });
    return;
  }
  const to = chatRecipients({ kind, spaceMembers, roomMembers: room.members, muted: room.muted, from: msg.from });
  const tokens = (await Promise.all(to.map((uid) => tokensOf(uid)))).flat();
  if (tokens.length === 0) {
    logger.info(`${label} 건너뜀 - 받는 사람 기기 토큰 없음`, { roomKey, id, to: to.length });
    return;
  }
  const data = chatPushData({ room: roomKey, senderName: msg.fromName, title: chatTitle({ kind, groupName, roomName: room.name }) });
  const { ok, dead, errors } = await multicast(tokens, data);
  logger.info(`${label} 보냄`, { roomKey, id, to: to.length, tokens: tokens.length, ok, removed: dead, errors });
}

export const v5ChatPush = onDocumentCreated({ document: 'v5Chat/{sid}/chatRooms/{roomId}/chatMsgs/{id}', retry: false }, async (event) => {
  const { sid, roomId, id } = event.params;
  const [space, room] = await Promise.all([db.collection('spaces').doc(sid).get(), db.collection('v5Chat').doc(sid).collection('chatRooms').doc(roomId).get()]);
  const s = space.data();
  await pushChat({
    label: '대화 알림',
    roomKey: `${sid}~${roomId}`,
    kind: roomId === 'all' ? 'all' : 'room',
    id,
    msg: event.data?.data(),
    room: room.data(),
    spaceMembers: s?.kind === 'group' ? s.members : {},
    groupName: s?.name,
  });
});

export const v5DmPush = onDocumentCreated({ document: 'v5Dm/{pairId}/chatMsgs/{id}', retry: false }, async (event) => {
  const { pairId, id } = event.params;
  const room = await db.collection('v5Dm').doc(pairId).get();
  await pushChat({ label: '1:1 알림', roomKey: pairId, kind: 'dm', id, msg: event.data?.data(), room: room.data() });
});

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

// ───────────────────────── Claude 요청 (10-16) ─────────────────────────

async function github(path, init = {}) {
  const res = await fetch(`https://api.github.com/repos/${REPO}${path}`, {
    ...init,
    // 매분 알림 함수 안에서도 돈다 - 오래 붙잡지 않게
    signal: AbortSignal.timeout(10_000),
    headers: {
      Authorization: `Bearer ${GITHUB_TOKEN.value()}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'school-planner-v5-functions',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  if (!res.ok) throw new Error(`GitHub ${init.method || 'GET'} ${path} → ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res.status === 204 ? null : res.json();
}

/** 앱이 보는 표시 칸 */
const claudeShown = (sid, itemId) => db.collection('spaces').doc(sid).collection('claudeRequests').doc(itemId);
/** 턴 문서 하나 (P23 - 내 요청 하나 + Claude 답 하나) */
const claudeTurn = (sid, itemId, n) => claudeShown(sid, itemId).collection('turns').doc(String(n));

/**
 * 상태를 함수 칸 + 앱이 보는 칸에, turn이 있으면 그 턴 문서에도 (P23).
 * turn이 없으면 P23 함수가 나가기 전에 시작한 요청이다 - 지금까지처럼 두 곳에만. turnOnly = 턴 문서에만 더 적을 것.
 */
async function setClaudeState(sid, itemId, fields, turn = null, turnOnly = {}) {
  const batch = db.batch();
  const open = !FINAL_STATES.includes(fields.state);
  const updatedAt = FieldValue.serverTimestamp();
  batch.set(db.collection(CLAUDE).doc(itemId), { ...fields, sid, open, updatedAt: Date.now() }, { merge: true });
  batch.set(claudeShown(sid, itemId), { ...fields, ...(open ? {} : { answeredAt: Date.now() }), updatedAt }, { merge: true });
  if (typeof turn === 'number') {
    const { atMs: _atMs, ...shown } = fields;
    batch.set(claudeTurn(sid, itemId, turn), { ...shown, ...turnOnly, updatedAt }, { merge: true });
  }
  await batch.commit();
  if (!open) await pushClaudeAnswer(sid, itemId, fields.state);
}

/**
 * 답이 왔다고 그 계정 기기에 (P23-3 - 답은 10~30분 뒤에 온다). 끝 상태로 가는 모든 길이 setClaudeState를 지난다.
 * 상태는 이미 적혔으니 못 보내도 여기서 끝낸다 - 던지면 같은 회차의 뒤 요청 확인·다음 보내기가 밀린다. 놓치면 앱을 열 때 카드 '새 답'.
 */
async function pushClaudeAnswer(sid, itemId, state) {
  try {
    const tokens = await tokensOf(sid.slice(2));
    if (tokens.length === 0) {
      logger.info('Claude 답 알림 건너뜀 - 기기 토큰 없음', { itemId });
      return;
    }
    const { ok, dead, errors } = await multicast(tokens, claudePushData({ itemId, state }));
    logger.info('Claude 답 알림 보냄', { itemId, state, tokens: tokens.length, ok, removed: dead, errors });
  } catch (err) {
    logger.warn('Claude 답 알림 실패', { itemId, error: String(err?.message || err) });
  }
}

/** 그 메모에 살아 있는 'Claude요청' 라벨이 붙어 있나 */
async function hasClaudeLabel(sid, labelIds) {
  if (!Array.isArray(labelIds) || labelIds.length === 0) return false;
  const labels = await Promise.all(labelIds.map((id) => db.collection('spaces').doc(sid).collection('labels').doc(id).get()));
  return labels.some((l) => l.exists && !l.data().deletedAt && isClaudeLabelName(l.data().name));
}

export const v5ClaudeRequest = onDocumentWritten({ document: 'spaces/{sid}/items/{itemId}', secrets: [GITHUB_TOKEN] }, async (event) => {
  const { sid, itemId } = event.params;
  const before = event.data?.before?.exists ? event.data.before.data() : null;
  const after = event.data?.after?.exists ? event.data.after.data() : null;
  // 거의 모든 저장은 여기서 끝난다 - '🤖 요청'을 누른 개인 공간 메모만 (읽기 없음 - 10-16: 저장으로는 보내지 않는다)
  if (!askedNow(sid, before, after)) return;
  // 12-10 사용자가 기능을 껐다 - 받지 않는다
  if (CLAUDE_REQUEST_OFF) {
    logger.info('Claude 요청 건너뜀 - 기능을 껐다', { itemId });
    return;
  }
  if (!(await hasClaudeLabel(sid, after.labelIds))) return;
  // 이 앱을 쓰는 다른 선생님은 보낼 수 없다 - 정한 계정만 (사용자 결정 10-16)
  const user = await getAuth()
    .getUser(sid.slice(2))
    .catch(() => null);
  if (!user?.emailVerified || !isAllowedEmail(user.email, OWNER_EMAILS.value())) {
    logger.info('Claude 요청 건너뜀 - 정한 계정이 아님', { itemId });
    return;
  }
  const plan = await enqueueClaudeAsk(sid, itemId, after);
  logger.info('Claude 요청 받음', { itemId, ...plan });
  if (plan.action !== 'queue') return;
  // 앞에 도는 것이 없으면 바로 보낸다 (있으면 매분 확인이 앞 요청이 끝난 뒤 보낸다)
  await dispatchNext().catch((err) => logger.warn('Claude 요청 보내기 확인 실패', { error: String(err?.message || err) }));
});

/**
 * 줄에 세운다 (할 일은 planAsk) - 같은 메모가 아직 줄에 있거나 도는 중이면 다시 넣지 않는다(같은 저장이 두 번 들어와도).
 * 함수 칸·표시·턴 문서를 한 트랜잭션으로: 따로 쓰면 그 사이 매분 확인이 'sending'으로 바꾼 것을 'queued'로 되돌려 이슈가 둘 생길 수 있다.
 * ⚠ 턴은 턴 문서에만 - 부모에 쓰면 옛 화면이 모르는 상태라 카드 표시가 사라진다.
 */
async function enqueueClaudeAsk(sid, itemId, item) {
  const ref = db.collection(CLAUDE).doc(itemId);
  const shown = claudeShown(sid, itemId);
  const askAt = item.claudeAskAt;
  const askText = followOf(item);
  const { model, effort } = runOf(item);
  const atMs = Date.now();
  return db.runTransaction(async (tx) => {
    const curSnap = await tx.get(ref);
    const cur = curSnap.exists ? curSnap.data() : null;
    const plan = planAsk(cur, askAt, askText);
    if (plan.action === 'skip') return plan;
    const parent = plan.backfill ? await tx.get(shown) : null;
    const updatedAt = FieldValue.serverTimestamp();
    const turnDoc = { n: plan.n, askText, askAt, model, effort, issue: null, url: null, note: '', sha: null, updatedAt };
    if (plan.action === 'drop') {
      tx.set(claudeTurn(sid, itemId, plan.n), { ...turnDoc, state: 'dropped', note: '앞 요청이 도는 동안 보낸 글이라 보내지 못했습니다.' });
      tx.update(ref, { turns: plan.n, lastAskAt: askAt, updatedAt: atMs });
      tx.set(shown, { turns: plan.n, updatedAt }, { merge: true });
      return plan;
    }
    // 턴이 없는 옛 메모 - 앞 답이 대화에 남게 부모로 첫 턴을 채운다. 그때 보낸 글은 남아 있지 않아 지금 메모 글로
    if (parent?.exists) {
      const { state, issue = null, url = null, note = '', sha = null } = parent.data();
      tx.set(claudeTurn(sid, itemId, 1), { n: 1, askText: String(item.text ?? '').trim(), askAt: null, state, issue, url, note, sha, updatedAt });
    }
    tx.set(ref, { sid, state: 'queued', issue: null, open: true, atMs, updatedAt: atMs, turn: plan.n, turns: plan.n, askAt, askText, model, effort });
    tx.set(shown, { state: 'queued', issue: null, url: null, note: '', sha: null, atMs, turns: plan.n, updatedAt }, { merge: true });
    tx.set(claudeTurn(sid, itemId, plan.n), { ...turnDoc, state: 'queued' });
    return plan;
  });
}

/** 이번 턴 앞의 턴들 - 보내지 못한(⚠) 턴은 Claude가 본 적 없어 뺀다 */
async function pastClaudeTurns(sid, itemId, turn) {
  const snap = await claudeShown(sid, itemId).collection('turns').orderBy('n').get();
  return snap.docs.map((d) => d.data()).filter((t) => t.n < turn && t.state !== 'dropped');
}

/**
 * 한 번에 하나 (10-16): 도는 요청(sending·sent·working)이 없을 때만 가장 먼저 기다린 것을 보낸다.
 * 고르기와 'sending' 표시는 한 트랜잭션 - 매분 확인과 메모 저장이 겹쳐도 둘을 보내지 않는다.
 * 이어 쓴 글이 있으면 그 글을, 없으면 보낼 때의 메모 글을 보낸다(P23 - 그 글을 턴에 적는다). 앞 턴이 있으면 이슈에 앞선 대화를 넣는다.
 * 그새 메모를 지웠거나 라벨을 뗐으면 보내지 않고 다음 것으로.
 */
async function dispatchNext() {
  for (let tries = 0; tries < 5; tries++) {
    const now = Date.now();
    const picked = await db.runTransaction(async (tx) => {
      const open = await tx.get(db.collection(CLAUDE).where('open', '==', true).limit(50));
      const id = nextToDispatch(open.docs.map((d) => ({ id: d.id, ...d.data() })));
      if (!id) return null;
      const doc = open.docs.find((d) => d.id === id);
      tx.update(doc.ref, { state: 'sending', atMs: now, updatedAt: now });
      const { sid, turn = null, askText = '', model = '', effort = '' } = doc.data();
      return { id, sid, turn, follow: askText, run: { model, effort } };
    });
    if (!picked) return;
    const { id: itemId, sid, turn, follow, run } = picked;
    const snap = await db.collection('spaces').doc(sid).collection('items').doc(itemId).get();
    const item = snap.exists ? snap.data() : null;
    const text = follow || String(item?.text ?? '').trim();
    // 첫 턴(이어 쓴 글이 없는 턴)은 보낼 때의 메모 글이 곧 요청 - 앞으로 메모 글을 고쳐도 대화에는 이 글이 남는다
    const sentText = follow || !text ? {} : { askText: text };
    if (!item || item.deletedAt || !text || !(await hasClaudeLabel(sid, item.labelIds))) {
      await setClaudeState(sid, itemId, { state: 'nochange', issue: null, url: null, note: '보내기 전에 메모를 지우거나 라벨을 뗐습니다.', atMs: now }, turn, sentText);
      continue;
    }
    try {
      const history = turn > 1 ? await pastClaudeTurns(sid, itemId, turn) : [];
      const attachments = !follow && Array.isArray(item.attachments) ? item.attachments.length : 0;
      const { title, body } = issueOf(text, attachments, { follow: !!follow, history, run });
      // 라벨이 없으면 만든다(처음 한 번 - 이미 있으면 422)
      await github('/labels', { method: 'POST', body: JSON.stringify({ name: ISSUE_LABEL, color: 'd97706', description: '앱 메모에서 온 Claude 요청' }) }).catch(
        () => {},
      );
      const issue = await github('/issues', { method: 'POST', body: JSON.stringify({ title, body, labels: [ISSUE_LABEL] }) });
      await setClaudeState(sid, itemId, { state: 'sent', issue: issue.number, url: issue.html_url, note: '', atMs: now }, turn, sentText);
      logger.info('Claude 요청 보냄', { itemId, issue: issue.number, turn });
    } catch (err) {
      await setClaudeState(sid, itemId, { state: 'failed', issue: null, url: null, note: '요청을 보내지 못했습니다.', atMs: now }, turn, sentText);
      logger.error('Claude 요청 보내기 실패', { itemId, error: String(err?.message || err) });
      continue;
    }
    return;
  }
}

/** 매분 (v5SendDueAlarms 안): 도는 요청의 진행을 맞추고 → 라벨을 챙기고(한 시간에 한 번) → 줄의 다음 것을 보낸다 */
async function checkClaudeRequests() {
  const open = await db.collection(CLAUDE).where('open', '==', true).limit(50).get();
  const now = Date.now();
  for (const doc of open.docs) {
    const req = doc.data();
    if (req.state === 'queued') continue;
    if (!req.issue) {
      // 이슈를 만드는 사이 함수가 끊겼다 - 오래되면 실패로
      if (now - (req.atMs || 0) > 10 * 60 * 1000) await setClaudeState(req.sid, doc.id, { state: 'failed', note: '요청을 보내지 못했습니다.' }, req.turn);
      continue;
    }
    try {
      const issue = await github(`/issues/${req.issue}`);
      const comments = await github(`/issues/${req.issue}/comments?per_page=100`);
      const merged = (issue.labels || []).some((l) => l?.name === 'claude-merged');
      const sha = merged ? mergeShaOf(comments) : null;
      const runs = sha ? ((await github(`/actions/runs?head_sha=${sha}&per_page=20`)).workflow_runs ?? []) : null;
      const next = statusFromGithub({ issue, comments, runs, atMs: req.atMs, nowMs: now });
      if (next.state !== req.state || next.note !== (req.note ?? '')) {
        // 합친 커밋은 턴에 남긴다 - 다음 턴 이슈의 앞선 대화에 적어 Claude가 git show로 본다 (P23)
        await setClaudeState(req.sid, doc.id, { state: next.state, note: next.note, ...(sha ? { sha } : {}) }, req.turn);
        logger.info('Claude 요청 상태', { itemId: doc.id, issue: req.issue, state: next.state });
      }
    } catch (err) {
      logger.warn('Claude 요청 읽기 실패', { itemId: doc.id, error: String(err?.message || err) });
    }
  }
  if (CLAUDE_REQUEST_OFF) {
    // 12-10 사용자가 기능을 껐다 - 라벨을 휴지통으로 보내고(되살려도 다시 보낸다) 줄의 다음 것은 보내지 않는다
    await retireClaudeLabels(now).catch((err) => logger.warn('Claude요청 라벨 걷기 실패', { error: String(err?.message || err) }));
    return;
  }
  await ensureClaudeLabels(now).catch((err) => logger.warn('Claude요청 라벨 챙기기 실패', { error: String(err?.message || err) }));
  if (open.docs.some((d) => d.data().state === 'queued')) await dispatchNext();
}

/**
 * 기능을 끈 동안 (12-10 사용자): 정한 계정의 잠긴 'Claude요청' 라벨을 지운 표시로 (메모는 그대로 - 라벨만 휴지통).
 * 한 시간에 한 번 - 그 사이에는 표시 문서 하나만 읽는다.
 */
async function retireClaudeLabels(now) {
  const emails = OWNER_EMAILS.value();
  const metaRef = db.collection(CLAUDE_META).doc('labelsRetired');
  const meta = (await metaRef.get()).data();
  if (meta && meta.emails === emails && now - (meta.checkedAt || 0) < 60 * 60 * 1000) return;
  const list = emails.split(',').map((e) => e.trim()).filter(Boolean);
  for (const email of list) {
    const user = await getAuth()
      .getUserByEmail(email)
      .catch(() => null);
    if (!user) continue;
    const col = db.collection('spaces').doc(`u_${user.uid}`).collection('labels');
    const labels = (await col.where('kind', '==', 'note').get()).docs.map((d) => ({ id: d.id, ...d.data() }));
    for (const id of claudeLabelsToRetire(labels)) {
      await col.doc(id).update({ deletedAt: FieldValue.serverTimestamp(), deletedBy: user.uid, updatedAt: FieldValue.serverTimestamp() });
      logger.info('Claude요청 라벨 걷음', { uid: user.uid, id });
    }
  }
  await metaRef.set({ emails, checkedAt: now });
}

/**
 * 정한 계정마다 메모 라벨 'Claude요청'을 둔다 (10-16 사용자 요청 - 지우지 못하는 라벨, system: 'claudeRequest').
 * 한 시간에 한 번(또는 메일 목록이 바뀌면) - 그 사이에는 표시 문서 하나만 읽는다. 지웠으면 되살리고, 같은 이름이 있으면 표시만 단다.
 */
async function ensureClaudeLabels(now) {
  const emails = OWNER_EMAILS.value();
  const metaRef = db.collection(CLAUDE_META).doc('labels');
  const meta = (await metaRef.get()).data();
  if (meta && meta.emails === emails && now - (meta.checkedAt || 0) < 60 * 60 * 1000) return;
  const list = emails.split(',').map((e) => e.trim()).filter(Boolean);
  for (const email of list) {
    const user = await getAuth()
      .getUserByEmail(email)
      .catch(() => null);
    // 아직 이 앱(같은 Firebase)에 한 번도 들어오지 않은 계정·메일 확인이 안 된 계정 - 다음 시간에 다시
    if (!user?.emailVerified) continue;
    const col = db.collection('spaces').doc(`u_${user.uid}`).collection('labels');
    const labels = (await col.where('kind', '==', 'note').get()).docs.map((d) => ({ id: d.id, ...d.data() }));
    const plan = planClaudeLabel(labels);
    if (!plan) continue;
    const touch = { system: CLAUDE_LABEL_SYSTEM, updatedAt: FieldValue.serverTimestamp() };
    if (plan.action === 'flag') await col.doc(plan.id).update(touch);
    else if (plan.action === 'restore') await col.doc(plan.id).update({ ...touch, deletedAt: null, deletedBy: FieldValue.delete() });
    else
      await col.doc().set({
        kind: 'note',
        name: CLAUDE_LABEL_NAME,
        color: 'indigo',
        parentId: null,
        order: plan.order,
        ...touch,
        v: 1,
        createdAt: now,
        authorId: user.uid,
        deletedAt: null,
      });
    logger.info('Claude요청 라벨 챙김', { uid: user.uid, action: plan.action });
  }
  await metaRef.set({ emails, checkedAt: now });
}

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
