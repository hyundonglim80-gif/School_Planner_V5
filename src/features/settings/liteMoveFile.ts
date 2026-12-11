// SPL5(라이트) 자료 전체를 파일로 (P66-3 'SP5로 옮기기' · P84 옛 깃허브 페이지 판 '새 주소로 옮기기').
//   이 기기 자료 전체 백업 파일 - SP5 백업 창이나 새 주소 SPL5의 '백업 파일로 되살리기'에 넣는다(domain/backup isLiteMove - 개인 공간이면 묻지 않는다).
//   라이트 화면에서만 부른다(앱 탭 LiteDataSections · LitePagesMoved - 둘 다 나눠 받는다).
import { showErrorToast, showToast } from '../../app/toast';
import { BACKUP_KINDS, countBackup, describeCounts } from '../../domain/backup';
import { todayStr } from '../../domain/dateUtils';
import { downloadJson } from '../../ui/download';

/** 받기 - 이름 머리(예 'SPL5_SP5로_옮길_자료') 뒤에 오늘 날짜. 받았으면 true */
export async function downloadLiteMoveFile(sid: string, head: string): Promise<boolean> {
  try {
    // 백업 읽기는 누를 때 받는다
    const { buildBackup } = await import('../../data/backup');
    const file = await buildBackup(sid, '개인', BACKUP_KINDS.map((k) => k.key), null);
    downloadJson(file, `${head}_${todayStr()}.json`);
    showToast(`✅ 옮길 파일을 받았습니다 (${describeCounts(countBackup(file.colls)) || '담긴 것 없음'}).`);
    return true;
  } catch (e) {
    showErrorToast('옮길 파일을 만들지 못했습니다. 잠시 뒤 다시 해 주세요.', e);
    return false;
  }
}
