// 알림을 맞출 때 '이 기기 알림' 한 줄 (12-14 P89-4 - PLAN 5장 'P89 정한 것' ⓔ).
// 앱을 닫아도 오는 알림(data/push)은 기기마다 처음 꺼져 있고 켜는 곳은 환경설정 알림 탭뿐이었다 → ⏰를 맞춰도 그 기기가 꺼져 있으면 앱을 닫았을 때 울리지 않았다.
// 켜져 있으면 아무것도 그리지 않는다 · 꺼짐 = 한 줄 + [이 기기 알림 켜기](누른 그 자리에서 허용 창 - 브라우저는 방금 누른 때만 묻는다)
// · 막힘·아이폰 설치·안 되는 브라우저 = 까닭 한 줄 · SPL5 = 서버 알림이 없어 '앱을 열어 둔 동안만'.
// 켜는 동안 단추를 disabled로 끄지 않는다 - 초점이 body로 빠지면 이어 누른 ESC가 오른쪽 줄 전체를 닫는다(CLAUDE.md 2장) → 두 번 누르기는 ref로 막는다.
import { useEffect, useRef, useState } from 'react';
import { showErrorToast, showToast } from '../../app/toast';
import { LITE } from '../../data/lite';
import { enablePush, readPushState, type PushState } from '../../data/push';
import { BTN_SUB } from '../../ui/buttons';
import { Glyph } from '../../ui/Icon';

/** 켜짐이 아닐 때의 한 줄 (환경설정 알림 탭 STATE_TEXT와 같은 뜻 - 여기는 '앱을 닫으면'에 맞춘 짧은 말) */
const LINE: Record<Exclude<PushState, 'on'>, { glyph: string; text: string }> = {
  off: { glyph: '🔕', text: '이 기기는 앱을 닫으면 알림이 오지 않습니다.' },
  blocked: { glyph: '🚫', text: '이 기기는 이 사이트 알림이 막혀 있어 앱을 닫으면 오지 않습니다 - 브라우저(휴대폰) 설정의 사이트 알림에서 허용해 주세요.' },
  'ios-install': { glyph: '📱', text: '아이폰·아이패드는 사파리 공유 → "홈 화면에 추가"로 설치한 앱에서만 앱을 닫아도 알림이 옵니다.' },
  unsupported: { glyph: '🔕', text: '이 브라우저는 앱을 열어 둔 동안만 알림이 울립니다.' },
};

const LINE_CLASS = 'flex flex-wrap items-center gap-x-2 gap-y-1 text-2xs text-slate-500';

/** 한 줄이 여럿 서 있을 수 있다(일정 칸 + 그 위 ⏰ 창) - 하나에서 켜면 모두 다시 읽는다 */
const rereads = new Set<() => void>();

/** 알림 시각을 맞추는 자리(⏰ 창·일정 칸) 아래에 둔다 */
export default function PushHint({ className = '' }: { className?: string }) {
  return LITE ? <LiteLine className={className} /> : <DeviceLine className={className} />;
}

function LiteLine({ className }: { className: string }) {
  return (
    <p data-push-hint="lite" className={`${LINE_CLASS} ${className}`}>
      <span>
        <Glyph e="🔔" /> SPL5 알림은 앱(이 탭)을 열어 둔 동안만 울립니다.
      </span>
    </p>
  );
}

function DeviceLine({ className }: { className: string }) {
  const [state, setState] = useState<PushState | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    let alive = true;
    const reread = () =>
      void readPushState()
        .then((s) => alive && setState(s))
        .catch(() => {});
    reread();
    rereads.add(reread);
    return () => {
      alive = false;
      rereads.delete(reread);
    };
  }, []);

  if (state == null || state === 'on') return null;

  const turnOn = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      // 누른 바로 그 자리에서 부른다 - 앞에 다른 기다림을 두면 휴대폰이 허용 창을 막는다
      await enablePush();
      showToast('이 기기에서 일정 알림·대화를 받습니다. 앱을 닫아도 알려 줍니다.');
    } catch (e) {
      showErrorToast(e instanceof Error ? e.message : '알림을 켜지 못했습니다.', e);
    } finally {
      busy.current = false;
      for (const reread of rereads) reread();
    }
  };

  const line = LINE[state];
  return (
    <div data-push-hint={state} className={`${LINE_CLASS} ${className}`}>
      <span>
        <Glyph e={line.glyph} /> {line.text}
      </span>
      {state === 'off' && (
        <button type="button" data-push-hint-on onClick={() => void turnOn()} className={`tap-area px-2 py-1 rounded-lg text-2xs font-bold ${BTN_SUB}`}>
          <Glyph e="🔔" /> 이 기기 알림 켜기
        </button>
      )}
    </div>
  );
}
