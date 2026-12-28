// 환경설정 '앱' 탭 '💻 PC 파일 바로 열기' (P113-2 12-28 사용자 결정 카드 '도우미까지 만들기'). PC에서만 보인다(휴대폰에는 PC 파일이 없다).
//   ① 도우미 받기(압축 파일 - features/pcfile/helperZip) → ② 압축을 풀고 install.cmd → ③ 시험해 보기(sp5file:selftest - 도우미가 '잘 설치되었습니다' 창)
//   → ④ '이 PC에 도우미를 깔았습니다' 켜기(이 기기에만 - app/pcHelper, 브라우저는 깔렸는지 알 수 없다). 지우기는 윈도우 설정 > 앱.
import { useState } from 'react';
import { isWindowsPc, setPcHelper, usePcHelper } from '../../app/pcHelper';
import { noteExternalLaunch } from '../../app/pendingWritesGuard';
import { showErrorToast, showToast } from '../../app/toast';
import { PC_HELPER_TEST_URL } from '../../domain/pcFile';
import { BTN_SUB } from '../../ui/buttons';
import { Glyph } from '../../ui/Icon';
import { Section, ToggleRow } from './parts';

export default function PcHelperSection() {
  const on = usePcHelper();
  const [busy, setBusy] = useState(false);
  const windows = isWindowsPc();
  const download = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await (await import('../pcfile/helperZip')).downloadPcHelper();
      showToast('⬇ 도우미 압축 파일을 받았습니다. 압축을 모두 풀고 install.cmd를 두 번 누르세요.', 5000);
    } catch (e) {
      showErrorToast('도우미 파일을 만들지 못했습니다. 다시 눌러 주세요.', e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section
      id="pcHelper"
      title="💻 PC 파일 바로 열기"
      saved="device"
      desc="메모에 이은 PC 파일을 누르면 이 PC에서 바로 열고, PC 파일 연결에서 탐색기 창으로 찾아 잇습니다. 도우미가 없으면 위치만 복사합니다."
    >
      {!windows ? (
        <p data-pc-helper-state="other" className="text-xs text-slate-500">
          윈도우 PC에서만 씁니다.
        </p>
      ) : (
        <>
          <ol data-pc-helper-steps className="text-xs text-slate-600 space-y-1.5 list-decimal pl-4 mb-1">
            <li>
              <button
                type="button"
                data-pc-helper-download
                onClick={() => void download()}
                disabled={busy}
                className={`tap-area inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-60 ${BTN_SUB}`}
              >
                <Glyph e="⬇" /> 도우미 받기
              </button>
            </li>
            <li>받은 압축 파일을 모두 풀고 install.cmd를 두 번 누릅니다 (관리자 권한 없이 이 PC 사용자에게만).</li>
            <li>
              <a
                href={PC_HELPER_TEST_URL}
                data-pc-helper-test
                onClick={() => {
                  noteExternalLaunch();
                  showToast('💻 도우미 창이 뜨면 잘 깔린 것입니다. 크롬이 열기를 물으면 \'항상 허용\'에 체크하고 열기를 누르세요.', 6000);
                }}
                className={`tap-area inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${BTN_SUB}`}
              >
                <Glyph e="🧪" /> 시험해 보기
              </a>
            </li>
          </ol>
          <ToggleRow
            id="pcHelper"
            label="이 PC에 도우미를 깔았습니다"
            hint="켜면 PC 파일 줄을 누를 때 도우미로 열고, PC 파일 연결의 📂 찾아보기가 곧바로 탐색기 창을 엽니다. 지우기는 윈도우 설정 > 앱 > 설치된 앱."
            checked={on}
            onChange={(v) => setPcHelper(v)}
          />
          <p data-pc-helper-state={on ? 'on' : 'off'} className="text-2xs text-slate-500">
            문서·사진·소리·영상·압축 파일과 폴더만 엽니다. 프로그램·스크립트와 네트워크 위치는 열지 않습니다.
          </p>
        </>
      )}
    </Section>
  );
}
