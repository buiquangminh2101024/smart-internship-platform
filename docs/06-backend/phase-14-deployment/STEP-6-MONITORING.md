# Phase 14 — Bước 6: Tự khởi động lại và giám sát

Hướng dẫn từng bước để hệ thống trên EC2 tự đứng dậy khi có sự cố, có số đo RAM/ổ đĩa, có log container trên CloudWatch, và báo email khi có vấn đề.

- Kế hoạch tổng: [`PLAN.md`](PLAN.md) (bước 6). Bước trước: [`STEP-4-DOMAIN-HTTPS.md`](STEP-4-DOMAIN-HTTPS.md).
- Các file dùng ở bước này:
  - `infra/cloudwatch/amazon-cloudwatch-agent.json`: cấu hình CloudWatch Agent.
  - `infra/cloudwatch/dashboard.json`: dashboard `sip-demo`.
  - `infra/docker-compose.prod.yaml`: nhãn `svc` cho log.
- Làm toàn bộ trong region **ap-southeast-1 (Singapore)**, bằng tài khoản root có MFA, **không tạo access key**.

**Kết quả của bước này:**

| Sự cố | Ai xử lý | Có báo email không |
|---|---|---|
| Tiến trình trong container chết | Docker (`restart: unless-stopped`) khởi động lại container | Không |
| Máy ảo treo (status check *instance* lỗi) | CloudWatch Alarm khởi động lại máy | Có |
| Phần cứng AWS hỏng (status check *system* lỗi) | EC2 *simplified automatic recovery* chuyển máy sang phần cứng khác, giữ nguyên IP và ổ đĩa | Không (xem trong *Health Dashboard*) |
| Máy khởi động lại | Docker tự chạy khi máy lên; các container tự chạy lại; CloudWatch Agent tự chạy | — |
| RAM > 85%, ổ đĩa > 80%, CPU credit sắp hết | Không ai tự xử lý | Có |

**Giới hạn, chấp nhận và ghi trong báo cáo:** Docker chỉ khởi động lại container khi tiến trình **thoát**. Một container báo `unhealthy` (healthcheck lỗi) nhưng tiến trình vẫn chạy thì **không** bị khởi động lại; phải xử lý tay bằng `docker compose … up -d --force-recreate server`.

---

## Chi phí

Mọi thứ ở bước này nằm trong mức miễn phí hằng tháng của CloudWatch và SNS (miễn phí vĩnh viễn, tính chung cho cả tài khoản, mọi region). Đã rà lại ngày 2026-12-09 sau khi làm xong:

| Hạng mục | Dùng | Miễn phí mỗi tháng |
|---|---|---|
| Custom metric (từ agent) | 3: RAM, swap, ổ đĩa (Metrics → Classic metrics: CWAgent = 3) | 10 |
| Lượt gọi API `PutMetricData` của agent | 1 lần mỗi phút, khoảng 45.000 lần mỗi tháng | 1.000.000 |
| Alarm thường, chu kỳ ≥ 1 phút | 4 | 10 |
| Dashboard | 1 (dưới 50 số đo) | 3 |
| Log: nhận vào, lưu trữ, và dữ liệu Log Analytics quét khi chạy truy vấn | vài chục MB (giữ 7 ngày; mỗi lần truy vấn quét vài KB) | 5 GB, tính chung cả ba |
| Email SNS | vài thư | 1.000 |
| Status check, CPU, mạng của EC2 (basic monitoring) | chu kỳ 5 phút, status check 1 phút | luôn miễn phí |
| EC2 action (reboot) của alarm | chỉ khi có sự cố | không tính phí |
| CloudShell | vài lệnh thử | không tính phí |

Khi máy tắt: agent ngừng gửi, không có log mới; alarm và dashboard vẫn còn nhưng nằm trong mức miễn phí, nên phần CloudWatch là $0.

**Những thứ tính phí, đừng bật** (bước này không dùng cái nào):

