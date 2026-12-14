// tools/inspect-lite-move.mjs - P89-2 이 기기의 SPL5 자료를 SP5로 (PLAN 6장 'P89' · 5장 'P89-2 한 것').
//   같은 출처(운영은 schoolplanner-v5.web.app · SPL5는 /lite/)라 SP5가 이 기기 SPL5 사본(IndexedDB 'sp5-mirror-lite')을 읽는다 -
//   개발 서버는 SP5(5175)·SPL5(5176)가 다른 출처라 SP5 쪽에 SPL5 사본을 그대로의 꼴로 심고 본다.
//   1) 그때 만든 새 계정 · SPL5 사본이 없으면 묻지 않고 만들지도 않는다
//   2) 사본을 심고 다시 열기 → '📤 이 기기의 SPL5 자료' 창(몇 개인지 - 지운 것·라벨·설정은 세지 않음) · 나중에 = 기억 없음 → 다시 열면 또
//   3) 옮기기 → 안내 · 기억 done · 하루 화면에 일정·메모 · 서버에 들어감(지운 것 빼고) · SPL5 사본 그대로 · 다시 열면 묻지 않는다
//   4) 백업 창 '이 기기의 SPL5 자료' → SP5로 옮기기 = 이미 있는 것은 그대로 · 5) 옮기지 않기 = 기억 no → 다시 열면 묻지 않는다
//   npm run emu · npm run seed · npm run dev:emu (켜 둔다) → node tools/inspect-lite-move.mjs
// ⚠️ 에뮬레이터만. 계정은 그때 만든 새 계정이라 되돌릴 자료가 없다.
import { doc, getDoc } from 'firebase/firestore';
import { emulator, launch, newPage, open, report, sel, serverUntil, waitFor } from './lib/probe.mjs';
import { approveNewAccount } from './lib/sp5Emu.mjs';

const r = report();
const DAY = '2026-10-08';

/** Auth 에뮬레이터에 새 계정 + 메일 확인 + SP5 승인 (inspect-reset과 같게) */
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

/** SPL5 사본을 SPL5가 적는 꼴 그대로 심는다 (data/mirror/db - DB 판 1 · docs 열쇠 [sid, coll, id] · 시각은 { $ts }) */
const seedLite = (page, day) =>
  page.evaluate(
    (d) =>
      new Promise((done, fail) => {
        const req = indexedDB.open('sp5-mirror-lite', 1);
        req.onupgradeneeded = () => {
          req.result.createObjectStore('docs', { keyPath: ['sid', 'coll', 'id'] });
          req.result.createObjectStore('meta', { keyPath: ['sid', 'coll'] });
        };
        req.onerror = () => fail(String(req.error));
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('docs', 'readwrite');
          const ts = { $ts: [1765700000, 0] };
          const base = { createdAt: 1765700000000, authorId: 'lite', updatedAt: ts, deletedAt: null, v: 1, labelIds: [] };
          const put = (coll, id, data) => tx.objectStore('docs').put({ sid: 'u_lite', coll, id, data: { ...base, ...data } });
          put('items', 'lm_e1', { kind: 'event', date: d, text: '라이트에서 옮긴 일정', order: 'a001' });
          put('items', 'lm_e2', { kind: 'event', date: d, text: '라이트에서 지운 일정', order: 'a002', deletedAt: ts });
          put('items', 'lm_n1', { kind: 'note', date: d, text: '라이트에서 옮긴 메모', order: 'a003' });
          put('labels', 'lm_l1', { name: '라이트 라벨', kind: 'note', order: 'a001' });
          put('settings', 'common', { palette: 'forest' });
          tx.oncomplete = () => {
            db.close();
            done(true);
          };
          tx.onerror = () => fail(String(tx.error));
        };
      }),
    day,
  );
const liteRows = (page) =>
  page.evaluate(
    () =>
      new Promise((done) => {
        const req = indexedDB.open('sp5-mirror-lite');
        req.onsuccess = () => {
          const db = req.result;
          const all = db.transaction('docs').objectStore('docs').count();
          all.onsuccess = () => {
            db.close();
            done(all.result);
          };
        };
        req.onerror = () => done(-1);
      }),
  );
const hasLiteDb = (page) => page.evaluate(async () => (await indexedDB.databases()).some((d) => d.name === 'sp5-mirror-lite'));
const local = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
/** 같은 주소를 다시 연다 (goto는 # 만 같으면 다시 열지 않는다) */
async function reopen(page) {
  await page.reload();
  await page.locator(sel('session', 'signed-in')).waitFor({ timeout: 20000 });
}
const toast = (page, text) => page.locator('[data-toast]', { hasText: text });

