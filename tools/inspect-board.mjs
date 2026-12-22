// tools/inspect-board.mjs - P24-1 ■4·P24-2 ■4·P24-3 ■1: 한눈에 화면을 실제 크롬 1400px에서 본다.
//   0) 내놓기(P24-3): 머리줄 화면 탭 '한눈에'는 맨 앞·하루가 그 다음(11-09) · 탭·Space(#149 - 전에는 Shift+7)로 가고 보던 날 그대로 · Shift+→ 차례(학급 → 한눈에 → 하루) · 환경설정 시작 화면에 '한눈에'
//   1) 주소로 열기 · 둘째 줄 = 주 이름 · 오른쪽 = 고른 날 이름 + 수업|일정 / 메모(글자가 있는지) · 창 높이에 맞음 · 머리줄 탭이 눌려 있다
//   1b) 왼쪽(P24-2 · 11-09 · P35 11-13): [이번 달][월][화][수] / [ 〃 ][목][금][토·일] - 달 칸 하나가 두 줄 높이, 요일 두 줄이 반씩 · 토·일 = 한 칸 위·아래(수업 줄 없음) · 요일 칸 누르기 = 그날 고르기 ·
//       작은 달력(월요일부터·보는 주·점) 날짜 누르기 · 달력 ◀▶ = 한 달씩(고른 날 그대로) · 그 달 '달력' 일정 목록(날짜 차례·기간 m/d~m/d·줄 누르기 = 그날 + 그 일정 칸·칩 = 완료) ·
//       다음 달 일정은 없다 · 빈 달 · 주말 감추기 = 토·일 칸만 빈다
//   1c) 목록 바탕(P35): 오늘(시계를 10/7로) 일정 = 'today' · 보는 주 = 'week' · 그 밖 = 없음, 바탕 셋이 다르다 · 고른 날 = 테 · ▶ 한 주 = 주 표시가 따라간다
//   1d) 줄이 많으면 오늘 일정이 목록 가운데쯤(P109 - 시계를 10/20으로) · 휠·칩 누르기 뒤에는 튀지 않는다 · 다른 달 = 맨 위 · 돌아오면 다시 가운데
//   2) 경계선 셋 끌기(왼쪽|오른쪽 · 수업|일정 · 위/메모) → 크기가 바뀌고 이 기기에 남는다 · 다시 열어도 그대로 · 두 번 누르면 기본
//   3) 수정 칸을 열면 비율 그대로 접힌다(수업/일정 위아래) · ◀▶ 한 주
//   4) '스크롤로 페이지 이동'을 켜도 칸 안 휠은 날짜를 넘기지 않는다
//   5) 좁은 폭(본문 780 밑)은 두 무리를 쌓는다
//   6) 넓이·모양 한 번씩(P24-3 ■3): 태블릿 가로 1280 · 1920(쌓지 않음·비율·칸에 글자·넘침 없음) · 어둡게 + 부드럽게 · 고대비 + 색약 배려
//      (고른 칸 테두리가 남는다) - SHOTS=<폴더>면 그림을 남긴다(눈으로 본다). 휴대폰 390은 inspect-mobile, Ctrl+P는 inspect-print.
//
//   npm run emu · npm run dev:emu (켜 둔다) → node tools/inspect-board.mjs
// 에뮬레이터 teacher 계정 개인 공간에 점검 일정·메모(insp_bd…)를 심고 끝에 지운다. 칸 비율은 기기 저장소(sp5-board)라 새 창마다 비어 있다.
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { mkdirSync } from 'node:fs';
import { emulator, hashOf, launch, newPage, open, report, restorer, sel, serverUntil, waitFor } from './lib/probe.mjs';

const r = report();
const em = emulator();
const uid = await em.signIn('teacher@example.com');
const sid = `u_${uid}`;
const undo = restorer();
const browser = await launch();

const DAY = '2026-10-08'; // 목
// 아무것도 심지 않은 날 - 일정·메모 칸이 비어 빈 칸 안내가 뜬다
const EMPTY_DAY = '2031-02-03';
const SHOTS = process.env.SHOTS || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const itemRef = (id) => doc(em.db, 'spaces', sid, 'items', id);
const stamp = { deletedAt: null, updatedAt: serverTimestamp(), v: 1, createdAt: Date.now(), authorId: uid, labelIds: [] };
const ITEMS = {
  insp_bd_event: { kind: 'event', date: DAY, text: '점검한눈 일정', order: 'Zz1', carrying: true },
  insp_bd_note: { kind: 'note', date: DAY, text: '점검한눈 메모', order: 'Zz2' },
  // 다음 주 기간 - 달력 목록 차례·'m/d~m/d' (라벨이 없으면 '달력' 켬)
  insp_bd_period: { kind: 'event', date: '2026-10-12', endDate: '2026-10-14', text: '점검한눈 기간', order: 'Zz3' },
};

/** 칸 자리 [x, y, 폭, 높이] */
const box = (page, s) =>
  page.evaluate((q) => {
    const e = document.querySelector(q);
    if (!e) return null;
    const b = e.getBoundingClientRect();
    return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)];
  }, s);
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('sp5-board') || '{}').state ?? {});
const near = (a, b, d = 4) => Math.abs(a - b) <= d;

/** 경계선을 dx·dy만큼 끈다 (가운데를 잡고 여러 걸음 - 손으로 끄는 것처럼) */
async function drag(page, name, dx, dy) {
  const h = await page.locator(sel('split-handle', name)).boundingBox();
  const x = h.x + h.width / 2;
  const y = h.y + h.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 8 });
  await page.mouse.up();
}

