# Database Design

Nguồn sự thật (source of truth) là `apps/server/prisma/schema.prisma` — file này chỉ tóm tắt để đọc nhanh, **không** thay thế schema. Khi có khác biệt, schema thật luôn đúng, tài liệu này cần cập nhật theo.

Database: PostgreSQL (Neon.tech, managed), truy cập qua Prisma Client. Đã áp dụng migration `20260901052345_init` (schema domain đầy đủ, Phase 1), `20260901124902_admin_auth_oauth_prep` (delta: `User.passwordHash` → optional, thêm `User.googleId`, chuẩn bị cho Google OAuth — xem `INITIAL_ARCHITECTURE_PLAN.md` §8b/§12b), `20260908065623_rename_student_to_candidate` (Phase 3), và `20260908150516_add_company_verification_workflow` (Phase 4: `Company.verificationStatus`/`verificationMethod`/`businessLicenseUrl`/`verificationNote`/`rejectedAt` — xem AD-5).

## Nhóm entity

### Users & auth

- **`User`** — bảng gốc cho cả 4 actor (Guest không có record). `role: Role (CANDIDATE | EMPLOYER | ADMIN)`. `passwordHash` và `googleId` đều optional — một user có thể có 1 trong 2 hoặc cả 2 (liên kết theo email trùng), ràng buộc "phải có ít nhất 1" enforce ở service layer, không phải DB constraint. `status: UserStatus (PENDING_VERIFICATION | ACTIVE | SUSPENDED)`. Admin **không** được tạo qua ứng dụng — chỉ qua `apps/server/scripts/create-admin.ts`.
- Không có bảng OTP/refresh-token trong Postgres — cả hai là dữ liệu ephemeral, TTL-bound, sống trong Redis (Phase 2).

### Catalog (danh mục dùng chung, admin-managed)

`Major`, `University`, `Industry`, `City`, `CompanyType`, `Skill` — đều là bảng nhỏ dạng `{id, name (unique)}`, được các entity domain khác tham chiếu (`Education`, `Company`, `JobPost`, `StudentSkill`, `JobPostSkill`). `University` có thêm `code` (mã trường, optional/unique); `City` có thêm `zipcode` (optional). Seed qua `apps/server/scripts/seed.ts`.

### Candidate domain

- **`Student`** (1:1 với `User` qua `userId`) — hồ sơ ứng viên: headline, bio, phone, dateOfBirth, gender, avatarUrl, liên kết `City` (optional). Không lưu trực tiếp trường/ngành/năm tốt nghiệp — xem `Education` bên dưới.
- Con của `Student`: `Education` (liên kết `University`/`Major` qua FK, có `isCurrent` để đánh dấu chương trình đang theo học — mỗi lần chuyển trường là 1 dòng mới, giữ lịch sử thay vì ghi đè), `WorkExperience` (`company` là `String` tự do, không liên kết entity `Company`), `Project` (có `isWorkingOn`), `Certificate` (có `description`), `Award` — mỗi loại 1 bảng riêng, quan hệ 1-N, cascade delete theo `Student`.
- **`StudentSkill`** — bảng nối N-N giữa `Student` và `Skill`, có thêm `yearsOfExperience`.
- **`Cv`** — file CV (qua Cloudinary), `isDefault` để đánh dấu CV mặc định.
- **`SavedJob`** — bảng nối N-N giữa `Student` và `JobPost` (tin đã lưu), unique theo cặp.

### Employer domain

- **`Company`** — hồ sơ doanh nghiệp: `isVerified`, `requiresApproval` (mặc định `true`, Admin bật/tắt riêng từng công ty), `taxCode` (unique, optional), `foundedYear`, liên kết `Industry`/`CompanyType`/`City`. `retractionCount` **không phải cột** — derive tại query time từ `JobPostModerationAction` (đếm action `RETRACTED`), tránh lệch dữ liệu so với audit log. **Phase 4 bổ sung** vòng đời xác thực khi Employer hoàn tất thủ tục (xem `ARCHITECTURE_DECISIONS.md` AD-5): `verificationStatus: CompanyVerificationStatus (PENDING|VERIFIED|REJECTED)` (mặc định `PENDING`), `verificationMethod: CompanyVerificationMethod? (AUTO_TAX_MATCH|MANUAL_REVIEW)`, `businessLicenseUrl` (ảnh/PDF giấy phép kinh doanh khi cần Admin duyệt tay), `verificationNote` (lý do không khớp domain hoặc lý do Admin từ chối), `rejectedAt`. Độc lập với `isVerified`/`verifiedAt` (giữ nguyên, đồng bộ bởi service layer khi `verificationStatus` đổi) để không phá các phần đã đọc thẳng `isVerified`.
- **`Employer`** (1:1 với `User` qua `userId`, N:1 với `Company`) — `isCompanyAdmin` đánh dấu employer nào là admin của công ty đó.

