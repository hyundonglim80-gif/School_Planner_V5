// tools/lib/probe.mjs - 크롬 점검 스크립트(tools/inspect-*.mjs)가 함께 쓰는 도우미 (V5 P1-3).
//
// 규칙 (CLAUDE.md 2장 - V4에서 배운 것):
//   - 크롬 하나, PC 1400px 하나. 다른 브라우저·폭은 따로 부탁받을 때만.
//   - 화면 글자가 아니라 data-* 로 찾는다 (V4는 title을 바꿔 4항목이 며칠 깨진 채 남았다). → sel()
//   - 정한 시간만 기다리지 않고 보려는 것이 뜰 때까지 기다린다 → waitFor(). 서버 확인은 기다려 읽는다 → serverUntil().
//   - 심은 자료는 끝에 되돌린다 → restorer(). 점검이 이상하게 깨지면 앱보다 먼저 자료(라벨·설정 문서)를 본다.
//   - 보던 화면이 기억되므로 묶음 시작에서 화면을 정한다 → open(page, '#/day/…').
//
//   npm run emu · npm run dev:emu (켜 둔다) → node tools/inspect-<무엇>.mjs   (SITE=… 로 다른 주소)
// ⚠️ 에뮬레이터만 건드린다. 운영 자료와는 아무 상관이 없다.
import { chromium } from 'playwright';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initializeApp } from 'firebase/app';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getAuth, connectAuthEmulator, signInWithEmailAndPassword } from 'firebase/auth';

export const SITE = process.env.SITE || 'http://localhost:5175/';

// 그날인 척 돌리기 (P49-1): FAKE_TODAY=2027-02-28 node tools/inspect-….mjs
//   노드(점검 스크립트)와 newPage로 연 크롬 창 모두 그날 10시부터 시계가 흐른다 - 날마다 도는 CI에 넣을 점검이
//   학년도가 바뀌는 2월 말·3월 1일·월말에 깨지지 않나 본다(CLAUDE.md 2장 'CI가 크롬 점검 …를 돌린다').
//   에뮬레이터 시각(serverTimestamp)은 진짜 그대로 - 기기 사본은 서버 시각으로 이어 받아 상관없다.
//   다만 서버 시각과 '오늘'을 견주는 것은 빗나간다: 미래 날이면 휴지통 자동 비우기(12-01부터 90일)가 방금 지운 것도
//   오래된 것으로 보고 지운다 - 휴지통을 보는 점검은 그 계정 settings/common trashDays를 0(끄기)으로 두고 돌린다(P49-1 inspect-evaluations).
//   점검이 이 파일보다 먼저 날짜를 세면 빗나간다(점검은 맨 위에서 probe를 부른다 - ESM은 부른 것부터 돈다).
//   서버 규칙이 기기 시각을 request.time과 견주는 쓰기도 빗나간다: 미래 날이면 기기 시각으로 정한 한도(옛 대화 글의 expireAt - P52-1, P96에 걷음)가
//   규칙의 한도를 넘어 막힌다 - 그런 점검은 미래 날로 볼 수 없다(진짜 그날에는 서버 시각도 그날이라 상관없다).
// 자료가 한 학년도에 묶인 점검은 pinToday로 '오늘'을 그 학년도의 하루에 묶는다(P52-1) - 아래 pinToday.
const RealDate = Date;
function shiftDate(shift) {
  const Real = Date;
  function Shifted(...a) {
    if (!new.target) return new Real(Real.now() + shift).toString();
    return a.length ? new Real(...a) : new Real(Real.now() + shift);
  }
  Shifted.prototype = Real.prototype;
  Shifted.now = () => Real.now() + shift;
  Shifted.parse = Real.parse;
  Shifted.UTC = Real.UTC;
  globalThis.Date = Shifted;
}
let FAKE_SHIFT = process.env.FAKE_TODAY ? new Date(`${process.env.FAKE_TODAY}T10:00:00`).getTime() - Date.now() : 0;
if (Number.isNaN(FAKE_SHIFT)) throw new Error(`FAKE_TODAY는 YYYY-MM-DD: ${process.env.FAKE_TODAY}`);
if (FAKE_SHIFT) {
  shiftDate(FAKE_SHIFT);
  console.log(`(FAKE_TODAY - 오늘 = ${process.env.FAKE_TODAY})`);
}

