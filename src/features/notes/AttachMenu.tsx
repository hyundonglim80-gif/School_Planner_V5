// 메모 쓰는 칸 '📎 파일' 단추와 고르는 판 (12-28 사용자 - '파일 첨부'를 '파일'로, 잇는 방식을 고르게).
//   ⬆ 기기에서 올리기 = 예전 '파일 첨부' 그대로(구글 드라이브 School_Planner 폴더에 사본을 올린다 - 끌어다 놓기·Ctrl+V도 같은 길)
//   ☁ 구글 드라이브에서 고르기 = 드라이브의 원본을 그대로 잇는다(올리지 않는다 - 공유는 드라이브 설정대로, 휴지통을 비워도 지우지 않는다)
//   🌐 웹 주소(URL) = 주소를 적어 잇는다(UrlLinkForm - 칸 아래 줄)
//   💻 PC 파일 연결 = 윈도우 파일의 위치(C:\…)만 잇는다(PcPathForm - P113-2 사용자 결정 카드 '도우미까지 만들기'). 윈도우 PC·개인 공간에서만 줄이 보인다
//     (그룹 동료의 PC에는 그 파일이 없다). 누르면 위치 복사 + 도우미를 깐 PC는 곧바로 열기(features/pcfile/pcOpen).
//   잇는 방식을 더하려면 판에 줄 하나를 더한다.
//   판은 흐름 밖에 겹쳐 뜬다(라벨 고르기 판과 같다 - labels/LabelPicker): 바깥 누르기·ESC = 판만 닫기(쓰는 칸은 그대로).
//   파일 칸(input)은 판 밖에 늘 두고 판의 '기기에서 올리기'는 그 칸의 label - 점검·단축키가 판을 열지 않고 파일을 넣는다.
//   📎 단추는 판을 여는 단추라 단축키로 고르지 않는다(app/shortcutRecord OPENER) - 판 안의 줄 셋을 고른다(숨은 판이어도 그 줄을 누른다).
import { useEffect, useId, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactNode } from 'react';
import { showErrorToast, showToast } from '../../app/toast';
import { makeLinkAttachment, makePcAttachment, normalizeWebUrl, urlLinkName } from '../../domain/attachments';
import { newPickToken, normalizePcPath, pcPickUrl, pickClipPath } from '../../domain/pcPath';
import { launchPcHelper } from '../pcfile/pcOpen';
import { setPcHelper, usePcHelper } from '../../app/pcHelper';
import { openWindow } from '../../app/windows';
import { GoogleAuthError, withGoogleToken } from '../../data/google/token';
import type { Attachment } from '../../data/types';
import { BTN_SUB } from '../../ui/buttons';
import { listKeyOf } from '../../ui/listKeys';
import { Glyph } from '../../ui/Icon';

type Uploading = 'files' | 'paste' | 'pen' | null;

interface Props {
  uploading: Uploading;
  /** ⬆ 기기에서 올리기 - 고른 파일 */
  onPickFiles: (e: ChangeEvent<HTMLInputElement>) => void;
  /** 연결한 것(드라이브에서 고른 원본)을 칸에 더한다 */
  onAddLinks: (atts: Attachment[]) => void;
  /** 🌐 웹 주소 - 칸 아래에 주소 적는 줄을 연다 */
  onOpenUrl: () => void;
  /** 💻 PC 파일 연결 - 칸 아래에 위치 적는 줄을 연다 (없으면 그 줄을 보이지 않는다 - 윈도우 PC·개인 공간만) */
  onOpenPc?: () => void;
}

const ITEM = 'w-full flex items-start gap-2.5 px-3 py-2 rounded-lg text-left hover:bg-slate-100 focus:bg-slate-100 focus:outline-none cursor-pointer';

/** 판 한 줄의 글 - 이름(aria-label·단축키 이름)과 풀이(aria-describedby)를 나눠 둔다 */
function ItemText({ title, sub, subId }: { title: ReactNode; sub: string; subId: string }) {
  return (
    <span className="min-w-0">
      <span className="block text-xs font-bold text-slate-800">{title}</span>
      <span id={subId} className="block text-2xs text-slate-500">
        {sub}
      </span>
    </span>
  );
}

