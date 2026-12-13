// 머리줄 계정 동그라미 (app/Header 계정 칸 · P87 SPL5 계정 칸이 함께 쓴다): 사진이 있으면 사진, 없으면 글자 하나, 글자도 없으면 사람 그림
import { Icon } from './Icon';

export function AvatarFace({ size, photo, letter }: { size: 'sm' | 'lg'; photo?: string; letter?: string }) {
  // 작은 것: 휴대폰 손가락 화면은 머리줄 단추가 32px 칸이라(index.css) 28px로 가운데에 (P59-3 - 칸 왼쪽 위에 붙어 위로 치우쳤다 · rem은 휴대폰에서 작아져 px로)
  const box = size === 'lg' ? 'w-10 h-10 text-base' : 'w-6 h-6 pointer-coarse:w-[28px] pointer-coarse:h-[28px] sm:w-8 sm:h-8 text-xs';
  return photo ? (
    <img src={photo} alt="" className={`${box} rounded-full border-2 border-white shadow-xs object-cover shrink-0`} />
  ) : (
    <span className={`${box} rounded-full bg-slate-200 border-2 border-white flex items-center justify-center font-bold text-slate-600 shadow-xs shrink-0`}>
      {letter ? letter.charAt(0) : <Icon name="user" />}
    </span>
  );
}
