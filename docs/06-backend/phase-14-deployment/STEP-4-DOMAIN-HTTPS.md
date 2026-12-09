# Phase 14 — Bước 4: Tên miền và HTTPS

Hướng dẫn từng bước trỏ tên miền `minhbqinternhub.xyz` về máy EC2, xin chứng chỉ Let's Encrypt và chuyển hệ thống sang HTTPS.

- Kế hoạch tổng: [`PLAN.md`](PLAN.md) (bước 4, Q1). Bước trước: [`STEP-3-FIRST-DEPLOY.md`](STEP-3-FIRST-DEPLOY.md).
- Các file dùng ở bước này: `infra/nginx/nginx.prod.conf` (chỉ HTTP), `infra/nginx/nginx.prod.https.conf` (HTTPS), `infra/nginx/sip-locations.conf` (route dùng chung), `infra/docker-compose.prod.yaml` (AD-35).
- Đã làm thật ngày 2026-12-09.

**Kết quả của bước này:** `https://minhbqinternhub.xyz` có ổ khoá; `http://…`, `www` và truy cập bằng IP đều chuyển về `https://minhbqinternhub.xyz`; chứng chỉ tự gia hạn. Đăng nhập Google và URL thanh toán chỉnh ở bước 5.

Trong file này, `<EIP>` là Elastic IP của máy (EC2 → Elastic IPs).

---

## Cách hoạt động

```
Trình duyệt ──https──▶ minhbqinternhub.xyz (bản ghi A → <EIP>)
                              │
   nginx (NGINX_CONF=nginx.prod.https.conf)
     :80  ─ /.well-known/acme-challenge/ → /var/www/certbot   (Let's Encrypt xác minh khi gia hạn)
          └ mọi đường khác → 301 https://minhbqinternhub.xyz
     :443 ─ www.minhbqinternhub.xyz → 301 https://minhbqinternhub.xyz
          └ minhbqinternhub.xyz → sip-locations.conf (web, /api, Socket.IO wss, SSE)
   certbot (trên host, không phải container) ─ ghi chứng chỉ vào /etc/letsencrypt
     certbot.timer tự gia hạn → hook reload nginx
```

- **Hai file cấu hình nginx**, chọn bằng biến `NGINX_CONF` của compose:
  - `nginx.prod.conf` (mặc định): chỉ HTTP. Dùng trên laptop (bản dự phòng), khi chạy bằng IP (bước 3) và **khi xin chứng chỉ lần đầu**: bản HTTPS cần file chứng chỉ có sẵn, thiếu file thì nginx không khởi động.
  - `nginx.prod.https.conf`: dùng trên EC2 sau khi đã có chứng chỉ. Tên miền ghi cứng trong file (`server_name`, đường dẫn chứng chỉ, đích chuyển hướng); đổi tên miền thì sửa file này.
  - Các route nằm chung ở `sip-locations.conf` để hai bản không lệch nhau.
- Compose gắn vào nginx (chỉ đọc): `/var/www/certbot` (file xác minh ACME) và `/etc/letsencrypt` (chứng chỉ), cổng `80` và `443`.
- HTTPS bật TLS 1.2/1.3, HTTP/2, HSTS `max-age=31536000` (trình duyệt nhớ chỉ dùng https cho tên miền này 1 năm).
- `NEXT_PUBLIC_API_URL` ghi cứng vào web lúc build, nên đổi sang tên miền thì **phải build lại image web**.

---

## 4.1. Bản ghi DNS

Tên miền `minhbqinternhub.xyz` do công ty thực tập mua hộ (đăng ký 09/12/2026, hết hạn 09/12/2027), DNS ở iNET (`ns1.inet.vn`, `ns2.inet.vn`). Trong trang quản lý tên miền → **Bản ghi**, thêm:

| Loại | Tên (Host) | Giá trị | TTL |
|---|---|---|---|
| A | `@` | `<EIP>` | 300 |
| A | `www` | `<EIP>` | 300 |

**Kiểm** (laptop):

```bash
nslookup minhbqinternhub.xyz 8.8.8.8
nslookup www.minhbqinternhub.xyz 8.8.8.8
```

Cả hai trả về `<EIP>`. Tên miền mới mua có thể mất 5–60 phút. Trước khi có bản ghi, tra cứu báo `Non-existent domain`: bình thường.

## 4.2. Đưa code lên EC2

Laptop: commit và push nhánh đang deploy. EC2:

```bash
cd ~/sip
git pull
```

## 4.3. Mở đường xác minh Let's Encrypt (vẫn chạy HTTP)

