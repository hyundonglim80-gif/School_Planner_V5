#!/usr/bin/env bash
# tools/setup-deploy-access.sh
#
# 깃허브 자동 내보내기(.github/workflows/firebase-backend-merge.yml)가 보안 규칙·함수를 운영에 올릴 수 있게
# 구글 클라우드를 한 번 준비한다 (P85 - 12-11 사용자 '웹에서도 firebase 관리자 로그인을 할 수 있게').
#
# 돌리는 곳: 구글 클라우드 셸(https://shell.cloud.google.com/?show=terminal) - 프로젝트 주인 계정으로 연다.
#   curl -fsSL https://raw.githubusercontent.com/hyundonglim80-gif/School_Planner_V5/main/tools/setup-deploy-access.sh | bash
# 몇 번 다시 돌려도 된다(있는 것은 그대로 두고 빠진 것만 더한다).
#
# 하는 일 (열쇠 파일(서비스 계정 키)은 만들지 않는다 - 깃허브가 내보낼 때마다 짧은 증명을 받아 온다):
#   1. 서비스 계정 github-deploy-v5 = 규칙·함수를 올리는 데 쓰는 역할만 (아래 ROLES - 까닭은 줄마다)
#   2. 워크로드 아이덴티티 제휴(풀 sp5-github / 공급자 school-planner-v5) - 이 저장소(번호로 묶음)의
#      본 줄기(main)에서 도는 firebase-backend-merge.yml만 1번 계정을 빌려 쓸 수 있다
#   3. 함수 그림 저장소(gcf-artifacts) 정리 규칙이 없으면 firebase와 같은 것(1일)을 단다 - 없으면 자동 내보내기가 끝에 멈춘다
#
# 되돌리기: 클라우드 셸에서
#   gcloud iam workload-identity-pools delete sp5-github --location=global --project=schoolplannerv3
#   gcloud iam service-accounts delete github-deploy-v5@schoolplannerv3.iam.gserviceaccount.com --project=schoolplannerv3
# (프로젝트 역할 줄은 계정을 지우면 '지운 계정'으로 남는다 - IAM 화면에서 지워도 된다)
#
# 워크플로가 이 값들을 그대로 적어 둔다 - 바꾸면 .github/workflows/firebase-backend-merge.yml 의 env 도 함께.

