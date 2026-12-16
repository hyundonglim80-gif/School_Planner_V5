// 수업에 이은 메모 첫 줄 - 하루 수업 카드 '⏪ 지난 시간'(P91-2, 옛 비고 첫 줄 자리)과 수업 창 '지난·다음 시간'(P92)이 같은 셈을 쓴다.
import { isLive, type Docs } from '../../data/select';
import { titleKey } from '../../domain/noteTitle';

/** 그 교시에 이은 메모 가운데 첫 것의 첫 줄 (없으면 '') */
export function linkedMemoLine(linkIds: readonly string[] | undefined, items: Docs<'items'>): string {
  for (const id of linkIds ?? []) {
    const it = items[id];
    if (!it || !isLive(it) || it.kind !== 'note') continue;
    const line = titleKey(it);
    if (line) return line;
  }
  return '';
}