export default function AttachMenu({ uploading, onPickFiles, onAddLinks, onOpenUrl, onOpenPc }: Props) {
  const [open, setOpen] = useState(false);
  const [drivePicking, setDrivePicking] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const inputId = useId();
  const busy = !!uploading || drivePicking;

  const close = (back: boolean) => {
    setOpen(false);
    if (back) openRef.current?.focus();
  };

  // 바깥을 누르면 닫는다 (초점은 누른 곳에 둔다)
  useEffect(() => {
    if (!open) return;
    const doc = rootRef.current?.ownerDocument ?? document;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    doc.addEventListener('mousedown', onDown);
    return () => doc.removeEventListener('mousedown', onDown);
  }, [open]);

  // 열면 첫 줄에 초점 - 판 안의 ESC를 판이 받고, 키보드로는 곧바로 ↑↓·Enter
  useEffect(() => {
    if (!open) return;
    popRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true });
    popRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [open]);

  /** ESC = 판만 닫는다 (쓰는 칸 전체 닫기로 번지지 않게) · ↑↓ = 줄 옮기기 */
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!open || e.nativeEvent.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close(true);
      return;
    }
    const move = listKeyOf(e.key);
    if (move !== 'next' && move !== 'prev') return;
    const rows = [...(popRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    if (rows.length === 0) return;
    e.preventDefault();
    const at = rows.indexOf(document.activeElement as HTMLElement);
    rows[(at + (move === 'next' ? 1 : rows.length - 1)) % rows.length]?.focus();
  };

  /** ☁ 구글 드라이브에서 고르기 - 토큰을 먼저(방금 누른 때라야 로그인 창이 열린다), 선택창은 그다음 나눠 받는다 */
  const pickDrive = async () => {
    close(false);
    if (drivePicking) return;
    setDrivePicking(true);
    try {
      const picked = await withGoogleToken('드라이브에서 파일을 고르려면', async (token) => (await import('../../data/google/picker')).pickDriveFiles(token));
      if (picked.length === 0) return;
      const now = Date.now();
      onAddLinks(picked.map((f, i) => makeLinkAttachment('drive', { name: f.name, url: f.url, type: f.mimeType, size: f.sizeBytes, driveId: f.id }, i, now)));
      showToast(`☁️ 드라이브 파일 ${picked.length}개를 이었습니다. 저장하면 남습니다.`);
    } catch (e) {
      // 로그인 창을 닫았다 - 묻지 않는다
      if (e instanceof GoogleAuthError) return;
      const m = e instanceof Error ? e.message : '';
      showErrorToast(`구글 드라이브 선택창을 열지 못했습니다.${/[가-힣]/.test(m) ? `\n${m.slice(0, 160)}` : ''}`, e);
    } finally {
      setDrivePicking(false);
    }
  };

  const label = uploading === 'files' ? '업로드 중...' : drivePicking ? '드라이브 여는 중...' : '파일';

  return (
    <div ref={rootRef} className="relative flex-1 flex" onKeyDown={onKeyDown}>
      <button
        ref={openRef}
        type="button"
        data-note-attach
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={busy}
        onClick={() => setOpen((v) => !v)}
        title={`기기에서 올리기 · 구글 드라이브에서 고르기 · 웹 주소${onOpenPc ? ' · PC 파일 연결' : ''} 중에 고릅니다. 윈도우 파일을 이 칸에 끌어다 놓아도 올라갑니다.`}
        className={`flex-1 flex items-center justify-center gap-2 py-2.5 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold transition-colors border border-dashed border-slate-300 shadow-xs ${
          busy ? 'opacity-60 cursor-wait' : 'cursor-pointer'
        }`}
      >
        <Glyph e={busy ? '⏳' : '📎'} />
        <span data-note-uploading={uploading === 'files' ? 'files' : undefined}>{label}</span>
      </button>
      <input id={inputId} type="file" multiple data-note-file-input onChange={onPickFiles} className="hidden" disabled={!!uploading} />
      <div
        ref={popRef}
        role="menu"
        data-note-attach-menu
        hidden={!open}
        className="absolute left-0 top-full mt-1 z-30 w-[min(18rem,calc(100vw-3rem))] rounded-xl border border-slate-200 bg-white shadow-lg p-1.5"
      >
        {/* label = 숨은 파일 칸을 누른다 (브라우저 파일 창은 누른 때에만 열린다) */}
        <label
          htmlFor={inputId}
          role="menuitem"
          tabIndex={0}
          data-note-attach-upload
          aria-label="기기에서 올리기"
          aria-describedby={`${inputId}-up`}
          onClick={() => close(false)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            (e.currentTarget.ownerDocument.getElementById(inputId) as HTMLInputElement | null)?.click();
            close(false);
          }}
          className={ITEM}
        >
          <span className="text-base leading-5" aria-hidden>
            <Glyph e="⬆" />
          </span>
          <ItemText title="기기에서 올리기" sub="구글 드라이브(School_Planner 폴더)에 사본을 올려 붙입니다" subId={`${inputId}-up`} />
        </label>
        <button
          type="button"
          role="menuitem"
          data-note-attach-drive
          aria-label="구글 드라이브에서 고르기"
          aria-describedby={`${inputId}-drive`}
          onClick={() => void pickDrive()}
          className={ITEM}
        >
          <span className="text-base leading-5" aria-hidden>
            <Glyph e="☁" />
          </span>
          <ItemText title="구글 드라이브에서 고르기" sub="드라이브의 원본을 그대로 잇습니다 (공유는 드라이브 설정대로)" subId={`${inputId}-drive`} />
        </button>
        <button
          type="button"
          role="menuitem"
          data-note-attach-url
          aria-label="웹 주소 (URL)"
          aria-describedby={`${inputId}-url`}
          onClick={() => {
            close(false);
            onOpenUrl();
          }}
          className={ITEM}
        >
          <span className="text-base leading-5" aria-hidden>
            <Glyph e="🌐" />
          </span>
          <ItemText title="웹 주소 (URL)" sub="누리집·영상·문서 주소를 잇습니다" subId={`${inputId}-url`} />
        </button>
        {onOpenPc && (
          <button
            type="button"
            role="menuitem"
            data-note-attach-pc
            aria-label="PC 파일 연결"
            aria-describedby={`${inputId}-pc`}
            onClick={() => {
              close(false);
              onOpenPc();
            }}
            className={ITEM}
          >
            <span className="text-base leading-5" aria-hidden>
              <Glyph e="💻" />
            </span>
            <ItemText title="PC 파일 연결" sub="이 PC의 파일·폴더 위치만 잇습니다 (올리지 않습니다)" subId={`${inputId}-pc`} />
          </button>
        )}
      </div>
    </div>
  );
}

