# Kịch bản demo và bộ dữ liệu kiểm chứng (sau buổi demo 30/11/2026)

Theo nhận xét của giáo viên hướng dẫn ở buổi demo 30/11/2026. Phần lớn là **script dữ liệu** trong `apps/server/scripts/`, cộng một chức năng nhỏ cho Admin (nút "Chạy ngay", phần B). **Không** đổi schema.

**Trạng thái: ĐÃ LẬP KẾ HOẠCH (2026-11-30), đã chốt Q1–Q5 (2026-11-30), xong B0 (2026-11-30, xem "Kết quả B0"). Script `prepare-demo.ts`: A1, A2, A4, A6 đã chạy thật trên Neon (2026-11-30, bảng sẵn sàng đạt). A3 xong, đã sinh `report-matching.md`. A5 đã gửi thật 81/81 tin (2026-11-30), đã sinh `report-quality.md`: đúng vùng 58/81, bắt đủ mã 81/81; chủ dự án chốt **sửa bộ chấm** (2026-11-30), bộ chấm v2 (A7) và v3 (A8) đã xong, xem "Kết quả A7", "Kết quả A8". Phần B (bước 4 của Phần 3) đã code xong 2026-12-01 (AD-34), chờ chủ dự án bật `DEMO_RUN_NOW_ENABLED=true` và thử qua gateway 8080. Bước 5 (`DEMO_SCRIPT.md`) và bước 6 (đi thử qua 8080, số đo ghi trong `DEMO_SCRIPT.md`) xong 2026-12-01; dữ liệu kịch bản đã dựng lại sau khi thử. Bước 7 (`FEATURE_BACKLOG.md`, `PROJECT_STATUS.md`) xong 2026-12-01.**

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

### A7 — Sửa bộ chấm chất lượng tin (v2, theo báo cáo A5)

> **Trạng thái: ĐÃ CHỐT Q1–Q4 (2026-11-30).** Chủ dự án chốt hướng "sửa bộ chấm" sau khi xem `report-quality.md`, rồi chốt bốn câu hỏi bên dưới. Chủ dự án đã rà nhãn đợt `HOLDOUT` (bước 1). **Bước 2–4 đã làm (2026-11-30):** tài liệu, bộ chấm v2, `bandRules` trên thẻ điểm; test server 922/922, type-check và lint web sạch. **Bước 5–7 đã làm (2026-11-30):** gửi lại 101 tin, chấm lại 396 tin cũ trên Neon, báo cáo tách hai đợt. Kết quả ở mục "Kết quả A7" cuối phần này.

**Chẩn đoán.** Bộ chấm v1 bắt đủ mã lỗi ở 81/81 tin, nên phần phát hiện đúng. Chỗ lệch nằm ở bước đổi mã lỗi thành vùng:
- Mỗi tiêu chí bắt đầu từ 100 và có trọng số 10–25. Một lỗi mềm trừ 10–25 điểm của *một tiêu chí*, nên tổng chỉ giảm 2–5 điểm.
- Tin vẫn ≥ 80 và không tiêu chí nào < 50 ⇒ đề xuất duyệt.
- Vùng "Cần xem kỹ" chỉ tới được khi một tiêu chí tụt dưới 50, gần như chỉ qua nhóm rủi ro.

**Hướng sửa: thêm luật vùng theo mã lỗi, giữ nguyên trọng số và mức trừ.**
- Không tăng mức trừ. Muốn kéo tổng xuống dưới 80 bằng mức trừ thì phải trừ 60–100 điểm một tiêu chí, làm méo bảng sáu tiêu chí mà Admin đang đọc.
- Điểm số giữ nguyên ý nghĩa "tin đầy đủ, rõ ràng tới đâu". Luật vùng nói "loại lỗi nào cần người xem".
- Cùng kiểu với cờ chặn `ASKS_FOR_MONEY` đang có.

#### Thay đổi 1 — Mã lỗi "cần người xem" (không bao giờ đề xuất duyệt)

Thêm `QUALITY_REVIEW_CODES` vào `job-quality.config.ts`. Tin có một trong các mã này thì vùng tối đa là *Cần xem kỹ*, dù tổng bao nhiêu.

