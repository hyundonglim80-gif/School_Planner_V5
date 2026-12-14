// tools/inspect-backup.mjs - P8-3 ■1: '💾 백업 · 가져오기 · 보내기' 창을 실제 크롬에서 본다.
//   1) ⋮ 자료 → 창 · 탭 셋(백업·가져오기·보내기) · 단축키 '구글 캘린더로 보내기' = '보내기' 탭 · 가져오기 탭 = 구글 Keep (V4 가져오기는 P31에 뗐다)
//   2) 🗄️ JSON 백업 받기 → V5 모양(version·colls·시각 $ts) · 고른 갈래만 · 지운 것은 없다
//   3) 📄 CSV 받기 → V4 모양 머리줄
//   4) 되살리기: 지운 일정은 돌아오고, 백업 뒤에 고친 일정은 덮지 않는다
//   4b) 다른 공간 파일: 파일 이름·두 공간을 적어 먼저 묻는다 · 아니오 = 쓰지 않는다 · 그룹이면 학급·출결·설정은 넣지 않는다(P22-4)
//   4c) SPL5(라이트)에서 옮길 파일(sid u_lite): 미리보기 'SPL5 개인' · 개인 공간에는 묻지 않고 되살린다(P66-3)
//   4d) 📎 첨부 함께(P67 - 드라이브는 ctx.route 흉내): 칸 끔 = JSON · 켜면 압축 파일 → 풀면 backup.json 목록·첨부 둘(메모·수업 칸) ·
//       다른 계정(원본 안 보임 - 새 계정)에 되살리기 = 둘 올리고 문서 주소가 새 id · 같은 파일 다시 = 올림 0 · 같은 계정(원본 보임) = 올림 0
//   4e) 📷 학생 사진 함께(P67-2 - 드라이브 폴더 나무 흉내): 학급을 끄면 칸이 숨는다 · 켜면 압축 파일 → 명렬표 학생과 짝지은 사진만(학급 폴더/드라이브 이름) ·
//       다른 계정(사진 폴더 없음)에 되살리기 = Students_Poto/학급 폴더를 만들고 둘 올림 · 같은 파일 다시 = 올림 0
//   5) ☁️ 드라이브 자동 백업(드라이브는 page.route 흉내): 할 때면 열자마자 조용히 · 공개하지 않음 · 최근 8개만(V4 파일은 그대로) ·
//      주기 고르기 = 계정 설정 · 지금 백업 = 같은 날 둘째는 시각을 붙인다 · 토큰이 없으면 띠 · 나중에 = 하루 숨김 · 자료가 없는 새 계정은 띠가 없다(P22-7)
//
//   npm run emu · npm run dev:emu (켜 둔다) → npm run seed → node tools/inspect-backup.mjs
import { readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';
import { deleteDoc, deleteField, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { emulator, emulatorAdmin, launch, newPage, open, report, restorer, sel, serverUntil, waitFor } from './lib/probe.mjs';
import { approveNewAccount } from './lib/sp5Emu.mjs';

const r = report();
const DAYMS = 86400000;
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const undo = restorer();
const em = emulator();
const uid = await em.signIn('teacher@example.com');
const sid = `u_${uid}`;
const browser = await launch();
const ref = (id) => doc(em.db, 'spaces', sid, 'items', id);
const DAY = '2027-06-07';
const base = { kind: 'event', date: DAY, labelIds: [], order: 'a0', createdAt: Date.now(), authorId: uid, deletedAt: null, v: 1, updatedAt: serverTimestamp() };

try {
  await setDoc(ref('inspBkGone'), { ...base, text: '백업점검 지울 일정' });
  await setDoc(ref('inspBkEdit'), { ...base, text: '백업점검 고칠 일정', order: 'a1' });
  await setDoc(ref('inspBkMemo'), { ...base, kind: 'note', date: null, text: '백업점검 메모' });
  undo.add(async () => {
    for (const id of ['inspBkGone', 'inspBkEdit', 'inspBkMemo']) await deleteDoc(ref(id));
  });

  const { page, errors } = await newPage(browser);
  await open(page, `#/day/${DAY}`);
  await waitFor(page.locator(sel('event-card', 'inspBkEdit')), 10000);

  r.section('창 · 탭');
  await page.locator(sel('more-menu')).click();
  await page.locator(sel('menu-item', 'backup')).click();
  const win = page.locator(sel('backup-window'));
  r.check(await waitFor(win, 8000), '⋮ 자료 → 백업 · 가져오기 · 보내기 창');
  const tabs = await page.locator('[data-backup-tab-btn]').evaluateAll((els) => els.map((e) => e.getAttribute('data-backup-tab-btn')));
  r.check(tabs.join() === 'backup,import,send,tidy', `탭 넷 (${tabs.join()})`);
  await page.locator(sel('backup-tab-btn', 'import')).click();
  r.check(await page.locator(sel('keep-import')).isVisible(), "'가져오기' 탭 = 구글 Keep");
  r.check((await page.locator(sel('import-run')).count()) === 0, "V4 자료 가져오기는 없다 (P31)");
  await page.evaluate(() => window.sp5.closeAllWindows());
  await page.evaluate(() => window.sp5.runShortcut('calendar'));
  r.check(await waitFor(async () => (await page.locator(sel('backup-window')).getAttribute('data-backup-window')) === 'send', 8000), "단축키 '구글 캘린더로 보내기' = '보내기' 탭");
  r.check(await page.locator(sel('calendar-sync-window')).isVisible(), '보내기 탭 = 구글 캘린더로 보내기');
  await page.locator(sel('backup-tab-btn', 'backup')).click();

  r.section('🗄️ JSON 백업 받기');
  await page.locator(sel('backup-include', 'lessons')).uncheck();
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.locator(sel('backup-json')).click()]);
  const json = JSON.parse(readFileSync(await dl.path(), 'utf8'));
  // 컨테이너 Chromium은 한글 파일 이름을 'download'로 바꾼다(inspect-progress) - 이름은 PC 크롬에서만
  const name = dl.suggestedFilename();
  r.check(name === 'download' || (name.startsWith('School_Planner_V5_백업_개인_') && name.endsWith('.json')), `파일 이름 (${name})`);
  r.check(json.version === 'SP5-BACKUP' && json.sid === sid && json.period === 'all', 'V5 모양 (version·공간·전체 기간)');
  r.check(json.colls.items?.inspBkGone?.text === '백업점검 지울 일정' && json.colls.items?.inspBkMemo, '일정·메모가 담긴다');
  r.check(Array.isArray(json.colls.items.inspBkGone.updatedAt?.$ts), '시각 = $ts 모양');
  r.check(!json.colls.lessonDays && !json.colls.timetables && !json.include.includes('lessons'), '고르지 않은 수업은 없다');
  r.check(Object.keys(json.colls.settings ?? {}).every((id) => ['common', 'pc', 'mobile'].includes(id)), '설정은 common·pc·mobile만');
  r.check(Object.values(json.colls.items).every((d) => !d.deletedAt), '지운 것은 담지 않는다');

  r.section('📄 CSV 받기');
  const [csv] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.locator(sel('backup-csv')).click()]);
  const text = readFileSync(await csv.path(), 'utf8').replace(/^﻿/, '');
  r.check(text.startsWith('#구분,날짜/작성일,시간/교시/라벨,내용,비고/상세'), 'V4 머리줄');
  r.check(text.includes('백업점검 고칠 일정') && text.includes('백업점검 메모'), '일정·메모 줄');

  r.section('되살리기');
  // 백업 뒤에: 하나는 지우고(휴지통), 하나는 고친다
  await setDoc(ref('inspBkGone'), { deletedAt: serverTimestamp(), deletedBy: uid, updatedAt: serverTimestamp() }, { merge: true });
  await setDoc(ref('inspBkEdit'), { text: '백업점검 고친 뒤', updatedAt: serverTimestamp() }, { merge: true });
  await page.locator(sel('restore-file')).setInputFiles(await dl.path());
  r.check(await waitFor(page.locator(sel('restore-preview')), 5000), '파일을 고르면 미리보기 (담긴 수)');
  await page.locator(sel('restore-run')).click();
  r.check(await waitFor(page.locator(sel('restore-result')), 60000), '되살리면 결과 줄');
  const gone = await serverUntil(async () => (await getDoc(ref('inspBkGone'))).data(), (d) => d && !d.deletedAt);
  r.check(gone && !gone.deletedAt && gone.text === '백업점검 지울 일정', '지운 일정이 돌아온다');
  r.check((await getDoc(ref('inspBkEdit'))).data()?.text === '백업점검 고친 뒤', '백업 뒤에 고친 것은 덮지 않는다');
  r.check(((await page.locator(sel('restore-result')).textContent()) ?? '').includes('그대로 두었습니다'), '지금 있는 것은 그대로 둔 수');
  r.check(errors.length === 0, `화면 오류 없음 ${errors.join(' | ')}`);
  await page.close();

  r.section('다른 공간 파일 (P22-4)');
  const admin = emulatorAdmin();
  const GID = 'g_inspBk';
  const memoId = 'inspBkOther';
  await admin.set(`spaces/${GID}`, { kind: 'group', name: '백업점검 그룹', ownerId: uid, members: { [uid]: 'owner' }, createdAt: Date.now(), v: 1 });
  undo.add(async () => {
    await admin.remove(`spaces/${GID}/items/${memoId}`);
    await admin.remove(`spaces/${GID}`);
  });
  const g = await newPage(browser);
  await g.page.addInitScript(([u, s]) => localStorage.setItem('sp5-space', JSON.stringify({ state: { uid: u, sid: s }, version: 0 })), [uid, GID]);
  await open(g.page, `#/day/${DAY}`);
  await g.page.evaluate(() => window.sp5.openWindow('backup', { tab: 'backup' }));
  const plain = { deletedAt: null, createdAt: 1, authorId: uid, v: 1 };
  const other = {
    version: 'SP5-BACKUP', exportedAt: new Date().toISOString(), sid, spaceName: '개인', period: 'all', include: ['memos', 'classes'],
    colls: {
      items: { [memoId]: { ...plain, kind: 'note', date: null, text: '다른 공간 메모', labelIds: [], order: 'a0' } },
      classes: { '2026-9-9': { ...plain, year: 2026, grade: 9, num: 9, students: [] } },
      attendance: { 'att-x': { ...plain, records: {} } },
      settings: { common: { v: 1 } },
    },
  };
  await g.page.locator(sel('restore-file')).setInputFiles({ name: '개인백업.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(other)) });
  await waitFor(g.page.locator(sel('restore-preview')), 5000);
  const groupRef = (...p) => doc(em.db, 'spaces', GID, ...p);
  await g.page.locator(sel('restore-run')).click();
  r.check(await waitFor(() => g.dialogs.seen.length === 1, 5000), '다른 공간 파일은 먼저 묻는다');
  const asked = g.dialogs.seen[0] ?? '';
  r.check(asked.includes('개인백업.json') && asked.includes('개인 공간') && asked.includes('백업점검 그룹') && asked.includes('구성원'), '물음에 파일 이름·두 공간·구성원 안내', asked);
  await g.page.waitForTimeout(800);
  r.check(!(await getDoc(groupRef('items', memoId))).exists(), '아니오 = 아무것도 넣지 않는다');
  g.dialogs.answer = true;
  await g.page.locator(sel('restore-run')).click();
  r.check(await waitFor(g.page.locator(sel('restore-result')), 20000), '예 = 되살린다');
  r.check((await getDoc(groupRef('items', memoId))).data()?.text === '다른 공간 메모', '메모는 그룹 공간에 들어간다');
  const blocked = [['classes', '2026-9-9'], ['attendance', 'att-x'], ['settings', 'common']];
  const leaked = [];
  for (const [c, id] of blocked) if (await admin.get(`spaces/${GID}/${c}/${id}`)) leaked.push(c);
  r.check(leaked.length === 0, '학급·출결·설정은 그룹 공간에 넣지 않는다', leaked.join(','));
  r.check(((await g.page.locator(sel('restore-result')).textContent()) ?? '').includes('3개는 넣지 않았습니다'), '넣지 않은 수를 알린다');
  r.check(g.errors.length === 0, `화면 오류 없음 ${g.errors.join(' | ')}`);
  await g.ctx.close();

  r.section('SPL5(라이트)에서 옮길 파일 (P66-3)');
  const liteId = 'inspBkLite';
  undo.add(async () => deleteDoc(ref(liteId)));
  const l = await newPage(browser);
  await open(l.page, `#/day/${DAY}`);
  await l.page.evaluate(() => window.sp5.openWindow('backup', { tab: 'backup' }));
  const liteFile = {
    version: 'SP5-BACKUP', exportedAt: new Date().toISOString(), sid: 'u_lite', spaceName: '개인', period: 'all', include: ['memos'],
    colls: { items: { [liteId]: { ...plain, authorId: 'lite', kind: 'note', date: null, text: 'SPL5에서 옮긴 메모', labelIds: [], order: 'a0' } } },
  };
  await l.page.locator(sel('restore-file')).setInputFiles({ name: 'SPL5_SP5로_옮길_자료.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(liteFile)) });
  r.check(await waitFor(async () => ((await l.page.locator(sel('restore-preview')).textContent()) ?? '').includes('SPL5 개인'), 5000), "미리보기에 'SPL5 개인'");
  await l.page.locator(sel('restore-run')).click();
  r.check(await waitFor(l.page.locator(sel('restore-result')), 20000), '되살린다');
  r.check(l.dialogs.seen.length === 0, "개인 공간에는 '다른 공간' 물음 없이", l.dialogs.seen.join(' | '));
  r.check((await serverUntil(async () => (await getDoc(ref(liteId))).data(), (d) => !!d))?.text === 'SPL5에서 옮긴 메모', '메모가 개인 공간에 들어간다');
  r.check(l.errors.length === 0, `화면 오류 없음 ${l.errors.join(' | ')}`);
  await l.ctx.close();

  r.section('📎 첨부 함께 - 압축 파일 (P67)');
  {
    const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'Location' };
    const attRef = ref('inspBkAtt');
    const dayRef = doc(em.db, 'spaces', sid, 'lessonDays', DAY);
    const dayBefore = await getDoc(dayRef);
    undo.add(async () => {
      await deleteDoc(attRef);
      await (dayBefore.exists() ? setDoc(dayRef, dayBefore.data()) : deleteDoc(dayRef));
    });
    const img = { id: 'f_bk1', name: '점검그림.png', url: 'https://drive.google.com/thumbnail?id=DRV_IMG&sz=w1000', type: 'image/png', driveId: 'DRV_IMG', size: 7 };
    const pdf = { id: 'f_bk2', name: '수업자료.pdf', url: 'https://drive.google.com/uc?export=download&id=DRV_PDF', type: 'application/pdf', driveId: 'DRV_PDF' };
    await setDoc(attRef, { ...base, kind: 'note', date: null, text: '백업점검 첨부 메모', order: 'a2', attachments: [img] });
    await setDoc(dayRef, { ...(dayBefore.data() ?? {}), periods: { ...(dayBefore.data()?.periods ?? {}), 3: { subject: '과학', attachments: [pdf] } }, updatedAt: serverTimestamp(), v: 1 });
    // 흉내 드라이브: 원본 둘 · 보이는 파일 · 올린 것
    const fd = { originals: new Map([['DRV_IMG', 'PNGDATA'], ['DRV_PDF', 'PDFDATA']]), visible: new Set(), uploads: [], seq: 0 };
    const mockFiles = async (ctx) => {
      await ctx.addInitScript(() => sessionStorage.setItem('sp5-google-token', 'tok'));
      await ctx.route(/oauth2\.googleapis\.com\/tokeninfo/, (route) => route.fulfill({ status: 200, headers: CORS, json: { expires_in: 3000 } }));
      await ctx.route(/www\.googleapis\.com\/(upload\/)?drive\/v3\/files/, async (route) => {
        const req = route.request();
        if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
        const url = new URL(req.url());
        if (url.pathname.endsWith('/permissions')) return route.fulfill({ status: 200, headers: CORS, json: {} });
        if (url.searchParams.get('uploadType') === 'resumable') {
          const meta = JSON.parse(req.postData() || '{}');
          return route.fulfill({ status: 200, headers: { ...CORS, Location: `https://upload.mock.test/f/${encodeURIComponent(meta.name)}` }, body: '' });
        }
        const id = decodeURIComponent(url.pathname.match(/\/files\/([^/]+)$/)?.[1] ?? '');
        if (id && url.searchParams.get('alt') === 'media') {
          const body = fd.originals.get(id);
          return body ? route.fulfill({ status: 200, headers: CORS, contentType: 'application/octet-stream', body }) : route.fulfill({ status: 404, headers: CORS, json: {} });
        }
        if (id) return fd.visible.has(id) ? route.fulfill({ status: 200, headers: CORS, json: { id, trashed: false } }) : route.fulfill({ status: 404, headers: CORS, json: {} });
        if ((url.searchParams.get('q') || '').includes("name='School_Planner'")) return route.fulfill({ status: 200, headers: CORS, json: { files: [{ id: 'FOLDER_SP' }] } });
        return route.fulfill({ status: 200, headers: CORS, json: { files: [] } });
      });
      await ctx.route(/upload\.mock\.test\/f\//, (route) => {
        const req = route.request();
        if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
        const name = decodeURIComponent(req.url().split('/f/')[1]);
        const id = `NEWF${++fd.seq}`;
        // 토큰이 든 새 탭은 PC 드라이브 자동 백업도 올린다 - 그것은 첨부가 아니라 세지 않는다
        if (!name.startsWith('SP5_자동백업_')) fd.uploads.push({ name, body: req.postDataBuffer()?.toString() });
        return route.fulfill({ status: 200, headers: CORS, json: { id, name } });
      });
    };

    const a = await newPage(browser);
    await mockFiles(a.ctx);
    await open(a.page, `#/day/${DAY}`);
    await a.page.evaluate(() => window.sp5.openWindow('backup', { tab: 'backup' }));
    const attach = a.page.locator(sel('backup-files-attach'));
    r.check(await waitFor(attach, 8000), "'파일도 함께 - 📎 첨부·그림' 칸 (기본 꺼짐)");
    r.check(!(await attach.isChecked()) && (await a.page.locator('[data-backup-zip]').count()) === 0, '끔 = JSON 백업 받기');
    for (const k of ['events', 'lessons', 'records', 'memos']) await a.page.locator(sel('backup-include', k)).uncheck();
    r.check(!(await attach.isVisible()), '일정·수업·메모를 다 끄면 칸이 숨는다');
    for (const k of ['events', 'lessons', 'records', 'memos']) await a.page.locator(sel('backup-include', k)).check();
    await attach.check();
    r.check((await a.page.locator('[data-backup-zip]').count()) === 1, "켜면 단추 = '압축 파일로 받기'");
    const [zdl] = await Promise.all([a.page.waitForEvent('download', { timeout: 60000 }), a.page.locator(sel('backup-json')).click()]);
    const zipBuf = readFileSync(await zdl.path());
    r.check(zipBuf.subarray(0, 4).toString('latin1') === 'PK\x03\x04', '받은 파일 = 압축 파일(.zip)');
    const unz = unzipSync(new Uint8Array(zipBuf));
    const bj = unz['backup.json'] ? JSON.parse(strFromU8(unz['backup.json'])) : null;
    const listed = Object.fromEntries((bj?.files ?? []).map((f) => [f.key, f]));
    r.check(bj?.version === 'SP5-BACKUP' && !!bj?.colls?.items?.inspBkAtt && !!bj?.colls?.lessonDays?.[DAY], '안에 backup.json (V5 백업 - 메모·수업 칸)');
    r.check(listed.DRV_IMG?.path === 'files/점검그림.png' && listed.DRV_PDF?.path === 'files/수업자료.pdf', `파일 목록 = 메모 그림·수업 칸 PDF (${Object.keys(listed).join(',')})`);
    r.check(unz['files/점검그림.png'] && strFromU8(unz['files/점검그림.png']) === 'PNGDATA' && strFromU8(unz['files/수업자료.pdf'] ?? new Uint8Array()) === 'PDFDATA', '풀면 첨부 원본 그대로 (한글 이름)');
    r.check(listed.DRV_IMG?.size === 7 && listed.DRV_PDF?.mime === 'application/pdf', '목록에 크기·종류');
    r.check(a.errors.length === 0, `화면 오류 없음 ${a.errors.join(' | ')}`);
    await a.ctx.close();

    // 다른 계정(원본이 안 보임) = 새 계정 빈 공간에 되살리기
    const who = `new-bkf-${Date.now().toString(36)}`;
    const made = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `${who}@example.com`, password: 'test1234', returnSecureToken: true }),
    });
    const otherUid = (await made.json()).localId;
    await approveNewAccount(otherUid, `${who}@example.com`);
    const admin2 = emulatorAdmin();
    const o = await newPage(browser);
    await mockFiles(o.ctx);
    await open(o.page, `#/day/${DAY}`, { as: who });
    await o.page.evaluate(() => window.sp5.openWindow('backup', { tab: 'backup' }));
    await o.page.locator(sel('restore-file')).setInputFiles({ name: 'backup.zip', mimeType: 'application/zip', buffer: zipBuf });
    const preview = o.page.locator(sel('restore-preview'));
    r.check(await waitFor(async () => /첨부 \d+개/.test((await preview.textContent()) ?? ''), 8000), '압축 파일을 고르면 미리보기에 첨부 수');
    o.dialogs.answer = true;
    await o.page.locator(sel('restore-run')).click();
    r.check(await waitFor(o.page.locator(sel('restore-result')), 60000), '되살린다');
    const asked2 = o.dialogs.seen.join(' | ');
    r.check(asked2.includes('다른 계정의 개인 공간') && asked2.includes('구글 드라이브에 올립니다'), '다른 계정 물음에 첨부도 올린다는 한 줄', asked2);
    r.check(fd.uploads.map((u) => `${u.name}=${u.body}`).sort().join() === '수업자료.pdf=PDFDATA,점검그림.png=PNGDATA', `원본이 안 보이는 첨부 둘을 지금 계정 드라이브에 올린다 (${fd.uploads.map((u) => u.name).join(',')})`);
    const oItem = await admin2.get(`spaces/u_${otherUid}/items/inspBkAtt`);
    const oDay = await admin2.get(`spaces/u_${otherUid}/lessonDays/${DAY}`);
    const newImg = oItem?.attachments?.[0];
    const newPdf = oDay?.periods?.['3']?.attachments?.[0];
    r.check(/^NEWF\d$/.test(newImg?.driveId ?? '') && newImg?.url === `https://drive.google.com/thumbnail?id=${newImg?.driveId}&sz=w1000` && newImg?.name === '점검그림.png', `메모 첨부 = 새 파일 (${newImg?.driveId})`);
    r.check(/^NEWF\d$/.test(newPdf?.driveId ?? '') && newPdf?.url === `https://drive.google.com/uc?export=download&id=${newPdf?.driveId}` && oDay?.periods?.['3']?.subject === '과학', `수업 칸 첨부 = 새 파일 (${newPdf?.driveId})`);
    r.check(((await o.page.locator(sel('restore-result')).textContent()) ?? '').includes('첨부 2개를 지금 계정 드라이브에 올렸습니다'), '결과 줄에 올린 수');
    // 같은 파일로 다시 = 이미 새 id라 올리지 않는다
    const upBefore = fd.uploads.length;
    o.dialogs.seen.length = 0;
    await o.page.locator(sel('restore-run')).click();
    const oBusy = o.page.locator(sel('backup-busy'));
    await waitFor(oBusy, 5000);
    r.check((await waitFor(async () => (await oBusy.count()) === 0, 60000)) && o.dialogs.seen.length > 0, '같은 파일로 다시 되살리기');
    r.check(!((await o.page.locator(sel('restore-result')).textContent()) ?? '').includes('올렸습니다'), '다시 = 결과 줄에 올린 것 없음');
    r.check(fd.uploads.length === upBefore, `다시 = 올림 0 (${fd.uploads.length - upBefore})`);
    r.check(o.errors.length === 0, `화면 오류 없음 ${o.errors.join(' | ')}`);
    await o.ctx.close();

    // 같은 계정(원본이 보임): 지운 메모를 되살려도 올리지 않고 원래 첨부 그대로
    fd.visible.add('DRV_IMG').add('DRV_PDF');
    await setDoc(attRef, { deletedAt: serverTimestamp(), deletedBy: uid, updatedAt: serverTimestamp() }, { merge: true });
    const sBefore = fd.uploads.length;
    const sp = await newPage(browser);
    await mockFiles(sp.ctx);
    await open(sp.page, `#/day/${DAY}`);
    await sp.page.evaluate(() => window.sp5.openWindow('backup', { tab: 'backup' }));
    await sp.page.locator(sel('restore-file')).setInputFiles({ name: 'backup.zip', mimeType: 'application/zip', buffer: zipBuf });
    await waitFor(sp.page.locator(sel('restore-preview')), 8000);
    await sp.page.locator(sel('restore-run')).click();
    r.check(await waitFor(sp.page.locator(sel('restore-result')), 60000), '같은 계정 되살리기');
    const back = await serverUntil(async () => (await getDoc(attRef)).data(), (d) => d && !d.deletedAt);
    r.check(fd.uploads.length === sBefore && back?.attachments?.[0]?.driveId === 'DRV_IMG', `같은 계정 = 올림 0 · 원래 첨부 그대로 (${fd.uploads.length - sBefore})`);
    r.check(sp.errors.length === 0, `화면 오류 없음 ${sp.errors.join(' | ')}`);
    await sp.ctx.close();
  }

  r.section('📷 학생 사진 함께 - 압축 파일 (P67-2)');
  {
    const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'Location' };
    const FOLDER = 'application/vnd.google-apps.folder';
    const CID = '2031-6-9';
    const clsRef = doc(em.db, 'spaces', sid, 'classes', CID);
    undo.add(() => deleteDoc(clsRef));
    const st = (id, num, name) => ({ sid: id, num, name, status: 'active' });
    await setDoc(clsRef, { year: 2031, grade: 6, num: 9, students: [st('bkA', 1, '가나다'), st('bkB', 2, '라마바'), st('bkC', 3, '사아자')], deletedAt: null, v: 1, updatedAt: serverTimestamp() });
    /** 흉내 드라이브 - 폴더·파일 나무(id → 이름·부모) · 올린 사진 */
    const tree = (nodes = {}) => ({ nodes: new Map(Object.entries(nodes)), uploads: [], seq: 0 });
    const mockPhotos = async (ctx, t) => {
      await ctx.addInitScript(() => sessionStorage.setItem('sp5-google-token', 'tok'));
      await ctx.route(/oauth2\.googleapis\.com\/tokeninfo/, (route) => route.fulfill({ status: 200, headers: CORS, json: { expires_in: 3000 } }));
      await ctx.route(/www\.googleapis\.com\/(upload\/)?drive\/v3\/files/, async (route) => {
        const req = route.request();
        if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
        const url = new URL(req.url());
        if (url.pathname.endsWith('/permissions')) return route.fulfill({ status: 200, headers: CORS, json: {} });
        if (url.searchParams.get('uploadType') === 'resumable') return route.fulfill({ status: 200, headers: { ...CORS, Location: 'https://upload.mock.test/p/0' }, body: '' }); // 드라이브 자동 백업
        if (url.searchParams.get('uploadType') === 'multipart') {
          const raw = req.postDataBuffer()?.toString('utf8') ?? '';
          const meta = JSON.parse(raw.match(/\{"name":.*?"parents":\[[^\]]*\]\}/)?.[0] ?? '{}');
          const id = `NEWP${++t.seq}`;
          t.nodes.set(id, { name: meta.name, parent: meta.parents?.[0], folder: false, body: raw });
          t.uploads.push({ name: meta.name, parent: meta.parents?.[0], raw });
          return route.fulfill({ status: 200, headers: CORS, json: { id, name: meta.name, modifiedTime: '2031-03-02T00:00:00Z' } });
        }
        const id = decodeURIComponent(url.pathname.match(/\/files\/([^/]+)$/)?.[1] ?? '');
        if (id && url.searchParams.get('alt') === 'media') {
          const f = t.nodes.get(id);
          return f && !f.folder ? route.fulfill({ status: 200, headers: CORS, contentType: 'image/webp', body: f.body }) : route.fulfill({ status: 404, headers: CORS, json: {} });
        }
        if (id) return route.fulfill({ status: 200, headers: CORS, json: { id } });
        if (req.method() === 'POST') {
          const meta = JSON.parse(req.postData() || '{}');
          const nid = `DIR${++t.seq}`;
          t.nodes.set(nid, { name: meta.name, parent: meta.parents?.[0] ?? 'root', folder: true });
          return route.fulfill({ status: 200, headers: CORS, json: { id: nid } });
        }
        const q = url.searchParams.get('q') || '';
        if (q.includes("name='School_Planner'")) return route.fulfill({ status: 200, headers: CORS, json: { files: [{ id: 'FOLDER_SP' }] } });
        const parent = q.match(/^'([^']+)' in parents/)?.[1];
        const names = [...q.matchAll(/name='((?:[^'\\]|\\.)*)'/g)].map((x) => x[1].replace(/\\(.)/g, '$1'));
        const folderOnly = q.includes(`mimeType='${FOLDER}'`);
        const files = [...t.nodes]
          .filter(([, v]) => v.parent === parent && (!folderOnly || v.folder) && (names.length === 0 || names.includes(v.name)))
          .map(([fid, v]) => ({ id: fid, name: v.name, mimeType: v.folder ? FOLDER : 'image/webp', modifiedTime: '2031-03-02T00:00:00Z' }));
        return route.fulfill({ status: 200, headers: CORS, json: { files } });
      });
      await ctx.route(/upload\.mock\.test\/p\//, (route) =>
        route.request().method() === 'OPTIONS' ? route.fulfill({ status: 204, headers: CORS }) : route.fulfill({ status: 200, headers: CORS, json: { id: 'AUTO', name: 'auto' } }),
      );
    };

    // 옛 계정 드라이브: School_Planner / Students_Poto / 2031-6-9 에 사진 셋(둘은 명렬표 학생, 하나는 짝 없음)
    const oldTree = tree({
      SP: { name: 'Students_Poto', parent: 'FOLDER_SP', folder: true },
      C1: { name: CID, parent: 'SP', folder: true },
      PA: { name: `${CID}-01-가나다.webp`, parent: 'C1', folder: false, body: 'FACE_A' },
      PB: { name: `${CID}-02-라마바.webp`, parent: 'C1', folder: false, body: 'FACE_B' },
      PX: { name: `${CID}-07-없는학생.webp`, parent: 'C1', folder: false, body: 'FACE_X' },
    });
    const a = await newPage(browser);
    await mockPhotos(a.ctx, oldTree);
    await open(a.page, `#/day/${DAY}`);
    await a.page.evaluate(() => window.sp5.openWindow('backup', { tab: 'backup' }));
    const photos = a.page.locator(sel('backup-files-photos'));
    r.check(await waitFor(photos, 8000), "'파일도 함께 - 📷 학생 사진' 칸 (개인 공간 · 학급을 담을 때)");
    r.check(!(await photos.isChecked()) && (await a.page.locator('[data-backup-zip]').count()) === 0, '처음은 꺼짐 = JSON 백업 받기');
    await a.page.locator(sel('backup-include', 'classes')).uncheck();
    r.check(!(await photos.isVisible()), '학급을 끄면 칸이 숨는다');
    await a.page.locator(sel('backup-include', 'classes')).check();
    await photos.check();
    r.check((await a.page.locator('[data-backup-zip]').count()) === 1 && (await a.page.locator(sel('backup-photos-note')).isVisible()), "켜면 단추 = '압축 파일로 받기' · 얼굴 안내 한 줄");
    const [zdl] = await Promise.all([a.page.waitForEvent('download', { timeout: 60000 }), a.page.locator(sel('backup-json')).click()]);
    const zipBuf = readFileSync(await zdl.path());
    const unz = unzipSync(new Uint8Array(zipBuf));
    const bj = unz['backup.json'] ? JSON.parse(strFromU8(unz['backup.json'])) : null;
    const list = bj?.photos?.[CID] ?? [];
    r.check(zipBuf.subarray(0, 4).toString('latin1') === 'PK\x03\x04' && !!bj?.colls?.classes?.[CID], '받은 파일 = 압축 파일 · 안에 학급');
    r.check(list.map((e) => `${e.sid}:${e.path}`).join() === `bkA:photos/${CID}/${CID}-01-가나다.webp,bkB:photos/${CID}/${CID}-02-라마바.webp`, `사진 목록 = 명렬표 학생 둘 (짝 없는 사진 뺌) (${list.map((e) => e.sid).join(',')})`);
    r.check(strFromU8(unz[`photos/${CID}/${CID}-01-가나다.webp`] ?? new Uint8Array()) === 'FACE_A' && strFromU8(unz[`photos/${CID}/${CID}-02-라마바.webp`] ?? new Uint8Array()) === 'FACE_B', '풀면 사진 원본 그대로 (학급 폴더·드라이브 이름)');
    r.check(!Object.keys(unz).some((k) => k.includes('없는학생')) && !bj?.files, '짝 없는 사진·첨부 목록은 없다 (첨부 칸 끔)');
    r.check(a.errors.length === 0, `화면 오류 없음 ${a.errors.join(' | ')}`);
    await a.ctx.close();

    // 다른 계정(사진 폴더가 없다)에 되살리기 = 학급 폴더를 만들고 둘 올림 · 다시 = 0
    const who = `new-bkp-${Date.now().toString(36)}`;
    const made = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `${who}@example.com`, password: 'test1234', returnSecureToken: true }),
    });
    const otherUid = (await made.json()).localId;
    await approveNewAccount(otherUid, `${who}@example.com`);
    const newTree = tree();
    const o = await newPage(browser);
    await mockPhotos(o.ctx, newTree);
    await open(o.page, `#/day/${DAY}`, { as: who });
    await o.page.evaluate(() => window.sp5.openWindow('backup', { tab: 'backup' }));
    await o.page.locator(sel('restore-file')).setInputFiles({ name: 'backup.zip', mimeType: 'application/zip', buffer: zipBuf });
    const preview = o.page.locator(sel('restore-preview'));
    r.check(await waitFor(async () => /학생 사진 2장/.test((await preview.textContent()) ?? ''), 8000), '압축 파일을 고르면 미리보기에 사진 수');
    o.dialogs.answer = true;
    await o.page.locator(sel('restore-run')).click();
    r.check(await waitFor(o.page.locator(sel('restore-result')), 60000), '되살린다');
    const asked = o.dialogs.seen.join(' | ');
    r.check(asked.includes('학생 사진 2장도 지금 계정 구글 드라이브에 올립니다'), '다른 계정 물음에 사진도 올린다는 한 줄', asked);
    const upNames = newTree.uploads.map((u) => u.name).join();
    r.check(upNames === `${CID}-01-가나다.webp,${CID}-02-라마바.webp`, `명렬표 이름대로 둘 올림 (${upNames})`);
    r.check(newTree.uploads[0]?.raw.includes('FACE_A') && newTree.uploads[1]?.raw.includes('FACE_B'), '올린 것 = 압축 파일의 사진');
    const folderOf = (id) => newTree.nodes.get(id);
    const cf = folderOf(newTree.uploads[0]?.parent);
    r.check(cf?.name === CID && folderOf(cf.parent)?.name === 'Students_Poto' && folderOf(cf.parent)?.parent === 'FOLDER_SP', '지금 계정 School_Planner / Students_Poto / 학급 폴더를 만들어 그 안에');
    const resultText = (await o.page.locator(sel('restore-result')).textContent()) ?? '';
    r.check(resultText.includes('학생 사진 2장을 지금 계정 드라이브에 올렸습니다'), '결과 줄에 올린 사진 수', resultText);
    r.check(!!(await emulatorAdmin().get(`spaces/u_${otherUid}/classes/${CID}`))?.students, '명렬표(학급)도 들어간다');
    // 같은 파일로 다시 = 이미 사진이 있는 학생은 덮지 않는다
    const upBefore = newTree.uploads.length;
    o.dialogs.seen.length = 0;
    await o.page.locator(sel('restore-run')).click();
    const oBusy = o.page.locator(sel('backup-busy'));
    await waitFor(oBusy, 5000);
    r.check(await waitFor(async () => (await oBusy.count()) === 0, 60000), '같은 파일로 다시 되살리기');
    r.check(newTree.uploads.length === upBefore && ((await o.page.locator(sel('restore-result')).textContent()) ?? '').includes('이미 사진이 있는 학생 2명은 그대로'), `다시 = 올림 0 · 있는 사진은 그대로 (${newTree.uploads.length - upBefore})`);
    r.check(o.errors.length === 0, `화면 오류 없음 ${o.errors.join(' | ')}`);
    await o.ctx.close();
  }

  // ── 드라이브 흉내 ──
  r.section('☁️ 드라이브 자동 백업');
  const logRef = doc(em.db, 'spaces', sid, 'settings', 'backupLog');
  const commonRef = doc(em.db, 'spaces', sid, 'settings', 'common');
  const seededLog = (await getDoc(logRef)).data();
  undo.add(async () => {
    await setDoc(logRef, seededLog ?? { lastAt: Date.now() + 365 * DAYMS, updatedAt: serverTimestamp(), v: 1 });
    await setDoc(commonRef, { autoBackup: deleteField(), updatedAt: serverTimestamp() }, { merge: true });
  });
  const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'Location' };
  const drive = { tokenOk: true, files: new Map(), uploads: [], permissions: 0, seq: 0 };
  const old = (i) => new Date(Date.now() - (20 - i) * DAYMS).toISOString();
  drive.files.set('FOLDER_BK', { name: '백업', folder: true, parents: ['FOLDER_SP'] });
  for (let i = 0; i < 8; i++) drive.files.set(`OLD${i}`, { name: `SP5_자동백업_2027-01-0${i + 1}.json`, parents: ['FOLDER_BK'], createdTime: old(i) });
  drive.files.set('V4FILE', { name: 'SP4_자동백업_2027-01-09.json', parents: ['FOLDER_BK'], createdTime: old(9) });
  const sp5Live = () => [...drive.files.entries()].filter(([, f]) => !f.trashed && f.name.startsWith('SP5_자동백업_'));
  async function mockDrive(ctx) {
    await ctx.route(/oauth2\.googleapis\.com\/tokeninfo/, (route) => route.fulfill({ status: drive.tokenOk ? 200 : 400, headers: CORS, json: drive.tokenOk ? { expires_in: 3000 } : { error: 'invalid_token' } }));
    await ctx.route(/www\.googleapis\.com\/(upload\/)?drive\/v3\/files/, async (route) => {
      const req = route.request();
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      const url = new URL(req.url());
      if (url.pathname.endsWith('/permissions')) {
        drive.permissions += 1;
        return route.fulfill({ status: 200, headers: CORS, json: {} });
      }
      if (url.searchParams.get('uploadType') === 'resumable') {
        drive.uploads.push(JSON.parse(req.postData() || '{}'));
        return route.fulfill({ status: 200, headers: { ...CORS, Location: `https://upload.mock.test/b/${drive.uploads.length}` }, body: '' });
      }
      const m = url.pathname.match(/\/files\/([^/]+)$/);
      if (m && req.method() === 'PATCH') {
        const f = drive.files.get(m[1]);
        if (f) f.trashed = JSON.parse(req.postData() || '{}').trashed === true;
        return route.fulfill({ status: 200, headers: CORS, json: { id: m[1] } });
      }
      if (req.method() === 'POST') {
        const meta = JSON.parse(req.postData() || '{}');
        const id = `F${++drive.seq}`;
        drive.files.set(id, { name: meta.name, folder: true, parents: meta.parents });
        return route.fulfill({ status: 200, headers: CORS, json: { id, webViewLink: `https://drive.google.com/drive/folders/${id}` } });
      }
      const q = url.searchParams.get('q') || '';
      if (q.includes("name='School_Planner'")) return route.fulfill({ status: 200, headers: CORS, json: { files: [{ id: 'FOLDER_SP' }] } });
      const inFolder = q.match(/'([^']+)' in parents/)?.[1];
      const named = q.match(/ name='([^']+)'/)?.[1];
      const contains = q.match(/name contains '([^']+)'/)?.[1];
      const files = [...drive.files.entries()]
        .filter(([, f]) => !f.trashed && (!inFolder || f.parents?.includes(inFolder)) && (!named || f.name === named) && (!contains || f.name.includes(contains)))
        .sort((a, b) => String(b[1].createdTime).localeCompare(String(a[1].createdTime)))
        .map(([id, f]) => ({ id, name: f.name, createdTime: f.createdTime, webViewLink: `https://drive.google.com/drive/folders/${id}` }));
      return route.fulfill({ status: 200, headers: CORS, json: { files } });
    });
    await ctx.route(/upload\.mock\.test\/b\/(\d+)/, (route) => {
      const req = route.request();
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      const n = Number(req.url().split('/').pop());
      const meta = drive.uploads[n - 1];
      const id = `UP${n}`;
      drive.files.set(id, { name: meta.name, parents: meta.parents, createdTime: new Date(Date.now() + n).toISOString(), body: req.postData() });
      return route.fulfill({ status: 200, headers: CORS, json: { id, name: meta.name } });
    });
  }

  // 할 때가 된 계정(마지막 백업 8일 전) + 토큰이 있는 탭 → 열자마자 조용히
  await setDoc(logRef, { lastAt: Date.now() - 8 * DAYMS, updatedAt: serverTimestamp(), v: 1 });
  const startedAt = Date.now();
  const b = await newPage(browser);
  await mockDrive(b.ctx);
  await b.ctx.addInitScript(() => sessionStorage.setItem('sp5-google-token', 'tok'));
  await open(b.page, `#/day/${DAY}`);
  const log1 = await serverUntil(async () => (await getDoc(logRef)).data(), (d) => (d?.lastAt ?? 0) >= startedAt, 30000);
  const today = ymd(new Date());
  r.check(log1?.lastName === `SP5_자동백업_${today}.json`, `열자마자 자동 백업 → 마지막 백업 기록 (${log1?.lastName})`);
  const up1 = drive.files.get('UP1');
  const body1 = up1?.body ? JSON.parse(up1.body) : null;
  r.check(drive.uploads[0]?.parents?.[0] === 'FOLDER_BK' && drive.uploads[0]?.mimeType === 'application/json', 'School_Planner/백업 폴더에 JSON으로');
  r.check(body1?.version === 'SP5-BACKUP' && body1?.auto === true && !!body1?.colls?.items?.inspBkMemo, '파일 = V5 백업(자동 표시·개인 공간 전체)');
  r.check(drive.permissions === 0, '공개하지 않는다 (공유 설정을 부르지 않음)');
  r.check(sp5Live().length === 8 && drive.files.get('OLD0').trashed && !drive.files.get('OLD1').trashed, '최근 8개만 남기고 가장 오래된 것은 드라이브 휴지통으로');
  r.check(!drive.files.get('V4FILE').trashed, 'V4 자동 백업 파일은 건드리지 않는다');
  r.check(await waitFor(b.page.locator('[data-toast]', { hasText: '드라이브에 자동 백업했습니다' }), 8000), '자동 백업 안내');

  // 백업 탭의 칸
  await b.page.evaluate(() => window.sp5.openWindow('backup', { tab: 'backup' }));
  const last = b.page.locator(sel('auto-backup-last'));
  r.check(await waitFor(async () => ((await last.textContent()) ?? '').includes(`SP5_자동백업_${today}.json`), 8000), "백업 탭 '마지막 백업' 줄");
  await b.page.locator('[data-choice="auto-backup-interval:14"]').click();
  const c14 = await serverUntil(async () => (await getDoc(commonRef)).data(), (d) => d?.autoBackup?.intervalDays === 14);
  r.check(c14?.autoBackup?.intervalDays === 14 && c14?.autoBackup?.enabled === true, '주기 14일 = 계정 설정 common.autoBackup');
  await b.page.locator('[data-choice="auto-backup-interval:7"]').click();
  const c7 = await serverUntil(async () => (await getDoc(commonRef)).data(), (d) => d && !('autoBackup' in d));
  r.check(c7 && !('autoBackup' in c7), '기본값(7일)으로 되돌리면 칸이 빠진다');

  // 지금 백업 - 같은 날 둘째 파일은 시각을 붙인다
  await b.page.locator(sel('auto-backup-now')).click();
  const log2 = await serverUntil(async () => (await getDoc(logRef)).data(), (d) => d?.lastName && d.lastName !== log1?.lastName, 30000);
  r.check(/^SP5_자동백업_\d{4}-\d{2}-\d{2}_\d{4}\.json$/.test(log2?.lastName ?? ''), `지금 백업 - 같은 날 둘째는 시각을 붙인다 (${log2?.lastName})`);
  r.check(sp5Live().length === 8 && drive.files.get('OLD1').trashed, '지금 백업도 8개만 남긴다');
  r.check(b.errors.length === 0, `화면 오류 없음 ${b.errors.join(' | ')}`);
  await b.ctx.close();

  // 토큰이 없고 3일 넘게 밀림 → 띠 · 나중에 = 이 기기에서 하루
  await setDoc(logRef, { lastAt: Date.now() - 20 * DAYMS, updatedAt: serverTimestamp(), v: 1 });
  const uploadsBefore = drive.uploads.length;
  const c = await newPage(browser);
  await mockDrive(c.ctx);
  drive.tokenOk = false;
  await open(c.page, `#/day/${DAY}`);
  const banner = c.page.locator(sel('auto-backup-banner'));
  r.check(await waitFor(banner, 15000), '토큰 없이 밀리면 띠 (자동 백업은 하지 않는다)');
  r.check(((await banner.textContent()) ?? '').includes('13일 밀렸습니다'), '며칠 밀렸나 (20일 전 - 7일 주기 = 13일)');
  r.check(drive.uploads.length === uploadsBefore, '권한 창을 띄우지 않고 올리지도 않는다');
  await c.page.locator(sel('auto-backup-banner-later')).click();
  r.check(await waitFor(async () => (await banner.count()) === 0, 5000), "'나중에' → 띠가 숨는다");
  await c.page.reload();
  await c.page.locator(sel('event-card', 'inspBkEdit')).waitFor({ timeout: 15000 });
  await c.page.waitForTimeout(1500);
  r.check((await banner.count()) === 0, '다시 열어도 하루 동안 숨는다 (이 기기)');
  r.check(c.errors.length === 0, `화면 오류 없음 ${c.errors.join(' | ')}`);
  await c.ctx.close();

  // 새 계정(자료 없음 · 백업한 적 없음 · 토큰 없음) → 띠가 없다, 일정을 하나 적으면 띠 (P22-7)
  const who = `new-bk-${Date.now().toString(36)}`;
  const made = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `${who}@example.com`, password: 'test1234', returnSecureToken: true }),
  });
  const newUid = (await made.json()).localId;
  // 새 계정은 SP5 승인이 있어야 개인 공간을 만든다(P65)
  await approveNewAccount(newUid, `${who}@example.com`);
  const n = await newPage(browser);
  await mockDrive(n.ctx);
  await open(n.page, `#/day/${DAY}`, { as: who });
  const nBanner = n.page.locator(sel('auto-backup-banner'));
  await n.page.waitForTimeout(4000);
  r.check(!!newUid && (await nBanner.count()) === 0, '자료가 없는 새 계정 = 백업한 적이 없어도 띠가 없다');
  await n.page.evaluate(([s, d]) => window.sp5.openWindow('event', { sid: s, date: d }), [`u_${newUid}`, DAY]);
  const evText = n.page.locator(sel('event-text-input'));
  if (await waitFor(evText, 5000)) {
    await evText.fill('백업 띠 점검 일정');
    await n.page.keyboard.press('Control+s');
    // P89-5: 새 계정은 '👣 시작 준비' 카드가 서 있어 그동안 띠가 쉰다 → 카드를 닫고 다음에 열 때부터
    await n.page.waitForTimeout(3000);
    r.check((await n.page.locator(sel('start-card')).count()) === 1 && (await nBanner.count()) === 0, "일정을 적어도 '👣 시작 준비' 카드가 선 동안은 띠가 쉰다 (P89-5)");
    await n.page.keyboard.press('Escape');
    await n.page.locator(sel('first-steps-close')).click();
    await n.page.waitForTimeout(1500);
    r.check((await nBanner.count()) === 0, '카드를 닫은 그때도 쉰다 (이번에 연 동안)');
    await n.page.reload();
    r.check(await waitFor(nBanner, 15000), '카드를 닫고 다음에 열면 띠가 뜬다');
  } else {
    r.bad('새 일정 칸을 찾지 못했다');
  }
  r.check(n.errors.length === 0, `화면 오류 없음 ${n.errors.join(' | ')}`);
  await n.ctx.close();
} catch (e) {
  r.bad(`점검이 멈췄다: ${e?.stack ?? e}`);
} finally {
  await undo.run();
  await browser.close();
  r.done();
  process.exit();
}
