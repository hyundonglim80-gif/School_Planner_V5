// tools/inspect-attach.mjs - P4-2: 구글 토큰·첨부·캡처·표·사진 보기·링크 미리보기를 실제 크롬에서 본다.
// 구글 API(tokeninfo·드라이브)는 page.route로 흉내 낸다 - 실제 계정 확인은 사용자 부탁(PLAN P4-2 ■4).
//   1) 토큰이 만료(tokeninfo 400)인 채 캡처 붙여넣기 → '구글 로그인이 필요합니다' 창(누른 때가 아니라 로그인 창을 바로 못 띄운다)
//      → 닫기 = 올리지 않고 까닭 안내. 창의 '구글 로그인'은 누른 자리에서 로그인 창을 연다(막히지 않는다).
//   2) 토큰이 살아 있으면 캡처 Ctrl+V = 드라이브에 원본으로(School_Planner 폴더·공개 읽기) → 그림 첨부, 📎 파일 → ⬆ 기기에서 올리기 = 제 이름 · 📎 판 · 🌐 웹 주소(12-28).
//      올리는 동안 저장하지 않는다. 엑셀 표 붙여넣기 = 표(함께 온 그림은 올리지 않는다) → 칸 글자 고치기·행 넣기.
//   3) 저장 = 서버 문서 하나에 attachments(driveId·thumbnail 주소)·tables. 카드: 그림·표·주소 미리보기, 그림 누르기 = 크게 보기(넘기기·ESC는 사진 창만).
//   4) 📋 클립보드 탭은 P93-9에 걷었다 - 📋 단추가 없고, 옛 판이 남긴 복사 목록(IndexedDB)·기억은 다시 열면 지운다.
//   5) 윈도우 파일 끌어다 놓기(P21-1 - CDP 진짜 끌기): 칸 위 덮개·놓으면 📎와 같이·글 칸에 이름이 들지 않는다·폴더는 빼고 안내·칸 밖은 🚫(브라우저가 열지 않는다)·손글씨 판 위도 받지 않는다.
//
//   npm run emu · npm run dev:emu (켜 둔다) → node tools/inspect-attach.mjs
// 에뮬레이터 teacher 계정의 개인 공간에 점검 기록('점검첨부…')을 만들고 끝에 지운다.
import { readFile } from 'node:fs/promises';
import { collection, deleteDoc, getDocs } from 'firebase/firestore';
import { emulator, fileDrag, launch, newPage, noUserActivation, open, report, restorer, sel, serverUntil, waitFor } from './lib/probe.mjs';

const r = report();
const em = emulator();
const uid = await em.signIn('teacher@example.com');
const sid = `u_${uid}`;
const undo = restorer();
const browser = await launch();
const DAY = '2026-10-08';
const startedAt = Date.now();

const madeHere = async () => {
  const snap = await getDocs(collection(em.db, 'spaces', sid, 'items'));
  return snap.docs.filter((d) => (d.data().createdAt ?? 0) >= startedAt && String(d.data().text).includes('점검첨부'));
};
undo.add(async () => {
  for (const d of await madeHere()) await deleteDoc(d.ref);
});

