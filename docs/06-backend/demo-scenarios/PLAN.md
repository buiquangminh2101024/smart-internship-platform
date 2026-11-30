# Kịch bản demo và bộ dữ liệu kiểm chứng (sau buổi demo 30/11/2026)

Theo nhận xét của giáo viên hướng dẫn ở buổi demo 30/11/2026. Phần lớn là **script dữ liệu** trong `apps/server/scripts/`, cộng một chức năng nhỏ cho Admin (nút "Chạy ngay", phần B). **Không** đổi schema.

**Trạng thái: ĐÃ LẬP KẾ HOẠCH (2026-11-30), đã chốt Q1–Q5 (2026-11-30), chờ chủ dự án duyệt plan để code.**

Liên quan: `docs/06-backend/large-demo-data/PLAN.md` (0.1, bộ dữ liệu lớn đang dùng), `docs/06-backend/live-rescore/PLAN.md` (0.6, `simulate-inflow`), `docs/06-backend/job-quality-moderation/PLAN.md` (AD-29). Luật "hệ thống tự duyệt tin theo điểm" **không** làm ở đây, đã ghi vào `FEATURE_BACKLOG.md` mục 2 để làm sau.

## Mục tiêu

Giáo viên chưa chấp nhận buổi demo 30/11 vì chủ yếu là trình bày miệng: bật tự mời mà không thấy mời ai, và không có dữ liệu để kiểm tiêu chí. Yêu cầu cho buổi sau:

1. **Tự đề xuất ứng viên:** giải thích được ngưỡng 80% dựa trên tiêu chí, tham số, trọng số nào. Có tập dữ liệu để kiểm theo ngưỡng và theo số người cần tuyển.
2. **Duyệt tin:** tiêu chí rõ ràng, bắt được từ khoá xấu hoặc spam, nói rõ phương pháp. Có tập tin mẫu cho thấy "tin này không đạt vì…, tin kia đạt". Tin cần cân nhắc phải nằm ở chỗ riêng cho người duyệt.
3. Mọi chức năng 0.2–0.7 phải **thấy chạy ngay trên web**, không để giáo viên chờ cron.

Kết quả mong muốn: trước mỗi buổi demo chỉ cần chạy **một lệnh** để đưa dữ liệu về trạng thái "sẵn sàng". Lúc demo, bấm trên web là thấy kết quả. Có báo cáo số liệu (bảng mong đợi so với thực tế) để đưa vào báo cáo khoá luận.

## Hiện trạng (đọc DB Neon ngày 2026-11-30, chỉ SELECT)

