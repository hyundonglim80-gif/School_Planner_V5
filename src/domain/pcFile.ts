// 💻 PC 파일 연결 (P113-2 12-28 사용자 - '기기의 파일 연결(파일은 기기에 있고 링크로만 연결)' · 결정 카드 '도우미까지 만들기').
//   메모에 PC 파일의 위치(경로)만 잇는다 - 파일은 올리지 않는다. 그 PC에서만 열리고, 옮기거나 이름을 바꾸면 끊긴다.
//   누르면 늘 위치를 복사하고, 이 PC에 도우미(features/pcfile/helperScripts - 윈도우 'sp5file:' 주소)를 깔았으면 곧바로 연다.
//   여기는 첫 화면이 쓰는 작은 셈만(첨부 줄 그리기) - 붙여 넣은 위치 고르기·여는 종류 목록은 domain/pcPath(쓰는 칸·도우미 파일에서만).

/** 도우미가 받는 주소 머리 - `sp5file:` + 경로(encodeURIComponent) */
export const PC_FILE_SCHEME = 'sp5file';
/** 도우미 시험 주소 - 도우미가 '잘 설치되었습니다'를 띄운다 */
export const PC_HELPER_TEST_URL = `${PC_FILE_SCHEME}:selftest`;

/** 경로의 확장자 (소문자, 없으면 '') - 마지막 조각의 마지막 '.' 뒤, 영문·숫자·'-'만 */
export function pcFileExt(path: string): string {
  const last = path.split('\\').pop() ?? '';
  const m = /\.([A-Za-z0-9-]{1,16})$/.exec(last);
  return m ? m[1].toLowerCase() : '';
}

/** 경로의 마지막 조각 (파일·폴더 이름) - 'C:\' 같은 드라이브 뿌리는 그대로 */
export function pcFileName(path: string): string {
  const parts = path.split('\\').filter(Boolean);
  return parts.length <= 1 ? path : parts[parts.length - 1];
}

/** 도우미 주소 (sp5file:C%3A%5C… - 도우미가 거꾸로 푼다) */
export const pcFileUrl = (path: string) => `${PC_FILE_SCHEME}:${encodeURIComponent(path)}`;
