// tools/inspect-two-devices.mjs - P14-6 ■3: 같은 계정의 두 창(= 두 기기)이 같은 것을 함께 고칠 때.
//   npm run emu · npm run seed · npm run dev:emu (켜 둔다) → node tools/inspect-two-devices.mjs
//   1) 메모: A가 글을 고치는 동안 B가 제목을 달아 저장 → A 저장 = A의 글 + B의 제목 (B의 제목을 되돌리지 않는다)
//   2) 메모: 같은 글을 둘 다 고침 → A 저장 때 묻는다 · 아니오 = 적지 않음(서버는 B 글) · 예 = A 글로 덮기
//   3) 수업 칸: A가 손대지 않은 채 연 칸은 B가 바꾼 과목을 따라가고, A가 저장해도 B의 과목을 되돌리지 않는다 (P91-2 - 비고 칸을 없애 과목 한 칸)
//   4) 진도 창(■4): 손대기 전에는 B가 고친 시작일을 따라간다(💾가 켜지지 않는다) · A가 차시를 고치는 동안 B가 시작일 → A 저장 = A의 차시 + B의 시작일 ·
//      같은 차시 목록을 둘 다 고침 → 묻는다 · 아니오 = 적지 않음 · 예 = A 목록으로 덮기
//   5) P22-3: B의 앱이 꺼진 사이 A가 지우고 영구로 지움 → 하루 뒤 B를 열면 사본에서 빠진다 (B는 지운 표시도 받지 못했다)
//   6) P41-1: 휴지통이 그대로면 하루 뒤 견주기가 개수만 묻는다 - 휴지통 문서를 다시 받지 않는다(items 읽기 수)
import { deleteDoc, deleteField, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { emulator, launch, newPage, open, report, restorer, sel, serverUntil, waitFor } from './lib/probe.mjs';

const r = report();
const undo = restorer();
const em = emulator();
const uid = await em.signIn('teacher@example.com');
const sid = `u_${uid}`;
const browser = await launch();
const DAY = '2026-10-14';
const N = 3;
const noteRef = doc(em.db, 'spaces', sid, 'items', 'inspTwoDev');
const dayRef = doc(em.db, 'spaces', sid, 'lessonDays', DAY);
const pgRef = doc(em.db, 'spaces', sid, 'progress', 'inspTwoDevPg');
const read = async (ref) => (await getDoc(ref)).data();

try {
  await setDoc(noteRef, { kind: 'note', date: DAY, text: '두기기 처음 글', labelIds: [], order: 'a0', createdAt: Date.now(), authorId: uid, deletedAt: null, v: 1, updatedAt: serverTimestamp() });
  undo.add(() => deleteDoc(noteRef));
  const before = (await read(dayRef))?.periods?.[N];
  undo.add(() => setDoc(dayRef, { periods: { [N]: before ?? deleteField() }, updatedAt: serverTimestamp(), v: 1 }, { merge: true }));

  const A = await newPage(browser);
  const B = await newPage(browser);
  for (const p of [A, B]) await open(p.page, `#/day/${DAY}`);
  const openNote = (p) => p.page.evaluate(([s, d]) => window.sp5.openWindow('note', { sid: s, date: d, id: 'inspTwoDev', edit: true }), [sid, DAY]);
  const notePanel = (p) => p.page.locator(sel('note-panel', 'edit'));
  const card = (p) => p.page.locator(sel('entry-card', 'inspTwoDev'));

  r.section('메모 - 다른 칸을 함께 고침');
  await openNote(A);
  await openNote(B);
  await waitFor(async () => (await notePanel(A).locator(sel('note-text-input')).inputValue().catch(() => '')) === '두기기 처음 글', 15000);
  await waitFor(async () => (await notePanel(B).locator(sel('note-text-input')).inputValue().catch(() => '')) === '두기기 처음 글', 15000);
  await notePanel(A).locator(sel('note-text-input')).fill('A가 고친 글');
  // B는 날짜 링크만 하나 더 (P35 - 제목 칸이 없어졌다. 예전에는 제목을 달았다)
  const TODAY = await B.page.evaluate(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  await notePanel(B).locator(sel('note-date-add')).click();
  await B.page.locator(sel('picker-today')).click();
  await notePanel(B).locator(sel('note-save')).click();
  await serverUntil(() => read(noteRef), (d) => (d?.dates ?? []).includes(TODAY));
  // A의 사본에 B의 날짜가 들어온 뒤 (A의 칸은 손댄 채라 그대로)
  r.check(await waitFor(async () => (await notePanel(A).locator(sel('note-text-input')).inputValue()) === 'A가 고친 글', 5000), 'B가 날짜를 더해도 A의 칸은 적던 글 그대로');
  await notePanel(A).locator(sel('note-save')).click();
  const n1 = await serverUntil(() => read(noteRef), (d) => d?.text === 'A가 고친 글');
  r.check(n1?.text === 'A가 고친 글' && (n1?.dates ?? []).includes(TODAY), `A 저장 = A의 글 + B의 날짜 (날짜: ${JSON.stringify(n1?.dates ?? n1?.date)})`);
  r.check(A.dialogs.seen.length === 0, '다른 칸만 겹치면 묻지 않는다');

  r.section('메모 - 같은 글을 함께 고침');
  await waitFor(async () => (await notePanel(B).locator(sel('note-text-input')).inputValue()) === 'A가 고친 글', 10000);
  await notePanel(A).locator(sel('note-text-input')).fill('A의 둘째 글');
  await notePanel(B).locator(sel('note-text-input')).fill('B의 글');
  await notePanel(B).locator(sel('note-save')).click();
  await serverUntil(() => read(noteRef), (d) => d?.text === 'B의 글');
  r.check(await waitFor(card(A).filter({ hasText: 'B의 글' }), 10000), 'A 화면 카드에 B의 글이 들어온다');
  A.dialogs.answer = false;
  await notePanel(A).locator(sel('note-save')).click();
  r.check(await waitFor(async () => A.dialogs.seen.some((m) => m.includes('다른 기기에서 이 메모의 글을 바꿨습니다')), 5000), 'A 저장 → "다른 기기에서 이 메모의 글을 바꿨습니다" 묻기');
  await new Promise((res) => setTimeout(res, 1000));
  r.check((await read(noteRef))?.text === 'B의 글', '아니오 = 적지 않는다 (서버는 B의 글)');
  r.check((await notePanel(A).locator(sel('note-text-input')).inputValue()) === 'A의 둘째 글', '아니오 = A의 칸은 적던 글 그대로');
  A.dialogs.answer = true;
  await notePanel(A).locator(sel('note-save')).click();
  const n2 = await serverUntil(() => read(noteRef), (d) => d?.text === 'A의 둘째 글');
  r.check(n2?.text === 'A의 둘째 글' && (n2?.dates ?? []).includes(TODAY), '예 = A의 글로 덮는다 (B가 더한 날짜는 그대로)');
  for (const p of [A, B]) {
    p.dialogs.answer = true;
    await p.page.evaluate(() => window.sp5.closeAllWindows());
  }

  r.section('수업 칸 - 손대지 않은 칸은 다른 기기 고침을 따라간다');
  const openLesson = (p) => p.page.evaluate(([s, d, n]) => window.sp5.openWindow('lesson', { sid: s, date: d, n }), [sid, DAY, N]);
  const lessonPanel = (p) => p.page.locator(sel('lesson-panel', `lesson:${DAY}:${N}`));
  await openLesson(A);
  await openLesson(B);
  await lessonPanel(A).waitFor({ timeout: 15000 });
  await lessonPanel(B).waitFor({ timeout: 15000 });
  await lessonPanel(B).locator(sel('lesson-panel-subject')).fill('B과목');
  await lessonPanel(B).locator(sel('lesson-panel-save')).click();
  await serverUntil(() => read(dayRef), (d) => d?.periods?.[N]?.subject === 'B과목');
  r.check(
    await waitFor(async () => (await A.page.locator(sel('lesson-card', N)).locator('[data-lesson-subject]').first().getAttribute('data-lesson-subject').catch(() => '')) === 'B과목', 10000),
    'A 화면 수업 카드에 B의 과목이 들어온다',
  );
  r.check(await waitFor(async () => (await lessonPanel(A).locator(sel('lesson-panel-subject')).inputValue()) === 'B과목', 10000), 'A의 열린 칸(손대지 않음)도 B의 과목을 따라간다');
  const v0 = (await read(dayRef))?.v;
  await lessonPanel(A).locator(sel('lesson-panel-save')).click();
  await A.page.waitForTimeout(1500);
  const d1 = await read(dayRef);
  r.check(d1?.periods?.[N]?.subject === 'B과목', `A 저장 = B의 과목 그대로 (과목: ${d1?.periods?.[N]?.subject ?? '없음'} · 판 ${v0} → ${d1?.v})`);
  for (const p of [A, B]) await p.page.evaluate(() => window.sp5.closeAllWindows());

  r.section('진도 창 - 손대기 전에는 다른 기기 고침을 따라간다');
  const L = (content) => ({ unit: '1. 점검', no: '', content, page: '', supplies: '' });
  await setDoc(pgRef, { key: '두기기국어', startDate: '2026-09-01', lessons: [L('가'), L('나')], bumps: [], noCount: true, createdAt: Date.now(), authorId: uid, deletedAt: null, v: 1, updatedAt: serverTimestamp() });
  undo.add(() => deleteDoc(pgRef));
  const openPlan = (p) => p.page.evaluate(() => window.sp5.openWindow('progress', { planId: 'inspTwoDevPg', at: Date.now() }));
  const pg = (p) => p.page.locator(sel('progress-window', 'inspTwoDevPg'));
  const start = (p) => pg(p).locator(sel('progress-start'));
  const cell = (p, row) => pg(p).locator(sel('cell', `${row}-2`));
  // 저장 단추는 창 아래줄(본문 상자 밖) - 창 하나만 연 채로 page에서
  const pgSave = (p) => p.page.locator(sel('progress-save'));
  for (const p of [A, B]) {
    await openPlan(p);
    await waitFor(async () => (await start(p).inputValue().catch(() => '')) === '2026-09-01', 15000);
  }
  await start(B).fill('2026-09-08');
  await pgSave(B).click();
  await serverUntil(() => read(pgRef), (d) => d?.startDate === '2026-09-08');
  r.check(await waitFor(async () => (await start(A).inputValue()) === '2026-09-08', 10000), 'A 창의 시작일이 B가 고친 날로 바뀐다 (손대지 않았으면 따라간다)');
  r.check(await pgSave(A).isDisabled(), 'A의 💾는 꺼진 채 (다른 기기 고침은 고친 것이 아니다 - 닫아도 묻지 않는다)');

  r.section('진도 창 - 다른 묶음을 함께 고침');
  const asked = A.dialogs.seen.length;
  await cell(A, 0).fill('가 A');
  await start(B).fill('2026-09-15');
  await pgSave(B).click();
  await serverUntil(() => read(pgRef), (d) => d?.startDate === '2026-09-15');
  r.check(await waitFor(async () => (await start(A).inputValue()) === '2026-09-15', 10000), 'A가 차시를 고치는 중에도 손대지 않은 시작일은 따라간다');
  await pgSave(A).click();
  const p1 = await serverUntil(() => read(pgRef), (d) => d?.lessons?.[0]?.content === '가 A');
  r.check(p1?.startDate === '2026-09-15' && p1?.lessons?.[0]?.content === '가 A', `A 저장 = A의 차시 + B의 시작일 (시작일: ${p1?.startDate})`);
  r.check(A.dialogs.seen.length === asked, '다른 묶음만 겹치면 묻지 않는다');

  r.section('진도 창 - 같은 차시 목록을 함께 고침');
  r.check(await waitFor(async () => (await cell(B, 0).inputValue()) === '가 A', 10000), 'B 창의 차시 목록이 A가 고친 것으로 (손대지 않았으면 따라간다)');
  await cell(A, 1).fill('나 A');
  await cell(B, 1).fill('나 B');
  await pgSave(B).click();
  await serverUntil(() => read(pgRef), (d) => d?.lessons?.[1]?.content === '나 B');
  A.dialogs.answer = false;
  await pgSave(A).click();
  r.check(await waitFor(async () => A.dialogs.seen.some((m) => m.includes('다른 기기에서 이 진도의 차시 목록을 바꿨습니다')), 5000), 'A 저장 → "다른 기기에서 이 진도의 차시 목록을 바꿨습니다" 묻기');
  await new Promise((res) => setTimeout(res, 1000));
  r.check((await read(pgRef))?.lessons?.[1]?.content === '나 B', '아니오 = 적지 않는다 (서버는 B의 목록)');
  r.check((await cell(A, 1).inputValue()) === '나 A', '아니오 = A의 창은 고친 그대로');
  A.dialogs.answer = true;
  await pgSave(A).click();
  const p2 = await serverUntil(() => read(pgRef), (d) => d?.lessons?.[1]?.content === '나 A');
  r.check(p2?.lessons?.[1]?.content === '나 A' && p2?.startDate === '2026-09-15', '예 = A의 목록으로 덮는다 (시작일은 그대로)');
  for (const p of [A, B]) {
    p.dialogs.answer = true;
    await p.page.evaluate(() => window.sp5.closeAllWindows());
  }

  r.section('앱이 꺼진 사이 영구로 지운 메모 (P22-3)');
  const goneRef = doc(em.db, 'spaces', sid, 'items', 'inspOffGone');
  const stayRef = doc(em.db, 'spaces', sid, 'items', 'inspOffStay');
  const memo = (text) => ({ kind: 'note', date: DAY, text, labelIds: [], order: 'a1', createdAt: Date.now(), authorId: uid, deletedAt: null, v: 1, updatedAt: serverTimestamp() });
  await setDoc(goneRef, memo('꺼진 사이 지울 메모'));
  await setDoc(stayRef, memo('꺼진 사이 남는 메모'));
  undo.add(() => deleteDoc(goneRef));
  undo.add(() => deleteDoc(stayRef));
  const memoCard = (page, id) => page.locator(sel('entry-card', id));
  r.check(await waitFor(memoCard(B.page, 'inspOffGone'), 10000), 'B 사본에 메모가 들어온다');
  await B.page.waitForTimeout(1000); // 사본은 뒤따라 적는다
  await B.page.close();
  await setDoc(goneRef, { deletedAt: serverTimestamp(), deletedBy: uid, updatedAt: serverTimestamp() }, { merge: true });
  await A.page.evaluate(() => window.sp5.openWindow('trash'));
  const trashRow = A.page.locator(sel('trash-row', 'journal:inspOffGone'));
  await trashRow.waitFor({ timeout: 10000 });
  await trashRow.locator(sel('trash-purge')).click();
  r.check((await serverUntil(() => read(goneRef), (d) => d === undefined)) === undefined, 'A가 휴지통에서 영구로 지운다');
  const logRef = doc(em.db, 'spaces', sid, 'settings', `purged-${new Date().toISOString().slice(0, 7)}`);
  r.check((await serverUntil(() => read(logRef), (d) => d?.items?.includes('inspOffGone')))?.items?.includes('inspOffGone') === true, '공간에 그달 기록이 남는다');
  const later = await B.ctx.newPage();
  const laterErrors = [];
  later.on('pageerror', (e) => laterErrors.push(String(e)));
  await later.clock.setFixedTime(Date.now() + 25 * 3600 * 1000);
  await open(later, `#/day/${DAY}`);
  r.check(await waitFor(memoCard(later, 'inspOffStay'), 10000), '하루 뒤 B를 열면 남은 메모가 보인다');
  r.check(await waitFor(async () => (await memoCard(later, 'inspOffGone').count()) === 0, 10000), '영구로 지운 메모는 B 사본에서 빠진다');
  await later.waitForTimeout(1000);
  await later.reload();
  await later.locator(sel('session', 'signed-in')).waitFor({ timeout: 20000 });
  await memoCard(later, 'inspOffStay').waitFor({ timeout: 10000 });
  r.check((await memoCard(later, 'inspOffGone').count()) === 0, '다시 열어도 되살아나지 않는다 (사본에서도 지웠다)');

  r.section('휴지통이 그대로면 하루 뒤에 휴지통 문서를 다시 받지 않는다 (P41-1 개수 먼저)');
  // 휴지통 K개를 B 사본에 받게 하고 닫는다 → 하루 더 뒤에 열면 견주기가 개수만 묻는다(예전에는 휴지통 문서를 모두 받아 items 읽기가 K개 더 많았다)
  const K = 30;
  const dietRefs = Array.from({ length: K }, (_, i) => doc(em.db, 'spaces', sid, 'items', `inspTrashDiet${i}`));
  await Promise.all(dietRefs.map((ref, i) => setDoc(ref, { ...memo(`휴지통 다이어트 ${i}`), deletedAt: serverTimestamp(), deletedBy: uid })));
  undo.add(() => Promise.all(dietRefs.map((ref) => deleteDoc(ref))));
  await later.evaluate(() => window.sp5.openWindow('trash'));
  r.check(await waitFor(later.locator(sel('trash-row', `journal:inspTrashDiet${K - 1}`)), 10000), `B 사본에 휴지통 ${K}개가 들어온다`);
  await later.waitForTimeout(1000); // 사본은 뒤따라 적는다
  await later.close();
  const later2 = await B.ctx.newPage();
  later2.on('pageerror', (e) => laterErrors.push(String(e)));
  const dayAfter = Date.now() + 50 * 3600 * 1000;
  await later2.clock.setFixedTime(dayAfter);
  await open(later2, `#/day/${DAY}`);
  const prunedAt = () =>
    later2.evaluate(async ([u, s]) => {
      const m = await import(window.__appModule('/src/data/mirror/db.ts'));
      const d = await m.openMirrorDb(u, () => {});
      try {
        return (await d.load(s, 'items')).meta.prunedAt;
      } finally {
        d.close();
      }
    }, [uid, sid]);
  r.check(await waitFor(async () => (await prunedAt()) >= dayAfter - 60_000, 15000), '하루 뒤 열면 지운 항목을 견준다 (견준 때가 옮겨진다)');
  const reads = await later2.evaluate(() => window.__sp5Reads?.items ?? 0);
  // 구독 겹침(1분)으로 방금 심은 K개는 다시 온다 - 견주기가 목록을 받았다면 그 위에 휴지통 전체(K개 넘게)가 더해진다
  r.check(reads < K + 15, `items 읽기 ${reads} < ${K + 15} (휴지통 목록을 받지 않았다 - 예전이면 ${2 * K} 넘게)`);
  await later2.close();
  r.check(A.errors.length === 0 && B.errors.length === 0 && laterErrors.length === 0, `화면 오류 없음 ${[...A.errors, ...B.errors, ...laterErrors].join(' | ')}`);
} catch (e) {
  r.bad(`점검이 멈췄다: ${e?.stack ?? e}`);
} finally {
  await undo.run();
  await browser.close();
  r.done();
  process.exit();
}
