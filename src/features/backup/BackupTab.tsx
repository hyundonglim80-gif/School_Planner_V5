// 백업 창 '백업' 탭 (V4 BackupModal의 JSON·CSV, P8-3): 지금 공간 - 기간 · 담을 것 · 파일도 함께(📎 첨부·그림 - P67-1 · 📷 학생 사진 - P67-2) → 🗄️ JSON 백업(또는 압축 파일) 받기 / 📄 CSV 받기, 그리고 백업 파일로 되살리기.
// 되살리기는 없는 것(지운 것 포함)만 넣는다 - 지금 있는 것은 덮지 않는다(domain/backup planRestore). 여러 파일을 한 번에 고를 수 있다(V4 그대로).
// SP5 개인 공간이면 '이 기기의 SPL5 자료'(P89-2 - 같은 기기 SPL5 사본을 파일 없이 옮기기, 첫 화면 안내 창에서 '옮기지 않기'를 골랐어도 여기서).
import { useEffect, useState } from 'react';
import { rememberLiteMove } from '../../app/liteMoveAsk';
import { useNav } from '../../app/nav';
import { useCommonSettings } from '../../app/prefs';
import { showErrorToast, showToast, ShownError } from '../../app/toast';
import { BACKUP_COLLS, BACKUP_KINDS, countBackup, csvRowsOf, describeCounts, isV4Backup, LITE_SPACE_ID, otherSpaceQuestion, planRestore, readBackupFile, restorableFile, type BackupFile, type BackupKind, type DateRange } from '../../domain/backup';
import { academicYearOf, addDays, todayStr } from '../../domain/dateUtils';
import { fileLooksLikeKeep } from '../../domain/keepImport';
import { lessonsOn } from '../../domain/lessons';
import { classIdOf, describeClass, genderToText } from '../../domain/roster';
import { schoolYearSpan } from '../../domain/semester';
import { BACKUP_MAX_BYTES, BACKUP_WARN_BYTES, collectBackupFiles, knownSize, sizeText } from '../../domain/backupFiles';
import { countPhotos, photoClassesOf, restoredClassOf } from '../../domain/backupPhotos';
import { buildBackup, readCurrentFor, writeRestore } from '../../data/backup';
import { addBackupFiles, BackupTooBigError, tokenRunner, uploadRestoreFiles, writeFilePatches, type TokenRun } from '../../data/backupFiles';
import { addBackupPhotos, scanBackupPhotos, uploadRestorePhotos } from '../../data/backupPhotos';
import { looksLikeZip, openBackupZip, startBackupZip } from '../../data/backupZip';
import { getValidGoogleToken, GoogleAuthError } from '../../data/google/token';
import { LITE } from '../../data/lite';
import { itemLabels, itemsBetween, labelTreeOf, memos, noteDaysBetween, useDocs } from '../../data/select';
import { GROUP_MIRRORED } from '../../data/mirror/sync';
import { useCurrentSpaceId, useSession } from '../../data/session';
import { useMySpaces } from '../../data/spaceChoice';
import { downloadBlob, downloadCsv, downloadJson } from '../../ui/download';
import { rangeForScope } from '../gcal/manual';
import { useLessonSource } from '../lessons/useLessons';
import { Section } from '../settings/parts';
import AutoBackupSection from './AutoBackupSection';
import { sendToKeep } from './keep';
import { moveLiteToSp5, readLiteToMove } from './liteMove';
import { openBackup } from './open';
import { Glyph } from '../../ui/Icon';
import { BTN_MAIN, BTN_SUB, PICK_ON } from '../../ui/buttons';

type Period = 'all' | 'year' | 'view' | 'custom';

const PERIODS: ReadonlyArray<{ key: Period; name: string }> = [
  { key: 'all', name: '전체 기간' },
  { key: 'year', name: '이번 학년도' },
  { key: 'view', name: '지금 화면 기간' },
  { key: 'custom', name: '직접 정하기' },
];

