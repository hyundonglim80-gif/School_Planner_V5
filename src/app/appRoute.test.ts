// 같은 주소에서 SP5/SPL5 고르기 (P84) - index.html 머리 스크립트를 그대로 돌려 본다. 파일 글자는 node:fs로 (앱 tsconfig에 node 형이 없어 이 파일에만)
/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { APP_ROUTE_KEY, leaveLiteRoute, LITE_CLOSED_HERE, LITE_PATH, openLite, SP5_LOGIN_PATH, syncAppRoute } from './appRoute';
import { LITE_WELCOME_KEY } from './liteWelcome';
import { SPL5_ON } from '../domain/appSwitches';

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

describe('같은 주소에서 SP5/SPL5 고르기 (P84 - index.html 머리 스크립트)', () => {
  it('앱 코드와 같은 키·경로를 쓴다', () => {
    expect(body).toContain(`'${APP_ROUTE_KEY}'`);
    expect(body).toContain(`'${LITE_PATH}'`);
    expect(SP5_LOGIN_PATH).toBe('/?sp5');
  });

  it('처음 오는 기기(아무것도 없음) = SPL5로 넘기고 기억한다', () => {
    expect(run({})).toEqual({ replaced: '/lite/', app: 'lite' });
  });

  it('주소 뒤 물음·# 은 그대로 가져간다 (공유받기 ?share= · 화면 주소)', () => {
    expect(run({ search: '?share=abc', hash: '#/day/2027-03-02', store: { [APP_ROUTE_KEY]: 'lite' } }).replaced).toBe('/lite/?share=abc#/day/2027-03-02');
  });

  it("기억이 'sp5'면 그대로 SP5", () => {
    expect(run({ store: { [APP_ROUTE_KEY]: 'sp5' } })).toEqual({ replaced: null, app: 'sp5' });
  });

  it("'?sp5'로 열면 기억이 'lite'여도 SP5 (SPL5의 'SP5 로그인') - 기억은 그대로", () => {
    expect(run({ search: '?sp5', store: { [APP_ROUTE_KEY]: 'lite' } })).toEqual({ replaced: null, app: 'lite' });
    expect(run({ search: '?a=1&sp5', store: { [APP_ROUTE_KEY]: 'lite' } }).replaced).toBeNull();
    // 이름이 sp5로 시작하는 다른 값은 아니다
    expect(run({ search: '?sp5x=1', store: { [APP_ROUTE_KEY]: 'lite' } }).replaced).toBe('/lite/?sp5x=1');
  });

  it('기억이 없으면 SP5를 쓴 흔적으로: 승인된 계정이 들어온 적 있음 = SP5', () => {
    expect(run({ store: { 'sp5-access:u1': 'blocked', 'sp5-access:u2': 'ok' } })).toEqual({ replaced: null, app: 'sp5' });
  });

  it('막힌 적만 있음 = SPL5 (그 밖의 sp5 값이 있어도 - 새 사용자가 신청만 했다)', () => {
    expect(run({ store: { 'sp5-access:u1': 'blocked', sp5_theme: 'dark' } })).toEqual({ replaced: '/lite/', app: 'lite' });
  });

  it('권한 기억 없이 sp5 값만 있음 = P65 전부터 쓰던 SP5 사용자 → SP5', () => {
    expect(run({ store: { sp5_theme: 'dark' } })).toEqual({ replaced: null, app: 'sp5' });
    expect(run({ store: { 'sp5-card-cols': '{}' } })).toEqual({ replaced: null, app: 'sp5' });
  });

  it('sp5 머리가 아닌 값(Firebase 등)은 흔적이 아니다', () => {
    expect(run({ store: { 'firebase:host:x': '1' } })).toEqual({ replaced: '/lite/', app: 'lite' });
  });

  it('운영 표시가 없으면(개발 서버·에뮬레이터 빌드) 고르지 않는다', () => {
    expect(run({ meta: false })).toEqual({ replaced: null, app: null });
  });

  it('맨 위 주소만 고른다 - /lite/·옛 깃허브 페이지 하위 경로에서는 아무것도 하지 않는다', () => {
    expect(run({ path: '/lite/' })).toEqual({ replaced: null, app: null });
    expect(run({ path: '/School_Planner_V5/' })).toEqual({ replaced: null, app: null });
    expect(run({ path: '/index.html' }).replaced).toBe('/lite/');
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

// 스위치를 다시 켜면(domain/appSwitches SPL5_ON) 이 묶음은 건너뛴다
describe.runIf(!SPL5_ON)('SPL5를 쉬는 동안 (P101 - 맨 위 주소가 늘 SP5)', () => {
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

  it('SP5를 열 때(syncAppRoute) 걷는다', async () => {
    localStorage.setItem(APP_ROUTE_KEY, 'lite');
    syncAppRoute();
    await new Promise((r) => setTimeout(r, 0));
    expect(localStorage.getItem(APP_ROUTE_KEY)).toBe('sp5');
  });

  it('SP5 앱 파일·부품 시험에서는 라이트 넘기기가 꺼져 있다 (라이트 운영 앱 파일만)', () => {
    expect(LITE_CLOSED_HERE).toBe(false);
  });

  it("vite.config가 운영 SP5 앱 파일에 고르기 표시를 넣지 않는다 - 머리 스크립트는 표시가 없으면 아무것도 하지 않는다", () => {
    expect(run({ meta: false, store: { [APP_ROUTE_KEY]: 'lite' } })).toEqual({ replaced: null, app: 'lite' });
    expect(run({ meta: false })).toEqual({ replaced: null, app: null });
  });
});
