// SP5 첫 화면 '이 기기의 SPL5 자료' 안내 창 (P89-2 - PLAN 5장 'P89 정한 것' ⓒ).
//   SPL5로 쓰다가 SP5 승인을 받아 들어온 기기 - 전에는 SPL5에서 옮길 파일 받기 → SP5 로그인 → 백업 창 되살리기 세 단계였다.
//   이 기기에 SPL5 자료가 있으면 한 번: [옮기기] / [나중에] / [옮기지 않기] (그 계정·그 기기에 기억 - app/liteMoveAsk).
//   껍데기 몫 ServerRunners가 SP5에서만, 이 기기에 SPL5 사본이 있을 때만 나눠 받아 그린다. 읽을 자료가 없으면 아무것도 그리지 않고 닫는다.
import { useEffect, useState } from 'react';
import ModalShell from '../ui/ModalShell';
import { Glyph } from '../ui/Icon';
import { BTN_MAIN, BTN_SUB } from '../ui/buttons';
import type { BackupFile } from '../domain/backup';
import { moveLiteToSp5, readLiteToMove } from '../features/backup/liteMove';
import { rememberLiteMove } from './liteMoveAsk';
import { showErrorToast, showToast, ShownError } from './toast';

export default function LiteMoveOffer({ uid, sid, onClose }: { uid: string; sid: string; onClose: () => void }) {
  const [found, setFound] = useState<{ file: BackupFile; text: string } | null>(null);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    let live = true;
    void readLiteToMove().then((got) => {
      if (!live) return;
      if (got) setFound(got);
      else onClose();
    });
    return () => {
      live = false;
    };
  }, [onClose]);

  if (!found) return null;

  const later = () => {
    if (!busy) onClose();
  };
  const no = () => {
    rememberLiteMove(uid, 'no');
    showToast("나중에 옮기려면 ⋮ → 💾 백업 · 가져오기 · 보내기의 '이 기기의 SPL5 자료'에서 옮깁니다.", 6000);
    onClose();
  };
  const move = async () => {
    setBusy('옮기는 중…');
    try {
      const text = await moveLiteToSp5(sid, found.file, (done, total) => setBusy(`옮기는 중… (${done}/${total})`));
      rememberLiteMove(uid, 'done');
      showToast(`📤 SPL5 자료를 SP5로 옮겼습니다 - ${text}`, 6000);
      onClose();
    } catch (e) {
      if (!(e instanceof ShownError)) showErrorToast('SPL5 자료를 옮기지 못했습니다. 인터넷을 확인하고 다시 해 주세요.', e);
      setBusy('');
    }
  };

  return (
    <ModalShell
      isOpen
      onClose={later}
      onBackdropClose={later}
      width="sm"
      title="📤 이 기기의 SPL5 자료"
      footer={
        <>
          <button type="button" data-lite-move-no disabled={!!busy} onClick={no} className="mr-auto text-xs font-bold text-slate-500 hover:text-slate-700 disabled:opacity-50 cursor-pointer">
            옮기지 않기
          </button>
          <button type="button" data-lite-move-later disabled={!!busy} onClick={later} className={`px-4 py-2 ${BTN_SUB} rounded-xl text-xs font-bold disabled:opacity-50 cursor-pointer`}>
            나중에
          </button>
          <button type="button" data-lite-move-go disabled={!!busy} onClick={() => void move()} className={`px-4 py-2 ${BTN_MAIN} rounded-xl text-xs font-bold disabled:opacity-50 cursor-pointer`}>
            <Glyph e="📤" /> 옮기기
          </button>
        </>
      }
    >
      <div data-lite-move className="space-y-2 text-sm text-slate-700">
        <p>이 기기에서 로그인 없이(SPL5) 쓴 자료가 있습니다.</p>
        <p data-lite-move-count className="font-bold text-slate-800">
          {found.text}
        </p>
        <p>SP5 개인 공간으로 옮길까요?</p>
        <p className="text-xs text-slate-500">SPL5 자료는 이 기기에 그대로 남고, SP5에 이미 있는 것은 덮지 않습니다.</p>
        {busy && (
          <p data-lite-move-busy className="text-xs text-slate-500">
            {busy}
          </p>
        )}
      </div>
    </ModalShell>
  );
}
