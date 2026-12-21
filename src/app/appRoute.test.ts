// 같은 주소에서 SP5/SPL5 고르기 (P84 · P105 SPL5 켜기·끄기) - index.html 머리 스크립트를 그대로 돌려 본다. 파일 글자는 node:fs로 (앱 tsconfig에 node 형이 없어 이 파일에만)
/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { APP_ROUTE_KEY, applySpl5, leaveLiteRoute, liteClosedHere, LITE_ON_SITE, LITE_PATH, openLite, SP5_LOGIN_PATH, syncAppRoute } from './appRoute';
import { LITE_WELCOME_KEY } from './liteWelcome';
import { readSwitchReply, refreshSpl5, spl5On, SPL5_KEY } from './spl5Switch';
import { SPL5_DEFAULT } from '../domain/appSwitches';

const read = (name: string) => readFileSync(resolve(process.cwd(), name), 'utf8').replace(/\r\n/g, '\n');
const html = read('index.html');
const body = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1])[0] ?? '';

interface Run {
  meta?: boolean;
  path?: string;
  search?: string;
  hash?: string;
  store?: Record<string, string>;
}

/** 머리 스크립트를 가짜 창에서 돌린다 - 넘긴 주소(없으면 null)와 남은 저장 값 */
function run({ meta = true, path = '/', search = '', hash = '', store = {} }: Run) {
  const data = new Map(Object.entries(store));
  const localStorage = {
    get length() {
      return data.size;
    },
    key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, String(v)),
  };
  let replaced: string | null = null;
  const location = { pathname: path, search, hash, replace: (u: string) => (replaced = u) };
  const document = {
    querySelector: (q: string) => (meta && q === 'meta[name="sp5-route"]' ? {} : null),
    documentElement: { classList: { add: () => {} }, setAttribute: () => {} },
  };
  const window = { matchMedia: () => ({ matches: false }) };
  new Function('location', 'localStorage', 'document', 'window', body)(location, localStorage, document, window);
  return { replaced, app: data.get(APP_ROUTE_KEY) ?? null };
}

describe('같은 주소에서 SP5/SPL5 고르기 (P84 · P105 - index.html 머리 스크립트)', () => {
  /** SPL5가 켜졌다고 적어 둔 기기 (app/spl5Switch SPL5_KEY) */
  const on = (more: Record<string, string> = {}) => ({ [SPL5_KEY]: '1', ...more });

  it('앱 코드와 같은 키·경로를 쓴다', () => {
    expect(body).toContain(`'${APP_ROUTE_KEY}'`);
    expect(body).toContain(`'${SPL5_KEY}'`);
    expect(body).toContain(`'${LITE_PATH}'`);
    expect(SP5_LOGIN_PATH).toBe('/?sp5');
  });

  it("SPL5가 켜졌고 기억이 'lite'면 SPL5로 넘긴다 · 주소 뒤 물음·# 은 그대로 (공유받기 ?share= · 화면 주소)", () => {
    expect(run({ store: on({ [APP_ROUTE_KEY]: 'lite' }) }).replaced).toBe('/lite/');
    expect(run({ search: '?share=abc', hash: '#/day/2027-03-02', store: on({ [APP_ROUTE_KEY]: 'lite' }) }).replaced).toBe('/lite/?share=abc#/day/2027-03-02');
  });

  it("SPL5가 꺼졌거나(적힌 값 '0') 적힌 것이 없으면 기억이 'lite'여도 SP5 - 기억은 앱이 걷는다(applySpl5)", () => {
    expect(run({ store: { [SPL5_KEY]: '0', [APP_ROUTE_KEY]: 'lite' } })).toEqual({ replaced: null, app: 'lite' });
    expect(run({ store: { [APP_ROUTE_KEY]: 'lite' } })).toEqual({ replaced: null, app: 'lite' });
  });

  it('처음 오는 기기(아무것도 없음)·기억 없음 = SP5, 기억을 적지 않는다 (P84의 SPL5 짐작은 걷었다)', () => {
    expect(run({})).toEqual({ replaced: null, app: null });
    expect(run({ store: on() })).toEqual({ replaced: null, app: null });
    expect(run({ store: on({ 'sp5-access:u1': 'blocked' }) })).toEqual({ replaced: null, app: null });
  });

  it("기억이 'sp5'면 그대로 SP5", () => {
    expect(run({ store: on({ [APP_ROUTE_KEY]: 'sp5' }) })).toEqual({ replaced: null, app: 'sp5' });
  });

  it("'?sp5'로 열면 기억이 'lite'여도 SP5 (SPL5의 'SP5 로그인') - 기억은 그대로", () => {
    expect(run({ search: '?sp5', store: on({ [APP_ROUTE_KEY]: 'lite' }) })).toEqual({ replaced: null, app: 'lite' });
    expect(run({ search: '?a=1&sp5', store: on({ [APP_ROUTE_KEY]: 'lite' }) }).replaced).toBeNull();
    // 이름이 sp5로 시작하는 다른 값은 아니다
    expect(run({ search: '?sp5x=1', store: on({ [APP_ROUTE_KEY]: 'lite' }) }).replaced).toBe('/lite/?sp5x=1');
  });

  it('운영 표시가 없으면(개발 서버·에뮬레이터 빌드) 고르지 않는다', () => {
    expect(run({ meta: false, store: on({ [APP_ROUTE_KEY]: 'lite' }) })).toEqual({ replaced: null, app: 'lite' });
  });

  it('맨 위 주소만 고른다 - /lite/·옛 깃허브 페이지 하위 경로에서는 아무것도 하지 않는다', () => {
    const lite = on({ [APP_ROUTE_KEY]: 'lite' });
    expect(run({ path: '/lite/', store: lite }).replaced).toBeNull();
    expect(run({ path: '/School_Planner_V5/', store: lite }).replaced).toBeNull();
    expect(run({ path: '/index.html', store: lite }).replaced).toBe('/lite/');
  });

  it('서비스 워커도 같은 기억 캐시를 본다 (public/sw.js ROUTE_CACHE·ROUTE_KEY = appRoute)', () => {
    const sw = read('public/sw.js');
    const app = read('src/app/appRoute.ts');
    expect(sw).toContain("const ROUTE_CACHE = 'sp5-route';");
    expect(app).toContain("const ROUTE_CACHE = 'sp5-route';");
    expect(sw).toContain('/__sp5-app');
    expect(app).toContain("const ROUTE_KEY = '/__sp5-app';");
    expect(sw).toContain('${BASE}lite/');
  });
});

