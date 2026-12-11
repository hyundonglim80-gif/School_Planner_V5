// 📷 학생 사진 창의 사진 크기 (12-11 사용자 요청 '휴대폰에서 사진 모아 보기가 화면을 넘어 스크롤 - 사진을 줄여 한 화면에, 크기를 조절할 수 있게').
//   사진 칸 하나의 가장 작은 폭(px) 단계 - 칸 폭에 드는 만큼 열이 생긴다(auto-fill). − / + 로 한 단계씩.
//   고르지 않았으면(null) 휴대폰은 작게(한 반 30명쯤이 한 화면 - 390px에 5열), PC는 전처럼(큰 칸).
//   이 기기에만 둔다(알맞은 크기는 화면 폭을 따른다 - 카드 열·카드/목록 보기와 같다).
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** 사진 칸 최소 폭 단계 (px) */
export const PHOTO_SIZES = [48, 60, 76, 96, 120, 150] as const;
export const PHONE_DEFAULT = 60;
export const WIDE_DEFAULT = 120;

interface PhotoSizePrefs {
  /** 고른 폭 (null = 기본) */
  size: number | null;
}

export const usePhotoSize = create<PhotoSizePrefs>()(persist((): PhotoSizePrefs => ({ size: null }), { name: 'sp5-photo-size' }));

/** 지금 폭 - 고른 것이 단계에 없으면 가장 가까운 단계 */
export function photoSizeOf(chosen: number | null, phone: boolean): number {
  const v = chosen ?? (phone ? PHONE_DEFAULT : WIDE_DEFAULT);
  return PHOTO_SIZES.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
}

/** 한 단계 작게(-1)·크게(+1) - 끝이면 그대로 */
export function stepPhotoSize(cur: number, dir: -1 | 1): number {
  const i = PHOTO_SIZES.indexOf(cur as (typeof PHOTO_SIZES)[number]);
  return PHOTO_SIZES[Math.min(PHOTO_SIZES.length - 1, Math.max(0, (i < 0 ? 0 : i) + dir))];
}
