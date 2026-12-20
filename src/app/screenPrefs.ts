// 화면 배치 고르기 (P59 - 11-23 사용자 'ui 개선점(PC·휴대폰) - 선택할 수 있는 요소는 환경설정에서 직접 선택할 수 있게').
//   환경설정 '화면 배치' 탭이 고르는 칸·카드 모양. 기본값은 모두 지금(P59 전) 모습 그대로 - 바꾸고 싶은 사람만 고른다(PLAN 5장 'P59' ②).
//   계정 기기 칸(PC·휴대폰 따로 - app/prefs DEVICE_PREFS)과 맞추고, 여기 값은 이 기기 사본(열자마자 그리기용 - layoutPrefs와 같은 꼴).
//
//   휴대폰(손가락 화면)에서만 듣는 것 - 환경설정도 휴대폰에서만 보인다:
//     memoNavAt   메모 화면 라벨 칸 - 왼쪽 칸 / 위 칩 줄(휴대폰 기본 - P99 12-20) (좁은 화면에서 왼쪽 칸이 116px을 차지해 카드가 100px쯤이었다)
//     (옛 phoneCols '카드 열 2열 / 1열'은 칸마다 고르는 '카드 열'(app/cardCols - 이 기기에만, PC에서도)로 바꿨다 - 11-25 메모 요청 #206)
//     orderArrows 카드 ▲▼ - 늘 / 칸 머리 ⇅를 눌렀을 때만(기본 - 11-27 P61 사용자 '추천대로': 휴대폰 2열 일정 카드에서 ▲▼가 한 줄을 통째로,
//                 수업 목록 줄 앞 절반을 차지했다. 고르지 않은 휴대폰은 모두 이것 - 계정에는 기본과 다른 값만 적힌다) (html data-order-arrows - index.css가 숨긴다)
//     cardTime    메모 카드 쓴 시각 - 보이기(기본) / 숨기기 (html data-card-time - index.css가 숨긴다)
//
//   PC·휴대폰 모두 (P59-2):
//     monthFit    월간 칸 높이 - 내용만큼(기본) / 화면에 맞추기 (1400×900에서 달력 아래 250px가 비었다)
//     weekLessons 주간 수업 - 교시마다 한 줄(PC 기본) / 과목 칩(휴대폰 기본 - P99 12-20) (휴대폰 주간 하루 칸의 절반이 수업이었다)
//
//   휴대폰만 기본이 다른 것 (P99 12-20 사용자 결정 카드 '주간만 과목 칩으로 줄이기'·'라벨 칸만 위 칩 줄로' - PLAN 5장 'P99 정한 것' ⓓ):
//     기본은 기기 종류마다(screenDefaultsFor) - 계정 기기 칸(settings/pc·mobile)도 그 종류 기본과 다른 것만 적는다(app/prefs devicePrefsFor).
//     고른 적 없는 휴대폰(그 칸이 계정에 없다)은 모두 새 기본 - 옛 기본(왼쪽 칸·한 줄)을 고른 것과 가를 수 없다(P61 orderArrows와 같다).
//     이 기기 사본(sp5-screen)은 통째로 남아 있어 판 1로 옛 기본 값을 걷는다(걷지 않으면 문서가 없는 휴대폰이 옛 값을 '고른 값'으로 올린다).
//     monthLessons 월간 수업 - 과목 칩(기본) / '수업 n' 한 칩 (휴대폰 월간 칸마다 칩 세 줄이 일정을 두세 글자로 밀어냈다)
//     머리줄 '수업' 단추는 그대로 모든 화면의 수업을 켜고 끈다 - 이 둘은 켠 때의 모양
//     headerToggles 머리줄 둘째 줄 일정·수업 단추(주말 단추는 12-11 P82에 뺐다) - 보이기(기본) / 숨기기 (같은 값을 환경설정 화면 표시·단축키로 바꾼다 - 휴대폰 날짜 제목 자리)
//     buildId     화면 오른쪽 아래 빌드 번호 - 보이기(기본) / 숨기기 (주간 일요일 칸 + 단추와 겹쳐 보였다 · 환경설정 앱 탭에는 늘 있다)
//     spaceOverlay 공간 칩 Ctrl·Shift+누르기(휴대폰 길게 누르기) = 겹쳐 보기 - 켜기(기본) / 끄기 (P93-9 12-16 사용자 결정 카드 '클립보드 걷기 + 둘 고급으로' -
//                 둘째 줄에 늘 보이던 'Ctrl+누르기 = 겹쳐 보기' 글을 걷고 환경설정 화면 배치 '고급'에서 고른다. 끄면 칩은 그냥 누르기만)
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useSpaceOverlay } from '../data/spaceChoice';
import { detectDeviceKind, type DeviceKind } from './deviceKind';

