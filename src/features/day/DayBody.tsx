// 하루 화면의 몸통 - 수업·일정(나란히) + 메모 (DayScreen, 한눈에 화면을 쌓았을 때 - P24). 하루 화면을 고치면 둘 다 바뀐다.
//
//   [수업 (7) ┃ 일정 (5)]   ← 둘째 줄 토글 '수업'·'일정'. 하나만 켜면 남은 쪽이 다 쓴다, 둘 다 끄면 윗칸을 걷는다
//   [메모 (넓게)]
// 수업·일정을 나란히 두는 기준은 **본문 폭** 720px - 오른쪽 칸이 열려 본문이 좁아지면 위아래로 쌓는다(V4 그대로).
//   45rem(글자 100%에서 720px)으로 둔다 - 글자를 키우면 경계도 함께(P57-3 - px이면 글자 150%에서 수업 머리 단추가 옆 일정 칸 머리를 덮었다. CLAUDE.md 5장 '@container 경계는 rem').
// ┃ = 경계선(ui/SplitPane - P73 사용자 요청 '한눈에처럼 다른 화면도 크기 조절'): 나란히 설 때만, 끌어서 크기·두 번 누르면 기본(7 : 5).
//   비율은 이 기기에(app/boardPrefs dayPage - 한눈에 수업|일정과 따로). 나란히 서는 기준은 JS로 잰다(칸 폭 × 글자 % - 한눈에 BoardScreen과 같은 셈).
import { useRef } from 'react';
import { setBoardSplit, useBoardSplit } from '../../app/boardPrefs';
import { currentFontPage, useLayoutPrefs } from '../../app/layoutPrefs';
import { useNav } from '../../app/nav';
import { resetBoardRatio } from '../../app/resetTargets';
import { fontPercentOf } from '../../domain/fontScale';
import SplitPane from '../../ui/SplitPane';
import { useElementWidth } from '../../ui/useElementWidth';
import { unscaledWidth, useMainWidth } from '../../ui/useMainWidth';
import DayLessons from '../lessons/DayLessons';
import DayEvents from './DayEvents';
import DayJournal from './DayJournal';

/** 수업·일정을 나란히 두는 칸 폭 (글자 100%에서 - 45rem) */
const ROW_MIN = 720;

export default function DayBody({ date }: { date: string }) {
  const showEvents = useNav((s) => s.showEvents);
  const showClass = useNav((s) => s.showClass);
  const ratio = useBoardSplit('dayPage');
  // 글자 %를 곱한다 - rem 경계와 같게(한눈에 쌓기 화면이면 그 화면의 글자 %)
  const k = useLayoutPrefs((s) => fontPercentOf(s.fontSizes, currentFontPage())) / 100;
  const rowMin = ROW_MIN * k;
  const topRef = useRef<HTMLDivElement>(null);
  const mainWidth = useMainWidth();
  const row = unscaledWidth(useElementWidth(topRef, (w) => unscaledWidth(w) >= rowMin, mainWidth, rowMin)) >= rowMin;

  const lessons = <DayLessons date={date} />;
  const events = (
    <div className="flex flex-col gap-6">
      <DayEvents date={date} />
    </div>
  );

  return (
    <>
      {(showEvents || showClass) && (
        <div ref={topRef} data-day-top={row ? 'row' : 'stack'}>
          {showClass && showEvents ? (
            row ? (
              <SplitPane
                name="day-page"
                direction="row"
                ratio={ratio}
                onCommit={(r) => setBoardSplit('dayPage', r ?? resetBoardRatio('dayPage'))}
                minFirst={240 * k}
                minSecond={200 * k}
                label="수업 · 일정 칸 크기"
                className="items-stretch [&>[data-split-handle]]:mx-2"
                first={lessons}
                second={events}
              />
            ) : (
              <div className="flex flex-col gap-6">
                {lessons}
                {events}
              </div>
            )
          ) : showClass ? (
            lessons
          ) : (
            events
          )}
        </div>
      )}
      <div className="w-full">
        <DayJournal date={date} />
      </div>
    </>
  );
}
