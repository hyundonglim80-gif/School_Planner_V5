// 💻 PC 파일 줄 누르기 (P113-2 12-28 사용자 '크롬 안에서 여는 것이 아니라 그 파일을 실행만' → 결정 카드 '도우미까지 만들기').
//   누르면 늘 위치(C:\…)를 복사한다. 이 PC에 도우미를 깔았으면(app/pcHelper - 환경설정 앱 탭) 그대로 도우미 주소(sp5file:)로 가서 도우미가 연다 -
//   크롬이 처음 한 번 '열기'를 묻는다. 깔지 않았으면 주소로 가지 않고(아무 일도 없다) 탐색기 주소 칸에 붙여 넣으라고 알린다.
//   첨부 줄(<a>)은 모두 fileAnchorProps로 - 그 밖의 첨부는 새 탭으로 연다.
import type { MouseEvent } from 'react';
import { isWindowsPc, pcHelperOn } from '../../app/pcHelper';
import { noteExternalLaunch } from '../../app/pendingWritesGuard';
import { showErrorToast, showToast } from '../../app/toast';
import type { AttachmentLink } from '../../data/types';

interface FileLike {
  url?: string;
  link?: AttachmentLink;
  path?: string;
}

async function copyPath(path: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(path);
    return true;
  } catch {
    return false;
  }
}

/** PC 파일 줄을 눌렀다 - 도우미가 있으면 기본 동작(도우미 주소)을 두고, 없으면 막고 위치만 복사 */
export function openPcFile(e: MouseEvent<HTMLElement>, file: FileLike) {
  const path = file.path ?? '';
  const helper = isWindowsPc() && pcHelperOn();
  if (!helper) e.preventDefault();
  else noteExternalLaunch();
  void copyPath(path).then((copied) => {
    if (helper) {
      showToast(`💻 도우미로 엽니다${copied ? ' · 위치도 복사했습니다' : ''}. 열리지 않으면 파일을 옮겼는지 보세요.`, 4000);
      return;
    }
    if (!copied) {
      showErrorToast(`위치를 복사하지 못했습니다. 위치: ${path}`);
      return;
    }
    if (!isWindowsPc()) showToast(`💻 이 PC 파일은 그 파일이 있는 윈도우 PC에서만 열립니다. 위치를 복사했습니다.\n${path}`, 5000);
    else showToast('💻 위치를 복사했습니다. 윈도우 탐색기 주소 칸(또는 Win+R)에 붙여 넣고 Enter를 누르세요.\n환경설정 앱 탭의 도우미를 깔면 눌러서 바로 열립니다.', 6000);
  });
}

/** 도우미 주소로 간다 (📂 찾아보기 - 단추라 <a>가 없다). 창을 떠나지 않는다 - 떠나기 묻기를 잠깐 쉰다 */
export function launchPcHelper(url: string) {
  noteExternalLaunch();
  window.location.href = url;
}

/**
 * 첨부 줄 <a>에 펼쳐 넣을 것 - PC 파일은 새 탭 없이 openPcFile, 그 밖은 새 탭.
 * onClick = 줄마다 먼저 할 것(카드 누르기로 번지지 않게 막기 등).
 */
export function fileAnchorProps(file: FileLike, onClick?: (e: MouseEvent<HTMLAnchorElement>) => void) {
  if (file.link === 'pc')
    return {
      href: file.url,
      'data-pc-file': '',
      title: file.path,
      onClick: (e: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(e);
        openPcFile(e, file);
      },
    };
  return { href: file.url, target: '_blank', rel: 'noopener noreferrer', onClick };
}
