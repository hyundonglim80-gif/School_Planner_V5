// tools/inspect-classroom.mjs - P93-2 📺 교실 화면을 실제 크롬에서 본다.
//   하루 수업 머리줄 📺 → 화면 가득한 판: 시계·지금 교시 한 줄·오늘 시간표(지금 교시 짚기)·📢 오늘 알림장(담임)·⏱ 타이머(고르기·시작·멈춤·끝나면 소리 세 번)·ESC 닫기·단축키 없이 단추로
//   12-20 타이머 시간 직접 고치기: 분·초 칸 누르고 적기(분 두 자리 → 초 칸)·Enter·ESC(적던 것 버리기 - 판은 그대로)·▲▼·↑↓·마우스 휠·0:00이면 시작 꺼짐·도는 동안 못 고침
//   학생이 봐도 되는 것만 - 판 안에 메모·일정 글이 없다.
//   12-21 P101 PC = 브라우저 새 창(다른 모니터로): 📺 → 새 창(?popout=classroom)에 판 · 큰 창에는 판 없음 · 다시 누르기 = 그 창 앞으로(타이머 그대로) ·
//   🎯 = 그 새 창 안 자리표(판은 비키고 남는다, ESC = 자리표만) · ESC·✕ = 새 창 닫기 · 새 창이 막히면 큰 창 안에 판 · 휴대폰 = 화면을 덮는 판(ESC·✕ 닫기)
//
//   npm run emu · npm run dev:emu (켜 둔다) → npm run seed → node tools/inspect-classroom.mjs
// 에뮬레이터 teacher 계정의 시간표·계정 설정 common·그날 알림장·일정 하나를 심고 끝에 되돌린다.
import { deleteDoc, doc, getDoc, getDocs, collection, serverTimestamp, setDoc } from 'firebase/firestore';
import { emulator, launch, newPage, open, report, restorer, sel, waitFor } from './lib/probe.mjs';

const r = report();
const undo = restorer();
const em = emulator();
const uid = await em.signIn('teacher@example.com');
const browser = await launch();
const A = {
  ref: (coll, id) => doc(em.db, 'spaces', `u_${uid}`, coll, id),
  coll: (coll) => collection(em.db, 'spaces', `u_${uid}`, coll),
};
const tracked = { deletedAt: null, updatedAt: serverTimestamp(), v: 1, createdAt: Date.now() };
const DAY = '2026-10-12'; // 월요일

async function clearAndKeep(coll) {
  const before = (await getDocs(A.coll(coll))).docs.map((d) => [d.id, d.data()]);
  for (const [id] of before) await deleteDoc(A.ref(coll, id));
  undo.add(async () => {
    for (const d of (await getDocs(A.coll(coll))).docs) await deleteDoc(d.ref);
    for (const [id, data] of before) await setDoc(A.ref(coll, id), data);
  });
}
async function keepDoc(coll, id) {
  const s = await getDoc(A.ref(coll, id));
  undo.add(async () => (s.exists() ? setDoc(A.ref(coll, id), s.data()) : deleteDoc(A.ref(coll, id))));
}

/** 새 창이 열리기를 기다리며 누른다 (그 창의 오류도 모은다) */
const popupErrors = [];
async function clickForPopup(ctx, locator) {
  const [popup] = await Promise.all([ctx.waitForEvent('page', { timeout: 10000 }), locator.click()]);
  popup.on('pageerror', (e) => popupErrors.push(String(e)));
  await popup.locator(sel('session', 'signed-in')).waitFor({ timeout: 20000 });
  return popup;
}
const closed = (p, ms = 5000) => (p.isClosed() ? Promise.resolve(true) : p.waitForEvent('close', { timeout: ms }).then(() => true, () => false));

