// tools/inspect-first-timetable.mjs - P89-3 시간표 첫 저장 = 수업 칸에 바로 (PLAN 6장 'P89' · 5장 'P89-3 한 것').
//   그때 만든 새 계정(적용된 시간표 없음)으로:
//   1) 적용 칸 '아직 적용한 날이 없습니다 - 처음 저장하면 …' · 표를 채우고 💾 저장 → 안내 '저장하고 … 수업 칸에 넣었습니다' · 하루 화면 과목 · 처음 띠 ⏰ ✓
//      서버: 저장된 시간표 하나 + 적용된 문서 하나(saveId = 그 저장된 시간표)
//   2) 되돌리기 하나 = 저장·적용 둘 다 · 3) 다시 저장(적용된 날이 있다) = 저장만(P37 그대로 - 하루 화면 그대로)
//   기간은 정한 날(2026-10-05 ~ 10-09)로 - 오늘에 기대지 않는다.
//   npm run emu · npm run seed · npm run dev:emu (켜 둔다) → node tools/inspect-first-timetable.mjs
// ⚠️ 에뮬레이터만. 계정은 그때 만든 새 계정이라 되돌릴 자료가 없다.
import { collection, getDocs } from 'firebase/firestore';
import { emulator, launch, newPage, open, report, sel, waitFor } from './lib/probe.mjs';
import { approveNewAccount } from './lib/sp5Emu.mjs';

const r = report();
const DAY = '2026-10-08'; // 목요일 - 표의 칸 '0-4' (1교시 · 목)

async function makeAccount(tag) {
  const who = `new-${tag}-${Date.now().toString(36)}`;
  const email = `${who}@example.com`;
  const res = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'test1234', returnSecureToken: true }),
  });
  const body = await res.json();
  if (res.ok) await approveNewAccount(body.localId, email);
  return { who, email, uid: body.localId, ok: res.ok };
}

const browser = await launch();
try {
  r.section('처음 저장 = 적용까지 (P89-3)');
  const acc = await makeAccount('firsttt');
  r.check(acc.ok, '새 계정을 만든다');
  const em = emulator('first-tt');
  const uid = await em.signIn(acc.email);
  const live = async () => (await getDocs(collection(em.db, 'spaces', `u_${uid}`, 'timetables'))).docs.map((d) => ({ id: d.id, ...d.data() })).filter((d) => !d.deletedAt);

  const { page, errors } = await newPage(browser);
  await open(page, `#/day/${DAY}`, { as: acc.who });
  const subjectOf = async (n) => (await page.locator(`${sel('lesson-card', n)} [data-lesson-subject]`).first().getAttribute('data-lesson-subject').catch(() => null)) ?? '';
  const preset = page.locator(sel('banner-preset')).first();
  if (await waitFor(preset, 4000)) await preset.click();
  const ttStep = page.locator(sel('first-step', 'timetable'));
  r.check(await waitFor(ttStep, 8000), "처음 띠 '⏰ 시간표 넣기'");
  r.check((await ttStep.getAttribute('data-done')) === 'false', '아직 끝나지 않음');
  await ttStep.click();
  const win = sel('timetable-window');
  r.check(await waitFor(page.locator(win), 8000), '시간표 창');
  const gridTab = page.locator(sel('timetable-tab', 'grid'));
  if (await gridTab.count()) await gridTab.click();
  const empty = page.locator(sel('timetable-applied-empty'));
  r.check(await waitFor(empty, 5000), '적용된 시간표 칸이 비어 있다');
  r.check(((await empty.textContent()) ?? '').includes('처음 저장하면 위 기간에 곧바로 적용'), `안내 (${(await empty.textContent())?.trim()})`);
  await page.locator(sel('timetable-from')).fill('2026-10-05');
  await page.locator(sel('timetable-to')).fill('2026-10-09');
  const cell = page.locator(`${win} input[data-cell="0-4"]`);
  await cell.fill('국어');
  await page.locator(sel('timetable-save')).click();
  const toast = page.locator(sel('toast')).filter({ hasText: '수업 칸에 넣었습니다' });
  r.check(await waitFor(toast, 10000), "안내 '저장하고 10/5 ~ 10/9의 수업 칸에 넣었습니다'");
  const saved = await live();
  const savedDoc = saved.find((d) => d.kind === 'saved');
  const appliedDoc = saved.find((d) => d.kind !== 'saved');
  r.check(
    saved.length === 2 && savedDoc?.grid?.['4']?.['1'] === '국어' && appliedDoc?.saveId === savedDoc?.id && appliedDoc?.from === '2026-10-05' && appliedDoc?.to === '2026-10-09',
    `서버: 저장된 시간표 + 적용된 문서(그 기간 · saveId) (${saved.map((d) => `${d.kind ?? '적용'} ${d.from ?? ''}~${d.to ?? ''}`).join(' / ')})`,
  );
  r.check(await waitFor(page.locator(sel('timetable-applied')), 5000), '적용된 시간표 줄이 생긴다');
  await page.keyboard.press('Escape');
  r.check(await waitFor(async () => (await subjectOf(1)) === '국어', 8000), `하루 화면 1교시 = 국어 (${await subjectOf(1)})`);
  r.check(await waitFor(async () => (await page.locator(sel('first-step', 'timetable')).getAttribute('data-done').catch(() => null)) !== 'false', 8000), "처음 띠 '⏰ 시간표 넣기' 끝");

  r.section('되돌리기 하나 = 저장·적용 둘 다');
  await page.locator(sel('toast')).filter({ hasText: '수업 칸에 넣었습니다' }).locator('[data-toast-action="되돌리기"]').click();
  r.check(await waitFor(async () => (await live()).length === 0, 10000), '서버: 시간표 둘 다 빠진다');
  r.check(await waitFor(async () => (await subjectOf(1)) !== '국어', 8000), '하루 화면 과목도 빠진다');

  r.section('적용된 날이 있으면 저장만 (P37 그대로)');
  await page.evaluate(() => window.sp5.openWindow('timetable', { tab: 'grid' }));
  r.check(await waitFor(page.locator(win), 8000), '시간표 창 다시');
  await page.locator(sel('timetable-from')).fill('2026-10-05');
  await page.locator(sel('timetable-to')).fill('2026-10-09');
  await cell.fill('국어');
  await page.locator(sel('timetable-save')).click();
  r.check(await waitFor(page.locator(sel('timetable-applied')), 10000), '처음 저장 - 다시 적용까지');
  await cell.fill('수학');
  await page.locator(sel('timetable-save')).click();
  r.check(await waitFor(page.locator(sel('toast')).filter({ hasText: '수업 칸은 ✅ 적용한 날만 바뀝니다' }), 10000), "둘째 저장 = '저장했습니다 - 적용한 날만'");
  await page.waitForTimeout(800);
  const after = await live();
  r.check(after.length === 2 && after.find((d) => d.kind !== 'saved')?.grid?.['4']?.['1'] === '국어', '서버: 적용된 문서는 그대로 국어 (저장된 시간표만 수학)');
  await page.keyboard.press('Escape');
  r.check(await waitFor(async () => (await subjectOf(1)) === '국어', 5000), '하루 화면도 그대로 국어');
  r.check(errors.length === 0, `화면 오류 0 (${errors.slice(0, 2).join(' / ')})`);
} catch (e) {
  r.bad(`점검이 멈췄다: ${e?.stack ?? e}`);
} finally {
  await browser.close();
  r.done();
  process.exit();
}
