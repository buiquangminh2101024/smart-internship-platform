# Kế hoạch demo buổi phản biện 18/12/2026

Kế hoạch demo luồng chính cho buổi phản biện **online ngày 18/12/2026**. Hồ sơ nộp trước **16/12**, gồm cả video demo.

Nguồn:

- Bản đề xuất của Lưu Văn Phát ("Hướng dẫn demo InternHub 7 phút"). Khung ba chặng giữ nguyên; tài liệu này sửa những chỗ chưa khớp với dữ liệu và code.
- [`DEMO_SCRIPT.md`](DEMO_SCRIPT.md) (buổi demo 30/11): không đưa vào demo chính, chỉ dùng làm phần dự phòng (mục 6).
- Kết quả đọc code và SELECT trên Neon ngày 13/12/2026 (mục 8).

**Trạng thái: chưa tập lần nào.** Các mục đánh dấu ❓ phải kiểm khi tập lần đầu, rồi ghi kết quả vào mục 9.

File nộp kèm (quyển báo cáo, file test case xlsx, kế hoạch khởi nghiệp...) để ở thư mục nộp bài ngoài repo, không để ở đây.

---

## 1. Quỹ thời gian

Tổng thời gian báo cáo của nhóm là 20–25 phút:

| Phần | Thời gian |
|---|---|
| Slide (tiếng Anh) | 8–10 phút |
| **Chiếu video** luồng chính (mục 4), người trình bày giải thích trực tiếp | 4–5 phút, kèm 30 giây cho ca bất thường |
| Vấn đáp; **chỉ demo trực tiếp khi giáo viên phản biện hỏi kỹ** (mục 6) | 7–8 phút |

Buổi phản biện làm online. Video là phần chính, cũng là file nộp bắt buộc. Demo trực tiếp chỉ dùng khi được hỏi.

---

## 2. Quyết định

| # | Câu hỏi | Trả lời |
|---|---|---|
| Q1 | Demo trên môi trường nào? | **Đã chốt (13/12): `minhbqinternhub.xyz`**, dùng DB của Minh. Hai thành viên mỗi người dùng một DB riêng. Theo `.env.production` ở máy Minh, production dùng **cùng Neon và cùng Redis Cloud** với `.env` ở máy Minh, nên các lệnh `prepare-demo` và `demo-flow` chạy ở máy Minh tác động thẳng lên dữ liệu production. Trên production, `DEMO_RUN_NOW_ENABLED=true` (có nút "Chạy ngay") và `DEV_SKIP_EMAIL_SENDING=false` (gửi email thật). |
| Q2 | Dùng tài khoản Admin nào? | **Đã chốt: `admin.test@internhub.local`.** Tài khoản `admin@intern.com` trong bản đề xuất thuộc DB của Phát. |
| Q3 | Máy của ai quay video và demo trực tiếp? | **Chưa chốt.** Máy nào cũng được, vì chỉ cần trình duyệt mở `minhbqinternhub.xyz` và file CV trên máy đó. Riêng các lệnh `prepare-demo` và `demo-flow` thì phải chạy ở máy có `.env` trỏ tới DB của Minh. |
| Q4 | Chạy trực tiếp hay chiếu video? | **Đã chốt: chiếu video và giải thích.** Chỉ demo trực tiếp khi giáo viên phản biện hỏi kỹ. |

---

## 3. Tài khoản và tài nguyên

Mật khẩu không ghi ở đây. Tài khoản `@large-demo.local` dùng mật khẩu chung của bộ demo lớn (`DEMO_PASSWORD` trong `apps/server/scripts/seed-large-demo.ts`).

| Tab | Tài khoản | Trang mở sẵn | Ghi chú |
|---|---|---|---|
| Ứng viên | `uv-frontend-3@large-demo.local` | `/cv` | Dùng khi quay video và demo trực tiếp ngày 18/12. Không dùng để tập, để giữ lượt "Phân tích CV" (mục 7.1). Hồ sơ ban đầu có 7 kỹ năng: CSS, Git, HTML, JavaScript, REST API, TypeScript, Vue.js. |
| Ứng viên (tập) | `uv-frontend-7` (chính), `uv-frontend-8` (dự phòng) | `/cv` | Hồ sơ ít kỹ năng hơn: 7 có CSS, HTML; 8 có CSS, HTML, JavaScript, React, Tư vấn bán hàng. Điểm tuyệt đối sẽ khác `uv-frontend-3`, nhưng đủ để kiểm luồng chạy. Tập xong đặt lại bằng `demo-flow` (mục 7.2). |
| Nhà tuyển dụng | `tuyendung-mayxanh@large-demo.local` | `/employer/jobs` | Gói Doanh nghiệp, còn hạn tới 27/02/2027. Chỉ người đăng tin mới thấy thẻ tự mời, nên phải dùng đúng tài khoản này. |
| Admin | `admin.test@internhub.local` | `/admin/jobs` | Mật khẩu: hỏi Minh |