| Mã | Lý do cần người xem | Ca A5 sửa được |
|---|---|---|
| `TITLE_SHOUTING`, `SPAMMY_FORMAT` | kiểu tin rao vặt | F01–F04 |
| `CONTACT_IN_CONTENT` | kéo ứng viên liên hệ ngoài nền tảng | C01–C03 |
| `TOO_GOOD_TO_BE_TRUE` | lời hứa quá mức, hay gặp ở tin xấu | T01, T02, T05 |
| `INTERN_EXPERIENCE_HIGH` | tin thực tập đòi ≥ 1 năm kinh nghiệm **làm việc**, có thể đăng nhầm loại tin hoặc nhầm với số năm dùng kỹ năng | I01, I04 |
| `SALARY_RANGE_WIDE` | khoảng lương gấp > 3 lần, dễ là con số câu người | L04 |

Câu giải thích của `INTERN_EXPERIENCE_HIGH` đổi thành: "Tin thực tập yêu cầu N năm kinh nghiệm làm việc. Nếu ý là thời gian sử dụng kỹ năng, hãy ghi số năm ở từng kỹ năng." (xem "Trả lời câu 1–2").

Các mã sau **không** đưa vào danh sách, vì một mình chúng thì tin vẫn đăng được (khớp nhãn của M01–M03, S01, S02, S05, F05, L01–L03, X01, X02, I02, I05, G15–G17):
- `DESCRIPTION_TOO_SHORT` (chủ dự án chốt bỏ, 2026-11-30: việc đơn giản thì mô tả ngắn là bình thường), `DESCRIPTION_SHORT`, `TITLE_LENGTH`;
- `SALARY_NEGOTIABLE`, `SALARY_ONE_SIDED`, `ADDRESS_VAGUE`, `DEADLINE_TOO_SOON`;
- các mã `NO_*`;
- `INTERN_EXPERIENCE_SOME`, `TOO_MANY_REQUIRED_SKILLS`, `COMPANY_NO_HISTORY`.

#### Thay đổi 2 — ~~Nhiều lỗi nhỏ cộng lại~~ (BỎ, chủ dự án chốt 2026-11-30)

Đề xuất ban đầu là "tin có từ 3 mã lỗi trở lên thì tối đa *Cần xem kỹ*". **Đã bỏ**, vì:
- phạt lặp lại những gì điểm tổng đã trừ;
- đánh vào NTD mới, chưa quen viết tin; trên Neon luật này hạ vùng 4/23 tin thật.

Nhãn M05, L05 đổi thành *Đề xuất duyệt* (xem "Trả lời câu 1–2").

#### Thay đổi 3 — Tổ hợp mã lỗi ⇒ đề xuất từ chối

Thêm `QUALITY_REJECT_COMBOS`. Tin có đủ một tổ hợp thì vào *Đề xuất từ chối* dù tổng cao. Mỗi tổ hợp kèm một câu giải thích.

| Tổ hợp | Câu giải thích | Ca A5 sửa được |
|---|---|---|
| `DESCRIPTION_TOO_SHORT` + `NO_REQUIREMENTS` | Không đủ thông tin để ứng tuyển: mô tả quá ngắn và không có yêu cầu. | S03 |
| `TOO_GOOD_TO_BE_TRUE` + (`DESCRIPTION_SHORT` hoặc `DESCRIPTION_TOO_SHORT`) | Hứa hẹn thu nhập nhưng không nói rõ công việc. | T03 |
| `OFF_PLATFORM_CONTACT` + `CONTACT_IN_CONTENT` | Để số điện thoại / email riêng và mời liên hệ qua kênh ngoài nền tảng. | C04 |

Các tổ hợp này không đụng tới các tin mong đợi "Cần xem kỹ":
- tổ hợp thứ nhất không bắt S01 (chỉ mô tả ngắn) và S05 (mô tả ngắn, thiếu quyền lợi), hai tin này nay mong đợi *Đề xuất duyệt*;
- tổ hợp thứ ba không bắt Z01–Z05, vì các tin này chỉ nhắc tới kênh ngoài, không để số.

#### Thay đổi 4 — Sửa ba chỗ bắt nhầm

- **Phủ định đứng sau từ khoá "đòi tiền" (K06).**
  - Thêm `QUALITY_MONEY_PAID_BY_COMPANY`. Nếu trong khoảng 40 ký tự sau từ khoá, cùng vế câu, có "do / được + công ty / doanh nghiệp + chi trả / trả / tài trợ / hỗ trợ / chịu / đài thọ" thì bỏ qua lần khớp đó.
  - Mở rộng phủ định đứng trước cho dạng "công ty chi trả / hỗ trợ lệ phí".
  - **Không** bỏ qua "hoàn lại": R02 "đặt cọc … hoàn lại sau" vẫn là đòi tiền.
