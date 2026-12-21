// SPL5 켜기·끄기 서버 설정 쓰기 (P104 - 환경설정 관리자 탭 settings/Spl5SwitchSection에서만 받는다: 첫 화면 앱 프로그램 파일에 들지 않게).
//   읽기는 서버 SDK 없이 주소 하나로(app/spl5Switch - 로그인 전·SPL5도). 막는 것은 규칙 appSwitchesOk - 슈퍼만, 세 칸만.
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { SWITCH_DOC_ID } from '../app/spl5Switch';
import { db } from './firebase';

export async function writeSpl5Switch(on: boolean, me: string): Promise<void> {
  await setDoc(doc(db, 'sharedConfig', SWITCH_DOC_ID), { spl5On: on, by: me.trim().toLowerCase(), at: serverTimestamp() });
}