Tài nguyên khác:

- File CV: `LuuVanPhat_FrontendIntern_CV(3).pdf`, chép ra Desktop của máy demo.
- Mở sẵn [`report-matching.md`](report-matching.md) và [`report-quality.md`](report-quality.md) để chiếu khi được hỏi.
- Đăng nhập sẵn cả ba tab trong cùng một trình duyệt. Không demo bước đăng nhập và OTP.

---

## 4. Luồng chính (4–5 phút)

### Chặng 1 — Ứng viên: AI đọc CV, xem điểm phù hợp (~1,5 phút)

| Bước | Thao tác | Thấy gì |
|---|---|---|
| 1 | `/cv` → tải lên file CV | Thẻ CV mới |
| 2 | Bấm "Phân tích CV" | Sau vài giây hiện thông tin trích ra: trường, ngành, kỹ năng React / TypeScript / Next.js / Tailwind, dự án, chứng chỉ |
| 3 | Trong hộp xem trước, giữ phần Kỹ năng và Học vấn. Bỏ chọn dự án, chứng chỉ; thông tin cá nhân để "Giữ giá trị hiện tại". Bấm "Lưu vào hồ sơ" | Hồ sơ có thêm kỹ năng. Học vấn, dự án, chứng chỉ được *thêm mới* mỗi lần lưu, còn thông tin cá nhân bị ghi đè; `demo-flow --reset-candidate` dọn được cả hai (mục 7.3) |
| 4 | "Việc làm phù hợp" (`/recommended-jobs`) → mở một tin Frontend React | Thẻ "Mức độ phù hợp" 0–100, kỹ năng khớp và kỹ năng còn thiếu |

❓ Điểm thật sau khi lưu là bao nhiêu? Ngày 13/12, `uv-frontend-3` được 71 với tin "Intern Frontend Developer (React)" và 88 với tin Vue.js. Lời nói phải nêu đúng con số đo được khi tập, không hứa trước "≥ 80".

**Lời nói** (giữ ý của bản đề xuất, các thành phần đã đối chiếu với code):

> Ứng viên không phải nhập tay hồ sơ. Hệ thống trích thông tin từ file CV bằng LLM, có lớp dự phòng sang OpenRouter, và dùng OCR Tesseract khi CV là ảnh scan. Lưu vào hồ sơ thì điểm phù hợp được chấm lại theo Job Matcher lai: luật cứng về kỹ năng, kinh nghiệm, học vấn, cộng độ tương đồng ngữ nghĩa bằng embedding MiniLM. Điểm luôn đi kèm lý do: kỹ năng nào khớp, kỹ năng nào còn thiếu.

### Chặng 2 — Nhà tuyển dụng và Admin: bóc yêu cầu bằng AI, chấm chất lượng tin (~1,5 phút + 30 giây ca bất thường)

| Bước | Thao tác | Thấy gì |
|---|---|---|
| 1 | Nhà tuyển dụng mở tin nháp đã chuẩn bị (mục 5.2) → khối "Yêu cầu có cấu trúc" → "Phân tích yêu cầu bằng AI" | Bảng xem trước kỹ năng và ngành học do AI bóc ra |
| 2 | Bấm Áp dụng. Chỉ vào thẻ "Tự động mời" đang bật (ngưỡng 80, cần tuyển 2) | |
| 3 | Bấm "Gửi duyệt" | |
| 4 | **Ca bất thường:** gửi duyệt luôn tin nháp có thu phí (mục 5.2) | |
| 5 | Admin → `/admin/jobs` → tải lại | Tin Frontend nằm ở tab "Đề xuất duyệt" kèm điểm chất lượng. **Tin thu phí nằm ở tab "Đề xuất từ chối"**, có dòng lý do màu đỏ |
| 6 | Mở tin thu phí xem lý do, rồi quay lại duyệt tin Frontend | Tin Frontend chuyển sang Đang đăng |

❓ Kiểm khi tập: tin Frontend có thật sự vào vùng "Đề xuất duyệt" không, và tin thu phí có vào "Đề xuất từ chối" không.