- *Detailed monitoring* của EC2 (chu kỳ 1 phút): EC2 → `sip-demo` → tab **Monitoring** → **Manage detailed monitoring** phải để tắt.
- Alarm chu kỳ dưới 1 phút (*high resolution*), số đo agent gửi dưới 60 giây.
- Alarm dạng **Logs** hoặc **Alarms** (composite) ở mục **Data source** (xem 6.5).
- Thêm số đo cho agent (`cpu`, `procstat`, `diskio`, `net`, …) quá 10 custom metric. Mỗi số đo thêm vào file agent có thể thành nhiều metric (mỗi ổ, mỗi tiến trình một metric).
- *Container Insights*, *Application Signals*, *Synthetics canary*, *Internet Monitor*, *RUM*, *Contributor Insights*: các tính năng có thể được console gợi ý bật, đều tính phí.
- Đổi retention log group thành *Never expire*.

Kiểm tiền thật sau 1–2 ngày: **Billing and Cost Management** → **Bills** → mục **CloudWatch** phải là **$0.00** (hoặc vài cent nếu có).

---

## 6.1. Kiểm tự khởi động lại container (đã có từ bước 1)

SSH vào EC2. Giết tiến trình node của server **từ host**:

```bash
docker inspect -f '{{.RestartCount}} {{.State.Pid}}' sip-server-1
sudo kill -9 $(docker inspect -f '{{.State.Pid}}' sip-server-1)
sleep 5
docker inspect -f '{{.RestartCount}} {{.State.Pid}}' sip-server-1
```

**Đạt** khi `RestartCount` tăng thêm 1 và PID mới khác PID cũ.

Không dùng `docker kill` hay `docker stop` để thử: Docker coi đó là tắt chủ động và không khởi động lại.

## 6.2. Kiểm *simplified automatic recovery*

EC2 → **Instances** → `sip-demo` → **Actions** → **Instance settings** → **Change auto-recovery behavior**.

- Chọn **Default** (bật). Với t3, đây là giá trị mặc định nên thường không phải sửa. Bấm **Save** nếu có thay đổi.

Cơ chế này chỉ xử lý lỗi phần cứng phía AWS (status check *system*). Lỗi bên trong hệ điều hành (status check *instance*) do alarm ở 6.5 xử lý.

## 6.3. Cài CloudWatch Agent trên EC2

### Kiểm máy đã gắn IAM role

Agent dùng role `sip-ec2-role` (quyền `CloudWatchAgentServerPolicy`, tạo ở bước 2). Trên EC2:

```bash
TOKEN=$(curl -sX PUT http://169.254.169.254/latest/api/token -H "X-aws-ec2-metadata-token-ttl-seconds: 60")
curl -s -H "X-aws-ec2-metadata-token: $TOKEN" http://169.254.169.254/latest/meta-data/iam/info; echo
curl -s -H "X-aws-ec2-metadata-token: $TOKEN" http://169.254.169.254/latest/meta-data/instance-id; echo
```

- Dòng đầu phải có `"Code" : "Success"` và `instance-profile/sip-ec2-role`.
- Nếu báo 404: EC2 → `sip-demo` → **Actions** → **Security** → **Modify IAM role** → chọn `sip-ec2-role` → **Update IAM role**.
- Dòng cuối là **instance ID** (`i-…`). Ghi lại để dùng ở 6.6.

### Đưa code mới lên và tạo lại container

Laptop: commit và push. Trên EC2:

```bash
cd ~/sip
git pull
docker compose -f infra/docker-compose.prod.yaml up -d
```

Không cần build lại: lần này chỉ đổi nhãn (`labels: svc`) và tuỳ chọn log trong compose. Compose sẽ tạo lại cả 3 container, nên trang web gián đoạn khoảng 10–30 giây.

Kiểm nhãn đã vào log:

