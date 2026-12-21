// SPL5(라이트) 앱 탭의 자료 구역 (P66-2 '이 기기 자료' · P66-3 지키기·SP5로 옮기기 - PLAN 5장 'P65·P66 정한 것').
// 앱 탭(AppTab)이 라이트에서만 나눠 받는다 - 정적으로 부르면 SP5 앱 파일에 라이트 글·모듈이 남는다(죽은 갈래를 걷기 전에 조각을 나눈다).
//   - 이 기기 자료: 어디에(기기 저장소/메모리로만)·몇 개 + 브라우저가 지켜 주나(data/storageKeep) - 다시 받을 서버가 없어 '다시 받기' 단추가 없다.
//   - SP5로 옮기기: 옮길 파일 받기(이 기기 자료 전체 백업 파일) + SP5 로그인·사용 신청(같은 사이트 맨 위 '?sp5' - P84, 거기서 구글 로그인 → 권한이 있으면 SP5 · 없으면 신청).
//     SP5 백업 창 '되살리기'에 넣으면 묻지 않고 개인 공간으로 들어간다(domain/backup isLiteMove).
//     P89-2부터 같은 기기면 파일이 없어도 된다 - SP5에 들어가면 SP5가 이 기기 SPL5 사본을 읽어 옮길지 묻는다(app/LiteMoveOffer). 파일은 다른 기기·사진까지 옮길 때.
import { useState } from 'react';
import { SP5_LOGIN_URL } from '../../app/appRoute';
import { showToast } from '../../app/toast';
import { LITE_PAGES } from '../../data/lite';
import { useMirror } from '../../data/mirror/store';
import { usePersonalSpaceId } from '../../data/session';
import { requestStorageKeep, useStorageKeep } from '../../data/storageKeep';
import { SP5_APPROVAL } from '../../domain/appSwitches';
import { BTN_SUB } from '../../ui/buttons';
import { Glyph } from '../../ui/Icon';
import { downloadLiteMoveFile } from './liteMoveFile';
import { Section } from './parts';

const BTN = `inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50 ${BTN_SUB}`;

/** 브라우저가 이 자료를 지켜 주나 */
function StorageKeepLine() {
  const keep = useStorageKeep((s) => s.state);
  const ask = async () => {
    const next = await requestStorageKeep();
    showToast(next === 'kept' ? '🛡️ 이제 브라우저가 이 자료를 지켜 줍니다.' : '브라우저가 아직 허락하지 않았습니다. 앱으로 설치하면 대개 지켜 줍니다.');
  };
  if (!keep) return null;
  return (
    <p data-storage-keep={keep} className="text-xs text-slate-500 mt-1">
      {keep === 'kept'
        ? '🛡️ 저장 공간이 모자라도 브라우저가 지우지 않습니다.'
        : keep === 'not'
          ? '⚠️ 저장 공간이 모자라면 브라우저가 지울 수 있습니다 - 앱으로 설치하면 대개 지켜 줍니다.'
          : '⚠️ 이 브라우저는 자료 지키기를 받지 않습니다 - 백업 파일을 자주 받아 두세요.'}
      {keep === 'not' && (
        <button type="button" data-storage-keep-ask onClick={() => void ask()} className={`ml-2 px-2 py-0.5 rounded-lg text-xs font-bold cursor-pointer ${BTN_SUB}`}>
          다시 요청
        </button>
      )}
    </p>
  );
}

function Sp5MoveSection() {
  const sid = usePersonalSpaceId();
  const [busy, setBusy] = useState(false);
  const download = async () => {
    if (!sid || busy) return;
    setBusy(true);
    await downloadLiteMoveFile(sid, 'SPL5_SP5로_옮길_자료');
    setBusy(false);
  };
  // 같은 사이트면 그 자리에서 SP5 로그인으로(권한이 있으면 그때부터 이 기기는 SP5) · 옛 깃허브 페이지 판은 SP5 사이트를 새 창에
  const away = LITE_PAGES ? { target: '_blank', rel: 'noopener noreferrer' } : {};
  return (
    <Section id="sp5-move" title="📤 SP5로 옮기기" desc="SP5는 관리자가 승인한 계정으로 씁니다 - 서버에 저장해 여러 기기에서 봅니다.">
      <div className="flex flex-wrap gap-2">
        <a data-sp5-apply href={SP5_LOGIN_URL} {...away} className={BTN}>
          <Glyph e="🙋" /> SP5 로그인{SP5_APPROVAL ? ' · 사용 신청' : ''}
        </a>
        <button type="button" data-sp5-move disabled={busy} onClick={() => void download()} className={BTN}>
          <Glyph e="💾" /> 옮길 파일 받기
        </button>
      </div>
      <p data-sp5-move-how className="text-xs text-slate-500 mt-2">
        {LITE_PAGES
          ? "파일을 먼저 받아 두세요. SP5에 들어가면 백업 창 '백업 파일로 되살리기'에 이 파일을 넣습니다."
          : "이 기기에서 SP5에 들어가면 SP5가 이 자료를 옮길지 묻습니다. 다른 기기로 옮길 때는 파일을 받아 SP5 백업 창 '백업 파일로 되살리기'에 넣습니다."}
      </p>
    </Section>
  );
}

export default function LiteDataSections() {
  const persisted = useMirror((s) => s.persisted);
  const count = useMirror((s) => Object.values(s.colls).reduce((n, c) => n + Object.keys(c.docs).length, 0));
  return (
    <>
      <Section id="mirror" title="이 기기 자료">
        <p data-mirror-state={persisted ?? 'none'} className="text-xs text-slate-500">
          {persisted === 'memory'
            ? '⚠️ 이 브라우저가 저장을 막아 창을 닫으면 적은 것이 사라집니다. 보통 창으로 열어 주세요.'
            : persisted === 'disk'
              ? '이 기기에만 담아 두고 있습니다.'
              : '준비하는 중…'}{' '}
          <span data-mirror-count={count}>({count}개)</span>
        </p>
        <StorageKeepLine />
      </Section>
      <Sp5MoveSection />
    </>
  );
}
