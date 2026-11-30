# Báo cáo giải thích ngưỡng 80% của tự đề xuất ứng viên

Sinh bởi `npm run prepare-demo --workspace=apps/server -- --report` lúc 22:11:49 30/11/2026. Không sửa tay: chạy lại lệnh để cập nhật. Plan: `docs/06-backend/demo-scenarios/PLAN.md` mục A3.

## 1. Điểm phù hợp được tính thế nào

Điểm 0–100 của một cặp ứng viên–tin là tổng có trọng số của năm thành phần, mỗi thành phần 0–1 (`ScoringJobMatcher`, cấu hình `hybrid-v2`):

| Thành phần | Cách tính | Trọng số |
|---|---|---|
| Kỹ năng bắt buộc | tỉ lệ kỹ năng bắt buộc của tin mà hồ sơ có | 0,3429 |
| Kỹ năng ưu tiên | tỉ lệ kỹ năng ưu tiên mà hồ sơ có | 0,0857 |
| Kinh nghiệm | so số năm kinh nghiệm (của tin và của từng kỹ năng) với hồ sơ; đủ = 1, thiếu một phần = điểm một phần | 0,1286 |
| Học vấn | ngành học đúng ngành chính = 1, ngành liên quan = 0,65, khác ngành = 0 | 0,0429 |
| Ngữ nghĩa | độ tương đồng nội dung hồ sơ và tin bằng mô hình ngôn ngữ (cosine của embedding), chuẩn hoá về 0–1 theo `(cosine − 0,4442) / (0,7277 − 0,4442)` | 0,4000 |

Thành phần nào tin không yêu cầu (ví dụ không ghi số năm kinh nghiệm, không chọn ngành) thì bỏ ra, trọng số của nó chia lại theo tỉ lệ cho các thành phần còn lại. Điểm = round(100 × Σ trọng số thực dùng × điểm thành phần).

**Vì sao các trọng số này:** chọn trên bộ đánh giá Job Matcher GĐ2 (64 cặp có nhãn, chia dev / test). Trên tập dev, cấu hình semantic 0,4 thắng cả lưới {0,2; 0,3; 0,4} theo tương quan thứ hạng Spearman (0,789 so với 0,671 của bộ chấm chỉ dùng luật), NDCG@3 (0,965 so với 0,904) và không thêm ca dương tính giả. Phần còn lại giữ đúng tỉ lệ 0,4 : 0,1 : 0,15 : 0,05 của cấu hình trước. Lo / hi = trung vị cosine của cặp POOR / GOOD trên tập dev. Chi tiết: `docs/06-backend/job-matcher-phase2/eval/eval-results.md`.

**Ngưỡng tự mời:** ứng viên được hệ thống tự mời khi điểm ≥ ngưỡng của tin (mặc định 80), ứng viên bật cho liên hệ, chưa ứng tuyển / chưa được mời tin đó, chưa nhận đủ 10 lời mời trong ngày, và công ty còn hạn mức. Phần 3 kiểm mốc 80 trên bộ nhãn.

## 2. Ví dụ trên các tin kịch bản

Mỗi tin lấy 15 ứng viên trong bảng điểm, chia đều ba dải. Ô thành phần ghi `điểm × trọng số thực dùng`; thành phần không áp dụng (ví dụ tin không yêu cầu kinh nghiệm) ghi `—` và trọng số của nó được chia lại cho các thành phần còn lại. "Điểm lưu" là điểm trong bảng điểm (job đêm / lúc tạo tin), "Tính lại" là điểm chấm lại lúc chạy báo cáo; hai số lệch nhau chỉ khi hồ sơ vừa được sửa.

### [Kịch bản] Thực tập sinh Backend Node.js (Demo)

Ngưỡng tự mời của tin: 80.

