import { describe, expect, it } from 'vitest';
import { PHOTO_SIZES, photoSizeOf, stepPhotoSize, useClassPhotoSize, usePhotoSize } from './photoSize';

describe('학생 사진 크기 (12-11)', () => {
  it('고르지 않았으면 휴대폰은 작게, PC는 크게', () => {
    expect(photoSizeOf(null, true)).toBe(60);
    expect(photoSizeOf(null, false)).toBe(120);
    expect(photoSizeOf(76, true)).toBe(76);
    // 단계에 없는 옛 값은 가장 가까운 단계
    expect(photoSizeOf(70, false)).toBe(76);
  });
  it('− / + 는 한 단계씩, 끝에서 멈춘다', () => {
    expect(stepPhotoSize(60, -1)).toBe(48);
    expect(stepPhotoSize(60, 1)).toBe(76);
    expect(stepPhotoSize(PHOTO_SIZES[0], -1)).toBe(PHOTO_SIZES[0]);
    expect(stepPhotoSize(150, 1)).toBe(150);
  });
  it('학급 화면 사진 크기는 수업 📷 창과 따로 이 기기에 (12-31)', () => {
    useClassPhotoSize.setState({ size: 76 });
    expect(usePhotoSize.getState().size).toBe(null);
    expect(localStorage.getItem('sp5-class-photo-size')).toContain('76');
    expect(localStorage.getItem('sp5-photo-size') ?? '').not.toContain('76');
    useClassPhotoSize.setState({ size: null });
  });
});
