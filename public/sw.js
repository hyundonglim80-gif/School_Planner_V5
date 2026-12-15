// sw.js - School Planner V5 서비스 워커 (P1-4 앱으로 설치 + P8-2 서버 푸시 알림 + P8-3 공유받기·오프라인 앱 + P19-3 대화 푸시 + P23-3 Claude 답 푸시 · P15-2 쪽지 푸시는 P41-3에 걷었다).
//
// 오프라인 앱(P8-3 - V4 sw.js와 같은 갈래):
//   - 화면 문서(navigate)는 **네트워크 먼저**(cache: 'reload' - 오래된 index.html이 새 판을 가리지 않게), 안 되면 담아 둔 '/'.
//   - 해시가 붙은 앱 파일(/assets/*)은 **담아 둔 것 먼저**(이름이 바뀌니 낡지 않는다). 앱이 다 뜬 뒤 'sp5-precache'를 보내면
//     빌드가 남긴 asset-manifest.json대로 이 판의 파일을 모두 미리 담고 옛 판 파일은 지운다(개발 서버에는 그 파일이 없어 아무것도 안 한다).
//   - 자료는 앱의 기기 사본(IndexedDB)이 맡는다 - 여기서는 Firebase·구글 API를 건드리지 않는다(다른 출처는 가로채지 않는다).
// 공유받기(P8-3 - V4 그대로): manifest의 share_target으로 '/share-target'에 POST → 글·파일을 캐시에 두고 '/?share=<id>'로 연다
//   → 앱이 로그인한 뒤 꺼내 새 메모 칸에 채운다(src/features/share/receive.ts - 캐시 이름·열쇠 모양이 같아야 한다).
// ⚠️ 이 파일·manifest.json을 바꾸면 설치한 앱은 늦게 받는다 - 사용자에게 '지우고 크롬에서 다시 설치'를 함께 알린다(V4).
// 앱 자리(P66-4): SP5는 사이트 맨 위('/'), SPL5(라이트) 옛 판은 깃허브 페이지 하위 경로('/School_Planner_V5/') - 맨 위 '/'를 적지 않고 BASE를 붙인다.
//   그 출처에는 옛 V3·V4 사이트도 있다 - BASE 밖의 요청은 가로채지 않는다.
// SP5 사이트 안 SPL5(P84 - '/lite/'): 설치 앱이 하나라 이 서비스 워커(맨 위 '/sw.js') 하나가 두 앱을 담는다 - SPL5만 쓰는 기기도 맨 위 주소(설치 앱 시작)가 끊긴 채 열려야 해서.
//   앱 파일·문서는 그 앱 자리(appBaseOf) 것으로 담고 지운다 · 'sp5-precache'에 앱 자리(base)가 온다 · 푸시는 SP5 창에만.
//   맨 위 문서를 열 때 이 기기 기억이 SPL5면(앱이 적어 둔 ROUTE 캐시) '/lite/'로 곧바로 넘긴다 - SP5 앱 파일을 받지 않게(index.html 머리 스크립트와 같은 뜻).

const APP_CACHE = 'sp5-app-v1';
/** 이 파일이 놓인 경로 = 앱 자리 ('/' 또는 '/School_Planner_V5/') */
const BASE = new URL('./', self.location.href).pathname;
/** 같은 자리 안의 다른 앱 (SP5 사이트 안 SPL5 - src/app/appRoute LITE_PATH) */
const SUB_APPS = [`${BASE}lite/`];
/** 이 경로가 든 앱의 자리 */
const appBaseOf = (pathname) => SUB_APPS.find((b) => pathname === b.slice(0, -1) || pathname.startsWith(b)) || BASE;
/** SP5 창인가 (SPL5 창 말고 - 푸시·알림은 SP5 것) */
const inSp5 = (url) => appBaseOf(new URL(url).pathname) === BASE;
// 맨 위 주소에서 여는 앱 기억 (src/app/appRoute rememberApp과 같은 캐시·열쇠 - 'sp5' | 'lite')
const ROUTE_CACHE = 'sp5-route';
const ROUTE_KEY = `${self.location.origin}/__sp5-app`;
const SHARE_CACHE = 'sp5share-inbox';
const shareKey = (id, part) => `${self.location.origin}/__sp5share/${id}/${part}`;

