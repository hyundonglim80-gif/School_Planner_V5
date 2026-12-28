// 메모 '📎 파일' 단추와 판 (12-28 사용자 - '파일 첨부'를 '파일'로, 기기에서 올리기·구글 드라이브·웹 주소를 고른다)
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import type { Attachment } from '../../data/types';
import AttachMenu, { PcPathForm, UrlLinkForm } from './AttachMenu';

vi.mock('../../data/firebase', () => ({ auth: {}, db: {}, GOOGLE_SCOPES: [] }));
const google = vi.hoisted(() => ({ picked: [] as unknown[], token: 'tok', refuse: false }));
vi.mock('../../data/google/token', async (orig) => {
  const real = await orig<typeof import('../../data/google/token')>();
  return {
    ...real,
    withGoogleToken: vi.fn(async (_reason: string, run: (t: string) => Promise<unknown>) => {
      if (google.refuse) throw new real.GoogleAuthError('닫음');
      return run(google.token);
    }),
  };
});
vi.mock('../../data/google/picker', () => ({ pickDriveFiles: vi.fn(async () => google.picked) }));
const pc = vi.hoisted(() => ({ launched: [] as string[] }));
vi.mock('../pcfile/pcOpen', () => ({ launchPcHelper: (url: string) => void pc.launched.push(url) }));

afterEach(() => {
  document.body.innerHTML = '';
  pc.launched = [];
  localStorage.removeItem('sp5-pc-helper');
  google.picked = [];
  google.refuse = false;
});

const q = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;

function setup() {
  const added: Attachment[][] = [];
  let urlOpened = 0;
  const outer = vi.fn();
  render(
    <div onKeyDown={outer}>
      <AttachMenu uploading={null} onPickFiles={() => {}} onAddLinks={(a) => added.push(a)} onOpenUrl={() => void urlOpened++} />
    </div>,
  );
  return { added, outer, urlOpened: () => urlOpened };
}

describe('📎 파일 판', () => {
  it('누르면 판(기기에서 올리기·구글 드라이브·웹 주소) - ESC는 판만 닫는다 (쓰는 칸으로 번지지 않게)', () => {
    const { outer, urlOpened } = setup();
    const menu = q('[data-note-attach-menu]');
    expect(menu.hidden).toBe(true);
    // 파일 칸은 판 밖에 늘 있다 (점검·단축키가 판을 열지 않고 파일을 넣는다)
    expect(document.querySelector('[data-note-file-input]')).not.toBeNull();
    fireEvent.click(q('[data-note-attach]'));
    expect(menu.hidden).toBe(false);
    expect([...menu.querySelectorAll('[role="menuitem"]')].map((e) => Object.keys((e as HTMLElement).dataset)[0])).toEqual(['noteAttachUpload', 'noteAttachDrive', 'noteAttachUrl']);
    expect(q<HTMLLabelElement>('[data-note-attach-upload]').htmlFor).toBe(q('[data-note-file-input]').id);
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(menu.hidden).toBe(true);
    expect(outer).not.toHaveBeenCalled();
    fireEvent.click(q('[data-note-attach]'));
    fireEvent.click(q('[data-note-attach-url]'));
    expect(menu.hidden).toBe(true);
    expect(urlOpened()).toBe(1);
  });

  it('구글 드라이브에서 고르기 = 원본을 연결한 첨부로 (올리지 않는다) · 로그인 창을 닫으면 조용히', async () => {
    const { added } = setup();
    google.picked = [{ id: 'h', name: '학급경영.hwp', mimeType: 'application/x-hwp', url: 'https://drive.google.com/file/d/h/view', sizeBytes: 2048 }];
    fireEvent.click(q('[data-note-attach]'));
    await act(async () => void fireEvent.click(q('[data-note-attach-drive]')));
    expect(added).toHaveLength(1);
    expect(added[0][0]).toMatchObject({ name: '학급경영.hwp', url: 'https://drive.google.com/file/d/h/view', type: 'application/x-hwp', size: 2048, driveId: 'h', link: 'drive' });
    google.refuse = true;
    fireEvent.click(q('[data-note-attach]'));
    await act(async () => void fireEvent.click(q('[data-note-attach-drive]')));
    expect(added).toHaveLength(1);
    expect(document.querySelector('[data-toast-type="error"]')).toBeNull();
  });
});