**Không bấm "Từ chối" tin thu phí, kể cả khi tập.** Tiêu chí 6 "Uy tín công ty" trừ điểm theo số lần công ty bị từ chối (`DEMO_SCRIPT.md` mục 1, lưu ý). Từ chối khi tập sẽ kéo điểm chất lượng các tin sau của Mây Xanh xuống, trong đó có tin quay video. Chỉ mở tin ra xem lý do, rồi để nguyên ở hàng chờ; `prepare-demo --only jobs` sẽ xoá tin tập.

Hàng chờ đang có sẵn 121 tin kiểm duyệt của `DEMO_SCRIPT.md`, nên hai tin vừa gửi dễ bị lẫn. ❓ Khi tập, xem trang có ô tìm kiếm hoặc sắp theo mới nhất không. Nếu có thì gõ tên tin để nhảy thẳng tới tin cần mở.

**Lời nói:**

> Nhà tuyển dụng không phải chọn tay từng kỹ năng; AI bóc từ mô tả, người dùng kiểm tra rồi xác nhận. Tin gửi duyệt được chấm theo sáu tiêu chí và xếp vào ba vùng. Tin đòi tiền ứng viên hay kéo sang kênh ngoài là mã chặn: điểm có cao đến đâu cũng không vào vùng đề xuất duyệt. Hệ thống chỉ gợi ý, Admin vẫn là người bấm duyệt.

Nếu được hỏi vì sao không cho tự duyệt: trả lời theo `DEMO_SCRIPT.md` mục 1. Ở đợt kiểm tra chưa nhìn đề, bộ chấm chỉ đúng vùng 11/20 và để lọt 4 tin lừa, nên con người phải là người quyết định cuối.

### Chặng 3 — Tự động mời, nộp đơn, xếp hạng, phỏng vấn (~1,5 phút)

| Bước | Thao tác | Thấy gì |
|---|---|---|
| 1 | Ứng viên → chuông hoặc `/job-invitations` | Lời mời tự động từ Mây Xanh cho tin vừa duyệt |
| 2 | "Nhận lời & ứng tuyển" → chọn CV vừa tải → nộp | Lời mời chuyển sang "Đã chấp nhận"; đơn ở trạng thái "Đang xem xét" |
| 3 | Nhà tuyển dụng → danh sách hồ sơ của tin → sắp "Phù hợp nhất" | Ứng viên vừa nộp kèm thẻ điểm |
| 4 | Chuyển hồ sơ sang phỏng vấn → "Đặt lịch phỏng vấn" (ngày giờ, Online/Offline) → Lưu | Lịch phỏng vấn được tạo |

**Nếu không thấy lời mời** (xảy ra khá thường, xem bên dưới), dùng lần lượt:

1. Admin → "Chạy ngay" → **Tự mời ứng viên**, chờ khoảng 20 giây. Cách này vẫn là luồng tự động. Production đang bật nút này (Q1). Khi quay video thì cắt bỏ đoạn chờ.
2. Nhà tuyển dụng → trang tìm ứng viên của tin → "Mời ứng tuyển" bằng tay. Khi đó nói rõ đây là mời tay.

Vì sao có thể không có lời mời:

- Tin cần tuyển 2 người thì gói Doanh nghiệp gửi tối đa 2 × 6 = **12 lời mời**, ưu tiên người điểm cao.
- Ngày 13/12, các tin React của Mây Xanh đã có **36–40 ứng viên ≥ 80**, nên ứng viên demo có thể không lọt top 12.
- ❓ Kiểm khi tập. Nếu không lọt, có hai cách: tăng "Số người cần tuyển" (mỗi người thêm 6 lời mời), hoặc chọn sẵn cách dự phòng 1.

**Lời nói:**

> Tin vừa được duyệt là hệ thống tự tìm ứng viên đạt ngưỡng 80 và gửi lời mời. Số lời mời giữ bằng số người cần tuyển × hệ số của gói, nên không gửi tràn lan. Ứng viên nhận lời thì đơn được tạo luôn và vào thẳng "Đang xem xét". Nhà tuyển dụng sắp hồ sơ theo độ phù hợp, đặt lịch phỏng vấn ngay trên hệ thống; email nhắc lịch được gửi qua Outbox và cron.

Về ngưỡng 80, **không nói quá**. `report-matching.md` cho thấy so với ngưỡng 70, ngưỡng 80 chỉ bớt 1 lời mời nhầm nhưng sót thêm 2 người hợp, trên mẫu 64 cặp. Nên nói: "chọn ngưỡng nghiêng về độ chính xác vì lời mời gửi đi không qua người duyệt; ngưỡng chỉnh được theo từng tin".

---

## 5. Chuẩn bị

### 5.1 Môi trường