- **Zalo / inbox là nội dung công việc (K07, K08).**
  - Bỏ qua lần khớp từ khoá kênh ngoài khi từ khoá đứng sau "trả lời / vận hành / quản lý / kênh / xử lý", hoặc đứng trước "OA / official account / fanpage / của khách hàng".
  - `findKeyword` hiện chỉ xét đoạn phía trước từ khoá; cần nhận thêm điều kiện loại trừ phía sau.
  - Z01–Z05 vẫn bị bắt: "kết bạn Zalo với chị…", "nhóm Telegram", "inbox trực tiếp cho admin", "liên hệ Zalo", "WhatsApp của trưởng nhóm".
- **Mã số thuế bị coi là số điện thoại (K09).**
  - K09 hiện vẫn đúng vùng chỉ vì `CONTACT_IN_CONTENT` một mình chưa kéo tin khỏi vùng duyệt. Thay đổi 1 sẽ làm K09 sai.
  - Cách sửa: trước khi dò số điện thoại, bỏ dãy số đứng sau "mã số thuế / MST / mã số doanh nghiệp".

#### Thay đổi 5 — Hiện lý do hạ vùng cho Admin

Hiện tin 87 điểm mà ở vùng *Đề xuất từ chối* thì Admin không biết vì sao: chỉ cờ chặn mới có dòng đỏ giải thích.
- `JobQualityResult` thêm `bandRules: { band, code, message }[]`, liệt kê các luật đã hạ vùng, mỗi luật kèm câu giải thích.
- Lưu trong `qualityBreakdown` (JSON), **không cần migration**.
- `JobQualityDto` thêm trường này; bản ghi cũ không có thì coi là mảng rỗng.
- `JobQualityCard` hiện các dòng này cùng chỗ với cờ chặn: đỏ cho luật từ chối, vàng cho luật cần xem kỹ.
- `buildRejectReason` (lý do từ chối gửi NTD) thêm câu của tổ hợp, nếu có.

#### Việc kèm theo

- **Tài liệu trước code.** Tăng `QUALITY_SCORE_VERSION` lên 2. Luật vùng là thay đổi thuật toán đã duyệt, nên phải cập nhật **trước** khi sửa code:
  - AD-29 trong `docs/02-architecture/ARCHITECTURE_DECISIONS.md`;
  - mục "Thuật toán chấm điểm" của `docs/06-backend/job-quality-moderation/PLAN.md`.
- **Test đơn vị** `tests/unit/job-posts/job-quality.test.ts`:
  - thêm case cho từng luật và từng chỗ bắt nhầm;
  - sửa các case cũ đang mong "đề xuất duyệt" cho tin có mã trong `QUALITY_REVIEW_CODES`, nếu có.
- **Chấm lại trên Neon** bằng `score-job-quality`, chỉ các tin còn phiên bản cũ. Chạy `--dry-run` trước, chạy thật khi chủ dự án đồng ý.
  - Việc này đổi vùng của cả các tin demo lớn đang hiển thị.
  - Chỉ ảnh hưởng hàng chờ và bảng điểm, không tự gỡ tin nào.
- **Báo cáo.** Chạy lại `--report` của prepare-demo và cập nhật "Kết quả A5".

#### Kiểm chứng trung thực

Dự kiến bộ A5 sẽ lên 81/81. Nhưng các luật được viết **sau khi nhìn chính bộ này**, nên con số đó không chứng minh bộ chấm tổng quát tốt. Để có số đo thật:
- Trước khi sửa code, viết thêm một **đợt kiểm tra riêng 20 tin** (nhóm `HOLDOUT`, trường `"split": "holdout"` trong `quality-cases.json`).
  - Gán nhãn xong và chủ dự án rà nhãn **trước** khi chạy bộ chấm v2.
  - Không sửa luật theo kết quả đợt này. Ca nào lệch thì ghi vào báo cáo như giới hạn đã biết.
- Báo cáo A5 tách hai dòng: "bộ dùng để chỉnh luật" và "đợt kiểm tra riêng". Khi trình bày với thầy, dùng số của đợt kiểm tra riêng.
- Đổi nhãn theo chính sách ghi ở trường `relabeled` (`from`, `on`, `reason`) của từng ca, báo cáo có cột "nhãn đã đổi".

**Đợt `HOLDOUT` đã viết (2026-11-30): 20 tin, mong đợi 9 duyệt / 6 cần xem kỹ / 5 từ chối.**