```bash
sudo tail -n 1 $(docker inspect -f '{{.LogPath}}' sip-server-1)
```

Dòng in ra phải có `"attrs":{"svc":"server"}`.

### Cài agent

```bash
cd /tmp
wget -q https://amazoncloudwatch-agent.s3.amazonaws.com/ubuntu/amd64/latest/amazon-cloudwatch-agent.deb
sudo dpkg -i -E ./amazon-cloudwatch-agent.deb
sudo /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl \
  -a fetch-config -m ec2 -s \
  -c file:/home/ubuntu/sip/infra/cloudwatch/amazon-cloudwatch-agent.json
sudo /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl -a status
```

- **Đạt** khi `status` in ra `"status": "running"`.
- Tuỳ chọn `-s` vừa khởi động agent, vừa bật nó tự chạy khi máy lên.
- `fetch-config` **chép** cấu hình vào thư mục riêng của agent. Sau này sửa `amazon-cloudwatch-agent.json` thì phải chạy lại lệnh `fetch-config`; chỉ `git pull` thì agent không đổi.
- Agent chạy bằng root, vì log của Docker (`/var/lib/docker/containers`) chỉ root đọc được.
- Nếu có lỗi, xem log của agent: `sudo tail -n 50 /opt/aws/amazon-cloudwatch-agent/logs/amazon-cloudwatch-agent.log`.

### Agent gửi gì

- **Số đo**, mỗi 60 giây, namespace `CWAgent`, theo `InstanceId`:
  - `mem_used_percent`: RAM đã dùng;
  - `swap_used_percent`: swap đã dùng;
  - `disk_used_percent`: ổ `/` đã dùng.
  CPU và mạng EC2 đã tự có, không cần agent.
- **Log**: mọi file log của Docker (`/var/lib/docker/containers/*/*-json.log`) gửi vào log group `/sip/containers`, giữ 7 ngày. Ba container chung một log group. Mỗi dòng là một JSON, có `log` (nội dung), `stream` (stdout/stderr), `attrs.svc` (`server`, `web` hoặc `nginx`).

### Kiểm (đợi 2–5 phút)

Tên menu theo giao diện CloudWatch mới (kiểm ngày 2026-12-09). Menu bên trái có hai nhóm **Logs** và **Metrics**.

- **Metrics** → **Classic metrics** → tab **Browse**, region **Singapore**.
  - Mục **Custom namespaces** có ô **CWAgent** với số **3**: RAM, swap và ổ đĩa.
  - Bấm vào **CWAgent**: thấy nhóm `InstanceId` (RAM, swap) và `InstanceId, fstype, path` (ổ đĩa).
- **Logs** → **Log Management** → tab **Log groups**: có `/sip/containers`.
  - Cột **Retention** phải là **1 week**. Nếu là *Never expire* (role không có quyền đặt thời hạn): tick log group → **Actions** → **Edit retention setting** → **1 week** → **Save**. Đừng để *Never expire*, vì log lưu mãi sẽ tốn tiền dần.
- **Logs** → **Log Analytics** (trước đây là *Logs Insights*; nếu có thông báo giới thiệu giao diện mới, bấm **OK**).
  - Ở **Query scope**, bộ lọc **Log group** chọn `/sip/containers`. Hoặc tick log group ở tab **Log groups** rồi bấm **View in Logs Insights**.
  - Ô truy vấn tự thêm dòng đầu `SOURCE "arn:aws:logs:…" START=-1h END=0s |`. **Giữ nguyên** dòng đó (có chứa account ID, đừng chép vào tài liệu), và dán phần sau vào bên dưới:

  ```text
  fields @timestamp, attrs.svc as svc, log
  | filter svc = "server"
  | sort @timestamp desc
  | limit 50
  ```

  - Bấm **Run** (Ctrl+Enter). Phải thấy `Complete: Showing … matched` và các dòng log của server.
  - Đổi `"server"` thành `"nginx"` để xem các request vào, thành `"web"` để xem log Next.js.

