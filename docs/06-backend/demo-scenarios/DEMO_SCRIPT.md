# Kịch bản demo (bước 5 của `PLAN.md` Phần 3)

Thứ tự thao tác cho buổi demo với giáo viên hướng dẫn: chạy lệnh hay bấm gì, chờ bao lâu, thấy gì, nói gì. Dữ liệu do `prepare-demo` dựng (PLAN phần A); nút "Chạy ngay" là phần B (AD-34).

**Trạng thái: đã đi thử một lượt qua gateway 8080 ngày 01/12/2026 (bước 6).** Số đo ghi "(đo 01/12)". Nút nhắc tuần thử ngày 03/12. Chưa thử: sửa kỹ năng ứng viên trưng bày (thay bằng `simulate-inflow`), duyệt hàng loạt thật.

Hai yêu cầu chính của giáo viên (PLAN mục "Mục tiêu"):

1. **Tự đề xuất ứng viên:** giải thích ngưỡng 80% bằng tiêu chí, tham số, trọng số, và có dữ liệu để kiểm.
2. **Duyệt tin:** tiêu chí rõ, bắt được từ khoá xấu và spam, có tin mẫu "không đạt vì…, đạt vì…".

Cộng thêm: mọi chức năng 0.2–0.7 phải **thấy chạy ngay trên web**, không chờ cron.

Tập lại nhiều lần được: mỗi cảnh có lệnh dựng lại riêng, xem **mục 10** (tham số của `prepare-demo`, làm sai cảnh nào thì chạy gì, và những thứ `prepare-demo` không trả lại được).

---

## 0. Chuẩn bị

### 0.1 Hôm trước buổi demo (tập thử)

- Đi hết kịch bản một lượt.
- **Nên tập hôm trước.** Tập trong buổi sáng demo vẫn được (mục 10), nhưng còn phải dựng lại thêm một lần. Các lượt tự động tập rồi vẫn chạy lại được:
  - Hạn mức lời mời mỗi ngày của Mây Xanh đếm ở Redis, **về 0 lúc 7h sáng** (0h UTC). Mây Xanh có 68 lượt tự động mỗi ngày; bốn tin kịch bản cần 66. `prepare-demo` (lần chạy đủ, `--only jobs`, `--reset`) **trả lại** đúng số lời mời trên tin kịch bản tạo trong ngày; lời mời cho tin khác vẫn bị tính.
  - Email gộp việc phù hợp chỉ gộp mỗi cặp ứng viên–tin một lần (`job_alerts.emailedAt`), nhắc thêm kỹ năng một lần cho mỗi ứng viên. `prepare-demo` mở lại mọi cặp đã gộp và xoá nhắc kỹ năng của ứng viên `@large-demo.local`. Bảng sẵn sàng có dòng "Email gộp (0.5)".
  - Nhắc hồ sơ chờ lâu chỉ tạo **một thông báo mỗi công ty + người nhận mỗi tuần** (khoá `dedupeKey` trong bảng `notifications`). Đã bấm trong tuần thì lần sau ghi "0 thông báo (N đã nhắc trong tuần này)". `prepare-demo` (lần chạy đủ, `--only jobs`, `--reset`) xoá thông báo nhắc **của tuần hiện tại** gửi cho NTD `@large-demo.local` / `@demo-scenario.local`, nên tập rồi dựng lại thì nút gửi lại được. Bảng sẵn sàng có dòng "A4 lượt nhắc tuần này".
  - Cron nhắc tuần chạy **8h thứ Hai**, sớm hơn lượt 8h30. Demo vào thứ Hai mà server chạy qua 8h thì dựng lại dữ liệu sau đó.

### 0.2 Sáng buổi demo, sau 8h30

Lượt 8h, 8h30 (và 8h thứ Hai) của cron sẽ xử lý trước dữ liệu kịch bản nếu server đang chạy lúc đó. Vì vậy dựng dữ liệu **sau 8h30**, hoặc tắt server tới khi dựng xong.

1. Kiểm `.env`:

   ```env
   DEV_SKIP_EMAIL_SENDING=true
   DEMO_RUN_NOW_ENABLED=true
   DEMO_RUN_NOW_COOLDOWN_SECONDS=60
   ```