const ALL_KINDS = BACKUP_KINDS.map((k) => k.key);
/** 받는 파일 이름 머리 - SPL5(라이트)는 SPL5 (P66-3) */
const FILE_HEAD = LITE ? 'SPL5' : 'School_Planner_V5';
/** 첨부가 달리는 갈래 - 이 가운데 하나라도 고르면 '📎 첨부·그림' 칸이 보인다 (P67) */
const ATTACH_KINDS: readonly BackupKind[] = ['events', 'lessons', 'records', 'memos'];
const FILES_REASON = '첨부·학생 사진을 함께 담거나 올리려면 구글 드라이브 권한이 필요합니다.';
/** 학급마다 고른 사진 폴더 (계정 설정 - 받을 때는 그 폴더에서, 되살릴 때는 그 폴더에 올린다) */
const photoFolders = () => useCommonSettings.getState().photoFolders;
/** 이름 몇 개만 ('a.png, b.pdf 외 3개') */
const someNames = (names: readonly string[]) => (names.length > 3 ? `${names.slice(0, 3).join(', ')} 외 ${names.length - 3}개` : names.join(', '));

export default function BackupTab() {
  const sid = useCurrentSpaceId();
  const personal = !!sid?.startsWith('u_');
  const groupName = useMySpaces((s) => s.groups.find((g) => g.id === sid)?.name);
  const spaceName = personal ? '개인' : groupName || (sid ?? '');
  const scope = useNav((s) => s.scope);
  const date = useNav((s) => s.date);
  const items = useDocs('items', sid);
  const labels = useDocs('labels', sid);
  const classes = useDocs('classes', sid);
  const lessonSrc = useLessonSource(sid);
  const [period, setPeriod] = useState<Period>('all');
  const [custom, setCustom] = useState(() => rangeForScope(scope, date));
  const [include, setInclude] = useState<Set<BackupKind>>(() => new Set(ALL_KINDS));
  const [busy, setBusy] = useState('');
  /** 고른 백업 파일 (압축 파일이면 zip = 그 파일 - 되살릴 때 다시 연다) */
  const [files, setFiles] = useState<Array<{ name: string; file: BackupFile; zip?: Blob }>>([]);
  const [result, setResult] = useState('');
  /** '파일도 함께' - 📎 첨부·그림 (P67, 기본 꺼짐) */
  const [withAttach, setWithAttach] = useState(false);
  /** '파일도 함께' - 📷 학생 사진 (P67-2, 기본 꺼짐 · 학급을 고르고 개인 공간일 때만) */
  const [withPhotos, setWithPhotos] = useState(false);
  /** 받기 끝 안내 (담지 못한 첨부·사진) */
  const [exportNote, setExportNote] = useState('');
  /** 되살리기에 드라이브 권한이 없었다 - '파일 빼고 자료만 되살리기' 단추 */
  const [needDrive, setNeedDrive] = useState(false);
  /** 이 기기의 SPL5 자료 (P89-2 - SP5 개인 공간에서만, 없으면 칸도 없다) · 옮긴 결과 */
  const [liteFound, setLiteFound] = useState<Awaited<ReturnType<typeof readLiteToMove>>>(null);
  const [liteMoved, setLiteMoved] = useState('');
  const uid = useSession((s) => s.user?.uid);
  useEffect(() => {
    if (LITE || !personal) return;
    let live = true;
    void readLiteToMove().then((got) => {
      if (live) setLiteFound(got);
    });
    return () => {
      live = false;
    };
  }, [personal]);

  const kinds = BACKUP_KINDS.filter((k) => personal || !k.personalOnly);
  const chosen = kinds.map((k) => k.key).filter((k) => include.has(k));
  const attachable = chosen.some((k) => ATTACH_KINDS.includes(k));
  /** 학생 사진은 학급을 담을 때만 (학급은 개인 공간만) */
  const photoable = personal && chosen.includes('classes');
  const attachOn = withAttach && attachable;
  const photosOn = withPhotos && photoable;
  const zipOn = attachOn || photosOn;

  const range = (): DateRange | null => {
    if (period === 'all') return null;
    if (period === 'year') return schoolYearSpan(academicYearOf(todayStr()));
    if (period === 'view') return rangeForScope(scope, date);
    return custom;
  };
  const stamp = todayStr();

  const exportJson = async () => {
    if (!sid) return;
    if (chosen.length === 0) return showToast('담을 것을 하나 이상 골라 주세요.');
    const r = range();
    if (r && r.start > r.end) return showToast('시작일이 종료일보다 늦습니다.');
    setExportNote('');
    // 파일도 함께 (P67): 누른 그때 드라이브 권한 - 앞에 await를 두면 브라우저가 로그인 창을 막는다(CLAUDE.md 4장). 거절 = 파일 없이 .json
    let run: TokenRun | null = null;
    if (zipOn) {
      try {
        run = tokenRunner(await getValidGoogleToken(FILES_REASON), FILES_REASON);
      } catch (e) {
        if (!(e instanceof GoogleAuthError)) return showErrorToast('구글 드라이브에 닿지 못했습니다.', e);
        setExportNote(`드라이브 권한이 없어 ${attachOn && photosOn ? '첨부·사진' : attachOn ? '첨부' : '사진'} 없이 JSON 파일로 받았습니다.`);
      }
    }
    setBusy('백업을 만드는 중…');
    try {
      const file = await buildBackup(sid, spaceName, chosen, r, (msg) => setBusy(msg));
      const counts = describeCounts(countBackup(file.colls)) || '담긴 것 없음';
      const entries = run && attachOn ? collectBackupFiles(file.colls) : [];
      // 학생 사진 (P67-2): 학급마다 사진 폴더를 훑어 명렬표 학생과 짝지은 것만 - 몇 장인지 알고 나서 압축 파일을 만든다
      const scanned = run && photosOn ? await scanBackupPhotos(photoClassesOf(file.colls.classes), photoFolders(), run, setBusy) : { planned: [], failedClasses: [] };
      const notes = scanned.failedClasses.length ? [`사진 폴더를 읽지 못한 학급 ${scanned.failedClasses.length}개 (${someNames(scanned.failedClasses)})`] : [];
      if (!run || (entries.length === 0 && scanned.planned.length === 0)) {
        downloadJson(file, `${FILE_HEAD}_백업_${spaceName}_${stamp}.json`);
        if (run) setExportNote([`담을 ${attachOn && photosOn ? '첨부·사진이' : attachOn ? '첨부가' : '사진이'} 없어 JSON 파일로 받았습니다.`, ...notes].join(' · '));
        return showToast(`✅ 백업 파일을 받았습니다 (${counts}).`);
      }
      const { bytes, unknown } = knownSize(entries);
      const about = [entries.length ? `첨부 ${entries.length}개` : '', scanned.planned.length ? `사진 ${scanned.planned.length}장` : ''].filter(Boolean).join(' · ') + (bytes ? ` · ${sizeText(bytes)}${unknown ? ' 넘게' : ''}` : '');
      if (bytes > BACKUP_MAX_BYTES) return showErrorToast(`${about} - 압축 파일이 4GB를 넘습니다. 기간을 나눠 받아 주세요.`);
      if (bytes > BACKUP_WARN_BYTES && !window.confirm(`${about}\n\n기간을 나눠 받기를 권합니다. 그래도 받을까요?`)) return;
      const zip = await startBackupZip();
      const got = entries.length ? await addBackupFiles(zip, entries, run, setBusy) : { saved: [], failed: [], bytes: 0 };
      const pics = scanned.planned.length ? await addBackupPhotos(zip, scanned.planned, run, got.bytes, setBusy) : null;
      setBusy('압축 파일을 만드는 중…');
      const json = { ...file, ...(got.saved.length ? { files: got.saved } : {}), ...(pics?.count ? { photos: pics.saved } : {}) };
      downloadBlob(zip.finish(JSON.stringify(json, null, 1)), `${FILE_HEAD}_백업_${spaceName}_${stamp}.zip`);
      if (got.failed.length) notes.push(`담지 못한 첨부 ${got.failed.length}개 (${someNames(got.failed)}) - 그 첨부는 되살려도 원래 주소 그대로입니다`);
      if (pics?.failed.length) notes.push(`담지 못한 사진 ${pics.failed.length}장 (${someNames(pics.failed)})`);
      if (notes.length) setExportNote(notes.join(' · '));
      const allBytes = got.bytes + (pics?.bytes ?? 0);
      const what = [got.saved.length ? `첨부 ${got.saved.length}개` : '', pics?.count ? `사진 ${pics.count}장` : '', allBytes ? sizeText(allBytes) : ''].filter(Boolean).join(' · ');
      showToast(`✅ 압축 백업을 받았습니다 (${counts}${what ? ` · ${what}` : ''}).`);
    } catch (e) {
      if (e instanceof BackupTooBigError) showErrorToast(e.message);
      else showErrorToast(LITE ? '백업을 만들지 못했습니다. 잠시 뒤 다시 해 주세요.' : '백업을 만들지 못했습니다. 네트워크를 확인해 주세요.', e);
    } finally {
      setBusy('');
    }
  };

  /** CSV (V4 그대로 한 장 - 기기 사본으로. 수업은 기간이 있을 때만 날마다 셈한다) */
  const exportCsv = () => {
    if (chosen.length === 0) return showToast('담을 것을 하나 이상 골라 주세요.');
    const r = range() ?? { start: '0000-01-01', end: '9999-12-31' };
    const evTree = labelTreeOf(labels, 'event');
    const noteTree = labelTreeOf(labels, 'note');
    const names = (tree: typeof evTree, ids: string[] | undefined) => itemLabels(tree, ids).map((l) => l.name).join(', ');
    const lessonRange = range();
    const lessons: Parameters<typeof csvRowsOf>[0]['lessons'] = [];
    if (include.has('lessons') && lessonRange) {
      for (let d = lessonRange.start, i = 0; d <= lessonRange.end && i < 800; d = addDays(d, 1), i++) {
        for (const c of lessonsOn(d, lessonSrc).cells) if (c.subject || c.note) lessons.push({ date: d, n: c.n, subject: c.subject, memo: c.note });
      }
    }
    const rows = csvRowsOf({
      events: include.has('events')
        ? itemsBetween(items, r.start, r.end, 'event').map((e) => ({ date: e.date ?? '', labels: names(evTree, e.labelIds), text: e.text ?? '', done: !!e.done, time: e.time }))
        : [],
      lessons,
      records: include.has('records') ? noteDaysBetween(items, r.start, r.end).map(({ date: d, item: n }) => ({ date: d, labels: names(noteTree, n.labelIds), text: n.text ?? '' })) : [],
      students:
        include.has('classes') && personal
          ? Object.values(classes)
              .filter((c) => !c.deletedAt)
              .sort((a, b) => classIdOf(a).localeCompare(classIdOf(b)))
              .flatMap((c) => c.students.map((st) => ({ cls: describeClass(c), num: st.num, gender: genderToText(st.gender), name: st.name, note: st.note ?? '' })))
          : [],
      memos: include.has('memos')
        ? memos(items).map((m) => ({ created: typeof m.createdAt === 'number' ? todayOf(m.createdAt) : '', labels: names(noteTree, m.labelIds), text: m.text ?? '', done: !!m.done }))
        : [],
    });
    if (rows.length <= 1) return showErrorToast('고른 조건에 맞는 내보낼 자료가 없습니다.');
    downloadCsv(rows, `${FILE_HEAD}_${spaceName}_${stamp}.csv`);
    showToast(`✅ ${rows.length - 1}건을 CSV 파일로 받았습니다.`);
  };

  const pickFiles = async (list: FileList | null) => {
    const next: Array<{ name: string; file: BackupFile; zip?: Blob }> = [];
    const keep: File[] = [];
    for (const f of Array.from(list ?? [])) {
      try {
        // 압축 백업(P67) - 안의 backup.json을 읽고, 파일은 되살릴 때 꺼낸다
        if (await looksLikeZip(f)) {
          const opened = await openBackupZip(f);
          const file = opened ? readBackupFile(JSON.parse(opened.json) as unknown) : null;
          if (!file) showToast(`${f.name}: V5 백업 압축 파일이 아닙니다.`);
          else next.push({ name: f.name, file, zip: f });
          continue;
        }
        const text = await f.text();
        // Keep 파일을 넣는 일이 잦다 - '가져오기' 탭의 Keep 칸으로 넘긴다 (V4 그대로)
        if (fileLooksLikeKeep(text)) {
          keep.push(f);
          continue;
        }
        const raw = JSON.parse(text) as unknown;
        if (isV4Backup(raw)) {
          showToast(`${f.name}: V4 백업 파일입니다. V5에서는 되살리지 않습니다.`);
          continue;
        }
        const file = readBackupFile(raw);
        if (!file) {
          showToast(`${f.name}: V5 백업 파일이 아닙니다.`);
          continue;
        }
        next.push({ name: f.name, file });
      } catch {
        showToast(`${f.name}: 읽지 못했습니다 (JSON·압축 백업 파일이 아닙니다).`);
      }
    }
    setFiles(next);
    setResult('');
    setNeedDrive(false);
    if (keep.length > 0) {
      showToast(`구글 Keep 파일 ${keep.length}개 - '가져오기' 탭의 Keep 메모 가져오기로 넘깁니다.`);
      sendToKeep(keep);
      openBackup('import');
    }
  };

  /** skipFiles = '파일 빼고 자료만 되살리기' (첨부는 옛 주소 그대로) */
  const restore = async (skipFiles = false) => {
    if (!sid || files.length === 0) return;
    if (chosen.length === 0) return showToast('되살릴 것을 하나 이상 골라 주세요.');
    // 학생 사진은 개인 공간에 학급을 되살릴 때만 (P67-2)
    const photosWanted = personal && chosen.includes('classes');
    const withFiles = !skipFiles && files.some((f) => f.zip && (f.file.files?.length || (photosWanted && countPhotos(f.file.photos))));
    const asked = files.map((f) => ({ name: f.name, file: { ...f.file, ...(withFiles && f.zip ? {} : { files: undefined }), ...(withFiles && f.zip && photosWanted ? {} : { photos: undefined }) } }));
    const ask = otherSpaceQuestion(asked, sid, personal ? '개인 공간' : groupName || '그룹 공간');
    if (ask && !window.confirm(ask)) return;
    // 첨부가 든 압축 파일 (P67): 드라이브 권한이 없으면 되살리지 않고 묻는다 - 자료만 들어가고 첨부가 옛 계정에 남는 것을 모르고 지나가지 않게
    let run: TokenRun | null = null;
    if (withFiles) {
      try {
        run = tokenRunner(await getValidGoogleToken(FILES_REASON), FILES_REASON);
      } catch (e) {
        if (e instanceof GoogleAuthError) return setNeedDrive(true);
        return showErrorToast('구글 드라이브에 닿지 못했습니다.', e);
      }
    }
    setNeedDrive(false);
    setBusy('지금 자료와 맞춰 보는 중…');
    const sum = { uploaded: 0, visible: 0, failed: [] as string[], full: false, photos: 0, photosHad: 0, photosGone: 0, photosFailed: [] as string[] };
    try {
      const added: Record<BackupKind, number> = { events: 0, lessons: 0, records: 0, memos: 0, classes: 0, evaluations: 0 };
      let kept = 0;
      let left = 0;
      for (const { name, file: picked, zip } of files) {
        setBusy(`${name} 맞춰 보는 중…`);
        const { file, left: notHere } = restorableFile(picked, personal ? BACKUP_COLLS : GROUP_MIRRORED);
        left += notHere;
        const want = new Set(chosen);
        const current = await readCurrentFor(sid, file);
        let plan = planRestore(file, want, current);
        // 첨부를 먼저 올리고 그 주소로 문서를 쓴다 (올리지 못한 첨부는 옛 주소 그대로)
        const pics = photosWanted && file.photos ? file.photos : null;
        const opened = run && zip && (file.files?.length || pics) ? await openBackupZip(zip) : null;
        const up = run && opened && file.files?.length ? await uploadRestoreFiles(file, want, plan, current, opened, run, (msg) => setBusy(`${name} · ${msg}`)) : null;
        if (up) plan = up.plan;
        await writeRestore(sid, plan, (done, total) => setBusy(`${name} 되살리는 중… (${done}/${total})`));
        if (up) {
          await writeFilePatches(sid, up.keep, up.moved, current);
          sum.uploaded += up.uploaded;
          sum.visible += up.visible;
          sum.failed.push(...up.failed);
          sum.full ||= up.full;
        }
        // 학생 사진 (P67-2): 자료를 넣은 뒤 - 되살린 명렬표의 학생마다, 지금 계정 학급 폴더에 사진이 없는 학생만 올린다
        if (run && opened && pics && !sum.full) {
          const restored = Object.keys(pics)
            .sort()
            .flatMap((id) => restoredClassOf(id, file.colls.classes?.[id], current.classes?.[id]) ?? []);
          const ph = await uploadRestorePhotos(pics, restored, opened, photoFolders(), run, (msg) => setBusy(`${name} · ${msg}`));
          sum.photos += ph.uploaded;
          sum.photosHad += ph.had;
          sum.photosGone += ph.gone;
          sum.photosFailed.push(...ph.failed);
          sum.full ||= ph.full;
        }
        for (const k of ALL_KINDS) added[k] += plan.added[k];
        kept += plan.kept;
        if (sum.full) break;
      }
      const filesText = [
        sum.uploaded ? ` · 첨부 ${sum.uploaded}개를 지금 계정 드라이브에 올렸습니다` : '',
        sum.visible ? ` · 이미 드라이브에 있는 첨부 ${sum.visible}개는 그대로` : '',
        sum.failed.length ? ` · 올리지 못한 첨부 ${sum.failed.length}개 (${someNames(sum.failed)})` : '',
        sum.photos ? ` · 학생 사진 ${sum.photos}장을 지금 계정 드라이브에 올렸습니다` : '',
        sum.photosHad ? ` · 이미 사진이 있는 학생 ${sum.photosHad}명은 그대로` : '',
        sum.photosGone ? ` · 명렬표에 없는 학생 사진 ${sum.photosGone}장은 뺐습니다` : '',
        sum.photosFailed.length ? ` · 올리지 못한 사진 ${sum.photosFailed.length}장 (${someNames(sum.photosFailed)})` : '',
        sum.full ? ' - 구글 드라이브 저장 공간이 가득 차 멈췄습니다. 공간을 비운 뒤 같은 파일로 다시 되살리면 남은 것만 올립니다' : '',
      ].join('');
      const text = `${describeCounts(added) || '넣은 것 없음'}${kept ? ` (지금 있는 ${kept}개는 그대로 두었습니다)` : ''}${left ? ` · 개인 공간에만 두는 ${left}개는 넣지 않았습니다` : ''}${filesText}`;
      setResult(text);
      showToast(`♻️ 백업에서 되살렸습니다 - ${text}`);
    } catch (e) {
      if (!(e instanceof ShownError)) showErrorToast('백업을 되살리지 못했습니다.', e);
    } finally {
      setBusy('');
    }
  };

  /** 이 기기의 SPL5 자료 → 개인 공간 (P89-2 - 백업 파일 되살리기와 같은 셈, 파일 없이) */
  const moveLite = async () => {
    if (!sid || !liteFound) return;
    setBusy('SPL5 자료를 옮기는 중…');
    try {
      const text = await moveLiteToSp5(sid, liteFound.file, (done, total) => setBusy(`SPL5 자료를 옮기는 중… (${done}/${total})`));
      if (uid) rememberLiteMove(uid, 'done');
      setLiteMoved(text);
      showToast(`📤 SPL5 자료를 SP5로 옮겼습니다 - ${text}`, 6000);
    } catch (e) {
      if (!(e instanceof ShownError)) showErrorToast('SPL5 자료를 옮기지 못했습니다. 인터넷을 확인하고 다시 해 주세요.', e);
    } finally {
      setBusy('');
    }
  };

  const chip = (on: boolean) =>
    `px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${on ? PICK_ON : 'bg-white text-slate-500 border-slate-200 hover:border-primary hover:text-primary'}`;

  return (
    <div data-backup-tab>
      <Section id="backup-what" title={`담을 것 · 기간 (${spaceName} 공간)`} desc="라벨·설정은 늘 함께 담깁니다.">
        <div className="flex flex-wrap gap-1.5 mb-2">
          {PERIODS.map((p) => (
            <button key={p.key} type="button" data-backup-period={p.key} aria-pressed={period === p.key} onClick={() => setPeriod(p.key)} className={chip(period === p.key)}>
              {p.name}
            </button>
          ))}
        </div>
        {period === 'custom' && (
          <div className="flex items-center gap-2 mb-2 text-xs">
            <input type="date" aria-label="시작일" data-backup-start value={custom.start} onChange={(e) => setCustom((c) => ({ ...c, start: e.target.value }))} className="px-2 py-1.5 border border-slate-200 rounded-lg" />
            <span className="text-slate-500">~</span>
            <input type="date" aria-label="종료일" data-backup-end value={custom.end} onChange={(e) => setCustom((c) => ({ ...c, end: e.target.value }))} className="px-2 py-1.5 border border-slate-200 rounded-lg" />
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {kinds.map((k) => (
            <label key={k.key} className="flex items-center gap-2 bg-slate-50 border border-slate-100 rounded-xl p-2 cursor-pointer text-xs font-bold text-slate-700">
              <input
                type="checkbox"
                data-backup-include={k.key}
                checked={include.has(k.key)}
                onChange={(e) =>
                  setInclude((prev) => {
                    const next = new Set(prev);
                    if (e.target.checked) next.add(k.key);
                    else next.delete(k.key);
                    return next;
                  })
                }
                className="w-4 h-4 accent-primary cursor-pointer"
              />
              {k.name}
            </label>
          ))}
        </div>
        {(attachable || photoable) && (
          <div data-backup-files className="mt-3">
            <p className="text-2xs font-bold text-slate-500 mb-1">파일도 함께</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {attachable && (
                <label className="flex items-center gap-2 bg-slate-50 border border-slate-100 rounded-xl p-2 cursor-pointer text-xs font-bold text-slate-700">
                  <input type="checkbox" data-backup-files-attach checked={withAttach} onChange={(e) => setWithAttach(e.target.checked)} className="w-4 h-4 accent-primary cursor-pointer" />
                  <Glyph e="📎" /> 첨부·그림
                </label>
              )}
              {photoable && (
                <label className="flex items-center gap-2 bg-slate-50 border border-slate-100 rounded-xl p-2 cursor-pointer text-xs font-bold text-slate-700">
                  <input type="checkbox" data-backup-files-photos checked={withPhotos} onChange={(e) => setWithPhotos(e.target.checked)} className="w-4 h-4 accent-primary cursor-pointer" />
                  <Glyph e="📷" /> 학생 사진
                </label>
              )}
            </div>
            {zipOn && (
              <p data-backup-files-note className="mt-1 text-2xs text-slate-500">
                압축 파일(.zip)로 받습니다 · 되살리면 지금 계정 구글 드라이브에 올립니다
              </p>
            )}
            {photosOn && (
              <p data-backup-photos-note className="mt-1 text-2xs text-amber-700">
                학생 얼굴이 담깁니다 - 받은 파일을 조심해 보관해 주세요
              </p>
            )}
          </div>
        )}
      </Section>

      <Section id="backup-export" title="받기" desc="JSON·압축 파일 = 되살리기용 백업 · CSV = 엑셀 표(조사표 빼고)">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            data-backup-json
            data-backup-zip={zipOn ? '' : undefined}
            disabled={!!busy || !sid}
            onClick={() => void exportJson()}
            className={`px-4 py-2 ${BTN_MAIN} rounded-xl text-xs font-bold disabled:opacity-50 cursor-pointer`}
          >
            <Glyph e="🗄" /> {zipOn ? '압축 파일로 받기' : 'JSON 백업 받기'}
          </button>
          <button type="button" data-backup-csv disabled={!!busy || !sid} onClick={exportCsv} className="px-4 py-2 bg-white border border-slate-200 hover:border-primary hover:text-primary text-slate-600 rounded-xl text-xs font-bold disabled:opacity-50">
            <Glyph e="📄" /> CSV 받기
          </button>
        </div>
        {exportNote && (
          <p data-backup-export-note className="mt-2 text-xs text-amber-700">
            {exportNote}
          </p>
        )}
      </Section>

      {personal && <AutoBackupSection />}

      <Section
        id="backup-restore"
        title="백업 파일로 되살리기"
        desc={`위에서 고른 것 가운데 지금 없는 것만 넣습니다 - 있는 것은 덮지 않습니다.${LITE ? '' : ' SPL5(라이트)에서 받은 옮길 파일도 여기에.'}`}
      >
        <input type="file" accept=".json,application/json,.zip,application/zip" multiple data-restore-file onChange={(e) => void pickFiles(e.target.files)} className="text-xs" />
        {files.length > 0 && (
          <ul data-restore-preview={files.length} className="mt-2 space-y-1 text-xs text-slate-600">
            {files.map(({ name, file, zip }) => (
              <li key={name}>
                <b>{name}</b> - {file.sid === LITE_SPACE_ID && !LITE ? 'SPL5 ' : ''}{file.spaceName || '공간'} · {file.exportedAt.slice(0, 10)} · {describeCounts(countBackup(file.colls)) || '담긴 것 없음'}
                {zip && file.files?.length ? ` · 첨부 ${file.files.length}개` : ''}
                {zip && countPhotos(file.photos) ? ` · 학생 사진 ${countPhotos(file.photos)}장` : ''}
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          data-restore-run
          disabled={!!busy || files.length === 0}
          onClick={() => void restore()}
          className={`mt-2 px-4 py-2 ${BTN_MAIN} rounded-xl text-xs font-bold disabled:opacity-50 cursor-pointer`}
        >
          <Glyph e="♻" /> 되살리기
        </button>
        {needDrive && (
          <div data-restore-need-drive className="mt-2 text-xs text-amber-700">
            <p>드라이브 권한을 허용해야 첨부·사진과 함께 되살립니다. 되살리기를 다시 누르거나, 파일은 빼고 자료만 넣을 수 있습니다(첨부는 원래 주소 그대로).</p>
            <button
              type="button"
              data-restore-no-files
              disabled={!!busy}
              onClick={() => void restore(true)}
              className={`mt-1 px-3 py-1.5 ${BTN_SUB} rounded-lg text-xs font-bold disabled:opacity-50`}
            >
              파일 빼고 자료만 되살리기
            </button>
          </div>
        )}
        {result && (
          <p data-restore-result className="mt-2 text-xs font-bold text-emerald-700">
            <Glyph e="♻" /> {result}
          </p>
        )}
      </Section>
      {!LITE && personal && liteFound && (
        <Section id="lite-move" title="📤 이 기기의 SPL5 자료" desc="로그인 없이(SPL5) 쓴 자료를 개인 공간으로 옮깁니다 - SPL5 자료는 그대로 남고, 있는 것은 덮지 않습니다.">
          <p data-lite-move-count className="mb-2 text-xs font-bold text-slate-700">
            {liteFound.text}
          </p>
          <button
            type="button"
            data-backup-lite-move
            disabled={!!busy || !sid}
            onClick={() => void moveLite()}
            className={`px-4 py-2 ${BTN_MAIN} rounded-xl text-xs font-bold disabled:opacity-50 cursor-pointer`}
          >
            <Glyph e="📤" /> SP5로 옮기기
          </button>
          {liteMoved && (
            <p data-lite-move-result className="mt-2 text-xs font-bold text-emerald-700">
              <Glyph e="📤" /> {liteMoved}
            </p>
          )}
        </Section>
      )}
      {busy && (
        <p data-backup-busy className="px-5 pb-3 text-xs text-slate-500">
          {busy}
        </p>
      )}
    </div>
  );
}

/** ms → 그날 'YYYY-MM-DD' (이 기기 시각) */
function todayOf(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
