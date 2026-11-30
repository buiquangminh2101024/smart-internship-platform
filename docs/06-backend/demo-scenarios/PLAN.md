# Kịch bản demo và bộ dữ liệu kiểm chứng (sau buổi demo 30/11/2026)

Theo nhận xét của giáo viên hướng dẫn ở buổi demo 30/11/2026. Phần lớn là **script dữ liệu** trong `apps/server/scripts/`, cộng một chức năng nhỏ cho Admin (nút "Chạy ngay", phần B). **Không** đổi schema.

**Trạng thái: ĐÃ LẬP KẾ HOẠCH (2026-11-30), đã chốt Q1–Q5 (2026-11-30), xong B0 (2026-11-30, xem "Kết quả B0"). Script `prepare-demo.ts`: A1, A2, A4, A6 đã chạy thật trên Neon (2026-11-30, bảng sẵn sàng đạt). A3 xong, đã sinh `report-matching.md`. A5 đã gửi thật 81/81 tin (2026-11-30), đã sinh `report-quality.md`: đúng vùng 58/81, bắt đủ mã 81/81; chờ chủ dự án chốt sửa nhãn hay sửa bộ chấm (xem "Kết quả A5").**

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
- **Đã chốt lúc viết script (2026-11-30):**
  - Tạo tin `[Kịch bản]` mới, không bật tự mời trên tin cũ. Mỗi tin chép nội dung, kỹ năng và ngành của tin demo lớn có nhiều ứng viên ≥ 80 nhất theo mẫu tiêu đề (Backend / Frontend / Data / Marketing). Script chấm bảng điểm của tin ngay, bằng cùng hàm với job đêm.
  - Chỉ tiêu là **4 / 3 / 2 / 2**, không phải 5–10: bốn tin dùng chung 68 lượt tự động/ngày của Mây Xanh, và (4 + 3 + 2 + 2) × H 6 = 66 lời mời, nên bật cả bốn tin cùng lúc vẫn đủ lượt.
  - Tin, đơn và lời mời ghi thẳng bằng Prisma, nên không tạo job alert hay thông báo. Lời mời 0.7 đặt ngày gửi là hôm qua, để không chiếm hạn mức và trần 10 lời mời/ngày của hôm nay.

### A3 — Bộ giải thích ngưỡng 80% (tự đề xuất ứng viên)

Với mỗi tin kịch bản ở A2, chọn khoảng 15 ứng viên trải đều các mức: rất hợp (≥ 90), quanh ngưỡng (75–85), thấp (< 60). Báo cáo in cho từng người:

- điểm từng thành phần (kỹ năng bắt buộc, kỹ năng ưu tiên, kinh nghiệm, học vấn, ngữ nghĩa);
- trọng số của từng thành phần (H8) và điểm tổng;
- kết luận "được mời" hoặc "không được mời", kèm lý do.

Báo cáo cũng ghi lại số đo đã có của bộ đánh giá Job Matcher (`docs/06-backend/job-matcher-phase2/eval/`), để trả lời "vì sao chọn các trọng số này". Báo cáo lưu ở `docs/06-backend/demo-scenarios/report-matching.md`.

Cách lấy điểm thành phần: không chạy lại bộ đánh giá, không đổi trọng số hay ngưỡng. Script dùng đúng hàm chấm điểm của hệ thống (`ScoringJobMatcher` với `HYBRID_WEIGHTS_V2`, `SEMANTIC_CALIBRATION`), dựng đầu vào bằng các loader như `eval-job-matching.ts` (xem "Kết quả B0"), rồi in `MatchResult.components` và `notes`.

#### A3b — Kiểm ngưỡng 80 trên bộ nhãn có sẵn

Ngưỡng 80 (`autoOutreachMinScore`) là lựa chọn của chủ dự án ở AD-23. Bộ đánh giá trước đây chỉnh **trọng số** và tính đúng/sai theo mốc ≥ 70, **chưa kiểm mốc 80**. Phần này bổ sung bằng chứng cho ngưỡng.

- **Dữ liệu:** 64 cặp ứng viên–tin có nhãn GOOD / PARTIAL / POOR (`job-matcher-phase2/eval/labels.json`, dữ liệu từ `seed-match-demo`). Chấm bằng **code hiện tại** (hybrid-v2, kèm yêu cầu xác nhận của GĐ3), không dùng số cũ trong `eval-results.md`. Tái dùng phần dựng dữ liệu của `eval-job-matching.ts`, không sửa file đó.
- **Bảng in ra**, với ngưỡng 50 / 60 / 70 / 80 / 90:
  - số cặp đạt ngưỡng ("được mời");
  - độ chính xác: trong số được mời, bao nhiêu là GOOD;
  - độ phủ: trong mọi cặp GOOD, bao nhiêu được mời;
  - số cặp PARTIAL và POOR bị mời nhầm.
