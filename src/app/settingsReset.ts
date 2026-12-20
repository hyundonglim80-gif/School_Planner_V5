// 초기화 값 받기 (P33-2): 로그인한 동안 내 settings/reset과 관리자 '처음 설정'(P33-3 sharedConfig/initialSettings)을 듣고,
//   이 기기 종류가 '초기화'로 갈 값을 app/resetTargets에 채운다.
//   겹치기 = 내 것 → 관리자 것 → 앱 기본 (domain/settingsSnapshot resolveResetValues).
//   로그아웃하면 비운다(다음 사람이 앞 사람 초기화 값으로 가지 않게).
import { useEffect } from 'react';
import { create } from 'zustand';
import { readSnapshot, resolveResetValues, type Fields, type SettingsSnapshot, type SnapshotSpecs } from '../domain/settingsSnapshot';
import type { SettingsSpec } from '../domain/settings';
import { watchInitialSettings, watchMyReset } from '../data/settingsReset';
import { LITE } from '../data/lite';
import { isSuperAdmin } from '../domain/superAdmin';
import { COMMON_SETTINGS, detectDeviceKind, devicePrefsFor } from './prefs';
import { useResetTargets } from './resetTargets';

/** 묶음이 쓰는 칸 표 (기기·계정 칸은 계정 설정 표 그대로 - 기기 칸은 종류마다 그 종류 기본으로, P99 12-20) */
export const RESET_SPECS: SnapshotSpecs = {
  device: { pc: devicePrefsFor('pc') as unknown as SettingsSpec<Fields>, mobile: devicePrefsFor('mobile') as unknown as SettingsSpec<Fields> },
  common: COMMON_SETTINGS as unknown as SettingsSpec<Fields>,
};

interface ResetSnapshots {
  /** 내 초기화 설정 (없으면 null) */
  mine: SettingsSnapshot | null;
  /** 관리자 '새 사용자 기본값' (P33-3 - 12-12 P86부터 슈퍼 관리자 설정을 따른다) */
  admin: SettingsSnapshot | null;
  /** 내 것을 서버에서 한 번 받았나 */
  loaded: boolean;
  /** 처음 설정을 서버에서 한 번 받았나 (P86 - 없음(null)과 아직 모름을 가른다) */
  adminLoaded: boolean;
}

export const useResetSnapshots = create<ResetSnapshots>(() => ({ mine: null, admin: null, loaded: false, adminLoaded: false }));

// 묶음이 바뀌면 이 기기 종류가 갈 값을 다시 셈한다
useResetSnapshots.subscribe((s, prev) => {
  if (s.mine === prev.mine && s.admin === prev.admin) return;
  useResetTargets.setState({ values: s.mine || s.admin ? resolveResetValues(detectDeviceKind(), RESET_SPECS, s.mine, s.admin) : null });
});

/** 받은 문서 → 내 묶음 */
export function receiveMyReset(data: unknown) {
  useResetSnapshots.setState({ mine: readSnapshot(data, RESET_SPECS), loaded: true });
}

/** 받은 문서 → 관리자 '처음 설정' 묶음 (P33-3) */
export function receiveInitialSettings(data: unknown) {
  useResetSnapshots.setState({ admin: readSnapshot(data, RESET_SPECS), adminLoaded: true });
}

/** 로그인한 동안 내 초기화 설정과 관리자 '처음 설정'을 듣는다 */
export function useResetSync(uid: string | undefined) {
  useEffect(() => {
    if (!uid) return;
    const stops = [watchMyReset(uid, receiveMyReset), watchInitialSettings(receiveInitialSettings)];
    return () => {
      stops.forEach((s) => s());
      useResetSnapshots.setState({ mine: null, admin: null, loaded: false, adminLoaded: false });
    };
  }, [uid]);
}

/**
 * 슈퍼 관리자로 들어온 동안 그 설정을 새 사용자 처음 설정으로 (P86 - app/superInitialFollow). 큰 창 하나만(새 창·팝업창은 `on` = false).
 * 따르는 코드는 슈퍼일 때만 나눠 받는다(첫 화면 JS).
 */
export function useSuperInitialFollow(email: string | null | undefined, on: boolean) {
  const follow = on && !LITE && isSuperAdmin(email);
  useEffect(() => {
    if (!follow || !email) return;
    let stop: (() => void) | null = null;
    let gone = false;
    import('./superInitialFollow')
      .then((m) => {
        if (!gone) stop = m.startSuperInitialFollow(email);
      })
      .catch((e: unknown) => console.warn('[settings] 슈퍼 관리자 설정 따르기를 시작하지 못했습니다:', e));
    return () => {
      gone = true;
      stop?.();
    };
  }, [follow, email]);
}