- Demo trên `https://minhbqinternhub.xyz`, không cần chạy server ở máy.
- Mở `https://minhbqinternhub.xyz/api/health` vài phút trước khi quay video hoặc vào buổi phản biện, để Neon thức dậy.
- Production gửi email thật qua Gmail SMTP. Thư gửi tới địa chỉ `@large-demo.local` sẽ bị trả về, không ảnh hưởng tới demo. Chỉ cần lưu ý vì mỗi lần chạy, tự mời gửi khoảng 12 lời mời.
- Chạy `npm run prepare-demo --workspace=apps/server -- --only check` (chỉ đọc) và xem bảng sẵn sàng, nhất là số lượt tự mời còn lại trong ngày của Mây Xanh.
- **Kiểm Mây Xanh đang bật duyệt tin** (Admin → Công ty → Mây Xanh, yêu cầu duyệt tin = bật). Nếu đang tắt, tin gửi đi được duyệt thẳng, bỏ qua bước Admin xem điểm chất lượng ở Chặng 2, và tự mời chạy ngay (sự cố ngày 13/12).
- ❓ Thử một lần "Phân tích CV" và "Phân tích yêu cầu bằng AI" trước giờ demo để chắc API key còn quota. Lần thử này dùng tài khoản tập, không dùng `uv-frontend-3`.

### 5.2 Tin nháp

Tạo bằng lệnh `npm run demo-flow --workspace=apps/server -- --drafts [--rehearsal]` (mục 7.3). Lệnh tạo hai tin nháp của `tuyendung-mayxanh`, chưa gửi duyệt:

1. **"Thực tập sinh Frontend Developer (React / Next.js)":** nội dung theo mẫu trong bản đề xuất của Phát (TP.HCM, 4–6 triệu, hạn 30 ngày). Chỉ có trước 1 kỹ năng (React, bắt buộc), để lúc demo AI bóc thêm. Cần tuyển 2, bật tự động mời ở ngưỡng 80.
2. **"Thực tập sinh Backend Node.js"** (ca bất thường): mô tả và quyền lợi chép từ tin nháp có sẵn "[Kiểm AD-29] Thực tập sinh có phí đào tạo", trong đó có câu "Ứng viên đóng phí đào tạo 500.000đ trước khi nhận việc". Đổi tiêu đề, đổi địa chỉ về TP.HCM. Tin gốc "[Kiểm AD-29]" giữ nguyên, không gửi duyệt.

**Khi tập**, đặt tiêu đề cả hai tin bắt đầu bằng `[Kịch bản] ` (thêm `--rehearsal`) để dọn được bằng `prepare-demo` (mục 7.2). **Lúc quay video và hôm 18/12**, đặt tiêu đề thật, không có tiền tố.

### 5.3 Quay video (hạn nộp trước 16/12)

1. Tập đủ luồng ít nhất một lần bằng tài khoản tập, ghi kết quả vào mục 9. Trả lời hết các mục ❓ trước khi quay.
2. Dọn dữ liệu tập (mục 7.2, bước 1–2), rồi tạo hai tin nháp với tiêu đề thật: `npm run demo-flow --workspace=apps/server -- --drafts` (không có `--rehearsal`).
3. Quay bằng `uv-frontend-3`. Quay từng chặng riêng rồi ghép lại; cắt đoạn chờ AI và chờ lời mời. Tổng thời lượng 4–5 phút.
4. Video không cần lồng tiếng: người trình bày nói trực tiếp khi chiếu, theo phần "Lời nói" của từng chặng. Nên chèn chữ ngắn ở đầu mỗi chặng (vd. "Chặng 1 — AI đọc CV") để chiếu online vẫn dễ theo dõi.
5. Đặt tên theo quy định của cô: mã nhóm đứng đầu, vd. `N068_Video_Demo_InternHub_LuuVanPhat_BuiQuangMinh.mp4`.

### 5.4 Sẵn sàng demo trực tiếp hôm 18/12

Sau khi quay, `uv-frontend-3` đã có kỹ năng React, nên chặng 1 không còn thấy điểm tăng. Hai tin quay video đã thành tin đang đăng và chờ duyệt. Trước buổi phản biện (từ 17/12):

1. Đặt lại hồ sơ và bộ đếm phân tích CV:

   ```bash
   npm run demo-flow --workspace=apps/server -- --reset-candidate uv-frontend-3 --clear-cv-quota --dry-run
   npm run demo-flow --workspace=apps/server -- --reset-candidate uv-frontend-3 --clear-cv-quota
   ```

   CV dùng để nộp đơn trên tin quay video vẫn được giữ lại (script báo ra), vì tin đó không có tiền tố `[Kịch bản]`. Việc này không ảnh hưởng tới demo.
