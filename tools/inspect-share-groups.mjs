// tools/inspect-share-groups.mjs - P8-4: 공유 그룹을 두 계정(teacher · teacher2 = ?as=2)으로 실제 크롬에서 본다.
//   만들기(공간 문서·초대 코드·기본 라벨·이름) · 공간 고르기(하루 화면 = 둘째 줄 공간 칩, 메모 화면 = 머리줄 📂 - P17-1) · 그룹에 쓴 일정 = 그룹 공간 ·
//   초대 코드로 참여 · 서로의 글이 보인다 · 개인 공간으로 바꾸면 그룹 것이 안 보인다 · 나가기 · 그룹 지우기(아래 자료째)
//   P14-1: 그룹장만 🔄 코드 바꾸기(옛 코드 문서 지움) · 구성원 × 내보내기(코드도 바뀜, 옛 코드로 못 들어옴) · 🚫 초대 닫기 → 🔑 다시 열기
//
//   npm run emu · npm run dev:emu (켜 둔다) → npm run seed → node tools/inspect-share-groups.mjs
import { collection, deleteDoc, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { emulator, launch, newPage, open, report, restorer, sel, serverUntil, waitFor } from './lib/probe.mjs';

const r = report();
const undo = restorer();
const em = emulator();
const uidA = await em.signIn('teacher@example.com');
const emB = emulator('inspectB');
const uidB = await emB.signIn('teacher2@example.com');
const browser = await launch();
const DAY = '2027-10-04';
const NAME = '공유점검 그룹';

const myGroups = async () => (await getDocs(query(collection(em.db, 'spaces'), where(`members.${uidA}`, 'in', ['owner', 'member'])))).docs.filter((d) => d.data().name === NAME);
undo.add(async () => {
  for (const g of await myGroups()) {
    for (const c of ['items', 'labels', 'people', 'series', 'lessonDays', 'notices', 'evaluations', 'timetables', 'settings']) for (const d of (await getDocs(collection(em.db, 'spaces', g.id, c))).docs) await deleteDoc(d.ref);
    if (g.data().inviteCode) await deleteDoc(doc(em.db, 'spaceInvites', g.data().inviteCode)).catch(() => {});
    await deleteDoc(g.ref);
  }
});

/** 보는 공간 = 둘째 줄 그 공간 칩이 눌린 것 (하루·주간·월간·년간 - P17-1) */
const viewing = (page, sid) => page.locator(`${sel('space-chip', sid)}[aria-pressed="true"]`);
const noPicker = async (page) => (await page.locator('[data-space-chips], [data-space-select]').count()) === 0;

/** 그 공간에 일정 하나 (쓰는 칸으로) */
async function addEvent(page, sid, text) {
  await page.evaluate(([s, d]) => window.sp5.openWindow('event', { sid: s, date: d }), [sid, DAY]);
  const panel = page.locator(sel('event-panel', 'new'));
  await panel.locator(sel('event-text-input')).fill(text);
  await page.locator(sel('event-save')).click();
  await page.waitForTimeout(500);
  await page.evaluate(() => window.sp5.closeAllWindows());
}

try {
  const A = await newPage(browser);
  A.dialogs.answer = true;
  await open(A.page, `#/day/${DAY}`);

  r.section('만들기');
  r.check(await noPicker(A.page), '든 그룹이 없으면 공간 칩(📂)이 없다');
  await A.page.locator(sel('account')).click();
  await A.page.locator(sel('account-groups')).click();
  r.check(await waitFor(A.page.locator(sel('groups-window')), 8000), "계정 칸 '👥 공유 그룹' → 공유 그룹 창");
  await A.page.locator(sel('group-new-name')).fill(NAME);
  await A.page.locator(sel('group-create')).click();
  const made = (await serverUntil(myGroups, (l) => l.length === 1, 10000))[0];
  const gid = made?.id ?? '';
  const g = made?.data() ?? {};
  r.check(gid.startsWith('g_') && g.kind === 'group' && g.ownerId === uidA && g.members?.[uidA] === 'owner' && /^[A-Z2-9]{8}$/.test(g.inviteCode ?? ''), `그룹 공간 문서 (${gid} · 코드 ${g.inviteCode})`);
  r.check((await getDoc(doc(em.db, 'spaceInvites', g.inviteCode ?? 'x'))).data()?.sid === gid, '초대 코드 → 그룹 (spaceInvites)');
  const labels = await serverUntil(async () => (await getDocs(collection(em.db, 'spaces', gid, 'labels'))).size, (n) => n > 0);
  r.check(labels > 0, `그룹 기본 라벨 (${labels}개 - 라벨은 그룹 것)`);
  r.check(!!(await serverUntil(async () => (await getDoc(doc(em.db, 'spaces', gid, 'people', uidA))).exists(), (x) => x)), '구성원 이름 (people/나)');
  r.check(await waitFor(viewing(A.page, gid), 8000), '만들면 그 그룹을 본다 (둘째 줄 공간 칩에 그룹)');
  r.check((await A.page.locator('[data-space-select]').count()) === 0, '하루 화면에는 머리줄 📂가 없다 (칩만)');
  r.check(((await A.page.locator(sel('group-code-text')).textContent()) ?? '') === g.inviteCode, '창에 초대 코드');
  await A.page.evaluate(() => window.sp5.closeAllWindows());

  r.section('그룹에 쓰기');
  await addEvent(A.page, gid, '공유점검 그룹 일정');
  const ev = await serverUntil(async () => (await getDocs(collection(em.db, 'spaces', gid, 'items'))).docs.map((d) => d.data()), (l) => l.some((x) => x.text === '공유점검 그룹 일정'));
  r.check(ev.some((x) => x.text === '공유점검 그룹 일정'), '그룹 공간에 쓴 일정 = spaces/g_…/items');
  r.check(await waitFor(A.page.locator('[data-event-card]', { hasText: '공유점검 그룹 일정' }), 8000), '그룹 공간 화면에 그 일정');

  r.section('초대 코드로 참여 (teacher2)');
  const B = await newPage(browser);
  B.dialogs.answer = true;
  await open(B.page, `#/day/${DAY}`, { as: '2' });
  await B.page.evaluate(() => window.sp5.openWindow('group'));
  r.check(/^[A-HJ-NP-Z2-9]{8}$/.test(String(g.inviteCode)), `새 초대 코드는 8자리 (${g.inviteCode})`);
  await B.page.locator(sel('group-join-code')).fill('https://school');
  await B.page.locator(sel('group-join')).click();
  r.check(await waitFor(B.page.locator(sel('toast')).filter({ hasText: '코드를 다시 확인' }), 8000), '주소를 붙여 넣으면 코드를 다시 확인하라는 안내');
  await B.page.locator(sel('group-join-code')).fill(` ${String(g.inviteCode).toLowerCase()} `);
  await B.page.locator(sel('group-join')).click();
  const joined = await serverUntil(async () => (await getDoc(doc(em.db, 'spaces', gid))).data(), (d) => d?.members?.[uidB] === 'member');
  r.check(joined?.members?.[uidB] === 'member', '참여 = members.{나} = member (소문자·띄어쓰기도 받는다)');
  r.check(await waitFor(viewing(B.page, gid), 8000), '참여하면 그 그룹을 본다');
  r.check(await waitFor(B.page.locator('[data-event-card]', { hasText: '공유점검 그룹 일정' }), 10000), "teacher2 화면에 teacher가 쓴 그룹 일정");
  r.check(await waitFor(async () => ((await B.page.locator(sel('group-members')).textContent()) ?? '').includes('2명'), 8000), '구성원 2명');
  await B.page.evaluate(() => window.sp5.closeAllWindows());
  await addEvent(B.page, gid, '공유점검 둘째 일정');
  r.check(await waitFor(A.page.locator('[data-event-card]', { hasText: '공유점검 둘째 일정' }), 10000), 'teacher 화면에 teacher2가 쓴 일정이 들어온다');

  r.section('공간 바꾸기');
  const chipText = (await A.page.locator(sel('space-chip', gid)).textContent()) ?? '';
  r.check(chipText.includes(NAME) && ((await A.page.locator(sel('space-chip', `u_${uidA}`)).textContent()) ?? '').includes('개인'), `칩 글자 (${chipText})`);
  await A.page.locator(sel('space-chip', `u_${uidA}`)).click();
  r.check(await waitFor(viewing(A.page, `u_${uidA}`), 5000), "칩 '🔒 개인'을 누르면 개인 공간");
  r.check(await waitFor(async () => (await A.page.locator('[data-event-card]', { hasText: '공유점검' }).count()) === 0, 8000), '개인 공간에는 그룹 일정이 없다');
  await A.page.reload();
  await A.page.locator(sel('session', 'signed-in')).waitFor({ timeout: 20000 });
  r.check(await waitFor(viewing(A.page, `u_${uidA}`), 8000), '고른 공간은 이 기기에 남는다 (다시 열어도 개인)');
  await A.page.locator(sel('space-chip-settings')).click();
  r.check(await waitFor(A.page.locator(sel('settings-window')), 5000), '칩 끝 ⚙️ = 환경설정 (P103)');
  await A.page.evaluate(() => window.sp5.closeAllWindows());
  await A.page.locator(sel('more-menu')).click();
  await A.page.locator(sel('menu-item', 'group')).click();
  r.check(await waitFor(A.page.locator(sel('groups-window')), 5000), '⋮ 👥 공유 그룹 관리 = 공유 그룹 창 (P103)');
  await A.page.evaluate(() => window.sp5.closeAllWindows());
  // 메모 화면(둘째 줄이 없다)은 머리줄 📂 드롭다운 그대로 - 고른 공간은 화면을 오가도 하나
  await A.page.evaluate(() => (location.hash = '#/memo'));
  r.check(await waitFor(A.page.locator(sel('space-select', `u_${uidA}`)), 5000), '메모 화면 = 머리줄 📂 (하루 화면에서 고른 개인 그대로)');
  r.check((await A.page.locator('[data-space-chips]').count()) === 0, '메모 화면에는 공간 칩이 없다');
  await A.page.locator('[data-space-select]').click();
  r.check(await A.page.locator(sel('space-manage')).isVisible(), "📂 목록 끝 '👥 그룹 관리…'");
  await A.page.locator(sel('space-option', gid)).click();
  r.check(await waitFor(A.page.locator(sel('space-select', gid)), 5000), '📂로 그룹을 고른다');
  await A.page.evaluate((d) => (location.hash = `#/day/${d}`), DAY);
  r.check(await waitFor(viewing(A.page, gid), 5000), '하루 화면으로 돌아오면 그 그룹 칩이 눌려 있다');
  r.check(await waitFor(A.page.locator('[data-event-card]', { hasText: '공유점검 둘째 일정' }), 8000), '다시 그룹으로');

  r.section('끊긴 채 시작 (P22-3 - Firestore만 막는다, 로그인은 그대로)');
  const choice = () => A.page.evaluate(() => JSON.parse(localStorage.getItem('sp5-space') ?? '{}').state ?? {});
  await waitFor(async () => (await choice()).names?.[gid] === NAME, 3000);
  const block = (route) => route.abort();
  await A.page.route('**/google.firestore.v1.Firestore/**', block);
  await A.page.reload();
  await A.page.locator(sel('session', 'signed-in')).waitFor({ timeout: 20000 });
  // Firestore는 10초쯤 닿지 못하면 '끊김'으로 보고 빈 결과를 캐시에서 준다 - 그 뒤를 본다
  await A.page.waitForTimeout(14000);
  r.check(await viewing(A.page, gid).isVisible(), '14초 뒤에도 고른 그룹을 본다 (개인 공간으로 넘어가지 않는다)');
  r.check(((await A.page.locator(sel('space-chip', gid)).textContent().catch(() => '')) ?? '').includes(NAME), '칩에 기억한 그룹 이름');
  r.check((await choice()).known?.includes(gid) === true, 'sp5-space known이 그대로');
  r.check(await waitFor(A.page.locator('[data-event-card]', { hasText: '공유점검 둘째 일정' }), 5000), '그룹 일정이 기기 사본에서 보인다');
  await A.page.evaluate(() => window.sp5.openWindow('group'));
  r.check(await waitFor(A.page.locator(sel('groups-offline')), 5000), "공유 그룹 창 = '끊겨서 목록을 받지 못했다' ('든 그룹이 없다'가 아니다)");
  r.check((await A.page.locator(sel('groups-empty')).count()) === 0, "끊긴 동안 '아직 든 그룹이 없습니다'를 보이지 않는다");
  await A.page.unroute('**/google.firestore.v1.Firestore/**', block);
  await A.page.evaluate(() => window.dispatchEvent(new Event('online')));
  r.check(await waitFor(A.page.locator(sel('group-row', gid)), 40000), '이어지면 그룹 창에 진짜 목록이 뜬다');
  await A.page.evaluate(() => window.sp5.closeAllWindows());
  r.check(await viewing(A.page, gid).isVisible(), '이어진 뒤에도 그 그룹을 본다');
  r.check((await choice()).known?.includes(gid) === true, '이어진 뒤에도 known 그대로');

  r.section('이 기기 사본 다시 받기 (P22-3)');
  await A.page.evaluate(() => window.sp5.openWindow('settings', { tab: 'app' }));
  await A.page.locator(sel('mirror-reset')).click();
  await A.page.getByText('서버에서 다시 받습니다').first().waitFor({ timeout: 10000 });
  r.check(await waitFor(A.page.locator('[data-event-card]', { hasText: '공유점검 둘째 일정' }), 10000), '그룹 공간에서 눌러도 새로고침 없이 그룹 일정이 다시 찬다');
  await A.page.evaluate(() => window.sp5.closeAllWindows());

  r.section('코드 바꾸기 · 내보내기 (그룹장만 - P14-1)');
  const inviteOf = async (c) => (await getDoc(doc(em.db, 'spaceInvites', c))).data();
  const groupDoc = async () => (await getDoc(doc(em.db, 'spaces', gid))).data();
  await B.page.evaluate(() => window.sp5.openWindow('group'));
  await B.page.locator(sel('group-row', gid)).waitFor({ timeout: 8000 });
  r.check((await B.page.locator(sel('group-rotate-code')).count()) === 0 && (await B.page.locator(sel('group-remove-member')).count()) === 0, '구성원에게는 🔄·× 없음');
  await B.page.evaluate(() => window.sp5.closeAllWindows());
  await A.page.evaluate(() => window.sp5.openWindow('group'));
  const rowA = (s, v) => A.page.locator(`${sel('group-row', gid)} ${sel(s, v)}`);
  await rowA('group-rotate-code').click();
  const code2 = (await serverUntil(groupDoc, (d) => d?.inviteCode && d.inviteCode !== g.inviteCode))?.inviteCode ?? '';
  r.check(/^[A-Z2-9]{8}$/.test(code2) && code2 !== g.inviteCode, `🔄 코드 바꾸기 = 새 코드 (${g.inviteCode} → ${code2})`);
  r.check(!(await serverUntil(() => inviteOf(g.inviteCode), (x) => !x)) && (await inviteOf(code2))?.sid === gid, '옛 코드 문서는 지우고 새 코드 → 그룹');
  r.check(await waitFor(async () => ((await rowA('group-code-text').textContent()) ?? '') === code2, 5000), '창에 새 코드');
  r.check(A.dialogs.seen.some((m) => m.includes('옛 코드로는')), '바꾸기 전에 묻는다');
  r.check((await rowA('group-remove-member', uidA).count()) === 0, '그룹장 자신에게는 × 없음');
  if (process.env.SHOT) await A.page.locator(sel('group-row', gid)).screenshot({ path: process.env.SHOT });
  await rowA('group-remove-member', uidB).click();
  const kicked = await serverUntil(groupDoc, (d) => d && !d.members?.[uidB]);
  const code3 = kicked?.inviteCode ?? '';
  r.check(kicked && !kicked.members?.[uidB] && !kicked.joinCodes?.[uidB], '× 내보내기 = members·joinCodes에서 빠진다');
  r.check(!(await getDoc(doc(em.db, 'spaces', gid, 'people', uidB))).exists(), '구성원 이름(people)도 지운다');
  r.check(/^[A-Z2-9]{8}$/.test(code3) && code3 !== code2 && !(await serverUntil(() => inviteOf(code2), (x) => !x)) && (await inviteOf(code3))?.sid === gid, `내보내면 코드도 바뀐다 (${code2} → ${code3})`);
  r.check(A.dialogs.seen.some((m) => m.includes('내보낼까요? 초대 코드도 새로 바뀝니다')), '내보내기 전에 묻는다');
  r.check(await waitFor(() => noPicker(B.page), 10000), '내보낸 사람 화면에서 그룹이 사라진다 (개인으로 - 칩 줄도 없다)');
  await B.page.evaluate(() => window.sp5.openWindow('group'));
  await B.page.locator(sel('group-join-code')).fill(code2);
  await B.page.locator(sel('group-join')).click();
  await B.page.waitForTimeout(1500);
  r.check(!(await groupDoc())?.members?.[uidB], '내보낸 사람은 옛 코드로 다시 들어오지 못한다');
  await B.page.locator(sel('group-join-code')).fill(code3);
  await B.page.locator(sel('group-join')).click();
  r.check((await serverUntil(groupDoc, (d) => d?.members?.[uidB] === 'member'))?.joinCodes?.[uidB] === code3, '새 코드로는 다시 들어온다 (joinCodes.<나> = 낸 코드)');
  await B.page.evaluate(() => window.sp5.closeAllWindows());
  await A.page.evaluate(() => window.sp5.closeAllWindows());

  r.section('나가기 · 지우기');
  await B.page.evaluate(() => window.sp5.openWindow('group'));
  await B.page.locator(`${sel('group-row', gid)} ${sel('group-leave')}`).click();
  const left = await serverUntil(async () => (await getDoc(doc(em.db, 'spaces', gid))).data(), (d) => d && !d.members?.[uidB]);
  r.check(left && !left.members?.[uidB], 'teacher2 나가기 = members에서 빠진다');
  r.check(await waitFor(viewing(B.page, `u_${uidB}`).or(B.page.locator(sel('groups-empty'))), 8000), '나가면 개인 공간으로');
  await A.page.evaluate(() => window.sp5.openWindow('group'));
  // 🚫 초대 닫기 → 🔑 다시 열기 (새 코드) - 그다음 지우기가 그 코드도 지운다
  await rowA('group-close-code').click();
  const closed = await serverUntil(groupDoc, (d) => d && !d.inviteCode);
  // 옛 코드 문서는 공간을 고친 뒤 따로 지운다(spaces dropInviteDoc) - 없어질 때까지 기다려 읽는다
  r.check(closed && !closed.inviteCode && !(await serverUntil(() => inviteOf(code3), (x) => !x)), '🚫 초대 닫기 = inviteCode·코드 문서를 지운다');
  r.check(await waitFor(rowA('group-make-code'), 5000), '닫으면 🔑 초대 코드 만들기');
  await rowA('group-make-code').click();
  const code4 = (await serverUntil(groupDoc, (d) => d?.inviteCode))?.inviteCode ?? '';
  r.check(!!code4 && code4 !== code3 && (await inviteOf(code4))?.sid === gid, `다시 열면 새 코드 (${code4})`);
  await A.page.locator(`${sel('group-row', gid)} ${sel('group-delete')}`).click();
  // 없는 공간 문서는 규칙이 읽기를 막는다(resource가 없다) - 막히면 없는 것
  const gone = await serverUntil(async () => (await getDoc(doc(em.db, 'spaces', gid)).catch(() => null))?.exists() ?? false, (x) => !x, 15000);
  r.check(!gone, '그룹 지우기 = 공간 문서가 없어진다');
  r.check(!(await getDoc(doc(em.db, 'spaceInvites', code4 || 'x'))).exists(), '초대 코드도 지운다');
  r.check(A.dialogs.seen.some((m) => m.includes('영구히 지워지고')), '지우기 전에 묻는다');
  r.check(await waitFor(() => noPicker(A.page), 8000), '그룹이 없어지면 공간 칩도 사라진다 (개인으로)');
  r.check(A.errors.length === 0 && B.errors.length === 0, `화면 오류 없음 ${[...A.errors, ...B.errors].join(' | ')}`);
} catch (e) {
  r.bad(`점검이 멈췄다: ${e?.stack ?? e}`);
} finally {
  await undo.run();
  await browser.close();
  r.done();
  process.exit();
}
