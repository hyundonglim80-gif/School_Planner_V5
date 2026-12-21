// 연습용 서버(에뮬레이터)에서 SP5 사용 권한 승인 문서를 규칙을 건너뛰어 적는다 (P65 - firestore.rules hasSp5).
//   새 계정은 승인 없이 개인 공간을 만들 수 없어, seed·새 계정을 만드는 점검·규칙 시험이 계정을 만든 뒤 이것을 부른다.
//   승인 문서는 메일 확인된 계정에서만 듣는다 - 부르는 쪽이 계정을 '메일 확인됨'으로 둔다.
//   'Bearer owner' = 에뮬레이터만 받는 관리자 표 (운영에는 닿지 않는다 - 주소가 127.0.0.1).
export async function approveSp5(email, { host = '127.0.0.1:8080', project = 'schoolplannerv3' } = {}) {
  const id = String(email).trim().toLowerCase();
  const url = `http://${host}/v1/projects/${project}/databases/(default)/documents/sp5Access/${encodeURIComponent(id)}`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({
      fields: {
        email: { stringValue: id },
        status: { stringValue: 'approved' },
        via: { stringValue: 'admin' },
        decidedBy: { stringValue: 'emulator' },
        decidedAt: { timestampValue: new Date().toISOString() },
      },
    }),
  });
  if (!res.ok) throw new Error(`SP5 승인 문서를 적지 못했다 ${res.status} ${await res.text()}`);
}

const toValue = (v) => {
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (v === null) return { nullValue: null };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toValue(x)])) } };
};

/** 규칙을 건너뛰어 문서 하나를 적는다(글자·수·참거짓·맵만) - 규칙 시험이 'P65 전에 들어온 기존 사용자'(개인 공간만 있다)를 만든다 */
export async function ownerWrite(path, data, { host = '127.0.0.1:8080', project = 'schoolplannerv3' } = {}) {
  const at = path.split('/').map(encodeURIComponent).join('/');
  const res = await fetch(`http://${host}/v1/projects/${project}/databases/(default)/documents/${at}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ fields: toValue(data).mapValue.fields }),
  });
  if (!res.ok) throw new Error(`${path}를 적지 못했다 ${res.status} ${await res.text()}`);
}

/** 규칙을 건너뛰어 문서 하나를 지운다(없어도 된다) - 규칙이 지우기를 막는 문서(sharedConfig/appSwitches - P104)를 점검 뒤 걷는다 */
export async function ownerDelete(path, { host = '127.0.0.1:8080', project = 'schoolplannerv3' } = {}) {
  const at = path.split('/').map(encodeURIComponent).join('/');
  const res = await fetch(`http://${host}/v1/projects/${project}/databases/(default)/documents/${at}`, {
    method: 'DELETE',
    headers: { Authorization: 'Bearer owner' },
  });
  if (!res.ok && res.status !== 404) throw new Error(`${path}를 지우지 못했다 ${res.status} ${await res.text()}`);
}

/** 그때 만든 새 계정을 '메일 확인됨'(구글 로그인처럼) + SP5 승인으로 - 처음 쓰는 사람 점검이 개인 공간을 만들 수 있게 */
export async function approveNewAccount(uid, email, { authHost = '127.0.0.1:9099', project = 'schoolplannerv3' } = {}) {
  const res = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/projects/${project}/accounts:update`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ localId: uid, emailVerified: true }),
  });
  if (!res.ok) throw new Error(`메일 확인 표시 실패 ${res.status}`);
  await approveSp5(email, { project });
}
