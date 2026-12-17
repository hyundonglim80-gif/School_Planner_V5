// 처음 쓰는 선생님 안내 창 글 (P97 - PLAN 5장 'P97 정한 것'). 열림·기억·저절로 여는 때는 firstGuideGate.
//   한 화면(휴대폰 360×640도 스크롤 없이) - 꼭 알아야 할 다섯 가지를 그림 + 굵은 이름 + 한 줄로.
//   PC와 휴대폰은 여는 자리가 달라 줄 글만 다르다(둥근 ＋·⋮ 설명서·Ctrl+F). 저절로 연 창만 '다시 보지 않기'.
//   '👣 시작 준비' 카드가 서 있으면 맨 아래 한 줄로 그 카드를 가리킨다(카드가 첫 준비 단계를 맡는다 - P89-5).
import { Fragment, useState } from 'react';
import ModalShell from '../ui/ModalShell';
import { Glyph } from '../ui/Icon';
import { glyphText } from '../ui/glyphText';
import { BTN_MAIN } from '../ui/buttons';
import { useStartCardOn } from '../features/lessons/startSteps';
import { detectDeviceKind } from './deviceKind';
import { closeFirstGuide, useFirstGuide } from './firstGuideGate';

interface GuideItem {
  id: string;
  glyph: string;
  title: string;
  /** PC 글 · 휴대폰 글(없으면 PC 글) - **굵게**는 ** 로 */
  pc: string;
  phone?: string;
}

/** 다섯 가지 (조율 권장 · 사용자 '그렇게 해줘') - 자리를 바꾸면 이 글도 */
const GUIDE_ITEMS: readonly GuideItem[] = [
  {
    id: 'timetable',
    glyph: '⏰',
    title: '시간표 넣기',
    pc: '⋮ 메뉴 › **⏰ 시간표**에 한 번 넣어 저장하면 날마다 수업 칸이 저절로 채워집니다.',
  },
  {
    id: 'today',
    glyph: '📅',
    title: '오늘 수업 보기',
    pc: '**하루** 화면에 오늘 수업·일정·메모가 함께 보입니다. 교시를 누르면 진도·내용을 적습니다.',
  },
  {
    id: 'add',
    glyph: '📝',
    title: '일정 · 메모 적기',
    pc: '일정·메모 칸 제목 옆 **+ 추가**를 누릅니다. 다른 날은 위 날짜 ◀ ▶로 옮겨 가서 적습니다.',
    phone: '화면 아래 둥근 **＋** 또는 칸 제목 옆 **+ 추가**를 누릅니다.',
  },
  {
    id: 'search',
    glyph: '🔍',
    title: '검색',
    pc: '머리줄 **🔍 검색**(Ctrl+F)으로 일정·메모는 물론 기능·설정까지 찾습니다.',
    phone: '머리줄 **🔍**로 일정·메모는 물론 기능·설정까지 찾습니다.',
  },
  {
    id: 'help',
    glyph: '💡',
    title: '사용 설명서',
    pc: '머리줄 **?**를 누르면 설명서가, 창마다 머리의 **?**는 그 창 설명이 열립니다.',
    phone: '⋮ 메뉴 › **💡 사용 설명서**, 창마다 머리의 **?**는 그 창 설명이 열립니다.',
  },
];

/** '**굵게**' → <b> */
function richLine(text: string) {
  return text.split('**').map((part, i) =>
    i % 2 === 1 ? (
      <b key={i} className="font-bold text-slate-700">
        {glyphText(part)}
      </b>
    ) : (
      <Fragment key={i}>{glyphText(part)}</Fragment>
    ),
  );
}

export default function FirstGuide() {
  const auto = useFirstGuide((s) => s.auto);
  // 저절로 연 창은 '다시 보지 않기'를 비워 둔다 - 체크하지 않고 닫으면 다음에 열 때 또 (SPL5 백업 안내 창과 같은 꼴)
  const [off, setOff] = useState(false);
  const phone = detectDeviceKind() === 'mobile';
  const startCard = useStartCardOn() === true;
  const close = () => closeFirstGuide(off);

  return (
    <ModalShell
      isOpen
      onClose={close}
      onBackdropClose={close}
      width="md"
      title="👣 처음 쓰는 선생님께"
      footer={
        <>
          {auto && (
            <label data-first-guide-off-row className="mr-auto flex items-center gap-1.5 text-xs font-bold text-slate-600 cursor-pointer">
              <input type="checkbox" data-first-guide-off checked={off} onChange={(e) => setOff(e.target.checked)} className="cursor-pointer" />
              다시 보지 않기
            </label>
          )}
          <button type="button" data-first-guide-ok autoFocus onClick={close} className={`px-4 py-2 ${BTN_MAIN} rounded-xl text-xs font-bold cursor-pointer`}>
            {auto ? '시작하기' : '닫기'}
          </button>
        </>
      }
    >
      <div data-first-guide={auto ? 'auto' : 'help'} className="space-y-3 text-sm text-slate-700">
        <p className="text-xs text-slate-500">이 다섯 가지만 알면 바로 쓸 수 있습니다.</p>
        <ul className="space-y-2.5">
          {GUIDE_ITEMS.map((item) => (
            <li key={item.id} data-first-guide-item={item.id} className="flex items-start gap-3">
              <span aria-hidden className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-base text-primary">
                <Glyph e={item.glyph} />
              </span>
              <span className="min-w-0">
                <b className="block font-bold text-slate-800">{item.title}</b>
                <span className="block text-xs leading-relaxed text-slate-500">{richLine(phone ? (item.phone ?? item.pc) : item.pc)}</span>
              </span>
            </li>
          ))}
        </ul>
        {startCard && (
          <p data-first-guide-start className="rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-900">
            하루 화면 맨 위 <b>
              <Glyph e="👣" /> 시작 준비
            </b> 카드를 차례로 누르면 첫 준비가 끝납니다.
          </p>
        )}
        <p className="text-2xs text-slate-500">이 안내는 사용 설명서 첫 화면 <b>처음 안내 다시 보기</b>로 언제든 다시 봅니다.</p>
      </div>
    </ModalShell>
  );
}
