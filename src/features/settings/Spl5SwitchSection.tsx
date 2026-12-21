// 관리자 탭 맨 위 'SPL5 (라이트)' 켜기·끄기 (P104 12-21 사용자 '슈퍼계정(admin.schoolplanner)에서 SPL5를 활성/비활성을 선택할 수 있게 환경설정에 넣어줘').
//   슈퍼 관리자에게만 보인다(쓰기는 규칙이 슈퍼만 받는다 - 다른 관리자는 이 구역이 없다). 누르는 즉시 서버에 쓴다(저장 단추 없음).
//   값 = app/spl5Switch (각 기기는 다음에 앱을 열 때 서버 값을 읽는다).
import { useEffect, useRef } from 'react';
import { refreshSpl5, setSpl5Here, useSpl5On } from '../../app/spl5Switch';
import { showErrorToast, showToast } from '../../app/toast';
import { useIsSuperAdmin } from '../../data/admins';
import { writeSpl5Switch } from '../../data/appSwitchDoc';
import { useSession } from '../../data/session';
import { Section, ToggleRow } from './parts';

export default function Spl5SwitchSection() {
  const isSuper = useIsSuperAdmin();
  if (!isSuper) return null;
  return <Spl5Switch />;
}

function Spl5Switch() {
  const me = useSession((s) => s.user?.email) ?? '';
  const on = useSpl5On();
  // 두 번 누르기는 때로 막는다(쓰기가 끝날 때까지 막으면 끊긴 동안 끝없이 막힌다 - CLAUDE.md 2장)
  const lastAt = useRef(0);
  // 다른 기기에서 바꿨을 수 있다 - 이 구역을 열 때 한 번 더 읽는다
  useEffect(() => {
    void refreshSpl5(true);
  }, []);

  const change = (next: boolean) => {
    const now = Date.now();
    if (now - lastAt.current < 800) return;
    lastAt.current = now;
    const before = on;
    setSpl5Here(next);
    writeSpl5Switch(next, me).then(
      () =>
        showToast(next ? 'SPL5를 켰습니다 - 각 기기는 다음에 앱을 열 때부터 씁니다' : 'SPL5를 껐습니다 - SPL5를 쓰던 기기는 다음에 열 때 SP5로 넘어갑니다', 4000),
      (e) => {
        setSpl5Here(before);
        showErrorToast('SPL5 켜기·끄기를 바꾸지 못했습니다', e);
      },
    );
  };

  return (
    <Section id="spl5-switch" title="🌱 SPL5 (라이트)">
      <div data-spl5-switch={on ? 'on' : 'off'}>
        <ToggleRow
          id="spl5-on"
          label="SPL5 쓰기"
          hint={
            on
              ? "로그인 화면에 '로그인 없이 SPL5로 쓰기'가 보입니다 - 고른 기기는 그때부터 SPL5로 열립니다"
              : '맨 위 주소가 늘 SP5입니다 - SPL5를 쓰던 기기의 자료는 지우지 않고, 로그인하면 SP5로 옮길지 묻습니다'
          }
          checked={on}
          onChange={change}
        />
      </div>
    </Section>
  );
}
