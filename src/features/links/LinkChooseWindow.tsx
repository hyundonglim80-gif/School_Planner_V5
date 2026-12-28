// 🔗 연결 = 고르는 창 (12-28 사용자 - 환경설정 '연결을 누르면'이 '고르는 창'일 때, 창 'linkChoose' = { sid, id }).
//   새로 만들기 📝 새 메모 · 📌 새 일정 / 기존 것 연결 📌 일정 · 📝 메모 · 🏫 수업 - 누르면 이 창을 닫고 그 칸·연결 창을 연다(links/linkAdd).
//   그 자리에서 이을 수 없는 것은 내지 않는다(수업 → 수업 없음, 진도 차시 → 메모만 - newKindsFor · pickExistingTabs).
import { useContext } from 'react';
import { IN_POPUP, openWindow, type WindowProps } from '../../app/windows';
import { WindowSlotContext } from '../../ui/popout';
import { BTN_SUB } from '../../ui/buttons';
import { Glyph } from '../../ui/Icon';
import ModalShell, { ModalCloseButton } from '../../ui/ModalShell';
import { newKindsFor, openLinkNew, pickExistingTabs } from './linkAdd';
import { LINK_KIND_ICON, LINK_KIND_NAME } from './linkOps';
import { openLinker, type LinkerTab, type LinkWindowParams } from './open';
import { LinkTargetName } from './LinkToBar';

const BTN = `tap-area flex-1 min-w-[6.5rem] px-3 py-2.5 ${BTN_SUB} rounded-xl text-sm font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5`;

export default function LinkChooseWindow({ params, close, raise }: WindowProps<LinkWindowParams>) {
  const at = { sid: params.sid, id: params.id };
  // 먼저 열고 닫는다 - 새 창(↗·창 위치 '팝업창')을 가득 채운 이 창을 먼저 닫으면 그 새 창과 함께 사라진다.
  //   새 창 안에서 다음 칸이 분할 칸에 섰으면 이 창은 남긴다(닫으면 새 창이 닫히며 그 칸도 사라진다 - links/linkAdd 교훈)
  const fillsWindow = useContext(WindowSlotContext)?.fill ?? false;
  const go = (open: () => number | undefined) => {
    const opened = open();
    if (!fillsWindow || opened === IN_POPUP) close();
  };
  return (
    <ModalShell isOpen onClose={close} raise={raise} width="sm" title="🔗 연결" footer={<ModalCloseButton onClose={close} />}>
      <div data-link-choose={params.id} className="space-y-4">
        <p className="text-xs text-slate-500 truncate" data-link-choose-target>
          <LinkTargetName at={at} />
        </p>
        <section className="space-y-1.5">
          <h3 className="text-xs font-bold text-slate-600">새로 만들어 잇기</h3>
          <div className="flex flex-wrap gap-2">
            {newKindsFor(params.id).map((k) => (
              <button key={k} type="button" data-link-choose-new={k} onClick={() => go(() => openLinkNew(at, k))} className={BTN}>
                <Glyph e={LINK_KIND_ICON[k]} /> 새 {LINK_KIND_NAME[k]}
              </button>
            ))}
          </div>
        </section>
        <section className="space-y-1.5">
          <h3 className="text-xs font-bold text-slate-600">기존 것 골라 잇기</h3>
          <div className="flex flex-wrap gap-2">
            {pickExistingTabs(params.id).map((k: LinkerTab) => (
              <button key={k} type="button" data-link-choose-pick={k} onClick={() => go(() => openLinker({ ...at, tab: k }))} className={BTN}>
                <Glyph e={LINK_KIND_ICON[k]} /> {LINK_KIND_NAME[k]}
              </button>
            ))}
          </div>
        </section>
        <button
          type="button"
          data-link-choose-settings
          onClick={() => go(() => openWindow('settings', { tab: 'layout', section: 'linkFirst' }))}
          className="text-xs text-slate-500 hover:text-primary underline underline-offset-2 cursor-pointer"
        >
          <Glyph e="⚙" /> 연결을 누르면 먼저 열 것 바꾸기
        </button>
      </div>
    </ModalShell>
  );
}
