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

afterEach(() => {
  document.body.innerHTML = '';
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
});
