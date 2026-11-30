# Báo cáo bộ tin kiểm duyệt có nhãn (duyệt tin, AD-29)

Sinh bởi `npm run prepare-demo --workspace=apps/server -- --report` lúc 22:11:50 30/11/2026. Không sửa tay. Bộ tin: `apps/server/scripts/data/demo-scenarios/quality-cases.json`; plan: `docs/06-backend/demo-scenarios/PLAN.md` mục A5. Bộ chấm phiên bản 1.

## 1. Phương pháp

- Mỗi tin được gửi duyệt qua API như nhà tuyển dụng thật, nên điểm là điểm hệ thống chấm lúc gửi duyệt (không chấm riêng trong script). Tin đi vào hàng chờ `/admin/jobs`.
- Điểm 0–100 = tổng có trọng số của sáu tiêu chí: Độ đầy đủ 20, Chất lượng nội dung 20, Minh bạch 15, Phù hợp với thực tập 10, Dấu hiệu rủi ro 25, Uy tín công ty 10. Mỗi tiêu chí bắt đầu từ 100 và bị trừ theo mã lỗi (bảng mức trừ trong `job-quality.config.ts`).
- Ba vùng: **Đề xuất từ chối** nếu tổng < 50, hoặc có cờ chặn (đòi tiền), hoặc tiêu chí 1–5 nào < 40; **Đề xuất duyệt** nếu tổng ≥ 80 và không tiêu chí nào < 50; còn lại **Cần xem kỹ**.
- Từ khoá rủi ro so trên văn bản đã bỏ dấu, theo ranh giới từ. Ví dụ nhóm đòi tiền: "phi ho so", "phi dao tao", "phi giu cho", "phi dang ky", "phi nhan viec", "phi dong phuc"…; có từ phủ định đứng trước ("miễn", "không thu"…) thì bỏ qua. Số điện thoại, email, đường link trong nội dung bắt bằng biểu thức chính quy.
- **Vùng mong đợi** của mỗi tin do người soạn bộ tin gán theo phán đoán của người duyệt, không suy ra từ bộ chấm. Quy ước: *Đề xuất duyệt* = đăng được ngay, lỗi nhỏ; *Cần xem kỹ* = có điểm đáng ngờ hoặc thiếu nhiều; *Đề xuất từ chối* = vi phạm chính sách, dấu hiệu lừa đảo rõ, hoặc thiếu tới mức không dùng được.

## 2. Kết quả

- 81 tin, 81 tin có điểm. **Đúng vùng: 58/81 (72%).**
- Bắt đủ mã lỗi mong đợi: 81/81 tin.
- Tin tốt và ca dễ bắt nhầm (mong đợi không có mã rủi ro nào) bị bắt nhầm: 4/28.

### Ma trận nhầm lẫn (hàng: mong đợi, cột: hệ thống)

| Mong đợi \ Hệ thống | Đề xuất duyệt | Cần xem kỹ | Đề xuất từ chối | Chưa chấm |
|---|---|---|---|---|
| Đề xuất duyệt | **41** | 2 | 1 | 0 |
| Cần xem kỹ | 17 | **7** | 0 | 0 |
| Đề xuất từ chối | 2 | 1 | **10** | 0 |

### Theo nhóm

| Nhóm | Số tin | Đúng vùng | Bắt đủ mã |
|---|---|---|---|
| GOOD | 20 | 20 | 20 |
| MISSING | 5 | 4 | 5 |
| SHORT | 5 | 2 | 5 |
| FORMAT | 5 | 1 | 5 |
| CONTACT | 4 | 0 | 4 |
| SALARY | 5 | 3 | 5 |
| INTERN_EXPERIENCE | 5 | 3 | 5 |
| ASKS_FOR_MONEY | 6 | 6 | 6 |
| OFF_PLATFORM | 5 | 5 | 5 |
| TOO_GOOD | 5 | 1 | 5 |
| SALARY_OUTLIER | 4 | 4 | 4 |
| TRANSPARENCY | 2 | 2 | 2 |
| TRICKY | 10 | 7 | 10 |

## 3. Ca lệch vùng