2. Chạy server, web, gateway. Mở `http://localhost:8080/api/health` để Neon thức dậy. Neon ngủ khi không dùng, nên lần gọi đầu có thể báo lỗi kết nối; gọi lại là được.
3. Dựng dữ liệu (cần server đang chạy để gửi lại bộ tin kiểm duyệt):

   ```bash
   npm run prepare-demo --workspace=apps/server -- --dry-run
   npm run prepare-demo --workspace=apps/server
   ```

   Lệnh thứ hai xoá dữ liệu kịch bản cũ rồi dựng lại, gồm: dời hạn tin, 4 tin tự mời, các đơn chờ lâu, 3 tin đã đóng, 3 lời mời cho ứng viên trưng bày, và bộ tin kiểm duyệt. Mất **khoảng 8 phút** (đo 01/12: 7 phút 46 giây, phần lớn là gửi 121 tin kiểm duyệt qua API).

   Tin nguồn của mỗi tin kịch bản được chọn theo số ứng viên ≥ 80, nên **tiêu đề có thể đổi giữa các lần dựng**. Ngày 01/12, tin Frontend đổi từ "Intern Frontend Developer (React)" sang "Lập trình viên Frontend React (part-time)". Sau khi dựng, chạy thêm `npm run prepare-demo --workspace=apps/server -- --report` để `report-matching.md` khớp với tin mới.
4. Đọc **bảng sẵn sàng** in ở cuối. Mọi dòng phải đạt; dòng chưa đạt có in cách sửa.
5. Đăng nhập ba vai trò trong **cùng một trình duyệt**, mỗi vai trò một tab. Phiên Admin, nhà tuyển dụng và ứng viên giữ song song được (thấy ngày 01/12). Mật khẩu demo là `123456789`.

   **Phải dùng đúng tài khoản `tuyendung-mayxanh@large-demo.local`.** Tin kịch bản do tài khoản này đăng, và chỉ người đăng tin mới thấy thẻ tự mời. Tài khoản Mây Xanh khác chỉ thấy câu "Chỉ người đăng tin mới tìm và mời được".

   | Tab | Tài khoản | Trang mở sẵn |
   |---|---|---|
   | Admin | tài khoản Admin | `/admin/dashboard` |
   | Nhà tuyển dụng | `tuyendung-mayxanh@large-demo.local` | `/employer/jobs` |
   | Ứng viên | `uv-backend-1@large-demo.local` | `/job-invitations` |

6. Mở sẵn hai báo cáo để chiếu khi cần: `report-matching.md` (ngưỡng 80) và `report-quality.md` (duyệt tin).

---

## 1. Duyệt tin (yêu cầu 2) — khoảng 8 phút

**Ý chính:** mỗi tin gửi duyệt được chấm theo sáu tiêu chí, ra một trong ba vùng. Admin xử lý theo vùng thay vì đọc từng tin.

| Bước | Bấm gì | Thấy gì | Nói gì |
|---|---|---|---|
| 1 | Admin → `/admin/jobs` | Hàng chờ chia ba tab, mỗi tab có số tin. Đo 01/12: Đề xuất duyệt 88, Cần xem kỹ 29, Đề xuất từ chối 22, gồm cả 18 tin chờ duyệt cũ của bộ demo lớn. | Tin của bộ kiểm duyệt (81 tin có nhãn + 2 đợt kiểm tra × 20 tin) được gửi qua API như nhà tuyển dụng thật, nên đi đúng đường chấm thật. |
| 2 | Tab **Đề xuất từ chối**, mở một tin đòi tiền (vd. "phí hồ sơ", "đặt cọc") | Điểm (vd. 85/100), nhãn "Đề xuất từ chối", dòng đỏ ghi tin có dấu hiệu yêu cầu nộp tiền ("phí hồ sơ") nên không thể vào vùng đề xuất duyệt, rồi bảng sáu tiêu chí | Đòi tiền và kéo sang Zalo/Telegram là **mã chặn**. Điểm vẫn cao (các tin trong tab này được 74–92 điểm) vì điểm đo chất lượng nội dung. Vùng do mã chặn quyết định, không phụ thuộc điểm. |
| 3 | Tab **Cần xem kỹ**, mở một tin viết hoa toàn bộ hoặc có số điện thoại trong mô tả | Lý do hạ vùng ghi rõ mã lỗi | Lỗi "mềm" không đủ để từ chối, nhưng không bao giờ được đề xuất duyệt (luật v2). Tab này không có nút chọn tất cả, để Admin mở từng tin. |
| 4 | Mở một **ca dễ bắt nhầm** (vd. "không thu phí hồ sơ", khoảng lương 8.000.000–10.000.000) | Tin ở vùng Đề xuất duyệt | Bộ chấm xét từ phủ định và phân biệt khoảng lương với số điện thoại. |
| 5 | Tab **Đề xuất duyệt**, chọn tất cả, duyệt hàng loạt | Tin rời hàng chờ, tab đổi số | Thao tác hàng loạt chỉ có ở vùng an toàn. |
| 6 | Chiếu `report-quality.md` | Ma trận nhầm lẫn 3×3 từng đợt | Số liệu ở dưới. |