// 새 판이 오면 기다리지 않고 바로 바꾼다 (열린 창이 옛 판에 묶여 있지 않게)
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // 네비게이션 프리로드는 끈다 - 문서는 cache: 'reload'로 직접 받는다(V4 - 프리로드 응답은 그 우회를 거치지 않는다)
      if (self.registration.navigationPreload) await self.registration.navigationPreload.disable().catch(() => {});
      for (const name of await caches.keys()) if (name.startsWith('sp5-app-') && name !== APP_CACHE) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

/** 이 판의 앱 파일을 모두 담고 옛 판 파일은 지운다 (그 앱 자리의 asset-manifest.json대로 - 맨 위 SP5 · '/lite/' SPL5) */
async function precache(appBase) {
  const base = appBase === BASE || SUB_APPS.includes(appBase) ? appBase : BASE;
  let manifest;
  try {
    const res = await fetch(`${base}asset-manifest.json`, { cache: 'no-store' });
    if (!res.ok) return;
    manifest = await res.json();
  } catch {
    return;
  }
  const want = new Set();
  for (const entry of Object.values(manifest)) {
    if (entry && entry.file) want.add(`${base}${entry.file}`);
    for (const f of (entry && entry.css) || []) want.add(`${base}${f}`);
    for (const f of (entry && entry.assets) || []) want.add(`${base}${f}`);
  }
  const cache = await caches.open(APP_CACHE);
  // 지우기는 그 앱 자리의 파일만 (맨 위 '/assets/'와 '/lite/assets/'는 겹치지 않는다)
  for (const req of await cache.keys()) {
    const path = new URL(req.url).pathname;
    if (path.startsWith(`${base}assets/`) && !want.has(path)) await cache.delete(req);
  }
  const todo = [];
  // 글꼴 조각(.woff2 - Pretendard 92조각 2.8MB, P53-1)은 미리 받지 않는다: 브라우저가 쓴 글자의 조각만 받고, 아래 fetch가 그것을 담는다.
  // want에는 남겨 둔다 - 위에서 지우지 않게(담아 둔 조각은 판이 바뀌어도 이름이 같으면 그대로 쓴다)
  for (const path of want) if (path.startsWith(`${base}assets/`) && !path.endsWith('.woff2') && !(await cache.match(path, { ignoreVary: true }))) todo.push(path);
  // 여섯씩 함께 받는다 - 하나씩이면 휴대폰에서 오래 걸려, 그 사이 끊기면 아직 못 담은 창이 열리지 않는다(10-29)
  const next = async () => {
    for (let path = todo.shift(); path; path = todo.shift()) {
      try {
        const res = await fetch(path);
        if (res.ok) await cache.put(path, res);
      } catch {
        // 다음에 다시 (오프라인이 되면 그때까지 담은 것으로 - 이어지면 앱이 다시 부른다)
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, next));
  // 첫 화면도 - 처음 연 문서는 서비스 워커가 서기 전에 받아 담기지 않았다.
  // SPL5도 맨 위 문서를 담는다(설치 앱은 맨 위에서 시작해 머리 스크립트가 '/lite/'로 넘긴다 - 끊긴 채 열기)
  for (const doc of base === BASE ? [BASE] : [base, BASE]) {
    try {
      const res = await fetch(doc, { cache: 'reload' });
      if (res.ok) await cache.put(doc, res);
    } catch {
      // 다음 열기에서
    }
  }
}

/** 맨 위 문서를 열 때 이 기기 기억이 SPL5면 '/lite/'로 (SP5 사이트에서만 · '?sp5'는 그대로 · 주소 뒤 #은 브라우저가 이어 붙인다) */
async function liteRedirect(url) {
  if (BASE !== '/' || (url.pathname !== '/' && url.pathname !== '/index.html') || /[?&]sp5(=|&|$)/.test(url.search)) return null;
  try {
    const hit = await (await caches.open(ROUTE_CACHE)).match(ROUTE_KEY);
    if (hit && (await hit.text()) === 'lite') return Response.redirect(`${SUB_APPS[0]}${url.search}`, 302);
  } catch {
    // 기억을 못 읽으면 머리 스크립트가 고른다
  }
  return null;
}

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'sp5-precache') event.waitUntil(precache(typeof event.data.base === 'string' ? event.data.base : BASE));
});