| # | Dải | Điểm lưu | Tính lại | Kỹ năng bắt buộc | Kỹ năng ưu tiên | Kinh nghiệm | Học vấn | Ngữ nghĩa | Kết luận | Giải thích của hệ thống |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | rất hợp (≥ 90) | 95 | 95 | 100 × 39% | 50 × 10% | — | 100 × 5% | 100 × 46% | **Được mời** | Có đủ 3/3 kỹ năng bắt buộc. Có 1/2 kỹ năng ưu tiên. |
| 2 | rất hợp (≥ 90) | 95 | 95 | 100 × 39% | 100 × 10% | — | 100 × 5% | 89 × 46% | **Được mời** | Có đủ 3/3 kỹ năng bắt buộc. Có 2/2 kỹ năng ưu tiên. |
| 3 | rất hợp (≥ 90) | 95 | 95 | 100 × 39% | 100 × 10% | — | 0 × 5% | 100 × 46% | **Được mời** | Có đủ 3/3 kỹ năng bắt buộc. Có 2/2 kỹ năng ưu tiên. |
| 4 | rất hợp (≥ 90) | 90 | 90 | 100 × 39% | 50 × 10% | — | 0 × 5% | 100 × 46% | Đạt ngưỡng nhưng không mời (ứng viên tắt cho liên hệ) | Có đủ 3/3 kỹ năng bắt buộc. Có 1/2 kỹ năng ưu tiên. |
| 5 | rất hợp (≥ 90) | 90 | 90 | 100 × 39% | 50 × 10% | — | 0 × 5% | 100 × 46% | **Được mời** | Có đủ 3/3 kỹ năng bắt buộc. Có 1/2 kỹ năng ưu tiên. |
| 6 | quanh ngưỡng (75–85) | 83 | 83 | 100 × 39% | 0 × 10% | — | 0 × 5% | 94 × 46% | **Được mời** | Có đủ 3/3 kỹ năng bắt buộc. Có 0/2 kỹ năng ưu tiên. |
| 7 | quanh ngưỡng (75–85) | 82 | 82 | 67 × 39% | 100 × 10% | — | 0 × 5% | 100 × 46% | Đạt ngưỡng nhưng không mời (ứng viên tắt cho liên hệ) | Có 2/3 kỹ năng bắt buộc; còn thiếu: JavaScript. Có 2/2 kỹ năng ưu tiên. |
| 8 | quanh ngưỡng (75–85) | 81 | 81 | 100 × 39% | 0 × 10% | — | 0 × 5% | 91 × 46% | **Được mời** | Có đủ 3/3 kỹ năng bắt buộc. Có 0/2 kỹ năng ưu tiên. |
| 9 | quanh ngưỡng (75–85) | 75 | 75 | 67 × 39% | 50 × 10% | — | 0 × 5% | 96 × 46% | Không mời (dưới 80) | Có 2/3 kỹ năng bắt buộc; còn thiếu: Git. Có 1/2 kỹ năng ưu tiên. |
| 10 | quanh ngưỡng (75–85) | 75 | 75 | 67 × 39% | 50 × 10% | — | 0 × 5% | 95 × 46% | Không mời (dưới 80) | Có 2/3 kỹ năng bắt buộc; còn thiếu: Git. Có 1/2 kỹ năng ưu tiên. |
| 11 | thấp (< 60) | 51 | 51 | 67 × 39% | 0 × 10% | — | 100 × 5% | 43 × 46% | Không mời (dưới 80) | Có 2/3 kỹ năng bắt buộc; còn thiếu: Git. Có 0/2 kỹ năng ưu tiên. |
| 12 | thấp (< 60) | 49 | 49 | 33 × 39% | 0 × 10% | — | 100 × 5% | 68 × 46% | Không mời (dưới 80) | Có 1/3 kỹ năng bắt buộc; còn thiếu: JavaScript, Node.js. Có 0/2 kỹ năng ưu tiên. |
| 13 | thấp (< 60) | 47 | 47 | 33 × 39% | 50 × 10% | — | 0 × 5% | 63 × 46% | Không mời (dưới 80) | Có 1/3 kỹ năng bắt buộc; còn thiếu: Git, JavaScript. Có 1/2 kỹ năng ưu tiên. |
| 14 | thấp (< 60) | 18 | 18 | 33 × 39% | 0 × 10% | — | 0 × 5% | 10 × 46% | Không mời (dưới 80) | Có 1/3 kỹ năng bắt buộc; còn thiếu: JavaScript, Node.js. Có 0/2 kỹ năng ưu tiên. |
| 15 | thấp (< 60) | 13 | 13 | 33 × 39% | 0 × 10% | — | 0 × 5% | 0 × 46% | Không mời (dưới 80) | Có 1/3 kỹ năng bắt buộc; còn thiếu: JavaScript, Node.js. Có 0/2 kỹ năng ưu tiên. |

