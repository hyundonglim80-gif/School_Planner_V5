// 판 스위치 (P102 - src/domain/appSwitches.ts)를 점검이 읽는다(SPL5는 P104부터 서버 설정 - 여기 값은 고르기 전 기본값): 켠 때와 끈 때 볼 것이 다르다(inspect-sp5-access·inspect-lite·inspect-reset).
//   스위치를 다시 켜면 점검도 저절로 옛 흐름(승인·SPL5)을 본다 - 그 갈래를 지우지 않는다.
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../../src/domain/appSwitches.ts', import.meta.url), 'utf8');
function read(name) {
  const m = src.match(new RegExp(`export const ${name} = (true|false);`));
  if (!m) throw new Error(`src/domain/appSwitches.ts에 ${name} = true|false 줄이 없습니다`);
  return m[1] === 'true';
}

/** SPL5(라이트) 쓰기 - 슈퍼 관리자가 아직 고르지 않은 때의 값(P104 - 연습용 서버에 설정 문서가 없으면 이것). false = 쉰다 */
export const SPL5_DEFAULT = read('SPL5_DEFAULT');
/** SP5 관리자 승인 받기 - false = 구글 계정이면 누구나 */
export const SP5_APPROVAL = read('SP5_APPROVAL');