async function receiveShare(request) {
  const scope = self.registration.scope;
  try {
    const form = await request.formData();
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const cache = await caches.open(SHARE_CACHE);
    const str = (v) => (typeof v === 'string' ? v : '');
    const files = [];
    const list = form.getAll('files');
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      if (!f || typeof f === 'string' || !f.size) continue;
      const key = shareKey(id, `file${i}`);
      await cache.put(key, new Response(f, { headers: { 'Content-Type': f.type || 'application/octet-stream' } }));
      files.push({ key, name: f.name || `공유 파일 ${i + 1}`, type: f.type || '' });
    }
    const meta = { title: str(form.get('title')), text: str(form.get('text')), url: str(form.get('url')), files, at: Date.now() };
    await cache.put(shareKey(id, 'meta'), new Response(JSON.stringify(meta), { headers: { 'Content-Type': 'application/json' } }));
    return Response.redirect(`${scope}?share=${id}`, 303);
  } catch (err) {
    console.log('[SP5] 공유받기 실패:', err);
    return Response.redirect(`${scope}?share=error`, 303);
  }
}

const OFFLINE_PAGE = () =>
  new Response('<!doctype html><meta charset="utf-8"><title>SP5</title><p style="font-family:sans-serif;padding:2rem">오프라인 상태입니다. 인터넷에 이어진 뒤 다시 열어 주세요.</p>', {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method === 'POST' && url.origin === self.location.origin && url.pathname === `${BASE}share-target`) {
    event.respondWith(receiveShare(req));
    return;
  }
  // 다른 출처(Firebase·구글 API·글꼴)와 Firebase Hosting 예약 경로, 앱 자리 밖(같은 출처의 다른 사이트)은 그대로 보낸다
  if (
    req.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/__/') ||
    !url.pathname.startsWith(BASE) ||
    url.pathname.endsWith('/asset-manifest.json')
  )
    return;
  /** 이 요청이 든 앱의 자리 ('/' SP5 · '/lite/' SPL5) */
  const appBase = appBaseOf(url.pathname);
  /** 앱 자리 아래 경로 ('assets/…') */
  const path = url.pathname.slice(appBase.length);

  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const away = await liteRedirect(url);
        if (away) return away;
        try {
          const res = await fetch(req, { cache: 'reload' });
          if (res.ok && res.type === 'basic' && !res.redirected) {
            const copy = res.clone();
            event.waitUntil(caches.open(APP_CACHE).then((c) => c.put(appBase, copy)));
          }
          return res;
        } catch {
          return (await caches.match(appBase, { ignoreVary: true })) || OFFLINE_PAGE();
        }
      })(),
    );
    return;
  }

  if (path.startsWith('assets/')) {
    event.respondWith(
      (async () => {
        // 모듈 스크립트는 Origin을 달고 오고, 미리 담은 것은 달지 않았다 - 'Vary: Origin'이면 짝이 안 맞아 오프라인에서 못 찾는다
        const hit = await caches.match(req, { ignoreVary: true });
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          event.waitUntil(caches.open(APP_CACHE).then((c) => c.put(req, copy)));
        }
        return res;
      })(),
    );
    return;
  }

  // 아이콘·매니페스트 - 네트워크 먼저, 안 되면 담아 둔 것
  if (/^(manifest(-lite)?\.json|favicon(-lite)?\.svg|icon-[\w-]+\.png)$/.test(path)) {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          if (res.ok) {
            const copy = res.clone();
            event.waitUntil(caches.open(APP_CACHE).then((c) => c.put(req, copy)));
          }
          return res;
        } catch {
          return (await caches.match(req, { ignoreVary: true })) || new Response('', { status: 503 });
        }
      })(),
    );
  }
});