| # | Phát hiện | Hệ quả |
|---|---|---|
| H1 | Có 254 tin `PUBLISHED`, 18 `PENDING`, 94 `EXPIRED`; khoảng 1.500 ứng viên; 137.580 dòng bảng điểm, trong đó 7.938 cặp đạt từ 80 điểm. | Số lượng đủ, không cần seed lại bộ lớn. |
| H2 | Chỉ 1 tin bật tự mời: "[Kiểm 0.5 #2] Thực tập sinh Backend Node.js" (Mây Xanh), chỉ tiêu 1. Ngày 26/11 hệ thống gửi 5 lời mời `AUTO` trong khoảng 5 giây, cả 5 vẫn `PENDING`. | Tự mời có chạy. Tin đã giữ đủ lời mời (chỉ tiêu × hệ số H) nên bật lại không mời thêm, và lúc demo trông như "không hoạt động". Cần tin kịch bản mới, chỉ tiêu lớn, tự mời tắt sẵn. |
| H3 | Lượt 0.4 ngày 12/11 đã xử lý hết đơn tồn (258 tự chuyển, 129 tự đóng). | Không còn đơn "chờ lâu" để demo tự xử lý hồ sơ. Cần tạo đơn có tuổi được chọn trước. |
| H4 | 18 tin `PENDING` đều ở vùng `SUGGEST_APPROVE`; 253/254 tin đang hiển thị chưa có điểm chất lượng. | Không có tin xấu để demo từ chối hoặc "cần xem kỹ". Cần bộ tin kiểm duyệt có nhãn. |
| H5 | 35 tin đang hiển thị hết hạn trong 7 ngày tới, 6 tin đã quá hạn mà vẫn đang hiển thị. | Dữ liệu cũ dần. Trước buổi demo cần dời hạn. |
| H6 | 34/46 công ty để `requiresApproval=false`: tin đăng thẳng, không qua hàng chờ duyệt. | Bộ tin kiểm duyệt phải đăng bằng công ty có `requiresApproval=true` (Q3). |
| H7 | Mỗi lượt cron đã có cách chạy tay bằng script: `process-applications` (8h30, thứ Hai 8h), `job-alerts` (8h), `rescore-match-scores` (3h30). Riêng cron 15 phút (tự mời, chấm lại) không có script, nhưng hai việc này vốn chạy ngay theo sự kiện. Lượt 45 giây chỉ cần chờ thật. | Demo được bằng script, nhưng script chạy ở process riêng nên **không đẩy realtime** (phải tải lại trang), và phải gõ lệnh giữa buổi demo. Đây là lý do có phần B. |
| H8 | Trọng số so khớp hiện dùng `HYBRID_WEIGHTS_V2` (`job-matching.config.ts`): kỹ năng bắt buộc 0,3429; kỹ năng ưu tiên 0,0857; kinh nghiệm 0,1286; học vấn 0,0429; ngữ nghĩa (embedding) 0,4. Ngưỡng tự mời mặc định 80 (`autoOutreachMinScore`). | Đủ để viết phần giải thích ngưỡng 80%. Còn cần bảng điểm thành phần của từng ứng viên mẫu (A3). |
| H9 | `AuditLog.action` là chuỗi (hằng số trong `audit-log.actions.ts`), không phải enum. | Nếu ghi audit cho nút "Chạy ngay" (Q1) thì không cần migration. |

## Phần A — Script dựng kịch bản demo

Script mới `apps/server/scripts/prepare-demo.ts`, lệnh `npm run prepare-demo --workspace=apps/server`. Chạy lại được nhiều lần: mỗi lần xoá dữ liệu kịch bản cũ rồi dựng lại. Tham số dự kiến:

- `--dry-run`: chỉ in sẽ tạo / sửa gì, không ghi.
- `--reset`: chỉ xoá dữ liệu kịch bản.
- `--only <phần>`: chạy một phần, ví dụ `--only quality`.
- `--report`: in và ghi lại báo cáo A3 và A5, không sửa dữ liệu.

Mọi dữ liệu do script tạo đều có dấu để `--reset` nhận ra: tiêu đề tin bắt đầu bằng `[Kịch bản] `, email ứng viên có domain riêng `@demo-scenario.local`. Script không đụng bộ `@match-demo.local` (bộ đánh giá Job Matcher) và không sửa nội dung bộ `@large-demo.local`, trừ việc dời ngày ở A1.

### A1 — Làm mới hạn tin

Dời `expiresAt` của tin demo đang hiển thị ra ít nhất N ngày kể từ hôm chạy (mặc định 21), để không tin nào hết hạn trong tuần demo. Phạm vi dời là Q5.

### A2 — Kịch bản tự mời (0.2, 0.3, 0.6)

- Tạo 3–4 tin `[Kịch bản]` cho Mây Xanh, trải vài vị trí (Backend, Frontend, Data, Marketing). Tin đã duyệt, **tự mời tắt**, chỉ tiêu 5–10, ngưỡng 80. Mỗi tin có sẵn khoảng 15–40 ứng viên đạt từ 80 trong bảng điểm.
- Trước khi dựng, kiểm và in ra: hạn mức tự động còn lại trong ngày của Mây Xanh, tỉ lệ tự động, số ứng viên đã chạm trần 10 lời mời/ngày. Thiếu gì thì báo rõ, để lúc demo không gặp cảnh "bật mà không mời".
- Lúc demo: bật tự mời, sau vài giây thấy "Đang giữ x/y lời mời" và nhãn "Tự động". Cho một ứng viên từ chối thì thấy hệ thống mời bù.