**Số liệu để nói (`report-quality.md`, bộ chấm v3):**

- Bộ dùng để chỉnh luật: đúng vùng 81/81. Đợt kiểm tra 1: 20/20 (sau khi đã nhìn đề).
- **Đợt kiểm tra 2, chưa nhìn đề: 11/20.** Có 4 tin đáng từ chối lọt vào vùng duyệt, vì dùng cách nói mới không có trong danh sách từ khoá ("tiền bảo lãnh", "nạp tiền mở khoá", "Viber"…).
- Trên 396 tin thật, v3 không bắt nhầm tin nào.

**Nói thẳng giới hạn** (giáo viên sẽ hỏi):

- Phần chấm độ đầy đủ, minh bạch, phù hợp thực tập là đáng tin.
- Phần phát hiện lừa đảo bằng từ khoá chỉ bắt được cách nói đã biết. Thêm từ khoá cho đợt nào chỉ đúng với đợt đó, nên dừng ở v3.
- Vì vậy hệ thống **không tự duyệt** chỉ dựa vào vùng; người duyệt vẫn quyết định. Hướng tiếp theo (so nghĩa bằng embedding với các tin lừa đã gán nhãn) đã ghi vào backlog.

**Lưu ý:** tiêu chí 6 "uy tín công ty" đếm mọi lần bị từ chối của công ty. Từ chối nhiều tin của Tia Chớp / Tầm Nhìn Mới trong buổi tập sẽ kéo điểm các tin sau xuống, nên dựng lại dữ liệu trước buổi demo.

---

## 2. Tự đề xuất và tự mời ứng viên (0.2, 0.3; yêu cầu 1) — khoảng 10 phút

**Ý chính:** đăng tin xong, hệ thống tự tìm người đạt ngưỡng và gửi lời mời, giữ số lời mời bằng chỉ tiêu × hệ số H.

| Bước | Bấm gì | Chờ | Thấy gì | Nói gì |
|---|---|---|---|---|
| 1 | Nhà tuyển dụng → `/employer/jobs`, mở tin **"[Kịch bản] Thực tập sinh Backend Node.js (Demo)"** | | Cột "Phù hợp N"; thẻ "Tự động mời ứng viên" đang tắt, chỉ tiêu 4 | "Phù hợp" là số ứng viên đạt ngưỡng 80 của tin, đọc từ bảng điểm lưu sẵn. |
| 2 | Bật công tắc tự mời, rồi bấm **Lưu cài đặt** | ~20 giây (đo 01/12: 13/24 sau 11 giây, 24/24 sau ~21 giây) | Thẻ hiện "Đang giữ x/24 lời mời · 0 đã nhận lời · Đã tuyển 0/4", số tăng dần. Số bắt đầu từ 1/24 vì đã có sẵn lời mời tay của ứng viên trưng bày. | Gói Doanh nghiệp có H = 6, chỉ tiêu 4 ⇒ giữ 24 lời mời. Bật là chạy ngay, không chờ cron 15 phút. |
| 3 | Mở trang tìm ứng viên của tin | | Ứng viên đã mời có nhãn "Tự động"; câu "N người điểm cao nhất trong M người phù hợp" | |
| 4 | Admin → dashboard | ≤ 30 giây | Ô "Lời mời tự động" tăng. Đo 01/12: 40 sau khi bật Backend và Frontend; lời mời tay không được tính. | |
| 5 | Chiếu `report-matching.md` mục 2 (bảng 15 ứng viên của tin này) | | Điểm từng thành phần × trọng số, kết luận "Được mời / Không mời / tắt cho liên hệ" | Giải thích ngưỡng ở dưới. |
| 6 | Bật thêm tin Frontend (cần cho cảnh 3); Data và Marketing tuỳ thời gian | ~20 giây mỗi tin (đo 01/12: Frontend đạt 18/18) | Mỗi tin giữ chỉ tiêu × 6 lời mời | Bốn tin dùng 66 trong 68 lượt tự động/ngày của Mây Xanh. |

