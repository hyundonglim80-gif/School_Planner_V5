// 환경설정 '알림' 탭 (P8-2): 일정 알림·대화(앱을 닫아도) - 이 기기에서 서버 푸시를 켜고 끈다(V4 PushAlarmPanel). 대화(P19-3) 푸시도 같은 기기 토큰(쪽지는 P41-3에 걷었다).
// 휴대폰은 허용을 묻는 창을 '누른 직후'에만 띄우므로 켜기는 반드시 이 단추에서 한다.
// 알림 소리 길이(P10-1) - 앱 안 ⏰ 알림 창의 소리, 계정에 하나(기기마다 같다).
import { useEffect, useState } from 'react';
import { setCommonSetting, useCommonSettings } from '../../app/prefs';
import { showErrorToast, showToast } from '../../app/toast';
import { disablePush, enablePush, readPushState, type PushState } from '../../data/push';
import { ALARM_SOUND_CHOICES } from '../../domain/eventAlarm';
import { Choices, Section } from './parts';
import { Glyph } from '../../ui/Icon';
import { LITE } from '../../data/lite';

const STATE_TEXT: Record<PushState, string> = {
  on: '✅ 이 기기에서 받습니다',
  off: '꺼져 있습니다',
  blocked: '🚫 이 사이트의 알림이 막혀 있습니다 - 브라우저(휴대폰) 설정의 사이트 알림에서 허용한 뒤 다시 눌러 주세요',
  'ios-install': '📱 아이폰·아이패드는 사파리 공유(⬆️) → "홈 화면에 추가"로 설치한 앱에서만 받을 수 있습니다',
  unsupported: '이 브라우저는 앱을 닫았을 때의 알림을 받을 수 없습니다 (앱을 열어 두면 알림 창은 뜹니다)',
};

function PushAlarmPanel() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void readPushState().then((s) => alive && setState(s));
    return () => {
      alive = false;
    };
  }, []);

  const turnOn = async () => {
    setBusy(true);
    try {
      await enablePush();
      showToast('이 기기에서 일정 알림·대화를 받습니다. 앱을 닫아도 알려 줍니다.');
    } catch (e) {
      showErrorToast(e instanceof Error ? e.message : '알림을 켜지 못했습니다.', e);
    } finally {
      setState(await readPushState());
      setBusy(false);
    }
  };
  const turnOff = async () => {
    setBusy(true);
    try {
      await disablePush();
      showToast('이 기기에서는 앱을 닫았을 때의 일정 알림·대화를 받지 않습니다.');
    } finally {
      setState(await readPushState());
      setBusy(false);
    }
  };

  if (state == null) return <p className="text-xs text-slate-500">확인하는 중…</p>;
  const canToggle = state === 'on' || state === 'off' || state === 'blocked';
  return (
    <div className="flex flex-wrap items-center gap-2" data-push-alarm data-push-state={state}>
      <span className={`text-xs font-bold ${state === 'on' ? 'text-emerald-600' : 'text-slate-500'}`}>{STATE_TEXT[state]}</span>
      {canToggle &&
        (state === 'on' ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void turnOff()}
            data-push-off
            className="px-3 py-1.5 rounded-lg text-xs font-bold border bg-white text-slate-500 border-slate-200 hover:border-rose-400 hover:text-rose-500 disabled:opacity-50"
          >
            이 기기에서 끄기
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => void turnOn()}
            data-push-on
            className="px-3 py-1.5 rounded-lg text-xs font-bold border bg-primary text-white border-primary shadow-xs disabled:opacity-50"
          >
            <Glyph e="🔔" /> 이 기기에서 받기
          </button>
        ))}
    </div>
  );
}

function AlarmSoundChoices() {
  const value = useCommonSettings((s) => s.alarmSound);
  return (
    <div className="space-y-2">
      <Choices name="alarmSound" option="alarmSound" options={ALARM_SOUND_CHOICES} value={value} onChange={(v) => setCommonSetting('alarmSound', v)} />
      <p className="text-2xs text-slate-500">
        앱을 닫았을 때 오는 기기 알림도 이 길이만큼 다시 울립니다(최대 2분). 소리가 안 나면 휴대폰 알림 설정을 보세요.
      </p>
    </div>
  );
}

export default function NotifyTab() {
  return (
    <>
      <Section
        id="alarm-sound"
        title="알림 소리"
        desc="알림 시각에 울리는 소리의 길이(모든 기기에 같게)"
      >
        <AlarmSoundChoices />
      </Section>
      {/* SPL5(라이트)는 서버 푸시가 없다 - 앱을 열어 둔 동안의 알림만 (P66-2) */}
      {!LITE && (
      <Section
        id="push"
        title="일정 알림·대화 (앱을 닫아도)"
        desc="켜 두면 앱을 닫아도 이 기기에 일정 알림·새 대화가 옵니다. 기기마다 따로 켭니다."
      >
        <PushAlarmPanel />
      </Section>
      )}
    </>
  );
}