// 일정 알림 서버 푸시 (P8-2 - functions/index.js의 v5SendDueAlarms가 FCM으로 보낸다, V4 sw.js 그대로).
// FCM 웹 푸시는 { data: {...}, from, ... } 모양으로 온다 - data.type이 'event-alarm'·'chat'·'claude'·'sp5-request'·'sp5-revoked'인 것만 다룬다
// (쪽지 'mail'은 P41-3 11-17에 걷었다 - 함수 v5MailPush도 지웠다).
// 앱 화면을 보고 있는 창이 있으면 그 창에 넘겨 알림 창·소리로 울리고(src/features/events/EventAlarms - 같은 일정은 한 번만),
// 없으면(앱을 닫았거나 다른 앱을 보는 중) 휴대폰·PC 알림을 띄운다. 알림 tag는 앱이 띄우는 알림과 같다(겹치면 하나로).
self.addEventListener('push', (event) => {
  let msg = {};
  try {
    msg = event.data ? event.data.json() : {};
  } catch {
    msg = {};
  }
  const d = (msg && msg.data) || msg || {};
  if (d.type === 'chat') {
    event.waitUntil(showChatNotice(d));
    return;
  }
  if (d.type === 'claude') {
    event.waitUntil(showClaudeNotice(d));
    return;
  }
  if (d.type === 'sp5-request') {
    event.waitUntil(showSp5RequestNotice(d));
    return;
  }
  if (d.type === 'sp5-revoked') {
    event.waitUntil(showSp5RevokedNotice());
    return;
  }
  if (d.type !== 'event-alarm') return;
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const visible = wins.filter((c) => c.visibilityState === 'visible' && c.url.startsWith(self.registration.scope) && inSp5(c.url));
      if (visible.length > 0) {
        visible.forEach((c) => c.postMessage({ type: 'sp5-event-alarm', alarm: d }));
        return;
      }
      const tag = `sp5-alarm-${d.id}`;
      const options = {
        body: d.content || '예정된 일정이 있습니다.',
        tag,
        renotify: true,
        requireInteraction: true,
        vibrate: [400, 200, 400, 200, 400],
        icon: `${self.registration.scope}icon-192.png`,
        badge: `${self.registration.scope}icon-192.png`,
        data: { url: self.registration.scope },
      };
      await self.registration.showNotification('⏰ 일정 알림', options);
      // 알람처럼 - '알림 소리' 길이만큼 3초마다 같은 알림을 다시 울린다(renotify = 소리·떨림 다시, 10-16 '알림은 뜨는데 알람이 안 울림').
      // 알림을 누르거나 지우면(알림이 없어지면), 앱을 열어 보고 있으면(앱 창이 울린다) 멈춘다.
      const times = await alarmRepeatTimes();
      for (let i = 1; i < times; i++) {
        await new Promise((r) => setTimeout(r, ALARM_REPEAT_MS));
        const open = await self.registration.getNotifications({ tag });
        if (open.length === 0) break;
        const now = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        if (now.some((c) => c.visibilityState === 'visible' && c.url.startsWith(self.registration.scope) && inSp5(c.url))) break;
        await self.registration.showNotification('⏰ 일정 알림', options);
      }
    })(),
  );
});

// 다시 울리는 간격·최대 (앱 안 알림 창과 같은 3초 - src/domain/eventAlarm CHIME_EVERY_MS. 서비스 워커는 한 일을 몇 분 넘게 붙잡지 못해 2분까지)
const ALARM_REPEAT_MS = 3000;
const ALARM_REPEAT_MAX = 40;
// 앱이 적어 둔 계정의 '알림 소리' 길이(초) - src/data/push.ts shareAlarmSound와 같은 캐시·열쇠
const PREFS_CACHE = 'sp5-prefs';
const ALARM_SOUND_PATH = '/__sp5prefs/alarm-sound';

/** 몇 번 울리나 (0초 = 한 번, -1 = 확인할 때까지 → 최대, 못 읽으면 기본 10초 = 3번) */
async function alarmRepeatTimes() {
  let seconds = 10;
  try {
    const res = await (await caches.open(PREFS_CACHE)).match(`${self.location.origin}${ALARM_SOUND_PATH}`);
    if (res) {
      const v = (await res.json()).seconds;
      if (typeof v === 'number') seconds = v;
    }
  } catch {
    /* 기본 길이 */
  }
  if (seconds < 0) return ALARM_REPEAT_MAX;
  return Math.min(ALARM_REPEAT_MAX, Math.max(1, Math.round((seconds * 1000) / ALARM_REPEAT_MS)));
}