/**
 * '오늘'을 그날(10시부터 흐름)에 묶는다 (P52-1) - 심는 자료·보는 날이 모두 한 학년도에 묶인 점검이 진짜 날짜와 상관없이 같게 돌게.
 *   예: inspect-lessons는 2026학년도 시간표·방학만 심는데 시간표 창 학기 탭·적용된 시간표 줄은 '오늘의 학년도'를 본다 →
 *   2027-03-01부터 틀렸다(CI 실패 = 배포 멈춤). FAKE_TODAY보다 앞선다(그 점검은 날짜 바꿔 보기의 대상이 아니다).
 *   점검 맨 위에서 - 날짜를 세거나 newPage를 열기 전에 부른다. 에뮬레이터 시각은 진짜라 서버 시각과 견주는 것은 FAKE_TODAY와 같은 주의.
 */
export function pinToday(ymd) {
  globalThis.Date = RealDate;
  FAKE_SHIFT = new RealDate(`${ymd}T10:00:00`).getTime() - RealDate.now();
  if (Number.isNaN(FAKE_SHIFT)) throw new Error(`pinToday는 YYYY-MM-DD: ${ymd}`);
  shiftDate(FAKE_SHIFT);
  console.log(`(점검의 오늘 = ${ymd}${process.env.FAKE_TODAY ? ` - FAKE_TODAY ${process.env.FAKE_TODAY}보다 앞선다` : ''})`);
}

// 틀린 순간의 그림 (P36-1 CI): SHOTS_DIR이 있으면 ✘를 찍을 때 newPage로 연 창(과 그 창이 연 창)을 모두 찍는다.
// 기다리지 않고 찍는다(bad는 동기) - launch()로 띄운 브라우저는 닫기 전에 찍던 그림을 기다린다(멈춘 점검의 catch → finally browser.close).
// chromium.launch를 곧바로 쓴 점검은 맨 마지막 ✘ 그림이 빠질 수 있다. 점검 스크립트는 그대로 둔다.
const livePages = new Set();
const pendingShots = new Set();
let shotNo = 0;
function trackPage(page) {
  livePages.add(page);
  page.on('close', () => livePages.delete(page));
}
function shootOnFail(what) {
  const dir = process.env.SHOTS_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  const name = (process.argv[1] || 'probe').replace(/^.*[\\/]/, '').replace(/^inspect-|\.mjs$/g, '');
  for (const page of livePages) {
    const file = join(dir, `${name}-${String(++shotNo).padStart(2, '0')}.png`);
    writeFileSync(`${file}.txt`, `${what}\n${page.url()}\n`);
    const shot = page
      .screenshot({ path: file, timeout: 10000 })
      .catch(() => {})
      .finally(() => pendingShots.delete(shot));
    pendingShots.add(shot);
  }
}

/** 결과 적기: ok / bad / check(조건, 맞을 때 글, 틀릴 때 글). 끝에 done()이 틀린 수만큼 종료 코드를 남긴다. */
export function report() {
  let fail = 0;
  const ok = (what) => console.log(`  ✔ ${what}`);
  const bad = (what) => {
    console.log(`  ✘ ${what}`);
    fail++;
    shootOnFail(what);
  };
  return {
    ok,
    bad,
    check: (good, yes, no = yes) => (good ? ok(yes) : bad(no)),
    section: (title) => console.log(`\n[${title}]`),
    get fail() {
      return fail;
    },
    done() {
      console.log(fail ? `\n✘ ${fail}개 틀림` : '\n✔ 모두 통과');
      process.exitCode = fail ? 1 : 0;
    },
  };
}

/** data-* 고르개: sel('screen', 'day') → [data-screen="day"], sel('date-next') → [data-date-next] */
export const sel = (name, value) => (value === undefined ? `[data-${name}]` : `[data-${name}="${String(value).replace(/"/g, '\\"')}"]`);

/**
 * 요소의 글 - 선 아이콘(P53-3 · P54-1 - svg라 글이 없다)은 원래 이모지(data-glyph)로 되읽는다: '📘 1단원'처럼 예전 글 그대로 견준다.
 * locator 하나(첫 것). 없으면 ''.
 */
