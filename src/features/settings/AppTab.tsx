// 환경설정 '앱' 탭 (MENU 3-6): 초기화(P33-2) · 앱으로 설치 · 💻 PC 파일 바로 열기 도우미(P113-2 - PC만) · 이 기기 사본 다시 받기(P2-2 - SPL5는 이 기기 자료·SP5로 옮기기 LiteDataSections) · 빌드 번호 · ⚠️ 위험 구역(P88 전체 초기화·탈퇴).
import { lazy, Suspense, useState } from 'react';
import ResetSection from './ResetSection';
import { installApp, useInstall } from '../../app/install';
import { showErrorToast, showToast } from '../../app/toast';
import { useMirror } from '../../data/mirror/store';
import { resetMirror } from '../../data/mirror/sync';
import { Section, ToggleRow } from './parts';
import { setScreenPref, useScreenPrefs } from '../../app/screenPrefs';
import { Glyph } from '../../ui/Icon';
import { LITE } from '../../data/lite';
import { openWindow } from '../../app/windows';
import { BTN_DANGER } from '../../ui/buttons';
import { detectDeviceKind } from '../../app/deviceKind';
import PcHelperSection from './PcHelperSection';

// SPL5(라이트)의 자료 구역 (P66-2·3) - 라이트에서만 나눠 받는다(SP5 앱 파일에 라이트 글·모듈이 남지 않게)
const LiteDataSections = /* @__PURE__ */ lazy(() => import('./LiteDataSections'));

/** 이 기기 사본: 어디에 두나(IndexedDB / 메모리로만)·몇 개 - 다시 받기 */
function MirrorSection() {
  const persisted = useMirror((s) => s.persisted);
  const count = useMirror((s) => Object.values(s.colls).reduce((n, c) => n + Object.keys(c.docs).length, 0));
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await resetMirror();
      showToast('🔄 이 기기 사본을 지우고 서버에서 다시 받습니다.');
    } catch (e) {
      showErrorToast('이 기기 사본을 지우지 못했습니다. 다른 탭을 닫고 다시 해 주세요.', e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section
      id="mirror"
      title="이 기기 사본"
      desc="화면이 서버와 다르게 보이면 다시 받으세요(지워지는 것은 이 기기 사본뿐입니다)."
    >
      <p data-mirror-state={persisted ?? 'none'} className="text-xs text-slate-500 mb-2">
        {persisted === 'memory'
          ? '⚠️ 이 브라우저가 사본 저장을 막아 메모리로만 받고 있습니다(서버 자료는 그대로 들어옵니다).'
          : persisted === 'disk'
            ? '이 기기에 담아 두고 있습니다.'
            : '준비하는 중…'}{' '}
        <span data-mirror-count={count}>({count}개)</span>
      </p>
      <button
        type="button"
        data-mirror-reset
        disabled={busy}
        onClick={() => void run()}
        className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-50"
      >
        <Glyph e="🔄" /> 이 기기 사본 다시 받기
      </button>
    </Section>
  );
}

/**
 * ⚠️ 위험 구역 (P88 - 앱 탭 맨 아래, 붉은 테). 계정 칸(머리줄 사진) 메뉴에는 넣지 않는다 - 실수로 누르지 않게.
 * 🧹 전체 초기화(P88-1) · 🚪 탈퇴(P88-2 - SP5만) - SPL5는 이 기기 자료만, 서버 계정이 없어 탈퇴할 것이 없다.
 */
function DangerSection() {
  return (
    <div data-settings-section="danger" className="mx-5 my-4 rounded-xl border-2 border-red-200 px-4 py-3 scroll-mt-12">
      <h3 className="text-sm font-black text-red-700">
        <Glyph e="⚠️" /> 위험 구역
      </h3>
      <p className="mt-0.5 mb-2 text-xs text-slate-500">되돌릴 수 없습니다 - 창에서 먼저 백업 파일을 받으세요.</p>
      <button
        type="button"
        data-open-full-reset
        onClick={() => openWindow('fullReset')}
        className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${BTN_DANGER}`}
      >
        <Glyph e="🧹" /> 전체 초기화
      </button>
      {!LITE && (
        <button
          type="button"
          data-open-leave
          onClick={() => openWindow('leaveAccount')}
          className={`ml-2 inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${BTN_DANGER}`}
        >
          <Glyph e="🚪" /> 탈퇴
        </button>
      )}
      {LITE && <p className="mt-2 text-xs text-slate-500">SPL5는 서버에 계정이 없어 탈퇴할 것이 없습니다 - 전체 초기화로 이 기기 자료를 지웁니다.</p>}
    </div>
  );
}

export default function AppTab() {
  const { canPrompt, standalone } = useInstall();
  const buildId = useScreenPrefs((s) => s.buildId);
  return (
    <div>
      <ResetSection />
      <Section
        id="install"
        title="앱으로 설치"
        desc="주소창 없이 열리고, 홈 화면·바탕화면 아이콘으로 바로 엽니다."
      >
        <button
          type="button"
          data-install-pwa={canPrompt ? 'ready' : 'guide'}
          onClick={() => void installApp()}
          className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg text-xs font-bold text-slate-700 cursor-pointer"
        >
          <Glyph e="📱" /> 앱으로 설치
        </button>
        {standalone && <p className="text-xs text-emerald-600 font-bold mt-2">지금 설치한 앱으로 열려 있습니다.</p>}
      </Section>
      {detectDeviceKind() === 'pc' && <PcHelperSection />}
      {LITE ? (
        <Suspense fallback={null}>
          <LiteDataSections />
        </Suspense>
      ) : (
        <MirrorSection />
      )}
      <Section id="build" title="빌드 번호" desc="문제를 알릴 때 이 번호를 함께 적어 주세요.">
        <code data-settings-build className="text-sm font-bold text-slate-700">
          {__BUILD_ID__}
        </code>
        {/* P59-3 - 화면 오른쪽 아래 작은 글(주간 일요일 칸 + 단추와 겹쳐 보였다) */}
        <ToggleRow
          id="buildId"
          option="buildId"
          saved="split"
          label="화면 오른쪽 아래에도 보이기"
          checked={buildId}
          onChange={(v) => setScreenPref('buildId', v)}
        />
      </Section>
      <DangerSection />
    </div>
  );
}