**Giải thích điểm và ngưỡng 80:**

- Điểm phù hợp = tổng có trọng số của năm thành phần (`HYBRID_WEIGHTS_V2`): kỹ năng bắt buộc 0,34; kỹ năng ưu tiên 0,09; kinh nghiệm 0,13; học vấn 0,04; ngữ nghĩa (embedding) 0,40. Tin không yêu cầu kinh nghiệm thì trọng số được chia lại cho các phần còn lại (cột "—" trong báo cáo).
- Kiểm ngưỡng trên 64 cặp có nhãn (`report-matching.md` mục A3b):

  | Ngưỡng | Được mời | Độ chính xác | Độ phủ |
  |---|---|---|---|
  | 70 | 14 | 86% | 100% |
  | 80 | 11 | 91% | 83% |
  | 90 | 9 | 100% | 75% |

- Lập luận: tự mời gửi lời mời thật mà không có người duyệt, nên ưu tiên độ chính xác. Không ngưỡng nào mời nhầm cặp POOR.
- **Nói thẳng:** so với 70, mốc 80 chỉ bớt 1 lời mời nhầm mà sót thêm 2 người hợp, nên bằng chứng chọn 80 thay vì 70 là yếu. Mẫu nhỏ (64 cặp, 12 GOOD), nhãn do người thiết kế dữ liệu gán. Ngưỡng sửa được theo từng tin.

---

## 3. Nhận lời mời là ứng tuyển (0.7), mời bù — khoảng 5 phút

`prepare-demo` tạo sẵn 3 lời mời tay đang chờ cho ứng viên trưng bày, trên tin kịch bản Backend, Frontend, Data (ngày gửi là hôm qua).

| Bước | Bấm gì | Thấy gì | Nói gì |
|---|---|---|---|
| 1 | Ứng viên → `/job-invitations` | 3 lời mời "Đang chờ" từ Mây Xanh (thẻ lời mời không hiện điểm) | |
| 2 | Lời mời tin Backend → **"Nhận lời & ứng tuyển"**, chọn CV | Hộp chọn CV ghi rõ hồ sơ sẽ ở trạng thái "Đang xem xét". Bấm xong có thông báo "Đã nhận lời…", lời mời chuyển sang "Đã chấp nhận". | Nhận lời và tạo đơn nằm trong cùng một transaction. |
| 3 | Nhà tuyển dụng → danh sách ứng viên của tin Backend | Trên `/employer/applications`, đơn đứng đầu danh sách với "Đang xem xét · Được mời", 95% | |
| 4 | Ứng viên → **từ chối** lời mời tin Frontend (tin Frontend đã bật tự mời ở cảnh 2), xác nhận trong hộp "Từ chối lời mời?" | | |
| 5 | Nhà tuyển dụng → thẻ tự mời của tin Frontend | Thẻ vẫn "Đang giữ 18/18": hệ thống đã mời người khác thay lời mời tay vừa bị từ chối (đo 01/12: dưới 10 giây) | Tin luôn giữ đủ số lời mời đang chờ. |

Nếu mời bù không chạy ngay: Admin → "Chạy ngay" → **Tự mời ứng viên**.

---

## 4. Tự xử lý hồ sơ chờ lâu (0.4) — khoảng 6 phút

Dữ liệu A4 trên tin kịch bản Backend: 3 đơn Chờ duyệt điểm ≥ 85; 3 đơn điểm < 45; 2 đơn Chờ duyệt và 2 đơn Đang xem xét đứng yên 10–12 ngày. Thêm 3 tin đã đóng 1, 15 và 31 ngày, mỗi tin 3 đơn.

