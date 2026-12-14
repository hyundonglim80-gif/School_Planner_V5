// tools/inspect-settings.mjs - P1-4 끝 조건 중 설정을 크롬으로 본다.
//   1) ⋮ → 환경설정: 지금 있는 탭(보기·단축키·앱)만.
//   2) 글자 크기(화면마다 % - 메모 요청 #145)를 바꾸면 화면이 곧바로 바뀌고(머리줄은 100% 그대로), 1초 뒤 계정(settings/pc)에 올라가 다른 창(같은 종류의 다른 기기)이 따라온다.
//   3) 단축키 탭(P28-1 - 키가 걸린 것만): 키 바꾸기 = 띠의 키 단계 → 저장하면 계정·다른 창에서도 그 키로 · 해제·기본값으로는 바로.
//   4) 시작 화면: 주소에 화면 없이 열면 그 화면, 새로고침은 보던 화면 그대로.
//   5) 계정 칸: 사진을 누르면 이름·메일·로그아웃 (■3에서 더한다).
//   6) 알림 소리 길이(P10-1): 계정(settings/common)에 올라가고 다른 창이 따라온다, 처음 값(10초)이면 문서에서 빠진다.
//   7) 개발자 탭(P14-2): 개발자 계정(?as=5 - npm run seed)에만 보인다.
//   8) 색 테마(P20-1): 보기 탭 견본 칩 → 곧바로 html data-palette·상태 표시줄 빛깔 → settings/common → 다른 기기·같은 기기의 다른 창(↗ 새 창)이 따라온다 ·
//      앱이 뜨기 전(index.html 스크립트)에 붙인다 · 기본으로 되돌리면 떼고 문서에서 빠진다.
//
//   npm run emu · npm run dev:emu (켜 둔다) → node tools/inspect-settings.mjs
// 에뮬레이터 teacher 계정의 V5 설정 문서(spaces/u_{uid}/settings/pc)를 쓴다 - 처음 것을 읽어 두고 끝에 되돌린다.
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import { seasonOf } from '../src/domain/decor.ts';
import { emulator, launch, newPage, open, report, restorer, sel, SITE, serverUntil, waitFor } from './lib/probe.mjs';

const r = report();
const em = emulator();
const uid = await em.signIn('teacher@example.com');
const pcRef = doc(em.db, 'spaces', `u_${uid}`, 'settings', 'pc');
const commonRef = doc(em.db, 'spaces', `u_${uid}`, 'settings', 'common');
const undo = restorer();
const commonBefore = await getDoc(commonRef);
undo.add(() => (commonBefore.exists() ? setDoc(commonRef, commonBefore.data()) : deleteDoc(commonRef)));
const before = await getDoc(pcRef);
undo.add(() => (before.exists() ? setDoc(pcRef, before.data()) : deleteDoc(pcRef)));
// 내 초기화 설정 (P33-2) - 끝에 되돌린다
const resetRef = doc(em.db, 'spaces', `u_${uid}`, 'settings', 'reset');
const resetBefore = await getDoc(resetRef);
undo.add(() => (resetBefore.exists() ? setDoc(resetRef, resetBefore.data()) : deleteDoc(resetRef)));
// 기본값에서 시작한다 (지난 점검이 남긴 것이 있으면 결과가 흔들린다)
await deleteDoc(pcRef);
await deleteDoc(resetRef);