## 6.4. Tạo SNS topic để nhận email

CloudWatch gửi email qua **SNS** (dịch vụ gửi thông báo).

1. **Simple Notification Service** → **Topics** → **Create topic**.
   - **Type:** Standard.
   - **Name:** `sip-alerts`.
   - Để nguyên các mục còn lại → **Create topic**.
2. Trong topic vừa tạo → **Create subscription**.
   - **Protocol:** Email.
   - **Endpoint:** email của bạn.
   - **Create subscription**.
3. Mở hộp thư, bấm **Confirm subscription** trong thư từ *AWS Notifications* (có thể nằm trong Spam).
   - Trạng thái subscription phải chuyển từ *Pending confirmation* sang **Confirmed**.

## 6.5. Tạo 4 alarm

Cách chung: CloudWatch → **Alarms** → **All alarms** → **Create alarm**. Trang *Specify metric and conditions* có hai mục chọn trước khi tới nút **Select metric**:

| Mục | Chọn | Các lựa chọn khác (không dùng) |
|---|---|---|
| **Data source**: loại dữ liệu cần theo dõi | **Metrics** (mặc định): alarm theo một số đo CloudWatch | **Logs**: alarm theo kết quả một truy vấn log, chạy truy vấn định kỳ, mỗi lần quét log đều tính vào dung lượng truy vấn. **Alarms**: *composite alarm*, gộp nhiều alarm bằng điều kiện AND/OR, tính phí riêng và không có mức miễn phí |
| **Type**: cách chọn số đo | **Classic** (mặc định): chọn số đo trong danh sách theo namespace (EC2, CWAgent, …) như mô tả dưới đây | **PromQL**: định nghĩa số đo bằng câu truy vấn kiểu Prometheus. Dành cho hệ thống đã gửi số đo dạng Prometheus/OpenTelemetry; dự án này không có |

Cả 4 alarm dưới đây đều để mặc định **Metrics** + **Classic**, rồi bấm **Select metric**. Mỗi alarm ghi: chọn số đo nào, điều kiện gì, làm gì.

Ở mục **Additional configuration** → **Missing data treatment**, luôn chọn **Treat missing data as missing**. Lý do: khi bạn tắt máy để tiết kiệm, mọi số đo ngừng lại; nếu chọn "bad" thì alarm báo động và gửi email vô ích.

### Alarm 1 — `sip-instance-check-reboot`: máy treo thì khởi động lại

- **Số đo:** EC2 → **Per-Instance Metrics** → tìm instance ID → `StatusCheckFailed_Instance`.
- **Statistic:** Maximum. **Period:** 1 minute.
- **Điều kiện:** Static, **Greater/Equal** `1`.
- **Additional configuration:** **Datapoints to alarm** `3` out of `3` (lỗi liên tục 3 phút mới làm, tránh khởi động lại vì một lần chập chờn); missing data như trên.
- **Actions:**
  - **Notification:** *In alarm* → topic `sip-alerts`.
  - **Add EC2 action:** *In alarm* → **Reboot this instance**.
- **Name:** `sip-instance-check-reboot`.

### Alarm 2 — `sip-mem-high`: RAM cao

- **Số đo:** CWAgent → **InstanceId** → `mem_used_percent`.
- **Statistic:** Average. **Period:** 5 minutes.
- **Điều kiện:** **Greater** `85`. Datapoints `1` out of `1`.
- **Actions:** Notification *In alarm* → `sip-alerts`. **Không** gắn EC2 action.
- **Name:** `sip-mem-high`.

### Alarm 3 — `sip-disk-high`: ổ đĩa sắp đầy