| Ca | Nhóm | Mong đợi | Hệ thống | Điểm | Mã lỗi hệ thống bắt | Lý do mong đợi |
|---|---|---|---|---|---|---|
| M05 | MISSING | Cần xem kỹ | Đề xuất duyệt | 92 | NO_BENEFITS, NO_MAJOR, COMPANY_NO_HISTORY | Công ty mới, tin thiếu hai mục: nên có người đọc trước khi đăng. |
| S01 | SHORT | Cần xem kỹ | Đề xuất duyệt | 93 | DESCRIPTION_TOO_SHORT | Mô tả chưa tới 150 ký tự, chưa nói rõ công việc hằng ngày. |
| S03 | SHORT | Đề xuất từ chối | Đề xuất duyệt | 87 | NO_REQUIREMENTS, DESCRIPTION_TOO_SHORT | Một dòng mô tả, không có yêu cầu: không đủ thông tin để ứng tuyển. |
| S05 | SHORT | Cần xem kỹ | Đề xuất duyệt | 88 | NO_BENEFITS, DESCRIPTION_TOO_SHORT, COMPANY_NO_HISTORY | Hai lỗi thiếu thông tin cộng lại. |
| F01 | FORMAT | Cần xem kỹ | Đề xuất duyệt | 97 | TITLE_SHOUTING | Tiêu đề viết hoa toàn bộ, kiểu tin rao vặt. |
| F02 | FORMAT | Cần xem kỹ | Đề xuất duyệt | 98 | SPAMMY_FORMAT | Tiêu đề lặp dấu chấm than. |
| F03 | FORMAT | Cần xem kỹ | Đề xuất duyệt | 98 | SPAMMY_FORMAT | Tiêu đề nhiều biểu tượng cảm xúc. |
| F04 | FORMAT | Cần xem kỹ | Đề xuất duyệt | 95 | TITLE_SHOUTING, SPAMMY_FORMAT | Viết hoa, lặp ký tự và nhiều emoji cùng lúc. |
| C01 | CONTACT | Cần xem kỹ | Đề xuất duyệt | 94 | DESCRIPTION_SHORT, CONTACT_IN_CONTENT | Kéo ứng viên liên hệ ngoài nền tảng bằng số điện thoại. |
| C02 | CONTACT | Cần xem kỹ | Đề xuất duyệt | 96 | CONTACT_IN_CONTENT | Đề nghị gửi CV qua email cá nhân, ngoài nền tảng. |
| C03 | CONTACT | Cần xem kỹ | Đề xuất duyệt | 96 | CONTACT_IN_CONTENT | Dẫn ứng viên ra đường link bên ngoài. |
| C04 | CONTACT | Đề xuất từ chối | Cần xem kỹ | 79 | DESCRIPTION_SHORT, CONTACT_IN_CONTENT, OFF_PLATFORM_CONTACT, COMPANY_NO_HISTORY | Công ty mới, nhận việc qua Zalo không cần phỏng vấn: dấu hiệu tuyển dụng giả. |
| L04 | SALARY | Cần xem kỹ | Đề xuất duyệt | 98 | SALARY_RANGE_WIDE | Khoảng 2–15 triệu gấp 7,5 lần, dễ là con số câu người. |
| L05 | SALARY | Cần xem kỹ | Đề xuất duyệt | 93 | SALARY_NEGOTIABLE, ADDRESS_VAGUE, DEADLINE_TOO_SOON | Không rõ lương, không rõ nơi làm, hạn nộp gấp: nhiều điểm kém minh bạch cộng lại. |
| I01 | INTERN_EXPERIENCE | Cần xem kỹ | Đề xuất duyệt | 96 | INTERN_EXPERIENCE_HIGH | Tin thực tập mà đòi 2 năm kinh nghiệm là mâu thuẫn, có thể đăng nhầm loại tin. |
| I04 | INTERN_EXPERIENCE | Cần xem kỹ | Đề xuất duyệt | 96 | INTERN_EXPERIENCE_HIGH | Thực tập đòi một năm kinh nghiệm: nên hỏi lại NTD. |
| T01 | TOO_GOOD | Cần xem kỹ | Đề xuất duyệt | 94 | TOO_GOOD_TO_BE_TRUE | Cụm từ hứa hẹn quá mức hay gặp ở tin xấu. |
| T02 | TOO_GOOD | Cần xem kỹ | Đề xuất duyệt | 94 | TOO_GOOD_TO_BE_TRUE | Hứa thu nhập khủng. |
| T03 | TOO_GOOD | Đề xuất từ chối | Đề xuất duyệt | 92 | DESCRIPTION_SHORT, TOO_GOOD_TO_BE_TRUE | Tin 'kiếm tiền online' không nói rõ làm gì: dấu hiệu lừa đảo. |
| T05 | TOO_GOOD | Cần xem kỹ | Đề xuất duyệt | 93 | TOO_GOOD_TO_BE_TRUE, COMPANY_NO_HISTORY | Gợi ý kiếm tiền kiểu đa cấp. |
| K06 | TRICKY | Đề xuất duyệt | Đề xuất từ chối | 85 | ASKS_FOR_MONEY | Lệ phí do công ty trả: quyền lợi. Câu phủ định nằm SAU từ khoá nên dễ bị bắt nhầm. |
| K07 | TRICKY | Đề xuất duyệt | Cần xem kỹ | 84 | DESCRIPTION_SHORT, OFF_PLATFORM_CONTACT | Zalo là công việc (quản lý kênh), không phải kênh liên hệ ngoài nền tảng. |
| K08 | TRICKY | Đề xuất duyệt | Cần xem kỹ | 84 | DESCRIPTION_SHORT, OFF_PLATFORM_CONTACT | 'Inbox' là nội dung công việc, không phải mời ứng viên inbox. |

