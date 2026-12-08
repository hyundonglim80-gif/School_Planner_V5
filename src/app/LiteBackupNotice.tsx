// SPL5(라이트) 첫 화면 '자료 백업' 안내 창 (P68 - PLAN 6장 'P68', 사용자가 정한 글·단추 그대로).
//   앱을 열 때마다 뜬다 - 바닥 '다시 보지 않기'를 체크하고 닫으면 이 기기에서 더는 뜨지 않는다(liteNotice).
//   껍데기 문 LiteRunners가 라이트에서만 나눠 받아 그린다 - SP5 앱 파일에는 없다. SP5를 쓰라는 글은 넣지 않는다(사용자).
//   ☁️ 드라이브 백업 켜기 = 백업 창 '백업' 탭의 드라이브 자동 백업 칸으로 · 📱 앱으로 설치 = 설치 창(아이폰은 홈 화면에 추가 안내) - 설치한 앱으로 열었으면 없다.
import { useState } from 'react';
import { openBackup } from '../features/backup/open';
import ModalShell from '../ui/ModalShell';
import { Glyph } from '../ui/Icon';
import { BTN_MAIN, BTN_SUB } from '../ui/buttons';
import { installApp, installWay, useInstall } from './install';
import { hideLiteNotice } from './liteNotice';
import { showToast } from './toast';

export default function LiteBackupNotice({ onClose }: { onClose: () => void }) {
  const [off, setOff] = useState(false);
  const { canPrompt, standalone } = useInstall();
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  const way = installWay({ canPrompt, standalone }, ua, typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints);

  /** 어떻게 닫든(확인·✕·ESC·바깥·백업 켜기) 체크했으면 이 기기에서 다시 뜨지 않는다 */
  const close = () => {
    if (off) hideLiteNotice();
    onClose();
  };
  const backup = () => {
    close();
    openBackup('backup', 'auto-backup');
  };
  const install = () => {
    if (way === 'ios') showToast("📱 아래 공유 단추 → '홈 화면에 추가'를 누르면 앱처럼 씁니다.", 8000);
    else void installApp();
  };

  return (
    <ModalShell
      isOpen
      onClose={close}
      onBackdropClose={close}
      width="sm"
      title="💾 자료 백업 안내"
      footer={
        <>
          <label data-lite-notice-off-row className="mr-auto flex items-center gap-1.5 text-xs font-bold text-slate-600 cursor-pointer">
            <input type="checkbox" data-lite-notice-off checked={off} onChange={(e) => setOff(e.target.checked)} className="cursor-pointer" />
            다시 보지 않기
          </label>
          <button type="button" data-lite-notice-ok onClick={close} className={`px-4 py-2 ${BTN_SUB} rounded-xl text-xs font-bold cursor-pointer`}>
            확인
          </button>
        </>
      }
    >
      <div data-lite-notice className="text-sm text-slate-700">
        <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed">
          <li>
            자료는 <b>이 기기(이 브라우저)에만</b> 저장됩니다.
          </li>
          <li>
            브라우저 자료를 지우거나 초기화하면 <b>자료도 사라집니다</b>.
          </li>
          <li>
            <b>앱으로 설치</b>해 쓰고, <b>드라이브 백업</b>을 해 두세요.
          </li>
        </ol>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" data-lite-notice-backup onClick={backup} className={`px-4 py-2 ${BTN_MAIN} rounded-xl text-xs font-bold cursor-pointer`}>
            <Glyph e="☁️" /> 드라이브 백업 켜기
          </button>
          {(way === 'prompt' || way === 'ios') && (
            <button type="button" data-lite-notice-install onClick={install} className={`px-4 py-2 ${BTN_SUB} rounded-xl text-xs font-bold cursor-pointer`}>
              <Glyph e="📱" /> 앱으로 설치
            </button>
          )}
        </div>
      </div>
    </ModalShell>
  );
}