### [Kịch bản] Intern Frontend Developer (React)

Ngưỡng tự mời của tin: 80.

| # | Dải | Điểm lưu | Tính lại | Kỹ năng bắt buộc | Kỹ năng ưu tiên | Kinh nghiệm | Học vấn | Ngữ nghĩa | Kết luận | Giải thích của hệ thống |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | rất hợp (≥ 90) | 97 | 97 | 100 × 34% | 67 × 9% | 100 × 13% | 100 × 4% | 100 × 40% | Đạt ngưỡng nhưng không mời (ứng viên tắt cho liên hệ) | Có đủ 4/4 kỹ năng bắt buộc. Có 2/3 kỹ năng ưu tiên. |
| 2 | rất hợp (≥ 90) | 90 | 90 | 100 × 34% | 33 × 9% | 100 × 13% | 100 × 4% | 90 × 40% | Đạt ngưỡng nhưng không mời (ứng viên tắt cho liên hệ) | Có đủ 4/4 kỹ năng bắt buộc. Có 1/3 kỹ năng ưu tiên. |
| 3 | rất hợp (≥ 90) | 90 | 90 | 100 × 34% | 33 × 9% | 100 × 13% | 0 × 4% | 100 × 40% | **Được mời** | Có đủ 4/4 kỹ năng bắt buộc. Có 1/3 kỹ năng ưu tiên. |
| 4 | rất hợp (≥ 90) | 90 | 90 | 100 × 34% | 33 × 9% | 100 × 13% | 0 × 4% | 100 × 40% | **Được mời** | Có đủ 4/4 kỹ năng bắt buộc. Có 1/3 kỹ năng ưu tiên. |
| 5 | rất hợp (≥ 90) | 90 | 90 | 100 × 34% | 33 × 9% | 100 × 13% | 0 × 4% | 100 × 40% | **Được mời** | Có đủ 4/4 kỹ năng bắt buộc. Có 1/3 kỹ năng ưu tiên. |
| 6 | quanh ngưỡng (75–85) | 84 | 84 | 75 × 39% | 33 × 10% | — | 100 × 5% | 100 × 46% | **Được mời** | Có 3/4 kỹ năng bắt buộc; còn thiếu: CSS. Có 1/3 kỹ năng ưu tiên. |
| 7 | quanh ngưỡng (75–85) | 83 | 83 | 75 × 34% | 67 × 9% | 100 × 13% | 0 × 4% | 96 × 40% | **Được mời** | Có 3/4 kỹ năng bắt buộc; còn thiếu: JavaScript. Có 2/3 kỹ năng ưu tiên. |
| 8 | quanh ngưỡng (75–85) | 83 | 83 | 100 × 34% | 0 × 9% | 100 × 13% | 0 × 4% | 89 × 40% | Đạt ngưỡng nhưng không mời (ứng viên tắt cho liên hệ) | Có đủ 4/4 kỹ năng bắt buộc. Có 0/3 kỹ năng ưu tiên. |
| 9 | quanh ngưỡng (75–85) | 82 | 82 | 100 × 34% | 33 × 9% | 100 × 13% | 0 × 4% | 80 × 40% | **Được mời** | Có đủ 4/4 kỹ năng bắt buộc. Có 1/3 kỹ năng ưu tiên. |
| 10 | quanh ngưỡng (75–85) | 80 | 80 | 75 × 34% | 33 × 9% | 100 × 13% | 0 × 4% | 97 × 40% | **Được mời** | Có 3/4 kỹ năng bắt buộc; còn thiếu: JavaScript. Có 1/3 kỹ năng ưu tiên. |
| 11 | thấp (< 60) | 53 | 53 | 50 × 34% | 0 × 9% | 100 × 13% | 100 × 4% | 47 × 40% | Không mời (dưới 80) | Có 2/4 kỹ năng bắt buộc; còn thiếu: CSS, HTML. Có 0/3 kỹ năng ưu tiên. |
| 12 | thấp (< 60) | 49 | 49 | 25 × 34% | 33 × 9% | 100 × 13% | 0 × 4% | 62 × 40% | Không mời (dưới 80) | Có 1/4 kỹ năng bắt buộc; còn thiếu: CSS, HTML, React. Có 1/3 kỹ năng ưu tiên. |
| 13 | thấp (< 60) | 47 | 47 | 50 × 34% | 0 × 9% | 100 × 13% | 0 × 4% | 43 × 40% | Không mời (dưới 80) | Có 2/4 kỹ năng bắt buộc; còn thiếu: CSS, HTML. Có 0/3 kỹ năng ưu tiên. |
| 14 | thấp (< 60) | 39 | 39 | 0 × 34% | 100 × 9% | 100 × 13% | 100 × 4% | 33 × 40% | Không mời (dưới 80) | Có 0/4 kỹ năng bắt buộc; còn thiếu: CSS, HTML, JavaScript, React. Có 3/3 kỹ năng ưu tiên. |
| 15 | thấp (< 60) | 20 | 20 | 0 × 34% | 33 × 9% | 100 × 13% | 100 × 4% | 0 × 40% | Không mời (dưới 80) | Có 0/4 kỹ năng bắt buộc; còn thiếu: CSS, HTML, JavaScript, React. Có 1/3 kỹ năng ưu tiên. |