### Subscription & Billing

- **`SubscriptionPlan`** (catalog do Admin quản lý) — `jobPostQuota`, `durationDays`, `price` (VND, `Int`), `isActive`. Giữ `createdAt`/`updatedAt` (khác các catalog thuần `{id, name}` ở trên) vì giá/quota có thể được Admin chỉnh sửa theo thời gian.
- **`CompanySubscription`** — gói mà 1 `Company` đang/đã dùng (`status: SubscriptionStatus` — `PENDING | ACTIVE | EXPIRED | CANCELLED`). Quota còn lại **không phải cột** — đếm số `JobPost` được tạo trong khoảng `[startDate, endDate)` tại query-time (quyết định đã chốt, tránh lệch dữ liệu). Nâng cấp gói giữa kỳ = huỷ (`CANCELLED`) gói cũ + tạo bản ghi mới, không cộng dồn thời hạn/quota còn lại.
- **`Payment`** — ý định thanh toán cho 1 `CompanySubscription` (`status: PaymentStatus` — `PENDING | COMPLETED | FAILED`), ổn định, không đổi nhiều lần trong vòng đời — khác với `Transaction`. *(AD-30 đợt 2, migration `20261130120000_add_job_promotion_purchases`)* hoặc cho 1 `JobPromotionPurchase`: `companySubscriptionId` cho phép null, thêm `promotionPurchaseId` (unique), CHECK đúng một trong hai cột có giá trị.
- **`JobPromotionProduct`** (`job_promotion_products`, AD-30 đợt 2) — catalog giá lẻ, khoá chính `type: JobPromotionType`, `unitPrice`, `durationDays` (null với làm mới), `isActive`; seed 3 dòng trong migration.
- **`JobPromotionPurchase`** (`job_promotion_purchases`, AD-30 đợt 2) — một lần mua lẻ: `companyId`, `companySubscriptionId` (gói ACTIVE lúc mua), `employerId` (người mua), `type`, `quantity`, `unitPrice` / `durationDays` chụp lúc mua, `amount` (CHECK `= quantity × unitPrice`), `status: JobPromotionPurchaseStatus (PENDING | ACTIVE | FAILED | CANCELLED)`, `activatedAt`; index `(companySubscriptionId, type, status)`, `(companyId, createdAt)`.
- **`Transaction`** — mỗi lần gọi cổng thanh toán (VNPay/Momo) là 1 bản ghi (N-1 với `Payment`), append-only (`status: TransactionStatus` — `INIT | SUCCESS | FAILED`), `orderCode` unique tự sinh để khớp lại khi IPN callback trả về, `providerTransactionId` unique dùng chống xử lý callback trùng lặp.
- **`PaymentCallbackLog`** — log thô **mọi** callback IPN/webhook nhận được (`provider: PaymentProvider` — `VNPAY | MOMO`), kể cả khi không khớp được `Transaction` nào — cố tình không có FK, tách biệt khỏi luồng xử lý nghiệp vụ để tra soát sau này.
- **`PaymentMethod`** (catalog) — generic hoá cổng thanh toán (`processorType: PaymentProvider`, `configParams` JSON), `Transaction.paymentMethodId` tham chiếu tới đây thay vì hardcode enum trực tiếp trên `Transaction`.
- Company không có `CompanySubscription` đang `ACTIVE` còn quota bị chặn hoàn toàn tạo `JobPost` mới (kể cả `DRAFT`) — chi tiết: `docs/designs/SUBSCRIPTION_BILLING_DESIGN.md`.
- **Free trial (chốt AD-6, không thêm cột):** company chưa từng có `CompanySubscription` nào được phép, trong 30 ngày kể từ `Company.verifiedAt`, tạo tối đa 2 `JobPost PUBLISHED` + 10 `JobPost DRAFT` mà không cần mua gói — tính tại query-time từ `verifiedAt` + đếm `JobPost`, không lưu counter riêng. Chi tiết: `docs/designs/SUBSCRIPTION_BILLING_DESIGN.md` mục 5.
- **Sweep hết hạn:** job `node-cron` (module `subscriptions`) chạy mỗi giờ chuyển `CompanySubscription ACTIVE` hết `endDate` sang `EXPIRED` — chỉ đổi status subscription, việc đóng `JobPost PUBLISHED` tương ứng là deliverable Phase 6 (xem `ARCHITECTURE_DECISIONS.md` AD-6).

