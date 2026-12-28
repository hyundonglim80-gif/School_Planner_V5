// tools/inspect-links.mjs - P4-3: 링크 연결·보기를 실제 크롬에서 본다.
//   1) 가져온 V4 링크처럼 양쪽에 linkIds를 심은 일정·기록 → 카드마다 🔗 1, 누르면 📑 연결된 데이터(지금 내용·표), 수업 링크·찾을 수 없는 항목.
//   2) 일정 칸 🔗 연결 = 그 일정에 이을 새 메모 칸(P110 - 저장하면 곧바로 양쪽에) · 칸 위 기존 것 고르기 📌 · 📝 · 🏫 → 연결 창이 그 탭으로 → 담고 연결 저장 = 양쪽 linkIds 한 묶음(서버 문서 둘) → 창이 닫힌다.
//   3) '+ 새 메모 만들어 연결' → 같은 쓰는 칸 → 처음 저장하면 곧바로 잇는다(P28-1) - 🛒가 비면 연결 창이 닫히고, 담아 둔 것이 있으면 그대로.
//   4) 📑의 🗑️ = 양쪽에서 끊기 → 안내의 되돌리기 = 다시 이어진다. 📌 이동 = 그날 하루 화면, ✏️ 수정 = 쓰는 칸.
//   5) 새 메모 칸의 🔗 연결 = 먼저 저장(수정 칸이 된다) → 그 메모에 이을 새 메모 칸. 다른 항목의 📑은 탭으로 쌓인다.
//   6) P10-4: 그날 일정·수업 칸에 이은 메모가 그날 '메모' 칸에 한 번씩 (📌·🏫 표시, ▲▼ 없음) - 제 날짜 칸에는 표시 없이.
//   8) P110: 창 위치 '팝업창'이면 이을 새 메모 칸도 팝업창 - 거기서 저장해도 이어지고, 기존 것 고르기 = 연결 창이 제 팝업창으로(빈 메모 팝업창은 닫힌다).
//   7) P11-1: 메모에서 연 연결 창의 📘 진도표 탭 - 그 차시를 하는 날로 찾고, 저장 = 진도 쪽 그 행에만(점검 시간표 insp_lkt·진도 insp_lkp를 심고 끝에 지운다).
//
//   npm run emu · npm run dev:emu (켜 둔다) → node tools/inspect-links.mjs
// 에뮬레이터 teacher 계정의 개인 공간에 점검 항목(insp_lk…)을 심고 끝에 지운다.
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc } from 'firebase/firestore';
import { emulator, hashOf, launch, newPage, open, report, restorer, sel, serverUntil, waitFor } from './lib/probe.mjs';

const r = report();
const em = emulator();
const uid = await em.signIn('teacher@example.com');
const sid = `u_${uid}`;
const undo = restorer();
const browser = await launch();

const DAY = '2026-10-08';
const itemRef = (id) => doc(em.db, 'spaces', sid, 'items', id);
const read = async (id) => {
  const s = await getDoc(itemRef(id));
  return s.exists() ? s.data() : null;
};
const startedAt = Date.now();
const stamp = { deletedAt: null, updatedAt: serverTimestamp(), v: 1, createdAt: startedAt, authorId: uid };
const ITEMS = {
  insp_lke: { kind: 'event', date: DAY, text: '점검링크 학부모 상담', labelIds: [], order: 'Zz1', linkIds: ['insp_lkj', `lesson:${DAY}:3`, 'insp_lk_gone'] },
  insp_lkj: { kind: 'note', date: DAY, text: '점검링크 상담 기록', labelIds: [], order: 'Zz1', linkIds: ['insp_lke'], tables: [{ id: 'tb1', rows: [{ cells: [{ v: '이름' }, { v: '내용' }] }], createdAt: 1 }] },
  insp_lkk: { kind: 'note', date: '2026-10-07', text: '점검링크 어제 기록', labelIds: [], order: 'Zz2' },
  // P10-4: 다른 날 메모를 이은 일정 · 수업 칸(3교시)에 이은 날짜 없는 메모
  insp_lkf: { kind: 'event', date: DAY, text: '점검링크 체험학습 준비', labelIds: [], order: 'Zz2', linkIds: ['insp_lkm'] },
  insp_lkm: { kind: 'note', date: '2026-10-01', text: '점검링크 체험학습 메모', labelIds: [], order: 'Zz3', linkIds: ['insp_lkf'] },
  insp_lkn: { kind: 'note', date: null, text: '점검링크 수업 메모', labelIds: [], order: 'Zz4', linkIds: [`lesson:${DAY}:3`] },
};
const lessonDayRef = doc(em.db, 'spaces', sid, 'lessonDays', DAY);
// ESC로 오른쪽 칸을 닫고 정말 닫혔나까지 기다린다: 칸은 곧바로 사라지지만 앱이 세운 뒤로가기 표지판을 걷는 history.back()은 뒤에 온다.
// 그 사이 새 칸을 열면 늦게 온 뒤로가기를 사용자의 뒤로가기로 읽어 새 칸을 닫는다(P54-3 - '링크 추가' 묶음이 일정 칸을 못 열고 30초 멈춤, P54-2 ⑧도 같은 꼴).
const escClose = async (page) => {
  await page.keyboard.press('Escape');
  await waitFor(async () => (await page.locator(sel('side-tab')).count()) === 0 && (await page.evaluate(() => !window.history.state?.sp5Sign)), 5000);
};
const madeHere = async () => {
  const snap = await getDocs(collection(em.db, 'spaces', sid, 'items'));
  return snap.docs.filter((d) => (d.data().createdAt ?? 0) >= startedAt && String(d.data().text).includes('점검링크') && !d.id.startsWith('insp_'));
};

