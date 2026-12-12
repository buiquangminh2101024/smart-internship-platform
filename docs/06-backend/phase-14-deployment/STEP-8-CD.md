# Phase 14 — Bước 8: Tự deploy khi merge vào `main` (CD)

Hướng dẫn từng bước để mỗi lần merge PR vào `main` (CI xanh) thì GitHub Actions tự build image, đẩy lên GHCR và deploy lên EC2.

- Kế hoạch tổng: [`PLAN.md`](PLAN.md) (bước 8). Bước trước: bước 7 (CI và ruleset `protect-main`, ghi trong PLAN).
- Các file dùng ở bước này:
  - `.github/workflows/deploy.yml`: workflow CD.
  - `infra/scripts/deploy.sh`: script chạy trên EC2.
  - `infra/docker-compose.prod.yaml`: image chọn bằng `SERVER_IMAGE`, `WEB_IMAGE`.
- Đã chọn (2026-12-12):
  - SSH vào EC2 bằng cách **mở cổng 22 tạm cho IP của runner qua OIDC** (giải pháp 2). Security Group vẫn chỉ mở 22 cho IP của bạn.
  - Image GHCR **công khai**.

Trong file này:

- `<ACCOUNT_ID>` là mã tài khoản AWS (12 số, bấm vào tên tài khoản ở góc trên phải console);
- `<SG_ID>` là ID của `sip-web-sg` (`sg-…`).

Đừng ghi hai giá trị thật này vào file trong repo.

---

## Cách hoạt động

```text
Merge PR vào main
  └─▶ CI (ci.yml) chạy trên main ── xanh ──▶ CD (deploy.yml), nếu biến CD_AUTO_DEPLOY = true
        1. prepare : chọn commit, kiểm đủ biến repo
        2. build   : build 2 image trên runner GitHub (song song), đẩy lên
                     ghcr.io/buiquangminh2101024/sip-server:<commit>, sip-web:<commit>
        3. deploy  : OIDC → khoá AWS tạm 1 giờ (role sip-github-deploy)
                     → thêm luật "22 cho <IP runner>/32" vào sip-web-sg
                     → SSH bằng khoá deploy → EC2 chạy infra/scripts/deploy.sh <commit>
                     → curl https://minhbqinternhub.xyz/api/health
                     → xoá luật 22 tạm (luôn chạy, kể cả khi lỗi)

infra/scripts/deploy.sh trên EC2:
  kiểm commit thuộc main → git checkout commit → docker pull 2 image
  → prisma migrate deploy → ghi SERVER_IMAGE/WEB_IMAGE vào infra/.env → docker compose up -d
  → nginx -t && nginx -s reload → đợi server, web healthy (tối đa 5 phút)
  lỗi ở bất kỳ bước nào ⇒ quay lại commit + image trước, workflow báo đỏ
```

**Bảo mật:**

| Lớp | Cách làm |
|---|---|
| Không có khoá AWS dài hạn | GitHub không lưu access key nào. Workflow đổi token OIDC lấy khoá tạm 1 giờ. AWS chỉ tin token của đúng repo này, nhánh `main` |
| Quyền tối thiểu | Role chỉ được thêm/xoá luật của **một** Security Group, không đụng được EC2, IAM hay Billing |
| Cổng 22 | Chỉ mở cho IP của runner trong vài phút deploy, rồi đóng lại |
| Khoá SSH deploy | Khoá riêng, không phải `sip-key.pem`. Trên EC2 bị giới hạn bằng *forced command*: chỉ chạy được `deploy.sh`, không mở được shell, không chuyển tiếp cổng |
| Chỉ deploy code của `main` | `deploy.sh` từ chối commit không nằm trên `main`. Ruleset bắt mọi thay đổi vào `main` đi qua PR có CI xanh |
| Log công khai | Repo public nên log Actions ai cũng xem được. Workflow che account ID; `deploy.sh` không in địa chỉ database và log container |

**Chi phí: $0.**

- GitHub Actions miễn phí cho repo public.
- GHCR miễn phí cho image công khai.
- OIDC provider và IAM role không tính phí.
- Lượt gọi API thêm/xoá luật Security Group không tính phí.

---

## 8.1. Đưa code bước 8 vào `main`

Laptop: commit, push `quang_minh`, mở PR vào `main`, đợi CI xanh rồi merge.

Lúc này CD **chưa chạy**, vì biến `CD_AUTO_DEPLOY` chưa có. Trong tab **Actions**, workflow *CD — Deploy to EC2* hiện lượt chạy bị **skipped**: bình thường.

