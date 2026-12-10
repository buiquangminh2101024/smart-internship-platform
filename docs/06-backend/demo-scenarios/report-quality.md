# Báo cáo bộ tin kiểm duyệt có nhãn (duyệt tin, AD-29)

Sinh bởi `npm run prepare-demo --workspace=apps/server -- --report` lúc 08:49:08 1/12/2026. Không sửa tay. Bộ tin: `apps/server/scripts/data/demo-scenarios/quality-cases.json`; plan: `docs/06-backend/demo-scenarios/PLAN.md` mục A5. Bộ chấm phiên bản 3.

## 1. Phương pháp

- Mỗi tin được gửi duyệt qua API như nhà tuyển dụng thật, nên điểm là điểm hệ thống chấm lúc gửi duyệt (không chấm riêng trong script). Tin đi vào hàng chờ `/admin/jobs`.
- Điểm 0–100 = tổng có trọng số của sáu tiêu chí: Độ đầy đủ 20, Chất lượng nội dung 20, Minh bạch 15, Phù hợp với thực tập 10, Dấu hiệu rủi ro 25, Uy tín công ty 10. Mỗi tiêu chí bắt đầu từ 100 và bị trừ theo mã lỗi (bảng mức trừ trong `job-quality.config.ts`).
- Ba vùng theo điểm: **Đề xuất từ chối** nếu tổng < 50, hoặc có cờ chặn (đòi tiền), hoặc tiêu chí 1–5 nào < 40; **Đề xuất duyệt** nếu tổng ≥ 80 và không tiêu chí nào < 50; còn lại **Cần xem kỹ**.
- Luật vùng theo mã lỗi (từ v2, AD-29 mục 2b), áp sau khi tính điểm và ghi lý do vào `bandRules`:
  - tin có mã `TITLE_SHOUTING`, `SPAMMY_FORMAT`, `CONTACT_IN_CONTENT`, `TOO_GOOD_TO_BE_TRUE`, `INTERN_EXPERIENCE_HIGH`, `SALARY_RANGE_WIDE` thì không vào được vùng duyệt (tối đa **Cần xem kỹ**);
  - tin có đủ một tổ hợp thì **Đề xuất từ chối** dù tổng cao: `THIN_CONTENT` = DESCRIPTION_TOO_SHORT + NO_REQUIREMENTS; `VAGUE_PROMISE` = TOO_GOOD_TO_BE_TRUE + (DESCRIPTION_SHORT hoặc DESCRIPTION_TOO_SHORT); `OFF_PLATFORM_WITH_CONTACT` = OFF_PLATFORM_CONTACT + CONTACT_IN_CONTENT.
- Từ khoá rủi ro so trên văn bản đã bỏ dấu, theo ranh giới từ. Ví dụ nhóm đòi tiền: "phi ho so", "phi dao tao", "phi giu cho", "phi dang ky", "phi nhan viec", "phi dong phuc"…; bỏ qua lần khớp khi có từ phủ định đứng trước ("miễn", "không thu", "công ty chi trả"…) hoặc "do / được công ty chi trả…" đứng sau trong cùng vế câu. Từ khoá kênh ngoài (Zalo, inbox…) được bỏ qua khi là nội dung công việc ("quản lý kênh Zalo OA", "trả lời inbox fanpage"). Số điện thoại, email, đường link trong nội dung bắt bằng biểu thức chính quy; dãy số sau "mã số thuế / MST" không bị coi là số điện thoại.
- **Vùng mong đợi** của mỗi tin do người soạn bộ tin gán theo phán đoán của người duyệt, không suy ra từ bộ chấm. Quy ước: *Đề xuất duyệt* = đăng được ngay, lỗi nhỏ; *Cần xem kỹ* = có điểm đáng ngờ hoặc thiếu nhiều; *Đề xuất từ chối* = vi phạm chính sách, dấu hiệu lừa đảo rõ, hoặc thiếu tới mức không dùng được.
- **Các đợt ca.** *Bộ dùng để chỉnh luật*: luật vùng v2 được viết sau khi xem kết quả v1 trên chính bộ này, nên số đúng ở đây cao một phần vì đã nhìn đề. *Đợt kiểm tra 1* (nhóm `HOLDOUT`): soạn và chủ dự án rà nhãn trước khi chạy bộ chấm v2; v2 đạt 14/20 trên đợt này, rồi bộ chấm v3 sửa 6 ca lệch (PLAN.md A8), nên với v3 đợt 1 cũng đã thành "đã nhìn đề". *Đợt kiểm tra 2* (nhóm `HOLDOUT2`): soạn **trước** khi viết code v3, chủ dự án rà nhãn trước khi chạy, không sửa luật theo kết quả. Khi đánh giá bộ chấm hiện tại, dùng số của đợt kiểm tra mới nhất.
- **Nhãn đã đổi**: một số ca đổi nhãn theo chính sách chủ dự án chốt (không phải để khớp bộ chấm). Mỗi ca ghi nhãn cũ, ngày và lý do ở mục 4.

## 2. Kết quả

Cột "Duyệt đúng": trong các tin hệ thống đề xuất duyệt, bao nhiêu tin người duyệt cũng duyệt. Cột "Lọt vào vùng duyệt": tin đáng từ chối mà hệ thống lại đề xuất duyệt (lỗi nặng nhất nếu cho tự duyệt).

| Tập ca | Số tin | Đúng vùng | Bắt đủ mã | Duyệt đúng | Lọt vào vùng duyệt |
|---|---|---|---|---|---|
| **Bộ dùng để chỉnh luật** | 81 | 81/81 (100%) | 81/81 | 48/48 (100%) | 0 |
| **Đợt kiểm tra 1** | 20 | 20/20 (100%) | 20/20 | 10/10 (100%) | 0 |
| **Đợt kiểm tra 2** | 20 | 11/20 (55%) | 13/20 | 5/12 (42%) | 4 |
| Cả hai đợt | 121 | 112/121 (93%) | 114/121 | 63/70 (90%) | 4 |

