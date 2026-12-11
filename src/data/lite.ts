// SPL5(School Planner Lite v5 - 비용 0원 판) 스위치 (P66 - PLAN 5장 'P65·P66 정한 것').
//
// `npm run build:lite`·`dev:lite`(= vite `--mode lite`)면 참. 상수라 SP5 빌드에서는 `if (LITE)` 갈래가 통째로 빠진다.
// 라이트는 서버에 한 번도 닿지 않는다:
//   - 서버 SDK 대신 src/lite의 빈 대신 것이 실린다(vite.config.ts) - 서버를 부르면 곧바로 던지고 콘솔에 '[lite]'.
//   - 로그인 없이 '이 기기 사용자'(LITE_USER)로 곧바로 들어간다(data/session).
//   - 쓰기는 서버 대신 이 기기 사본에 곧바로 적는다(data/mirror/sync `commitLocal`), 열 때 거기서 꺼낸다.
import type { SessionUser } from './session';

export const LITE: boolean = __LITE__;

/** 옛 깃허브 페이지 판(P66-4 주소 - P84부터 SPL5는 SP5 사이트 안 '/lite/', 그 주소는 옮기기 안내만). 라이트가 아니면 늘 거짓 */
export const LITE_PAGES: boolean = __LITE__ && __LITE_PAGES__;

/** 머리줄·창 제목의 앱 이름 (P66-2 - 라이트는 SPL5) */
export const APP_NAME = LITE ? 'SPL5' : 'SP5';
/** 긴 이름 (설명서 창 제목 등 - index.html·설치 앱 이름은 vite.config의 라이트 바꾸기) */
export const APP_FULL_NAME = LITE ? 'School Planner Lite v5' : 'School Planner V5';

/** 라이트의 '이 기기 사용자' - 개인 공간 u_lite · 기기 사본 sp5-mirror-lite */
export const LITE_UID = 'lite';

export const LITE_USER: SessionUser = { uid: LITE_UID, email: '', displayName: '', photoURL: '' };
