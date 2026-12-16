// tools/inspect-event-memos.mjs - 12-16: '일정 수정' 칸 아래 '📝 이은 메모' (사용자 '일정 수정창 하단에 공간이 남는데 일정 링크 메모를 보여 주면').
//   teacher3(?as=3) 2026-11-04 일정 셋을 심어 본다:
//   ① 메모 둘·일정 하나를 이은 일정 → 이은 메모 2 (이은 일정은 빼고) · 제목(첫 줄)·본문 · 긴 메모는 접힌 채(더 보기 → 펴고 → 접기)
//   ② 이은 것이 없는 일정 → 구역이 없다 · 가로로 넘치지 않는다 · 메모 제목 = 메모 보기 칸.
//
//   npm run emu · npm run dev:emu (켜 둔다) → npm run seed → node tools/inspect-event-memos.mjs   (SHOT=그림.png 면 칸 그림)
// 심은 항목은 끝에 지운다. 이 기기 펼침 기억(sp5-entry-open)은 새 브라우저라 남지 않는다.
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { emulator, launch, newPage, open, pinToday, report, restorer, sel, waitFor } from './lib/probe.mjs';

pinToday('2026-11-20');

const r = report();
const undo = restorer();
const em = emulator('inspect3');
const uid = await em.signIn('teacher3@example.com');
const browser = await launch();
const ref = (id) => doc(em.db, 'spaces', `u_${uid}`, 'items', id);
const tracked = { deletedAt: null, updatedAt: serverTimestamp(), v: 1, createdAt: Date.now(), authorId: uid };

const DAY = '2026-11-04';
const LONG = ['학부모 상담 준비', ...Array.from({ length: 12 }, (_, i) => `${i + 1}. 확인할 것 - 지난 상담 기록과 출결을 다시 본다`)].join('\n');

try {
  const put = async (id, data) => {
    await setDoc(ref(id), { labelIds: [], order: `Zz${id}`, ...data, ...tracked });
    undo.add(() => deleteDoc(ref(id)));
  };
  await put('insp_em_ev', { kind: 'event', date: DAY, text: '학부모 상담', linkIds: ['insp_em_m1', 'insp_em_m2', 'insp_em_ev2'] });
  await put('insp_em_ev2', { kind: 'event', date: DAY, text: '상담 뒤 협의', linkIds: ['insp_em_ev'] });
  await put('insp_em_ev3', { kind: 'event', date: DAY, text: '이은 것 없는 일정' });
  await put('insp_em_m1', { kind: 'note', text: '상담 자료\n성적표 출력\n생활 기록 확인', linkIds: ['insp_em_ev'] });
  await put('insp_em_m2', { kind: 'note', date: DAY, text: LONG, linkIds: ['insp_em_ev'] });

  r.section('일정 수정 칸 아래 이은 메모');
  const { page, errors } = await newPage(browser, process.env.SHOT ? { deviceScaleFactor: 2 } : {});
  await open(page, `#/day/${DAY}`, { as: 3 });
  const card = page.locator(sel('event-card', 'insp_em_ev'));
  r.check(await waitFor(card, 10000), '일정 카드');
  await card.click();
  const panel = page.locator('[data-event-panel="edit"][data-event-id="insp_em_ev"]');
  r.check(await waitFor(panel, 8000), '누르면 일정 수정 칸');
  const memos = panel.locator('[data-event-memos]');
  r.check(await waitFor(memos, 5000), '📝 이은 메모 구역');
  r.check((await memos.getAttribute('data-event-memos')) === '2', `메모만 둘 (이은 일정은 빼고 - ${await memos.getAttribute('data-event-memos')})`);
  const ids = await memos.locator('[data-event-memo]').evaluateAll((els) => els.map((e) => e.getAttribute('data-event-memo')));
  r.check(ids.join() === 'insp_em_m1,insp_em_m2', `이은 차례 (${ids.join()})`);
  const m1 = memos.locator(sel('event-memo', 'insp_em_m1'));
  r.check(
    (await m1.locator('[data-event-memo-open]').textContent()).includes('상담 자료') && (await m1.locator('[data-event-memo-body]').textContent()) === '성적표 출력\n생활 기록 확인',
    '제목 = 첫 줄 · 본문 = 그 아래 줄',
  );
  r.check((await m1.locator('[data-event-memo-more]').count()) === 0, '짧은 메모는 더 보기 없음');

  const m2 = memos.locator(sel('event-memo', 'insp_em_m2'));
  const body2 = m2.locator('[data-event-memo-body]');
  r.check((await body2.getAttribute('data-folded')) === '1', '긴 메모는 접힌 채');
  const [foldedH, lineH] = await body2.evaluate((e) => [e.getBoundingClientRect().height, parseFloat(getComputedStyle(e).lineHeight)]);
  r.check(Math.abs(foldedH - lineH * 5) <= 2, `접힌 높이 = 다섯 줄 (${Math.round(foldedH)}px · 줄 ${lineH}px)`);
  await m2.locator('[data-event-memo-more]').click();
  r.check((await body2.getAttribute('data-folded')) === '0', '더 보기 → 편다');
  const openH = await body2.evaluate((e) => e.getBoundingClientRect().height);
  r.check(openH > foldedH * 2, `편 높이 (${Math.round(openH)}px)`);
  r.check((await m2.locator('[data-event-memo-more]').textContent()).includes('접기'), "편 뒤 '접기'");
  if (process.env.SHOT) {
    await panel.screenshot({ path: process.env.SHOT });
    console.log(`  그림: ${process.env.SHOT}`);
  }
  await m2.locator('[data-event-memo-more]').click();
  r.check((await body2.getAttribute('data-folded')) === '1', '접기 → 다시 접힌다');
  if (process.env.SHOT) await panel.screenshot({ path: process.env.SHOT.replace(/\.png$/, '-folded.png') });

  const over = await memos.evaluate((el) => el.scrollWidth - el.clientWidth);
  r.check(over <= 1, `가로로 넘치지 않는다 (${over}px)`);

  r.section('누르기 · 이은 것 없는 일정');
  await m1.locator('[data-event-memo-open]').click();
  r.check(await waitFor(page.locator('[data-note-view-title]'), 5000), '메모 제목 = 메모 보기 칸');
  await page.evaluate(() => window.sp5.closeAllWindows());
  await page.locator(sel('event-card', 'insp_em_ev3')).click();
  const panel3 = page.locator('[data-event-panel="edit"][data-event-id="insp_em_ev3"]');
  r.check(await waitFor(panel3, 8000), '이은 것 없는 일정 칸');
  r.check((await panel3.locator('[data-event-memos]').count()) === 0, '이은 메모가 없으면 구역이 없다');

  r.check(errors.length === 0, '화면 오류 없음', errors.join(' | '));
} catch (e) {
  r.bad(`점검이 멈췄습니다: ${e.stack ?? e}`);
} finally {
  await undo.run();
  await browser.close();
  r.done();
  process.exit();
}