### Job posts & moderation

- **`JobPost`** — `jobType: JobPostType (INTERNSHIP | PART_TIME | FULL_TIME | CONTRACT)`, `status: JobPostStatus (DRAFT | PENDING | PUBLISHED | EXPIRED | CLOSED | TAKEN_DOWN)`. Có `address` (địa chỉ cụ thể của tin, độc lập với `cityId` — cần thiết khi 1 công ty có nhiều chi nhánh trong cùng thành phố), `isNegotiable`, `requirements`, `benefits`. Vòng đời đầy đủ + cơ chế duyệt/thu hồi mô tả chi tiết ở `INITIAL_ARCHITECTURE_PLAN.md` §12. *(AD-30, migration `20261129120000_add_job_promotions`)* `listedAt` (= `publishedAt` khi đăng, = lúc làm mới khi dùng lượt làm mới; `/jobs` sắp theo cột này), `featuredUntil`, `urgentUntil` (còn hiệu lực khi `> now()`); index `(status, listedAt)`, `(status, featuredUntil)`.
- **`JobPromotion`** (`job_promotions`, AD-30) — mỗi dòng một lần dùng lượt tăng hiển thị: `type: JobPromotionType (FEATURED | URGENT | REFRESH)`, `source: JobPromotionSource (PLAN | PURCHASE)` (đợt 1 chỉ `PLAN`), `jobPostId` (cascade), `companyId`, `companySubscriptionId` (kỳ gói cấp lượt), `employerId` (người bấm), `startAt`, `endAt` (null với làm mới). Số lượt đã dùng = đếm dòng theo `(companySubscriptionId, type, source)`. Đợt 2 thêm `purchaseId` (FK `job_promotion_purchases`, `RESTRICT`, index) khi `source = PURCHASE`.
- **`JobPostSkill`** — bảng nối N-N giữa `JobPost` và `Skill` (dùng chung catalog với `StudentSkill`), lưu kỹ năng yêu cầu của tin — chuẩn bị cho AI matching CV↔JobPost (Phase 11).
- **`JobPostModerationAction`** — audit log mọi hành động duyệt/từ chối/thu hồi (`action: ModerationActionType`, `actor: User?` — null nếu tự động publish do `requiresApproval=false`, `reason` optional).

### Application

- **`Application`** — nối `JobPost` + `Student` + `Cv`, unique theo cặp `(jobPostId, studentId)`. `status: ApplicationStatus` (PENDING → REVIEWING → SHORTLISTED → INTERVIEWING → ACCEPTED/REJECTED). Có `coverLetter` (thư xin việc, optional). `employerNotes`/`rating` chỉ hiển thị nội bộ nhà tuyển dụng (xem `PROJECT_OVERVIEW.md` §13 Assumptions).

### Messaging

- **`Conversation`** — gắn cố định đúng 1 `Student` + 1 `Employer` qua FK trực tiếp (`studentId`, `employerId`, cả hai cascade delete theo chủ sở hữu) — không dùng bảng nối participant generic, vì nghiệp vụ đã xác nhận mỗi cuộc trò chuyện luôn đúng 2 phía (không phải hộp thư chung nhiều nhân viên công ty). `studentLastReadAt`/`employerLastReadAt` cho trạng thái đã đọc (thay cho `ConversationParticipant.lastReadAt` trước đây). `jobPostId` optional (cho phép liên hệ chung không gắn tin cụ thể). Unique theo `(studentId, employerId, jobPostId)` để tránh tạo trùng cuộc trò chuyện.
- **`Message`** — thuộc 1 `Conversation`, có `sender: User` (bên gửi là user của `studentId` hoặc `employerId` gắn với conversation đó).

### Notification

- **`Notification`** — thuộc 1 `User`, `type: NotificationType`, có `link`/`isRead`/`readAt`. `title`/`body`/`link` là **bản snapshot đã render** tại thời điểm tạo (không lưu payload thô) nên nội dung thông báo cũ không đổi khi dữ liệu nguồn thay đổi về sau. Index `(userId, isRead)` phục vụ `GET /notifications` và `/notifications/unread-count`.
- **`OutboxEvent`** (Phase 10, xem AD-8) — hàng đợi email nằm trong chính DB, ghi cùng transaction với `Notification` và thay đổi nghiệp vụ. Cột: `eventType` (String, hiện chỉ `"NOTIFICATION_EMAIL"` — để String thay vì enum để tái dùng cho loại event khác mà không cần migration), `aggregateType`/`aggregateId` (truy vết ngược về bản ghi gốc), `payload: Json` (`{to, subject, html, notificationType}` đã render sẵn), `status: OutboxStatus` (`PENDING`/`PROCESSING`/`COMPLETED`/`FAILED`), `attempts`, `availableAt` (mốc được phép thử lại — backoff), `processedAt`, `lastError`. Index `(status, availableAt)` cho worker `node-cron` quét mỗi phút.

