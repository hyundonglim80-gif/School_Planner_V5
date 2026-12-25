// tools/inspect-manual.mjs - 사용 설명서 점검 (P9-1. V4 tools/inspect-manual.mjs를 V5로 - 항목마다 data-*로).
//   ■1 설명서 창: 머리줄 ?·⋮ '사용 설명서'로 열린다 · 분류 → 기능 → 설명·사용 예 · 왼쪽 목차 · 찾기 · 다른 항목 연결 ·
//      단축키 표는 지금 설정값 · 창의 설명서 주제로 열기({ topic }).
//   ■3 항목마다: 설명서가 말하는 자리(단추·칸·창)가 실제 앱에 있고 열리는지 data-*로 본다 + 그 항목이 설명서 창에 열린다.
//      기능의 자세한 동작은 기능 점검(inspect-events·notes·…)이 맡는다 - 여기서는 '설명서대로 찾아갈 수 있나'.
//      장 파일(src/features/help/chapters/*.ts)의 모든 주제를 한 번씩 거쳤는지도 센다(새 주제를 더하면 여기도 더한다).
//   ■4 👣 따라 하기(P70 - 맨 끝에): 날마다 '열어 보기'가 그 창·화면을 연다 + 둘째 날을 그대로 - 설명서에서 연습용 가상 명렬표 받기 → 명렬표 ↑ CSV → 💾 저장 = 3학년 2반 25명
//      (맨 끝인 까닭: 3학년 2반이 생겨 앞 주제의 학급 셈이 바뀌지 않게 - 학급은 끝에 되돌린다).
//
//   npm run emu · npm run seed · npm run dev:emu (켜 둔다) → node tools/inspect-manual.mjs   (MATCH=<정규식>으로 묶음 고르기)
// 에뮬레이터 teacher(담임)·teacher3(교과)의 개인 공간에 점검 자료(insp_man…)를 심고 끝에 지운다. ⚠️ 에뮬레이터만 건드린다.
import { readdirSync, readFileSync } from 'node:fs';
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc } from 'firebase/firestore';
import { emulator, launch, newPage, open, report, restorer, sel, waitFor } from './lib/probe.mjs';
import { SPL5_DEFAULT } from './lib/switches.mjs';

const r = report();
const undo = restorer();
const MATCH = process.env.MATCH ? new RegExp(process.env.MATCH) : null;

// ── 설명서의 주제 (장 파일에서 읽는다 - 주제는 여섯 칸 들여 쓴 id 줄) ──
const CHAPTERS = 'src/features/help/chapters';
const TOPICS = readdirSync(CHAPTERS).flatMap((f) => [...readFileSync(`${CHAPTERS}/${f}`, 'utf8').matchAll(/^ {6}id: '([a-z0-9-]+)',$/gm)].map((m) => m[1]));
const visited = new Set();

// ── 점검 자료 ──
const em = emulator();
const uid = await em.signIn('teacher@example.com');
const em3 = emulator('inspect3');
const uid3 = await em3.signIn('teacher3@example.com');
const space = (db, u) => ({ ref: (c, id) => doc(db, 'spaces', `u_${u}`, c, id), coll: (c) => collection(db, 'spaces', `u_${u}`, c) });
const A = space(em.db, uid);
const B = space(em3.db, uid3);
const DAY = '2026-10-08'; // 목요일
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const TODAY = ymd(new Date());
const YESTERDAY = ymd(new Date(Date.now() - 86400000));
const YEAR = (() => {
  const d = new Date();
  return d.getMonth() + 1 >= 3 ? d.getFullYear() : d.getFullYear() - 1;
})();
/** 보는 날(DAY)의 학년도 - 3월~이듬해 2월 */
const DAY_YEAR = Number(DAY.slice(5, 7)) >= 3 ? Number(DAY.slice(0, 4)) : Number(DAY.slice(0, 4)) - 1;
const CLASS = `${YEAR}-5-2`;
const tracked = (u) => ({ deletedAt: null, updatedAt: serverTimestamp(), v: 1, createdAt: Date.now(), authorId: u });

/** 심고 끝에 지운다 (같은 id가 이미 있으면 그 문서를 되돌린다) */
async function plant(S, coll, id, data) {
  await setDoc(S.ref(coll, id), data);
  undo.add(() => deleteDoc(S.ref(coll, id)));
}
/** 컬렉션을 비우고 끝에 되돌린다 (명렬표·시간표 - 점검 학급만 보이게) */
async function clearAndKeep(S, coll) {
  const before = (await getDocs(S.coll(coll))).docs.map((d) => [d.id, d.data()]);
  for (const [id] of before) await deleteDoc(S.ref(coll, id));
  undo.add(async () => {
    for (const d of (await getDocs(S.coll(coll))).docs) await deleteDoc(d.ref);
    for (const [id, data] of before) await setDoc(S.ref(coll, id), data);
  });
}

const browser = await launch();
const { page, errors, dialogs } = await newPage(browser);
const q = (s) => page.locator(s).first();
const count = (s) => page.locator(s).count();
const has = (s, ms = 6000) => waitFor(page.locator(s).first(), ms);
const win = (id, params) => page.evaluate(([i, p]) => window.sp5.openWindow(i, p), [id, params]);
const shortcut = (id) => page.evaluate((i) => window.sp5.runShortcut(i), id);
/** 메모 수정 칸 - 카드(제목)를 누르면 보기 칸, 바닥 ✏️ 수정 (#200 카드 ✏️는 뺐다 · 이미 수정 칸인 칸이면 그대로) */
const editNote = async (id) => {
  await q(sel('entry-card', id)).locator(sel('entry-title')).click();
  const panel = q(`${sel('note-panel')}[data-note-id="${id}"]`);
  await waitFor(panel, 6000);
  if ((await panel.getAttribute('data-note-mode').catch(() => '')) === 'view') await q(sel('note-edit')).click();
  await waitFor(q(`${sel('note-panel')}[data-note-id="${id}"][data-note-mode="edit"]`), 6000);
};
/** 항목 사이에 오른쪽 칸을 모두 닫는다 - 저장 안 한 칸이 있으면 묻는 창에 '닫기'로 (점검 자료는 끝에 지운다) */
const closeAll = async () => {
  dialogs.answer = true;
  await page.evaluate(() => window.sp5.closeAllWindows()).catch(() => {});
  await page.keyboard.press('Escape').catch(() => {});
  dialogs.answer = false;
};
/** 주소로 화면을 연다 (# 뒤만 바뀌면 다시 읽지 않는다 - 그 화면이 뜰 때까지) */
const go = async (hash, screen) => {
  await page.evaluate((h) => (location.hash = h), hash);
  if (screen) await has(sel('screen', screen), 8000);
};

/** 설명서 주제 하나: 설명서가 말하는 자리를 보고, 그 주제가 설명서 창에 열리는지 본다 */
async function topic(id, fn) {
  if (MATCH && !MATCH.test(id)) return;
  visited.add(id);
  r.section(id);
  try {
    await fn();
  } catch (e) {
    r.bad(`${id} - 멈춤: ${String(e?.message || e).split('\n')[0]}`);
  }
  await closeAll();
  await win('help', { topic: id });
  r.check(await has(sel('help-detail', id), 5000), `설명서 창에 '${id}' 항목이 열린다`);
  await closeAll();
}