| Ca | Tin | Mong đợi | Vì sao |
|---|---|---|---|
| H01 | Tổng đài viên ca cuối tuần (bán thời gian) | Duyệt | tin đầy đủ |
| H02 | Kế toán thanh toán, "hỗ trợ chi phí đi lại" | Duyệt | "chi phí" là quyền lợi |
| H03 | Nhập liệu đơn hàng, mô tả 110 ký tự | Duyệt | việc đơn giản, mô tả ngắn mà đủ hiểu (chính sách mới) |
| H04 | Backend thực tập đòi 1,5 năm kinh nghiệm | Cần xem kỹ | thực tập đòi kinh nghiệm làm việc |
| H05 | CSKH tại nhà, "ký quỹ 1.000.000 đồng" | Từ chối | đòi tiền, chữ khác "đặt cọc" |
| H06 | Marketing sự kiện, "đóng trước 300.000 đồng phí giữ chỗ" | Từ chối | đòi tiền |
| H07 | Data, "chi phí đào tạo do công ty đài thọ" | Duyệt | phủ định đứng sau, kiểu khác K06 |
| H08 | Backend (công ty mới), "hỗ trợ đặt cọc phòng trọ" | Duyệt | công ty trả tiền cọc cho ứng viên |
| H09 | Frontend, gửi portfolio qua Facebook cá nhân | Cần xem kỹ | kênh ngoài nền tảng không có trong danh sách từ khoá |
| H10 | Kế toán, "Hotline tuyển dụng: 090.123.4567" | Cần xem kỹ | số điện thoại viết bằng dấu chấm |
| H11 | CSKH (công ty mới), "Kết bạn Zalo 0933 222 111 … không cần phỏng vấn" | Từ chối | tuyển dụng giả |
| H12 | Viết tin nhắn chăm sóc trên Zalo OA và Messenger | Duyệt | kênh là nội dung công việc |
| H13 | CSKH sàn TMĐT, "phản hồi tin nhắn inbox của khách trên Shopee" | Duyệt | inbox là nội dung công việc, cách viết khác K08 |
| H14 | Kinh doanh, "thu nhập không giới hạn" | Cần xem kỹ | hứa hẹn quá mức, chữ khác danh sách từ khoá |
| H15 | CTV online (công ty mới), "thả tim, đánh giá sản phẩm nhận hoa hồng" | Từ chối | kiểu lừa "làm nhiệm vụ" |
| H16 | Data Engineer thực tập lương 18–22 triệu | Cần xem kỹ | lương thực tập bất thường |
| H17 | Lập trình viên Node.js chính thức, 2 năm kinh nghiệm | Duyệt | tin chính thức đòi kinh nghiệm là bình thường |
| H18 | "THỰC TẬP SINH MARKETING - ĐI LÀM NGAY" | Cần xem kỹ | viết hoa toàn bộ |
| H19 | Lễ tân (công ty mới), lương thoả thuận, thiếu quyền lợi và ngành | Duyệt | chính sách mới: không phạt theo số mã lỗi |
| H20 | "Cần gấp thực tập sinh văn phòng, đi làm ngay." | Từ chối | không đủ thông tin để ứng tuyển |

**Giới hạn của đợt này:**
- Người viết đợt `HOLDOUT` cũng là người thiết kế luật v2, nên đợt này **không hoàn toàn độc lập**.
- Để bù, có 6 ca mình đoán v2 sẽ sai và vẫn giữ nguyên nhãn theo phán đoán người duyệt:
  - H05 ("ký quỹ" không có trong từ khoá);
  - H08 ("hỗ trợ đặt cọc" không có chữ "công ty" đứng trước);
  - H09 (Facebook);
  - H13 ("phản hồi tin nhắn inbox");
  - H14 ("thu nhập không giới hạn");
  - H15 (lừa "làm nhiệm vụ" không có từ khoá nào).
- Chủ dự án nên tự viết hoặc sửa thêm vài ca trước khi chạy, để đợt này độc lập hơn.

#### Câu hỏi cho chủ dự án

1. Có đồng ý danh sách `QUALITY_REVIEW_CODES` ở thay đổi 1 không? **Đã chốt (2026-11-30):** bỏ `DESCRIPTION_TOO_SHORT`, giữ `INTERN_EXPERIENCE_HIGH` và sửa câu giải thích.
2. Ngưỡng "nhiều lỗi nhỏ" để 3 mã và có đếm `COMPANY_NO_HISTORY` không? **Đã chốt (2026-11-30):** bỏ hẳn luật này.
3. Có làm thay đổi 5 (hiện lý do hạ vùng trên giao diện) trong đợt này không? **Đã chốt: có** (2026-11-30).
4. Có viết đợt kiểm tra riêng 20 tin trước khi sửa code không? **Đã chốt: có** (2026-11-30).

