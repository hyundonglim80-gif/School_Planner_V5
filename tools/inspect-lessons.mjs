// tools/inspect-lessons.mjs - P6-1: 시간표(기간별)·수업 칸 계산·하루/주간 수업 칸을 실제 크롬에서 본다.
//   1) 시간표 창: ⚙️ → 탭 넷, 칸 고치기 → 💾 저장 = 문서 하나(grid) → 하루 칸이 '적용' 없이 따라온다, 화살표·Tab 칸 옮기기, 엑셀 붙여넣기,
//      ESC는 저장 안 한 것을 묻는다, + 새 시간표(10/14부터) = 늦게 시작한 것이 이긴다, 교시 이름·시각(빠르게 채우기), 학기·방학, 지우기 = 휴지통.
//   2) 수업 없는 날: 방학·공휴일(한글날)·수업X 일정 - 그날 적은 과목은 남는다.
//   3) 하루 수업 칸: 누르면 그 자리에서 고치기(Ctrl+S·바깥 누르기 = 저장, ESC = 그만두기) → lessonDays 그 칸만, 시간표와 같은 과목은 칸을 뺀다,
//      ▲▼ 맞바꾸기와 되돌리기, 옛 비고 → 그 수업에 이은 메모(P91-2), 주간 수업 줄 → 'N교시 수정' 칸, 링크(수업 ↔ 일정 양쪽)·📑 보기·끊기, 검색 수업 갈래, '교사 유형을 골라 주세요' 띠,
//      지금 몇 교시(시각을 고정한 새 창).
//   4) 전담(teacher3 ?as=3): 반을 크게·반 색, 학년-반 + 과목 두 칸('502' → '5-2'), 가르치는 반 더하기 → ▼ 목록, 지난 시간 줄.
//
//   npm run emu · npm run dev:emu (켜 둔다) → npm run seed → node tools/inspect-lessons.mjs
// 에뮬레이터 teacher·teacher3 계정의 시간표·수업 칸·점검 일정(insp_le…)을 심고 끝에 지운다. 계정 설정 common은 통째로 되돌린다.
import { collection, deleteDoc, deleteField, doc, getDoc, getDocs, serverTimestamp, setDoc } from 'firebase/firestore';
import { emulator, hashOf, launch, newPage, open, pinToday, report, restorer, sel, serverUntil, waitFor } from './lib/probe.mjs';

// 심는 시간표·방학·보는 날이 모두 2026학년도 - 시간표 창 학기 탭·적용된 시간표 줄은 '오늘의 학년도'를 본다 →
// 오늘을 그 학년도의 하루에 묶는다(P52-1 - 묶지 않으면 2027-03-01부터 열일곱 줄이 틀렸다 = CI 실패·배포 멈춤)
pinToday('2026-11-20');

const r = report();
const undo = restorer();
const em = emulator();
const uid = await em.signIn('teacher@example.com');
const em3 = emulator('inspect3');
const uid3 = await em3.signIn('teacher3@example.com');
const browser = await launch();

const startedAt = Date.now();
const space = (db, u) => ({
  ref: (coll, id) => doc(db, 'spaces', `u_${u}`, coll, id),
  coll: (coll) => collection(db, 'spaces', `u_${u}`, coll),
});
const A = space(em.db, uid);
const B = space(em3.db, uid3);
const read = async (ref) => {
  const s = await getDoc(ref);
  return s.exists() ? s.data() : null;
};
const tracked = { deletedAt: null, updatedAt: serverTimestamp(), v: 1, createdAt: startedAt };

/** 컬렉션을 비우고 끝에 그대로 되돌린다 (지난 점검이 남긴 것과 섞이지 않게) */
async function clearAndKeep(S, coll) {
  const before = (await getDocs(S.coll(coll))).docs.map((d) => [d.id, d.data()]);
  for (const [id] of before) await deleteDoc(S.ref(coll, id));
  undo.add(async () => {
    for (const d of (await getDocs(S.coll(coll))).docs) await deleteDoc(d.ref);
    for (const [id, data] of before) await setDoc(S.ref(coll, id), data);
  });
}
/** 계정 설정 common을 통째로 되돌린다 */
async function keepCommon(S) {
  const before = await read(S.ref('settings', 'common'));
  undo.add(async () => {
    if (before) await setDoc(S.ref('settings', 'common'), before);
    else await deleteDoc(S.ref('settings', 'common'));
  });
  return before;
}

