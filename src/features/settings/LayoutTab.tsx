// 환경설정 '화면 배치' 탭 (P59 - 11-23 사용자 'ui 개선점 - 선택할 수 있는 요소는 환경설정에서 직접 선택'). 칸·카드·창이 어디에 어떻게 서는지.
//   글자·밝기·색(보이는 모양)는 '보기' 탭 · 이 탭은 배치 - 화면 표시·창 위치·시작 화면을 보기 탭에서 옮겼다(보기 탭이 아홉 구역이었다).
//   새 선택지의 값은 app/screenPrefs(계정에 PC·휴대폰 따로) - 기본값은 P59 전 모습 그대로. 휴대폰 구역은 휴대폰(손가락 화면)에서만 보인다.
//   카드 열(11-25 메모 요청 #206 - 칸마다 자동·1~5열)은 이 기기에만(app/cardCols) - 옛 휴대폰 구역의 '카드 열 2열 / 1열'을 바꿨다.
import { useState } from 'react';
import { setWindowPlace, useLayoutPrefs, windowPlace } from '../../app/layoutPrefs';
import { detectDeviceKind } from '../../app/deviceKind';
import { isPhoneTabHidden } from '../../app/route';
import { setEnableScrollNav, setStartupScope, setToggle, useNav } from '../../app/nav';
import { useShortcutTitle } from '../../app/keys';
import { setScreenPref, setSpaceOverlayOn, useScreenPrefs } from '../../app/screenPrefs';
import { setCardCols, useCardCols } from '../../app/cardCols';
import { CARD_COLS_OPTIONS, CARD_COLS_PANES, LINK_FIRST_OPTIONS, MEMO_NAV_OPTIONS, ORDER_ARROWS_OPTIONS, POPUP_STYLE_OPTIONS, STARTUP_OPTIONS, WEEK_START_OPTIONS, WEEK_LESSONS_OPTIONS, MONTH_LESSONS_OPTIONS } from '../../app/optionShortcuts';
import { setCommonSetting, useCommonSettings } from '../../app/prefs';
import { AdvancedFold, ChoiceRow, Choices, Section, ToggleRow } from './parts';

const POPUP_STYLE_DESC: Record<'pc' | 'mobile', string> = {
  pc: '오른쪽·왼쪽 칸 = 화면을 나눠 그쪽에 · 팝업창 = 창마다 브라우저 새 창(다른 모니터로 옮길 수 있고 자리·크기는 창마다 기억)',
  mobile: '오른쪽 칸 = 오른쪽에서 나오는 배너 · 가운데 창 = 화면 가운데에 (쓰는 칸은 늘 오른쪽)',
};