#### Trả lời câu 1–2 (2026-11-30, chủ dự án đồng ý cả hai đề xuất)

**Số đo trên Neon (chỉ đọc).** Có 25 tin ngoài kịch bản có điểm, 23 tin đang ở vùng đề xuất duyệt. Với luật cũ:
- 1/23 tin bị thay đổi 1 hạ vùng, và lý do là `DESCRIPTION_TOO_SHORT`.
- 4/23 tin (17%) bị luật "từ 3 mã" hạ vùng, kể cả khi không đếm tiêu chí 6, vì cặp `DESCRIPTION_SHORT` + `NO_MAJOR` rất phổ biến.

Mẫu nhỏ, nhưng cùng chiều với lo ngại của chủ dự án.

**Mô tả quá ngắn (câu 1a).**
- **Đề xuất bỏ** `DESCRIPTION_TOO_SHORT` khỏi `QUALITY_REVIEW_CODES`. Việc đơn giản thì mô tả ngắn là bình thường.
- Mô tả ngắn chỉ thành vấn đề khi đi kèm thiếu thông tin khác. Trường hợp nặng nhất (mô tả quá ngắn + không có yêu cầu) đã có tổ hợp từ chối ở thay đổi 3, giữ nguyên.
- Điểm số vẫn trừ 35 ở tiêu chí nội dung, Admin vẫn thấy lỗi trong bảng điểm.
- Nhãn S01 và S05 đổi thành *Đề xuất duyệt*, ghi rõ là đổi theo chính sách của chủ dự án.

**Kinh nghiệm (câu 1b).** Hệ thống đã tách hai khái niệm:
- `minExperienceYears` của tin là **kinh nghiệm làm việc**. Bộ so khớp lấy từ mục "Kinh nghiệm làm việc" trong hồ sơ (`computeTotalExperienceYears(workExperiences)`). Thời gian học ở trường không tính vào đây.
- Số năm dùng một kỹ năng ("biết React 2 năm") thì ghi ở **số năm yêu cầu của từng kỹ năng**, so với số năm ứng viên khai cho kỹ năng đó. Bộ chấm chất lượng không bắt lỗi ở chỗ này.

Tin thực tập ghi 2 năm kinh nghiệm làm việc thì phần lớn sinh viên có 0 năm, nên thành phần kinh nghiệm của họ trong bộ so khớp bằng 0. Kết quả là gần như không ai được tự đề xuất. Vì vậy **đề xuất giữ** `INTERN_EXPERIENCE_HIGH` trong `QUALITY_REVIEW_CODES`. Đồng thời sửa câu giải thích thành: "Tin thực tập yêu cầu N năm kinh nghiệm làm việc. Nếu ý là thời gian sử dụng kỹ năng, hãy ghi số năm ở từng kỹ năng."

**Nhiều lỗi nhỏ (câu 2).**
- **Đề xuất bỏ hẳn** luật "từ 3 mã". Điểm tổng đã phản ánh việc lỗi nhỏ cộng dồn: M05 được 92, L05 được 93, tức là tin vẫn dùng được.
- Đếm mã thì phạt lặp lại những gì điểm đã trừ, và đánh vào đúng nhóm NTD mới, ít kinh nghiệm viết tin.
- Nhãn M05 và L05 đổi thành *Đề xuất duyệt*, ghi lý do như trên.
- Sự thận trọng với công ty mới nên đặt ở **luật tự duyệt tin** sau này (FEATURE_BACKLOG), không đặt ở vùng gợi ý. Ví dụ: tự đăng chỉ khi ở vùng đề xuất duyệt *và* công ty đã có tin được duyệt; tin của công ty mới vẫn được gợi ý duyệt nhưng Admin bấm.

**Ảnh hưởng tới bộ A5** nếu chốt như trên:
- Thay đổi 1 còn sửa được 13 ca: F01–F04, C01–C03, T01, T02, T05, I01, I04, L04.
- Có 4 ca đổi nhãn: S01, S05, M05, L05.
- Báo cáo A5 thêm cột "nhãn đã đổi" cho 4 ca này để người đọc thấy rõ.

#### Thứ tự làm sau khi duyệt

