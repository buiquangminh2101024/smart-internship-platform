# Phase 14 — Bước 2: Dựng hạ tầng AWS

Hướng dẫn từng bước dựng hạ tầng cho bản demo trên AWS: VPC, Security Group, khoá SSH, IAM role, máy EC2, Elastic IP, cài Docker và swap. Làm trên AWS Console, không cần AWS CLI.

- Kế hoạch tổng: [`PLAN.md`](PLAN.md) (bước 2). Quyết định kiến trúc: AD-35 trong `docs/02-architecture/ARCHITECTURE_DECISIONS.md`.
- Bước tiếp theo: [`STEP-3-FIRST-DEPLOY.md`](STEP-3-FIRST-DEPLOY.md).
- Đã làm thật ngày 2026-12-09. Các ghi chú "Lỗi đã gặp" là chuyện đã xảy ra khi làm.

**Kết quả của bước này:** một máy Ubuntu 24.04 t3.medium ở Singapore, có IP cố định, SSH vào được, đã cài Docker và có swap 2GB. Chưa chạy ứng dụng.

| Tài nguyên | Tên | Tính tiền? |
|---|---|---|
| VPC, subnet, Internet Gateway, route table | `sip-vpc`, `sip-subnet-public1-…`, `sip-igw`, `sip-rtb-public` | Miễn phí |
| Security Group | `sip-web-sg` | Miễn phí |
| Key pair | `sip-key` | Miễn phí |
| IAM role | `sip-ec2-role` | Miễn phí |
| Máy EC2 | `sip-demo` (t3.medium, 30GB gp3) | ~$1,27/ngày khi chạy; ổ đĩa ~$0,08/ngày kể cả khi tắt |
| Elastic IP | (gọi là `<EIP>` trong tài liệu) | ~$0,12/ngày, tính từ lúc xin cấp, kể cả khi máy tắt |

Phần miễn phí (mục 2.1–2.4) làm trước lúc nào cũng được. Phần tính tiền (mục 2.5–2.7) làm liền một lượt, theo đúng thứ tự, để Elastic IP không bị tính tiền lúc chưa gắn vào máy.

---

## Trước khi bắt đầu

1. **Credit còn hạn** (U1): Billing and Cost Management → **Credits**. Ngày 2026-12-08: còn $100, hết hạn 20/01/2027.
2. **MFA cho tài khoản root** (U2): tên tài khoản (góc phải trên) → **Security credentials** → **Assign MFA device** → Authenticator app → quét QR, nhập 2 mã liên tiếp.
   - Dự án dùng **root có MFA**, không tạo IAM user (tài khoản một người, chủ dự án chọn ngày 2026-12-08).
   - **Không bao giờ tạo Access key cho root.** Mọi việc làm trên Console; CI/CD vào EC2 bằng SSH, không cần khoá AWS.
3. **Hai AWS Budget** (U2): Billing and Cost Management → **Budgets** → **Create budget** → **Customize (advanced)** → **Cost budget**.

   | | `sip-demo-monthly` | `sip-real-money` |
   |---|---|---|
   | Đo cái gì | Số credit đang bị trừ (chi phí sử dụng, chưa trừ credit) | Tiền thật sẽ tính vào thẻ (sau khi trừ credit) |
   | Period / Renewal | Monthly / Recurring, bắt đầu Dec 2026 | Monthly / Recurring, bắt đầu Dec 2026 |
   | Amount (Fixed) | $30 | $1 |
   | Scope | **Filter specific AWS cost dimensions** → Dimension **Charge type** → **Excludes** → **Credit**, **Refund** → **Apply filter** | **All AWS services**, không thêm filter |
   | Aggregate costs by | Unblended costs | Unblended costs |
   | Alert | Actual 50%, 80%, 100% và **Forecasted** 100% | Actual 1% (= $0,01) |
   | Hành động tự động | Không gắn | Không gắn |

   - **Vì sao phải loại Credit ở budget thứ nhất:** credit trừ hết chi phí nên chi phí ròng luôn bằng $0; nếu tính cả credit thì budget không bao giờ báo cho tới khi hết credit và bắt đầu trừ thẻ.
   - Giao diện mới (12/2026) đã chuyển Charge type từ *Advanced options* sang *Scope options → Filter specific AWS cost dimensions*. Phải bấm **Apply filter** thì filter mới có hiệu lực.
   - **Không gắn Budget action tự tắt EC2:** có thể tắt máy giữa buổi bảo vệ.
   - Kiểm sau 1–2 ngày máy chạy: `sip-demo-monthly` tăng khoảng $1,5/ngày; `sip-real-money` đứng ở $0. Nhận email từ `sip-real-money` nghĩa là có tiền thật bị tính: kiểm ngay.