### A3 — Bộ giải thích ngưỡng 80% (tự đề xuất ứng viên)

Với mỗi tin kịch bản ở A2, chọn khoảng 15 ứng viên trải đều các mức: rất hợp (≥ 90), quanh ngưỡng (75–85), thấp (< 60). Báo cáo in cho từng người:

- điểm từng thành phần (kỹ năng bắt buộc, kỹ năng ưu tiên, kinh nghiệm, học vấn, ngữ nghĩa);
- trọng số của từng thành phần (H8) và điểm tổng;
- kết luận "được mời" hoặc "không được mời", kèm lý do.

Báo cáo cũng ghi lại số đo đã có của bộ đánh giá Job Matcher (`docs/06-backend/job-matcher-phase2/eval/`), để trả lời "vì sao chọn các trọng số này". Báo cáo lưu ở `docs/06-backend/demo-scenarios/report-matching.md`.

### A4 — Kịch bản hồ sơ chờ lâu (0.4) và lời mời (0.7)

- Trên các tin kịch bản, tạo đơn với tuổi chọn trước:
  - `PENDING` có điểm cao (sẽ tự chuyển "Đang xem xét");
  - `PENDING` có điểm thấp (vào nhóm đề xuất từ chối);
  - đơn chờ quá 7 ngày (nhận nhắc thứ Hai);
  - đơn trên tin đã đóng với tuổi 1, 15, 31 ngày (để thấy đóng ngay / sau 14 ngày / sau 30 ngày).

  Dùng đúng các hằng số trong `application-automation.config.ts`.
- Tạo 2–3 lời mời `PENDING` cho một ứng viên trưng bày, để demo "nhận lời mời là ứng tuyển" (0.7).

### A5 — Bộ tin kiểm duyệt có nhãn (duyệt tin, AD-29)

- File dữ liệu `apps/server/scripts/data/demo-scenarios/quality-cases.json`, khoảng 80 tin (Q2). Mỗi tin có nội dung, **vùng mong đợi** (`SUGGEST_APPROVE` / `NEEDS_REVIEW` / `SUGGEST_REJECT`), **các mã lỗi mong đợi** và một câu lý do. Bộ tin phủ:
  - tin tốt đầy đủ;
  - thiếu thông tin;
  - mô tả quá ngắn;
  - tiêu đề viết hoa toàn bộ, lặp "!!!!", nhiều emoji;
  - có số điện thoại hoặc email trong nội dung;
  - lương thoả thuận, lương sai, khoảng lương quá rộng;
  - tin thực tập đòi nhiều năm kinh nghiệm;
  - đòi tiền ("phí hồ sơ", "đặt cọc"…);
  - mời qua Zalo / Telegram;
  - "việc nhẹ lương cao";
  - lương thực tập cao bất thường;
  - **các ca dễ bắt nhầm**, như "miễn phí đào tạo", "không thu phí hồ sơ", hay khoảng lương "8.000.000–10.000.000" không phải số điện thoại.
- Tin được gửi duyệt **qua HTTP API** bằng tài khoản nhà tuyển dụng (như `simulate-inflow`), để đi đúng đường chấm thật lúc gửi duyệt. Tin vào hàng chờ `/admin/jobs`, chia theo tab vùng điểm.
- Báo cáo `docs/06-backend/demo-scenarios/report-quality.md`:
  - ma trận nhầm lẫn 3×3 (mong đợi × thực tế);
  - tỉ lệ đúng;
  - danh sách các ca lệch, kèm mã lỗi thực tế.

  Nếu có ca lệch thì chủ dự án quyết định sửa nhãn hay sửa ngưỡng. Sửa ngưỡng thì tăng `QUALITY_SCORE_VERSION`.
