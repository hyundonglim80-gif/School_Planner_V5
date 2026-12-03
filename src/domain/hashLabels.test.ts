import { describe, it, expect } from 'vitest';
import { takeHashLabels } from './hashLabels';

const takeTrailingHashLabels = takeHashLabels;

describe('takeTrailingHashLabels', () => {
  it('마지막 줄의 #이름# 여럿 → 라벨, 줄은 지운다', () => {
    expect(takeTrailingHashLabels('회의 내용\n#111# #555#')).toEqual({ text: '회의 내용', names: ['111', '555'] });
  });
  it('중복은 하나로, 끝 문장 부호는 둔다', () => {
    expect(takeTrailingHashLabels('글\n#업무#, #업무# #회의#.')).toEqual({ text: '글', names: ['업무', '회의'] });
  });
  it('감싸므로 이름에 빈칸이 들어도 된다 (앞뒤 빈칸은 뗀다)', () => {
    expect(takeTrailingHashLabels('글\n#회의 자료# # 업무 #')).toEqual({ text: '글', names: ['회의 자료', '업무'] });
  });
  it("쉼표는 이름에 들지 않는다 - '#000, #000'은 쉼표 앞까지가 낱말인 '#글' 둘 (12-03 메모 요청 #221)", () => {
    expect(takeTrailingHashLabels('글\n#000, #000')).toEqual({ text: '글\n#000, #000', names: [] });
    expect(takeTrailingHashLabels('#000, #000\n글')).toEqual({ text: '#000, #000\n글', names: [] });
    expect(takeTrailingHashLabels('글\n#회의, 업무#')).toEqual({ text: '글\n#회의, 업무#', names: [] });
    expect(takeTrailingHashLabels('글\n#회의，업무#')).toEqual({ text: '글\n#회의，업무#', names: [] });
    // 쉼표로 끊긴 '#글'이 라벨과 한 줄에 있으면 글이 섞인 줄이라 라벨 줄이 아니다
    expect(takeTrailingHashLabels('글\n#000, #000, #회의#')).toEqual({ text: '글\n#000, #000, #회의#', names: [] });
    expect(takeHashLabels('#000, #000', { emptyOk: true })).toEqual({ text: '#000, #000', names: [] });
    // 빈칸은 그대로 이름의 일부, 쉼표는 라벨 사이에만
    expect(takeTrailingHashLabels('글\n#회의 자료#, #업무#')).toEqual({ text: '글', names: ['회의 자료', '업무'] });
  });
  it('붙여 적어도 된다', () => {
    expect(takeTrailingHashLabels('글\n#회의##업무#')).toEqual({ text: '글', names: ['회의', '업무'] });
  });
  it('빈 줄 뒤에 있어도, 뒤의 빈 줄도 본다', () => {
    expect(takeTrailingHashLabels('글\n\n#업무#\n\n')).toEqual({ text: '글', names: ['업무'] });
  });
  it('학생 태그(@숫자 8자리)는 그 줄에 남긴다', () => {
    expect(takeTrailingHashLabels('상담\n#상담# @26040305')).toEqual({ text: '상담\n@26040305', names: ['상담'] });
  });
  it('학생 태그뿐이면 그대로', () => {
    expect(takeTrailingHashLabels('상담\n@26040305')).toEqual({ text: '상담\n@26040305', names: [] });
  });
  it('줄 중간의 #이름#은 라벨이 아니다', () => {
    expect(takeTrailingHashLabels('글\n오늘 #회의# 했다')).toEqual({ text: '글\n오늘 #회의# 했다', names: [] });
  });
  it("이름이 빈 '##'·'# #'이 끼면 그대로", () => {
    expect(takeTrailingHashLabels('글\n##')).toEqual({ text: '글\n##', names: [] });
    expect(takeTrailingHashLabels('글\n#a# # #')).toEqual({ text: '글\n#a# # #', names: [] });
    expect(takeTrailingHashLabels('글\n#')).toEqual({ text: '글\n#', names: [] });
  });
  it('글이 그 줄 하나뿐이면 그대로', () => {
    expect(takeTrailingHashLabels('#업무#')).toEqual({ text: '#업무#', names: [] });
    expect(takeTrailingHashLabels('#업무#\n#회의#')).toEqual({ text: '#업무#\n#회의#', names: [] });
  });
  it('첫 줄도 본다 (2026-10-07)', () => {
    expect(takeTrailingHashLabels('#회의# #업무#\n회의 내용')).toEqual({ text: '회의 내용', names: ['회의', '업무'] });
    expect(takeTrailingHashLabels('\n#회의#\n\n내용\n#업무#')).toEqual({ text: '내용', names: ['회의', '업무'] });
    expect(takeTrailingHashLabels('#상담# @26040305\n내용')).toEqual({ text: '@26040305\n내용', names: ['상담'] });
    expect(takeTrailingHashLabels('오늘 #회의#\n내용')).toEqual({ text: '오늘 #회의#\n내용', names: [] });
  });
  it('제목·첨부가 있으면(emptyOk) 그 줄 하나뿐이어도 라벨로, 글은 빈다 (10-19)', () => {
    expect(takeHashLabels('#업무-출장#', { emptyOk: true })).toEqual({ text: '', names: ['업무-출장'] });
    expect(takeHashLabels('#업무#\n#회의#', { emptyOk: true })).toEqual({ text: '', names: ['업무', '회의'] });
    expect(takeHashLabels('@26040305', { emptyOk: true })).toEqual({ text: '@26040305', names: [] });
    expect(takeHashLabels('', { emptyOk: true })).toEqual({ text: '', names: [] });
  });
  it('20자까지', () => {
    const r = takeTrailingHashLabels(`글\n#${'가'.repeat(25)}#`);
    expect(r.names[0]).toHaveLength(20);
  });
  it('들여쓴 줄도', () => {
    expect(takeTrailingHashLabels('글\n  #a#   #b#  ')).toEqual({ text: '글', names: ['a', 'b'] });
  });
  it('빈 글', () => {
    expect(takeTrailingHashLabels('')).toEqual({ text: '', names: [] });
  });
  it('쉼표·슬래시로 가른 #라벨#', () => {
    expect(takeTrailingHashLabels('글\n#AAA#, #BBB#/#CCC# #DDD#')).toEqual({
      text: '글',
      names: ['AAA', 'BBB', 'CCC', 'DDD'],
    });
  });
  it("한쪽만 붙인 '#글'은 라벨이 아니다 - 글로 남아 검색에 쓴다 (12-03 메모 요청 #219)", () => {
    expect(takeTrailingHashLabels('글\n#회의 #업무')).toEqual({ text: '글\n#회의 #업무', names: [] });
    expect(takeTrailingHashLabels('#회의\n글')).toEqual({ text: '#회의\n글', names: [] });
    expect(takeTrailingHashLabels('글\n#회의# #업무')).toEqual({ text: '글\n#회의# #업무', names: [] });
    // 한쪽만 붙인 것 넷 - 둘씩 묶여도 사이 글이 남아 라벨 줄이 아니다
    expect(takeTrailingHashLabels('글\n#회의 #업무 #출장 #기타')).toEqual({ text: '글\n#회의 #업무 #출장 #기타', names: [] });
  });
  it("'@'는 라벨이 아니다 - 학생 이름 기호 (#215의 '@라벨'을 #219에 바꿈)", () => {
    expect(takeTrailingHashLabels('글\n@회의 @업무')).toEqual({ text: '글\n@회의 @업무', names: [] });
    expect(takeTrailingHashLabels('글\n#회의# @김지우')).toEqual({ text: '글\n#회의# @김지우', names: [] });
  });
  it('옛 학생 태그 #숫자 8자리는 이제 학생 태그가 아니다 (@로 바꿈)', () => {
    expect(takeTrailingHashLabels('글\n#상담# #26040305')).toEqual({ text: '글\n#상담# #26040305', names: [] });
  });
  it('메일 주소는 라벨이 아니다', () => {
    expect(takeTrailingHashLabels('글\nteacher@school.kr')).toEqual({ text: '글\nteacher@school.kr', names: [] });
  });
});