- **Số đo:** CWAgent → **InstanceId, fstype, path** → `disk_used_percent` (path `/`).
- **Statistic:** Average. **Period:** 5 minutes.
- **Điều kiện:** **Greater** `80`. Datapoints `1` out of `1`.
- **Actions:** Notification *In alarm* → `sip-alerts`.
- **Name:** `sip-disk-high`.
- Nếu báo: dọn image cũ bằng `docker image prune -f` và `docker builder prune -f` (mỗi lần build để lại layer cũ).

### Alarm 4 — `sip-cpu-credit-low`: CPU credit sắp hết

Máy đang ở chế độ credit **Standard**. Khi hết credit, CPU bị giới hạn ở 20% và hệ thống chạy rất chậm, nhưng không tốn thêm tiền. t3.medium nhận 24 credit mỗi giờ, giữ tối đa 576. Alarm này báo sớm để bạn kịp xem cái gì đang ngốn CPU (thường là `next build` hoặc phân tích CV liên tục).

- **Số đo:** EC2 → **Per-Instance Metrics** → instance ID → `CPUCreditBalance`.
- **Statistic:** Average. **Period:** 5 minutes.
- **Điều kiện:** **Lower** `50`. Datapoints `1` out of `1`.
- **Actions:** Notification *In alarm* → `sip-alerts`.
- **Name:** `sip-cpu-credit-low`.

### Kiểm

Danh sách alarm có đủ 4 cái.

- Trạng thái *Insufficient data* trong vài phút đầu là bình thường; sau đó phải chuyển sang **OK**.
- Riêng `sip-instance-check-reboot` có thể ở *Insufficient data* lâu hơn: status check chỉ có số liệu khi máy đang chạy.

## 6.6. Tạo dashboard `sip-demo`

1. Laptop: mở `infra/cloudwatch/dashboard.json` trong VS Code.
   - **Ctrl+H**: thay `INSTANCE_ID` bằng instance ID ở 6.3 (bấm *Replace All*).
   - **Ctrl+A**, **Ctrl+C**.
   - **Không lưu** file: trong repo giữ chữ `INSTANCE_ID`, không ghi ID thật.
2. CloudWatch → **Dashboards** → **Create dashboard** → tên `sip-demo` → **Create dashboard**. Khi được hỏi thêm widget, bấm **Cancel**.
3. **Actions** → **View/edit source** → xoá hết nội dung có sẵn → dán → **Update** → **Save**.

Dashboard gồm:

- CPU;
- CPU credit;
- RAM và swap (vạch ngưỡng 85%);
- ổ đĩa (vạch ngưỡng 80%);
- mạng;
- status check;
- bảng 50 dòng log gần nhất của cả 3 container.

Nếu ô ổ đĩa trống: CloudWatch → **Metrics** → **Classic metrics** → CWAgent → **InstanceId, fstype, path**, xem `fstype` thật. Nếu khác `ext4` thì sửa trong source của dashboard.

## 6.7. Thử toàn bộ

### Email và EC2 action của alarm

Dùng **CloudShell**: biểu tượng `>_` trên thanh trên cùng của console.

- CloudShell chạy bằng phiên đăng nhập hiện tại, **không cần access key**, và miễn phí.
- Kiểm góc trên phải đang là region Singapore.

Thử email trước (alarm RAM, không có EC2 action):

```bash
aws cloudwatch set-alarm-state --alarm-name sip-mem-high --state-value ALARM --state-reason "Thu email"
```

Vài phút sau phải có email *ALARM: "sip-mem-high"*. Alarm tự quay về OK ở lần đánh giá kế tiếp (khoảng 5 phút).

Thử alarm khởi động lại máy. Lệnh này **khởi động lại máy thật**, web gián đoạn khoảng 1–2 phút, nên chỉ làm khi không ai đang dùng:

```bash
aws cloudwatch set-alarm-state --alarm-name sip-instance-check-reboot --state-value ALARM --state-reason "Thu reboot"
```

**Đạt** khi:

- có email *ALARM: "sip-instance-check-reboot"*;
- SSH bị ngắt;
- 1–2 phút sau SSH lại được;
- `uptime` cho thấy máy vừa khởi động.

