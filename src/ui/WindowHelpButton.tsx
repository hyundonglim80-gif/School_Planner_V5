// 머리 ? - 이 창의 설명서 주제를 연다 (P89-6 · 창 목록의 `help`). ↗(새 창으로 옮기기) 바로 왼쪽에 둔다.
// 창 목록이 그린 창의 맨 바깥 틀 안에서만 그린다(틀이 WindowHelpContext를 건다) - 창 안 작은 창·주제가 없는 창에는 없다.
// 머리줄 ?(app/Header - 설명서 첫 화면)와 같은 모양의 글자 '?'.
import { useContext } from 'react';
import { openWindow } from '../app/windows';
import { WindowHelpContext } from './popout';

export default function WindowHelpButton({ className = 'w-8 h-8 rounded-full text-slate-500 hover:text-slate-700 hover:bg-slate-100' }: { className?: string }) {
  const topic = useContext(WindowHelpContext);
  if (!topic) return null;
  return (
    <button
      type="button"
      data-window-help={topic}
      onClick={() => void openWindow('help', { topic })}
      title="이 창의 사용 설명서"
      aria-label="이 창의 사용 설명서"
      className={`flex items-center justify-center shrink-0 font-black text-sm transition-colors cursor-pointer ${className}`}
    >
      ?
    </button>
  );
}