try {
  for (const [id, data] of Object.entries(ITEMS)) {
    await setDoc(itemRef(id), { ...stamp, ...data });
    undo.add(() => deleteDoc(itemRef(id)));
  }
  r.section('내놓기 - 화면 탭·Space(#149)·시작 화면 (P24-3)');
  {
    // 따로 연 창 - 환경설정 창·보던 화면이 뒤 묶음에 남지 않게 (같은 주소 goto는 새로 읽지 않는다)
    const { ctx, page, errors } = await newPage(browser);
    await open(page, `#/day/${DAY}`);
    const tabs = await page.locator(sel('scope-tab')).evaluateAll((els) => els.map((e) => `${e.getAttribute('data-scope-tab')}:${e.textContent}`));
    r.check(tabs.join(',') === 'board:한눈에,day:하루,week:주간,month:월간,year:년간,memo:메모,class:학급', `화면 탭 일곱 - 한눈에가 맨 앞, 하루가 그 다음 (11-09 - ${tabs.join(',')})`);
    await page.locator(sel('scope-tab', 'board')).click();
    r.check(await waitFor(page.locator(sel('screen', 'board')), 10000), '탭 \'한눈에\'를 누르면 한눈에 화면');
    r.check(hashOf(page) === `#/board/${DAY}`, `보던 날 그대로 - 하루에서 보던 날이 고른 날 (${hashOf(page)})`);
    await page.locator('main').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('Digit6');
    r.check(await waitFor(page.locator(sel('screen', 'class'))), '6 → 학급 (#149)');
    await page.keyboard.press('Shift+ArrowRight');
    r.check(await waitFor(page.locator(sel('screen', 'board'))), 'Shift+→ → 한눈에 (학급 다음 = 처음)');
    await page.keyboard.press('Shift+ArrowRight');
    r.check(await waitFor(page.locator(sel('screen', 'day'))), 'Shift+→ → 하루 (한눈에 다음)');
    await page.keyboard.press('Space');
    r.check(await waitFor(page.locator(sel('screen', 'board'))), 'Space → 한눈에 (#149)');
    const tip = await page.locator(sel('scope-tab', 'board')).getAttribute('title');
    r.check(/한눈에 화면.*Space/.test(tip ?? ''), `탭 툴팁에 단축키 (${tip})`);
    await page.evaluate(() => window.sp5.openWindow('settings'));
    await page.locator(sel('settings-tab', 'layout')).click(); // 시작 화면·창 위치·화면 표시는 '화면 배치' 탭 (P59-1)
    const startup = page.locator(sel('choice', 'startupScope:board'));
    r.check(await waitFor(startup, 5000), '환경설정 시작 화면에 \'한눈에\'');
    r.check(((await startup.textContent()) ?? '').includes('한눈에'), `시작 화면 칸에 글자 (${await startup.textContent()})`);
    r.check(errors.length === 0, `화면 오류 없음 ${errors.join(' | ')}`);
    await ctx.close();
  }

  const { page, errors } = await newPage(browser);
  await open(page, `#/board/${DAY}`);
  const screen = page.locator(sel('screen', 'board'));

  r.section('주소로 열기 · 칸 자리 · 글자');
  r.check(await waitFor(screen, 10000), '#/board/날짜로 한눈에 화면이 뜬다');
  r.check((await screen.getAttribute('data-board-date')) === DAY, `고른 날 = 주소의 날 (${await screen.getAttribute('data-board-date')})`);
  const label = await page.locator(sel('date-label')).textContent();
  r.check(label === '2026년 10월 2주', `둘째 줄 = 주 이름 (${label})`);
  const title = await page.locator(sel('board-day-title')).textContent();
  r.check(title?.startsWith('10월 8일 (목)'), `오른쪽 위 = 고른 날 이름 (${title})`);
  r.check((await page.locator(sel('scope-tab', 'board')).getAttribute('aria-pressed')) === 'true', '머리줄 화면 탭 \'한눈에\'가 눌려 있다');
  // 오른쪽 세 칸에 글자 (크기만 재면 빈 칸도 통과한다 - CLAUDE.md 2장)
  const eventCard = page.locator(`${sel('board-pane', 'events')} ${sel('event-card', 'insp_bd_event')}`);
  const noteCard = page.locator(`${sel('board-pane', 'memo')} ${sel('entry-card', 'insp_bd_note')}`);
  r.check(await waitFor(eventCard, 8000), '일정 칸에 심은 일정 카드');
  r.check(((await eventCard.textContent()) ?? '').includes('점검한눈 일정'), '일정 카드에 글자');
  r.check(await waitFor(noteCard, 8000), '메모 칸에 심은 메모 카드');
  r.check(((await noteCard.textContent()) ?? '').includes('점검한눈 메모'), '메모 카드에 글자');
  r.check(((await page.locator(sel('board-pane', 'lessons')).textContent()) ?? '').includes('수업'), '수업 칸에 수업 머리');
  const [left, lessons, events, memo] = await Promise.all(['[data-board-left]', sel('board-pane', 'lessons'), sel('board-pane', 'events'), sel('board-pane', 'memo')].map((q) => box(page, q)));
  r.check(left && lessons && left[0] + left[2] < lessons[0], `왼쪽 무리 | 오른쪽 무리 (왼 ${left} · 수업 ${lessons})`);
  r.check(lessons && events && lessons[0] + lessons[2] < events[0] && near(lessons[1], events[1]), `수업 | 일정 나란히 (${lessons} | ${events})`);
  r.check(memo && memo[1] > lessons[1] + lessons[3] && near(memo[0], lessons[0]), `메모는 그 아래 (${memo})`);
  const fit = await page.evaluate(() => [document.documentElement.scrollHeight, innerHeight]);
  r.check(fit[0] <= fit[1] + 1, `창 높이에 맞음 - 화면이 스크롤하지 않는다 (${fit})`);
  // 기본 비율: 왼쪽 58%
  const board = await box(page, sel('split', 'board-main'));
  r.check(near(left[2] / board[2], 0.58, 0.02), `기본 왼쪽 몫 58% (${Math.round((left[2] / board[2]) * 100)}%)`);

  r.section('왼쪽 - 이번 달 한 칸(두 줄 높이) · 요일 칸 · 토·일 한 칸 · 달력 일정 목록 (P24-2 · 11-09 · P35 11-13)');
  const L = '[data-board-left]';
  // 달 칸은 하나 = 이번 달 (P35 - 11-09의 아래 칸 '다음 달'은 없앴다)
  const TOP = sel('board-month');
  const cards = page.locator(`${L} ${sel('week-day')}`);
  r.check(await waitFor(async () => (await cards.count()) === 7), `요일 칸 일곱 (${await cards.count()})`);
  r.check((await page.locator(`${L} ${TOP}`).count()) === 1, `달 칸은 하나 (${await page.locator(`${L} ${TOP}`).count()})`);
  const dayLabels = (await page.locator(`${L} ${sel('week-day-label')}`).allTextContents()).join(' ');
  r.check(dayLabels === '10.5 10.6 10.7 10.8 10.9 10.10 10.11', `요일 칸 글자 = 월~일 (${dayLabels})`);
  const [cal, mon, wed, thu, fri, sat, sun] = await Promise.all(
    [TOP, sel('week-day', '2026-10-05'), sel('week-day', '2026-10-07'), sel('week-day', '2026-10-08'), sel('week-day', '2026-10-09'), sel('week-day', '2026-10-10'), sel('week-day', '2026-10-11')].map((q) => box(page, `${L} ${q}`)),
  );
  r.check(cal && mon && cal[0] + cal[2] < mon[0] && near(cal[1], mon[1]), `첫 칸 = 이번 달, 그 오른쪽 월 (${cal} | ${mon})`);
  r.check(wed && near(wed[1], cal[1]) && wed[0] > mon[0], `수는 첫 줄 끝 (${wed})`);
  r.check(thu && near(thu[0], mon[0]) && thu[1] >= mon[1] + mon[3], `목은 둘째 줄 첫 요일 칸 - 월 아래 (${thu})`);
  r.check(near(cal[1] + cal[3], thu[1] + thu[3], 3), `달 칸은 두 줄 높이 - 아래 끝이 목과 같다 (${cal} / ${thu})`);
  r.check(fri && near(fri[1], thu[1]) && fri[0] > thu[0], `금은 목 옆 (${fri})`);
  r.check(sat && sun && near(sat[0], sun[0]) && near(sat[0], wed[0]) && near(sat[1], thu[1]) && sun[1] >= sat[1] + sat[3], `토·일 = 수 아래 한 칸, 토 위·일 아래 (${sat} / ${sun})`);
  r.check(sun && near(sun[1] + sun[3], thu[1] + thu[3], 3) && near(sat[3], sun[3], 3) && sat[3] < thu[3] / 2 + 2, `토·일이 그 칸을 반씩 (${sat[3]} · ${sun[3]} / 목 ${thu[3]})`);
  r.check(near(thu[3], mon[3], 3) && cal[3] > mon[3] * 2, `요일 두 줄은 같은 높이, 달 칸은 둘을 합친 높이 (${cal[3]} · ${mon[3]} · ${thu[3]})`);
  r.check((await page.locator(`${L} ${sel('week-lessons', '2026-10-08')}`).count()) === 1, '평일 칸에는 수업 줄');
  r.check((await page.locator(`${L} ${sel('week-lessons', '2026-10-10')}`).count()) === 0 && (await page.locator(`${L} ${sel('week-lessons', '2026-10-11')}`).count()) === 0, '토·일 칸에는 수업 줄이 없다');
  r.check(((await page.locator(`${L} ${sel('week-day', '2026-10-10')}`).textContent()) ?? '').includes('일정'), '토·일 칸에 일정 머리');
  const selectedCard = () => page.locator(`${L} [data-board-day-selected]`).getAttribute('data-week-day');
  r.check((await selectedCard()) === DAY, `고른 칸 = 고른 날 (${await selectedCard()})`);
  // 작은 달력 - 월요일부터 · 보는 주 한 줄 · 고른 날 · 점 · 글자
  const calDay = (d) => page.locator(`${TOP} ${sel('board-cal-day', d)}`);
  const calTitle = () => page.locator(`${TOP} ${sel('board-cal-title')}`).textContent();
  const firstCal = await page.locator(`${TOP} ${sel('board-cal-day')}`).first().getAttribute('data-board-cal-day');
  r.check(firstCal === '2026-09-28', `달력은 월요일부터 (첫 칸 ${firstCal})`);
  r.check((await page.locator(`${TOP} ${sel('board-cal-week')}`).getAttribute('data-board-cal-week')) === '2026-10-05', '보는 주 한 줄을 칠한다');
  r.check((await calDay(DAY).textContent()) === '8' && (await calDay(DAY).getAttribute('aria-current')) === 'date', '고른 날 칸 - 글자 8·칠함');
  r.check(Number(await calDay(DAY).getAttribute('data-board-cal-count')) >= 1, `달력 일정이 있는 날 = 점 (${await calDay(DAY).getAttribute('data-board-cal-count')})`);
  r.check((await calTitle()) === '2026년 10월', `달력 머리 = 그 달 (${await calTitle()})`);
  r.check((await page.locator(sel('board-cal-prev')).count()) === 1 && (await page.locator(sel('board-cal-next')).count()) === 1, '◀▶ 하나씩');
  // 목록 - 날짜 차례 · 글자 · 기간 m/d~m/d
  const item = (id) => page.locator(sel('board-month-item', id));
  r.check(await waitFor(item('insp_bd_period'), 8000), '목록에 심은 기간 일정');
  r.check(((await item('insp_bd_event').textContent()) ?? '').includes('10/8') && ((await item('insp_bd_event').textContent()) ?? '').includes('점검한눈 일정'), `목록 줄 = m/d + 글 (${await item('insp_bd_event').textContent()})`);
  r.check(((await item('insp_bd_period').textContent()) ?? '').includes('10/12~10/14'), `기간 = m/d~m/d (${await item('insp_bd_period').textContent()})`);
  const order = await page.locator(`${TOP} ${sel('board-month-item')}`).evaluateAll((es) => es.map((e) => e.getAttribute('data-board-month-item')));
  r.check(order.indexOf('insp_bd_event') >= 0 && order.indexOf('insp_bd_event') < order.indexOf('insp_bd_period'), '날짜 차례 (10/8 → 10/12)');

  // 요일 칸 누르기 = 그날 고르기 (하루 화면으로 가지 않는다) - 토·일 칸도 그 반쪽이 그날
  await page.locator(`${sel('week-day', '2026-10-06')} ${sel('week-day-label')}`).click();
  r.check(await waitFor(async () => hashOf(page) === '#/board/2026-10-06'), `요일 칸 누르기 = 그날 고르기 (${hashOf(page)})`);
  r.check(((await page.locator(sel('board-day-title')).textContent()) ?? '').startsWith('10월 6일 (화)'), '오른쪽이 그날');
  r.check((await selectedCard()) === '2026-10-06' && (await calDay('2026-10-06').getAttribute('aria-current')) === 'date', '고른 칸·달력이 따라온다');
  await page.locator(`${sel('week-day', '2026-10-11')} ${sel('week-day-label')}`).click();
  r.check(await waitFor(async () => hashOf(page) === '#/board/2026-10-11'), `토·일 칸 아래 반쪽 = 일요일 고르기 (${hashOf(page)})`);
  r.check(((await page.locator(sel('board-day-title')).textContent()) ?? '').startsWith('10월 11일 (일)') && (await selectedCard()) === '2026-10-11', '오른쪽·고른 칸이 일요일');
  // 달력 날짜 = 그날 (다른 주면 요일 칸도 그 주)
  await calDay('2026-10-21').click();
  r.check(await waitFor(async () => hashOf(page) === '#/board/2026-10-21'), `달력 날짜 누르기 = 그날 (${hashOf(page)})`);
  r.check(await waitFor(page.locator(`${L} ${sel('week-day', '2026-10-19')}`)), '요일 칸이 그 주 (10/19~)');
  r.check((await page.locator(`${TOP} ${sel('board-cal-week')}`).getAttribute('data-board-cal-week')) === '2026-10-19', '달력 칠한 주도 그 주');
  r.check(((await page.locator(sel('date-label')).textContent()) ?? '').includes('10월 4주'), `둘째 줄 주 이름 (${await page.locator(sel('date-label')).textContent()})`);
  // 달력 칸 끝의 다음 달 날짜(11/1)를 눌러도 그날 - 달 칸이 11월로
  await calDay('2026-11-01').click();
  r.check(await waitFor(async () => hashOf(page) === '#/board/2026-11-01'), `달력 끝 다음 달 날짜 = 그날 (${hashOf(page)})`);
  r.check(await waitFor(page.locator(sel('board-month', '2026-11'))), '고른 날이 11월이면 달 칸도 11월');
  await page.goto(page.url().replace(/#.*$/, '#/board/2026-10-21'));
  r.check(await waitFor(page.locator(sel('board-month', '2026-10'))), '10/21로 돌아온다');
  // 달력 ◀▶ = 한 달씩 넘겨 보기 (고른 날은 그대로)
  await page.locator(sel('board-cal-next')).click();
  r.check(await waitFor(page.locator(sel('board-month', '2026-11'))), '달력 ▶ = 다음 달');
  r.check(hashOf(page) === '#/board/2026-10-21' && (await calDay('2026-11-30').count()) === 1, '고른 날은 그대로');
  r.check((await calTitle()) === '2026년 11월', `달력 머리 = 넘겨 본 달 (${await calTitle()})`);
  await page.locator(sel('board-cal-prev')).click();
  await page.locator(sel('board-cal-prev')).click();
  r.check(await waitFor(page.locator(sel('board-month', '2026-09'))), '◀ 두 번 = 9월');
  // 고른 날이 바뀌면(둘째 줄 ◀ = 한 주) 그 달로 돌아온다
  await page.locator(sel('date-prev')).click();
  r.check(await waitFor(async () => hashOf(page) === '#/board/2026-10-14'), `◀ = 한 주 (${hashOf(page)})`);
  r.check(await waitFor(page.locator(sel('board-month', '2026-10'))), '고른 날이 바뀌면 달력이 그 달로');
  // 목록 줄 누르기 = 그날 + 그 일정 칸
  await page.locator(`${sel('board-month-item', 'insp_bd_event')} ${sel('board-month-item-text')}`).click();
  r.check(await waitFor(async () => hashOf(page) === `#/board/${DAY}`), `목록 줄 = 그날 고르기 (${hashOf(page)})`);
  const evPanel = page.locator(`#side-column ${sel('event-panel', 'edit')}`);
  r.check(await waitFor(evPanel, 5000), '목록 줄 = 그 일정 칸');
  r.check((await evPanel.getAttribute('data-event-id')) === 'insp_bd_event', `그 일정 (${await evPanel.getAttribute('data-event-id')})`);
  await page.keyboard.press('Escape');
  await waitFor(async () => (await page.locator('#side-column').count()) === 0, 5000);
  // 칩 = 완료 (서버) · 다시 = 풀기
  await page.locator(sel('board-month-item-chip', 'insp_bd_event')).click();
  const doneOf = async () => (await getDoc(itemRef('insp_bd_event'))).data()?.done;
  r.check((await serverUntil(doneOf, (v) => v === true)) === true, '목록 칩 = 완료 (서버)');
  r.check(await waitFor(async () => (await item('insp_bd_event').getAttribute('data-board-month-item-done')) === '1'), '목록 줄 = 끝낸 표시 ✓');
  await page.locator(sel('board-month-item-chip', 'insp_bd_event')).click();
  r.check((await serverUntil(doneOf, (v) => !v)) !== true, '다시 누르면 풀기');
  // 빈 달
  await page.goto(page.url().replace(/#.*$/, '#/board/2031-01-15'));
  const empty = page.locator(`${TOP} ${sel('board-month-empty')}`);
  r.check(await waitFor(empty, 5000), '달력 일정이 없는 달');
  r.check(((await empty.textContent()) ?? '').includes('1월 달력 일정이 없습니다'), `빈 달 안내 글자 (${await empty.textContent()})`);
  // 다음 달 일정은 보이지 않는다 (9월을 고르면 10월 일정은 목록에 없다 - P35)
  await page.goto(page.url().replace(/#.*$/, '#/board/2026-09-24'));
  r.check(await waitFor(page.locator(sel('board-month', '2026-09')), 5000), '9월을 고르면 달 칸 9월');
  r.check((await page.locator(sel('board-month-item', 'insp_bd_event')).count()) === 0, '다음 달(10월) 일정은 목록에 없다');
  await page.goto(page.url().replace(/#.*$/, `#/board/${DAY}`));
  await waitFor(async () => (await selectedCard()) === DAY, 5000);
  // 주말 감추기 = 토·일 칸만 빈다 (요일 칸 자리·크기는 그대로)
  await page.keyboard.press('Shift+ArrowUp'); // 주말 단추는 없다 - 단축키 toggleWeekend (P82)
  try {
    r.check(await waitFor(async () => (await cards.count()) === 5), `주말을 감추면 요일 칸 다섯 (${await cards.count()})`);
    r.check((await page.locator(`${L} ${sel('board-weekend')}`).count()) === 0, '토·일 칸이 없다');
    const [cal5, wed5, thu5] = await Promise.all([TOP, sel('week-day', '2026-10-07'), sel('week-day', '2026-10-08')].map((q) => box(page, `${L} ${q}`)));
    r.check(near(wed5[1], cal5[1]) && near(wed5[0], wed[0]) && near(wed5[2], wed[2]), `수는 첫 줄 끝 그대로 (${wed5})`);
    r.check(near(thu5[0], thu[0]) && near(thu5[1], thu[1]) && near(cal5[1] + cal5[3], thu5[1] + thu5[3], 3), `목은 둘째 줄 그대로, 달 칸은 두 줄 높이 그대로 (${cal5} · ${thu5})`);
  } finally {
    await page.keyboard.press('Shift+ArrowUp');
    await page.waitForTimeout(2500); // 계정 설정은 1초 뒤 올라간다
  }
  r.check(await waitFor(async () => (await cards.count()) === 7), '주말을 다시 켜면 일곱');

  r.section('달력 일정 목록 바탕 - 오늘 = 노랑 · 보는 주 = 옅은 파랑 · 고른 날 = 테 (P35 11-13 사용자 요청)');
  {
    // 오늘을 10/7(수)로 - 보는 주(10/5~10/11)의 10/8 일정 = 보는 주, 10/7 일정 = 오늘, 10/12~14 기간 = 그 밖
    await setDoc(itemRef('insp_bd_today'), { kind: 'event', date: '2026-10-07', text: '점검한눈 오늘', order: 'Zz4', carrying: true, ...stamp });
    undo.add(() => deleteDoc(itemRef('insp_bd_today')));
    const T = await newPage(browser);
    await T.page.clock.setFixedTime(new Date('2026-10-07T10:00:00'));
    await open(T.page, `#/board/${DAY}`);
    const it = (id) => T.page.locator(sel('board-month-item', id));
    r.check(await waitFor(it('insp_bd_today'), 10000), '오늘 일정이 목록에');
    const markOf = (id) => it(id).getAttribute('data-board-month-item-mark');
    r.check((await markOf('insp_bd_today')) === 'today', `오늘 일정 = today (${await markOf('insp_bd_today')})`);
    r.check((await markOf('insp_bd_event')) === 'week', `보는 주 일정 = week (${await markOf('insp_bd_event')})`);
    r.check((await markOf('insp_bd_period')) === null, `다음 주 기간 = 표시 없음 (${await markOf('insp_bd_period')})`);
    r.check(
      (await it('insp_bd_event').getAttribute('data-board-month-item-selected')) === '1' && (await it('insp_bd_today').getAttribute('data-board-month-item-selected')) === null,
      '고른 날(10/8) 일정만 고른 표시(테)',
    );
    const bg = (id) => it(id).evaluate((e) => getComputedStyle(e).backgroundColor);
    const [bToday, bWeek, bPlain] = [await bg('insp_bd_today'), await bg('insp_bd_event'), await bg('insp_bd_period')];
    r.check(new Set([bToday, bWeek, bPlain]).size === 3, `바탕이 셋 다 다르다 (오늘 ${bToday} · 주 ${bWeek} · 그 밖 ${bPlain})`);
    // 다음 주로 넘기면 주 표시가 따라간다 (10/12~14 기간 = 보는 주, 10/8 = 그 밖)
    await T.page.locator(sel('date-next')).click();
    r.check(await waitFor(async () => (await markOf('insp_bd_period')) === 'week'), '▶ 한 주 = 그 주에 든 기간이 보는 주');
    r.check((await markOf('insp_bd_event')) === null && (await markOf('insp_bd_today')) === 'today', '지난 주 일정은 표시 없음 · 오늘 일정은 그대로 오늘');
    if (SHOTS) await T.page.screenshot({ path: `${SHOTS}/board-marks.png` });
    r.check(T.errors.length === 0, `화면 오류 없음 ${T.errors.join(' | ')}`);
    await T.page.close();
  }

  r.section('달력 일정 목록 - 줄이 많으면 오늘 일정이 목록 가운데쯤 (P109 12-22 사용자 요청)');
  {
    // 10월 날마다 하나 - 목록이 칸보다 길다. 오늘을 10/20으로
    for (let d = 1; d <= 31; d++) {
      const id = `insp_bd_many${d}`;
      await setDoc(itemRef(id), { ...stamp, kind: 'event', date: `2026-10-${String(d).padStart(2, '0')}`, text: `점검한눈 많이 ${d}`, order: 'Zz5', carrying: true });
      undo.add(() => deleteDoc(itemRef(id)));
    }
    const T = await newPage(browser);
    await T.page.clock.setFixedTime(new Date('2026-10-20T10:00:00'));
    await open(T.page, '#/board/2026-10-20');
    const list = T.page.locator(`${sel('board-month', '2026-10')} ${sel('board-month-list')}`);
    const todayRow = T.page.locator(sel('board-month-item', 'insp_bd_many20'));
    r.check(await waitFor(todayRow, 10000), '오늘(10/20) 일정이 목록에');
    // 오늘 줄 가운데가 목록 보이는 높이의 몇 % 자리인가 + 목록 scrollTop·길이
    const where = () =>
      T.page.evaluate(() => {
        const l = document.querySelector('[data-board-month="2026-10"] [data-board-month-list]');
        const e = document.querySelector('[data-board-month-item="insp_bd_many20"]');
        if (!l || !e) return null;
        const a = l.getBoundingClientRect();
        const b = e.getBoundingClientRect();
        return { at: Math.round(((b.top + b.bottom) / 2 - a.top) / a.height * 100), top: Math.round(l.scrollTop), scroll: l.scrollHeight, view: l.clientHeight };
      });
    const mid = (w) => !!w && w.at >= 30 && w.at <= 70;
    r.check(await waitFor(async () => mid(await where()), 8000), `오늘 일정이 목록 가운데쯤 (${JSON.stringify(await where())})`);
    const w1 = await where();
    r.check(w1 && w1.scroll > w1.view + 100 && w1.top > 0, `목록이 칸보다 길고 저절로 내려가 있다 (${JSON.stringify(w1)})`);
    if (SHOTS) await T.page.screenshot({ path: `${SHOTS}/board-list-today.png` });

    // 만지면 그대로 - 휠로 맨 위로 올리고 맨 위 줄 칩(완료)을 눌러 줄이 바뀌어도 튀지 않는다
    const lb = await list.boundingBox();
    await T.page.mouse.move(lb.x + lb.width / 2, lb.y + lb.height / 2);
    await T.page.mouse.wheel(0, -3000);
    r.check(await waitFor(async () => (await where())?.top === 0), `휠로 맨 위 (${JSON.stringify(await where())})`);
    const chip = T.page.locator(sel('board-month-item-chip', 'insp_bd_many1'));
    const doneOf = () => T.page.locator(sel('board-month-item', 'insp_bd_many1')).getAttribute('data-board-month-item-done');
    await chip.click();
    r.check(await waitFor(async () => (await doneOf()) === '1'), '맨 위 줄 칩 = 완료');
    await T.page.waitForTimeout(800);
    r.check((await where())?.top === 0, `줄이 바뀌어도 보던 자리 그대로 (${JSON.stringify(await where())})`);
    await chip.click();
    r.check(await waitFor(async () => (await doneOf()) === '0'), '다시 누르면 완료 풀림');

    // 다른 달(고른 날이 그 달에 없다) = 맨 위 · 오늘이 든 달로 돌아오면 다시 가운데
    await T.page.locator(sel('board-cal-prev')).click();
    r.check(await waitFor(T.page.locator(sel('board-month', '2026-09'))), '◀ = 9월');
    const top9 = () => T.page.evaluate(() => document.querySelector('[data-board-month="2026-09"] [data-board-month-list]')?.scrollTop ?? -1);
    r.check((await top9()) === 0, `9월 목록은 맨 위 (${await top9()})`);
    await T.page.locator(sel('board-cal-next')).click();
    r.check(await waitFor(T.page.locator(sel('board-month', '2026-10'))), '▶ = 10월');
    r.check(await waitFor(async () => mid(await where()), 5000), `10월로 돌아오면 다시 오늘이 가운데 (${JSON.stringify(await where())})`);
    r.check(T.errors.length === 0, `화면 오류 없음 ${T.errors.join(' | ')}`);
    await T.page.close();
  }

  r.section('경계선 셋 끌기 → 이 기기에 남는다');
  await drag(page, 'board-main', -150, 0);
  const left2 = await box(page, '[data-board-left]');
  r.check(near(left2[2], left[2] - 150, 6), `왼쪽|오른쪽 - 왼쪽이 150px 좁아졌다 (${left[2]} → ${left2[2]})`);
  await drag(page, 'board-day', 60, 0);
  const [lessons2, events2] = await Promise.all([box(page, sel('board-pane', 'lessons')), box(page, sel('board-pane', 'events'))]);
  r.check(lessons2[2] > lessons[2] && lessons2[2] / (lessons2[2] + events2[2]) > lessons[2] / (lessons[2] + events[2]), `수업|일정 - 수업 몫이 늘었다 (${lessons[2]}:${events[2]} → ${lessons2[2]}:${events2[2]})`);
  await drag(page, 'board-memo', 0, -80);
  const memo2 = await box(page, sel('board-pane', 'memo'));
  r.check(near(memo2[3], memo[3] + 80, 6), `위/메모 - 메모가 80px 높아졌다 (${memo[3]} → ${memo2[3]})`);
  const saved = await stored(page);
  r.check(typeof saved.main === 'number' && typeof saved.day === 'number' && typeof saved.memo === 'number', `비율 셋이 이 기기에 (${JSON.stringify(saved)})`);

  await page.reload();
  await page.locator(sel('board-pane', 'memo')).waitFor({ timeout: 15000 });
  await page.waitForTimeout(500);
  const [left3, memo3] = await Promise.all([box(page, '[data-board-left]'), box(page, sel('board-pane', 'memo'))]);
  r.check(near(left3[2], left2[2], 3) && near(memo3[3], memo2[3], 3), `다시 열어도 그대로 (왼 ${left3[2]} · 메모 높이 ${memo3[3]})`);

  await page.locator(sel('split-handle', 'board-main')).dblclick();
  const left4 = await box(page, '[data-board-left]');
  r.check(near(left4[2], left[2], 3) && (await stored(page)).main === null, `두 번 누르면 기본으로 (${left4[2]} - 처음 ${left[2]})`);
  // 키: 경계선에 초점 두고 → 2%
  await page.locator(sel('split-handle', 'board-main')).focus();
  await page.keyboard.press('ArrowRight');
  r.check(near((await stored(page)).main ?? 0, 60, 0.6), `경계선에서 → = 2% 넓게 (${(await stored(page)).main})`);
  r.check(hashOf(page) === `#/board/${DAY}`, '키로 바꿔도 화면·날짜 그대로');
  await page.locator(sel('split-handle', 'board-main')).dblclick();

  r.section('왼쪽 무리 경계선 둘 - 이번 달 칸 폭 · 요일 윗줄/아랫줄 (12-09 사용자 요청)');
  {
    const cardBox = (n) => page.locator(`${L} ${sel('week-day')}`).nth(n).evaluate((e) => { const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; });
    const cursorOf = (name) => page.locator(sel('split-handle', name)).evaluate((e) => getComputedStyle(e).cursor);
    r.check((await cursorOf('board-month')) === 'col-resize' && (await cursorOf('board-week')) === 'row-resize', `올리면 크기 조절 화살표 (${await cursorOf('board-month')} · ${await cursorOf('board-week')})`);
    const [m1, mon1, thu1] = [await box(page, TOP), await cardBox(0), await cardBox(3)];
    r.check(near(m1[2], mon1[2], 3), `처음은 달 칸과 요일 칸이 같은 폭 (${m1[2]} · ${mon1[2]})`);
    r.check(near(mon1[3], thu1[3], 3), `처음은 윗줄·아랫줄이 같은 높이 (${mon1[3]} · ${thu1[3]})`);
    // 경계선은 칸 사이 틈에 - 달 칸 오른쪽 끝과 월 칸 왼쪽 끝 사이
    const hm = await page.locator(sel('split-handle', 'board-month')).boundingBox();
    r.check(hm.x + hm.width / 2 > m1[0] + m1[2] - 1 && hm.x + hm.width / 2 < mon1[0] + 1, `달 칸 경계선이 칸 사이 틈에 (${Math.round(hm.x)} - 달 끝 ${m1[0] + m1[2]} · 월 ${mon1[0]})`);
    const hw = await page.locator(sel('split-handle', 'board-week')).boundingBox();
    r.check(hw.y + hw.height / 2 > mon1[1] + mon1[3] - 1 && hw.y + hw.height / 2 < thu1[1] + 1 && hw.x >= mon1[0] - 4, `요일 줄 경계선이 두 줄 사이 틈에, 요일 칸 위에만 (${Math.round(hw.x)},${Math.round(hw.y)})`);
    await drag(page, 'board-month', 80, 0);
    const [m2, mon2] = [await box(page, TOP), await cardBox(0)];
    r.check(near(m2[2], m1[2] + 80, 6) && mon2[2] < mon1[2], `달 칸이 80px 넓어지고 요일 칸이 좁아졌다 (${m1[2]} → ${m2[2]} · 월 ${mon1[2]} → ${mon2[2]})`);
    await drag(page, 'board-week', 0, 60);
    const [mon3, thu3] = [await cardBox(0), await cardBox(3)];
    r.check(near(mon3[3], mon1[3] + 60, 6) && near(thu3[3], thu1[3] - 60, 6), `윗줄이 60px 높아지고 아랫줄이 낮아졌다 (${mon1[3]}:${thu1[3]} → ${mon3[3]}:${thu3[3]})`);
    const hw2 = await page.locator(sel('split-handle', 'board-week')).boundingBox();
    r.check(hw2.x >= mon3[0] - 6, `달 칸을 넓혀도 줄 경계선은 요일 칸 위에만 (${Math.round(hw2.x)} · 월 ${mon3[0]})`);
    const sv = await stored(page);
    r.check(typeof sv.month === 'number' && typeof sv.week === 'number', `몫 둘이 이 기기에 (${JSON.stringify(sv)})`);
    await page.reload();
    await page.locator(sel('board-pane', 'memo')).waitFor({ timeout: 15000 });
    await page.waitForTimeout(500);
    const [m4, mon4] = [await box(page, TOP), await cardBox(0)];
    r.check(near(m4[2], m2[2], 3) && near(mon4[3], mon3[3], 3), `다시 열어도 그대로 (달 폭 ${m4[2]} · 윗줄 높이 ${mon4[3]})`);
    await page.locator(sel('split-handle', 'board-month')).dblclick();
    await page.locator(sel('split-handle', 'board-week')).dblclick();
    const [m5, mon5, thu5] = [await box(page, TOP), await cardBox(0), await cardBox(3)];
    const sv2 = await stored(page);
    r.check(near(m5[2], m1[2], 3) && near(mon5[3], thu5[3], 3) && sv2.month === null && sv2.week === null, `두 번 누르면 기본으로 (달 ${m5[2]} · 줄 ${mon5[3]}:${thu5[3]})`);
    await page.locator(sel('split-handle', 'board-week')).focus();
    await page.keyboard.press('ArrowDown');
    r.check(near((await stored(page)).week ?? 0, 52, 0.6), `경계선에서 ↓ = 2% 높게 (${(await stored(page)).week})`);
    await page.locator(sel('split-handle', 'board-week')).dblclick();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/board-grid-split.png` });
  }

  r.section('수정 칸을 열면 비율 그대로 접힌다 · ◀▶ 한 주');
  await page.locator(`${sel('board-pane', 'events')} ${sel('event-add')}`).click();
  const panel = page.locator('#side-column');
  r.check(await waitFor(panel, 5000), '오른쪽 수정 칸이 열렸다');
  await page.waitForTimeout(600);
  const [leftP, boardP, lessonsP, eventsP] = await Promise.all(['[data-board-left]', sel('split', 'board-main'), sel('board-pane', 'lessons'), sel('board-pane', 'events')].map((q) => box(page, q)));
  r.check(boardP[2] < board[2] - 300, `본문이 줄었다 (${board[2]} → ${boardP[2]})`);
  r.check(near(leftP[2] / boardP[2], 0.58, 0.03), `왼쪽 몫은 그대로 58% (${Math.round((leftP[2] / boardP[2]) * 100)}%)`);
  r.check(eventsP[1] > lessonsP[1] + lessonsP[3] - 2, `좁은 오른쪽 무리 - 수업/일정 위아래 (${lessonsP} / ${eventsP})`);
  r.check(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), '수정 칸이 열려도 창 높이에 맞음');
  await page.keyboard.press('Escape');
  await waitFor(async () => (await panel.count()) === 0, 5000);
  await page.locator(sel('date-next')).click();
  r.check(await waitFor(async () => hashOf(page) === '#/board/2026-10-15'), `▶ = 한 주 뒤 같은 요일 (${hashOf(page)})`);
  await page.locator(sel('date-prev')).click();
  r.check(await waitFor(async () => hashOf(page) === `#/board/${DAY}`), `◀ = 돌아온다 (${hashOf(page)})`);

  r.section("'스크롤로 페이지 이동'을 켜도 칸 안 휠은 날짜를 넘기지 않는다");
  // 계정(기기 설정 문서)에 올라가는 설정 - 끝에 끄고 기다린다
  const nav = (on) => page.evaluate(async (v) => (await import(window.__appModule('/src/app/nav.ts'))).setEnableScrollNav(v), on);
  await nav(true);
  try {
    await page.waitForTimeout(300);
    for (const pane of ['left', 'lessons', 'memo']) {
      const b = await box(page, sel('board-pane', pane));
      await page.mouse.move(b[0] + b[2] / 2, b[1] + b[3] / 2);
      for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 400);
      await page.waitForTimeout(400);
      for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -400);
      await page.waitForTimeout(900);
      r.check(hashOf(page) === `#/board/${DAY}`, `${pane} 칸 안 휠 - 날짜 그대로 (${hashOf(page)})`);
    }
    // 비교: 칸 밖(고른 날 이름 줄)에서 굴리면 넘어간다 - 설정이 정말 켜졌나
    const t = await box(page, sel('board-day-title'));
    await page.mouse.move(t[0] + 5, t[1] + t[3] / 2);
    await page.mouse.wheel(0, 300);
    r.check(await waitFor(async () => hashOf(page) !== `#/board/${DAY}`, 3000), `칸 밖에서 굴리면 한 주 넘어간다 (${hashOf(page)})`);
  } finally {
    await nav(false);
    await page.waitForTimeout(3000);
  }

  r.section('좁은 폭은 두 무리를 쌓는다');
  // PC 한눈에는 글자 바탕 90%라(11-09 - 옛 80%, 같은 날 한눈에만 - P29-1) 본문 폭을 0.9로 나눠 780과 견준다 - 640 넘는 창은 700 근처라야 쌓인다(760이면 820쯤으로 친다)
  await page.setViewportSize({ width: 700, height: 900 });
  await page.goto(page.url().replace(/#.*$/, `#/board/${DAY}`));
  r.check(await waitFor(page.locator(`${sel('screen', 'board')}[data-board-stacked]`), 5000), '본문 780 밑 - 쌓기');
  const [leftS, dayS] = await Promise.all([box(page, '[data-board-left]'), box(page, sel('board-day-group'))]);
  r.check(leftS && dayS && dayS[1] >= leftS[1] + leftS[3], `오른쪽 무리가 왼쪽 무리 아래 (${leftS} / ${dayS})`);
  // 한눈에 경계선 셋(board-…)만 센다 - 쌓은 오른쪽 무리는 하루 화면 몸통(DayBody)이라, 수업·일정이 나란히 서면 하루 화면 경계선(day-page - P73-1)이 있다
  r.check((await page.locator('[data-split-handle^="board-"]').count()) === 0, '쌓으면 경계선이 없다');
  r.check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '가로로 넘치지 않는다');

  r.check(errors.length === 0, `화면 오류 없음 ${errors.join(' | ')}`);
  await page.context().close();

  // ── P24-3 ■3 넓이·모양 한 번씩 (새 창마다 - 칸 비율은 기기 저장소라 기본) ──
  for (const [w, h] of [
    [1280, 800],
    [1920, 1080],
  ]) {
    r.section(`넓이 ${w}px (${w === 1280 ? '태블릿 가로' : '넓은 모니터'} - P24-3)`);
    const { ctx, page: p, errors: errs } = await newPage(browser, { width: w, height: h });
    await open(p, `#/board/${DAY}`);
    const ev = p.locator(`${sel('board-pane', 'events')} ${sel('event-card', 'insp_bd_event')}`);
    r.check((await waitFor(ev, 10000)) && ((await ev.textContent()) ?? '').includes('점검한눈 일정'), '일정 칸에 심은 일정·글자');
    r.check((await p.locator('[data-board-stacked]').count()) === 0 && (await p.locator(sel('split-handle')).count()) === 5, '쌓지 않는다 - 경계선 다섯');
    const [l, b, ls, es, mm] = await Promise.all(['[data-board-left]', sel('split', 'board-main'), sel('board-pane', 'lessons'), sel('board-pane', 'events'), sel('board-pane', 'memo')].map((q) => box(p, q)));
    r.check(near(l[2] / b[2], 0.58, 0.03), `왼쪽 몫 58% (${Math.round((l[2] / b[2]) * 100)}% · 왼 ${l[2]}px)`);
    r.check(near(ls[1], es[1]) && es[0] > ls[0] && mm[1] > ls[1] + ls[3] - 2, `수업 | 일정 나란히, 메모는 아래 (${ls} | ${es} / ${mm})`);
    const days = await p.locator(sel('week-day')).evaluateAll((els) => els.map((e) => [Math.round(e.getBoundingClientRect().width), (e.textContent ?? '').trim().length]));
    r.check(days.length === 7 && days.every(([dw, n]) => dw >= 100 && n > 0), `요일 칸 일곱 - 폭 100px 넘게·글자 (${days.map(([dw]) => dw).join(',')})`);
    r.check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight + 1), '넘치지 않고 창 높이에 맞음');
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/board-${w}.png` });
    r.check(errs.length === 0, `화면 오류 없음 ${errs.join(' | ')}`);
    await ctx.close();
  }

  r.section('어둡게 + 부드럽게 · 고대비 + 색약 배려 (P24-3)');
  {
    const { ctx, page: p, errors: errs } = await newPage(browser);
    // 화면 밝기·부드럽게·고대비는 이 기기(localStorage), 색약 배려는 계정
    await p.addInitScript(() => {
      try {
        localStorage.setItem('sp5_theme', 'dark');
        localStorage.setItem('sp5_dim', '1');
      } catch {
        /* about:blank */
      }
    });
    await open(p, `#/board/${EMPTY_DAY}`);
    await waitFor(p.locator(sel('screen', 'board')), 10000);
    const prefs = (fn, arg) =>
      p.evaluate(
        async ([body, a]) => {
          const m = await import(window.__appModule('/src/app/prefs.ts'));
          return new Function('m', 'a', `return (${body})(m, a)`)(m, a);
        },
        [fn.toString(), arg],
      );
    // 앱이 막 떴을 때 넣은 값은 서버 값이 덮는다 - 계정 설정을 받은 뒤에 (CLAUDE.md 2장 P20-3)
    await waitFor(async () => prefs((m) => m.useCommonLoaded.getState().loaded), 10000);
    const cls = await p.evaluate(() => document.documentElement.className);
    r.check(/\bdark\b/.test(cls) && /\bdim\b/.test(cls), `어둡게 + 부드럽게 (${cls})`);
    try {
      // (꾸미기 빈 칸 그림은 P93-4에 걷었다)
      r.check(await waitFor(p.locator(`${sel('board-pane', 'events')} ${sel('event-empty')}`), 6000), '빈 일정 칸 안내');
      r.check(((await p.locator(`${sel('board-pane', 'events')} ${sel('event-empty')}`).textContent()) ?? '').includes('일정이 없습니다'), '안내 글은 그대로');
      r.check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight + 1), '넘치지 않고 창 높이에 맞음');
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/board-dark-dim.png` });

      // 고대비(이 기기 - 켜면 부드럽게는 쉰다) + 색약 배려(계정 값은 두고 그 모양만 - 그림만 본다)
      await p.evaluate(async () => {
        (await import(window.__appModule('/src/app/viewAids.ts'))).setContrast(true);
        document.documentElement.classList.add('cvd');
      });
      const cls2 = await p.evaluate(() => document.documentElement.className);
      r.check(/\bhc\b/.test(cls2) && /\bcvd\b/.test(cls2), `고대비 + 색약 배려 (${cls2})`);
      const ring = await p.locator(sel('board-day-selected')).evaluate((e) => {
        const cs = getComputedStyle(e);
        return [cs.outlineStyle, parseFloat(cs.outlineWidth), (e.textContent ?? '').trim().length];
      });
      r.check(ring[0] !== 'none' && ring[1] >= 2 && ring[2] > 0, `고른 칸 테두리가 남는다 (${ring.join(' · ')})`);
      const calSel = p.locator(sel('board-cal-day', EMPTY_DAY));
      r.check(((await calSel.textContent()) ?? '').trim() === '3', '달력 고른 날 글자');
      r.check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '넘치지 않는다');
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/board-contrast-cvd.png` });
    } finally {
      await p.evaluate(async () => (await import(window.__appModule('/src/app/viewAids.ts'))).setContrast(false));
      await p.waitForTimeout(3000); // 계정에 올라가는 설정 (CLAUDE.md 2장)
    }
    r.check(errs.length === 0, `화면 오류 없음 ${errs.join(' | ')}`);
    await ctx.close();
  }
} catch (e) {
  r.bad(`점검이 멈췄다: ${e?.stack ?? e}`);
} finally {
  await browser.close();
  await undo.run();
  r.done();
  process.exit();
}
