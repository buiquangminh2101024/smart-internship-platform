#!/usr/bin/env bash
# AD-35 (Phase 14, bước 8): deploy một commit của nhánh main lên EC2, dùng image GHCR do
# GitHub Actions build (.github/workflows/deploy.yml).
#
# Workflow gọi script này qua SSH bằng khoá deploy bị giới hạn: trong ~/.ssh/authorized_keys,
# khoá đó có command="bash /home/ubuntu/sip/infra/scripts/deploy.sh", nên chỉ chạy được script
# này; commit truyền qua SSH_ORIGINAL_COMMAND. Chạy tay (từ bất kỳ đâu trên EC2):
#   bash ~/sip/infra/scripts/deploy.sh <commit SHA đủ 40 ký tự>
#
# Các bước: kiểm commit thuộc main → checkout → kéo image → prisma migrate deploy → up -d →
# nạp lại nginx → đợi server và web healthy. Lỗi ở bất kỳ bước nào sau checkout thì quay lại
# commit và image trước rồi báo lỗi (migration đã chạy thì không quay lại được).
#
# Trạng thái lưu ở infra/.env (compose tự đọc): SERVER_IMAGE, WEB_IMAGE.
# Lịch sử deploy: ~/sip-deploy-history.log.
set -euo pipefail

main() {
  local sha="${1:-${SSH_ORIGINAL_COMMAND:-}}"
  sha="$(printf '%s' "$sha" | tr -d '[:space:]')"
  if [[ ! "$sha" =~ ^[0-9a-f]{40}$ ]]; then
    echo "Cần commit SHA đủ 40 ký tự hex, nhận: '$sha'" >&2
    exit 2
  fi

  local repo_root
  repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
  cd "$repo_root"

  compose=(docker compose -f infra/docker-compose.prod.yaml)
  state="infra/.env"
  local registry="${IMAGE_REGISTRY:-ghcr.io/buiquangminh2101024}"
  local health_timeout="${HEALTH_TIMEOUT:-300}"
  local history="$HOME/sip-deploy-history.log"

  exec 9>/tmp/sip-deploy.lock
  if ! flock -n 9; then
    echo "Đang có một lượt deploy khác chạy, dừng." >&2
    exit 3
  fi

  touch "$state"

  echo "==> Lấy nhánh main mới nhất"
  git fetch --quiet origin main
  if ! git cat-file -e "$sha^{commit}" 2>/dev/null || ! git merge-base --is-ancestor "$sha" origin/main; then
    echo "Commit $sha không thuộc nhánh main, từ chối deploy." >&2
    exit 4
  fi
  if [[ -n "$(git status --porcelain --untracked-files=no)" ]]; then
    echo "Repo trên EC2 có file bị sửa tay, dừng để không ghi đè:" >&2
    git status --short --untracked-files=no >&2
    exit 5
  fi

  prev_sha="$(git rev-parse HEAD)"
  prev_server="$(get_var SERVER_IMAGE)"
  prev_web="$(get_var WEB_IMAGE)"
  local new_server="$registry/sip-server:$sha"
  local new_web="$registry/sip-web:$sha"

  echo "==> Checkout $sha (đang chạy: $prev_sha)"
  git checkout --quiet --detach "$sha"

  echo "==> Kéo image"
  docker pull --quiet "$new_server" || rollback "không kéo được $new_server"
  docker pull --quiet "$new_web" || rollback "không kéo được $new_web"

  echo "==> prisma migrate deploy"
  # Neon: migration phải dùng kết nối trực tiếp, không qua pooler. Pooler (PgBouncer, transaction
  # mode) có thể trả lệnh mở khoá về một kết nối khác, làm advisory lock của Prisma kẹt lại và lần
  # migrate sau báo "Timed out trying to acquire a postgres advisory lock" (gặp 2026-12-12).
  # Kết nối trực tiếp = bỏ "-pooler" khỏi host. Giá trị không được in ra log.
  local out rc=0 db_url run_env=()
  db_url="$(grep -E '^DATABASE_URL=' "${ENV_FILE:-.env.production}" 2>/dev/null | tail -n 1 | cut -d= -f2- || true)"
  db_url="${db_url%\"}"
  db_url="${db_url#\"}"
  if [[ "$db_url" == *-pooler.* ]]; then
    run_env=(-e "DATABASE_URL=${db_url/-pooler./.}")
  fi
  out="$(SERVER_IMAGE="$new_server" "${compose[@]}" run --rm --no-deps -T "${run_env[@]}" server \
    npx prisma migrate deploy 2>&1)" || rc=$?
  printf '%s\n' "$out" | redact
  ((rc == 0)) || rollback "prisma migrate deploy lỗi"

  echo "==> Chạy image mới"
  set_var SERVER_IMAGE "$new_server"
  set_var WEB_IMAGE "$new_web"
  "${compose[@]}" up -d --remove-orphans || rollback "docker compose up lỗi"
  reload_nginx || rollback "cấu hình nginx lỗi"

  echo "==> Đợi server và web healthy (tối đa ${health_timeout}s)"
  wait_healthy "$health_timeout" || rollback "server/web không healthy sau ${health_timeout}s"

  echo "$(date -Is) OK $sha" >>"$history"
  cleanup_images "$registry" "$new_server" "$new_web" "$prev_server" "$prev_web"
  echo "==> Deploy xong: $sha"
}