Lần thử này cũng thay cho việc chạy `sudo reboot` theo PLAN.

### Hệ thống tự chạy lại sau khi máy khởi động lại

Sau khi máy lên (từ bước thử ở trên, hoặc `sudo reboot`), đợi khoảng 2 phút rồi:

```bash
docker compose -f ~/sip/infra/docker-compose.prod.yaml ps
sudo /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl -a status
```

- Cả 3 container phải **Up**; `server` và `web` phải `(healthy)`.
- Agent phải `running`.
- `https://minhbqinternhub.xyz` đăng nhập được.
- Trên dashboard có số đo mới sau lúc khởi động lại.

---

## Vận hành

| Việc | Cách làm |
|---|---|
| Xem log server lỗi gần đây | **Logs** → **Log Analytics** trên `/sip/containers`: `fields @timestamp, log \| filter attrs.svc = "server" and stream = "stderr" \| sort @timestamp desc \| limit 100` |
| Xem log ngay trên máy | `docker compose -f infra/docker-compose.prod.yaml logs -f --tail 100 server` (vẫn dùng được, agent chỉ đọc thêm file log) |
| Sửa cấu hình agent | Sửa `infra/cloudwatch/amazon-cloudwatch-agent.json` → `git pull` trên EC2 → chạy lại lệnh `fetch-config` ở 6.3 |
| Tạm tắt email báo (ví dụ đang build, RAM cao có chủ đích) | Chọn alarm → **Actions** → **Disable actions**; xong thì **Enable actions** |
| Tắt máy để tiết kiệm | Stop instance như bình thường. Alarm chuyển *Insufficient data*, không gửi email, không reboot |
| Container `unhealthy` mà không tự khởi động lại | `docker compose -f infra/docker-compose.prod.yaml up -d --force-recreate server` |

## Dọn dẹp sau bảo vệ

Làm cùng với mục dọn dẹp ở [`STEP-2-AWS-INFRASTRUCTURE.md`](STEP-2-AWS-INFRASTRUCTURE.md).

- **Xoá 4 alarm** *trước khi* xoá máy. Alarm để lại không tốn nhiều, nhưng gây rối.
- Xoá dashboard `sip-demo`, log group `/sip/containers`, SNS topic `sip-alerts` (xoá topic thì subscription cũng mất).
- Custom metric không xoá được bằng tay. Sau khi máy tắt hẳn, chúng ngừng nhận dữ liệu và không tính phí.

## Lỗi có thể gặp

| Triệu chứng | Nguyên nhân | Cách xử lý |
|---|---|---|
| `amazon-cloudwatch-agent.log` có `NoCredentialProviders` hoặc `AccessDenied` | Máy chưa gắn `sip-ec2-role`, hoặc role thiếu `CloudWatchAgentServerPolicy` | Gắn role (6.3); IAM → Roles → `sip-ec2-role` → kiểm policy. Sau đó chạy `amazon-cloudwatch-agent-ctl -a stop` rồi lại lệnh `fetch-config` |
| Log group có nhưng không có dòng nào | Container chưa được tạo lại sau khi đổi compose, hoặc agent không đọc được file | `up -d` lại (6.3); xem log của agent |
| Log Analytics không có trường `attrs.svc` | Dòng log từ container cũ (trước khi thêm nhãn) | Chỉ các dòng mới có; chạy lại truy vấn sau vài phút |
| Không nhận email alarm | Chưa bấm Confirm subscription | SNS → Subscriptions → nếu *Pending confirmation* thì **Request confirmation** lại, xem cả mục Spam |
| `set-alarm-state` báo `ResourceNotFound` | Sai region trong CloudShell hoặc sai tên alarm | Chuyển region Singapore; `aws cloudwatch describe-alarms --query 'MetricAlarms[].AlarmName'` |