- Lúc demo: mở hàng chờ, tab "Đề xuất từ chối" có lý do tự sinh. Mở một tin để thấy bảng sáu tiêu chí và cụm từ bị bắt. Rồi duyệt / từ chối hàng loạt.

### A6 — Kiểm tra trước buổi demo

Cuối mỗi lần chạy, script in **bảng sẵn sàng**: từng kịch bản đạt hay chưa, kèm lý do. Ví dụ "Mây Xanh còn 12 lượt tự mời hôm nay", hay "tin X có 23 ứng viên ≥ 80". Có mục nào chưa đạt thì in cách sửa.

## Phần B — Nút "Chạy ngay" cho Admin (chỉ bật ở môi trường demo)

### Quyết định đã chốt (chủ dự án, 2026-11-30)

| # | Quyết định |
|---|---|
| D1 | Có công tắc môi trường `DEMO_RUN_NOW_ENABLED`, mặc định **tắt**. Khi tắt, API trả 404 và giao diện không hiện nút. Bản chạy thật để tắt. |
| D2 | Thời gian chờ giữa hai lần bấm cùng một lượt chỉnh bằng biến môi trường `DEMO_RUN_NOW_COOLDOWN_SECONDS`, mặc định **60 giây**. Lưu ở Redis theo từng lượt. Đang chạy hoặc đang trong thời gian chờ thì nút mờ, kèm số giây còn lại. |
| D3 | Lượt chấm lại bảng điểm có **cả hai** cách: chấm toàn bộ (như cron 3h30, khoảng 5 phút) và chấm cho một công ty. |
| D4 | Có hộp xác nhận trước khi chạy. Ở môi trường demo giữ chặn email (`DEV_SKIP_EMAIL_SENDING=true`). |
| D5 | **Ghi audit log** mỗi lần bấm (Q1). Action `AUTOMATION_RUN_NOW`, entityType `Automation`, entityId là tên lượt; metadata gồm `companyId` (nếu có), kết quả tóm tắt, thời gian chạy, thành công hay lỗi. Thêm vào một nhóm riêng trong `AUDIT_ACTION_GROUPS` để lọc được trên trang nhật ký. Chỉ ghi khi lượt thật sự chạy (không ghi khi bị chặn bởi công tắc / thời gian chờ / đang chạy). |

### Các lượt có nút

| Lượt | Tương ứng cron | Hàm đang có (kiểm lại ở B0) |
|---|---|---|
| Tự mời ứng viên | 15 phút | `runAutoOutreachCycle` |
| Chấm lại ứng viên đã sửa hồ sơ | 15 phút / 45 giây | lượt của `live-rescore` |
| Tự chuyển "Đang xem xét", tự đóng hồ sơ | 8h30 | `ApplicationAutomationService.autoReview` / `autoClose` |
| Nhắc hồ sơ chờ lâu | Thứ Hai 8h | lượt của `stale-application-reminder` |
| Email gộp job alert, nhắc thêm kỹ năng | 8h | lượt của `job-alerts` |
| Chấm lại bảng điểm (toàn bộ hoặc một công ty) | 3h30 | `runMatchScoreNightly` / hàm của `rescore-match-scores --company` |
| Hết hạn lời mời (tuỳ chọn) | mỗi giờ | `runCandidateOutreachExpirySweep` |

Nút gọi **đúng hàm** mà cron gọi, chạy trong process server. Nhờ vậy khoá chống chạy chồng sẵn có vẫn hiệu lực, và thông báo được đẩy realtime như lúc cron chạy thật.

Lượt "Email gộp job alert" chỉ bấm được khi `DEV_SKIP_EMAIL_SENDING=true` (Q4). Ngược lại nút mờ, kèm lý do "Môi trường này đang gửi email thật".

### Tổ chức code (giữ dễ đọc)

