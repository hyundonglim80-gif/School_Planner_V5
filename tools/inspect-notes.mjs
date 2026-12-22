// tools/inspect-notes.mjs - P3-2(P10-3 메모 하나 + 날짜 링크): 하루 화면 메모 칸·메모 쓰는 칸을 실제 크롬에서 본다 (저장마다 서버 문서 하나만 바뀐다).
//   1) 하루 화면 기록 칸: 그날 기록 카드(라벨 칩·☑ n/m·🔗), 즐겨찾기가 맨 위, 메모·다른 날은 없다, 긴 기록은 접혀 있다.
//   2) 라벨 칩 완료(☐ 없음 - 11-09)·☆ 즐겨찾기·체크 줄 = 그 기록 문서 하나(다른 기록의 updatedAt은 그대로), 안내 없이. ▲ 순서 = 문서 하나.
//   3) 🗑️ = 지운 표시 → 안내의 되돌리기.
//   4) + 추가 → 새 기록 칸(맨 위 라벨·커서는 글 칸) → '@라벨' 미리 보기 → Ctrl+S = 새 문서 하나 + 새 라벨, 칸은 그 기록의 수정 칸('@' 줄은 떼고 - 12-03 #215 전에는 '#').
//   5) 고치기 = 그 문서의 바뀐 칸만. + 날짜로 둘째 날 → dates 두 개, 그 날 메모 칸에도 · 메모 화면에 📅 칩 둘 · 칩 × 다 빼기 = date null, 안내의 되돌리기 = 원래대로.
//   6) ☑ 체크리스트 단추·Enter 이어 쓰기·☐ 누르기 = 체크하고 맨 아래로(줄긋기)·▲▼(P10-5), 칸의 ☐ 완료 = 곧바로 그 칸만. '+ 메모'는 없다(P10-3).
//   8) 단축키 그날 새 메모(보는 날)·날짜 없는 새 메모.
//   7) 쓰던 글 보관: 새 기록 칸에 적고 2초 → 새로고침 → 다시 열면 '저장하지 않은 글' → 되살리기, 버리기면 다시 묻지 않는다(IndexedDB sp5-drafts-{uid}).
//   9) 저장하는 동안 친 글(P22-2): Ctrl+S 바로 뒤에 친 글이 저장이 끝나도 칸에 남는다 · 끊긴 동안 저장을 기다리며 친 글도 남고, 다시 저장하면 서버까지.
//  10) 펼침·접힘 기억(11-23): 펼친 긴 메모·접은 짧은 메모가 새로고침해도 그대로 · 메모 화면 목록 줄도 같은 값 · 펼친 본문은 28rem 상자 안 스크롤(아래 끝 흐림) · 카드 누르기 = 옆 칸 보기는 전체.
//
//   npm run emu · npm run dev:emu (켜 둔다) → node tools/inspect-notes.mjs
// 에뮬레이터 teacher 계정의 개인 공간에 점검 기록(insp_nt…)·라벨을 심고 끝에 지운다.
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { emulator, launch, newPage, open, report, restorer, sel, serverUntil, waitFor } from './lib/probe.mjs';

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
/** 그날 문서들의 updatedAt (어느 문서가 바뀌었나 보기) */
const stamps = async () => {
  const snap = await getDocs(query(collection(em.db, 'spaces', sid, 'items'), where('date', '==', DAY)));
  return Object.fromEntries(snap.docs.map((d) => [d.id, d.data().updatedAt?.toMillis() ?? 0]));
};
const changed = (a, b) => Object.keys({ ...a, ...b }).filter((id) => a[id] !== b[id]);
const startedAt = Date.now();
const stamp = { deletedAt: null, updatedAt: serverTimestamp(), v: 1, createdAt: startedAt, authorId: uid };
const NOTES = {
  insp_nt1: { text: '점검 기록 하나', labelIds: ['insp_nc'], order: 'Zz1', linkIds: ['x'] },
  insp_nt2: { text: '점검 기록 둘', labelIds: [], order: 'Zz2', favorite: true },
  insp_nt3: { text: '점검 장보기\n☐ 우유\n☑ 빵\n☐ 달걀', labelIds: [], order: 'Zz3' },
  insp_nt4: { text: '점검 긴 기록 '.repeat(20), labelIds: [], order: 'Zz4' },
  insp_nt9: { text: '점검 다른 날 기록', labelIds: [], order: 'Zz1', date: '2026-10-09' },
  insp_nm1: { text: '점검 메모', labelIds: [], order: 'Zz1', date: null },
};