### [Kịch bản] Data Analyst Intern

Ngưỡng tự mời của tin: 80.

| # | Dải | Điểm lưu | Tính lại | Kỹ năng bắt buộc | Kỹ năng ưu tiên | Kinh nghiệm | Học vấn | Ngữ nghĩa | Kết luận | Giải thích của hệ thống |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | rất hợp (≥ 90) | 99 | 99 | 100 × 36% | 100 × 9% | 100 × 13% | — | 98 × 42% | **Được mời** | Có đủ 2/2 kỹ năng bắt buộc. Có 2/2 kỹ năng ưu tiên. |
| 2 | rất hợp (≥ 90) | 96 | 96 | 100 × 36% | 50 × 9% | 100 × 13% | — | 100 × 42% | **Được mời** | Có đủ 2/2 kỹ năng bắt buộc. Có 1/2 kỹ năng ưu tiên. |
| 3 | rất hợp (≥ 90) | 95 | 95 | 100 × 41% | 50 × 10% | — | — | 100 × 48% | **Được mời** | Có đủ 2/2 kỹ năng bắt buộc. Có 1/2 kỹ năng ưu tiên. |
| 4 | rất hợp (≥ 90) | 95 | 95 | 100 × 41% | 50 × 10% | — | — | 100 × 48% | **Được mời** | Có đủ 2/2 kỹ năng bắt buộc. Có 1/2 kỹ năng ưu tiên. |
| 5 | rất hợp (≥ 90) | 95 | 95 | 100 × 41% | 50 × 10% | — | — | 100 × 48% | **Được mời** | Có đủ 2/2 kỹ năng bắt buộc. Có 1/2 kỹ năng ưu tiên. |
| 6 | quanh ngưỡng (75–85) | 85 | 85 | 100 × 41% | 0 × 10% | — | — | 91 × 48% | Đạt ngưỡng nhưng không mời (ứng viên tắt cho liên hệ) | Có đủ 2/2 kỹ năng bắt buộc. Có 0/2 kỹ năng ưu tiên. |
| 7 | quanh ngưỡng (75–85) | 84 | 84 | 100 × 41% | 0 × 10% | — | — | 88 × 48% | **Được mời** | Có đủ 2/2 kỹ năng bắt buộc. Có 0/2 kỹ năng ưu tiên. |
| 8 | quanh ngưỡng (75–85) | 84 | 84 | 100 × 41% | 50 × 10% | — | — | 78 × 48% | **Được mời** | Có đủ 2/2 kỹ năng bắt buộc. Có 1/2 kỹ năng ưu tiên. |
| 9 | quanh ngưỡng (75–85) | 76 | 76 | 100 × 41% | 50 × 10% | — | — | 62 × 48% | Không mời (dưới 80) | Có đủ 2/2 kỹ năng bắt buộc. Có 1/2 kỹ năng ưu tiên. |
| 10 | quanh ngưỡng (75–85) | 76 | 76 | 100 × 41% | 0 × 10% | — | — | 71 × 48% | Không mời (dưới 80) | Có đủ 2/2 kỹ năng bắt buộc. Có 0/2 kỹ năng ưu tiên. |
| 11 | thấp (< 60) | 34 | 34 | 50 × 41% | 0 × 10% | — | — | 27 × 48% | Không mời (dưới 80) | Có 1/2 kỹ năng bắt buộc; còn thiếu: Excel. Có 0/2 kỹ năng ưu tiên. |
| 12 | thấp (< 60) | 29 | 29 | 50 × 41% | 0 × 10% | — | — | 18 × 48% | Không mời (dưới 80) | Có 1/2 kỹ năng bắt buộc; còn thiếu: SQL. Có 0/2 kỹ năng ưu tiên. |
| 13 | thấp (< 60) | 27 | 27 | 50 × 41% | 0 × 10% | — | — | 13 × 48% | Không mời (dưới 80) | Có 1/2 kỹ năng bắt buộc; còn thiếu: SQL. Có 0/2 kỹ năng ưu tiên. |
| 14 | thấp (< 60) | 25 | 25 | 50 × 41% | 0 × 10% | — | — | 9 × 48% | Không mời (dưới 80) | Có 1/2 kỹ năng bắt buộc; còn thiếu: SQL. Có 0/2 kỹ năng ưu tiên. |
| 15 | thấp (< 60) | 21 | 21 | 50 × 41% | 0 × 10% | — | — | 0 × 48% | Không mời (dưới 80) | Có 1/2 kỹ năng bắt buộc; còn thiếu: Excel. Có 0/2 kỹ năng ưu tiên. |

