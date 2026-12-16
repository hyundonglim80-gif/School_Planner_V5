// tools/inspect-lesson-info.mjs - P92: 'N교시 수정' 칸 아래 수업 정보 (12-16 사용자 '과목만 나와 허전하다' → 결정 카드 '여섯 모두').
//   교과 전담(teacher3 ?as=3) 2026-11-04(수) 2교시 '5-2 과학'을 열어 본다:
//   ⑤ 창 머리 교시 시각 · ① ⏪ 지난 시간(11/2 1교시 - 진도 차시·이은 메모 첫 줄) · ⏩ 다음 시간(11/9 1교시) · ⑥ 반별 진도(5-1 1/4 · 5-2 2/4 - 5-1은 첫 교시를 밀었다)
//   ④ 이날 출결(출석부 결석 + 이 교시 교과 지각) · ③ 이 학급 조사표(최근 것부터, 이 교시 것은 뺀다 - 체크 'O 1 · X 1', 평가 '적음 1/3') · ② 이은 메모(이 수업 + 진도 차시)
//   누르기: 지난 시간 = 그날 하루 화면 · 조사표 줄 = 그 조사표 창 · 메모 제목 = 메모 보기 칸.
//
//   npm run emu · npm run dev:emu (켜 둔다) → npm run seed → node tools/inspect-lesson-info.mjs   (SHOT=그림.png 면 칸 그림)
// teacher3의 시간표·수업 칸·진도·학급·조사표·출결을 비우고 심었다가 끝에 그대로 되돌린다. 계정 설정 common도 통째로 되돌린다.
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc } from 'firebase/firestore';
import { emulator, glyphTextOf, launch, newPage, open, pinToday, report, restorer, sel, waitFor } from './lib/probe.mjs';

// 심는 것이 모두 2026학년도 - 오늘을 그 학년도에 묶는다 (PROBES 'pinToday')
pinToday('2026-11-20');

const r = report();
const undo = restorer();
const em = emulator('inspect3');
const uid = await em.signIn('teacher3@example.com');
const browser = await launch();
const ref = (coll, id) => doc(em.db, 'spaces', `u_${uid}`, coll, id);
const coll = (c) => collection(em.db, 'spaces', `u_${uid}`, c);
const tracked = { deletedAt: null, updatedAt: serverTimestamp(), v: 1, createdAt: Date.now(), authorId: uid };

/** 컬렉션을 비우고 끝에 그대로 되돌린다 */
async function clearAndKeep(c) {
  const before = (await getDocs(coll(c))).docs.map((d) => [d.id, d.data()]);
  for (const [id] of before) await deleteDoc(ref(c, id));
  undo.add(async () => {
    for (const d of (await getDocs(coll(c))).docs) await deleteDoc(d.ref);
    for (const [id, data] of before) await setDoc(ref(c, id), data);
  });
}

const DAY = '2026-11-04';
const C52 = '2026-5-2';
const C51 = '2026-5-1';
const st = (sid, num, name) => ({ sid, num, name, gender: '', status: 'active' });

