# Tăng hiển thị tin (nổi bật, tuyển gấp, làm mới) — Frontend

> **Trạng thái: đợt 1 đã code, F7 đã kiểm qua 8080 (2026-11-29).** Đã kiểm qua 8080 ngày 2026-11-29 với Mây Xanh (tin "Thực tập sinh Backend Node.js (Demo)"): dùng cả 3 loại lượt (số dư 5/5/20 → 4/4/19, nút khoá đúng, dòng `job_promotions` + audit đúng), khối Việc làm nổi bật ở trang chủ và `/jobs`, lượt xuất hiện / bấm ghi vào `job_post_daily_stats`, bộ lọc tuyển gấp + chip, huy hiệu ở chi tiết tin và danh sách tin NTD, bề rộng 375 px. Sửa sau khi kiểm: `JobCard` cho huy hiệu xuống dòng khi thẻ hẹp (trước đó tên tin bị cắt còn "Thự…"), icon không co, badge "Đang hiệu lực" không gãy dòng, câu gợi ý ở thẻ Hiệu quả chỉ hiện một lần, tiêu đề xác nhận "Làm mới tin này?", ngày trong audit dạng DD/MM/YYYY. Cùng ngày kiểm thêm: dùng 4 lượt tuyển gấp còn lại lên 4 tin thử ([Kiểm 0.5 #1/#2], hai tin [Mô phỏng]) thì thẻ hiện "Đã dùng hết lượt trong gói" + "Xem các gói" (Q8), khối số dư ở trang gói ghi 0 lượt, 5 / 5; mua lại gói Doanh nghiệp với `DEV_SKIP_PAYMENT_GATEWAY` thì gói cũ chuyển CANCELLED, gói mới đến 27/02/2027 có đủ 5 / 5 / 20 lượt, các lượt đã dùng vẫn giữ hiệu lực đến 06/12. Trang quản lý tin: cột phải chỉ còn Thao tác nhanh, Ứng viên, Tăng hiển thị, Hiệu quả tăng hiển thị, Thông tin chung; hai thẻ tự động nằm dưới nội dung tin (dưới `lg` xếp sau cột phải), bỏ thẻ thông tin công ty vì trùng với hồ sơ công ty. F1–F3, F4a, F5, F6a xong; huy hiệu ở `HiringProgressPanel` dùng trường mới `featuredUntil` / `urgentUntil` của `HiringProgressItem`. "Tuyển gấp" dùng `Badge tone="danger"` + icon `zap` (không dùng marigold, vì marigold đã là "Mới" và nghĩa "chờ xử lý" theo `sip-ui`); "Nổi bật" dùng `tone="brand"` + icon `star`.
>
> *Trước đó:* lập lại theo 2 đợt (2026-11-29). Mỗi đợt làm sau phần backend cùng đợt (`docs/06-backend/job-promotions/PLAN.md`, mục "Chia đợt"). Quyết định kiến trúc: AD-30. Q1–Q5 đã chốt ở plan backend (Q2: khối nổi bật ở `/jobs` chỉ theo ngành / thành phố; Q3: mọi thành viên dùng lượt, chỉ quản trị viên công ty mua; Q5: trang Admin làm đầy đủ — đợt 2); Q6–Q8 chốt theo đề xuất 2026-11-29 (Q8 ảnh hưởng F3). Mọi giao diện theo skill `sip-ui` (token, component có sẵn: `Badge`, `Button`, `Card`, `StatCard`, `Dialog`, `ConfirmDialog`, `Select`, `Toast`, `Panel`). Đọc `sip-ui` trước khi code.
>
> **Rà lại với code 2026-11-29:** vẫn chưa code. Đợt làm mới giao diện (PR #28) không đổi tên các component nhắc trong "Hiện trạng". Đã bổ sung cổng **SePay** (AD-32, thêm 2026-11-28) vào phần mua lẻ (đợt 2).

## Mục tiêu

1. **Ứng viên / khách (đợt 1):** thấy khối "Việc làm nổi bật" ở trang chủ và đầu `/jobs`, huy hiệu "Nổi bật" / "Tuyển gấp" trên thẻ tin, lọc được tin tuyển gấp. Tin làm mới lên đầu danh sách mà không bị gắn "Mới".
2. **Nhà tuyển dụng:** dùng lượt tăng hiển thị ngay ở trang tin, thấy số dư lượt, xem hiệu quả từng lần (đợt 1); mua thêm lượt lẻ (đợt 2).
3. **Admin (đợt 2):** cấu hình hạn mức theo gói và giá lẻ trên giao diện, xem số liệu tổng.

## Chia đợt

| Đợt | Bước | Phụ thuộc backend |
|---|---|---|
| 1 | F1 (phần đợt 1), F2, F3, F4a, F5, F6a, F7 đợt 1 | Bước 1.1–1.6 |
| 2 | F1 (phần đợt 2), F4b, F6b, F7 đợt 2 | Bước 2.1–2.4, làm trên cùng nhánh riêng với backend đợt 2 |

Đợt 1 không đụng trang return và luồng checkout gói. Hạn chót đợt 2: 15/12/2026 (Q7); không xong thì không merge.

## Hiện trạng (đọc code 2026-11-22, rà lại 2026-11-29)

- Trang chủ `app/page.tsx` có `LatestJobsSection` (4 tin đầu của `usePublicJobPosts({})`).
- `/jobs` (`app/jobs/page.tsx`): bộ lọc trên URL (`parseJobSearchParams` / `toJobSearchQuery`), `useJobPostSearch` tải từng trang, `JobFilters`, `JobCard`, `MatchScoreBadge`.
- `JobCard` (`components/ui/JobCard.tsx`) có prop `isNew` → `Badge tone="accent"` "Mới". Dùng ở `/jobs`, trang chủ, trang công ty, việc làm phù hợp, việc đã lưu, việc làm tương tự.
- Trang tin Employer `/employer/jobs/[id]`: hàng `StatCard` (lượt xem, ứng viên, …), `QuickActions`, `AutoOutreachCard`, `ApplicationAutomationCard`, `JobPostCompanyCard`.
- `/employer/subscription`: `SubscriptionStatusCard`, `PlanList` / `PlanCard` (checkout gói), bảng lịch sử gói. Checkout gói: có `result.paymentForm` (SePay) thì gọi `submitPaymentForm` (form ẩn POST sang SePay), không thì chuyển tới `paymentUrl` (`subscription/page.tsx:65`). Trang return `/employer/subscription/return/{vnpay,momo,sepay}` (SePay đọc `orderCode` và `result=success|error|cancel` trên URL).
- Dashboard Employer: `HiringProgressPanel` (tối đa 5 tin đang hiển thị).
- Admin: **chưa có** trang quản lý gói.

## Đợt 1 — lượt theo gói

### F1 — Type và hook (đợt 1)

- Dùng type mới từ `@sip/shared-types` (bước 1.6 backend).
- `hooks/useJobPromotions.ts`: `useFeaturedJobs(filter)`, `usePromotionBalance()`, `useApplyPromotion(jobId)` (xong thì làm mới số dư, chi tiết tin, danh sách tin), `useJobPromotionHistory(jobId)`. Gói: mở rộng `useSubscription` cho 5 cột hạn mức.
- `lib/job-promotions.ts`: nhãn loại (`Nổi bật`, `Tuyển gấp`, `Làm mới`), thông điệp cho từng mã lỗi 409, `isFeaturedNow`, `isUrgentNow`.

### F2 — Phía ứng viên

- `JobCard`: thêm `featured?`, `urgent?` → hai `Badge` cạnh "Mới" (tone theo `sip-ui`; "Tuyển gấp" dùng tone cảnh báo). Các chỗ đang dùng `JobCard` truyền `urgent` từ `job.urgentUntil`; chỉ khối nổi bật truyền `featured`.
- `components/jobs/FeaturedJobsSection.tsx`: tiêu đề "Việc làm nổi bật", lưới thẻ, nhãn "Nổi bật" trên từng thẻ, ẩn hẳn khi không có tin (không hiện khung trống). Link tới `/jobs/[id]?src=featured`.
- Trang chủ: chèn khối (6 tin, không lọc) trên "Tin mới trong tuần".
- `/jobs`: chèn khối (3 tin, theo `cityId` / `industryId` đang lọc — Q2) trên danh sách. Danh sách giữ nguyên; bỏ trùng `items` theo id khi ghép các trang (làm mới có thể đẩy một tin lên giữa lúc cuộn).
- `JobFilters`: thêm ô "Chỉ tin tuyển gấp" (`urgent=1` trên URL), cập nhật `parseJobSearchParams` / `toJobSearchQuery`.
- Trang chi tiết `/jobs/[id]`: chuyển `src` từ URL vào API chi tiết; hiện huy hiệu "Tuyển gấp" nếu còn hiệu lực.

### F3 — Employer: dùng lượt ở trang tin

- `/employer/jobs/[id]`: thẻ **"Tăng hiển thị"** (chỉ khi tin `PUBLISHED`), mỗi loại một dòng:
  - trạng thái hiện tại ("Đang nổi bật đến 29/11", "Làm mới lần cuối 21/11 14:00, làm mới lại được sau 22/11 14:00");
  - số lượt còn lại và số ngày của lượt kế tiếp;
  - nút "Đặt nổi bật" / "Gắn tuyển gấp" / "Làm mới" → `ConfirmDialog` nói rõ "dùng 1 lượt, không hoàn lại, kết thúc ngày …";
  - hết lượt (đợt 1, Q8): ghi "Đã dùng hết lượt trong gói" + nút "Xem các gói" dẫn tới `/employer/subscription`. Đợt 2 đổi thành "Mua thêm lượt" dẫn tới `/employer/subscription#mua-luot` (F4b).
  - Lỗi 409 hiện thông điệp từ `lib/job-promotions.ts` (ví dụ `QUALITY_TOO_LOW`: "Tin chưa đủ điều kiện nổi bật. Hãy bổ sung mô tả, yêu cầu và quyền lợi rồi thử lại.").
- Tin đang nổi bật / tuyển gấp: thêm huy hiệu cạnh trạng thái ở đầu trang và ở danh sách `/employer/jobs`.
- Không hiện điểm chất lượng cho nhà tuyển dụng (giữ Q1 của AD-29).

### F4a — Employer: số dư lượt

- `/employer/subscription`: khối **"Lượt tăng hiển thị"** dưới `SubscriptionStatusCard`: 3 loại × (đã dùng / tổng trong gói, còn lại), ghi "hết hạn cùng gói ngày …". Viết sẵn cột mua lẻ nhưng chỉ hiện khi `purchased > 0` (đợt 1 luôn ẩn).
- `PlanCard`: thêm dòng hạn mức tăng hiển thị của gói (ví dụ "2 lượt nổi bật · 3 tuyển gấp · 10 làm mới").

### F5 — Employer: thống kê hiệu quả

- `/employer/jobs/[id]`: thẻ **"Hiệu quả tăng hiển thị"** dưới thẻ "Tăng hiển thị", chỉ hiện khi tin đã từng dùng lượt.
  - Mỗi lần dùng một dòng: loại, thời gian, *trước → trong* (trung bình mỗi ngày) cho lượt xem và hồ sơ; nổi bật thêm lượt xuất hiện, lượt bấm, tỉ lệ bấm.
  - Thứ tự chỉ số: lượt xuất hiện / bấm → lượt xem → hồ sơ.
  - Không đủ dữ liệu "trước": ghi "Chưa đủ dữ liệu để so sánh".
  - Lượt xem tăng mà hồ sơ không tăng: một dòng gợi ý trung tính "Nhiều người đã xem tin. Xem lại mô tả, yêu cầu và mức lương để tăng số hồ sơ." Không dùng chữ "hiệu quả kém".
- Dashboard: `HiringProgressPanel` thêm huy hiệu "Nổi bật" / "Tuyển gấp" ở dòng tin. Không thêm khối mới (dashboard đã được rút gọn theo nhận xét ngày 29/10).

### F6a — Admin: nhật ký

- Nhật ký hoạt động: hành động `JOB_PROMOTION_APPLIED` có nhãn tiếng Việt trong bộ lọc / hiển thị hiện có.

### F7 — Kiểm trên trình duyệt (đợt 1)

Qua `localhost:8080`, tài khoản demo Mây Xanh:

1. Đặt nổi bật một tin → khối nổi bật ở trang chủ và `/jobs` có tin, có nhãn; lọc ngành khác → tin không hiện trong khối.
2. Gắn tuyển gấp → huy hiệu ở `/jobs`, trang chi tiết; bộ lọc "Chỉ tin tuyển gấp".
3. Làm mới → tin lên đầu `/jobs`, không có nhãn "Mới" nếu đăng đã lâu; bấm lại ngay → thông báo thời điểm làm mới lại được.
4. Dùng hết lượt một loại → thông báo hết lượt + nút "Xem các gói"; số dư ở `/employer/subscription` khớp.
5. Bấm thẻ ở khối nổi bật → số liệu lượt bấm tăng ở thẻ hiệu quả.
6. Mua gói một lần (`DEV_SKIP_PAYMENT_GATEWAY=true`) → luồng như cũ, `PlanCard` hiện hạn mức.
7. Màn hình hẹp (375 px): khối nổi bật, thẻ "Tăng hiển thị", khối số dư không vỡ.

## Đợt 2 — mua lẻ và trang Admin (hạn chót 15/12/2026)

> **Trạng thái: đã code F1, F4b, F6b (2026-11-29, đã gộp vào `quang_minh`); F7 đợt 2 đã kiểm đủ.** Typecheck web / server sạch, 911/911 test server.
>
> - Hook: `usePromotionProducts`, `usePromotionCheckout`, `usePromotionPurchases`, `useAdminPromotionStats`, `useUpdatePromotionProduct`, `useAdminSubscriptionPlans`, `useUpdateSubscriptionPlan` (`hooks/useJobPromotions.ts`).
> - `lib/payment-checkout.ts`: chuyển sang cổng (form SePay / link VNPay, Momo) dùng chung cho gói và mua lẻ. Lần mua lẻ đang chờ lưu loại và số lượt trong `sessionStorage` theo `orderCode`, để trang return ghi "Đã cộng N lượt …". API trạng thái chỉ trả `kind`, không trả số lượt.
> - `/employer/subscription`: khối `PromotionPurchaseSection` (`#mua-luot`) nằm dưới khối số dư.
>   - Chọn loại bằng 3 thẻ radio. Loại đang tắt bán thì có nhãn "Tạm ngừng bán".
>   - Số lượt 1–20, chọn cổng thanh toán, tổng tiền, rồi nút "Thanh toán". Bên dưới là bảng lịch sử mua lượt.
>   - Không có gói thì khối bị khoá kèm lời nhắc. Thành viên không phải quản trị viên công ty thì chỉ xem giá.
>   - Mua gói khi còn lượt lẻ chưa dùng thì hiện `ConfirmDialog`.
> - Thẻ "Tăng hiển thị" ở trang tin:
>   - Hết lượt mà là quản trị viên công ty thì có nút "Mua thêm lượt" dẫn tới `#mua-luot`. Còn lại vẫn là "Xem các gói".
>   - Hộp xác nhận ghi đúng nguồn lượt ("trong gói" hay "mua lẻ").
> - Trang return đọc `kind`: đơn mua lẻ hiện câu, nút và link mua lại riêng. Đơn gói giữ nguyên, chỉ bỏ dấu chấm than và đổi màu `pine` sang `success` / `brand`.
> - `/admin/subscription-plans` (menu "Gói dịch vụ") có ba khối:
>   - "Số liệu tăng hiển thị": 7 / 30 / 90 ngày, 4 thẻ, bảng theo loại, dòng lượt xem trước / trong khi nổi bật.
>   - "Gói dịch vụ": bảng các gói, sửa trong `Dialog`.
>   - "Giá lẻ": sửa tại chỗ.
>   Backend thêm `GET /admin/subscription-plans` trả mọi gói, kể cả gói ngừng bán, để Admin bật bán lại được.
> - Nhật ký: nhãn `PAYMENT_COMPLETED` đổi "Thanh toán gói" → "Thanh toán", vì nhãn này dùng cho cả hai loại đơn.
> - Chưa làm: tạo gói mới trên giao diện (plan không yêu cầu); xoá mô tả gói (API chưa nhận chuỗi rỗng).
>
> **Kiểm F7 đợt 2 qua 8080 (2026-11-29, `DEV_SKIP_PAYMENT_GATEWAY=true`, Mây Xanh + Admin):**
>
> - Mục 1 qua.
>   - Admin hạ lượt làm mới của gói Doanh nghiệp về 0 bằng hộp thoại sửa gói, đổi giá làm mới lẻ thành 11.000đ.
>   - Tin [Kiểm 0.5 #2] hiện "Đã dùng hết lượt trong gói và lượt mua thêm" và nút "Mua thêm lượt". Nút dẫn tới `#mua-luot` và cuộn đúng; khối mua thấy giá 11.000đ.
>   - Nhập 21 lượt thì báo lỗi, nút bị khoá. Mua 1 lượt qua SePay thì trang return báo "Đã cộng 1 lượt làm mới cho công ty".
>   - Số dư thành mua lẻ 1/2, còn 1 lượt. Lịch sử có 2 dòng (11.000đ và 12.000đ).
>   - Làm mới tin với hộp xác nhận ghi "lượt làm mới mua lẻ", sau đó thẻ về trạng thái hết lượt.
>   - Số liệu Admin cập nhật: 9 lượt, 23.000đ.
>   - Đã trả hạn mức về 20 và giá về 10.000đ.
> - Mục 5 qua (sửa gói, sửa giá lẻ, số liệu theo khoảng ngày).
> - Mục 6 qua: ở 375px khối mua lượt và trang Admin không tràn ngang. Sau khi kiểm, khoảng đệm thẻ mua giảm xuống `p-4` dưới `sm`.
> - Mục 2 và 3 qua: chủ dự án tự kiểm với SePay sandbox thật (`DEV_SKIP=false`), Mây Xanh, 2026-11-29.
>   - Mua 5 lượt nổi bật, 250.000đ ⇒ "Đã thanh toán". Số dư nổi bật còn 10 (gói 0/5, mua lẻ 0/5).
>   - Mua 5 lượt tuyển gấp, 100.000đ, rồi huỷ trên trang SePay ⇒ "Đã huỷ", không cộng lượt.
>   - Sau đó mua gói Doanh nghiệp ⇒ gói mới có lượt 5 / 5 / 20. Khối số dư không còn cột mua lẻ: 5 lượt nổi bật mua lẻ chưa dùng mất cùng gói cũ, đúng Q4.
> - Mục 4 (kiểm 29/11 qua 8080, thành viên `ntd-may-xanh-tech-2@large-demo.local` của Mây Xanh, không phải quản trị viên):
>   - Khối mua lượt hiện "Chỉ quản trị viên công ty mua được lượt…", 3 thẻ loại bị khoá, không có ô số lượng và nút thanh toán. Lịch sử mua lượt vẫn xem được.
>   - Gọi thẳng `POST /employer/promotion-purchases` ⇒ 403 "Chỉ quản trị viên công ty được mua thêm lượt."
>   - Thẻ Tăng hiển thị khi hết lượt: theo code, thành viên thấy "Xem các gói" (nút "Mua thêm lượt" chỉ hiện khi `isCompanyAdmin`). Không kiểm trên giao diện vì phải dùng hết lượt thật.
>   - Sửa sau khi kiểm: thẻ "Nổi bật" bị chọn sẵn dù đang khoá ⇒ chỉ chọn sẵn loại đầu tiên khi mua được.
>   - Ngoài phạm vi AD-30: thẻ gói vẫn hiện nút "Thanh toán" cho thành viên (server đã chặn ở `SubscriptionsService`, có từ Phase 5).
> - Ghi nhận sau khi kiểm (đã đối chiếu DB): bảng lịch sử mua lượt vẫn ghi lần mua thuộc gói cũ là "Đã thanh toán" và "Hết hạn 27/02/2027".
>   - Cột "Hết hạn" lấy `endDate` của gói gắn với lần mua. Gói cũ (mua 29/11 lúc 14:31) đã `CANCELLED` nhưng giữ nguyên `endDate`.
>   - Lần kiểm này ngày trùng với gói mới (mua 29/11 lúc 22:19), vì cả hai cùng là gói 90 ngày mua trong một ngày.
>   - Số dư thì đúng: lượt lẻ của gói cũ không còn được tính.
>   - Nếu mua gói mới vào ngày khác, bảng sẽ ghi ngày khác, nhưng vẫn ghi "Đã thanh toán" như thể lượt còn dùng được.
>   - Đã sửa (29/11): `JobPromotionPurchaseDto.subscriptionState` = ACTIVE | EXPIRED | REPLACED (server tính từ trạng thái và hạn của gói). Lần mua đã thanh toán mà gói khác ACTIVE thì bảng ghi "Hết hạn"; cột Hết hạn ghi "Khi đổi gói" nếu REPLACED; dưới bảng có một câu giải thích. Đã kiểm qua 8080: 3 lần mua của gói cũ hiện "Khi đổi gói · Hết hạn".
> - Trang quay về `/employer/subscription/return/*` nằm ngoài shell portal nên thiếu `data-role="employer"` và hiện màu cobalt. Đã thêm vào 3 trang, giờ `brand-500` = violet.
> - Dữ liệu thêm trên Neon từ lần kiểm sandbox: 2 lần mua lẻ (một đã thanh toán, một đã huỷ), một kỳ gói Doanh nghiệp mới, các payment đi kèm.
> - Dữ liệu thêm trên Neon: lần mua lẻ thứ 2 của Mây Xanh (1 lượt làm mới, 11.000đ, đã dùng cho [Kiểm 0.5 #2]).

### F1 — Type và hook (đợt 2)

- `usePromotionProducts()`, `usePromotionCheckout()`, `usePromotionPurchases()`; Admin: `useAdminPromotionStats(range)`, `useUpdatePromotionProduct()`.

### F4b — Employer: mua lẻ

- `/employer/subscription`:
  - Khối số dư (F4a) hiện thêm cột mua lẻ đã dùng / tổng.
  - Khối **"Mua thêm lượt"** (`id="mua-luot"`): chọn loại, số lượt (1–20), hiện đơn giá, số ngày mỗi lượt, tổng tiền, chọn VNPay / Momo / SePay (dùng lại cách chọn cổng của checkout gói). Kết quả checkout xử lý như checkout gói: có `paymentForm` thì `submitPaymentForm`, không thì chuyển tới `paymentUrl`. Chỉ `isCompanyAdmin` thấy nút mua; thành viên khác thấy ghi chú "Chỉ quản trị viên công ty mua được". Không có gói `ACTIVE` → khối bị khoá kèm lời nhắc mua gói.
  - Lịch sử mua lẻ (bảng nhỏ, cùng kiểu bảng lịch sử gói).
  - Khi công ty còn lượt lẻ chưa dùng mà bấm mua gói mới: `ConfirmDialog` cảnh báo "N lượt mua lẻ còn lại sẽ mất cùng gói hiện tại".
- F3: nút hết lượt đổi thành "Mua thêm lượt" → `/employer/subscription#mua-luot` (thành viên không phải quản trị viên công ty vẫn thấy "Xem các gói").
- Cả ba trang return VNPay / Momo / SePay: đọc `kind` từ API trạng thái (SePay `result=cancel` vẫn gọi API huỷ như hiện nay, server rẽ nhánh theo `kind`); `PROMOTION_PURCHASE` thì thông báo "Đã cộng N lượt …" và nút quay lại `/employer/subscription`. Nhánh `SUBSCRIPTION` giữ nguyên hiển thị cũ.

### F6b — Admin: trang gói

- Trang mới `/admin/subscription-plans` (thêm vào menu console; Q5 chốt làm đầy đủ):
  - Danh sách gói: tên, giá, số tin, thời hạn, hạn mức nổi bật / tuyển gấp / làm mới, số ngày mỗi lượt, đang bán; sửa trong `Dialog`.
  - **Giá lẻ**: 3 dòng (loại, đơn giá, số ngày, đang bán), sửa tại chỗ.
  - **Số liệu tăng hiển thị** (chọn 7 / 30 / 90 ngày): `StatCard` cho lượt dùng theo loại, doanh thu lẻ, tỉ lệ bấm khối nổi bật, số tin đang nổi bật / tuyển gấp; một bảng "lượt xem mỗi ngày trước / trong khi nổi bật". Biểu đồ (nếu có) theo skill `dataviz` + `sip-ui`.

### F7 — Kiểm trên trình duyệt (đợt 2)

1. Hết lượt gói → nút "Mua thêm lượt" → mua (`DEV_SKIP_PAYMENT_GATEWAY=true`) → trang return → số dư tăng → dùng được lượt lẻ.
2. Mua một lần với SePay sandbox thật (`DEV_SKIP_PAYMENT_GATEWAY=false`): form POST sang SePay, quay về `/employer/subscription/return/sepay`; thử thêm huỷ trên trang SePay → lần mua không được cộng lượt.
3. Mua gói qua sandbox một lần → trang return gói như cũ.
4. Thành viên không phải quản trị viên → không thấy nút mua.
5. Admin sửa hạn mức gói và giá lẻ → Employer thấy số mới; số liệu tổng hiển thị đúng khoảng ngày.
6. Màn hình hẹp (375 px): khối mua lượt, trang Admin không vỡ.

## Không làm trong đợt này

- Thông báo lượt nổi bật sắp hết.
- Banner / logo nhà tuyển dụng trên trang chủ.
- Gợi ý tự động "nên làm nổi bật tin này".

## Phần 4 — Ghi chú của chủ dự án

<!-- Dành cho chủ dự án. -->
