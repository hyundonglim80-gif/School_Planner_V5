// 환경설정 창을 구역을 정해 열면(검색 '⚙️ 기능'의 환경설정 줄 - P89-7) 그 구역으로 굴리고 잠깐 짚는다(검색으로 간 카드와 같은 .search-focus).
// 나눠 받는 구역(SPL5 '이 기기 자료')은 조금 늦게 서서 2초까지 다시 찾는다. token = 연 params - 같은 구역을 다시 골라도 또 짚는다.
import { useEffect, type RefObject } from 'react';
import { setSettingsAdvanced } from './advanced';

const TRIES = 20;
const RETRY_MS = 100;
const HIGHLIGHT_MS = 2600;

export function useFocusSection(root: RefObject<HTMLElement | null>, tab: string, section: string | undefined, token: unknown) {
  useEffect(() => {
    if (!section) return;
    let tries = 0;
    let timer = 0;
    const find = () => {
      const el = root.current?.querySelector<HTMLElement>(`[data-settings-panel="${tab}"] [data-settings-section="${section}"]`);
      if (!el) {
        if (++tries < TRIES) timer = window.setTimeout(find, RETRY_MS);
        return;
      }
      // 접힌 고급 구역이면 펼치고 다시 (P93-7 - 숨은 구역은 굴러가지 않는다)
      if (el.closest('[data-settings-advanced][hidden]')) {
        setSettingsAdvanced(true);
        if (++tries < TRIES) timer = window.setTimeout(find, RETRY_MS);
        return;
      }
      el.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
      el.classList.remove('search-focus');
      // 같은 구역을 잇달아 고르면 다시 돌도록 한 번 그리게 한다
      void el.offsetWidth;
      el.classList.add('search-focus');
      el.dataset.settingsFocus = '1';
      window.setTimeout(() => {
        el.classList.remove('search-focus');
        delete el.dataset.settingsFocus;
      }, HIGHLIGHT_MS);
    };
    timer = window.setTimeout(find, 0);
    return () => window.clearTimeout(timer);
  }, [root, tab, section, token]);
}