/** 🌐 웹 주소 적는 줄 - 붙이기 = 연결한 첨부 하나(이름을 비우면 짧은 주소), ESC·취소 = 이 줄만 닫기 */
export function UrlLinkForm({ onAdd, onClose }: { onAdd: (att: Attachment) => void; onClose: () => void }) {
  const [url, setUrl] = useState('');
  const [name, setName] = useState('');
  const urlRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    urlRef.current?.focus({ preventScroll: true });
  }, []);
  const add = () => {
    const href = normalizeWebUrl(url);
    if (!href) {
      showToast('웹 주소를 확인해 주세요. 예) https://school.go.kr');
      urlRef.current?.focus();
      return;
    }
    onAdd(makeLinkAttachment('url', { name: name.trim().slice(0, 100) || urlLinkName(href), url: href }));
    onClose();
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    } else if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') {
      e.preventDefault();
      add();
    }
  };
  const field = 'min-w-0 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary placeholder-slate-400';
  return (
    <div data-note-url-form onKeyDown={onKey} className="flex flex-wrap items-center gap-1.5 p-2 rounded-xl border border-slate-200 bg-slate-50">
      <Glyph e="🌐" />
      <input
        ref={urlRef}
        type="url"
        inputMode="url"
        data-note-url-input
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="https://"
        aria-label="웹 주소"
        className={`${field} flex-[2_1_10rem]`}
      />
      <input
        type="text"
        data-note-url-name
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="이름 (비우면 주소)"
        aria-label="이름"
        className={`${field} flex-[1_1_7rem]`}
      />
      <button type="button" data-note-url-add onClick={add} className={`tap-area px-2.5 py-1.5 ${BTN_SUB} rounded-lg text-xs font-bold cursor-pointer`}>
        붙이기
      </button>
      <button type="button" data-note-url-cancel onClick={onClose} className="tap-area px-2 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-700 cursor-pointer">
        취소
      </button>
    </div>
  );
}

