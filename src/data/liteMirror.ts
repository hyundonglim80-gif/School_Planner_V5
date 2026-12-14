// 같은 기기 SPL5 사본 읽기 (P89-2 - PLAN 5장 'P89 정한 것' ⓒ): SP5가 이 기기 SPL5(라이트)의 기기 사본(IndexedDB `sp5-mirror-lite`)을 읽는다.
//   P84-1부터 두 판이 같은 출처(schoolplanner-v5.web.app · SPL5는 /lite/)라 SP5가 SPL5 사본을 곧바로 읽을 수 있다 -
//   옛 길(SPL5에서 옮길 파일 받기 → SP5 로그인 → 백업 창 되살리기)을 단추 하나로 줄인다(features/backup/liteMove가 백업 꼴로 바꿔 넣는다).
//   **읽기만** 한다 - SPL5 사본은 그 기기 SPL5의 본 저장소다(지우거나 고치면 자료를 잃는다). 사본이 없으면 만들지도 않는다:
//   `indexedDB.databases()`로 먼저 보고, 그 사이 사라져 새로 만들어지게 되면 판 올리기를 끊어(abort) 만들지 않는다.
//   껍데기 몫(ServerRunners)이 '있나'를 첫 화면에서 보므로 여기는 '있나'만 - 읽기는 나눠 받는 data/liteMirrorRows(첫 화면 JS).
import { LITE_UID } from './lite';
import { mirrorDbName } from './mirror/db';

/** SPL5의 기기 사본 DB 이름 ('sp5-mirror-lite') */
export const LITE_MIRROR_DB = mirrorDbName(LITE_UID);
/** 이 기기에 SPL5 사본이 있나 - 알 수 없는 브라우저(databases()가 없다)는 없다고 본다 */
export async function hasLiteMirror(): Promise<boolean> {
  try {
    if (typeof indexedDB === 'undefined' || typeof indexedDB.databases !== 'function') return false;
    return (await indexedDB.databases()).some((d) => d.name === LITE_MIRROR_DB);
  } catch {
    return false;
  }
}
