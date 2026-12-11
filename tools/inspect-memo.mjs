// tools/inspect-memo.mjs - P4-1: 메모 화면·라벨로 보기를 실제 크롬에서 본다.
//   1) 메모 화면: 즐겨찾기로 연다, 왼쪽 라벨로 보기(⭐ → 라벨 → 전체), 카드는 가장 짧은 열부터(여러 열).
//   2) 라벨 칩: 그냥 = 하나만, Ctrl = 더하기, 상위 → 하위 것도, ▸ 펴서 '기타', 숫자 = 진행 중, 다른 화면에 다녀와도 그대로, ESC = 전체.
//   3) 진행/완료 구역, 라벨 칩 = 완료(☐ 없음, 칩 크기 그대로 ✓ - 11-09) = 완료 구역으로(문서 하나), 🗑️ 전체 비우기 = 한 묶음 + 되돌리기.
//   4) + 새 메모 = 📅 날짜에 오늘을 미리 단 칸(고른 라벨 미리 - 12-11, 칩 × = 날짜 없음) → 저장하면 메모 화면 맨 위에.
//   5) 하루 메모 칸 라벨로 보기: 접힘 → 🏷️로 펴기 → 전체·칩, 고르면 그 메모만.
//   6) 파란 테두리 = 오른쪽 칸에 보이는 메모 하나 (다른 메모·탭을 고르면 옮겨 가고, 메모가 아닌 탭이면 없다 - 10-21).
//   7) 카드 누르기 = 메모 보기 칸(내용만 - 라벨 칩 완료), ✏️ 수정 = 수정 칸(다시 눌러도 그대로), 카드 ✏️ = 곧바로 수정 칸, 창 위치 팝업창도 (11-09).
//   8) 📋 메모 틀(P36-2): 지금 글을 틀로 저장(이름 = 첫 줄·☑ → ☐·라벨 id + 이름) → 새 칸 채우기(빈 칸은 곧바로, 글이 있으면 묻는다) → 저장 · 같은 이름 · 이름·▲·지우기 + 되돌리기 · 다른 기기.
//
//   npm run emu · npm run dev:emu (켜 둔다) → node tools/inspect-memo.mjs
// 에뮬레이터 teacher 계정의 개인 공간에 점검 메모·기록·라벨(insp_mm…)을 심고 끝에 지운다.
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
const labelRef = (id) => doc(em.db, 'spaces', sid, 'labels', id);
const read = async (id) => {
  const s = await getDoc(itemRef(id));
  return s.exists() ? s.data() : null;
};
const startedAt = Date.now();
const stamp = { deletedAt: null, updatedAt: serverTimestamp(), v: 1, createdAt: startedAt, authorId: uid };
const LABELS = {
  insp_mlp: { name: '점검학교', color: 'blue', parentId: null, order: 'Zz1' },
  insp_mlc: { name: '점검A초', color: 'green', parentId: 'insp_mlp', order: 'Zz2' },
  insp_mlu: { name: '점검개인', color: 'red', parentId: null, order: 'Zz3' },
};
const MEMOS = {
  insp_mm1: { text: '점검 메모 학교', labelIds: ['insp_mlp'], order: 'Zz1' },
  insp_mm2: { text: '점검 메모 A초 즐겨찾기', labelIds: ['insp_mlc'], order: 'Zz2', favorite: true },
  insp_mm3: { text: '점검 메모 개인', labelIds: ['insp_mlu'], order: 'Zz3' },
  insp_mm4: { text: '점검 메모 끝낸 것', labelIds: ['insp_mlu'], order: 'Zz4', done: true },
  insp_mm5: { text: '점검 메모 길게\n' + '줄 '.repeat(60), labelIds: ['insp_mlu'], order: 'Zz5' },
};
const madeHere = async () => {
  const snap = await getDocs(collection(em.db, 'spaces', sid, 'items'));
  return snap.docs.filter((d) => (d.data().createdAt ?? 0) >= startedAt && String(d.data().text).includes('점검') && !d.id.startsWith('insp_'));
};