export const glyphTextOf = (locator) =>
  locator
    .first()
    .evaluate((el) => {
      const copy = el.cloneNode(true);
      copy.querySelectorAll('[data-glyph]').forEach((g) => g.replaceWith(g.getAttribute('data-glyph') || ''));
      return copy.textContent || '';
    })
    .catch(() => '');

/**
 * 어느 크롬으로 띄우나. PC(Windows)는 설치된 크롬(channel 'chrome'). 클라우드 세션 컨테이너(리눅스)에는 크롬이 없고
 * Playwright가 깔아 둔 Chromium만 있다(/opt/pw-browsers - 판 번호가 이 저장소의 playwright와 다를 수 있어 아무 판이나 찾는다).
 * V4는 컨테이너에서 Chromium을 /opt/google/chrome/chrome으로 링크해 썼다(V4 CLAUDE.md 2장). CHROME=<경로>로 정할 수도 있다.
 */
export function browserOptions() {
  // 리눅스 크롬은 언어 설정(LANG)이 비면 한글 파일 경로를 읽지 못해 끌어 온 파일을 버리고(덮개가 안 뜬다) 내려받기 이름을 'download'로 바꾼다
  // (P44-1 11-17 - 클라우드 컨테이너는 LANG이 비어 있다. CI 러너·PC는 UTF-8이라 통과했다).
  const env = process.platform === 'linux' && !/utf-?8/i.test(process.env.LC_ALL || process.env.LANG || '') ? { env: { ...process.env, LANG: 'C.UTF-8' } } : {};
  if (process.env.CHROME) return { executablePath: process.env.CHROME, ...env };
  if (process.platform !== 'linux' || existsSync('/opt/google/chrome/chrome')) return { channel: 'chrome', ...env };
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  try {
    for (const dir of readdirSync(root).filter((n) => n.startsWith('chromium-')).sort().reverse()) {
      for (const sub of ['chrome-linux64', 'chrome-linux']) {
        const path = `${root}/${dir}/${sub}/chrome`;
        if (existsSync(path)) return { executablePath: path, ...env };
      }
    }
  } catch {
    /* 없으면 Playwright 기본 Chromium */
  }
  return { ...env };
}

export async function launch() {
  const browser = await chromium.launch(browserOptions());
  const close = browser.close.bind(browser);
  browser.close = async (...args) => {
    await Promise.allSettled([...pendingShots]); // 틀린 순간 그림을 마저 찍고 닫는다 (SHOTS_DIR이 없으면 비어 있다)
    return close(...args);
  };
  return browser;
}

/**
 * 새 창(빈 기기 저장소). 화면 오류(pageerror)와 묻는 창(confirm)을 모은다.
 * dialogs.answer = true/false 로 다음 confirm의 답을 정한다(기본 아니오 - 지우지 않는 쪽).
 */
export async function newPage(browser, { width = 1400, height = 900, firstGuide = false, ...context } = {}) {
  // context = Playwright 창 설정 더 (휴대폰: isMobile·hasTouch·deviceScaleFactor - P9-3 inspect-mobile)
  // firstGuide = 처음 쓰는 선생님 안내 창(P97)을 닫아 두지 않는다 (inspect-first-guide)
  const ctx = await browser.newContext({ viewport: { width, height }, ...context });
  // 점검이 화면 안에서 앱 모듈을 부를 때는 앱이 받은 주소 그대로 - 개발 서버는 고친 파일 뒤에 '?t=…'를 붙여 내려
  // '/src/…'를 그냥 부르면 다른 모듈(되돌리기 더미가 따로)이 된다(P9-3 inspect-data Ctrl+Z). window.__appModule('/src/data/undo.ts')
  await ctx.addInitScript(() => {
    window.__appModule = (path) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => new URL(n).pathname === path) ?? path;
  });
  // 환경설정 고급 구역은 펼친 채로 (P93-7 - 점검들이 고급 구역의 줄을 누른다. 접힌 모양은 inspect-settings가 지우고 본다)
  // 앱 파일 미리 보기(inspect-lite 4178)는 빼다: 맨 위 index.html이 'sp5'로 시작하는 기억을 SP5를 쓴 흔적으로 읽어 처음 오는 기기를 SPL5로 보내지 않는다
  await ctx.addInitScript(() => {
    try {
      if (location.port !== '4178' && localStorage.getItem('sp5-settings-advanced') === null) localStorage.setItem('sp5-settings-advanced', '1');
    } catch {
      /* about:blank 등 */
    }
  });
  // 처음 쓰는 선생님 안내 창(P97)은 닫아 둔 기기로 - 새 계정·빈 SPL5를 여는 점검이 창에 막히지 않게(창은 inspect-first-guide가 firstGuide로 본다) · 4178은 위와 같은 까닭으로 빼다
  if (!firstGuide) {
    await ctx.addInitScript(() => {
      try {
        if (location.port !== '4178' && localStorage.getItem('sp5-first-guide') === null) localStorage.setItem('sp5-first-guide', 'off');
      } catch {
        /* about:blank 등 */
      }
    });
  }
  if (FAKE_SHIFT) await ctx.addInitScript(`(${shiftDate})(${FAKE_SHIFT})`);
  const page = await ctx.newPage();
  trackPage(page);
  ctx.on('page', trackPage); // 점검이 ctx.newPage()로 더 연 창·팝업창도 (틀린 순간 그림)
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const dialogs = { seen: [], answer: false };
  page.on('dialog', async (d) => {
    dialogs.seen.push(d.message());
    if (dialogs.answer) await d.accept();
    else await d.dismiss();
  });
  return { ctx, page, errors, dialogs };
}