```bash
cd ~/sip
sudo mkdir -p /var/www/certbot/.well-known/acme-challenge
docker compose -f infra/docker-compose.prod.yaml up -d nginx

# Kiểm từ ngoài vào đọc được file xác minh (cần 4.1 đã có hiệu lực)
echo ok | sudo tee /var/www/certbot/.well-known/acme-challenge/test
curl http://minhbqinternhub.xyz/.well-known/acme-challenge/test     # in "ok"
sudo rm /var/www/certbot/.well-known/acme-challenge/test
```

## 4.4. Xin chứng chỉ

```bash
sudo apt install -y certbot

# Chạy thử: không tính vào giới hạn số lần xin của Let's Encrypt
sudo certbot certonly --webroot -w /var/www/certbot \
  -d minhbqinternhub.xyz -d www.minhbqinternhub.xyz \
  --email <email> --agree-tos --no-eff-email --dry-run
```

Báo `The dry run was successful.` thì chạy lại đúng lệnh đó **bỏ `--dry-run`**. Mong đợi: `Successfully received certificate` và file ở `/etc/letsencrypt/live/minhbqinternhub.xyz/fullchain.pem`.

- `--email`: Let's Encrypt chỉ dùng để báo chứng chỉ sắp hết hạn.
- Luôn chạy `--dry-run` trước: xin thật mà thất bại nhiều lần thì Let's Encrypt chặn tạm thời (giới hạn số lần xác minh thất bại mỗi giờ).

## 4.5. Chuyển sang HTTPS

```bash
cd ~/sip

# Chọn cấu hình HTTPS và đổi địa chỉ API của web sang tên miền (lưu trong ~/.bashrc)
echo 'export NGINX_CONF=nginx.prod.https.conf' >> ~/.bashrc
sed -i 's#^export NEXT_PUBLIC_API_URL=.*#export NEXT_PUBLIC_API_URL=https://minhbqinternhub.xyz/api#' ~/.bashrc
source ~/.bashrc
echo $NGINX_CONF $NEXT_PUBLIC_API_URL

# Kiểm cú pháp bản HTTPS trước khi chạy thật: phải có "syntax is ok" và "test is successful"
docker compose -f infra/docker-compose.prod.yaml run --rm --no-deps nginx nginx -t

# Đổi CORS_ORIGIN và các URL return/IPN từ IP sang tên miền
sed -i 's#http://<EIP>#https://minhbqinternhub.xyz#g' .env.production     # thay <EIP> bằng IP thật, dấu chấm viết \.
grep -n "minhbqinternhub" .env.production

# Build lại web rồi chạy lại cả hệ thống (server nhận env mới, nginx nhận cấu hình mới)
docker compose -f infra/docker-compose.prod.yaml build web
docker compose -f infra/docker-compose.prod.yaml up -d
```

`nginx -t` báo lỗi thì dừng lại; hệ thống đang chạy không bị ảnh hưởng.

Sau bước này `.env.production` có:

```env
CORS_ORIGIN=https://minhbqinternhub.xyz
VNPAY_RETURN_URL=https://minhbqinternhub.xyz/employer/subscription/return/vnpay
MOMO_RETURN_URL=https://minhbqinternhub.xyz/employer/subscription/return/momo
MOMO_IPN_URL=https://minhbqinternhub.xyz/api/payments/momo/ipn
SEPAY_RETURN_URL=https://minhbqinternhub.xyz/employer/subscription/return/sepay
```

## 4.6. Tự gia hạn chứng chỉ

Chứng chỉ có hạn 90 ngày (cấp 09/12/2026, hết hạn 09/03/2027). Gói `certbot` tự cài `certbot.timer`, chạy hai lần mỗi ngày và gia hạn khi còn dưới 30 ngày. Thêm hook để nginx nạp chứng chỉ mới sau khi gia hạn (nginx giữ chứng chỉ trong bộ nhớ, không tự đọc lại file):

```bash
sudo tee /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh > /dev/null <<'EOF'
#!/bin/sh
docker exec sip-nginx-1 nginx -s reload
EOF
sudo chmod +x /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh

systemctl list-timers | grep certbot      # có certbot.timer
sudo certbot renew --dry-run              # Congratulations, all simulated renewals succeeded
```

Với lịch bảo vệ 23/12 thì gia hạn không xảy ra trước khi dọn máy; bước này để hệ thống đúng nếu máy chạy lâu hơn dự kiến, và để `renew --dry-run` kiểm cổng 80 của bản HTTPS vẫn phục vụ được xác minh.

---

## Kiểm bước 4 đạt

```bash
curl -sI http://minhbqinternhub.xyz | head -3        # 301 → https://minhbqinternhub.xyz/
curl -sI http://<EIP> | head -3                      # 301 → https://minhbqinternhub.xyz/
curl -sI https://www.minhbqinternhub.xyz | head -3   # 301 → https://minhbqinternhub.xyz/
curl -s https://minhbqinternhub.xyz/api/health       # {"success":true,"data":{"status":"ok","db":"connected"}}
```