### [Kịch bản] Thực tập sinh Content Marketing

Ngưỡng tự mời của tin: 80.

| # | Dải | Điểm lưu | Tính lại | Kỹ năng bắt buộc | Kỹ năng ưu tiên | Kinh nghiệm | Học vấn | Ngữ nghĩa | Kết luận | Giải thích của hệ thống |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | rất hợp (≥ 90) | 97 | 97 | 100 × 34% | 67 × 9% | 100 × 13% | 100 × 4% | 100 × 40% | **Được mời** | Có đủ 3/3 kỹ năng bắt buộc. Có 2/3 kỹ năng ưu tiên. |
| 2 | rất hợp (≥ 90) | 93 | 93 | 100 × 34% | 33 × 9% | 100 × 13% | 65 × 4% | 100 × 40% | Đạt ngưỡng nhưng không mời (ứng viên tắt cho liên hệ) | Có đủ 3/3 kỹ năng bắt buộc. Có 1/3 kỹ năng ưu tiên. |
| 3 | rất hợp (≥ 90) | 93 | 93 | 100 × 34% | 67 × 9% | 100 × 13% | 0 × 4% | 100 × 40% | **Được mời** | Có đủ 3/3 kỹ năng bắt buộc. Có 2/3 kỹ năng ưu tiên. |
| 4 | rất hợp (≥ 90) | 92 | 92 | 100 × 34% | 67 × 9% | 100 × 13% | 0 × 4% | 98 × 40% | **Được mời** | Có đủ 3/3 kỹ năng bắt buộc. Có 2/3 kỹ năng ưu tiên. |
| 5 | rất hợp (≥ 90) | 90 | 90 | 100 × 34% | 33 × 9% | 100 × 13% | 0 × 4% | 100 × 40% | **Được mời** | Có đủ 3/3 kỹ năng bắt buộc. Có 1/3 kỹ năng ưu tiên. |
| 6 | quanh ngưỡng (75–85) | 85 | 85 | 100 × 39% | 0 × 10% | — | 0 × 5% | 100 × 46% | **Được mời** | Có đủ 3/3 kỹ năng bắt buộc. Có 0/3 kỹ năng ưu tiên. |
| 7 | quanh ngưỡng (75–85) | 85 | 85 | 100 × 39% | 0 × 10% | — | 0 × 5% | 100 × 46% | Đạt ngưỡng nhưng không mời (ứng viên tắt cho liên hệ) | Có đủ 3/3 kỹ năng bắt buộc. Có 0/3 kỹ năng ưu tiên. |
| 8 | quanh ngưỡng (75–85) | 80 | 80 | 67 × 34% | 0 × 9% | 100 × 13% | 100 × 4% | 100 × 40% | **Được mời** | Có 2/3 kỹ năng bắt buộc; còn thiếu: Canva. Có 0/3 kỹ năng ưu tiên. |
| 9 | quanh ngưỡng (75–85) | 79 | 79 | 67 × 34% | 33 × 9% | 100 × 13% | 0 × 4% | 100 × 40% | Không mời (dưới 80) | Có 2/3 kỹ năng bắt buộc; còn thiếu: Canva. Có 1/3 kỹ năng ưu tiên. |
| 10 | quanh ngưỡng (75–85) | 76 | 76 | 67 × 34% | 0 × 9% | 100 × 13% | 0 × 4% | 100 × 40% | Không mời (dưới 80) | Có 2/3 kỹ năng bắt buộc; còn thiếu: Canva. Có 0/3 kỹ năng ưu tiên. |
| 11 | thấp (< 60) | 33 | 33 | 33 × 39% | 33 × 10% | — | 0 × 5% | 36 × 46% | Không mời (dưới 80) | Có 1/3 kỹ năng bắt buộc; còn thiếu: Content Marketing, Copywriting. Có 1/3 kỹ năng ưu tiên. |
| 12 | thấp (< 60) | 33 | 33 | 0 × 39% | 33 × 10% | — | 65 × 5% | 57 × 46% | Không mời (dưới 80) | Có 0/3 kỹ năng bắt buộc; còn thiếu: Canva, Content Marketing, Copywriting. Có 1/3 kỹ năng ưu tiên. |
| 13 | thấp (< 60) | 27 | 27 | 0 × 39% | 33 × 10% | — | 0 × 5% | 51 × 46% | Không mời (dưới 80) | Có 0/3 kỹ năng bắt buộc; còn thiếu: Canva, Content Marketing, Copywriting. Có 1/3 kỹ năng ưu tiên. |
| 14 | thấp (< 60) | 23 | 23 | 0 × 39% | 33 × 10% | — | 0 × 5% | 43 × 46% | Không mời (dưới 80) | Có 0/3 kỹ năng bắt buộc; còn thiếu: Canva, Content Marketing, Copywriting. Có 1/3 kỹ năng ưu tiên. |
| 15 | thấp (< 60) | 3 | 3 | 0 × 39% | 33 × 10% | — | 0 × 5% | 0 × 46% | Không mời (dưới 80) | Có 0/3 kỹ năng bắt buộc; còn thiếu: Canva, Content Marketing, Copywriting. Có 1/3 kỹ năng ưu tiên. |

