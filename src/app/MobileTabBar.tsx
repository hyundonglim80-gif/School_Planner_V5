// 휴대폰 세로 화면의 화면 탭 (V4 components/MobileTabBar.tsx). 세로로 긴 화면에서는 위 탭이 엄지에서 가장 멀어 아래로 내린다.
import { setScope, useNav } from './nav';
import { isPhoneTabHidden } from './route';
import { SCREENS } from './screens';
import { Glyph } from '../ui/Icon';

/** 탭바 화면 - 한눈에는 뺀다 (5장 'P24 휴대폰 탭바' - 390px에 들어가지 않는다) · 년간도 뺀다(P93-7 - 월간 둘째 줄 '년간'·옆으로 밀기) */
const TABS = SCREENS.filter((s) => !isPhoneTabHidden(s.id));

export default function MobileTabBar() {
  const scope = useNav((s) => s.scope);

  return (
    <nav
      data-mobile-tabbar
      className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-sm border-t border-border shadow-[0_-1px_3px_rgba(0,0,0,0.04)]"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="flex items-stretch">
        {TABS.map((tab) => {
          const isActive = scope === tab.id || (scope === 'year' && tab.id === 'month');
          return (
            <button
              key={tab.id}
              type="button"
              data-tabbar-tab={tab.id}
              aria-pressed={isActive}
              onClick={() => setScope(tab.id)}
              className={`flex-1 flex flex-col items-center justify-center gap-0.5 py-2 transition-colors ${
                isActive ? 'text-primary' : 'text-slate-500'
              }`}
            >
              <Glyph e={tab.icon} className={`w-5 h-5 ${isActive ? '' : 'opacity-80'}`} />
              <span className="text-xs font-bold leading-none">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
