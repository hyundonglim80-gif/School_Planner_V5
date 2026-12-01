// SPL5(라이트) 빌드에서 'firebase/messaging' 대신 실리는 것 (vite.config.ts alias - `--mode lite`).
// 서버 푸시 알림(함수가 보내는 알림)은 SP5 서버 기능이라 라이트에는 없다 - '되지 않는 브라우저'로 답하고, 토큰 받기는 던진다.
import { LiteNoServerError } from './firestore';

export const isSupported = (): Promise<boolean> => Promise.resolve(false);
export const getMessaging = () => {
  const e = new LiteNoServerError('getMessaging');
  console.error('[lite]', e.message);
  throw e;
};
export const getToken = (): Promise<never> => Promise.reject(new LiteNoServerError('getToken'));
export const deleteToken = (): Promise<boolean> => Promise.resolve(true);
