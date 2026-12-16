// 환경설정 기본 / 고급 (P93-7 - 단추·칸이 168개라 처음엔 자주 바꾸는 것만). 고급을 펼쳤나 = 이 기기에 (localStorage)
//   탭마다 따로 두지 않는다 - 한 번 펼친 사람은 늘 다 본다. 글자 크기도 이 값을 따라 '지금 화면' 한 줄 / 화면마다 모두.
import { useSyncExternalStore } from 'react';

export const ADVANCED_KEY = 'sp5-settings-advanced';
const EVENT = 'sp5-settings-advanced';

function read(): boolean {
  try {
    return localStorage.getItem(ADVANCED_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSettingsAdvanced(open: boolean) {
  try {
    if (open) localStorage.setItem(ADVANCED_KEY, '1');
    else localStorage.setItem(ADVANCED_KEY, '0');
  } catch {
    /* 저장이 막혀도 이번만 펼친다 */
  }
  window.dispatchEvent(new Event(EVENT));
}

const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  window.addEventListener('storage', cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener('storage', cb);
  };
};

export const useSettingsAdvanced = () => useSyncExternalStore(subscribe, read, () => false);