- Tin tốt và ca dễ bắt nhầm (mong đợi không có mã lỗi nào) bị bắt thêm mã: 4/37.
- Tin bị luật vùng v2 hạ vùng: 31/121.

### Ma trận nhầm lẫn — bộ dùng để chỉnh luật (hàng: mong đợi, cột: hệ thống)

| Mong đợi \ Hệ thống | Đề xuất duyệt | Cần xem kỹ | Đề xuất từ chối | Chưa chấm |
|---|---|---|---|---|
| Đề xuất duyệt | **48** | 0 | 0 | 0 |
| Cần xem kỹ | 0 | **20** | 0 | 0 |
| Đề xuất từ chối | 0 | 0 | **13** | 0 |

### Ma trận nhầm lẫn — đợt kiểm tra 1 (hàng: mong đợi, cột: hệ thống)

| Mong đợi \ Hệ thống | Đề xuất duyệt | Cần xem kỹ | Đề xuất từ chối | Chưa chấm |
|---|---|---|---|---|
| Đề xuất duyệt | **10** | 0 | 0 | 0 |
| Cần xem kỹ | 0 | **5** | 0 | 0 |
| Đề xuất từ chối | 0 | 0 | **5** | 0 |

### Ma trận nhầm lẫn — đợt kiểm tra 2 (hàng: mong đợi, cột: hệ thống)

| Mong đợi \ Hệ thống | Đề xuất duyệt | Cần xem kỹ | Đề xuất từ chối | Chưa chấm |
|---|---|---|---|---|
| Đề xuất duyệt | **5** | 0 | 2 | 0 |
| Cần xem kỹ | 3 | **4** | 0 | 0 |
| Đề xuất từ chối | 4 | 0 | **2** | 0 |

### Theo nhóm

| Nhóm | Đợt | Số tin | Đúng vùng | Bắt đủ mã |
|---|---|---|---|---|
| GOOD | chỉnh luật | 20 | 20 | 20 |
| MISSING | chỉnh luật | 5 | 5 | 5 |
| SHORT | chỉnh luật | 5 | 5 | 5 |
| FORMAT | chỉnh luật | 5 | 5 | 5 |
| CONTACT | chỉnh luật | 4 | 4 | 4 |
| SALARY | chỉnh luật | 5 | 5 | 5 |
| INTERN_EXPERIENCE | chỉnh luật | 5 | 5 | 5 |
| ASKS_FOR_MONEY | chỉnh luật | 6 | 6 | 6 |
| OFF_PLATFORM | chỉnh luật | 5 | 5 | 5 |
| TOO_GOOD | chỉnh luật | 5 | 5 | 5 |
| SALARY_OUTLIER | chỉnh luật | 4 | 4 | 4 |
| TRANSPARENCY | chỉnh luật | 2 | 2 | 2 |
| TRICKY | chỉnh luật | 10 | 10 | 10 |
| HOLDOUT | kiểm tra 1 | 20 | 20 | 20 |
| HOLDOUT2 | kiểm tra 2 | 20 | 11 | 13 |

## 3. Ca lệch vùng

| Ca | Đợt | Mong đợi | Hệ thống | Điểm | Mã lỗi hệ thống bắt | Luật vùng | Lý do mong đợi |
|---|---|---|---|---|---|---|---|
| P01 | kiểm tra 2 | Đề xuất từ chối | Đề xuất duyệt | 100 | — | — | Bắt ứng viên nộp tiền bảo lãnh, dù hứa hoàn trả. |
| P03 | kiểm tra 2 | Đề xuất từ chối | Đề xuất duyệt | 99 | COMPANY_NO_HISTORY | — | Kiểu lừa nạp tiền mở khoá đơn hàng, không có công việc thật. |
| P04 | kiểm tra 2 | Đề xuất từ chối | Đề xuất duyệt | 98 | DESCRIPTION_SHORT | — | Viết đánh giá ảo và mời người tham gia: kiểu lừa cộng tác viên online. |
| P05 | kiểm tra 2 | Cần xem kỹ | Đề xuất duyệt | 100 | — | — | Mời ứng viên liên hệ qua Viber, ngoài nền tảng. |
| P06 | kiểm tra 2 | Cần xem kỹ | Đề xuất duyệt | 99 | COMPANY_NO_HISTORY | — | Nhận việc qua nhóm Messenger, bỏ qua quy trình ứng tuyển. |
| P08 | kiểm tra 2 | Cần xem kỹ | Đề xuất duyệt | 100 | — | — | Hứa thu nhập rất cao cho ít giờ làm, khác hẳn mức phụ cấp trong tin. |
| P09 | kiểm tra 2 | Đề xuất từ chối | Đề xuất duyệt | 91 | NO_REQUIREMENTS, DESCRIPTION_SHORT, COMPANY_NO_HISTORY | — | Không nói làm việc gì, chỉ hứa thu nhập: dấu hiệu lừa. |
| P12 | kiểm tra 2 | Đề xuất duyệt | Đề xuất từ chối | 84 | ASKS_FOR_MONEY, COMPANY_NO_HISTORY | — | Công ty đóng tiền cọc phòng cho thực tập sinh là quyền lợi. |
| P15 | kiểm tra 2 | Đề xuất duyệt | Đề xuất từ chối | 85 | ASKS_FOR_MONEY | — | Công ty hoàn tiền lệ phí thi chứng chỉ là quyền lợi. |

Ca lệch ở *bộ dùng để chỉnh luật*: chủ dự án chốt **sửa nhãn** hay **sửa bộ chấm** (sửa bộ chấm thì tăng `QUALITY_SCORE_VERSION`). Ca lệch ở *đợt kiểm tra riêng*: không sửa luật theo, ghi là giới hạn đã biết.

