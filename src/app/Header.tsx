// 머리줄 첫 줄 (MENU.md 3-1, V4 Layout 머리줄).
//   PC     : SP5 · ⏳ D-Day · 🗑️ 휴지통 · (💬 대화 n) … ＋ 새로 · 🔍 검색 · [화면 탭] · (📂 공간) | ? · ⋮ · 사진
//   휴대폰 : SP5 · ⏳ · 🗑️ · (✉ n) · (💬 n) … 🔍 · (📂) | ? · ⋮ · 사진   (화면 탭은 아래 탭바, ＋는 탭바 위 둥근 단추)
//   📂 공간은 메모·학급 화면만(둘째 줄이 없는 화면) - 하루·주간·월간·년간은 둘째 줄 공간 칩(SpaceChips - P17-1).
//   💬 대화는 든 그룹이 있을 때(또는 안 읽은 대화가 있을 때 - P19-2, n = 안 읽은 방 수). ✉ 쪽지는 P41-3에 걷었다(대화가 같은 일을 한다).
// 단추는 단축키 id로 일을 부탁한다(keys.runShortcut) - 창이 들어오면 저절로 열린다.
// SPL5(라이트 - P66-2): 이름 SPL5 · 💬 대화·📅 못 보낸 일정이 없다 - 서버가 없고 로그인하지 않는다.
//   계정 칸은 같은 자리·모양의 SPL5 것(P87 12-12 사용자 'SP5와 같이' - 구글 계정 메일·다른 계정으로 바꾸기·로그아웃·SP5 로그인, app/LiteAccountMenu).
import { Suspense, useLayoutEffect, type ComponentType } from 'react';
import { createPortal } from 'react-dom';
import { ddayShortText, ddayText, primaryDDay } from '../domain/dday';
import type { ShortcutId } from '../domain/shortcuts';
import { useCurrentSpaceId, useSession, useSpacePickerShown } from '../data/session';
import { APP_NAME, LITE } from '../data/lite';
import { setSpaceChoice, useMySpaces } from '../data/spaceChoice';
import { askLogout } from '../features/auth/askLogout';
import GcalPendingButton from '../features/gcal/GcalPendingButton';
import ChatHeaderButton from '../features/chat/ChatHeaderButton';
import { useChatUnread } from '../features/chat/unread';
import { chatCountLabel } from '../domain/chatCore';
import { canRun, runFromButton, useShortcutOverrides, useShortcutTitle } from './keys';
import { MORE_MENU } from './moreMenu';
import { useCommonSettings } from './prefs';
import { setScope, useNav } from './nav';
import { toggleMemoView, useMemoView } from '../features/memo/memoView';
import { SCREENS } from './screens';
import { isDatelessScope } from './route';
import { formatActionBinding, resolveBindings, SHORTCUT_ACTIONS } from '../domain/shortcuts';
import { useToday } from '../ui/useToday';
import { shortcutTarget } from '../ui/shortcutTarget';
import { Glyph, Icon } from '../ui/Icon';
import { AvatarFace } from '../ui/AvatarFace';
import { useDropdown } from '../ui/useDropdown';
import { lazyWithReload } from './lazyWithReload';

// SPL5 계정 칸 (P87 - 구글 계정 메일·다른 계정으로 바꾸기·로그아웃·SP5 로그인) - 라이트에서만 그려 나눠 받는다.
// 정적으로 부르면 SP5 첫 화면 조각에 라이트 글·모듈이 남는다(죽은 갈래를 걷기 전에 조각을 나눈다 - LiteRunners와 같다).
// 상수 갈래로 감싸 SP5 앱 파일에는 그 조각도 생기지 않는다
const LiteAccountMenu: ComponentType = LITE
  ? lazyWithReload(
      () => import('./LiteAccountMenu'),
      () => null,
    )
  : () => null;
/** 받는 동안 같은 자리를 비워 둔다 (오른쪽 끝 단추들이 밀리지 않게) */
const LITE_ACCOUNT_SLOT = <span aria-hidden className="w-6 h-6 pointer-coarse:w-[28px] pointer-coarse:h-[28px] sm:w-8 sm:h-8 shrink-0" />;

