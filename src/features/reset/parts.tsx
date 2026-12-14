// 🧹 전체 초기화·🚪 탈퇴 창이 함께 쓰는 조각 (P88) - 지워지는 것·남는 것 목록 · 구글 자료 안내 · 먼저 백업 받기 · 오류 줄.
import { useState } from 'react';
import { showErrorToast, showToast } from '../../app/toast';
import { BACKUP_KINDS, countBackup, describeCounts } from '../../domain/backup';
import { todayStr } from '../../domain/dateUtils';
import { LITE } from '../../data/lite';
import { BTN_SUB } from '../../ui/buttons';
import { downloadJson } from '../../ui/download';
import { Glyph } from '../../ui/Icon';

/** 구글 드라이브에서 앱 폴더 찾기 (data/google/drive DRIVE_FOLDER_NAME) */
const DRIVE_SEARCH = 'https://drive.google.com/drive/search?q=School_Planner';

export function ResetList({ head, items, mark }: { head: string; items: readonly string[]; mark: string }) {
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

/** 구글 쪽 자료는 앱이 지우지 않는다 (PLAN 5장 'P88 정한 것' ⓔ) */
export function GoogleDataNote() {
  return (
    <p data-full-reset-google className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
      구글 드라이브의 백업·첨부·사진과 구글 캘린더로 보낸 일정은 지우지 않습니다 - 필요하면{' '}
      <a href={DRIVE_SEARCH} target="_blank" rel="noopener noreferrer" className="font-bold text-primary underline">
        구글 드라이브 School_Planner 폴더
      </a>
      ·구글 캘린더에서 직접 지우세요.
    </p>
  );
}

/** 1. 먼저 백업 받기 - 개인 공간 JSON 백업(백업 창과 같은 파일). tag = 파일 이름 가운데('초기화'·'탈퇴') */
export function BackupStep({ sid, disabled, tag }: { sid: string | null; disabled: boolean; tag: string }) {
  const [backup, setBackup] = useState<'none' | 'busy' | 'done'>('none');
  const takeBackup = async () => {
    if (!sid || backup === 'busy') return;
    setBackup('busy');
    try {
      // 백업 읽기는 누를 때 받는다
      const { buildBackup } = await import('../../data/backup');
      const file = await buildBackup(sid, '개인', BACKUP_KINDS.map((k) => k.key), null);
      downloadJson(file, `${LITE ? 'SPL5' : 'School_Planner_V5'}_${tag}_전_백업_${todayStr()}.json`);
      showToast(`✅ 백업 파일을 받았습니다 (${describeCounts(countBackup(file.colls)) || '담긴 것 없음'}).`);
      setBackup('done');
    } catch (e) {
      showErrorToast('백업 파일을 만들지 못했습니다. 잠시 뒤 다시 해 주세요.', e);
      setBackup('none');
    }
  };
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-xs font-black text-slate-700">1. 먼저 백업 받기</p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-full-reset-backup
          disabled={!sid || backup === 'busy' || disabled}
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
  );
}

export function ErrorLine({ text }: { text: string }) {
  return (
    <p data-full-reset-error role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
      {text}
    </p>
  );
}