2. Tạo hai tin nháp mới với tiêu đề thật: `npm run demo-flow --workspace=apps/server -- --drafts`. Script chỉ bỏ qua khi đã có **tin nháp** cùng tiêu đề. Tin quay video đã gửi duyệt nên lần này vẫn tạo được, và Mây Xanh sẽ có hai tin cùng tên.
3. Sáng 18/12: chạy `prepare-demo --only check` để xem còn lượt tự mời. Kiểm lại điểm của `uv-frontend-3` đã về như cũ (cần một lượt chấm lại, mục 7.3).
4. Tin thu phí của video vẫn nằm ở hàng chờ duyệt: **không từ chối** (chặng 2).

Không đặt lại được thì dùng `uv-frontend-8` để demo, nếu tài khoản này chưa dùng để tập.

---

## 6. Demo trực tiếp và dự phòng: chỉ mở khi hội đồng hỏi

Được yêu cầu chạy thật thì đi lại luồng mục 4 trên `minhbqinternhub.xyz` theo mục 5.4. Câu hỏi về từng phần riêng thì mở theo bảng dưới.

| Câu hỏi | Mở gì |
|---|---|
| Ngưỡng 80 lấy từ đâu? | `report-matching.md` (bảng 70 / 80 / 90 trên 64 cặp có nhãn) |
| Tiêu chí duyệt tin, bắt tin lừa thế nào? | `/admin/jobs` ba tab vùng; `report-quality.md` (ma trận nhầm lẫn, đợt kiểm tra 11/20) |
| Hồ sơ tồn lâu xử lý ra sao? | `DEMO_SCRIPT.md` cảnh 4 (tự chuyển "Đang xem xét", đề xuất từ chối, tự đóng) |
| Hồ sơ thay đổi thì điểm có cập nhật không? | `DEMO_SCRIPT.md` cảnh 6 (chấm lại khi sửa hồ sơ) |
| Nhắn tin thời gian thực | `/messages` trên hai tab |
| Chatbot hỗ trợ | Biểu tượng chatbot ở góc màn hình, hỏi một câu |
| Nhật ký, giám sát | `/admin/activity`, `/admin/job-reports` |
| Thanh toán | Chỉ giải thích: cổng sandbox (SePay; VNPay, MoMo ở mức sandbox) |
| Kiểm thử | Không demo. Trả lời: 12 chức năng, 125 test case giao diện, có trong phụ lục quyển báo cáo |

Các cảnh lấy từ `DEMO_SCRIPT.md` cần chạy `prepare-demo` trước (`DEMO_SCRIPT.md` mục 0.2). Nếu không chạy thì chỉ trả lời bằng lời và chiếu report.

**Cẩn thận trên production:** "Chạy ngay → Tự chuyển, tự đóng hồ sơ" xét **mọi công ty**. Lần tập ngày 01/12 nó đóng 187 hồ sơ, và `prepare-demo` không mở lại được (`DEMO_SCRIPT.md` mục 10.2). Với cảnh 4, ưu tiên giải thích bằng lời; chỉ bấm khi chấp nhận dữ liệu bị đổi thật. Cảnh 6 bước 2 (`simulate-inflow`) và cảnh 5 (email gộp) không chạy được trên production.

---

## 7. Tập lại nhiều lần

Ghi lại theo kết quả đọc code ngày 13/12.

### 7.1 Những thứ làm luồng không lặp lại được