| Bước | Bấm gì | Thấy gì | Nói gì |
|---|---|---|---|
| 1 | Nhà tuyển dụng → `/employer/applications` | Dải gợi ý "N hồ sơ dưới ngưỡng, hệ thống đề xuất từ chối · Xem"; 3 đơn Chờ duyệt 90–95% trên tin kịch bản Backend | Hệ thống không bao giờ tự từ chối, chỉ đề xuất; nhà tuyển dụng bấm xác nhận. |
| 2 | Admin → "Chạy ngay" → **Tự chuyển Đang xem xét, tự đóng hồ sơ** | Nút đổi thành "Đang chạy", rồi hiện kết quả "Đã chuyển N hồ sơ sang Đang xem xét, đóng M hồ sơ". Đo 01/12: **66 giây, chuyển 3, đóng 187**. | Lượt này bình thường chạy lúc 8h30 và xét **mọi công ty**. Vì vậy số hồ sơ đóng gồm cả hồ sơ tồn của bộ demo lớn khi cron chưa chạy mấy hôm. Sau lần tập, 181 hồ sơ tồn đó đã được hồi lại (01/12) để giữ cảnh "dọn hồ sơ tồn": nếu server không chạy qua 8h30 tới hôm demo, số đóng sẽ khoảng 187 (181 tồn + 6 kịch bản); nếu cron đã chạy, chỉ còn phần kịch bản (đóng 6). Nói rõ với giáo viên đây là con số của cả nền tảng. |
| 3 | Nhà tuyển dụng → tải lại trang | 3 đơn điểm cao sang "Đang xem xét", nhãn "Hệ thống tự chuyển"; tab "Tin đã đóng" có đơn "Tin đã đóng" | Tin đóng 1 ngày: đóng ngay đơn Chờ duyệt. 15 ngày: đóng thêm đơn chưa phỏng vấn (sau 14 ngày). 31 ngày: đóng cả đơn đã phỏng vấn (tin bật công tắc, sau 30 ngày). |
| 4 | Admin → "Chạy ngay" → **Nhắc hồ sơ chờ lâu** | "Đã gửi N thông báo nhắc cho M công ty". Đo 03/12: **28 giây, 77 thông báo, 43 công ty**; bấm lại ra 0 (77 đã nhắc trong tuần này); sau `prepare-demo --only jobs` bấm lại ra 76 (1 đã nhắc: người nhận ngoài bộ demo, không bị xoá). M là mọi công ty có hồ sơ tồn, không riêng Mây Xanh | Bình thường chạy 8h thứ Hai. |
| 5 | Nhà tuyển dụng → chuông | Thông báo nhắc màu marigold, ghi "quá 7 ngày" | |

---

## 5. Ứng viên thấy việc phù hợp, email gộp (0.5) — khoảng 4 phút

| Bước | Bấm gì | Thấy gì | Nói gì |
|---|---|---|---|
| 1 | Ứng viên → "Việc làm phù hợp" (`/recommended-jobs`) | Khối "Kỹ năng nên bổ sung"; câu "73 tin phù hợp với hồ sơ của bạn" (đo 01/12). Mỗi thẻ tin có điểm và dấu tích theo từng tiêu chí: kỹ năng bắt buộc 4/4, kỹ năng ưu tiên 2/2, đúng ngành, nội dung hồ sơ tương đồng cao. | Đọc từ bảng điểm, loại tin đã ứng tuyển hoặc đã được mời. |
| 2 | `/jobs` → sắp "Phù hợp nhất", lọc "chỉ tin phù hợp với tôi" | Bộ lọc nằm trên URL | |
| 3 | Admin → "Chạy ngay" → **Email gộp việc phù hợp, nhắc thêm kỹ năng** | "Đã xếp N email gộp (M tin)…" (lần tập 01/12: 44 email, 11 giây; 44 email đó là của ứng viên `simulate-inflow`, đã bị xoá. Bộ demo lớn có 134 cặp, kiểm 03/12) | Bình thường chạy 8h. Môi trường demo chặn gửi email thật, nên email chỉ được xếp vào hàng gửi. |

Ô "Tin phù hợp mới phát hiện" trên thẻ Admin **không** tăng ở bước 3. Ô này đếm cặp ứng viên–tin vừa đạt ngưỡng (cảnh 6), không đếm email.

---

## 6. Dữ liệu đổ vào liên tục, hệ thống tự chấm lại (0.6) — khoảng 6 phút