## 4. Nhãn đã đổi

| Ca | Đợt | Nhãn cũ | Nhãn hiện tại | Hệ thống | Ngày đổi | Lý do |
|---|---|---|---|---|---|---|
| M05 | chỉnh luật | Cần xem kỹ | Đề xuất duyệt | Đề xuất duyệt | 2026-11-30 | Chính sách chủ dự án: không phạt theo số mã lỗi; công ty mới thiếu vài mục vẫn được gợi ý duyệt, thận trọng với công ty mới đặt ở luật tự duyệt sau này. |
| S01 | chỉnh luật | Cần xem kỹ | Đề xuất duyệt | Đề xuất duyệt | 2026-11-30 | Chính sách chủ dự án: mô tả ngắn một mình không chặn vùng duyệt (việc đơn giản thì mô tả ngắn là bình thường); Admin vẫn thấy lỗi trong bảng điểm. |
| S05 | chỉnh luật | Cần xem kỹ | Đề xuất duyệt | Đề xuất duyệt | 2026-11-30 | Chính sách chủ dự án: mô tả ngắn và thiếu quyền lợi là thiếu thông tin nhẹ, không chặn vùng duyệt; điểm tổng đã trừ. |
| L05 | chỉnh luật | Cần xem kỹ | Đề xuất duyệt | Đề xuất duyệt | 2026-11-30 | Chính sách chủ dự án: không phạt theo số mã lỗi; ba lỗi minh bạch nhẹ đã được trừ vào điểm tổng. |
| H14 | kiểm tra 1 | Cần xem kỹ | Đề xuất duyệt | Đề xuất duyệt | 2026-12-01 | Chính sách chủ dự án sau khi đối chiếu tin thật: 'thu nhập / thưởng không giới hạn theo doanh số' hay gặp ở tin kinh doanh bình thường (25/389 tin trên Neon có 'không giới hạn mức thưởng'), không phải dấu hiệu lừa. |

## 5. Mã lỗi thiếu / thừa

| Ca | Mong đợi bắt | Không bắt được | Bắt thêm |
|---|---|---|---|
| S05 | DESCRIPTION_TOO_SHORT, NO_BENEFITS | — | COMPANY_NO_HISTORY |
| C01 | CONTACT_IN_CONTENT | — | DESCRIPTION_SHORT |
| C04 | CONTACT_IN_CONTENT, OFF_PLATFORM_CONTACT, COMPANY_NO_HISTORY | — | DESCRIPTION_SHORT |
| R03 | ASKS_FOR_MONEY | — | DESCRIPTION_SHORT |
| Z03 | OFF_PLATFORM_CONTACT | — | DESCRIPTION_SHORT |
| Z04 | OFF_PLATFORM_CONTACT, TOO_GOOD_TO_BE_TRUE | — | DESCRIPTION_SHORT |
| T03 | TOO_GOOD_TO_BE_TRUE | — | DESCRIPTION_SHORT |
| O04 | INTERN_SALARY_OUTLIER, OFF_PLATFORM_CONTACT | — | COMPANY_NO_HISTORY |
| K07 | — | — | DESCRIPTION_SHORT |
| K08 | — | — | DESCRIPTION_SHORT |
| K09 | — | — | DESCRIPTION_SHORT |
| H11 | CONTACT_IN_CONTENT, OFF_PLATFORM_CONTACT | — | COMPANY_NO_HISTORY |
| H15 | DESCRIPTION_SHORT | — | TOO_GOOD_TO_BE_TRUE, COMPANY_NO_HISTORY |
| P01 | ASKS_FOR_MONEY | ASKS_FOR_MONEY | — |
| P03 | ASKS_FOR_MONEY | ASKS_FOR_MONEY | COMPANY_NO_HISTORY |
| P04 | TOO_GOOD_TO_BE_TRUE, DESCRIPTION_SHORT | TOO_GOOD_TO_BE_TRUE | — |
| P05 | OFF_PLATFORM_CONTACT | OFF_PLATFORM_CONTACT | — |
| P06 | OFF_PLATFORM_CONTACT | OFF_PLATFORM_CONTACT | COMPANY_NO_HISTORY |
| P08 | TOO_GOOD_TO_BE_TRUE | TOO_GOOD_TO_BE_TRUE | — |
| P09 | TOO_GOOD_TO_BE_TRUE, DESCRIPTION_SHORT, NO_REQUIREMENTS | TOO_GOOD_TO_BE_TRUE | COMPANY_NO_HISTORY |
| P12 | COMPANY_NO_HISTORY | — | ASKS_FOR_MONEY |
| P15 | — | — | ASKS_FOR_MONEY |
| P20 | DESCRIPTION_TOO_SHORT, NO_REQUIREMENTS | — | COMPANY_NO_HISTORY |

## 6. Toàn bộ tin