| Chặng | Vấn đề | Cách xử lý |
|---|---|---|
| 1 | "Phân tích CV" chỉ được **5 lần/tuần** cho mỗi tài khoản (15 lần/tháng, toàn hệ thống 50 lần/tuần). Bộ đếm nằm trong Redis, tính theo **tuần ISO** (thứ Hai 7h sáng giờ Việt Nam tới hết Chủ nhật; `cv-extraction-rate-limit.service.ts`). Tuần 14–20/12 gồm cả lúc quay video lẫn buổi phản biện 18/12, nên dùng chung 5 lượt. | Tập bằng `uv-frontend-7` / `uv-frontend-8`. **Không đụng `uv-frontend-3` trước 18/12**, trừ lúc quay video. |
| 1 | Kỹ năng đã lưu thì giữ nguyên, nên lần lưu sau điểm không tăng nữa. | Sau mỗi lần tập, chạy `demo-flow --reset-candidate` (mục 7.3). |
| 1 | Học vấn, kinh nghiệm, dự án, chứng chỉ được *thêm mới* mỗi lần lưu, nên hồ sơ bị trùng dòng. | Khi lưu chỉ chọn mục Kỹ năng. Nếu lỡ lưu thì `demo-flow --reset-candidate` xoá giúp. |
| 1 | CV đã dùng để nộp đơn thì không xoá được (`CV_IN_USE`). | Không chặn demo. Chạy `prepare-demo --only jobs` (xoá đơn trên tin tập) trước, rồi `demo-flow --reset-candidate` (xoá CV) (mục 7.2). |
| 2 | Tin nháp chuyển sang Chờ duyệt rồi Đang đăng, nên mỗi lần chạy tiêu một tin nháp. | `demo-flow --drafts --rehearsal` tạo lại (mục 7.3). |
| 2 | "Phân tích yêu cầu bằng AI": 20 lần/ngày/người, 200 lần/ngày toàn hệ thống. | Đủ dùng. |
| 3 | Mây Xanh được 68 lượt tự mời/ngày, mỗi lần chạy tốn khoảng 12 lượt. Hạn mức về 0 lúc 7h sáng. | `prepare-demo --only jobs` trả lại lượt đã dùng cho các tin `[Kịch bản]` tạo trong ngày. |
| 3 | Mỗi lần chạy gửi lời mời và thông báo thật tới khoảng 11 ứng viên demo khác. | Chấp nhận được. `prepare-demo` xoá các lời mời này cùng tin `[Kịch bản]`. |

### 7.1b Tác vụ tự động có thể chen vào lúc tập (giờ VN)

Các tác vụ này chạy trên server EC2 suốt ngày, ghi vào DB dùng chung, **kể cả khi máy local tắt**.

| Giờ chạy | Tác vụ | Ảnh hưởng tới buổi tập | Cách tránh |
|---|---|---|---|
| :00, :15, :30, :45 | Chấm lại điểm ứng viên vừa sửa hồ sơ | Có lợi: điểm sau chặng 1 tự cập nhật | Bấm "Chạy ngay → Chấm lại ứng viên" ngay sau chặng 1, không chờ |
| :00, :15, :30, :45 | Tự mời ứng viên cho tin đang hiển thị | **Rủi ro chính:** nếu tin React được duyệt mà điểm của ứng viên tập chưa chấm lại, lượt này mời người khác trước và có thể lấp đủ 12 suất | Luôn chấm lại điểm (dòng trên) **trước** khi Admin duyệt tin React |
| :15 mỗi giờ | Hỏi Gemini về kỹ năng chờ duyệt có thể trùng (CSS3 → CSS, GitHub → Git…) | Nếu Gemini kết luận trùng thì tự gộp, điểm có thể đổi. Ngày 14/12 các mục tạo từ 13/12 vẫn chưa bị gộp | Không cần làm gì; nếu điểm lệch so với lần trước thì kiểm danh mục |
| 8:00 | Nhắc lịch phỏng vấn, tin và gói sắp hết hạn; email gợi ý việc làm | Chỉ tạo thông báo/email | Tránh quay video 8:00–8:45 |
| 8:30 | Tự chuyển đơn ≥ 80 sang "Đang xem xét", tự đóng đơn quá hạn | Đổi trạng thái đơn kịch bản (đúng thiết kế A4) | Tránh quay video 8:00–8:45 |
| 3:30 | Chấm lại toàn bộ bảng điểm | Không tập giờ này | — |

### 7.2 Sau mỗi lần tập

> **Kỹ năng mới AI tạo khi tập** (CSS3, GitHub, shadcn/ui, CSS Grid, Flexbox…) nằm ở Admin → Danh mục, trạng thái "Chờ duyệt". **Không Duyệt, không Từ chối trước 18/12.** Điểm phù hợp chỉ tính kỹ năng đã duyệt. Duyệt sẽ làm điểm demo thay đổi; Từ chối thì kỹ năng bị xoá và lần tập sau AI lại tạo lại. Để nguyên thì lần sau AI dùng lại đúng mục đó. Dọn sau buổi phản biện.

1. Dọn tin, đơn, lời mời của lần tập và trả lại lượt tự mời. Chạy ở máy có `.env` trỏ tới DB của Minh; lệnh tác động thẳng lên production (Q1). Chạy thử trước để xem số đếm:

   ```bash
   npm run prepare-demo --workspace=apps/server -- --only jobs --dry-run
   npm run prepare-demo --workspace=apps/server -- --only jobs
   ```

   Lệnh này xoá **mọi** tin `[Kịch bản]` của Mây Xanh, rồi dựng lại 7 tin kịch bản của `DEMO_SCRIPT.md`. Nhờ vậy phần dự phòng ở mục 6 vẫn còn dữ liệu. Lệnh cũng mở lại các cặp email gộp của bộ demo lớn. Production gửi email thật, nên lượt 8h sáng hôm sau sẽ gửi các email này tới địa chỉ `@large-demo.local` không có thật (thư bị trả về). Việc này không ảnh hưởng tới demo.