// ── 구글 흉내 ─────────────────────────────────────────────
const google = { tokenOk: false, uploads: [], permissions: 0, folderLookups: 0 };
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'Location' };
// 1x1 PNG (드라이브 thumbnail 대신)
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
async function mockGoogle(ctx) {
  await ctx.route(/oauth2\.googleapis\.com\/tokeninfo/, (route) => route.fulfill({ status: google.tokenOk ? 200 : 400, headers: CORS, json: google.tokenOk ? { expires_in: 3000 } : { error: 'invalid_token' } }));
  await ctx.route(/www\.googleapis\.com\/(upload\/)?drive\/v3\/files/, async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const url = req.url();
    if (url.includes('/permissions')) {
      google.permissions += 1;
      return route.fulfill({ status: 200, headers: CORS, json: { id: 'anyone' } });
    }
    if (url.includes('uploadType=resumable')) {
      const meta = JSON.parse(req.postData() || '{}');
      google.uploads.push({ name: meta.name, mimeType: meta.mimeType, parents: meta.parents });
      // 세션 주소는 운영과 같은 꼴(www.googleapis.com) - 미리 보기의 막기 CSP(P26-2)가 가짜 출처를 막지 않게
      return route.fulfill({ status: 200, headers: { ...CORS, Location: `https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=mock${google.uploads.length}` }, body: '' });
    }
    if (req.method() === 'GET' && url.includes('q=')) {
      google.folderLookups += 1;
      return route.fulfill({ status: 200, headers: CORS, json: { files: [{ id: 'FOLDER_SP' }] } });
    }
    return route.fulfill({ status: 404, headers: CORS, json: {} });
  });
  // 나중에 단 route가 먼저 받는다 - 위 drive/v3/files보다 세션 주소(upload_id)가 먼저
  await ctx.route(/upload_id=mock\d+/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const n = new URL(route.request().url()).searchParams.get('upload_id').slice('mock'.length);
    const up = google.uploads[Number(n) - 1];
    return route.fulfill({ status: 200, headers: CORS, json: { id: `DRIVE${n}`, name: up?.name, webViewLink: `https://drive.google.com/file/d/DRIVE${n}/view` } });
  });
  await ctx.route(/drive\.google\.com\/thumbnail/, (route) => route.fulfill({ status: 200, headers: { ...CORS, 'Content-Type': 'image/png' }, body: PNG }));
  await ctx.route(/img\.youtube\.com|google\.com\/s2\/favicons/, (route) => route.fulfill({ status: 200, headers: { 'Content-Type': 'image/png' }, body: PNG }));
}

/** 글 칸에 붙여넣기 (html·그림 파일) - 크롬의 진짜 붙여넣기처럼 ClipboardEvent */
const paste = (page, { html = '', image = false } = {}) =>
  page.locator(sel('note-text-input')).evaluate(
    async (el, { html, image }) => {
      const dt = new DataTransfer();
      if (html) dt.setData('text/html', html);
      if (image) {
        const c = document.createElement('canvas');
        c.width = 4;
        c.height = 3;
        c.getContext('2d').fillRect(0, 0, 4, 3);
        const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
        dt.items.add(new File([blob], 'image.png', { type: 'image/png' }));
      }
      el.focus();
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    },
    { html, image },
  );

const EXCEL = `<html><head><style>.xl65 {font-weight:700; background:#FFFF00; border:.5pt solid windowtext;}</style></head><body>
<table><col width=72 span=2><tr><td class=xl65>이름</td><td class=xl65>점수</td></tr><tr><td>가</td><td x:num>90</td></tr></table></body></html>`;