describe("SP5 화면의 'SPL5로 쓰기' (openLite)", () => {
  it("기억 'lite' + SPL5 '어떻게 시작할까요?'는 고른 것으로 (P89-1 - 이미 골랐다)", () => {
    localStorage.clear();
    openLite(); // jsdom은 주소를 옮기지 않는다
    expect(localStorage.getItem(APP_ROUTE_KEY)).toBe('lite');
    expect(localStorage.getItem(LITE_WELCOME_KEY)).toBe('1');
    localStorage.clear();
  });
});

describe('SPL5가 꺼진 동안 (P102 · P105 - 맨 위 주소가 늘 SP5)', () => {
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  /** 서비스 워커 기억 캐시 흉내 - 있으면 그 값 */
  const fakeCaches = (value: string | null) => {
    const put = vi.fn(async () => {});
    const open = vi.fn(async () => ({ match: async () => (value === null ? undefined : new Response(value)), put }));
    vi.stubGlobal('caches', { has: async () => value !== null, open });
    return { put, open };
  };

  it("이 기기 기억 'lite'를 'sp5'로 - 'sp5'·없음은 그대로", async () => {
    localStorage.setItem(APP_ROUTE_KEY, 'lite');
    await leaveLiteRoute();
    expect(localStorage.getItem(APP_ROUTE_KEY)).toBe('sp5');
    localStorage.removeItem(APP_ROUTE_KEY);
    await leaveLiteRoute();
    expect(localStorage.getItem(APP_ROUTE_KEY)).toBeNull();
  });

  it("서비스 워커 기억도 'lite'면 'sp5'로 (끊긴 채 열어도 '/lite/'로 넘기지 않게)", async () => {
    const { put } = fakeCaches('lite');
    await leaveLiteRoute();
    expect(put).toHaveBeenCalledTimes(1);
    expect(await (put.mock.calls[0] as unknown as [string, Response])[1].text()).toBe('sp5');
  });

  it("서비스 워커 기억이 'sp5'면 쓰지 않고, 그 캐시가 없는 기기에는 만들지 않는다", async () => {
    const a = fakeCaches('sp5');
    await leaveLiteRoute();
    expect(a.put).not.toHaveBeenCalled();
    const b = fakeCaches(null);
    await leaveLiteRoute();
    expect(b.open).not.toHaveBeenCalled();
  });

  it("꺼짐이면 SP5는 'lite' 기억을 걷고, 켜짐이면 그대로 둔다 (applySpl5)", async () => {
    localStorage.setItem(APP_ROUTE_KEY, 'lite');
    await applySpl5(true);
    expect(localStorage.getItem(APP_ROUTE_KEY)).toBe('lite');
    await applySpl5(false);
    expect(localStorage.getItem(APP_ROUTE_KEY)).toBe('sp5');
  });

  it('SP5 앱 파일·부품 시험에서는 라이트 넘기기가 꺼져 있다 (라이트 운영 앱 파일만)', () => {
    expect(LITE_ON_SITE).toBe(false);
    localStorage.setItem(SPL5_KEY, '0');
    expect(liteClosedHere()).toBe(false);
  });
});

