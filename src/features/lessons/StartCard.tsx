// '👣 시작 준비 n/5' 카드 (12-14 P89-5 - PLAN 5장 'P89 정한 것' ⓕ). 하루 화면 맨 위, 옛 띠 둘(👩‍🏫 교사 유형 TeachingBanner · 👣 다음 FirstStepsBanner)을 하나로.
//   단계 = 👩‍🏫 교사 유형 → ⏰ 시간표 넣기 → 🕘 교시 시각 → 🏫 학급 만들기 → 🍚 우리 학교 → 📱 앱으로 설치(설치할 수 있는 브라우저만) → 💾 드라이브 백업(SPL5만 - 자료가 이 기기에만).
//   교시 시각·우리 학교(P112)는 설치·백업처럼 카드 안의 단계일 뿐 카드를 세우지 않는다(서는 때는 startSteps 그대로).
//   한 것은 ✓(눌러서 다시 고칠 수 있다) · 지금 할 것 하나만 꽉 찬 색 · 교사 유형이 지금이면 그 아래 고르기 단추(옛 띠 그대로 - 누르면 곧바로 저장).
//   서는 때·쉬게 하는 띠는 startSteps · '닫기' = 계정 common.firstStepsDone(다른 기기에서도) - 교사 유형을 아직 안 골랐으면 '나중에'처럼 (초등) 담임으로 둔다.
//   '처음이면 따라 하기' = 설명서 👣 따라 하기(P70 chapters/tour) 첫 항목.
//   단추·자리의 data-* 이름은 옛 띠 그대로(data-first-step·data-banner-preset·data-first-steps-close …) - 점검과 사용자 단축키가 그 이름으로 찾는다.
import { setCommonSetting, useCommonSettings } from '../../app/prefs';
import { setScope } from '../../app/nav';
import { showToast } from '../../app/toast';
import { openWindow } from '../../app/windows';
import { installApp, installWay, useInstall } from '../../app/install';
import { LITE } from '../../data/lite';
import { useHasLive } from '../../data/select';
import { usePersonalSpaceId } from '../../data/session';
import { timesOf, validPeriods } from '../../domain/periodTimes';
import { presetPatch, TEACHER_PRESETS, type TeacherPreset } from '../../domain/teachingMode';
import { useBackupLog, useBackupLogWatch } from '../backup/auto';
import { openBackup } from '../backup/open';
import { setClassView } from '../class/view';
import { Glyph } from '../../ui/Icon';
import { glyphText } from '../../ui/glyphText';
import { useHasAppliedTimetable } from './startSteps';
import { updateTeaching, useTeaching } from './teaching';

type StepId = 'teacher' | 'timetable' | 'periods' | 'class' | 'school' | 'install' | 'backup';
interface Step {
  id: StepId;
  label: string;
  done: boolean;
  /** 지금 할 단계일 때 그 아래 한 줄 (PC만 - 휴대폰은 단추만) */
  hint: string;
  run: () => void;
}