/** 앱 창(↗ 새 창 ?popout= 말고 - 대화·Claude 답 안내는 큰 창의 Shell만 띄운다) */
const isAppWindow = (c) => c.url.startsWith(self.registration.scope) && inSp5(c.url) && !new URL(c.url).searchParams.has('popout');
/** 앱 창을 보고 있나 - 그러면 대화·Claude 답 푸시는 앱 안내에 맡긴다(두 번 뜨지 않게) */
async function appWindowShown() {
  const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  return wins.some((c) => c.visibilityState === 'visible' && isAppWindow(c));
}

// 대화 서버 푸시 (P19-3 - functions/index.js v5ChatPush·v5DmPush, data = { type: 'chat', room, sender, title } - 글은 없다.
// room = 방 키(그룹 방 '<sid>~<roomId>' · 1:1 pairId - src/domain/chat parseRoomKey와 같은 모양), title = 그룹·방 이름(1:1은 '').
// 앱 화면을 보고 있으면 없음(앱이 '💬 새 글' 안내). 없으면 방마다 알림 하나(tag sp5-chat-<방 키>):
// 같은 방의 새 글은 그 알림을 바꾼다(renotify 없음 = 소리·떨림 없이 '새 글 n개') - 단체방 글마다 울리지 않게. 알림을 지웠으면 다음 글이 다시 운다.
// 앱에서 그 방을 보면 이 알림을 닫는다(src/features/chat/view closeChatNotices). 🔕 방은 함수가 보내지 않는다.
const CHAT_GROUP_ROOM = /^g_[A-Za-z0-9]+~(all|r_[A-Za-z0-9]+)$/;
const CHAT_PAIR = /^d_([A-Za-z0-9]+)_([A-Za-z0-9]+)$/;
/** 방 키 모양이면 그대로, 아니면 '' (1:1은 작은 uid가 앞 - parseRoomKey와 같다) */
function chatRoomOf(v) {
  if (typeof v !== 'string' || v.length > 120) return '';
  if (CHAT_GROUP_ROOM.test(v)) return v;
  const p = CHAT_PAIR.exec(v);
  return p && p[1] < p[2] ? v : '';
}
async function showChatNotice(d) {
  const room = chatRoomOf(d.room);
  if (!room || (await appWindowShown())) return;
  const tag = `sp5-chat-${room}`;
  const [prev] = await self.registration.getNotifications({ tag });
  const count = ((prev && prev.data && Number(prev.data.count)) || 0) + 1;
  const sender = d.sender || '선생님';
  const title = d.title ? `💬 ${d.title}` : `💬 ${sender}`;
  const many = `새 글 ${count > 99 ? '99+' : count}개`;
  const body = d.title ? (count > 1 ? `${many} · ${sender}` : `${sender}: 새 글`) : count > 1 ? many : '새 글이 왔습니다.';
  await self.registration.showNotification(title, {
    body,
    tag,
    icon: `${self.registration.scope}icon-192.png`,
    badge: `${self.registration.scope}icon-192.png`,
    data: { url: self.registration.scope, chat: room, count },
  });
}

// Claude 답 서버 푸시 (P23-3 - functions/index.js pushClaudeAnswer, data = { type: 'claude', item, state } - 글은 없다).
// 앱 화면을 보고 있으면 없음(앱이 안내 - src/features/notes/claudeReceive). 없으면 메모마다 알림 하나(tag sp5-claude-<메모 id>), 다시 울리지 않는다.
// 앱에서 그 메모 칸을 보면 이 알림을 닫는다(claudeReceive closeClaudeNotice).
const CLAUDE_RESULT = { deployed: '✅ 배포됨', nochange: '🤖 바꾼 것 없음', failed: '❌ 실패' };
/** 메모 id 모양이면 그대로, 아니면 '' (src/domain/claudeRequest claudeParamOf와 같다) */
const claudeItemOf = (v) => (typeof v === 'string' && /^[A-Za-z0-9]{1,40}$/.test(v) ? v : '');
async function showClaudeNotice(d) {
  const item = claudeItemOf(d.item);
  if (!item || (await appWindowShown())) return;
  await self.registration.showNotification('🤖 Claude 답이 왔습니다', {
    body: CLAUDE_RESULT[d.state] || '메모에서 답을 보세요.',
    tag: `sp5-claude-${item}`,
    icon: `${self.registration.scope}icon-192.png`,
    badge: `${self.registration.scope}icon-192.png`,
    data: { url: self.registration.scope, claude: item },
  });
}