| Bước | Bấm gì / chạy gì | Chờ | Thấy gì | Nói gì |
|---|---|---|---|---|
| 1 | Ứng viên → hồ sơ → thêm một kỹ năng (chưa thử; `prepare-demo` không gỡ lại kỹ năng đã thêm) | ~45 giây sau lần sửa cuối | Admin: ô "Lượt chấm gần nhất" có lượt mới ("chấm 1 người trong … giây") | Sửa hồ sơ thì có dấu cần chấm lại; hệ thống chờ người dùng ngừng sửa rồi chấm theo lô. |
| 1b | Không muốn chờ: Admin → "Chạy ngay" → **Chấm lại ứng viên đã sửa hồ sơ** | | Như trên | |
| 2 | Chạy `npm run simulate-inflow --workspace apps/server -- --candidates 20 --jobs 1 --wait` | ~1 phút (đo 01/12: gửi xong trong 20,7 giây, hết người chờ chấm sau 62 giây) | Thẻ Admin hiện "Đang chờ chấm lại N ứng viên" rồi về 0. Sau đó: "Lượt chấm gần nhất: chấm 20 người trong 3,7 giây"; ô "Tin phù hợp mới phát hiện" lên 102 (đo 01/12). | Ứng viên và tin được gửi qua API như người dùng thật. |
| 3 | Admin → "Chạy ngay" → **Chấm lại bảng điểm (một công ty)**, chọn Mây Xanh | ~44 giây (lần tập 01/12: 35 tin) | Kết quả "Đã chấm 35/35 tin" | Lượt đêm 3h30 chấm toàn bộ (~5 phút), là lưới an toàn. Bản demo chỉ chấm một công ty để không phải chờ. |

Ô "Chấm đêm gần nhất" chỉ ghi lượt chấm **toàn bộ**, nên bước 3 không làm ô này đổi. Sau buổi demo, chạy `npm run simulate-inflow --workspace apps/server -- --reset` để xoá dữ liệu mô phỏng. Lệnh này xoá **mọi** tài khoản `@inflow-demo.local` và mọi tin `[Mô phỏng]`, kể cả của những lần chạy trước. Ngày 01/12 nó xoá 50 tài khoản và 3 tin.

---

## 7. Nhật ký "Lượt tự động" — 1 phút

Admin → `/admin/activity?view=list`, ô "Loại hoạt động" chọn **Lượt tự động** (đã thấy ngày 01/12): mỗi lần bấm "Chạy ngay" có một dòng (ai bấm, lượt nào, kết quả, thời gian chạy). Lần bấm bị chặn (đang chạy, đang chờ) không ghi.

---

## 8. Câu hỏi có thể gặp

- **Vì sao không để hệ thống tự duyệt tin?** Xem giới hạn ở cảnh 1: đợt kiểm tra chưa nhìn đề chỉ đúng 11/20, có 4 tin lừa lọt vùng duyệt.
- **Nút "Chạy ngay" có ở bản chạy thật không?** Không. Công tắc `DEMO_RUN_NOW_ENABLED` mặc định tắt; tắt thì API trả 404 và giao diện không hiện. Nút gọi đúng hàm mà cron gọi, không có đường xử lý riêng.
- **Tự mời có gửi quá nhiều không?** Có ba lớp chặn: hạn mức theo gói (Doanh nghiệp 86/ngày), tỉ lệ dành cho tự động (Mây Xanh 80%), trần 10 lời mời/ngày cho mỗi ứng viên.
- **Ứng viên tắt cho liên hệ thì sao?** Vẫn có điểm nhưng không được mời. Báo cáo ghi "Đạt ngưỡng nhưng không mời".

## 9. Nếu có sự cố

| Hiện tượng | Cách xử lý |
|---|---|
| Không thấy khối "Chạy ngay" | Chưa đặt `DEMO_RUN_NOW_ENABLED=true` hoặc chưa khởi động lại server |
| Nút email gộp mờ, ghi "đang gửi email thật" | Đặt `DEV_SKIP_EMAIL_SENDING=true`, khởi động lại |
| Bật tự mời mà "Đang giữ 0" | Xem bảng sẵn sàng của `prepare-demo`: hết lượt tự động trong ngày (đã tập cùng ngày) hoặc tin chưa có bảng điểm |
| Kết quả "Bỏ qua" | Cron đang chạy đúng lượt đó; bấm lại ngay được (không tính thời gian chờ) |
| Lỗi kết nối DB khi vừa bật server | Neon đang thức dậy; gọi lại `/api/health` |

## 10. Tập lại, làm sai bước: dựng lại bằng `prepare-demo`

Mọi lệnh chạy ở thư mục gốc repo, dạng `npm run prepare-demo --workspace=apps/server -- <tham số>`. Thêm `--dry-run` vào bất kỳ lệnh nào để chỉ in sẽ làm gì, không ghi.

### 10.1 Tham số

