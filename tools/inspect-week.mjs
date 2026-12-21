// tools/inspect-week.mjs - P5-1: 주간 화면·작년 이맘때를 실제 크롬에서 본다.
//   1) 요일 카드 일곱(월~일, 토 파랑·일 빨강 - 토·일은 수업 줄 없이 한 칸에 위·아래, 11-09), 본문이 넓으면 다음 주 줄, 주말 끄기 = 다섯, 오른쪽 칸이 열려 좁아지면 다음 주는 빠진다.
//   2) 일정 칩: 기간 '(k/n)', 라벨 칩 = 완료(문서 하나·그날만), 글 = 오른쪽 일정 칸, ✕ = 지운 표시 + 되돌리기, + = 그날 새 일정 칸,
//      🔗 n = 연결된 데이터, 카드 빈 곳 = 그날 하루 화면, Ctrl = 여러 개 고르기. 오늘 카드에는 이월로 따라오는 일정(↪).
//      P104: 끝낸 일정은 카드 아래로(차례 값은 그대로) · 일정 줄 = 한 줄 목록(긴 글 …), ▶ = 그 줄만 펴기(일정 칸은 열지 않는다, 이 기기에 남는다).
//      P106: 끝낸 것 앞 '▼ 완료 n' 줄 = 모든 요일 칸의 끝낸 일정 접기·펴기(하루 일정 칸과 같은 값 - 이 기기에, 서버 쓰기 없음).
//   3) 📝 n = 그날 기록 창(하루 화면으로 가지 않는다) - '+ 추가' = 같은 기록 칸.
//   4) 🕰️ 작년 이맘때: 작년 학년도 같은 주 이름, 작년 같은 요일 항목, 올해 있는 것은 '올해 있음', 고르기·모두 고르기 →
//      📥 올해로 가져오기 = 그날 새 항목(글·라벨·표만 - 첨부·링크는 빼고) → 되돌리기, 켜 둔 것은 이 기기에 남는다.
//
//   npm run emu · npm run dev:emu (켜 둔다) → node tools/inspect-week.mjs
// 에뮬레이터 teacher 계정의 개인 공간에 점검 항목(insp_wk…)을 심고 끝에 지운다. 날짜는 2026-10 둘째 주(오늘 칸은 이 기기의 오늘).
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc } from 'firebase/firestore';
import { emulator, hashOf, launch, newPage, open, report, restorer, sel, serverUntil, waitFor } from './lib/probe.mjs';

const r = report();
const em = emulator();
const uid = await em.signIn('teacher@example.com');
const sid = `u_${uid}`;
const undo = restorer();
const browser = await launch();

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const TODAY = ymd(new Date());
const YESTERDAY = ymd(new Date(Date.now() - 86400000));
const itemRef = (id) => doc(em.db, 'spaces', sid, 'items', id);
const labelRef = (id) => doc(em.db, 'spaces', sid, 'labels', id);
const read = async (id) => {
  const s = await getDoc(itemRef(id));
  return s.exists() ? s.data() : null;
};
const startedAt = Date.now();
const stamp = { deletedAt: null, updatedAt: serverTimestamp(), v: 1, createdAt: startedAt, authorId: uid };
const ITEMS = {
  insp_wk1: { kind: 'event', date: '2026-10-06', text: '점검주간 상담', labelIds: ['insp_wkl'], order: 'Zz1', linkIds: ['insp_wk3'] },
  insp_wk2: { kind: 'event', date: '2026-10-07', endDate: '2026-10-09', text: '점검주간 수학여행', labelIds: [], order: 'Zz2' },
  insp_wk3: { kind: 'note', date: '2026-10-07', text: '점검주간 상담 기록', labelIds: [], order: 'Zz1', linkIds: ['insp_wk1'] },
  insp_wk9: { kind: 'event', date: '2026-10-10', text: '점검주간 지울 일정', labelIds: [], order: 'Zz1' },
  // P104 - 차례 앞 일정을 끝내 두었다 → 카드 아래로 · 긴 글은 한 줄 목록에서 …
  insp_wkd1: { kind: 'event', date: '2026-10-05', text: '점검주간 끝낸 일정', labelIds: [], order: 'Zz1', done: true },
  insp_wkd2: { kind: 'event', date: '2026-10-05', text: '점검주간 아주 긴 일정 글 - 한 줄에 다 들지 않아 끝이 말줄임으로 줄어야 한다', labelIds: [], order: 'Zz2' },
  // 작년 같은 주 (2025학년도) - 10.7(수) ↔ 2025.10.8(수)
  insp_wly1: { kind: 'event', date: '2025-10-08', text: '점검주간 작년 운동회', labelIds: ['insp_wkl'], order: 'Zz1', done: true, time: '09:00', linkIds: ['x'], props: { calendar: false } },
  insp_wly2: { kind: 'note', date: '2025-10-08', text: '점검주간 작년 기록', labelIds: [], order: 'Zz2', tables: [{ id: 't1', rows: [{ cells: [{ v: '가' }, { v: '나' }] }], createdAt: 1 }], attachments: [{ name: 'a.pdf', url: 'https://d/a', type: 'application/pdf' }] },
  insp_wly3: { kind: 'event', date: '2025-10-07', text: '점검주간 상담', labelIds: [], order: 'Zz1' },
  insp_wly4: { kind: 'note', date: '2025-10-07', text: '', labelIds: [], order: 'Zz1', attachments: [{ name: 'p.png', url: 'https://d/p', type: 'image/png' }] },
  // 이월: 어제 끝내지 않은 일정(이 일정만 이월 켬) → 오늘 카드에 ↪
  insp_wkf: { kind: 'event', date: YESTERDAY, text: '점검주간 이월 일정', labelIds: [], order: 'Zz1', props: { forward: true } },
};
const madeHere = async () => {
  const snap = await getDocs(collection(em.db, 'spaces', sid, 'items'));
  return snap.docs.filter((d) => (d.data().createdAt ?? 0) >= startedAt && String(d.data().text).includes('점검주간') && !d.id.startsWith('insp_'));
};

