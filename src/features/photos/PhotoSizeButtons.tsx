// 학생 사진 크기 − 📷 + (12-11 수업 📷 학생 사진 창 · 12-31 학급 화면 학생 명단 📷 사진도 - 사용자 '수업 학생 사진처럼').
//   한 단계씩 작게·크게(photoSize의 단계), 끝이면 그 단추가 꺼진다. 고른 값은 부르는 쪽이 이 기기에 둔다.
//   name = 단추의 data-* 앞머리('class-photos' → data-class-photos-size|smaller|larger) - 사용자가 건 '단추 대신 누르기' 키가 이 이름을 쓴다(바꾸지 않는다).
import { Glyph } from '../../ui/Icon';
import { BTN_SUB } from '../../ui/buttons';
import { PHOTO_SIZES, stepPhotoSize } from './photoSize';

const BTN = `tap-area w-7 h-7 rounded-lg font-black text-sm leading-none cursor-pointer disabled:opacity-30 ${BTN_SUB}`;

export default function PhotoSizeButtons({ name, size, onChange }: { name: string; size: number; onChange: (next: number) => void }) {
  return (
    <span className="flex items-center gap-1 shrink-0" {...{ [`data-${name}-size`]: size }}>
      <button
        type="button"
        {...{ [`data-${name}-smaller`]: '' }}
        disabled={size === PHOTO_SIZES[0]}
        onClick={() => onChange(stepPhotoSize(size, -1))}
        title="사진 작게 (이 기기에 기억)"
        aria-label="사진 작게"
        className={BTN}
      >
        −
      </button>
      <Glyph e="📷" />
      <button
        type="button"
        {...{ [`data-${name}-larger`]: '' }}
        disabled={size === PHOTO_SIZES[PHOTO_SIZES.length - 1]}
        onClick={() => onChange(stepPhotoSize(size, 1))}
        title="사진 크게 (이 기기에 기억)"
        aria-label="사진 크게"
        className={BTN}
      >
        +
      </button>
    </span>
  );
}