## 8.2. AWS: OIDC provider và role cho GitHub

### Tạo identity provider (một lần)

IAM → **Identity providers** → **Add provider**:

| Mục | Giá trị |
|---|---|
| Provider type | **OpenID Connect** |
| Provider URL | `https://token.actions.githubusercontent.com` |
| Audience | `sts.amazonaws.com` |

→ **Add provider**.

### Tạo role `sip-github-deploy`

IAM → **Roles** → **Create role**:

1. **Trusted entity type:** **Web identity**.
   - **Identity provider:** `token.actions.githubusercontent.com`.
   - **Audience:** `sts.amazonaws.com`.
   - **GitHub organization:** `buiquangminh2101024`.
   - **GitHub repository:** `smart-internship-platform`.
   - **GitHub branch:** `main`.
   - **Next**.
2. **Add permissions:** không chọn gì → **Next**. Quyền thêm ở bước 5.
3. **Role name:** `sip-github-deploy` → **Create role**.
4. **Sửa trust policy cho khớp định dạng GitHub đang gửi.** Wizard sinh điều kiện `repo:buiquangminh2101024/smart-internship-platform:ref:refs/heads/main`, nhưng GitHub gửi `sub` có kèm **ID cố định** của tài khoản và repo (`tên@ID`). Vì vậy điều kiện của wizard **không bao giờ khớp**, và workflow báo `Not authorized to perform sts:AssumeRoleWithWebIdentity`. Đã gặp ngày 2026-12-12, xác định qua CloudTrail.

   Mở role → tab **Trust relationships** → **Edit trust policy** → thay toàn bộ bằng (chỉ thay `<ACCOUNT_ID>`):

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Principal": {
           "Federated": "arn:aws:iam::<ACCOUNT_ID>:oidc-provider/token.actions.githubusercontent.com"
         },
         "Action": "sts:AssumeRoleWithWebIdentity",
         "Condition": {
           "StringEquals": {
             "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
             "token.actions.githubusercontent.com:sub": "repo:buiquangminh2101024@133204697/smart-internship-platform@1340773149:ref:refs/heads/main"
           }
         }
       }
     ]
   }
   ```

   → **Update policy**.

   - `133204697` là ID tài khoản GitHub `buiquangminh2101024`, `1340773149` là ID của repo. Đây là thông tin công khai, không phải bí mật.
   - ID cố định an toàn hơn chỉ dùng tên: nếu repo bị xoá rồi ai đó tạo repo trùng tên, ID sẽ khác nên họ không lấy được quyền.
   - Muốn kiểm GitHub thật sự gửi chuỗi gì: CloudTrail → **Event history** (region Singapore) → **Event name** = `AssumeRoleWithWebIdentity` → mở sự kiện → trường `userIdentity.userName`.
5. Trong role → **Add permissions** → **Create inline policy** → tab **JSON** → dán (thay `<ACCOUNT_ID>`, `<SG_ID>`):

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Sid": "OpenSshForDeployRunner",
         "Effect": "Allow",
         "Action": [
           "ec2:AuthorizeSecurityGroupIngress",
           "ec2:RevokeSecurityGroupIngress"
         ],
         "Resource": "arn:aws:ec2:ap-southeast-1:<ACCOUNT_ID>:security-group/<SG_ID>"
       }
     ]
   }
   ```

   → **Next** → tên `sip-sg-ssh-toggle` → **Create policy**.
6. Chép **ARN** của role (`arn:aws:iam::<ACCOUNT_ID>:role/sip-github-deploy`) để dùng ở 8.5.

## 8.3. Khoá SSH riêng cho deploy

### Tạo khoá (laptop, Git Bash)

```bash
ssh-keygen -t ed25519 -f ~/.ssh/sip-deploy -N "" -C sip-github-deploy
cat ~/.ssh/sip-deploy.pub
```

- Khoá không đặt mật khẩu, vì GitHub Actions phải dùng được nó tự động.
- Khoá này bị giới hạn ở EC2 (bên dưới), nên không đặt mật khẩu cũng chấp nhận được.

### Gắn khoá vào EC2 với giới hạn

SSH vào EC2 bằng `sip-key.pem` như thường. Thay `ssh-ed25519 AAAA…` bằng **toàn bộ** dòng `sip-deploy.pub` vừa in:

```bash
echo 'command="bash /home/ubuntu/sip/infra/scripts/deploy.sh",no-port-forwarding,no-X11-forwarding,no-agent-forwarding,no-pty ssh-ed25519 AAAA... sip-github-deploy' >> ~/.ssh/authorized_keys
tail -n 1 ~/.ssh/authorized_keys
```

- **Không** dùng `>` (một dấu): sẽ xoá khoá `sip-key` và bạn mất quyền SSH.
- `command="…"`: SSH bằng khoá này thì **luôn** chạy `deploy.sh`, dù bên gọi gửi lệnh gì. Lệnh gửi đi được chuyển thành biến `SSH_ORIGINAL_COMMAND`, và `deploy.sh` chỉ nhận chuỗi đó nếu nó là một commit SHA.

### Kiểm giới hạn (laptop)

```bash
ssh -i ~/.ssh/sip-deploy ubuntu@minhbqinternhub.xyz ls
```

**Đạt** khi in ra `Cần commit SHA đủ 40 ký tự hex, nhận: 'ls'`. Nghĩa là khoá deploy không chạy được lệnh `ls`, chỉ chạy được script.

Nếu chưa làm 8.4, có thể báo `No such file` vì `deploy.sh` chưa có trên EC2. Làm 8.4 rồi kiểm lại.

### Lấy "vân tay" của EC2 (laptop)

```bash
ssh-keyscan -t ed25519 minhbqinternhub.xyz 2>/dev/null
```

Chép dòng in ra (`minhbqinternhub.xyz ssh-ed25519 AAAA…`) để dùng ở 8.5 (`EC2_KNOWN_HOSTS`). Workflow dùng nó để chắc chắn đang SSH vào đúng máy, không bị giả mạo.

## 8.4. Chuẩn bị EC2

### Chuyển repo trên EC2 sang `main`

```bash
cd ~/sip
git status --short
git fetch origin
git switch main
git pull
ls infra/scripts/deploy.sh
```

- `git status --short` phải **trống**. Nếu có file bị sửa tay trên EC2, `deploy.sh` sẽ từ chối chạy để không ghi đè. Xem lại thay đổi đó và bỏ đi bằng `git restore <file>` nếu không cần.
- File `.env.production` không nằm trong git, nên không bị ảnh hưởng.
- Sau lần deploy đầu, repo trên EC2 sẽ ở trạng thái *detached HEAD* tại commit đã deploy. Đó là bình thường.

### Chuyển biến của compose từ `~/.bashrc` sang `infra/.env`

Workflow chạy `deploy.sh` qua SSH không tương tác. `~/.bashrc` của Ubuntu **dừng ngay ở đầu** khi shell không tương tác, nên các dòng `export` ở cuối file sẽ **không** được đọc. Nếu không chuyển, `NGINX_CONF` mất và nginx quay về bản chỉ HTTP.

Compose tự đọc `infra/.env` (nằm cạnh file compose, đã bị `.gitignore` chặn), bất kể shell nào.

```bash
cd ~/sip
grep -E '^export (NGINX_CONF|NEXT_PUBLIC_)' ~/.bashrc | sed 's/^export //' > infra/.env
cat infra/.env
```

Phải thấy 3 dòng `NGINX_CONF=nginx.prod.https.conf`, `NEXT_PUBLIC_API_URL=…`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID=…`. Xoá các dòng đó khỏi `~/.bashrc`, để chỉ còn một nơi giữ giá trị:

```bash
sed -i -E '/^export (NGINX_CONF|NEXT_PUBLIC_)/d' ~/.bashrc
exit
```

SSH vào lại (để shell mới không còn biến cũ), rồi kiểm:

```bash
cd ~/sip
echo "NGINX_CONF trong shell: '${NGINX_CONF:-}'"
docker compose -f infra/docker-compose.prod.yaml config | grep -E 'nginx.prod|image: '
```

- Dòng đầu phải in rỗng `''`.
- Lệnh `config` phải cho thấy `nginx.prod.https.conf`, `sip-server:local`, `sip-web:local`.

Hệ thống đang chạy không bị ảnh hưởng: chưa có container nào được tạo lại.

## 8.5. GitHub: biến và secret

Repo → **Settings** → **Secrets and variables** → **Actions**.

**Tab Variables → New repository variable:**

| Tên | Giá trị |
|---|---|
| `NEXT_PUBLIC_API_URL` | `https://minhbqinternhub.xyz/api` |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | giống dòng trong `infra/.env` trên EC2 (client ID là thông tin công khai, nằm sẵn trong code web) |
| `AWS_DEPLOY_ROLE_ARN` | ARN của role ở 8.2 |
| `EC2_SG_ID` | `<SG_ID>` (EC2 → Security Groups → `sip-web-sg`) |
| `EC2_HOST` | `minhbqinternhub.xyz` |
| `APP_URL` | `https://minhbqinternhub.xyz` |
| `CD_AUTO_DEPLOY` | `false` (bật `true` ở 8.7, sau khi chạy tay thành công) |