### Dashboard Employer & Admin (AD-16, migration `20260929000000_add_dashboard_analytics_tables`)

- **`ApplicationStatusHistory`** (`application_status_history`) — mỗi lần `Application` đổi trạng thái: `fromStatus` (null = dòng khởi tạo/backfill), `toStatus`, `actorId` (null = hệ thống), `createdAt`. Cascade theo `Application`. Index `(applicationId, createdAt)`, `(toStatus, createdAt)`. Hồ sơ có trước migration được backfill đúng một dòng `fromStatus = NULL`.
- **`JobPostDailyStat`** (`job_post_daily_stats`) — lượt xem theo ngày (`date` kiểu `DATE`, giờ Việt Nam) của từng tin; unique `(jobPostId, date)`. `JobPost.viewCount` vẫn là tổng. AD-30 thêm `featuredImpressions`, `featuredClicks` (lượt xuất hiện / bấm từ khối nổi bật).
- **`AuditLog`** (`audit_logs`) — nhật ký hoạt động xuyên mọi đối tượng cho Admin: `actorId`/`actorRole` (null = hệ thống), `action`, `entityType`/`entityId`, `summary` (câu tiếng Việt đã render lúc ghi), `metadata: Json?`. Không thay `JobPostModerationAction`.
- **`Notification.dedupeKey`** — unique, nullable; chống lặp thông báo do cron quét định kỳ. Thêm index `(userId, createdAt)`, `(userId, type, isRead)`.
- Index thống kê mới: `applications(jobPostId, status)`, `applications(status, createdAt)`, `job_posts(companyId, status)`, `job_posts(status, createdAt)`.

### Lịch phỏng vấn (AD-16 M2, migration `20260929120000_add_interviews`)

- **`Interview`** (`interviews`) — một buổi phỏng vấn của một `Application` (cascade): `scheduledAt`, `durationMinutes` (mặc định 45), `mode: InterviewMode (ONLINE | ONSITE)`, `location` (liên kết họp hoặc địa chỉ), `note` (ghi chú gửi ứng viên), `status: InterviewStatus (SCHEDULED | CANCELLED)`, `cancelReason`, `createdById` (userId employer đặt lịch). "Đã diễn ra" suy ra từ `scheduledAt`, không lưu. Lên lịch hàng loạt vẫn tạo mỗi ứng viên một dòng. Index `(applicationId)`, `(status, scheduledAt)`.
- `NotificationType` thêm `INTERVIEW_SCHEDULED`, `INTERVIEW_RESCHEDULED`, `INTERVIEW_CANCELLED`, `INTERVIEW_REMINDER`.
- **`Company.verificationSubmittedAt`** (D13) — lần nộp/nộp lại hồ sơ xác minh gần nhất, mốc chờ của hàng đợi xác minh; migration backfill cho công ty `PENDING`.

### Nhật ký hoạt động: thống kê và lưu trữ (AD-20, migration `20261018120000_add_audit_log_stats_and_archive`)

- **`audit_logs`** thêm index `(actorId, createdAt)` (lọc theo người làm, top người làm) và `(action, createdAt)` (lọc theo nhóm = `action IN (...)`, dòng bảo mật). Giữ index `createdAt` cho "50 dòng mới nhất".
- **`AuditLogHourlyStat`** (`audit_log_hourly_stats`) — số dòng nhật ký gộp theo giờ cho biểu đồ: `bucketStart` (đầu giờ, UTC), `actionGroup` (nhóm trong `AUDIT_ACTION_GROUPS` hoặc `OTHER`), `actorKind` (`ADMIN` | `EMPLOYER` | `CANDIDATE` | `SYSTEM`), `actorId?`, `count`. Không có unique key: cron tính lại từng giờ bằng "xoá rồi ghi lại" trong một transaction. Index `(bucketStart)`. Không bị dọn theo retention.
- **`AuditLogArchive`** (`audit_logs_archive`) — cùng cột với `audit_logs` (giữ nguyên `id`, `createdAt` không có default), thêm `archivedAt`. Dòng cũ hơn `AUDIT_RETENTION_DAYS` được chuyển sang bằng một câu `WITH moved AS (DELETE … RETURNING *) INSERT …`; không bao giờ bị xoá. Index `(createdAt)`, `(entityType, entityId)`.