- **Danh sách ca lệch ở mốc 80:** cặp GOOD dưới 80 (bị sót) và cặp không phải GOOD từ 80 trở lên (mời nhầm), kèm điểm thành phần, để giải thích vì sao lệch.
- **Số đếm tay để đối chiếu** (điểm GĐ2, chưa phải code hiện tại):

  | Ngưỡng | Được mời | Độ chính xác | Độ phủ (trên 12 GOOD) | POOR bị mời |
  |---|---|---|---|---|
  | 60 | 15 | 73% | 92% | 0 |
  | 70 | 12 | 83% | 83% | 0 |
  | 80 | 9 | 89% | 67% | 0 |
  | 90 | 7 | 100% | 58% | 0 |

- **Lập luận khi trình bày:** tự mời gửi lời mời thật mà không có người duyệt, nên ưu tiên độ chính xác hơn độ phủ. 80 giữ độ chính xác gần 90% mà không mời nhầm POOR. 90 sót gần một nửa số người hợp. Ngưỡng sửa được theo từng tin, công ty cần nhiều ứng viên có thể hạ xuống 70.
- **Hạn chế ghi rõ trong báo cáo:**
  - cỡ mẫu nhỏ (64 cặp, 12 GOOD);
  - nhãn do người thiết kế dữ liệu tự gán;
  - dữ liệu do LLM sinh.

  Kết luận chỉ là "80 hợp lý trên dữ liệu đang có", **không** nói là ngưỡng tối ưu.
- **Ghi vào** mục riêng của `report-matching.md`, chạy cùng `--report`. Script chỉ đọc, ngoại trừ vector embedding bị thiếu được lưu vào bảng embedding như khi có người xem điểm, giống `eval-job-matching.ts`.
- **Điều kiện:** dữ liệu `@match-demo.local` (công ty "Công ty Demo Job Matcher") vẫn còn trên Neon. Nếu đã bị xoá thì báo chủ dự án, **không tự seed lại**.
- **Kết quả lần chạy đầu (2026-11-30, code hiện tại, 64 cặp, 12 GOOD):**

  | Ngưỡng | Được mời | GOOD | Mời nhầm (PARTIAL + POOR) | Độ chính xác | Độ phủ |
  |---|---|---|---|---|---|
  | 70 | 14 | 12 | 2 + 0 | 86% | 100% |
  | 80 | 11 | 10 | 1 + 0 | 91% | 83% |
  | 90 | 9 | 9 | 0 + 0 | 100% | 75% |

  Code hiện tại cho điểm cao hơn bảng đếm tay ở trên (điểm GĐ2). So với mốc 70, mốc 80 chỉ bớt 1 lời mời nhầm nhưng sót thêm 2 GOOD. Vì vậy bằng chứng cho 80 so với 70 là **yếu**: hai mốc gần như ngang nhau, và 80 chỉ đứng được nhờ lập luận "ưu tiên độ chính xác". Chủ dự án quyết định giữ 80 hay hạ mặc định xuống 70. Nếu hạ thì đó là đổi hành vi, cần ghi vào AD-23.
- Code ở `apps/server/scripts/lib/demo-scenarios/matching-report.ts`. Câu "Đọc bảng" trong báo cáo được sinh từ số của bảng, không viết sẵn kết luận.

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
- **Đã chốt lúc viết (2026-11-30):**
  - Bộ tin có **81 tin**, mỗi tin là một tin mẫu tốt cộng phần sửa. Vùng mong đợi gán theo phán đoán của người duyệt, không suy ra từ bộ chấm:
    - 20 tin tốt;
    - 51 tin lỗi chia 11 nhóm;
    - 10 ca dễ bắt nhầm. Trong số này có vài ca mình **cố ý** đưa vào vì đoán bộ chấm sẽ bắt nhầm: "lệ phí … do công ty chi trả" (từ phủ định nằm sau từ khoá), "quản lý kênh Zalo OA", "trả lời inbox fanpage", mã số thuế 10 số bắt đầu bằng 0.
  - Không có ca "lương tối thiểu > tối đa": API từ chối ngay lúc tạo tin, nên bộ chấm không bao giờ thấy loại tin này (`SALARY_INVALID`). Tiêu đề quá ngắn cũng không thử được, vì tiền tố `[Kịch bản] ` đã đủ 10 ký tự.
  - Công ty chưa có lịch sử: "Công ty TNHH Công nghệ Sao Mai", tài khoản `ntd-kiem-duyet@demo-scenario.local`, mật khẩu như bộ demo lớn. Script tạo bằng Prisma và `--reset` xoá cả công ty lẫn gói.
  - Tin A5 được nối với ca theo cặp (công ty, tiêu đề), vì có tiêu đề trùng với tin A2 của Mây Xanh.
  - Code ở `apps/server/scripts/lib/demo-scenarios/quality-cases.ts`. `--only quality` cần server, lần chạy đủ thì bỏ qua A5 khi server tắt.