describe('🌐 웹 주소 줄', () => {
  it('주소만 적으면 짧은 주소가 이름 · 엉뚱한 주소는 받지 않는다 · ESC는 이 줄만', () => {
    const added: Attachment[] = [];
    let closed = 0;
    const outer = vi.fn();
    render(
      <div onKeyDown={outer}>
        <UrlLinkForm onAdd={(a) => added.push(a)} onClose={() => void closed++} />
      </div>,
    );
    const input = q<HTMLInputElement>('[data-note-url-input]');
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: 'javascript:alert(1)' } });
    fireEvent.click(q('[data-note-url-add]'));
    expect(added).toHaveLength(0);
    fireEvent.change(input, { target: { value: 'www.youtube.com/watch?v=abc' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(added[0]).toMatchObject({ name: 'youtube.com/watch?v=abc', url: 'https://www.youtube.com/watch?v=abc', type: 'text/uri-list', link: 'url' });
    expect(closed).toBe(1);
    fireEvent.change(q('[data-note-url-name]'), { target: { value: '학교 누리집' } });
    fireEvent.change(input, { target: { value: 'https://school.go.kr' } });
    fireEvent.click(q('[data-note-url-add]'));
    expect(added[1]).toMatchObject({ name: '학교 누리집', url: 'https://school.go.kr/' });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(closed).toBe(3);
    expect(outer.mock.calls.map(([e]) => e.key)).not.toContain('Escape');
  });
});