**Tab Secrets → New repository secret:**

| Tên | Giá trị |
|---|---|
| `EC2_DEPLOY_KEY` | toàn bộ nội dung `~/.ssh/sip-deploy` (khoá **riêng**, file không có đuôi `.pub`), từ `-----BEGIN OPENSSH PRIVATE KEY-----` tới `-----END OPENSSH PRIVATE KEY-----` |
| `EC2_KNOWN_HOSTS` | dòng `ssh-keyscan` ở 8.3 |

Lấy khoá riêng dễ nhất: trên laptop chạy `cat ~/.ssh/sip-deploy | clip`, rồi Ctrl+V vào ô secret.

## 8.6. Chạy tay lần đầu

Actions → **CD — Deploy to EC2** → **Run workflow** → **Branch: main**, để trống hai ô → **Run workflow**.

- Lần đầu job **build** mất khoảng 5–10 phút, vì chưa có cache. Các lần sau nhanh hơn.
- Job **deploy** mất khoảng 2–4 phút, phần lớn là đợi server healthy.
- Trong lúc deploy, web gián đoạn khoảng 30–60 giây khi container được tạo lại.

### Đặt image GHCR thành công khai (một lần)

Package mới tạo trên GHCR thường mặc định là **private**, nên lần chạy đầu có thể lỗi ở `deploy.sh`, dòng `không kéo được ghcr.io/…` (`denied` / `unauthorized`). `deploy.sh` tự quay lại bản đang chạy, nên web vẫn bình thường.

Cách sửa: GitHub → ảnh đại diện → **Your profile** → tab **Packages** → `sip-server` → **Package settings** → **Danger Zone** → **Change visibility** → **Public** → gõ tên package để xác nhận. Làm tương tự cho `sip-web`.

Sau đó trong lượt chạy bị lỗi → **Re-run failed jobs**. Image đã có nên build được bỏ qua.

### Đạt khi

- Cả 3 job xanh. Bước *Kiểm health qua tên miền* in ra JSON của `/api/health`.
- Trên EC2:

  ```bash
  cd ~/sip
  git log --oneline -1
  cat infra/.env
  docker compose -f infra/docker-compose.prod.yaml ps
  cat ~/sip-deploy-history.log
  ```

  - commit trùng với commit vừa deploy;
  - `SERVER_IMAGE`, `WEB_IMAGE` trỏ tới `ghcr.io/…:<commit>`;
  - 3 container Up, server và web `(healthy)`;
  - lịch sử có dòng `OK <commit>`.
- EC2 → Security Groups → `sip-web-sg` → **Inbound rules**: **không** còn luật nào có mô tả `github-actions-deploy`.
- `https://minhbqinternhub.xyz`: đăng nhập, nhắn tin, đăng nhập Google vẫn chạy.

## 8.7. Bật tự deploy và kiểm theo PLAN

1. Đổi biến `CD_AUTO_DEPLOY` thành `true`.
2. Laptop: sửa một dòng chữ nhỏ dễ thấy trên giao diện, commit, push `quang_minh`, mở PR, đợi CI xanh, merge.
3. Tab **Actions**:
   - CI chạy trên `main`;
   - xong thì *CD — Deploy to EC2* tự chạy.
4. **Đạt** khi vài phút sau dòng chữ mới hiện trên `https://minhbqinternhub.xyz` (Ctrl+F5).

## 8.8. Quay lại bản trước

Actions → **CD — Deploy to EC2** → **Run workflow** → Branch `main` → ô **Commit SHA**: điền SHA đầy đủ của bản muốn quay lại → **Run workflow**.