try {
  for (const [id, data] of Object.entries(ITEMS)) {
    await setDoc(itemRef(id), { ...data, ...stamp });
    undo.add(() => deleteDoc(itemRef(id)));
  }
  undo.add(async () => {
    for (const d of await madeHere()) await deleteDoc(d.ref);
  });
  // 그날 3교시에 메모 잇기 (수업 쪽 linkIds) - 끝에 그 칸을 되돌린다
  const dayBefore = await getDoc(lessonDayRef);
  const p3 = dayBefore.data()?.periods?.['3'] ?? {};
  await setDoc(
    lessonDayRef,
    { periods: { 3: { ...p3, linkIds: [...(p3.linkIds ?? []), 'insp_lkn'] } }, updatedAt: serverTimestamp(), v: (dayBefore.data()?.v ?? 0) + 1 },
    { merge: true },
  );
  undo.add(async () => {
    if (!dayBefore.exists()) return deleteDoc(lessonDayRef);
    await setDoc(lessonDayRef, { ...dayBefore.data(), updatedAt: serverTimestamp(), v: (dayBefore.data()?.v ?? 0) + 2 });
  });

  const { page, errors } = await newPage(browser);
  await open(page, `#/day/${DAY}`);
  const evCard = page.locator(sel('event-card', 'insp_lke'));
  const jrCard = page.locator(sel('entry-card', 'insp_lkj'));
  const viewer = (id) => page.locator(sel('link-viewer', id));

  r.section('가져온 링크 보기');
  r.check(await waitFor(evCard, 8000), '일정 카드');
  r.check((await evCard.locator(sel('event-links')).getAttribute('data-event-links')) === '3', '일정 카드 🔗 3');
  r.check((await jrCard.locator(sel('entry-links')).getAttribute('data-entry-links')) === '1', '기록 카드 🔗 1');
  await evCard.locator(sel('event-links')).click();
  r.check(await waitFor(viewer('insp_lke')), '🔗 누르기 = 📑 연결된 데이터');
  const kinds = await viewer('insp_lke').locator(sel('link-row')).evaluateAll((els) => els.map((e) => e.dataset.linkKind).join(','));
  r.check(kinds === 'note,lesson,missing', `메모·수업·찾을 수 없는 항목 (${kinds})`);
  r.check((await viewer('insp_lke').locator(`${sel('link-row', 'insp_lkj')} ${sel('link-text')}`).textContent()) === '점검링크 상담 기록', '이은 기록의 지금 글');
  r.check((await viewer('insp_lke').locator(`${sel('link-row', 'insp_lkj')} ${sel('entry-table')}`).count()) === 1, '이은 기록의 표');
  await jrCard.locator(sel('entry-links')).click();
  r.check(await waitFor(viewer('insp_lkj')), '다른 항목의 📑 = 새 탭');
  r.check((await page.locator(sel('side-tab')).count()) === 2, '탭 둘');
  await evCard.locator(sel('event-links')).click();
  r.check((await page.locator(sel('side-tab')).count()) === 2 && (await viewer('insp_lke').isVisible()), '같은 항목이면 그 탭을 보인다');

  r.section('🗑️ 끊기·되돌리기');
  await viewer('insp_lke').locator(sel('link-unlink', 'insp_lkj')).click();
  const cut = await serverUntil(async () => [await read('insp_lke'), await read('insp_lkj')], ([e, j]) => !e?.linkIds?.includes('insp_lkj') && !j?.linkIds);
  r.check(!cut[0]?.linkIds?.includes('insp_lkj') && cut[0]?.linkIds?.length === 2, '일정 쪽에서 빠졌다 (수업·없는 항목은 그대로)');
  r.check(cut[1] && !cut[1].linkIds && !cut[1].deletedAt, '기록 쪽도 빠지고 기록은 그대로');
  await page.locator(sel('toast')).filter({ hasText: '연결을 끊었습니다' }).locator('[data-toast-action="되돌리기"]').click();
  const back = await serverUntil(async () => [await read('insp_lke'), await read('insp_lkj')], ([e, j]) => e?.linkIds?.includes('insp_lkj') && j?.linkIds?.includes('insp_lke'));
  r.check(back[0]?.linkIds?.includes('insp_lkj') && back[1]?.linkIds?.includes('insp_lke'), '되돌리기 = 양쪽 다시 이어진다');
  await escClose(page);

  r.section('🔗 연결 = 이을 새 메모 칸 (P110)');
  /** 🔗 연결로 연 새 메모 칸 (잇는 항목마다 하나) → 기존 것 고르기 = 연결 창을 그 탭으로 */
  const linkNote = (id) => page.locator(sel('note-panel', 'new')).filter({ has: page.locator(sel('note-link-to', id)) });
  const pickExisting = async (id, tab) => {
    await waitFor(linkNote(id), 8000);
    await linkNote(id).locator(sel('note-link-pick', tab)).click();
  };
  await evCard.locator(sel('event-text')).click({ force: true });
  await waitFor(page.locator(sel('event-panel', 'edit')), 8000);
  await page.locator(sel('event-link-add')).click();
  r.check(await waitFor(linkNote('insp_lke'), 8000), '🔗 연결 = 새 메모 칸 (연결 창이 아니라)');
  r.check((await page.locator(sel('linker')).count()) === 0, '연결 창은 아직 열지 않는다');
  r.check((await linkNote('insp_lke').locator(sel('note-link-to-name')).textContent()).includes('점검링크 학부모 상담'), '무엇에 잇는지 적혀 있다');
  r.check((await linkNote('insp_lke').getAttribute('data-note-dates')) === DAY, '그 일정의 날짜가 달려 있다');
  r.check(
    (await linkNote('insp_lke').locator(sel('note-link-pick')).evaluateAll((els) => els.map((e) => e.dataset.noteLinkPick).join(','))) === 'event,note,lesson',
    '기존 것 고르기 = 일정·메모·수업',
  );
  await waitFor(() => linkNote('insp_lke').locator(sel('note-text-input')).evaluate((el) => el === document.activeElement));
  await page.keyboard.type('점검링크 곧바로 적은 메모');
  await page.keyboard.press('Control+s');
  const directPanel = page.locator(sel('note-panel', 'edit'));
  r.check(await waitFor(directPanel, 8000), '저장 → 수정 칸');
  const directId = await directPanel.getAttribute('data-note-id');
  const direct = await serverUntil(async () => [await read('insp_lke'), await read(directId)], ([e, m]) => e?.linkIds?.includes(directId) && m?.linkIds?.includes('insp_lke'));
  r.check(direct[0]?.linkIds?.includes(directId) && direct[1]?.linkIds?.[0] === 'insp_lke', '서버: 저장 한 번에 양쪽이 이어졌다');
  r.check((await page.locator(sel('note-link-to')).count()) === 0, '저장한 뒤에는 이을 것 띠가 없다');
  // 뒤 묶음의 개수를 그대로 두려고 연결만 되돌린다 (메모는 남는다)
  await page.locator(sel('toast')).filter({ hasText: '새 메모를 저장하고 연결했습니다' }).last().locator('[data-toast-action="되돌리기"]').click();
  const undone = await serverUntil(async () => [await read('insp_lke'), await read(directId)], ([e, m]) => !e?.linkIds?.includes(directId) && !m?.linkIds?.length);
  r.check(!undone[0]?.linkIds?.includes(directId) && undone[1] && !undone[1].deletedAt, '되돌리기 = 연결만 풀리고 메모는 그대로');
  // 적던 글이 있으면 기존 것을 골라도 메모 칸은 남는다
  await escClose(page);
  await evCard.locator(sel('event-text')).click({ force: true });
  await waitFor(page.locator(sel('event-panel', 'edit')), 8000);
  await page.locator(sel('event-link-add')).click();
  await waitFor(linkNote('insp_lke'), 8000);
  await linkNote('insp_lke').locator(sel('note-text-input')).fill('점검링크 적던 글');
  await pickExisting('insp_lke', 'lesson');
  r.check(await waitFor(page.locator(sel('linker', 'insp_lke')), 8000), '🏫 수업 = 연결 창');
  r.check((await page.locator(sel('linker-tab', 'lesson')).getAttribute('aria-pressed')) === 'true', '누른 단추의 탭(수업)으로 열린다');
  r.check((await linkNote('insp_lke').count()) === 1, '적던 메모 칸은 그대로 남는다');
  // 이미 열린 연결 창도 다시 누른 단추의 탭으로 (메모 칸 탭으로 돌아가 📌 일정)
  await page.locator(sel('side-tab')).filter({ hasText: '새 메모' }).locator('button').first().click();
  await pickExisting('insp_lke', 'event');
  r.check(await waitFor(async () => (await page.locator(sel('linker-tab', 'event')).getAttribute('aria-pressed')) === 'true'), '열려 있던 연결 창이 📌 일정 탭으로');
  await page.locator(sel('side-tab')).filter({ hasText: '새 메모' }).locator('button').first().click();
  await linkNote('insp_lke').locator(sel('note-text-input')).fill('');
  await escClose(page);

  r.section('🔗 연결 → 📝 메모 → 연결 창 → 저장');
  await evCard.locator(sel('event-text')).click({ force: true }); // 일정 글을 누르면 수정 칸 (카드 ✏️는 #200에 뺐다)
  const evPanel = page.locator(sel('event-panel', 'edit'));
  await waitFor(evPanel, 8000);
  r.check((await evPanel.locator(sel('event-links-open')).getAttribute('data-event-links-open')) === '3', '일정 칸에 📑 연결 3개');
  await evPanel.locator(sel('event-link-add')).click();
  await pickExisting('insp_lke', 'note');
  const linker = page.locator(sel('linker', 'insp_lke'));
  r.check(await waitFor(linker), '연결 창');
  r.check((await linker.locator(sel('linker-tab', 'note')).getAttribute('aria-pressed')) === 'true', '📝 메모 탭으로');
  r.check(await waitFor(async () => (await linkNote('insp_lke').count()) === 0), '빈 새 메모 칸은 닫혔다');
  r.check((await linker.locator(sel('linker-item', 'insp_lkj')).isDisabled()) && (await linker.locator(sel('linker-item', 'insp_lkj')).textContent()).includes('연결됨'), '메모 탭 - 이미 이은 메모는 연결됨');
  await linker.locator(sel('linker-keyword')).fill('어제');
  await linker.locator(sel('linker-item', 'insp_lkk')).click();
  r.check((await linker.locator(sel('linker-picked', 'insp_lkk')).count()) === 1, '🛒에 담긴다');

  r.check((await linker.locator(sel('linker-tab')).evaluateAll((els) => els.map((e) => e.dataset.linkerTab).join(','))) === 'event,note,lesson', '탭 = 일정·메모·수업 (기록 탭 없음)');

  r.section("'+ 새 메모 만들어 연결' - 저장하면 곧바로 잇는다 (P28-1, 🛒에 담아 둔 것이 있을 때)");
  await linker.locator(sel('linker-new', 'note')).click();
  const newPanel = page.locator(sel('note-panel', 'new'));
  r.check(await waitFor(newPanel), '같은 쓰는 칸(새 메모)이 열린다');
  await waitFor(() => newPanel.locator(sel('note-text-input')).evaluate((el) => el === document.activeElement));
  await page.keyboard.type('점검링크 새로 만든 메모');
  await page.keyboard.press('Control+s');
  const madePanel = page.locator(sel('note-panel', 'edit'));
  r.check(await waitFor(madePanel, 8000), '저장 → 수정 칸');
  const madeId = await madePanel.getAttribute('data-note-id');
  const madeLinked = await serverUntil(async () => [await read('insp_lke'), await read(madeId)], ([e, m]) => e?.linkIds?.includes(madeId) && m?.linkIds?.includes('insp_lke'));
  r.check(madeLinked[0]?.linkIds?.includes(madeId) && madeLinked[1]?.linkIds?.[0] === 'insp_lke', "서버: '연결 저장' 없이 양쪽에 이어졌다");
  r.check(!madeLinked[0]?.linkIds?.includes('insp_lkk'), '담아 둔 어제 기록은 아직 (연결 저장을 기다린다)');
  r.check(await waitFor(page.locator(sel('toast')).filter({ hasText: "새 메모를 저장하고 연결했습니다. 담아 둔 1개는 '연결 저장'" })), '안내 = 저장하고 연결 + 담아 둔 것');
  await page.locator(sel('side-tab')).filter({ hasText: '데이터 연결하기' }).locator('button').first().click();
  r.check(await waitFor(linker.locator(sel('linker-picked', 'insp_lkk'))), '연결 창은 그대로 - 🛒에 어제 기록');
  r.check((await linker.locator(sel('linker-picked', madeId)).count()) === 0, '만든 메모는 🛒에 없다 (이미 이었다)');
  await page.locator(sel('linker-save')).click(); // 저장 단추는 창 아랫단 (data-linker 밖)
  const saved = await serverUntil(async () => [await read('insp_lke'), await read('insp_lkk'), await read(madeId)], ([e, k, m]) => e?.linkIds?.includes('insp_lkk') && e?.linkIds?.includes(madeId) && k?.linkIds && m?.linkIds);
  r.check(saved[0]?.linkIds?.includes('insp_lkk') && saved[0]?.linkIds?.includes(madeId), '서버: 일정 쪽에 둘');
  r.check(saved[1]?.linkIds?.[0] === 'insp_lke' && saved[2]?.linkIds?.[0] === 'insp_lke', '서버: 상대 쪽에도 일정');
  r.check(await waitFor(async () => (await linker.count()) === 0), '연결 저장하면 창이 닫힌다');
  r.check(await waitFor(async () => (await evCard.locator(sel('event-links')).getAttribute('data-event-links')) === '5'), '일정 카드 🔗 5');

  r.section("'+ 새 메모 만들어 연결' - 🛒가 비어 있으면 저장과 함께 연결 창이 닫힌다");
  await escClose(page); // 닫히는 움직임이 끝난 뒤 다시 연다 (닫히는 칸의 단추를 누르면 놓친다)
  await evCard.locator(sel('event-text')).click({ force: true });
  await waitFor(evPanel, 8000);
  await evPanel.locator(sel('event-link-add')).click();
  await pickExisting('insp_lke', 'note');
  r.check(await waitFor(linker), '연결 창');
  await linker.locator(sel('linker-new', 'note')).click();
  r.check(await waitFor(newPanel), '새 메모 칸');
  await waitFor(() => newPanel.locator(sel('note-text-input')).evaluate((el) => el === document.activeElement));
  await page.keyboard.type('점검링크 둘째 새 메모');
  await page.keyboard.press('Control+s');
  r.check(await waitFor(madePanel, 8000), '저장 → 수정 칸');
  const made2 = await madePanel.getAttribute('data-note-id');
  const linked2 = await serverUntil(async () => [await read('insp_lke'), await read(made2)], ([e, m]) => e?.linkIds?.includes(made2) && m?.linkIds?.includes('insp_lke'));
  r.check(linked2[0]?.linkIds?.includes(made2) && linked2[1]?.linkIds?.[0] === 'insp_lke', '서버: 곧바로 양쪽에');
  r.check(await waitFor(async () => (await linker.count()) === 0), '연결 창은 닫혔다 (할 일이 끝남)');
  r.check(await waitFor(async () => (await page.locator(sel('note-panel', 'edit')).count()) === 1), '메모 칸은 그대로 (이어 쓸 수 있다)');
  r.check(await waitFor(page.locator(sel('toast')).filter({ hasText: '새 메모를 저장하고 연결했습니다' }).last()), '안내');
  r.check(await waitFor(async () => (await evCard.locator(sel('event-links')).getAttribute('data-event-links')) === '6'), '일정 카드 🔗 6');
  // 되돌리기 = 연결만 풀린다 (메모는 남는다)
  await page.locator(sel('toast')).filter({ hasText: '새 메모를 저장하고 연결했습니다' }).last().locator('[data-toast-action="되돌리기"]').click();
  const unlinked2 = await serverUntil(async () => [await read('insp_lke'), await read(made2)], ([e, m]) => !e?.linkIds?.includes(made2) && !m?.linkIds?.length);
  r.check(!unlinked2[0]?.linkIds?.includes(made2) && unlinked2[1] && !unlinked2[1].deletedAt, '되돌리기 = 연결만 풀리고 메모는 그대로');

  r.section('📌 이동·✏️ 수정');
  await escClose(page);
  await page.goto(page.url().replace(/#.*$/, '#/day/2026-10-07'));
  await page.locator(sel('entry-card', 'insp_lkk')).locator(sel('entry-links')).click();
  r.check(await waitFor(viewer('insp_lkk')), '어제 기록의 📑');
  await viewer('insp_lkk').locator(sel('link-move', 'insp_lke')).click();
  r.check(await waitFor(async () => hashOf(page) === `#/day/${DAY}`), `📌 이동 = 그날 하루 화면 (${hashOf(page)})`);
  await viewer('insp_lkk').locator(sel('link-edit', 'insp_lke')).click();
  r.check(await waitFor(page.locator(sel('event-panel', 'edit'))), '✏️ 수정 = 일정 칸');
  await escClose(page);

  r.section('새 메모 칸의 🔗 연결');
  await page.goto(page.url().replace(/#.*$/, '#/memo'));
  await page.locator(sel('memo-new')).click();
  const memoPanel = page.locator(sel('note-panel'));
  await waitFor(memoPanel);
  await waitFor(() => memoPanel.locator(sel('note-text-input')).evaluate((el) => el === document.activeElement));
  await page.keyboard.type('점검링크 메모');
  // 메모 화면 + 새 메모 = 📅 날짜에 오늘을 미리 (12-11)
  const preDate = await memoPanel.getAttribute('data-note-dates');
  await memoPanel.locator(sel('note-link-add')).click();
  const savedPanel = page.locator(sel('note-panel', 'edit'));
  r.check(await waitFor(async () => (await savedPanel.count()) === 1, 8000), '먼저 저장된다 (수정 칸)');
  const memoId = await savedPanel.getAttribute('data-note-id');
  r.check(await waitFor(linkNote(memoId), 8000), '그 메모에 이을 새 메모 칸');
  r.check(!!preDate && (await read(memoId))?.date === preDate, `서버: 오늘에 이은 메모 (${preDate})`);
  await escClose(page);

  r.section("그날 '메모' 칸에 이은 메모 (P10-4)");
  await page.goto(page.url().replace(/#.*$/, `#/day/${DAY}`));
  const journal = page.locator(sel('day-journal', DAY));
  const inJournal = (id) => journal.locator(sel('entry-card', id));
  r.check(await waitFor(inJournal('insp_lkm'), 8000), '일정에 이은 다른 날 메모가 그날 칸에');
  r.check((await inJournal('insp_lkm').locator(sel('entry-from')).count()) === 0, '이은 곳 표시는 카드에 없음 (연결 창에서 본다)');
  r.check(await waitFor(inJournal('insp_lkn')), '3교시에 이은 날짜 없는 메모도');
  r.check((await inJournal('insp_lkn').locator(sel('entry-from')).count()) === 0, '🏫 표시도 카드에 없음');
  r.check((await inJournal('insp_lkj').count()) === 1, '날짜 링크 + 일정에 이은 메모는 한 번만');
  r.check((await inJournal('insp_lkj').locator(sel('entry-from')).count()) === 0, '그 메모에도 카드 표시 없음');
  r.check(await inJournal('insp_lkm').locator(sel('entry-up')).isDisabled(), '이은 것으로만 온 메모는 ▲▼ 없음');
  const count = Number(await journal.locator(sel('journal-count')).getAttribute('data-journal-count'));
  r.check(count === (await journal.locator(sel('entry-card')).count()), `머리줄 수 = 카드 수 (${count})`);
  await inJournal('insp_lkm').hover();
  await inJournal('insp_lkm').locator(sel('entry-link-add')).click();
  r.check(await waitFor(linkNote('insp_lkm'), 8000), '메모 카드 🔗 (마우스를 올리면) = 그 메모에 이을 새 메모 칸');
  await pickExisting('insp_lkm', 'event');
  r.check(await waitFor(page.locator(sel('linker', 'insp_lkm'))), '📌 일정 = 그 메모의 연결 창');

  r.section('메모 → 연결 창 📘 진도표 탭 (P11-1)');
  // 점검 시간표(월~금 1교시 - 늦게 시작해 이긴다)와 그 과목의 점검 진도를 심는다 - 9/24부터 세면 ±1주일(9/24~10/8) 안에 차시가 든다
  const subject = '점검링크과목';
  const ttRef = doc(em.db, 'spaces', sid, 'timetables', 'insp_lkt');
  const week = Object.fromEntries(['1', '2', '3', '4', '5'].map((d) => [d, { 1: subject }]));
  await setDoc(ttRef, { name: '점검링크 시간표', from: '2026-09-23', to: '2027-02-28', grid: week, ...stamp });
  undo.add(() => deleteDoc(ttRef));
  const planRef = doc(em.db, 'spaces', sid, 'progress', 'insp_lkp');
  const rowOf = (n) => ({ unit: '점검 단원', no: '', content: `점검링크 차시 ${n}`, page: '', supplies: '' });
  await setDoc(planRef, { key: subject, startDate: '2026-09-24', lessons: Array.from({ length: 12 }, (_, i) => rowOf(i + 1)), bumps: [], ...stamp });
  undo.add(() => deleteDoc(planRef));
  const lk = page.locator(sel('linker', 'insp_lkm'));
  r.check(
    (await lk.locator(sel('linker-tab')).evaluateAll((els) => els.map((e) => e.dataset.linkerTab).join(','))) === 'event,note,lesson,progress',
    '메모에서 열면 탭 = 일정·메모·수업·📘 진도표 (일정에서는 없다)',
  );
  await lk.locator(sel('linker-tab', 'progress')).click();
  r.check(await waitFor(lk.locator(sel('linker-plan', 'insp_lkp')), 8000), '라벨 칩 대신 진도 칩');
  await lk.locator(sel('linker-plan', 'insp_lkp')).click();
  const pItem = lk.locator('[data-linker-item^="progress:insp_lkp:"]');
  r.check(await waitFor(pItem.first(), 8000), '그 차시를 하는 날(±1주일)로 찾은 진도 차시');
  const pid = await pItem.first().getAttribute('data-linker-item');
  r.check(((await pItem.first().textContent()) ?? '').includes('점검링크 차시'), `차시 이름 (${(await pItem.first().textContent())?.trim()})`);
  await pItem.first().click();
  r.check((await lk.locator(sel('linker-picked', pid)).count()) === 1, '🛒에 담긴다');
  await page.locator(sel('linker-save')).click();
  const pRow = Number(pid.split(':')[2]);
  const linkedPlan = await serverUntil(async () => (await getDoc(planRef)).data(), (d) => !!d?.lessons?.[pRow]?.linkIds?.includes('insp_lkm'));
  r.check(!!linkedPlan?.lessons?.[pRow]?.linkIds?.includes('insp_lkm'), '연결 저장 = 진도 쪽 그 행 linkIds');
  r.check(linkedPlan?.lessons?.filter((l) => l.linkIds).length === 1, '다른 행은 그대로');
  r.check(!((await read('insp_lkm'))?.linkIds ?? []).some((x) => x.startsWith('progress:')), '메모 문서에는 적지 않는다 (P10-4 규칙)');
  r.check(await waitFor(async () => (await lk.count()) === 0), '창이 닫힌다');
  await inJournal('insp_lkm').hover();
  await inJournal('insp_lkm').locator(sel('entry-link-add')).click();
  await pickExisting('insp_lkm', 'note');
  await lk.locator(sel('linker-tab', 'progress')).click();
  r.check(await waitFor(async () => (await lk.locator(sel('linker-item', pid)).count()) === 1 && (await lk.locator(sel('linker-item', pid)).isDisabled())), '다시 열면 그 차시는 연결됨');
  await escClose(page);
  await page.goto(page.url().replace(/#.*$/, '#/day/2026-10-01'));
  const own = page.locator(`${sel('day-journal', '2026-10-01')} ${sel('entry-card', 'insp_lkm')}`);
  r.check(await waitFor(own), '제 날짜 칸에도');
  r.check((await own.locator(sel('entry-from')).count()) === 0, '제 날짜 칸에는 표시 없음');

  r.section('환경설정 🔗 연결을 누르면 (12-28)');
  const commonRef = doc(em.db, 'spaces', sid, 'settings', 'common');
  const commonBefore = await getDoc(commonRef);
  undo.add(() => (commonBefore.exists() ? setDoc(commonRef, commonBefore.data()) : deleteDoc(commonRef)));
  /** 환경설정 화면 배치 탭 '연결을 누르면' 줄에서 고르기 → 서버 계정 설정까지 */
  const pickFirst = async (v) => {
    await page.evaluate(() => window.sp5.openWindow('settings', { tab: 'layout', section: 'linkFirst' }));
    await waitFor(page.locator(sel('choice', `linkFirst:${v}`)), 8000);
    await page.locator(sel('choice', `linkFirst:${v}`)).click();
    // 처음 값(새 메모)은 계정 문서에 적지 않을 수 있다 - 빈 값 = 새 메모
    const got = await serverUntil(async () => (await getDoc(commonRef)).data(), (d) => (d?.linkFirst ?? 'note') === v);
    await escClose(page);
    return (got?.linkFirst ?? 'note') === v;
  };
  await page.goto(page.url().replace(/#.*$/, `#/day/${DAY}`));
  await waitFor(jrCard, 10000);
  r.check(await pickFirst('event'), "화면 배치 탭 '새 일정' = 계정에 적힌다");
  const linkEvent = (id) => page.locator(sel('event-panel', 'new')).filter({ has: page.locator(sel('note-link-to', id)) });
  await jrCard.hover();
  await jrCard.locator(sel('entry-link-add')).click();
  r.check(await waitFor(linkEvent('insp_lkj'), 8000), "'새 일정' = 그 메모에 이을 새 일정 칸");
  r.check((await linkEvent('insp_lkj').locator(sel('note-link-to')).getAttribute('data-link-to-here')) === 'event', '띠 = 일정 칸의 것');
  r.check((await linkEvent('insp_lkj').locator(sel('link-to-new', 'note')).count()) === 1, "띠에 '📝 새 메모'로 바꾸기");
  await linkEvent('insp_lkj').locator(sel('event-text-input')).fill('점검링크 이어 만든 일정');
  await linkEvent('insp_lkj').locator(sel('event-text-input')).press('Control+s');
  const evSaved = page.locator(sel('event-panel', 'edit'));
  r.check(await waitFor(evSaved, 8000), '저장 → 일정 수정 칸');
  const newEvId = await evSaved.getAttribute('data-event-id');
  const evLinked = await serverUntil(async () => [await read('insp_lkj'), await read(newEvId)], ([m, e]) => m?.linkIds?.includes(newEvId) && e?.linkIds?.includes('insp_lkj'));
  r.check(evLinked[0]?.linkIds?.includes(newEvId) && evLinked[1]?.linkIds?.[0] === 'insp_lkj', '서버: 새 일정과 메모가 양쪽으로 이어졌다');
  r.check(evLinked[1]?.kind === 'event' && evLinked[1]?.date === DAY, `새 일정 날짜 = 그 메모의 날짜 (${evLinked[1]?.date})`);
  await page.locator(sel('toast')).filter({ hasText: '새 일정을 저장하고 연결했습니다' }).last().locator('[data-toast-action="되돌리기"]').click();
  await serverUntil(async () => read('insp_lkj'), (m) => !m?.linkIds?.includes(newEvId));
  await escClose(page);
  // 일정 칸 띠의 📝 새 메모 = 같은 항목에 이을 새 메모 칸으로 (빈 일정 칸은 닫힌다)
  await jrCard.hover();
  await jrCard.locator(sel('entry-link-add')).click();
  await waitFor(linkEvent('insp_lkj'), 8000);
  await linkEvent('insp_lkj').locator(sel('link-to-new', 'note')).click();
  r.check(await waitFor(linkNote('insp_lkj'), 8000), "📝 새 메모 = 같은 메모에 이을 새 메모 칸");
  r.check(await waitFor(async () => (await linkEvent('insp_lkj').count()) === 0), '빈 새 일정 칸은 닫힌다');
  await escClose(page);

  r.check(await pickFirst('choose'), "'고르는 창' = 계정에 적힌다");
  await jrCard.hover();
  await jrCard.locator(sel('entry-link-add')).click();
  const chooser = page.locator(sel('link-choose', 'insp_lkj'));
  r.check(await waitFor(chooser, 8000), "'고르는 창' = 🔗 연결 창");
  const newKinds = await chooser.locator(sel('link-choose-new')).evaluateAll((els) => els.map((e) => e.dataset.linkChooseNew).join(','));
  const pickKinds = await chooser.locator(sel('link-choose-pick')).evaluateAll((els) => els.map((e) => e.dataset.linkChoosePick).join(','));
  r.check(newKinds === 'note,event' && pickKinds === 'event,note,lesson', `새로 = 메모·일정 · 기존 = 일정·메모·수업 (${newKinds} / ${pickKinds})`);
  r.check(((await chooser.locator(sel('link-choose-target')).textContent()) ?? '').includes('점검링크 상담 기록'), '무엇에 잇는지 적혀 있다');
  await chooser.locator(sel('link-choose-pick', 'note')).click();
  r.check(await waitFor(page.locator(sel('linker', 'insp_lkj')), 8000), '📝 메모 = 연결 창');
  r.check((await page.locator(sel('linker-tab', 'note')).getAttribute('aria-pressed')) === 'true', '그 탭(메모)으로');
  r.check(await waitFor(async () => (await chooser.count()) === 0), '고르는 창은 닫힌다');
  await escClose(page);

  r.check(await pickFirst('lesson'), "'수업 고르기' = 계정에 적힌다");
  await jrCard.hover();
  await jrCard.locator(sel('entry-link-add')).click();
  r.check(await waitFor(page.locator(sel('linker', 'insp_lkj')), 8000), "'수업 고르기' = 연결 창");
  r.check((await page.locator(sel('linker-tab', 'lesson')).getAttribute('aria-pressed')) === 'true', '수업 탭으로');
  await escClose(page);
  r.check(await pickFirst('note'), "'새 메모'로 되돌린다");

  r.section('창 위치 팝업창 - 🔗 연결 (P110)');
  const pcRef = doc(em.db, 'spaces', sid, 'settings', 'pc');
  const pcBefore = await getDoc(pcRef);
  undo.add(() => (pcBefore.exists() ? setDoc(pcRef, pcBefore.data()) : deleteDoc(pcRef)));
  await setDoc(pcRef, { ...(pcBefore.exists() ? pcBefore.data() : {}), popupStyle: 'popup', v: 1 });
  const P = await newPage(browser);
  await open(P.page, '#/day/2026-10-07');
  await waitFor(() => P.page.evaluate(async () => (await import(window.__appModule('/src/app/layoutPrefs.ts'))).useLayoutPrefs.getState().popupStyle === 'popup'), 10000);
  const pCard = P.page.locator(sel('entry-card', 'insp_lkk'));
  await waitFor(pCard, 10000);
  await pCard.hover();
  const [pop] = await Promise.all([P.ctx.waitForEvent('page', { timeout: 10000 }), pCard.locator(sel('entry-link-add')).click()]);
  const popErrors = [];
  pop.on('pageerror', (e) => popErrors.push(String(e)));
  const popBar = pop.locator(sel('note-link-to', 'insp_lkk'));
  r.check(await waitFor(popBar, 20000), '팝업창 = 그 메모에 이을 새 메모 칸');
  r.check(await waitFor(async () => ((await popBar.textContent()) ?? '').includes('점검링크 어제 기록'), 8000), '무엇에 잇는지 적혀 있다');
  await pop.locator(sel('note-text-input')).fill('점검링크 팝업창에서 적은 메모');
  await pop.locator(sel('note-text-input')).press('Control+s');
  const popPanel = pop.locator(sel('note-panel', 'edit'));
  r.check(await waitFor(popPanel, 8000), '저장 → 수정 칸');
  const popId = await popPanel.getAttribute('data-note-id');
  const popLinked = await serverUntil(async () => [await read('insp_lkk'), await read(popId)], ([a, m]) => a?.linkIds?.includes(popId) && m?.linkIds?.includes('insp_lkk'));
  r.check(popLinked[0]?.linkIds?.includes(popId) && popLinked[1]?.linkIds?.[0] === 'insp_lkk', '서버: 팝업창에서 저장해도 곧바로 양쪽에');
  await pop.close();
  await pCard.hover();
  const [pop2] = await Promise.all([P.ctx.waitForEvent('page', { timeout: 10000 }), pCard.locator(sel('entry-link-add')).click()]);
  const bar2 = pop2.locator(sel('note-link-to', 'insp_lkk'));
  r.check(await waitFor(bar2, 20000), '다시 🔗 = 새 메모 팝업창');
  const [lkPop] = await Promise.all([P.ctx.waitForEvent('page', { timeout: 10000 }), bar2.locator(sel('note-link-pick', 'event')).click()]);
  lkPop.on('pageerror', (e) => popErrors.push(String(e)));
  r.check(await waitFor(lkPop.locator(sel('linker', 'insp_lkk')), 20000), '📌 일정 = 연결 창이 제 팝업창으로');
  r.check((await lkPop.locator(sel('linker-tab', 'event')).getAttribute('aria-pressed')) === 'true', '그 탭(일정)으로');
  r.check(await waitFor(async () => pop2.isClosed(), 5000), '빈 새 메모 팝업창은 닫힌다');
  r.check(P.errors.length === 0 && popErrors.length === 0, `화면 오류 없음 ${[...P.errors, ...popErrors].join(' | ')}`);
  await P.ctx.close();

  r.check(errors.length === 0, `화면 오류 없음 ${errors.join(' | ')}`);
} catch (e) {
  r.bad(`점검이 멈췄다: ${e?.stack ?? e}`);
} finally {
  await browser.close();
  await undo.run();
  r.done();
  process.exit();
}
