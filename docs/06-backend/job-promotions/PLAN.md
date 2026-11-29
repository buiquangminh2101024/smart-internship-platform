# Tăng hiển thị tin (nổi bật, tuyển gấp, làm mới) — Backend

> **Trạng thái:** **Đợt 1 đã code và đã kiểm qua gateway 8080 (2026-11-29).** Đã kiểm qua 8080 ngày 2026-11-29 với Mây Xanh (tin "Thực tập sinh Backend Node.js (Demo)"): dùng cả 3 loại lượt (số dư 5/5/20 → 4/4/19, nút khoá đúng, dòng `job_promotions` + audit đúng), khối Việc làm nổi bật ở trang chủ và `/jobs`, lượt xuất hiện / bấm ghi vào `job_post_daily_stats`, bộ lọc tuyển gấp + chip, huy hiệu ở chi tiết tin và danh sách tin NTD, bề rộng 375 px. Sửa sau khi kiểm: `JobCard` cho huy hiệu xuống dòng khi thẻ hẹp (trước đó tên tin bị cắt còn "Thự…"), icon không co, badge "Đang hiệu lực" không gãy dòng, câu gợi ý ở thẻ Hiệu quả chỉ hiện một lần, tiêu đề xác nhận "Làm mới tin này?", ngày trong audit dạng DD/MM/YYYY. Cùng ngày kiểm thêm: dùng 4 lượt tuyển gấp còn lại lên 4 tin thử ([Kiểm 0.5 #1/#2], hai tin [Mô phỏng]) thì thẻ hiện "Đã dùng hết lượt trong gói" + "Xem các gói" (Q8), khối số dư ở trang gói ghi 0 lượt, 5 / 5; mua lại gói Doanh nghiệp với `DEV_SKIP_PAYMENT_GATEWAY` thì gói cũ chuyển CANCELLED, gói mới đến 27/02/2027 có đủ 5 / 5 / 20 lượt, các lượt đã dùng vẫn giữ hiệu lực đến 06/12. Trang quản lý tin: cột phải chỉ còn Thao tác nhanh, Ứng viên, Tăng hiển thị, Hiệu quả tăng hiển thị, Thông tin chung; hai thẻ tự động nằm dưới nội dung tin (dưới `lg` xếp sau cột phải), bỏ thẻ thông tin công ty vì trùng với hồ sơ công ty. Chủ dự án duyệt AD-30 bản 2 đợt và chốt Q6–Q8 ngày 2026-11-29. Migration `20261129120000_add_job_promotions` đã áp lên Neon (đã kiểm: 3 gói mẫu có hạn mức, 371/371 tin có `listedAt` = `publishedAt`). Backend bước 1.1–1.7 xong (875/875 test, 30 test mới), frontend F1–F3, F4a, F5, F6a xong (typecheck, lint các file đã sửa sạch). Còn bước 1.8 / F7: kiểm thật trên 8080 với tài khoản Mây Xanh. Lệch nhỏ so với plan, đã theo khi code: `JobPromotionDto.employerEmail` thay `employerName` (Employer không có trường tên); `JobPostSearchQuery.urgent` kiểu `1` (như `minMatch: 70`); `listedAt` có ở mọi `JobPostDto`; `HiringProgressItem` thêm `featuredUntil` / `urgentUntil` cho huy hiệu ở dashboard; lý do chấm điểm mới `PROMOTION` (AD-29) khi tin chưa có điểm được chấm lúc đặt nổi bật; `SEARCH_ORDER` dùng `listedAt desc nulls last` để tin ghi ngoài `JobPostsService` (script seed) không nhảy lên đầu, các script seed cũng ghi `listedAt`.
>
> **Đợt 2 (nhánh `job-promotions-dot2`, bắt đầu 2026-11-29): xong backend 2.1–2.4; migration đã áp lên Neon; frontend đợt 2 đã code; 2.5 đã kiểm qua 8080 (DEV_SKIP) và SePay sandbox thật (mua lẻ, huỷ, mua gói). Còn kiểm thành viên không phải quản trị viên công ty.**
>
> - 2.2: `JobPromotionPurchaseRepository` / `JobPromotionPurchaseService` (checkout chỉ `isCompanyAdmin`, cần gói ACTIVE và loại đang bán; chụp đơn giá / số ngày; `orderInfo` `Thanh toan luot tang hien thi <id>`), `POST` / `GET /employer/promotion-purchases`. `PaymentsService` biết lần mua qua cổng `shared/ports/PromotionPurchasePaymentHooks.ts` (`activate`, `cancel`, `getOwnership`, `describe`), đăng ký `asValue` trong `jobPromotionsRouter` và resolve service lúc gọi. `createCheckout` nhận `companySubscriptionId` hoặc `promotionPurchaseId`; kích hoạt rẽ nhánh sau các bước chung (idempotency, kiểm tiền SePay); báo huỷ ở nhánh lẻ chỉ huỷ lần mua, không gọi `cancelPending`; IPN thất bại (kể cả lệch tiền) để lần mua `PENDING` như plan. Nhật ký `PAYMENT_COMPLETED` nhánh lẻ: entityType `Company`, summary `… mua 3 lượt nổi bật (150.000đ)`; thông báo thêm `purchaseDescription` (payload `planName` thành tuỳ chọn). Trang return: `kind` + `promotionPurchaseStatus`, kiểm quyền theo công ty của lần mua; đơn gói trả thêm `kind: "SUBSCRIPTION"`. Số dư: `nextPromotionSource` thêm nhánh lần mua ACTIVE cũ nhất (theo `activatedAt`) còn dư; `remaining` = lượt gói còn + lượt lẻ còn; thông điệp 409 hết lượt đổi thành "Đã dùng hết lượt trong gói và lượt mua thêm.". 26 test mới (`job-promotion-purchase.test.ts`, `payments/promotion-purchase-payment.test.ts`, bổ sung `job-promotion-rules` / `job-promotions-service`), 910/910.
> - 2.1: `schema.prisma` + migration `20261130120000_add_job_promotion_purchases` (sinh bằng `migrate diff` từ schema của HEAD, không dùng DB). Ngoài plan: FK mới đều `ON DELETE RESTRICT` (mặc định của quan hệ tuỳ chọn là `SET NULL`, sẽ phạm CHECK của `payments`); FK cũ `payments.companySubscriptionId` giữ nguyên; thêm CHECK `amount = quantity × unitPrice`; index `(companyId, createdAt)` cho lịch sử mua. `scripts/seed.ts` upsert 3 dòng giá lẻ, `scripts/clear-data.ts` xoá `job_promotion_purchases` sau `payments`.
> - Vì `Payment.companySubscriptionId` thành tuỳ chọn, `payments.service.ts` thêm 4 chỗ kiểm null (payment không có gói ⇒ không kích hoạt gói, không ghi nhật ký gói, `findStatusByOrderCode` trả null). Luồng gói không đổi hành vi; nhánh mua lẻ thật vẫn thuộc 2.2.
> - 2.3: `JobPromotionAdminRepository` / `JobPromotionAdminService` trong module `job-promotions`. `GET /job-promotion-products` (Employer, Admin), `PATCH /admin/job-promotion-products/:type` (giá 1.000–10.000.000đ, số ngày 1–60, làm mới không nhận số ngày ⇒ 400; không ghi audit, như `PATCH /subscription-plans/:id`), `GET /admin/job-promotions/stats?range=7|30|90` (theo quy ước `range` của dashboard Admin thay cho `7d/30d/90d`; khoảng tính cả hôm nay, mốc 00:00 giờ VN). Trung bình lượt xem trước / trong lúc nổi bật gộp theo ngày (cộng lượt xem và số ngày mọi lần rồi chia), chỉ gộp lần có khoảng "trước".
> - 2.4: `JobPromotionPurchaseStatus`, `JobPromotionPurchaseErrorCode`, `JobPromotionProductDto`, `UpdateJobPromotionProductRequest`, `PromotionCheckoutRequest`, `JobPromotionPurchaseDto` (thêm `used`, `subscriptionEndsAt`, `subscriptionState`, `employerEmail`), `AdminJobPromotionTypeStats`, `AdminJobPromotionStatsDto`, `PaymentKind`; `PaymentStatusResponse` + `kind?`, `promotionPurchaseStatus?`.
> - 2.3 có 9 test ở `tests/unit/job-promotions/job-promotion-admin.test.ts`; `tsc` server / shared-types / web sạch.
>
> *Trước đó:* lập lại theo 2 đợt (2026-11-29). Bản đầu lập 2026-11-22 rồi hoãn vì hạn nộp báo cáo cho GVHD trước 06/12/2026; nay GVHD cho phép làm tiếp sau 06/12 nên chủ dự án mở lại tính năng, chia hai đợt (mục "Chia đợt"). Q1–Q5 đã chốt 2026-11-22 vẫn giữ (mục "Câu hỏi đã chốt"); Q6–Q8 cần chốt trước khi code. Quyết định kiến trúc: AD-30 trong `docs/02-architecture/ARCHITECTURE_DECISIONS.md` (bản đề xuất). Frontend: `docs/05-frontend/phases/job-promotions/PLAN.md`. Backlog: dòng "Tin nổi bật / đẩy tin trả phí" ở mục 4 của `docs/01-project/FEATURE_BACKLOG.md`.
>
> **Rà lại với code 2026-11-29:** vẫn chưa có dòng code nào của tính năng. Mục "Hiện trạng" còn đúng; đã cập nhật số dòng và bổ sung cổng **SePay** (AD-32, thêm 2026-11-28, sau khi lập plan).

## Mục tiêu

1. Nhà tuyển dụng dùng **lượt tăng hiển thị** cho một tin đang hiển thị:
   - **Nổi bật** (`FEATURED`): tin vào khối "Việc làm nổi bật" ở trang chủ và đầu `/jobs` trong một số ngày, có nhãn "Nổi bật".
   - **Tuyển gấp** (`URGENT`): tin có huy hiệu "Tuyển gấp" trong một số ngày; ứng viên lọc được.
   - **Làm mới** (`REFRESH`): tin lên lại đầu danh sách "mới nhất" ở `/jobs`.
2. Lượt lấy từ **gói đang dùng** (hạn mức theo gói) — đợt 1; và **mua lẻ** qua VNPay / Momo / SePay sandbox — đợt 2.
3. Nhà tuyển dụng thấy **hiệu quả** của từng lần tăng hiển thị (đợt 1); Admin thấy **số liệu tổng** và cấu hình hạn mức / giá trên giao diện (đợt 2).
4. Tăng hiển thị **không ảnh hưởng** điểm phù hợp, gợi ý việc làm, việc làm tương tự, tự mời.

## Chia đợt (2026-11-29)

| | Đợt 1 — lượt theo gói | Đợt 2 — mua lẻ + Admin |
|---|---|---|
| Nội dung | 3 loại `FEATURED` / `URGENT` / `REFRESH`; lượt chỉ lấy từ gói `ACTIVE`; khối nổi bật, huy hiệu, bộ lọc `urgent`, `listedAt`; nút dùng lượt; số dư; thống kê theo tin cho Employer; hạn mức gói sửa qua API `PATCH /subscription-plans/:id` và seed | Mua lẻ (catalog giá, lần mua, thanh toán qua 3 cổng); trang Admin `/admin/subscription-plans` (gói, giá lẻ, số liệu tổng); thống kê tổng cho Admin |
| Đụng tới thanh toán | **Không** — `payments`, adapter, IPN, trang return giữ nguyên | Có — `Payment` thanh toán được cho gói hoặc lượt lẻ |
| Migration | `add_job_promotions` | `add_job_promotion_purchases` |
| Ước tính | 2–3 ngày (backend + frontend + kiểm) | 2–3 ngày |
| Mốc | Xong và kiểm trên 8080 trước khi bắt đầu đợt 2 | **Hạn chót 15/12/2026** (Q7). Quá hạn thì dừng, đưa phần còn lại vào "Hướng phát triển" |

Nguyên tắc:

- **Đợt 1 tự đứng được:** xong đợt 1 là demo và viết báo cáo được, không cần đợt 2. Dữ liệu và API của đợt 1 thiết kế sẵn chỗ cho nguồn lượt mua lẻ (enum `JobPromotionSource` có `PURCHASE`, DTO số dư có trường mua lẻ luôn bằng 0) để đợt 2 không phải đổi hợp đồng API.
- **Đợt 2 làm trên nhánh / PR riêng**, chỉ merge khi qua hết test cũ của `payments` / `subscriptions` và đã thử thanh toán gói + mua lẻ trên sandbox. Chưa xong thì không merge dở dang — luồng mua gói đang chạy ổn (đã thử SePay sandbox 2026-11-28) phải giữ an toàn tới ngày bảo vệ 23/12.
- Chỉ bắt đầu đợt 2 khi đợt 1 đã kiểm xong và chủ dự án đồng ý.

## Quyết định đã chốt với chủ dự án (2026-11-22)

- Phạm vi: nổi bật, tuyển gấp, làm mới, thống kê (Employer + Admin).
- Cách bán: lượt trong gói **và** mua lẻ. Mua lẻ phải đang có gói `ACTIVE`, lượt lẻ hết hạn cùng gói, công ty dùng thử không mua được. Admin đặt giá một lượt và số ngày mỗi lượt cho từng loại; nhà tuyển dụng chọn loại và số lượt. *(Mua lẻ thuộc đợt 2.)*
- Tuyển gấp tính theo lượt của gói, như nổi bật.
- Khối nổi bật ở `/jobs` theo bộ lọc ngành / thành phố; tin nổi bật vẫn có trong danh sách bên dưới.
- Mặc định (chủ dự án không đổi): chỉ tin `PUBLISHED`; nổi bật cần điểm chất lượng đạt (AD-29); lượt đã dùng không hoàn; cắt thời hạn về ngày hết gói; không bật lại khi đang còn hiệu lực; làm mới cách nhau ≥ 24 giờ; dùng lượt gói trước, lượt lẻ sau; gói dùng thử 0 lượt; Admin không cộng lượt tay.

## Hiện trạng (đọc code 2026-11-22, rà lại 2026-11-29)

- `SubscriptionPlan` (`schema.prisma:617`): `jobPostQuota`, `durationDays`, `price`, hạn mức tự mời. Admin tạo / sửa qua `POST /subscription-plans`, `PATCH /subscription-plans/:id`; **chưa có trang Admin** cho gói (gói được tạo bằng `scripts/seed.ts`).
- `SubscriptionsService.getCompanySubscriptionAccess` (`subscriptions.service.ts:90`) đếm tin trong khoảng của gói `ACTIVE`, trả `TRIAL` / `SUBSCRIBED` / `BLOCKED`.
- `SubscriptionsService.checkout` tạo `CompanySubscription` `PENDING` rồi gọi `PaymentsService.createCheckout({ companySubscriptionId, … })`. Chỉ `isCompanyAdmin` được mua.
- `PaymentsService` (`payments.service.ts`): `handleIpn` → `activateSubscriptionForPayment` + `recordCompletedPayment` (audit + thông báo `PAYMENT_COMPLETED` cho Admin, dùng tên gói). `findStatusByOrderCode` trả `companySubscriptionId`; `reportClientCancellation` huỷ gói `PENDING`. Cờ `DEV_SKIP_PAYMENT_GATEWAY` đi qua cùng các hàm này. `Payment.companySubscriptionId` **bắt buộc** (`schema.prisma:660`); `activateSubscriptionForPayment` và `reportClientCancellation` (gọi `cancelPending` theo công ty của gói) đọc thẳng cột này.
- **SePay (AD-32, thêm 2026-11-28):** cổng thứ ba, `PaymentProvider` = `VNPAY | MOMO | SEPAY`, route `POST /payments/sepay/ipn`. Khác hai cổng cũ: checkout trả `paymentForm { action, fields }` để trình duyệt POST (không phải `paymentUrl`); IPN xác thực bằng header `X-Secret-Key`, payload không ký nên `handleIpn` so `IpnResult.amount` với `Payment.amount` — lệch thì `FAILED`, không kích hoạt; `notification_type` khác `ORDER_PAID` chỉ log (`ignored`). Return URL dựng theo đơn: `SEPAY_RETURN_URL?orderCode=…&result=success|error|cancel`. Các nhánh này nằm trong `PaymentsService`, độc lập với việc thanh toán cho gói hay cho lượt lẻ.
- Trang return `/employer/subscription/return/{vnpay,momo,sepay}` gọi `GET /subscriptions/payments/by-order-code/:orderCode`, service kiểm quyền sở hữu qua `companySubscription.companyId`.
- Doanh thu dashboard Admin (`dashboard.repository.ts:255`) đọc thẳng `payments` `COMPLETED`, không join gói: tiền mua lẻ tự được cộng.
- Tìm kiếm công khai (`job-post.repository.ts:205`): `SEARCH_ORDER = publishedAt desc, id desc`, cursor theo id. `findPublishedIdsForSearch` (đường `sort=match`) dùng cùng thứ tự rồi sắp ổn định theo điểm. `publicSearchWhere` là một nguồn điều kiện cho cả hai đường.
- `publishedAt` được ghi ở 3 chỗ: `job-posts.service.ts:526` (công ty miễn duyệt tự đăng), `:585` (duyệt một tin), `:836` (duyệt hàng loạt).
- `incrementViewCount` (`job-post.repository.ts:613`) tăng `viewCount` và `job_post_daily_stats.views` của ngày (giờ VN) bằng `ON CONFLICT`.
- `JobQualityService.scoreAndStore` (AD-29) chấm và lưu điểm cho một tin; tin hiển thị trước AD-29 có thể chưa có điểm.

## Phần 1 — Công nghệ / kiến trúc

- **Không thêm dependency.** Xáo ngẫu nhiên tin nổi bật làm trong bộ nhớ (vài chục tin).
- **Module mới `job-promotions`** (`apps/server/src/modules/job-promotions`): repository, service, controller, routes, dto, mapper; đăng ký trong composition root như các module khác.
- **2 migration viết tay** (mỗi đợt một cái) bằng `prisma migrate diff --from-schema-datamodel <HEAD> --to-schema-datamodel <mới>` (so hai file, không cần DB), thêm tay backfill / seed / CHECK. **Không** dùng `--shadow-database-url` trỏ vào DB thật. Xin xác nhận trước khi áp lên Neon.
- Không job định kỳ mới: hết hạn nổi bật / tuyển gấp tính bằng điều kiện `> now()` lúc đọc.

## Phần 2 — Liên kết giữa các phần

```
── Đợt 1 ──────────────────────────────────────────────────────────────
Employer "Tăng hiển thị" ──► POST /employer/job-posts/:id/promotions { type }
   JobPromotionsService.apply
     ├─ tin của công ty, PUBLISHED, đủ điều kiện loại (điểm chất lượng / còn hiệu lực / 24 giờ)
     └─ transaction:
          SELECT company_subscriptions … FOR UPDATE (gói ACTIVE)
          tính số dư theo loại (đợt 1: chỉ gói; đợt 2: gói trước, lẻ cũ nhất sau)
          INSERT job_promotions
          UPDATE job_posts SET featuredUntil | urgentUntil | listedAt
          audit log

Khách / ứng viên ──► GET /job-posts/featured?cityId&industryId&limit
   JobPostRepository.findFeatured → xáo → ghi featuredImpressions từng tin (1 câu SQL)
Bấm thẻ nổi bật ──► GET /job-posts/:id?src=featured → incrementViewCount(id, { featuredClick: true })
/jobs ──► SEARCH_ORDER = listedAt desc, id desc; bộ lọc urgent=1 → urgentUntil > now

Thống kê ──► GET /employer/job-posts/:id/promotions   (lịch sử + so trước / trong)

── Đợt 2 ──────────────────────────────────────────────────────────────
Employer mua lẻ ──► POST /employer/promotion-purchases { type, quantity, provider }
   JobPromotionsService.checkoutPurchase
     ├─ gói ACTIVE, sản phẩm đang bán, isCompanyAdmin
     ├─ INSERT job_promotion_purchases (PENDING, chụp đơn giá + số ngày)
     └─ PaymentsService.createCheckout({ promotionPurchaseId, amount }) → paymentUrl | paymentForm (SePay)
IPN (VNPay / Momo / SePay) / DEV_SKIP ──► PaymentsService: Payment COMPLETED (SePay: số tiền khớp)
     ├─ có companySubscriptionId    → activateSubscriptionForPayment (như cũ)
     └─ có promotionPurchaseId      → promotionPurchaseActivator(purchaseId) → ACTIVE
   recordCompletedPayment: nội dung theo loại thanh toán

Thống kê ──► GET /admin/job-promotions/stats            (số liệu tổng)
```

- `PaymentsService` không import `JobPromotionsService` (tránh vòng DI: `job-promotions` cần `PaymentsService` để tạo checkout). Đăng ký `promotionPurchaseActivator` bằng `asValue` và resolve service lúc gọi, giống `matchScoreTrigger`. *(Đợt 2.)*
- `job-promotions` đọc / ghi cột `featuredUntil`, `urgentUntil`, `listedAt` của `job_posts` qua repository riêng của nó (chỉ ba cột này), không gọi ngược `JobPostsService`.
- `JobPostsService` không phụ thuộc `job-promotions`: khối nổi bật và bộ lọc tuyển gấp chỉ đọc cột của `job_posts`.

## Phần 3 — Mô hình dữ liệu

```prisma
// ── Đợt 1 (migration add_job_promotions) ──
enum JobPromotionType { FEATURED URGENT REFRESH }
enum JobPromotionSource { PLAN PURCHASE }   // PURCHASE có sẵn từ đợt 1, chỉ dùng ở đợt 2

model SubscriptionPlan {
  // … cột cũ
  featuredQuota Int @default(0)
  featuredDays  Int @default(7)
  urgentQuota   Int @default(0)
  urgentDays    Int @default(7)
  refreshQuota  Int @default(0)
}

model JobPromotion {
  id                    String             @id @default(cuid())
  jobPostId             String
  companyId             String
  companySubscriptionId String
  employerId            String             // người bấm
  type                  JobPromotionType
  source                JobPromotionSource // đợt 1 luôn PLAN
  // purchaseId String? — thêm ở đợt 2 (cột + FK + @@index([purchaseId]))
  startAt               DateTime           @default(now())
  endAt                 DateTime?          // null với REFRESH
  createdAt             DateTime           @default(now())
  @@index([companySubscriptionId, type, source])
  @@index([jobPostId, type, startAt])
  @@index([type, startAt])
}

model JobPost {
  // … cột cũ
  listedAt      DateTime?   // = publishedAt khi đăng, = lúc làm mới khi làm mới
  featuredUntil DateTime?
  urgentUntil   DateTime?
  @@index([status, listedAt])
  @@index([status, featuredUntil])
}

model JobPostDailyStat {
  // … cột cũ
  featuredImpressions Int @default(0)
  featuredClicks      Int @default(0)
}

// ── Đợt 2 (migration add_job_promotion_purchases) ──
enum JobPromotionPurchaseStatus { PENDING ACTIVE FAILED CANCELLED }

// Catalog giá lẻ — đúng 1 dòng mỗi loại, seed sẵn, Admin chỉ sửa.
model JobPromotionProduct {
  type         JobPromotionType @id
  unitPrice    Int
  durationDays Int?             // null với REFRESH
  isActive     Boolean          @default(true)
  updatedAt    DateTime         @updatedAt
}

model JobPromotionPurchase {
  id                    String                     @id @default(cuid())
  companyId             String
  companySubscriptionId String                     // gói ACTIVE lúc mua, lượt hết hạn cùng gói
  employerId            String                     // người mua
  type                  JobPromotionType
  quantity              Int
  unitPrice             Int                        // chụp lúc mua
  durationDays          Int?                       // chụp lúc mua
  amount                Int
  status                JobPromotionPurchaseStatus @default(PENDING)
  activatedAt           DateTime?
  createdAt             DateTime                   @default(now())
  payment               Payment?
  promotions            JobPromotion[]
  @@index([companySubscriptionId, type, status])
}

model JobPromotion {
  // … như đợt 1
  purchaseId String?   // khi source = PURCHASE
  @@index([purchaseId])
}

model Payment {
  companySubscriptionId String?  // trước đây bắt buộc
  promotionPurchaseId   String?  @unique
  // CHECK (num_nonnulls("companySubscriptionId", "promotionPurchaseId") = 1) — viết tay trong migration
}
```

Tên quan hệ, FK (`onDelete`) và `@@map` theo quy ước hiện có (snake_case số nhiều) — chốt ở bước 1.1.

### Tính số dư lượt

Cho gói `ACTIVE` `S` và loại `T`:

- `planTotal` = hạn mức loại `T` của gói (`featuredQuota` / `urgentQuota` / `refreshQuota`).
- `planUsed` = số dòng `job_promotions` với `companySubscriptionId = S`, `type = T`, `source = PLAN`.
- *(Đợt 2)* Mỗi lần mua `ACTIVE` `P` của `S`, loại `T`: `purchaseUsed(P)` = số dòng `job_promotions` với `purchaseId = P`.
- Dùng lượt: nếu `planUsed < planTotal` → nguồn `PLAN`, số ngày = `featuredDays` / `urgentDays` của gói. *(Đợt 2)* Ngược lại, lần mua `ACTIVE` cũ nhất còn `purchaseUsed < quantity` → nguồn `PURCHASE`, số ngày = `durationDays` đã chụp. Không còn → 409 `PROMOTION_QUOTA_EXHAUSTED`.
- `endAt` = `min(now + số ngày, S.endDate)`; `REFRESH` không có `endAt`.

Không có gói `ACTIVE` (dùng thử hoặc `BLOCKED`) → số dư 0, không dùng / không mua được.

Ở đợt 1, hàm chọn nguồn viết thành một bước "lấy nguồn kế tiếp" để đợt 2 chỉ thêm nhánh mua lẻ, không viết lại.

## Phần 4 — API

| Đợt | Method | Đường dẫn | Ai | Ghi chú |
|---|---|---|---|---|
| 1 | GET | `/employers/company/promotions/balance` | Employer | Số dư từng loại: `planTotal`, `planUsed`, `purchased`, `purchasedUsed`, `remaining`, số ngày mỗi lượt theo nguồn kế tiếp, `subscriptionEndsAt`. Đợt 1: `purchased` = `purchasedUsed` = 0. |
| 1 | POST | `/employer/job-posts/:id/promotions` | Employer | Body `{ type }`. 201 trả lần dùng + số dư mới. Lỗi: 404 tin; 409 `JOB_NOT_PUBLISHED`, `PROMOTION_ALREADY_ACTIVE`, `REFRESH_TOO_SOON` (kèm `availableAt`), `QUALITY_TOO_LOW`, `PROMOTION_QUOTA_EXHAUSTED`. |
| 1 | GET | `/employer/job-posts/:id/promotions` | Employer | Lịch sử lượt của tin + thống kê từng lần (Phần 5). |
| 1 | GET | `/job-posts/featured` | Công khai | Query `cityId?`, `industryId?`, `limit` (mặc định 6, tối đa 12). Trả danh sách tin công khai (cùng DTO tìm kiếm). |
| 1 | PATCH | `/subscription-plans/:id` | Admin | Đã có; DTO thêm 5 cột hạn mức. `POST` tương tự. |
| 2 | GET | `/job-promotion-products` | Employer, Admin | Giá lẻ, số ngày, đang bán. |
| 2 | POST | `/employer/promotion-purchases` | Employer (`isCompanyAdmin`) | Body `{ type, quantity (1–20), provider: "VNPAY" \| "MOMO" \| "SEPAY" }`. Trả cùng dạng `CheckoutResponse` với checkout gói (`paymentUrl`, `orderCode`, `paymentForm?` khi SePay). 409 `NO_ACTIVE_SUBSCRIPTION`, `PRODUCT_NOT_AVAILABLE`. |
| 2 | GET | `/employer/promotion-purchases` | Employer | Lịch sử mua lẻ (phân trang cursor). |
| 2 | GET | `/admin/job-promotions/stats` | Admin | Query `range` (7d / 30d / 90d). Phần 5. |
| 2 | PATCH | `/admin/job-promotion-products/:type` | Admin | `{ unitPrice?, durationDays?, isActive? }`. |

Thay đổi API cũ:

- *(Đợt 1)* `GET /job-posts` thêm `urgent=1`. `JobPostDto` (công khai và Employer) thêm `featuredUntil`, `urgentUntil` (chỉ trả khi còn hiệu lực, còn lại `null`), Employer thêm `listedAt`.
- *(Đợt 1)* `GET /job-posts/:id` nhận `src=featured`.
- *(Đợt 1)* `SubscriptionPlanDto` thêm 5 cột hạn mức.
- *(Đợt 2)* `GET /subscriptions/payments/by-order-code/:orderCode` và `POST …/cancel`: trả thêm `kind: "SUBSCRIPTION" | "PROMOTION_PURCHASE"` và `promotionPurchaseStatus?`; kiểm quyền sở hữu theo nhánh tương ứng. Giữ đường dẫn cũ để dùng lại ba trang return.

## Phần 5 — Thống kê

**Theo tin (Employer) — đợt 1.** Với mỗi lần `FEATURED` / `URGENT` / `REFRESH` của tin:

- *Trước:* trung bình mỗi ngày trong `min(7, số ngày tin đã hiển thị trước startAt)` ngày trước `startAt`: lượt xem (`views`), hồ sơ ứng tuyển (đếm `applications.createdAt`).
- *Trong:* trung bình mỗi ngày từ `startAt` tới `min(endAt, now)` (`REFRESH`: 3 ngày sau lúc làm mới): lượt xem, hồ sơ, và với `FEATURED`: lượt xuất hiện, lượt bấm, tỉ lệ bấm.
- Tin hiển thị chưa đủ 1 ngày trước `startAt` → không có "trước", giao diện ghi "chưa đủ dữ liệu để so sánh".
- Trả số liệu thô; không tự kết luận "hiệu quả / không hiệu quả".

**Tổng (Admin) — đợt 2.** Trong khoảng chọn: số lượt dùng theo loại và nguồn; số lần mua lẻ và doanh thu lẻ (`payments` `COMPLETED` có `promotionPurchaseId`); lượt xuất hiện / bấm / tỉ lệ bấm của khối nổi bật; trung bình lượt xem mỗi ngày của tin trong lúc nổi bật so với trước (gộp mọi lần); số tin đang nổi bật / tuyển gấp lúc này.

Hạn chế ghi lại: lượt xuất hiện tính theo phản hồi API, không trừ bot hay tải lại trang; lượt xem chỉ đếm khi xem trang chi tiết công khai (như hiện nay).

## Phần 6 — Các bước

### Đợt 1 — lượt theo gói (không đụng thanh toán)

#### Bước 1.1 — AD-30 và schema đợt 1

- Chủ dự án duyệt AD-30 (bản chia 2 đợt). Q6–Q8 đã chốt 2026-11-29.
- Sửa `schema.prisma` theo phần "Đợt 1" của Phần 3. Migration `202612xx_add_job_promotions`: 2 enum, bảng `job_promotions`, cột ở `subscription_plans` / `job_posts` / `job_post_daily_stats`, index; backfill `UPDATE job_posts SET "listedAt" = "publishedAt" WHERE "publishedAt" IS NOT NULL`. **Không** đụng bảng `payments`.
- `prisma generate`, `tsc`. `scripts/seed.ts`: hạn mức tăng hiển thị cho các gói mẫu (Q1: 0/1/3, 2/3/10, 5/5/20). Với DB Neon đang dùng: cập nhật hạn mức các gói hiện có bằng câu `UPDATE subscription_plans` theo tên gói ngay trong migration (Q6).
- Cập nhật `docs/designs/SUBSCRIPTION_BILLING_DESIGN.md` (mục hạn mức gói) và `docs/03-database/DATABASE_DESIGN.md`.

#### Bước 1.2 — `listedAt` và thứ tự tìm kiếm

- Ghi `listedAt = publishedAt` ở 3 chỗ đang ghi `publishedAt` (`job-posts.service.ts:526`, `:585`, `:836`).
- `SEARCH_ORDER` → `[{ listedAt: "desc" }, { id: "desc" }]` (dùng chung cho `findPublishedForSearch` và `findPublishedIdsForSearch`).
- Không đổi: huy hiệu "Mới" (`publishedAt`), `job-recommendation.repository.ts:164`, job alert.
- Ghi chú: làm mới giữa lúc người dùng cuộn có thể làm tin lặp ở trang sau; frontend bỏ trùng theo id (frontend F2).

#### Bước 1.3 — Module `job-promotions`: số dư và dùng lượt

- Repository: đếm theo Phần 3 (chỉ nguồn `PLAN`), khoá dòng gói (`$queryRaw … FOR UPDATE` trong `tx`), insert lượt, cập nhật 3 cột của tin.
- `JobPromotionsService.getBalance(companyId)`, `apply(userId, jobPostId, type)`.
- Điều kiện `FEATURED`: `qualityBand !== "SUGGEST_REJECT"` và không cờ chặn; `qualityScore` null → `JobQualityService.scoreAndStore` trước rồi xét (ngoài transaction).
- Audit log `JOB_PROMOTION_APPLIED` (entityType `JobPost`), summary tiếng Việt. Thêm hằng vào `audit-log.actions.ts`; không thuộc nhóm "thao tác nguy hiểm".
- Routes + DTO (zod) + guard Employer (mọi thành viên công ty được dùng lượt — Q3).
- `SubscriptionPlan` DTO / schema validate thêm 5 cột; `featuredDays`, `urgentDays` 1–60; hạn mức 0–100.

#### Bước 1.4 — Hiển thị công khai

- `JobPostRepository.findFeatured(filter, limit)`: `status = PUBLISHED`, chưa quá `expiresAt`, `featuredUntil > now`, `cityId` / `industryId` nếu có; lấy tối đa 50 tin mới làm nổi bật trước, xáo, cắt `limit`.
- Ghi `featuredImpressions` cho các tin trả về: một câu `INSERT … ON CONFLICT` nhiều dòng; lỗi chỉ log, không làm hỏng phản hồi.
- `incrementViewCount(id, { featuredClick })`: thêm `featuredClicks + 1` cùng câu upsert khi `src=featured`.
- Bộ lọc `urgent=1` trong `publicSearchWhere` (`urgentUntil > now`) — áp cho cả hai đường tìm kiếm.
- Mapper: `featuredUntil` / `urgentUntil` chỉ trả khi `> now`.
- Rate limit `GET /job-posts/featured` theo middleware sẵn có của route công khai (nếu có) — không thêm cơ chế mới.

#### Bước 1.5 — Thống kê theo tin

- `GET /employer/job-posts/:id/promotions`: lịch sử + số liệu Phần 5 phần Employer (đọc `job_post_daily_stats` và đếm `applications` theo ngày giờ VN).

#### Bước 1.6 — shared-types đợt 1

`JobPromotionType`, `JobPromotionSource`, `JobPromotionBalanceDto` (đủ trường mua lẻ, đợt 1 bằng 0), `JobPromotionDto`, `ApplyJobPromotionRequest`, `JobPromotionStatsDto` (theo tin); `JobPostDto` + `featuredUntil`, `urgentUntil`, `listedAt`; `JobPostSearchQuery` + `urgent`; `SubscriptionPlanDto` + 5 cột.

#### Bước 1.7 — Test đợt 1

Unit (`node:test` + `tsx`, file trong `apps/server/tests/unit/`, repository giả như các test hiện có):

- Số dư: lượt gói; hết lượt → 409; số ngày theo gói; cắt về `endDate`; dùng thử / không gói → 0.
- Điều kiện: tin không `PUBLISHED`; `FEATURED` vùng từ chối / có cờ chặn; đang còn hiệu lực; `REFRESH` < 24 giờ (mép đúng 24 giờ).
- Tìm kiếm: `listedAt` đổi thứ tự; `urgent=1`; `sort=match` không bị ảnh hưởng ngoài thứ tự hoà.
- Khối nổi bật: chỉ tin còn hạn, theo bộ lọc, không quá `limit`.
- Thống kê: trung bình trước / trong; thiếu dữ liệu "trước".
- Chạy lại toàn bộ test cũ (đặc biệt `job-posts`, `subscriptions`, `payments`) — phải xanh nguyên.
- Hai lần dùng song song với 1 lượt còn lại → đúng một lần thành công: test unit không kiểm được khoá dòng, nên kiểm tay trên Neon ở bước 1.8.

#### Bước 1.8 — Kiểm thật đợt 1 và tài liệu

- Qua gateway 8080 trên Neon, tài khoản demo Mây Xanh: dùng lượt gói cả 3 loại, hết lượt, làm mới đổi thứ tự `/jobs`, khối nổi bật theo bộ lọc, lượt xuất hiện / bấm tăng, thẻ thống kê theo tin; thử mua gói một lần (`DEV_SKIP_PAYMENT_GATEWAY=true`) để chắc luồng thanh toán không đổi.
- Cập nhật AD-30 (trạng thái "đợt 1 đã triển khai"), PLAN này, backlog, `PROJECT_STATUS.md`.
- **Điểm dừng:** báo chủ dự án, chờ đồng ý mới bắt đầu đợt 2.

### Đợt 2 — mua lẻ và trang Admin (hạn chót 15/12/2026)

Làm trên nhánh riêng; không merge nếu chưa qua hết bước 2.5.

#### Bước 2.1 — Schema đợt 2

- Sửa `schema.prisma` theo phần "Đợt 2" của Phần 3. Migration `202612xx_add_job_promotion_purchases`: enum `JobPromotionPurchaseStatus`; bảng `job_promotion_products`, `job_promotion_purchases`; cột `job_promotions.purchaseId` + FK + index; `ALTER payments` bỏ NOT NULL `companySubscriptionId` + cột `promotionPurchaseId` (unique) + CHECK; seed 3 dòng `job_promotion_products` (Q1: nổi bật 50.000đ / 7 ngày, tuyển gấp 20.000đ / 7 ngày, làm mới 10.000đ).
- Trước khi áp lên Neon: kiểm `SELECT count(*) FROM payments WHERE "companySubscriptionId" IS NULL` = 0 để CHECK không lỗi.
- Cập nhật `SUBSCRIPTION_BILLING_DESIGN.md` (mục 2 và 3) và `DATABASE_DESIGN.md`.

#### Bước 2.2 — Mua lẻ và thanh toán

- `PaymentRepository.create` nhận `companySubscriptionId` **hoặc** `promotionPurchaseId`. `createCheckout` nhận một trong hai; `orderInfo` ASCII (`Thanh toan luot tang hien thi <id>`) — dùng chung cho cả 3 cổng (SePay đưa vào `order_description`). Giữ nguyên `paymentForm` trong kết quả để SePay chạy được.
- `handleIpn` / `completeDevSkippedCheckout`: rẽ nhánh kích hoạt **sau** các bước chung đã có (idempotency, kiểm số tiền của SePay, bỏ qua thông báo `ignored`). Không sửa adapter nào. `activateSubscriptionForPayment` phải bỏ qua khi `companySubscriptionId` null.
- `promotionPurchaseActivator`: chuyển `PENDING → ACTIVE` có điều kiện (`updateMany where status = PENDING`, idempotent), ghi `activatedAt`. Nếu gói của lần mua không còn `ACTIVE` lúc IPN về (vừa đổi gói): vẫn `ACTIVE` nhưng lượt không dùng được; ghi log cảnh báo (Q4).
- `reportClientCancellation` (VNPay / Momo báo huỷ, SePay `result=cancel`): nhánh lẻ chuyển lần mua `PENDING → CANCELLED` và **không** gọi `cancelPending` của gói (hiện hàm này huỷ gói `PENDING` theo công ty).
- `findStatusByOrderCode` trả `{ status, kind, companySubscriptionId?, promotionPurchaseId? }`; `SubscriptionsService.getPaymentStatusByOrderCode` / `reportPaymentCancellation` kiểm quyền theo nhánh.
- `recordCompletedPayment`: summary / payload theo nhánh (`… mua 3 lượt nổi bật (150.000đ)`). Thông báo `PAYMENT_COMPLETED` giữ type, thêm trường mô tả vào payload; cập nhật template nếu đang ghép tên gói.
- `JobPromotionsService.checkoutPurchase` (chỉ `isCompanyAdmin` — Q3), `listPurchases`.
- Số dư: thêm nhánh nguồn `PURCHASE` vào bước "lấy nguồn kế tiếp" (lần mua `ACTIVE` cũ nhất còn lượt).

#### Bước 2.3 — Admin

- `GET /job-promotion-products`, `PATCH /admin/job-promotion-products/:type`.
- `GET /admin/job-promotions/stats` (Phần 5 phần Admin).

#### Bước 2.4 — shared-types đợt 2

`JobPromotionProductDto`, `JobPromotionPurchaseDto`, `PromotionCheckoutRequest`, `AdminJobPromotionStatsDto`; `PaymentStatusResponse` + `kind`, `promotionPurchaseStatus?`.

#### Bước 2.5 — Test và kiểm thật đợt 2

- Unit: số dư gói trước rồi lẻ cũ nhất; số ngày theo nguồn; IPN thành công nhánh lẻ → `ACTIVE`; gọi lại IPN → không đổi; huỷ → `CANCELLED` và gói `PENDING` của công ty (nếu có) không bị đụng; SePay nhánh lẻ: số tiền lệch → `FAILED`, lần mua vẫn `PENDING`; nhánh gói không đổi hành vi (chạy lại test cũ của `payments` / `subscriptions`, gồm test SePay).
- Qua 8080 với `DEV_SKIP_PAYMENT_GATEWAY=true`: mua lẻ, dùng lượt lẻ sau khi hết lượt gói, Admin sửa giá / hạn mức, số liệu tổng.
- Mua lẻ một lần qua **SePay sandbox thật** (`DEV_SKIP_PAYMENT_GATEWAY=false`, như lần thử AD-32 ngày 2026-11-28): form POST sang SePay, IPN về, lần mua `ACTIVE`, trang return `/employer/subscription/return/sepay` báo đã cộng lượt. **Mua gói một lần** qua sandbox để chắc luồng cũ không hỏng.
- Cập nhật AD-30, PLAN này, backlog, `PROJECT_STATUS.md`.
- Đến 15/12 chưa qua bước này: không merge, ghi phần còn lại vào "Hướng phát triển".

**Tiến độ 2.5 (2026-11-29):**

- Migration `20261130120000_add_job_promotion_purchases` đã áp lên Neon (`migrate deploy`, có xác nhận của chủ dự án).
- Unit: 910/910 test qua, gồm test cũ của `payments` / `subscriptions` / SePay.
- Đã kiểm API qua 8080 với `DEV_SKIP_PAYMENT_GATEWAY=true`, tài khoản Mây Xanh và Admin. Kết quả đúng ở tất cả các mục:
  - `quantity` 0 / 21 ⇒ 400.
  - Admin đổi giá làm mới 10.000 → 12.000đ, mua 1 lượt làm mới (SePay) ⇒ 201, lần mua `ACTIVE` ngay. Trả giá về 10.000đ thì lần mua vẫn giữ 12.000đ.
  - Tra đơn ⇒ `COMPLETED` / `PROMOTION_PURCHASE` / `ACTIVE`. Báo huỷ sau khi đã thanh toán ⇒ không đổi.
  - Admin hạ `refreshQuota` gói Doanh nghiệp về 0 (đã trả lại 20 ngay sau đó) ⇒ số dư còn 1 lượt lẻ. Làm mới tin "[Kiểm 0.5 #1]" ⇒ `source PURCHASE`, nhật ký ghi "(lượt mua lẻ)". Làm mới tin "[Kiểm 0.5 #2]" lúc đó ⇒ 409 "Đã dùng hết lượt trong gói và lượt mua thêm."
  - Số liệu tổng 7 ngày: làm mới 1 lượt lẻ, doanh thu 12.000đ.
  - Nhật ký ghi "… mua 1 lượt làm mới (12.000đ)". Admin nhận thông báo "… đã mua 1 lượt làm mới (12.000đ)."
- Còn lại:
  - ~~Trang return báo "Gói dịch vụ của bạn đã được kích hoạt" cho đơn mua lẻ~~: đã sửa trong frontend đợt 2 (đọc `kind`).
  - ~~Mua thật qua SePay sandbox~~: chủ dự án đã kiểm 2026-11-29, xem mục "Kiểm F7 đợt 2" trong plan frontend.
  - Admin sửa giá / sửa gói chưa ghi nhật ký. Plan không yêu cầu, và trước đây sửa gói cũng không ghi.

## Câu hỏi đã chốt (2026-11-22)

Q1–Q4 chốt theo đề xuất. Q5 chốt **làm đầy đủ** (nay thuộc đợt 2).

- **Q1 — Con số mặc định.** **Theo đề xuất:** giá lẻ nổi bật 50.000đ / lượt 7 ngày, tuyển gấp 20.000đ / lượt 7 ngày, làm mới 10.000đ / lượt. Gói mẫu: gói thấp nhất 0 / 1 / 3 (nổi bật / tuyển gấp / làm mới), gói giữa 2 / 3 / 10, gói cao nhất 5 / 5 / 20. Số khối nổi bật: trang chủ 6, `/jobs` 3.
- **Q2 — Khối nổi bật ở `/jobs` theo những bộ lọc nào?** Đề xuất chỉ `cityId`, `industryId` (đủ để không lệch ngành / nơi). Theo cả từ khoá / kỹ năng thì khối thường trống. **Chốt: chỉ `cityId`, `industryId`.**
- **Q3 — Ai được dùng lượt?** **Chốt:** mọi thành viên công ty được dùng; chỉ `isCompanyAdmin` được mua (giống mua gói).
- **Q4 — Lần mua lẻ được xác nhận sau khi công ty vừa đổi gói** (hiếm): **chốt** vẫn ghi `ACTIVE`, lượt mất cùng gói cũ, log cảnh báo; không tự hoàn tiền (chưa có luồng hoàn tiền, `SUBSCRIPTION_BILLING_DESIGN.md` §2.7).
- **Q5 — Trang Admin cho gói:** hiện chưa có. **Chốt làm đầy đủ:** trang `/admin/subscription-plans` gồm danh sách gói (sửa hạn mức tăng hiển thị, giá, số tin, thời hạn, bật / tắt), giá lẻ và số liệu tổng. (Phương án gọn hơn — chỉ sửa hạn mức tăng hiển thị và giá lẻ — không chọn.) **Thuộc đợt 2.**

## Câu hỏi đã chốt (2026-11-29)

- **Q6 — Hạn mức cho các gói đang có trên Neon ở đợt 1.** **Chốt theo đề xuất:** ghi `UPDATE subscription_plans` theo tên gói ngay trong migration đợt 1 (theo số Q1), để công ty demo có lượt dùng ngay mà không cần trang Admin. Phương án khác: gọi tay `PATCH /subscription-plans/:id`.
- **Q7 — Hạn chót đợt 2.** **Chốt theo đề xuất:** 15/12/2026, cách ngày bảo vệ 23/12 hơn một tuần để ổn định và tập bảo vệ.
- **Q8 — Đợt 1 hết lượt thì nhà tuyển dụng thấy gì?** **Chốt theo đề xuất:** thông điệp "Đã dùng hết lượt trong gói" + nút "Xem các gói" dẫn tới `/employer/subscription` (nâng gói). Sang đợt 2 nút đổi thành "Mua thêm lượt".

## Hướng phát triển (không làm trong đợt này)

- Thông báo cho nhà tuyển dụng khi lượt nổi bật sắp hết / đã hết.
- Hoàn lượt khi Admin gỡ tin do lỗi hệ thống.
- Gợi ý "nên làm nổi bật tin này" dựa trên lượt xem thấp so với tin cùng ngành.
- Chống lượt xuất hiện ảo (bỏ trùng theo phiên / IP).
- Phần nào của đợt 2 không xong trước 15/12/2026.

## Phần 7 — Ghi chú của chủ dự án

<!-- Dành cho chủ dự án. -->