## 3. Kiểm ngưỡng 80 trên bộ nhãn có sẵn (A3b)

Ngưỡng 80 (`autoOutreachMinScore`) là lựa chọn ở AD-23. Bộ đánh giá Job Matcher trước đây chỉnh **trọng số** và tính đúng / sai theo mốc ≥ 70, chưa kiểm mốc 80. Phần này chấm lại các cặp có nhãn bằng **code hiện tại** (hybrid-v2, kèm yêu cầu xác nhận của GĐ3 áp trong bộ nhớ như bộ đánh giá GĐ3) rồi đếm, với mỗi ngưỡng, ai sẽ được mời.

Dữ liệu: 64 cặp ứng viên–tin có nhãn (12 GOOD, 19 PARTIAL, 33 POOR), từ `job-matcher-phase2/eval/labels.json` trên bộ `seed-match-demo`.

| Ngưỡng | Được mời | GOOD | PARTIAL bị mời | POOR bị mời | Độ chính xác (GOOD / được mời) | Độ phủ (GOOD được mời / mọi GOOD) |
|---|---|---|---|---|---|---|
| 50 | 21 | 12 | 9 | 0 | 57% | 100% |
| 60 | 17 | 12 | 5 | 0 | 71% | 100% |
| 70 | 14 | 12 | 2 | 0 | 86% | 100% |
| **80** | 11 | 10 | 1 | 0 | 91% | 83% |
| 90 | 9 | 9 | 0 | 0 | 100% | 75% |

