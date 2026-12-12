# Phase 14 — Triển khai lên AWS cho buổi bảo vệ

**Trạng thái: ĐÃ LẬP KẾ HOẠCH (2026-12-07). Đã chốt toàn bộ Q1–Q8 ngày 2026-12-07** (tên miền `minhbqinternhub.xyz` — đổi ngày 2026-12-09, xem Q1; dùng chung database dev, `NODE_ENV=production` có thể tạm đổi, Gmail SMTP, EC2 t3.medium, deploy từ `main`, nút "Chạy ngay" bật/tắt bằng script). Đã sửa dữ liệu một chỗ (xem H15). **Tiến độ:** bước 0, 1 xong (2026-12-07): build được cả hai image trên laptop; chủ dự án đã kiểm đăng nhập, nhắn tin realtime, phân tích CV, chatbot, và tự khởi động lại (giết tiến trình từ ngoài Docker ⇒ `RestartCount` tăng, PID mới). Bước 1b xong phần code và unit test; còn kiểm gửi thật qua Gmail, chờ U4. Bước 2 xong (2026-12-09): VPC `sip-vpc`, SG `sip-web-sg`, key `sip-key`, role `sip-ec2-role`, EC2 `sip-demo` t3.medium (credit Standard, termination protection), Elastic IP (`<EIP>`), Docker + swap 2GB (mirror EC2 của Ubuntu trả 503 lúc cài, chạy lại là được). Bước 3 xong (2026-12-09): clone nhánh `quang_minh`, `prisma migrate status` sạch, đăng nhập, nhắn tin realtime, phân tích CV, chatbot chạy trên `http://<EIP>`. **Tạm thời** dùng `EMAIL_PROVIDER=resend` + `OTP_HARDCODE=true` tới khi có Gmail dự án (U4). Bước 4 xong (2026-12-09): `https://minhbqinternhub.xyz` (chứng chỉ Let's Encrypt cho `@` và `www`, hạn 09/03/2027, tự gia hạn có hook reload nginx, `renew --dry-run` đạt); http, www và truy cập bằng IP đều chuyển về https; HSTS, HTTP/2, WebSocket, CORS kiểm đạt. Lỗi phát hiện khi thử VNPay trên EC2 (2026-12-09): container chạy UTC nên `vnp_CreateDate/ExpireDate` sớm 7 tiếng, VNPay báo mã 15; đã sửa `formatVnpDate` luôn theo GMT+7, test `tests/unit/payments/vnpay-date.test.ts` ép TZ=UTC. Bước 5 xong (2026-12-09): origin Google, return/IPN VNPay và MoMo theo tên miền; IPN SePay tạm giữ trỏ về máy local để thử cho tiện. Bước 6 xong (2026-12-09): CloudWatch Agent (3 số đo, log `/sip/containers` giữ 7 ngày), SNS `sip-alerts`, 4 alarm, dashboard `sip-demo`; đã thử email alarm và alarm reboot; rà chi phí: cả bước nằm trong mức miễn phí của CloudWatch. Bước 7 xong (2026-12-12): CI chạy unit test (PR #34 xanh, 1 phút 34 giây); ruleset `protect-main` bắt buộc PR + status check `check`; thử PR #35 cố tình làm hỏng test thì CI đỏ, nút Merge bị khoá, đã đóng PR và xoá nhánh. Bước 8 xong (2026-12-12): CD chạy tay (8.6) và tự chạy sau merge (8.7, PR #37); quay lại bản trước bằng Run workflow với SHA cũ (8.8: sang `9dd5049` rồi về `0a16dc2`, không build lại, khoảng 1 phút). Hai lỗi gặp khi làm, đã sửa và ghi trong STEP-8: trust policy phải dùng `sub` có ID cố định (`tên@ID`); `prisma migrate` qua pooler Neon làm kẹt advisory lock, `deploy.sh` đổi sang kết nối trực tiếp. Lần migrate lỗi đó `deploy.sh` đã tự quay lại bản đang chạy, web không gián đoạn.

Liên quan: `docs/01-project/PROJECT_PHASES.md` Phase 14, `docs/06-backend/demo-scenarios/DEMO_SCRIPT.md` (kịch bản demo đã xong), `infra/docker-compose.yaml`, `infra/nginx/nginx.conf`, `.github/workflows/ci.yml`. Quyết định kiến trúc dự kiến: **AD-35** (viết vào `ARCHITECTURE_DECISIONS.md` sau khi duyệt plan, trước khi làm bước 1).

Phase 14 làm song song với Phase 13. Roadmap cho phép đổi thứ tự (`PROJECT_PHASES.md` dòng 5), và chính Phase 14 dặn "nên thử sớm".

## Mục tiêu

1. Hội đồng mở được hệ thống qua **một tên miền có HTTPS**, đủ mọi tính năng, kể cả đăng nhập Google.
2. Server tự đứng dậy khi tiến trình chết hoặc máy ảo treo.
3. Push lên `main` thì chạy test rồi tự deploy (làm nếu còn thời gian).
4. Có **tài liệu triển khai**: từ một bản clone mới, làm theo là dựng lại được. Đây là Definition of Done gốc của Phase 14.
5. Tổng chi phí nằm trong credit AWS còn lại, cộng khoảng 100.000đ tiền tên miền.

**Không làm:** ALB, Auto Scaling Group, ECS/EKS, RDS, ElastiCache, S3, CodePipeline. Lý do ở AD-35 bên dưới. ALB và Auto Scaling đưa vào mục "Hướng mở rộng" của báo cáo.

## Hiện trạng (đọc repo ngày 2026-12-07)

| # | Phát hiện | Hệ quả |
|---|---|---|
| H1 | Chưa có Dockerfile nào. `infra/docker-compose.yaml` chỉ chạy Nginx cổng 8080, trỏ về `host.docker.internal:4000/3000` (server và web chạy trên host). | Phải viết Dockerfile cho `apps/server`, `apps/web` và một compose riêng cho production. **Giữ nguyên** compose và `nginx.conf` dev hiện tại. |
| H2 | `nginx.conf` đã có sẵn các route đặc biệt: CV extract (300s), requirements extract (180s), chatbot SSE (tắt buffering), `/api/` có header WebSocket; `client_max_body_size 16m`; ghi đè `X-Forwarded-For`. | Bản production chép lại y nguyên các khối này, chỉ đổi upstream sang tên service (`server:4000`, `web:3000`) và thêm HTTPS. |
| H3 | Socket.IO dùng path `/api/socket.io`, chỉ transport `websocket`. | Đi qua khối `location /api/` sẵn có, không cần route riêng. |
| H4 | Server đọc env bằng `dotenv` từ `../../.env` theo cwd. `dotenv` không ghi đè biến đã có. | Trong container, truyền env qua `env_file` của compose là đủ; file `.env` thiếu thì dotenv bỏ qua. Không cần sửa `env.ts`. |
| H5 | Web: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID` được **inline lúc build**. `scripts/sync-env.mjs` copy `.env` gốc vào `apps/web/.env.local` trước `build`/`start`. | Image web gắn chặt với tên miền: phải build với `NEXT_PUBLIC_API_URL=https://<tên miền>/api`. Dockerfile web nhận hai giá trị này qua build arg và ghi ra `.env.local` trước `next build`. |
| H6 | `env.ts` khi `NODE_ENV=production` bắt buộc có khoá Google, Cloudinary, VNPay, MoMo, SePay, Resend; **cấm** `DEV_SKIP_PAYMENT_GATEWAY`, `DEV_SKIP_EMAIL_SENDING`, `DEV_SKIP_COMPANY_MANUAL_VERIFICATION`, chatbot `fake`. | Chạy production thì thanh toán phải đi cổng sandbox thật. VNPay sandbox vẫn lỗi `code=71`, MoMo sandbox đang lỗi (PROJECT_STATUS 28/11), **SePay chạy được**. Xem Q3. |
| H7 | `RESEND_FROM_EMAIL` đang là địa chỉ `@resend.dev`. | Resend chỉ cho gửi từ `resend.dev` tới **email của chủ tài khoản Resend**. Trên bản deploy, OTP gửi tới email khác sẽ không tới. Đã chốt Q4: chuyển sang **Gmail SMTP** (bước 1b), không cần bản ghi DNS cho email. |
| H8 | Model embedding (`@huggingface/transformers`, 100–500MB) và dữ liệu Tesseract tải về lần đầu, cache ở `EMBEDDING_MODEL_CACHE_DIR`, `TESSERACT_CACHE_DIR`. Embedding và băm mật khẩu chạy trong worker thread (`embedding-worker.js`, `worker-password-hasher`, lấy file theo `__dirname`). | Cần **volume** cho hai thư mục cache để không tải lại sau mỗi lần deploy. RAM: Node + model + Next.js cần khoảng 2–3GB. Worker đã chạy được với `dist/` (tsc biên dịch kèm), chỉ cần kiểm lại trong container. |
| H9 | `app.set("trust proxy", ["loopback", "uniquelocal"])`. | Mạng bridge của Docker (172.16.0.0/12) thuộc `uniquelocal`, nên IP thật của khách vẫn đúng sau Nginx. Không cần sửa. |
| H10 | Có health route (`healthRouter` gắn dưới `/api`). | Dùng cho healthcheck của container và cho bước kiểm sau deploy. |
| H11 | `.github/workflows/ci.yml` đã có: push/PR vào `main` thì `npm install` → `prisma generate` → build `shared-types` → `npm run build`. Chưa chạy test. | Bước CI chỉ cần **thêm** bước `npm test --workspace=apps/server`, không viết lại. Cần kiểm unit test có cần DB/Redis thật không (một số file có nhắc tới prisma, có thể chỉ là mock). |
| H12 | Neon ở `ap-southeast-1`, Redis Cloud ở Singapore. | Đặt EC2 ở **ap-southeast-1 (Singapore)**. |
| H13 | Repo GitHub `buiquangminh2101024/smart-internship-platform`, có nhánh của bạn cùng nhóm (`van_phat`). | Tự deploy chỉ chạy từ `main`, nhóm đã đồng ý (Q7). |
| H14 | Email trong dữ liệu giả dùng đuôi `@large-demo.local`, `@match-demo.local`, `@inflow-demo.local`, `@demo-scenario.local`, `@example.com` (script trong `apps/server/scripts/`). Mọi email thông báo đi qua outbox (`notifications/outbox/outbox.job.ts`), **không lọc địa chỉ giả**. Gửi email hiện chỉ có `ResendEmailSender` và `ConsoleEmailSender` sau port `shared/ports/EmailSender.ts`. | Với cách gửi chạy thật (Gmail SMTP), các lượt cron sẽ gửi tới khoảng 1.500 địa chỉ giả, vượt hạn mức khoảng 500 người nhận/ngày của Gmail, làm OTP thật không gửi được, và có thể khiến Google tạm khoá tài khoản. Bước 1b phải bỏ qua các đuôi dành riêng cho thử nghiệm. |
| H15 | Trong database dev chỉ có **một** email thật của tổ chức ngoài: tài khoản Employer `mb247@mbbank.com.vn` (MB Bank, tạo 16/09). | **Đã đổi thành `mb247@mbbank.local`** ngày 2026-12-07 theo yêu cầu chủ dự án (chỉ sửa cột `users.email`, không đụng bảng khác). Đăng nhập tài khoản này từ nay bằng email mới, mật khẩu giữ nguyên. Hai email cũ gửi tới địa chỉ này trong `outbox_events` đều đã `FAILED` sau 5 lần thử, sẽ không được gửi lại. |

## Kiến trúc triển khai

```
Người dùng ──HTTPS──▶ <tên miền> (bản ghi A → Elastic IP)
                          │
              ┌───────────┴──────────── VPC (ap-southeast-1) ─────────────┐
              │  Subnet công khai · Security Group: 80, 443, 22 (IP bạn)  │
              │  EC2 t3.medium · Ubuntu 24.04 · 30GB gp3 · swap 2GB       │
              │   docker compose (infra/docker-compose.prod.yaml)          │
              │    nginx :80/:443 ──▶ web :3000 (Next.js)                  │
              │                   └─▶ server :4000 (Express + Socket.IO    │
              │                          + cron + worker embedding)        │
              │   volume: cache model, cache tesseract                     │
              │   certbot (host) → /etc/letsencrypt (mount vào nginx)      │
              │   CloudWatch Agent: RAM, ổ đĩa, log container              │
              └────────────────────────────────────────────────────────────┘
                          │
     Dịch vụ ngoài: Neon (database dev, dùng chung) · Redis Cloud · Cloudinary
                    · Gmail SMTP · Gemini/OpenRouter · cổng thanh toán
```

## Phần 1 — Việc chủ dự án làm (không phải code)

| # | Việc | Ghi chú |
|---|---|---|
| U1 | Kiểm tra **Billing → Credits**: số dư và ngày hết hạn. | **Đã kiểm (2026-12-08): còn $100, hết hạn 20/01/2027.** Chủ dự án muốn tiêu càng ít càng tốt: mục tiêu ≤ $35 cho cả đợt, tắt máy những ngày không dùng. |
| U2 | Bật **MFA** cho root (**đã làm 2026-12-08**). Chủ dự án chọn **không tạo IAM user** (tài khoản một người): làm mọi việc bằng root có MFA, **không bao giờ tạo Access key cho root**. Tạo **AWS Budgets** dạng chi phí theo tháng, **$30/tháng**, **bỏ chọn Credits** (nếu tính credit thì chi phí luôn về $0, không bao giờ báo), báo email ở 50/80/100% thực tế và 100% dự báo. | Làm trước mọi thứ khác. Không gắn Budget action tự tắt EC2: có thể tắt máy giữa buổi bảo vệ. |
| U3 | Tên miền. | **Xong 2026-12-09:** công ty mua hộ `minhbqinternhub.xyz` (xem Q1). Chủ dự án tự thêm bản ghi A `@` và `www` → Elastic IP. |
| U4 | Tạo một **Gmail riêng cho dự án** (không dùng Gmail cá nhân), bật xác minh 2 bước, tạo **App Password**. | App Password chỉ đặt trong `.env.production` trên EC2. |
| U5 | Sau khi có tên miền: thêm `https://<tên miền>` vào Google Console (*Authorized JavaScript origins*, redirect URI nếu có); sửa URL return/IPN trên trang quản trị SePay (và VNPay/MoMo nếu dùng). | Mình sẽ đưa danh sách URL chính xác ở bước 5. |

## Phần 2 — Các bước triển khai

Mỗi bước tự kiểm được. Không sang bước sau khi bước trước chưa đạt.

### Bước 0 — Ghi quyết định (0,5 giờ)
- Viết **AD-35** vào `docs/02-architecture/ARCHITECTURE_DECISIONS.md` (nội dung ở cuối file này).
- Ghi vào `PROJECT_PHASES.md` rằng Phase 14 làm song song với Phase 13.

### Bước 1 — Đóng gói bằng Docker, chạy được trên laptop (1 ngày)
File mới:
- `.dockerignore` (gốc repo): bỏ `node_modules`, `.next`, `dist`, `.env*`, `.git`, `.claude-workspace`, `docs`.
- `apps/server/Dockerfile`: multi-stage, `node:24-bookworm-slim` (khi làm đổi từ 20 sang 24: Node 20 đã hết hỗ trợ từ 04/2026, máy dev chạy Node 24) (Debian, không dùng Alpine để tránh lỗi binary của Prisma và onnxruntime). Stage build: `npm ci` theo workspace → build `shared-types` → `prisma generate` → `tsc`. Stage chạy: chỉ copy `dist`, `node_modules` (giữ cả devDependencies để có `prisma` CLI chạy `migrate status/deploy` trong container), `prisma/`, `content/` (FAQ chatbot), chạy bằng user không phải root, `WORKDIR apps/server`, `CMD node dist/main.js`.
- `apps/web/Dockerfile`: multi-stage; build arg `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID` ghi ra `apps/web/.env.local` rồi `next build`; stage chạy `next start -p 3000`. **Không** bật `output: "standalone"` để khỏi sửa `next.config.ts` (đổi lại image to hơn, chấp nhận được).
- `infra/docker-compose.prod.yaml`: 3 service `server`, `web`, `nginx`; `restart: unless-stopped`; healthcheck `server` gọi health route; `env_file: ../.env.production`; volume `model-cache`, `tesseract-cache`; giới hạn log `json-file` (max-size 10m).
- `infra/nginx/nginx.prod.conf`: chép các khối của `nginx.conf` (H2), đổi upstream sang `server:4000`/`web:3000`; bước này chỉ cổng 80, HTTPS thêm ở bước 4.
- `infra/scripts/demo-run-now.sh on|off|status` (Q8): sửa `DEMO_RUN_NOW_ENABLED` rồi tạo lại container `server` (`up -d --no-deps`, vì `restart` không đọc lại `env_file`).
- `.env.production.example`: danh sách biến cho production (không chứa giá trị thật). `.env.production` đã bị `.gitignore` chặn theo mẫu `.env*`; kiểm lại trước khi tạo.

**Kiểm:** trên laptop, `docker compose -f infra/docker-compose.prod.yaml up --build`, mở `http://localhost`, đi các bước chính của `DEMO_SCRIPT.md`: đăng nhập, nhắn tin realtime giữa hai trình duyệt, phân tích CV (worker embedding + Tesseract), chatbot SSE. Giết tiến trình node của `server` **từ ngoài Docker** thì nó tự lên lại: `docker run --rm --privileged --pid=host alpine kill -9 $(docker inspect -f '{{.State.Pid}}' sip-server-1)`, rồi xem `RestartCount` tăng. **Không** dùng `docker kill`/`docker stop`: Docker coi đó là tắt chủ động và bỏ qua restart policy (kể cả `always`). Bản này cũng là **phương án dự phòng** chạy local hôm bảo vệ.

### Bước 1b — Gửi email qua Gmail SMTP (0,5 ngày)
Thay đổi kiến trúc nhỏ (thêm adapter + dependency), ghi kèm vào AD-35.
- Dependency mới **`nodemailer`** (+ `@types/nodemailer`) cho `apps/server`. Lý do: Node không có sẵn client SMTP; đây là thư viện SMTP phổ biến nhất, không kéo theo dịch vụ ngoài nào khác.
- `apps/server/src/infrastructure/smtp-email-sender.ts`: `SmtpEmailSender implements EmailSender`. Giống `ResendEmailSender`: kiểm config lười trong `send()`, lỗi thì ném `AppError(502, …)` để outbox thử lại như cũ.
- **Bỏ qua địa chỉ không gửi được (H14):** trước khi gửi, nếu đuôi email là `.local`, `.test`, `.invalid`, `.example` hoặc tên miền `example.com`/`example.org`/`example.net` (các tên dành riêng theo RFC 2606/6761) thì **không gửi, chỉ ghi log** và trả về thành công, để outbox đánh dấu xong thay vì thử lại 5 lần. Đặt luật này trong một hàm thuần riêng (dùng được cho cả Resend nếu cần), có unit test.
- Biến env mới trong `env.ts` và `.env.example`: `EMAIL_PROVIDER` (`resend` | `smtp`, mặc định `resend` để dev không đổi hành vi), `SMTP_HOST` (mặc định `smtp.gmail.com`), `SMTP_PORT` (mặc định `465`), `SMTP_SECURE` (mặc định `true`), `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (ví dụ `"InternHub <internhub.xxx@gmail.com>"`).
- `env.ts` (`superRefine`): khi `NODE_ENV=production` thì chỉ bắt buộc khoá của nhà cung cấp đang chọn: `EMAIL_PROVIDER=smtp` cần `SMTP_USER`/`SMTP_PASS`/`SMTP_FROM`; `resend` cần `RESEND_*` như hiện tại.
- `container.ts`: đăng ký `emailSender` theo `EMAIL_PROVIDER`. Không module nghiệp vụ nào phải sửa.
- Unit test: chọn đúng adapter theo env; luật bỏ qua địa chỉ dành riêng; thiếu config thì ném lỗi; `superRefine` theo từng nhà cung cấp.
- **Đã làm (2026-12-07):** luật bỏ qua ở `shared/email/reserved-email-domains.ts`; chọn adapter và khoá bắt buộc tách ra `shared/config/email-provider.ts` (`env.ts` đọc `process.env` ngay lúc import nên không test thẳng được); test ở `tests/unit/email/smtp-email-sender.test.ts` (12 test). Resend giữ nguyên, không áp luật bỏ qua (dev không đổi hành vi). Còn lại phần kiểm gửi thật, cần Gmail dự án (U4).

**Kiểm:** `tsc` và `npm test` xanh. Trên laptop với `EMAIL_PROVIDER=smtp`: đăng ký bằng một email thật khác email dự án thì nhận được OTP; chạy `npm run job-alerts --workspace=apps/server` thì log ghi bỏ qua các địa chỉ `.local`, hộp thư Gmail dự án không có thư bị trả về.

### Bước 2 — Dựng hạ tầng AWS (0,5 ngày, theo tài liệu từng bước)
Hướng dẫn chi tiết (đã làm 2026-12-09): [`STEP-2-AWS-INFRASTRUCTURE.md`](STEP-2-AWS-INFRASTRUCTURE.md).
- VPC riêng `sip-vpc` (10.0.0.0/16), 1 subnet công khai, Internet Gateway, route table.
- Security Group: 80, 443 mở cho mọi nơi; 22 chỉ IP của bạn.
- EC2 **t3.medium**, Ubuntu 24.04, 30GB gp3, key pair; **IAM role** cho máy với quyền `CloudWatchAgentServerPolicy`.
- **Elastic IP** gắn vào máy.
- Trên máy: cài Docker Engine + compose plugin, tạo swap 2GB, cài `git`.

**Kiểm:** SSH vào được; `docker run hello-world` chạy; từ máy khác chỉ thấy cổng 22, 80, 443.

### Bước 3 — Deploy tay lần đầu bằng IP (0,5 ngày)
Hướng dẫn chi tiết (đã làm 2026-12-09): [`STEP-3-FIRST-DEPLOY.md`](STEP-3-FIRST-DEPLOY.md).
- `git clone` trên EC2, tạo `.env.production` (chmod 600) với: `NODE_ENV` theo Q3, `DATABASE_URL` của **database dev** (Q2), `CORS_ORIGIN`, URL return/IPN, `DEMO_RUN_NOW_ENABLED` (Q8, bật/tắt bằng `infra/scripts/demo-run-now.sh on|off`), `OTP_HARDCODE=false`, `EMAIL_PROVIDER=smtp` + `SMTP_*` (U4), thư mục cache trỏ vào volume.
- Kiểm `prisma migrate status`: database dev đã ở bản migration mới nhất thì không làm gì. Nếu thiếu thì chạy `prisma migrate deploy`. **Chỉ `migrate deploy`; không chạy `migrate dev` từ EC2, không bao giờ dùng `--shadow-database-url` trỏ vào database thật** (sự cố 28/09).
- `docker compose -f infra/docker-compose.prod.yaml up -d --build`. Build ngay trên EC2: với 4GB RAM và swap thì `next build` chạy được. Đây cũng là cách kiểm Definition of Done "từ bản clone mới".

**Kiểm:** mở `http://<Elastic IP>`; đăng nhập email/mật khẩu, nhắn tin realtime, phân tích CV chạy. Đăng nhập Google **chưa** chạy ở bước này (cần HTTPS).

### Bước 4 — Tên miền và HTTPS (0,5 ngày)
Hướng dẫn chi tiết (đã làm 2026-12-09): [`STEP-4-DOMAIN-HTTPS.md`](STEP-4-DOMAIN-HTTPS.md). Khi làm, nginx tách hai bản: `nginx.prod.conf` (chỉ HTTP, dùng để xin chứng chỉ lần đầu và trên laptop) và `nginx.prod.https.conf`, chọn bằng `NGINX_CONF`; route dùng chung ở `sip-locations.conf`.
- Bản ghi A `<tên miền>` (và `www` nếu muốn) → Elastic IP. Chờ DNS cập nhật.
- `certbot` trên host, xác minh bằng webroot (Nginx phục vụ `/.well-known/acme-challenge/` từ thư mục mount). Mount `/etc/letsencrypt` vào container nginx (read-only).
- `nginx.prod.conf`: cổng 80 chuyển hết sang 443 (trừ đường ACME); cổng 443 dùng chứng chỉ, bật HTTP/2, header HSTS.
- Gia hạn tự động: timer `certbot.timer` có sẵn + `deploy-hook` gọi `docker compose exec nginx nginx -s reload`.
- **Build lại image web** với `NEXT_PUBLIC_API_URL=https://<tên miền>/api` (H5); đổi `CORS_ORIGIN`, các URL return/IPN trong `.env.production`.

**Kiểm:** `https://<tên miền>` có ổ khoá; `http://` tự chuyển sang `https://`; `certbot renew --dry-run` thành công.

### Bước 5 — Cấu hình dịch vụ ngoài theo tên miền (0,5 ngày, cùng chủ dự án)
- Mình đưa danh sách URL chính xác: origin cho Google, return/IPN cho SePay (và VNPay/MoMo nếu dùng). Email đi qua Gmail SMTP nên không cần bản ghi DNS nào cho email.
- Chủ dự án điền vào các trang quản trị (U5).

**Kiểm:** đăng nhập Google chạy; một lượt thanh toán SePay sandbox đi trọn tới IPN và cập nhật gói; đăng ký bằng một email thật khác email dự án thì nhận được OTP.

### Bước 6 — Tự khởi động lại và giám sát (0,5 ngày)
Hướng dẫn chi tiết: [`STEP-6-MONITORING.md`](STEP-6-MONITORING.md). Khi làm (2026-12-09): log container gửi lên CloudWatch bằng cách để agent đọc file `json-file` của Docker (không đổi log driver sang `awslogs`, để `docker compose logs` và bản chạy trên laptop giữ nguyên); compose gắn nhãn `svc` để lọc theo service. Cấu hình agent và dashboard ở `infra/cloudwatch/`. Thêm alarm thứ tư `CPUCreditBalance < 50`, vì máy ở chế độ credit Standard. Thử alarm bằng `aws cloudwatch set-alarm-state` trong CloudShell (không cần access key).
- Tầng ứng dụng: đã có `restart: unless-stopped` + healthcheck (bước 1). Docker chỉ tự restart khi tiến trình thoát; container "unhealthy" mà không thoát thì không restart, chấp nhận giới hạn này và ghi rõ trong tài liệu.
- Tầng máy ảo: kiểm **Simplified automatic recovery** đang bật (mặc định với t3); thêm **CloudWatch Alarm** `StatusCheckFailed_Instance` → hành động **Reboot**, kèm email qua SNS.
- **CloudWatch Agent**: số đo RAM, ổ đĩa; gửi log của 3 container lên CloudWatch Logs (giữ 7 ngày).
- **Dashboard** `sip-demo`: CPU, RAM, mạng, ổ đĩa. Alarm RAM > 85% gửi email.

**Kiểm:** `sudo kill -9 $(docker inspect -f '{{.State.Pid}}' sip-server-1)` thì container server tự lên lại trong vài giây (không dùng `docker kill`, xem bước 1); `sudo reboot` máy thì cả hệ thống tự chạy lại; dashboard có số liệu; log container xem được trên CloudWatch.

### Bước 7 — CI: chạy test trước khi build (0,5 ngày, cùng Phase 13)
- `ci.yml`: thêm bước `npm test --workspace=apps/server` sau build. Nếu có unit test cần DB/Redis thật thì tách ra hoặc đánh dấu, **không** cho CI chạm vào Neon.
- Giữ nguyên các bước đã có.
- **Đã làm (2026-12-12):** thêm bước `Unit tests (server)`; đổi Node 20 → 24 (khớp image Docker), `npm install` → `npm ci`, huỷ lượt chạy cũ khi push mới vào cùng PR. Đã chạy thử trên một bản clone sạch không có `.env`: 951/951 test đạt trong khoảng 28 giây, không cần database hay Redis, nên CI không có secret nào. Giữ tên job `check`.
- **Bảo vệ nhánh `main`** (repo public nên ruleset miễn phí): GitHub → Settings → Rules → Rulesets → New branch ruleset `protect-main`, Enforcement **Active**, Target **Include default branch**; bật Restrict deletions, Block force pushes, Require a pull request before merging (**0 approval**: nhóm 2 người, bắt duyệt thì kẹt khi bạn kia vắng), Require status checks to pass → thêm `check`. Bypass list để trống. Từ bước 8, mọi thay đổi vào `main` sẽ tự deploy, nên chỉ code đã qua CI mới tới được bản demo.

**Kiểm:** push lên một nhánh có PR vào `main` thì CI xanh; cố tình làm hỏng một test thì CI đỏ.

### Bước 8 — CD: tự deploy khi push `main` (1 ngày, làm nếu còn thời gian)
Hướng dẫn chi tiết: [`STEP-8-CD.md`](STEP-8-CD.md). **Khi làm (2026-12-12):** Security Group giữ 22 chỉ cho IP chủ dự án; workflow lấy khoá AWS tạm qua **OIDC** (role `sip-github-deploy`, chỉ được thêm/xoá luật của `sip-web-sg`, tin đúng repo + nhánh `main`), mở 22 cho IP của runner trong lúc deploy rồi xoá. Khoá SSH deploy riêng, bị giới hạn bằng forced command chỉ chạy `infra/scripts/deploy.sh <commit>`. Image GHCR công khai. Tự deploy bật/tắt bằng biến repo `CD_AUTO_DEPLOY` (đóng băng 20/12 không cần commit). `deploy.sh` kiểm commit thuộc `main`, `migrate deploy`, đợi healthy, lỗi thì tự quay lại commit và image trước. Biến compose trên EC2 chuyển từ `~/.bashrc` sang `infra/.env` (SSH không tương tác không đọc `.bashrc`). Đã chạy thử `deploy.sh` với Docker giả: deploy thành công, từ chối commit ngoài `main`, quay lại khi không healthy và khi migrate lỗi.
- Workflow mới `.github/workflows/deploy.yml`: chạy sau khi CI xanh trên `main`, và có thêm `workflow_dispatch` để bấm tay.
- Build 2 image trên GitHub Actions (đỡ RAM cho EC2), push lên **GHCR** với tag là mã commit; build arg web lấy từ GitHub Variables.
- SSH vào EC2 (khoá trong GitHub Secrets) → `docker compose pull` → `prisma migrate deploy` → `docker compose up -d` → gọi health route; lỗi thì quay lại tag trước.
- `.env.production` chỉ nằm trên EC2, không đi qua GitHub.
- **Từ 20/12 tắt trigger push**, chỉ giữ `workflow_dispatch`, để không có deploy ngoài ý muốn sát ngày bảo vệ.

**Kiểm:** sửa một dòng chữ nhỏ trên `main` → vài phút sau thấy trên tên miền; tag cũ vẫn còn để quay lại.

### Bước 9 — Tài liệu và chuẩn bị bảo vệ (0,5 ngày)
- `docs/07-deployment/DEPLOYMENT.md`: sơ đồ ở trên; từng bước bước 2–8 kèm lệnh; danh sách biến môi trường; cách tạm đổi `NODE_ENV` (Q3) và bật/tắt nút "Chạy ngay" (Q8); cách gia hạn chứng chỉ; cách quay lại bản trước; **cách tắt và dọn tài nguyên sau bảo vệ** (stop EC2, release Elastic IP, xoá volume, xoá alarm).
- Đi lại toàn bộ `DEMO_SCRIPT.md` trên tên miền, chạy `prepare-demo`; ghi số đo vào `DEMO_SCRIPT.md`.
- Quay video demo dự phòng; chụp dashboard CloudWatch cho báo cáo.
- Cập nhật `PROJECT_STATUS.md` Phase 14.
- Mục "Hướng mở rộng" cho báo cáo: ALB + Auto Scaling Group + Socket.IO Redis adapter (sticky session), chạy image từ ECR, secret qua SSM Parameter Store.

**Kiểm (Definition of Done Phase 14):** một người khác làm theo `DEPLOYMENT.md` từ bản clone mới dựng lại được bản demo; `DEMO_SCRIPT.md` đi trọn trên `https://<tên miền>`.

## Lịch dự kiến (bảo vệ 23/12)

| Ngày | Việc |
|---|---|
| 07–08/12 | U1–U4, bước 0, bước 1, bước 1b |
| 09/12 | Bước 2, bước 3 |
| 10/12 | Bước 4, bước 5 |
| 11/12 | Bước 6 |
| 12–14/12 | Bước 7 (cùng Phase 13), bước 8 nếu kịp |
| 15–18/12 | Bước 9; xử lý lỗi phát sinh |
| 20/12 | Đóng băng: tắt trigger push của CD, chạy lại toàn bộ test và kịch bản demo; kiểm `NODE_ENV=production` |
| 22/12 | `prepare-demo`, kiểm lần cuối: `NODE_ENV=production`, trạng thái nút "Chạy ngay" đúng ý muốn |
| Sau 23/12 | Tắt và dọn tài nguyên theo `DEPLOYMENT.md` |

## Chi phí ước tính (khoảng 3 tuần, ap-southeast-1)

| Hạng mục | Ước tính |
|---|---|
| EC2 t3.medium (~$0,05/giờ) | ~$25 |
| EBS 30GB gp3 | ~$2 |
| IPv4 công khai / Elastic IP (~$0,005/giờ) | ~$2,5 |
| CloudWatch (agent, log 7 ngày, 1 dashboard, vài alarm) | ~$0–3, phần lớn nằm trong mức miễn phí |
| GitHub Actions, GHCR, Let's Encrypt | $0 |
| **Tổng AWS** | **~$30–33** |
| Tên miền (ngoài AWS) | ≤ 100.000đ |

Đây là số ước tính; giá thật xem ở Billing sau 1–2 ngày chạy. Đã chốt t3.medium (Q6). Nếu U1 cho thấy credit thấp hơn mức này: chỉ bật máy vào các ngày cần dùng (Elastic IP vẫn tính phí khi máy tắt, nhưng rẻ hơn nhiều so với tiền máy).

## Rủi ro

| Rủi ro | Cách giảm |
|---|---|
| Thiếu RAM khi chạy model embedding + `next build` | t3.medium + swap; theo dõi alarm RAM; bước 8 chuyển build sang GitHub Actions. |
| Cổng thanh toán sandbox lỗi đúng lúc demo | Q3; demo bằng SePay; có video dự phòng. |
| Deploy hỏng sát ngày bảo vệ | Đóng băng từ 20/12; giữ tag image cũ để quay lại; bản local (bước 1) dự phòng. |
| Mạng phòng bảo vệ hoặc dịch vụ ngoài (Neon, Gemini) gặp sự cố | Video demo; bản local. |
| Lộ khoá bí mật | `.env.production` chỉ trên EC2 (chmod 600); GitHub Secrets; không commit file env; SSH chỉ mở cho IP của bạn. |
| Dùng chung database dev: việc dev trên laptop (migration mới, script xoá hay dựng lại dữ liệu) ảnh hưởng ngay tới bản demo; cron trên EC2 và trên laptop cùng chạy trên một dữ liệu | Dữ liệu chủ yếu là giả nên chấp nhận được. Từ 20/12 không chạy migration hay script dữ liệu nào lên database dev, trừ `prepare-demo` trước buổi bảo vệ. Lúc test trên laptop gần ngày bảo vệ, cân nhắc tắt server local để khỏi chạy cron hai nơi. |
| Migration làm hỏng dữ liệu | Chỉ `migrate deploy`; không bao giờ dùng database thật làm shadow. |
| Gửi email thật tới địa chỉ giả hoặc tới tổ chức thật | Bước 1b bỏ qua các đuôi dành riêng; email thật duy nhất của tổ chức ngoài đã đổi (H15). Trước khi bật SMTP trên EC2, chạy lại truy vấn kiểm tra không còn email nào ngoài các đuôi giả và email của nhóm. |
| Gmail tạm khoá tài khoản dự án hoặc hết hạn mức ngày | Gmail riêng cho dự án; luật bỏ qua địa chỉ giả; nếu vẫn hỏng thì tạm đặt `OTP_HARDCODE=true` cho buổi demo. |
| Quên tắt máy sau bảo vệ, bị trừ tiền thẻ | Budgets báo email; mục dọn tài nguyên trong `DEPLOYMENT.md`. |

## Câu hỏi đã chốt

Tất cả Q1–Q8 đã chốt ngày 2026-12-07.

- **Q1 — Tên miền: ĐỔI ngày 2026-12-09 sang `minhbqinternhub.xyz`** (tên miền riêng, công ty thực tập mua hộ, đăng ký 09/12/2026, hết hạn 09/12/2027; DNS ở iNET `ns1/ns2.inet.vn`, **chủ dự án tự sửa bản ghi** trong trang quản lý tên miền). Phương án ban đầu `minhbq.internhub.top` (tên miền phụ của công ty, phải nhờ công ty sửa DNS) không dùng nữa. Chứng chỉ Let's Encrypt cấp cho `minhbqinternhub.xyz` và `www.minhbqinternhub.xyz`; `www` chuyển về tên miền chính.
- **Q2 — Database: ĐÃ CHỐT (2026-12-07): dùng chung database dev.** Dữ liệu chủ yếu là giả; email thật duy nhất của tổ chức ngoài đã đổi (H15). Rủi ro và cách giảm ở bảng Rủi ro.
- **Q3 — `NODE_ENV`: ĐÃ CHỐT: `production` là mặc định.** Các chốt chặn dev bị cấm; thanh toán đi sandbox thật, demo bằng SePay; VNPay/MoMo vẫn phải có khoá (đã có khoá sandbox) nhưng bấm sẽ lỗi như hiện tại. Chủ dự án có thể **tạm chuyển sang `development`** khi cần thử một trường hợp riêng (ví dụ `DEV_SKIP_PAYMENT_GATEWAY`). `NODE_ENV` chỉ ảnh hưởng container `server` (đọc từ `.env.production`), image không đổi: sửa file rồi khởi động lại container `server`. Cách làm và lưu ý ghi trong `DEPLOYMENT.md` (bước 9); nhớ chuyển lại `production` trước buổi bảo vệ (đưa vào danh sách kiểm ngày 20/12 và 22/12).
- **Q4 — Gửi email: ĐÃ CHỐT (2026-12-07): Gmail SMTP** (bước 1b). Không cần bản ghi DNS cho email, không phụ thuộc tên miền. Resend giữ làm lựa chọn qua `EMAIL_PROVIDER`, dev mặc định vẫn dùng Resend.
- **Q5 — Nền tảng: ĐÃ CHỐT: EC2** (có VPC, IAM role, CloudWatch Agent, Auto Recovery).
- **Q6 — Cỡ máy: ĐÃ CHỐT: t3.medium** (~$25/3 tuần). Vẫn cần U1 xác nhận credit đủ và còn hạn.
- **Q7 — Nhánh deploy: ĐÃ CHỐT: tự deploy từ `main`**, nhóm đã đồng ý. `quang_minh` phải gộp vào `main` trước bước 8 (chủ dự án tự gộp).
- **Q8 — Nút "Chạy ngay" (AD-34): ĐÃ CHỐT: bật/tắt được, không cố định một chế độ.** Dùng cờ env sẵn có `DEMO_RUN_NOW_ENABLED`, không sửa code: một script nhỏ trên EC2 (`infra/scripts/demo-run-now.sh on|off`) sửa giá trị trong `.env.production` rồi khởi động lại container `server` (mất kết nối khoảng 10 giây, Socket.IO tự nối lại). Làm ở bước 3, ghi cách dùng trong `DEPLOYMENT.md`. Nếu sau này cần bật/tắt ngay trên giao diện Admin mà không khởi động lại thì phải thêm cờ lưu ở Redis và một màn hình Admin: là thay đổi code riêng, chỉ làm khi chủ dự án yêu cầu.

## Nháp AD-35 (viết vào `ARCHITECTURE_DECISIONS.md` sau khi duyệt)

**AD-35 — Triển khai demo lên một máy EC2 chạy docker compose; dịch vụ dữ liệu giữ ở nhà cung cấp managed hiện có.**

- **Bối cảnh:** cần bản demo truy cập công khai có HTTPS cho buổi bảo vệ 23/12/2026; có credit AWS; ngân sách nhỏ; 17 ngày.
- **Quyết định:** 1 EC2 t3.medium (ap-southeast-1) trong VPC riêng, chạy `server`, `web`, `nginx` bằng docker compose; HTTPS bằng Let's Encrypt; Neon (dùng chung database dev), Redis Cloud, Cloudinary giữ nguyên; email gửi qua Gmail SMTP bằng adapter mới `SmtpEmailSender` (dependency `nodemailer`) sau port `EmailSender` sẵn có, chọn bằng `EMAIL_PROVIDER`, bỏ qua địa chỉ thuộc tên miền dành riêng cho thử nghiệm; tự khởi động lại bằng Docker restart policy + EC2 Auto Recovery + CloudWatch Alarm; giám sát bằng CloudWatch Agent; CI/CD bằng GitHub Actions + GHCR + SSH.
- **Không chọn:** ALB/Auto Scaling (một máy thì không có gì để cân bằng; nhiều máy cần sticky session và Socket.IO Redis adapter, là thay đổi kiến trúc); ECS/EKS (phức tạp quá mức cho một bản demo); RDS/ElastiCache/S3 (đã có dịch vụ managed chạy ổn, chuyển sang tốn credit và công); CodePipeline/CodeDeploy (GitHub Actions đủ dùng và gần repo hơn).
- **Hệ quả:** một điểm lỗi duy nhất là máy EC2, được giảm nhẹ bằng auto recovery và bản local dự phòng; image web phải build lại khi đổi tên miền (`NEXT_PUBLIC_*` inline lúc build); compose và `nginx.conf` dev giữ nguyên, production dùng file riêng.