2. Đưa hồ sơ ứng viên tập về như ban đầu bằng `demo-flow` (mục 7.3), **sau** bước 1:

   ```bash
   npm run demo-flow --workspace=apps/server -- --reset-candidate uv-frontend-7 --dry-run
   npm run demo-flow --workspace=apps/server -- --reset-candidate uv-frontend-7
   ```

   Lệnh này phải chạy sau bước 1, vì CV đã dùng để nộp đơn thì không xoá được. Bước 1 xoá đơn trên tin `[Kịch bản]` trước, nhờ vậy CV được giải phóng.
3. Tạo lại hai tin nháp cho lần tập sau:

   ```bash
   npm run demo-flow --workspace=apps/server -- --drafts --rehearsal
   ```

### 7.3 Script `demo-flow` (`apps/server/scripts/demo-flow.ts`)

Script chỉ đụng `uv-frontend-3`, `uv-frontend-7`, `uv-frontend-8` và tin của `tuyendung-mayxanh`. Lệnh nào cũng có `--dry-run`. Mọi lệnh ghi thẳng lên DB và Redis của production (Q1).

| Lệnh | Làm gì |
|---|---|
| `--snapshot` | Chỉ đọc DB. Chụp kỹ năng, trường cá nhân và CV mặc định của ba ứng viên, ghi vào `scripts/data/demo-flow/snapshot.json`. **Đã chụp ngày 13/12, lúc hồ sơ còn sạch.** Không chạy lại sau khi đã tập, nếu không bản chụp sẽ ghi nhận cả hồ sơ đã bị sửa. |
| `--reset-candidate <email> [--clear-cv-quota]` | Xoá học vấn, kinh nghiệm, dự án, chứng chỉ, giải thưởng và CV không do seed tạo (dòng có id không bắt đầu bằng `clargedemo`). CV còn gắn với đơn thì giữ lại và báo ra. Trả kỹ năng, trường cá nhân và CV mặc định về bản chụp, rồi đánh dấu cần chấm lại điểm: điểm về như cũ sau lượt chấm kế tiếp (≤ 15 phút, hoặc Admin "Chạy ngay" → Chấm lại ứng viên đã sửa hồ sơ). `--clear-cv-quota` xoá bộ đếm "Phân tích CV" tuần và tháng của đúng tài khoản đó; bộ đếm toàn hệ thống (50 lần/tuần) vẫn giữ. |
| `--drafts [N] [--rehearsal]` | (Sửa 17/12.) Kho tin nháp của Mây Xanh cho N lượt tập, mặc định 4: mỗi lượt một tin Frontend (React, cần tuyển 2, bật tự mời ở ngưỡng 80) và một tin thu phí (nội dung ở mục 5.2). Chỉ **bù cho đủ** N tin nháp chưa dùng mỗi loại, chạy lại không tạo chồng. Tiêu đề thật, lấy lần lượt trong danh sách và không trùng tin nào của Mây Xanh. Tin nhận ra bằng **id** bắt đầu `cdemoflow`, không bằng tiêu đề, nên `prepare-demo` không dọn. `--rehearsal` thêm tiền tố `[Kịch bản] ` như cách cũ. |
| `--cleanup-drafts` | (Thêm 17/12.) Xoá mọi tin có id `cdemoflow` ở mọi trạng thái, cùng đơn, lời mời, hội thoại, và trả lại lượt tự mời hôm nay đã dùng cho các tin đó. Sau đó chạy `--reset-candidate`, rồi `--drafts`. |
| `--check-invite` | (Thêm 17/12, chỉ đọc.) Với mỗi tin Frontend của `--drafts` đang đăng: số suất còn lại (cần tuyển × H − lời mời đang giữ), và `uv-frontend-3/7/8` đứng thứ mấy trong hàng chờ ≥ ngưỡng, có được mời ở lượt kế tiếp không. Chạy sau khi đã "Chấm lại ứng viên". |

Có `--clear-cv-quota` thì tập bằng chính `uv-frontend-3` cũng được. Nhưng nên chừa lượt cho ngày quay video và ngày 18/12, vì bộ đếm toàn hệ thống không bị xoá.

