# Phase 14 — Bước 3: Deploy lần đầu bằng IP

Hướng dẫn từng bước đưa hệ thống lên máy EC2 đã dựng ở bước 2 và chạy bằng địa chỉ `http://<EIP>` (chưa có tên miền, chưa HTTPS).

- Kế hoạch tổng: [`PLAN.md`](PLAN.md) (bước 3). Bước trước: [`STEP-2-AWS-INFRASTRUCTURE.md`](STEP-2-AWS-INFRASTRUCTURE.md).
- Các file dùng ở bước này: `infra/docker-compose.prod.yaml`, `infra/nginx/nginx.prod.conf`, `apps/server/Dockerfile`, `apps/web/Dockerfile`, `.env.production.example`, `infra/scripts/demo-run-now.sh` (AD-35).
- Đã làm thật ngày 2026-12-09. Các ghi chú "Lỗi đã gặp" là chuyện đã xảy ra khi làm.

**Kết quả của bước này:** mở `http://<EIP>` dùng được hệ thống: đăng nhập email/mật khẩu, nhắn tin realtime, phân tích CV, chatbot. Đăng nhập Google **chưa** chạy (cần HTTPS và tên miền, bước 4–5).

Trong file này, `<EIP>` là Elastic IP của máy (xem ở EC2 → Elastic IPs).

---

## Sơ đồ

```
Trình duyệt ──http──▶ <EIP>:80
                         │
   EC2 sip-demo ─ docker compose (infra/docker-compose.prod.yaml, project "sip")
     nginx (sip-nginx-1, cổng 80)
       ├─ /api/*, /api/socket.io  ──▶ server (sip-server-1, :4000)  ── Neon, Redis Cloud,
       └─ /*                      ──▶ web    (sip-web-1, :3000)         Cloudinary, Gemini…
     volume: sip_model-cache, sip_tesseract-cache
```

- `server` đọc biến môi trường từ `.env.production` (gốc repo trên EC2) qua `env_file`. Compose ghi đè `PORT`, `EMBEDDING_MODEL_CACHE_DIR`, `TESSERACT_CACHE_DIR` để trỏ vào volume.
- `web` **không** đọc `.env.production`. Hai biến `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID` được **ghi cứng vào code web lúc build** (build arg). Đổi địa chỉ (IP hoặc tên miền) thì phải build lại image web.
- Database dùng chung với máy dev (Q2). Không có migration hay script dữ liệu nào chạy tự động khi khởi động.

---

## 3.0. Điều kiện trước

1. Bước 2 đã đạt: SSH vào được, Docker chạy, có swap.
2. **Code đã được push lên GitHub.** EC2 clone từ GitHub, không lấy từ laptop. Kiểm trên laptop:

   ```bash
   git status -sb          # dòng đầu không được có [ahead N]
   git push origin quang_minh
   ```

   Repo đang public nên EC2 clone không cần đăng nhập. File `.env*` bị `.gitignore` chặn, không có trên GitHub.

## 3.1. Tạo `.env.production` trên laptop

Ở gốc repo trên laptop, copy `.env.production.example` thành **`.env.production`** (đã bị `.gitignore` chặn, kiểm bằng `git check-ignore -v .env.production`).

Điền giá trị lấy từ `.env` dev:

| Nhóm | Biến |
|---|---|
| Hạ tầng | `DATABASE_URL`, `REDIS_URL` |
| Phiên đăng nhập | `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` (dùng chung với dev thì phiên của hai nơi dùng chung được, vì cùng database và Redis) |
| Google | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| Cloudinary | `CLOUDINARY_*` |
| AI | `GEMINI_API_KEY`, `OPENROUTER_API_KEY` (các biến model giữ như file mẫu) |
| Thanh toán | `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `MOMO_PARTNER_CODE`, `MOMO_ACCESS_KEY`, `MOMO_SECRET_KEY`, `SEPAY_MERCHANT_ID`, `SEPAY_SECRET_KEY`, `SEPAY_AUTH_TYPE_SECRET` |

Sửa các dòng phụ thuộc địa chỉ và email cho giai đoạn **chưa có tên miền, chưa có Gmail dự án**:

```env
NODE_ENV=production
CORS_ORIGIN=http://<EIP>