try {
  await setDoc(labelRef('insp_wkl'), { kind: 'event', name: '점검주간라벨', color: 'blue', parentId: null, order: 'Zz1', ...stamp });
  undo.add(() => deleteDoc(labelRef('insp_wkl')));
  for (const [id, data] of Object.entries(ITEMS)) {
    await setDoc(itemRef(id), { ...data, ...stamp });
    undo.add(() => deleteDoc(itemRef(id)));
  }
  undo.add(async () => {
    for (const d of await madeHere()) await deleteDoc(d.ref);
  });

  const { page, errors, dialogs } = await newPage(browser);
  await open(page, '#/week/2026-10-08');
  await page.evaluate(() => {
    localStorage.removeItem('sp5-last-year');
    localStorage.removeItem('sp5-entry-open');
    localStorage.removeItem('sp5-event-done-fold');
  });
  await page.reload();
  await page.locator(sel('session', 'signed-in')).waitFor({ timeout: 20000 });
  const day = (d) => page.locator(`${sel('week-this')} ${sel('week-day', d)}`);
  const chip = (id) => page.locator(sel('week-event', id));

  r.section('요일 카드');
  r.check(await waitFor(day('2026-10-07'), 8000), '주간 화면');
  const days = await page.locator(`${sel('week-this')} ${sel('week-day')}`).evaluateAll((els) => els.map((e) => e.dataset.weekDay));
  r.check(days.join(',') === '2026-10-05,2026-10-06,2026-10-07,2026-10-08,2026-10-09,2026-10-10,2026-10-11', `월~일 일곱 (${days[0]}~${days[6]})`);
  const color = async (d) => day(d).locator(sel('week-day-label')).evaluate((e) => getComputedStyle(e).color);
  r.check((await color('2026-10-10')) !== (await color('2026-10-08')) && (await color('2026-10-11')) !== (await color('2026-10-10')), '토·일은 색이 다르다');
  r.check(await waitFor(page.locator(sel('week-next'))), '넓은 화면은 다음 주 줄');
  // 11-09 사용자 보고: PC 글자 90%에서 다음 주 줄은 뜨는데 요일이 월~목 / 금~일 두 줄로 꺾였다 (칸 경계 px → rem)
  // 11-09 사용자 요청: 토·일은 한눈에처럼 수업 줄 없이 한 칸에 위(토)·아래(일)로 - 칸 = 월~금 + 주말 여섯 (줄 수는 칸의 위 끝으로 센다)
  const rowsOf = (scope) => page.locator(`${sel(scope)} ${sel('week-grid')} > *`).evaluateAll((els) => new Set(els.map((e) => Math.round(e.getBoundingClientRect().top))).size);
  r.check((await rowsOf('week-this')) === 1 && (await rowsOf('week-next')) === 1, `다음 주 줄이 있으면 이번 주·다음 주 칸 여섯이 한 줄씩 (줄 ${await rowsOf('week-this')}·${await rowsOf('week-next')})`);
  const weekendBox = page.locator(`${sel('week-this')} ${sel('week-weekend')}`);
  const [satBox, sunBox, friBox] = await Promise.all(['2026-10-10', '2026-10-11', '2026-10-09'].map((d) => day(d).boundingBox()));
  r.check(
    (await weekendBox.locator(sel('week-day')).count()) === 2 && !!satBox && !!sunBox && Math.abs(satBox.x - sunBox.x) < 2 && sunBox.y > satBox.y + satBox.height - 2,
    '토·일 = 한 칸에 위(토)·아래(일)',
  );
  r.check(!!friBox && !!satBox && Math.abs(friBox.y - satBox.y) < 2 && Math.abs(friBox.y + friBox.height - (sunBox.y + sunBox.height)) < 3, '주말 칸 높이 = 평일 카드 높이 (위·아래 끝이 같다)');
  const friLessons = await day('2026-10-09').locator(sel('week-lessons')).count();
  r.check((await weekendBox.locator(sel('week-lessons')).count()) === 0, `토·일에는 수업 줄이 없다 (금요일 수업 줄 ${friLessons})`);
  // 심은 자료가 늦게 뜰 때가 있다 - 기다린다 (11-09 한 번 틀림)
  r.check(
    await waitFor(async () => (await chip('insp_wk2').count()) === 3 && ((await day('2026-10-08').locator(sel('week-event', 'insp_wk2')).textContent()) ?? '').includes('(2/3)')),
    '기간 일정은 날마다 (2/3)',
  );
  r.check((await day('2026-10-07').locator(sel('week-notes')).getAttribute('data-week-notes')) === '1', '📝 1 (그날 기록 수)');

  r.section('일정 칩');
  await day('2026-10-06').locator(sel('week-event-chip', 'insp_wk1')).click();
  const done1 = await serverUntil(() => read('insp_wk1'), (d) => d?.done === true);
  r.check(done1?.done === true, '라벨 칩 = 완료 (서버)');
  r.check(await waitFor(async () => (await chip('insp_wk1').getAttribute('data-week-event-done')) === '1'), '완료로 보인다');
  await day('2026-10-08').locator(sel('week-event', 'insp_wk2')).click();
  const evPanel = page.locator(sel('event-panel', 'edit'));
  r.check(await waitFor(evPanel), '글 누르기 = 오른쪽 일정 칸');
  r.check(await waitFor(async () => (await page.locator(sel('week-next')).count()) === 0), '오른쪽 칸이 열려 좁아지면 다음 주는 빠진다');
  await page.keyboard.press('Escape');
  r.check(await waitFor(page.locator(sel('week-next'))), '닫으면 다음 주가 돌아온다');
  await chip('insp_wk1').locator(sel('week-event-links')).click();
  r.check(await waitFor(page.locator(sel('link-viewer', 'insp_wk1'))), '🔗 1 = 연결된 데이터');
  await page.keyboard.press('Escape');
  await chip('insp_wk9').hover();
  await chip('insp_wk9').locator(sel('week-event-delete')).click();
  r.check(!!(await serverUntil(() => read('insp_wk9'), (d) => !!d?.deletedAt))?.deletedAt, '✕ = 지운 표시');
  await page.locator(sel('toast')).filter({ hasText: '삭제' }).locator('[data-toast-action="되돌리기"]').click();
  r.check(!(await serverUntil(() => read('insp_wk9'), (d) => !d?.deletedAt))?.deletedAt, '안내의 되돌리기 = 되살린다');
  await day('2026-10-09').locator(sel('week-add')).click();
  const newPanel = page.locator(sel('event-panel', 'new'));
  r.check(await waitFor(newPanel), '+ = 그날 새 일정 칸');
  r.check((await page.locator(sel('event-date')).inputValue()) === '2026-10-09', '날짜는 그 요일');
  await page.keyboard.press('Escape');
  await chip('insp_wk2').first().click({ modifiers: ['Control'] });
  r.check((await page.locator(sel('event-picked', '1')).count()) >= 1, 'Ctrl = 여러 개 고르기');
  await page.keyboard.press('Escape');

  r.section('끝낸 일정은 아래로 · 한 줄 목록 (P104)');
  const mon = day('2026-10-05');
  const monIds = () => mon.locator(sel('week-event')).evaluateAll((els) => els.map((e) => e.dataset.weekEvent).filter((id) => id.startsWith('insp_wkd')).join(','));
  r.check(await waitFor(async () => (await monIds()) === 'insp_wkd2,insp_wkd1', 8000), `끝낸 일정(차례 앞)은 카드 아래로 (${await monIds()})`);
  const long = chip('insp_wkd2');
  const rowH = async () => (await long.boundingBox())?.height ?? 0;
  const cut = () => long.locator(sel('week-event-text')).evaluate((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow === 'ellipsis');
  const h1 = await rowH();
  r.check((await long.getAttribute('data-week-event-open')) === '0' && (await cut()) && h1 < 34, `처음은 한 줄 - 긴 글은 끝이 … (줄 높이 ${Math.round(h1)})`);
  await long.locator(sel('week-event-expand')).click();
  r.check(await waitFor(async () => (await long.getAttribute('data-week-event-open')) === '1'), '▶ = 그 줄만 편다');
  const h2 = await rowH();
  r.check(h2 > h1 + 8 && !(await cut()), `편 줄은 글 전체 (높이 ${Math.round(h1)} → ${Math.round(h2)})`);
  r.check((await page.locator(sel('event-panel')).count()) === 0, '▶는 일정 칸을 열지 않는다');
  r.check((await chip('insp_wkd1').getAttribute('data-week-event-open')) === '0', '다른 줄은 그대로 한 줄');
  await chip('insp_wkd1').locator(sel('week-event-chip', 'insp_wkd1')).click();
  r.check((await serverUntil(() => read('insp_wkd1'), (d) => d?.done === false))?.done === false, '라벨 칩 = 완료 풀기 (서버)');
  r.check(await waitFor(async () => (await monIds()) === 'insp_wkd1,insp_wkd2'), `완료를 풀면 원래 자리로 (${await monIds()})`);
  await chip('insp_wkd1').locator(sel('week-event-chip', 'insp_wkd1')).click();
  r.check((await serverUntil(() => read('insp_wkd1'), (d) => d?.done === true))?.done === true, '다시 끝냄 (서버)');
  r.check(await waitFor(async () => (await monIds()) === 'insp_wkd2,insp_wkd1'), '끝내면 다시 아래로');
  r.check((await read('insp_wkd1'))?.order === 'Zz1' && (await read('insp_wkd2'))?.order === 'Zz2', '서버 차례 값은 그대로 (보이는 자리만)');
  dialogs.answer = true;
  await page.reload();
  dialogs.answer = false;
  await page.locator(sel('session', 'signed-in')).waitFor({ timeout: 20000 });
  r.check(await waitFor(async () => (await chip('insp_wkd2').getAttribute('data-week-event-open')) === '1', 8000), '편 줄은 이 기기에 남는다 (새로고침 뒤에도)');
  await chip('insp_wkd2').locator(sel('week-event-expand')).click();
  r.check(await waitFor(async () => (await chip('insp_wkd2').getAttribute('data-week-event-open')) === '0'), '▼ = 다시 한 줄로');

  r.section('완료 줄 접기 (P106)');
  const monFold = mon.locator(sel('week-done-fold', '2026-10-05'));
  const order = () => mon.locator('[data-week-event], [data-week-done-fold]').evaluateAll((els) => els.map((e) => e.dataset.weekEvent ?? 'fold').filter((id) => id === 'fold' || id.startsWith('insp_wkd')).join(','));
  r.check((await monFold.getAttribute('data-week-done-folded')) === '0' && (await order()) === 'insp_wkd2,fold,insp_wkd1', `끝낸 것 앞에 완료 줄 (${await order()})`);
  const tue = day('2026-10-06');
  r.check((await tue.locator(sel('week-event', 'insp_wk1')).count()) === 1 && (await tue.locator(sel('week-done-fold')).count()) === 1, '다른 요일(끝낸 상담)도 완료 줄');
  const writesBefore = (await read('insp_wkd1'))?.updatedAt?.toMillis?.();
  await monFold.click();
  r.check(await waitFor(async () => (await chip('insp_wkd1').count()) === 0), '완료 줄 누르기 = 끝낸 일정 접기');
  r.check((await chip('insp_wkd2').count()) === 1 && (await tue.locator(sel('week-event', 'insp_wk1')).count()) === 0, '끝내지 않은 것은 그대로 · 다른 요일 끝낸 것도 함께 접힘');
  r.check(!hashOf(page).startsWith('#/day'), '줄 누르기는 그날 하루 화면으로 가지 않는다');
  r.check((await mon.locator(sel('week-done-fold')).getAttribute('data-week-done-folded')) === '1' && (await mon.locator(sel('week-done-fold')).getAttribute('data-week-done-count')) === '1', '접힌 줄 = 완료 1');
  await page.reload();
  await page.locator(sel('session', 'signed-in')).waitFor({ timeout: 20000 });
  r.check(await waitFor(async () => (await chip('insp_wkd2').count()) === 1, 8000), '새로고침');
  r.check((await chip('insp_wkd1').count()) === 0, '접은 것은 이 기기에 남는다');
  await page.goto(page.url().replace(/#.*$/, '#/day/2026-10-05'));
  r.check(await waitFor(page.locator(sel('event-done-fold', 'closed')), 8000), '하루 화면 일정 칸도 접혀 있다 (같은 값)');
  await page.goBack();
  await waitFor(day('2026-10-05'), 8000);
  await waitFor(mon.locator(sel('week-done-fold')), 8000);
  await mon.locator(sel('week-done-fold')).click();
  r.check(await waitFor(async () => (await chip('insp_wkd1').count()) === 1), '다시 누르면 편다');
  r.check((await read('insp_wkd1'))?.updatedAt?.toMillis?.() === writesBefore, '접기·펴기는 서버에 쓰지 않는다');

  r.section('📝 그날 기록');
  await day('2026-10-07').locator(sel('week-notes')).click();
  const notesWin = page.locator(sel('day-notes', '2026-10-07'));
  r.check(await waitFor(notesWin), '📝 = 그날 기록 창');
  r.check(hashOf(page).startsWith('#/week'), '하루 화면으로 가지 않는다');
  r.check((await notesWin.locator(sel('entry-card', 'insp_wk3')).count()) === 1, '그날 기록 카드');
  await page.locator(sel('day-notes-add')).click();
  r.check(await waitFor(page.locator(sel('note-panel', 'new'))), '+ 추가 = 같은 기록 칸');
  await page.keyboard.press('Escape');

  r.section('주말 끄기·카드 = 하루 화면');
  await page.keyboard.press('Shift+ArrowUp'); // 주말 단추는 없다 - 단축키 toggleWeekend (P82)
  r.check(await waitFor(async () => (await page.locator(`${sel('week-this')} ${sel('week-day')}`).count()) === 5), '주말을 끄면 다섯');
  await page.keyboard.press('Shift+ArrowUp');
  await page.waitForTimeout(2500); // 계정 설정은 1초 뒤 올라간다
  // 머리줄 빈 곳 (가운데는 수업 줄이 받는다 - P6-1)
  await day('2026-10-05').click({ position: { x: 90, y: 20 } });
  r.check(await waitFor(async () => hashOf(page) === '#/day/2026-10-05'), `카드 빈 곳 = 그날 하루 화면 (${hashOf(page)})`);

  r.section('키보드 (P22-7)');
  await page.goBack();
  await waitFor(day('2026-10-08'), 8000);
  await waitFor(chip('insp_wk2').first(), 8000);
  r.check((await day('2026-10-08').getAttribute('tabindex')) === '0' && (await chip('insp_wk1').getAttribute('role')) === 'button', '요일 카드·일정 줄은 Tab으로 온다 (button)');
  await day('2026-10-08').locator(sel('week-event', 'insp_wk2')).focus();
  await page.keyboard.press('Enter');
  r.check(await waitFor(page.locator(sel('event-panel', 'edit'))), '일정 줄에서 Enter = 오른쪽 일정 칸');
  await page.keyboard.press('Escape');
  await waitFor(async () => (await page.locator(sel('event-panel')).count()) === 0);
  const lessonRow = page.locator(`${sel('week-this')} ${sel('week-lesson')}`).first();
  if (await lessonRow.count()) {
    await lessonRow.focus();
    await page.keyboard.press(' ');
    r.check(await waitFor(page.locator(sel('lesson-panel'))), '교시 줄에서 Space = 그 교시 수업 칸');
    await page.keyboard.press('Escape');
  }
  await day('2026-10-07').focus();
  await page.keyboard.press('Enter');
  r.check(await waitFor(async () => hashOf(page) === '#/day/2026-10-07'), `요일 카드에서 Enter = 그날 하루 화면 (${hashOf(page)})`);

  r.section('오늘 카드 - 이월');
  await page.goto(page.url().replace(/#.*$/, `#/week/${TODAY}`));
  const todayCard = page.locator(`${sel('week-this')} ${sel('week-day', TODAY)}`);
  r.check(await waitFor(todayCard, 8000), `오늘 카드 (${TODAY})`);
  r.check((await todayCard.getAttribute('data-today')) === 'true', '오늘 표시');
  r.check(await waitFor(todayCard.locator(`${sel('week-event', 'insp_wkf')}[data-week-carried="1"]`)), '어제 일정이 오늘 카드에 ↪ (이월)');

  r.section('🕰️ 작년 이맘때');
  await page.goto(page.url().replace(/#.*$/, '#/week/2026-10-08'));
  await waitFor(day('2026-10-07'), 8000);
  await page.locator(sel('last-year-toggle')).click();
  const label = page.locator(sel('last-year-label'));
  r.check(await waitFor(label), '작년 같은 주 이름');
  r.check((await label.textContent()).includes('2025학년도') && (await label.textContent()).includes('2025.10.6'), `학년도 몇째 주 (${(await label.textContent()).trim()})`);
  const ly = (d) => day(d).locator(sel('last-year'));
  r.check((await ly('2026-10-07').getAttribute('data-last-year')) === '2025-10-08', '수 10.7 ↔ 작년 수 10.8');
  r.check((await ly('2026-10-06').locator('[data-already]').count()) === 1, "올해 같은 글은 '올해 있음' (고를 수 없다)");
  r.check((await ly('2026-10-06').locator('[data-last-year-item="note"] input').count()) === 0, '첨부만 있는 기록은 고를 수 없다');
  await ly('2026-10-07').locator('[data-last-year-id="insp_wly1"] input').check();
  r.check((await page.locator(sel('last-year-picks')).getAttribute('data-last-year-picks')) === '1', '1개 고름');
  await page.locator(sel('last-year-unpick')).click();
  await page.locator(sel('last-year-pick-all')).click();
  r.check((await page.locator(sel('last-year-picks')).getAttribute('data-last-year-picks')) === '2', '모두 고르기 = 고를 수 있는 것 둘');
  await page.locator(sel('last-year-import')).click();
  const made = await serverUntil(madeHere, (l) => l.length === 2);
  const ev = made.map((d) => d.data()).find((d) => d.kind === 'event');
  const nt = made.map((d) => d.data()).find((d) => d.kind === 'note');
  r.check(made.length === 2, `서버: 새 항목 둘 (${made.length})`);
  r.check(ev?.date === '2026-10-07' && ev.labelIds?.[0] === 'insp_wkl' && !ev.done && !ev.time && !ev.linkIds && ev.props?.calendar === false, '일정 = 글·라벨·속성만 (완료·알림·링크 빼고)');
  r.check(nt?.date === '2026-10-07' && nt.tables?.length === 1 && !nt.attachments, '기록 = 글·표만 (첨부 빼고)');
  r.check(await waitFor(async () => (await ly('2026-10-07').locator('[data-already]').count()) === 2), "가져온 뒤에는 '올해 있음'");
  await page.locator(sel('toast')).filter({ hasText: '올해로 가져왔습니다' }).locator('[data-toast-action="되돌리기"]').click();
  r.check(await waitFor(async () => (await madeHere()).every((d) => d.data().deletedAt), 8000), '안내의 되돌리기 = 가져온 것만 지운 표시');
  // 서버가 받기 전 저장이 남아 있으면 앱이 떠나기 전에 묻는다(beforeunload) - 점검의 기본 '아니오'면 새로고침이 멈춘다(P22-7에 한 번 30초 멈춤)
  dialogs.answer = true;
  await page.reload();
  dialogs.answer = false;
  await page.locator(sel('session', 'signed-in')).waitFor({ timeout: 20000 });
  r.check(await waitFor(page.locator(sel('last-year-label')), 8000), '켜 둔 것은 이 기기에 남는다 (새로고침 뒤에도)');
  await page.locator(sel('last-year-toggle')).click();
  r.check(await waitFor(async () => (await page.locator(sel('last-year')).count()) === 0), '끄면 작년 칸이 사라진다');

  r.check(errors.length === 0, `화면 오류 없음 ${errors.join(' | ')}`);
} catch (e) {
  r.bad(`점검이 멈췄다: ${e?.stack ?? e}`);
} finally {
  await browser.close();
  await undo.run();
  r.done();
  process.exit();
}