describe('SPL5 켜기·끄기 서버 설정 읽기 (P105 app/spl5Switch · syncAppRoute)', () => {
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });
  /** Firestore REST batchGet 흉내 - 문서가 있으면 found, 없으면 missing(200) · status가 200이 아니면 오류 글 */
  const fakeServer = (doc: unknown, status = 200) => {
    const reply = doc ? [{ found: doc, readTime: 't' }] : [{ missing: 'projects/p/databases/(default)/documents/sharedConfig/appSwitches', readTime: 't' }];
    const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => (status === 200 ? new Response(JSON.stringify(reply), { status }) : new Response('{}', { status })));
    vi.stubGlobal('fetch', fetch);
    return fetch;
  };
  const doc = (on: boolean) => ({ name: 'x', fields: { spl5On: { booleanValue: on }, by: { stringValue: 'a' } } });

  it('켜짐을 읽으면 이 기기에 적고(머리 스크립트가 다음에 본다) lite 기억을 그대로 둔다', async () => {
    const f = fakeServer(doc(true));
    localStorage.setItem(APP_ROUTE_KEY, 'lite');
    expect(await refreshSpl5(true)).toBe(true);
    // 문서 하나 GET이 아니라 batchGet - 고르기 전에도 404(콘솔 빨간 줄)가 아니다
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/documents:batchGet$/);
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body)).documents).toEqual(['projects/schoolplannerv3/databases/(default)/documents/sharedConfig/appSwitches']);
    expect(localStorage.getItem(SPL5_KEY)).toBe('1');
    expect(spl5On()).toBe(true);
    await syncAppRoute();
    expect(localStorage.getItem(APP_ROUTE_KEY)).toBe('lite');
  });

  it("꺼짐을 읽으면 '0'을 적고 SP5가 'lite' 기억을 걷는다", async () => {
    fakeServer(doc(false));
    localStorage.setItem(APP_ROUTE_KEY, 'lite');
    expect(await refreshSpl5(true)).toBe(false);
    expect(localStorage.getItem(SPL5_KEY)).toBe('0');
    await syncAppRoute();
    expect(localStorage.getItem(APP_ROUTE_KEY)).toBe('sp5');
  });

  it('문서가 없으면(아직 고른 적 없음 - missing) 기본값', async () => {
    fakeServer(null);
    expect(await refreshSpl5(true)).toBe(SPL5_DEFAULT);
    expect(localStorage.getItem(SPL5_KEY)).toBe(SPL5_DEFAULT ? '1' : '0');
  });

  it('못 읽으면(끊김·막힘) null - 이 기기에 적어 둔 값 그대로', async () => {
    fakeServer(doc(true));
    await refreshSpl5(true);
    fakeServer(null, 403);
    expect(await refreshSpl5(true)).toBeNull();
    expect(spl5On()).toBe(true);
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    expect(await refreshSpl5(true)).toBeNull();
    expect(localStorage.getItem(SPL5_KEY)).toBe('1');
  });

  it('모양이 다른 응답은 null (이 기기 값 그대로)', () => {
    expect(readSwitchReply({ fields: {} })).toBeNull();
    expect(readSwitchReply([{ readTime: 't' }])).toBeNull();
    expect(readSwitchReply([{ found: { fields: {} } }])).toBe(SPL5_DEFAULT);
    expect(readSwitchReply([{ found: doc(true) }])).toBe(true);
  });

  it('한 번 연 동안 한 번만 묻는다 (again이면 다시)', async () => {
    const f = fakeServer(doc(true));
    await refreshSpl5(true);
    await refreshSpl5();
    await refreshSpl5();
    expect(f).toHaveBeenCalledTimes(1);
    await refreshSpl5(true);
    expect(f).toHaveBeenCalledTimes(2);
  });
});