# TẠM THỜI tới khi có Gmail dự án (U4): gửi bằng Resend như dev, OTP cố định.
EMAIL_PROVIDER=resend
RESEND_API_KEY=<lấy từ .env>
RESEND_FROM_EMAIL=<lấy từ .env>
OTP_HARDCODE=true

VNPAY_RETURN_URL=http://<EIP>/employer/subscription/return/vnpay
MOMO_RETURN_URL=http://<EIP>/employer/subscription/return/momo
MOMO_IPN_URL=http://<EIP>/api/payments/momo/ipn
SEPAY_RETURN_URL=http://<EIP>/employer/subscription/return/sepay

DEMO_RUN_NOW_ENABLED=false
```

Giữ như file mẫu: mọi `DEV_SKIP_*=false`.

Lưu ý:

- **`NODE_ENV=production` bắt buộc đủ khoá** Google, Cloudinary, VNPay, MoMo, SePay và khoá của cách gửi email đang chọn; thiếu thì server dừng ngay khi khởi động và in tên khoá thiếu (`Invalid environment configuration`). Nó cũng **cấm** `DEV_SKIP_PAYMENT_GATEWAY`, `DEV_SKIP_EMAIL_SENDING`, `DEV_SKIP_COMPANY_MANUAL_VERIFICATION`, chatbot `fake`.
- `OTP_HARDCODE=true` được phép ở `production` (không bị chặn), chỉ dùng tạm.
- **Gõ đúng IP.** Một chữ số sai là web gọi API sang máy khác (xem "Lỗi đã gặp").
- Không cần đặt `PORT`, `EMBEDDING_MODEL_CACHE_DIR`, `TESSERACT_CACHE_DIR`: compose ghi đè. Giá trị kiểu `D:\...` của dev không dùng được trong container.

## 3.2. Clone repo trên EC2

SSH vào máy (`ssh -i ~/.ssh/sip-key.pem ubuntu@<EIP>`), rồi:

```bash
git clone -b quang_minh https://github.com/buiquangminh2101024/smart-internship-platform.git ~/sip
```

Sau khi `quang_minh` gộp vào `main` (trước bước 8), chuyển sang `main`: `cd ~/sip && git fetch && git switch main`.

## 3.3. Gửi `.env.production` lên EC2

Trên **laptop**, Git Bash, đứng ở gốc repo:

```bash
scp -i ~/.ssh/sip-key.pem .env.production ubuntu@<EIP>:~/sip/.env.production
```

Trên **EC2**:

```bash
chmod 600 ~/sip/.env.production
ls -l ~/sip/.env.production     # phải là -rw------- ubuntu ubuntu
```

File này chỉ nằm trên laptop của chủ dự án và trên EC2, không đi qua GitHub.

## 3.4. Khai báo biến build cho web

Ghi vào `~/.bashrc` để các lần SSH sau không phải gõ lại (`NEXT_PUBLIC_GOOGLE_CLIENT_ID` lấy từ `.env` trên laptop):

```bash
echo 'export NEXT_PUBLIC_API_URL=http://<EIP>/api' >> ~/.bashrc
echo 'export NEXT_PUBLIC_GOOGLE_CLIENT_ID=<giá trị trong .env>' >> ~/.bashrc
source ~/.bashrc
echo $NEXT_PUBLIC_API_URL        # kiểm lại từng chữ số của IP
```

Compose còn nhận hai biến khác, để mặc định là đúng trên EC2: `ENV_FILE` (mặc định `../.env.production`, tính từ thư mục `infra/`) và `HTTP_PORT` (mặc định `80`).

## 3.5. Build image trên EC2

```bash
cd ~/sip
docker compose -f infra/docker-compose.prod.yaml build
```

- Mất khoảng 10–20 phút lần đầu (chậm hơn laptop). Lần sau nhanh hơn nhờ cache.
- Kết quả cuối có `Image sip-server:local Built` và `Image sip-web:local Built`.

## 3.6. Kiểm migration (chỉ đọc)

```bash
docker compose -f infra/docker-compose.prod.yaml run --rm --no-deps server npx prisma migrate status
```

- **Mong đợi:** `Database schema is up to date!` (lần làm 2026-12-09: đạt).
- Báo thiếu migration thì **dừng lại**, chưa chạy gì thêm. Chỉ được dùng `prisma migrate deploy`; **không** chạy `migrate dev` từ EC2, **không bao giờ** dùng `--shadow-database-url` trỏ vào database thật (sự cố 28/09). Vì database dùng chung, migration chạy từ laptop (`npm run db:deploy --workspace=apps/server`) cũng có hiệu lực cho EC2.

## 3.7. Chạy hệ thống

```bash
docker compose -f infra/docker-compose.prod.yaml up -d
sleep 60
docker compose -f infra/docker-compose.prod.yaml ps
docker compose -f infra/docker-compose.prod.yaml logs server --tail 30
```

**Mong đợi:**

- `ps`: `server` và `web` ở **Up (healthy)**, `nginx` ở **Up**.
- Log `server` có `Server listening on port 4000` và `Connected to Redis successfully`, không có `Invalid environment configuration`.

## 3.8. Kiểm trên trình duyệt

Mở `http://<EIP>`:

