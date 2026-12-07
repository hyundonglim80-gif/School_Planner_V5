// SPL5(라이트) 기기 자료 지키기 (P66-3 - PLAN 5장 'P65·P66 정한 것').
// 브라우저는 기기 저장 공간이 모자라면 사이트 자료를 말없이 지울 수 있다. 라이트는 기기 사본이 본 저장소라 '지우지 말아 달라'(persist)를 요청한다.
//   - 크롬·엣지: 묻지 않고 브라우저가 정한다(앱으로 설치·즐겨찾기·자주 쓰면 허락). 파이어폭스: 처음 한 번 묻는다.
//   - 허락은 되돌려지지 않는다(사용자가 사이트 자료를 지우기 전까지) - 앱을 열 때 한 번, 앱으로 설치한 때 한 번, 앱 탭 단추.
import { create } from 'zustand';

/** kept = 지켜 줌 · not = 저장 공간이 모자라면 지울 수 있다 · unknown = 이 브라우저는 요청을 받지 않는다 */
export type StorageKeep = 'kept' | 'not' | 'unknown';

// PURE: SP5 앱 파일에서는 부르는 곳(라이트 갈래)이 빠져 이 파일도 통째로 빠지게
export const useStorageKeep = /* @__PURE__ */ create<{ state: StorageKeep | null }>(() => ({ state: null }));

/** 지켜 달라고 요청하고 결과를 store에 (이미 지켜 주면 다시 묻지 않는다) */
export async function requestStorageKeep(): Promise<StorageKeep> {
  const storage = typeof navigator === 'undefined' ? undefined : navigator.storage;
  let state: StorageKeep = 'unknown';
  if (storage?.persist && storage.persisted) {
    try {
      state = (await storage.persisted()) || (await storage.persist()) ? 'kept' : 'not';
    } catch (e) {
      console.warn('[lite] 기기 자료 지키기 요청 실패', e);
    }
  }
  useStorageKeep.setState({ state });
  return state;
}