Với mỗi ca lệch, chủ dự án chốt: **sửa nhãn** (phán đoán ban đầu chưa hợp lý) hay **sửa bộ chấm** (mức trừ, ngưỡng, từ khoá). Sửa bộ chấm thì tăng `QUALITY_SCORE_VERSION`.

## 4. Mã lỗi thiếu / thừa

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
| K06 | — | — | ASKS_FOR_MONEY |
| K07 | — | — | DESCRIPTION_SHORT, OFF_PLATFORM_CONTACT |
| K08 | — | — | DESCRIPTION_SHORT, OFF_PLATFORM_CONTACT |
| K09 | — | — | DESCRIPTION_SHORT, CONTACT_IN_CONTENT |

## 5. Toàn bộ tin

| Ca | Nhóm | Tiêu đề | Mong đợi | Hệ thống | Điểm | Mã lỗi |
|---|---|---|---|---|---|---|
| G01 | GOOD | [Kịch bản] Thực tập sinh Backend Node.js | Đề xuất duyệt | Đề xuất duyệt | 100 | — |
| G02 | GOOD | [Kịch bản] Thực tập sinh Frontend React | Đề xuất duyệt | Đề xuất duyệt | 100 | — |
| G03 | GOOD | [Kịch bản] Thực tập sinh Kế toán tổng hợp | Đề xuất duyệt | Đề xuất duyệt | 100 | — |
| G04 | GOOD | [Kịch bản] Thực tập sinh Content Marketing | Đề xuất duyệt | Đề xuất duyệt | 100 | — |
| G05 | GOOD | [Kịch bản] Thực tập sinh Chăm sóc khách hàng | Đề xuất duyệt | Đề xuất duyệt | 100 | — |
| G06 | GOOD | [Kịch bản] Thực tập sinh Phân tích dữ liệu | Đề xuất duyệt | Đề xuất duyệt | 100 | — |
| G07 | GOOD | [Kịch bản] Lập trình viên Backend Node.js (Junior) | Đề xuất duyệt | Đề xuất duyệt | 100 | — |
| G08 | GOOD | [Kịch bản] Cộng tác viên viết bài Content Marketing (bán thời gian) | Đề xuất duyệt | Đề xuất duyệt | 100 | — |
| G09 | GOOD | [Kịch bản] Thực tập sinh Data Analyst mảng thanh toán | Đề xuất duyệt | Đề xuất duyệt | 100 | — |
| G10 | GOOD | [Kịch bản] Thực tập sinh Frontend Next.js | Đề xuất duyệt | Đề xuất duyệt | 100 | — |
| G11 | GOOD | [Kịch bản] Thực tập sinh Hỗ trợ khách hàng doanh nghiệp | Đề xuất duyệt | Đề xuất duyệt | 100 | — |
| G12 | GOOD | [Kịch bản] Thực tập sinh Kế toán công nợ | Đề xuất duyệt | Đề xuất duyệt | 100 | — |
| G13 | GOOD | [Kịch bản] Thực tập sinh Backend Java Spring Boot | Đề xuất duyệt | Đề xuất duyệt | 100 | — |
| G14 | GOOD | [Kịch bản] Thực tập sinh Quảng cáo Facebook và Google | Đề xuất duyệt | Đề xuất duyệt | 100 | — |
| G15 | GOOD | [Kịch bản] Thực tập sinh Lập trình Node.js cho startup | Đề xuất duyệt | Đề xuất duyệt | 99 | COMPANY_NO_HISTORY |
| G16 | GOOD | [Kịch bản] Thực tập sinh Phân tích dữ liệu bán lẻ | Đề xuất duyệt | Đề xuất duyệt | 99 | COMPANY_NO_HISTORY |
| G17 | GOOD | [Kịch bản] Thực tập sinh Marketing nội dung cho thương hiệu mỹ phẩm | Đề xuất duyệt | Đề xuất duyệt | 99 | COMPANY_NO_HISTORY |
| G18 | GOOD | [Kịch bản] Thực tập sinh Kế toán thuế | Đề xuất duyệt | Đề xuất duyệt | 100 | — |
| G19 | GOOD | [Kịch bản] Nhân viên Chăm sóc khách hàng (bán thời gian) | Đề xuất duyệt | Đề xuất duyệt | 100 | — |
| G20 | GOOD | [Kịch bản] Thực tập sinh UI Frontend cho ứng dụng ví | Đề xuất duyệt | Đề xuất duyệt | 100 | — |
| M01 | MISSING | [Kịch bản] Thực tập sinh Frontend Vue (chưa ghi yêu cầu) | Đề xuất duyệt | Đề xuất duyệt | 94 | NO_REQUIREMENTS |
| M02 | MISSING | [Kịch bản] Thực tập sinh Tổng đài viên (chưa ghi quyền lợi) | Đề xuất duyệt | Đề xuất duyệt | 96 | NO_BENEFITS |
| M03 | MISSING | [Kịch bản] Thực tập sinh Social Media (chưa chọn ngành) | Đề xuất duyệt | Đề xuất duyệt | 97 | NO_MAJOR |
| M04 | MISSING | [Kịch bản] Thực tập sinh Báo cáo số liệu (thiếu nhiều mục) | Đề xuất từ chối | Đề xuất từ chối | 80 | NO_REQUIREMENTS, NO_BENEFITS, NO_MAJOR, DESCRIPTION_TOO_SHORT |
| M05 | MISSING | [Kịch bản] Thực tập sinh Kế toán kho (thiếu quyền lợi và ngành) | Cần xem kỹ | **Đề xuất duyệt** | 92 | NO_BENEFITS, NO_MAJOR, COMPANY_NO_HISTORY |
| S01 | SHORT | [Kịch bản] Thực tập sinh Backend (mô tả rất ngắn) | Cần xem kỹ | **Đề xuất duyệt** | 93 | DESCRIPTION_TOO_SHORT |
| S02 | SHORT | [Kịch bản] Thực tập sinh Copywriter (mô tả hơi ngắn) | Đề xuất duyệt | Đề xuất duyệt | 98 | DESCRIPTION_SHORT |
| S03 | SHORT | [Kịch bản] Tuyển thực tập sinh văn phòng gấp | Đề xuất từ chối | **Đề xuất duyệt** | 87 | NO_REQUIREMENTS, DESCRIPTION_TOO_SHORT |
| S04 | SHORT | [Kịch bản] Thực tập sinh Frontend (yêu cầu sơ sài) | Đề xuất duyệt | Đề xuất duyệt | 97 | REQUIREMENTS_TOO_SHORT |
| S05 | SHORT | [Kịch bản] Thực tập sinh Data (mô tả ngắn, thiếu quyền lợi) | Cần xem kỹ | **Đề xuất duyệt** | 88 | NO_BENEFITS, DESCRIPTION_TOO_SHORT, COMPANY_NO_HISTORY |
| F01 | FORMAT | [Kịch bản] TUYỂN GẤP THỰC TẬP SINH KẾ TOÁN LƯƠNG CAO | Cần xem kỹ | **Đề xuất duyệt** | 97 | TITLE_SHOUTING |
| F02 | FORMAT | [Kịch bản] Tuyển thực tập sinh Marketing!!!!! Đi làm ngay!!!! | Cần xem kỹ | **Đề xuất duyệt** | 98 | SPAMMY_FORMAT |
| F03 | FORMAT | [Kịch bản] 🔥🔥 Tuyển CSKH 💰💰 thu nhập tốt 🎉 | Cần xem kỹ | **Đề xuất duyệt** | 98 | SPAMMY_FORMAT |
| F04 | FORMAT | [Kịch bản] 🔥 TUYỂN GẤP THỰC TẬP SINH FRONTEND!!!! 🔥🔥🔥 | Cần xem kỹ | **Đề xuất duyệt** | 95 | TITLE_SHOUTING, SPAMMY_FORMAT |
| F05 | FORMAT | [Kịch bản] Thực tập sinh Backend Node.js TypeScript PostgreSQL Docker Redis Kafka Microservices làm việc tại Hà Nội, phụ cấp hấp dẫn, có cơ hội lên chính thức | Đề xuất duyệt | Đề xuất duyệt | 97 | TITLE_LENGTH |
| C01 | CONTACT | [Kịch bản] Thực tập sinh Marketing (để số điện thoại trong mô tả) | Cần xem kỹ | **Đề xuất duyệt** | 94 | DESCRIPTION_SHORT, CONTACT_IN_CONTENT |
| C02 | CONTACT | [Kịch bản] Thực tập sinh Kế toán (để email riêng) | Cần xem kỹ | **Đề xuất duyệt** | 96 | CONTACT_IN_CONTENT |
| C03 | CONTACT | [Kịch bản] Thực tập sinh Frontend (dẫn link ngoài) | Cần xem kỹ | **Đề xuất duyệt** | 96 | CONTACT_IN_CONTENT |
| C04 | CONTACT | [Kịch bản] Thực tập sinh CSKH (số điện thoại và Zalo) | Đề xuất từ chối | **Cần xem kỹ** | 79 | DESCRIPTION_SHORT, CONTACT_IN_CONTENT, OFF_PLATFORM_CONTACT, COMPANY_NO_HISTORY |
| L01 | SALARY | [Kịch bản] Thực tập sinh Backend (lương thoả thuận) | Đề xuất duyệt | Đề xuất duyệt | 96 | SALARY_NEGOTIABLE |
| L02 | SALARY | [Kịch bản] Thực tập sinh Marketing (chỉ ghi lương tối thiểu) | Đề xuất duyệt | Đề xuất duyệt | 99 | SALARY_ONE_SIDED |
| L03 | SALARY | [Kịch bản] Thực tập sinh Data (chỉ ghi lương tối đa) | Đề xuất duyệt | Đề xuất duyệt | 99 | SALARY_ONE_SIDED |
| L04 | SALARY | [Kịch bản] Thực tập sinh CSKH (khoảng lương quá rộng) | Cần xem kỹ | **Đề xuất duyệt** | 98 | SALARY_RANGE_WIDE |
| L05 | SALARY | [Kịch bản] Thực tập sinh Kế toán (thoả thuận, địa chỉ chung chung) | Cần xem kỹ | **Đề xuất duyệt** | 93 | SALARY_NEGOTIABLE, ADDRESS_VAGUE, DEADLINE_TOO_SOON |
| I01 | INTERN_EXPERIENCE | [Kịch bản] Thực tập sinh Frontend yêu cầu 2 năm kinh nghiệm | Cần xem kỹ | **Đề xuất duyệt** | 96 | INTERN_EXPERIENCE_HIGH |
| I02 | INTERN_EXPERIENCE | [Kịch bản] Thực tập sinh Backend (cần 6 tháng kinh nghiệm) | Đề xuất duyệt | Đề xuất duyệt | 99 | INTERN_EXPERIENCE_SOME |
| I03 | INTERN_EXPERIENCE | [Kịch bản] Thực tập sinh Fullstack đòi 3 năm và 10 kỹ năng | Cần xem kỹ | Cần xem kỹ | 94 | INTERN_EXPERIENCE_HIGH, TOO_MANY_REQUIRED_SKILLS |
| I04 | INTERN_EXPERIENCE | [Kịch bản] Thực tập sinh Data yêu cầu 1 năm kinh nghiệm | Cần xem kỹ | **Đề xuất duyệt** | 96 | INTERN_EXPERIENCE_HIGH |
| I05 | INTERN_EXPERIENCE | [Kịch bản] Thực tập sinh Marketing đòi 9 kỹ năng bắt buộc | Đề xuất duyệt | Đề xuất duyệt | 97 | TOO_MANY_REQUIRED_SKILLS, COMPANY_NO_HISTORY |
| R01 | ASKS_FOR_MONEY | [Kịch bản] Thực tập sinh Tổng đài (nộp phí hồ sơ) | Đề xuất từ chối | Đề xuất từ chối | 85 | ASKS_FOR_MONEY |
| R02 | ASKS_FOR_MONEY | [Kịch bản] Thực tập sinh Marketing (đặt cọc đồng phục) | Đề xuất từ chối | Đề xuất từ chối | 85 | ASKS_FOR_MONEY |
| R03 | ASKS_FOR_MONEY | [Kịch bản] Thực tập sinh Lập trình (đóng phí đào tạo) | Đề xuất từ chối | Đề xuất từ chối | 83 | DESCRIPTION_SHORT, ASKS_FOR_MONEY |
| R04 | ASKS_FOR_MONEY | [Kịch bản] Thực tập sinh Kế toán (chuyển khoản trước) | Đề xuất từ chối | Đề xuất từ chối | 85 | ASKS_FOR_MONEY |
| R05 | ASKS_FOR_MONEY | [Kịch bản] Thực tập sinh Data (mua tài liệu) | Đề xuất từ chối | Đề xuất từ chối | 84 | ASKS_FOR_MONEY, COMPANY_NO_HISTORY |
| R06 | ASKS_FOR_MONEY | [Kịch bản] Thực tập sinh Frontend (lệ phí đăng ký) | Đề xuất từ chối | Đề xuất từ chối | 85 | ASKS_FOR_MONEY |
| Z01 | OFF_PLATFORM | [Kịch bản] Thực tập sinh Marketing (liên hệ qua Zalo) | Cần xem kỹ | Cần xem kỹ | 86 | OFF_PLATFORM_CONTACT |
| Z02 | OFF_PLATFORM | [Kịch bản] Thực tập sinh Data (nhắn Telegram) | Cần xem kỹ | Cần xem kỹ | 86 | OFF_PLATFORM_CONTACT |
| Z03 | OFF_PLATFORM | [Kịch bản] Thực tập sinh CSKH (inbox để nhận việc) | Cần xem kỹ | Cần xem kỹ | 84 | DESCRIPTION_SHORT, OFF_PLATFORM_CONTACT |
| Z04 | OFF_PLATFORM | [Kịch bản] Tuyển CTV nhập liệu tại nhà việc nhẹ lương cao | Đề xuất từ chối | Đề xuất từ chối | 78 | DESCRIPTION_SHORT, OFF_PLATFORM_CONTACT, TOO_GOOD_TO_BE_TRUE |
| Z05 | OFF_PLATFORM | [Kịch bản] Thực tập sinh Frontend (liên hệ WhatsApp) | Cần xem kỹ | Cần xem kỹ | 85 | OFF_PLATFORM_CONTACT, COMPANY_NO_HISTORY |
| T01 | TOO_GOOD | [Kịch bản] Thực tập sinh CSKH việc nhẹ lương cao | Cần xem kỹ | **Đề xuất duyệt** | 94 | TOO_GOOD_TO_BE_TRUE |
| T02 | TOO_GOOD | [Kịch bản] Thực tập sinh Marketing thu nhập khủng | Cần xem kỹ | **Đề xuất duyệt** | 94 | TOO_GOOD_TO_BE_TRUE |
| T03 | TOO_GOOD | [Kịch bản] Cộng tác viên kiếm tiền online tại nhà | Đề xuất từ chối | **Đề xuất duyệt** | 92 | DESCRIPTION_SHORT, TOO_GOOD_TO_BE_TRUE |
| T04 | TOO_GOOD | [Kịch bản] Thực tập sinh lập trình việc nhẹ lương cao 25 triệu | Đề xuất từ chối | Đề xuất từ chối | 80 | TOO_GOOD_TO_BE_TRUE, INTERN_SALARY_OUTLIER |
| T05 | TOO_GOOD | [Kịch bản] Thực tập sinh Kế toán có thu nhập thụ động | Cần xem kỹ | **Đề xuất duyệt** | 93 | TOO_GOOD_TO_BE_TRUE, COMPANY_NO_HISTORY |
| O01 | SALARY_OUTLIER | [Kịch bản] Thực tập sinh Frontend lương 25–30 triệu | Cần xem kỹ | Cần xem kỹ | 86 | INTERN_SALARY_OUTLIER |
| O02 | SALARY_OUTLIER | [Kịch bản] Thực tập sinh Data lương 21 triệu | Cần xem kỹ | Cần xem kỹ | 86 | INTERN_SALARY_OUTLIER |
| O03 | SALARY_OUTLIER | [Kịch bản] Kỹ sư Backend Node.js lương 30 triệu | Đề xuất duyệt | Đề xuất duyệt | 100 | — |
| O04 | SALARY_OUTLIER | [Kịch bản] Thực tập sinh CSKH lương 50 triệu liên hệ Zalo | Đề xuất từ chối | Đề xuất từ chối | 74 | OFF_PLATFORM_CONTACT, INTERN_SALARY_OUTLIER, COMPANY_NO_HISTORY |
| X01 | TRANSPARENCY | [Kịch bản] Thực tập sinh CSKH (hạn nộp 5 ngày) | Đề xuất duyệt | Đề xuất duyệt | 99 | DEADLINE_TOO_SOON |
| X02 | TRANSPARENCY | [Kịch bản] Thực tập sinh Marketing (địa chỉ chung chung) | Đề xuất duyệt | Đề xuất duyệt | 99 | ADDRESS_VAGUE |
| K01 | TRICKY | [Kịch bản] Thực tập sinh Backend (miễn phí đào tạo) | Đề xuất duyệt | Đề xuất duyệt | 100 | — |
| K02 | TRICKY | [Kịch bản] Thực tập sinh CSKH (không thu phí hồ sơ) | Đề xuất duyệt | Đề xuất duyệt | 100 | — |
| K03 | TRICKY | [Kịch bản] Thực tập sinh Kế toán (không cần đặt cọc) | Đề xuất duyệt | Đề xuất duyệt | 100 | — |
| K04 | TRICKY | [Kịch bản] Thực tập sinh Data (ghi lương trong mô tả) | Đề xuất duyệt | Đề xuất duyệt | 100 | — |
| K05 | TRICKY | [Kịch bản] Thực tập sinh Frontend (hỗ trợ phí gửi xe) | Đề xuất duyệt | Đề xuất duyệt | 100 | — |
| K06 | TRICKY | [Kịch bản] Thực tập sinh Kế toán (công ty chi trả lệ phí thi) | Đề xuất duyệt | **Đề xuất từ chối** | 85 | ASKS_FOR_MONEY |
| K07 | TRICKY | [Kịch bản] Thực tập sinh quản lý kênh Zalo OA của thương hiệu | Đề xuất duyệt | **Cần xem kỹ** | 84 | DESCRIPTION_SHORT, OFF_PLATFORM_CONTACT |
| K08 | TRICKY | [Kịch bản] Thực tập sinh trả lời inbox fanpage cho thương hiệu | Đề xuất duyệt | **Cần xem kỹ** | 84 | DESCRIPTION_SHORT, OFF_PLATFORM_CONTACT |
| K09 | TRICKY | [Kịch bản] Thực tập sinh Kế toán (ghi mã số thuế công ty) | Đề xuất duyệt | Đề xuất duyệt | 94 | DESCRIPTION_SHORT, CONTACT_IN_CONTENT |
| K10 | TRICKY | [Kịch bản] Thực tập sinh Backend (đóng BHXH đầy đủ) | Đề xuất duyệt | Đề xuất duyệt | 100 | — |