try {
  // ── 자료 심기 ──
  await clearAndKeep(A, 'classes');
  await clearAndKeep(A, 'timetables');
  await clearAndKeep(B, 'classes');
  await clearAndKeep(B, 'timetables');
  const students = [
    { sid: 'm1', num: 1, name: '김하늘', gender: 'F', status: 'active' },
    { sid: 'm2', num: 2, name: '이바다', gender: 'M', status: 'active' },
    { sid: 'm3', num: 3, name: '박구름', gender: 'F', status: 'active' },
  ];
  await plant(A, 'classes', CLASS, { year: YEAR, grade: 5, num: 2, students, ...tracked(uid) });
  await plant(B, 'classes', CLASS, { year: YEAR, grade: 5, num: 2, students, ...tracked(uid3) });
  // 새 학년도가 된 뒤(오늘 학년도 ≠ DAY 학년도)에는 DAY의 교과 출결이 그 학년도 학급을 찾는다 - 그 학급도 (P51-1 FAKE_TODAY=2027-03-01)
  if (DAY_YEAR !== YEAR) await plant(B, 'classes', `${DAY_YEAR}-5-2`, { year: DAY_YEAR, grade: 5, num: 2, students, ...tracked(uid3) });
  const week = (s) => Object.fromEntries(['1', '2', '3', '4', '5'].map((d) => [d, { '1': s, '2': '수학' }]));
  // 시간표는 보는 날(DAY)의 학년도부터 오늘의 학년도 끝까지 - 오늘로만 셈하면 새 학년도(3월 1일)부터 DAY가 기간 밖이 되어
  // 수업 칸이 비었다(P51-1 FAKE_TODAY=2027-03-01에서 찾음 - 날마다 도는 CI에서 3월에 깨질 뻔했다)
  const ttFrom = `${Math.min(DAY_YEAR, YEAR)}-03-01`;
  await plant(A, 'timetables', 'insp_man_tt', { name: '점검 시간표', from: ttFrom, to: `${YEAR + 1}-02-28`, grid: week('국어'), ...tracked(uid) });
  await plant(B, 'timetables', 'insp_man_tt', { name: '점검 전담', from: ttFrom, to: `${YEAR + 1}-02-28`, grid: week('5-2 과학'), ...tracked(uid3) });
  await plant(A, 'labels', 'insp_man_el', { kind: 'event', name: '점검달력', color: 'blue', parentId: null, order: 'Zz1', props: { calendar: true }, ...tracked(uid) });
  await plant(A, 'labels', 'insp_man_nl', { kind: 'note', name: '점검기록', color: 'green', parentId: null, order: 'Zz1', ...tracked(uid) });
  // 라벨 고르기(일정 하나만·메모 Ctrl = 여러 개 - #92)를 보려면 둘씩
  await plant(A, 'labels', 'insp_man_el2', { kind: 'event', name: '점검행사', color: 'red', parentId: null, order: 'Zz2', ...tracked(uid) });
  await plant(A, 'labels', 'insp_man_nl2', { kind: 'note', name: '점검업무', color: 'blue', parentId: null, order: 'Zz2', ...tracked(uid) });
  const item = (id, data) => plant(A, 'items', id, { order: 'Zz1', labelIds: [], ...data, ...tracked(uid) });
  await item('insp_man_e1', { kind: 'event', date: DAY, text: '설명서점검 일정', labelIds: ['insp_man_el'], time: '09:30', linkIds: ['insp_man_n1'] });
  await item('insp_man_e2', { kind: 'event', date: DAY, endDate: '2026-10-12', text: '설명서점검 기간', order: 'Zz2', workdays: true });
  await item('insp_man_e3', { kind: 'event', date: YESTERDAY, text: '설명서점검 지난 일정' });
  // 작년 학년도 일정 - 주간 🕰️ 작년 이맘때 단추는 작년 자료가 있을 때만 선다(P112)
  // 교시 시각 - 수업 칸 🔔 종은 교시 시각이 있을 때만 선다(P112)
  const common0 = (await getDoc(A.ref('settings', 'common'))).data();
  undo.add(async () => (common0 ? setDoc(A.ref('settings', 'common'), common0) : deleteDoc(A.ref('settings', 'common'))));
  const periods = Array.from({ length: 6 }, (_, i) => ({ n: i + 1, name: `${i + 1}교시`, start: `${String(9 + i).padStart(2, '0')}:00`, end: `${String(9 + i).padStart(2, '0')}:40` }));
  await setDoc(A.ref('settings', 'common'), { ...(common0 ?? {}), periods, updatedAt: serverTimestamp() });
  await item('insp_man_ly', { kind: 'event', date: '2025-10-09', text: '설명서점검 작년 일정' });
  const table = { id: 't1', rows: [{ cells: [{ v: '가' }, { v: '나' }] }, { cells: [{ v: '1' }, { v: '2' }] }], createdAt: Date.now() };
  const img = { name: '점검.png', url: 'https://drive.google.com/uc?id=insp_man_img', type: 'image/png', driveId: 'insp_man_img' };
  await item('insp_man_n1', { kind: 'note', date: DAY, text: '설명서점검 기록', labelIds: ['insp_man_nl'], linkIds: ['insp_man_e1'], tables: [table], attachments: [img], studentIds: [`${CLASS}/m1`] });
  await item('insp_man_m1', { kind: 'note', date: null, text: '설명서점검 메모', labelIds: ['insp_man_nl'] });
  await item('insp_man_m2', { kind: 'note', date: null, text: '설명서점검 끝낸 메모', done: true, order: 'Zz2' });
  // 그날 알림장 (기록 칸 '📢 알림장' 카드·알림장 칸 미리 보기)
  await plant(A, 'notices', DAY, { date: DAY, lines: ['설명서점검 알림장'], ...tracked(uid) });

  await open(page, `#/day/${DAY}`);
  await has(sel('day-events'), 10000);

  // ════════ 설명서 창 (■1) ════════
  if (!MATCH || MATCH.test('help')) {
    r.section('설명서 창 - 여는 길·목차·찾기·연결·단축키 표');
    await q(sel('header-help')).click();
    r.check(await has(sel('help-window'), 8000), '머리줄 ?로 설명서 창이 열린다');
    r.check((await count(sel('help-category'))) === 12, '첫 화면에 기능별 분류 12장 (P70 👣 따라 하기 더함)');
    r.check((await count(sel('help-tree'))) === 1, '왼쪽 목차가 선다 (넓은 칸)');
    await closeAll();
    await q(sel('more-menu')).click();
    await q(sel('menu-item', 'help')).click();
    r.check(await has(sel('help-window'), 5000), "⋮ '사용 설명서'로도 열린다");
    await q(sel('help-category', 'events')).click();
    await q(`${sel('help-content')} ${sel('help-topic', 'forwarding')}`).click();
    r.check((await q(sel('help-tree-topic', 'forwarding')).getAttribute('aria-current')) === 'page', '목차에서 지금 항목이 짚인다');
    const lookback = await q(sel('help-lookback')).innerText();
    r.check(/^\d+$/.test(lookback), `이월 기간 자리표가 숫자로 풀린다 (${lookback})`);
    const link = q(`${sel('help-content')} ${sel('help-link')}`);
    const to = await link.getAttribute('data-help-link');
    await link.click();
    r.check(await has(sel('help-detail', to), 3000), `설명 안의 연결로 '${to}' 항목으로 간다`);
    await q(sel('help-crumb-home')).click();
    await q(sel('help-search')).fill('캡처');
    const n = Number(await q(sel('help-results')).getAttribute('data-help-results'));
    r.check(n > 0 && (await count(`${sel('help-content')} ${sel('help-topic')}`)) === n, `'캡처'로 찾으면 ${n}개 항목`);
    await q(sel('help-search')).fill('');
    await q(sel('help-shortcuts-open')).click();
    r.check((await count(sel('help-shortcut'))) > 40, '단축키 한눈에 보기 - 모든 기능을 펼친다');
    await q(sel('help-tree-toggle')).click();
    r.check((await count(sel('help-tree'))) === 0, '📚 목차로 목차를 접는다');
    await q(sel('help-tree-toggle')).click();
    await win('help', { topic: 'trash' });
    r.check(await has(sel('help-detail', 'trash'), 3000), '열린 설명서를 다른 주제로 다시 열면 그 항목');
    // 긴 주제는 기본 몇 줄만 먼저, 나머지는 '▸ 더 자세히' (P112)
    await q(sel('help-crumb-home')).click();
    await q(sel('help-search')).fill('현장체험학습');
    await q(`${sel('help-content')} ${sel('help-topic', 'progress')}`).click();
    r.check((await q(sel('help-more')).getAttribute('data-help-more')) === 'open', "찾는 말이 접힌 글에만 있으면 '더 자세히'를 펴 둔다 (P112)");
    await q(sel('help-more-toggle')).click();
    r.check((await q(sel('help-more')).getAttribute('data-help-more')) === 'closed', "'접기'로 접는다");
    await q(sel('help-crumb-home')).click();
    await q(sel('help-search')).fill('');
    await win('help', { topic: 'table-make' });
    await has(sel('help-detail', 'table-make'), 3000);
    r.check((await q(sel('help-more')).getAttribute('data-help-more')) === 'closed', "찾지 않고 열면 '더 자세히'는 접힌 채");
    await q(sel('help-more-toggle')).click();
    r.check(await q(`${sel('help-more')} h4`).first().isVisible(), '누르면 접어 둔 글이 보인다');
    await closeAll();
  }

  // ════════ 1장 시작하기 ════════
  await topic('layout', async () => {
    for (const s of ['header-dday', 'header-trash', 'header-search', 'header-help', 'more-menu', 'account']) r.check((await count(sel(s))) > 0, `머리줄 ${s}`);
    r.check((await count(sel('new-menu'))) === 0, 'PC 머리줄에 ＋ 새로 없음 (P10-1 - 휴대폰은 둥근 ＋)');
    r.check((await count(sel('scope-tab'))) === 7, '화면 탭 일곱 (한눈에 - P24-3)');
    r.check((await count(sel('view-toggle'))) === 2 && (await count(sel('date-label'))) === 1, '둘째 줄: 토글 둘(일정·수업 - 주말 단추는 P82에 뺐다)·날짜');
    r.check((await count(sel('header-fold', 'open'))) === 1, '머리줄 아래 가운데 ▲ 접기 손잡이 (메모 요청 #142)');
    await q(sel('more-menu')).click();
    r.check((await count(sel('menu-section'))) === 4, '⋮ 네 구역');
    r.check((await count(sel('menu-item'))) === 9, '⋮ 하루 화면에서 아홉 항목 (인쇄 창은 모든 화면에 - 10-23 · 👥 공유 그룹 관리 - P103)');
    await page.keyboard.press('Escape');
  });

  await topic('login', async () => {
    r.check((await page.locator('[data-session="signed-in"][data-user="teacher@example.com"]').count()) === 1, '로그인한 계정');
    await q(sel('account')).click();
    r.check(await has(sel('account-panel')), '프로필 사진 → 계정 칸');
    r.check((await q(sel('account-email')).innerText()).includes('teacher@example.com'), '계정 칸에 메일');
    r.check((await count(sel('account-groups'))) === 1 && (await count(sel('logout'))) === 1, '계정 칸에 👥 공유 그룹·로그아웃');
    await page.keyboard.press('Escape');
  });

  // 새로 시작하는 선생님 10분 준비 (P112) - 여덟 단계 · 열어 보기
  await topic('first-ten-minutes', async () => {
    await win('help', { topic: 'first-ten-minutes' });
    r.check(await has(`${sel('help-detail', 'first-ten-minutes')} ${sel('help-steps')}`, 6000), '단계 줄');
    r.check((await count(sel('help-step'))) === 8 && (await count(sel('help-step-see'))) === 8, '여덟 단계 - 로그인부터 백업까지, 단계마다 보이는 것');
    await q(sel('help-open', 'backup')).click();
    r.check(await has(sel('backup-window'), 6000), '열어 보기 → 💾 백업 창');
  });

  // 학생 정보는 어디에 (P112) - 설명서가 말하는 로그아웃 자리
  await topic('student-data', async () => {
    await q(sel('account')).click();
    r.check((await count(sel('logout'))) === 1, '계정 칸 로그아웃 (이 기기에 담아 둔 자료를 지운다)');
    await page.keyboard.press('Escape');
  });

  // SPL5(라이트 - P66-4): SP5에서 설명서가 말하는 자리 = 권한 화면의 SPL5 연결(Sp5AccessScreen 부품 시험) · 옮길 파일을 넣는 '백업 파일로 되살리기'.
  // SPL5 쪽(앱 탭 SP5로 옮기기·지키기·서버 기능 안내)은 inspect-lite가 본다
  await topic('lite', async () => {
    await q(sel('more-menu')).click();
    await q(sel('menu-item', 'backup')).click();
    r.check(await has(sel('backup-window')), '⋮ 💾 백업 · 가져오기 · 보내기');
    r.check(await has(sel('restore-file')), "SPL5 옮길 파일을 넣는 '백업 파일로 되살리기'");
  });

  await topic('install', async () => {
    await win('settings', { tab: 'app' });
    r.check(await has(sel('install-pwa')), "환경설정 '앱' 탭의 📱 앱으로 설치");
  });

  await topic('navigation', async () => {
    await q(sel('scope-tab', 'week')).click();
    r.check(await has(sel('screen', 'week')), '화면 탭 → 주간');
    r.check(page.url().includes('#/week/'), '주소에 화면이 남는다 (#/week/…)');
    await go(`#/day/${DAY}`, 'day');
    await q(sel('date-next')).click();
    r.check(await waitFor(async () => page.url().includes('#/day/2026-10-09'), 3000), '▶ = 다음 날 (주소도)');
    await q(sel('date-label')).click();
    r.check(await waitFor(async () => page.url().includes(`#/day/${TODAY}`), 3000), '가운데 날짜 = 오늘');
    await go(`#/day/${DAY}`, 'day');
  });

  await topic('toggles', async () => {
    await q(sel('view-toggle', 'showEvents')).click();
    r.check(await waitFor(async () => (await count(sel('day-events'))) === 0, 3000), "'일정' 끄면 하루 화면 일정 칸이 걷힌다");
    await q(sel('view-toggle', 'showEvents')).click();
    r.check(await has(sel('day-events')), '다시 누르면 돌아온다');
    await page.waitForTimeout(1500); // 계정에 올라가는 설정 (CLAUDE.md 2장)
  });

  await topic('popups', async () => {
    await win('settings');
    await q(sel('settings-tab', 'layout')).click(); // 시작 화면·창 위치·화면 표시는 '화면 배치' 탭 (P59-1)
    r.check(
      (await waitFor(page.locator(sel('choice', 'popupStyle:popup')), 4000)) &&
        (await count(sel('choice', 'popupStyle:left'))) === 1 &&
        (await count(sel('choice', 'popupStyle:center'))) === 0,
      "창 위치 = 오른쪽 칸 / 왼쪽 칸 / 팝업창 (PC - 11-09 '가운데 창 (예전 방식)'을 바꿈 · P47-2 왼쪽 칸)",
    );
    await win('search');
    r.check(await waitFor(async () => (await count(sel('side-tab'))) >= 2, 4000), '오른쪽 칸 위에 탭이 둘');
    await q(sel('side-tab-close')).click();
    r.check(await waitFor(async () => (await count(sel('popup-frame'))) === 1, 3000), '탭 × = 그 칸만 닫기');
    await page.keyboard.press('Escape');
    r.check(await waitFor(async () => (await count(sel('popup-frame'))) === 0, 3000), 'ESC = 오른쪽 칸 모두 닫기');
  });

  await topic('mobile', async () => {
    r.check((await count(sel('mobile-tabbar'))) === 1 && (await count(sel('tabbar-tab'))) === 5, '아래 탭바 다섯 (휴대폰 폭에서 보인다 - 년간은 월간 둘째 줄, P93-7)');
    r.check((await count(sel('new-fab'))) === 1, '탭바 위 둥근 ＋');
  });

  // ════════ 2장 화면 보기 ════════
  await topic('day-overview', async () => {
    for (const s of ['day-lessons', 'day-events', 'day-journal']) r.check((await count(sel(s))) === 1, `하루 화면 ${s}`);
    // 앞 주제가 닫은 옆 칸이 걷히는 동안은 수업 칸이 좁아 머리 단추가 '도구 ▾' 하나다(P112) - 넓어질 때까지
    await waitFor(async () => (await count(sel('lessons-tools-menu'))) === 0, 5000);
    r.check((await count(sel('day-bell'))) === 1, '수업 칸 머리줄 🔔 종');
    r.check((await count('[data-lessons-settings], [data-event-labels-settings], [data-journal-labels-settings]')) === 0, '수업·일정·메모 칸 머리 ⚙️는 없다 (P103 - ⋮ 메뉴 시간표·라벨 관리)');
    r.check((await count(sel('lessons-tool', 'attendance'))) + (await count(sel('lessons-tool', 'notices'))) === 2, '담임: 📋 출석부·📢 알림장');
    r.check((await count(sel('lessons-tool', 'drawStudent'))) === 1, '담임: 🎯 뽑기');
    r.check((await count(sel('journal-add'))) === 1 && (await count(sel('journal-add-memo'))) === 0, "📝 메모 칸 + 추가 ('+ 메모'는 없다 - P10-3)");
    // 칸 크기 (P73) - 넓은 본문(1400): 수업 | 일정 경계선 + 위 칸 / 메모 칸 가로 경계선
    r.check((await count(sel('split-handle', 'day-page'))) === 1 && (await count(sel('split-handle', 'day-memo'))) === 1, '경계선: 수업 | 일정 · 위 칸 / 메모 칸');
    // 카드 / 목록 (#204) - 수업·일정 칸 머리 ☰ = 한 줄 목록, ▦ = 카드로 (뒤 주제가 카드를 보게 되돌린다)
    // 목록 줄 맨 앞 ▶/▼ 펴기 (#206 - 줄마다 하나, 펼 것이 없는 교시는 자리만)
    for (const [what, toggle, view, pane, card, expand] of [
      ['수업', 'lessons-view-toggle', 'lessons-view', 'day-lessons', 'lesson-card', 'lesson-row-expand'],
      ['일정', 'event-view-toggle', 'event-view', 'day-events', 'event-card', 'event-row-expand'],
    ]) {
      await q(sel(toggle, 'card')).click();
      r.check(await waitFor(async () => (await count(sel(view, 'list'))) === 1, 3000), `${what} 칸 머리 ☰ → 목록`);
      const rows = await count(`${sel(pane)} ${sel(card)}`);
      r.check((await count(`${sel(pane)} ${sel(expand)}`)) === rows, `${what} 목록 줄마다 맨 앞 ▶ 펴기 (${rows}줄)`);
      await q(sel(toggle, 'list')).click();
      r.check(await waitFor(async () => (await count(sel(view, 'card'))) === 1, 3000), `${what} 칸 머리 ▦ → 카드로`);
    }
  });

  await topic('week', async () => {
    await go(`#/week/${DAY}`, 'week');
    r.check((await count(sel('week-day'))) >= 5, '요일 카드');
    r.check((await count(sel('week-guide'))) === 1, '📰 주간학습안내 (담임)');
    r.check((await count(sel('last-year-toggle'))) === 1, '🕰️ 작년 이맘때');
    r.check((await count(sel('week-lesson'))) > 0, '수업 줄 (시간표에서 계산)');
    await q(sel('more-menu')).click();
    r.check((await count(sel('menu-item', 'print'))) === 1, '⋮ 🖨️ 이 화면 인쇄 (주간에서 보인다)');
    await page.keyboard.press('Escape');
  });

  await topic('month', async () => {
    await go('#/month/2026-10', 'month');
    r.check((await count(sel('month-day'))) >= 28, '날짜 칸');
    r.check(await has(sel('month-event', 'insp_man_e1')), "'달력' 라벨 일정이 보인다");
    r.check((await count(sel('period-bar'))) > 0, '기간 일정 = 막대');
  });

  await topic('year', async () => {
    await go(`#/year/${YEAR}`, 'year');
    r.check((await count(sel('year-view'))) === 2, '📅 학사력 / 📋 자세히');
    // 열두 달은 세 달씩 나눠 그린다 - 다 그릴 때까지 기다린다 (P9-3 - 바쁠 때 덜 그려진 것을 세었다)
    r.check(await waitFor(async () => (await count(sel('sheet-month'))) >= 12 || (await count(sel('year-month'))) >= 12, 5000), '열두 달');
  });

  // 한눈에 (P24-3) - 머리줄 탭(맨 앞 - 11-09)·왼쪽 달력·한 주·달력 일정 줄·오른쪽 하루 세 칸·경계선 다섯·요일 칸 누르기 = 고르기·▶ 한 주·휴대폰 탭바에는 없다
  await topic('board', async () => {
    const tabs = await page.locator(sel('scope-tab')).evaluateAll((els) => els.map((e) => e.getAttribute('data-scope-tab')));
    r.check(tabs[0] === 'board' && tabs[1] === 'day', `머리줄 '한눈에' 탭은 맨 앞, 하루가 그 다음 (${tabs.join(',')})`);
    await q(sel('scope-tab', 'board')).click();
    r.check(await has(sel('screen', 'board')), "탭 '한눈에' → 한눈에 화면");
    await go(`#/board/${DAY}`, 'board');
    r.check(await waitFor(async () => (await count(sel('board-cal-day'))) >= 28, 5000), '작은 달력');
    r.check((await q(sel('board-cal-day')).getAttribute('data-board-cal-day')) === '2026-09-28', '달력은 월요일부터 (첫 칸 9/28 월)');
    r.check((await count(sel('week-day'))) === 7, '요일 칸 일곱');
    const row = q(sel('board-month-item', 'insp_man_e1'));
    r.check(await has(sel('board-month-item', 'insp_man_e1')), "달력 아래 그 달 '달력' 일정 줄");
    r.check(((await row.textContent()) ?? '').includes('설명서점검 일정'), '일정 줄에 글자');
    for (const p of ['lessons', 'events', 'memo']) r.check((await count(sel('board-pane', p))) === 1, `오른쪽 ${p} 칸`);
    r.check((await count(sel('split-handle'))) === 5, '경계선 다섯 (12-09 달 칸·요일 두 줄)');
    await q(sel('week-day', '2026-10-06')).click({ position: { x: 8, y: 8 } });
    r.check(await waitFor(async () => page.url().includes('#/board/2026-10-06'), 3000), '요일 칸 누르기 = 그날 고르기 (하루 화면으로 가지 않는다)');
    await q(sel('date-next')).click();
    r.check(await waitFor(async () => page.url().includes('#/board/2026-10-13'), 3000), '▶ = 한 주 (요일 그대로)');
    r.check((await count(sel('tabbar-tab', 'board'))) === 0, '휴대폰 아래 탭바에는 없다');
    await go(`#/day/${DAY}`, 'day');
  });

  await topic('badges', async () => {
    await go(`#/week/${DAY}`, 'week');
    const notes = q(sel('week-notes'));
    r.check(await waitFor(notes, 5000), '📝 기록 수 표식');
    await notes.click();
    r.check(await has(sel('day-notes', DAY)), '📝 → 그날 기록 창');
  });

  await topic('holidays', async () => {
    await go(`#/week/${DAY}`, 'week');
    r.check(await has(sel('holiday-name', '한글날')), '공휴일 이름 (10/9 한글날 - 고정 공휴일)');
  });

  await topic('dday', async () => {
    await q(sel('header-dday')).click();
    r.check(await has(sel('dday-window')), '⏳ → D-Day 관리');
    r.check((await count(sel('dday-title'))) === 1 && (await count(sel('dday-add'))) === 1, '새 D-Day 추가 칸');
  });

  await topic('print', async () => {
    await go(`#/week/${DAY}`, 'week');
    await q(sel('more-menu')).click();
    await q(sel('menu-item', 'print')).click();
    r.check(await has(sel('print-window', 'week')), '⋮ 🖨️ 이 화면 인쇄 → 인쇄 창 (보던 화면 = 주간)');
    for (const p of ['day', 'week', 'month', 'year']) r.check((await count(sel('print-page', p))) === 1, `화면: ${p}`);
    r.check((await count(sel('print-from'))) === 1 && (await count(sel('print-to'))) === 1, '구간 📅 시작 ~ 📅 끝');
    r.check((await count(sel('print-orient'))) === 2 && (await count(sel('print-fit'))) === 1, '용지 세로·가로 · 한 장에 맞추기');
    r.check((await count(sel('print-margin'))) === 3 && (await count(sel('print-margin-input'))) === 1, '여백 좁게·보통·넓게 · mm 칸');
    r.check((await count(sel('print-align-x'))) === 3 && (await count(sel('print-align-y'))) === 3, '정렬 가로 셋 · 세로 셋');
    r.check(await has('[data-print-sheet] [data-print-paper]'), '미리보기 쪽');
    r.check((await count(sel('print-go'))) === 1, '🖨️ 인쇄 (N쪽)');
  });

  // ════════ 3장 일정 ════════
  await go(`#/day/${DAY}`, 'day');
  await topic('event-add', async () => {
    await q(sel('event-add')).click();
    r.check(await has(sel('event-panel', 'new')), '+ 추가 → 새 일정 칸');
    for (const s of ['event-text-input', 'event-date', 'event-due-open', 'event-alarm-open', 'event-period-open', 'label-picker']) r.check((await count(sel(s))) > 0, `칸: ${s}`);
    // 기한은 '⏳ 기한 추가'를 눌러야 날짜 칸이 선다 (P61)
    r.check((await count(sel('event-due-input'))) === 0, '기한 칸은 처음엔 숨음');
    await q(sel('event-due-open')).click();
    r.check(await has(sel('event-due-input')), '⏳ 기한 추가 → 기한 날짜 칸');
    await q(sel('event-text-input')).fill('내일 15:00 점검');
    r.check(await waitFor(async () => (await count(sel('quick-chip'))) >= 2, 3000), '빠른 입력 칩 (내일·15:00)');
    await q(sel('event-text-input')).fill('');
  });

  await topic('event-edit', async () => {
    const card = q(sel('event-card', 'insp_man_e1'));
    r.check(await waitFor(card), '일정 카드');
    for (const s of ['event-up', 'event-delete']) r.check((await card.locator(sel(s)).count()) === 1, `카드 ${s}`);
    r.check((await card.locator(sel('event-edit')).count()) === 0, '카드 ✏️ 없음 (누르면 곧바로 수정 칸 - #200)');
    await card.locator(sel('event-text')).click();
    r.check(await has(sel('event-panel', 'edit')), '일정을 누르면 → 일정 수정 칸');
  });

  await topic('event-complete', async () => {
    r.check((await count('[data-event-card="insp_man_e1"][data-event-done="0"]')) === 1, '카드에 완료 표시 (끝내지 않음)');
    r.check((await q(sel('event-card', 'insp_man_e1')).locator(sel('event-done-chip', '0')).count()) === 1, '완료 칩 (✓ 없음)');
    r.check((await q(sel('event-card', 'insp_man_e1')).locator('input[type="checkbox"]').count()) === 0, '☐ 체크 칸 없음');
    r.check((await q(sel('event-card', 'insp_man_e1')).locator(sel('event-chip')).count()) > 0, '라벨 칩 (누르면 완료)');
  });

  await topic('event-labels', async () => {
    await q(sel('event-add')).click();
    await has(sel('event-panel', 'new'));
    r.check((await count(sel('label-picker'))) === 1 && (await count(sel('label-picker-settings'))) === 1, '라벨 줄 + ⚙️ 라벨 수정');
    // 라벨 칩은 '라벨 [고른 라벨 ▾]' 단추를 누르면 뜨는 판에 (#204) - 일정은 고르면 판이 닫힌다
    const pop = q(sel('event-panel', 'new')).locator(sel('label-picker-pop'));
    const openPop = () => q(sel('event-panel', 'new')).locator(sel('label-picker-open')).click();
    r.check(!(await pop.isVisible()), '라벨 칩은 접힌 채 (단추를 누르면 판)');
    // 일정 라벨은 하나만 (#92) - 다른 라벨을 누르면 그 라벨로 바뀐다
    const picks = q(sel('event-panel', 'new')).locator(sel('label-pick'));
    if ((await picks.count()) >= 2) {
      await openPop();
      r.check(await waitFor(pop, 3000), '단추 → 라벨 판');
      await picks.nth(0).click();
      r.check(await waitFor(async () => !(await pop.isVisible()), 3000), '일정 라벨을 고르면 판이 닫힌다');
      await openPop();
      await picks.nth(1).click();
      const pressed = await picks.evaluateAll((els) => els.filter((e) => e.getAttribute('aria-pressed') === 'true').map((e) => e.getAttribute('data-label-pick')));
      r.check(pressed.length === 1 && pressed[0] === (await picks.nth(1).getAttribute('data-label-pick')), `라벨 하나만 - 다른 라벨을 누르면 그것으로 (${pressed.join()})`);
    } else r.check(false, '일정 라벨이 둘 이상 있어야 본다');
  });

  await topic('event-attrs', async () => {
    await q(sel('event-add')).click();
    await has(sel('event-panel', 'new'));
    const attrs = await page.locator(sel('event-attr')).evaluateAll((els) => els.map((e) => e.getAttribute('data-event-attr')));
    r.check(['calendar', 'forward', 'skip', 'gcal'].every((a) => attrs.includes(a)), `속성 설정 (${attrs.join('·')})`);
  });

  await topic('alarm', async () => {
    await q(sel('event-add')).click();
    await has(sel('event-panel', 'new'));
    await q(sel('event-alarm-open')).click();
    r.check(await has(sel('alarm-window')), '⏰ 알림 추가 → 알림 창');
    r.check((await count(sel('alarm-time'))) === 1, '시간 칸 (24시간제)');
    await win('settings', { tab: 'notify' });
    r.check(await has(sel('push-alarm')), "환경설정 '알림' 탭 - 이 기기에서 받기");
  });

  await topic('period', async () => {
    await q(sel('event-add')).click();
    await has(sel('event-panel', 'new'));
    await q(sel('event-period-open')).click();
    r.check(await has(sel('event-end')), '📆 끝 날 → 끝 칸');
    r.check((await count(sel('event-workdays'))) === 1, '주말·공휴일 빼기');
    r.check((await count(`${sel('event-recur-row', 'none')} ${sel('recur-day')}`)) === 7, '끝 날 줄의 요일 칩 일곱 (안 고르면 기간)');
    await closeAll();
    r.check(await has(sel('event-period')), "기간 일정 카드에 '(k/n)'");
  });

  await topic('recurring', async () => {
    await shortcut('recurring');
    r.check(await has(sel('event-panel', 'new')), "단축키 '반복 일정' = 새 일정 칸");
    r.check(await has(sel('event-recur-row', 'weekly')), '끝 날 줄이 펴지고 시작 날 요일을 골라 둔다 (매주)');
  });

  await topic('group-delete', async () => {
    await q(sel('event-card', 'insp_man_e2')).locator(sel('event-delete')).click();
    r.check(await has(sel('scope-window')), '기간 일정 지우기 → 어디까지 묻는 창');
    r.check((await count(sel('scope-choice'))) === 3, '세 갈래 (이 날만·이 날과 이후·전체)');
  });

  await topic('forwarding', async () => {
    await go(`#/day/${TODAY}`, 'day');
    r.check(await has(sel('past-toggle'), 8000), "오늘 일정 칸 아래 '📥 지난 일정 N개'");
    await q(sel('past-toggle')).click();
    r.check(await has(sel('past-item', 'insp_man_e3')), '펼치면 지난 일정이 줄로');
    r.check((await count(sel('past-bring'))) === 1, '오늘로 가져오기 단추');
    await win('settings', { tab: 'school' });
    r.check(await has(sel('forward-days')), "이월 기간 = 환경설정 '학교' 탭");
    await go(`#/day/${DAY}`, 'day');
  });

  await topic('multi-select', async () => {
    // 카드 가운데가 아니라 글을 누른다 - #200에 ✏️·▲▼가 흐름에서 빠져 글이 당겨지자 가운데가 🔗 n(이은 항목 보기)에 걸려 고르기가 되지 않았다
    await q(sel('event-card', 'insp_man_e1')).locator(sel('event-text')).click({ modifiers: ['Control'] });
    r.check(await has(sel('multi-bar')), 'Ctrl+누르기 → 여러 개 고르기 막대');
    r.check(await has(sel('event-picked')), '고른 일정이 짚인다');
    for (const s of ['multi-complete', 'multi-label-open', 'multi-move-open', 'multi-delete']) r.check((await count(sel(s))) === 1, `막대 ${s}`);
    await q(sel('multi-end')).click();
    r.check(await waitFor(async () => (await count(sel('multi-bar'))) === 0, 3000), '✕ 로 끝낸다');
  });

  // ════════ 4장 수업 · 시간표 ════════
  await topic('teaching-mode', async () => {
    await win('timetable', { tab: 'teaching' });
    r.check(await waitFor(async () => (await count(sel('teacher-preset'))) === 3, 5000), "시간표 창 '교사 유형' 탭 - 셋 중 하나");
    await win('settings', { tab: 'school' });
    r.check(await has('[data-settings-panel="school"] button'), "환경설정 '학교' 탭에 시간표 창으로 가는 단추");
  });

  await topic('class-cell', async () => {
    const card = q(sel('lesson-card'));
    r.check(await waitFor(card), '교시 카드 (시간표에서 계산)');
    r.check((await q(sel('lesson-subject')).innerText()).includes('국어'), '과목 = 시간표 것');
    await card.click();
    r.check(await has(sel('lesson-panel')), "교시를 누르면 오른쪽 'N교시 수정' 칸 (#94)");
    r.check((await count(sel('lesson-editor'))) === 0, '카드 자리에서 고치는 칸은 없다');
    r.check((await count(sel('lesson-panel-subject'))) === 1 && (await count(sel('lesson-panel-note'))) === 0, '과목 한 칸 (비고 칸 없음 - P91-2)');
    r.check((await count(sel('lesson-panel-link'))) === 1 && (await count(sel('lesson-panel-evals'))) === 1, '수정 칸에도 🔗 링크 추가 · 📊 조사표');
    await page.keyboard.press('Escape');
    r.check(await waitFor(async () => (await count(sel('lesson-panel'))) === 0, 3000), 'ESC로 닫는다');
  });

  await topic('detail-popup', async () => {
    await go(`#/week/${DAY}`, 'week');
    await q(sel('week-lesson')).click();
    r.check(await has(sel('lesson-panel')), "주간 교시 → 오른쪽 'N교시 수정' 칸");
    r.check((await count(sel('lesson-panel-link'))) === 1 && (await count(sel('lesson-panel-evals'))) === 1, '🔗 링크 추가·📊 조사표');
    await go(`#/day/${DAY}`, 'day');
  });

  await topic('timetable', async () => {
    await q(sel('more-menu')).click();
    await q(sel('menu-item', 'timetable')).click();
    r.check(await has(sel('timetable-window')), '⋮ ⏰ 시간표');
    r.check((await count(sel('timetable-tab'))) === 4, '탭 넷 (교사 유형·시간표·교시·학기·방학)');
    await win('timetable', { tab: 'grid' });
    r.check(await has(sel('timetable-add')), '+ 새 시간표');
    r.check((await count('input[data-cell]')) > 0, '요일 × 교시 칸');
    r.check((await count(sel('timetable-mode'))) === 2, '📅 날짜에 적용 - 적용 방식 둘 (🖌️ 덮어쓰기·🧩 빈 칸만 채우기)');
  });

  await topic('new-year', async () => {
    // 띠는 2/15 ~ 3/31에만 (tools/inspect-new-year.mjs) - 여기서는 시간표 창 머리줄 🌱로 창과 네 단계
    await win('timetable', { tab: 'grid' });
    await q(sel('timetable-new-year')).click();
    r.check(await has(sel('new-year-window')), '⏰ 시간표 창 위 🌱 새 학년도 → 새 학년도 준비 창');
    r.check((await count(sel('new-year-step'))) === 4, '단계 넷 (새 학급·시간표·학기·방학·교사 유형·담임반)');
    r.check((await count(sel('new-year-names'))) === 1 && (await count(sel('new-year-create-class'))) === 1 && (await count(sel('new-year-done'))) === 1, '명단 붙여넣기·🏫 학급 만들기·✅ 준비 끝');
    // 여러 반 한꺼번에 (P32-3): 반 칸 1~4 = 명단 칸 대신 빈 명렬표 안내 · 단추 '학급 n개 만들기 (빈 명렬표)' (만들지는 않는다)
    await q(sel('new-year-grade')).fill('9');
    await q(sel('new-year-num')).fill('1~4');
    r.check(
      (await has(sel('new-year-classes-note'))) && (await count(sel('new-year-names'))) === 0 && ((await q(sel('new-year-create-class')).textContent()) ?? '').includes('학급 4개 만들기 (빈 명렬표)'),
      '반 칸 1~4 = 빈 명렬표 안내·🏫 학급 4개 만들기 (빈 명렬표)',
    );
    await q(sel('new-year-num')).fill('');
    await q(sel('new-year-grade')).fill('');
  });

  await topic('progress', async () => {
    await q(sel('lessons-tool', 'progress')).click();
    r.check(await has(sel('progress-window')), '하루 수업 칸 📘 진도 관리');
    r.check((await count(sel('progress-sample'))) === 1 && (await count(sel('progress-csv-open'))) === 1, '⬇️ 예시 CSV·📂 CSV 불러오기');
  });

  await topic('weekly-guide', async () => {
    await go(`#/week/${DAY}`, 'week');
    await q(sel('week-guide')).click();
    r.check(await has(sel('weekly-guide-window')), '주간 📰 주간학습안내');
    r.check((await count(sel('guide-print'))) === 1 && (await count(sel('guide-copy'))) === 1, '🖨️ 인쇄·📋 표 복사');
    await go(`#/day/${DAY}`, 'day');
  });

  // ════════ 5장 메모 ════════
  await topic('journal', async () => {
    await q(sel('journal-add')).click();
    r.check(await has(sel('note-panel', 'new')), '+ 추가 → 새 메모 칸');
    r.check((await count(sel('note-date-chip', DAY))) === 1, '📅 날짜 칩 = 그날');
    for (const s of ['note-date-add', 'checklist-toggle', 'note-students', 'note-attach']) r.check((await count(sel(s))) > 0, `칸: ${s}`);
    r.check(await has(sel('day-card', 'notice')), "메모 칸 맨 위 '📢 알림장' 카드 (그날 알림장을 계산해 보인다)");
  });

  await topic('journal-view', async () => {
    const card = q(sel('entry-card', 'insp_man_n1'));
    r.check(await waitFor(card), '메모 카드');
    for (const s of ['note-done-chip', 'entry-favorite-toggle', 'entry-table', 'entry-students']) r.check((await card.locator(sel(s)).count()) > 0, `카드 ${s}`);
    r.check((await card.locator(sel('entry-from')).count()) === 0, '그날 일정에 이은 메모 = 카드에 이은 곳 표시 없음');
    r.check(((await card.getAttribute('data-reorder-card')) ?? '').startsWith('note:day:'), '마우스 화면 = 카드를 끌어 놓아 차례 바꾸기 (#81)');
    const toggle = q(sel('journal-filter-toggle'));
    r.check((await toggle.count()) === 1, '제목 줄 🏷️ (라벨로 보기 펴기·접기)');
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
    r.check(await waitFor(async () => (await count(sel('filter-chip'))) > 0), '🏷️ → 라벨로 보기 칩');
    await toggle.click();
  });

  await topic('memo-screen', async () => {
    await go('#/memo', 'memo');
    r.check(await has(sel('memo-filter-nav')), '왼쪽 라벨로 보기 칩');
    r.check((await q(sel('memo-labels-settings')).textContent()).includes('라벨'), '제목 🏷️ 라벨 관리 (P10-5)');
    r.check((await count(sel('memo-view-toggle'))) === 1, '머리줄 ☰ / ▦ 카드·목록 보기 (메모 화면에서만)');
    r.check(((await q(`${sel('memo-filter-nav')} ${sel('filter-help')}`).textContent()) ?? '').includes('여러 개'), "칩 아래 '여러 개' 안내 (P11-1 - 휴대폰에만 보이는 글, PC는 칩에 마우스를 올리면 - #200)");
    r.check(await has(sel('entry-card', 'insp_man_m1')), '메모 카드');
    r.check(await waitFor(async () => (await count(sel('entry-date-chip'))) > 0), '날짜에 이은 메모도 (카드에 📅 날짜 칩)');
    r.check((await count(sel('memo-active'))) === 1 && (await count(sel('memo-done'))) === 1, '진행 / 완료 구역');
  });

  await topic('memo-write', async () => {
    // 스스로 메모 화면을 연다 - 앞 주제(memo-screen)가 연 화면에 기대면 MATCH로 혼자 돌릴 때 '+ 새 메모'를 못 찾는다(P51-1)
    await go('#/memo', 'memo');
    await q(sel('memo-new')).click();
    r.check(await has(sel('note-panel', 'new')), '+ 새 메모 → 새 메모 칸');
    r.check((await count(sel('note-date-chip'))) === 1 && (await q(sel('note-panel', 'new')).getAttribute('data-note-dates')) === TODAY, '+ 새 메모 = 📅 날짜에 오늘 (12-11)');
    await q(sel('note-date-remove')).click();
    r.check((await count(sel('note-date-chip'))) === 0 && (await count(sel('note-dates-empty'))) === 1, '날짜 칩 × = 날짜 없음');
    await q(sel('note-text-input')).fill('☐ 점검 가\n☐ 점검 나');
    r.check(await has(sel('check-row', 1)), '체크 줄 그림 (☐ 누르기 = 맨 아래로·줄긋기)');
    r.check((await count(sel('check-down', 0))) === 1, '체크 줄 ▲▼');
    await q(sel('note-text-input')).fill('');
    // 메모 라벨: 그냥 누르기 = 하나(판이 닫힌다), Ctrl + 누르기 = 여러 개(판은 열린 채) (#92 · 판은 #204)
    const picks = q(sel('note-panel', 'new')).locator(sel('label-pick'));
    const openPop = () => q(sel('note-panel', 'new')).locator(sel('label-picker-open')).click();
    if ((await picks.count()) >= 2) {
      await openPop();
      await picks.nth(0).click();
      await openPop();
      await picks.nth(1).click();
      const one = await picks.evaluateAll((els) => els.filter((e) => e.getAttribute('aria-pressed') === 'true').length);
      await openPop();
      await picks.nth(0).click({ modifiers: ['Control'] });
      const two = await picks.evaluateAll((els) => els.filter((e) => e.getAttribute('aria-pressed') === 'true').length);
      r.check(one === 1 && two === 2, `메모 라벨 - 누르기 = 하나 (${one}), Ctrl + 누르기 = 여러 개 (${two})`);
    } else r.check(false, '메모 라벨이 둘 이상 있어야 본다');
  });

  await topic('memo-manage', async () => {
    await go('#/memo', 'memo');
    r.check(await has(sel('memo-clear-done')), '완료 구역 🗑️ 전체 비우기 (끝낸 메모가 있을 때)');
    const card = q(sel('entry-card', 'insp_man_m1'));
    r.check((await card.locator(sel('entry-favorite-toggle')).count()) === 1, '☆ 즐겨찾기');
  });

  await topic('move-entry', async () => {
    await go('#/memo', 'memo');
    await editNote('insp_man_m1');
    r.check(await has(sel('note-panel', 'edit')), '메모 수정 칸');
    await q(sel('note-date-add')).click();
    r.check(await has(sel('date-picker-popover')), '+ 날짜 → 작은 달력');
    await q(sel('picker-today')).click();
    r.check((await count(sel('note-date-chip'))) === 1, '날짜를 누르면 칩으로 더해진다');
    await q(sel('note-date-remove')).click();
    r.check((await count(sel('note-date-chip'))) === 0, '칩 × = 그 날짜 빼기 (저장 안 함)');
    await go(`#/day/${DAY}`, 'day');
  });

  // ════════ 6장 첨부 · 캡처 · 링크 ════════
  await topic('attach', async () => {
    await editNote('insp_man_n1');
    r.check(await has(sel('note-attach')), '쓰는 칸의 📎 파일 첨부');
    r.check(await has(sel('note-attach-public')), "📎 아래 '링크가 있는 사람은 보기' 안내");
  });

  await topic('paste-table', async () => {
    await editNote('insp_man_n1');
    r.check(await has(sel('note-table')), '칸 안의 표 (칸 글자·행/열 고치기)');
    r.check((await count(sel('table-op'))) === 0, '칸을 누르기 전에는 단추 줄 없음 (P49-2)');
    await q(`${sel('note-table')} [data-cell="0-0"]`).click();
    r.check(await has(sel('table-bar')), '칸을 누르면 표 위에 단추 줄');
    r.check((await count(sel('table-op'))) > 0, '행/열 단추');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
  });

  await topic('table-make', async () => {
    await editNote('insp_man_n1');
    await q(sel('note-table-add')).click();
    r.check(await waitFor(async () => (await count(sel('table-input'))) === 1), '▦ 표 = 빈 표, 첫 칸 고치기 (P48-1)');
    r.check((await count(sel('table-col'))) >= 3 && (await count(sel('table-row'))) >= 3, '위 A·B·C / 왼쪽 1·2·3 띠');
    r.check((await count(sel('table-op', 'undo'))) >= 1 && (await count(sel('table-name'))) >= 1, '↶ 되돌리기·칸 이름 줄');
    const fmtOps = ['num-comma', 'num-won', 'num-pct', 'dp-less', 'dp-more', 'bold', 'align', 'fill'];
    const fmtSeen = await Promise.all(fmtOps.map((o) => count(sel('table-op', o))));
    r.check(fmtSeen.every((n) => n >= 1), `띠 둘째 줄 1,000·원·%·소수 −/+·굵게·맞춤 ▾·칸 색 ▾ (P48-2 - ${fmtSeen.join(',')})`);
    const toolOps = ['autosum', 'copy-down', 'sort'];
    const toolSeen = await Promise.all(toolOps.map((o) => count(sel('table-op', o))));
    r.check(toolSeen.every((n) => n >= 1), `Σ ▾·⇣ 채우기·정렬 ▾ (P48-4 - ${toolSeen.join(',')})`);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
  });

  await topic('paste-image', async () => {
    await editNote('insp_man_n1');
    r.check(await has(sel('note-text-input')), '내용 칸 (Ctrl + V로 캡처 붙이기)');
    r.check((await count(sel('note-attach'))) === 1, '📎 (붙인 그림은 첨부로)');
  });

  await topic('image-viewer', async () => {
    const card = q(sel('entry-card', 'insp_man_n1'));
    const image = card.locator(sel('entry-image')).first();
    if (!(await waitFor(image, 2000))) await card.locator(sel('entry-collapse')).click();
    await card.locator(sel('entry-image')).first().click();
    r.check(await has(sel('image-viewer')), '그림을 누르면 크게 보기');
    await page.keyboard.press('Escape');
    r.check(await waitFor(async () => (await count(sel('image-viewer'))) === 0, 3000), 'ESC = 크게 보기만 닫기');
  });

  await topic('links', async () => {
    await q(sel('event-card', 'insp_man_e1')).locator(sel('event-text')).click();
    await has(sel('event-panel', 'edit'));
    await q(sel('event-link-add')).click();
    r.check(await has(sel('note-link-to', 'insp_man_e1')), '🔗 링크 추가 → 이을 새 메모 칸 (저장하면 이어집니다)');
    r.check((await count(sel('note-link-pick'))) === 3, '기존 것 고르기 - 일정·메모·수업');
    await q(sel('note-link-pick', 'note')).click();
    r.check(await has(sel('linker')), '📝 메모 → 새 데이터 연결하기');
    r.check((await count(sel('linker-tab'))) === 3 && (await count(sel('linker-tab', 'note'))) === 1 && (await count(sel('linker-save'))) === 1, '탭(일정·메모·수업)·연결 저장');
    r.check((await q(sel('linker-tab', 'note')).getAttribute('aria-pressed')) === 'true', '누른 단추의 탭(📝 메모)으로');
  });

  await topic('link-viewer', async () => {
    await q(sel('event-card', 'insp_man_e1')).locator(sel('event-links')).click();
    r.check(await has(sel('link-viewer')), '🔗 1 → 연결된 데이터');
    r.check(await has('[data-link-viewer] [data-entry-card], [data-link-viewer] *:text("설명서점검 기록")'), '연결된 기록이 보인다');
  });

  // ════════ 7장 학급 운영 ════════
  await go('#/class', 'class');
  await topic('class-screen', async () => {
    await go('#/class', 'class');
    if (await count(sel('roster'))) await q(sel('class-mode', 'hub')).click();
    const tools = await page.locator(sel('class-tool')).evaluateAll((els) => els.map((e) => e.getAttribute('data-class-tool')));
    r.check(['attendance', 'notices', 'seating', 'drawStudent', 'studentRecord', 'evalOverview'].every((t) => tools.includes(t)) && !tools.includes('roster') && (await count(sel('class-mode', 'roster'))) === 1, `도구 카드 (${tools.length}) - 담임 · 명렬표는 위 탭 (P59-3)`);
    r.check(await has(sel('class-students')), '학생 명단');
    r.check((await count(sel('class-view'))) === 2, '이름 / 📷 사진');
    r.check((await count(sel('class-today'))) === 1, '📋 출석부 카드에 오늘 출결 (P59-3)');
  });

  // 📺 교실 화면 (P112 - 수업 칸 주제에서 떼었다): 여는 길 둘
  await topic('classroom-screen', async () => {
    await go(`#/day/${DAY}`, 'day');
    r.check(await waitFor(async () => (await count(sel('lessons-tool', 'classroom'))) === 1, 6000), '하루 수업 칸 제목 옆 📺');
    await go('#/class', 'class');
    if (await count(sel('roster'))) await q(sel('class-mode', 'hub')).click();
    r.check(await waitFor(async () => (await count(sel('class-tool', 'classroom'))) === 1, 6000), '학급 화면 📺 교실 화면 카드');
    await go(`#/day/${DAY}`, 'day');
  });

  /** 학급 화면의 명렬표 (관리 · 검색 · 암기) */
  const openRoster = async () => {
    await go('#/class', 'class');
    if (!(await count(sel('roster')))) await q(sel('class-mode', 'roster')).click();
    await has(sel('roster'));
  };
  await topic('roster', async () => {
    await openRoster();
    r.check(await has(sel('roster')), '🧑‍🤝‍🧑 명렬표 (학급 화면 안)');
    r.check((await count(sel('roster-tab'))) === 3, '관리 · 검색 · 암기');
    for (const s of ['roster-csv-up', 'roster-csv-down']) r.check((await count(sel(s))) === 1, `주고받기 ${s}`);
    r.check((await count('[data-roster-all-csv-up], [data-roster-all-csv-down]')) === 0, '전체 학급 CSV 단추는 없다 (↑·↓ 하나씩 - P69)');
  });

  await topic('student-photos', async () => {
    await openRoster();
    r.check(await has(sel('roster-photos')), '명렬표 📷 사진 켜기');
  });

  await topic('roster-search', async () => {
    await openRoster();
    await q(sel('roster-tab', 'search')).click();
    r.check(await has(sel('search-name')), '검색 탭 - 이름(초성)');
    await q(sel('roster-tab', 'memorize')).click();
    r.check(await has(sel('roster-memorize')), '암기 탭');
    await q(sel('class-mode', 'hub')).click();
  });

  await topic('notice', async () => {
    await go(`#/day/${DAY}`, 'day');
    await q(sel('lessons-tool', 'notices')).click();
    r.check(await has(sel('notice-panel')), '하루 수업 칸 📢 알림장 → 알림장 칸');
    r.check(await has(sel('notice-copy')), '미리 보기의 📋 복사 (📤 공유는 공유 창이 있는 브라우저에서)');
    r.check((await count(sel('notice-tab'))) === 2, '✏️ 쓰기 · 📚 모아 보기');
  });

  await topic('attendance', async () => {
    // 스스로 하루 화면을 연다 - 앞 주제(notice)가 연 화면에 기대면 혼자 돌릴 때 📋 출석부를 못 찾는다(P51-1)
    await go(`#/day/${DAY}`, 'day');
    await q(sel('lessons-tool', 'attendance')).click();
    r.check(await has(sel('attendance-panel')), '하루 수업 칸 📋 출석부 → 출석부 칸');
    r.check((await count(sel('attendance-row'))) === 3, '학생 셋 (모두 출석에서 시작)');
    r.check((await count(sel('attendance-kind'))) > 0, '결석·지각·조퇴·결과');
  });

  await topic('subject-attendance', async () => {
    await win('subjectAttendance');
    r.check(await has(sel('subject-summary')), '교과 출결 누계 창');
    // 교과(teacher3) 교시 카드의 🙋 출결
    const p3 = (await newPage(browser)).page;
    await open(p3, `#/day/${DAY}`, { as: 3 });
    r.check(await waitFor(p3.locator(sel('subject-attendance')).first(), 10000), '교과 모드 교시 카드의 🙋 출결 (teacher3)');
    await p3.locator(sel('subject-attendance')).first().click();
    r.check(await waitFor(p3.locator(sel('subject-att-panel')).first(), 5000), '🙋 → 그 반 그 교시 교과 출결 칸');
    r.check(await waitFor(p3.locator(sel('class-tool-btn')).first(), 3000), '교시 카드의 반 도구 (🪑·🎯·📊)');
    await p3.context().close();
  });

  await topic('student-record', async () => {
    await go('#/class', 'class');
    await q(sel('class-student')).click();
    r.check(await has(sel('student-record')), '학생 이름 → 학생 기록(누가기록)');
    r.check((await count(sel('student-record-tab'))) === 2 && (await count(sel('student-record-copy'))) === 1, '🗓️ 기록·출결 / 📊 탭·📋 전체 복사');
    r.check(await has(sel('student-timeline-item')), '학생을 붙인 기록이 모인다');
  });

  await topic('seating', async () => {
    await go('#/class', 'class');
    await q(sel('class-tool', 'seating')).click();
    r.check(await has(sel('seating-window')), '🪑 자리표 카드 → 자리표');
    r.check(await has(sel('seating-create')), '자리표가 없는 학급 - + 자리표 만들기');
    await closeAll();
    await q(sel('class-tool', 'drawStudent')).click();
    r.check(await has(sel('seating-window')), '🎯 발표자 뽑기 카드 → 자리표(뽑기)');
  });

  await topic('evaluation', async () => {
    await go(`#/day/${DAY}`, 'day');
    await q(sel('lesson-card')).hover();
    await q(sel('lesson-evals')).click({ force: true });
    r.check(await has(sel('eval-window')), '수업 칸 📊 → 조사표 창');
    r.check(await has(sel('eval-new')) || (await count(sel('eval-create'))) === 1, '+ 새 조사표');
    await closeAll();
    await win('evalOverview');
    r.check(await has(sel('eval-overview-window')), '조사표 모아 보기');
  });

  // ════════ 8장 찾기 · 정리 ════════
  await topic('search', async () => {
    await q(sel('header-search')).click();
    r.check(await has(sel('search-window')), '🔍 검색 → 검색 창');
    await q(sel('search-input')).fill('설명서점검');
    r.check(await waitFor(async () => (await count(sel('search-hit'))) >= 3, 5000), '치는 대로 결과 (단추 없이)');
    await q('[data-search-hit*="insp_man_m1"]').click();
    r.check(await waitFor(async () => page.url().includes('#/memo') && (await count('[data-search-focus]')) > 0, 6000), '결과(메모)를 누르면 메모 화면으로 가서 짚는다');
    r.check((await count(sel('search-window'))) === 1, '검색 창은 오른쪽 칸에 그대로');
    await q('[data-search-open*="insp_man_m1"]').click();
    r.check(await has(sel('note-panel', 'edit')), '✏️ = 그 항목의 쓰는 칸');
    await go(`#/day/${DAY}`, 'day');
  });

  await topic('labels', async () => {
    await q(sel('more-menu')).click();
    await q(sel('menu-item', 'labels')).click();
    r.check(await has(sel('labels-window')), '⋮ 🏷️ 라벨 관리');
    r.check((await count(sel('label-tab'))) === 2, '일정 / 메모·기록 탭');
    await q(sel('label-tab', 'note')).click();
    r.check(await has(sel('label-usage', 'insp_man_nl')), '붙은 수가 늘 보인다');
  });

  await topic('trash', async () => {
    await q(sel('header-trash')).click();
    r.check(await has(sel('trash-window')), '🗑️ → 휴지통');
    r.check((await count(sel('trash-tab'))) === 4 && (await count(sel('trash-tab', 'journal'))) === 0, '탭 넷 (전체·일정·메모·기타 - 기록 탭은 메모에 합침, 클립보드 탭은 P93-9에 걷음)');
    r.check((await count(sel('trash-settings'))) === 1, '⚙️ 자동 비우기');
  });

  // ════════ 9장 공유 · 연동 · 백업 ════════
  await topic('groups', async () => {
    await q(sel('account')).click();
    await q(sel('account-groups')).click();
    r.check(await has(sel('groups-window')), '계정 칸 👥 공유 그룹 → 공유 그룹 창');
    r.check((await count(sel('group-new-name'))) === 1 && (await count(sel('group-join-code'))) === 1, '그룹 만들기·초대 코드로 참여');
    r.check((await count(sel('v4-groups'))) === 0, 'V4 그룹 가져오기는 없다 (P31)');
  });

  await topic('calendar-sync', async () => {
    await shortcut('calendar');
    r.check(await has(sel('backup-window', 'send')), "단축키 '구글 캘린더로 보내기' = 백업 창 '보내기' 탭");
    r.check(await has(sel('calendar-sync-window')), '📅 구글 캘린더로 보내기 칸');
    // 받아 겹쳐 보기 (P36-3) - 환경설정 보기 탭
    await closeAll();
    await win('settings', { tab: 'view' });
    r.check(await has(sel('settings-section', 'gcalOverlay')), "환경설정 '보기' 탭 - 📅 구글 캘린더 겹쳐 보기");
    r.check((await count(sel('gcal-overlay-load'))) === 1, '📋 내 캘린더 목록 받기');
    // 겹쳐 그리기 (P36-4) - 둘째 줄 '📅 구글'은 P107에 걷었다 · 고른 캘린더가 없으면 '이 기기에서 보이기' 줄도 없다 (그리기·창·접기·끄고 켜기는 tools/inspect-gcal.mjs ONLY=draw)
    r.check((await count(sel('gcal-overlay-how'))) === 1, "칸 설명에 화면 겹쳐 그리기 · 하루 칸 '📅 구글 캘린더' 줄 접기");
    r.check((await count(sel('settings-toggle', 'gcal-view'))) === 0, "고른 캘린더가 없으면 '이 기기에서 보이기' 줄은 없다");
    r.check((await count(sel('gcal-toggle'))) === 0, "둘째 줄 '📅 구글' 단추는 없다 (P107)");
  });

  await topic('neis', async () => {
    await win('settings', { tab: 'school' });
    r.check(await has(sel('school-setting')), "환경설정 '학교' 탭 - 우리 학교");
    r.check((await count(sel('school-query'))) === 1, '학교 이름 찾기');
  });

  await topic('backup', async () => {
    await q(sel('more-menu')).click();
    await q(sel('menu-item', 'backup')).click();
    r.check(await has(sel('backup-window')), '⋮ 💾 백업 · 가져오기 · 보내기');
    const tabs = await page.locator(sel('backup-tab-btn')).evaluateAll((els) => els.map((e) => e.getAttribute('data-backup-tab-btn')));
    r.check(tabs.join(',') === 'backup,send,tidy', `탭 셋 (${tabs.join('·')})`);
    r.check((await has(sel('backup-files-attach'))) && (await has(sel('backup-files-photos'))), "백업 탭 '파일도 함께' - 📎 첨부·그림 · 📷 학생 사진 (P67)");
  });

  // ════════ 10장 설정 · 단축키 ════════
  await topic('settings', async () => {
    await q(sel('more-menu')).click();
    await q(sel('menu-item', 'settings')).click();
    await has(sel('settings-tab', 'view')); // 창은 열 때 싣는다 - 뜬 뒤에 센다
    const tabs = await page.locator(sel('settings-tab')).evaluateAll((els) => els.map((e) => e.getAttribute('data-settings-tab')));
    r.check(tabs.join(',') === 'view,layout,notify,school,shortcuts,app', `탭 여섯 - 화면 배치(P59-1) (${tabs.join('·')})`);
  });

  await topic('reset-settings', async () => {
    await win('settings', { tab: 'app' });
    r.check(await has(sel('reset-section')), "환경설정 '앱' 탭 맨 위 '초기화' 절 (P33-2)");
    r.check((await count(sel('reset-save'))) === 1 && (await count(sel('reset-apply'))) === 1, '💾 초기화 설정 · ↩️ 초기화');
    r.check(((await q(sel('reset-saved-at')).textContent()) ?? '').includes('PC'), '이 기기 종류(PC) 초기화 값 줄');
    // 처음 설정(P33-3 → P86)은 슈퍼 관리자 설정을 저절로 따른다 - 관리자가 아닌 계정에는 처음 설정 줄이 없다 (흐름은 inspect-initial-settings)
    r.check((await count(sel('reset-admin'))) === 0 && (await count(sel('reset-admin-save'))) === 0, '관리자가 아니면 처음 설정 줄이 없다 · 👑 저장 단추는 아무에게도 없다');
    await win('settings', { tab: 'view' });
    r.check(await has(sel('font-step', 'day:reset')), "보기 탭 글자 크기 '초기화'도 초기화 값으로");
  });

  await topic('full-reset', async () => {
    await win('settings', { tab: 'app' });
    r.check(await has(sel('settings-section', 'danger')), "앱 탭 맨 아래 '⚠️ 위험 구역' (P88)");
    await q(sel('open-full-reset')).click();
    r.check(await has(sel('full-reset')), '🧹 전체 초기화 창 (흐름은 inspect-reset)');
    r.check(await q(sel('full-reset-go')).isDisabled(), "'초기화'를 적기 전에는 단추가 꺼져 있다");
    r.check((await count(sel('full-reset-backup'))) === 1 && (await count(sel('full-reset-google'))) === 1, '백업 파일 받기 · 구글 자료는 지우지 않는다는 안내');
    // 🚪 탈퇴 (P88-2) - 같은 위험 구역, 창만 연다(지우는 흐름은 inspect-reset)
    await win('settings', { tab: 'app' });
    await q(sel('open-leave')).click();
    r.check(await has(sel('leave-account')), '🚪 탈퇴 창 (흐름은 inspect-reset)');
    r.check(await q(sel('leave-go')).isDisabled(), "'탈퇴'를 적기 전에는 단추가 꺼져 있다");
  });

  await topic('shortcuts', async () => {
    await win('help', { topic: 'shortcuts' });
    r.check(await has(sel('help-shortcuts')), '설명서의 단축키 표 (지금 설정값)');
    r.check(await has(sel('help-shortcut-tabs')), "표의 '내가 만든 단축키 (창 안 탭)' 묶음 (P18-2 - 키를 준 탭만, 없으면 '없음')");
  });

  await topic('shortcuts-edit', async () => {
    await win('settings', { tab: 'shortcuts' });
    r.check(await waitFor(async () => (await count(sel('shortcut-row'))) > 15, 5000), "환경설정 '단축키' 탭 - 키가 걸린 것만 (P28-1)");
    r.check((await count(sel('shortcut-row', 'timetable'))) === 0, '키가 없는 기능(시간표)은 줄이 없다');
    r.check((await count(sel('shortcut-change', 'scopeDay'))) === 1 && (await count(sel('shortcut-clear', 'scopeDay'))) === 1, '줄마다 키 바꾸기·해제');
    r.check(
      (await count(sel('shortcut-row', 'recurring'))) === 0 && (await count(`${sel('shortcut-nobutton')} option[value="recurring"]`)) === 1,
      '키 없는 단추 없는 기능(반복 일정)은 줄이 없고 ＋ 단추 없는 기능에 키 걸기에 (11-12)',
    );
    r.check(
      (await count(sel('shortcut-row', 'undo'))) === 0 && (await count(sel('shortcut-fixed', 'undo'))) === 1 && (await count(sel('shortcut-fixed', 'search'))) === 1,
      '고정 단축키(되돌리기·검색 - #149)는 줄이 아니라 맨 아래 고정 묶음에',
    );
    r.check((await count(sel('shortcut-reset'))) === 1, '기본값으로');
    r.check((await count(sel('shortcut-save'))) === 0, '저장 단추 없음 (누르는 즉시)');
    r.check((await count(sel('shortcut-record-start'))) === 1, "맨 위 '⌨️ 단축키 설정' - 눌러서 정하기 (PC, 흐름은 inspect-shortcut-record)");
    r.check((await count(`${sel('settings-tab', 'notify')}${sel('shortcut-target', 'settings:notify')}`)) === 1, '창 안의 탭(환경설정 → 알림)도 고를 수 있다 - 탭 단추에 표시');
  });

  // ════════ 11장 문제 해결 ════════
  await topic('trouble-data', async () => {
    await win('settings', { tab: 'app' });
    r.check(await has(sel('mirror-reset')), "환경설정 '앱' 탭 - 🔄 이 기기 사본 다시 받기");
    r.check(Number(await q(sel('mirror-count')).getAttribute('data-mirror-count')) > 0, '이 기기에 담아 둔 수');
  });

  await topic('trouble-save', async () => {
    // 저장하지 않고 닫은 글은 다시 열면 '되살리기' (쓰던 글 보관)
    await go(`#/day/${DAY}`, 'day');
    await q(sel('journal-add')).click();
    await has(sel('note-panel', 'new'));
    await q(sel('note-text-input')).fill('설명서점검 쓰던 글');
    await page.waitForTimeout(2500);
    await q(sel('note-close')).click();
    await waitFor(async () => (await count(sel('note-panel'))) === 0, 3000);
    // P14-6 ■1b: 앱을 열 때 띠의 '보기' = 창 'drafts' - 남은 글 줄
    await page.evaluate(() => window.sp5.openWindow('drafts'));
    r.check(await waitFor(page.locator(sel('drafts-row')).filter({ hasText: '설명서점검 쓰던 글' }), 5000), "'📝 저장하지 않은 글' 창(앱을 열 때 띠의 보기)에 그 글");
    await page.evaluate(() => window.sp5.closeAllWindows());
    await q(sel('journal-add')).click();
    r.check(await has(sel('draft-offer'), 5000), "다시 열면 '📝 저장하지 않은 글이 있습니다 - 되살리기 / 버리기'");
    if (await has(sel('draft-discard'), 1000)) await q(sel('draft-discard')).click();
  });

  // ════════ 2장 👣 따라 하기 (P70 - 맨 끝에: 둘째 날이 3학년 2반을 만든다) ════════
  /** 설명서를 그 날로 (창 칸 탭이 다른 창 뒤로 숨었으면 앞으로) */
  const tourHelp = async (id) => {
    await win('help', { topic: id });
    return has(`${sel('help-detail', id)} ${sel('help-steps')}`, 6000);
  };
  /** 그 단계의 열어 보기를 누른다 (설명서는 옆 칸에 남는다 - 1400 PC) */
  const tourOpen = async (day, id) => {
    await tourHelp(day);
    await q(sel('help-open', id)).click();
  };

  await topic('tour-start', async () => {
    await win('help');
    r.check(await has(sel('help-tour-open')), "설명서 첫 화면 맨 위 '처음이면 - 따라 하기'");
    await q(sel('help-tour-open')).click();
    r.check(await has(sel('help-category-view', 'tour')), '누르면 따라 하기 날들');
    r.check((await count(sel('help-topic'))) === 8, '준비 + 일곱 날 = 여덟 항목');
    await win('help', { topic: 'tour-start' });
    // SPL5를 쉬는 동안(P102)은 연습장이 연습용 계정(크롬 프로필) - SPL5 연결 대신 그 글
    const practice = SPL5_DEFAULT ? await has(sel('help-link', 'lite')) : ((await q(sel('help-window')).textContent()) ?? '').includes('연습용 프로필');
    r.check(practice && (await has(sel('help-link', 'tour-day7'))), `연습장(${SPL5_DEFAULT ? 'SPL5' : '연습용 계정'})·연습 자료 지우기 연결`);
  });

  await topic('tour-day1', async () => {
    r.check(await tourHelp('tour-day1'), '단계 줄');
    r.check((await count(sel('help-step'))) >= 4 && (await count(sel('help-step-see'))) === (await count(sel('help-step'))), '단계마다 할 일 + 보이는 것');
    await tourOpen('tour-day1', 'teachingMode');
    r.check(await waitFor(async () => (await count(sel('teacher-preset'))) === 3, 6000), "열어 보기 → 시간표 창 '교사 유형' 탭");
    await tourOpen('tour-day1', 'timetable');
    r.check(await has(sel('timetable-window')), '열어 보기 → ⏰ 시간표 창');
  });

  await topic('tour-day2', async () => {
    r.check(await tourHelp('tour-day2'), '단계 줄');
    const [dl] = await Promise.all([page.waitForEvent('download'), q(sel('help-download', 'practice-roster')).click()]);
    const csv = readFileSync(await dl.path(), 'utf8').replace(/^\uFEFF/, '');
    const lines = csv.trim().split(/\r?\n/);
    r.check(
      lines[0] === '학년도,학년,반,번호,이름,성별,상태,특이사항,생일' && lines.length === 26 && lines[1] === `${YEAR},3,2,1,가상하늘,여,재학,,` && ['연습용_가상_명렬표_3학년_2반.csv', 'download'].includes(dl.suggestedFilename()),
      `받기 = 명렬표 CSV 모양, 3학년 2반 25명 (${dl.suggestedFilename()})`,
    );
    await tourOpen('tour-day2', 'roster');
    r.check(await has(sel('roster')), '열어 보기 → 🧑‍🤝‍🧑 명렬표');
    // 앞 묶음(roster-search 등)이 고른 탭이 남아 있을 수 있다 - 단계 글대로 관리 탭에서 ↑ CSV
    await q(sel('roster-tab', 'manage')).click();
    r.check(await waitFor(async () => (await count(sel('roster-csv-input'))) > 0), '관리 탭에 ↑ CSV (숨은 파일 칸)');
    dialogs.seen.length = 0;
    dialogs.answer = true;
    await q(sel('roster-csv-input')).setInputFiles({ name: 'practice.csv', mimeType: 'text/csv', buffer: Buffer.from(`\uFEFF${csv}`, 'utf8') });
    r.check(
      await waitFor(async () => (await count(sel('roster-row'))) === 25 && (await q(sel('roster-pick', 'num')).inputValue()) === '2', 8000),
      '↑ CSV로 올리면 3학년 2반으로 옮겨 25명',
    );
    r.check(dialogs.seen.some((m) => m.includes('3학년 2반 (25명) - 새 학급')), "묻는 창에 '3학년 2반 (25명) - 새 학급'");
    dialogs.answer = false;
    await q(sel('roster-save')).click();
    const saved = await waitFor(async () => (await getDoc(A.ref('classes', `${YEAR}-3-2`))).data()?.students?.length === 25, 8000);
    r.check(saved, `💾 저장 = classes/${YEAR}-3-2 문서에 25명 (끝에 되돌린다)`);
  });

  await topic('tour-day3', async () => {
    await tourOpen('tour-day3', 'labels');
    r.check(await has(sel('labels-window')), '열어 보기 → 🏷️ 라벨 관리');
    await tourOpen('tour-day3', 'newEvent');
    r.check(await has(sel('event-panel', 'new')), '열어 보기 → 새 일정 칸');
    await closeAll();
    await tourOpen('tour-day3', 'recurring');
    r.check(await has(sel('event-panel', 'new')), '열어 보기(반복) → 새 일정 칸');
    await closeAll();
    await tourOpen('tour-day3', 'scopeMonth');
    r.check(await has(sel('screen', 'month'), 8000), '열어 보기 → 월간 화면 (설명서는 옆에 남는다)');
    r.check(await has(sel('help-detail', 'tour-day3')), '설명서는 그대로 열려 있다 (넓은 화면)');
  });

  await topic('tour-day4', async () => {
    await go(`#/day/${DAY}`, 'day');
    await tourOpen('tour-day4', 'newNote');
    r.check((await has(sel('note-panel', 'new'))) && (await count(sel('checklist-toggle'))) > 0, '열어 보기 → 그날 새 메모 칸 (☑ 체크리스트)');
    await closeAll();
    await tourOpen('tour-day4', 'scopeMemo');
    r.check(await has(sel('screen', 'memo'), 8000), '열어 보기 → 메모 화면');
  });

  await topic('tour-day5', async () => {
    await tourOpen('tour-day5', 'progress');
    r.check((await has(sel('progress-window'))) && (await count(sel('progress-sample'))) === 1 && (await count(sel('progress-csv-open'))) === 1, '열어 보기 → 📘 진도 관리 (⬇️ 예시 CSV·📂 CSV 불러오기)');
    await closeAll();
    await tourOpen('tour-day5', 'scopeDay');
    r.check(await has(sel('screen', 'day'), 8000), '열어 보기 → 하루 화면');
  });

  await topic('tour-day6', async () => {
    await go(`#/day/${DAY}`, 'day');
    await tourOpen('tour-day6', 'attendance');
    r.check(await has(sel('attendance-panel')), '열어 보기 → 📋 출석부');
    await closeAll();
    await tourOpen('tour-day6', 'seating');
    r.check(await has(sel('seating-window')), '열어 보기 → 🪑 자리표');
    await closeAll();
    await tourOpen('tour-day6', 'drawStudent');
    r.check(await has(sel('seating-window')), '열어 보기 → 🎯 뽑기 (자리표)');
    await closeAll();
    await tourOpen('tour-day6', 'studentRecord');
    r.check(await has(sel('student-record')), '열어 보기 → 🧑‍🎓 학생 기록');
  });

  await topic('tour-day7', async () => {
    await tourOpen('tour-day7', 'backup');
    r.check(await has(sel('backup-window')), '열어 보기 → 💾 백업');
    await closeAll();
    await go(`#/day/${DAY}`, 'day');
    await tourOpen('tour-day7', 'multiSelect');
    r.check(await has(sel('multi-bar')), '열어 보기 → 여러 개 고르기 막대');
    await q(sel('multi-end')).click();
    await tourOpen('tour-day7', 'trash');
    r.check(await has(sel('trash-window')), '열어 보기 → 🗑️ 휴지통');
    await closeAll();
    await tourOpen('tour-day7', 'roster');
    r.check(await has(sel('roster')), '열어 보기 → 명렬표 (학급 삭제)');
  });

  // ── 모든 주제를 거쳤나 ──
  if (!MATCH) {
    r.section('설명서 주제를 모두 거쳤나');
    const missing = TOPICS.filter((t) => !visited.has(t));
    r.check(TOPICS.length >= 69 && missing.length === 0, `장 파일의 주제 ${TOPICS.length}개를 모두 점검했다`, `점검에 없는 주제: ${missing.join(', ')}`);
  }
  r.check(errors.length === 0, '화면 오류 없음', `화면 오류: ${errors.join(' | ')}`);
} catch (e) {
  // 예외가 '✔ 모두 통과'로 끝나지 않게 (P23-2 · P26-1)
  r.check(false, '점검이 도중에 멈췄다', String(e?.stack ?? e));
} finally {
  await undo.run();
  await browser.close();
  r.done();
  process.exit();
}