try {
  const { ctx, page, errors } = await newPage(browser);
  const consoleErrors = [];
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(process.env.SITE || 'http://localhost:5175/').origin });
  await mockGoogle(ctx);
  // 계정 설정의 창 위치가 남아 있어도 쓰는 칸은 오른쪽 - 그대로 둔다. 토큰은 만료된 것을 챙겨 둔 채로 시작
  await ctx.addInitScript(() => sessionStorage.setItem('sp5-google-token', 'old-token'));
  await open(page, `#/day/${DAY}`);
  await page.locator(sel('day-journal', DAY)).waitFor({ timeout: 8000 });

  r.section('구글 로그인이 필요합니다');
  await page.locator(sel('journal-add')).click();
  const panel = page.locator(sel('note-panel'));
  await waitFor(panel);
  await page.keyboard.type('점검첨부 기록');
  // 방금 누르지 않은 붙여넣기 (방금 누른 때면 로그인 창을 바로 연다 - PC 크롬)
  await noUserActivation(page);
  await paste(page, { image: true });
  const prompt = page.locator(sel('google-login-prompt'));
  r.check(await waitFor(prompt), '토큰이 만료돼 있으면 붙여넣기 뒤 묻는 창이 뜬다 (방금 누르지 않았으면 로그인 창을 바로 띄우지 않는다)');
  await noUserActivation(page, false);
  r.check(google.uploads.length === 0, '아직 올리지 않았다');
  const popupP = page.waitForEvent('popup', { timeout: 5000 }).catch(() => null);
  await page.locator(sel('google-login')).click();
  const popup = await popupP;
  // 클라우드 컨테이너는 apis.google.com에 닿지 못해 Firebase가 로그인 창을 열기 전에 auth/internal-error로 멈춘다 - PC에서만 본다
  if (!popup && consoleErrors.some((t) => t.includes('auth/internal-error'))) console.log("  - '구글 로그인' 단추 = 로그인 창: 이 컴퓨터는 apis.google.com에 닿지 못해 건너뜀 (PC에서 확인)");
  else r.check(!!popup, "'구글 로그인' 단추 = 누른 자리에서 로그인 창이 열린다 (막히지 않는다)");
  // 진짜 로그인 창을 닫으면 Firebase는 8초쯤 더 기다린 뒤 'popup-closed-by-user'를 낸다 (PC - 클라우드는 창이 열리지 않아 곧바로)
  await popup?.close();
  r.check(await waitFor(page.locator(sel('google-login-error')), 15000), `로그인 창을 닫으면 묻는 창에 까닭이 남는다 (${await page.locator(sel('google-login-error')).textContent().catch(() => '')})`);
  await page.locator(sel('google-login-close')).click();
  const failToast = page.locator(sel('toast')).filter({ hasText: '업로드에 실패' });
  r.check(await waitFor(failToast), '닫기 = 올리지 않고 안내');
  r.check((await failToast.textContent()).includes('구글 로그인을 하지 않아'), `까닭이 붙는다 (${(await failToast.textContent()).trim().slice(0, 60)})`);
  r.check((await panel.locator(sel('note-attachment')).count()) === 0 && google.uploads.length === 0, '첨부는 붙지 않았다');

  r.section('캡처 붙여넣기·기기에서 올리기 (드라이브)');
  google.tokenOk = true;
  await paste(page, { image: true });
  r.check(await waitFor(panel.locator(sel('note-attachment-image')), 8000), '캡처 Ctrl+V = 그림 첨부');
  const up1 = google.uploads[0];
  r.check(up1 && /^붙여넣은_이미지_\d{8}_\d{6}\.png$/.test(up1.name) && up1.mimeType === 'image/png', `이름 '붙여넣은_이미지_…' (${up1?.name})`);
  r.check(up1?.parents?.[0] === 'FOLDER_SP' && google.permissions >= 1, 'School_Planner 폴더에 올리고 공개 읽기');
  const pub = ((await panel.locator(sel('note-attach-public')).textContent().catch(() => '')) ?? '').trim();
  r.check(pub.includes('링크가 있는 사람은 보기') && pub.includes('학생 얼굴'), `쓰는 칸에 공개 안내 (P14-4 ① - ${pub.slice(0, 40)})`);
  r.check(google.folderLookups === 1, `폴더는 한 번만 찾는다 (${google.folderLookups})`);
  await page.locator(sel('note-file-input')).setInputFiles([
    { name: '가정통신문.hwp', mimeType: 'application/x-hwp', buffer: Buffer.from('hwp') },
    { name: '사진.png', mimeType: 'image/png', buffer: PNG },
  ]);
  r.check(await waitFor(panel.locator(sel('note-attachment', '가정통신문.hwp')), 8000), '⬆ 기기에서 올리기 = 제 이름으로');
  r.check((await panel.locator(sel('note-attachment-image')).count()) === 2, '그림 파일은 그림으로 크게');
  r.check(google.folderLookups === 1, '폴더를 다시 찾지 않는다');

  r.section('📎 파일 = 고르는 판 · 🌐 웹 주소 (12-28)');
  const attachMenu = panel.locator(`${sel('note-attach-menu')}:not([hidden])`);
  await panel.locator(sel('note-attach')).click();
  r.check(await waitFor(attachMenu), '📎 파일 = 고르는 판');
  const ways = await attachMenu.locator(`${sel('note-attach-upload')}, ${sel('note-attach-drive')}, ${sel('note-attach-url')}`).count();
  r.check(ways === 3, `판 = 기기에서 올리기 · 구글 드라이브 · 웹 주소 (${ways})`);
  r.check((await attachMenu.locator(sel('note-attach-pc')).count()) === 0, '윈도우가 아닌 PC = 💻 PC 파일 연결 줄 없음 (P113-2)');
  await page.keyboard.press('Escape');
  r.check(await waitFor(async () => (await attachMenu.count()) === 0), 'ESC = 판만 닫는다');
  r.check(await panel.isVisible(), '쓰는 칸은 그대로');
  await panel.locator(sel('note-attach')).click();
  await waitFor(attachMenu);
  await attachMenu.locator(sel('note-attach-url')).click();
  const urlForm = panel.locator(sel('note-url-form'));
  r.check(await waitFor(urlForm), '🌐 웹 주소 = 주소 칸');
  await urlForm.locator(sel('note-url-input')).fill('www.school.go.kr/notice');
  await urlForm.locator(sel('note-url-input')).press('Enter');
  r.check(await waitFor(panel.locator(sel('note-attachment-link', 'url'))), '붙이기 = 첨부 목록에 🌐 줄');
  r.check(await waitFor(panel.locator(sel('note-attachment', 'school.go.kr/notice'))), `이름을 비우면 짧은 주소`);
  r.check((await urlForm.count()) === 0 && google.uploads.length === 3, '주소 칸은 닫히고 드라이브에 올리지 않는다');

  r.section('엑셀 표 붙여넣기');
  await paste(page, { html: EXCEL, image: true });
  const table = panel.locator(sel('note-table'));
  r.check(await waitFor(table), '표로 붙는다');
  await page.waitForTimeout(300);
  r.check(google.uploads.length === 3, `함께 온 그림은 올리지 않는다 (올린 수 ${google.uploads.length})`);
  r.check((await table.locator('td').first().evaluate((td) => getComputedStyle(td).backgroundColor)) === 'rgb(255, 255, 0)', '서식째 (배경색)');
  await table.locator('[data-cell="1-1"]').click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('95');
  await page.keyboard.press('Enter');
  await table.locator('[data-cell="1-0"]').click();
  await page.keyboard.press('Escape');
  r.check(await panel.isVisible(), '칸 고치기의 ESC는 칸만 멈춘다 (쓰는 칸은 그대로)');
  await table.locator(sel('table-op', 'row-below')).click();
  r.check((await table.locator('tbody tr').count()) === 3, '↓ 행 = 한 행 더');

  r.section('저장 = 문서 하나');
  await page.locator(sel('note-text-input')).click();
  await page.locator(sel('note-text-input')).press('End');
  await page.keyboard.type(' https://youtu.be/abc123');
  r.check(await waitFor(panel.locator(sel('link-preview', 'youtube'))), '글 안 주소 = 미리보기 카드');
  await page.keyboard.press('Control+s');
  r.check(await waitFor(async () => (await panel.getAttribute('data-note-panel')) === 'edit', 8000), '저장 → 수정 칸');
  const id = await panel.getAttribute('data-note-id');
  const saved = await serverUntil(async () => (await madeHere()).find((d) => d.id === id)?.data(), (d) => !!d);
  const atts = saved?.attachments ?? [];
  r.check(atts.length === 4, `서버: 첨부 4 (${atts.map((a) => a.name).join(', ')})`);
  r.check(atts[3]?.link === 'url' && atts[3]?.url === 'https://www.school.go.kr/notice' && !atts[3]?.driveId, `웹 주소 = link 'url' (${JSON.stringify(atts[3])})`);
  r.check(atts[0]?.driveId === 'DRIVE1' && atts[0]?.url === 'https://drive.google.com/thumbnail?id=DRIVE1&sz=w1000' && atts[0]?.type === 'image/png', '그림 = thumbnail 주소·driveId');
  r.check(atts[1]?.url === 'https://drive.google.com/uc?export=download&id=DRIVE2', '파일 = 내려받기 주소');
  r.check(JSON.stringify(saved?.tables?.[0]?.rows?.map((row) => row.cells.map((c) => c.v))) === '[["이름","점수"],["가","95"],["",""]]', '서버: 표(고친 칸·넣은 행)');

  r.section('카드·사진 크게 보기');
  await page.keyboard.press('Escape');
  const card = page.locator(sel('entry-card', id));
  r.check(await waitFor(card), '기록 카드');
  r.check((await card.locator(sel('entry-image')).count()) === 2, '카드에 그림 둘');
  const urlFile = card.locator(sel('entry-file', 'url'));
  r.check((await urlFile.count()) === 1 && (await urlFile.getAttribute('download')) === null && (await urlFile.getAttribute('href')) === 'https://www.school.go.kr/notice', '카드에 웹 주소 줄 (내려받기 없이 그 주소로)');
  r.check((await card.locator(sel('entry-table')).count()) === 1 && (await card.locator(sel('link-preview')).count()) === 1, '카드에 표·주소 미리보기');
  await card.locator(sel('entry-image', 1)).click();
  const viewer = page.locator(sel('image-viewer'));
  r.check(await waitFor(viewer), '그림 누르기 = 크게 보기');
  r.check((await viewer.locator(sel('image-viewer-title')).textContent()).includes('(2/2)'), '누른 그림부터 (2/2)');
  await viewer.locator(sel('image-viewer-next')).click();
  r.check((await viewer.locator(sel('image-viewer-title')).textContent()).includes('(1/2)'), '› = 넘기기 (끝에서 처음으로)');
  await card.evaluate(() => {}); // 카드는 그대로
  await page.evaluate(([s, d, i]) => window.sp5.openWindow('note', { sid: s, date: d, id: i, edit: true }), [sid, DAY, id]);
  await page.locator(sel('image-viewer-close')).click();
  await panel.locator(sel('note-attachment-view')).first().click();
  r.check(await waitFor(viewer), '쓰는 칸의 그림도 크게 보기');
  await page.keyboard.press('Escape');
  r.check((await viewer.count()) === 0 && (await panel.isVisible()), 'ESC는 사진 창만 닫는다 (쓰는 칸은 그대로)');

  r.section('📋 클립보드 탭은 없다 · 옛 복사 목록은 지운다 (P93-9)');
  await page.keyboard.press('Escape');
  r.check((await page.locator(sel('clipboard-toggle')).count()) === 0, '화면 가장자리 📋 단추가 없다');
  // 옛 판이 이 기기에 남긴 목록을 만들어 두고 다시 열면 지워진다 (비밀번호·캡처가 지나간 목록)
  await page.evaluate((u) => new Promise((res, rej) => {
    const q = indexedDB.open(`sp5-clipboard-${u}`, 1);
    q.onupgradeneeded = () => q.result.createObjectStore('items', { keyPath: 'id' });
    q.onsuccess = () => {
      const db = q.result;
      const tx = db.transaction('items', 'readwrite');
      tx.objectStore('items').put({ id: 'old', kind: 'text', text: '옛 복사', key: '옛 복사', createdAt: 1 });
      tx.oncomplete = () => (db.close(), res());
      tx.onerror = () => rej(tx.error);
    };
    q.onerror = () => rej(q.error);
  }), uid);
  await page.evaluate(() => localStorage.setItem('sp5-clipboard-open', '{"state":{"open":true},"version":0}'));
  await page.reload();
  await waitFor(page.locator(sel('journal-add')), 15000);
  const oldGone = await waitFor(async () => !(await page.evaluate(async (u) => (await indexedDB.databases()).some((d) => d.name === `sp5-clipboard-${u}`), uid)), 8000);
  r.check(oldGone, '다시 열면 옛 복사 목록(이 기기 IndexedDB)이 지워진다');
  r.check((await page.evaluate(() => localStorage.getItem('sp5-clipboard-open'))) === null, '옛 클립보드 기억도 지운다');

  r.section('윈도우 파일 끌어다 놓기 (P21-1)');
  await page.locator(sel('journal-add')).click();
  // 앞 묶음의 칸이 탭으로 남아 있다 - 새 칸만
  const dropPanel = page.locator(sel('note-panel', 'new'));
  await waitFor(dropPanel);
  await page.keyboard.type('점검첨부 놓기');
  const noteText = dropPanel.locator(sel('note-text-input'));
  const cover = dropPanel.locator(sel('file-drop-over'));
  const uploadsBefore = google.uploads.length;
  const drag = await fileDrag(ctx, page, ['수업안.hwp', '자료.pdf']);
  const lastOver = await drag.watch();
  await drag.over(noteText);
  r.check(await waitFor(cover), '끌어 오면 칸 위에 덮개');
  r.check(((await cover.textContent()) ?? '').includes('여기에 놓으면 첨부'), `덮개 글 (${await cover.textContent()})`);
  let seen = await lastOver();
  r.check(seen?.prevented && seen?.effect === 'copy', `칸 위 마우스 = 복사 (${JSON.stringify(seen)})`);
  // 덮개가 칸 전체에, 머리줄·저장 줄 위로 옮겨도 그대로 (자식을 지나도 깜빡이지 않는다)
  const [coverBox, panelBox] = [await cover.boundingBox(), await dropPanel.boundingBox()];
  r.check(Math.abs(coverBox.height - panelBox.height) < 2 && Math.abs(coverBox.width - panelBox.width) < 2, `덮개 = 칸 전체 (${Math.round(coverBox.width)}×${Math.round(coverBox.height)})`);
  await drag.over(dropPanel.locator(sel('note-save')));
  r.check((await cover.count()) === 1, '저장 줄 위에서도 덮개');
  await drag.over(page.locator(sel('day-journal', DAY)));
  r.check(await waitFor(async () => (await cover.count()) === 0), '칸을 벗어나면 덮개를 걷는다');
  seen = await lastOver();
  r.check(seen?.prevented && seen?.effect === 'none', `칸 밖 = 브라우저가 열지 않고 마우스 🚫 (${JSON.stringify(seen)})`);
  await drag.over(noteText);
  await waitFor(cover);
  await drag.drop();
  r.check(await waitFor(dropPanel.locator(sel('note-attachment', '수업안.hwp')), 8000), '놓으면 📎와 같이 올라간다');
  r.check(await waitFor(dropPanel.locator(sel('note-attachment', '자료.pdf')), 8000), '여러 개도');
  r.check(google.uploads.length === uploadsBefore + 2 && (await cover.count()) === 0, `올린 수 ${google.uploads.length - uploadsBefore}, 덮개 걷힘`);
  r.check((await noteText.inputValue()) === '점검첨부 놓기', '글 칸에 파일 이름이 들어가지 않는다');
  const folder = await fileDrag(ctx, page, ['폴더/', '하나.txt']);
  await folder.over(noteText);
  await folder.drop();
  r.check(await waitFor(page.locator(sel('toast')).filter({ hasText: '폴더는 첨부할 수 없습니다' })), '폴더는 빼고 안내');
  r.check(await waitFor(dropPanel.locator(sel('note-attachment', '하나.txt')), 8000) && (await dropPanel.locator(sel('note-attachment', '폴더')).count()) === 0, '함께 놓은 파일은 올라간다');
  await dropPanel.locator(sel('note-handwriting')).click();
  const pad = page.locator(sel('handwriting-pad'));
  await waitFor(pad);
  const onPad = await fileDrag(ctx, page, ['판.txt']);
  await onPad.over(pad);
  r.check((await page.locator(sel('file-drop-over')).count()) === 0, '손글씨 판 위는 받지 않는다');
  await onPad.cancel();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+s');
  await waitFor(async () => (await dropPanel.count()) === 0, 8000);
  await page.keyboard.press('Escape');

  r.section('💻 PC 파일 연결 · 누르면 위치 복사 / 도우미 (P113-2)');
  const win = await newPage(browser, { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' });
  await win.ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(process.env.SITE || 'http://localhost:5175/').origin });
  const wp = win.page;
  await open(wp, `#/day/${DAY}`);
  await wp.locator(sel('journal-add')).click();
  const pcPanel = wp.locator(sel('note-panel', 'new'));
  await waitFor(pcPanel);
  await wp.keyboard.type('점검첨부 PC 파일');
  await pcPanel.locator(sel('note-attach')).click();
  const pcMenu = pcPanel.locator(`${sel('note-attach-menu')}:not([hidden])`);
  await waitFor(pcMenu);
  r.check((await pcMenu.locator(sel('note-attach-pc')).count()) === 1, '윈도우 PC = 판에 💻 PC 파일 연결');
  await pcMenu.locator(sel('note-attach-pc')).click();
  const pcForm = pcPanel.locator(sel('note-pc-form'));
  r.check(await waitFor(pcForm), '💻 = 위치 적는 줄');
  r.check((await pcForm.locator(sel('note-pc-helper-hint')).count()) === 1, '도우미를 켜지 않았으면 도우미 깔기 안내');
  // 표시가 꺼져 있어도 📂 찾아보기는 보이고, 누르면 도우미를 부르지 않고 '깔았어요'를 묻는다 (12-28 - 표시를 켜지 않아 단추를 못 찾았다)
  const urlAsk = wp.url();
  await pcForm.locator(sel('note-pc-browse')).click();
  r.check(
    (await waitFor(pcForm.locator(sel('note-pc-helper-ask')))) && (await pcForm.locator(sel('note-pc-helper-yes')).count()) === 1 && (await pcForm.locator('[data-note-pc-picking]').count()) === 0 && wp.url() === urlAsk,
    '표시가 꺼져 있으면 찾아보기 = 깔았어요 묻기 (도우미를 부르지 않는다)',
  );
  const pcInput = pcForm.locator(sel('note-pc-input'));
  await pcInput.fill('\\\\server\\share\\계획.hwp');
  await pcInput.press('Enter');
  r.check(((await pcForm.locator(sel('note-pc-problem')).textContent()) ?? '').includes('네트워크'), '네트워크 위치는 까닭을 보이고 받지 않는다');
  await pcInput.fill('C:\\Users\\교사\\setup.exe');
  await pcInput.press('Enter');
  r.check(((await pcForm.locator(sel('note-pc-problem')).textContent()) ?? '').includes('프로그램'), '프로그램은 이을 수 없다');
  const PC_PATH = 'C:\\수업\\3월\\가정통신문.hwp';
  await pcInput.fill(`"${PC_PATH}"`);
  await pcInput.press('Enter');
  const pcRow = pcPanel.locator(sel('note-attachment-link', 'pc'));
  r.check(await waitFor(pcRow), '경로로 복사(따옴표째) 붙이기 = 💻 줄');
  r.check(((await pcRow.textContent()) ?? '').includes(PC_PATH) && (await pcForm.count()) === 0, `줄에 위치 · 위치 줄은 닫힘 (${await pcRow.textContent()})`);
  // 누르기 기록 - 앱이 기본 동작(도우미 주소로 가기)을 막았는지는 누르기가 다 지난 뒤에 본다(카드 줄은 위로 번지지 않게 막아 창까지 오지 않는다)
  await wp.evaluate(() => window.addEventListener('click', (e) => {
    if (!(e.target instanceof Element) || !e.target.closest('[data-pc-file]')) return;
    window.__pcPrevented = null;
    setTimeout(() => (window.__pcPrevented = e.defaultPrevented), 0);
  }, true));
  const pcLink = pcPanel.locator('[data-pc-file]').first();
  r.check((await pcLink.getAttribute('href'))?.startsWith('sp5file:C%3A%5C') && (await pcLink.getAttribute('target')) === null, '줄 = 도우미 주소 (새 탭 없이)');
  await pcLink.click();
  r.check(await waitFor(wp.locator(sel('toast')).filter({ hasText: '탐색기 주소 칸' })), '도우미 없이 누르기 = 위치 복사 안내');
  r.check((await wp.evaluate(() => navigator.clipboard.readText())) === PC_PATH && (await waitFor(async () => (await wp.evaluate(() => window.__pcPrevented)) === true)), '위치가 복사되고 주소로는 가지 않는다');
  await wp.keyboard.press('Control+s');
  r.check(await waitFor(async () => (await pcPanel.count()) === 0 || (await wp.locator(sel('note-panel', 'edit')).count()) > 0, 8000), '저장');
  const pcSaved = await serverUntil(async () => (await madeHere()).find((d) => String(d.data().text).includes('PC 파일'))?.data(), (d) => !!d?.attachments?.length);
  const pcAtt = pcSaved?.attachments?.[0];
  r.check(pcAtt?.link === 'pc' && pcAtt?.path === PC_PATH && pcAtt?.name === '가정통신문.hwp' && String(pcAtt?.url).startsWith('sp5file:') && !pcAtt?.driveId, `서버: link 'pc' · 위치 · 도우미 주소 (${JSON.stringify(pcAtt)})`);

  // 환경설정 앱 탭 - 도우미 받기 · 시험해 보기 · 깔았습니다 켜기
  await wp.evaluate(() => window.sp5.openWindow('settings', { tab: 'app', section: 'pcHelper' }));
  const pcSection = wp.locator('[data-settings-section="pcHelper"]');
  r.check(await waitFor(pcSection, 8000), '환경설정 앱 탭 💻 PC 파일 바로 열기');
  r.check((await pcSection.locator('[data-pc-helper-test]').getAttribute('href')) === 'sp5file:selftest', '시험해 보기 = 도우미 시험 주소');
  const [dl] = await Promise.all([wp.waitForEvent('download', { timeout: 10000 }), pcSection.locator('[data-pc-helper-download]').click()]);
  const { unzipSync } = await import('fflate');
  const zipped = unzipSync(new Uint8Array(await readFile(await dl.path())));
  const names = Object.keys(zipped).sort();
  r.check(dl.suggestedFilename() === 'SP5-PC-Helper.zip' && names.length === 6 && names.every((n) => n.startsWith('SP5-PC-Helper/')), `도우미 받기 = 압축 파일 (${dl.suggestedFilename()} · ${names.join(', ')})`);
  await pcSection.locator('[data-settings-toggle="pcHelper"]').check();
  r.check((await wp.evaluate(() => localStorage.getItem('sp5-pc-helper'))) === '1', '깔았습니다 켜기 = 이 기기에');
  await wp.keyboard.press('Escape');
  const pcCard = wp.locator(`[data-entry-file="pc"]`).first();
  r.check(await waitFor(pcCard, 8000), '카드에 💻 줄');
  await pcCard.click();
  r.check(await waitFor(wp.locator(sel('toast')).filter({ hasText: '도우미로 엽니다' })), '도우미를 켜면 누르기 = 도우미로 열기');
  r.check(await waitFor(async () => (await wp.evaluate(() => window.__pcPrevented)) === false), '이번에는 도우미 주소로 간다 (앱이 막지 않는다)');

  r.section('📂 찾아보기 · 도우미 고르기 창 → 클립보드로 받은 위치 잇기 (P113-3)');
  // 점검용 크롬은 도우미 주소(sp5file:)를 한 번 연 탭의 마우스 누르기를 막는다(보이지 않는 '외부 프로그램 열기' 묻기) - 같은 기기의 새 탭에서
  const pp = await win.ctx.newPage();
  pp.on('pageerror', (e) => win.errors.push(String(e)));
  const dialogs = [];
  pp.on('dialog', (d) => {
    dialogs.push(d.type());
    void d.dismiss().catch(() => {});
  });
  await open(pp, `#/day/${DAY}`);
  await pp.locator(sel('journal-add')).click();
  const pickPanel = pp.locator(sel('note-panel', 'new'));
  await waitFor(pickPanel);
  await pp.keyboard.type('점검첨부 찾아보기');
  await pickPanel.locator(sel('note-attach')).click();
  await pickPanel.locator(`${sel('note-attach-menu')}:not([hidden]) ${sel('note-attach-pc')}`).click();
  const pickForm = pickPanel.locator(sel('note-pc-form'));
  await waitFor(pickForm);
  r.check((await pickForm.locator(sel('note-pc-browse')).count()) === 1 && (await pickForm.locator(sel('note-pc-helper-hint')).count()) === 0, '도우미를 켰으면 📂 찾아보기 (도우미 깔기 안내 없음)');
  const urlBefore = pp.url();
  await pickForm.locator(sel('note-pc-browse')).click();
  const picking = pickForm.locator('[data-note-pc-picking]');
  r.check(await waitFor(picking), '누르면 고르기를 기다린다');
  const token = await picking.getAttribute('data-note-pc-pick-token');
  r.check(/^[0-9a-f]{24}$/.test(token ?? '') && pp.url() === urlBefore, `도우미에 고르기 창을 부탁하고 화면은 그대로 (표 ${token})`);
  // 그만두고 돌아옴 - 전에 복사한 위치(다른 표)는 잇지 않는다
  await pp.evaluate(() => navigator.clipboard.writeText('sp5pick:aaaaaaaaaaaaaaaaaaaaaaaa:C:\\전에\\고른.pdf'));
  await pp.evaluate(() => window.dispatchEvent(new Event('focus')));
  await pp.waitForTimeout(400);
  r.check((await pickPanel.locator(sel('note-attachment-link', 'pc')).count()) === 0 && (await picking.count()) === 1, '다른 표의 위치는 잇지 않고 계속 기다린다');
  const PICKED = 'D:\\수업자료\\4월\\현장학습 안내.pdf';
  await pp.evaluate((t) => navigator.clipboard.writeText(t), `sp5pick:${token}:${PICKED}`);
  await pp.evaluate(() => window.dispatchEvent(new Event('focus')));
  const pickedRow = pickPanel.locator(sel('note-attachment-link', 'pc'));
  r.check(await waitFor(pickedRow), '고르고 돌아오면 곧바로 💻 줄');
  r.check(((await pickedRow.textContent()) ?? '').includes(PICKED) && (await pickForm.count()) === 0, `고른 위치 · 위치 줄 닫힘 (${await pickedRow.textContent()})`);
  r.check((await pp.evaluate(() => navigator.clipboard.readText())) === PICKED, '클립보드에는 위치만 남는다');
  r.check(dialogs.length === 0, `떠나기 묻기 창 없음 (${dialogs.join(',')})`);
  r.check(win.errors.length === 0, `윈도우 PC 화면 오류 없음 ${win.errors.join(' | ')}`);
  await win.ctx.close();

  r.check(errors.length === 0, `화면 오류 없음 ${errors.join(' | ')}`);
} catch (e) {
  r.bad(`점검이 멈췄다: ${e?.stack ?? e}`);
} finally {
  await browser.close();
  await undo.run();
  r.done();
  process.exit();
}
