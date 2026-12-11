// 📷 학생 사진 (P79 사용자 요청 - 수업에서 그 반 학생의 얼굴과 이름을 빨리 찾는다, 전담이 다른 반 수업에서) - 창 'classPhotos' = { classId?, at? } (open.ts).
//   학급의 재학생을 사진 칸으로 늘어놓고 아래에 번호·이름. 위 찾기 칸 = 숫자면 번호, 글이면 이름(초성도 - domain/hangul matchesName).
//   보기만 하는 창이다(명렬표는 그대로) - 사진을 누르면 크게 보고, 바꾸기는 크게 본 창 아래에서(명렬표와 같은 usePhotoTools).
//   사진은 명렬표와 같은 곳(구글 드라이브 학생 사진 폴더)에서 - 이 창을 연 것이 곧 '사진을 보겠다'라서 명렬표의 사진 켬/끔과 상관없이 부른다.
//   구글 연결이 끊겼으면 위 줄의 단추로 잇는다(누른 때만 로그인 창 - PhotoStateLine). 수업 칩 📷로 열면(ask) 그 누르기가 곧 허락이라 곧바로 잇는다(P80).
import { useEffect, useMemo, useRef, useState } from 'react';
import type { WindowProps } from '../../app/windows';
import { academicYearOf } from '../../domain/dateUtils';
import { describeClass, isActive } from '../../domain/roster';
import { studentQueryMatches } from '../../domain/studentQuery';
import ModalShell, { ModalCloseButton } from '../../ui/ModalShell';
import { useToday } from '../../ui/useToday';
import { useClasses, useHubClassId } from '../class/classes';
import { PhotoStateLine } from './PhotoParts';
import StudentPhoto from './StudentPhoto';
import { usePhotoTools } from './usePhotoTools';
import { PHOTO_SIZES, photoSizeOf, stepPhotoSize, usePhotoSize } from './photoSize';
import { useIsMobile } from '../../ui/useIsMobile';
import { Glyph } from '../../ui/Icon';
import { BTN_SUB } from '../../ui/buttons';
import type { ClassPhotosParams } from './open';

const select = 'px-2 py-1.5 border border-slate-200 rounded-lg font-bold text-xs bg-white pointer-coarse:min-h-[24px]';