// SP5 사용 신청 서버 푸시 (P89-8 - functions/index.js v5Sp5RequestPush, data = { type: 'sp5-request', count } - 이름·메일은 없다).
// 관리자 기기에만 온다. 앱 화면을 보고 있으면 없음(앱이 '🙋 SP5 사용 신청 n건이 기다립니다' 안내 - src/data/sp5Access useSp5PendingWatch).
// 없으면 알림 하나(tag sp5-access-request) - 새 신청마다 그 알림을 바꿔 다시 울린다. 누르면 앱을 연다(열면 앱 안내가 환경설정 › 관리자를 알린다).
async function showSp5RequestNotice(d) {
  if (await appWindowShown()) return;
  const n = /^\d{1,4}$/.test(String(d.count)) ? Number(d.count) : 1;
  await self.registration.showNotification('🙋 새 SP5 사용 신청', {
    body: `기다리는 신청 ${n > 999 ? '999+' : n}건 - 환경설정 › 관리자에서 승인합니다.`,
    tag: 'sp5-access-request',
    renotify: true,
    icon: `${self.registration.scope}icon-192.png`,
    badge: `${self.registration.scope}icon-192.png`,
    data: { url: self.registration.scope },
  });
}

// SP5 승인 거둠 서버 푸시 (P90 - functions/index.js v5Sp5RequestPush, data = { type: 'sp5-revoked' } - 누가 뺐는지·메일은 없다).
// 승인을 거둔 그 사람 기기에만 온다. 앱 화면을 보고 있으면 없음(앱이 곧바로 권한 화면 '⛔ SP5 사용 승인이 거절되었습니다'로 바뀐다 - src/data/session).
// 없으면 알림 하나(tag sp5-access-revoked) - 누르면 앱을 연다(열면 권한 화면).
async function showSp5RevokedNotice() {
  if (await appWindowShown()) return;
  await self.registration.showNotification('⛔ SP5 사용 승인이 거절되었습니다', {
    body: '관리자가 승인을 거두어 SP5 서버를 쓸 수 없습니다. 자료는 지우지 않았고, 다시 신청할 수 있습니다.',
    tag: 'sp5-access-revoked',
    renotify: true,
    icon: `${self.registration.scope}icon-192.png`,
    badge: `${self.registration.scope}icon-192.png`,
    data: { url: self.registration.scope },
  });
}

// 알림을 누르면 열려 있는 앱 창으로, 없으면 새로 연다.
// 대화·Claude 답 알림은 그것을 연다: 열린 앱 창(?popout= 새 창 말고)에 'sp5-open-chat'(src/features/chat/receive)·
// 'sp5-open-claude'(features/notes/claudeReceive)를 보내고, 없으면 '/?chat=<방 키>'·'/?claude=<메모 id>'로 연다 - 앱이 로그인한 뒤 주소에서 꺼내 그 창·칸을 연다.
// 걷기 전에 뜬 쪽지 알림(data.mail)은 그냥 앱을 연다(쪽지 창이 없다 - P41-3).
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const url = data.url || self.registration.scope;
  const chat = chatRoomOf(data.chat);
  const claude = claudeItemOf(data.claude);
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (chat || claude) {
        const app = wins.find(isAppWindow);
        if (app) {
          app.postMessage(chat ? { type: 'sp5-open-chat', room: chat } : { type: 'sp5-open-claude', item: claude });
          return app.focus();
        }
        const param = chat ? `?chat=${encodeURIComponent(chat)}` : `?claude=${claude}`;
        return self.clients.openWindow(`${self.registration.scope}${param}`);
      }
      const mine = wins.find((c) => c.url.startsWith(self.registration.scope) && inSp5(c.url));
      return mine ? mine.focus() : self.clients.openWindow(url);
    })(),
  );
});
