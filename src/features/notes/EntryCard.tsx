// 메모·기록 카드 하나 (V4 components/EntryCard.tsx - 메모 화면과 하루 화면 기록 칸이 같은 카드를 쓴다).
//
//   머리줄: ▶ ▲▼ ☆ 라벨칩…  시각(휴대폰)·📌/🏫 온 길  ☑ 2/5  🔗 n (접혔을 때 🖼️)·📎·▦  ……  📅 날짜(오른쪽 위)  쓴 시각·🔗 🗑️(마우스를 올리면)
//   - 📅 날짜 = 머리줄 오른쪽 끝에 작게 하나(가장 늦은 날 + '외 n' - 메모 화면 목록 줄과 같이, 12-11 사용자 '날짜가 줄바꿈되어 한 줄을 차지 - 오른쪽 상단에 조그맣게').
//     쓴 시각은 PC면 마우스를 올렸을 때 뜨는 묶음(🔗 🗑️) 안 - 숨은 동안 자리를 차지하지 않는다(전에는 보이지 않는 글이 자리를 잡아 날짜 칩을 다음 줄로 밀었다). 휴대폰은 머리줄에 늘.
//   - ▲▼: PC(마우스)는 올렸을 때만 카드 왼쪽 테두리에 걸친 손잡이로 뜬다(머리줄 높이 - 자리 없음, 메모 요청 #202 · 수업 카드와 같은 꼴). 휴대폰은 머리줄 안에 늘.
//   - 라벨 칩 = 완료(11-09 사용자 요청 - 일정과 같이 ☐ 체크 칸을 없앴다): 누르면 완료·풀기, 끝내면 칩 크기 그대로 글자를 줄이고 ✓(EventDoneChip). 라벨이 없으면 회색 ○ 칩.
//   - 카드를 누르면 메모 보기 칸(내용만 - 11-09) - 그 칸 바닥 ✏️ 수정으로 고친다. 카드 ✏️(곧바로 수정 칸)는 뺐다(11-24 메모 요청 #200 - 누르면 열리니 필요 없다).
//   - 단추·라벨 칩은 한 줄에(V4 10-07 사용자 요청), 시각·표시는 넘치면 다음 줄로. 라벨 칩은 위(머리줄)에 - 메모·기록 라벨 한 목록의 색.
//   - 지운 라벨·모르는 라벨은 그리지 않는다(부르는 쪽이 itemLabels로 고른다).
//   - 완료는 줄 긋기, ★ 즐겨찾기. 체크 줄(☐/☑)은 눌러서 체크 - 체크한 줄은 카드 아래쪽에 모아 보이기만 한다(V4 10-07, 구글 Keep처럼).
//   - 접기: 긴 글은 접힌 채 시작(부르는 쪽이 domain/entryCollapse로), 접힌 카드에는 첫 줄만. 누른 것은 이 기기에 기억(entryOpen - 11-23).
//   - 펼친 본문은 높이를 정해 두고 넘치면 카드 안에서 스크롤(ui/ScrollCap - 11-23 사용자 요청, 긴 글·그림 많은 메모가 한없이 길어지지 않게).
//     창 안(그날 메모 창 - inWindow)은 다 보인다 - 넘치면 창 전체가 스크롤.
// 그림은 누르면 크게 보기(넘겨 보기 - 접혔을 때는 🖼️ n을 눌러), 글 안 주소는 미리보기 카드, 표는 작게 보기만(고치기는 쓰는 칸에서).
// 펼친 본문은 EntryBody(메모 화면 목록의 펼친 줄과 함께 - P11-1).
import { shortDateLabel } from '../../domain/dateUtils';
import { checkCount } from '../../domain/checkLines';
import { previewLine } from '../../domain/entryCollapse';
import { isImageAttachment } from '../../domain/attachments';
import { attachmentImageSrc } from '../../data/google/drive';
import { openImageViewer } from '../../ui/imageViewerStore';
import type { ItemDoc } from '../events/eventOps';
import ClaudeRequestBadge from './ClaudeRequestBadge';
import ClaudeRequestNote from './ClaudeRequestNote';
import { bodyAfterHeading, noteHeading } from '../../domain/noteTitle';
import EntryBody from './EntryBody';
import { EntryStudents } from './StudentTags';
import { pressKeys } from '../../ui/pressKeys';
import EventDoneChip from '../events/EventDoneChip';
import ScrollCap, { ENTRY_SCROLL_MAX } from '../../ui/ScrollCap';
import { FLOAT_TOOLS, ORDER_ARROWS_EDGE_HEAD } from '../../ui/cardTools';
import { Glyph } from '../../ui/Icon';