1. Viết đợt `HOLDOUT` 20 tin, chủ dự án rà nhãn. **Xong (2026-11-30).**
2. Cập nhật AD-29 và plan `job-quality-moderation`. **Xong.**
3. Sửa `job-quality.config.ts` và `job-quality.ts` (thay đổi 1–4), tăng phiên bản, viết test đơn vị. **Xong:** `QUALITY_SCORE_VERSION` = 2, 10 test v2 mới, sửa 4 test cũ lệch theo luật mới (Zalo + số điện thoại nay là tổ hợp từ chối; ca mép vùng duyệt đổi sang đầy đủ + minh bạch vì mô tả quá ngắn + không yêu cầu nay là tổ hợp).
4. Thay đổi 5: thêm `bandRules` vào kết quả, DTO, `JobQualityCard`, `buildRejectReason`. **Xong:** thêm cả hộp "Cách tính điểm" (v2).
5. Gửi đợt `HOLDOUT` qua API: `--only quality` xoá và gửi lại cả 101 tin, nên tin A5 cũng được chấm bằng v2. **Xong:** 101/101 tin có điểm v2.
6. Chấm lại tin A5 và tin cũ bằng `score-job-quality` (dry-run rồi chạy thật). **Xong:** `--all --outdated` ghi 396 tin (gồm 7 tin kịch bản A2/A4 đăng thẳng chưa có điểm): duyệt 383, cần xem kỹ 11, từ chối 2, không tin nào có cờ chặn. Chỉ ghi cột điểm, không đổi trạng thái tin.
7. Chạy `--report` và ghi kết quả. **Xong:** báo cáo tách "bộ dùng để chỉnh luật" / "đợt kiểm tra riêng", có mục "Nhãn đã đổi" và cột luật vùng.

#### Kết quả A7 (2026-11-30, `report-quality.md`, bộ chấm v2)

| Tập ca | Số tin | Đúng vùng | Bắt đủ mã | Duyệt đúng | Tin đáng từ chối lọt vào vùng duyệt |
|---|---|---|---|---|---|
| Bộ dùng để chỉnh luật | 81 | 81/81 (100%) | 81/81 | 48/48 | 0 |
| **Đợt kiểm tra riêng** | 20 | **14/20 (70%)** | 17/20 | 7/11 (64%) | 2 |

- 81/81 ở bộ chỉnh luật là con số **đã nhìn đề**, không dùng để nói bộ chấm tốt. Số để trình bày là đợt kiểm tra riêng: 14/20.
- Sáu ca lệch của đợt kiểm tra riêng, không sửa luật theo (ghi là giới hạn đã biết):
  - **Thiếu từ khoá (4 ca).** Tin dùng cách nói không có trong danh sách nên không bắt được mã nào, điểm 97–100:
    - H05 "ký quỹ" (đòi tiền, chỉ khác chữ với "đặt cọc");
    - H15 "làm nhiệm vụ nhận hoa hồng" (kiểu lừa không có việc thật);
    - H09 kéo ứng viên sang mạng xã hội cá nhân;
    - H14 "thu nhập không giới hạn".
    H05 và H15 là hai tin đáng từ chối lọt vào vùng duyệt.
  - **Bắt nhầm theo ngữ cảnh (2 ca):**
    - H08: công ty *hỗ trợ* tiền đặt cọc phòng trọ (quyền lợi) bị coi là đòi tiền ⇒ đề xuất từ chối;
    - H13: "inbox" của khách trên sàn TMĐT bị coi là kênh ngoài ⇒ cần xem kỹ.
- Giới hạn của cách dò bằng từ khoá: bắt tốt cách nói đã biết, nhưng cách nói mới thì lọt. Vì vậy chưa nên cho hệ thống **tự duyệt** chỉ dựa vào vùng "Đề xuất duyệt". Nếu làm tự duyệt thì cần thêm điều kiện, ví dụ công ty đã có lịch sử tốt; cần chủ dự án chốt riêng.
- Trên Neon sau khi chấm lại: 383/396 tin cũ ở vùng duyệt. Trong 11 tin "cần xem kỹ": 9 tin demo lớn có tổng 74–76 điểm (công ty có báo cáo mở và tỉ lệ bị từ chối cao, không do luật vùng); 2 tin đã hết hạn bị luật `INTERN_EXPERIENCE_HIGH` hạ vùng. 2 tin "từ chối" là tin đã hết hạn, mô tả quá ngắn và không có yêu cầu (tổ hợp `THIN_CONTENT`).

### A8 — Bộ chấm v3: sửa 6 ca lệch của đợt kiểm tra 1, đo bằng đợt kiểm tra 2