export default function LayoutTab() {
  const nav = useNav();
  const { popupStyle, sideAt } = useLayoutPrefs();
  const screen = useScreenPrefs();
  const cardCols = useCardCols();
  const weekStart = useCommonSettings((s) => s.weekStart);
  const linkFirst = useCommonSettings((s) => s.linkFirst);
  const [device] = useState(detectDeviceKind);
  const withShortcutKey = useShortcutTitle();
  // 휴대폰(손가락 화면)에는 단축키 안내를 적지 않는다 - 누를 키보드가 없다 (P59-3)
  // 휴대폰 시작 화면에는 아래 탭에 없는 한눈에·년간을 내지 않는다(P99-3 - 고르면 탭에 없는 화면으로 열렸다) · 이미 고른 값은 그대로 둔다
  const startupOptions = device === 'mobile' ? STARTUP_OPTIONS.filter((o) => o.value === 'last' || o.value === nav.startupScope || !isPhoneTabHidden(o.value)) : STARTUP_OPTIONS;
  const withKey: typeof withShortcutKey = (text, id) => (device === 'mobile' ? text : withShortcutKey(text, id));

  return (
    <div>
      <Section id="display" title="화면 표시" saved="split" desc="일정 · 수업은 둘째 줄 단추와 같은 값">
        <ToggleRow
          id="showWeekend"
          option="showWeekend"
          label="주말"
          hint={withKey('토·일 칸', 'toggleWeekend')}
          checked={nav.showWeekend}
          onChange={(v) => setToggle('showWeekend', v)}
        />
        <ToggleRow
          id="showEvents"
          option="showEvents"
          label="일정"
          hint={withKey('하루·주간·월간·년간의 일정', 'toggleEvents')}
          checked={nav.showEvents}
          onChange={(v) => setToggle('showEvents', v)}
        />
        <ToggleRow
          id="showClass"
          option="showClass"
          label="수업"
          hint={withKey('시간표와 교시', 'toggleClass')}
          checked={nav.showClass}
          onChange={(v) => setToggle('showClass', v)}
        />
        {/* P59-3 - 둘째 줄 단추를 숨겨도 값은 위 셋·단축키로 바꾼다 */}
        <ToggleRow
          id="headerToggles"
          option="headerToggles"
          label="둘째 줄에 일정·수업 단추"
          hint="끄면 날짜 줄이 넓어집니다 (값은 위에서 바꿉니다)"
          checked={screen.headerToggles}
          onChange={(v) => setScreenPref('headerToggles', v)}
        />
        {/* V4는 휴대폰 첫 화면에 손짓 안내를 띄웠지만 기본이 꺼져 있어 맞지 않았다 - 켜는 자리에 적는다 */}
        <ToggleRow
          id="enableScrollNav"
          option="enableScrollNav"
          label="스크롤로 페이지 이동"
          hint="맨 위·맨 아래에서 더 굴리면 이전·다음 날짜 · 휴대폰은 옆으로 밀면 이전·다음 화면"
          checked={nav.enableScrollNav}
          onChange={setEnableScrollNav}
        />
      </Section>

      <Section
        id="popupStyle"
        title="창 위치"
        saved="split"
        desc={POPUP_STYLE_DESC[device]}
      >
        <Choices name="popupStyle" option="popupStyle" value={windowPlace(popupStyle, sideAt, device)} onChange={setWindowPlace} options={POPUP_STYLE_OPTIONS[device]} />
      </Section>

      <Section id="startupScope" title="시작 화면" saved="split" desc="앱을 열 때 처음 화면 (새로고침은 보던 화면 그대로)">
        <Choices name="startupScope" option="startupScope" value={nav.startupScope} onChange={setStartupScope} options={startupOptions} />
      </Section>

      {/* 12-28 사용자 - 🔗 연결 단추를 누르면 먼저 열 것(계정에 하나 · 기본 새 메모 = P110 그대로). 이을 수 없는 자리(수업 → 수업 등)는 새 메모 */}
      <Section id="linkFirst" title="🔗 연결을 누르면" saved="all" desc="일정·메모·수업 칸의 🔗 연결 단추 - 먼저 열린 칸에서 다른 것도 고를 수 있습니다">
        <Choices name="linkFirst" option="linkFirst" value={linkFirst} onChange={(v) => setCommonSetting('linkFirst', v)} options={LINK_FIRST_OPTIONS} />
      </Section>

      {/* P93-7 - 처음엔 자주 바꾸는 것(화면 표시·창 위치·시작 화면)만, 나머지는 고급 */}
      <AdvancedFold names={`달력 · 카드 열${device === 'mobile' ? ' · 휴대폰 카드·메모' : ''} · 공간 겹쳐 보기`}>
        {/* P59-2 - 달력 모양. 한 주의 시작은 계정에 하나(사람을 따른다) - 한눈에 작은 달력·주간은 늘 월요일 */}
        <Section id="calendarLayout" title="달력">
          <ChoiceRow
            saved="all"
            label="한 주의 시작"
            hint="월간·년간·📅 작은 달력 (주간·한눈에는 늘 월요일)"
            name="weekStart"
            option="weekStart"
            value={weekStart}
            onChange={(v) => setCommonSetting('weekStart', v)}
            options={WEEK_START_OPTIONS}
          />
          <ToggleRow
            id="monthFit"
            option="monthFit"
            saved="split"
            label="월간 칸을 화면 높이에 맞추기"
            hint="달력 아래가 비지 않게 주마다 칸을 늘립니다"
            checked={screen.monthFit}
            onChange={(v) => setScreenPref('monthFit', v)}
          />
          <ChoiceRow
            saved="split"
            label="주간 수업"
            hint="주간·한눈에 요일 칸 - 머리줄 '수업'을 켠 때의 모양"
            name="weekLessons"
            option="weekLessons"
            value={screen.weekLessons}
            onChange={(v) => setScreenPref('weekLessons', v)}
            options={WEEK_LESSONS_OPTIONS}
          />
          <ChoiceRow
            saved="split"
            label="월간 수업"
            name="monthLessons"
            option="monthLessons"
            value={screen.monthLessons}
            onChange={(v) => setScreenPref('monthLessons', v)}
            options={MONTH_LESSONS_OPTIONS}
          />
        </Section>

        {/* #206 - 카드로 볼 때 한 줄의 카드 수, 칸마다 (목록 ☰은 늘 한 줄에 하나) · 자동 = 고르기 전 모습 · PC·휴대폰 모두, 이 기기에만 */}
        <Section id="cardCols" title="카드 열" saved="device" desc="카드로 볼 때 한 줄의 카드 수 - 자동은 휴대폰 2열, PC는 수업·일정 1열·메모 2~4열(칸 폭에 따라)">
          {CARD_COLS_PANES.map(({ key, label }) => (
            <ChoiceRow key={key} label={label} name={key} option={key} value={cardCols[key]} onChange={(v) => setCardCols(key, v)} options={CARD_COLS_OPTIONS} />
          ))}
        </Section>

        {/* P59-1 - 휴대폰(손가락 화면)에서만 듣는 것. 고르지 않으면 P59 전 모습 */}
        {device === 'mobile' && (
          <Section id="phoneCards" title="휴대폰 카드·메모" saved="split">
            <ChoiceRow
              label="카드 차례 단추 (▲▼)"
              hint="⇅ 누를 때만 = 칸 머리 ⇅를 누르면 그 칸 카드에 섭니다"
              name="orderArrows"
              option="orderArrows"
              value={screen.orderArrows}
              onChange={(v) => setScreenPref('orderArrows', v)}
              options={ORDER_ARROWS_OPTIONS}
            />
            <ChoiceRow
              label="메모 화면 라벨 칸"
              name="memoNavAt"
              option="memoNavAt"
              value={screen.memoNavAt}
              onChange={(v) => setScreenPref('memoNavAt', v)}
              options={MEMO_NAV_OPTIONS}
            />
            <ToggleRow id="cardTime" option="cardTime" label="메모 카드에 쓴 시각" checked={screen.cardTime} onChange={(v) => setScreenPref('cardTime', v)} />
          </Section>
        )}

        {/* P93-9 - 둘째 줄에 늘 보이던 'Ctrl+누르기 = 겹쳐 보기' 글을 여기로 (공유 그룹이 있을 때 둘째 줄 공간 칩) */}
        <Section id="spaceOverlay" title="공간 겹쳐 보기" saved="split">
          <ToggleRow
            id="spaceOverlay"
            option="spaceOverlay"
            label="공간 칩 Ctrl+누르기(휴대폰 길게 누르기) = 그 공간 일정도 겹쳐 보기"
            hint="개인·그룹 일정을 한 화면에 - 끄면 칩은 그 공간 하나만 봅니다"
            checked={screen.spaceOverlay}
            onChange={setSpaceOverlayOn}
          />
        </Section>
      </AdvancedFold>
    </div>
  );
}