export type MemoNavAt = 'side' | 'top';
export type OrderArrowsMode = 'always' | 'toggle';
export type WeekLessons = 'rows' | 'chips';
export type MonthLessons = 'chips' | 'count';

export interface ScreenPrefs {
  memoNavAt: MemoNavAt;
  orderArrows: OrderArrowsMode;
  cardTime: boolean;
  monthFit: boolean;
  weekLessons: WeekLessons;
  monthLessons: MonthLessons;
  headerToggles: boolean;
  buildId: boolean;
  spaceOverlay: boolean;
}

/** PC 기본 = P59 전 모습 */
const PC_DEFAULTS: ScreenPrefs = { memoNavAt: 'side', orderArrows: 'toggle', cardTime: true, monthFit: false, weekLessons: 'rows', monthLessons: 'chips', headerToggles: true, buildId: true, spaceOverlay: true };
/** 휴대폰만 다른 기본 (P99 12-20 사용자 결정 카드 - 위 머리 글) */
const PHONE_DEFAULTS: ScreenPrefs = { ...PC_DEFAULTS, memoNavAt: 'top', weekLessons: 'chips' };

/** 그 기기 종류의 기본 (계정 기기 칸 settings/pc·mobile이 그 종류 기본과 다른 것만 적는다) */
export const screenDefaultsFor = (kind: DeviceKind): ScreenPrefs => (kind === 'mobile' ? PHONE_DEFAULTS : PC_DEFAULTS);

/** 이 기기의 기본 */
export const SCREEN_DEFAULTS: ScreenPrefs = screenDefaultsFor(detectDeviceKind());
export const SCREEN_KEYS = Object.keys(SCREEN_DEFAULTS) as ReadonlyArray<keyof ScreenPrefs>;

/**
 * 판 0(P99 전) 사본 → 판 1: 옛 기본과 같은 휴대폰 두 값을 걷어 이 기기 기본을 따르게 한다(위 머리 글).
 * PC는 기본이 그대로라 걷어도 같은 값이다.
 */
export function migrateScreenCopy(persisted: unknown, version: number): Partial<ScreenPrefs> {
  const p = persisted && typeof persisted === 'object' ? { ...(persisted as Partial<ScreenPrefs>) } : {};
  if (version < 1) {
    if (p.memoNavAt === 'side') delete p.memoNavAt;
    if (p.weekLessons === 'rows') delete p.weekLessons;
  }
  return p;
}

export const useScreenPrefs = create<ScreenPrefs>()(
  persist((): ScreenPrefs => ({ ...SCREEN_DEFAULTS }), { name: 'sp5-screen', version: 1, migrate: (p, v) => migrateScreenCopy(p, v) as ScreenPrefs }),
);

export const setScreenPref = <K extends keyof ScreenPrefs>(key: K, value: ScreenPrefs[K]) => useScreenPrefs.setState({ [key]: value } as Partial<ScreenPrefs>);

/** CSS로 되는 것은 html 표시로 - 카드마다 값을 읽지 않는다(그리기를 늘리지 않게) */
function applyHtmlMarks(p: ScreenPrefs) {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  if (p.orderArrows === 'toggle') html.dataset.orderArrows = 'toggle';
  else delete html.dataset.orderArrows;
  if (!p.cardTime) html.dataset.cardTime = 'off';
  else delete html.dataset.cardTime;
}
applyHtmlMarks(useScreenPrefs.getState());
useScreenPrefs.subscribe(applyHtmlMarks);

/** 공간 겹쳐 보기를 끄면(환경설정·단축키·다른 기기에서 맞춘 값 모두) 겹쳐 보던 공간도 걷는다 - 끈 뒤에 다시 켤 길이 칩에 없다 */
export const setSpaceOverlayOn = (on: boolean) => setScreenPref('spaceOverlay', on);
useScreenPrefs.subscribe((p, prev) => {
  if (!p.spaceOverlay && prev.spaceOverlay && useSpaceOverlay.getState().sids.length) useSpaceOverlay.setState({ sids: [] });
});

// 같은 기기의 다른 창(큰 창 ↔ 팝업창 - 창 위치 '팝업창'이면 환경설정도 팝업창)이 바꾼 값은 저장소 알림으로 받는다
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === 'sp5-screen') void useScreenPrefs.persist.rehydrate();
  });
}