4. **Chọn vùng Singapore:** góc phải trên → **Asia Pacific (Singapore) ap-southeast-1**. Mọi tài nguyên bên dưới đều tạo ở vùng này, cùng vùng với Neon và Redis Cloud. Tạo nhầm vùng thì tài nguyên "biến mất" khỏi danh sách khi chuyển lại Singapore.

---

## 2.1. Tạo VPC (miễn phí)

**VPC → Create VPC**

| Trường | Giá trị |
|---|---|
| Resources to create | **VPC and more** |
| Name tag auto-generation | tick **Auto-generate**, gõ `sip` |
| IPv4 CIDR block | `10.0.0.0/16` |
| IPv6 CIDR block | No IPv6 CIDR block |
| Tenancy | Default |
| Number of Availability Zones | **1** |
| Number of public subnets | **1** |
| Number of private subnets | **0** |
| **NAT gateways** | **None** |
| **VPC endpoints** | **None** |
| DNS options | giữ tick cả *Enable DNS hostnames* và *Enable DNS resolution* |

Bấm **Create VPC**, đợi các dòng chuyển sang dấu tích xanh.

**Kiểm:** sơ đồ *Resource map* có `sip-vpc` → 1 subnet public → route table → `sip-igw`.

**Vì sao không cần NAT gateway:** máy đặt ở subnet public, có IP công khai và route `0.0.0.0/0 → sip-igw`, nên tự gọi ra Internet được (Neon, Redis Cloud, Gemini, OpenRouter, Cloudinary, Gmail SMTP, cổng thanh toán, tải model). NAT gateway chỉ dành cho máy ở subnet private (không có IP công khai), giá khoảng $0,06/giờ (~$1,4/ngày) cộng phí dữ liệu, bằng cả tiền máy. Mô hình "ALB + EC2 ở subnet private + NAT gateway" để vào mục *Hướng mở rộng* của báo cáo.

## 2.2. Tạo Security Group (miễn phí)

**VPC → Security groups → Create security group**

| Trường | Giá trị |
|---|---|
| Security group name | `sip-web-sg` |
| Description | `InternHub demo` |
| VPC | **`sip-vpc`** (không chọn VPC default) |

**Inbound rules:**

| Type | Port | Source | Để làm gì |
|---|---|---|---|
| SSH | 22 | **My IP** | Chỉ máy của chủ dự án SSH vào được |
| HTTP | 80 | Anywhere-IPv4 (`0.0.0.0/0`) | Web; ACME challenge của Let's Encrypt (bước 4) |
| HTTPS | 443 | Anywhere-IPv4 (`0.0.0.0/0`) | Web sau khi có HTTPS (bước 4) |

**Outbound rules:** giữ mặc định *All traffic* (máy cần gọi các API bên ngoài).

Bấm **Create security group**.

> Mạng gia đình hay đổi IP. SSH đột nhiên báo `Connection timed out` thì vào `sip-web-sg` → **Edit inbound rules** → dòng SSH chọn lại **My IP** → Save.

## 2.3. Tạo Key pair (miễn phí)

**EC2 → Key Pairs → Create key pair**

| Trường | Giá trị |
|---|---|
| Name | `sip-key` |
| Key pair type | **ED25519** |
| Private key file format | **.pem** |

Bấm **Create key pair**, trình duyệt tải về `sip-key.pem`.

- Cất vào `C:\Users\<tên>\.ssh\sip-key.pem` (Git Bash gọi là `~/.ssh/sip-key.pem`).
- **AWS chỉ cho tải một lần.** Mất file là không SSH được vào máy, phải tạo khoá mới và gắn lại.
- Không đưa file vào repo, không gửi qua chat.

## 2.4. Tạo IAM role cho EC2 (miễn phí)

**IAM → Roles → Create role**

1. Trusted entity type: **AWS service**; Use case: **EC2** → Next.
2. Tìm và tick **`CloudWatchAgentServerPolicy`** → Next.
3. Role name: `sip-ec2-role` → **Create role**.

Role này chỉ cho máy gửi số đo (RAM, ổ đĩa) và log lên CloudWatch ở bước 6, không có quyền nào khác. Gắn vào máy ở mục 2.5.

---

## 2.5. Tạo máy EC2 (bắt đầu tính tiền)

**EC2 → Instances → Launch instances**