const browser = await launch();
try {
  const a = await newPage(browser);
  const b = await newPage(browser);
  // 고른 단계 = html의 --font-scale (11-08 - 크기는 바탕(PC 90%) × 이 값, index.css)
  const fontOf = (p) => p.evaluate(() => document.documentElement.style.getPropertyValue('--font-scale') || '1');
  const serverPc = async () => (await getDoc(pcRef)).data() ?? {};

  r.section('환경설정 창');
  await open(a.page, '#/day/2026-10-08');
  await open(b.page, '#/day/2026-10-08');
  await a.page.click(sel('more-menu'));
  await a.page.click(sel('menu-item', 'settings'));
  r.check(await waitFor(a.page.locator(sel('settings-window'))), '⋮ → 환경설정이 열린다');
  const tabs = await a.page.locator(sel('settings-tab')).evaluateAll((els) => els.map((e) => e.dataset.settingsTab));
  r.check(tabs.join() === 'view,layout,notify,school,shortcuts,app', `탭은 지금 있는 것만 (${tabs.join()})`);

  r.section('글자 크기 (화면마다 % - 메모 요청 #145) → 계정 → 다른 창');
  // PC 바탕 = 한눈에만 90%, 하루 등 다른 화면은 100% (11-08 80% → 11-09 90% → 같은 날 한눈에만 - P29-1). 점검 창 폭은 1400
  const pxOf = (p) => p.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  // 머리줄(header[data-fixed-font])은 글자 크기를 따르지 않는다 - 글자 16px·위 여백(py-3)이 그대로
  const headerOf = (p) =>
    p.evaluate(() => {
      const s = getComputedStyle(document.querySelector('header[data-fixed-font]'));
      return { font: parseFloat(s.fontSize), pad: parseFloat(s.paddingTop) };
    });
  r.check(Math.abs((await pxOf(a.page)) - 16) < 0.01, `PC 하루 100% (${await pxOf(a.page)}px)`);
  r.check(await waitFor(a.page.locator(`${sel('font-page', 'day')}[data-font-current]`)), '글자 크기 - 지금 화면(하루) 줄');
  const head0 = await headerOf(a.page);
  for (let i = 0; i < 3; i++) await a.page.click(sel('font-step', 'day:up'));
  r.check((await fontOf(a.page)) === '1.15', '+ 세 번 = 115% (누를 때마다 5%씩 쌓인다, 누르는 즉시 화면이 바뀐다)');
  r.check(((await a.page.locator(sel('font-percent', 'day')).textContent()) ?? '').trim() === '115%', '하루 줄에 115%');
  r.check(Math.abs((await pxOf(a.page)) - 16 * 1.15) < 0.01, `PC 하루 115% (${await pxOf(a.page)}px)`);
  const head1 = await headerOf(a.page);
  r.check(Math.abs(head1.font - 16) < 0.01 && Math.abs(head1.pad - head0.pad) < 0.01, `머리줄은 100% 그대로 (글자 ${head1.font}px · 위 여백 ${head0.pad} → ${head1.pad}px)`);
  const pc = await serverUntil(serverPc, (d) => d.fontSizes?.day === 115);
  r.check(
    pc.fontSizes?.day === 115 && Object.keys(pc.fontSizes ?? {}).length === 1 && !('fontScale' in pc),
    `settings/pc에 하루만 올라간다 (${JSON.stringify(pc)})`,
  );
  r.check(await waitFor(async () => (await fontOf(b.page)) === '1.15'), `다른 창(하루)이 따라온다 (${await fontOf(b.page)})`);
  await a.page.click(sel('font-step', 'day:reset'));
  const back = await serverUntil(serverPc, (d) => !('fontSizes' in d));
  r.check(!('fontSizes' in back), '초기화(100%)하면 문서에서 그 칸이 빠진다');
  r.check(await waitFor(async () => (await fontOf(b.page)) === '1'), '다른 창도 100%로');

  r.section('PC 글자 바탕 = 한눈에만 90% (P29-1 - 11-09 사용자)');
  // 다른 창(b)에서 본다 - a는 환경설정 창이 열려 있다
  await open(b.page, '#/board/2026-10-08');
  r.check(await waitFor(b.page.locator(sel('screen', 'board'))), '한눈에 화면');
  r.check(await waitFor(async () => Math.abs((await pxOf(b.page)) - 14.4) < 0.01, 3000), `한눈에 = 90% (${await pxOf(b.page)}px)`);
  r.check(await b.page.evaluate(() => document.documentElement.hasAttribute('data-dense')), 'html에 한눈에 표시(data-dense)');
  // 머리줄은 한눈에서도 100% (메모 요청 #145 - 전에는 한눈에서 머리줄도 90%였다)
  const headB = await headerOf(b.page);
  r.check(Math.abs(headB.font - 16) < 0.01 && Math.abs(headB.pad - head0.pad) < 0.01, `한눈에서도 머리줄은 100% (글자 ${headB.font}px · 위 여백 ${headB.pad}px)`);
  for (const [hash, name] of [
    ['#/week/2026-10-08', 'week'],
    ['#/month/2026-10', 'month'],
    ['#/memo', 'memo'],
  ]) {
    await open(b.page, hash);
    r.check(await waitFor(b.page.locator(sel('screen', name))), `${name} 화면`);
    r.check(await waitFor(async () => Math.abs((await pxOf(b.page)) - 16) < 0.01, 3000), `${name} = 100% (${await pxOf(b.page)}px)`);
  }
  await open(b.page, '#/board/2026-10-08');
  r.check(await waitFor(async () => Math.abs((await pxOf(b.page)) - 14.4) < 0.01, 3000), `다시 한눈에 = 90% (${await pxOf(b.page)}px)`);
  await open(b.page, '#/day/2026-10-08');
  r.check(await waitFor(b.page.locator(sel('screen', 'day'))), '하루 화면으로 되돌림');
  r.check(await waitFor(async () => Math.abs((await pxOf(b.page)) - 16) < 0.01, 3000), `하루 = 100% (${await pxOf(b.page)}px)`);

  r.section('알림 소리 길이 → 계정 → 다른 창 (P10-1)');
  const serverCommon = async () => (await getDoc(commonRef)).data() ?? {};
  const commonCopy = (p) => p.evaluate(() => localStorage.getItem('sp5-common') || '');
  await a.page.click(sel('settings-tab', 'notify'));
  r.check((await a.page.getAttribute(sel('choice', 'alarmSound:10'), 'aria-pressed')) === 'true', '처음 값은 10초 (3초마다 3번)');
  await a.page.click(sel('choice', 'alarmSound:-1'));
  const snd = await serverUntil(serverCommon, (d) => d.alarmSound === -1);
  r.check(snd.alarmSound === -1, `'확인할 때까지' → settings/common에 올라간다 (${JSON.stringify(snd.alarmSound)})`);
  r.check(await waitFor(async () => (await commonCopy(b.page)).includes('"alarmSound":-1')), '다른 창이 따라온다');
  await a.page.click(sel('choice', 'alarmSound:10'));
  r.check(!('alarmSound' in (await serverUntil(serverCommon, (d) => !('alarmSound' in d)))), '10초로 되돌리면 문서에서 그 칸이 빠진다');

  r.section('단축키 (P28-1 - 키가 걸린 것만 · 키 바꾸기·해제 · 바로 저장)');
  await a.page.click(sel('settings-tab', 'shortcuts'));
  const memoRow = sel('shortcut-row', 'scopeMemo');
  r.check(await waitFor(a.page.locator(memoRow)), '기본 키가 있는 줄 (메모 화면 5 - #149)');
  r.check((await a.page.locator(sel('shortcut-row', 'settings')).count()) === 0, '키가 없는 기능(환경설정)은 줄이 없다');
  r.check((await a.page.locator(sel('shortcut-save')).count()) === 0 && (await a.page.locator(`${sel('shortcut-list')} input`).count()) === 0, '키 칸·저장 단추가 없다');
  await a.page.click(sel('shortcut-change', 'scopeMemo'));
  r.check(await waitFor(a.page.locator(sel('shortcut-record', 'key'))), '키 바꾸기 = 띠의 키 단계 (환경설정 창은 그대로)');
  r.check((await a.page.locator(sel('settings-window')).count()) === 1, '환경설정 창은 열린 채');
  await a.page.keyboard.press('Control+Alt+KeyK');
  r.check((await a.page.textContent(sel('shortcut-record-key'))) === 'Ctrl + Alt + K', '띠에 누른 키');
  r.check((await a.page.locator(sel('settings-window')).count()) === 1, '누른 키가 화면 단축키로 올라가지 않는다');
  await a.page.click(sel('shortcut-record-save'));
  const sc = await serverUntil(serverPc, (d) => d.shortcutOverrides?.scopeMemo?.key === 'K');
  r.check(sc.shortcutOverrides?.scopeMemo?.key === 'K', '저장하면 계정에 올라간다');
  r.check(await waitFor(async () => ((await a.page.textContent(`${memoRow} ${sel('shortcut-key')}`)) ?? '') === 'Ctrl + Alt + K'), '그 줄 = Ctrl + Alt + K');
  r.check(await waitFor(a.page.locator(`${memoRow}[data-shortcut-row-focus]`)), '그 줄을 짚는다');
  await waitFor(async () => (await b.page.evaluate(() => localStorage.getItem('sp5-shortcuts') || '')).includes('"K"'));
  await b.page.locator('main').click({ position: { x: 5, y: 5 } });
  await b.page.keyboard.press('Control+Alt+KeyK');
  r.check(await waitFor(b.page.locator(sel('screen', 'memo'))), '다른 창에서 그 키로 메모 화면');
  r.check(
    (await a.page.locator(sel('shortcut-row', 'search')).count()) === 0 && (await a.page.locator(sel('shortcut-fixed', 'search')).count()) === 1,
    '고정 단축키(검색 Ctrl + F - #149)는 줄이 아니라 맨 아래 고정 묶음에',
  );
  await a.page.click(sel('shortcut-clear', 'scopeYear'));
  const sc1 = await serverUntil(serverPc, (d) => d.shortcutOverrides?.scopeYear?.key === '');
  r.check(sc1.shortcutOverrides?.scopeYear?.key === '' && (await a.page.locator(sel('shortcut-row', 'scopeYear')).count()) === 0, '해제 = 바로 저장 · 그 줄이 빠진다');
  // 11-12 사용자 '키가 지정되지 않은 것이 목록에 있는데 지워줘' - 단추 없는 기능도 키가 없으면 줄이 없고, 고르기 칸에서 키를 건다
  const noKeyTexts = await a.page.locator(`${sel('shortcut-list')} ${sel('shortcut-key')}`).allTextContents();
  r.check(!noKeyTexts.includes('없음') && (await a.page.locator(sel('shortcut-row', 'recurring')).count()) === 0, `목록에 키 없는 줄이 없다 (반복 일정 줄 없음 · ${noKeyTexts.length}줄)`);
  const nobutton = sel('shortcut-nobutton');
  r.check((await a.page.locator(`${nobutton} option[value="recurring"]`).count()) === 1, "'＋ 단추 없는 기능에 키 걸기'에 반복 일정");
  await a.page.selectOption(nobutton, 'recurring');
  r.check(await waitFor(a.page.locator(sel('shortcut-record', 'key'))), '고르면 띠의 키 단계');
  await a.page.keyboard.press('Control+Alt+KeyR');
  await a.page.click(sel('shortcut-record-save'));
  const sc1b = await serverUntil(serverPc, (d) => d.shortcutOverrides?.recurring?.key === 'R');
  r.check(sc1b.shortcutOverrides?.recurring?.key === 'R', '저장하면 계정에 올라간다 (반복 일정 Ctrl + Alt + R)');
  r.check(
    await waitFor(async () => ((await a.page.textContent(`${sel('shortcut-row', 'recurring')} ${sel('shortcut-key')}`).catch(() => '')) ?? '') === 'Ctrl + Alt + R'),
    '반복 일정 줄이 생긴다 (Ctrl + Alt + R)',
  );
  r.check((await a.page.locator(`${nobutton} option[value="recurring"]`).count()) === 0, '고르기 칸에서는 빠진다');
  a.dialogs.answer = true;
  await a.page.click(sel('shortcut-reset'));
  a.dialogs.answer = false;
  const sc2 = await serverUntil(serverPc, (d) => !d.shortcutOverrides);
  r.check(!sc2.shortcutOverrides, '기본값으로(묻고 바로) = 계정에서 칸이 빠진다');
  r.check(await waitFor(a.page.locator(sel('shortcut-row', 'scopeYear'))), '년간 화면 줄이 돌아왔다');

  r.section("초기화 (P33-2 - 💾 초기화 설정 · ↩️ 초기화 · 글자 크기 초기화 = 저장한 값)");
  const serverReset = async () => (await getDoc(resetRef)).data() ?? {};
  const resetFrom = () => a.page.getAttribute(sel('reset-section'), 'data-reset-section');
  await a.page.click(sel('settings-tab', 'view'));
  for (let i = 0; i < 2; i++) await a.page.click(sel('font-step', 'day:up'));
  r.check((await fontOf(a.page)) === '1.1', '하루 110%로 바꾸고');
  await a.page.click(sel('settings-tab', 'app'));
  r.check(await waitFor(a.page.locator(sel('reset-section'))), "앱 탭 '초기화' 절");
  r.check((await resetFrom()) === 'app', '아직 저장한 값이 없다 (앱 처음 값)');
  await a.page.click(sel('reset-save'));
  const rs = await serverUntil(serverReset, (d) => d.pc?.prefs?.fontSizes?.day === 110);
  r.check(rs.pc?.prefs?.fontSizes?.day === 110 && 'common' in rs && !('mobile' in rs) && !('semesterFilter' in (rs.pc?.prefs ?? {})), `💾 = settings/reset의 PC 몫 + 계정 몫 (${JSON.stringify(rs.pc?.prefs)})`);
  r.check(await waitFor(async () => (await resetFrom()) === 'mine'), '절이 내 초기화 값을 받는다');
  r.check(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}에 저장/.test((await a.page.textContent(sel('reset-saved-at'))) ?? ''), '저장한 때가 보인다');
  await a.page.click(sel('settings-tab', 'view'));
  for (let i = 0; i < 3; i++) await a.page.click(sel('font-step', 'day:up'));
  r.check((await fontOf(a.page)) === '1.25', '다른 값(125%)으로 바꾼 뒤');
  await a.page.click(sel('font-step', 'day:reset'));
  r.check(await waitFor(async () => (await fontOf(a.page)) === '1.1'), "글자 크기 '초기화' = 저장한 110% (100%가 아니라)");
  await a.page.click(sel('font-step', 'day:down'));
  r.check((await fontOf(a.page)) === '1.05', '다시 105%로');
  await a.page.click(sel('settings-tab', 'app'));
  a.dialogs.answer = true;
  await a.page.click(sel('reset-apply'));
  a.dialogs.answer = false;
  r.check(await waitFor(async () => (await fontOf(a.page)) === '1.1'), '↩️ 초기화(묻고) = 저장한 값 110%');
  // 앞 묶음(단축키 기본값으로)의 되돌리기 안내가 아직 남아 있을 수 있다 - 마지막 것
  r.check(await waitFor(a.page.locator(sel('toast-action', '되돌리기')).last()), '안내에 되돌리기');
  r.check(((await a.page.locator(sel('toast')).last().textContent()) ?? '').includes("내 '초기화 설정'으로 되돌렸습니다"), "안내 = 내 '초기화 설정'으로 되돌렸습니다");
  const pcAfter = await serverUntil(serverPc, (d) => d.fontSizes?.day === 110);
  r.check(pcAfter.fontSizes?.day === 110, '계정(settings/pc)에도 올라간다');
  // 다른 창(같은 계정)도 내 초기화 값을 받는다 - 그 창의 글자 크기 초기화 단축키도 110%
  await open(b.page, '#/day/2026-10-08');
  r.check(await waitFor(async () => (await fontOf(b.page)) === '1.1'), '다른 창(하루)도 110%를 따라온다');
  await b.page.evaluate(() => window.sp5.runShortcut('fontLarger'));
  r.check(await waitFor(async () => (await fontOf(b.page)) === '1.15'), '다른 창에서 글자 크게 (115%)');
  await b.page.evaluate(() => window.sp5.runShortcut('fontReset'));
  r.check(await waitFor(async () => (await fontOf(b.page)) === '1.1'), "다른 창의 '글자 크기 초기화' 단축키도 저장한 110%");
  // 지우면 앱 처음 값으로 (다음 점검이 흔들리지 않게 100%로 되돌린다)
  await deleteDoc(resetRef);
  r.check(await waitFor(async () => (await resetFrom()) === 'app'), '초기화 설정을 지우면 다시 앱 처음 값');
  await a.page.click(sel('settings-tab', 'view'));
  await a.page.click(sel('font-step', 'day:reset'));
  r.check(await waitFor(async () => (await fontOf(a.page)) === '1'), '그때 글자 크기 초기화 = 100%');
  await serverUntil(serverPc, (d) => !('fontSizes' in d));

  r.section('시작 화면');
  await a.page.click(sel('settings-tab', 'layout')); // 시작 화면·창 위치·화면 표시는 '화면 배치' 탭 (P59-1)
  await a.page.click(sel('choice', 'startupScope:memo'));
  await serverUntil(serverPc, (d) => d.startupScope === 'memo');
  await a.page.goto(SITE);
  await a.page.locator(sel('session', 'signed-in')).waitFor({ timeout: 20000 });
  r.check(await waitFor(a.page.locator(sel('screen', 'memo'))), '주소 없이 열면 시작 화면(메모)');
  await a.page.click(sel('scope-tab', 'week'));
  await a.page.reload();
  await a.page.locator(sel('session', 'signed-in')).waitFor({ timeout: 20000 });
  r.check(await waitFor(a.page.locator(sel('screen', 'week'))), '새로고침은 보던 화면(주간) 그대로');

  r.section('색 테마 (P20-1)');
  const palOf = (p) => p.evaluate(() => document.documentElement.getAttribute('data-palette'));
  const twin = await a.ctx.newPage(); // 같은 기기의 다른 창 (↗ 새 창처럼 - 같은 기기 저장소)
  await open(twin, '#/day/2026-10-08');
  await a.page.evaluate(() => window.sp5.openWindow('settings'));
  await waitFor(a.page.locator(sel('settings-window')));
  await a.page.click(sel('palette-pick', 'forest'));
  r.check((await palOf(a.page)) === 'forest', '누르는 즉시 화면에 (html data-palette)');
  r.check((await a.page.getAttribute(sel('palette-pick', 'forest'), 'aria-pressed')) === 'true', '고른 칩이 눌린 것');
  const meta = await a.page.evaluate(() => document.querySelector('meta[name="theme-color"]').content);
  r.check(meta !== '#2563eb' && meta !== '#0f1522', `상태 표시줄 빛깔도 테마 (${meta})`);
  const pal = await serverUntil(serverCommon, (d) => d.palette === 'forest');
  r.check(pal.palette === 'forest', 'settings/common에 올라간다');
  r.check(await waitFor(async () => (await palOf(b.page)) === 'forest', 8000), '다른 기기(같은 계정)도 따라온다');
  r.check(await waitFor(async () => (await palOf(twin)) === 'forest', 3000), '같은 기기의 다른 창(↗ 새 창)도 곧바로 (storage)');
  // 처음 그리기: 앱 모듈을 막아도 index.html 스크립트가 붙인다 (기본 파랑이 번쩍이지 않게)
  const bare = await a.ctx.newPage();
  await bare.route(/\/src\/main\.tsx/, (route) => route.abort());
  await bare.goto(SITE);
  r.check((await palOf(bare)) === 'forest', '앱이 뜨기 전(index.html 스크립트)에 붙인다');
  await bare.close();
  await a.page.click(sel('palette-pick', 'default'));
  r.check((await palOf(a.page)) === null, '기본으로 되돌리면 뗀다');
  const palBack = await serverUntil(serverCommon, (d) => d.palette === undefined);
  r.check(palBack.palette === undefined, '기본은 문서에서 빠진다');
  r.check(await waitFor(async () => (await palOf(twin)) === null, 3000), '다른 창도 기본으로');

  r.section('보기 쉽게 (P20-2)');
  const hasClass = (p, c) => p.evaluate((x) => document.documentElement.classList.contains(x), c);
  const toggle = (id) => a.page.click(sel('settings-toggle', id));
  await toggle('contrast');
  r.check(await hasClass(a.page, 'hc'), '고대비: 누르는 즉시 화면에 (html hc)');
  r.check(await waitFor(async () => hasClass(twin, 'hc'), 3000), '고대비: 같은 기기의 다른 창도 곧바로 (storage)');
  r.check(!(await hasClass(b.page, 'hc')), '고대비: 다른 기기는 그대로 (이 기기에만)');
  await toggle('dim');
  r.check(await hasClass(a.page, 'dim'), '어둡게를 부드럽게: 누르는 즉시 화면에 (html dim)');
  await toggle('cvd');
  r.check(await hasClass(a.page, 'cvd'), '색약 배려: 누르는 즉시 화면에 (html cvd)');
  const cvdOn = await serverUntil(serverCommon, (d) => d.cvd === true);
  r.check(cvdOn.cvd === true, '색약 배려: settings/common에 올라간다');
  r.check(await waitFor(async () => hasClass(b.page, 'cvd'), 8000), '색약 배려: 다른 기기(같은 계정)도 따라온다');
  const bareAids = await a.ctx.newPage();
  await bareAids.route(/\/src\/main\.tsx/, (route) => route.abort());
  await bareAids.goto(SITE);
  r.check((await hasClass(bareAids, 'hc')) && (await hasClass(bareAids, 'dim')) && (await hasClass(bareAids, 'cvd')), '앱이 뜨기 전(index.html 스크립트)에 셋 다 붙인다');
  await bareAids.close();
  await toggle('contrast');
  await toggle('dim');
  await toggle('cvd');
  r.check(!(await hasClass(a.page, 'hc')) && !(await hasClass(a.page, 'dim')) && !(await hasClass(a.page, 'cvd')), '끄면 셋 다 뗀다');
  const cvdOff = await serverUntil(serverCommon, (d) => d.cvd === undefined);
  r.check(cvdOff.cvd === undefined, '끄면(기본) 문서에서 빠진다');

  r.section('꾸미기 (P20-3 - 그림·글자 대비는 inspect-decor)');
  const season = seasonOf(await a.page.evaluate(() => new Date().toLocaleDateString('sv')));
  await a.page.click(sel('decor-pick', 'winter'));
  r.check(await waitFor(a.page.locator(sel('decor-band', 'winter'))), '누르는 즉시 머리줄 뒤에 그림');
  r.check((await a.page.getAttribute(sel('decor-pick', 'winter'), 'aria-pressed')) === 'true', '고른 칩이 눌린 것');
  const decorOn = await serverUntil(serverCommon, (d) => d.decor === 'winter');
  r.check(decorOn.decor === 'winter', 'settings/common에 올라간다');
  r.check(await waitFor(b.page.locator(sel('decor-band', 'winter')), 8000), '다른 기기(같은 계정)도 따라온다');
  await a.page.click(sel('decor-pick', 'season'));
  r.check(await waitFor(a.page.locator(sel('decor-band', season))), `계절 따라 = 오늘 계절 (${season})`);
  await a.page.click(sel('decor-pick', 'off'));
  r.check(await waitFor(async () => (await a.page.locator(sel('decor-band')).count()) === 0, 3000), '끄면 그림이 없다');
  const decorOff = await serverUntil(serverCommon, (d) => d.decor === undefined);
  r.check(decorOff.decor === undefined, '끄면(기본) 문서에서 빠진다');
  await twin.close();
  await a.page.keyboard.press('Escape');
  // 오른쪽 칸이 정말 닫힌 뒤에 누른다 (12-14 자동 검사에서 한 번 계정 칸이 뜨지 않았다 - 닫히는 동안 누른 것으로 본다, PROBES '닫기 뒤에는 정말 닫혔나')
  await waitFor(async () => (await a.page.locator('[data-panel-frame="side"]').count()) === 0, 5000);

  r.section('계정 칸');
  await a.page.click(sel('account'));
  r.check(await waitFor(a.page.locator(sel('account-panel'))), '사진을 누르면 계정 칸');
  const email = await a.page.locator(sel('account-email')).textContent();
  r.check(email === 'teacher@example.com', `메일이 보인다 (${email})`);
  r.check((await a.page.locator(sel('account-panel')).textContent()).includes('로그아웃'), '로그아웃 단추');
  await a.page.keyboard.press('Escape');
  // 글자 크기를 바꾸자마자 로그아웃해도 그 설정은 계정에 남는다(1초를 기다리지 않고 먼저 올린다)
  await a.page.evaluate(() => window.sp5.openWindow('settings'));
  await a.page.click(sel('font-step', 'day:down'));
  await a.page.click(sel('account'));
  await a.page.click(sel('logout'));
  r.check(await waitFor(a.page.locator(sel('login-google')), 10000), '로그아웃하면 로그인 화면');
  const out = await serverUntil(serverPc, (d) => d.fontSizes?.day === 95, 5000);
  r.check(out.fontSizes?.day === 95, `바꾸자마자 로그아웃해도 설정이 올라가 있다 (${JSON.stringify(out.fontSizes)})`);

  r.section('개발자 탭 (P14-2 - 개발자 계정 ?as=5 에만)');
  const d = await newPage(browser);
  await open(d.page, '#/day/2026-10-08', { as: 5 });
  await d.page.evaluate(() => window.sp5.openWindow('settings'));
  await waitFor(d.page.locator(sel('settings-window')));
  const devTabs = await d.page.locator(sel('settings-tab')).evaluateAll((els) => els.map((e) => e.dataset.settingsTab));
  r.check(devTabs.join() === 'view,layout,notify,school,shortcuts,app,dev', `개발자 계정은 개발자 탭까지 (${devTabs.join()})`);
  await d.page.click(sel('settings-tab', 'dev'));
  r.check(await waitFor(d.page.locator(sel('settings-section', 'dev-errors'))), '개발자 탭에 오류 기록 칸');

  r.check(a.errors.length + b.errors.length + d.errors.length === 0, '화면 오류 없음', `화면 오류: ${[...a.errors, ...b.errors, ...d.errors].join(' | ')}`);
} catch (e) {
  // 예외가 '✔ 모두 통과'로 끝나지 않게 (P23-2 · P26-1)
  r.check(false, '점검이 도중에 멈췄다', String(e?.stack ?? e));
} finally {
  await browser.close();
  // 창이 1초 뒤 올리는 것이 끝난 뒤에 되돌린다
  await new Promise((res) => setTimeout(res, 1500));
  await undo.run();
  r.done();
  process.exit();
}
