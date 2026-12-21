// 검색 창 맨 위 '⚙️ 기능' 묶음 (P89-7 - featureIndex). 치는 말이 있을 때만, 찾은 것이 있을 때만 선다.
//   앞 세 줄 + '더 보기' · 누르면 기능 = ⋮ 메뉴·단축키와 같은 일, 환경설정 = 그 탭의 그 구역을 짚는다, 설명서 = 그 항목.
//   설명서 주제는 처음 칠 때 나눠 받는다(설명서 글 전체가 검색 창 몫이 되지 않게 - 받은 뒤에는 이 탭에서 다시 받지 않는다).
//   검색 항목(P91): '전체'면 세 갈래 모두, 고르면 고른 것만 - 설명서는 '설명서' 칩, 기능·환경설정은 칩이 없어 '전체'일 때만(SearchWindow가 show로 넘긴다).
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { detectDeviceKind } from '../../app/deviceKind';
import { canRun, runFromButton } from '../../app/keys';
import { getWindowDef, openWindow } from '../../app/windows';
import { useIsAdmin, useIsSuperAdmin } from '../../data/admins';
import { LITE } from '../../data/lite';
import { Glyph } from '../../ui/Icon';
import { leadGlyph } from '../../ui/glyphText';
import { pressKeys } from '../../ui/pressKeys';
import { settingsTabLabel } from '../settings/tabs';
import { findFeatures, type FeatureHit, type TopicRef } from './featureIndex';

const FIRST = 3;

let topicCache: readonly TopicRef[] | null = null;
let topicLoad: Promise<readonly TopicRef[]> | null = null;
function loadTopics(): Promise<readonly TopicRef[]> {
  topicLoad ??= import('../help/topics')
    .then((m) => (topicCache = m.ALL_HELP_TOPICS.map(({ id, icon, title, summary }) => ({ id, icon, title, summary }))))
    .catch(() => {
      // 끊겨서 못 받으면 설명서만 빠진다 - 다음에 칠 때 다시 받아 본다
      topicLoad = null;
      return [];
    });
  return topicLoad;
}

/** 줄 앞 배지 - 어디로 가는지 */
const BADGE: Record<FeatureHit['t'], string> = {
  run: 'bg-sky-50 text-sky-700 border-sky-200',
  setting: 'bg-slate-50 text-slate-700 border-slate-200',
  help: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};
const badgeText = (h: FeatureHit) => (h.t === 'run' ? '기능' : h.t === 'setting' ? `환경설정 · ${settingsTabLabel(h.entry.tab)}` : '설명서');

/** 줄 이름 앞 그림 - 창이면 그 창 그림, 설명서는 주제 그림 (이름이 그림으로 시작하면 그것만) */
const LEAD_PICTO = /^\p{Extended_Pictographic}/u;
const iconOf = (h: FeatureHit): string =>
  LEAD_PICTO.test(h.title) ? '' : h.t === 'run' ? (getWindowDef(h.id)?.icon ?? '') : h.t === 'help' ? h.topic.icon : '';

/** 어느 줄을 보이나 - features = 기능·환경설정, help = 설명서 */
export interface FeatureShow {
  features: boolean;
  help: boolean;
}
const SHOW_ALL: FeatureShow = { features: true, help: true };

export default function FeatureHits({
  term,
  onPicked,
  show = SHOW_ALL,
  expand = false,
  empty = null,
}: {
  term: string;
  onPicked: () => void;
  show?: FeatureShow;
  /** 앞 세 줄로 자르지 않고 모두 (설명서만 고른 때 - 이 묶음이 결과 전부다) */
  expand?: boolean;
  /** 찾은 것이 없을 때 대신 그릴 것 (설명서만 고른 때의 빈 안내) */
  empty?: ReactNode;
}) {
  const admin = useIsAdmin();
  const isSuper = useIsSuperAdmin();
  const [topics, setTopics] = useState<readonly TopicRef[]>(() => topicCache ?? []);
  const [all, setAll] = useState(false);
  const typed = term.trim() !== '';
  useEffect(() => {
    if (!typed || topicCache || !show.help) return;
    let alive = true;
    void loadTopics().then((t) => alive && setTopics(t));
    return () => {
      alive = false;
    };
  }, [typed, show.help]);
  const { features: showFeatures, help: showHelp } = show;
  const hits = useMemo(
    () =>
      findFeatures(term, { runnable: canRun, lite: LITE, phone: detectDeviceKind() === 'mobile', admin, super: isSuper, topics }).filter((h) =>
        h.t === 'help' ? showHelp : showFeatures,
      ),
    [term, admin, isSuper, topics, showFeatures, showHelp],
  );
  // 말을 바꾸면 다시 앞 세 줄만
  const [shownFor, setShownFor] = useState(term);
  if (shownFor !== term) {
    setShownFor(term);
    setAll(false);
  }
  // 설명서를 받는 동안은 빈 안내를 내지 않는다 (받고 나면 찾은 것이 생길 수 있다)
  if (!hits.length) return typed && showHelp && !topicCache ? null : empty;

  const pick = (h: FeatureHit) => {
    onPicked();
    if (h.t === 'run') runFromButton(h.id);
    else if (h.t === 'setting') openWindow('settings', { tab: h.entry.tab, section: h.entry.section });
    else openWindow('help', { topic: h.topic.id });
  };
  const shown = all || expand ? hits : hits.slice(0, FIRST);

  return (
    <div data-search-features={hits.length} className="p-2 bg-white border border-slate-200 rounded-xl space-y-1">
      <div className="flex items-center gap-1.5 px-1 text-xs font-bold text-slate-700">
        {showFeatures ? (
          <>
            <Glyph e="⚙️" /> {showHelp ? '기능 · 설정 · 설명서' : '기능 · 설정'}
          </>
        ) : (
          <>
            <Glyph e="📖" /> 설명서
          </>
        )}
        <span className="font-semibold text-slate-500">{hits.length}</span>
      </div>
      {shown.map((h) => {
        const icon = iconOf(h);
        return (
          <div
            key={h.key}
            data-search-feature={h.key}
            role="button"
            tabIndex={0}
            onKeyDown={pressKeys}
            onClick={() => pick(h)}
            title={h.t === 'run' ? '곧바로 엽니다' : h.t === 'setting' ? '환경설정 그 자리로 갑니다' : '사용 설명서 그 항목을 엽니다'}
            className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-blue-50/60 cursor-pointer transition-colors"
          >
            <span className={`shrink-0 px-1.5 py-0.5 rounded text-2xs font-bold border ${BADGE[h.t]}`}>{badgeText(h)}</span>
            <span className="min-w-0 truncate text-sm font-bold text-slate-800">
              {icon && (
                <>
                  <Glyph e={icon} />{' '}
                </>
              )}
              {leadGlyph(h.title)}
            </span>
          </div>
        );
      })}
      {!expand && hits.length > FIRST && (
        <button
          type="button"
          data-search-features-more
          onClick={() => setAll(!all)}
          className="w-full px-2 py-1 text-xs font-bold text-slate-500 hover:text-primary rounded-lg hover:bg-slate-50 cursor-pointer"
        >
          {all ? '접기' : `더 보기 (${hits.length - FIRST}개 더)`}
        </button>
      )}
    </div>
  );
}