- **Không sửa hàm cron nào.** `runAutoOutreachCycle`, `autoReview`, `runMatchScoreNightly`… giữ nguyên, không thêm cờ "chạy tay" hay lời gọi audit bên trong.
- Mọi phần của nút nằm trong module mới `apps/server/src/modules/automation-run-now/`:
  - `run-now.tasks.ts`: bảng lượt, mỗi dòng gồm nhãn và hàm gọi tới hàm cron có sẵn;
  - `run-now.service.ts`: một hàm `run(task, adminId, options)` làm lần lượt: kiểm công tắc → giữ thời gian chờ (Redis) → gọi lượt → ghi audit → trả kết quả;
  - `run-now.routes.ts`: hai route ở mục API.

  Đăng ký qua composition root `container.ts`.
- Thêm lượt mới chỉ cần thêm một dòng vào bảng lượt. Bỏ audit chỉ cần xoá một lời gọi trong `run-now.service.ts`.

### API dự kiến

- `GET /admin/automation/run-now`: danh sách lượt; với mỗi lượt có trạng thái (rảnh / đang chạy / còn chờ N giây) và kết quả lần chạy gần nhất. Khi `DEMO_RUN_NOW_ENABLED` tắt thì trả 404.
- `POST /admin/automation/run-now/:task` (body tuỳ chọn `{ companyId }` cho lượt chấm lại một công ty):
  - trả 202 kèm kết quả tóm tắt khi chạy xong;
  - trả 429 kèm số giây còn chờ nếu đang trong thời gian chờ;
  - trả 409 nếu lượt đó đang chạy.

  Chỉ Admin gọi được.

### Giao diện

Thêm khối "Chạy ngay (môi trường demo)" vào thẻ "Hệ thống tự động" (`AutomationStatusPanel`) ở dashboard Admin. Mỗi lượt một nút, có hộp xác nhận. Lượt chấm lại có ô chọn công ty. Chạy xong hiện kết quả tóm tắt, ví dụ "Đã chuyển 12 hồ sơ, đóng 3". Theo quy ước `sip-ui`.

### Ghi chép kiến trúc

Thêm endpoint vận hành chỉ bật theo môi trường là thay đổi nhỏ, nhưng là loại endpoint mới. Ghi một mục AD ngắn (AD-34) trong `docs/02-architecture/ARCHITECTURE_DECISIONS.md` trước khi code.

## Câu hỏi đã chốt (chủ dự án, 2026-11-30, theo đề xuất)

| # | Câu hỏi | Quyết định |
|---|---|---|
| Q1 | Nút "Chạy ngay" có ghi audit log không? | **Có** (D5). Audit chỉ ghi ở `run-now.service.ts`, không chạm hàm cron (mục "Tổ chức code"). Lợi hại đã cân nhắc ở mục bên dưới. |
| Q2 | Bộ tin kiểm duyệt bao nhiêu tin? | **~80**: mỗi nhóm lỗi 4–6 tin, khoảng 20 tin tốt, khoảng 10 ca dễ bắt nhầm. |
| Q3 | Bộ tin kiểm duyệt đăng bằng công ty nào? | **Hai công ty demo có `requiresApproval=true` và có lịch sử tin được duyệt**, để tiêu chí "uy tín công ty" không làm lệch kết quả; thêm **1 công ty mới, chưa có lịch sử** để demo tiêu chí 6. B0 chọn cụ thể công ty. |
| Q4 | Có cho nút chạy lượt email gộp 8h không? | **Có, chỉ khi `DEV_SKIP_EMAIL_SENDING=true`**; ngược lại nút mờ kèm lý do. |
| Q5 | A1 dời hạn tin nào? | **Mọi tin `@large-demo.local` đang hiển thị** (khoảng 254 tin; chỉ đổi `expiresAt`, không đổi nội dung). |

### Q1 — Lợi hại đã cân nhắc khi chốt ghi audit log

Lợi:

