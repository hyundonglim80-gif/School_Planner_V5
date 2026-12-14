// ⚙️ 환경설정 창 (MENU 3-6, V4 components/SettingsModal.tsx). 탭: 보기 · 화면 배치(P59-1) · 알림 · 학교 · 단축키 · 앱 (+ 관리자 - 관리자 계정에만, P14-2 '개발자' → P33-1). 가져오기는 백업 창 탭(P8-3).
// 그 기능이 V5로 옮겨 오기 전에는 탭·칸을 숨긴다(빈 탭을 보이지 않는다) - 기능을 옮기는 세션이 아래 표의 ready를 켜고 칸을 더한다.
// 계정에 PC·휴대폰 따로 올라가는 값이 대부분이다(app/prefs). 휴지통 자동 비우기·드라이브 백업·교시 이름은 그 기능 창 안으로 옮겼다(MENU 3-7).
import { useRef, useState } from 'react';
import { useAskClose, type WindowProps } from '../../app/windows';
import { useIsAdmin } from '../../data/admins';
import { useSp5Pending } from '../../data/sp5Access';
import ModalShell, { ModalCloseButton } from '../../ui/ModalShell';
import AppTab from './AppTab';
import DevTab from './DevTab';
import NotifyTab from './NotifyTab';
import SchoolTab from './SchoolTab';
import ShortcutsTab from './ShortcutsTab';
import { requestShortcutRecord } from '../../app/shortcutRecord';
import type { AnyShortcutId } from '../../domain/shortcuts';
import ViewTab from './ViewTab';
import LayoutTab from './LayoutTab';
import { useTabTarget } from '../../app/keys';
import { SETTINGS_TABS as TABS, type SettingsTabId } from './tabs';
import { useFocusSection } from './focusSection';

export type { SettingsTabId };

/** section = 그 탭의 구역(`data-settings-section`)으로 굴리고 짚는다 (검색 '⚙️ 기능' - P89-7) */
export interface SettingsParams {
  tab?: SettingsTabId;
  focus?: AnyShortcutId;
  section?: string;
}

export default function SettingsWindow({ params, close, raise }: WindowProps<SettingsParams | undefined>) {
  // 창 안 탭 단축키(P18-2) - 단축키 설정이 고르는 표시 + 키가 있으면 툴팁
  const tabTarget = useTabTarget();
  const developer = useIsAdmin();
  // 기다리는 SP5 사용 신청 수 (P65 - 관리자 탭 이름 옆 점, 글은 탭 이름 그대로 - 단축키·점검이 '관리자'를 본다)
  const sp5Pending = useSp5Pending((s) => s.count);
  const shownTabs = TABS.filter((t) => t.ready && (!t.dev || developer));
  const first = shownTabs.find((t) => t.id === params?.tab)?.id ?? 'view';
  const [tab, setTab] = useState<SettingsTabId>(first);
  // 열려 있는 창을 탭을 정해 다시 열면(창 안 탭 단축키 P18-2·단축키 설정 끝 등) 그 탭으로.
  // 같은 탭으로 다시 열어도(그새 다른 탭을 눌렀어도) 넘어가게 탭 이름이 아니라 params를 견준다(BackupWindow 본보기)
  const [asked, setAsked] = useState(params);
  if (params !== asked) {
    setAsked(params);
    if (shownTabs.some((t) => t.id === params?.tab)) setTab(params!.tab!);
  }
  const askClose = useAskClose(close);
  const rootRef = useRef<HTMLDivElement>(null);
  useFocusSection(rootRef, tab, params?.section, params);

  return (
    <ModalShell
      isOpen
      onClose={askClose}
      raise={raise}
      width="lg"
      title="⚙️ 환경설정"
      bare
      // 모든 탭이 누르는 즉시 바뀐다(단축키도 P28-1부터) - 저장 단추가 없다
      footer={<ModalCloseButton onClose={askClose} />}
    >
      <div data-settings-window ref={rootRef}>
        <div role="tablist" className="flex gap-1 px-4 pt-3 border-b border-slate-100 sticky top-0 bg-white z-10">
          {shownTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              data-settings-tab={t.id}
              {...tabTarget('settings', t.id)}
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`px-2 sm:px-3 py-2 -mb-px text-sm font-bold whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                tab === t.id ? 'border-primary text-primary' : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              {t.label}
              {t.id === 'dev' && sp5Pending > 0 && (
                <span
                  data-sp5-pending-dot={sp5Pending}
                  role="img"
                  aria-label={`기다리는 SP5 사용 신청 ${sp5Pending}건`}
                  title={`기다리는 SP5 사용 신청 ${sp5Pending}건`}
                  className="ml-1 inline-block size-2 rounded-full bg-red-500 align-middle"
                />
              )}
            </button>
          ))}
        </div>
        {/* 탭을 바꿔도 펴 둔 것·스크롤이 남게 숨기기만 한다 */}
        <div role="tabpanel" data-settings-panel="view" hidden={tab !== 'view'}>
          <ViewTab />
        </div>
        <div role="tabpanel" data-settings-panel="layout" hidden={tab !== 'layout'}>
          <LayoutTab />
        </div>
        <div role="tabpanel" data-settings-panel="notify" hidden={tab !== 'notify'}>
          <NotifyTab />
        </div>
        <div role="tabpanel" data-settings-panel="school" hidden={tab !== 'school'}>
          <SchoolTab />
        </div>
        <div role="tabpanel" data-settings-panel="shortcuts" hidden={tab !== 'shortcuts'}>
          <ShortcutsTab
            focusId={params?.focus}
            focusToken={params}
            onStartRecord={() => {
              // 고르는 동안 메뉴를 찾아 들어가야 하니 창을 닫는다(팝업창이면 큰 창이 띠를 띄운다)
              close();
              requestShortcutRecord();
            }}
            onChangeKey={(id) => {
              // 이 창 안이면 창은 그대로 두고 띠가 키만 받는다. 팝업창이면 큰 창이 받는다 - 이 팝업창은 닫는다(끝나면 다시 연다)
              if (requestShortcutRecord(id)) close();
            }}
          />
        </div>
        <div role="tabpanel" data-settings-panel="app" hidden={tab !== 'app'}>
          <AppTab />
        </div>
        {/* 관리자 탭은 볼 때만 그린다 - 오류 기록을 그때 읽는다(고치던 것이 없다) */}
        {developer && tab === 'dev' && (
          <div role="tabpanel" data-settings-panel="dev">
            <DevTab />
          </div>
        )}
      </div>
    </ModalShell>
  );
}
