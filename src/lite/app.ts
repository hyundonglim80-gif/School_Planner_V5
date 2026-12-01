// SPL5(라이트) 빌드에서 'firebase/app' 대신 실리는 것 (vite.config.ts alias - `--mode lite`). 앱 만들기는 빈 모양 - 서버에 닿지 않는다.
export const initializeApp = (_config?: unknown, name?: string) => ({ lite: true, name: name ?? '[DEFAULT]' });
export const deleteApp = (): Promise<void> => Promise.resolve();