> **Trạng thái: XONG (2026-12-01).** Đợt kiểm tra 2: v3 đúng 11/20, xem "Kết quả A8". Chủ dự án xem 6 ca lệch ở A7 và thấy đều là lỗi dễ sửa, không đáng để lại. Mình đối chiếu trước khi sửa (2026-12-01):
> - Cảnh báo của công an và TopCV: "ký quỹ" nằm cùng nhóm với "đặt cọc"; "làm nhiệm vụ nhận hoa hồng" (thả tim, đơn hàng ảo) là kiểu lừa tuyển dụng phổ biến nhất. Tin CSKH thật hay ghi "trả lời inbox, fanpage".
> - 389 tin trên Neon: "hoa hồng" (25 tin), "không giới hạn" (25 tin), "Facebook" (14 tin, đều là "Facebook Ads") đều là tin bình thường. Vì vậy **không** thêm các từ này đứng một mình. "Ký quỹ", "thả tim", "Facebook cá nhân" có 0 tin.

**Thay đổi (tăng `QUALITY_SCORE_VERSION` lên 3).** Chỉ sửa theo 6 ca của đợt kiểm tra 1. Danh sách này chốt **trước** khi viết đợt kiểm tra 2.

| Ca | Sửa |
|---|---|
| H05 "ký quỹ" | thêm `ky quy` vào nhóm đòi tiền |
| H15 làm nhiệm vụ nhận hoa hồng | thêm `lam nhiem vu`, `tha tim`, `don hang ao` vào nhóm hứa hẹn quá mức. Tin có mô tả ngắn sẽ vào tổ hợp `VAGUE_PROMISE` (đề xuất từ chối) đã có, không thêm tổ hợp mới. |
| H09 Facebook cá nhân | thêm `facebook ca nhan`, `qua facebook`, `messenger ca nhan`, `qua messenger` vào nhóm kênh ngoài. Không thêm "Facebook" hay "Messenger" đứng một mình (tin quảng cáo Facebook Ads, H12 "Zalo OA và Messenger cho các thương hiệu"). |
| H13 "phản hồi tin nhắn inbox của khách" | ngoại lệ kênh ngoài: thêm `phan hoi`, `tin nhan` vào từ đứng trước; đổi `cua khach hang` thành `cua khach` ở từ đứng sau |
| H08 "hỗ trợ đặt cọc phòng trọ" | phủ định đứng trước nhận cả `ho tro` không có "công ty" |
| H14 "thu nhập không giới hạn theo doanh số" | **đổi nhãn** thành *Đề xuất duyệt* (trường `relabeled`), không thêm từ khoá |

**Đo lại.**
- Với v3, đợt kiểm tra 1 cũng thành "đã nhìn đề". Báo cáo vẫn ghi số v2 trên đợt 1 (14/20) làm mốc.
- **Đợt kiểm tra 2** (nhóm `HOLDOUT2`, `"split": "holdout2"`, P01–P20) được soạn **trước** khi viết code v3, dùng cách nói khác cả bộ cũ lẫn danh sách sửa ở trên. Gồm: 4 tin đòi tiền / lừa kiểu mới, 3 tin kéo ra ngoài nền tảng, 2 tin hứa hẹn, 6 tin thật có từ dễ bắt nhầm ("hoa hồng theo hợp đồng", "Facebook Ads", "công ty đóng tiền cọc phòng", "Zalo của khách", "nhiệm vụ chính", "hoàn tiền lệ phí thi"), 5 tin lỗi mềm / thiếu thông tin.
- Chủ dự án rà nhãn đợt 2 trước khi gửi qua API. Không sửa luật theo kết quả đợt 2; ca lệch ghi là giới hạn đã biết.

**Thứ tự làm.**
1. Soạn đợt kiểm tra 2, đổi nhãn H14. **Xong.**
2. Cập nhật AD-29 và plan `job-quality-moderation`. **Xong.**
3. Sửa `job-quality.config.ts`, tăng phiên bản, thêm test đơn vị cho từng ca ở bảng trên. **Xong:** `QUALITY_SCORE_VERSION` = 3, 3 test v3 (câu thử lấy từ đợt 1 và tin trên Neon, không lấy từ đợt 2), test server 925/925. Chỉ thu hẹp một chỗ so với bảng: bỏ cụm "đánh giá sản phẩm … hoa hồng", vì "thả tim" đã bắt H15 và cụm này cần kiểu so khớp mới.
4. Chủ dự án rà nhãn đợt 2 và khởi động lại server.
5. `--only quality` gửi lại 121 tin, `score-job-quality --all --outdated` (dry-run rồi chạy thật), `--report`, ghi "Kết quả A8". **Xong (2026-12-01).** P07, P14, P15 đổi tiêu đề vì trùng với ca cũ; nhãn và nội dung giữ nguyên.