describe('💻 PC 파일 연결 (P113-2)', () => {
  it('판의 💻 줄은 연결할 수 있는 곳(윈도우 PC·개인 공간 - 칸이 정한다)에서만', () => {
    setup();
    expect(document.querySelector('[data-note-attach-pc]')).toBeNull();
    document.body.innerHTML = '';
    let opened = 0;
    render(<AttachMenu uploading={null} onPickFiles={() => {}} onAddLinks={() => {}} onOpenUrl={() => {}} onOpenPc={() => void opened++} />);
    fireEvent.click(q('[data-note-attach]'));
    fireEvent.click(q('[data-note-attach-pc]'));
    expect(opened).toBe(1);
    expect(q('[data-note-attach-menu]').hidden).toBe(true);
  });

  it('위치 줄 - 탐색기 경로로 복사(따옴표째)를 받고, 네트워크·프로그램은 까닭을 보이고 받지 않는다 · ESC는 이 줄만', () => {
    const added: Attachment[] = [];
    let closed = 0;
    const outer = vi.fn();
    render(
      <div onKeyDown={outer}>
        <PcPathForm onAdd={(a) => added.push(a)} onClose={() => void closed++} />
      </div>,
    );
    const input = q<HTMLInputElement>('[data-note-pc-input]');
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: '\\\\server\\share\\a.hwp' } });
    fireEvent.click(q('[data-note-pc-add]'));
    expect(q('[data-note-pc-problem]').textContent).toContain('네트워크');
    fireEvent.change(input, { target: { value: 'C:\\Users\\교사\\setup.exe' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(q('[data-note-pc-problem]').textContent).toContain('프로그램');
    expect(added).toHaveLength(0);
    fireEvent.change(input, { target: { value: '"C:\\수업\\3월\\가정통신문.hwp"' } });
    expect(document.querySelector('[data-note-pc-problem]')).toBeNull();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(added[0]).toMatchObject({ name: '가정통신문.hwp', path: 'C:\\수업\\3월\\가정통신문.hwp', link: 'pc' });
    expect(added[0].url.startsWith('sp5file:C%3A%5C')).toBe(true);
    expect(closed).toBe(1);
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(closed).toBe(2);
    expect(outer.mock.calls.map(([e]) => e.key)).not.toContain('Escape');
  });

  it('📂 찾아보기 - 도우미 표시가 꺼져 있어도 단추는 보이고, 먼저 깔았나 묻는다 · 깔았어요 = 표시를 켜고 곧바로 찾기', () => {
    render(<PcPathForm onAdd={() => {}} onClose={() => {}} />);
    expect(document.querySelector('[data-note-pc-helper-hint]')).not.toBeNull();
    fireEvent.click(q('[data-note-pc-browse]'));
    // 도우미를 부르지 않고 묻는다
    expect(pc.launched).toEqual([]);
    expect(document.querySelector('[data-note-pc-picking]')).toBeNull();
    expect(document.querySelector('[data-note-pc-helper-hint]')).toBeNull();
    expect(q('[data-note-pc-helper-ask]').querySelector('[data-note-pc-helper-open]')).not.toBeNull();
    fireEvent.click(q('[data-note-pc-helper-yes]'));
    expect(localStorage.getItem('sp5-pc-helper')).toBe('1');
    const token = q('[data-note-pc-picking]').getAttribute('data-note-pc-pick-token')!;
    expect(pc.launched).toEqual([`sp5file:pick:${token}`]);
    expect(document.querySelector('[data-note-pc-helper-ask]')).toBeNull();
    expect(q('[data-note-pc-picking]').querySelector('[data-note-pc-pick-help]')).not.toBeNull();
  });

  it('📂 찾아보기 (P113-3) - 도우미에 고르기 창을 부탁하고, 창이 앞에 오면 클립보드의 같은 표 위치만 잇는다', async () => {
    const clip = { text: 'C:\\전에\\복사한.pdf', deny: false };
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        readText: vi.fn(async () => {
          if (clip.deny) throw new DOMException('막힘', 'NotAllowedError');
          return clip.text;
        }),
        writeText: vi.fn(async (t: string) => void (clip.text = t)),
      },
    });
    const added: Attachment[] = [];
    let closed = 0;
    localStorage.setItem('sp5-pc-helper', '1');
    render(<PcPathForm onAdd={(a) => added.push(a)} onClose={() => void closed++} />);
    expect(document.querySelector('[data-note-pc-helper-open]')).toBeNull();
    fireEvent.click(q('[data-note-pc-browse]'));
    const token = q('[data-note-pc-picking]').getAttribute('data-note-pc-pick-token')!;
    expect(pc.launched).toEqual([`sp5file:pick:${token}`]);
    // 고르기를 그만두고 돌아왔다 - 전에 복사한 위치는 잇지 않는다
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(added).toHaveLength(0);
    expect(q('[data-note-pc-picking]').getAttribute('data-note-pc-picking')).toBe('wait');
    // 고르고 돌아왔다 - 이어지고, 클립보드에는 위치만 남는다
    clip.text = `sp5pick:${token}:C:\\수업\\3월\\가정통신문.hwp`;
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(added[0]).toMatchObject({ name: '가정통신문.hwp', path: 'C:\\수업\\3월\\가정통신문.hwp', link: 'pc' });
    expect(clip.text).toBe('C:\\수업\\3월\\가정통신문.hwp');
    expect(closed).toBe(1);
  });

  it('📂 찾아보기 - 크롬이 클립보드 보기를 막으면 그 칸에 붙여 넣기 안내 · 붙여 넣은 머리째 글도 받는다', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { readText: vi.fn(async () => Promise.reject(new DOMException('막힘', 'NotAllowedError'))), writeText: vi.fn(async () => {}) },
    });
    localStorage.setItem('sp5-pc-helper', '1');
    const added: Attachment[] = [];
    render(<PcPathForm onAdd={(a) => added.push(a)} onClose={() => {}} />);
    fireEvent.click(q('[data-note-pc-browse]'));
    const token = q('[data-note-pc-picking]').getAttribute('data-note-pc-pick-token')!;
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(q('[data-note-pc-picking]').getAttribute('data-note-pc-picking')).toBe('paste');
    const input = q<HTMLInputElement>('[data-note-pc-input]');
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: `sp5pick:${token}:D:\\사진\\현장학습` } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(added[0]).toMatchObject({ name: '현장학습', path: 'D:\\사진\\현장학습', link: 'pc' });
  });
});