export interface EntryCardProps {
  item: ItemDoc;
  /** 붙은 라벨 (붙인 차례대로 - data/select itemLabels) */
  labels: ReadonlyArray<{ id: string; name: string; color: string }>;
  /** 칩에 마우스를 올리면 '상위 › 하위' */
  pathOf?: (id: string) => string;
  /** 머리줄의 날짜·시각 글 */
  dateText: string;
  /** 시각 옆에 작게 */
  note?: string;
  /** 날짜 링크 칩 (메모 화면 - P10-3). 누르면 그날 하루 화면 */
  dates?: readonly string[];
  onOpenDate?: (date: string) => void;
  /** 지금 쓰는 칸에서 고치는 항목 (파란 테두리) */
  editing?: boolean;
  collapsed: boolean;
  onToggleCollapse: () => void;
  /** 앞(▲)·뒤(▼)로. 옮길 수 없으면 주지 않는다 */
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  /** 끌어 놓아 순서 바꾸기 속성 (ui/reorderDrag - 마우스로 쓰는 화면에서만 온다) */
  dragProps?: object;
  /** 카드 누르기 = 메모 보기 칸 */
  onOpen: () => void;
  /** 🔗 n - 이은 항목 보기 (links/LinkViewerWindow) */
  onOpenLinks?: () => void;
  /** 🔗 n에 더할 수 - 이 메모를 이은 진도 차시 (진도 쪽에만 적혀 있다 - P10-4) */
  moreLinks?: number;
  /** 🔗 링크 추가 - 연결 창 (마우스를 올렸을 때 🗑️ 앞에, P10-4 5g) */
  onAddLink?: () => void;
  onToggleDone: () => void;
  onToggleFavorite: () => void;
  onDelete: () => void;
  /** '☐ 우유' 줄을 누르면 그 줄의 체크 글자만 바꾼다 */
  onToggleCheckLine: (lineIndex: number, line: string) => Promise<unknown>;
  /** 창 안(오른쪽 칸·팝업창) - 본문을 높이 제한 없이, 표도 끝 행까지 모두 보인다 (넘치면 창 전체가 스크롤) */
  inWindow?: boolean;
}

