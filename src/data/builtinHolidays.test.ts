// SPL5 앱 안 공휴일 표 (P66-2) - 서버 표와 같은 모양인지·올해와 다음 해가 있는지
import { describe, expect, it } from 'vitest';
import { BUILTIN_HOLIDAYS } from './builtinHolidays';
import { holidayNameIn, readHolidayDoc } from '../domain/holidays';

describe('SPL5 앱 안 공휴일 표', () => {
  it('해마다 그 해 날짜·이름만 (서버 문서를 읽는 readHolidayDoc이 하나도 버리지 않는다)', () => {
    for (const [year, days] of Object.entries(BUILTIN_HOLIDAYS)) {
      expect(Object.keys(days).length).toBeGreaterThan(10);
      expect(readHolidayDoc(Number(year), { days })).toEqual(days);
    }
  });

  it('2026~2028 - 음력 공휴일·대체 공휴일·선거일이 들어 있다', () => {
    expect(Object.keys(BUILTIN_HOLIDAYS).map(Number)).toEqual(expect.arrayContaining([2026, 2027, 2028]));
    expect(holidayNameIn('2027-02-08', BUILTIN_HOLIDAYS[2027])).toBe('설날');
    expect(holidayNameIn('2027-02-09', BUILTIN_HOLIDAYS[2027])).toBe('대체공휴일(설날)');
    expect(holidayNameIn('2026-06-03', BUILTIN_HOLIDAYS[2026])).toBe('전국동시지방선거');
    expect(holidayNameIn('2028-10-05', BUILTIN_HOLIDAYS[2028])).toBe('대체공휴일(추석)');
  });
});