| Trường | Giá trị | Ghi chú |
|---|---|---|
| Name | `sip-demo` | |
| AMI | **Ubuntu Server 24.04 LTS**, 64-bit (x86) | |
| Instance type | **t3.medium** (2 vCPU, 4GB RAM) | Q6. Model embedding + Next.js cần khoảng 2–3GB |
| Key pair | `sip-key` | |
| **Network settings → Edit** | | |
| VPC | `sip-vpc` | |
| Subnet | subnet public của `sip` (chỉ có một) | |
| Auto-assign public IP | **Enable** | Cần mạng để cài đặt mấy phút đầu; IP này tự được trả khi gắn Elastic IP |
| Firewall | **Select existing security group** → `sip-web-sg` | |
| **Configure storage** | **30 GiB gp3** | Xem "Vì sao 30GB" bên dưới |
| File systems | **None** | EFS/FSx/S3 Files là ổ dùng chung nhiều máy, không cần |
| Encrypted | No | Chủ dự án chọn không mã hoá. Chỉ bật được lúc tạo máy |
| Delete on termination (bấm *Advanced* ở Configure storage) | **Yes** (mặc định) | Xoá máy thì ổ đĩa gốc tự xoá |
| **Advanced details** | | |
| IAM instance profile | `sip-ec2-role` | |
| Shutdown behavior | **Stop** | |
| Termination protection | **Enable** | Chặn xoá máy do bấm nhầm; không chặn Stop/Start/Reboot |
| **Credit specification** | **Standard** | Mặc định của t3 là *Unlimited*: CPU cao kéo dài thì **tính thêm tiền**. Standard không bao giờ tính thêm; đổi lại CPU cao quá lâu thì máy chậm lại một lúc |
| Number of instances | 1 | |

Bấm **Launch instance**.

> Dòng chữ *"The selected AMI contains instance store volumes, however the instance does not allow any instance store volumes…"* là thông báo bình thường, bỏ qua.

**Kiểm:** Instances → `sip-demo` ở trạng thái **Running**, cột Status check **3/3 checks passed** (khoảng 2–3 phút).

**Vì sao 30GB:** lúc nhiều nhất cần khoảng 18–24GB.

| Thành phần | Dung lượng |
|---|---|
| Ubuntu và gói hệ thống | ~3–4 GB |
| Image đang chạy (server ~2,1GB, web ~1,6GB, nginx) | ~4 GB |
| Build cache khi build trên EC2 (bước 3) | ~4–6 GB |
| Image bản cũ giữ để quay lại (bước 8), mỗi bản ~4GB | ~4–8 GB |
| Cache model embedding + Tesseract | ~0,5 GB |
| Swap | 2 GB |
| Log, apt cache | ~0,5–1 GB |

Đầy ổ thì Docker không build được và container có thể chết giữa chừng, thường đúng lúc deploy. Mặc định 8GB của Ubuntu không đủ. 30GB so với 20GB chỉ chênh khoảng $0,03/ngày. AWS cho **tăng** dung lượng sau này nhưng **không cho giảm**.

## 2.6. Xin Elastic IP và gắn ngay vào máy

1. **EC2 → Elastic IPs → Allocate Elastic IP address** → *Amazon's pool of IPv4 addresses* → **Allocate**.
2. Chọn IP vừa cấp → **Actions → Associate Elastic IP address** → Resource type **Instance**, Instance **`sip-demo`** → **Associate**.
3. Ghi lại IP. Đây là IP mà bản ghi A của tên miền `minhbqinternhub.xyz` trỏ tới (bước 4).

**Kiểm:** Instances → `sip-demo` → cột **Public IPv4 address** trùng Elastic IP.

Elastic IP giữ nguyên khi Stop/Start máy, nên tên miền luôn trỏ đúng. Nó **không** tự xoá khi xoá máy: phải tự **Release** (xem "Dọn dẹp" cuối file).

## 2.7. SSH vào máy, cài Docker và swap

Trên laptop mở **Git Bash** (thay `<EIP>` bằng Elastic IP):

```bash
ssh -i ~/.ssh/sip-key.pem ubuntu@<EIP>
```

Lần đầu hỏi `Are you sure you want to continue connecting (yes/no)?` → gõ `yes`. Vào được thì dấu nhắc có dạng `ubuntu@ip-10-0-x-x:~$`.

Dán **từng khối** sau:

```bash
# 1. Cập nhật hệ thống. Hiện màn hình tím hỏi restart dịch vụ nào thì nhấn Enter.
sudo apt update && sudo apt -y upgrade
```

```bash
# 2. Cài Docker Engine + compose plugin bằng script chính thức của Docker
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu
```