export default function EntryCard(props: EntryCardProps) {
  const { item, labels, pathOf, dateText, editing, collapsed, onToggleCollapse, onMoveUp, onMoveDown } = props;
  const noun = '메모';
  const body = item.text ?? '';
  const done = !!item.done;
  const favorite = !!item.favorite;
  const attachments = (item.attachments ?? []).filter((a) => a && a.url);
  const images = attachments.filter(isImageAttachment);
  const files = attachments.filter((a) => !isImageAttachment(a));
  /** 그림 크게 보기 (이 카드의 그림을 넘겨 본다) */
  const viewImages = (index: number) =>
    openImageViewer(
      images.map((a) => ({ url: attachmentImageSrc(a), name: a.name || '첨부 이미지' })),
      index,
    );
  const tables = item.tables ?? [];
  const links = (item.linkIds?.length ?? 0) + (props.moreLinks ?? 0);
  const checks = checkCount(body);
  // 제목 = 글의 첫 줄(예전에 적은 제목이 있으면 그것) - 본문·접은 줄은 그 아래부터 (P35 - 첫 줄이 두 번 보이지 않게)
  const heading = noteHeading(item);
  const title = heading.title;
  const preview = previewLine(bodyAfterHeading(body, heading.line));
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  const dates = props.dates ?? [];
  const latestDate = dates.at(-1);

  return (
    <div
      data-entry-card={item.id}
      role="button"
      tabIndex={0}
      onKeyDown={pressKeys}
      data-entry-kind={item.date ? 'journal' : 'memo'}
      data-entry-done={done ? '1' : '0'}
      data-entry-favorite={favorite ? '1' : '0'}
      data-entry-collapsed={collapsed ? '1' : '0'}
      {...props.dragProps}
      onClick={(e) => {
        stop(e);
        props.onOpen();
      }}
      title="클릭하여 보기"
      className={`relative w-full rounded-xl p-3 sm:p-4 min-w-0 transition-all duration-200 border flex flex-col gap-2 group shadow-xs hover:shadow-lg cursor-pointer ${
        editing
          ? 'border-primary ring-1 ring-primary bg-primary/5'
          : done
            ? 'bg-slate-50 border-slate-200 opacity-70 hover:border-slate-300'
            : 'bg-white border-slate-200/80 hover:border-slate-300'
      }`}
    >
      {/* 머리줄 */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 flex items-center gap-x-1.5 gap-y-1 flex-wrap min-w-0">
          {/* 자리가 모자라면 칩부터 다음 줄로 (P57-2 ■4 - 한 줄로 묶어 두니 글자 130% 휴대폰 두 줄 카드에서 칩이 카드 밖으로 나갔다 · 손가락 화면 줄 간격은 ▼의 넓힌 누르는 자리가 아래 줄 칩에 닿지 않게) */}
          <span className="flex items-center gap-x-1.5 gap-y-1 pointer-coarse:gap-y-1.5 flex-wrap min-w-0 max-w-full">
            <button
              type="button"
              data-entry-collapse
              onClick={(e) => {
                stop(e);
                onToggleCollapse();
              }}
              className="tap-area text-slate-500 hover:text-primary transition-colors p-0.5 text-xs cursor-pointer shrink-0"
              title={collapsed ? '펼치기' : '접기'}
            >
              <Glyph e={collapsed ? '▶' : '▼'} />
            </button>
            {/* ▲▼ - PC는 카드 왼쪽 테두리에 걸쳐 떠서 자리를 차지하지 않는다 (#202 · 휴대폰은 머리줄 안에 늘) */}
            <div className={`flex flex-col items-center gap-0.5 pointer-coarse:gap-1.5 shrink-0 px-0.5 ${ORDER_ARROWS_EDGE_HEAD}`}>
              <button
                type="button"
                data-entry-up
                onClick={(e) => {
                  stop(e);
                  onMoveUp?.();
                }}
                disabled={!onMoveUp}
                title="앞으로"
                aria-label="앞으로"
                className="tap-area text-slate-500 hover:text-primary disabled:opacity-30 disabled:hover:text-slate-500 p-0.5 pointer-fine:px-0 leading-none text-xs cursor-pointer"
              >
                <Glyph e="▲" />
              </button>
              <button
                type="button"
                data-entry-down
                onClick={(e) => {
                  stop(e);
                  onMoveDown?.();
                }}
                disabled={!onMoveDown}
                title="뒤로"
                aria-label="뒤로"
                className="tap-area text-slate-500 hover:text-primary disabled:opacity-30 disabled:hover:text-slate-500 p-0.5 pointer-fine:px-0 leading-none text-xs cursor-pointer"
              >
                <Glyph e="▼" />
              </button>
            </div>
            {/* 즐겨찾기. 휴대폰에는 마우스 올리기가 없어 늘 보인다 */}
            <button
              type="button"
              data-entry-favorite-toggle
              onClick={(e) => {
                stop(e);
                props.onToggleFavorite();
              }}
              aria-pressed={favorite}
              className={`tap-area p-0.5 text-sm leading-none transition-colors cursor-pointer shrink-0 ${
                favorite ? 'text-amber-500' : 'text-slate-500 hover:text-amber-500'
              }`}
              title={favorite ? '즐겨찾기 풀기' : '즐겨찾기'}
            >
              {favorite ? '★' : '☆'}
            </button>
            {/* 라벨 칩 = 완료 (일정과 같이 - ✓는 첫 칩에, 어느 칩을 눌러도). 라벨이 없으면 회색 ○ 칩 */}
            {(labels.length > 0 ? labels : [null]).map((l, i) => (
              <EventDoneChip
                key={l?.id ?? 'none'}
                kind="note"
                label={l}
                done={done}
                mark={i === 0}
                onToggle={props.onToggleDone}
                hint={l ? (pathOf?.(l.id) ?? l.name) : undefined}
                truncate
                // 줄어도 된다(P57-2 - shrink-0이라 휴대폰 두 줄 카드에서 접기·☆와 한 줄인 칩이 카드 밖으로 54px 삐졌다)
                className="tap-area px-2 py-0.5 rounded-lg text-xs min-w-0 max-w-[10rem]"
                data={{ 'data-entry-chip': l?.id ?? '' }}
              />
            ))}
          </span>
          {/* 쓴 시각 - 휴대폰은 늘(환경설정에서 숨길 수 있다 - card-time). PC는 마우스를 올리면 뜨는 묶음 안(자리를 차지하지 않는다 - 12-11) */}
          <span className="card-time text-xs text-slate-500 pointer-fine:hidden" data-entry-date>
            {dateText}
          </span>
          {props.note && (
            <span className="text-2xs font-bold text-slate-500" data-entry-note>
              {props.note}
            </span>
          )}
          {checks.total > 0 && (
            <span
              data-entry-checks={`${checks.done}/${checks.total}`}
              title={`체크 목록 ${checks.total}개 가운데 ${checks.done}개 체크`}
              className={`text-xs font-bold px-1.5 py-0.5 rounded border ${
                checks.done === checks.total ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-50 text-slate-600 border-slate-200'
              }`}
            >
              ☑ {checks.done}/{checks.total}
            </span>
          )}
          {(item.studentIds?.length ?? 0) > 0 && <EntryStudents studentIds={item.studentIds ?? []} />}
          <ClaudeRequestBadge itemId={item.id} />
          {/* 이은 항목 - 누르면 📑 연결된 데이터 */}
          {links > 0 && (
            <button
              type="button"
              data-entry-links={links}
              onClick={(e) => {
                stop(e);
                props.onOpenLinks?.();
              }}
              className="bg-yellow-100 text-yellow-800 text-xs px-1.5 py-0.5 rounded font-bold border border-yellow-300 hover:bg-yellow-200 transition-colors cursor-pointer flex items-center gap-1"
              title={`링크된 항목 ${links}개`}
            >
              <Glyph e="🔗" /> {links}
            </button>
          )}
          {/* 접혀 있을 때는 그림이 있다는 표시만 */}
          {collapsed && images.length > 0 && (
            <button
              type="button"
              data-entry-images={images.length}
              onClick={(e) => {
                stop(e);
                viewImages(0);
              }}
              className="bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs px-1.5 py-0.5 rounded font-bold border border-indigo-200 cursor-pointer"
              title="첨부 이미지 크게 보기"
            >
              <Glyph e="🖼" /> {images.length}
            </button>
          )}
          {/* 파일·표 표시는 늘, 그림은 접혔을 때만 (펼치면 그림이 보인다) */}
          {files.length > 0 && (
            <span data-entry-files={files.length} className="bg-slate-100 text-slate-600 text-xs px-1.5 py-0.5 rounded font-bold border border-slate-200">
              <Glyph e="📎" /> {files.length}
            </span>
          )}
          {tables.length > 0 && (
            <span data-entry-tables={tables.length} className="bg-emerald-50 text-emerald-700 text-xs px-1.5 py-0.5 rounded font-bold border border-emerald-200" title="붙인 표">
              ▦ {tables.length}
            </span>
          )}
          {/* 📅 날짜 - 머리줄 오른쪽 끝에 작게 하나 (12-11 사용자 - 줄을 따로 차지하지 않게 · 맨 끝 + ml-auto = 그 줄 오른쪽 끝, 좁은 휴대폰 카드는 앞 글과 한 줄에 들면 그 줄). 가장 늦은 날 + '외 n', 누르면 그날 하루 화면 */}
          {latestDate && (
            <button
              type="button"
              data-entry-date-chip={latestDate}
              onClick={(e) => {
                stop(e);
                props.onOpenDate?.(latestDate);
              }}
              title={
                dates.length > 1 ? `${dates.map(shortDateLabel).join(', ')} - 누르면 가장 늦은 날 하루 화면` : `${shortDateLabel(latestDate)} 하루 화면으로`
              }
              // 좁으면 글만 말줄임 (P57-2 ■4 - 글자 130% 휴대폰 두 줄 카드에서 넘쳤다 · 단추가 자르면 넓힌 누르는 자리도 잘려 글에만)
              className="tap-area ml-auto inline-flex items-center gap-0.5 max-w-full px-1 rounded text-2xs leading-4 font-bold bg-sky-50 border border-sky-200 text-sky-800 hover:bg-sky-100 cursor-pointer whitespace-nowrap"
            >
              <Glyph e="📅" />
              <span className="min-w-0 truncate">
                {shortDateLabel(latestDate)}
                {dates.length > 1 ? ` 외 ${dates.length - 1}` : ''}
              </span>
            </button>
          )}
        </div>
        {/* 마우스를 올렸을 때만 - 자리를 차지하지 않게 위에 띄운다 (칩이 밀려 줄바꿈되지 않게) - 수업·일정 카드와 같은 틀(P41-2 ui/cardTools) */}
        <div data-entry-tools className={FLOAT_TOOLS}>
          {/* 쓴 시각 (PC - 사용자가 고름 '올렸을 때만', 12-11부터 이 묶음 안이라 자리를 차지하지 않는다) */}
          {dateText && (
            <span data-entry-date-hover className="px-1 text-2xs text-slate-500 whitespace-nowrap">
              {dateText}
            </span>
          )}
          {props.onAddLink && (
            <button
              type="button"
              data-entry-link-add
              onClick={(e) => {
                stop(e);
                props.onAddLink?.();
              }}
              className="p-1 text-slate-500 hover:text-yellow-700 hover:bg-yellow-50 rounded-lg text-xs font-semibold transition-all cursor-pointer"
              title="링크 추가 - 일정·메모·수업에 잇기"
              aria-label="링크 추가"
            >
              <Glyph e="🔗" />
            </button>
          )}
          <button
            type="button"
            data-entry-delete
            onClick={(e) => {
              stop(e);
              props.onDelete();
            }}
            className="w-6 h-6 flex items-center justify-center text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg text-xs font-bold transition-all cursor-pointer"
            title={`${noun} 삭제`}
            aria-label={`${noun} 삭제`}
          >
            <Glyph e="🗑" />
          </button>
        </div>
      </div>

      {/* 펼친 카드는 제목을 자르지 않는다 - 본문은 그 아래 줄부터라 긴 첫 줄이 숨지 않게 (P35) */}
      {title && (
        <p data-entry-title className={`text-sm font-extrabold ${collapsed ? 'truncate' : 'break-words'} ${done ? 'line-through text-slate-500' : 'text-slate-900'}`}>
          {title}
        </p>
      )}

      {collapsed && preview && (
        <p data-entry-preview className={`text-sm truncate leading-relaxed ${done ? 'line-through text-slate-500' : 'text-slate-500'}`}>
          {preview}
        </p>
      )}

      {!collapsed &&
        (props.inWindow ? (
          <EntryBody item={item} onToggleCheckLine={props.onToggleCheckLine} fullTables skipLine={heading.line} />
        ) : (
          <ScrollCap className={ENTRY_SCROLL_MAX} data={{ 'data-entry-scroll': item.id }}>
            <EntryBody item={item} onToggleCheckLine={props.onToggleCheckLine} skipLine={heading.line} />
          </ScrollCap>
        ))}
      {/* Claude 요청 결과 - 바꾼 것·바꾸지 않은 까닭 (10-19) */}
      <ClaudeRequestNote itemId={item.id} short />
    </div>
  );
}