try {
  // ── 심기 ──
  for (const S of [A, B]) {
    await clearAndKeep(S, 'timetables');
    await clearAndKeep(S, 'lessonDays');
  }
  const commonA = await keepCommon(A);
  await keepCommon(B);
  // 담임: 월 1·2교시 국어·수학, 화 1교시 영어 (2026 학년도 내내)
  await setDoc(A.ref('timetables', 'insp_tt1'), { name: '점검 1학기', from: '2026-03-01', to: '2027-02-28', grid: { '1': { '1': '국어', '2': '수학', '3': '사회' }, '2': { '1': '영어' } }, authorId: uid, ...tracked });
  // 점검 일정: 링크 상대 + 수업X(10/13 화)
  await setDoc(A.ref('items', 'insp_le1'), { kind: 'event', date: '2026-10-12', text: '점검수업 링크 일정', labelIds: [], order: 'Zz1', authorId: uid, ...tracked });
  undo.add(() => deleteDoc(A.ref('items', 'insp_le1')));
  await setDoc(A.ref('items', 'insp_le2'), { kind: 'event', date: '2026-10-13', text: '점검수업 운동회', labelIds: [], props: { skip: true }, order: 'Zz2', authorId: uid, ...tracked });
  undo.add(() => deleteDoc(A.ref('items', 'insp_le2')));
  // 전담: 월 1교시 5-2 과학, 2교시 창체 / 수 1교시 5-2 과학
  await setDoc(B.ref('timetables', 'insp_tt3'), { name: '점검 전담', from: '2026-03-01', to: '2027-02-28', grid: { '1': { '1': '5-2 과학', '2': '창체' }, '3': { '1': '5-2 과학' } }, authorId: uid3, ...tracked });

  const { page, errors, dialogs } = await newPage(browser);
  const lessonCard = (n) => page.locator(sel('lesson-card', n));
  // 시간표가 없는 날은 교시 카드 대신 한 줄 안내 (P93-7) - 그때는 빈 과목
  const subjectOf = async (n) => ((await page.locator('[data-lessons-no-timetable]').count()) ? '' : ((await lessonCard(n).locator('[data-lesson-subject]').first().getAttribute('data-lesson-subject')) ?? ''));
  const dayDoc = (date) => read(A.ref('lessonDays', date));
  const toastUndo = (text) => page.locator(sel('toast')).filter({ hasText: text }).locator('[data-toast-action="되돌리기"]');
  const win = sel('timetable-window');
  /** 시간표 창 = ⋮ ⏰ 시간표 (P103 - 수업 칸 머리 ⚙️를 걷었다) */
  const openTimetable = async () => {
    await page.locator(sel('more-menu')).click();
    await page.locator(sel('menu-item', 'timetable')).click();
  };
  const cellIn = (rc) => page.locator(`${win} input[data-cell="${rc}"]`);
  const go = async (hash) => {
    await page.goto(page.url().replace(/#.*$/, hash));
    await page.waitForFunction((h) => location.hash === h, hash);
  };

  r.section('하루 수업 칸 - 시간표를 따른다');
  await open(page, '#/day/2026-10-12');
  r.check(await waitFor(page.locator(sel('day-lessons', '2026-10-12'))), '하루 화면에 ⏰ 수업 칸');
  r.check(await waitFor(async () => (await subjectOf(1)) === '국어', 8000), '월 1교시 = 시간표의 국어 (계산 - 적용 없이)');
  r.check((await page.locator(sel('lesson-card')).count()) === 6, '교시 수 = 설정의 교시 수(기본 6)');
  r.check((await subjectOf(4)) === '' && (await lessonCard(4).textContent()).includes('과목 미등록'), '시간표에 없는 칸은 비어 있다');
  r.check(!(await page.locator(sel('teacher-mode-banner')).count()), '교사 유형을 고른 계정은 띠가 없다');

  r.section("받기 전 = '수업을 받는 중…' (새 기기 - P32-2)");
  {
    // 사본이 빈 새 창 + Firestore 통로를 붙잡아 두면 시간표가 오기 전 모습이다. 풀면 지금과 같다
    const { page: p4, errors: e4 } = await newPage(browser);
    // SP5 사용 권한(P65): 이 브라우저에서 들어온 적 있는 계정(사본만 빈 기기)으로 - 처음 보는 브라우저는 들어오기 전에 서버에 권한을 묻는데,
    // 통로를 붙잡아 두면 그 물음이 '연결 없음'(10초)으로 끝난 뒤에야 들어가 Firestore가 이미 끊김 상태다(받는 중 대신 빈 목록 - 이 묶음이 보려는 때가 지난다)
    await p4.addInitScript((u) => {
      try {
        localStorage.setItem(`sp5-access:${u}`, 'ok');
      } catch {
        /* about:blank */
      }
    }, uid);
    let release;
    const gate = new Promise((res) => (release = res));
    await p4.route(/127\.0\.0\.1:8080\/google\.firestore/, async (route) => {
      await gate;
      await route.continue().catch(() => {});
    });
    const goto4 = (hash) => p4.goto(p4.url().replace(/#.*$/, hash));
    await open(p4, '#/day/2026-10-12');
    r.check(await waitFor(p4.locator(sel('lessons-loading')), 8000), '하루: 받기 전에는 수업을 받는 중');
    r.check((await p4.locator(sel('lesson-card')).count()) === 0, "하루: 받기 전에는 '과목 미등록' 교시 카드가 없다");
    await goto4('#/week/2026-10-12');
    r.check(await waitFor(p4.locator(sel('week-lessons-loading')).first(), 8000), '주간: 교시 줄 대신 받는 중');
    r.check((await p4.locator(sel('week-lesson')).count()) === 0, "주간: 빈 교시 줄('-')이 없다");
    const boxH = await p4.locator(sel('week-lessons-loading')).first().evaluate((e) => e.getBoundingClientRect().height);
    r.check(Math.abs(boxH - (6 * 28 + 5 * 4)) < 2, `주간: 받는 중 칸 높이 = 교시 줄 여섯 (${boxH}px - 받은 뒤 카드가 출렁이지 않게)`);
    r.check((await p4.locator(sel('week-events-waiting')).count()) > 0, "주간: 빈 날 일정도 '일정이 없습니다' 대신 받는 중");
    await goto4('#/board/2026-10-12');
    r.check(await waitFor(p4.locator(sel('board-month-waiting')), 8000), '한눈에: 왼쪽 달 목록도 받는 중');
    r.check(await waitFor(p4.locator(sel('lessons-loading'))), '한눈에: 수업 칸도 받는 중');
    release();
    const subject4 = () => p4.locator(`${sel('lesson-card', 1)} [data-lesson-subject]`).first().getAttribute('data-lesson-subject');
    r.check(await waitFor(async () => (await subject4().catch(() => '')) === '국어', 20000), '받은 뒤: 월 1교시 = 시간표의 국어');
    // 수업 칸이 먼저 받고 달 목록(일정)은 조금 뒤일 수 있다 - 사라질 때까지 기다린다(P52-1 - 바로 세면 가끔 남아 있었다)
    r.check(
      await waitFor(async () => !(await p4.locator(`${sel('lessons-loading')}, ${sel('week-lessons-loading')}, ${sel('board-month-waiting')}`).count()), 8000),
      '받은 뒤: 받는 중 글이 남지 않는다',
    );
    r.check(e4.length === 0, `화면 오류 없음 ${e4.join(' | ')}`);
    await p4.context().close();
  }

  r.section('시간표 창');
  r.check((await page.locator(sel('lessons-settings')).count()) === 0, '수업 칸 머리 ⚙️는 없다 (P103 - ⋮ ⏰ 시간표)');
  await openTimetable();
  r.check(await waitFor(page.locator(win)), '⋮ ⏰ 시간표 = 시간표 창');
  r.check((await page.locator(`${win} ${sel('timetable-tab')}`).count()) === 4, '탭 넷 (교사 유형·시간표·교시·학기·방학)');
  // P37 - 심은 시간표(저장·적용을 함께 맡던 옛 모양)는 창을 열면 저장된 시간표로 베낀다(같은 id + '-saved')
  const pick1 = page.locator(sel('timetable-pick', 'insp_tt1-saved'));
  r.check(await waitFor(async () => (await pick1.getAttribute('aria-pressed').catch(() => null)) === 'true'), '옛 시간표 = 저장된 시간표 칩 (오늘 따르는 것이 골라져 있다)');
  const copy1 = await serverUntil(() => read(A.ref('timetables', 'insp_tt1-saved')), (d) => d?.kind === 'saved');
  r.check(
    copy1?.kind === 'saved' && copy1.from === '' && copy1.grid?.['1']?.['1'] === '국어' && (await read(A.ref('timetables', 'insp_tt1')))?.saveId === 'insp_tt1-saved',
    "베낀 것 = 이름·표만 (kind 'saved') · 적용된 문서에 saveId",
  );
  r.check((await cellIn('0-1').inputValue()) === '국어', '표 칸 = 시간표 (월 1교시)');
  await cellIn('0-1').fill('도덕');
  r.check(await waitFor(page.locator(sel('timetable-dirty'))), '고치면 저장하지 않은 것 표시');
  await page.locator(sel('timetable-save')).click();
  const tt1 = await serverUntil(() => read(A.ref('timetables', 'insp_tt1-saved')), (d) => d?.grid?.['1']?.['1'] === '도덕');
  r.check(tt1?.grid?.['1']?.['1'] === '도덕' && tt1.grid['1']['2'] === '수학', '💾 저장 = 저장된 시간표의 grid (다른 칸은 그대로)');
  await page.waitForTimeout(1000);
  r.check((await subjectOf(1)) === '국어' && (await read(A.ref('timetables', 'insp_tt1')))?.grid?.['1']?.['1'] === '국어', '저장만으로는 수업 칸이 그대로 (적용한 날만 바뀐다)');
  await page.locator(sel('timetable-from')).fill('2026-03-01');
  await page.locator(sel('timetable-to')).fill('2027-02-28');
  await page.locator(sel('timetable-apply')).click();
  const ap1 = await serverUntil(() => read(A.ref('timetables', 'insp_tt1')), (d) => d?.grid?.['1']?.['1'] === '도덕');
  r.check(ap1?.from === '2026-03-01' && ap1.to === '2027-02-28' && ap1.saveId === 'insp_tt1-saved', '✅ 적용 = 같은 기간의 적용된 문서를 그 표로 고쳐 쓴다');
  r.check(await waitFor(async () => (await subjectOf(1)) === '도덕', 8000), '✅ 적용하면 하루 칸이 따라온다');

  // 칸 옮기기
  await cellIn('0-1').focus();
  await page.keyboard.press('ArrowDown');
  r.check((await page.evaluate(() => document.activeElement?.getAttribute('data-cell'))) === '1-1', '↓ = 아래 칸');
  await page.keyboard.press('Tab');
  r.check((await page.evaluate(() => document.activeElement?.getAttribute('data-cell'))) === '1-2', 'Tab = 옆 칸');
  // 엑셀 붙여넣기
  await cellIn('3-1').focus();
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.setData('text/plain', '가\t나\n다\t라\n');
    document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  const pasted = await Promise.all(['3-1', '3-2', '4-1', '4-2'].map((rc) => cellIn(rc).inputValue()));
  r.check(pasted.join('') === '가나다라', `엑셀에서 복사한 표 = 칸마다 (${pasted.join(',')})`);
  // ESC는 저장 안 한 것을 묻는다
  dialogs.answer = false;
  await page.locator(`${win} input[data-cell="3-1"]`).blur();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  r.check(dialogs.seen.length > 0 && (await page.locator(win).count()) === 1, 'ESC = 저장하지 않은 것이 있으면 먼저 묻는다 (아니오면 그대로)');
  // 붙인 것은 버린다 - 칸을 되돌린다
  for (const rc of ['3-1', '3-2', '4-1', '4-2']) await cellIn(rc).fill('');
  r.check(!(await page.locator(sel('timetable-dirty')).count()), '되돌리면 저장할 것이 없다');

  // 새 시간표 → 10/14부터 적용 - 겹친 날만 새 표 (앞 문서는 10/13까지)
  await page.locator(sel('timetable-add')).click();
  r.check((await page.locator(sel('timetable-pick')).count()) === 2, '+ 새 시간표 = 칩 하나 더 (지금 표를 베낀다)');
  r.check((await cellIn('0-1').inputValue()) === '도덕', '새 시간표는 지금 표를 베낀다');
  await page.locator(sel('timetable-name')).fill('점검 10월 시간표');
  await cellIn('0-1').fill('음악');
  await page.locator(sel('timetable-save')).click();
  const made = await serverUntil(
    async () => (await getDocs(A.coll('timetables'))).docs.filter((d) => d.data().name === '점검 10월 시간표'),
    (l) => l.length === 1,
  );
  r.check(made.length === 1 && made[0].data().kind === 'saved' && made[0].data().from === '' && made[0].data().grid['1']['1'] === '음악', '새 시간표 = 저장된 시간표 문서 하나 (이름·표만)');
  await page.locator(sel('timetable-from')).fill('2026-10-14');
  await page.locator(sel('timetable-to')).fill('2027-02-28');
  await page.locator(sel('timetable-apply')).click();
  const appliedNow = async () => (await getDocs(A.coll('timetables'))).docs.map((d) => ({ id: d.id, ...d.data() })).filter((d) => !d.deletedAt && d.kind !== 'saved');
  const parts = await serverUntil(appliedNow, (l) => l.length === 2 && l.some((d) => d.from === '2026-10-14'));
  const oct = parts.find((d) => d.from === '2026-10-14');
  r.check(
    oct?.to === '2027-02-28' && oct.grid['1']['1'] === '음악' && oct.saveId === made[0].id && parts.find((d) => d.id === 'insp_tt1')?.to === '2026-10-13',
    '10/14부터 적용 = 앞 문서는 10/13까지 + 새 적용 문서 하나',
    JSON.stringify(parts.map((d) => [d.id, d.from, d.to])),
  );
  r.check(await waitFor(page.locator(`${sel('timetable-applied', oct?.id)}[data-applied-from="2026-10-14"]`)), '적용된 시간표 줄에 10/14 ~');

  // P39 적용 방식 - 🧩 빈 칸만 채우기: 앞 표(10월)의 과목은 그대로, 빈 칸(월 4교시)에만. 11/2~11/30
  r.check((await page.locator(sel('timetable-mode-box')).getAttribute('data-timetable-mode-box')) === 'replace', '적용 방식 처음 = 🖌️ 덮어쓰기');
  await page.locator(sel('timetable-add')).click();
  await page.locator(sel('timetable-name')).fill('점검 방과후');
  for (const rc of ['1-1', '2-1', '0-2']) await cellIn(rc).fill('');
  await cellIn('0-1').fill('체육');
  await cellIn('3-1').fill('방과후');
  await page.locator(sel('timetable-mode', 'fill')).click();
  r.check(
    (await page.locator(sel('timetable-mode-box')).getAttribute('data-timetable-mode-box')) === 'fill' &&
      (await page.locator(sel('timetable-mode', 'fill')).getAttribute('aria-checked')) === 'true' &&
      (await page.locator(sel('timetable-mode-info')).textContent()).includes('빈 칸에만'),
    '🧩 빈 칸만 채우기를 고르면 안내 글도 바뀐다',
  );
  await page.locator(sel('timetable-from')).fill('2026-11-02');
  await page.locator(sel('timetable-to')).fill('2026-11-30');
  await page.locator(sel('timetable-apply')).click();
  const filledParts = await serverUntil(appliedNow, (l) => l.some((d) => d.from === '2026-11-02'));
  const nov = filledParts.find((d) => d.from === '2026-11-02');
  r.check(
    nov?.to === '2026-11-30' && nov.grid['1']['1'] === '음악' && nov.grid['1']['4'] === '방과후' && nov.grid['1']['2'] === '수학' && nov.name === '점검 10월 시간표 + 점검 방과후',
    '빈 칸만 채우기 = 앞 표 과목은 그대로(월 1교시 음악) + 빈 칸에 새 과목(월 4교시 방과후) · 이름 A + B',
    JSON.stringify(nov),
  );
  r.check(
    filledParts.find((d) => d.id === oct.id)?.to === '2026-11-01' && filledParts.some((d) => d.from === '2026-12-01' && d.to === '2027-02-28' && d.grid['1']['1'] === '음악' && !d.grid['1']['4']),
    '앞 표는 채운 기간을 빼고 앞뒤로 (10/14~11/1 · 12/1~)',
    JSON.stringify(filledParts.map((d) => [d.id, d.from, d.to])),
  );
  r.check(await waitFor(page.locator(sel('toast')).filter({ hasText: '빈 칸을 채웠습니다' })), '안내 = 빈 칸을 채웠습니다 (되돌리기)');
  // 같은 기간에 다시 = 채울 칸이 없다 - 쓰지 않는다
  const before = (await appliedNow()).length;
  await page.locator(sel('timetable-apply')).click();
  r.check(await waitFor(page.locator(sel('toast')).filter({ hasText: '채울 빈 칸이 없습니다' })), '같은 기간에 다시 채우면 = 채울 빈 칸이 없다는 안내');
  await page.waitForTimeout(800);
  r.check((await appliedNow()).length === before, '채울 칸이 없으면 쓰지 않는다');
  // 고른 것은 버린다(저장하지 않은 새 시간표) - 10월 시간표로 돌아간다
  await page.locator(sel('timetable-delete')).click();
  r.check(!(await page.locator(sel('timetable-dirty')).count()), '저장하지 않은 점검 방과후는 지우면 그만');

  // 교시 이름·시각
  await page.locator(sel('timetable-tab', 'periods')).click();
  await page.locator(sel('period-name', 1)).fill('아침');
  await page.locator(sel('period-fill-run')).click();
  r.check((await page.locator(sel('period-start', 2)).inputValue()) === '09:50', '빠르게 채우기 (09:00·40분·쉬는 10분 → 2교시 09:50)');
  // 학기·방학
  await page.locator(sel('timetable-tab', 'terms')).click();
  r.check((await page.locator('[data-terms-year]').getAttribute('data-terms-year')) === '2026', '학기·방학 = 올해 학년도');
  await page.locator(sel('terms', 'summer-from')).fill('2026-07-21');
  await page.locator(sel('terms', 'summer-to')).fill('2026-08-16');
  await page.locator(sel('terms', 'winter-from')).fill('2027-01-05');
  await page.locator(sel('terms', 'winter-to')).fill('2027-02-28');
  r.check((await page.locator(sel('terms-sem2')).textContent()).includes('2026-08-17 ~ 2027-01-04'), '학기는 방학에서 셈한다 (2학기 8/17~1/4)');
  await page.locator(sel('timetable-save')).click();
  const common = await serverUntil(() => read(A.ref('settings', 'common')), (d) => d?.periods?.[0]?.name === '아침' && !!d?.terms?.['2026'], 8000);
  r.check(common?.periods?.[0]?.name === '아침' && common.periods[0].start === '09:00', '교시 = 계정 설정 periods');
  r.check(common?.terms?.['2026']?.summer?.from === '2026-07-21', '방학 = 계정 설정 terms (학년도마다)');
  await page.locator(`[data-popup-frame]:has(${win}) [data-close]`).click();
  r.check(await waitFor(lessonCard(1).filter({ hasText: '아침' })), '하루 칸의 교시 이름이 바뀐다');
  r.check(!(await lessonCard(1).textContent()).includes('09:00') && (await lessonCard(1).getAttribute('title'))?.startsWith('09:00~09:40'), '카드에 시각은 적지 않는다 (title에만 - P11-1)');

  r.section('기간별 시간표·수업 없는 날');
  await go('#/day/2026-10-19');
  r.check(await waitFor(async () => (await subjectOf(1)) === '음악', 8000), '10/19 = 10/14부터 적용한 시간표');
  await go('#/day/2026-11-02');
  r.check(await waitFor(async () => (await subjectOf(4)) === '방과후', 8000), '11/2 = 빈 칸만 채운 표 (4교시 방과후)');
  r.check((await subjectOf(1)) === '음악' && (await subjectOf(2)) === '수학', '11/2 앞 표 과목은 그대로 (1교시 음악·2교시 수학)');
  await go('#/day/2026-12-07');
  r.check(await waitFor(async () => (await subjectOf(1)) === '음악', 8000), '12/7 = 채운 기간 뒤는 앞 표 그대로');
  r.check((await subjectOf(4)) === '', '12/7 4교시는 비어 있다');
  await go('#/day/2026-07-27');
  r.check(await waitFor(page.locator(sel('lessons-off', 'vacation')), 8000), '방학 = 🏖️ 표시');
  r.check((await subjectOf(1)) === '', '방학에는 시간표 수업이 없다');
  await go('#/day/2026-10-09');
  r.check(await waitFor(page.locator(sel('lessons-off', 'holiday'))), '공휴일(한글날) = 수업 없음');
  r.check((await page.locator(sel('lessons-off')).textContent()).includes('한글날'), '공휴일 이름');
  await go('#/day/2026-10-13');
  r.check(await waitFor(page.locator(sel('lessons-off', 'skip'))), '수업X 일정이 있는 날 = 수업 없음');
  r.check((await subjectOf(1)) === '', '수업X 날의 1교시는 비어 있다');

  r.section('방학 날의 V4 옛 과목 (P38)');
  // V4가 날마다 적어 둔 옛 시간표 = V4에서 가져온 날 문서의 과목 (운영 업무 계정 - 방학 날 49일). 방학(7/27 월)에는 보이지 않는다
  const VAC = '2026-07-27';
  await setDoc(A.ref('lessonDays', VAC), { src: { from: 'v4', path: 'schedules', id: VAC }, periods: { 1: { subject: '401' }, 2: { subject: '402' }, 7: { subject: '407' } }, updatedAt: serverTimestamp(), v: 1 });
  await go(`#/day/${VAC}`);
  r.check(await waitFor(page.locator(sel('lessons-off', 'vacation')), 8000), '방학 = 🏖️ 표시 그대로');
  r.check((await subjectOf(1)) === '' && (await subjectOf(2)) === '', '방학 날 V4 옛 과목(401·402)은 보이지 않는다');
  r.check((await page.locator(sel('lesson-card')).count()) === 6, '옛 7교시 과목으로 교시가 늘지 않는다');
  r.check(!(await page.locator(sel('day-lessons', VAC)).textContent()).includes('401'), '화면 어디에도 옛 과목 글자가 없다');
  // 그날 V5에서 과목을 적으면 보이고, 그 문서의 숨은 옛 과목·V4 표시를 걷는다
  await lessonCard(1).click();
  const editorV = page.locator(sel('lesson-panel', `lesson:${VAC}:1`));
  r.check(await waitFor(editorV, 15000), '방학 날 1교시 수정 칸');
  r.check((await editorV.locator(sel('lesson-panel-subject')).inputValue()) === '', '수정 칸에도 옛 과목이 없다');
  await editorV.locator(sel('lesson-panel-subject')).fill('방학 보충');
  await page.keyboard.press('Control+s');
  const adopted = await serverUntil(() => dayDoc(VAC), (d) => d?.periods?.['1']?.subject === '방학 보충');
  r.check(adopted?.periods?.['1']?.subject === '방학 보충' && !adopted?.src, '방학 날 V5에서 적은 과목 = 적히고 V4 표시는 걷힌다');
  r.check(!('subject' in (adopted?.periods?.['2'] ?? {})) && !adopted?.periods?.['7'], '숨은 옛 과목은 걷힌다(2·7교시)');
  r.check(await waitFor(async () => (await subjectOf(1)) === '방학 보충', 8000), '적은 과목은 방학에도 보인다');
  r.check((await subjectOf(2)) === '' && (await page.locator(sel('lesson-card')).count()) === 6, '다른 교시는 그대로 비어 있다');
  await editorV.locator(sel('lesson-panel-close')).click();
  // 사본은 바뀐 것만 받는다 - 문서를 지우지 않고 칸을 비운다 (끝에 lessonDays는 통째로 되돌린다)
  await setDoc(A.ref('lessonDays', VAC), { periods: {}, updatedAt: serverTimestamp(), v: ((await dayDoc(VAC))?.v ?? 1) + 1 });
  r.check(await waitFor(async () => (await subjectOf(1)) === '', 8000), '(점검 자료 7/27 걷음)');

  r.section('하루 수업 칸 고치기');
  await go('#/day/2026-10-12');
  await waitFor(async () => (await subjectOf(2)) === '수학', 8000);
  await lessonCard(2).click();
  // 교시를 누르면 오른쪽 'N교시 수정' 칸 (10-22 #94 - 카드 자리에서 고치던 칸은 없앴다)
  const editor = page.locator(sel('lesson-panel', 'lesson:2026-10-12:2'));
  // 수정 칸은 나눠 받는 부품(windowList `import()`)이라 처음 열 때 늦을 수 있다 - 5초로는 전체 점검 중에 한 번 빠졌다(P26-1)
  r.check(await waitFor(editor, 15000), "교시를 누르면 오른쪽 'N교시 수정' 칸");
  await editor.locator(sel('lesson-panel-subject')).fill('체육');
  // 비고 칸은 없앴다 (P91-2 사용자 - 준비물·할 것은 그 수업에 이은 메모로)
  r.check(!(await editor.locator(sel('lesson-memo-input')).count()) && !(await editor.locator(sel('lesson-panel-note')).count()), '수정 칸 = 과목 한 칸 (비고 칸 없음 - P91-2)');
  await page.keyboard.press('Control+s');
  const d1 = await serverUntil(() => dayDoc('2026-10-12'), (d) => d?.periods?.['2']?.subject === '체육');
  r.check(d1?.periods?.['2']?.subject === '체육' && !('supplies' in d1.periods['2']) && !('memo' in d1.periods['2']), 'Ctrl+S = lessonDays/날짜의 그 칸 (과목만)');
  r.check(Object.keys(d1?.periods ?? {}).join() === '2', '다른 교시는 적지 않는다 (시간표를 따른다)');
  r.check((await waitFor(async () => (await subjectOf(2)) === '체육', 6000)) && !(await lessonCard(2).locator(sel('lesson-note')).count()), '카드 = 과목 (📌 비고 줄 없음)');
  r.check(await waitFor(editor), '저장해도 칸은 열려 있다');
  // 시간표로 되돌리면 과목 칸이 빠진다
  await editor.locator(sel('lesson-panel-subject')).fill('수학');
  await editor.locator(sel('lesson-panel-save')).click();
  const d2 = await serverUntil(() => dayDoc('2026-10-12'), (d) => !!d && !('subject' in (d.periods?.['2'] ?? {})));
  r.check(!!d2 && !('subject' in (d2.periods?.['2'] ?? {})), '시간표와 같은 과목 = 과목 칸을 뺀다');
  // 닫기 = 그 칸만, ESC = 저장하지 않고 닫기 (넓은 화면은 칸이 옆에 붙어 바깥 누르기로 닫지 않는다 - 일정·메모 칸과 같다)
  await editor.locator(sel('lesson-panel-close')).click();
  r.check(await waitFor(async () => !(await editor.count()), 3000), '닫기 = 그 칸을 닫는다');
  await lessonCard(3).click();
  const editor3 = page.locator(sel('lesson-panel', 'lesson:2026-10-12:3'));
  await editor3.locator(sel('lesson-panel-subject')).fill('미술');
  await page.keyboard.press('Control+s');
  r.check((await serverUntil(() => dayDoc('2026-10-12'), (d) => d?.periods?.['3']?.subject === '미술'))?.periods?.['3']?.subject === '미술', '3교시 과목 저장');
  await editor3.locator(sel('lesson-panel-subject')).fill('버릴 글');
  dialogs.answer = true;
  await page.keyboard.press('Escape');
  r.check(await waitFor(async () => !(await page.locator(sel('lesson-panel')).count()), 3000), 'ESC = 저장하지 않고 닫는다 (고친 것이 있으면 묻는다)');
  dialogs.answer = false;
  r.check((await dayDoc('2026-10-12'))?.periods?.['3']?.subject === '미술', 'ESC는 서버에 쓰지 않는다');

  r.section('옛 비고 → 그 수업에 이은 메모 (P91-2)');
  // 이미 적은 비고(supplies)·옛 수업 메모(memo)는 앱이 열리면 그 수업에 이은 메모로 옮기고 칸을 지운다 (features/lessons/bigoMove)
  const labelsBefore = new Set((await getDocs(A.coll('labels'))).docs.map((d) => d.id));
  const BIGO_ID = 'bigo-2026-10-12-4';
  undo.add(() => deleteDoc(A.ref('items', BIGO_ID)));
  undo.add(async () => {
    for (const d of (await getDocs(A.coll('labels'))).docs) if (!labelsBefore.has(d.id) && d.data().name === '수업 비고') await deleteDoc(d.ref);
  });
  const day12 = await dayDoc('2026-10-12');
  await setDoc(A.ref('lessonDays', '2026-10-12'), { periods: { 4: { supplies: '리코더', memo: '옛 메모' } }, updatedAt: serverTimestamp(), v: (day12?.v ?? 0) + 1 }, { merge: true });
  r.check(await waitFor(page.locator(sel('toast')).filter({ hasText: '수업 비고 1개를' }), 8000), '안내 = 몇 개를 옮겼나');
  const moved = await serverUntil(() => dayDoc('2026-10-12'), (d) => d?.periods?.['4'] && !('supplies' in d.periods['4']) && d.periods['4'].linkIds?.includes(BIGO_ID), 15000);
  r.check(!!moved && !('supplies' in moved.periods['4']) && !('memo' in moved.periods['4']), '옮기면 수업 칸의 비고·옛 메모는 지운다');
  r.check(moved?.periods?.['4']?.linkIds?.includes(BIGO_ID), '수업 칸 쪽에 메모 링크');
  const memo = await read(A.ref('items', BIGO_ID));
  r.check(memo?.kind === 'note' && memo.text === '리코더\n옛 메모' && memo.date === '2026-10-12', `메모 = 비고 글 그대로 · 그 수업 날 (${JSON.stringify(memo?.text)})`);
  r.check(memo?.linkIds?.[0] === 'lesson:2026-10-12:4', '메모 쪽에도 그 수업 링크');
  const bigoLabel = (await getDocs(A.coll('labels'))).docs.find((d) => d.data().name === '수업 비고' && !d.data().deletedAt);
  r.check(!!bigoLabel && memo?.labelIds?.includes(bigoLabel.id), "라벨 '수업 비고'를 붙인다");
  r.check(await waitFor(page.locator(sel('lesson-links', 4)), 8000), '카드에 📑 1 (이은 메모)');
  await setDoc(A.ref('lessonDays', '2026-10-12'), { periods: { 4: deleteField() }, updatedAt: serverTimestamp(), v: ((await dayDoc('2026-10-12'))?.v ?? 0) + 1 }, { merge: true });
  r.check(await waitFor(async () => !(await page.locator(sel('lesson-links', 4)).count()), 8000), '(점검 자료 4교시 걷음)');
  // ▲▼ 맞바꾸기
  await lessonCard(2).hover();
  await page.locator(sel('lesson-up', 2)).click();
  r.check(await waitFor(async () => (await subjectOf(1)) === '수학' && (await subjectOf(2)) === '도덕', 8000), '▲ = 위 교시와 맞바꾼다');
  const sw = await serverUntil(() => dayDoc('2026-10-12'), (d) => d?.periods?.['1']?.subject === '수학');
  r.check(sw?.periods?.['1']?.subject === '수학' && sw?.periods?.['2']?.subject === '도덕', '과목이 옮겨 간다 (저마다 시간표와 견준다)');
  await toastUndo('맞바꿨습니다').click();
  r.check(await waitFor(async () => (await subjectOf(1)) === '도덕' && (await subjectOf(2)) === '수학', 8000), '안내의 되돌리기 = 제자리');

  r.section('주간 수업 줄 · N교시 수정 칸');
  await go('#/week/2026-10-12');
  const weekRow = (d, n) => page.locator(`${sel('week-lessons', d)} ${sel('week-lesson', n)}`);
  r.check(await waitFor(weekRow('2026-10-12', 1), 8000), '요일 카드에 수업 줄');
  r.check((await weekRow('2026-10-12', 1).textContent()).includes('도덕'), '주간 1교시 = 도덕');
  r.check(!(await page.locator(`${sel('week-lessons', '2026-10-12')} ${sel('week-lesson-note')}`).count()), '과목 뒤 비고 줄 없음 (P91-2)');
  r.check((await weekRow('2026-10-12', 2).getAttribute('title')) === '2교시 수학', '마우스를 올리면 교시 · 과목');
  r.check((await page.locator(`${sel('week-lessons', '2026-10-13')} ${sel('week-lesson')}`).count()) === (await page.locator(`${sel('week-lessons', '2026-10-12')} ${sel('week-lesson')}`).count()), '요일끼리 교시 줄 수가 같다');
  await weekRow('2026-10-12', 3).click();
  const panel = page.locator(sel('lesson-panel', 'lesson:2026-10-12:3'));
  r.check(await waitFor(panel), "누르면 'N교시 수정' 칸 (오른쪽)");
  r.check((await panel.locator(sel('lesson-panel-subject')).inputValue()) === '미술', '칸 = 그 교시의 지금 내용');
  await panel.locator(sel('lesson-panel-subject')).fill('창의 미술');
  await panel.locator(sel('lesson-panel-save')).click();
  const pd = await serverUntil(() => dayDoc('2026-10-12'), (d) => d?.periods?.['3']?.subject === '창의 미술');
  r.check(pd?.periods?.['3']?.subject === '창의 미술', '수정 칸 저장 = 그 칸만');
  await panel.locator(sel('lesson-panel-clear')).click();
  const cleared = await serverUntil(() => dayDoc('2026-10-12'), (d) => d?.periods?.['3']?.subject === '');
  r.check(cleared?.periods?.['3']?.subject === '', "삭제 = 그 교시 비우기 (과목 '' = 수업 없음)");
  r.check(await waitFor(async () => (await weekRow('2026-10-12', 3).getAttribute('title'))?.includes('이날만 비움'), 6000), '비운 칸 = title에 이날만 비움 (P11-1)');
  await toastUndo('비웠습니다').click();
  r.check((await serverUntil(() => dayDoc('2026-10-12'), (d) => d?.periods?.['3']?.subject === '창의 미술'))?.periods?.['3']?.subject === '창의 미술', '되돌리기 = 그대로');

  r.section('수업 링크 (양쪽)');
  await go('#/day/2026-10-12');
  await lessonCard(1).hover();
  await page.locator(sel('lesson-link', 1)).click();
  const lessonLinkTo = page.locator(sel('note-link-to', 'lesson:2026-10-12:1'));
  r.check(await waitFor(lessonLinkTo, 8000), '🔗 = 그 수업에 이을 새 메모 칸 (P110)');
  r.check((await page.locator(sel('note-panel', 'new')).getAttribute('data-note-dates')) === '2026-10-12', '새 메모에 그 수업 날짜');
  r.check((await lessonLinkTo.textContent()).includes('1교시 도덕'), '무엇에 잇는지 = 그 교시 과목');
  r.check((await lessonLinkTo.locator(sel('note-link-pick')).evaluateAll((els) => els.map((e) => e.dataset.noteLinkPick).join(','))) === 'event,note', '기존 것 고르기 = 일정·메모 (수업은 없다)');
  await lessonLinkTo.locator(sel('note-link-pick', 'event')).click();
  r.check(await waitFor(page.locator(sel('linker', 'lesson:2026-10-12:1'))), '📌 일정 = 링크 연결 창 (수업에서)');
  r.check(!(await page.locator(sel('linker-tab', 'lesson')).count()), '수업에서 열면 수업 탭은 없다');
  r.check((await page.locator(sel('linker-tab', 'event')).getAttribute('aria-pressed')) === 'true', '누른 단추의 탭(일정)으로');
  await page.locator(sel('linker-item', 'insp_le1')).click();
  await page.locator(sel('linker-save')).click();
  const linkedDay = await serverUntil(() => dayDoc('2026-10-12'), (d) => d?.periods?.['1']?.linkIds?.includes('insp_le1'));
  const linkedItem = await serverUntil(() => read(A.ref('items', 'insp_le1')), (d) => d?.linkIds?.includes('lesson:2026-10-12:1'));
  r.check(!!linkedDay && !!linkedItem, '잇기 = 수업 칸(lessonDays)과 일정 양쪽');
  r.check(await waitFor(page.locator(sel('lesson-links', 1))), '카드에 📑 1');
  await page.locator(sel('lesson-links', 1)).click();
  r.check(await waitFor(page.locator(`${sel('link-viewer', 'lesson:2026-10-12:1')} ${sel('link-row', 'insp_le1')}`)), '📑 = 이은 일정이 보인다');
  await page.keyboard.press('Escape');
  await page.locator(`${sel('event-card', 'insp_le1')} ${sel('event-links')}`).click();
  const lessonRow = page.locator(`${sel('link-viewer', 'insp_le1')} ${sel('link-row', 'lesson:2026-10-12:1')}`);
  r.check(await waitFor(lessonRow), '일정 쪽에서도 수업이 보인다');
  r.check((await lessonRow.textContent()).includes('도덕'), '수업 줄 = 그 교시 과목');
  await lessonRow.locator(sel('link-unlink')).click();
  r.check(!(await serverUntil(() => dayDoc('2026-10-12'), (d) => !d?.periods?.['1']?.linkIds))?.periods?.['1']?.linkIds, '끊기 = 수업 쪽도');
  r.check(!(await serverUntil(() => read(A.ref('items', 'insp_le1')), (d) => !d?.linkIds?.length))?.linkIds?.length, '끊기 = 일정 쪽도');
  await page.keyboard.press('Escape');
  // 항목에서 🏫 수업 탭으로 잇기
  // 일정 글을 누르면 수정 칸 (카드 ✏️는 #200에 뺐다)
  await page.locator(`${sel('event-card', 'insp_le1')} ${sel('event-text')}`).click();
  await page.locator(sel('event-link-add')).click({ timeout: 5000 }).catch(() => {});
  await page.locator(sel('note-link-pick', 'lesson')).click({ timeout: 8000 }).catch(() => {});
  const linkerOpen = await waitFor(page.locator(sel('linker', 'insp_le1')), 3000);
  if (linkerOpen) {
    r.check(await waitFor(page.locator(sel('linker-item', 'lesson:2026-10-12:2'))), '🏫 수업 탭 = 계산한 수업 칸 (10/12 2교시)');
    await page.locator(sel('linker-item', 'lesson:2026-10-12:2')).click();
    await page.locator(sel('linker-save')).click();
    r.check(!!(await serverUntil(() => dayDoc('2026-10-12'), (d) => d?.periods?.['2']?.linkIds?.includes('insp_le1'))), '항목에서 수업을 이어도 양쪽');
  } else {
    r.bad('일정 칸의 🔗 링크 추가를 찾지 못했다');
  }
  await page.keyboard.press('Escape');

  r.section('검색 · 휴지통');
  await page.evaluate(() => window.sp5.openWindow('search'));
  await page.locator(sel('search-input')).fill('창의 미술');
  const hit = page.locator(sel('search-hit', 'lesson:2026-10-12:3:lesson'));
  r.check(await waitFor(hit, 8000), "검색 '수업' 갈래 = 과목 (계산한 수업 칸)");
  r.check(!(await page.locator(sel('search-hit-kind', 'lessonNote')).count()), "'비고' 갈래 없음 (P91-2)");
  await page.locator(sel('search-input')).fill('도덕');
  r.check(await waitFor(page.locator(sel('search-hit-kind', 'lesson')).first()), "검색 '수업' 갈래 = 과목");
  await page.locator(sel('search-input')).fill('창의 미술');
  await hit.click();
  r.check(await waitFor(page.locator(`${sel('lesson-card', 3)}[data-search-focus]`), 6000), '결과를 누르면 그날 그 교시를 짚는다');
  await page.keyboard.press('Escape');
  // 시간표 지우기 = 휴지통 - 적용한 날은 그대로 (P37 사용자 보고: 저장된 시간표를 지우니 적용된 수업 칸이 지워졌다)
  await openTimetable();
  await page.locator(sel('timetable-pick', made[0].id)).click();
  await page.locator(sel('timetable-delete')).click();
  await page.locator(sel('timetable-save')).click();
  r.check(!!(await serverUntil(() => read(A.ref('timetables', made[0].id)), (d) => !!d?.deletedAt))?.deletedAt, '시간표 지우기 = 지운 표시');
  r.check(!(await read(A.ref('timetables', oct.id)))?.deletedAt, '저장된 시간표를 지워도 적용된 문서는 그대로');
  const octRow = page.locator(sel('timetable-applied', oct.id)).first();
  r.check(await waitFor(octRow), '적용된 시간표 줄도 그대로');
  await octRow.locator(sel('timetable-load')).click();
  r.check(await waitFor(async () => (await page.locator(sel('timetable-name')).inputValue()) === '점검 10월 시간표 (적용된 표)'), '📥 불러오기 = 적용된 표를 새 시간표로');
  r.check((await cellIn('0-1').inputValue()) === '음악', '불러온 표 = 그 기간의 표');
  await page.locator(sel('timetable-delete')).click();
  r.check(!(await page.locator(sel('timetable-dirty')).count()), '저장하지 않은 불러온 것은 지우면 그만 (저장할 것 없음)');
  await page.locator(`[data-popup-frame]:has(${win}) [data-close]`).click();
  await go('#/day/2026-10-19');
  r.check(await waitFor(async () => (await subjectOf(1)) === '음악', 8000), '지운 뒤에도 10/19 = 음악 (적용한 날은 그대로)');
  // ✕ 빼기 → 되돌리기
  await openTimetable();
  await page.locator(sel('timetable-applied', oct.id)).first().locator(sel('timetable-unapply')).click();
  r.check(await waitFor(async () => (await subjectOf(1)) === '', 8000), '✕ 빼기 = 그 날들은 시간표 수업이 빈다');
  r.check(await waitFor(page.locator('[data-lessons-no-timetable] [data-lessons-add-timetable]')), '시간표가 없는 날 = 한 줄 안내 + 시간표 넣기 (P93-7)');
  await toastUndo('적용을 뺐습니다').click();
  r.check(await waitFor(async () => (await subjectOf(1)) === '음악', 8000), '되돌리기 = 다시 적용');
  await page.locator(`[data-popup-frame]:has(${win}) [data-close]`).click();
  await page.evaluate(() => window.sp5.openWindow('trash'));
  r.check(await waitFor(page.locator(sel('trash-row', `timetable:${made[0].id}`)), 8000), '휴지통에 시간표');
  await page.locator(sel('trash-restore', `timetable:${made[0].id}`)).click();
  r.check(!(await serverUntil(() => read(A.ref('timetables', made[0].id)), (d) => !d?.deletedAt))?.deletedAt, '되살리기');
  await page.keyboard.press('Escape');

  r.section("'교사 유형을 골라 주세요' 띠");
  const cur = (await read(A.ref('settings', 'common'))) ?? {};
  delete cur.teaching;
  await setDoc(A.ref('settings', 'common'), { ...cur, updatedAt: serverTimestamp(), v: 1 });
  await page.reload();
  await page.locator(sel('session', 'signed-in')).waitFor({ timeout: 20000 });
  r.check(await waitFor(page.locator(sel('teacher-mode-banner')), 8000), '고르지 않은 계정 = 하루 화면 맨 위에 띠');
  await page.locator(sel('banner-later')).click();
  r.check(!(await page.locator(sel('teacher-mode-banner')).count()), "'나중에' = 띠가 사라진다");
  const chosen = await serverUntil(() => read(A.ref('settings', 'common')), (d) => !!d?.teaching, 8000);
  r.check(chosen?.teaching?.unit === 'subject', "'나중에'도 (초등) 담임을 계정에 적는다 (다른 기기에 다시 뜨지 않게)");
  await page.waitForTimeout(1500);
  r.check(errors.length === 0, `화면 오류 없음 ${errors.join(' | ')}`);
  void commonA;

  r.section('지금 몇 교시 (시각 고정)');
  {
    const { page: p2, errors: e2 } = await newPage(browser);
    const today = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const ymd = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    await p2.clock.setFixedTime(new Date(`${ymd}T10:05:00`));
    await open(p2, `#/day/${ymd}`);
    r.check(await waitFor(p2.locator(sel('now-line')), 8000), '오늘 = 머리줄에 지금 교시 한 줄');
    r.check((await p2.locator(sel('now-line')).textContent()).includes('지금 2교시'), '10:05 = 2교시 (09:50~10:30)');
    r.check((await p2.locator(`${sel('lesson-card', 2)}[data-now="true"]`).count()) === 1, '지금 교시 카드를 짚는다');
    r.check(e2.length === 0, `화면 오류 없음 ${e2.join(' | ')}`);
    await p2.context().close();
  }

  r.section('전담 (teacher3)');
  const { page: p3, errors: e3 } = await newPage(browser);
  const card3 = (n) => p3.locator(sel('lesson-card', n));
  await open(p3, '#/day/2026-10-12', { as: '3' });
  r.check(await waitFor(card3(1).locator('[data-slot-class]'), 8000), '반을 크게 (5-2)');
  r.check((await card3(1).locator('[data-slot-class]').textContent()) === '5-2' && (await card3(1).locator('[data-slot-subject]').textContent()) === '과학', '반 · 과목을 나눠 보인다');
  r.check(!!(await card3(1).getAttribute('data-slot-color')), '카드 막대 = 반 색');
  r.check(!(await card3(2).locator('[data-slot-class]').count()), "반이 없는 칸('창체')은 그대로");
  await card3(3).click();
  const ed3 = p3.locator(sel('lesson-panel', 'lesson:2026-10-12:3'));
  r.check(await waitFor(ed3.locator(sel('slot-pair'))), '수정 칸 = 학년-반 + 과목 두 칸');
  // ✕ 칸 비우기 (10-29 메모 요청 #123) - 칸에서만 지운다(저장 전). 다음 줄들이 비운 칸에 새로 적고 저장한다
  r.check(await ed3.locator(sel('lesson-panel-reset')).isDisabled(), '빈 칸이면 ✕ 칸 비우기는 쉰다');
  await ed3.locator(sel('slot-class-input')).fill('6-1');
  await ed3.locator(sel('slot-subject-input')).fill('체육');
  await ed3.locator(sel('lesson-panel-reset')).click();
  const emptied = await Promise.all(['slot-class-input', 'slot-subject-input'].map((k) => ed3.locator(sel(k)).inputValue()));
  r.check(emptied.every((v) => v === ''), `✕ 칸 비우기 = 학년-반·과목을 한 번에 (${emptied.join('|')})`);
  r.check(await ed3.locator(sel('slot-class-input')).evaluate((el) => el === document.activeElement), '비운 뒤 커서는 학년-반 칸');
  r.check(await waitFor(ed3), '비워도 칸은 열려 있다');
  await ed3.locator(sel('slot-class-input')).fill('502');
  await ed3.locator(sel('slot-subject-input')).click();
  r.check((await ed3.locator(sel('slot-class-input')).inputValue()) === '5-2', "'502' → '5-2' (칸을 떠나면)");
  await ed3.locator(sel('slot-subject-input')).fill('과학');
  r.check(await waitFor(p3.locator(sel('combobox-list'))), '과목 칸에 ▼ 목록');
  await p3.keyboard.press('Escape');
  r.check(await waitFor(ed3), 'ESC는 목록만 닫는다');
  await p3.keyboard.press('Control+s');
  const d3 = await serverUntil(() => read(B.ref('lessonDays', '2026-10-12')), (d) => d?.periods?.['3']?.subject === '5-2 과학');
  r.check(d3?.periods?.['3']?.subject === '5-2 과학', "저장 = 칸 글자 하나 '5-2 과학'");
  await ed3.locator(sel('lesson-panel-close')).click();
  // 수업에 메모 잇기 (P91-2 - 비고 대신): 🔗 = 그 수업에 이을 새 메모 칸(P110) → 처음 저장하면 곧바로 양쪽에
  await card3(3).hover();
  await p3.locator(sel('lesson-link', 3)).click();
  const np3 = p3.locator(sel('note-panel', 'new'));
  r.check(await waitFor(np3.locator(sel('note-link-to', 'lesson:2026-10-12:3')), 8000), '🔗 = 그 수업에 이을 새 메모 칸');
  await waitFor(() => np3.locator(sel('note-text-input')).evaluate((el) => el === document.activeElement));
  await p3.keyboard.type('실험 못 끝냄');
  await p3.keyboard.press('Enter');
  await p3.keyboard.type('다음 시간에 이어서');
  await p3.keyboard.press('Control+s');
  const made3 = p3.locator(sel('note-panel', 'edit'));
  r.check(await waitFor(made3, 8000), '저장 → 수정 칸');
  const madeId3 = await made3.getAttribute('data-note-id');
  undo.add(() => deleteDoc(B.ref('items', madeId3)));
  const linked3 = await serverUntil(async () => [await read(B.ref('lessonDays', '2026-10-12')), await read(B.ref('items', madeId3))], ([d, m]) => d?.periods?.['3']?.linkIds?.includes(madeId3) && m?.linkIds?.includes('lesson:2026-10-12:3'));
  r.check(linked3[0]?.periods?.['3']?.linkIds?.includes(madeId3) && linked3[1]?.linkIds?.[0] === 'lesson:2026-10-12:3', "서버: '연결 저장' 없이 수업·메모 양쪽에");
  r.check(linked3[1]?.date === '2026-10-12', '수업에서 만든 메모 = 그 수업 날짜');
  await p3.keyboard.press('Escape');
  // 칸이 닫히고 뒤로가기 표지판이 걷힐 때까지 (PROBES.md - 늦게 온 history.back()이 아래 주소 옮기기를 10/12로 되돌려 ⏪ 줄을 못 찾았다, 12-22 자동 검사)
  await waitFor(async () => (await p3.locator(sel('side-tab')).count()) === 0 && (await p3.evaluate(() => !window.history.state?.sp5Sign)), 5000);
  // 지난 시간 - 10/14(수) 1교시 5-2 과학의 바로 앞 = 10/12 3교시 (같은 날 늦은 교시가 더 가깝다)
  await p3.goto(p3.url().replace(/#.*$/, '#/day/2026-10-14'));
  const prev = p3.locator(`${sel('lesson-card', 1)} ${sel('lesson-prev')}`);
  r.check(await waitFor(prev, 8000), '⏪ 지난 시간 줄 (같은 반·과목의 바로 앞 수업에 이은 메모)');
  const prevText = (await prev.textContent()) ?? '';
  r.check(prevText.includes('3교시') && prevText.includes('실험 못 끝냄') && !prevText.includes('이어서'), `바로 앞 수업 = 10/12 3교시에 이은 메모 첫 줄 (${prevText})`);
  // 교사 유형 탭 - 가르치는 반 더하기 → ▼ 목록
  await p3.evaluate(() => window.sp5.runShortcut('teachingMode'));
  r.check(await waitFor(p3.locator(sel('teaching-tab'))), "단축키 '교사 유형 바꾸기' = 시간표 창 교사 유형 탭");
  r.check((await p3.locator(sel('teacher-preset', 'subject')).getAttribute('aria-checked')) === 'true', '전담이 골라져 있다');
  await p3.locator(sel('teaching-class-input')).fill('6-1~6-2');
  await p3.keyboard.press('Enter');
  r.check(await waitFor(p3.locator(sel('teaching-class', '6-2'))), "범위 '6-1~6-2' = 반 둘");
  const t3 = await serverUntil(() => read(B.ref('settings', 'common')), (d) => d?.teaching?.classes?.includes('6-2'), 8000);
  r.check(t3?.teaching?.classes?.includes('6-1'), '가르치는 반 = 계정 설정 teaching.classes');
  r.check((await p3.locator(sel('class-color-row')).count()) >= 4, '반 색 줄 (시간표·설정의 반)');
  await p3.locator(sel('timetable-tab', 'grid')).click();
  await p3.locator(`${win} [data-cell="0-1"]`).focus();
  await p3.keyboard.press('Alt+ArrowDown');
  r.check(await waitFor(p3.locator(sel('combobox-option', '6-1'))), '표 칸 ▼ 목록에 가르치는 반 (Alt+↓)');
  await p3.keyboard.press('Escape');
  await p3.waitForTimeout(1500);
  r.check(e3.length === 0, `화면 오류 없음 ${e3.join(' | ')}`);
  void hashOf;
} catch (e) {
  r.bad(`점검이 멈췄다: ${e?.stack ?? e}`);
} finally {
  await browser.close();
  await undo.run();
  r.done();
  process.exit();
}