1. Đăng nhập email/mật khẩu (tài khoản demo, mật khẩu trong `docs/01-project/PROJECT_OVERVIEW.md`).
2. Nhắn tin realtime giữa hai trình duyệt (kiểm WebSocket qua nginx).
3. Phân tích CV. Lần đầu tải model embedding khoảng 470MB vào volume nên chậm vài phút; các lần sau dùng cache.
4. Hỏi chatbot (kiểm SSE qua nginx).

Kết quả 2026-12-09: cả 4 mục đều đạt.

Bình thường ở bước này, không phải lỗi:

- Thanh địa chỉ báo **Not secure**: chưa có HTTPS (bước 4).
- Console có `[GSI_LOGGER]: The given origin is not allowed for the given client ID` và lỗi `403` của `button?theme=...`: nút Google bị từ chối vì Google chưa biết origin `http://<EIP>`. Bước 5 thêm origin `https://<tên miền>` vào Google Console.

## 3.9. Bật/tắt nút "Chạy ngay" (Q8)

```bash
cd ~/sip
bash infra/scripts/demo-run-now.sh status   # xem giá trị hiện tại
bash infra/scripts/demo-run-now.sh on       # bật
bash infra/scripts/demo-run-now.sh off      # tắt
```

Script sửa `DEMO_RUN_NOW_ENABLED` trong `.env.production` rồi **tạo lại** container `server` (`up -d --no-deps --no-build server`; `docker compose restart` không đọc lại `env_file`). Web mất kết nối khoảng 10 giây rồi Socket.IO tự nối lại. Kiểm: đăng nhập Admin, khối "Chạy ngay (môi trường demo)" hiện hoặc ẩn dưới thẻ "Hệ thống tự động" trên dashboard.

Gọi bằng `bash ...` vì file được tạo trên Windows, Git không lưu quyền chạy.

---

## Vận hành hằng ngày

Mọi lệnh chạy trong `~/sip`. Đặt cho ngắn: `alias dc='docker compose -f ~/sip/infra/docker-compose.prod.yaml'` (thêm vào `~/.bashrc` nếu muốn).

| Việc | Lệnh |
|---|---|
| Xem trạng thái | `dc ps` |
| Xem log server (theo dõi liên tục) | `dc logs -f server` (Ctrl+C để thoát) |
| Đổi `.env.production` rồi áp dụng | `dc up -d server` (tạo lại container; không cần build) |
| Tạm đổi `NODE_ENV` (Q3) | sửa `NODE_ENV` trong `.env.production` → `dc up -d server`; **đổi lại `production` trước 20/12 và 22/12** |
| Cập nhật code mới | `git pull` → `dc build` → `dc up -d` (đổi code web thì build lại web) |
| Đổi IP hoặc tên miền của web | sửa `NEXT_PUBLIC_API_URL` trong `~/.bashrc` → `source ~/.bashrc` → `dc build web` → `dc up -d web` |
| Chạy lệnh Prisma (chỉ đọc) | `dc run --rm --no-deps server npx prisma migrate status` |
| Dọn image và cache build cũ khi ổ đầy | `docker system df` để xem, `docker image prune` và `docker builder prune` để dọn |

