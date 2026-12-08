// '💾 백업 · 가져오기 · 보내기' 창 (P8-3 - MENU 2-3, V4 BackupModal·KeepImportModal·CalendarSyncModal·환경설정 가져오기를 한 창에).
// 탭: 백업(JSON·CSV·되살리기·드라이브 자동 백업) / 가져오기(구글 Keep) / 보내기(구글 캘린더·구글 시트) / 정리(첨부 모으기). 탭을 바꿔도 적던 것이 남게 숨기기만 한다.
import { useEffect, useRef, useState } from 'react';
import type { WindowProps } from '../../app/windows';
import ModalShell, { ModalCloseButton } from '../../ui/ModalShell';
import CalendarSyncSection from '../gcal/CalendarSyncSection';
import BackupTab from './BackupTab';
import type { BackupParams, BackupTabId } from './open';
import CollectSection from './CollectSection';
import KeepImportSection from './KeepImportSection';
import SheetsSection from './SheetsSection';
import { useTabTarget } from '../../app/keys';
import { glyphText } from '../../ui/glyphText';

const TABS: ReadonlyArray<{ id: BackupTabId; label: string }> = [
  { id: 'backup', label: '💾 백업' },
  { id: 'import', label: '📥 가져오기' },
  { id: 'send', label: '📤 보내기' },
  { id: 'tidy', label: '🧹 정리' },
];

export default function BackupWindow({ params, close, raise }: WindowProps<BackupParams | undefined>) {
  // 창 안 탭 단축키(P18-2) - 단축키 설정이 고르는 표시 + 키가 있으면 툴팁
  const tabTarget = useTabTarget();
  const [tab, setTab] = useState<BackupTabId>(params?.tab ?? 'backup');
  // 열린 창을 탭을 정해 다시 열면 그 탭으로 (단축키 '구글 캘린더로 보내기', 백업 탭에 넣은 Keep 파일 등).
  // 같은 탭으로 다시 열어도(그새 다른 탭을 눌렀어도) 넘어가게 탭 이름이 아니라 params를 견준다 - openWindow는 열 때마다 새 params
  const [asked, setAsked] = useState(params);
  if (params !== asked) {
    setAsked(params);
    if (params?.tab) setTab(params.tab);
  }
  // 구역을 정해 열면 그 구역을 내려 보인다(P68 - 드라이브 자동 백업 칸은 받기 칸 아래라 좁은 화면에서는 가려 있다)
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!params?.section) return;
    const id = window.setTimeout(() => boxRef.current?.querySelector(`[data-settings-section="${params.section}"]`)?.scrollIntoView({ block: 'center' }), 0);
    return () => window.clearTimeout(id);
  }, [params]);
  return (
    <ModalShell isOpen onClose={close} raise={raise} width="lg" title="💾 백업 · 가져오기 · 보내기" bare footer={<ModalCloseButton onClose={close} />}>
      <div ref={boxRef} data-backup-window={tab}>
        <div role="tablist" className="flex gap-1 px-4 pt-3 border-b border-slate-100 sticky top-0 bg-white z-10">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              data-backup-tab-btn={t.id}
              {...tabTarget('backup', t.id)}
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`px-3 py-2 -mb-px text-sm font-bold border-b-2 transition-colors cursor-pointer ${
                tab === t.id ? 'border-primary text-primary' : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              {glyphText(t.label)}
            </button>
          ))}
        </div>
        <div role="tabpanel" data-backup-panel="backup" hidden={tab !== 'backup'}>
          <BackupTab />
        </div>
        <div role="tabpanel" data-backup-panel="import" hidden={tab !== 'import'}>
          <KeepImportSection />
        </div>
        <div role="tabpanel" data-backup-panel="send" hidden={tab !== 'send'}>
          <CalendarSyncSection />
          <SheetsSection />
        </div>
        <div role="tabpanel" data-backup-panel="tidy" hidden={tab !== 'tidy'}>
          <CollectSection />
        </div>
      </div>
    </ModalShell>
  );
}