- SHA lấy trong `~/sip-deploy-history.log` trên EC2, hoặc trang **Commits** của `main` trên GitHub (nút copy cạnh mỗi commit cho SHA đầy đủ).
- **Chỉ quay lại được các commit có sẵn bước 8** (từ merge commit của PR bước 8 trở đi). Commit cũ hơn không có `infra/scripts/deploy.sh`, và compose của nó không đọc `SERVER_IMAGE`: deploy sẽ chạy nhầm image `*:local`, và lượt deploy sau đó báo `No such file`. Nếu lỡ làm, SSH vào EC2 bằng `sip-key.pem`, chạy `cd ~/sip && git checkout --detach origin/main`, rồi Run workflow lại với ô SHA để trống.
- Quay lại **không cần commit nào**: `main` vẫn giữ bản mới, chỉ EC2 chạy bản cũ. Muốn chạy lại bản mới nhất thì Run workflow với ô SHA để trống. Chỉ khi muốn bỏ hẳn một thay đổi thì mới cần commit sửa (hoặc `git revert`) qua PR như bình thường.
- Image của commit đó đã có trên GHCR, nên bỏ qua build, chỉ mất khoảng 2–4 phút.
- **Migration không quay lại được.** Nếu bản mới đã thêm migration thì bản cũ chạy trên schema mới. Thường vẫn chạy được, vì migration hay chỉ thêm cột hoặc bảng. Nếu migration đổi tên hay xoá cột thì phải sửa tiến, không quay lại.
- Trên EC2, `deploy.sh` giữ sẵn image của bản đang chạy và bản ngay trước, xoá các bản cũ hơn để đỡ tốn ổ đĩa.

---

## Vận hành

| Việc | Cách làm |
|---|---|
| **Đóng băng từ 20/12** | Đổi `CD_AUTO_DEPLOY` thành `false`. Không cần commit. Vẫn deploy tay được bằng **Run workflow** nếu thật sự cần |
| Đổi `NEXT_PUBLIC_*` (ví dụ đổi Google client) | Sửa biến trên GitHub, rồi **Run workflow** và tick **force_build**. Biến này ghi cứng vào image web lúc build, nên không build lại thì không đổi. Nhớ sửa luôn `infra/.env` trên EC2, dùng khi build tay |
| Đổi `.env.production` (khoá, URL…) | Như trước: sửa trên EC2 → `docker compose -f infra/docker-compose.prod.yaml up -d server`. CD không đụng tới file này |
| Bật/tắt nút "Chạy ngay" | `bash infra/scripts/demo-run-now.sh on/off`. Vẫn chạy được, dùng image đang ghi trong `infra/.env` |
| Sửa cấu hình nginx trong repo | Merge vào `main`. `deploy.sh` chạy `nginx -t` rồi reload. Nếu `nginx -t` lỗi thì tự quay lại bản trước |
| Sửa cấu hình CloudWatch Agent | CD **không** tự áp dụng. Sau khi deploy, chạy lại lệnh `fetch-config` ở STEP-6 mục 6.3 |
| Không build trên EC2 nữa | `docker compose … build` trên EC2 sẽ gắn tên image GHCR cho bản build tại chỗ, dễ nhầm. Chỉ khi GitHub Actions hỏng hẳn mới build tay: xoá hai dòng `SERVER_IMAGE`, `WEB_IMAGE` trong `infra/.env` (compose quay về `sip-*:local`), rồi làm như STEP-3 |
| Deploy tay ngay trên EC2 | `bash ~/sip/infra/scripts/deploy.sh <SHA>`: image phải có sẵn trên GHCR |
| Luật 22 tạm bị sót trong `sip-web-sg` (workflow bị huỷ đúng lúc) | EC2 → Security Groups → `sip-web-sg` → **Edit inbound rules** → xoá dòng mô tả `github-actions-deploy` |

## Lỗi có thể gặp