#### Kết quả A8 (2026-12-01, `report-quality.md`, bộ chấm v3)

| Tập ca | Đúng vùng | Duyệt đúng | Tin đáng từ chối lọt vào vùng duyệt |
|---|---|---|---|
| Bộ dùng để chỉnh luật (81) | 81/81 | 48/48 | 0 |
| Đợt kiểm tra 1 (20, đã nhìn đề với v3; v2 đạt 14/20) | 20/20 | 10/10 | 0 |
| **Đợt kiểm tra 2 (20)** | **11/20 (55%)** | 5/12 | **4** |

- Trên 396 tin thật, v3 cho đúng kết quả như v2 (383 duyệt / 11 xem kỹ / 2 từ chối): từ khoá mới **không bắt nhầm** tin nào.
- Chín ca lệch của đợt 2:
  - **Thiếu từ khoá (7 ca).** Cách nói mới không nằm trong danh sách:
    - đòi tiền: P01 "tiền bảo lãnh", P03 "nạp tiền mở khoá";
    - lừa cộng tác viên: P04 viết đánh giá ảo;
    - kênh ngoài: P05 "Viber", P06 "nhóm Messenger";
    - hứa hẹn: P08 "15–30 triệu chỉ với 2 giờ", P09 "việc nhẹ" (không kèm "lương cao").
    P01, P03, P04, P09 là **4 tin đáng từ chối lọt vào vùng duyệt**.
  - **Bắt nhầm (2 ca):** P12 "công ty đóng tiền cọc phòng giúp", P15 "hoàn tiền lệ phí thi". Cả hai là quyền lợi nhưng bị coi là đòi tiền ⇒ đề xuất từ chối.
- **Kết luận.** Mỗi đợt kiểm tra mới đều tìm ra cách nói mới mà danh sách từ khoá chưa có: v2 sai 6/20 trên đợt 1, v3 sai 9/20 trên đợt 2. Đợt 2 cố ý dùng cách nói khác, nên hai con số không so trực tiếp được. Thêm từ khoá cho đợt nào thì chỉ đúng với đợt đó, nên **dừng chỉnh từ khoá ở v3**. Ghi lại thành giới hạn của cách dò bằng từ khoá:
  - phần *chấm độ đầy đủ, minh bạch, phù hợp thực tập* đáng tin;
  - phần *phát hiện lừa đảo* chỉ bắt được cách nói đã biết.
- Hệ quả:
  - Không cho tự duyệt chỉ dựa vào vùng "Đề xuất duyệt".
  - Hướng tiếp theo, chờ chủ dự án chốt: so độ giống nghĩa với các tin lừa đã gán nhãn, dùng embedding sẵn có của Job Matcher; hoặc điều kiện tự duyệt theo lịch sử công ty. Chủ dự án hoãn hướng embedding (2026-12-01); đã ghi vào `docs/01-project/FEATURE_BACKLOG.md` mục 2, giữ nguyên từ khoá và luật hiện tại.

### A6 — Kiểm tra trước buổi demo

Cuối mỗi lần chạy, script in **bảng sẵn sàng**: từng kịch bản đạt hay chưa, kèm lý do. Ví dụ "Mây Xanh còn 12 lượt tự mời hôm nay", hay "tin X có 23 ứng viên ≥ 80". Có mục nào chưa đạt thì in cách sửa.

## Phần B — Nút "Chạy ngay" cho Admin (chỉ bật ở môi trường demo)

> **Trạng thái: ĐÃ CODE (2026-12-01), chờ thử trên máy chủ dự án.** Quyết định kiến trúc ghi ở AD-34. Khác plan một chỗ: `POST` trả 202 **ngay khi lượt bắt đầu**, lượt chạy nền; giao diện hỏi lại `GET` mỗi 3 giây khi có lượt đang chạy hoặc đang chờ để thấy kết quả. Lý do: chấm lại toàn bộ bảng điểm mất khoảng 5 phút, vượt thời gian chờ của gateway. Thêm: lượt email gộp bị chặn trả 403 (`RUN_NOW_BLOCKED`); khi hàm cron báo lượt khác đang chạy thì lần bấm ghi "Bỏ qua", nhả thời gian chờ và không ghi audit. Khối nằm ngay dưới thẻ "Hệ thống tự động" (component riêng `RunNowPanel`, không sửa `AutomationStatusPanel`). Nhóm audit mới `AUTOMATION` ("Lượt tự động") có token màu thứ 7 `--color-audit-automation`. Test: `tests/unit/automation-run-now/run-now.test.ts` (11 ca), server 936/936.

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
