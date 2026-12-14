// 🚪 탈퇴 창 (P88-2 ■2 - PLAN 5장 'P88 정한 것' ⓒ·ⓓ·ⓔ·ⓙ) = 창 목록 id 'leaveAccount'. 환경설정 앱 탭 '⚠️ 위험 구역'에서 연다 - SP5만.
//   지워지는 것(내가 만든 그룹과 사람 수까지)·남는 것 · 구글 자료는 앱이 지우지 않는다 · 먼저 백업 받기 · '탈퇴'를 쳐야 단추가 켜진다 ·
//   로그인한 지 5분이 지났으면 '구글 로그인 다시 하기'(그 단추에서 곧바로 로그인 창 - 방금 누른 때만 열린다) · 슈퍼 관리자는 막힘 안내.
//   끝나면 이 기기도 비우고 로그인 화면으로 다시 연다(features/reset/leave).
import { useState } from 'react';
import type { WindowProps } from '../../app/windows';
import { showToast } from '../../app/toast';
import { DeleteAccountError, reauthenticateForLeave } from '../../data/deleteAccount';
import { personalSpaceId } from '../../data/space';
import { useMySpaces } from '../../data/spaceChoice';
import { useSession } from '../../data/session';
import { isSuperAdmin } from '../../domain/superAdmin';
import ModalShell, { ModalCloseButton } from '../../ui/ModalShell';
import { BTN_DANGER, BTN_MAIN } from '../../ui/buttons';
import { Glyph } from '../../ui/Icon';
import { runLeave } from './leave';
import { BackupStep, ErrorLine, GoogleDataNote, ResetList } from './parts';

/** 쳐야 하는 글자 */
export const LEAVE_WORD = '탈퇴';

type Phase = 'idle' | 'running' | 'reauth' | 'failed';

const GONE = [
  '일정·메모·라벨·수업 칸·시간표·진도·학급·설정 - 내 개인 공간 모두',
  '내가 만든 그룹 - 그룹째(함께 쓰던 사람에게서도 그 그룹 자료·대화가 사라집니다)',
  '들어간 그룹에서 나를 빼고, 그 대화방과 1:1 대화에 남긴 내 글 (상대 화면에서도 사라집니다)',
  'SP5 승인 - 같은 구글 계정으로 다시 오면 처음처럼 승인을 받아야 합니다',
  '로그인 계정과 이 기기의 사본·화면 설정',
];
const KEPT = ['들어간 그룹의 자료와 다른 사람이 쓴 글', '전에 나간 그룹에 남긴 대화 글 - 1년 뒤 저절로 지워집니다'];

export default function LeaveWindow({ close, raise }: WindowProps) {
  const user = useSession((s) => s.user);
  const uid = user?.uid ?? null;
  const isSuper = isSuperAdmin(user?.email);
  const sid = uid ? personalSpaceId(uid) : null;
  const ownedGroups = useMySpaces((s) => s.groups).filter((g) => g.ownerId === uid);
  const [typed, setTyped] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState('');
  const running = phase === 'running';
  const ready = typed.trim() === LEAVE_WORD && !!uid && !running && !isSuper;

  const safeClose = () => {
    if (running) return void showToast('지우는 중에는 닫을 수 없습니다. 끝나면 저절로 로그인 화면이 열립니다.');
    close();
  };

  const start = async () => {
    if (!ready || !uid) return;
    setError('');
    setPhase('running');
    try {
      await runLeave(uid);
    } catch (e) {
      console.warn('[leave] 탈퇴를 끝내지 못했습니다.', e);
      if (e instanceof DeleteAccountError && e.reason === 'recent-login') {
        setError(e.message);
        setPhase('reauth');
        return;
      }
      setError(e instanceof DeleteAccountError ? e.message : '탈퇴하다가 멈췄습니다(인터넷 연결 등). 지운 것은 그대로 지워졌고, 다시 하면 남은 것부터 지웁니다.');
      setPhase('failed');
    }
  };

  // 로그인 창은 방금 누른 때만 열린다 - 누르기에서 곧바로(앞에 await 없이)
  const reauth = () => {
    reauthenticateForLeave().then(
      (ok) => {
        if (ok) void start();
      },
      (e: unknown) => {
        setError(e instanceof Error ? e.message : '다시 로그인하지 못했습니다.');
      },
    );
  };

  return (
    <ModalShell isOpen onClose={safeClose} raise={raise} width="lg" title="🚪 탈퇴 - 계정과 자료 모두 지우기" footer={<ModalCloseButton onClose={safeClose} />}>
      <div data-leave-account className="flex flex-col gap-4 p-4 text-sm">
        <p className="text-xs text-slate-600">
          로그인 계정까지 모두 지웁니다. <b className="text-red-600">되돌릴 수 없습니다.</b> 계정은 두고 자료만 지우려면 '🧹 전체 초기화'를 쓰세요.
        </p>
        {isSuper && (
          <p data-leave-super role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">
            슈퍼 관리자 계정은 탈퇴할 수 없습니다 - 관리자가 아무도 없게 되지 않게 막아 두었습니다.
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <ResetList head="지워지는 것" items={GONE} mark="✕" />
          <ResetList head="남는 것" items={KEPT} mark="✓" />
        </div>
        {ownedGroups.length > 0 && (
          <div data-leave-groups={ownedGroups.length} className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            <p className="font-black">내가 만든 그룹 - 그룹째 지워집니다</p>
            <ul className="mt-1 flex flex-col gap-0.5">
              {ownedGroups.map((g) => {
                const others = Object.keys(g.members).filter((m) => m !== uid).length;
                return (
                  <li key={g.id} data-leave-group={g.id}>
                    👥 {g.name || '이름 없는 그룹'} {others > 0 ? `(나 말고 ${others}명이 함께 씁니다)` : '(나 혼자)'}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        <GoogleDataNote />
        <BackupStep sid={sid} disabled={running} tag="탈퇴" />

        <div className="flex flex-col gap-1.5">
          <label htmlFor="leave-word" className="text-xs font-black text-slate-700">
            2. 아래 칸에 <b className="text-red-600">{LEAVE_WORD}</b>라고 적기
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              id="leave-word"
              data-leave-word
              value={typed}
              disabled={running || isSuper}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing && phase !== 'reauth') void start();
              }}
              placeholder={LEAVE_WORD}
              autoComplete="off"
              className="w-32 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm pointer-coarse:min-h-[24px]"
            />
            {phase === 'reauth' ? (
              <button
                type="button"
                data-leave-reauth
                onClick={reauth}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${BTN_MAIN}`}
              >
                <Glyph e="🔐" /> 구글 로그인 다시 하고 탈퇴
              </button>
            ) : (
              <button
                type="button"
                data-leave-go
                disabled={!ready}
                onClick={() => void start()}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${BTN_DANGER}`}
              >
                <Glyph e="🚪" /> {phase === 'failed' ? '다시 하기' : '탈퇴'}
              </button>
            )}
          </div>
        </div>

        {running && (
          <p data-leave-running className="text-xs text-slate-600">
            지우는 중… 자료가 많으면 1분쯤 걸립니다.
          </p>
        )}
        {(phase === 'failed' || phase === 'reauth') && error && <ErrorLine text={error} />}
      </div>
    </ModalShell>
  );
}
