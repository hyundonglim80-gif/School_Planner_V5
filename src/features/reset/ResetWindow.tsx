// 🧹 전체 초기화 창 (P88-1 ■3 - PLAN 5장 'P88 정한 것' ⓐ·ⓓ·ⓔ·ⓕ) = 창 목록 id 'fullReset'. 환경설정 앱 탭 '⚠️ 위험 구역'에서 연다.
//   무엇이 지워지고 무엇이 남나 · 구글 자료는 앱이 지우지 않는다(드라이브 링크) · 먼저 백업 받기 · '초기화'를 쳐야 단추가 켜진다 · 진행 n/m · 실패하면 다시 하기.
//   끝나면 다시 연다(features/reset/fullReset). 이미 있는 '↩️ 내 초기화 설정'(설정 값만 되돌리기 - settings/ResetSection)과 헷갈리지 않게 창 제목을 길게.
import { useState } from 'react';
import type { WindowProps } from '../../app/windows';
import { showErrorToast, showToast } from '../../app/toast';
import { BACKUP_KINDS, countBackup, describeCounts } from '../../domain/backup';
import { todayStr } from '../../domain/dateUtils';
import { LITE } from '../../data/lite';
import { collKey, useMirror } from '../../data/mirror/store';
import { personalSpaceId } from '../../data/space';
import { useSession } from '../../data/session';
import type { WipeProgress } from '../../data/wipe';
import ModalShell, { ModalCloseButton } from '../../ui/ModalShell';
import { BTN_DANGER, BTN_SUB } from '../../ui/buttons';
import { downloadJson } from '../../ui/download';
import { Glyph } from '../../ui/Icon';
import { ResetBlocked, resetBlockedReason, runFullReset } from './fullReset';

/** 쳐야 하는 글자 */
export const RESET_WORD = '초기화';
/** 구글 드라이브에서 앱 폴더 찾기 (data/google/drive DRIVE_FOLDER_NAME) */
const DRIVE_SEARCH = 'https://drive.google.com/drive/search?q=School_Planner';

type Phase = 'idle' | 'running' | 'failed';

const GONE_SP5 = [
  '일정·메모·라벨·수업 칸·시간표·진도·학급(명렬표·출결·자리표·조사표·알림장) - 내 개인 공간 모두',
  '설정 - 처음 설정(새 사용자와 같은 값)으로 다시 시작합니다',
  '이 기기의 사본·쓰던 글 보관·클립보드·화면 설정 - 다른 기기도 다음에 열면 비워집니다',
];
const KEPT_SP5 = ['로그인 계정과 SP5 승인', '공유 그룹의 자료(함께 쓰는 것)와 대화', '알림을 받는 기기'];
const GONE_LITE = ['이 기기에 담은 일정·메모·라벨·수업 칸·시간표·진도·학급 - 모두', '설정·쓰던 글 보관·클립보드 - 처음처럼'];
const KEPT_LITE = ['구글 계정 연결(끊으려면 오른쪽 위 계정 동그라미 → 로그아웃)'];