try {
  for (const c of ['timetables', 'lessonDays', 'progress', 'classes', 'evaluations', 'attendance', 'subjectAttendance']) await clearAndKeep(c);
  const common = await getDoc(ref('settings', 'common'));
  undo.add(async () => (common.exists() ? setDoc(ref('settings', 'common'), common.data()) : deleteDoc(ref('settings', 'common'))));
  // 교시 시각 (창 머리 ⑤)
  const periods = [
    { n: 1, name: '1교시', start: '09:00', end: '09:40' },
    { n: 2, name: '2교시', start: '09:50', end: '10:30' },
    { n: 3, name: '3교시', start: '10:40', end: '11:20' },
  ];
  await setDoc(ref('settings', 'common'), { periods, updatedAt: serverTimestamp(), v: 1 }, { merge: true });

  // 월 1교시 5-2 · 2교시 5-1 / 수 1교시 5-1 · 2교시 5-2
  await setDoc(ref('timetables', 'insp_li_tt'), { name: '점검 전담', from: '2026-03-01', to: '2027-02-28', grid: { '1': { '1': '5-2 과학', '2': '5-1 과학' }, '3': { '1': '5-1 과학', '2': '5-2 과학' } }, ...tracked });
  // 과정 진도 (5-1·5-2) - 5-1은 11/2 첫 교시를 밀었다 → 11/4에 5-1은 1차시, 5-2는 2차시
  const row = (content, page, supplies, linkIds) => ({ unit: '1단원', no: '', content, page, supplies, ...(linkIds ? { linkIds } : {}) });
  await setDoc(ref('progress', 'insp_li_pg'), {
    key: '5-1 과학',
    subject: '과학',
    classes: ['5-1', '5-2'],
    startDate: '2026-11-02',
    lessons: [row('물의 상태', '10~11', '비커'), row('증발 실험', '12', '알코올램프', ['insp_li_m2']), row('끓음', '14', ''), row('응결', '16', '')],
    bumps: ['2026-11-02#2'],
    noCount: true,
    ...tracked,
  });
  for (const [id, num] of [[C52, 2], [C51, 1]]) {
    await setDoc(ref('classes', id), { year: 2026, grade: 5, num, students: [st('s1', 1, '김가람'), st('s2', 2, '이나래'), st('s3', 3, '박다솜')], ...tracked });
  }
  // 메모: 지난 시간(11/2 1교시)에 이은 것 · 이 수업에 이은 것 · 진도 차시(증발 실험)에 이은 것
  const note = (id, date, text, linkIds = []) => setDoc(ref('items', id), { kind: 'note', date, text, labelIds: [], linkIds, order: `Zz${id}`, ...tracked });
  await note('insp_li_m0', '2026-11-02', '실험 못 끝냄\n다음 시간에 이어서', ['lesson:2026-11-02:1']);
  await note('insp_li_m1', DAY, '실험 준비물\n비커 4개, 알코올\n☐ 보안경 챙기기', [`lesson:${DAY}:2`]);
  await note('insp_li_m2', DAY, '증발 실험 안전 수칙\n불 가까이 가지 않기');
  for (const id of ['insp_li_m0', 'insp_li_m1', 'insp_li_m2']) undo.add(() => deleteDoc(ref('items', id)));
  await setDoc(ref('lessonDays', '2026-11-02'), { periods: { '1': { linkIds: ['insp_li_m0'] } }, updatedAt: serverTimestamp(), v: 1 });
  await setDoc(ref('lessonDays', DAY), { periods: { '2': { linkIds: ['insp_li_m1'] } }, updatedAt: serverTimestamp(), v: 1 });
  // 조사표: 이 학급 둘 + 이 교시에 쓴 것 하나(목록에서 빠진다) + 다른 학급 하나
  const ev = (id, data) =>
    setDoc(ref('evaluations', id), {
      indiv: true,
      group: false,
      steps: ['잘함', '보통'],
      students: [st('s1', 1, '김가람'), st('s2', 2, '이나래'), st('s3', 3, '박다솜')].map(({ sid, num, name }) => ({ sid, num, name })),
      values: {},
      subject: '과학',
      ...data,
      ...tracked,
    });
  await ev('insp_li_e1', { date: '2026-11-02', period: 1, classId: C52, title: '숙제 확인', type: 'check', values: { s1: { checked: true }, s2: { checked: false } } });
  await ev('insp_li_e2', { date: '2026-10-28', period: 2, classId: C52, title: '관찰 평가', type: 'eval', values: { s1: { indiv: '잘함' } } });
  await ev('insp_li_e3', { date: DAY, period: 2, classId: C52, title: '오늘 쪽지 시험', type: 'eval' });
  await ev('insp_li_e4', { date: '2026-11-02', period: 2, classId: C51, title: '다른 반 평가', type: 'eval' });
  // 출결: 출석부 결석 · 이 교시 교과 지각
  await setDoc(ref('attendance', `${C52}_${DAY}`), { classId: C52, date: DAY, records: { s3: { kind: 'absent', reason: 'sick', note: '감기' } }, updatedAt: serverTimestamp(), v: 1 });
  await setDoc(ref('subjectAttendance', `${C52}_${DAY}`), { classId: C52, date: DAY, periods: { '2': { s2: { kind: 'late', reason: 'other' } } }, updatedAt: serverTimestamp(), v: 1 });

  // ── 열기 ──
  r.section('N교시 수정 칸 아래 수업 정보');
  // 그림을 남길 때는 사람이 볼 그림이라 2배
  const { page, errors } = await newPage(browser, process.env.SHOT ? { deviceScaleFactor: 2 } : {});
  await open(page, `#/day/${DAY}`, { as: 3 });
  const card = page.locator(sel('lesson-card', 2));
  r.check(await waitFor(card, 10000), '2교시 카드');
  await card.click();
  const panel = page.locator(sel('lesson-panel', `lesson:${DAY}:2`));
  r.check(await waitFor(panel, 8000), '교시를 누르면 수정 칸');
  const info = panel.locator(sel('lesson-info'));
  r.check(await waitFor(info, 8000), '칸 아래 수업 정보');

  // ⑤ 교시 시각
  r.check((await panel.locator(sel('lesson-panel-time', '09:50~10:30')).count()) === 1, '창 머리에 교시 시각 09:50~10:30');

  // ① 지난·다음 시간
  const prev = info.locator(sel('lesson-info-around', 'prev'));
  const next = info.locator(sel('lesson-info-around', 'next'));
  r.check(await waitFor(prev, 5000), '⏪ 지난 시간 줄');
  r.check((await prev.getAttribute('data-around-date')) === '2026-11-02', '지난 시간 = 11/2 (같은 반·과목의 바로 앞 수업)');
  const prevText = await glyphTextOf(prev);
  r.check(prevText.includes('1/4차시') && prevText.includes('물의 상태') && prevText.includes('10~11쪽') && prevText.includes('비커'), `지난 시간 진도 차시·쪽·준비물 (${prevText.trim()})`);
  r.check(prevText.includes('실험 못 끝냄') && !prevText.includes('다음 시간에 이어서'), '지난 시간에 이은 메모는 첫 줄만');
  r.check((await next.getAttribute('data-around-date')) === '2026-11-09', '⏩ 다음 시간 = 11/9');
  r.check((await glyphTextOf(next)).includes('3/4차시') && (await glyphTextOf(next)).includes('끓음'), '다음 시간 진도 차시');

  // ⑥ 반별 진도
  const standings = info.locator(sel('lesson-info-section', 'standings'));
  r.check(await waitFor(standings, 3000), '📘 반별 진도');
  r.check(
    (await standings.locator(sel('standing', '5-1')).getAttribute('data-standing-done')) === '1' && (await standings.locator(sel('standing', '5-2')).getAttribute('data-standing-done')) === '2',
    '5-1 1차시(첫 교시를 밀었다) · 5-2 2차시',
  );

  // ④ 이날 출결
  const att = info.locator(sel('lesson-info-section', 'attendance'));
  r.check(await waitFor(att, 3000), '🙋 이날 출결');
  const attText = await att.textContent();
  r.check((await att.getAttribute('data-att-count')) === '2' && attText.includes('결석') && attText.includes('박다솜') && attText.includes('이 교시 지각') && attText.includes('이나래'), `출석부 결석 + 이 교시 교과 지각 (${attText})`);
  r.check(!attText.includes('감기'), '사유는 글로 적지 않는다 (마우스를 올리면)');

  // ③ 이 학급 조사표
  const evals = info.locator(sel('lesson-info-section', 'evals'));
  r.check(await waitFor(evals, 3000), '📊 이 학급 조사표');
  const rows = await evals.locator(sel('lesson-info-eval')).evaluateAll((els) => els.map((e) => e.getAttribute('data-lesson-info-eval')));
  r.check(rows.join() === 'insp_li_e1,insp_li_e2', `최근 것부터, 이 교시·다른 반 것은 뺀다 (${rows.join()})`);
  r.check((await evals.locator(`${sel('lesson-info-eval', 'insp_li_e1')} [data-eval-brief]`).textContent()) === 'O 1 · X 1', "체크 = 'O 1 · X 1'");
  r.check((await evals.locator(`${sel('lesson-info-eval', 'insp_li_e2')} [data-eval-brief]`).textContent()) === '적음 1/3', "평가 = '적음 1/3'");
  r.check((await evals.locator(sel('lesson-panel-tool', 'pastEvals')).getAttribute('data-past-eval-count')) === '2', '모두 보기 (2)');

  // ② 이은 메모
  const memos = info.locator(sel('lesson-info-section', 'memos'));
  r.check(await waitFor(memos, 3000), '📝 이은 메모');
  r.check((await memos.getAttribute('data-memo-count')) === '2', '이 수업에 이은 것 + 진도 차시에 이은 것');
  const m1 = memos.locator(sel('lesson-info-memo', 'insp_li_m1'));
  r.check((await m1.locator(sel('lesson-info-memo-open')).textContent()).includes('실험 준비물') && (await m1.locator(sel('lesson-info-memo-body')).textContent()).includes('비커 4개'), '제목(첫 줄)과 본문');
  r.check((await memos.locator(sel('lesson-info-memo', 'insp_li_m2')).textContent()).includes('차시'), "진도 차시 메모에 '차시' 표시");

  if (process.env.SHOT) {
    await panel.screenshot({ path: process.env.SHOT });
    await info.screenshot({ path: process.env.SHOT.replace(/\.png$/, '-info.png') });
    console.log(`  그림: ${process.env.SHOT}`);
  }
  // 칸이 칸 밖으로 넘치지 않는다
  const over = await info.evaluate((el) => el.scrollWidth - el.clientWidth);
  r.check(over <= 1, `가로로 넘치지 않는다 (${over}px)`);

  // ── 누르기 ──
  r.section('누르기');
  await m1.locator(sel('lesson-info-memo-open')).click();
  r.check(await waitFor(page.locator('[data-note-view-title]'), 5000), '메모 제목 = 메모 보기 칸');
  await page.locator(sel('window-tab', `lesson:${DAY}:2`)).click().catch(() => {});
  await page.evaluate(() => window.sp5.closeAllWindows());
  await card.click();
  r.check(await waitFor(info, 8000), '다시 연 수정 칸');
  await info.locator(sel('lesson-info-eval', 'insp_li_e1')).click();
  r.check(await waitFor(page.locator('[data-eval-window]'), 5000), '조사표 줄 = 그 조사표 창');
  await page.evaluate(() => window.sp5.closeAllWindows());
  await card.click();
  r.check(await waitFor(info, 8000), '또 연 수정 칸');
  await info.locator(sel('lesson-info-around', 'prev')).click();
  r.check(await waitFor(() => page.url().includes('2026-11-02'), 5000), '지난 시간 = 그날 하루 화면으로');

  r.check(errors.length === 0, '화면 오류 없음', errors.join(' | '));
} catch (e) {
  r.bad(`점검이 멈췄습니다: ${e.stack ?? e}`);
} finally {
  await undo.run();
  await browser.close();
  r.done();
  process.exit();
}
