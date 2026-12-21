/// <reference types="vite/client" />

/** 빌드 시각. vite.config.ts의 define으로 넣는다(테스트는 vitest.config.ts의 'test'). */
declare const __BUILD_ID__: string;

/** 점검용 에뮬레이터에 붙는 빌드인가. vite.config.ts의 define(테스트는 false). */
declare const __USE_EMULATOR__: boolean;

/** SPL5 켜기·끄기 서버 설정을 연습용 서버에서 읽나(P105 app/spl5Switch). vite.config.ts의 define - 에뮬레이터 빌드·점검 라이트 빌드(SP5_SWITCH_EMU=1)(테스트는 false). */
declare const __SWITCH_EMU__: boolean;

/** SPL5(라이트 - 서버 없이 기기에만) 빌드인가. vite.config.ts의 define `--mode lite`(테스트는 false). src/data/lite.ts로만 읽는다. */
declare const __LITE__: boolean;

/** SPL5 옛 깃허브 페이지 판인가(P84 - LITE_TARGET=pages, 옮기기 안내). vite.config.ts의 define(테스트는 false). src/data/lite.ts로만 읽는다. */
declare const __LITE_PAGES__: boolean;