function List({ head, items, mark }: { head: string; items: readonly string[]; mark: string }) {
  return (
    <div>
      <p className="text-xs font-black text-slate-700">{head}</p>
      <ul className="mt-1 flex flex-col gap-0.5 text-xs text-slate-600">
        {items.map((t) => (
          <li key={t} className="flex gap-1.5">
            <span aria-hidden>{mark}</span>
            <span>{t}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function ResetWindow({ close, raise }: WindowProps) {
  const uid = useSession((s) => s.user?.uid ?? null);
  const sid = uid ? personalSpaceId(uid) : null;
  // 이 기기 사본이 아는 개인 공간 문서 수 (지울 것의 짐작 - 서버 수는 시작할 때 센다)
  const count = useMirror((s) => {
    if (!sid) return 0;
    let n = 0;
    for (const [key, c] of Object.entries(s.colls)) if (key.startsWith(collKey(sid, ''))) n += Object.keys(c.docs).length;
    return n;
  });
  const [typed, setTyped] = useState('');
  const [backup, setBackup] = useState<'none' | 'busy' | 'done'>('none');
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState<WipeProgress | null>(null);
  const [error, setError] = useState('');
  const running = phase === 'running';
  const ready = typed.trim() === RESET_WORD && !!uid && !running;

  const safeClose = () => {
    if (running) return void showToast('지우는 중에는 닫을 수 없습니다. 끝나면 저절로 다시 열립니다.');
    close();
  };

  const takeBackup = async () => {
    if (!sid || backup === 'busy') return;
    setBackup('busy');
    try {
      // 백업 읽기는 누를 때 받는다
      const { buildBackup } = await import('../../data/backup');
      const file = await buildBackup(sid, '개인', BACKUP_KINDS.map((k) => k.key), null);
      downloadJson(file, `${LITE ? 'SPL5' : 'School_Planner_V5'}_초기화_전_백업_${todayStr()}.json`);
      showToast(`✅ 백업 파일을 받았습니다 (${describeCounts(countBackup(file.colls)) || '담긴 것 없음'}).`);
      setBackup('done');
    } catch (e) {
      showErrorToast('백업 파일을 만들지 못했습니다. 잠시 뒤 다시 해 주세요.', e);
      setBackup('none');
    }
  };

  const start = async () => {
    if (!ready || !uid) return;
    const blocked = resetBlockedReason();
    if (blocked) {
      setError(blocked);
      setPhase('failed');
      return;
    }
    setError('');
    setPhase('running');
    try {
      await runFullReset(uid, setProgress);
    } catch (e) {
      console.warn('[reset] 전체 초기화를 끝내지 못했습니다.', e);
      setError(e instanceof ResetBlocked ? e.message : '지우다가 멈췄습니다(인터넷 연결 등). 지운 것은 그대로 지워졌고, 다시 하면 남은 것부터 지웁니다.');
      setPhase('failed');
    }
  };

  const pct = progress && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <ModalShell
      isOpen
      onClose={safeClose}
      raise={raise}
      width="lg"
      title="🧹 전체 초기화 - 내 자료 모두 지우기"
      footer={<ModalCloseButton onClose={safeClose} />}
    >
      <div data-full-reset className="flex flex-col gap-4 p-4 text-sm">
        <p className="text-xs text-slate-600">
          {LITE ? '이 기기에 담은 자료를 모두 지우고 처음처럼 다시 엽니다.' : '계정은 그대로 두고, 내 자료를 모두 지운 뒤 처음 쓰는 것처럼 다시 엽니다.'}{' '}
          <b className="text-red-600">되돌릴 수 없습니다.</b>
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <List head={`지워지는 것${count ? ` (이 기기에 ${count}개)` : ''}`} items={LITE ? GONE_LITE : GONE_SP5} mark="✕" />
          <List head="남는 것" items={LITE ? KEPT_LITE : KEPT_SP5} mark="✓" />
        </div>
        <p data-full-reset-google className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
          구글 드라이브의 백업·첨부·사진과 구글 캘린더로 보낸 일정은 지우지 않습니다 - 필요하면{' '}
          <a href={DRIVE_SEARCH} target="_blank" rel="noopener noreferrer" className="font-bold text-primary underline">
            구글 드라이브 School_Planner 폴더
          </a>
          ·구글 캘린더에서 직접 지우세요.
        </p>

        <div className="flex flex-col gap-1.5">
          <p className="text-xs font-black text-slate-700">1. 먼저 백업 받기</p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-full-reset-backup
              disabled={!sid || backup === 'busy' || running}
              onClick={() => void takeBackup()}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50 ${BTN_SUB}`}
            >
              <Glyph e="💾" /> {backup === 'busy' ? '만드는 중…' : '백업 파일 받기'}
            </button>
            {backup === 'done' && (
              <span data-full-reset-backed-up className="text-xs font-bold text-emerald-700">
                ✓ 받았습니다
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="full-reset-word" className="text-xs font-black text-slate-700">
            2. 아래 칸에 <b className="text-red-600">{RESET_WORD}</b>라고 적기
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              id="full-reset-word"
              data-full-reset-word
              value={typed}
              disabled={running}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) void start();
              }}
              placeholder={RESET_WORD}
              autoComplete="off"
              className="w-32 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm pointer-coarse:min-h-[24px]"
            />
            <button
              type="button"
              data-full-reset-go
              disabled={!ready}
              onClick={() => void start()}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${BTN_DANGER}`}
            >
              <Glyph e="🧹" /> {phase === 'failed' ? '다시 하기' : '전체 초기화'}
            </button>
          </div>
        </div>

        {running && (
          <div data-full-reset-progress={progress ? `${progress.done}/${progress.total}` : '0/0'} className="flex flex-col gap-1">
            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full bg-red-500 transition-[width]" style={{ width: `${pct}%` }} />
            </div>
            <p className="text-xs text-slate-600">{progress ? `지우는 중… ${progress.done} / ${progress.total}` : LITE ? '지우는 중…' : '세는 중…'}</p>
          </div>
        )}
        {phase === 'failed' && error && (
          <p data-full-reset-error role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
            {error}
          </p>
        )}
      </div>
    </ModalShell>
  );
}