/**
 * 💻 PC 파일 위치 적는 줄 (P113-2) - 탐색기에서 파일을 오른쪽 단추로 누르고 '경로로 복사'한 것을 붙여 넣는다(따옴표째도 된다).
 * 붙이기 = 연결한 첨부 하나(이름 = 파일·폴더 이름). 프로그램·스크립트·네트워크 위치는 막는다(domain/pcPath normalizePcPath).
 * 📂 찾아보기(P113-3) = 도우미가 윈도우 파일 고르기 창을 띄우고, 고른 위치를 클립보드로 넘긴다(domain/pcPath pickClipPath) -
 *   창이 다시 앞에 오면 읽어 곧바로 잇는다. 크롬이 클립보드 보기를 막으면 그 칸에 Ctrl+V로 붙여 넣게 안내한다.
 *   단추는 늘 보인다(이 줄은 윈도우 PC에서만 뜬다) - 이 기기 '도우미를 깔았습니다'가 꺼져 있으면 먼저 '깔았어요'를 묻고,
 *   누르면 그 표시를 켜고 곧바로 찾는다(12-28 사용자 '도우미를 설치했는데 탐색기 창이 안 열려' - 표시를 켜지 않아 단추가 없었다).
 */
export function PcPathForm({ onAdd, onClose }: { onAdd: (att: Attachment) => void; onClose: () => void }) {
  const [path, setPath] = useState('');
  const [problem, setProblem] = useState('');
  /** 📂 찾아보기를 누르고 기다리는 중 - token = 이번에 누른 표, paste = 클립보드를 읽지 못해 붙여 넣기를 기다림 */
  const [pick, setPick] = useState<{ token: string; paste: boolean } | null>(null);
  /** 도우미 표시가 꺼진 채 찾아보기를 누름 - '깔았어요'를 묻는 중 */
  const [askHelper, setAskHelper] = useState(false);
  const helper = usePcHelper();
  const pathRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    pathRef.current?.focus({ preventScroll: true });
  }, []);
  const addPath = (raw: string) => {
    const r = normalizePcPath(raw);
    if (!r.ok) {
      setProblem(r.reason);
      pathRef.current?.focus();
      return;
    }
    onAdd(makePcAttachment(r.path));
    onClose();
  };
  const add = () => addPath(path);

  /** 클립보드에서 도우미가 고른 위치를 찾는다 - 누른 때(byClick)는 못 찾으면 알린다 */
  const readPicked = async (byClick: boolean) => {
    const cur = pickRef.current;
    if (!cur) return;
    let text = '';
    try {
      text = await navigator.clipboard.readText();
    } catch {
      setPick({ token: cur.token, paste: true });
      pathRef.current?.focus({ preventScroll: true });
      return;
    }
    const got = pickClipPath(text, cur.token);
    if (!got) {
      if (byClick) showToast('📂 아직 고른 파일이 없습니다. 탐색기 창에서 파일을 고르고 열기를 누르세요.', 4000);
      return;
    }
    setPick(null);
    // 클립보드에는 머리(sp5pick:…) 없는 위치만 남긴다
    void navigator.clipboard.writeText(got).catch(() => {});
    setPath(got);
    addPath(got);
  };
  const pickRef = useRef(pick);
  const readRef = useRef(readPicked);
  useEffect(() => {
    pickRef.current = pick;
    readRef.current = readPicked;
  });

  // 기다리는 동안 이 창이 다시 앞에 오면(도우미 창을 닫으면) 읽는다 - 5분이 지나면 그만 기다린다
  const pickToken = pick?.token;
  useEffect(() => {
    if (!pickToken) return;
    const onFocus = () => void readRef.current(false);
    const onVisible = () => {
      if (document.visibilityState === 'visible') onFocus();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisible);
    const stop = window.setTimeout(() => setPick(null), 5 * 60_000);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisible);
      window.clearTimeout(stop);
    };
  }, [pickToken]);

  const browse = () => {
    if (!helper) {
      setProblem('');
      setPick(null);
      setAskHelper(true);
      return;
    }
    const token = newPickToken();
    setProblem('');
    setAskHelper(false);
    setPick({ token, paste: false });
    launchPcHelper(pcPickUrl(token));
  };
  /** '깔았어요' = 이 기기 도우미 표시를 켜고 곧바로 찾는다 (누른 그 자리에서 불러야 크롬이 막지 않는다) */
  const helperYes = () => {
    setPcHelper(true);
    const token = newPickToken();
    setAskHelper(false);
    setPick({ token, paste: false });
    launchPcHelper(pcPickUrl(token));
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    } else if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') {
      e.preventDefault();
      add();
    }
  };
  return (
    <div data-note-pc-form onKeyDown={onKey} className="p-2 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <Glyph e="💻" />
        <input
          ref={pathRef}
          type="text"
          data-note-pc-input
          value={path}
          onChange={(e) => {
            setPath(e.target.value);
            setProblem('');
          }}
          placeholder="C:\수업\3월\가정통신문.hwp"
          aria-label="PC 파일 위치"
          aria-invalid={problem ? true : undefined}
          spellCheck={false}
          className="min-w-0 flex-[1_1_14rem] px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary placeholder-slate-400"
        />
        <button
          type="button"
          data-note-pc-browse
          onClick={browse}
          title="도우미가 윈도우 파일 고르기 창을 엽니다. 고르면 곧바로 이어집니다."
          className={`tap-area inline-flex items-center gap-1 px-2.5 py-1.5 ${BTN_SUB} rounded-lg text-xs font-bold cursor-pointer`}
        >
          <Glyph e="📂" /> 찾아보기
        </button>
        <button type="button" data-note-pc-add onClick={add} className={`tap-area px-2.5 py-1.5 ${BTN_SUB} rounded-lg text-xs font-bold cursor-pointer`}>
          붙이기
        </button>
        <button type="button" data-note-pc-cancel onClick={onClose} className="tap-area px-2 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-700 cursor-pointer">
          취소
        </button>
      </div>
      {problem ? (
        <p data-note-pc-problem role="alert" className="text-2xs font-semibold text-rose-600">
          {problem}
        </p>
      ) : pick ? (
        <p data-note-pc-picking={pick.paste ? 'paste' : 'wait'} data-note-pc-pick-token={pick.token} role="status" className="text-2xs text-slate-600">
          {pick.paste
            ? '고른 파일의 위치가 복사되어 있습니다. 위 칸에 붙여 넣으세요 (Ctrl+V).'
            : "탐색기 창에서 파일을 고르면 곧바로 이어집니다. 크롬이 물으면 '열기'·'허용'을 누르세요."}{' '}
          {!pick.paste && (
            <>
              <button type="button" data-note-pc-pick-read onClick={() => void readPicked(true)} className="font-bold text-primary hover:underline cursor-pointer">
                고른 파일 가져오기
              </button>
              {' · '}
              <button
                type="button"
                data-note-pc-pick-help
                onClick={() => openWindow('settings', { tab: 'app', section: 'pcHelper' })}
                className="font-semibold text-slate-500 hover:text-slate-700 hover:underline cursor-pointer"
              >
                창이 안 뜨나요?
              </button>
            </>
          )}
        </p>
      ) : (
        <p data-note-pc-help className="text-2xs text-slate-500">
          찾아보기로 고르거나, 탐색기에서 &apos;경로로 복사&apos;한 것을 붙여 넣으세요. 이 PC에서만 열리고, 파일을 옮기거나 이름을 바꾸면 끊깁니다.
        </p>
      )}
      {!helper && askHelper && (
        <p data-note-pc-helper-ask role="status" className="text-2xs text-slate-600">
          찾아보기는 이 PC에 깐 도우미가 탐색기 창을 엽니다.{' '}
          <button type="button" data-note-pc-helper-yes onClick={helperYes} className="font-bold text-primary hover:underline cursor-pointer">
            깔았어요 · 찾아보기
          </button>
          {' · '}
          <button
            type="button"
            data-note-pc-helper-open
            onClick={() => openWindow('settings', { tab: 'app', section: 'pcHelper' })}
            className="font-bold text-primary hover:underline cursor-pointer"
          >
            도우미 깔기
          </button>
        </p>
      )}
      {!helper && !askHelper && (
        <p data-note-pc-helper-hint className="text-2xs text-slate-500">
          도우미를 깔면 탐색기 창에서 찾아 잇고, 눌러서 바로 엽니다.{' '}
          <button
            type="button"
            data-note-pc-helper-open
            onClick={() => openWindow('settings', { tab: 'app', section: 'pcHelper' })}
            className="font-bold text-primary hover:underline cursor-pointer"
          >
            도우미 깔기
          </button>
        </p>
      )}
    </div>
  );
}
