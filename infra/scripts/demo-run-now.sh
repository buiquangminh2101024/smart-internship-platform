#!/usr/bin/env bash
# AD-34/AD-35 (Phase 14, Q8): bật/tắt nút "Chạy ngay" trên bản deploy.
# Sửa DEMO_RUN_NOW_ENABLED trong file env rồi tạo lại container server (khoảng 10 giây
# mất kết nối, Socket.IO tự nối lại). Không build lại image.
#
# Dùng (từ gốc repo trên EC2):
#   bash infra/scripts/demo-run-now.sh on
#   bash infra/scripts/demo-run-now.sh off
#   bash infra/scripts/demo-run-now.sh status
# Đổi file env: ENV_FILE=/đường/dẫn/.env bash infra/scripts/demo-run-now.sh on
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
env_file="${ENV_FILE:-$repo_root/.env.production}"
compose_file="$repo_root/infra/docker-compose.prod.yaml"

if [[ ! -f "$env_file" ]]; then
  echo "Không thấy file env: $env_file" >&2
  exit 1
fi

current() {
  grep -E '^DEMO_RUN_NOW_ENABLED=' "$env_file" | tail -n 1 | cut -d= -f2- || true
}

case "${1:-}" in
  on) value=true ;;
  off) value=false ;;
  status)
    echo "DEMO_RUN_NOW_ENABLED=$(current) (trong $env_file)"
    exit 0
    ;;
  *)
    echo "Cách dùng: $0 on|off|status" >&2
    exit 2
    ;;
esac

if grep -qE '^DEMO_RUN_NOW_ENABLED=' "$env_file"; then
  sed -i -E "s/^DEMO_RUN_NOW_ENABLED=.*/DEMO_RUN_NOW_ENABLED=$value/" "$env_file"
else
  printf '\nDEMO_RUN_NOW_ENABLED=%s\n' "$value" >> "$env_file"
fi
echo "Đã đặt DEMO_RUN_NOW_ENABLED=$value"

# `restart` không đọc lại env_file; phải tạo lại container.
ENV_FILE="$env_file" docker compose -f "$compose_file" up -d --no-deps --no-build server
echo "Đã tạo lại container server. Kiểm: docker compose -f $compose_file ps server"