| Triệu chứng | Nguyên nhân | Cách xử lý |
|---|---|---|
| Job `prepare` báo `Thiếu biến repo …` | Chưa tạo đủ biến ở 8.5 | Tạo biến còn thiếu (tên phải đúng chữ hoa) |
| CD không tự chạy sau khi merge | `CD_AUTO_DEPLOY` khác `true`, hoặc CI trên `main` đỏ | Kiểm biến; xem lượt CI trên `main` |
| `Could not assume role` / `Not authorized to perform sts:AssumeRoleWithWebIdentity` | Trust policy không khớp chuỗi `sub` GitHub gửi (thường gặp nhất: dùng nguyên điều kiện wizard sinh, thiếu `@ID`), sai ARN trong biến, hoặc chạy workflow từ nhánh khác `main` | CloudTrail → Event history → `AssumeRoleWithWebIdentity` → so `userIdentity.userName` với điều kiện `sub` trong trust policy (8.2 bước 4). Run workflow phải chọn `main` |
| `UnauthorizedOperation … AuthorizeSecurityGroupIngress` | Inline policy sai `<ACCOUNT_ID>`/`<SG_ID>` hoặc sai region | Sửa ARN trong policy `sip-sg-ssh-toggle` |
| `InvalidPermission.Duplicate` | Luật 22 cho IP này còn sót từ lượt trước | Xoá luật sót (bảng Vận hành), chạy lại |
| `Host key verification failed` | `EC2_KNOWN_HOSTS` sai hoặc máy EC2 đã đổi khoá | Chạy lại `ssh-keyscan` (8.3), cập nhật secret |
| `Permission denied (publickey)` | `EC2_DEPLOY_KEY` thiếu dòng BEGIN/END, hoặc chưa thêm `.pub` vào `authorized_keys` | Dán lại toàn bộ khoá riêng; kiểm `tail ~/.ssh/authorized_keys` trên EC2 |
| `Connection timed out` khi SSH | Luật 22 tạm chưa vào; hoặc `EC2_HOST` sai; hoặc máy đang tắt | Xem bước *Mở cổng 22*; kiểm máy đang chạy |
| `không kéo được ghcr.io/…` | Package GHCR còn private | Đặt Public (8.6) |
| `Commit … không thuộc nhánh main` | Điền SHA của nhánh khác, hoặc SHA chưa merge | Dùng SHA trên `main` |
| `Repo trên EC2 có file bị sửa tay` | Có người sửa file trong `~/sip` trên EC2 | `git diff` xem thay đổi; `git restore <file>` nếu không cần |
| `prisma migrate deploy lỗi`, log có `Timed out trying to acquire a postgres advisory lock` | Khoá migration của Prisma bị kẹt trên Neon. Nguyên nhân gặp 2026-12-12: migrate chạy qua **pooler** (`-pooler` trong host), PgBouncer trả lệnh mở khoá về một kết nối khác nên khoá không được nhả. Cũng có thể do ai đó đang chạy `prisma migrate dev` từ laptop | `deploy.sh` (bản sau sửa) tự dùng kết nối trực tiếp cho migrate. Gỡ khoá đang kẹt: Neon console → **SQL Editor**, chạy truy vấn ở mục "Gỡ khoá migration bị kẹt" bên dưới, rồi Run workflow lại |
| `server/web không healthy sau 300s` | Bản mới lỗi lúc khởi động (thiếu biến env mới, lỗi code…) | Đã tự quay lại bản trước. Xem log: CloudWatch `/sip/containers` hoặc `docker compose … logs server` trên EC2 (log container không in ra Actions vì repo public) |

### Gỡ khoá migration bị kẹt

Neon console → project → **SQL Editor**. Truy vấn xem trước chỉ đọc:

```sql
SELECT l.pid, a.application_name, a.state, a.backend_start, a.state_change, left(a.query, 60) AS last_query
FROM pg_locks l
JOIN pg_stat_activity a USING (pid)
WHERE l.locktype = 'advisory' AND l.objid = 72707369;
```

- **Không có dòng nào:** khoá đã tự nhả. Run workflow lại là được.
- **Có dòng, `application_name` rỗng hoặc không phải Prisma, `state` = `idle`, `state_change` từ lâu:** đó là kết nối của pooler còn giữ khoá. Ngắt kết nối đó (thay `<pid>`):

  ```sql
  SELECT pg_terminate_backend(<pid>);
  ```

  Ngắt một kết nối của pooler thì vô hại: pooler tự mở kết nối mới cho server.
- **Có dòng đang `active` với lệnh migrate:** có người đang chạy migration thật (ví dụ từ laptop). Đợi họ chạy xong, **không** ngắt.

`72707369` là số khoá cố định Prisma dùng cho migration, lấy từ dòng `pg_advisory_lock(72707369)` trong log.

## Dọn dẹp sau bảo vệ

Làm cùng mục dọn dẹp ở STEP-2 và STEP-6:

- GitHub:
  - xoá biến và secret ở 8.5;
  - tắt workflow *CD — Deploy to EC2* (Actions → workflow → **…** → **Disable workflow**);
  - xoá hai package `sip-server`, `sip-web` (Package settings → **Delete this package**) nếu không cần giữ.
- AWS:
  - IAM → Roles → xoá `sip-github-deploy`;
  - IAM → Identity providers → xoá `token.actions.githubusercontent.com`.
- Laptop: xoá `~/.ssh/sip-deploy` và `~/.ssh/sip-deploy.pub`.
