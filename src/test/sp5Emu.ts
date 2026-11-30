// 자료 층 시험(*.emu.test.ts)용 - 연습용 서버(에뮬레이터)에서 시험 계정을 '메일 확인됨' + SP5 승인으로 (P65 - firestore.rules hasSp5).
//   승인 없이는 새 계정이 개인 공간을 쓰지 못한다. 승인 문서는 메일 확인된 계정에서만 들어 둘을 함께 한다. tools/lib/sp5Emu.mjs와 같은 일.
//   'Bearer owner' = 에뮬레이터만 받는 관리자 표 (주소가 127.0.0.1 - 운영에는 닿지 않는다).
import type { User } from 'firebase/auth';

const PROJECT = 'schoolplannerv3';

export async function approveEmuAccount(user: User): Promise<void> {
  const email = (user.email ?? '').toLowerCase();
  const owner = { 'Content-Type': 'application/json', Authorization: 'Bearer owner' };
  const verified = await fetch(`http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:update`, {
    method: 'POST',
    headers: owner,
    body: JSON.stringify({ localId: user.uid, emailVerified: true }),
  });
  if (!verified.ok) throw new Error(`메일 확인 표시 실패 ${verified.status}`);
  const approved = await fetch(`http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents/sp5Access/${encodeURIComponent(email)}`, {
    method: 'PATCH',
    headers: owner,
    body: JSON.stringify({
      fields: {
        email: { stringValue: email },
        status: { stringValue: 'approved' },
        via: { stringValue: 'admin' },
        decidedBy: { stringValue: 'emulator' },
        decidedAt: { timestampValue: new Date().toISOString() },
      },
    }),
  });
  if (!approved.ok) throw new Error(`SP5 승인 문서 실패 ${approved.status}`);
  await user.getIdToken(true);
}
