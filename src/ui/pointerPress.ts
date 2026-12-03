// 마우스·손가락으로 누른 곳 (메모 요청 #217).
//   마우스로 누른 단추·카드는 초점을 쥔 채 남는다. 그 뒤 수식키 없는 Space·Enter를 '그것을 키보드로 누르기'(P22-7·#149)로 보면
//   Space 단축키가 그 단추를 다시 누르는 것으로 빠졌다 - 월간 탭을 누르고 숫자 키로 다른 화면을 본 뒤 Space(오늘로)를 누르자 월간으로 돌아갔다.
//   그래서 키보드로 누르기는 Tab·창이 옮겨 준 초점일 때만 - 마우스·손가락으로 누른 그것 위에서는 단축키가 먼저다(app/keys).
//   카드(pressKeys)는 앱보다 먼저 키를 받아서, 그 키를 받을 단축키가 있는지 app/keys가 알려 준다(setPressKeyClaim).
let pointerAt: Node | null = null;
let claim: (e: KeyboardEvent) => boolean = () => false;

const remember = (e: Event) => {
  pointerAt = e.target instanceof Node ? e.target : null;
};
/** 초점이 누른 곳 밖으로 옮겨 가면(Tab·창이 연 칸) 잊는다 - Tab으로 다시 돌아온 단추는 키보드 초점이다 */
const forget = (e: Event) => {
  if (pointerAt && !(e.target instanceof Node && e.target.contains(pointerAt))) pointerAt = null;
};

/** 누른 곳 듣기를 켠다 (껍데기 - app/keys useAppKeys). 끄는 함수를 돌려준다 */
export function trackPointerPress(): () => void {
  window.addEventListener('pointerdown', remember, true);
  window.addEventListener('focusin', forget, true);
  return () => {
    window.removeEventListener('pointerdown', remember, true);
    window.removeEventListener('focusin', forget, true);
    pointerAt = null;
  };
}

/** 초점이 든 이것이 마우스·손가락으로 누른 그것(또는 그 안을 누른 것)인가 */
export function pressedByPointer(el: Element): boolean {
  return !!pointerAt && el.contains(pointerAt);
}

/** 이 키(수식키 없는 Space·Enter)를 받을 단축키가 있나 - app/keys가 단다. 되돌리는 함수를 돌려준다 */
export function setPressKeyClaim(fn: (e: KeyboardEvent) => boolean): () => void {
  claim = fn;
  return () => {
    if (claim === fn) claim = () => false;
  };
}

/** 카드를 마우스로 누른 뒤 친 Space·Enter를 단축키에 넘기나 (ui/pressKeys) - 받을 단축키가 없으면 전처럼 누르기 */
export function shortcutTakesPress(el: Element, e: KeyboardEvent): boolean {
  return pressedByPointer(el) && claim(e);
}