Chuyển sang Gmail SMTP khi có Gmail dự án (U4): trong `.env.production` đặt `EMAIL_PROVIDER=smtp`, điền `SMTP_USER`, `SMTP_PASS` (App Password), `SMTP_FROM="InternHub <gmail dự án>"`, đặt `OTP_HARDCODE=false` → `dc up -d server`. Thử đăng ký bằng một email thật khác email dự án và kiểm có nhận OTP.

### Tự khởi động lại

- Compose đặt `restart: unless-stopped` + healthcheck. Tiến trình **tự chết** (crash, hết RAM, bị hệ điều hành giết) thì Docker bật lại trong vài giây; Start máy sau khi Stop thì cả 3 container tự chạy.
- Container bị **tắt chủ động** (`docker stop`, `docker kill`, `docker compose stop/down`) thì Docker **không** tự bật lại, kể cả với `always`. Bật lại bằng `dc up -d`.
- Kiểm tự khởi động lại đúng cách (giết tiến trình từ ngoài Docker, không dùng `docker kill`):

  ```bash
  sudo kill -9 $(docker inspect -f '{{.State.Pid}}' sip-server-1)
  sleep 5
  docker inspect -f 'Running={{.State.Running}} Pid={{.State.Pid}} RestartCount={{.RestartCount}}' sip-server-1
  ```

  Đạt khi `RestartCount` tăng và PID đổi.
- Container `unhealthy` mà tiến trình vẫn sống thì Docker **không** restart (giới hạn của Docker, ghi nhận trong plan bước 6).

### Cron chạy hai nơi

Khi EC2 đang chạy mà laptop cũng bật server dev thì cron chạy ở cả hai nơi trên cùng database. Thử ngắn thì không sao. Gần ngày bảo vệ, chỉ để EC2 chạy.

---

## Lỗi đã gặp và cách xử lý

| Hiện tượng | Nguyên nhân | Cách xử lý |
|---|---|---|
| Trang mở được nhưng đăng nhập báo "Không kết nối được máy chủ"; Console có `net::ERR_CONNECTION_TIMED_OUT` tới `/api/...` của **một IP khác** | Gõ nhầm IP trong `NEXT_PUBLIC_API_URL` (2026-12-09: gõ sai một chữ số đầu của IP). Giá trị này đã ghi cứng vào web lúc build | Sửa `~/.bashrc` → `source ~/.bashrc` → kiểm `.env.production` có nhầm giống vậy không (`grep -n "<IP sai>" .env.production`, sửa thì `dc up -d server`) → `dc build web` → `dc up -d web` → trình duyệt Ctrl+Shift+R |
| Server dừng ngay, log có `Invalid environment configuration` kèm tên biến | Thiếu khoá bắt buộc ở `production`, hoặc một `DEV_SKIP_*` đang `true` | Bổ sung hoặc sửa biến trong `.env.production` → `dc up -d server` |
| `docker kill sip-server-1` xong container không tự lên | Docker coi `kill` là tắt chủ động | Bình thường. `dc up -d` để bật lại; kiểm tự khởi động lại bằng cách ở mục "Tự khởi động lại" |
| Nút Google báo `origin is not allowed` | Chưa có origin trong Google Console | Bình thường ở bước 3; xử lý ở bước 5 |
| Mở `http://<EIP>` không phản hồi sau khi Start máy | Container đang khởi động | Đợi 1–2 phút; kiểm `dc ps`. Nếu container nằm im (đã bị tắt chủ động trước khi Stop máy) thì `dc up -d` |

Gửi log để nhờ xem: `dc logs server --tail 50` (và `dc logs web --tail 50`, `dc logs nginx --tail 50` nếu cần).

## Kiểm bước 3 đạt

- `prisma migrate status`: schema up to date.
- `dc ps`: `server`, `web` healthy; `nginx` up.
- `http://<EIP>`: đăng nhập, nhắn tin realtime, phân tích CV, chatbot chạy.
- `demo-run-now.sh status|on|off` đổi được trạng thái khối "Chạy ngay".

Tiếp theo: bước 4 (tên miền + HTTPS) khi bản ghi A của `minhbqinternhub.xyz` đã trỏ về Elastic IP; trong lúc chờ có thể làm bước 6 (giám sát).
