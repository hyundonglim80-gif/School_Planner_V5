// SPL5 처음 여는 기기 '어떻게 시작할까요?' 창 (P89-1 - PLAN 5장 'P89 정한 것' ⓑ).
//   새 기기는 늘 SPL5가 열린다(index.html 첫 글) - SP5 승인을 받은 선생님이 새 휴대폰으로 와도 빈 화면 + 백업 안내 창부터 보여
//   '자료가 사라졌다'로 읽혔다. 그 기기에서 처음 한 번만 두 길을 보인다: 로그인 없이 시작(SPL5) / SP5 계정으로 로그인(/?sp5).
//   껍데기 문 LiteRunners가 SPL5 자료가 없는 기기에서만 나눠 받아 그린다 - 어떻게 닫든(단추·✕·ESC·바깥) 고른 것으로 친다(liteWelcome).
import ModalShell from '../ui/ModalShell';
import { Glyph } from '../ui/Icon';
import { SP5_LOGIN_URL } from './appRoute';
import { markLiteWelcomeDone } from './liteWelcome';

const CHOICE = 'flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left cursor-pointer transition-colors';

export default function LiteWelcome({ onStart }: { onStart: () => void }) {
  const start = () => {
    markLiteWelcomeDone();
    onStart();
  };
  return (
    <ModalShell isOpen onClose={start} onBackdropClose={start} width="sm" title="어떻게 시작할까요?">
      <div data-lite-welcome className="space-y-3 text-sm text-slate-700">
        <button
          type="button"
          data-lite-welcome-start
          autoFocus
          onClick={start}
          className={`${CHOICE} border-primary/40 bg-primary/5 hover:bg-primary/10`}
        >
          <Glyph e="✨" className="mt-0.5 shrink-0 text-lg text-primary" />
          <span className="min-w-0">
            <b className="block text-base text-slate-800">처음 써 봐요</b>
            <span className="block text-xs text-slate-500">로그인 없이 바로 시작 · 무료 - 자료는 이 기기(이 브라우저)에만 저장됩니다.</span>
          </span>
        </button>
        <a data-lite-welcome-sp5 href={SP5_LOGIN_URL} onClick={markLiteWelcomeDone} className={`${CHOICE} border-slate-200 bg-white hover:bg-slate-50 no-underline`}>
          <Glyph e="🔑" className="mt-0.5 shrink-0 text-lg text-slate-600" />
          <span className="min-w-0">
            <b className="block text-base text-slate-800">SP5 계정이 있어요</b>
            <span className="block text-xs text-slate-500">관리자 승인을 받은 구글 계정으로 로그인 - 학교·집·휴대폰 어디서나 같은 자료</span>
          </span>
        </a>
        <p className="text-xs text-slate-500">SP5는 나중에 신청해도 됩니다. 이 기기에 적은 것은 그때 옮길 수 있습니다.</p>
      </div>
    </ModalShell>
  );
}