const browser = await launch();
try {
  r.section('SPL5 사본이 없는 기기');
  const acc = await makeAccount('litemove');
  r.check(acc.ok, '새 계정을 만든다');
  const em = emulator('lite-move');
  const uid = await em.signIn(acc.email);
  const sid = `u_${uid}`;
  const { page, errors } = await newPage(browser);
  await open(page, `#/day/${DAY}`, { as: acc.who });
  const offer = page.locator(sel('lite-move'));
  r.check(!(await waitFor(offer, 4000)), '묻지 않는다');
  r.check(!(await hasLiteDb(page)), 'SPL5 사본을 만들지도 않는다');

  r.section("'📤 이 기기의 SPL5 자료' 창 (P89-2)");
  await seedLite(page, DAY);
  await reopen(page);
  r.check(await waitFor(offer, 10000), '다시 열면 창이 뜬다 (첫 화면 뒤)');
  const count = (await page.locator(sel('lite-move-count')).textContent()) ?? '';
  r.check(count === '일정 1 · 날짜 메모 1', `몇 개인지 - 지운 것·라벨·설정은 세지 않는다 (${count})`);
  await page.locator(sel('lite-move-later')).click();
  r.check(await waitFor(async () => (await offer.count()) === 0), '나중에 → 닫힌다');
  r.check((await local(page, `sp5-lite-move:${uid}`)) === null, '나중에는 기억하지 않는다');
  await reopen(page);
  r.check(await waitFor(offer, 10000), '다시 열면 또 묻는다');

  r.section('옮기기');
  await page.locator(sel('lite-move-go')).click();
  r.check(await waitFor(toast(page, 'SPL5 자료를 SP5로 옮겼습니다'), 15000), '안내: SPL5 자료를 SP5로 옮겼습니다');
  r.check(await waitFor(async () => (await offer.count()) === 0), '창이 닫힌다');
  r.check((await local(page, `sp5-lite-move:${uid}`)) === 'done', "이 계정·이 기기에 기억 'done'");
  const eventCard = page.locator(sel('event-card')).filter({ hasText: '라이트에서 옮긴 일정' });
  r.check(await waitFor(eventCard, 10000), '하루 화면에 옮긴 일정');
  r.check(await waitFor(page.locator(sel('entry-card')).filter({ hasText: '라이트에서 옮긴 메모' }), 10000), '하루 메모 칸에 옮긴 메모');
  const read = async (coll, id) => (await getDoc(doc(em.db, 'spaces', sid, coll, id))).data() ?? null;
  r.check((await serverUntil(() => read('items', 'lm_e1'), (d) => d?.text === '라이트에서 옮긴 일정'))?.deletedAt === null, '서버: 개인 공간에 일정');
  r.check((await read('labels', 'lm_l1'))?.name === '라이트 라벨', '서버: 라벨도 함께');
  r.check((await read('items', 'lm_e2')) === null, '서버: SPL5에서 지운 일정은 옮기지 않는다');
  r.check((await liteRows(page)) === 5, `SPL5 사본은 그대로 (${await liteRows(page)}줄)`);
  await reopen(page);
  r.check(!(await waitFor(offer, 4500)), '옮긴 뒤에는 다시 묻지 않는다');

  r.section("백업 창 '이 기기의 SPL5 자료'");
  await page.evaluate(() => window.sp5.openWindow('backup', { tab: 'backup' }));
  const section = page.locator(sel('settings-section', 'lite-move'));
  r.check(await waitFor(section, 10000), "백업 탭에 '이 기기의 SPL5 자료' 칸");
  r.check(((await section.locator(sel('lite-move-count')).textContent()) ?? '') === '일정 1 · 날짜 메모 1', '몇 개인지');
  await section.locator(sel('backup-lite-move')).click();
  const result = section.locator(sel('lite-move-result'));
  r.check(await waitFor(result, 15000), '옮긴 결과 한 줄');
  const resultText = (await result.textContent()) ?? '';
  r.check(resultText.includes('새로 넣은 것 없음') && resultText.includes('이미 있는 2개는 그대로'), `두 번 옮겨도 겹치지 않는다 (${resultText.trim()})`);
  await page.keyboard.press('Escape');

  r.section('옮기지 않기');
  await page.evaluate((k) => localStorage.removeItem(k), `sp5-lite-move:${uid}`);
  await reopen(page);
  r.check(await waitFor(offer, 10000), '기억을 지우면 다시 묻는다');
  await page.locator(sel('lite-move-no')).click();
  r.check((await local(page, `sp5-lite-move:${uid}`)) === 'no', "옮기지 않기 → 기억 'no'");
  r.check(await waitFor(toast(page, '이 기기의 SPL5 자료'), 5000), '안내: 백업 창에서 언제든 옮긴다');
  await reopen(page);
  r.check(!(await waitFor(offer, 4500)), '다시 열어도 묻지 않는다');
  r.check(errors.length === 0, `화면 오류 0 (${errors.slice(0, 2).join(' / ')})`);
} catch (e) {
  r.bad(`점검이 멈췄다: ${e?.stack ?? e}`);
} finally {
  await browser.close();
  r.done();
  process.exit();
}