/**
 * 단축키·밀기·뒤로가기로 화면이 바뀌면 앞 화면 탭(머리줄·휴대폰 탭바)에 남은 초점을 놓는다 (메모 요청 #217).
 * 월간 탭을 누른 뒤 숫자 키로 다른 화면을 보면 월간 탭에 진한 테두리(초점)가 남아 지금 화면처럼 보였고, 그 탭이 Space를 받았다.
 * 그리기 전(layout)에 놓아 테두리가 한 번도 보이지 않게 한다.
 */
function useLeaveStaleScopeTab(scope: string) {
  useLayoutEffect(() => {
    const el = document.activeElement;
    if (!(el instanceof HTMLElement)) return;
    const tab = el.dataset.scopeTab ?? el.dataset.tabbarTab;
    if (tab !== undefined && tab !== scope) el.blur();
  }, [scope]);
}

/** 머리줄 작은 단추 (V4 모양) */
const HEAD_BTN =
  'p-1 sm:px-2.5 sm:py-1.5 rounded-lg sm:rounded-xl text-xs font-bold transition-all flex items-center gap-0 sm:gap-1 shadow-xs shrink-0';

export default function Header() {
  const scope = useNav((s) => s.scope);
  const user = useSession((s) => s.user);
  const withShortcut = useShortcutTitle();
  const primary = useCommonSettings((st) => primaryDDay({ list: st.ddays, pick: st.ddayPick }));
  const today = useToday();
  // 하루 화면에서 오늘이 아닌 날을 보면 칩 괄호에 그날 기준 (P95 12-16 사용자 'D-22(21)로' - 옛 둘째 줄 날짜 옆 칩을 여기로 모았다)
  const viewDate = useNav((s) => (s.scope === 'day' && s.date !== today ? s.date : null));
  const viewDDay = primary && viewDate ? ddayText(primary.date, viewDate).text : null;
  // 어느 계정으로 들어와 있는지 언제든 확인할 수 있게 (V4 - 계정이 여럿이면 화면만 봐서는 알 수 없었다)
  const accountTitle = user?.email ? `${user.displayName || '사용자'} (${user.email})` : user?.displayName || '사용자';
  useLeaveStaleScopeTab(scope);

  return (
    <div className="flex items-center gap-2 max-w-7xl mx-auto w-full">
      {/* 자리가 모자라면 겹치는 대신 검색·화면 탭 묶음이 아랫줄로 내려간다 (V4) */}
      <div className="flex flex-wrap items-center justify-between flex-1 gap-x-0.5 sm:gap-x-4 gap-y-1.5 pr-1 sm:pr-2 min-w-0">
        <div className="flex items-center gap-0.5 sm:gap-2 shrink">
          <h1 data-app-name={APP_NAME} className="text-base sm:text-xl font-extrabold text-primary tracking-tighter pr-0 sm:pr-1 shrink-0">{APP_NAME}</h1>
          {/* ⏳ D-Day - 고른 것이 있으면 이름·남은 날(오늘 기준). 좁은 화면에서도 남은 날은 보인다(V4).
              하루 화면에서 다른 날을 보면 뒤에 흐린 괄호 = 그날 기준 'D-22(21)'(P95 - 오늘을 보면 없다)
              P93-5: 단추는 휴지통과 같은 회색, 남은 날 글자만 붉게(옛 단추 통째 붉음 - 머리줄에서 가장 눈에 띄어 경고처럼 보였다) */}
          <button
            type="button"
            data-header-dday
            {...shortcutTarget('dday')}
            onClick={() => runFromButton('dday')}
            className={`${HEAD_BTN} bg-slate-100 hover:bg-slate-200 text-slate-600`}
            title={withShortcut(
              primary && viewDDay ? `학사 D-Day 관리 - ${primary.title}: 오늘 기준 ${ddayText(primary.date, today).text}, 괄호 = 보고 있는 날 기준 ${viewDDay}` : '학사 D-Day 관리',
              'dday',
            )}
          >
            <Icon name="hourglass" />
            {primary ? (
              <>
                <span className="hidden sm:inline">{primary.title}</span>
                <strong data-header-dday-text className="text-rose-700 font-extrabold text-xs">
                  {ddayText(primary.date, today).text}
                </strong>
                {viewDate && (
                  <span data-header-dday-view className="sm:-ml-1 text-rose-700 font-semibold text-xs opacity-70">
                    ({ddayShortText(primary.date, viewDate)})
                  </span>
                )}
              </>
            ) : (
              <span className="hidden sm:inline">D-Day</span>
            )}
          </button>
          {/* 휴지통은 휴대폰에서도 맨 위에 (V4 사용자 결정) */}
          <button
            type="button"
            data-header-trash
            {...shortcutTarget('trash')}
            onClick={() => runFromButton('trash')}
            className={`${HEAD_BTN} bg-slate-100 hover:bg-slate-200 text-slate-600`}
            title={withShortcut('휴지통', 'trash')}
            aria-label="휴지통"
          >
            <Icon name="trash-2" />
            <span className="hidden sm:inline">휴지통</span>
          </button>
          {/* 💬 대화 n (든 그룹이 있을 때 - P19-2) */}
          {!LITE && <ChatHeaderButton className={HEAD_BTN} />}
          {/* 📅 못 보낸 일정 N (구글 캘린더 - 있을 때만, P8-1) */}
          {!LITE && <GcalPendingButton className={HEAD_BTN} />}
        </div>

        <div className="flex flex-wrap items-center gap-0.5 sm:gap-2 gap-y-1.5 shrink min-w-0">
          <NewMenu />
          {/* 메모 화면에서만 - 카드 ↔ 목록 보기 (그림만, P10-5 사용자 의견 5e) */}
          {scope === 'memo' && <MemoViewButton className={`${HEAD_BTN} bg-slate-100 hover:bg-slate-200 text-slate-600 shadow-none`} />}
          <button
            type="button"
            data-header-search
            {...shortcutTarget('search')}
            onClick={() => runFromButton('search')}
            className={`${HEAD_BTN} bg-slate-100 hover:bg-slate-200 text-slate-600 shadow-none`}
            title={withShortcut('검색', 'search')}
          >
            <Icon name="search" />
            <span className="hidden sm:inline">검색</span>
          </button>
          {/* 화면 탭 - 좁은 화면에서는 아래 탭바(MobileTabBar)가 대신한다 */}
          <div className="hidden sm:flex bg-slate-100 p-1 rounded-xl gap-1 shrink-0 overflow-hidden">
            {SCREENS.map((s) => (
              <button
                key={s.id}
                type="button"
                data-scope-tab={s.id}
                {...shortcutTarget(s.shortcut)}
                aria-pressed={scope === s.id}
                onClick={() => setScope(s.id)}
                title={withShortcut(`${s.label} 화면`, s.shortcut)}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                  scope === s.id ? 'bg-white text-primary shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          {/* 📂 공간 고르기 (공유 그룹이 있을 때 - P8-4). 메모·학급 화면만 - 다른 화면은 둘째 줄 공간 칩(P17-1) */}
          {isDatelessScope(scope) && <SpaceSelect />}
        </div>
      </div>

      {/* 오른쪽 끝 - 드롭다운이 잘리지 않게 줄바꿈 묶음 밖에 둔다 */}
      <div className="flex items-center gap-0.5 sm:gap-2 shrink-0 pl-1 border-l border-slate-200">
        {/* 🖨️ 인쇄 - ⋮ 안에만 있어 못 찾는다는 요청(#246)으로 PC 머리줄에도 둔다(휴대폰은 좁아 ⋮ 안) */}
        <button
          type="button"
          data-header-print
          onClick={() => runFromButton('print')}
          className="hidden sm:flex w-8 h-8 items-center justify-center bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl transition-colors"
          title={withShortcut('이 화면 인쇄', 'print')}
          aria-label="이 화면 인쇄"
        >
          <Glyph e="🖨️" />
        </button>
        {/* ? 설명서 - 휴대폰은 숨긴다(머리줄이 두 줄로 꺾여서 - P76, ⋮ '사용 설명서'와 같다) */}
        <button
          type="button"
          data-header-help
          {...shortcutTarget('help')}
          onClick={() => runFromButton('help')}
          className="hidden sm:flex w-8 h-8 items-center justify-center bg-slate-100 hover:bg-slate-200 text-slate-600 font-black rounded-xl text-sm transition-colors"
          title={withShortcut('사용 설명서', 'help')}
          aria-label="사용 설명서"
        >
          ?
        </button>
        <MoreMenu />
        {!LITE && <AccountMenu title={accountTitle} />}
        {LITE && (
          <Suspense fallback={LITE_ACCOUNT_SLOT}>
            <LiteAccountMenu />
          </Suspense>
        )}
      </div>
    </div>
  );
}

/** 메뉴 항목 오른쪽의 단축키 (정한 것이 없으면 아무것도 · 휴대폰(손가락 화면)은 적지 않는다 - 누를 키보드가 없다, P89-9) */
function MenuKey({ id }: { id: ShortcutId }) {
  const overrides = useShortcutOverrides((s) => s.overrides);
  const binding = resolveBindings(overrides)[id];
  if (!binding.key) return null;
  const action = SHORTCUT_ACTIONS.find((a) => a.id === id)!;
  return <kbd className="ml-auto pl-2 shrink-0 text-2xs font-mono font-bold text-slate-500 whitespace-nowrap pointer-coarse:hidden">{formatActionBinding(action, binding)}</kbd>;
}

const NEW_ITEMS: Array<{ id: ShortcutId; icon: string; label: string }> = [
  { id: 'newEvent', icon: '📅', label: '새 일정' },
  { id: 'newNote', icon: '📝', label: '그날 새 메모' },
  { id: 'newMemo', icon: '🗒️', label: '날짜 없는 새 메모' },
];

function NewItems({ close }: { close: () => void }) {
  return (
    <>
      {NEW_ITEMS.map((it) => (
        <button
          key={it.id}
          type="button"
          data-new={it.id}
          {...shortcutTarget(it.id)}
          onClick={() => {
            close();
            runFromButton(it.id);
          }}
          className={`w-full px-4 py-2 text-left font-bold flex items-center gap-2 hover:bg-slate-50 hover:text-primary ${
            canRun(it.id) ? 'text-slate-700' : 'text-slate-500'
          }`}
        >
          <Glyph e={it.icon} /> {it.label}
          <MenuKey id={it.id} />
        </button>
      ))}
    </>
  );
}

/**
 * 둥근 ＋ (휴대폰 - 탭바 위 오른쪽). 어느 화면에서나 새 일정·기록·메모 (V5 새 기능).
 * PC 머리줄의 '＋ 새로'는 뺐다(P10-1 사용자 의견 6d) - PC는 칸마다 '+ 추가'와 단축키 '새 일정'.
 * 둥근 ＋와 그 목록은 body에 그린다 - 머리줄은 backdrop-blur라 fixed의 기준이 되어, 머리줄 안에 두면 화면 맨 위에 반쯤 걸렸다(P9-3 390px 점검).
 */
function NewMenu() {
  const { open, setOpen, ref, portalRef } = useDropdown();
  return (
    <div className="contents" ref={ref}>
      {createPortal(
        <div ref={portalRef} className="sm:hidden">
          <button
            type="button"
            data-new-fab
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            className="fixed right-4 z-40 w-12 h-12 rounded-full bg-primary text-white text-2xl font-bold shadow-lg flex items-center justify-center"
            style={{ bottom: 'calc(4.5rem + env(safe-area-inset-bottom))' }}
            title="새로 만들기"
            aria-label="새로 만들기"
          >
            ＋
          </button>
          {open && (
            <div data-new-list className="fixed right-4 bottom-36 w-48 bg-white rounded-xl shadow-lg border border-slate-200 py-2 z-50 text-xs">
              <NewItems close={() => setOpen(false)} />
            </div>
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}

/** 계정 사진 (없으면 이름 첫 글자) */
function Avatar({ size }: { size: 'sm' | 'lg' }) {
  const user = useSession((s) => s.user);
  return <AvatarFace size={size} photo={user?.photoURL || undefined} letter={user?.displayName || '선'} />;
}

/**
 * 계정 칸 (MENU 3-5): 사진을 누르면 이름·메일·로그아웃. V4는 PC 머리줄에 로그아웃 단추, 휴대폰은 ⋮에 두었다.
 * 👥 공유 그룹(만들기·참여·관리)은 P8-4에서 이 칸에 더한다.
 */
function AccountMenu({ title }: { title: string }) {
  const { open, setOpen, ref } = useDropdown();
  const user = useSession((s) => s.user);
  const groupCount = useMySpaces((s) => s.groups.length);
  const chatUnread = useChatUnread();
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        data-account
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        title={title}
        aria-label={`계정: ${title}`}
        className="flex items-center justify-center rounded-full cursor-pointer"
      >
        <Avatar size="sm" />
      </button>
      {open && (
        <div data-account-panel className="absolute right-0 top-10 w-72 bg-white rounded-xl shadow-lg border border-slate-200 py-2 z-50 text-xs">
          <div className="flex items-center gap-3 px-4 py-2">
            <Avatar size="lg" />
            <div className="min-w-0">
              <div data-account-name className="text-sm font-black text-slate-800 truncate">
                {user?.displayName || '이름 없음'}
              </div>
              <div data-account-email className="text-xs text-slate-500 truncate">
                {user?.email}
              </div>
            </div>
          </div>
          <div className="border-t border-slate-100 mt-1 pt-1">
            <button
              type="button"
              data-account-groups
              {...shortcutTarget('group')}
              onClick={() => {
                setOpen(false);
                runFromButton('group');
              }}
              className="w-full px-4 py-2 text-left font-bold flex items-center gap-2 text-slate-700 hover:bg-slate-50 hover:text-primary cursor-pointer"
            >
              <Icon name="users" /> 공유 그룹
              {groupCount > 0 && <span className="ml-auto text-2xs text-slate-500">{groupCount}개</span>}
            </button>
            <button
              type="button"
              data-account-chat
              {...shortcutTarget('chat')}
              onClick={() => {
                setOpen(false);
                runFromButton('chat');
              }}
              className="w-full px-4 py-2 text-left font-bold flex items-center gap-2 text-slate-700 hover:bg-slate-50 hover:text-primary cursor-pointer"
            >
              <Icon name="message-circle" /> 대화
              {chatUnread > 0 && <span className="ml-auto text-2xs font-black text-primary">안 읽음 {chatCountLabel(chatUnread)}</span>}
            </button>
            <button
              type="button"
              data-logout
              onClick={() => {
                setOpen(false);
                void askLogout();
              }}
              className="w-full px-4 py-2 text-left font-bold flex items-center gap-2 text-slate-700 hover:bg-slate-50 hover:text-red-600 cursor-pointer"
            >
              <Icon name="log-out" /> 로그아웃
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * 📂 공간 고르기 (P8-4 - V4 '📂 공간 선택'). 든 그룹이 있을 때만(또는 그룹을 보고 있을 때). 고른 것은 이 기기에(data/spaceChoice).
 * 목록 끝 '👥 그룹 관리…' = 공유 그룹 창. 메모·학급 화면만(P17-1 사용자 - 다른 화면은 둘째 줄 공간 칩).
 */
function SpaceSelect() {
  const { open, setOpen, ref } = useDropdown();
  const shown = useSpacePickerShown();
  const uid = useSession((s) => s.user?.uid);
  const groups = useMySpaces((s) => s.groups);
  const current = useCurrentSpaceId();
  if (!shown || !uid) return null;
  const now = groups.find((g) => g.id === current);
  const pick = (sid: string | null) => {
    setOpen(false);
    setSpaceChoice(uid, sid);
  };
  const item = (on: boolean) => `w-full px-4 py-2 text-left font-bold flex items-center gap-2 hover:bg-slate-50 cursor-pointer ${on ? 'text-primary' : 'text-slate-700'}`;
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        data-space-select={current ?? ''}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        title={`공간 고르기 (개인 / 공유 그룹) - 지금: ${now ? now.name : '개인'}`}
        className={`${HEAD_BTN} border ${now ? 'bg-amber-50 border-amber-300 text-amber-800' : 'bg-slate-50 border-slate-200 text-slate-600'}`}
      >
        {/* 휴대폰은 그림만(🔒 개인 / 👥 그룹 - 이름은 누르면 뜨는 목록에) - 이름 글자에 머리줄이 두 줄로 꺾였다(P76) */}
        <span className="hidden sm:inline-flex"><Icon name="folder-open" /></span>
        <Icon name={now ? 'users' : 'lock'} />
        <span className="hidden sm:inline max-w-32 truncate">{now ? now.name : '개인'}</span>
      </button>
      {open && (
        <div data-space-list className="absolute left-0 top-10 w-60 bg-white rounded-xl shadow-lg border border-slate-200 py-2 z-50 text-xs">
          <button type="button" data-space-option={`u_${uid}`} onClick={() => pick(null)} className={item(!now)}>
            <Icon name="lock" /> 개인 공간
          </button>
          {groups.map((g) => (
            <button key={g.id} type="button" data-space-option={g.id} onClick={() => pick(g.id)} className={item(g.id === current)}>
              <Icon name="users" /> <span className="truncate">{g.name}</span>
            </button>
          ))}
          <div className="border-t border-slate-100 mt-1 pt-1">
            <button
              type="button"
              data-space-manage
              {...shortcutTarget('group')}
              onClick={() => {
                setOpen(false);
                runFromButton('group');
              }}
              className={item(false)}
            >
              <Icon name="users" /> 그룹 관리…
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** ⋮ 메뉴 - 4구역 8항목 (moreMenu.ts). 구역 안의 차례는 자주 쓰는 것이 위. */
function MoreMenu() {
  const { open, setOpen, ref } = useDropdown();
  const scope = useNav((s) => s.scope);
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        data-more-menu
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="w-6 h-6 sm:w-8 sm:h-8 flex items-center justify-center bg-slate-100 hover:bg-slate-200 text-slate-700 font-black rounded-lg sm:rounded-xl text-sm sm:text-base transition-colors"
        title="더보기 메뉴"
      >
        ⋮
      </button>
      {open && (
        <div data-more-list className="absolute right-0 top-10 w-72 max-h-[80vh] overflow-y-auto bg-white rounded-xl shadow-lg border border-slate-200 py-2 z-50 text-xs">
          {MORE_MENU.map((section) => (
            <div key={section.section} role="group" aria-label={section.section} data-menu-section={section.section} className="border-t border-slate-100 first:border-t-0 mt-1 pt-1">
              <div className="px-4 pt-1.5 pb-0.5 text-2xs font-black text-slate-500 tracking-wide select-none">{section.section}</div>
              {section.items
                .filter((item) => !item.screens || item.screens.includes(scope))
                .map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    data-menu-item={item.id}
                    {...shortcutTarget(item.id)}
                    onClick={() => {
                      setOpen(false);
                      runFromButton(item.id);
                    }}
                    className={`w-full px-4 py-2 text-left font-bold flex items-center gap-2 hover:bg-slate-50 hover:text-primary ${
                      canRun(item.id) ? 'text-slate-700' : 'text-slate-500'
                    }`}
                  >
                    <Glyph e={item.icon} /> {item.label}
                    <MenuKey id={item.id} />
                  </button>
                ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** 메모 화면 보기 바꾸기 - 지금이 카드면 ☰(목록으로), 목록이면 ▦(카드로) */
function MemoViewButton({ className }: { className: string }) {
  const view = useMemoView((s) => s.view);
  const label = view === 'card' ? '목록으로 보기 (한 줄에 메모 하나)' : '카드로 보기';
  return (
    <button type="button" data-memo-view-toggle={view} onClick={toggleMemoView} className={className} title={label} aria-label={label}>
      <span aria-hidden>{view === 'card' ? '☰' : '▦'}</span>
    </button>
  );
}
