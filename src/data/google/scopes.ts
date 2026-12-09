// 구글 권한 (P71-1 - SP5와 SPL5가 함께 쓴다. 가져오는 것이 없어 SP5 첫 화면에 실려도 작다).
//
// 처음 로그인(SP5)·처음 토큰 창(SPL5)은 구글이 '민감하지 않다'고 보는 드라이브 '앱이 만든 파일'(drive.file)만 묻는다 -
// 심사받지 않은 앱이 민감한 권한(캘린더 전체·시트 전체)을 물으면 구글이 '확인하지 않은 앱' 경고를 띄운다(PLAN 6장 'P71').
// 캘린더·시트는 그 기능을 처음 쓸 때 그 권한만 더 묻는다(include_granted_scopes - 받은 토큰이 전에 허락한 권한도 담는다).

/** 무엇에 쓰는 토큰인가 */
export type GoogleNeed = 'drive' | 'calendar' | 'sheets';

export const NEED_SCOPES: Readonly<Record<GoogleNeed, string>> = {
  drive: 'https://www.googleapis.com/auth/drive.file',
  calendar: 'https://www.googleapis.com/auth/calendar',
  sheets: 'https://www.googleapis.com/auth/spreadsheets',
};

/** SP5 구글 로그인 창(Firebase)에 늘 함께 보내는 값 - 로그인·다시 받기 모두. 받은 토큰이 전에 허락한 권한도 담는다 */
export const GRANTED_SCOPES_PARAM = { include_granted_scopes: 'true' } as const;

/** 토큰이 그 일에 쓸 권한을 담았나 (권한 글은 빈칸으로 나뉜다) */
export const hasScope = (scope: string | undefined, need: GoogleNeed) => (scope ?? '').split(/\s+/).includes(NEED_SCOPES[need]);