main() {
  set -euo pipefail

  local PROJECT=schoolplannerv3
  local EXPECTED_NUMBER=906471951519          # src/data/firebase.ts messagingSenderId = 프로젝트 번호
  local REPO=hyundonglim80-gif/School_Planner_V5
  local REPO_ID=1409623715                   # 저장소 번호 - 이름을 바꾸거나 같은 이름으로 다시 만들어도 남이 못 쓰게
  local OWNER_ID=308209154
  local WORKFLOW_FILE=.github/workflows/firebase-backend-merge.yml
  local SA_NAME=github-deploy-v5
  local SA="${SA_NAME}@${PROJECT}.iam.gserviceaccount.com"
  local POOL=sp5-github
  local PROVIDER=school-planner-v5
  local REGION=asia-northeast3               # functions/index.js REGION

  # 규칙·함수 올리기에 쓰는 역할만 (firebase-tools 15.37 이 부르는 곳을 따라 골랐다 - PLAN 5장 'P85 정한 것')
  local ROLES=(
    roles/firebaserules.admin              # 보안 규칙 올리기
    roles/datastore.indexAdmin             # 규칙을 올리기 전 데이터베이스 확인 (자료는 읽지 못한다)
    roles/cloudfunctions.admin             # 함수 만들기·고치기
    roles/run.admin                        # 2세대 함수가 사는 곳 - 예약 함수 부르기 권한 맞추기
    roles/cloudscheduler.admin             # 매분·매일 도는 예약 함수
    roles/artifactregistry.reader          # 함수 그림 정리 규칙 확인
    roles/secretmanager.viewer             # 비밀 값이 있는지만 본다 (값은 읽지 못한다)
    roles/serviceusage.serviceUsageAdmin   # 필요한 기능(API)이 켜져 있나 확인·함수 도우미 계정 준비
    roles/firebase.viewer                  # 프로젝트 정보 읽기
  )

  say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
  ok() { printf '  ✓ %s\n' "$*"; }
  fail() { printf '\n\033[31m✗ %s\033[0m\n' "$*" >&2; exit 1; }
  g() { gcloud "$@" --quiet < /dev/null; }
  # 권한 주기는 새로 만든 계정이 구글 안에 다 퍼질 때까지 몇 분 '권한 없음'·'없는 계정'으로 틀릴 수 있다
  # (12-11 사용자 첫 실행 - 마지막 연결에서 iam.serviceAccounts.setIamPolicy 거부). 15초씩 최대 8번(2분) 다시 해 본다.
  retry() {
    local tries=0 err
    until err=$("$@" 2>&1 > /dev/null); do
      tries=$((tries + 1))
      if [ "$tries" -ge 8 ]; then
        printf '%s\n' "$err" >&2
        return 1
      fi
      printf '  … 새 계정이 준비되기를 기다리는 중 (%s/8)\n' "$tries"
      sleep 15
    done
  }

  say "1/6 계정·프로젝트 확인"
  local who
  who=$(gcloud auth list --filter=status:ACTIVE --format='value(account)' 2> /dev/null < /dev/null | head -n1 || true)
  [ -n "$who" ] || fail "구글 계정이 보이지 않습니다. 클라우드 셸을 다시 열어 주세요."
  ok "계정: $who"
  local number
  number=$(g projects describe "$PROJECT" --format='value(projectNumber)' 2> /dev/null) ||
    fail "프로젝트 $PROJECT 를 열 수 없습니다. 이 프로젝트의 주인 계정으로 클라우드 셸을 열어 주세요."
  if [ "$number" != "$EXPECTED_NUMBER" ]; then
    fail "프로젝트 번호가 예상($EXPECTED_NUMBER)과 다릅니다: $number - Claude에게 이 숫자를 알려 주세요."
  fi
  ok "프로젝트: $PROJECT ($number)"

  say "2/6 필요한 기능(API) 켜기 - 무료"
  g services enable iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com \
    cloudresourcemanager.googleapis.com --project="$PROJECT" > /dev/null
  ok "iam · iamcredentials · sts · cloudresourcemanager"

  say "3/6 내보내기 전용 서비스 계정"
  if g iam service-accounts describe "$SA" --project="$PROJECT" > /dev/null 2>&1; then
    ok "이미 있음: $SA"
  else
    g iam service-accounts create "$SA_NAME" --project="$PROJECT" \
      --display-name="GitHub 자동 내보내기 (규칙·함수)" \
      --description="School_Planner_V5 firebase-backend-merge.yml 전용 - 키 없음(워크로드 아이덴티티)" > /dev/null
    ok "만듦: $SA"
    sleep 10 # 새 계정이 퍼지기를 기다린다 (바로 역할을 주면 '없는 계정'이 될 때가 있다)
  fi

  say "4/6 역할 주기"
  local role
  for role in "${ROLES[@]}"; do
    retry g projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$SA" --role="$role" \
      --condition=None ||
      fail "역할 $role 을 주지 못했습니다. 이 화면을 캡처해 Claude에게 보여 주세요."
    ok "$role"
  done
  # 함수가 도는 계정(기본 컴퓨트 계정)으로 함수를 올리려면 그 계정을 '빌려 쓸' 수 있어야 한다.
  # App Engine 기본 계정은 firebase가 함수 올리기 전에 따로 확인한다 - 있을 때만.
  local runtime_sa
  for runtime_sa in "${number}-compute@developer.gserviceaccount.com" "${PROJECT}@appspot.gserviceaccount.com"; do
    if g iam service-accounts describe "$runtime_sa" --project="$PROJECT" > /dev/null 2>&1; then
      retry g iam service-accounts add-iam-policy-binding "$runtime_sa" --project="$PROJECT" \
        --member="serviceAccount:$SA" --role=roles/iam.serviceAccountUser ||
        fail "$runtime_sa 빌려 쓰기를 주지 못했습니다. 이 화면을 캡처해 Claude에게 보여 주세요."
      ok "빌려 쓰기: $runtime_sa"
    else
      ok "없음(건너뜀): $runtime_sa"
    fi
  done

  say "5/6 깃허브 연결 (워크로드 아이덴티티 제휴)"
  local pool_state
  pool_state=$(g iam workload-identity-pools describe "$POOL" --location=global --project="$PROJECT" \
    --format='value(state)' 2> /dev/null || true)
  if [ -z "$pool_state" ]; then
    g iam workload-identity-pools create "$POOL" --location=global --project="$PROJECT" \
      --display-name="GitHub Actions (SP5)" > /dev/null
    ok "풀 만듦: $POOL"
  elif [ "$pool_state" = DELETED ]; then
    g iam workload-identity-pools undelete "$POOL" --location=global --project="$PROJECT" > /dev/null
    ok "풀 되살림: $POOL"
  else
    ok "풀 있음: $POOL"
  fi

  # 이 저장소(번호) · 본 줄기 · 그 워크플로 파일 하나만 들어올 수 있다
  local condition="assertion.repository_owner_id == '${OWNER_ID}' && assertion.repository_id == '${REPO_ID}' && assertion.ref == 'refs/heads/main' && assertion.workflow_ref == '${REPO}/${WORKFLOW_FILE}@refs/heads/main'"
  local mapping="google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.repository_id=assertion.repository_id,attribute.ref=assertion.ref,attribute.workflow_ref=assertion.workflow_ref"
  local provider_state
  provider_state=$(g iam workload-identity-pools providers describe "$PROVIDER" --workload-identity-pool="$POOL" \
    --location=global --project="$PROJECT" --format='value(state)' 2> /dev/null || true)
  if [ -z "$provider_state" ]; then
    g iam workload-identity-pools providers create-oidc "$PROVIDER" --workload-identity-pool="$POOL" \
      --location=global --project="$PROJECT" --display-name="School_Planner_V5 main" \
      --issuer-uri="https://token.actions.githubusercontent.com" \
      --attribute-mapping="$mapping" --attribute-condition="$condition" > /dev/null
    ok "공급자 만듦: $PROVIDER"
  else
    if [ "$provider_state" = DELETED ]; then
      g iam workload-identity-pools providers undelete "$PROVIDER" --workload-identity-pool="$POOL" \
        --location=global --project="$PROJECT" > /dev/null
    fi
    g iam workload-identity-pools providers update-oidc "$PROVIDER" --workload-identity-pool="$POOL" \
      --location=global --project="$PROJECT" \
      --attribute-mapping="$mapping" --attribute-condition="$condition" > /dev/null
    ok "공급자 맞춤: $PROVIDER"
  fi
  retry g iam service-accounts add-iam-policy-binding "$SA" --project="$PROJECT" \
    --role=roles/iam.workloadIdentityUser \
    --member="principalSet://iam.googleapis.com/projects/${number}/locations/global/workloadIdentityPools/${POOL}/attribute.repository_id/${REPO_ID}" ||
    fail "깃허브 연결을 마치지 못했습니다. 몇 분 뒤 같은 줄을 다시 붙여 넣어 보고, 또 틀리면 이 화면을 캡처해 Claude에게 보여 주세요."
  ok "이 저장소만 $SA_NAME 을 빌려 쓸 수 있음"

  say "6/6 함수 그림 정리 규칙"
  local repo_json
  if repo_json=$(g artifacts repositories describe gcf-artifacts --location="$REGION" --project="$PROJECT" --format=json 2> /dev/null); then
    if printf '%s' "$repo_json" | grep -q '"cleanupPolicies"'; then
      ok "이미 있음"
    else
      local policy
      policy=$(mktemp)
      printf '%s\n' '[{"name":"firebase-functions-cleanup","action":{"type":"Delete"},"condition":{"tagState":"any","olderThan":"1d"}}]' > "$policy"
      if g artifacts repositories set-cleanup-policies gcf-artifacts --location="$REGION" --project="$PROJECT" \
        --policy="$policy" --no-dry-run > /dev/null 2>&1; then
        ok "만듦 (하루 지난 옛 그림 지움 - firebase 기본과 같다)"
      else
        printf '  ! 만들지 못했습니다 - 자동 내보내기가 끝에 멈추면 Claude에게 알려 주세요.\n'
      fi
      rm -f "$policy"
    fi
  else
    ok "그림 저장소가 아직 없음(건너뜀)"
  fi

  say "✅ 끝났습니다. Claude에게 '끝났어'라고 알려 주세요."
  printf '   (열쇠 파일은 만들지 않았습니다 - 깃허브 비밀 칸에 넣을 것도 없습니다.)\n\n'
}

main "$@"