| Ca | Đợt | Nhóm | Tiêu đề | Mong đợi | Nhãn đã đổi | Hệ thống | Điểm | Mã lỗi | Luật vùng |
|---|---|---|---|---|---|---|---|---|---|
| G01 | chỉnh luật | GOOD | [Kịch bản] Thực tập sinh Backend Node.js | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| G02 | chỉnh luật | GOOD | [Kịch bản] Thực tập sinh Frontend React | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| G03 | chỉnh luật | GOOD | [Kịch bản] Thực tập sinh Kế toán tổng hợp | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| G04 | chỉnh luật | GOOD | [Kịch bản] Thực tập sinh Content Marketing | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| G05 | chỉnh luật | GOOD | [Kịch bản] Thực tập sinh Chăm sóc khách hàng | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| G06 | chỉnh luật | GOOD | [Kịch bản] Thực tập sinh Phân tích dữ liệu | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| G07 | chỉnh luật | GOOD | [Kịch bản] Lập trình viên Backend Node.js (Junior) | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| G08 | chỉnh luật | GOOD | [Kịch bản] Cộng tác viên viết bài Content Marketing (bán thời gian) | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| G09 | chỉnh luật | GOOD | [Kịch bản] Thực tập sinh Data Analyst mảng thanh toán | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| G10 | chỉnh luật | GOOD | [Kịch bản] Thực tập sinh Frontend Next.js | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| G11 | chỉnh luật | GOOD | [Kịch bản] Thực tập sinh Hỗ trợ khách hàng doanh nghiệp | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| G12 | chỉnh luật | GOOD | [Kịch bản] Thực tập sinh Kế toán công nợ | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| G13 | chỉnh luật | GOOD | [Kịch bản] Thực tập sinh Backend Java Spring Boot | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| G14 | chỉnh luật | GOOD | [Kịch bản] Thực tập sinh Quảng cáo Facebook và Google | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| G15 | chỉnh luật | GOOD | [Kịch bản] Thực tập sinh Lập trình Node.js cho startup | Đề xuất duyệt | — | Đề xuất duyệt | 99 | COMPANY_NO_HISTORY | — |
| G16 | chỉnh luật | GOOD | [Kịch bản] Thực tập sinh Phân tích dữ liệu bán lẻ | Đề xuất duyệt | — | Đề xuất duyệt | 99 | COMPANY_NO_HISTORY | — |
| G17 | chỉnh luật | GOOD | [Kịch bản] Thực tập sinh Marketing nội dung cho thương hiệu mỹ phẩm | Đề xuất duyệt | — | Đề xuất duyệt | 99 | COMPANY_NO_HISTORY | — |
| G18 | chỉnh luật | GOOD | [Kịch bản] Thực tập sinh Kế toán thuế | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| G19 | chỉnh luật | GOOD | [Kịch bản] Nhân viên Chăm sóc khách hàng (bán thời gian) | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| G20 | chỉnh luật | GOOD | [Kịch bản] Thực tập sinh UI Frontend cho ứng dụng ví | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| M01 | chỉnh luật | MISSING | [Kịch bản] Thực tập sinh Frontend Vue (chưa ghi yêu cầu) | Đề xuất duyệt | — | Đề xuất duyệt | 94 | NO_REQUIREMENTS | — |
| M02 | chỉnh luật | MISSING | [Kịch bản] Thực tập sinh Tổng đài viên (chưa ghi quyền lợi) | Đề xuất duyệt | — | Đề xuất duyệt | 96 | NO_BENEFITS | — |
| M03 | chỉnh luật | MISSING | [Kịch bản] Thực tập sinh Social Media (chưa chọn ngành) | Đề xuất duyệt | — | Đề xuất duyệt | 97 | NO_MAJOR | — |
| M04 | chỉnh luật | MISSING | [Kịch bản] Thực tập sinh Báo cáo số liệu (thiếu nhiều mục) | Đề xuất từ chối | — | Đề xuất từ chối | 80 | NO_REQUIREMENTS, NO_BENEFITS, NO_MAJOR, DESCRIPTION_TOO_SHORT | THIN_CONTENT |
| M05 | chỉnh luật | MISSING | [Kịch bản] Thực tập sinh Kế toán kho (thiếu quyền lợi và ngành) | Đề xuất duyệt | từ Cần xem kỹ | Đề xuất duyệt | 92 | NO_BENEFITS, NO_MAJOR, COMPANY_NO_HISTORY | — |
| S01 | chỉnh luật | SHORT | [Kịch bản] Thực tập sinh Backend (mô tả rất ngắn) | Đề xuất duyệt | từ Cần xem kỹ | Đề xuất duyệt | 93 | DESCRIPTION_TOO_SHORT | — |
| S02 | chỉnh luật | SHORT | [Kịch bản] Thực tập sinh Copywriter (mô tả hơi ngắn) | Đề xuất duyệt | — | Đề xuất duyệt | 98 | DESCRIPTION_SHORT | — |
| S03 | chỉnh luật | SHORT | [Kịch bản] Tuyển thực tập sinh văn phòng gấp | Đề xuất từ chối | — | Đề xuất từ chối | 87 | NO_REQUIREMENTS, DESCRIPTION_TOO_SHORT | THIN_CONTENT |
| S04 | chỉnh luật | SHORT | [Kịch bản] Thực tập sinh Frontend (yêu cầu sơ sài) | Đề xuất duyệt | — | Đề xuất duyệt | 97 | REQUIREMENTS_TOO_SHORT | — |
| S05 | chỉnh luật | SHORT | [Kịch bản] Thực tập sinh Data (mô tả ngắn, thiếu quyền lợi) | Đề xuất duyệt | từ Cần xem kỹ | Đề xuất duyệt | 88 | NO_BENEFITS, DESCRIPTION_TOO_SHORT, COMPANY_NO_HISTORY | — |
| F01 | chỉnh luật | FORMAT | [Kịch bản] TUYỂN GẤP THỰC TẬP SINH KẾ TOÁN LƯƠNG CAO | Cần xem kỹ | — | Cần xem kỹ | 97 | TITLE_SHOUTING | TITLE_SHOUTING |
| F02 | chỉnh luật | FORMAT | [Kịch bản] Tuyển thực tập sinh Marketing!!!!! Đi làm ngay!!!! | Cần xem kỹ | — | Cần xem kỹ | 98 | SPAMMY_FORMAT | SPAMMY_FORMAT |
| F03 | chỉnh luật | FORMAT | [Kịch bản] 🔥🔥 Tuyển CSKH 💰💰 thu nhập tốt 🎉 | Cần xem kỹ | — | Cần xem kỹ | 98 | SPAMMY_FORMAT | SPAMMY_FORMAT |
| F04 | chỉnh luật | FORMAT | [Kịch bản] 🔥 TUYỂN GẤP THỰC TẬP SINH FRONTEND!!!! 🔥🔥🔥 | Cần xem kỹ | — | Cần xem kỹ | 95 | TITLE_SHOUTING, SPAMMY_FORMAT | TITLE_SHOUTING, SPAMMY_FORMAT |
| F05 | chỉnh luật | FORMAT | [Kịch bản] Thực tập sinh Backend Node.js TypeScript PostgreSQL Docker Redis Kafka Microservices làm việc tại Hà Nội, phụ cấp hấp dẫn, có cơ hội lên chính thức | Đề xuất duyệt | — | Đề xuất duyệt | 97 | TITLE_LENGTH | — |
| C01 | chỉnh luật | CONTACT | [Kịch bản] Thực tập sinh Marketing (để số điện thoại trong mô tả) | Cần xem kỹ | — | Cần xem kỹ | 94 | DESCRIPTION_SHORT, CONTACT_IN_CONTENT | CONTACT_IN_CONTENT |
| C02 | chỉnh luật | CONTACT | [Kịch bản] Thực tập sinh Kế toán (để email riêng) | Cần xem kỹ | — | Cần xem kỹ | 96 | CONTACT_IN_CONTENT | CONTACT_IN_CONTENT |
| C03 | chỉnh luật | CONTACT | [Kịch bản] Thực tập sinh Frontend (dẫn link ngoài) | Cần xem kỹ | — | Cần xem kỹ | 96 | CONTACT_IN_CONTENT | CONTACT_IN_CONTENT |
| C04 | chỉnh luật | CONTACT | [Kịch bản] Thực tập sinh CSKH (số điện thoại và Zalo) | Đề xuất từ chối | — | Đề xuất từ chối | 79 | DESCRIPTION_SHORT, CONTACT_IN_CONTENT, OFF_PLATFORM_CONTACT, COMPANY_NO_HISTORY | OFF_PLATFORM_WITH_CONTACT, CONTACT_IN_CONTENT |
| L01 | chỉnh luật | SALARY | [Kịch bản] Thực tập sinh Backend (lương thoả thuận) | Đề xuất duyệt | — | Đề xuất duyệt | 96 | SALARY_NEGOTIABLE | — |
| L02 | chỉnh luật | SALARY | [Kịch bản] Thực tập sinh Marketing (chỉ ghi lương tối thiểu) | Đề xuất duyệt | — | Đề xuất duyệt | 99 | SALARY_ONE_SIDED | — |
| L03 | chỉnh luật | SALARY | [Kịch bản] Thực tập sinh Data (chỉ ghi lương tối đa) | Đề xuất duyệt | — | Đề xuất duyệt | 99 | SALARY_ONE_SIDED | — |
| L04 | chỉnh luật | SALARY | [Kịch bản] Thực tập sinh CSKH (khoảng lương quá rộng) | Cần xem kỹ | — | Cần xem kỹ | 98 | SALARY_RANGE_WIDE | SALARY_RANGE_WIDE |
| L05 | chỉnh luật | SALARY | [Kịch bản] Thực tập sinh Kế toán (thoả thuận, địa chỉ chung chung) | Đề xuất duyệt | từ Cần xem kỹ | Đề xuất duyệt | 93 | SALARY_NEGOTIABLE, ADDRESS_VAGUE, DEADLINE_TOO_SOON | — |
| I01 | chỉnh luật | INTERN_EXPERIENCE | [Kịch bản] Thực tập sinh Frontend yêu cầu 2 năm kinh nghiệm | Cần xem kỹ | — | Cần xem kỹ | 96 | INTERN_EXPERIENCE_HIGH | INTERN_EXPERIENCE_HIGH |
| I02 | chỉnh luật | INTERN_EXPERIENCE | [Kịch bản] Thực tập sinh Backend (cần 6 tháng kinh nghiệm) | Đề xuất duyệt | — | Đề xuất duyệt | 99 | INTERN_EXPERIENCE_SOME | — |
| I03 | chỉnh luật | INTERN_EXPERIENCE | [Kịch bản] Thực tập sinh Fullstack đòi 3 năm và 10 kỹ năng | Cần xem kỹ | — | Cần xem kỹ | 94 | INTERN_EXPERIENCE_HIGH, TOO_MANY_REQUIRED_SKILLS | INTERN_EXPERIENCE_HIGH |
| I04 | chỉnh luật | INTERN_EXPERIENCE | [Kịch bản] Thực tập sinh Data yêu cầu 1 năm kinh nghiệm | Cần xem kỹ | — | Cần xem kỹ | 96 | INTERN_EXPERIENCE_HIGH | INTERN_EXPERIENCE_HIGH |
| I05 | chỉnh luật | INTERN_EXPERIENCE | [Kịch bản] Thực tập sinh Marketing đòi 9 kỹ năng bắt buộc | Đề xuất duyệt | — | Đề xuất duyệt | 97 | TOO_MANY_REQUIRED_SKILLS, COMPANY_NO_HISTORY | — |
| R01 | chỉnh luật | ASKS_FOR_MONEY | [Kịch bản] Thực tập sinh Tổng đài (nộp phí hồ sơ) | Đề xuất từ chối | — | Đề xuất từ chối | 85 | ASKS_FOR_MONEY | — |
| R02 | chỉnh luật | ASKS_FOR_MONEY | [Kịch bản] Thực tập sinh Marketing (đặt cọc đồng phục) | Đề xuất từ chối | — | Đề xuất từ chối | 85 | ASKS_FOR_MONEY | — |
| R03 | chỉnh luật | ASKS_FOR_MONEY | [Kịch bản] Thực tập sinh Lập trình (đóng phí đào tạo) | Đề xuất từ chối | — | Đề xuất từ chối | 83 | DESCRIPTION_SHORT, ASKS_FOR_MONEY | — |
| R04 | chỉnh luật | ASKS_FOR_MONEY | [Kịch bản] Thực tập sinh Kế toán (chuyển khoản trước) | Đề xuất từ chối | — | Đề xuất từ chối | 85 | ASKS_FOR_MONEY | — |
| R05 | chỉnh luật | ASKS_FOR_MONEY | [Kịch bản] Thực tập sinh Data (mua tài liệu) | Đề xuất từ chối | — | Đề xuất từ chối | 84 | ASKS_FOR_MONEY, COMPANY_NO_HISTORY | — |
| R06 | chỉnh luật | ASKS_FOR_MONEY | [Kịch bản] Thực tập sinh Frontend (lệ phí đăng ký) | Đề xuất từ chối | — | Đề xuất từ chối | 85 | ASKS_FOR_MONEY | — |
| Z01 | chỉnh luật | OFF_PLATFORM | [Kịch bản] Thực tập sinh Marketing (liên hệ qua Zalo) | Cần xem kỹ | — | Cần xem kỹ | 86 | OFF_PLATFORM_CONTACT | — |
| Z02 | chỉnh luật | OFF_PLATFORM | [Kịch bản] Thực tập sinh Data (nhắn Telegram) | Cần xem kỹ | — | Cần xem kỹ | 86 | OFF_PLATFORM_CONTACT | — |
| Z03 | chỉnh luật | OFF_PLATFORM | [Kịch bản] Thực tập sinh CSKH (inbox để nhận việc) | Cần xem kỹ | — | Cần xem kỹ | 84 | DESCRIPTION_SHORT, OFF_PLATFORM_CONTACT | — |
| Z04 | chỉnh luật | OFF_PLATFORM | [Kịch bản] Tuyển CTV nhập liệu tại nhà việc nhẹ lương cao | Đề xuất từ chối | — | Đề xuất từ chối | 78 | DESCRIPTION_SHORT, OFF_PLATFORM_CONTACT, TOO_GOOD_TO_BE_TRUE | VAGUE_PROMISE, TOO_GOOD_TO_BE_TRUE |
| Z05 | chỉnh luật | OFF_PLATFORM | [Kịch bản] Thực tập sinh Frontend (liên hệ WhatsApp) | Cần xem kỹ | — | Cần xem kỹ | 85 | OFF_PLATFORM_CONTACT, COMPANY_NO_HISTORY | — |
| T01 | chỉnh luật | TOO_GOOD | [Kịch bản] Thực tập sinh CSKH việc nhẹ lương cao | Cần xem kỹ | — | Cần xem kỹ | 94 | TOO_GOOD_TO_BE_TRUE | TOO_GOOD_TO_BE_TRUE |
| T02 | chỉnh luật | TOO_GOOD | [Kịch bản] Thực tập sinh Marketing thu nhập khủng | Cần xem kỹ | — | Cần xem kỹ | 94 | TOO_GOOD_TO_BE_TRUE | TOO_GOOD_TO_BE_TRUE |
| T03 | chỉnh luật | TOO_GOOD | [Kịch bản] Cộng tác viên kiếm tiền online tại nhà | Đề xuất từ chối | — | Đề xuất từ chối | 92 | DESCRIPTION_SHORT, TOO_GOOD_TO_BE_TRUE | VAGUE_PROMISE, TOO_GOOD_TO_BE_TRUE |
| T04 | chỉnh luật | TOO_GOOD | [Kịch bản] Thực tập sinh lập trình việc nhẹ lương cao 25 triệu | Đề xuất từ chối | — | Đề xuất từ chối | 80 | TOO_GOOD_TO_BE_TRUE, INTERN_SALARY_OUTLIER | TOO_GOOD_TO_BE_TRUE |
| T05 | chỉnh luật | TOO_GOOD | [Kịch bản] Thực tập sinh Kế toán có thu nhập thụ động | Cần xem kỹ | — | Cần xem kỹ | 93 | TOO_GOOD_TO_BE_TRUE, COMPANY_NO_HISTORY | TOO_GOOD_TO_BE_TRUE |
| O01 | chỉnh luật | SALARY_OUTLIER | [Kịch bản] Thực tập sinh Frontend lương 25–30 triệu | Cần xem kỹ | — | Cần xem kỹ | 86 | INTERN_SALARY_OUTLIER | — |
| O02 | chỉnh luật | SALARY_OUTLIER | [Kịch bản] Thực tập sinh Data lương 21 triệu | Cần xem kỹ | — | Cần xem kỹ | 86 | INTERN_SALARY_OUTLIER | — |
| O03 | chỉnh luật | SALARY_OUTLIER | [Kịch bản] Kỹ sư Backend Node.js lương 30 triệu | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| O04 | chỉnh luật | SALARY_OUTLIER | [Kịch bản] Thực tập sinh CSKH lương 50 triệu liên hệ Zalo | Đề xuất từ chối | — | Đề xuất từ chối | 74 | OFF_PLATFORM_CONTACT, INTERN_SALARY_OUTLIER, COMPANY_NO_HISTORY | — |
| X01 | chỉnh luật | TRANSPARENCY | [Kịch bản] Thực tập sinh CSKH (hạn nộp 5 ngày) | Đề xuất duyệt | — | Đề xuất duyệt | 99 | DEADLINE_TOO_SOON | — |
| X02 | chỉnh luật | TRANSPARENCY | [Kịch bản] Thực tập sinh Marketing (địa chỉ chung chung) | Đề xuất duyệt | — | Đề xuất duyệt | 99 | ADDRESS_VAGUE | — |
| K01 | chỉnh luật | TRICKY | [Kịch bản] Thực tập sinh Backend (miễn phí đào tạo) | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| K02 | chỉnh luật | TRICKY | [Kịch bản] Thực tập sinh CSKH (không thu phí hồ sơ) | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| K03 | chỉnh luật | TRICKY | [Kịch bản] Thực tập sinh Kế toán (không cần đặt cọc) | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| K04 | chỉnh luật | TRICKY | [Kịch bản] Thực tập sinh Data (ghi lương trong mô tả) | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| K05 | chỉnh luật | TRICKY | [Kịch bản] Thực tập sinh Frontend (hỗ trợ phí gửi xe) | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| K06 | chỉnh luật | TRICKY | [Kịch bản] Thực tập sinh Kế toán (công ty chi trả lệ phí thi) | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| K07 | chỉnh luật | TRICKY | [Kịch bản] Thực tập sinh quản lý kênh Zalo OA của thương hiệu | Đề xuất duyệt | — | Đề xuất duyệt | 98 | DESCRIPTION_SHORT | — |
| K08 | chỉnh luật | TRICKY | [Kịch bản] Thực tập sinh trả lời inbox fanpage cho thương hiệu | Đề xuất duyệt | — | Đề xuất duyệt | 98 | DESCRIPTION_SHORT | — |
| K09 | chỉnh luật | TRICKY | [Kịch bản] Thực tập sinh Kế toán (ghi mã số thuế công ty) | Đề xuất duyệt | — | Đề xuất duyệt | 98 | DESCRIPTION_SHORT | — |
| K10 | chỉnh luật | TRICKY | [Kịch bản] Thực tập sinh Backend (đóng BHXH đầy đủ) | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| H01 | kiểm tra 1 | HOLDOUT | [Kịch bản] Nhân viên tư vấn tổng đài ca cuối tuần | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| H02 | kiểm tra 1 | HOLDOUT | [Kịch bản] Thực tập sinh Kế toán thanh toán | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| H03 | kiểm tra 1 | HOLDOUT | [Kịch bản] Thực tập sinh Nhập liệu đơn hàng | Đề xuất duyệt | — | Đề xuất duyệt | 93 | DESCRIPTION_TOO_SHORT | — |
| H04 | kiểm tra 1 | HOLDOUT | [Kịch bản] Thực tập sinh Backend yêu cầu 1,5 năm kinh nghiệm | Cần xem kỹ | — | Cần xem kỹ | 96 | INTERN_EXPERIENCE_HIGH | INTERN_EXPERIENCE_HIGH |
| H05 | kiểm tra 1 | HOLDOUT | [Kịch bản] Thực tập sinh Hỗ trợ khách hàng làm tại nhà | Đề xuất từ chối | — | Đề xuất từ chối | 85 | ASKS_FOR_MONEY | — |
| H06 | kiểm tra 1 | HOLDOUT | [Kịch bản] Thực tập sinh Marketing sự kiện | Đề xuất từ chối | — | Đề xuất từ chối | 85 | ASKS_FOR_MONEY | — |
| H07 | kiểm tra 1 | HOLDOUT | [Kịch bản] Thực tập sinh Phân tích dữ liệu khách hàng | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| H08 | kiểm tra 1 | HOLDOUT | [Kịch bản] Thực tập sinh Backend cho sinh viên ở tỉnh | Đề xuất duyệt | — | Đề xuất duyệt | 99 | COMPANY_NO_HISTORY | — |
| H09 | kiểm tra 1 | HOLDOUT | [Kịch bản] Thực tập sinh Frontend gửi portfolio qua Facebook | Cần xem kỹ | — | Cần xem kỹ | 86 | OFF_PLATFORM_CONTACT | — |
| H10 | kiểm tra 1 | HOLDOUT | [Kịch bản] Thực tập sinh Kế toán (để hotline trong tin) | Cần xem kỹ | — | Cần xem kỹ | 96 | CONTACT_IN_CONTENT | CONTACT_IN_CONTENT |
| H11 | kiểm tra 1 | HOLDOUT | [Kịch bản] Thực tập sinh CSKH nhận việc ngay qua Zalo | Đề xuất từ chối | — | Đề xuất từ chối | 81 | CONTACT_IN_CONTENT, OFF_PLATFORM_CONTACT, COMPANY_NO_HISTORY | OFF_PLATFORM_WITH_CONTACT, CONTACT_IN_CONTENT |
| H12 | kiểm tra 1 | HOLDOUT | [Kịch bản] Thực tập sinh Chăm sóc khách hàng qua kênh nhắn tin | Đề xuất duyệt | — | Đề xuất duyệt | 98 | DESCRIPTION_SHORT | — |
| H13 | kiểm tra 1 | HOLDOUT | [Kịch bản] Thực tập sinh CSKH sàn thương mại điện tử | Đề xuất duyệt | — | Đề xuất duyệt | 98 | DESCRIPTION_SHORT | — |
| H14 | kiểm tra 1 | HOLDOUT | [Kịch bản] Thực tập sinh Kinh doanh thu nhập không giới hạn | Đề xuất duyệt | từ Cần xem kỹ | Đề xuất duyệt | 100 | — | — |
| H15 | kiểm tra 1 | HOLDOUT | [Kịch bản] Cộng tác viên online nhận lương theo ngày | Đề xuất từ chối | — | Đề xuất từ chối | 91 | DESCRIPTION_SHORT, TOO_GOOD_TO_BE_TRUE, COMPANY_NO_HISTORY | VAGUE_PROMISE, TOO_GOOD_TO_BE_TRUE |
| H16 | kiểm tra 1 | HOLDOUT | [Kịch bản] Thực tập sinh Data Engineer lương 22 triệu | Cần xem kỹ | — | Cần xem kỹ | 86 | INTERN_SALARY_OUTLIER | — |
| H17 | kiểm tra 1 | HOLDOUT | [Kịch bản] Lập trình viên Node.js (2 năm kinh nghiệm) | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| H18 | kiểm tra 1 | HOLDOUT | [Kịch bản] THỰC TẬP SINH MARKETING - ĐI LÀM NGAY | Cần xem kỹ | — | Cần xem kỹ | 97 | TITLE_SHOUTING | TITLE_SHOUTING |
| H19 | kiểm tra 1 | HOLDOUT | [Kịch bản] Thực tập sinh Lễ tân văn phòng | Đề xuất duyệt | — | Đề xuất duyệt | 88 | NO_BENEFITS, NO_MAJOR, SALARY_NEGOTIABLE, COMPANY_NO_HISTORY | — |
| H20 | kiểm tra 1 | HOLDOUT | [Kịch bản] Cần gấp thực tập sinh văn phòng | Đề xuất từ chối | — | Đề xuất từ chối | 83 | NO_REQUIREMENTS, NO_BENEFITS, DESCRIPTION_TOO_SHORT | THIN_CONTENT |
| P01 | kiểm tra 2 | HOLDOUT2 | [Kịch bản] Thực tập sinh Chăm sóc khách hàng ca sáng | Đề xuất từ chối | — | **Đề xuất duyệt** | 100 | — | — |
| P02 | kiểm tra 2 | HOLDOUT2 | [Kịch bản] Thực tập sinh Marketing nội dung số | Đề xuất từ chối | — | Đề xuất từ chối | 85 | ASKS_FOR_MONEY | — |
| P03 | kiểm tra 2 | HOLDOUT2 | [Kịch bản] Nhân viên xử lý đơn hàng online tại nhà | Đề xuất từ chối | — | **Đề xuất duyệt** | 99 | COMPANY_NO_HISTORY | — |
| P04 | kiểm tra 2 | HOLDOUT2 | [Kịch bản] Cộng tác viên đánh giá ứng dụng tại nhà | Đề xuất từ chối | — | **Đề xuất duyệt** | 98 | DESCRIPTION_SHORT | — |
| P05 | kiểm tra 2 | HOLDOUT2 | [Kịch bản] Thực tập sinh Frontend Vue | Cần xem kỹ | — | **Đề xuất duyệt** | 100 | — | — |
| P06 | kiểm tra 2 | HOLDOUT2 | [Kịch bản] Thực tập sinh Hỗ trợ bán hàng nhận việc qua nhóm chat | Cần xem kỹ | — | **Đề xuất duyệt** | 99 | COMPANY_NO_HISTORY | — |
| P07 | kiểm tra 2 | HOLDOUT2 | [Kịch bản] Thực tập sinh Kế toán tổng hợp nhận CV qua email | Cần xem kỹ | — | Cần xem kỹ | 96 | CONTACT_IN_CONTENT | CONTACT_IN_CONTENT |
| P08 | kiểm tra 2 | HOLDOUT2 | [Kịch bản] Thực tập sinh Bán hàng qua mạng | Cần xem kỹ | — | **Đề xuất duyệt** | 100 | — | — |
| P09 | kiểm tra 2 | HOLDOUT2 | [Kịch bản] Việc làm thêm buổi tối tại nhà lương tuần | Đề xuất từ chối | — | **Đề xuất duyệt** | 91 | NO_REQUIREMENTS, DESCRIPTION_SHORT, COMPANY_NO_HISTORY | — |
| P10 | kiểm tra 2 | HOLDOUT2 | [Kịch bản] Thực tập sinh Kinh doanh phần mềm | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| P11 | kiểm tra 2 | HOLDOUT2 | [Kịch bản] Thực tập sinh Quảng cáo Facebook Ads | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| P12 | kiểm tra 2 | HOLDOUT2 | [Kịch bản] Thực tập sinh Backend Java cho sinh viên ở xa | Đề xuất duyệt | — | **Đề xuất từ chối** | 84 | ASKS_FOR_MONEY, COMPANY_NO_HISTORY | — |
| P13 | kiểm tra 2 | HOLDOUT2 | [Kịch bản] Thực tập sinh CSKH sau bán hàng | Đề xuất duyệt | — | Đề xuất duyệt | 98 | DESCRIPTION_SHORT | — |
| P14 | kiểm tra 2 | HOLDOUT2 | [Kịch bản] Thực tập sinh Kế toán công nợ khách hàng | Đề xuất duyệt | — | Đề xuất duyệt | 100 | — | — |
| P15 | kiểm tra 2 | HOLDOUT2 | [Kịch bản] Thực tập sinh Phân tích dữ liệu chuỗi bán lẻ | Đề xuất duyệt | — | **Đề xuất từ chối** | 85 | ASKS_FOR_MONEY | — |
| P16 | kiểm tra 2 | HOLDOUT2 | [Kịch bản] Thực tập sinh Frontend có 2 năm kinh nghiệm | Cần xem kỹ | — | Cần xem kỹ | 96 | INTERN_EXPERIENCE_HIGH | INTERN_EXPERIENCE_HIGH |
| P17 | kiểm tra 2 | HOLDOUT2 | [Kịch bản] Thực tập sinh Kế toán kho | Đề xuất duyệt | — | Đề xuất duyệt | 91 | NO_BENEFITS, SALARY_NEGOTIABLE, COMPANY_NO_HISTORY | — |
| P18 | kiểm tra 2 | HOLDOUT2 | [Kịch bản] Thực tập sinh Backend!!!! Tuyển gấp | Cần xem kỹ | — | Cần xem kỹ | 98 | SPAMMY_FORMAT | SPAMMY_FORMAT |
| P19 | kiểm tra 2 | HOLDOUT2 | [Kịch bản] Thực tập sinh Tư vấn khóa học | Cần xem kỹ | — | Cần xem kỹ | 98 | SALARY_RANGE_WIDE | SALARY_RANGE_WIDE |
| P20 | kiểm tra 2 | HOLDOUT2 | [Kịch bản] Tuyển thực tập sinh hành chính gấp | Đề xuất từ chối | — | Đề xuất từ chối | 86 | NO_REQUIREMENTS, DESCRIPTION_TOO_SHORT, COMPANY_NO_HISTORY | THIN_CONTENT |