try {
  for (const [id, data] of Object.entries(LABELS)) {
    await setDoc(labelRef(id), { kind: 'note', ...data, ...stamp });
    undo.add(() => deleteDoc(labelRef(id)));
  }
  for (const [id, data] of Object.entries(MEMOS)) {
    await setDoc(itemRef(id), { kind: 'note', date: null, ...data, ...stamp });
    undo.add(() => deleteDoc(itemRef(id)));
  }
  await setDoc(itemRef('insp_mj1'), { kind: 'note', date: DAY, text: '점검 기록 개인', labelIds: ['insp_mlu'], order: 'Zz1', ...stamp });
  undo.add(() => deleteDoc(itemRef('insp_mj1')));
  await setDoc(itemRef('insp_mj2'), { kind: 'note', date: DAY, text: '점검 기록 학교', labelIds: ['insp_mlp'], order: 'Zz2', ...stamp });
  undo.add(() => deleteDoc(itemRef('insp_mj2')));
  undo.add(async () => {
    for (const d of await madeHere()) await deleteDoc(d.ref);
  });

  const { page, errors, dialogs } = await newPage(browser);
  // 기억해 둔 거르개를 비우고 연다
  await open(page, '#/memo');
  await page.evaluate(() => localStorage.removeItem('sp5-label-filters'));
  await page.reload();
  await page.locator(sel('session', 'signed-in')).waitFor({ timeout: 20000 });
  const card = (id) => page.locator(sel('entry-card', id));
  const chip = (k) => page.locator(sel('filter-chip', k));
  const pressed = async (k) => (await chip(k).getAttribute('aria-pressed')) === 'true';
  const cardIds = () => page.locator(sel('entry-card')).evaluateAll((els) => els.map((e) => e.dataset.entryCard).filter((id) => id.startsWith('insp_')));

  r.section('메모 화면');
  r.check(await waitFor(page.locator(sel('memo-screen')), 8000), '메모 화면');
  r.check(await waitFor(card('insp_mm2')), '즐겨찾기 메모가 보인다');
  r.check(await pressed('fav'), '처음은 ⭐ 즐겨찾기');
  r.check((await card('insp_mm1').count()) === 0, '즐겨찾기가 아닌 것은 없다');
  await chip('all').click();
  r.check(await waitFor(card('insp_mm5')), '전체 메모');
  const lefts = await page.locator('[data-masonry-key^="insp_mm"]').evaluateAll((els) => [...new Set(els.map((e) => Math.round(e.getBoundingClientRect().left)))]);
  r.check(lefts.length >= 2, `카드가 여러 열에 쌓인다 (${lefts.length}열)`);
  r.check((await card('insp_mm5').getAttribute('data-entry-collapsed')) === '1', '긴 메모는 접힌 채');

  r.section('라벨로 보기');
  await chip('insp_mlp').click();
  // 날짜 링크 메모(옛 기록 insp_mj…)도 메모 화면에 함께 (P10-3)
  r.check(JSON.stringify((await cardIds()).sort()) === '["insp_mj2","insp_mm1","insp_mm2"]', `상위 = 하위 것도 (${await cardIds()})`);
  await chip('insp_mlu').click({ modifiers: ['Control'] });
  r.check((await cardIds()).length === 7, 'Ctrl = 더하기');
  r.check((await chip('insp_mlu').textContent()).includes('3'), '숫자는 진행 중만 (개인 4개 중 3 - 날짜 링크 메모도)');
  await chip('insp_mlu').click();
  r.check(JSON.stringify((await cardIds()).sort()) === '["insp_mj1","insp_mm3","insp_mm4","insp_mm5"]', '그냥 누르기 = 하나만');
  await page.locator(sel('filter-caret', 'insp_mlp')).click();
  await chip('기타:insp_mlp').click();
  r.check(JSON.stringify((await cardIds()).sort()) === '["insp_mj2","insp_mm1"]', "'기타' = 하위 없이 상위만");
  await page.goto(page.url().replace(/#.*$/, `#/day/${DAY}`));
  await page.locator(sel('day-journal', DAY)).waitFor({ timeout: 8000 });
  await page.goto(page.url().replace(/#.*$/, '#/memo'));
  await waitFor(page.locator(sel('memo-screen')));
  r.check(await waitFor(async () => JSON.stringify((await cardIds()).sort()) === '["insp_mj2","insp_mm1"]'), '다른 화면에 다녀와도 그대로');
  r.check((await card('insp_mj2').locator(sel('entry-date-chip', DAY)).count()) === 1, '날짜 링크 메모 카드에 📅 칩');
  await page.locator('body').click({ position: { x: 5, y: 600 } });
  await page.keyboard.press('Escape');
  r.check(await waitFor(async () => await pressed('all')), 'ESC = 전체');

  r.section('완료·전체 비우기 (라벨 칩 = 완료 - 11-09)');
  const chip3 = card('insp_mm3').locator('[data-note-done-chip]');
  r.check((await card('insp_mm3').locator('input[type="checkbox"]').count()) === 0, '카드에 ☐ 체크 칸이 없다');
  r.check((await chip3.getAttribute('data-entry-chip')) === 'insp_mlu' && (await chip3.getAttribute('data-note-done-chip')) === '0', '라벨 칩이 완료 칩');
  const box0 = await chip3.boundingBox();
  await chip3.click();
  const d3 = await serverUntil(() => read('insp_mm3'), (d) => d?.done === true);
  r.check(d3?.done === true, '라벨 칩 누르기 = 완료 (문서 하나)');
  r.check(await waitFor(card('insp_mm3').locator('[data-note-check]')), '완료 = 칩 안에 ✓');
  const box1 = await chip3.boundingBox();
  r.check(
    !!box0 && !!box1 && Math.abs(box1.width - box0.width) < 0.6 && Math.abs(box1.height - box0.height) < 0.6,
    `칩 크기 그대로 (${box0?.width.toFixed(1)}×${box0?.height.toFixed(1)} → ${box1?.width.toFixed(1)}×${box1?.height.toFixed(1)})`,
  );
  const fonts = await chip3.evaluate((el) => [parseFloat(getComputedStyle(el).fontSize), parseFloat(getComputedStyle(el.querySelector('.absolute > span:last-child')).fontSize)]);
  r.check(fonts[1] < fonts[0] * 0.8 && (await chip3.textContent()).includes('점검개인'), `글자는 줄여 그대로 보인다 (${fonts[0]}px → ${fonts[1]}px)`);
  r.check(await waitFor(async () => Number(await page.locator(sel('memo-done')).getAttribute('data-memo-done')) >= 2), '완료 구역으로');
  await chip('insp_mlu').click();
  await page.locator(sel('memo-clear-done')).click();
  const gone = await serverUntil(async () => [await read('insp_mm3'), await read('insp_mm4')], (l) => l.every((d) => d?.deletedAt));
  r.check(gone.every((d) => d?.deletedAt), '🗑️ 전체 비우기 = 완료된 것 모두 지운 표시 (고른 라벨 안)');
  r.check((await read('insp_mm5'))?.deletedAt === null, '진행 중인 것은 그대로');
  await page.locator(sel('toast')).filter({ hasText: '완료된 메모' }).locator('[data-toast-action="되돌리기"]').click();
  const back = await serverUntil(async () => [await read('insp_mm3'), await read('insp_mm4')], (l) => l.every((d) => !d?.deletedAt));
  r.check(back.every((d) => !d?.deletedAt), '안내의 되돌리기 = 모두 되살린다');

  r.section('+ 새 메모');
  // 앱의 오늘(브라우저 시각) - 점검 PC와 자정 근처에 어긋나지 않게 화면에서 센다
  const today = await page.evaluate(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  await page.locator(sel('memo-new')).click();
  const panel = page.locator(sel('note-panel'));
  r.check(await waitFor(panel), '오른쪽에 새 메모 칸');
  r.check((await panel.locator('[data-label-pick="insp_mlu"][aria-pressed="true"]').count()) === 1, '고른 라벨을 미리');
  r.check((await panel.getAttribute('data-note-dates')) === today, `📅 날짜에 오늘을 미리 (12-11 - ${await panel.getAttribute('data-note-dates')})`);
  // 커서가 글 칸에 든 뒤에 친다 (칸이 처음 실릴 때는 조금 늦다 - 한 번 앞질러 쳐서 글이 비었다)
  r.check(await waitFor(() => panel.locator(sel('note-text-input')).evaluate((el) => el === document.activeElement)), '커서는 글 칸에');
  await page.keyboard.type('점검 새 메모');
  await page.keyboard.press('Control+s');
  r.check(await waitFor(async () => (await panel.getAttribute('data-note-panel')) === 'edit'), '저장 → 수정 칸');
  const newId = await panel.getAttribute('data-note-id');
  r.check(await waitFor(card(newId)), '메모 화면에 나온다');
  const newDoc = await read(newId);
  r.check(newDoc?.date === today, `오늘에 이은 메모 (${newDoc?.date})`);
  r.check(!!newDoc?.memoOrder && newDoc.memoOrder < 'Zz1', `새 메모 = 메모 화면 맨 앞 차례 (최근 것이 맨 위 - P11-1, memoOrder ${newDoc?.memoOrder})`);
  // 카드는 한 상자에 차례대로 놓고 자리만 옮긴다(ui/Masonry) - 문서 차례의 첫 카드 = 진행 구역 맨 위
  const firstCard = await page.locator(sel('entry-card')).first().getAttribute('data-entry-card');
  r.check(firstCard === newId, `메모 화면 진행 구역 맨 위 (${firstCard})`);

  r.section('내용을 다 지우고 저장 = 메모 지우기 (P10-5)');
  await panel.locator(sel('note-text-input')).fill('');
  await page.keyboard.press('Control+s');
  const emptied = await serverUntil(() => read(newId), (d) => !!d?.deletedAt);
  r.check(!!emptied?.deletedAt, '서버: 지운 표시 (휴지통)');
  r.check(await waitFor(async () => (await panel.count()) === 0), '칸이 닫힌다');
  r.check(await waitFor(page.locator(sel('toast')).filter({ hasText: '휴지통' })), '안내 + 되돌리기');
  await page.locator(sel('toast')).filter({ hasText: '내용을 모두 지워' }).locator('[data-toast-action="되돌리기"]').click();
  r.check(!(await serverUntil(() => read(newId), (d) => !d?.deletedAt))?.deletedAt, '되돌리기 = 되살린다');
  await page.locator(sel('memo-new')).click();
  r.check(await waitFor(panel), '새 칸');
  await panel.locator(sel('note-date-remove')).click();
  r.check(await waitFor(async () => (await panel.getAttribute('data-note-dates')) === '' && (await panel.locator(sel('note-dates-empty')).count()) === 1), '날짜 칩 × = 날짜 없는 메모');
  await panel.locator(sel('note-text-input')).click();
  await page.keyboard.press('Control+s');
  r.check(await waitFor(async () => (await panel.count()) === 0), '빈 새 칸에서 저장 = 만들지 않고 닫는다');

  r.section("'🏷️ 라벨 관리'·카드/목록 보기 (P10-5)");
  await page.locator(sel('memo-labels-settings')).click();
  r.check(await waitFor(page.locator(sel('labels-window'))), "왼쪽 제목 '🏷️ 라벨 관리' → 라벨 관리 창");
  r.check((await page.locator(sel('label-tab', 'note')).getAttribute('aria-selected')) === 'true' || (await page.locator(`${sel('label-tab', 'note')}[aria-pressed="true"]`).count()) === 1, '메모 라벨 탭');
  await page.keyboard.press('Escape');
  const viewBtn = page.locator(sel('memo-view-toggle'));
  r.check((await viewBtn.getAttribute('data-memo-view-toggle')) === 'card', '머리줄 그림 단추 (메모 화면 - 지금 카드)');
  await viewBtn.click();
  r.check(await waitFor(page.locator(sel('memo-row', 'insp_mm5'))), '☰ → 목록 (한 줄에 메모 하나)');
  r.check((await page.locator(sel('entry-card')).count()) === 0, '카드는 없다');
  const rowText = await page.locator(`${sel('memo-row', 'insp_mm5')} ${sel('memo-row-text')}`).textContent();
  r.check(rowText === '점검 메모 길게', `첫 줄만 (${rowText})`);
  const row5 = page.locator(sel('memo-row', 'insp_mm5'));
  r.check(!(await row5.locator(sel('memo-row-body')).count()), '목록 줄은 접힌 채 시작 (P11-1)');
  await row5.locator(sel('memo-row-expand')).click();
  r.check(await waitFor(async () => ((await row5.locator(`${sel('memo-row-body')} ${sel('entry-text')}`).textContent()) ?? '').includes('줄 줄')), '▶ = 그 줄 아래에 본문 (카드와 같은 글)');
  r.check((await page.locator(`${sel('note-panel', 'edit')}[data-note-id="insp_mm5"]`).count()) === 0, '▶는 쓰는 칸을 열지 않는다');
  await row5.locator(sel('memo-row-expand')).click();
  r.check(await waitFor(async () => !(await row5.locator(sel('memo-row-body')).count())), '▼ = 다시 한 줄');
  // 여러 개 고르기 안내 - PC는 칩 아래에 늘 적지 않고 라벨 칩에 마우스를 올리면 (11-24 메모 요청 #200 · 휴대폰은 칩 아래 '길게 누르기 = 여러 개' 글)
  const hint = page.locator(`${sel('memo-filter-nav')} ${sel('filter-help')}`);
  const chipTip = (await page.locator(`${sel('memo-filter-nav')} ${sel('filter-chip', 'insp_mlu')}`).getAttribute('title').catch(() => '')) ?? '';
  r.check(!(await hint.isVisible()) && chipTip.startsWith('점검개인') && chipTip.includes('Ctrl+누르기'), `PC: 칩 아래 안내 줄 없이 칩에 올리면 이름 + 고르는 법 (#200 - ${JSON.stringify(chipTip.slice(0, 30))})`);
  await page.locator(sel('memo-row', 'insp_mm1')).click();
  r.check(await waitFor(page.locator(`${sel('note-panel', 'edit')}[data-note-id="insp_mm1"]`)), '줄을 누르면 쓰는 칸');
  await page.keyboard.press('Escape');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await page.reload();
  r.check(await waitFor(page.locator(sel('memo-row', 'insp_mm1')), 10000), '다시 열어도 목록 (이 기기 기억)');
  await page.goto(page.url().replace(/#.*$/, `#/day/${DAY}`));
  r.check(await waitFor(async () => (await page.locator(sel('memo-view-toggle')).count()) === 0), '다른 화면에는 단추가 없다');
  await page.goto(page.url().replace(/#.*$/, '#/memo'));
  await page.locator(sel('memo-view-toggle')).click();
  r.check(await waitFor(card('insp_mm1')), '▦ → 카드로');

  // 10-21 사용자: 메모를 고르고 다른 메모를 고르면 앞 것의 테두리는 빠져야 한다 - 오른쪽에 보이는 것 하나만
  r.section('파란 테두리 = 오른쪽 칸에 보이는 메모 하나 (10-21)');
  await chip('all').click();
  const ringed = () => page.locator(sel('entry-card')).evaluateAll((els) => els.filter((e) => e.className.includes('ring-primary')).map((e) => e.dataset.entryCard));
  const onlyRing = async (ids) => waitFor(async () => JSON.stringify(await ringed()) === JSON.stringify(ids));
  await card('insp_mm1').locator(sel('entry-title')).click();
  r.check(await onlyRing(['insp_mm1']), 'mm1을 누르면 mm1만');
  await card('insp_mm2').locator(sel('entry-title')).click();
  r.check(await waitFor(page.locator(`${sel('note-panel', 'edit')}[data-note-id="insp_mm2"]`)), 'mm2 칸이 새 탭으로');
  r.check(await onlyRing(['insp_mm2']), `mm2를 누르면 mm2만 - mm1 테두리는 빠진다 (${await ringed()})`);
  await page.locator('[data-side-tab]').first().locator('button').first().click();
  r.check(await onlyRing(['insp_mm1']), `탭으로 mm1을 보이면 mm1만 (${await ringed()})`);
  await page.locator(sel('memo-labels-settings')).click();
  r.check(await waitFor(page.locator(sel('labels-window'))), '라벨 관리 창이 탭으로');
  r.check(await onlyRing([]), `메모가 아닌 탭이 보이면 아무것도 짚지 않는다 (${await ringed()})`);
  await page.keyboard.press('Escape');
  r.check(await waitFor(async () => (await page.locator('[data-side-tab]').count()) === 0), 'ESC = 오른쪽 칸 모두 닫기');
  r.check(await onlyRing([]), '닫으면 테두리 없음');

  r.section('카드 누르기 = 메모 보기 칸, ✏️ 수정 = 수정 칸 (11-09 사용자 요청)');
  await card('insp_mm1').locator(sel('entry-title')).click();
  const view = page.locator(`${sel('note-panel')}[data-note-id="insp_mm1"]`);
  const modeOf = (loc) => loc.getAttribute('data-note-mode').catch(() => '');
  r.check(await waitFor(async () => (await modeOf(view)) === 'view'), '카드 누르기 = 보기 칸');
  r.check((await view.locator(sel('note-text-input')).count()) === 0 && (await page.locator(sel('note-save')).count()) === 0, '글 칸·저장 단추 없이 내용만');
  r.check(((await view.locator(sel('note-view-title')).textContent()) ?? '') === '점검 메모 학교', '첫 줄이 제목으로 보인다 (한 줄 메모 - P35)');
  const vChip = view.locator(sel('note-view-chip', 'insp_mlp'));
  r.check((await vChip.count()) === 1 && (await page.locator(sel('note-edit')).isVisible()), '라벨 칩·✏️ 수정 단추');
  await vChip.click();
  r.check((await serverUntil(() => read('insp_mm1'), (d) => d?.done === true))?.done === true, '보기 칸 라벨 칩 = 완료 (곧바로 저장)');
  r.check(await waitFor(view.locator('[data-note-check]')), '보기 칸 칩에도 ✓');
  await vChip.click();
  await serverUntil(() => read('insp_mm1'), (d) => !d?.done);
  await page.locator(sel('note-edit')).click();
  r.check(await waitFor(async () => (await modeOf(view)) === 'edit'), '✏️ 수정 = 수정 칸');
  const vText = view.locator(sel('note-text-input'));
  r.check(await waitFor(() => vText.evaluate((el) => el === document.activeElement)), '커서는 글 칸에');
  r.check((await vText.inputValue()) === '점검 메모 학교', '글 칸에 그 글');
  // 커서는 글 맨 앞이다 (전과 같다) - 친 글이 어디에 들었든 다시 눌러도 그대로인지만 본다
  await page.keyboard.type(' 고침');
  const typed = await vText.inputValue();
  await card('insp_mm1').locator(sel('entry-title')).click();
  await page.waitForTimeout(300);
  r.check(typed.includes('고침') && (await modeOf(view)) === 'edit' && (await vText.inputValue()) === typed, '같은 카드를 다시 눌러도 수정 칸 그대로 (적던 글)');
  await vText.fill('점검 메모 학교');
  await page.keyboard.press('Escape');
  await waitFor(async () => (await page.locator(sel('note-panel')).count()) === 0);
  // 카드 ✏️(곧바로 수정 칸)는 뺐다 (11-24 메모 요청 #200 - 누르면 열리니 필요 없다) - 올려도 🔗·🗑️만
  await card('insp_mm2').hover();
  r.check((await card('insp_mm2').locator(sel('entry-edit')).count()) === 0 && (await card('insp_mm2').locator(sel('entry-delete')).count()) === 1, '카드에 ✏️ 없음 (🗑️는 그대로 - #200)');

  r.section('제목 = 글의 첫 줄 · 쓰는 칸에 제목 칸 없음 (P35 11-13 사용자 요청)');
  const TITLE_MEMOS = {
    insp_mt1: { text: '점검 제목 첫 줄\n\n둘째 줄 본문', order: 'Zz6' },
    insp_mt2: { title: '점검 예전 제목', text: '예전 본문', order: 'Zz7' },
    insp_mt3: { text: '☐ 점검 체크 우유\n☐ 빵', order: 'Zz8' },
  };
  for (const [id, data] of Object.entries(TITLE_MEMOS)) {
    await setDoc(itemRef(id), { kind: 'note', date: null, labelIds: ['insp_mlu'], ...data, ...stamp });
    undo.add(() => deleteDoc(itemRef(id)));
  }
  await chip('all').click();
  r.check(await waitFor(card('insp_mt3'), 10000), '심은 메모 셋');
  const textOf = async (loc) => ((await loc.count()) ? ((await loc.first().textContent()) ?? '') : null);
  r.check((await textOf(card('insp_mt1').locator(sel('entry-title')))) === '점검 제목 첫 줄', '카드 굵은 제목 = 첫 줄');
  r.check((await textOf(card('insp_mt1').locator(sel('entry-text')))) === '둘째 줄 본문', `본문은 그 아래 줄부터 - 첫 줄이 두 번 보이지 않는다 (${await textOf(card('insp_mt1').locator(sel('entry-text')))})`);
  r.check(
    (await textOf(card('insp_mt2').locator(sel('entry-title')))) === '점검 예전 제목' && (await textOf(card('insp_mt2').locator(sel('entry-text')))) === '예전 본문',
    '예전에 적은 제목 = 그 제목 + 본문 전체 (지금과 같다)',
  );
  r.check((await card('insp_mt3').locator(sel('entry-title')).count()) === 0 && (await card('insp_mt3').locator('[data-check-line]').count()) === 2, '체크 줄로 시작 = 제목 없이 체크 줄 둘 그대로');
  // 보기 칸
  await card('insp_mt1').locator(sel('entry-title')).click();
  const v1 = page.locator(`${sel('note-panel')}[data-note-id="insp_mt1"]`);
  r.check(await waitFor(async () => (await modeOf(v1)) === 'view'), '보기 칸');
  const vBody = (await textOf(v1.locator(sel('note-view-body')))) ?? '';
  r.check((await textOf(v1.locator(sel('note-view-title')))) === '점검 제목 첫 줄' && vBody.includes('둘째 줄 본문') && !vBody.includes('점검 제목 첫 줄'), `보기 칸도 제목 = 첫 줄, 본문은 그 아래 (${vBody})`);
  await page.locator(sel('note-edit')).click();
  r.check(await waitFor(async () => (await modeOf(v1)) === 'edit'), '✏️ 수정');
  r.check((await page.locator(sel('note-title-input')).count()) === 0, '수정 칸에 제목 칸이 없다');
  r.check(((await textOf(v1.locator(sel('note-title-hint')))) ?? '').includes('첫 줄 = 제목'), "글 칸 머리에 '첫 줄 = 제목'");
  r.check((await v1.locator(sel('note-text-input')).inputValue()) === '점검 제목 첫 줄\n\n둘째 줄 본문', '글 칸 = 글 그대로 (첫 줄 포함)');
  await page.keyboard.press('Escape');
  await waitFor(async () => (await page.locator(sel('note-panel')).count()) === 0);
  // 예전 제목 메모 - 고치는 칸에서는 글 첫 줄, 글을 고쳐 저장하면 제목 칸을 지우고 글에 담는다 (카드 누르기 = 보기 칸 → ✏️ 수정 - #200)
  await card('insp_mt2').locator(sel('entry-title')).click();
  const e2 = page.locator(`${sel('note-panel')}[data-note-id="insp_mt2"]`);
  r.check(await waitFor(async () => (await modeOf(e2)) === 'view'), '예전 제목 메모도 보기 칸부터');
  await page.locator(sel('note-edit')).click();
  const t2 = e2.locator(sel('note-text-input'));
  r.check(await waitFor(async () => (await t2.inputValue().catch(() => '')) === '점검 예전 제목\n예전 본문'), '예전 제목은 글 첫 줄로 올라온다');
  await t2.fill('점검 예전 제목\n예전 본문 고침');
  await page.locator(sel('note-save')).click();
  const m2 = await serverUntil(() => read('insp_mt2'), (d) => d?.text === '점검 예전 제목\n예전 본문 고침');
  r.check(m2?.text === '점검 예전 제목\n예전 본문 고침' && !('title' in (m2 ?? {})), `저장 = 글에 담고 제목 칸은 지운다 (title: ${JSON.stringify(m2?.title)})`);
  r.check(await waitFor(async () => (await textOf(card('insp_mt2').locator(sel('entry-title')))) === '점검 예전 제목'), '카드 모습은 그대로 (첫 줄 = 제목)');
  await page.keyboard.press('Escape');
  await waitFor(async () => (await page.locator(sel('note-panel')).count()) === 0);
  // 목록 줄
  await viewBtn.click();
  r.check(await waitFor(async () => (await textOf(page.locator(`${sel('memo-row', 'insp_mt1')} ${sel('memo-row-title')}`))) === '점검 제목 첫 줄'), '목록 줄 굵은 제목 = 첫 줄');
  const row1 = page.locator(sel('memo-row', 'insp_mt1'));
  await row1.locator(sel('memo-row-expand')).click();
  r.check(await waitFor(async () => (await textOf(row1.locator(`${sel('memo-row-body')} ${sel('entry-text')}`))) === '둘째 줄 본문'), '▶ 편 본문도 그 아래 줄부터');
  await viewBtn.click();
  r.check(await waitFor(card('insp_mt1')), '▦ → 다시 카드');

  r.section('하루 메모 칸 라벨로 보기 (칩 줄은 접혀 시작 - 🏷️로 편다, P10-3)');
  await page.goto(page.url().replace(/#.*$/, `#/day/${DAY}`));
  await page.locator(sel('day-journal', DAY)).waitFor({ timeout: 8000 });
  const jf = page.locator(sel('journal-filter'));
  const jToggle = page.locator(sel('journal-filter-toggle'));
  if ((await jToggle.getAttribute('aria-expanded')) === 'true') await jToggle.click();
  r.check(await waitFor(async () => (await jf.count()) === 0), '칩 줄은 접혀 있다');
  await jToggle.click();
  r.check(await waitFor(jf), '🏷️ → 메모 칸 머리에 라벨 칩');
  await jf.locator(sel('filter-chip', 'insp_mlu')).click();
  const jIds = await page.locator(`${sel('day-journal', DAY)} ${sel('entry-card')}`).evaluateAll((els) => els.map((e) => e.dataset.entryCard));
  r.check(JSON.stringify(jIds) === '["insp_mj1"]', `고른 라벨의 기록만 (${jIds})`);
  await jf.locator(sel('filter-chip', 'all')).click();
  r.check(await waitFor(async () => (await page.locator(`${sel('day-journal', DAY)} ${sel('entry-card', 'insp_mj2')}`).count()) === 1), '전체 = 모두');
  r.check(hashOf(page).startsWith('#/day'), '하루 화면');
  await jToggle.click();
  r.check(await waitFor(async () => (await jf.count()) === 0), '🏷️ 다시 → 접힌다 (이 기기에 기억)');

  r.section('메모 화면 차례 - 날짜 있는 메모도 ▲▼·끌어 놓기 (#138·#140 11-09)');
  // 날짜 있는 메모는 메모 화면 차례(memoOrder)만 적고, 하루 메모 칸 차례(order)는 그대로다
  await setDoc(labelRef('insp_mlo'), { kind: 'note', name: '점검차례', color: 'amber', parentId: null, order: 'Zz4', ...stamp });
  undo.add(() => deleteDoc(labelRef('insp_mlo')));
  const ORDER_MEMOS = {
    insp_mo1: { date: null, text: '점검 차례 날짜 없음', order: 'Zz1' },
    insp_mo2: { date: '2026-10-09', text: '점검 차례 10-09', order: 'Zz1' },
    insp_mo3: { date: DAY, text: '점검 차례 10-08', order: 'Zz3' },
  };
  for (const [id, data] of Object.entries(ORDER_MEMOS)) {
    await setDoc(itemRef(id), { kind: 'note', labelIds: ['insp_mlo'], ...data, ...stamp });
    undo.add(() => deleteDoc(itemRef(id)));
  }
  await page.goto(page.url().replace(/#.*$/, '#/memo'));
  await waitFor(page.locator(sel('memo-screen')));
  if ((await viewBtn.getAttribute('data-memo-view-toggle')) !== 'card') await viewBtn.click();
  await chip('insp_mlo').click();
  const orderIds = async () => (await cardIds()).filter((id) => id.startsWith('insp_mo'));
  const orderIs = (want) => waitFor(async () => JSON.stringify(await orderIds()) === JSON.stringify(want), 8000);
  r.check(await orderIs(['insp_mo1', 'insp_mo2', 'insp_mo3']), `처음 = 날짜 없는 메모 → 날짜 메모 최근 날부터 (${await orderIds()})`);
  const up = (id) => card(id).locator(sel('entry-up'));
  await card('insp_mo3').hover();
  r.check((await up('insp_mo3').count()) === 1 && !(await up('insp_mo3').isDisabled()), '날짜 있는 메모에도 ▲');
  await up('insp_mo3').click();
  r.check(await orderIs(['insp_mo1', 'insp_mo3', 'insp_mo2']), `▲ = 한 칸 위 (${await orderIds()})`);
  const mo3 = await serverUntil(() => read('insp_mo3'), (d) => !!d?.memoOrder);
  r.check(!!mo3?.memoOrder && mo3.order === 'Zz3', `서버: 메모 화면 차례(memoOrder)만 - 하루 칸 차례(order)는 그대로 (${mo3?.memoOrder} · ${mo3?.order})`);
  r.check(!(await read('insp_mo2'))?.memoOrder, '옮기지 않은 날짜 메모는 적지 않는다');
  await card('insp_mo3').hover();
  await up('insp_mo3').click();
  r.check(await orderIs(['insp_mo3', 'insp_mo1', 'insp_mo2']), `▲ 한 번 더 = 날짜 없는 메모보다 위 (${await orderIds()})`);
  await card('insp_mo2').dragTo(card('insp_mo3'));
  r.check(await orderIs(['insp_mo2', 'insp_mo3', 'insp_mo1']), `끌어 놓기도 (맨 뒤 → 맨 앞, ${await orderIds()})`);
  const mo2 = await serverUntil(() => read('insp_mo2'), (d) => !!d?.memoOrder);
  r.check(!!mo2?.memoOrder && mo2.order === 'Zz1', `서버: 끈 날짜 메모도 memoOrder만 (${mo2?.memoOrder} · ${mo2?.order})`);
  // 서버 문서가 보여도 앱은 쓰기 대답을 아직 못 받았을 수 있다 - 그 사이 새로고침은 '떠나기 전에 묻기'(pendingWritesGuard)에
  // 점검의 기본 '아니오'로 30초 멈춘다(11-17 CI 한 번). 앱의 기다리는 저장이 빌 때까지 기다린 뒤 새로 연다
  r.check(
    await waitFor(() => page.evaluate(async () => !(await import(window.__appModule('/src/data/pendingWrites.ts'))).hasPendingWrites()), 10000),
    '새로 열기 전 앱의 기다리는 저장 없음',
  );
  await page.reload();
  await waitFor(page.locator(sel('memo-screen')));
  r.check(await orderIs(['insp_mo2', 'insp_mo3', 'insp_mo1']), `새로 열어도 그대로 (${await orderIds()})`);
  await page.goto(page.url().replace(/#.*$/, `#/day/${DAY}`));
  await page.locator(sel('day-journal', DAY)).waitFor({ timeout: 8000 });
  const dayIds = async () =>
    (await page.locator(`${sel('day-journal', DAY)} ${sel('entry-card')}`).evaluateAll((els) => els.map((e) => e.dataset.entryCard))).filter((id) => id.startsWith('insp_'));
  r.check(await waitFor(async () => JSON.stringify(await dayIds()) === '["insp_mj1","insp_mj2","insp_mo3"]'), `하루 메모 칸 차례는 그대로 (${await dayIds()})`);

  r.section('📋 메모 틀 - 지금 글을 틀로 저장 → 새 칸 채우기 · 이름·차례·지우기 (P36-2)');
  const tplRef = doc(em.db, 'spaces', sid, 'settings', 'noteTemplates');
  const tplBefore = await getDoc(tplRef);
  undo.add(() => (tplBefore.exists() ? setDoc(tplRef, tplBefore.data()) : deleteDoc(tplRef)));
  await deleteDoc(tplRef);
  const readTpl = async () => {
    const s = await getDoc(tplRef);
    return s.exists() ? s.data() : null;
  };
  const tplCount = (d) => Object.keys(d?.t ?? {}).length;
  const TPL_TEXT = '점검 틀 회의록\n☐ 안건 하나\n☐ 안건 둘';
  await page.goto(page.url().replace(/#.*$/, '#/memo'));
  await waitFor(page.locator(sel('memo-screen')));
  const openNew = async (labelIds) => {
    await page.evaluate(([s, l]) => window.sp5.openWindow('note', { sid: s, date: null, labelIds: l }), [sid, labelIds]);
    await waitFor(page.locator(sel('note-panel', 'new')));
    // 저장하면 'edit'가 되므로 칸 하나만 연 채 이름 없이 찾는다
    const p = page.locator(sel('note-panel'));
    await waitFor(() => p.locator(sel('note-text-input')).evaluate((el) => el === document.activeElement));
    return p;
  };
  const panelsGone = () => waitFor(async () => (await page.locator(sel('note-panel')).count()) === 0);
  let tp = await openNew(['insp_mlc']);
  r.check((await tp.locator(sel('note-template-open')).count()) === 1, "수정 칸 '메모 내용' 줄에 📋 틀");
  await tp.locator(sel('note-text-input')).fill('점검 틀 회의록\n☑ 안건 하나\n☐ 안건 둘');
  await tp.locator(sel('note-template-open')).click();
  const menu = tp.locator(sel('note-template-menu'));
  r.check(await waitFor(async () => (await menu.getAttribute('data-note-template-menu').catch(() => '')) === '0'), '📋 틀 → 목록 (처음은 틀 없음)');
  r.check(await waitFor(menu.locator(sel('note-template-empty'))), '빈 목록 안내');
  await menu.locator(sel('note-template-save')).click();
  const s1 = await serverUntil(readTpl, (d) => tplCount(d) === 1);
  const [tid1, t1] = Object.entries(s1?.t ?? {})[0] ?? [];
  r.check(t1?.name === '점검 틀 회의록', `서버: 틀 이름 = 첫 줄 (${t1?.name})`);
  r.check(t1?.text === TPL_TEXT, `체크 줄은 모두 ☐로 (${JSON.stringify(t1?.text)})`);
  r.check(JSON.stringify(t1?.labels) === JSON.stringify([{ id: 'insp_mlc', name: '점검A초', parent: '점검학교' }]) && t1?.sid === sid, `라벨 = id + 이름 + 상위 이름 (${JSON.stringify(t1?.labels)})`);
  r.check(await waitFor(menu.locator(sel('note-template', tid1))), '목록에 그 틀');
  r.check(await waitFor(page.locator(sel('toast')).filter({ hasText: '틀로 저장했습니다' })), '안내');
  await page.keyboard.press('Escape');
  r.check(await waitFor(async () => (await menu.count()) === 0) && (await tp.count()) === 1, 'ESC = 틀 목록만 닫는다 (메모 칸은 그대로)');
  await tp.locator(sel('note-text-input')).fill('');
  await page.keyboard.press('Escape');
  await panelsGone();

  tp = await openNew(['insp_mlu']);
  const asked0 = dialogs.seen.length;
  await tp.locator(sel('note-template-open')).click();
  await menu.locator(sel('note-template-use', tid1)).click();
  const tText = tp.locator(sel('note-text-input'));
  r.check(await waitFor(async () => (await tText.inputValue()) === TPL_TEXT), '빈 칸 = 묻지 않고 틀 글로 채운다');
  r.check(dialogs.seen.length === asked0, '묻는 창 없음');
  r.check(
    (await tp.locator('[data-label-pick="insp_mlc"][aria-pressed="true"]').count()) === 1 && (await tp.locator('[data-label-pick="insp_mlu"][aria-pressed="true"]').count()) === 0,
    '라벨도 틀 것으로 (점검A초)',
  );
  r.check((await menu.count()) === 0 && (await waitFor(page.locator(sel('toast')).filter({ hasText: '틀로 채웠습니다' }))), '채우면 목록이 닫히고 안내');
  await tText.fill(`${TPL_TEXT}\n점검 더 적음`);
  await tp.locator(sel('note-template-open')).click();
  dialogs.answer = false;
  await menu.locator(sel('note-template-use', tid1)).click();
  r.check(await waitFor(() => dialogs.seen.length === asked0 + 1), '쓰던 글이 있으면 묻는다');
  r.check(dialogs.seen.at(-1)?.includes('쓰던 글') && (await tText.inputValue()).includes('점검 더 적음'), "'취소' = 쓰던 글 그대로");
  dialogs.answer = true;
  await menu.locator(sel('note-template-use', tid1)).click();
  r.check(await waitFor(async () => (await tText.inputValue()) === TPL_TEXT), "'확인' = 틀 글로 바꾼다");
  dialogs.answer = false;
  await page.keyboard.press('Control+s');
  r.check(await waitFor(async () => (await tp.getAttribute('data-note-panel')) === 'edit'), '저장 → 수정 칸');
  const madeId = await tp.getAttribute('data-note-id');
  const made = await serverUntil(() => read(madeId), (d) => !!d);
  r.check(made?.text === TPL_TEXT && JSON.stringify(made?.labelIds) === '["insp_mlc"]', `서버: 틀로 채운 메모 (글·라벨 ${JSON.stringify(made?.labelIds)})`);

  // 같은 이름으로 다시 저장 → 묻고 '취소' = 새 틀 '… (2)'
  await tp.locator(sel('note-template-open')).click();
  await waitFor(menu.locator(sel('note-template', tid1)));
  const asked1 = dialogs.seen.length;
  await menu.locator(sel('note-template-save')).click();
  r.check(await waitFor(() => dialogs.seen.length === asked1 + 1) && dialogs.seen.at(-1)?.includes('이미 있습니다'), '같은 이름이면 묻는다');
  const s2 = await serverUntil(readTpl, (d) => tplCount(d) === 2);
  const [tid2, tpl2] = Object.entries(s2?.t ?? {}).find(([id]) => id !== tid1) ?? [];
  r.check(tpl2?.name === '점검 틀 회의록 (2)' && s2?.t?.[tid1]?.order === 0 && tpl2?.order === 1, `'취소' = 새 틀로 더함 - 맨 아래 (${tpl2?.name})`);
  // 이름 바꾸기
  await waitFor(menu.locator(sel('note-template', tid2)));
  await menu.locator(sel('note-template-rename', tid2)).click();
  await menu.locator(sel('note-template-name-input')).fill('점검 틀 둘');
  await page.keyboard.press('Enter');
  r.check((await serverUntil(readTpl, (d) => d?.t?.[tid2]?.name === '점검 틀 둘'))?.t?.[tid2]?.name === '점검 틀 둘', '✏️ 이름 바꾸기 (Enter)');
  // ▲
  await waitFor(async () => ((await menu.locator(sel('note-template-use', tid2)).textContent()) ?? '').includes('점검 틀 둘'));
  await menu.locator(`${sel('note-template', tid2)} ${sel('note-template-move', 'up')}`).click();
  const s3 = await serverUntil(readTpl, (d) => d?.t?.[tid2]?.order === 0);
  r.check(s3?.t?.[tid2]?.order === 0 && s3?.t?.[tid1]?.order === 1, '▲ = 한 칸 위 (서버 차례)');
  const tplIds = () => menu.locator(sel('note-template')).evaluateAll((els) => els.map((e) => e.dataset.noteTemplate));
  r.check(await waitFor(async () => JSON.stringify(await tplIds()) === JSON.stringify([tid2, tid1])), '목록 차례도');
  // 지우기 + 되돌리기
  await menu.locator(sel('note-template-remove', tid1)).click();
  r.check(tplCount(await serverUntil(readTpl, (d) => tplCount(d) === 1)) === 1, '🗑️ 지우기 (묻지 않는다)');
  await page.locator(sel('toast')).filter({ hasText: '틀을 지웠습니다' }).locator('[data-toast-action="되돌리기"]').click();
  const s4 = await serverUntil(readTpl, (d) => tplCount(d) === 2);
  r.check(tplCount(s4) === 2 && s4?.t?.[tid1]?.text === TPL_TEXT, '안내의 되돌리기 = 그 틀이 되살아난다');
  await page.keyboard.press('Escape');
  await waitFor(async () => (await menu.count()) === 0);
  await page.keyboard.press('Escape');
  await panelsGone();
  // 다른 기기(새 창) - 계정에 있는 같은 틀
  const D = await newPage(browser);
  await open(D.page, '#/memo');
  await D.page.locator(sel('session', 'signed-in')).waitFor({ timeout: 20000 });
  await D.page.evaluate((s) => window.sp5.openWindow('note', { sid: s, date: null }), sid);
  await D.page.locator(`${sel('note-panel', 'new')} ${sel('note-template-open')}`).click();
  const dIds = () => D.page.locator(sel('note-template')).evaluateAll((els) => els.map((e) => e.dataset.noteTemplate));
  r.check(await waitFor(async () => JSON.stringify(await dIds()) === JSON.stringify([tid2, tid1]), 15000), `다른 기기에도 같은 틀·같은 차례 (${await dIds()})`);
  r.check(D.errors.length === 0, `다른 기기 화면 오류 없음 ${D.errors.join(' | ')}`);
  await D.page.close();

  r.section('창 위치 팝업창 - 메모를 누르면 보기 팝업창, ✏️ 수정 = 그 창에서 수정 (11-09)');
  const pcRef = doc(em.db, 'spaces', sid, 'settings', 'pc');
  const pcBefore = await getDoc(pcRef);
  undo.add(() => (pcBefore.exists() ? setDoc(pcRef, pcBefore.data()) : deleteDoc(pcRef)));
  await setDoc(pcRef, { ...(pcBefore.exists() ? pcBefore.data() : {}), popupStyle: 'popup', v: 1 });
  const P = await newPage(browser);
  await open(P.page, '#/memo');
  r.check(
    await waitFor(() => P.page.evaluate(async () => (await import(window.__appModule('/src/app/layoutPrefs.ts'))).useLayoutPrefs.getState().popupStyle === 'popup'), 10000),
    '창 위치 = 팝업창 (계정 설정)',
  );
  await P.page.locator(sel('filter-chip', 'all')).click();
  const pCard = P.page.locator(sel('entry-card', 'insp_mm1'));
  await waitFor(pCard, 10000);
  const [pop] = await Promise.all([P.ctx.waitForEvent('page', { timeout: 10000 }), pCard.locator(sel('entry-title')).click()]);
  await pop.waitForURL(/popout=/, { timeout: 10000 }).catch(() => {});
  const pPanel = pop.locator(sel('note-panel'));
  r.check(await waitFor(async () => (await modeOf(pPanel)) === 'view', 20000), '팝업창도 보기 칸부터 (내용만)');
  r.check(((await pop.locator(sel('note-view-title')).textContent().catch(() => '')) ?? '') === '점검 메모 학교', '팝업창에 제목(첫 줄)');
  await pop.locator(sel('note-edit')).click();
  r.check(await waitFor(async () => (await modeOf(pPanel)) === 'edit'), '팝업창에서 ✏️ 수정 = 수정 칸');
  r.check(await waitFor(pop.locator(sel('note-text-input'))), '팝업창 글 칸');
  r.check(P.errors.length === 0, `팝업창 큰 창 화면 오류 없음 ${P.errors.join(' | ')}`);
  await pop.close();
  await P.page.close();

  r.check(errors.length === 0, `화면 오류 없음 ${errors.join(' | ')}`);
} catch (e) {
  r.bad(`점검이 멈췄다: ${e?.stack ?? e}`);
} finally {
  await browser.close();
  await undo.run();
  r.done();
  process.exit();
}