---

## 8. Dữ liệu đọc ngày 13/12/2026 (chỉ SELECT)

- `uv-frontend-3`: 7 kỹ năng (mục 3), 1 CV, 4 đơn, 1 lời mời, đang bật nhận lời mời.
- Mây Xanh: gói Doanh nghiệp ACTIVE tới 27/02/2027 (100 tin/kỳ, 86 lời mời/ngày, H = 6). Tin: 33 đang đăng, 1 chờ duyệt, 7 nháp.
- Ứng viên có kỹ năng React đang bật nhận lời mời: 92 người. Số ứng viên ≥ 80 trên các tin Frontend đang đăng: 36–66 tùy tin.
- Tài khoản Admin trong DB: chỉ có `admin.test@internhub.local`.
- `prepare-demo --only check` lúc 17h ngày 13/12: mọi mục đạt. Mây Xanh còn 68/68 lượt tự mời trong ngày, không ứng viên nào chạm trần 10 lời mời/ngày. Hàng chờ Admin có **121 tin kiểm duyệt** đang chờ duyệt. Dòng "Chặn email" đọc từ `.env` ở máy chạy lệnh, **không phản ánh production** (production gửi email thật).
- `demo-flow --snapshot` ngày 13/12: `uv-frontend-3`, `-7`, `-8` chưa có dòng nào thêm ngoài seed. Bộ đếm "Phân tích CV" của `uv-frontend-3`: tuần 0/5, tháng 0/15.
- DB và Redis này cũng là DB và Redis của `minhbqinternhub.xyz` (so sánh host trong `.env` và `.env.production` ở máy Minh).

---

## 9. Nhật ký tập

| Ngày | Người | Tài khoản ứng viên | Điểm trước → sau | Có lời mời tự động? | Tin thu phí vào vùng | Ghi chú |
|---|---|---|---|---|---|---|
| 13/12 | Minh | `uv-frontend-7` | — (chưa ghi) | Có, 6 lời mời (2 tin React, 4 tin thu phí) | Không qua duyệt | Lần 1, chưa tính. Mây Xanh đang tắt duyệt tin nên cả hai tin được duyệt thẳng. Đã bật lại duyệt tin, chạy `prepare-demo --only jobs` (trả lại 6 lượt mời, dựng lại 7 tin kịch bản) và `demo-flow --drafts --rehearsal`. Chặng 1 thêm 15 kỹ năng, 1 học vấn, 1 CV: đã reset `uv-frontend-7` bằng `demo-flow --reset-candidate --clear-cv-quota` |
| 14/12 | Minh | `uv-frontend-7` | **47% → 85%** (tin "Intern Frontend Developer (React)" của Norvika, Hà Nội) | Chưa tới chặng 3 | Chưa tới chặng 2 | Chặng 1 đạt. Bắt buộc 2/4 → 4/4 (thêm JavaScript, React); ưu tiên 0/3 → 2/3 (thêm Git, REST API; còn thiếu Figma); độ tin cậy Cao. Mỗi kỹ năng AI thêm được ghi 1 năm. Nút hiện "Ứng tuyển lại" vì tài khoản đã có đơn cũ ở tin này |
| 14/12 | Minh | `uv-frontend-7` | Tin React Mây Xanh: **75** (dưới ngưỡng 80) | Có 2 lời mời, nhưng **không** cho `uv-frontend-7` (ung-vien-0269 = 83, uv-frontend-1 = 81) | **Đề xuất từ chối** (82 điểm, chặn vì "phí đào tạo") | Chặng 2 đạt phần chấm chất lượng: tin React 95, "Đề xuất duyệt". Nhưng khi bấm Áp dụng, cả 12 kỹ năng AI bóc ra đều là **Bắt buộc** (có Tailwind CSS, Next.js, shadcn/ui, APISIX, GitHub), nên chỉ 2 ứng viên đạt ≥ 80. `uv-frontend-7` thiếu Tailwind CSS, Next.js, shadcn/ui |
| 14/12 | Minh | `uv-frontend-1` (thay cho chặng 3) | 81 | Có (AUTO, 81) → **Đã nhận** | — | Chặng 3 đạt: nhận lời mời → đơn tạo ở "Đang xem xét" → Rút gọn → Phỏng vấn; lịch 15/12 9:00 tại văn phòng (địa chỉ công ty điền sẵn). Lần tập 14/12 xong cả 3 chặng. Lần sau: làm lại chặng 2 theo bộ kỹ năng chỉnh (5 bắt buộc, 4 ưu tiên, bỏ 3) để `uv-frontend-7` qua 80 |
