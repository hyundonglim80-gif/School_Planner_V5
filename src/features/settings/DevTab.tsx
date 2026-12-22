// 환경설정 '관리자' 탭 (P14-2 '개발자' → P33-1 '관리자' - 관리자 계정에만, data/admins `useIsAdmin`):
// SPL5 켜기·끄기 = Spl5SwitchSection(P105 - 슈퍼만) · SP5 사용 권한 = Sp5AccessSection(P65 - 맨 위: 기다리는 신청) · 사용자 보기·차단 = UsersSection(P111) · 관리자 계정 = AdminsSection(P33-1) · 공휴일 받기 = DevHolidaysSection(P14-3) · 오류 기록 = DevErrorsSection.
import { LITE } from '../../data/lite';
import AdminsSection from './AdminsSection';
import DevErrorsSection from './DevErrorsSection';
import DevHolidaysSection from './DevHolidaysSection';
import Sp5AccessSection from './Sp5AccessSection';
import Spl5SwitchSection from './Spl5SwitchSection';
import UsersSection from './UsersSection';

export default function DevTab() {
  return (
    <div data-dev-tab>
      <Spl5SwitchSection />
      <Sp5AccessSection />
      {/* SPL5 앱 파일에는 싣지 않는다 - 함수 주소가 실리면 lite-check가 막는다(라이트에는 관리자가 없다) */}
      {!LITE && <UsersSection />}
      <AdminsSection />
      <DevHolidaysSection />
      <DevErrorsSection />
    </div>
  );
}