### Ca lệch ở mốc 80

**GOOD nhưng dưới 80 (bị sót)** (2)

| Cặp | Nhãn | Điểm | Kỹ năng bắt buộc | Kỹ năng ưu tiên | Kinh nghiệm | Học vấn | Ngữ nghĩa | Giải thích của hệ thống |
|---|---|---|---|---|---|---|---|---|
| it-adjacent-01 → Thực tập sinh Frontend Web | GOOD | 71 | 100 × 39% | 33 × 10% | — | 0 × 5% | 62 × 46% | Có đủ 2/2 kỹ năng bắt buộc. Có 1/3 kỹ năng ưu tiên. |
| communication-02 → Thực tập sinh Content Marketing | GOOD | 70 | 100 × 39% | 33 × 10% | — | 100 × 5% | 50 × 46% | Có đủ 2/2 kỹ năng bắt buộc. Có 1/3 kỹ năng ưu tiên. |

**Không phải GOOD nhưng từ 80 trở lên (mời nhầm)** (1)

| Cặp | Nhãn | Điểm | Kỹ năng bắt buộc | Kỹ năng ưu tiên | Kinh nghiệm | Học vấn | Ngữ nghĩa | Giải thích của hệ thống |
|---|---|---|---|---|---|---|---|---|
| sparse-profile-01 → Thực tập sinh Frontend Web | PARTIAL | 88 | 100 × 39% | 0 × 10% | — | 100 × 5% | 96 × 46% | Có đủ 2/2 kỹ năng bắt buộc. Có 0/3 kỹ năng ưu tiên. |

### Đọc bảng

- Ở mốc 80: độ chính xác 91%, độ phủ 83%, 0 cặp POOR bị mời.
- So với mốc 70: mốc 80 sót thêm 2 GOOD, bớt 1 lời mời nhầm (PARTIAL + POOR).
- So với mốc 90: mốc 80 mời thêm 1 GOOD, thêm 1 lời mời nhầm (PARTIAL + POOR).
- Lý do nghiêng về độ chính xác: tự mời gửi lời mời thật mà **không có người duyệt**, mỗi lời mời chiếm hạn mức của công ty và một trong 10 lời mời/ngày của ứng viên. Người bị sót vẫn tự ứng tuyển được hoặc được mời tay; lời mời nhầm thì không rút lại được.
- Ngưỡng sửa được theo từng tin (thẻ "Tự động mời ứng viên"): công ty cần nhiều ứng viên có thể hạ xuống 70.

### Hạn chế

- Cỡ mẫu nhỏ (64 cặp, 12 GOOD): một cặp đổi phía là độ chính xác / độ phủ đổi vài phần trăm.
- Nhãn do người thiết kế dữ liệu tự gán (hai người gán, cặp bất đồng được chốt lại), không phải nhà tuyển dụng thật.
- Hồ sơ và tin do LLM sinh theo kịch bản, không phải dữ liệu thật.

Kết luận chỉ là **"80 hợp lý trên dữ liệu đang có"**, không phải ngưỡng tối ưu. Khi có quyết định thật của nhà tuyển dụng (nhận / từ chối lời mời, đơn được nhận), có thể đo lại bảng này trên dữ liệu thật.