/** 주소(#/day/… 와 ?as=2 등)로 열고, 로그인한 껍데기가 뜰 때까지 기다린다 */
export async function open(page, path = '', { as = '' } = {}) {
  await page.goto(SITE + (as ? `?as=${as}` : '') + path);
  await page.locator(sel('session', 'signed-in')).waitFor({ timeout: 20000 });
}

/** 보려는 것이 뜰 때까지 (locator 또는 () => 참거짓). 못 보면 false */
export async function waitFor(target, ms = 5000) {
  if (typeof target !== 'function') {
    try {
      await target.waitFor({ timeout: ms });
      return true;
    } catch {
      return false;
    }
  }
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await target()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
}

/** 서버 확인은 기다려 읽는다(화면이 먼저 바뀌고 서버 쓰기는 뒤에 온다). 마지막에 읽은 것을 돌려준다. */
export async function serverUntil(read, test, ms = 10000) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    last = await read();
    if (test(last)) return last;
    await new Promise((r) => setTimeout(r, 300));
  }
  return last;
}

/** 에뮬레이터에 붙은 Firebase (점검 스크립트가 서버를 직접 읽고 심는다). seed 계정 비밀번호는 test1234. */
export function emulator(name = 'inspect') {
  const app = initializeApp({ projectId: 'schoolplannerv3', apiKey: 'fake-api-key' }, name);
  const db = getFirestore(app);
  const auth = getAuth(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  return { app, db, auth, signIn: async (email) => (await signInWithEmailAndPassword(auth, email, 'test1234')).user.uid };
}

/** 심은 자료 되돌리기: add(되돌리는 함수)로 모으고, finally에서 run() (나중에 심은 것부터) */
export function restorer() {
  const undo = [];
  return {
    add: (fn) => undo.push(fn),
    async run() {
      for (const fn of undo.reverse()) {
        try {
          await fn();
        } catch (e) {
          console.log(`  ⚠ 되돌리기 실패: ${e}`);
        }
      }
    },
  };
}

/** 주소의 # 뒤 */
export const hashOf = (page) => new URL(page.url()).hash;

/**
 * '방금 누르지 않은' 것처럼 만든다 (navigator.userActivation.isActive = false) - off=false로 되돌린다.
 * 앱은 방금 누른(키를 친) 때에만 구글 로그인 창을 바로 띄우고, 아니면 '구글 로그인이 필요합니다' 창을 띄운다(data/google/token).
 * Playwright의 클릭·타자는 진짜 누름이라 PC 크롬은 로그인 창을 바로 연다 - 묻는 창 갈래를 보려면 이것으로 막는다
 * (클라우드 컨테이너는 apis.google.com에 닿지 못해 로그인 창이 실패하고 묻는 창으로 넘어가 우연히 같은 갈래였다 - P9-3).
 */
export async function noUserActivation(page, off = true) {
  await page.evaluate((off) => {
    if (off) Object.defineProperty(navigator, 'userActivation', { configurable: true, value: { isActive: false, hasBeenActive: true } });
    else delete navigator.userActivation;
  }, off);
}

/**
 * 윈도우 파일 끌기 (P21-1) - CDP로 크롬에 진짜 파일 끌기를 넣는다. 놓는 자리 찾기·dataTransfer·폴더가 모두 진짜다
 * (DragEvent 흉내는 폴더를 못 만들고, 덮개가 마우스를 가로막아도 모른다). names 끝이 '/'면 폴더. 끝난 뒤 걷을 것은 임시 폴더뿐이라 두어도 된다.
 * 칸 밖에 놓아도 CDP는 브라우저가 파일을 여는 데까지 가지 않는다(지킴이 없어도 주소가 그대로) - 창 지킴은 watch()의 dragover로 본다.
 */
export async function fileDrag(ctx, page, names) {
  const dir = mkdtempSync(join(tmpdir(), 'sp5-drop-'));
  const files = names.map((name) => {
    const path = join(dir, name.replace(/\/$/, ''));
    if (name.endsWith('/')) mkdirSync(path);
    else writeFileSync(path, 'x');
    return path;
  });
  const cdp = await ctx.newCDPSession(page);
  const data = { items: [], files, dragOperationsMask: 1 };
  const send = (type, at) => cdp.send('Input.dispatchDragEvent', { type, ...at, data });
  const middle = async (target) => {
    const b = await target.boundingBox();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  let at = null;
  return {
    /** 그 자리로 끌어 온다 (놓지 않는다) */
    async over(target) {
      const next = await middle(target);
      if (!at) await send('dragEnter', next);
      // 새 요소로 넘어가는 박자에 크롬은 enter·leave만 낸다 - 두 번째가 그 자리의 dragover다
      await send('dragOver', next);
      await send('dragOver', next);
      at = next;
    },
    async drop() {
      await send('drop', at);
      at = null;
    },
    /** 놓지 않고 그만둔다 (ESC·창 밖으로) */
    async cancel() {
      await send('dragCancel', at);
      at = null;
    },
    /** 마지막 dragover를 창이 어떻게 받았나 - over 앞에 부른다. read() = { prevented, effect } */
    async watch() {
      await page.evaluate(() => {
        window.addEventListener('dragover', (e) => {
          window.__lastDragOver = { prevented: e.defaultPrevented, effect: e.dataTransfer.dropEffect };
        });
      });
      return () => page.evaluate(() => window.__lastDragOver);
    },
  };
}

/**
 * 에뮬레이터 관리자 쓰기 (규칙을 건너뛴다 - 'Bearer owner'). 모두가 읽기만 하는 공유 자료(holidays/{연도})를 점검에 심을 때.
 * 값은 글·수·참거짓·객체만(get은 목록도 읽는다 - P67 첨부). get은 없으면 null, set은 통째로 덮는다.
 */
export function emulatorAdmin(projectId = 'schoolplannerv3') {
  const base = `http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents`;
  const headers = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
  const toValue = (v) =>
    typeof v === 'string'
      ? { stringValue: v }
      : typeof v === 'number'
        ? Number.isInteger(v)
          ? { integerValue: String(v) }
          : { doubleValue: v }
        : typeof v === 'boolean'
          ? { booleanValue: v }
          : v === null
            ? { nullValue: null }
            : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toValue(x)])) } };
  const fromValue = (v) =>
    'stringValue' in v ? v.stringValue : 'integerValue' in v ? Number(v.integerValue) : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue : 'mapValue' in v ? fromFields(v.mapValue.fields ?? {}) : 'arrayValue' in v ? (v.arrayValue.values ?? []).map(fromValue) : null;
  const fromFields = (f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, fromValue(v)]));
  return {
    async get(path) {
      const res = await fetch(`${base}/${path}`, { headers });
      if (res.status === 404) return null;
      return fromFields((await res.json()).fields ?? {});
    },
    async set(path, data) {
      const res = await fetch(`${base}/${path}`, { method: 'PATCH', headers, body: JSON.stringify({ fields: toValue(data).mapValue.fields }) });
      if (!res.ok) throw new Error(`관리자 쓰기 실패 ${path}: ${res.status}`);
    },
    async remove(path) {
      await fetch(`${base}/${path}`, { method: 'DELETE', headers });
    },
  };
}
