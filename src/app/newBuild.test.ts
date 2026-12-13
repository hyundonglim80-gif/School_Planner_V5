import { afterEach, describe, expect, it, vi } from 'vitest';
import { appDoc, checkNewBuild, entryOf, useNewBuild } from './newBuild';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  document.head.querySelectorAll('script[data-test-entry]').forEach((s) => s.remove());
  useNewBuild.setState({ ready: false });
});

/** 이 탭이 돌리는 앱 파일 (index.html의 첫 모듈 스크립트) */
function running(src: string) {
  const s = document.createElement('script');
  s.type = 'module';
  s.setAttribute('src', src);
  s.dataset.testEntry = '';
  document.head.appendChild(s);
}
const html = (src: string) => `<html><head><script type="module" crossorigin src="${src}"></script></head></html>`;

describe('새 판 알아보기', () => {
  it('index.html의 첫 모듈 스크립트(해시 붙은 /assets/)', () => {
    expect(entryOf('<script type="module" crossorigin src="/assets/index-AbC12.js"></script>')).toBe('/assets/index-AbC12.js');
    expect(entryOf('<script type="module" crossorigin src="/lite/assets/index-AbC12.js"></script>')).toBe('/lite/assets/index-AbC12.js');
    expect(entryOf('<script type="module" src="/src/main.tsx"></script>')).toBeNull();
  });

  it("SPL5는 제 자리 '/lite/' 문서와 견준다 - 맨 위 SP5 문서와 견줘 늘 '새 판'이던 것 (12-13)", async () => {
    vi.stubEnv('BASE_URL', '/lite/');
    expect(appDoc()).toBe('/lite/');
    running('/lite/assets/index-Same1.js');
    const fetchMock = vi.fn(async (url: string) => ({
      ok: true,
      text: async () => (url === '/lite/' ? html('/lite/assets/index-Same1.js') : html('/assets/index-Sp5xx.js')),
    }));
    vi.stubGlobal('fetch', fetchMock);
    await checkNewBuild();
    expect(fetchMock).toHaveBeenCalledWith('/lite/', { cache: 'no-store' });
    expect(useNewBuild.getState().ready).toBe(false);
  });

  it('제 자리 문서의 앱 파일이 바뀌었으면 새 판', async () => {
    vi.stubEnv('BASE_URL', '/');
    running('/assets/index-Old11.js');
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => html('/assets/index-New22.js') })));
    await checkNewBuild();
    expect(useNewBuild.getState().ready).toBe(true);
  });
});