export default function StartCard() {
  useBackupLogWatch();
  const { chosen } = useTeaching();
  const sid = usePersonalSpaceId();
  const hasTimetable = useHasAppliedTimetable(sid) === true;
  const hasClass = useHasLive(['classes'], sid) === true;
  const { canPrompt, standalone, installed } = useInstall();
  const backedUp = useBackupLog((s) => !!s.log.lastAt);
  // 교시 시각이 하나라도 있나 · 우리 학교를 골랐나 (P112)
  const hasPeriodTimes = useCommonSettings((s) => validPeriods(timesOf(s.periods)).length > 0);
  const hasSchool = useCommonSettings((s) => !!s.school);
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  const way = installWay({ canPrompt, standalone }, ua, typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints);
  // 설치는 설치할 수 있는 브라우저(크롬·엣지 설치 창 · 아이폰 홈 화면에 추가)이거나 이미 설치했을 때만 단계로 센다
  const installable = standalone || installed || way === 'prompt' || way === 'ios';

  const steps: Step[] = [
    {
      id: 'teacher',
      label: '👩‍🏫 교사 유형',
      done: chosen,
      hint: '수업 칸과 학급 도구를 그에 맞춰 보여 줍니다.',
      run: () => openWindow('timetable', { tab: 'teaching' }),
    },
    { id: 'timetable', label: '⏰ 시간표 넣기', done: hasTimetable, hint: '시간표를 넣으면 하루 화면 수업 칸이 채워집니다.', run: () => openWindow('timetable') },
    {
      id: 'periods',
      label: '🕘 교시 시각',
      done: hasPeriodTimes,
      hint: '교시 시각을 넣으면 지금 몇 교시인지·남은 시간·수업 종·교실 화면 시계가 맞춰집니다.',
      run: () => openWindow('timetable', { tab: 'periods' }),
    },
    {
      id: 'class',
      label: '🏫 학급 만들기',
      done: hasClass,
      hint: '학급을 만들면 출석부·명렬표·자리표를 씁니다.',
      run: () => {
        setClassView('hub');
        setScope('class');
      },
    },
    {
      id: 'school',
      label: '🍚 우리 학교',
      done: hasSchool,
      hint: '학교를 고르면 급식과 학사일정(방학식·재량휴업일 …)이 화면에 보입니다.',
      run: () => openWindow('settings', { tab: 'school', section: 'school' }),
    },
  ];
  if (installable) {
    steps.push({
      id: 'install',
      label: '📱 앱으로 설치',
      done: standalone || installed,
      hint: '앱으로 설치하면 주소창 없이 아이콘으로 바로 엽니다.',
      run: () => {
        if (standalone) showToast('📱 지금 설치한 앱으로 열려 있습니다.');
        else if (way === 'ios') showToast("📱 아래 공유 단추 → '홈 화면에 추가'를 누르면 앱처럼 씁니다.", 8000);
        else void installApp();
      },
    });
  }
  if (LITE) {
    steps.push({
      id: 'backup',
      label: '💾 드라이브 백업',
      done: backedUp,
      hint: '자료가 이 기기에만 있어 드라이브에도 두면 안전합니다.',
      run: () => openBackup('backup', 'auto-backup'),
    });
  }
  const now = steps.find((s) => !s.done);
  const doneCount = steps.filter((s) => s.done).length;

  const choose = (p: TeacherPreset, later = false) => {
    updateTeaching(presetPatch(p));
    showToast(
      later
        ? '👩‍🏫 (초등) 담임으로 둡니다. ⏰ 시간표 창에서 바꿀 수 있습니다.'
        : `👩‍🏫 교사 유형을 '${TEACHER_PRESETS.find((x) => x.value === p)?.label}'(으)로 저장했습니다.`,
    );
  };
  const dismiss = () => {
    if (!chosen) updateTeaching(presetPatch('homeroom'));
    setCommonSetting('firstStepsDone', true);
    showToast('시작 준비를 닫았습니다. 시간표·교시 시각은 ⋮ › ⏰ 시간표, 학급은 맨 위 학급 탭, 우리 학교·앱 설치·백업은 ⋮ › ⚙️ 환경설정에서 합니다.', 6000);
  };

  return (
    <div
      role="status"
      data-start-card={now?.id ?? 'done'}
      data-first-steps-banner
      className="flex flex-col gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900"
    >
      <div className="flex items-center gap-2 flex-wrap">
        <span className="font-bold" data-start-count={`${doneCount}/${steps.length}`}>
          <Glyph e="👣" /> 시작 준비 {doneCount}/{steps.length}
        </span>
        <span className="flex items-center gap-1 flex-wrap">
          {steps.map((s, i) => (
            <span key={s.id} className="flex items-center gap-1">
              {i > 0 && (
                <span aria-hidden className="text-sky-400">
                  →
                </span>
              )}
              <button
                type="button"
                data-first-step={s.id}
                data-done={s.done ? 'true' : 'false'}
                onClick={s.run}
                title={s.done ? '다 했습니다 - 눌러서 고칠 수 있습니다' : s.hint}
                className={`tap-area px-2 py-1 rounded-lg font-bold cursor-pointer ${
                  s.id === now?.id
                    ? 'bg-sky-700 hover:bg-sky-800 text-white'
                    : s.done
                      ? 'text-sky-700 hover:bg-sky-100'
                      : 'bg-white border border-sky-300 hover:bg-sky-100 text-sky-800'
                }`}
              >
                {s.done ? '✓ ' : ''}
                {glyphText(s.label)}
              </button>
            </span>
          ))}
        </span>
        <span className="ml-auto flex items-center gap-1">
          <button
            type="button"
            data-first-steps-tour
            onClick={() => openWindow('help', { topic: 'tour-start' })}
            title="사용 설명서 - 가상의 3학년 2반 담임과 3월 첫 주를 하루씩 따라 하기"
            className="tap-area px-2 py-1 rounded-lg font-bold text-sky-700 hover:bg-sky-100 hover:underline cursor-pointer"
          >
            처음이면 따라 하기 ›
          </button>
          <button
            type="button"
            data-first-steps-close
            onClick={dismiss}
            title="닫기 - 다른 기기에서도 다시 뜨지 않습니다"
            className="tap-area px-2 py-1 rounded-lg hover:bg-sky-100 font-bold text-sky-700 cursor-pointer"
          >
            닫기
          </button>
        </span>
      </div>
      {now?.id === 'teacher' ? (
        <div data-teacher-mode-banner className="flex items-center gap-1.5 flex-wrap">
          <span className="font-bold">교사 유형을 골라 주세요</span>
          <span className="hidden sm:inline text-sky-700">{now.hint}</span>
          <span className="flex items-center gap-1.5 flex-wrap">
            {TEACHER_PRESETS.map((p) => (
              <button
                key={p.value}
                type="button"
                data-banner-preset={p.value}
                title={p.desc}
                onClick={() => choose(p.value)}
                className="tap-area px-2.5 py-1 rounded-lg bg-white border border-sky-300 hover:bg-sky-100 font-bold text-sky-800 cursor-pointer"
              >
                {p.label}
              </button>
            ))}
            <button type="button" data-banner-later onClick={() => choose('homeroom', true)} className="tap-area px-2 py-1 rounded-lg hover:bg-sky-100 font-bold text-sky-700 cursor-pointer">
              나중에
            </button>
          </span>
        </div>
      ) : (
        now && <p className="hidden sm:block text-sky-700">{now.hint}</p>
      )}
    </div>
  );
}
