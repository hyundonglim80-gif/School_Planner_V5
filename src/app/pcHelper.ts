// 💻 PC 파일 바로 여는 도우미 (P113-2 12-28 사용자 결정 카드 '도우미까지 만들기') - 이 PC에 깔았나 = 이 기기에만(localStorage).
//   브라우저는 도우미가 깔렸는지 알 길이 없다 - 사용자가 환경설정 앱 탭 '💻 PC 파일 바로 열기'에서 깐 뒤 켠다(시험해 보기로 확인).
//   켜져 있으면 PC 파일 줄을 누를 때 도우미 주소(sp5file:)로 열고, 꺼져 있으면 위치만 복사한다(features/pcfile/pcOpen).
//   전체 초기화에도 남긴다(data/deviceReset KEEP_KEYS - 도우미는 PC에 남는다).
import { useSyncExternalStore } from 'react';
import { detectDeviceKind } from './deviceKind';

export const PC_HELPER_KEY = 'sp5-pc-helper';
const EVENT = 'sp5-pc-helper';

function read(): boolean {
  try {
    return localStorage.getItem(PC_HELPER_KEY) === '1';
  } catch {
    return false;
  }
}

/** 지금 값 (누를 때 한 번 읽는 곳) */
export const pcHelperOn = read;

export function setPcHelper(on: boolean) {
  try {
    if (on) localStorage.setItem(PC_HELPER_KEY, '1');
    else localStorage.removeItem(PC_HELPER_KEY);
  } catch {
    /* 저장이 막히면 위치 복사로만 연다 */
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

export const usePcHelper = () => useSyncExternalStore(subscribe, read, () => false);

/** 윈도우 PC인가 - PC 파일 연결·도우미는 윈도우 경로(C:\…)만 다룬다 (맥·휴대폰은 이은 위치를 보고 복사만) */
export function isWindowsPc(): boolean {
  try {
    return detectDeviceKind() === 'pc' && /Windows/i.test(navigator.userAgent);
  } catch {
    return false;
  }
}