Trên trình duyệt `https://minhbqinternhub.xyz`: có ổ khoá; đăng nhập, nhắn tin realtime (qua `wss://`), phân tích CV, chatbot chạy.

Kết quả kiểm ngày 2026-12-09 (từ máy ngoài, chỉ request đọc):

| Mục | Kết quả |
|---|---|
| DNS `@`, `www` | trỏ đúng Elastic IP |
| `http://` tên miền, `http://www`, `https://www`, `http://<EIP>` | `301` → `https://minhbqinternhub.xyz/` (giữ nguyên đường dẫn và query) |
| Trang chủ, `/login` | `200` |
| `/api/health` | `{"status":"ok","db":"connected"}` |
| Chứng chỉ | Let's Encrypt, `CN=minhbqinternhub.xyz`, SAN gồm `minhbqinternhub.xyz` và `www.minhbqinternhub.xyz`, hạn tới 09/03/2027 |
| HSTS | `Strict-Transport-Security: max-age=31536000` |
| HTTP/2 | ALPN chọn `h2` |
| WebSocket (`/api/socket.io`) | `101 Switching Protocols` |
| Địa chỉ API trong bundle web | `https://minhbqinternhub.xyz/api` |
| CORS preflight từ origin tên miền | `204`, `Access-Control-Allow-Origin: https://minhbqinternhub.xyz` |
| `certbot renew --dry-run` | thành công (chủ dự án chạy) |

Nút "Continue with Google" vẫn báo `origin is not allowed` cho tới bước 5.

---

## Vận hành

| Việc | Lệnh / cách làm |
|---|---|
| Xem chứng chỉ và ngày hết hạn | `sudo certbot certificates` |
| Gia hạn ngay (hiếm khi cần) | `sudo certbot renew --force-renewal` (hook tự reload nginx) |
| Sửa cấu hình nginx rồi áp dụng | `git pull` → `docker compose -f infra/docker-compose.prod.yaml run --rm --no-deps nginx nginx -t` → `docker exec sip-nginx-1 nginx -s reload` |
| Tạm quay về chỉ HTTP (ví dụ chứng chỉ hỏng) | `export NGINX_CONF=nginx.prod.conf` (và xoá dòng trong `~/.bashrc`) → `docker compose -f infra/docker-compose.prod.yaml up -d nginx`. Lưu ý HSTS: trình duyệt đã vào bản https sẽ từ chối http của tên miền trong 1 năm, nên chỉ truy cập được bằng IP |
| Chạy trên laptop (bản dự phòng) | để `NGINX_CONF` mặc định (HTTP); cổng 443 trên laptop bị chiếm thì đặt `HTTPS_PORT=8443` |
| Đổi tên miền | thêm bản ghi A mới → xin chứng chỉ cho tên mới (4.3–4.4, khi đang ở bản HTTPS thì đường xác minh vẫn chạy) → sửa tên miền trong `nginx.prod.https.conf` → đổi `NEXT_PUBLIC_API_URL`, `.env.production` → build lại web → `up -d` |

## Lỗi có thể gặp

| Hiện tượng | Nguyên nhân | Cách xử lý |
|---|---|---|
| `nslookup` báo `Non-existent domain` | Chưa có bản ghi, hoặc DNS chưa cập nhật | Kiểm bản ghi ở trang quản lý tên miền; đợi 5–60 phút |
| `curl …/.well-known/acme-challenge/test` không in `ok` | DNS chưa trỏ đúng; nginx chưa được tạo lại với volume mới; thư mục chưa tạo | Kiểm `nslookup`; `docker compose … up -d nginx`; `sudo mkdir -p /var/www/certbot/.well-known/acme-challenge` |
| certbot báo `Timeout during connect` hoặc `unauthorized` | Cổng 80 bị chặn hoặc đường xác minh không tới nginx | Security Group mở 80 cho `0.0.0.0/0`; làm lại kiểm ở 4.3 |
| nginx không khởi động sau khi đặt `NGINX_CONF=nginx.prod.https.conf`, log có `cannot load certificate` | Chưa có chứng chỉ hoặc sai tên miền trong đường dẫn | Quay về `nginx.prod.conf`, xin chứng chỉ (4.4), kiểm `sudo ls /etc/letsencrypt/live/` |
| Trang mở được nhưng đăng nhập báo "Không kết nối được máy chủ" | Image web còn địa chỉ API cũ (IP) | `echo $NEXT_PUBLIC_API_URL` → `build web` → `up -d web` → Ctrl+Shift+R |
| Gọi API bị lỗi CORS | `CORS_ORIGIN` còn là IP | Sửa `.env.production` → `up -d server` |

Tiếp theo: bước 5 (Google Console, SePay) theo `PLAN.md`.