export default function ClassPhotosWindow({ params, close, raise }: WindowProps<ClassPhotosParams | undefined>) {
  const { classes } = useClasses();
  const hubClass = useHubClassId();
  const today = useToday();
  const [chosen, setChosen] = useState<string | null>(params?.classId ?? null);
  const [query, setQuery] = useState('');
  // 사진 크기 (12-11 - 휴대폰은 작게 시작해 한 반이 한 화면에, − / + 로 이 기기에 기억)
  const phone = useIsMobile();
  const chosenSize = usePhotoSize((s) => s.size);
  const size = photoSizeOf(chosenSize, phone);
  const small = size < 80;
  // 다시 열면(다른 수업의 📷) 그 학급으로, 찾기 칸은 비운다
  const [seenAt, setSeenAt] = useState(params?.at);
  if (params?.at !== seenAt) {
    setSeenAt(params?.at);
    if (params?.classId) setChosen(params.classId);
    setQuery('');
  }

  const year = academicYearOf(today);
  const withStudents = classes.filter((c) => c.students.length > 0);
  const cls = classes.find((c) => c.id === chosen) ?? classes.find((c) => c.id === hubClass) ?? withStudents.find((c) => c.year === year) ?? withStudents[0] ?? classes[0] ?? null;
  // 고를 수 있는 학급 = 보는 학급과 같은 학년도 (지난 학년도 반은 명렬표에서)
  const sameYear = useMemo(() => [...classes].filter((c) => c.year === (cls?.year ?? year)).sort((a, b) => a.grade - b.grade || a.num - b.num), [classes, cls?.year, year]);
  const students = useMemo(() => [...(cls?.students ?? [])].filter(isActive).sort((a, b) => a.num - b.num), [cls]);
  const panel = usePhotoTools(cls, students, true);
  const photos = panel.photos;
  const shown = students.filter((st) => studentQueryMatches(st, query));
  const withPhoto = students.filter((st) => photos.photos.has(st.num)).length;
  // 수업 칩 📷로 연 때(ask): 구글 연결이 끊겨 멈췄으면 한 번만 곧바로 이어 사진을 부른다 (P80 사용자 '칩을 누르면 그 반 학생 사진이 바로')
  //   방금 누른 때라 로그인 창이 뜨고, 막히면 '구글 로그인이 필요합니다' 창(getValidGoogleToken). 연 때(at)마다 한 번 - 닫으면 다시 묻지 않는다.
  const askedAt = useRef<number | undefined>(undefined);
  const authorize = panel.authorize;
  useEffect(() => {
    if (!params?.ask || photos.status !== 'needs-auth' || askedAt.current === params.at) return;
    askedAt.current = params.at;
    void authorize();
  }, [params?.ask, params?.at, photos.status, authorize]);

  return (
    <ModalShell isOpen onClose={close} raise={raise} width="xl" title="📷 학생 사진" footer={<ModalCloseButton onClose={close} />}>
      {!cls ? (
        <p className="text-center text-slate-500 py-8 text-sm" data-class-photos-no-class>
          명렬표가 없습니다. 학급 화면의 명렬표에서 학급과 학생을 먼저 넣어 주세요.
        </p>
      ) : (
        <div className="@container flex flex-col gap-3 text-xs text-slate-700" data-class-photos-window={cls.id}>
          <div className="flex items-center gap-2 flex-wrap">
            <select data-class-photos-class value={cls.id} onChange={(e) => setChosen(e.target.value)} className={select} aria-label="학급">
              {sameYear.map((c) => (
                <option key={c.id} value={c.id}>
                  {describeClass(c)}
                </option>
              ))}
            </select>
            <input
              type="search"
              data-class-photos-search
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="이름·초성·번호"
              aria-label="학생 찾기 (이름·초성·번호)"
              className="min-w-0 flex-1 basis-32 px-2.5 py-1.5 border border-slate-200 rounded-lg font-bold bg-white focus:outline-none focus:border-primary pointer-coarse:min-h-[24px]"
            />
            <span className="text-slate-500 font-semibold whitespace-nowrap" data-class-photos-count={shown.length}>
              {query.trim() ? `${shown.length}/${students.length}명` : `${students.length}명`}
              {photos.status === 'ready' && students.length > 0 && ` · 사진 ${withPhoto}/${students.length}`}
            </span>
            <span className="flex items-center gap-1 shrink-0" data-class-photos-size={size}>
              <button
                type="button"
                data-class-photos-smaller
                disabled={size === PHOTO_SIZES[0]}
                onClick={() => usePhotoSize.setState({ size: stepPhotoSize(size, -1) })}
                title="사진 작게 (이 기기에 기억)"
                aria-label="사진 작게"
                className={`tap-area w-7 h-7 rounded-lg font-black text-sm leading-none cursor-pointer disabled:opacity-30 ${BTN_SUB}`}
              >
                −
              </button>
              <Glyph e="📷" />
              <button
                type="button"
                data-class-photos-larger
                disabled={size === PHOTO_SIZES[PHOTO_SIZES.length - 1]}
                onClick={() => usePhotoSize.setState({ size: stepPhotoSize(size, 1) })}
                title="사진 크게 (이 기기에 기억)"
                aria-label="사진 크게"
                className={`tap-area w-7 h-7 rounded-lg font-black text-sm leading-none cursor-pointer disabled:opacity-30 ${BTN_SUB}`}
              >
                +
              </button>
            </span>
          </div>
          <PhotoStateLine panel={panel} count={students.length} />
          {students.length === 0 ? (
            <p className="text-center text-slate-500 py-6" data-class-photos-empty>
              이 학급에 학생이 없습니다.
            </p>
          ) : shown.length === 0 ? (
            <p className="text-center text-slate-500 py-6" data-class-photos-nohit>
              찾는 학생이 없습니다.
            </p>
          ) : (
            // 사진 칸 폭 = 고른 크기 이상, 칸 폭에 드는 만큼 열 (12-11 - 전에는 좁은 칸 세 칸이라 휴대폰에서 한 반이 두 화면을 넘었다)
            <div className={`grid ${small ? 'gap-1.5' : 'gap-2'}`} style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${size}px, 1fr))` }} data-class-photos-grid>
              {shown.map((st) => {
                const photo = photos.photos.get(st.num);
                return (
                  <div key={st.sid} data-class-photo-tile={st.num} className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-xs">
                    <StudentPhoto url={photo?.url} name={st.name} shape="card" loose={photo?.exact === false} onOpen={photo?.url ? () => panel.openViewer(st, photo.url) : undefined} className={small ? 'aspect-square!' : ''} />
                    <div className={`flex items-center gap-1 ${small ? 'px-1 py-0.5' : 'px-1.5 py-1.5'}`}>
                      <span className={`bg-blue-50 text-primary rounded text-2xs font-extrabold shrink-0 ${small ? 'px-0.5' : 'px-1 py-0.5'}`}>{st.num}</span>
                      <span className={`min-w-0 truncate font-extrabold text-slate-800 ${small ? 'text-2xs' : 'text-sm'}`} title={st.name}>
                        {st.name || '(이름 없음)'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </ModalShell>
  );
}