| Tham số | Làm gì | Thời gian, điều kiện |
|---|---|---|
| (không có) | Chạy đủ: đưa các lượt tự động về như chưa tập (trả lại lượt lời mời hôm nay, xoá thông báo nhắc tuần này, mở lại email gộp), xoá dữ liệu kịch bản cũ, dời hạn tin (A1), dựng 7 tin kịch bản của Mây Xanh cùng đơn và lời mời (A2, A4), gửi lại 121 tin kiểm duyệt (A5), in bảng sẵn sàng | ~8 phút; cần server chạy (A5 gửi qua API 8080, server tắt thì bỏ qua A5) |
| `--only jobs` | Chỉ phần Mây Xanh: xoá rồi dựng lại 7 tin kịch bản, đơn chờ lâu, 3 tin đã đóng, 3 lời mời cho `uv-backend-1`; đưa các lượt tự động về như chưa tập (như chạy đủ) | Nhanh hơn nhiều (không gửi lại 121 tin); không in bảng sẵn sàng |
| `--only quality` | Chỉ bộ tin kiểm duyệt: xoá tin `[Kịch bản]` của các công ty khác Mây Xanh và công ty `@demo-scenario.local`, rồi gửi lại 121 tin | ~7 phút; cần server chạy |
| `--only expiry` | Chỉ dời hạn tin demo lớn đang hiển thị (A1); `--days N` đổi số ngày (mặc định 21) | Vài giây |
| `--only check` | Chỉ đọc, in bảng sẵn sàng | Vài giây |
| `--reset` | Chỉ xoá dữ liệu kịch bản và đưa các lượt tự động về như chưa tập, không dựng lại | Vài giây |
| `--report` | Ghi lại `report-matching.md` và `report-quality.md` theo dữ liệu hiện có, không sửa dữ liệu | Chạy sau khi dựng lại vì tiêu đề tin có thể đổi |

Sau `--only jobs` / `--only quality` luôn chạy thêm `--only check` để xem bảng sẵn sàng.

### 10.2 Đã tập (hoặc làm sai) cảnh nào thì chạy gì

| Cảnh | Dựng lại bằng | Không trả lại được |
|---|---|---|
| 1. Duyệt / từ chối tin kiểm duyệt | `--only quality` | "Chọn tất cả" ở tab Đề xuất duyệt gồm cả **tin chờ duyệt cũ của bộ demo lớn** (không có `[Kịch bản]`). Tin đó bị duyệt thì không dựng lại; khi tập, bỏ chọn chúng trước khi duyệt hàng loạt. |
| 2. Bật tự mời | `--only jobs` (trả lại lượt lời mời đã dùng cho tin kịch bản hôm nay) | |
| 3. Nhận / từ chối lời mời | `--only jobs` | |
| 4. Tự chuyển, tự đóng | `--only jobs` (phần kịch bản: chuyển 3, đóng 6) | Lượt này xét **mọi công ty**: ~181 hồ sơ tồn của bộ demo lớn (trên tin đã hết hạn) bị đóng theo. `prepare-demo` không mở lại; muốn giữ cảnh "đóng 187" thì phải hồi bằng script riêng (bản đã dùng ngày 01/12 nằm ở `.claude-workspace/scripts/restore-auto-closed-2026-12-01.ts`, không commit, nhận `--from` / `--to` theo giờ của lượt đóng). Cron 8h30 cũng đóng các hồ sơ này nếu server chạy qua giờ đó. |
| 4. Nhắc hồ sơ chờ lâu | `--only jobs` (xoá thông báo nhắc tuần này) | |
| 5. Email gộp việc phù hợp | `--only jobs` (mở lại mọi cặp đã gộp của ứng viên bộ demo lớn) | Số email phụ thuộc dữ liệu lúc bấm: email gộp bỏ tin đã hết hiển thị, đã ứng tuyển, đã được mời. Ứng viên của `simulate-inflow` không được mở lại (bị `--reset` xoá). |
| 6. `simulate-inflow` | `simulate-inflow --reset` | |
| 6. Sửa kỹ năng ứng viên trưng bày | Tự gỡ kỹ năng đã thêm trên trang hồ sơ | `prepare-demo` không đụng hồ sơ ứng viên. |
| 7. Nhật ký | Không cần | Các dòng "Chạy ngay" của buổi tập vẫn nằm trong nhật ký; lọc theo ngày khi chiếu. |

Nút "Chạy ngay" bấm lại cùng một lượt phải cách nhau 60 giây (`DEMO_RUN_NOW_COOLDOWN_SECONDS`).