```bash
# 3. Swap 2GB: đỡ thiếu RAM khi build Next.js và chạy model embedding
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

```bash
# 4. Giờ máy theo giờ Việt Nam cho dễ đọc log (không bắt buộc: cron trong code đã
#    đặt timezone Asia/Ho_Chi_Minh, container chạy giờ UTC vẫn đúng lịch)
sudo timedatectl set-timezone Asia/Ho_Chi_Minh
```

Gõ `exit`, **SSH vào lại** (để quyền nhóm `docker` có hiệu lực), rồi kiểm:

```bash
docker run --rm hello-world
docker compose version
free -h
git --version
```

### Kiểm bước 2 đạt

- `hello-world` in *Hello from Docker!*
- `docker compose version` in số phiên bản (lần làm 2026-12-09: v5.8.1)
- `free -h` có **Swap: 2.0Gi**, Mem khoảng 3.7Gi
- `git --version` in số phiên bản (Ubuntu có sẵn)
- Security Group chỉ mở 22 (IP của bạn), 80, 443

---

## Lỗi đã gặp và cách xử lý

| Hiện tượng | Nguyên nhân | Cách xử lý |
|---|---|---|
| Khi chạy script Docker: `E: Failed to fetch http://ap-southeast-1.ec2.archive.ubuntu.com/... 503 Service Unavailable` | Mirror Ubuntu đặt tại vùng Singapore tạm quá tải. Không phải lỗi của máy; script chưa cài gì đã dừng | Chạy lại `sudo apt update` rồi `curl -fsSL https://get.docker.com \| sudo sh`. Vẫn lỗi thì đổi sang kho chính: `sudo sed -i 's\|http://ap-southeast-1.ec2.archive.ubuntu.com\|http://archive.ubuntu.com\|g' /etc/apt/sources.list.d/ubuntu.sources` rồi chạy lại |
| SSH báo `Connection timed out` | IP nhà đổi, dòng SSH của Security Group không còn khớp | Sửa dòng SSH của `sip-web-sg` → **My IP** |
| `Permission denied (publickey)` | Sai user hoặc sai file khoá | User là `ubuntu`, khoá là `sip-key.pem` |
| `UNPROTECTED PRIVATE KEY FILE` | Quyền file khoá quá rộng | `chmod 400 ~/.ssh/sip-key.pem` trong Git Bash |
| `docker: permission denied ... docker.sock` | Chưa SSH lại sau `usermod -aG docker` | `exit` rồi SSH vào lại |

---

## Tiết kiệm chi phí

**Stop máy khi không dùng:** EC2 → Instances → `sip-demo` → **Instance state → Stop instance**. Không chọn Terminate.

| | Đang chạy | Đã Stop |
|---|---|---|
| Máy t3.medium | ~$1,27/ngày | $0 |
| Ổ 30GB gp3 | ~$0,08/ngày | ~$0,08/ngày |
| Elastic IP | ~$0,12/ngày | ~$0,12/ngày |
| **Tổng** | **~$1,5/ngày** | **~$0,2/ngày** |

- **Stop thẳng máy, không cần tắt container trước.** AWS gửi lệnh tắt cho Ubuntu, Docker dừng từng container đúng cách. Ngược lại, nếu chạy `docker compose stop`/`down` trước thì do chính sách `restart: unless-stopped`, container bị tắt chủ động sẽ **không tự lên** khi Start máy.
- **Start lại:** **Instance state → Start**. Khoảng 1–2 phút sau cả 3 container tự chạy (Docker khởi động cùng máy, `unless-stopped`). Elastic IP giữ nguyên.
- Lịch gợi ý: bật trong lúc làm các bước 2–6; ngày 12–19/12 chỉ bật khi cần thử; từ 20/12 tới buổi bảo vệ để chạy liên tục. Ước tính cả đợt khoảng $15–20.
- Không nên: Release Elastic IP mỗi lần tắt (IP đổi, phải nhờ công ty sửa DNS); Spot instance (có thể bị thu hồi giữa buổi bảo vệ); đổi xuống t3.small (thiếu RAM).

## Dọn dẹp sau buổi bảo vệ

Làm ở vùng **Singapore**:

1. **Xoá máy:** Instances → `sip-demo` → **Actions → Instance settings → Change termination protection** → bỏ tick Enable → Save → **Instance state → Terminate (delete) instance**. Chưa tắt termination protection thì AWS báo lỗi `disableApiTermination`.
2. **Release Elastic IP:** Elastic IPs → chọn IP → **Actions → Release Elastic IP addresses**. Không release thì vẫn bị tính tiền.
3. Kiểm các danh sách sau đều trống:
   - **Instances** (máy đã Terminate còn hiện khoảng một giờ, không tính tiền)
   - **Volumes**
   - **Snapshots** (bộ lọc *Owned by me*): dự án không tạo snapshot, nhưng snapshot **không** tự xoá theo máy nên vẫn kiểm
   - **AMIs** (*Owned by me*)
   - **Elastic IPs**
4. Không bắt buộc: xoá `sip-web-sg`, VPC `sip-vpc` (xoá VPC sẽ xoá kèm subnet, route table, internet gateway), role `sip-ec2-role`, key pair `sip-key`. Những thứ này miễn phí.
5. Sau 1–2 ngày: **Billing → Bills** tháng 12, chi phí theo ngày về $0; budget `sip-real-money` vẫn ở $0.