- **Kết quả A5 (2026-11-30, `report-quality.md`):**
  - Đúng vùng 58/81 (72%). Bộ chấm **bắt đủ mã lỗi** mong đợi ở cả 81/81 tin: phần phát hiện tốt, phần lệch nằm ở **mức trừ**.
  - 20/20 tin tốt được đề xuất duyệt; 6/6 tin đòi tiền và 5/5 tin kéo ra Zalo/Telegram bị đề xuất từ chối.
  - 17/24 tin mong đợi "Cần xem kỹ" lại được **đề xuất duyệt** (điểm 88–98): một lỗi mềm (viết hoa, emoji, số điện thoại trong mô tả, hứa thu nhập khủng, thực tập đòi kinh nghiệm) chỉ trừ vài điểm tổng, không kéo được xuống dưới 80.
  - 2 tin mong đợi từ chối lại được đề xuất duyệt: S03 (một dòng mô tả, không yêu cầu, 87 điểm) và T03 ("kiếm tiền online" không rõ việc, 92 điểm).
  - 3 ca dễ bắt nhầm bị bắt nhầm đúng như dự đoán: K06 (phủ định đứng sau từ khoá ⇒ đề xuất từ chối), K07/K08 (Zalo/inbox là nội dung công việc ⇒ cần xem kỹ).
  - Việc chủ dự án chốt: (1) giữ bộ chấm và sửa nhãn, hay (2) sửa bộ chấm (mức trừ lỗi mềm, luật "mã rủi ro bất kỳ ⇒ ít nhất Cần xem kỹ", phủ định sau từ khoá) rồi tăng `QUALITY_SCORE_VERSION`. Nếu định cho hệ thống tự duyệt tin theo điểm thì nên sửa trước, vì T03 hiện được 92 điểm.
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

## Kết quả B0 (2026-11-30, chỉ đọc code và SELECT trên Neon)

### Mây Xanh (A2)

- Gói **Doanh nghiệp** đang ACTIVE tới 27/02/2027: hạn mức 86 lời mời/ngày, **H = 6**, tỉ lệ tự động 80% ⇒ tối đa **68 lời mời tự động/ngày**. Hôm nay chưa dùng lời mời nào. Số tin trong kỳ gói: 0/100.
- Tin đang bật tự mời `[Kiểm 0.5 #2]`: mục tiêu 1 ⇒ giữ 1 × 6 = 6 lời mời; đang có 5 PENDING ⇒ còn thiếu 1, có 16 ứng viên ≥ 80, không có dấu "hết ứng viên". Lượt kế tiếp sẽ mời thêm đúng 1 người rồi dừng. Đây là lý do "bật mà không thấy mời": mục tiêu 1 thì hồ sơ gửi ra rất ít, và phải chờ cron 15 phút.
- ⇒ A2 đặt mục tiêu 5–10 (giữ 30–60 lời mời), dư sức trong 68 lượt/ngày. Chọn tin có nhiều ứng viên ≥ 80: "Data Analyst Intern" (49), "Thực tập sinh Backend Node.js (Demo)" (44), "[Mô phỏng] Thực tập sinh Lập trình Java Spring Boot" (42) — chưa có lời mời nào. Script tạo tin `[Kịch bản]` mới hay dùng lại các tin này sẽ chốt lúc viết A2 (tin mới phải chấm điểm xong mới mời được).

### Hàm của từng lượt (phần B)