try {
  await setDoc(labelRef('insp_np'), { kind: 'note', name: '점검상위', color: 'blue', parentId: null, order: 'Zz1', ...stamp });
  await setDoc(labelRef('insp_nc'), { kind: 'note', name: '점검하위', color: 'green', parentId: 'insp_np', order: 'Zz2', ...stamp });
  undo.add(() => deleteDoc(labelRef('insp_np')));
  undo.add(() => deleteDoc(labelRef('insp_nc')));
  for (const [id, data] of Object.entries(NOTES)) {
    await setDoc(itemRef(id), { kind: 'note', date: DAY, ...data, ...stamp });
    undo.add(() => deleteDoc(itemRef(id)));
  }

  const { page, errors } = await newPage(browser);
  await open(page, `#/day/${DAY}`);
  const card = (id) => page.locator(sel('entry-card', id));
  const shownIds = () => page.locator(`${sel('day-journal')} ${sel('entry-card')}`).evaluateAll((els) => els.map((e) => e.dataset.entryCard));

  r.section('하루 화면 기록 칸');
  r.check(await waitFor(card('insp_nt3')), '심은 기록 카드가 보인다');
  r.check((await card('insp_nt9').count()) === 0 && (await card('insp_nm1').count()) === 0, '다른 날 기록·메모는 없다');
  const chip = card('insp_nt1').locator(sel('entry-chip', 'insp_nc'));
  r.check(await chip.isVisible(), '라벨 칩');
  r.check((await chip.getAttribute('title')) === '점검상위 › 점검하위 - 눌러서 완료', '하위 라벨 칩 = 상위 › 하위 (누르면 완료)');
  r.check((await card('insp_nt3').locator(sel('entry-checks')).getAttribute('data-entry-checks')) === '1/3', '☑ 1/3');
  r.check((await card('insp_nt1').locator(sel('entry-links')).textContent()).includes('1'), '🔗 링크 수');
  r.check((await card('insp_nt4').getAttribute('data-entry-collapsed')) === '1', '긴 기록은 접혀 있다');
  const firstShown = (await shownIds()).filter((id) => id.startsWith('insp_'))[0];
  r.check(firstShown === 'insp_nt2', `즐겨찾기한 기록이 맨 위 (${firstShown})`);

  r.section('완료·즐겨찾기·체크 줄·순서 = 문서 하나');
  let before = await stamps();
  await chip.click();
  r.check(await waitFor(async () => (await card('insp_nt1').getAttribute('data-entry-done')) === '1', 2000), '라벨 칩 누르면 곧바로 완료로 보인다');
  const done = await serverUntil(() => read('insp_nt1'), (d) => d?.done === true);
  r.check(done?.done === true && typeof done.doneAt === 'number', '서버: done·doneAt');
  const doneDeco = await card('insp_nt1').locator(sel('entry-title')).evaluate((el) => getComputedStyle(el).textDecorationLine);
  r.check(doneDeco === 'none', `끝낸 메모 제목에 줄긋기 없음 - 흐린 글만 (12-21) (${doneDeco})`);
  let after = await serverUntil(stamps, (s) => changed(before, s).length > 0);
  r.check(JSON.stringify(changed(before, after)) === JSON.stringify(['insp_nt1']), `바뀐 문서는 그 기록 하나 (${changed(before, after).join(',')})`);
  await card('insp_nt1').locator(sel('entry-favorite-toggle')).click();
  r.check((await serverUntil(() => read('insp_nt1'), (d) => d?.favorite === true))?.favorite === true, '☆ = 즐겨찾기');
  r.check(await waitFor(async () => (await shownIds()).filter((id) => id.startsWith('insp_'))[0] !== 'insp_nt3'), '즐겨찾기는 위로');
  await card('insp_nt1').locator(sel('entry-favorite-toggle')).click();
  r.check((await serverUntil(() => read('insp_nt1'), (d) => d?.favorite === undefined))?.favorite === undefined, '★ 한 번 더 = 풀기 (칸을 지운다)');
  before = await stamps();
  await card('insp_nt3').locator(sel('check-line', 1)).click();
  const checked = await serverUntil(() => read('insp_nt3'), (d) => d?.text?.includes('☑ 우유'));
  r.check(checked?.text === '점검 장보기\n☑ 우유\n☑ 빵\n☐ 달걀', '체크 줄 누르기 = 그 글자만');
  after = await serverUntil(stamps, (s) => changed(before, s).length > 0);
  r.check(JSON.stringify(changed(before, after)) === JSON.stringify(['insp_nt3']), '체크도 문서 하나');
  r.check(await waitFor(async () => (await card('insp_nt3').locator(sel('entry-checks')).getAttribute('data-entry-checks')) === '2/3'), '☑ 2/3');
  r.check((await page.locator(sel('toast')).count()) === 0, '완료·즐겨찾기·체크에는 안내가 뜨지 않는다 (V4 그대로)');
  before = await stamps();
  await card('insp_nt4').locator(sel('entry-up')).click();
  after = await serverUntil(stamps, (s) => changed(before, s).length > 0);
  r.check(changed(before, after).length === 1, `▲ 한 번 = 문서 하나의 order (${changed(before, after).join(',')})`);

  r.section('지우기 = 지운 표시 → 되돌리기');
  await card('insp_nt3').hover();
  await card('insp_nt3').locator(sel('entry-delete')).click();
  const removed = await serverUntil(() => read('insp_nt3'), (d) => !!d?.deletedAt);
  r.check(!!removed?.deletedAt && removed.text.includes('장보기'), '서버: 지운 표시 (문서는 남는다)');
  r.check(await waitFor(async () => (await card('insp_nt3').count()) === 0), '목록에서 빠진다');
  await page.locator(sel('toast')).filter({ hasText: '메모를 삭제했습니다' }).locator('[data-toast-action="되돌리기"]').click();
  r.check((await serverUntil(() => read('insp_nt3'), (d) => d?.deletedAt === null))?.deletedAt === null, '안내의 되돌리기 → 되살아난다');
  r.check(await waitFor(card('insp_nt3')), '카드가 돌아온다');

  r.section('새 메모 칸 → #라벨# → 저장 = 문서 하나 + 새 라벨 → 수정 칸');
  undo.add(async () => {
    const snap = await getDocs(collection(em.db, 'spaces', sid, 'items'));
    for (const d of snap.docs) if (d.data().createdAt >= startedAt && String(d.data().text).includes('점검') && !d.id.startsWith('insp_')) await deleteDoc(d.ref);
    const labels = await getDocs(collection(em.db, 'spaces', sid, 'labels'));
    for (const d of labels.docs) if (d.data().name === '점검새라벨') await deleteDoc(d.ref);
  });
  const panel = page.locator(sel('note-panel'));
  await page.locator(sel('journal-add')).click();
  r.check(await waitFor(panel), '+ 추가 → 오른쪽에 새 메모 칸');
  r.check((await panel.getAttribute('data-note-panel')) === 'new' && (await panel.getAttribute('data-note-dates')) === DAY, '새 메모 (그날 날짜 링크)');
  r.check(await page.evaluate(() => document.activeElement?.hasAttribute('data-note-text-input')), '열면 커서가 내용 칸에');
  r.check((await panel.locator('[data-label-pick][aria-pressed="true"]').count()) === 1, '맨 위 라벨을 골라 둔다');
  r.check((await page.locator(sel('note-date-chip', DAY)).count()) === 1, '📅 날짜 칩 = 보던 날');
  await page.keyboard.type('점검 새 기록');
  await page.keyboard.press('Enter');
  await page.keyboard.type('#점검새라벨#');
  r.check(await waitFor(page.locator(sel('hash-label', '점검새라벨'))), "'#점검새라벨#' 미리 보기 (새로 만듦)");
  before = await stamps();
  await page.keyboard.press('Control+s');
  r.check(await waitFor(async () => (await panel.getAttribute('data-note-panel')) === 'edit'), 'Ctrl+S → 그 기록의 수정 칸이 된다');
  const newId = await panel.getAttribute('data-note-id');
  after = await serverUntil(stamps, (s) => changed(before, s).length > 0);
  r.check(JSON.stringify(changed(before, after)) === JSON.stringify([newId]), `서버에 새 기록 문서 하나 (${changed(before, after).join(',')})`);
  const made = await read(newId);
  r.check(made?.kind === 'note' && made.date === DAY && made.text === '점검 새 기록' && made.deletedAt === null, "새 문서 모양 ('#라벨#' 줄은 떼고)");
  const newLabel = (await getDocs(collection(em.db, 'spaces', sid, 'labels'))).docs.find((d) => d.data().name === '점검새라벨');
  r.check(!!newLabel && made.labelIds.includes(newLabel.id), '새 라벨이 생기고 기록에 붙는다');
  r.check((await page.locator(sel('note-text-input')).inputValue()) === '점검 새 기록', "칸의 글에서도 '#라벨#' 줄이 빠진다");
  r.check(await waitFor(async () => ((await card(newId).getAttribute('class')) ?? '').includes('ring-primary')), '목록의 그 카드를 짚는다');

  r.section('고치기 = 바뀐 칸만 / 날짜 링크 더하기·빼기 (같은 문서)');
  before = await stamps();
  await page.locator(sel('note-text-input')).fill('점검 새 기록 (고침)');
  await page.locator(sel('note-save')).click();
  r.check((await serverUntil(() => read(newId), (d) => d?.text === '점검 새 기록 (고침)'))?.text === '점검 새 기록 (고침)', '서버: 글이 바뀐다');
  after = await serverUntil(stamps, (s) => changed(before, s).length > 0);
  r.check(JSON.stringify(changed(before, after)) === JSON.stringify([newId]), '바뀐 문서는 그 기록 하나');
  const DAY2 = '2026-10-21';
  await page.locator(sel('note-date-add')).click();
  await page.locator(sel('picker-day', DAY2)).click();
  r.check((await page.locator(sel('note-date-chip', DAY2)).count()) === 1, '+ 날짜 → 둘째 날 칩');
  before = await stamps();
  await page.locator(sel('note-save')).click();
  const two = await serverUntil(() => read(newId), (d) => d?.dates?.length === 2);
  r.check(JSON.stringify(two?.dates) === JSON.stringify([DAY, DAY2]) && two.date === DAY, `dates 두 개·date = 가장 이른 날 (${JSON.stringify(two?.dates)})`);
  r.check(await waitFor(card(newId)), '보던 날 메모 칸에 그대로');
  await open(page, `#/day/${DAY2}`);
  r.check(await waitFor(card(newId), 8000), '둘째 날 메모 칸에도 같은 카드');
  await open(page, '#/memo');
  await page.locator(sel('filter-chip', 'all')).click();
  const memoCard = page.locator(`${sel('entry-card', newId)}`);
  r.check(await waitFor(memoCard, 8000), '메모 화면에도');
  // 날짜 칩은 머리줄 오른쪽 끝에 하나 - 가장 늦은 날 + '외 n' (12-11 사용자 '날짜가 한 줄을 차지 - 오른쪽 상단에 조그맣게')
  const memoChip = memoCard.locator('[data-entry-date-chip]');
  r.check((await memoChip.count()) === 1 && (await memoChip.getAttribute('data-entry-date-chip')) === DAY2 && ((await memoChip.textContent()) ?? '').includes('외 1'), `메모 화면 카드에 📅 칩 하나 - 가장 늦은 날 + 외 1 (${await memoChip.textContent()})`);
  await memoChip.click();
  r.check(await waitFor(async () => new URL(page.url()).hash === `#/day/${DAY2}`), '칩 → 그날 하루 화면');
  // 아래는 DAY 하루 화면에서 본다 - 주소만 바꿔 돌아간다(다시 읽지 않는다 - 열린 칸은 그대로)
  await page.evaluate((d) => (location.hash = `#/day/${d}`), DAY);
  await waitFor(async () => new URL(page.url()).hash === `#/day/${DAY}`);
  // 칩 × 로 둘 다 빼기 = 날짜 없는 메모 (같은 문서)
  await waitFor(panel);
  await page.locator(sel('note-date-remove', DAY2)).click();
  await page.locator(sel('note-date-remove', DAY)).click();
  r.check(await waitFor(page.locator(sel('note-dates-empty'))), "칩을 다 빼면 '날짜 없음'");
  await page.locator(sel('note-save')).click();
  const toMemo = await serverUntil(() => read(newId), (d) => d?.date === null);
  r.check(toMemo?.date === null && toMemo.dates === undefined && toMemo.fromDate === undefined && toMemo.text === '점검 새 기록 (고침)', '저장 → date null · dates 걷음 (같은 문서)');
  r.check(await waitFor(async () => (await card(newId).count()) === 0), '그날 메모 칸에서 빠진다');
  await page.locator(sel('toast')).filter({ hasText: '메모를 저장했습니다' }).last().locator('[data-toast-action="되돌리기"]').click();
  const back = await serverUntil(() => read(newId), (d) => d?.date === DAY);
  r.check(back?.date === DAY && back.dates?.length === 2 && back.text === '점검 새 기록 (고침)', '안내의 되돌리기 → 두 날짜 링크로');
  r.check(await waitFor(card(newId)), '카드가 돌아온다');

  r.section('체크리스트·완료·+ 메모 없음');
  const input = page.locator(sel('note-text-input'));
  await input.fill('점검 할 일');
  await input.press('End');
  await page.locator(sel('checklist-toggle')).click();
  r.check((await input.inputValue()) === '☐ 점검 할 일', '☑ 체크리스트 → 줄 앞에 ☐');
  await input.press('End');
  await input.press('Enter');
  await page.keyboard.type('우유');
  r.check((await input.inputValue()) === '☐ 점검 할 일\n☐ 우유', 'Enter → 다음 줄도 ☐');
  // 쓰는 칸 체크리스트 (P10-5): ☐ 누르기 = 체크하고 덩이 맨 아래로·줄긋기, ▲▼ = 같은 무리끼리
  await input.press('Enter');
  await page.keyboard.type('빵');
  const row = (i) => page.locator(sel('check-row', i));
  r.check(await waitFor(row(1)), '체크 줄이 있으면 줄긋기 그림');
  const glyph = await row(1).boundingBox();
  await page.mouse.click(glyph.x + 4, glyph.y + glyph.height / 2);
  r.check(await waitFor(async () => (await input.inputValue()) === '☐ 점검 할 일\n☐ 빵\n☑ 우유'), `☐ 누르기 → 체크하고 맨 아래로 (${JSON.stringify(await input.inputValue())})`);
  r.check((await row(2).getAttribute('data-check-state')) === 'done', '체크한 줄 그림');
  r.check((await row(2).locator('span').nth(1).evaluate((el) => getComputedStyle(el).textDecorationLine)) === 'line-through', '체크한 줄에 줄긋기');
  // 그림과 글 칸의 줄이 겹친다 (같은 여백·같은 줄 높이 - 글 칸 위 테두리 + 위 여백 자리에 그림의 첫 줄)
  const firstLineTop = await input.evaluate((el) => {
    const cs = getComputedStyle(el);
    return el.getBoundingClientRect().top + parseFloat(cs.borderTopWidth) + parseFloat(cs.paddingTop);
  });
  const row0 = await row(0).boundingBox();
  r.check(Math.abs(row0.y - firstLineTop) <= 0.5, `그림의 첫 줄 = 글 칸 첫 줄 (${row0.y} / ${firstLineTop})`);
  await page.locator(sel('check-down', 0)).click();
  r.check(await waitFor(async () => (await input.inputValue()) === '☐ 빵\n☐ 점검 할 일\n☑ 우유'), '▼ = 체크 안 한 줄끼리 맞바꾸기');
  r.check((await page.locator(sel('check-down', 1)).count()) === 0 || (await page.locator(sel('check-down', 1)).isDisabled()), '체크한 무리로는 못 내려간다');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  before = await stamps();
  await page.locator(sel('note-flag', 'done')).click();
  r.check((await serverUntil(() => read(newId), (d) => d?.done === true))?.text === '점검 새 기록 (고침)', '칸의 ☐ 완료 = 곧바로 그 칸만 (쓰던 글은 저장하지 않는다)');
  r.check((await input.inputValue()) === '☐ 빵\n☐ 점검 할 일\n☑ 우유', '쓰던 글은 칸에 그대로');
  await page.locator(sel('note-close')).click();
  r.check(await waitFor(async () => (await panel.count()) === 0), '닫기 → 칸이 닫힌다 (저장 없이)');
  r.check((await page.locator(sel('journal-add-memo')).count()) === 0, "하루 메모 칸에 '+ 메모'는 없다 (+ 추가 하나)");

  r.section('단축키 그날 새 메모·날짜 없는 새 메모 (PC 머리줄 ＋ 새로는 뺐다 - P10-1)');
  await page.evaluate(() => window.sp5.runShortcut('newNote'));
  r.check(await waitFor(async () => (await panel.getAttribute('data-note-dates')) === DAY && (await panel.getAttribute('data-note-panel')) === 'new'), '그날 새 메모 → 보는 날 날짜 링크');
  await page.locator(sel('note-close')).click();
  await page.evaluate(() => window.sp5.runShortcut('newMemo'));
  r.check(await waitFor(async () => (await panel.getAttribute('data-note-dates')) === ''), '날짜 없는 새 메모 → 날짜 칩 없음');
  await page.locator(sel('note-close')).click();

  r.section('쓰던 글 보관 (이 기기)');
  await page.locator(sel('journal-add')).click();
  await waitFor(panel);
  await page.keyboard.type('점검 쓰던 글');
  await page.waitForTimeout(2600);
  r.check(
    await page.evaluate(async (u) => (await indexedDB.databases()).some((d) => d.name === `sp5-drafts-${u}`), uid),
    `IndexedDB sp5-drafts-{uid}가 생긴다`,
  );
  await page.reload();
  await waitFor(page.locator(sel('day-journal')), 10000);
  r.check((await panel.count()) === 0, '새로고침 → 칸이 없다');
  await page.locator(sel('journal-add')).click();
  r.check(await waitFor(page.locator(sel('draft-offer'))), "다시 열면 '저장하지 않은 글이 있습니다'");
  r.check((await page.locator(sel('note-text-input')).inputValue()) === '', '묻기만 하고 칸은 비어 있다');
  await page.locator(sel('draft-restore')).click();
  r.check((await page.locator(sel('note-text-input')).inputValue()) === '점검 쓰던 글', '되살리기 → 적던 글');
  await page.locator(sel('note-close')).click();
  await page.locator(sel('journal-add')).click();
  r.check(await waitFor(page.locator(sel('draft-offer'))), '닫아도 보관은 남는다 (다시 묻는다)');
  await page.locator(sel('draft-discard')).click();
  await page.locator(sel('note-close')).click();
  await page.locator(sel('journal-add')).click();
  await page.waitForTimeout(1500);
  r.check((await page.locator(sel('draft-offer')).count()) === 0, '버리기 → 다시 묻지 않는다');
  await page.locator(sel('note-close')).click();

  // 9) 저장하는 동안 친 글 (P22-2)
  await page.locator(sel('journal-add')).click();
  const box = page.locator(sel('note-text-input'));
  await waitFor(box);
  await box.click();
  await page.keyboard.type('점검 저장 중');
  await page.keyboard.press('Control+s');
  await page.keyboard.type(' 이어 친 글');
  await waitFor(page.locator(sel('note-panel', 'edit')));
  const heldId = await page.locator(sel('note-panel')).getAttribute('data-note-id');
  undo.add(() => deleteDoc(itemRef(heldId)));
  r.check(!!(await serverUntil(() => read(heldId), (d) => !!d)), '새 메모 저장이 서버에 닿았다');
  await page.waitForTimeout(500);
  r.check((await box.inputValue()) === '점검 저장 중 이어 친 글', '평소 연결: Ctrl+S 바로 뒤에 친 글이 남는다', `칸: ${await box.inputValue()}`);
  await page.keyboard.press('Control+s');
  r.check(!!(await serverUntil(() => read(heldId), (d) => d?.text === '점검 저장 중 이어 친 글')), '다시 저장 = 이어 친 글까지 서버에');
  const heldCtx = page.context();
  await heldCtx.setOffline(true);
  await page.keyboard.type(' 끊긴 글');
  await page.keyboard.press('Control+s');
  await page.waitForTimeout(300);
  await page.keyboard.type(' 또 친 글');
  await page.waitForTimeout(300);
  await heldCtx.setOffline(false);
  r.check(!!(await serverUntil(() => read(heldId), (d) => d?.text === '점검 저장 중 이어 친 글 끊긴 글', 30000)), '끊겼다 이어지면 기다리던 저장이 서버에');
  await page.waitForTimeout(800);
  r.check((await box.inputValue()) === '점검 저장 중 이어 친 글 끊긴 글 또 친 글', '끊긴 동안 친 글이 칸에 남는다', `칸: ${await box.inputValue()}`);
  await page.keyboard.press('Control+s');
  r.check(!!(await serverUntil(() => read(heldId), (d) => d?.text === '점검 저장 중 이어 친 글 끊긴 글 또 친 글')), '다시 저장 = 끊긴 동안 친 글까지 서버에');
  await page.waitForTimeout(300);
  await page.locator(sel('note-close')).click();
  r.check(errors.length === 0, '화면 오류 없음', `화면 오류: ${errors.join(' / ')}`);

  r.section('펼침·접힘 기억 · 펼친 본문은 높이를 정해 그 안에서 스크롤 · 옆 칸 보기는 전체 (11-23)');
  // 긴 글(줄 60개) + 그림 셋 - 펼치면 카드가 한없이 길어지지 않고 그 안에서 스크롤 (새 창 - 앞 묶음의 칸·글 보관과 섞이지 않게)
  const TALL = { text: '점검 긴 펼침\n' + Array.from({ length: 60 }, (_, i) => `줄 ${i + 1}`).join('\n'), labelIds: [], order: 'Zz5' };
  await setDoc(itemRef('insp_nt5'), { kind: 'note', date: DAY, ...TALL, ...stamp });
  undo.add(() => deleteDoc(itemRef('insp_nt5')));
  const { page: p2, errors: e2 } = await newPage(browser);
  await open(p2, `#/day/${DAY}`);
  const card2 = (id) => p2.locator(sel('entry-card', id));
  r.check(await waitFor(card2('insp_nt5')), '긴 메모 카드');
  r.check((await card2('insp_nt5').getAttribute('data-entry-collapsed')) === '1', '처음은 길이대로 접힘');
  await card2('insp_nt5').locator(sel('entry-collapse')).click();
  const capBox = p2.locator(sel('entry-scroll', 'insp_nt5'));
  r.check(await waitFor(capBox), '▶ = 본문이 높이를 정한 상자 안');
  const cap = await capBox.evaluate((el) => ({ h: el.clientHeight, sh: el.scrollHeight, more: el.dataset.scrollMore, rem: parseFloat(getComputedStyle(document.documentElement).fontSize) }));
  r.check(cap.h <= 28 * cap.rem + 1 && cap.sh > cap.h + 100, `상자 높이 ≤ 28rem, 넘친 글은 그 안에 (보이는 ${cap.h}px / 전체 ${cap.sh}px)`);
  r.check(cap.more === '1', '아래로 더 있으면 아래 끝을 흐리게 (data-scroll-more)');
  const titleOutside = await card2('insp_nt5').evaluate((el) => !!el.querySelector('[data-entry-title]') && !el.querySelector('[data-entry-scroll] [data-entry-title]'));
  r.check(titleOutside, '제목은 상자 밖 (늘 보인다)');
  await capBox.hover();
  await p2.mouse.wheel(0, 4000);
  r.check(await waitFor(async () => (await capBox.getAttribute('data-scroll-more')) === '0', 3000), '휠로 끝까지 내리면 흐림이 걷힌다');
  r.check(await waitFor(async () => ((await capBox.evaluate((el) => el.scrollTop)) ?? 0) > 100, 2000), '휠은 상자 안을 굴린다');
  // 짧은 것은 접는다 → 새로고침해도 둘 다 그대로 (이 기기에 기억)
  await card2('insp_nt1').locator(sel('entry-collapse')).click();
  r.check(await waitFor(async () => (await card2('insp_nt1').getAttribute('data-entry-collapsed')) === '1', 2000), '짧은 메모 ▼ = 접힘');
  await p2.reload();
  r.check(await waitFor(card2('insp_nt5')), '새로고침');
  r.check((await card2('insp_nt5').getAttribute('data-entry-collapsed')) === '0', '펼친 긴 메모는 펼친 채');
  r.check((await card2('insp_nt1').getAttribute('data-entry-collapsed')) === '1', '접은 짧은 메모는 접힌 채');
  r.check((await card2('insp_nt4').getAttribute('data-entry-collapsed')) === '1', '손대지 않은 긴 메모는 길이대로');
  // 메모 화면 목록 줄도 같은 값 (같은 메모)
  await p2.goto(p2.url().replace(/#.*$/, '#/memo'));
  await p2.evaluate(async () => {
    const m = await import(window.__appModule('/src/features/memo/memoView.ts'));
    m.useMemoView.setState({ view: 'list' });
  });
  // 즐겨찾기가 있으면 즐겨찾기로 연다 - 전체로
  await p2.locator(sel('filter-chip', 'all')).click();
  r.check(await waitFor(p2.locator(sel('memo-row', 'insp_nt5'))), '메모 화면 목록 줄');
  r.check((await p2.locator(sel('memo-row', 'insp_nt5')).getAttribute('data-memo-row-expanded')) === '1', '하루 칸에서 편 메모는 목록 줄도 펼친 채');
  r.check(await waitFor(p2.locator(`${sel('memo-row', 'insp_nt5')} ${sel('entry-scroll', 'insp_nt5')}`)), '목록 줄 본문도 높이를 정한 상자');
  await p2.evaluate(async () => {
    const m = await import(window.__appModule('/src/features/memo/memoView.ts'));
    m.useMemoView.setState({ view: 'card' });
  });
  // 고르면(카드 누르기) 옆 칸 보기 = 전체가 다 펼쳐진다 (높이 제한 없음)
  await p2.goto(p2.url().replace(/#.*$/, `#/day/${DAY}`));
  await card2('insp_nt5').locator(sel('entry-title')).click();
  const viewBody = p2.locator(`${sel('note-view-body')}`);
  r.check(await waitFor(viewBody), '카드 누르기 = 옆 칸 메모 보기');
  const full = await p2.evaluate(() => {
    const v = document.querySelector('[data-note-view]');
    const text = v?.querySelector('[data-entry-text]');
    return { caps: v?.querySelectorAll('[data-scroll-cap]').length ?? -1, last: (text?.textContent ?? '').includes('줄 60'), h: text?.getBoundingClientRect().height ?? 0 };
  });
  r.check(full.caps === 0 && full.last && full.h > 28 * cap.rem, `옆 칸 보기는 높이 제한 없이 전체 (글 높이 ${Math.round(full.h)}px)`);
  r.check(e2.length === 0, '화면 오류 없음 (펼침 묶음)', `화면 오류: ${e2.join(' / ')}`);
  await p2.context().close();
} catch (e) {
  r.bad(`점검이 멈췄다: ${e?.stack || e}`);
} finally {
  await undo.run();
  await browser.close();
  r.done();
  process.exit();
}