- Biết ai bấm, lúc nào, kết quả bao nhiêu. Khi có hồ sơ bị đóng hay email gửi bất thường thì truy được là do cron hay do người bấm.
- Nếu tài khoản Admin bị lộ, nhật ký cho thấy việc bị lạm dụng.
- Khớp với nguyên tắc đang dùng: mọi thao tác Admin làm thay đổi dữ liệu đều ghi audit log (duyệt tin, khoá tài khoản, gộp kỹ năng…). Trả lời được nếu hội đồng hỏi.
- Rẻ: `action` là chuỗi (H9), không cần migration; trang nhật ký Admin có sẵn để xem.

Hại:

- Chức năng chỉ bật ở môi trường demo. Ở bản chạy thật công tắc tắt, nên audit gần như không bao giờ có dòng nào. Giá trị thật chủ yếu nằm ở môi trường demo.
- Thêm khoảng 0,5 giờ công: hằng số action, nhóm hiển thị trên trang nhật ký, test.
- Lúc demo bấm nhiều lần thì nhật ký có thêm các dòng "chạy tay", lẫn với thao tác thật. Lọc theo nhóm được, nhưng nhìn rối hơn.
- Các dòng thay đổi do chính lượt chạy tạo ra (hồ sơ đổi trạng thái, thông báo) đã có dấu vết riêng ("Hệ thống tự chuyển"). Audit chỉ thêm thông tin "ai kích hoạt".

## Phần 3 — Các bước thực hiện

1. **B0 — Kiểm (chỉ đọc):** hệ số H và tỉ lệ tự động của Mây Xanh; hàm đầu vào của từng cron và lượt nào hỗ trợ theo công ty; cách lấy điểm thành phần cho A3 (hàm của `job-matching` hoặc `eval-job-matching.ts`); công ty ứng viên cho Q3.
2. **A — Script:** A1 → A2 → A4 → A6, rồi A5 (viết `quality-cases.json` theo đợt, chủ dự án rà), rồi A3. Chạy `--dry-run` trước, chạy thật sau khi chủ dự án đồng ý (ghi lên Neon).
3. **Báo cáo:** chạy `--report`, chủ dự án xem các ca lệch ở A5 và chốt sửa nhãn hay sửa ngưỡng.
4. **B — Nút "Chạy ngay":** AD-34 → backend (module `automation-run-now`: bảng lượt, công tắc, cooldown Redis, audit `AUTOMATION_RUN_NOW`) → frontend → unit test:
   - công tắc tắt thì trả 404;
   - đang trong thời gian chờ thì trả 429;
   - đang chạy thì trả 409;
   - email gộp bị chặn khi không bật `DEV_SKIP_EMAIL_SENDING`;
   - chạy xong có đúng một dòng audit, còn bị chặn thì không có dòng nào.
5. **Kịch bản demo:** `docs/06-backend/demo-scenarios/DEMO_SCRIPT.md` ghi thứ tự thao tác cho từng mục 0.2–0.7 và duyệt tin: chạy lệnh / bấm gì, chờ bao lâu, thấy gì, nói gì.
6. **Kiểm tổng qua gateway 8080:** chủ dự án chạy server, đi hết kịch bản một lượt.
7. **Tài liệu:** cập nhật `FEATURE_BACKLOG.md`, `PROJECT_STATUS.md`.

Ước lượng: phần A ~1,5–2 ngày (phần lớn là viết bộ tin kiểm duyệt), phần B ~0,5–1 ngày, kịch bản và kiểm tổng ~0,5 ngày.

## Ngoài phạm vi

- Luật hệ thống tự duyệt tin theo điểm (đã ghi trong `FEATURE_BACKLOG.md`, làm sau khi có báo cáo A5).
- Kiểm tra hình ảnh trong tin.
- Đổi trọng số so khớp hoặc ngưỡng chất lượng, trừ khi báo cáo A3 / A5 cho thấy cần và chủ dự án đồng ý.

## Phần 4 — Ghi chú của chủ dự án

(để trống)