| Lượt | Hàm gọi | Theo công ty? | Chống chạy chồng sẵn có |
|---|---|---|---|
| Tự mời | `runAutoOutreachCycle(deps)`, hoặc `autoOutreachService.runForCompany(companyId, deadline)` | có (`runForCompany`) | khoá Redis theo công ty (`autoOutreachRunStore.tryLock`) ⇒ LOCKED. Cờ `running` của cron nằm trong closure, nút không dùng được ⇒ nút dựa vào khoá theo công ty và khoá "đang chạy" của run-now |
| Chấm lại ứng viên đã sửa | `liveRescoreService.drain("cron")` | không | cờ `running` (singleton) ⇒ BUSY |
| Tự chuyển / tự đóng hồ sơ | `applicationAutomationService.runDaily({ companyId? })` | có | cờ `dailyRunning` (singleton) ⇒ LOCKED |
| Nhắc hồ sơ chờ lâu | `applicationAutomationService.runWeeklyReminder({ companyId? })` | có | cờ `weeklyRunning` ⇒ LOCKED |
| Email gộp job alert | `jobAlertService.runDaily()` | không | cờ `dailyRunning` ⇒ LOCKED |
| Chấm lại bảng điểm toàn bộ | `runMatchScoreNightly(deps)` (+ `matchScoreRunStore.saveNightly` như cron) | — | `rescoreAll` trả LOCKED |
| Chấm lại một công ty | `matchScoreService.rescoreAll({ companyId, budgetMs })` (như script `--company`) | có | cùng cờ `allRunning` |
| Hết hạn lời mời | `runCandidateOutreachExpirySweep(repo, logger)` | không | không cần (một câu UPDATE) |

- Mọi service trên đều đăng ký **singleton** ⇒ nút trong process server dùng chung cờ với cron. Kết quả LOCKED/BUSY trả về 409.
- `DEV_SKIP_EMAIL_SENDING=true` trong `.env` hiện tại ⇒ lượt email gộp bấm được ở môi trường demo.
- Audit: `AuditActionGroup` nằm trong `packages/shared-types` (6 nhóm). Thêm nhóm `AUTOMATION` phải sửa shared-types, `audit-log.actions.ts`, nhãn ở `apps/web/src/lib/audit-activity.ts` và `ActivityLegendDialog.tsx`, cùng `AuditEntityType` thêm `"Automation"`. Code cũ có ghi chú "không thêm nhóm thứ 7" cho báo cáo tin; với lượt tự động không có nhóm cũ nào hợp nên vẫn giữ D5 (nhóm riêng).

### Điểm thành phần cho A3

- Bảng `job_candidate_match_scores` chỉ lưu điểm tổng, **không** lưu điểm thành phần.
- Lấy điểm thành phần bằng đúng cách `eval-job-matching.ts` làm: `CandidateMatchProfileLoader.loadMany` + `JobMatchProfileLoader.load` + cosine từ `MatchEmbeddingService`, chấm bằng `new ScoringJobMatcher(HYBRID_WEIGHTS_V2, SEMANTIC_CALIBRATION)`. `MatchResult.components` có điểm và trọng số từng phần, `notes` có câu giải thích tiếng Việt.
- Trên giao diện Employer đã có `GET /employer/applications/:id/match` (chi tiết điểm của hồ sơ đã ứng tuyển) để chỉ trực tiếp khi demo.

### Công ty cho bộ tin kiểm duyệt (Q3, A5)

- Hai công ty có lịch sử (đều `requiresApproval=true`, VERIFIED, gói Doanh nghiệp, 0/100 tin trong kỳ, không có báo cáo đang mở, không bị thu hồi):
  - **Thanh toán Tia Chớp** (`clargedemocomptiachoppay`): 13 lần gửi, 11 duyệt, 1 từ chối.
  - **Quảng cáo Tầm Nhìn Mới** (`clargedemocomptamnhinmoi`): 10 lần gửi, 10 duyệt, 0 từ chối.
- **Không có** công ty nào chưa từng có tin được duyệt ⇒ A5 phải **tạo mới** một công ty `@demo-scenario.local` (VERIFIED, `requiresApproval=true`, gói Doanh nghiệp ACTIVE) để demo tiêu chí 6 "Công ty chưa có tin nào được duyệt".
- Lưu ý: tiêu chí 6 đếm **mọi** lần gửi/từ chối của công ty. Nếu Admin từ chối nhiều tin A5 của Tia Chớp / Tầm Nhìn Mới thì tỉ lệ từ chối tăng (ngưỡng ≥ 4 lần gửi và ≥ 50% bị từ chối) và điểm các tin sau bị kéo xuống. Nên chia ca "đáng từ chối" đều cho hai công ty và chạy lại `--report` khi cần, hoặc `--reset` trước buổi demo.
- Hạn mức đăng tin tính theo **số tin tạo trong kỳ gói** (`createdAt` trong kỳ), mỗi công ty 100 ⇒ ~40 tin mỗi công ty là đủ chỗ.

## Ngoài phạm vi

- Luật hệ thống tự duyệt tin theo điểm (đã ghi trong `FEATURE_BACKLOG.md`, làm sau khi có báo cáo A5).
- Kiểm tra hình ảnh trong tin.
- Đổi trọng số so khớp hoặc ngưỡng chất lượng, trừ khi báo cáo A3 / A5 cho thấy cần và chủ dự án đồng ý.

## Phần 4 — Ghi chú của chủ dự án

(để trống)