# Log Actions của repo public ai cũng xem được: che địa chỉ database trong output của Prisma.
redact() {
  grep -v -E 'Datasource' |
    sed -E 's#postgres(ql)?://[^[:space:]]+#<db-url>#g; s#[A-Za-z0-9.-]+\.(neon\.tech|amazonaws\.com)(:[0-9]+)?#<db-host>#g' || true
}

get_var() {
  grep -E "^$1=" "$state" | tail -n 1 | cut -d= -f2- || true
}

# Ghi KEY=VALUE vào infra/.env; giá trị rỗng thì xoá dòng (compose dùng mặc định *:local).
set_var() {
  sed -i "/^$1=/d" "$state"
  if [[ -n "$2" ]]; then
    echo "$1=$2" >>"$state"
  fi
}

reload_nginx() {
  "${compose[@]}" exec -T nginx nginx -t && "${compose[@]}" exec -T nginx nginx -s reload
}

wait_healthy() {
  local deadline=$((SECONDS + $1)) s w
  while true; do
    s="$(health_of server)"
    w="$(health_of web)"
    if [[ "$s" == healthy && "$w" == healthy ]]; then
      echo "    server=$s web=$w"
      return 0
    fi
    if ((SECONDS >= deadline)); then
      echo "    server=$s web=$w" >&2
      return 1
    fi
    sleep 5
  done
}

health_of() {
  local id
  id="$("${compose[@]}" ps -q "$1" 2>/dev/null || true)"
  if [[ -z "$id" ]]; then
    echo missing
    return
  fi
  docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$id" 2>/dev/null || echo missing
}

rollback() {
  echo "!!! $1. Quay lại bản trước ($prev_sha)." >&2
  # Không in log container: log Actions của repo public ai cũng xem được. Xem log bằng SSH
  # (docker compose logs) hoặc CloudWatch Logs (/sip/containers).
  "${compose[@]}" ps >&2 || true
  git checkout --quiet --detach "$prev_sha" || true
  set_var SERVER_IMAGE "$prev_server"
  set_var WEB_IMAGE "$prev_web"
  "${compose[@]}" up -d --remove-orphans || true
  reload_nginx || true
  echo "$(date -Is) FAIL $1 → giữ $prev_sha" >>"$HOME/sip-deploy-history.log"
  exit 1
}

# Giữ image của bản đang chạy và bản ngay trước (để quay lại nhanh), xoá các bản cũ hơn.
cleanup_images() {
  local registry="$1"
  shift
  local keep=() img
  for img in "$@"; do
    [[ -n "$img" ]] && keep+=("$img")
  done
  docker image ls --format '{{.Repository}}:{{.Tag}}' |
    grep -E "^$registry/sip-(server|web):" |
    while read -r img; do
      if [[ ! " ${keep[*]} " == *" $img "* ]]; then
        docker image rm "$img" >/dev/null || true
      fi
    done
  docker image prune -f >/dev/null || true
}

main "$@"