try {
  for (const coll of ['timetables', 'lessonDays']) await clearAndKeep(coll);
  const commonSnap = await getDoc(A.ref('settings', 'common'));
  const common = commonSnap.exists() ? commonSnap.data() : null;
  undo.add(async () => (common ? setDoc(A.ref('settings', 'common'), common) : deleteDoc(A.ref('settings', 'common'))));
  // 1교시 9:00, 교시마다 한 시간 - 10:15는 2교시 중(25분 남음)
  const periods = Array.from({ length: 6 }, (_, i) => ({ n: i + 1, name: `${i + 1}교시`, start: `${String(9 + i).padStart(2, '0')}:00`, end: `${String(9 + i).padStart(2, '0')}:40` }));
  await setDoc(A.ref('settings', 'common'), { ...(common ?? {}), periods, classBell: null, teaching: null, updatedAt: Date.now() });
  await setDoc(A.ref('timetables', 'insp_cr1'), { name: '점검 교실 화면', from: '2026-03-01', to: '2027-02-28', grid: { '1': { '1': '국어', '2': '수학', '3': '과학' } }, authorId: uid, ...tracked });
  await keepDoc('notices', DAY);
  await setDoc(A.ref('notices', DAY), { date: DAY, lines: ['우유 가져오기', '체육복'], updatedAt: serverTimestamp(), v: 1 });
  // 학생이 보면 안 되는 일정 - 판에 없어야 한다
  await keepDoc('items', 'insp_cr_ev');
  await setDoc(A.ref('items', 'insp_cr_ev'), { kind: 'event', date: DAY, text: '점검비밀상담', labelIds: [], order: 'a0', authorId: uid, ...tracked });

  const { ctx, page, errors } = await newPage(browser);
  await page.clock.install({ time: new Date(`${DAY}T10:15:00`) });
  await open(page, `#/day/${DAY}`);

  r.section('📺 여는 곳 - PC는 새 창');
  const btn = page.locator(sel('lessons-tool', 'classroom'));
  r.check(await waitFor(btn, 8000), '하루 수업 머리줄 📺 교실 화면');
  const bp = await clickForPopup(ctx, btn);
  const board = bp.locator(sel('classroom', 'popout'));
  r.check(await waitFor(board, 8000), '누르면 새 창에 교실 화면');
  r.check((await page.locator(sel('classroom')).count()) === 0, '큰 창에는 판이 뜨지 않는다');
  r.check(JSON.parse(new URL(bp.url()).searchParams.get('popout') ?? '{}').id === 'classroom', '새 창 주소 = 교실 화면');
  r.check(await waitFor(async () => (await bp.title()).includes('교실 화면')), `새 창 제목 (${await bp.title()})`);
  const [vw, vh] = await bp.evaluate(() => [innerWidth, innerHeight]);
  const box = await board.boundingBox();
  r.check(!!box && box.width >= vw - 1 && box.height >= vh - 1, `판이 새 창을 채운다 (${box?.width}×${box?.height} / ${vw}×${vh})`);

  r.section('🕘 시계·지금 교시·시간표');
  r.check(await waitFor(async () => (await bp.locator(sel('classroom-clock')).textContent())?.trim() === '10:15'), '큰 시계 10:15');
  const nowLine = bp.locator(sel('classroom-now'));
  r.check(await waitFor(async () => (await nowLine.getAttribute('data-classroom-now')) === 'during', 8000), '지금 = 수업 중');
  r.check(((await nowLine.textContent()) ?? '').includes('2교시 수학 · 25분 남음'), `지금 한 줄 (${(await nowLine.textContent())?.trim()})`);
  r.check((await bp.locator(sel('classroom-period')).count()) === 3, '오늘 시간표 = 과목 있는 교시 셋');
  r.check((await bp.locator(`${sel('classroom-period', '2')}[data-now="during"]`).count()) === 1, '2교시를 짚는다');
  const notice = bp.locator(sel('classroom-notice'));
  r.check(await waitFor(notice), '📢 오늘 알림장 (담임)');
  r.check(((await notice.textContent()) ?? '').includes('체육복'), '알림장 줄');
  r.check(!((await board.textContent()) ?? '').includes('점검비밀상담'), '일정 글은 판에 없다 (학생이 본다)');

  r.section('⏱ 타이머');
  const left = () => bp.locator('[data-timer-left]').getAttribute('data-timer-left');
  r.check((await left()) === '5:00', '처음 5분');
  await bp.locator(sel('timer-preset', '1')).click();
  r.check((await left()) === '1:00', '1분 고르기');
  await bp.locator(sel('timer-plus')).click();
  r.check((await left()) === '2:00', '+1분');
  await bp.locator(sel('timer-minus')).click();
  await bp.locator(sel('timer-start')).click();
  await page.clock.runFor(10_000);
  r.check(await waitFor(async () => (await left()) === '0:50'), `시작하면 줄어든다 (${await left()})`);
  await bp.locator(sel('timer-pause')).click();
  await page.clock.runFor(10_000);
  r.check((await left()) === '0:50', '멈추면 그대로');
  await bp.locator(sel('timer-start')).click();
  const before = await bp.evaluate(() => window.__spAlarmSoundCount || 0);
  await page.clock.runFor(51_000);
  r.check(await waitFor(bp.locator('[data-timer-done]')), '끝나면 끝! 표시');
  await page.clock.runFor(6_000);
  r.check(await waitFor(async () => (await bp.evaluate(() => window.__spAlarmSoundCount || 0)) - before === 3), '알림 소리 세 번');
  await bp.locator(sel('timer-reset')).click();
  r.check((await left()) === '1:00' && !(await bp.locator('[data-timer-done]').count()), '처음으로 = 고른 분');

  r.section('⏱ 타이머 시간 직접 고치기');
  const mIn = bp.locator(sel('timer-part', 'm'));
  const sIn = bp.locator(sel('timer-part', 's'));
  await mIn.click();
  r.check(await mIn.evaluate((el) => el === document.activeElement && el.selectionStart === 0 && el.selectionEnd === el.value.length), '분 칸을 누르면 숫자를 모두 고른다');
  await bp.keyboard.type('12');
  r.check(await sIn.evaluate((el) => el === document.activeElement), '분 두 자리 → 초 칸으로');
  r.check((await left()) === '12:00', `분 12 (${await left()})`);
  await bp.keyboard.type('30');
  await bp.keyboard.press('Enter');
  r.check((await left()) === '12:30', `초 30 + Enter (${await left()})`);
  r.check(!(await sIn.evaluate((el) => el === document.activeElement)), 'Enter = 칸에서 나감');
  await sIn.click();
  await bp.keyboard.type('75');
  await bp.locator(sel('classroom-timer')).click({ position: { x: 5, y: 5 } });
  r.check((await left()) === '12:59', `초는 59까지, 바깥 누르기 = 정하기 (${await left()})`);
  await mIn.click();
  await bp.keyboard.type('7');
  await bp.keyboard.press('Escape');
  r.check((await left()) === '12:59' && (await board.count()) === 1, 'ESC = 적던 것 버리기 (판은 그대로)');
  await mIn.click();
  await bp.keyboard.press('ArrowDown');
  r.check((await left()) === '11:59', `분 칸 ↓ = 1분 (${await left()})`);
  await sIn.click();
  await bp.keyboard.press('ArrowUp');
  r.check((await left()) === '12:00', `초 칸 ↑ = 5초 눈금 (${await left()})`);
  await bp.locator(sel('timer-step', 's-')).click();
  r.check((await left()) === '11:55', `초 ▼ = 5초 빼기 (${await left()})`);
  await bp.locator(sel('timer-step', 'm+')).click();
  r.check((await left()) === '12:55', `분 ▲ = 1분 더하기 (${await left()})`);
  await mIn.hover();
  await bp.mouse.wheel(0, -100);
  r.check(await waitFor(async () => (await left()) === '13:55'), `분 칸 위 휠 올리기 = 1분 (${await left()})`);
  await bp.mouse.wheel(0, 100);
  r.check(await waitFor(async () => (await left()) === '12:55'), `휠 내리기 = 1분 빼기 (${await left()})`);
  await mIn.click();
  await bp.keyboard.type('0');
  await sIn.click();
  await bp.keyboard.type('0');
  await bp.keyboard.press('Enter');
  r.check((await left()) === '0:00' && (await bp.locator(sel('timer-start')).isDisabled()), `0:00이면 시작 꺼짐 (${await left()})`);
  await sIn.click();
  await bp.keyboard.type('20');
  await bp.keyboard.press('Enter');
  await bp.locator(sel('timer-start')).click();
  await page.clock.runFor(5_000);
  r.check(await waitFor(async () => (await left()) === '0:15'), `적은 0:20으로 시작 (${await left()})`);
  r.check((await mIn.getAttribute('readonly')) !== null && !(await bp.locator(sel('timer-step', 'm+')).isVisible()), '도는 동안은 못 고침 (▲▼ 숨김)');
  await bp.locator(sel('timer-pause')).click();
  await bp.locator(sel('timer-step', 'm+')).click();
  r.check((await left()) === '1:15', `멈춘 자리에서 ▲ (${await left()})`);
  await bp.locator(sel('timer-reset')).click();
  r.check((await left()) === '1:15', `처음으로 = 고친 시간 (${await left()})`);

  r.section('다시 누르기 = 그 새 창 앞으로');
  const pagesBefore = ctx.pages().length;
  await btn.click();
  await new Promise((res) => setTimeout(res, 1000));
  r.check(ctx.pages().length === pagesBefore, `새 창을 또 띄우지 않는다 (${ctx.pages().length})`);
  r.check((await left()) === '1:15' && !bp.isClosed(), `새로 읽지 않아 타이머 그대로 (${await left()})`);

  r.section('🎯 발표자 뽑기 - 그 새 창 안에');
  await bp.locator(sel('classroom-draw')).click();
  // 점검 계정은 명렬표가 없을 수 있다 - 자리표 창(학급 있음·없음 안내) 어느 쪽이든
  const SEAT = '[data-seating-window], [data-seating-no-class]';
  const seat = bp.locator(SEAT);
  r.check(await waitFor(seat, 8000), '새 창 안에 자리표');
  r.check((await page.locator(SEAT).count()) === 0 && ctx.pages().length === pagesBefore, '큰 창·또 다른 새 창에는 없다');
  r.check((await board.count()) === 1, '판은 그대로 (닫지 않는다)');
  const narrowed = await waitFor(async () => ((await board.boundingBox())?.width ?? 9999) < vw - 100);
  r.check(narrowed, `판이 자리표만큼 비킨다 (${(await board.boundingBox())?.width} / ${vw})`);
  const sBox = await bp.locator('[data-popup-frame="side"]').first().boundingBox();
  const bBox = await board.boundingBox();
  r.check(!!sBox && !!bBox && sBox.x >= bBox.x + bBox.width - 2, `자리표가 판을 덮지 않는다 (판 끝 ${bBox && bBox.x + bBox.width} · 자리표 ${sBox?.x})`);
  // 글자 크기·두 줄은 창이 아니라 판 폭으로 - 좁아진 판에서 큰 시계·타이머가 칸 밖으로 넘치지 않고 과목이 잘리지 않는다
  const spill = await bp.evaluate(() =>
    ['[data-classroom-clock]', '[data-classroom-timer]', '[data-classroom-today] li span:nth-child(2)']
      .flatMap((q) => [...document.querySelectorAll(q)])
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => el.textContent?.trim().slice(0, 12)),
  );
  r.check(spill.length === 0, `좁아진 판에서도 넘치거나 잘린 글 없음 ${spill.join(' | ')}`);
  await bp.keyboard.press('Escape');
  r.check(await waitFor(async () => (await seat.count()) === 0), 'ESC = 자리표만 닫기');
  r.check(!bp.isClosed() && (await board.count()) === 1 && (await left()) === '1:15', '새 창·판·타이머 그대로');
  r.check(await waitFor(async () => ((await board.boundingBox())?.width ?? 0) >= vw - 1), '판이 다시 새 창을 채운다');

  r.section('닫기');
  // 키를 누른 순간(keydown) 창이 닫혀 뗌(keyup)을 보낼 곳이 없을 수 있다 - 닫혔는지로 본다
  await bp.keyboard.press('Escape').catch(() => {});
  r.check(await closed(bp), 'ESC = 새 창 닫기');
  r.check(await waitFor(page.locator(sel('day-lessons'))), '큰 창 하루 화면 그대로');
  const bp2 = await clickForPopup(ctx, btn);
  r.check(await waitFor(bp2.locator(sel('classroom', 'popout')), 8000), '다시 열기 = 새 창');
  await bp2.locator(sel('classroom-close')).click().catch(() => {});
  r.check(await closed(bp2), '✕ = 새 창 닫기');

  r.section('새 창이 막히면 큰 창 안에');
  await page.evaluate(() => {
    window.__openBefore = window.open;
    window.open = () => null;
  });
  await btn.click();
  const over = page.locator(sel('classroom', 'overlay'));
  r.check(await waitFor(over, 8000), '화면을 덮는 판');
  r.check(await waitFor(page.locator('[data-toast]').filter({ hasText: '팝업' })), '팝업 허용 안내');
  await page.keyboard.press('Escape');
  r.check(await waitFor(async () => (await over.count()) === 0), 'ESC = 판만 닫기');
  await page.evaluate(() => {
    window.open = window.__openBefore;
  });
  r.check(errors.length === 0, `화면 오류 없음 ${errors.join(' | ')}`);
  r.check(popupErrors.length === 0, `새 창 오류 없음 ${popupErrors.join(' | ')}`);

  // 휴대폰 - 판이 화면 안에 든다
  {
    const { page: ph, errors: e2 } = await newPage(browser, { width: 390, height: 844, isMobile: true, hasTouch: true });
    await ph.clock.install({ time: new Date(`${DAY}T10:15:00`) });
    await open(ph, `#/day/${DAY}`);
    // 휴대폰 수업 칸 머리 단추는 '도구 ▾' 하나에 모여 있다 (P112)
    const menuBtn = ph.locator(sel('lessons-tools-menu'));
    r.check(await waitFor(menuBtn, 8000), '휴대폰 수업 칸 머리 = 도구 ▾ 하나 (P112)');
    r.check((await ph.locator(`${sel('day-lessons')} ${sel('lessons-tool')}`).count()) === 0, '휴대폰 머리에 그림 단추가 늘어서지 않는다');
    await menuBtn.click();
    const pbtn = ph.locator(`${sel('lessons-tools-list')} ${sel('lessons-tool', 'classroom')}`);
    r.check(await waitFor(pbtn, 3000), '도구 ▾ 목록에 📺 교실 화면');
    r.check(((await pbtn.textContent()) ?? '').includes('교실 화면'), '목록 줄은 이름과 함께');
    await pbtn.click();
    const pb = ph.locator(sel('classroom', 'overlay'));
    r.check(await waitFor(pb), '휴대폰 = 화면을 덮는 판 (새 창 없음)');
    r.check(ph.context().pages().length === 1, '휴대폰은 새 창을 띄우지 않는다');
    const wide = await ph.evaluate(() => document.querySelector('[data-classroom]').scrollWidth);
    r.check(wide <= 390, `휴대폰 가로 넘침 없음 (${wide})`);
    await ph.locator(sel('classroom-close')).click();
    r.check(await waitFor(async () => (await pb.count()) === 0), '휴대폰 ✕ = 판 닫기');
    // 휴대폰 ⋮에는 '이 화면 인쇄'가 없다 (P112)
    await ph.locator(sel('more-menu')).click();
    r.check(await waitFor(ph.locator(sel('menu-item', 'backup')), 3000) && (await ph.locator(sel('menu-item', 'print')).count()) === 0, '휴대폰 ⋮ = 인쇄 없음 (P112)');
    await ph.keyboard.press('Escape');
    r.check(e2.length === 0, `휴대폰 화면 오류 없음 ${e2.join(' | ')}`);
    await ph.context().close();
  }
} catch (e) {
  r.check(false, `멈춤: ${e?.message ?? e}`);
} finally {
  await undo.run();
  await browser.close();
  r.done();
  process.exit();
}