## Quy ước chung

- Khoá chính: `String @id @default(cuid())` cho mọi entity.
- Đặt tên bảng ở DB (`@@map`) dùng snake_case số nhiều; tên model TypeScript dùng PascalCase số ít.
- Quan hệ 1:1 dùng field N `@unique` (vd. `Student.userId`, `Employer.userId`).
- Xoá cascade (`onDelete: Cascade`) áp dụng cho quan hệ "con thuộc về cha hoàn toàn" (vd. `Education` thuộc `Student`, `Message` thuộc `Conversation`) — không áp dụng cho quan hệ tham chiếu tới catalog hay `User` gốc.
- Enum được định nghĩa tập trung ở đầu file `schema.prisma`, dùng chung giữa Prisma Client và (khi cần) `packages/shared-types`.

## Các quyết định schema đã chốt (tham chiếu nhanh)

Chi tiết đầy đủ và rationale nằm ở `INITIAL_ARCHITECTURE_PLAN.md` §13 và `PROJECT_OVERVIEW.md` §13/§14. Tóm tắt:

| Quyết định | Giá trị chốt |
|---|---|
| `JobPost.jobType` | Enum `JobPostType` (không phải `String` tự do) |
| `WorkExperience.company` | `String` tự do, không liên kết entity `Company` |
| `Conversation.jobPost` | Optional (nullable FK) |
| `Company.retractionCount` | Derived từ `JobPostModerationAction`, không phải cột riêng |
| `User.passwordHash` / `User.googleId` | Cả hai optional — hỗ trợ đăng nhập email/password và/hoặc Google, liên kết theo email trùng |
| Tạo tài khoản Admin | Không qua API — chỉ qua `apps/server/scripts/create-admin.ts` |
| Học vấn (`University`/`Major`) | Gắn qua `Education` (kèm `isCurrent`), không gắn trực tiếp trên `Student` — hỗ trợ lịch sử chuyển trường |
| `Conversation` participants | FK trực tiếp `studentId`/`employerId`, không dùng bảng nối `ConversationParticipant` |
| Kỹ năng yêu cầu của `JobPost` | Bảng nối `JobPostSkill`, dùng chung catalog `Skill` với `StudentSkill` |
| Quota `CompanySubscription` còn lại | Đếm `JobPost` tạo trong kỳ hiện tại (query-time), không lưu counter |
| Nâng cấp gói giữa kỳ | Huỷ gói cũ (`CANCELLED`) + tạo gói mới, không cộng dồn |
| Company không có gói active | Chặn hoàn toàn tạo `JobPost` mới (kể cả `DRAFT`) |
| Cổng thanh toán (VNPay/Momo) | Generic hoá qua catalog `PaymentMethod`, không hardcode enum trên `Transaction` |
| Xác thực doanh nghiệp (Phase 4) | `Company.verificationStatus`/`verificationMethod`/`businessLicenseUrl`/`verificationNote`/`rejectedAt` mới, độc lập với `isVerified`/`verifiedAt` cũ (đồng bộ ở service layer) — chi tiết `ARCHITECTURE_DECISIONS.md` AD-5 |
| Liên kết Employer ↔ Company (Phase 4) | Không migrate `Employer.companyId` sang nullable — `Employer` record chỉ tạo khi công ty được xác định (mới hoặc join qua mã mời), "chưa có Employer" = "chưa hoàn tất thủ tục" |
| Free trial trước khi mua gói (Phase 5) | Không thêm cột — tính từ `Company.verifiedAt` + đếm `JobPost`; hết trial khi hết 30 ngày, chạm hạn mức (2 publish/10 draft), hoặc mua gói đầu tiên — chi tiết `ARCHITECTURE_DECISIONS.md` AD-6 |
| Auto-đóng JobPost khi hết gói (Phase 5/6) | Phase 5 chỉ sweep `CompanySubscription → EXPIRED` (`node-cron`); đóng `JobPost PUBLISHED` tương ứng dời sang Phase 6 để giữ đúng ranh giới module — `ARCHITECTURE_DECISIONS.md` AD-6 |
| Bí mật cổng thanh toán (VNPay/Momo) | Sống trong biến môi trường (`.env`), không lưu trong `PaymentMethod.configParams` — nhất quán với cách các external service khác (Cloudinary, Resend, Google) đã lưu secret trong dự án |
