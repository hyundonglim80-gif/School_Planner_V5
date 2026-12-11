// SPL5 옛 깃허브 페이지 주소의 '주소가 바뀌었습니다' 안내 창 (P84 12-11 - SPL5는 SP5 사이트 https://schoolplanner-v5.web.app 로 옮겼다, PLAN 5장 'P84 정한 것').
//   옛 깃허브 페이지 판(LITE_PAGES)에서만 앱을 열 때마다 뜬다 - 그 주소의 자료는 그 주소의 브라우저 저장소에만 있어 새 주소로 저절로 가지 않는다.
//   💾 옮길 파일 받기(이 기기 자료 전체) → 새 주소에서 ⋮ → 💾 백업 · 가져오기 · 보내기 → '백업 파일로 되살리기'. 껍데기 문 LiteRunners가 나눠 받는다.
import { useState } from 'react';
import { downloadLiteMoveFile } from '../features/settings/liteMoveFile';
import { usePersonalSpaceId } from '../data/session';
import ModalShell from '../ui/ModalShell';
import { Glyph } from '../ui/Icon';
import { BTN_MAIN, BTN_SUB } from '../ui/buttons';
import { SP5_SITE } from './appRoute';

export default function LitePagesMoved({ onClose }: { onClose: () => void }) {
  const sid = usePersonalSpaceId();
  const [busy, setBusy] = useState(false);
  const download = async () => {
    if (!sid || busy) return;
    setBusy(true);
    await downloadLiteMoveFile(sid, 'SPL5_새_주소로_옮길_자료');
    setBusy(false);
  };
  return (
    <ModalShell
      isOpen
      onClose={onClose}
      onBackdropClose={onClose}
      width="sm"
      title="📢 SPL5 주소가 바뀌었습니다"
      footer={
        <button type="button" data-lite-moved-ok onClick={onClose} className={`px-4 py-2 ${BTN_SUB} rounded-xl text-xs font-bold cursor-pointer`}>
          확인
        </button>
      }
    >
      <div data-lite-moved className="text-sm text-slate-700">
        <p>
          SPL5는 이제{' '}
          <a data-lite-moved-site href={SP5_SITE} target="_blank" rel="noopener noreferrer" className="font-bold text-primary underline">
            schoolplanner-v5.web.app
          </a>{' '}
          에서 엽니다. 이 주소는 더 고쳐지지 않습니다.
        </p>
        <ol className="mt-3 list-decimal pl-5 space-y-1.5 leading-relaxed">
          <li>
            이 주소에 적은 자료는 <b>새 주소로 저절로 옮겨지지 않습니다</b>.
          </li>
          <li>
            아래 <b>옮길 파일 받기</b>로 자료 파일을 받습니다.
          </li>
          <li>
            새 주소에서 ⋮ 메뉴 → <b>💾 백업 · 가져오기 · 보내기</b> → <b>백업 파일로 되살리기</b>에 그 파일을 넣습니다.
          </li>
        </ol>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" data-lite-moved-file disabled={busy} onClick={() => void download()} className={`px-4 py-2 ${BTN_MAIN} rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50`}>
            <Glyph e="💾" /> 옮길 파일 받기
          </button>
          <a href={SP5_SITE} target="_blank" rel="noopener noreferrer" className={`px-4 py-2 ${BTN_SUB} rounded-xl text-xs font-bold cursor-pointer`}>
            <Glyph e="🌐" /> 새 주소 열기
          </a>
        </div>
      </div>
    </ModalShell>
  );
}
