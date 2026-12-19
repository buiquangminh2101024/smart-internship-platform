# Architecture Decisions

Log các quyết định kiến trúc phát sinh trong quá trình triển khai (không phải quyết định ban đầu đã có sẵn trong `INITIAL_ARCHITECTURE_PLAN.md`). Mỗi mục ghi: quyết định, lý do, phase liên quan. Không sửa/xoá mục cũ khi quyết định thay đổi — thêm mục mới ghi rõ "thay thế mục X" để giữ lịch sử.

---

## AD-1 — Cấu trúc URL theo actor (`apps/web`)

**Ngày:** 2026-09-02 · **Phase liên quan:** 05-frontend Phase 2 (Identity & Access)

**Quyết định:** `docs/02-architecture/PROJECT_STRUCTURE.md` §3 (bản gốc) mô tả `(public)/(candidate)/(employer)/(admin)` như route *group* thuần của Next.js App Router — nhóm này không tạo prefix URL riêng. Quyết định này thay bằng cấu trúc URL thật theo actor:

- `/` — Candidate homepage. Dùng chung cho guest (marketing, chưa đăng nhập) và Candidate đã đăng nhập; nội dung đổi theo trạng thái đăng nhập trên **cùng một route**, không tách route riêng cho "trang chủ đã đăng nhập".
- `/employer/*` — toàn bộ khu vực Employer, dùng segment thư mục thật `employer/` (không phải route group). `/employer` là homepage công khai riêng, ưu tiên hành vi Recruiter — **không phải** bản đổi màu/đổi nội dung của Candidate homepage. `/employer/...` (route group con `(portal)`) là khu vực đã đăng nhập (dashboard, quản lý tin, ứng viên, công ty, nhắn tin).
- `/admin/*` — segment thư mục thật `admin/`. `/admin` chỉ có form đăng nhập, không có bất kỳ link/nút kích hoạt nào trỏ tới từ `/` hay `/employer`. `/admin/...` (route group con `(console)`) là khu vực quản trị đã đăng nhập.
- `(candidate)` (route group, không thêm prefix) chứa các trang đã đăng nhập của Candidate không thuộc `/` — `/profile`, `/cv`, `/applications`, `/saved-jobs`, `/messages`.

**Lý do:** yêu cầu nghiệp vụ (chủ dự án) là 3 homepage tách biệt hoàn toàn theo actor, URL phải phản ánh đúng khu vực đang truy cập (đặc biệt để `/employer` và `/admin` không bị nhầm là biến thể của trang chủ Candidate), và Employer Portal cần nằm chung namespace `/employer/...` để rõ ràng đây là "khu vực Employer" kể cả trước/sau khi đăng nhập.

**Ảnh hưởng:** `docs/02-architecture/PROJECT_STRUCTURE.md` §3 cập nhật theo cấu trúc này (xem file đó). `middleware.ts` (root `apps/web/src/`) guard theo prefix thay vì theo route group đơn thuần: `/employer/(portal)/*` yêu cầu `role=EMPLOYER`, `/admin/(console)/*` yêu cầu `role=ADMIN`, `(candidate)/*` yêu cầu `role=CANDIDATE`.

---

## AD-2 — Lưu JWT phía client (`apps/web`)

**Ngày:** 2026-09-02 · **Phase liên quan:** 05-frontend Phase 2 (Identity & Access)

**Quyết định:** Backend Phase 2 trả `accessToken`/`refreshToken` qua JSON body (`AuthTokensResponse`), không dùng cookie (xem `docs/phases/phase-02-identity-access/PLAN.md`). Frontend lưu cả hai token qua một module `lib/auth-storage.ts` bọc `localStorage`, quản lý state qua `zustand` store (`user`, `accessToken`, `refreshToken`, actions `setSession`/`clear`, dùng middleware `persist` của zustand).

**Lý do:** backend không có hạ tầng set cookie ở phase này, thay đổi sang cookie (đặc biệt httpOnly) sẽ động tới cả `auth.controller.ts` lẫn CORS/Nginx — vượt phạm vi Phase 2 frontend. `localStorage` qua một module bọc riêng (không rải `localStorage.getItem` khắp nơi) là lựa chọn đơn giản nhất cho MVP, đổi được sau mà không sửa nhiều nơi gọi.

**Rủi ro chấp nhận ở mức MVP:** token trong `localStorage` đọc được bởi bất kỳ script nào chạy trên trang (rủi ro XSS) — không dùng cho production thật nếu chưa hardening.

**Kế hoạch rà soát lại:** Phase 11 (Integration & Security Hardening, cả backend lẫn frontend) sẽ đánh giá lại lựa chọn này — cân nhắc chuyển access token sang in-memory (refresh khi load lại trang qua `/auth/refresh`) hoặc đổi backend sang httpOnly cookie cho refresh token. Không mở rộng phạm vi Phase 2 để làm việc này ngay.

---

## AD-3 — Mở rộng phạm vi 2 trang chủ công khai + thêm `lucide-react` (`apps/web`)

**Ngày:** 2026-09-02 · **Phase liên quan:** 05-frontend Phase 2 (Identity & Access)

> **Cập nhật 2026-11-28 (giao diện v3, PR #28):** bảng màu Pine / Indigo / Plum nói ở phần Ảnh hưởng đã được thay bằng Cobalt / Violet / Amber, xem AD-33. Phần còn lại (phạm vi hai landing, `lucide-react`) giữ nguyên.

**Quyết định:** `docs/05-frontend/phases/phase-02-identity-access/PLAN.md` (bản gốc) chủ trương xây `/` và `/employer` tối giản, không tham chiếu `docs/template_ui`. Quyết định này mở rộng phạm vi cho riêng 2 route đó (không đổi phần hạ tầng auth — middleware/api-client/auth-store/form vẫn giữ nguyên plan gốc):

- `/` (Candidate) và `/employer` được xây thành landing đầy đủ (nhiều section: Hero, Roles, Lifecycle, Featured, EmployerCta/Value props, Stats, Footer), tham khảo bố cục/nội dung có sẵn ở `docs/template_ui/ui_kits/marketing_site` và cấu trúc phổ biến của topcv.vn/itviec.com (Candidate) và tuyendung.topcv.vn (Employer). Viết lại bằng Tailwind trong `apps/web` — không import trực tiếp kit (kit phụ thuộc object `window.InternHubDesignSystem...` không tồn tại trong app Next.js).
- Section "Tin mới trong tuần" (Featured jobs) trên `/` dùng **dữ liệu tĩnh mẫu** (`lib/sample-jobs.ts`) vì Job Post API chưa có tới Phase 5 — layout đã sẵn sàng nối API thật, không cần sửa lại khi Phase 5 xong.
- Khi Candidate đã đăng nhập, `/` chỉ đổi phần navbar (ẩn Đăng nhập/Đăng ký, hiện tên user + Đăng xuất), phần nội dung chính giữ nguyên — chưa có API hồ sơ/job cá nhân hoá thật tới Phase 3+.
- Thêm dependency mới `lucide-react` vào `apps/web` — bộ icon mà `docs/template_ui` đã quy định (contract `Icon` component dùng tên icon Lucide). Đây là ngoại lệ so với ghi chú "không thêm dependency" của plan gốc; thư viện này nhẹ và sẽ dùng lại xuyên suốt các phase UI sau (JobCard, StatusPill, nav...).

**Lý do:** yêu cầu chủ dự án — muốn 2 trang chủ công khai đạt độ hoàn thiện gần với landing page thật của các nền tảng tuyển dụng tham khảo, thay vì khung tối giản; chấp nhận thêm `lucide-react` vì bộ icon cần dùng lại nhiều lần ở các phase sau.

**Ảnh hưởng:** không đổi AD-1/AD-2 hay phần hạ tầng auth của `docs/05-frontend/phases/phase-02-identity-access/PLAN.md`. `apps/web/src/app/globals.css` được bổ sung token màu thương hiệu (Pine/Indigo/Plum/Marigold...) lấy từ `docs/template_ui/readme.md` + `styles.css` để dựng landing đúng bảng màu tham chiếu.

---

## AD-4 — Cô lập auth state theo actor area (`apps/web`), thay một phần AD-1/AD-2

**Ngày:** 2026-09-08 · **Phase liên quan:** 05-frontend Phase 2 (Identity & Access)

**Quyết định:** AD-1 dùng 1 cookie `sip_role` (chứa giá trị role) và AD-2 dùng 1 Zustand store/localStorage key `sip-auth` cho cả 3 actor. Trên thực tế điều này khiến state bị dùng chung xuyên khu vực: đăng nhập Candidate xong qua `/employer` (trang public, không bị `proxy.ts` chặn), header Employer vẫn đọc được `user` từ đúng store toàn cục và hiện như đang đăng nhập ở đó.

Quyết định này giữ nguyên mô hình backend "một tài khoản một role" (không thêm `user_roles`/`auth_sessions`, không đổi endpoint `/auth/*`), chỉ tách **state phía client** thành 3 ngữ cảnh độc lập theo `AuthArea = "candidate" | "employer" | "admin"` (`apps/web/src/lib/auth-area.ts`):

- 3 Zustand store/localStorage key riêng thay cho 1 (`sip-auth-candidate`/`sip-auth-employer`/`sip-auth-admin`, factory `createAuthStore(area)` trong `stores/auth-store.ts`).
- 3 cookie đánh dấu phiên theo area thay cho 1 `sip_role` (`sip_session_candidate`/`sip_session_employer`/`sip_session_admin`, chỉ đánh dấu có phiên — area đã ngụ ý role nên không cần chứa giá trị role trong cookie nữa).
- `apiFetch` tách thành `publicFetch` (endpoint anonymous: login/register/verify-otp/resend-otp/google) và `apiFetch(area, path, init)` (endpoint cần token, đọc/ghi đúng store theo `area`).
- `completeAuth` tự suy `area` từ role thật trả về bởi `/users/me` (không phải từ trang đăng nhập đang đứng), nên một tài khoản Candidate lỡ đăng nhập trên `/login?role=EMPLOYER` vẫn được lưu đúng vào store Candidate.

**Lý do:** bug cụ thể nêu trên (session Candidate hiển thị nhầm sang `/employer`) là hệ quả trực tiếp của việc dùng chung 1 store/cookie cho 3 khu vực có UI/quyền truy cập tách biệt theo AD-1. Cân nhắc phương án đầy đủ hơn (bảng `user_roles` + `auth_sessions`, per-role login/logout endpoint ở backend — xem `docs/designs/internhub-role-scoped-authentication.md`) nhưng bị loại vì tiền đề "một identity nhiều role" không khớp schema hiện tại (`User.role` là 1 field enum) và không cần thiết cho vấn đề thực tế đang gặp.

**Ảnh hưởng:** `AD-1`/`AD-2` không bị xoá/sửa (giữ lịch sử theo quy ước đầu file) nhưng chi tiết cookie/localStorage key ở đó coi như lỗi thời — tham chiếu AD-4 này. Danh sách file bị ảnh hưởng: `lib/auth-area.ts` (mới), `lib/auth-storage.ts`, `stores/auth-store.ts`, `lib/api-client.ts`, `lib/auth.ts`, `components/auth/{LoginForm,RegisterForm,OtpForm}.tsx`, `components/marketing/{CandidateHomeHeader,EmployerHomeHeader}.tsx`, `app/admin/page.tsx`, `components/auth/SessionSync.tsx`, `app/provider.tsx`, `proxy.ts`. Backend (`apps/server`) không đổi.

---

## AD-5 — Xác thực doanh nghiệp khi Employer hoàn tất thủ tục (Phase 4)

**Ngày:** 2026-09-08 · **Phase liên quan:** 06-backend/05-frontend Phase 4 (Employer & Company)

**Quyết định:** Sau khi đăng ký/đăng nhập, một tài khoản Employer chưa có `Employer` record (chưa liên kết công ty) bị điều hướng bắt buộc tới `/employer/hoan-tat-thu-tuc` để chọn (a) đăng ký công ty mới hoặc (b) liên kết công ty đã có qua mã mời 6 số (TTL 2 phút, sinh bởi Redis `CompanyInviteCodeStore`, một lần dùng). Không cần migrate `Employer.companyId` sang nullable: một `Employer` record chỉ được tạo tại thời điểm công ty được xác định (tạo mới hoặc join), nên "chưa có Employer" chính là tín hiệu "chưa hoàn tất thủ tục" — khớp với hành vi sẵn có của `AuthService.register` (chỉ tạo `User`, không tạo `Employer`).

**Luồng xác thực khi đăng ký công ty mới** (`EmployersService.createOrResubmitCompany`, `CompanyVerificationService`):
1. Đuôi email đăng ký thuộc `COMMON_EMAIL_DOMAINS` (env, mặc định gmail/yahoo/outlook/hotmail/icloud/live/aol/protonmail) → bỏ qua tra cứu, luôn cần Admin xác thực thủ công (`NEEDS_MANUAL_REVIEW`, `reason: COMMON_EMAIL_DOMAIN`).
2. Ngược lại: kiểm tra domain có MX record (`node:dns`) → không có → `BLOCKED` (`NO_MAIL_SERVER`). Có MX → gọi VietQR (`GET {VIETQR_API_URL}/{taxCode}`) → mã `51`/`52`/lỗi mạng → `BLOCKED` (`TAX_CODE_INVALID`/`TAX_CODE_NOT_FOUND`/`TAX_LOOKUP_FAILED`). Thành công (`code: "00"`) → so khớp domain với `data.shortName` (`domainMatchesShortName`, xem thuật toán bên dưới) → khớp thì `AUTO_VERIFIED`, không khớp thì `NEEDS_MANUAL_REVIEW` (`DOMAIN_MISMATCH`).
3. `BLOCKED` được trả về frontend như lỗi kèm lựa chọn "vẫn gửi yêu cầu xác thực thủ công" (`forceManualReview: true` ở lần submit kế tiếp) — không tự động chuyển sang manual review để tránh nộp nhầm khi email/mã số thuế thực sự sai.
4. Mọi trường hợp không phải `AUTO_VERIFIED` đều **bắt buộc** upload giấy phép kinh doanh (qua `MediaStorage`/Cloudinary) trước khi ghi `Company(verificationStatus: PENDING, verificationMethod: MANUAL_REVIEW)` — quyết định thống nhất một luồng review duy nhất thay vì tách riêng theo từng lý do.
5. `runVerificationCheck` luôn chạy lại phía server ở endpoint tạo công ty thật (`POST /employers/company`), không tin outcome do client tự gửi — `POST /employers/company/verification-check` chỉ là preview để frontend quyết định UI (có cần hiện ô upload hay không) trước khi submit multipart cuối cùng.

**Thuật toán so khớp domain ↔ shortName** (`domainMatchesShortName`): bóc các hậu tố tổ chức phổ biến (`edu.vn, com.vn, org.vn, gov.vn, net.vn, ac.vn, vn, com, org, net, edu, gov`) khỏi domain, sau đó thử **từng nhãn còn lại** (không chỉ cấp 1/2 theo vị trí — vd. cả `student` lẫn `iuh` từ `student.iuh.edu.vn`) làm ứng viên, chuẩn hoá (bỏ dấu, chỉ giữ chữ/số) rồi so khớp chuỗi con hai chiều với shortName đã chuẩn hoá. Đây là heuristic best-effort — false negative rơi về xác thực thủ công (an toàn), ưu tiên tránh false positive.

**Model bổ sung** (`Company`): `verificationStatus: PENDING|VERIFIED|REJECTED` (mới), `verificationMethod: AUTO_TAX_MATCH|MANUAL_REVIEW`, `businessLicenseUrl`, `verificationNote`, `rejectedAt` — giữ nguyên `isVerified`/`verifiedAt` cũ (đồng bộ bởi service layer khi `verificationStatus` đổi) để không phá các nơi đã đọc `isVerified` theo tài liệu Phase 4 gốc. `Admin.reject()` cho phép nộp lại (`REJECTED → PENDING` qua chính endpoint tạo công ty, phát hiện qua `Employer.isCompanyAdmin && company.verificationStatus === "REJECTED"`), không phải trạng thái chung cuộc.

**Truy cập bị hạn chế khi chưa `VERIFIED`:** `apps/web/src/proxy.ts` đọc thêm cookie `sip_employer_stage` (`onboarding|pending|active`, ghi bởi `EmployerStageSync`/`lib/auth.ts` sau mỗi lần gọi `GET /employers/me`) để chặn `/employer/(portal)/*`: `onboarding` → luôn về `hoan-tat-thu-tuc`; `pending` → chỉ cho vào `/employer/profile` (+ homepage công khai `/employer`, không bị proxy chặn); `active` → truy cập bình thường. Đây là gate **UX phía frontend**, không phải security boundary — chưa có endpoint nghiệp vụ nào khác (job posts bắt đầu Phase 6) cần gate tương tự ở backend nên chưa thêm middleware `requireVerifiedCompany` (tránh code chưa dùng tới).

**Quy ước upload multipart mới** (chưa từng có trước Phase 4): route `POST /employers/company` dùng `multer` (memory storage, field `businessLicense`, tối đa 5MB, chỉ nhận jpg/png/pdf) — mount cục bộ trên đúng route đó, không đổi convention `express.json()`-only toàn cục. Business license lưu qua `MediaStorage` (`shared/ports/MediaStorage.ts`) → `CloudinaryMediaStorage`, đúng boundary đã định trong `INITIAL_ARCHITECTURE_PLAN.md` §7. Phase 6 (CV upload) sẽ tái dùng nguyên convention này.

**Cập nhật 2026-09-16 — logo/banner công ty:** `POST /employers/company` chuyển sang `multiFileUpload` (`shared/middleware/upload.ts`, `multer().fields()`, tối đa 1 file/field, danh sách MIME riêng từng field): `businessLicense` (jpg/png/pdf), `logo` và `banner` (jpg/png/webp), vẫn 5MB/file. Logo + banner **bắt buộc** khi tạo công ty; khi nộp lại hồ sơ (`REJECTED`) được giữ ảnh cũ nếu công ty đã có — kiểm tra ở `EmployersService`, không ở tầng route. Thêm `PATCH /employers/company/branding` (multipart `logo`/`banner`, gửi 1 hoặc cả 2) để đổi ảnh sau này, **chỉ `isCompanyAdmin`** (check trong service, giống `POST /employers/invite-code`); frontend chỉ hiện ở `/employer/profile` khi công ty `VERIFIED`. Ảnh lưu vào folder Cloudinary `company-logos`/`company-banners`, ghi thẳng vào cột `Company.logoUrl`/`bannerUrl` đã có sẵn (không migration).

**Cờ dev-bypass:** `DEV_SKIP_COMPANY_MANUAL_VERIFICATION` (env, mặc định `false`) — khi `true`, mọi công ty cần manual review được tự động `VERIFIED` ngay (kèm `logger.warn` mỗi lần áp dụng). `env.ts` chặn cứng server khởi động nếu `NODE_ENV=production` và cờ này `true`. **Lưu ý kỹ thuật:** cờ này parse thủ công (`z.preprocess` so khớp đúng chuỗi `"true"`) thay vì `z.coerce.boolean()` — `z.coerce.boolean()` gọi `Boolean(input)` của JS nên chuỗi `"false"` (non-empty) vẫn coerce ra `true`, nguy hiểm cho đúng loại cờ an toàn này (phát hiện khi test thủ công: xem §12c "Bug tìm thấy khi test" bên dưới).

**Module `catalog` mới** (tối thiểu): `GET /industries`, `/company-types`, `/cities` — public, không auth, cần cho dropdown ở form công ty. Chỉ 3 catalog này (không đụng `University`/`Major`, thuộc phạm vi Phase 3 — module khác đảm nhiệm) để tránh đụng độ với công việc song song.

**Dependency mới:** `apps/server`: `cloudinary`, `multer` (+`@types/multer`) — Cloudinary đã có trong tech stack/env từ trước nhưng chưa dùng; `multer` là middleware multipart chuẩn của Express, chưa có middleware nào tương đương. `apps/web`: `react-hook-form`, `zod`, `@hookform/resolvers` — form hoàn tất thủ tục có 10+ field kèm logic hiển thị có điều kiện (upload giấy phép), vượt ngưỡng "form đơn giản" mà Phase 2 frontend cố tình tránh thêm thư viện; các form auth hiện có (`LoginForm`/`RegisterForm`/`OtpForm`) giữ nguyên pattern `useState` cũ, không đổi theo. **Lưu ý version:** `apps/web` pin `zod@^4` (không phải `^3`) dù `@hookform/resolvers@3.x` — vì gói này bị hoist lên root `node_modules` (chỉ `apps/web` khai báo), khiến type resolution phía trong nó phân giải theo `zod` ở root (vốn đã là v4 do `apps/server`) chứ không phải bản nested trong `apps/web`; pin v4 để cả hai đồng bộ một bản duy nhất thay vì cố ép v3 (gây lỗi kiểu `$ZodTypeInternals` không khớp lúc build).

### Bug phát sinh trong lúc implement Phase 4 (đã sửa cùng đợt, không thuộc phạm vi nghiệp vụ Phase 4 nhưng chặn thẳng đường test)

- **`shared/middleware/validate.ts` không hoạt động với `part: "query"` trên Express 5:** `req.query` là getter-only trên prototype của Express 5 (không có setter) — gán trực tiếp (`req.query = result.data`) ném `TypeError: Cannot set property query...`. Chưa từng lộ ra trước Phase 4 vì không route nào validate query cho tới `GET /companies?status=...&cursor=...`. Sửa bằng `Object.defineProperty(req, "query", { value, writable: true, configurable: true, enumerable: true })` thay vì gán trực tiếp, chỉ áp dụng khi `part === "query"`.

## AD-6 — Subscription free trial, node-cron sweep, và Payment Gateway Adapter pattern (Phase 5)

**Ngày:** 2026-09-09 · **Phase liên quan:** 06-backend/05-frontend Phase 5 (Subscription & Payment)

**Quyết định:**

1. **Free trial không cần `CompanySubscription`:** một `Company` vừa được `verify()` (Phase 4, `verificationStatus = VERIFIED`, `verifiedAt` được set) được phép tạo tối đa **2 `JobPost` ở trạng thái `PUBLISHED`** và **10 `JobPost` ở trạng thái `DRAFT`** trong vòng **30 ngày kể từ `Company.verifiedAt`**, không cần mua `CompanySubscription`. Điều kiện: company đó **chưa từng có bất kỳ `CompanySubscription` nào** (kể cả `CANCELLED`/`EXPIRED`) — ngay khi company mua gói đầu tiên (bất kỳ lúc nào, kể cả trước khi hết 30 ngày), trial kết thúc vĩnh viễn, từ đó đi theo nhánh `CompanySubscription` bình thường. Không thêm cột schema mới — tính tại query-time từ `Company.verifiedAt` + đếm `JobPost` theo `companyId`/`status`/`createdAt` trong khoảng đó + kiểm tra công ty chưa từng có `CompanySubscription`, cùng tinh thần "không lưu counter riêng" đã chốt cho quota trả phí (`docs/designs/SUBSCRIPTION_BILLING_DESIGN.md` mục 3.1).
2. **Auto-đóng `JobPost` khi gói hết hạn — tách làm 2 phase:** Phase 5 chỉ chuyển `CompanySubscription.status` từ `ACTIVE` sang `EXPIRED` khi `endDate` đã qua (qua job định kỳ, xem mục 3). Tự động đóng các `JobPost` đang `PUBLISHED` của company đó là **deliverable của Phase 6** (đã cập nhật `PROJECT_PHASES.md`) — bảng `job_posts` tồn tại từ Phase 1 nhưng module nghiệp vụ `job-posts` chỉ được xây ở Phase 6; làm sớm ở Phase 5 buộc module `subscriptions` viết thẳng vào phạm vi của một module chưa tồn tại, vi phạm ranh giới đã định (`PROJECT_STRUCTURE.md` §5). Phase 5 export sẵn `SubscriptionsService.getCompanySubscriptionAccess(companyId)` (trạng thái quota/trial hiện tại) để module `job-posts` (Phase 6) gọi cả khi kiểm tra quyền tạo tin lẫn khi quét công ty vừa hết hạn để đóng tin — tận dụng lại `CompanySubscription.status = EXPIRED` đã có sẵn nhờ sweep Phase 5 thay vì tự phát hiện hết hạn lần nữa.
3. **Cơ chế sweep dùng `node-cron`** (dependency mới cho `apps/server`) thay vì tự viết `setInterval` — quyết định trực tiếp của chủ dự án khi được hỏi (đánh đổi 1 dependency nhỏ lấy cú pháp lịch chạy chuẩn, dễ đọc hơn `setInterval` thô). Job đăng ký ở `apps/server/src/modules/subscriptions/subscription-expiry.job.ts`, khởi động cùng `main.ts` (chạy chung process, giống Socket.IO — đúng nguyên tắc modular monolith, không tách service riêng).
4. **`PaymentGatewayAdapter`** — 1 interface chung (`shared/ports/PaymentGatewayAdapter.ts`) cho VNPay/Momo, 2 adapter implement (`infrastructure/vnpay-gateway-adapter.ts`, `infrastructure/momo-gateway-adapter.ts`), thay vì 2 service riêng không chung interface (cách tổ chức của dự án Java tham khảo `event-ticketing-platform/services/payment` — xem đánh giá ở `docs/designs/SUBSCRIPTION_BILLING_DESIGN.md` mục 6). `PaymentsService` chọn adapter theo `PaymentMethod.processorType` qua awilix (`paymentGatewayAdapters: Record<PaymentProvider, PaymentGatewayAdapter>` đăng ký ở `container.ts`). Hàm ký chữ ký (`hmacSha512Hex`, `hmacSha256Hex`, `buildSortedQueryString`) gom vào 1 module thuần `shared/utils/payment-signing.ts`, dùng chung 2 adapter — tránh trùng lặp code đã thấy ở dự án tham khảo.

**Lý do:**

- Trial: yêu cầu nghiệp vụ chủ dự án — cho phép company trải nghiệm trước khi buộc trả tiền, giới hạn đủ nhỏ để không thay thế nhu cầu mua gói thật.
- Tách auto-đóng JobPost sang Phase 6: giữ đúng ranh giới module theo `PROJECT_STRUCTURE.md` §5.
- `node-cron`: quyết định trực tiếp của chủ dự án khi được hỏi.
- `PaymentGatewayAdapter`: sửa đúng điểm yếu quan sát được ở code tham khảo (không có interface chung → không phải Strategy pattern thật, logic ký chữ ký copy-paste giữa 2 impl, 2 nguồn cấu hình song song không rõ nguồn sự thật).

**Tham khảo kỹ thuật lấy từ `event-ticketing-platform/services/payment`** (đọc trực tiếp source Java, không copy code — chi tiết đầy đủ luồng ký/verify/quirk ở `docs/designs/SUBSCRIPTION_BILLING_DESIGN.md` mục 6):

- VNPay: build URL redirect tự phía server (không gọi API VNPay để "tạo" giao dịch), ký `HMAC-SHA512` trên params sort alphabet, encode US-ASCII (không phải UTF-8), `vnp_Amount` phải nhân 100. IPN là `GET` server-to-server tới `vnp_IpnUrl` **cấu hình sẵn trên trang quản trị sandbox VNPay** (không gửi trong request), phải trả đúng format phản hồi VNPay yêu cầu (xác nhận chính xác tên field lúc implement qua tài liệu chính thức/sandbox tool VNPay).
- Momo: gọi thật `POST` sang endpoint tạo giao dịch của Momo (`https://test-payment.momo.vn/v2/gateway/api/create`), ký `HMAC-SHA256` trên chuỗi field theo thứ tự cố định (không tự sort), **amount gửi nguyên, KHÔNG nhân 100** (khác VNPay — dễ nhầm nếu dùng chung 1 hàm format tiền). IPN là `POST` JSON tới `momo.ipn-url` (phải là URL public — xem mục dev tunnel bên dưới).
- Tuyệt đối không tin trạng thái thanh toán từ query param ở return URL (redirect qua trình duyệt người dùng, có thể bị giả mạo) — chỉ set `Payment.status`/`CompanySubscription.status` trong IPN handler đã verify chữ ký. Return URL chỉ hiển thị UI tạm ("đang xác nhận...") rồi frontend gọi API backend lấy trạng thái thật.
- Idempotency bắt buộc ở cả 2 cổng (cổng có thể gọi lại IPN nhiều lần) — check `Transaction.providerTransactionId` đã tồn tại trước khi update.

**Sandbox credentials tái sử dụng** (test/sandbox, không phải bí mật production — lấy từ `event-ticketing-platform/services/payment/src/main/resources/config/{vnpay,momo}-secrets.properties`, bỏ qua VietQR theo yêu cầu chủ dự án vì Phase 5 không dùng VietQR): tên biến env cụ thể ghi ở `docs/06-backend/phase-05-subscription-payment/PLAN.md` — **không** paste giá trị thật vào tài liệu commit git; copy trực tiếp vào `.env` cục bộ (không track) lúc bắt đầu implement.

**Test IPN cục bộ lúc dev:** dùng **port forwarding của VS Code** (tab "PORTS" trong terminal tích hợp → forward port `4000` → đổi Port Visibility sang "Public" → copy URL dạng `https://<id>-4000.<region>.devtunnels.ms`) làm `MOMO_IPN_URL`, và điền thủ công URL tương tự vào ô IPN URL trên trang quản trị sandbox VNPay (không nằm trong code/env — xem mục kỹ thuật ở PLAN.md). Chính dự án tham khảo cũng dùng cơ chế devtunnels này cho Momo IPN (`payment.momo.ipn-url` mặc định trỏ một URL `*.devtunnels.ms`), xác nhận đây là cách hợp lý cho môi trường dev Windows + VS Code hiện tại. **Lưu ý:** URL forward đổi mỗi lần tạo lại tunnel — cần cập nhật lại `MOMO_IPN_URL` trong `.env` và ô IPN URL trên trang VNPay sandbox mỗi lần khởi động lại tunnel.

**Ảnh hưởng:** `PROJECT_PHASES.md` Phase 5 (deliverables trial + node-cron) và Phase 6 (thêm deliverable auto-đóng JobPost); `docs/designs/SUBSCRIPTION_BILLING_DESIGN.md` (thêm mục Free trial, Payment Gateway Adapter, sweep job); `docs/03-database/DATABASE_DESIGN.md`; `docs/04-api/API_CONVENTIONS.md` (convention response IPN không theo `ApiResponse`); `docs/01-project/PROJECT_STATUS.md` và `docs/05-frontend/FRONTEND_PHASES.md` — **đánh số lại từ Phase 5 trở đi** để khớp với `PROJECT_PHASES.md` (2 file này lệch số vì được viết trước khi Phase Subscription & Payment được chèn chính thức làm Phase 5).

**Bug phát hiện lúc implement (2026-09-09, đã sửa một phần — lỗi gốc VẪN CHƯA GIẢI QUYẾT ĐƯỢC):** `vnp_IpAddr` lấy từ `req.ip` của Express có thể ở dạng IPv4-mapped IPv6 (`::ffff:127.0.0.1`) khi Node HTTP server nghe trên `::` (dual-stack, mặc định khi `app.listen(PORT)` không chỉ định host) — VNPay sandbox từ chối định dạng này. Đã sửa bằng `normalizeClientIp()` trong `subscriptions.controller.ts` (bóc tiền tố `::ffff:` trước khi đưa vào params VNPay) — đây là một bug thật, đáng sửa, nhưng **không phải nguyên nhân gốc** của lỗi trang thanh toán VNPay: sau khi sửa, trang checkout VNPay sandbox vẫn trả lỗi `Error.html?code=71` ("Website chưa được phê duyệt"). Nguyên nhân thật sự nhiều khả năng là tài khoản merchant sandbox `PG3V5QW9` (mượn từ `event-ticketing-platform`) chưa được VNPay phê duyệt cho website/domain của dự án này — nhưng chưa xác nhận được chắc chắn, cần tài khoản sandbox VNPay riêng đăng ký cho đúng dự án này để test lại. Coi đây là vấn đề **còn tồn đọng, chưa đóng**.

**Cờ dev-bypass bổ sung (2026-09-09):** `DEV_SKIP_PAYMENT_GATEWAY` (env, mặc định `false`) — cùng khuôn mẫu `DEV_SKIP_COMPANY_MANUAL_VERIFICATION` (AD-5): khi `true`, `PaymentsService.createCheckout` bỏ qua gọi VNPay/Momo thật, đánh dấu `Payment`/`Transaction` `COMPLETED` và kích hoạt `CompanySubscription` ngay lập tức (redirect thẳng về trang return của app kèm `orderCode`, không cần đổi frontend). Lý do: lỗi VNPay sandbox ở trên chưa giải quyết được, cần cờ tạm để tiếp tục phát triển/test các phần phụ thuộc subscription (Phase 6+) trong lúc chờ xử lý dứt điểm lỗi gateway thật. `env.ts` chặn cứng server khởi động nếu `NODE_ENV=production` và cờ này `true`. **Việc thanh toán VNPay/Momo thật sự vẫn cần được sửa và test lại trước khi lên production** (gỡ bỏ phụ thuộc vào cờ này).

---

## AD-7 — Màu thương hiệu theo actor bằng lớp alias token `brand-*` + scope `[data-role]` (`apps/web`)

**Ngày:** 2026-09-12 · **Phase liên quan:** 05-frontend (app shell Employer/Admin, sau Phase 6)

> **Cập nhật 2026-11-28 (giao diện v3, PR #28):** cơ chế alias `brand-*` + `[data-role]` giữ nguyên, nhưng các biến giờ trỏ tới bảng khác:
> - mặc định là `cobalt-*`;
> - `employer` là `violet-*`;
> - `admin` là `amberbrand-*`;
> - `success-*` không còn trỏ tới `pine-*` mà là mã xanh lá riêng.
>
> Các trang marketing `/`, `/employer` cũng dùng `brand-*`; `/employer` và `EmployerHomeHeader` đặt `data-role="employer"`. Chi tiết và các điểm còn tồn: AD-33.

**Quyết định:** AD-3 đưa 4 bảng màu (Pine = Candidate, Indigo = Employer, Plum = Admin, Marigold = accent) vào `apps/web/src/app/globals.css`, nhưng không quy định **component dùng bảng nào**. Trên thực tế cả UI kit (`components/ui/*`) hardcode `pine-*` làm màu mặc định, nên mỗi lần cần một component đúng màu khu vực thì phải ghi đè tại chỗ — ví dụ `!bg-indigo-600 hover:!bg-indigo-700` trên nút "Đăng tin mới" của sidebar Employer, hoặc ternary `role === "employer" ? ... : ...` trong `SideNav`/`PortalTopbar`. Cách này không mở rộng được cho ~15 component × 3 actor.

Quyết định này **không đổi** 4 bảng màu của AD-3, chỉ thêm một lớp **alias semantic** ở giữa component và bảng màu:

- `globals.css` khai báo thêm trong `@theme`: `--color-brand-{50,100,200,500,600,700,800}` mặc định trỏ tới `pine-*` (Candidate là mặc định của app), và `--color-success-{100,600,700}` cũng trỏ tới `pine-*`.
- Hai khối scope ngoài `@theme`: `[data-role="employer"]` trỏ `--color-brand-*` sang `indigo-*`, `[data-role="admin"]` sang `plum-*`. App shell của mỗi khu vực (`EmployerPortalShell`, `AdminConsoleShell`) đặt `data-role` trên thẻ bọc ngoài cùng; các khu vực khác không đặt gì nên giữ Pine.
- UI kit chỉ dùng `brand-*`/`success-*`, **không** dùng trực tiếp `pine-*`/`indigo-*`/`plum-*` nữa. Ngoại lệ có chủ đích: `RoleBadge.tsx` (nhiệm vụ của nó là phân biệt 3 actor nên phải thấy đủ 3 bảng màu) và các trang marketing công khai `/`, `/employer` (màu cố định theo thiết kế landing, không phải khu vực đã đăng nhập).
- Tách `success-*` ra khỏi `brand-*` là phần bắt buộc, không phải tuỳ chọn: Pine vốn gánh cả vai "màu thương hiệu Candidate" lẫn vai "màu trạng thái thành công" (`Badge` tone `success` cho badge "Đã xác minh", icon `circle-check` của `Toast`, icon `badge-check` của `JobCard`). Nếu gộp chung, badge "Đã xác minh" trong portal Employer sẽ thành màu indigo và mất nghĩa semantic.
- Mục điều hướng đang mở của sidebar dùng **một kiểu duy nhất cho cả 2 actor**: nền `brand-50` + chữ/icon `brand-700`/`brand-600` (nền primary nhạt, chữ primary đậm) — không dùng nền primary đậm + chữ trắng như panel Admin trong ảnh mẫu `Screenshot 2026-09-12 134326.png`. Quyết định của chủ dự án; giữ một kiểu giúp toàn bộ khác biệt giữa 2 khu vực rút về đúng giá trị token, không còn nhánh điều kiện trong component.

**Lý do:** đây là cơ chế đổi màu thuần CSS — không cần prop `role` khoan qua nhiều tầng component, không cần React context, nên component dùng màu **không bị buộc thành client component** và không nhấp nháy màu lúc hydrate. Mọi component lồng bao sâu trong shell đều tự nhận đúng màu.

**Điều kiện kỹ thuật (đã kiểm chứng trên Tailwind 4.3.3 của repo bằng cách compile thử):** khối khai báo phải là `@theme`, **không** được là `@theme inline`. `@theme` sinh ra utility dạng tham chiếu biến (`.bg-brand-500 { background-color: var(--color-brand-500) }`) nên override biến ở tầng dưới mới có tác dụng; `@theme inline` nhúng thẳng giá trị hex vào utility và sẽ vô hiệu hoá toàn bộ cơ chế này. Tailwind cũng giữ lại biến được tham chiếu gián tiếp (`--color-brand-500: var(--color-pine-500)` không làm mất `--color-pine-500` khỏi output dù không utility `pine-*` nào được dùng). Hai dòng `--color-background`/`--color-foreground` hiện nằm trong `@theme inline` không liên quan và giữ nguyên.

**Ảnh hưởng:** `globals.css` (thêm lớp alias, `--color-surface-brand-soft` chuyển thành `var(--color-brand-50)` nên khối thông báo quota trong portal Employer tự đổi sang nền indigo nhạt); `components/ui/{Button,Badge,Input,Select,Textarea,Card,StatCard,JobCard,Toast}.tsx`; `components/layout/{SideNav,PortalTopbar,EmployerPortalShell,AdminConsoleShell}.tsx` (bỏ prop `role` chỉ dùng để chọn màu, bỏ `!important`). Không thêm dependency, không đổi API công khai nào khác của UI kit. Trang marketing `/employer` vẫn còn `!bg-indigo-600` ở một nút CTA — cố ý để lại vì nằm ngoài khu vực có `data-role`, có thể dọn sau nếu muốn đặt `data-role="employer"` cho cả trang landing đó.

---

## AD-8 — Transactional Outbox cho email notification (Phase 10)

**Ngày:** 2026-09-14 · **Phase liên quan:** 06-backend/05-frontend Phase 10 (Notification & Email)

**Quyết định:** mọi email sinh ra từ notification **không** được gửi trực tiếp trong luồng xử lý request. Thay vào đó:

1. Thêm model `OutboxEvent` + enum `OutboxStatus` (`PENDING`/`PROCESSING`/`COMPLETED`/`FAILED`) vào `schema.prisma` (chi tiết cột ở `docs/03-database/DATABASE_DESIGN.md`).
2. `NotificationsService.notify()` ghi `Notification` + `OutboxEvent` **trong cùng `prisma.$transaction` với thay đổi nghiệp vụ** (đổi trạng thái đơn ứng tuyển, duyệt/từ chối tin, xác minh/từ chối công ty). Hoặc cả ba cùng được ghi, hoặc không gì cả.
3. Một worker `node-cron` chạy **mỗi phút** (`modules/notifications/outbox/outbox.job.ts`) claim lô 20 event `PENDING` đã tới hạn, gọi `EmailSender.send()` (Resend), rồi đánh dấu `COMPLETED`; lỗi thì lùi lịch theo backoff `[1, 5, 15, 30]` phút và `FAILED` sau 5 lần thử.
4. `Notification.title/body/link` là **snapshot đã render** lúc tạo — bảng không lưu payload thô, notification cũ không đổi nội dung khi dữ liệu nguồn (vd. tiêu đề tin) bị sửa về sau.

**Lý do — và vì sao điều này KHÔNG mâu thuẫn với việc đã từ chối outbox cho payments:** `docs/designs/SUBSCRIPTION_BILLING_DESIGN.md` mục 4 đã loại `PaymentOutboxEvent` với lý do "thuộc pattern outbox/payout cho hệ microservices, không cần cho app monolith Express hiện tại". Lý do đó vẫn đúng và **không bị đảo ngược** ở đây, vì hai trường hợp giải quyết hai bài toán khác nhau:

- **Payments:** outbox ở đó tồn tại để phát sự kiện cho các service khác tiêu thụ (điều phối giữa nhiều service). Monolith này không có service nào để phát tới — cập nhật `Payment`/`Transaction`/`CompanySubscription` đều nằm trong một transaction PostgreSQL duy nhất, nên outbox chỉ thêm tầng trung gian mà không thêm bảo đảm nào.
- **Notification/email:** bài toán là **độ tin cậy của một lời gọi HTTP đồng bộ ra ngoài** (Resend) — nó tồn tại y hệt dù kiến trúc là monolith hay microservices. Không có outbox thì chỉ có hai lựa chọn, cả hai đều sai: gọi Resend *trong* transaction (một cú HTTP chậm/timeout giữ khoá DB, và Resend lỗi sẽ rollback cả thao tác nghiệp vụ hợp lệ), hoặc gọi *sau* khi commit (process chết giữa chừng là mất email vĩnh viễn, không dấu vết, không cách nào gửi lại).

Ngoài ra, không dùng RabbitMQ/Redpanda/Kafka/BullMQ để giải bài toán này — PostgreSQL + `node-cron` (đã có sẵn từ AD-6 mục 3) là đủ cho quy mô dự án và giữ đúng nguyên tắc modular monolith, không thêm hạ tầng mới.

**Điểm nối realtime tách riêng:** port `shared/ports/RealtimeNotifier.ts` được định nghĩa ở Phase 10 nhưng chỉ có bản `NoopRealtimeNotifier` — **Phase 10 không viết dòng Socket.IO nào** (Socket.IO thuộc Phase 9, đang triển khai song song). Khi Phase 9 xong chỉ cần đổi registration `realtimeNotifier` trong `container.ts`, `NotificationsService` không phải sửa. Frontend Phase 10 tương ứng dùng **polling** `GET /notifications/unread-count` (30s), REST contract không đổi khi chuyển sang socket.

**Known gap (chấp nhận có chủ đích):** nếu process chết đúng lúc một lô đang ở trạng thái `PROCESSING`, các event đó kẹt lại và không được thử lại (chưa có cơ chế reclaim theo timeout). Chấp nhận được ở quy mô đồ án chạy một instance; nếu cần, bổ sung sau bằng cách đưa `PROCESSING` quá hạn về `PENDING` trong chính sweep.

**Ảnh hưởng:** `apps/server/prisma/schema.prisma` (enum `NotificationType` thêm `COMPANY_REJECTED`/`MESSAGE_RECEIVED`, `Notification` thêm `readAt` + index, thêm `OutboxEvent`/`OutboxStatus`); module mới `apps/server/src/modules/notifications/`; `container.ts` (đăng ký `realtimeNotifier`); `main.ts` (mount router + start outbox job); 7 call site ở `applications`/`job-posts`/`companies`/`employers` service; `docs/03-database/DATABASE_DESIGN.md`; `docs/designs/NOTIFICATION_EMAIL_DESIGN.md` (mới).

**Thay đổi kèm theo ngoài phạm vi notification:** `CompaniesService.verify()/reject()` được bổ sung **guard trạng thái** (409 nếu company đã `VERIFIED`/`REJECTED`), theo đúng pattern đã có ở `JobPostsService`. Trước đây gọi lại API duyệt/từ chối nhiều lần vẫn ghi đè hợp lệ; từ khi có notification thì mỗi lần gọi lại sẽ sinh thêm một thông báo và một email trùng, nên guard là bắt buộc chứ không phải dọn dẹp tuỳ chọn.

## AD-9 — Skill do người dùng tự nhập: pgvector + embedding local + ranh giới AI cho LLM (JobPost Skill, Hướng B)

**Ngày:** 2026-09-15 · **Phase liên quan:** không thuộc phase đánh số — retrofit cho `job-posts` (Phase 6) và `candidates` (Phase 3), chuẩn bị cho Phase 11. Kế hoạch chi tiết: `docs/06-backend/jobpost-skill-huong-b/PLAN.md` và `docs/05-frontend/phases/jobpost-skill-huong-b/PLAN.md`; thiết kế gốc: `docs/designs/JOBPOST_SKILL_DESIGN.md`.

**Quyết định:** Candidate và Employer được **tự gõ tên kỹ năng chưa có** thay vì chỉ chọn từ danh mục Admin. Để catalog không biến thành bãi rác trùng lặp, mỗi tên gõ vào đi qua một pipeline khử trùng lặp **phân bậc từ rẻ tới đắt**, và chỉ bậc đắt nhất mới dùng tới LLM:

| Bậc | Kỹ thuật | Chi phí | Kết quả |
|---|---|---|---|
| 0 | Tra bảng `SkillAlias` (tên đã chuẩn hoá) | 1 truy vấn | `ALIAS` |
| 1 | Jaccard trên tập từ + Dice trên bigram ký tự | trong RAM | `AUTO` nếu ≥ 0.85 |
| 2 | Embedding local 384 chiều, cosine qua pgvector | CPU, không gọi API ngoài | `AUTO` nếu ≥ 0.85 |
| 3 | Gemini xác nhận cặp tên (chạy trong cron, **không** trong request) | tốn token | cron tự gộp nếu `MATCH` |
| 4 | Admin duyệt/từ chối/gộp tay | người | quyết định cuối |

Điểm dưới 0.6 coi như chắc chắn là kỹ năng khác — tạo `PENDING` thẳng, **không** đi qua bậc 3.

**Lý do đặt LLM ở bậc 3 và cho chạy trong cron, không phải trong request:**

- Gọi Gemini đồng bộ bắt người dùng chờ vài giây chỉ để thêm một cái tag. Bậc 2 vùng xám tạo bản ghi `PENDING` tạm rồi trả về ngay; cron mỗi giờ mới hỏi LLM và gộp lại nếu trùng.
- **Feedback loop:** mỗi lần gộp (cron hoặc Admin) ghi thêm một dòng `SkillAlias`, nên lần sau chính biến thể đó rơi xuống bậc 0 — càng dùng càng ít phải gọi LLM. Đã kiểm chứng: "Reactjs" lần đầu mất ~3s + 1 lượt gọi Gemini, lần sau khớp alias trong <1s, không gọi gì.
- **Không có LLM thì hệ thống vẫn đúng**, chỉ kém tự động: `SkillMatchVerifier.verify()` không bao giờ ném lỗi, mọi sự cố (thiếu key, model bị gỡ, JSON hỏng) đều quy về `UNSURE` và skill nằm lại chờ Admin. Human-in-the-loop là đường lui mặc định, không phải phương án dự phòng phải viết thêm.

**pgvector thay vì vector database riêng:** cột `Skill.embedding` kiểu `vector(384)` (~1.5KB/dòng) nằm ngay trong Postgres/Neon hiện có. Catalog kỹ năng cỡ hàng trăm dòng nên tổng dung lượng không đáng kể và không cần thêm hạ tầng — đúng nguyên tắc modular monolith như AD-6/AD-8. Prisma Client chưa có kiểu vector native nên cột khai `Unsupported("vector(384)")` và mọi thao tác đọc/ghi đi qua `$queryRaw`/`$executeRaw`.

**Ranh giới AI (chuẩn bị Phase 11):** port `shared/ports/SkillMatchVerifier.ts` + adapter `infrastructure/gemini-skill-match-verifier.ts`, đúng pattern `EmailSender`/`PaymentGatewayAdapter` đã có. Pipeline không biết gì về Gemini; đổi model hoặc tắt hẳn AI chỉ cần đổi registration trong `skills.routes.ts`. Đây là port AI đầu tiên của dự án và là bản thử pattern cho `CvAnalyzer`/`JobMatcher`/`CandidateRanker` ở Phase 11.

**Chống lạm dụng — rate-limit đặt ở đâu và vì sao:** 10 kỹ năng mới/tuần và 40/tháng cho mỗi người, 150/tuần toàn hệ thống (Redis `INCR`+`EXPIRE`, khoá theo mốc lịch). **Chỉ tăng bộ đếm khi thực sự tạo ra một `Skill` PENDING mới** — gõ trúng kỹ năng đã có không tạo dữ liệu gì nên không bị trừ. Không tái dùng port `RateLimiter` sẵn có vì port đó gộp "kiểm tra + tăng" trong một lệnh `consume()`, còn ở đây hai thời điểm phải tách rời.

**Validate khác chuẩn hoá:** `skill-normalize.util.ts` chỉ *biến đổi* chuỗi để so khớp. Việc *từ chối* input rác (≤50 ký tự, không có từ 1 ký tự, phải có ít nhất một chữ/số) nằm ở zod trong `skills.dto.ts`, chạy trước cả rate-limit. Rule "không có từ 1 ký tự" **chỉ áp dụng cho input tự gõ** qua `POST /skills/suggest` — skill seed sẵn tên một ký tự (`"C"`, `"R"`) ghi thẳng vào DB qua `scripts/seed.ts` nên không bị ảnh hưởng.

**Ảnh hưởng:** `schema.prisma` (bật `previewFeatures = ["postgresqlExtensions"]` + `extensions = [vector]`; enum `SkillStatus`/`SkillAliasSource`; `Skill` thêm `status`/`createdByUserId`/`embedding`/`pendingMatchSkillId`/`createdAt`; model `SkillAlias` mới); module mới `apps/server/src/modules/skills/`; port + adapter mới; `catalog.repository.ts` (lọc `APPROVED` + `select` tường minh để không lộ cột nội bộ ra endpoint công khai); `job-posts` (DTO/service/repository/mapper nhận `skillIds`, lọc tìm kiếm theo kỹ năng); `applications`/`saved-jobs` (dùng chung `jobPostInclude` export từ `job-post.repository.ts` thay vì chép tay); `main.ts` (mount router + cron); `packages/shared-types`; frontend: `components/shared/SkillMultiSelect.tsx` mới, `CandidateProfileClient`, `JobPostForm`, `JobPostContent`, `app/jobs/page.tsx`, `app/admin/(console)/skills/page.tsx` mới.

**Hai điểm đã kiểm chứng khi triển khai, khác dự đoán lúc lên kế hoạch:**

1. **`env.cacheDir` phải đặt trên đúng instance module vừa `import()`.** `@huggingface/transformers` có hai bản build (CJS/ESM); import tĩnh và `import()` động cho ra **hai object `env` khác nhau**, nên cấu hình đặt ở bản này không ảnh hưởng bản kia — model vẫn tải về `node_modules` (465MB) dù log báo đã trỏ sang ổ D:. `applyEmbeddingEnv()` vì vậy nhận `env` làm tham số thay vì tự import.
2. **Model Gemini bị gỡ theo thời gian.** `gemini-2.0-flash` trả 404 kèm tên bản thay thế; ID model để trong `GEMINI_MODEL` (env, mặc định `gemini-3.6-flash`) để đổi được mà không phải sửa code.

**Known gap (chấp nhận có chủ đích):** người đã chạm hạn mức tuần bị chặn ở bước rate-limit **trước** khi pipeline chạy, nên lúc đó gõ trúng một kỹ năng đã có cũng bị 429 dù không tạo gì mới. Chấp nhận được vì luồng chính (chọn từ dropdown) không đi qua endpoint này; nếu thấy vướng thì dời `assertWithinQuota()` xuống ngay trước bước tạo `Skill` trong `skill-dedupe.service.ts`.

## AD-10 — Bắt buộc đủ thông tin khi gửi duyệt tin tuyển dụng (Phase 6)

Lưu nháp (`createDraft`/`updateDraft`) vẫn chỉ bắt buộc `title` + `description` như cũ — DTO `job-posts.dto.ts` **không đổi**. Ràng buộc mới chỉ áp dụng ở bước **gửi duyệt** (`submitForApproval`), vì endpoint này (`POST /employer/job-posts/:id/submit`) không nhận body — nó kiểm tra ngay trên bản ghi `JobPost` đã lưu (`assertReadyForSubmission()` trong `job-posts.service.ts`), không qua zod/`validate()` middleware như các route khác.

Bắt buộc thêm khi gửi duyệt (áp dụng cho cả nhánh publish thẳng khi `company.requiresApproval=false`): `industryId`, `cityId`, `address`, hạn nộp (`expiresAt`, đã có từ trước), mức lương (`salaryMin`/`salaryMax`) hoặc `isNegotiable=true`, và ít nhất 1 kỹ năng (`skills.length >= 1`). Mỗi điều kiện thiếu ném `AppError(400, ...)` riêng, dừng ở lỗi đầu tiên gặp — khác với frontend (xem dưới) vì đây là lớp bảo vệ cuối, không phải nơi hiển thị lỗi cho người dùng.

**Frontend (`JobPostForm.tsx`):** chuyển từ validate thủ công (dừng ở lỗi đầu tiên, 1 thông báo chung ở cuối form) sang `react-hook-form` + `zod`, hiện lỗi **theo từng field cùng lúc**. Dùng 2 schema: `draftSchema` (lỏng, khớp DTO nháp) và `submitSchema` (đủ ràng buộc ở trên, dùng chung cho cả hành động "Xem trước" và "Gửi duyệt"). Vì cùng một `useForm` phải đổi schema theo nút bấm, resolver là một hàm tra `actionRef.current` (set ngay trước khi gọi `handleSubmit`) rồi mới gọi `zodResolver(schema)` tương ứng — không dùng `watch()` của RHF (trả về hàm không memo-hoá được, bị React Compiler bỏ qua tối ưu cả component) mà giữ `isNegotiable` bằng `useState` riêng, đồng bộ thủ công qua `setValue()`. Kỹ năng (`skills`) không phải field do RHF điều khiển (đến từ bảng nối, kiểu dữ liệu khác) nên validate ngoài schema, lỗi hiện qua state `skillsError` riêng — cùng nguyên tắc với lỗi logo/banner/license ở `CreateCompanyForm.tsx`.

**Ảnh hưởng:** `apps/server/src/modules/job-posts/job-posts.service.ts` (thêm `assertReadyForSubmission`, gọi trong `submitForApproval`); `apps/web/src/components/jobs/JobPostForm.tsx` (viết lại bằng react-hook-form + zod, không thêm dependency mới — `react-hook-form`/`@hookform/resolvers` đã có sẵn từ `CreateCompanyForm`). Không đổi `packages/shared-types` (mọi field trong `CreateJobPostRequest` vẫn optional — bắt buộc hay không do tầng validate quyết định theo action, không do type).

**Bug phát sinh trong lúc implement (đã sửa cùng đợt):** khi validate thất bại với nhiều lỗi cùng lúc, `zodResolver` ném thẳng `ZodError` ra ngoài thay vì gán vào `formState.errors` — form không hiện lỗi theo field mà Next.js hiện màn hình lỗi runtime. Nguyên nhân: `zod` đã ở v4 (`^4.5.4`) nhưng `@hookform/resolvers` vẫn ở v3 (`^3.9.1`, cài `3.10.0`) — bản v3 kiểm tra lỗi validate qua `error.errors` (tên thuộc tính của `ZodError` ở **Zod v3**), trong khi **Zod v4** đã bỏ hẳn `.errors`, chỉ còn `.issues`; điều kiện kiểm tra sai khiến thư viện coi đây không phải lỗi validate và `throw` nguyên văn. Bug này không riêng `JobPostForm` — mọi form dùng `zodResolver` (kể cả `CreateCompanyForm.tsx`) đều dính, chỉ là chưa ai rơi đúng nhánh nhiều lỗi cùng lúc để lộ ra. **Đã sửa** bằng cách nâng `@hookform/resolvers` lên `^5.9.1` (đã build sẵn nhánh nhận diện schema Zod v4 và đọc đúng `.issues`) — không phải thêm dependency mới, mà nâng cấp bản của dependency đã có sẵn để tương thích đúng với `zod` đang cài. `react-hook-form` giữ nguyên (`7.87.0` đã cao hơn peer dependency `^7.55.0` của bản `@hookform/resolvers` mới).

## AD-11 — Soft-delete hội thoại theo trạng thái JobPost, khoá gửi tin một chiều qua socket (Phase 9, bổ sung)

**Ngày:** 2026-09-17 · **Phase liên quan:** 06-backend/05-frontend Phase 9 (Realtime Communication), bổ sung sau `IMPLEMENTATION.md`. Kế hoạch chi tiết: `docs/06-backend/phase-09-realtime-communication/CONVERSATION_SOFT_DELETE_PLAN.md` và `docs/05-frontend/phases/phase-09-realtime-communication/CONVERSATION_SOFT_DELETE_PLAN.md`.

> **Trạng thái: ĐÃ TRIỂN KHAI (2026-09-17)** — chi tiết và các điểm lệch nhỏ so với plan ghi ở 2 file `CONVERSATION_SOFT_DELETE_PLAN.md`.

**Quyết định:**

1. **Điều kiện xoá gắn với `JobPost.status`, không thêm cờ mới trên `JobPost`/`Conversation` cho việc "đánh dấu"**: một `Conversation` chỉ xoá được khi `jobPost.status` ∈ `{CLOSED, EXPIRED, TAKEN_DOWN}` (3 trạng thái chung cuộc — đã xác nhận trong `job-posts.service.ts` không có transition nào quay ngược từ 3 trạng thái này về `PUBLISHED`). Badge "tin đã đóng/hết hạn/bị gỡ — có thể xoá hội thoại" hiển thị cho **cả 2 phía** tính trực tiếp từ `jobPost.status` đã có sẵn qua JOIN, không cần cột/bảng đánh dấu riêng.
2. **Soft-delete 2 cờ độc lập theo từng phía** (`Conversation.candidateDeletedAt`/`employerDeletedAt`, đều `DateTime?`): mỗi bên chỉ set cờ của chính mình. Một bên xoá thì hội thoại biến mất khỏi danh sách của **chính họ** (filter ở query list), phía còn lại vẫn thấy hội thoại nhưng bị khoá — chỉ xem được lịch sử, không gửi được tin mới.
3. **Xoá cứng khi cả 2 cờ cùng có giá trị** — kiểm tra ngay trong transaction của lần xoá thứ 2, gọi `prisma.conversation.delete()` (cascade xoá `Message` đã có sẵn qua `onDelete: Cascade`, không cần dọn thủ công).
4. **Thông báo "không còn khả dụng" qua Socket.IO (không dùng polling)** — quyết định sau khi so sánh 2 phương án:
   - **Polling bị loại**: trang `/messages` hiện chỉ gọi `fetchConversations()` một lần lúc mount (`ChatLayout.tsx`), không có `refetchInterval` nào cho danh sách hội thoại. Nếu chỉ dựa vào polling, một người đang gõ dở tin trong đúng hội thoại bị phía kia xoá sẽ không biết cho tới khi rời trang và quay lại — không đáp ứng được yêu cầu "đang nhắn hoặc đang mở cuộc hội thoại đó phải được thông báo ngay".
   - **Socket được chọn**: hạ tầng `RealtimeNotifier` (port + `SocketIoRealtimeNotifier`/`NoopRealtimeNotifier`, room `user:${userId}`) đã có sẵn từ Phase 9/10, thêm 1 method mới (`notifyConversationUnavailable`) là chi phí biên rất nhỏ, tái dùng đúng pattern đã có thay vì dựng cơ chế polling mới.
   - **REST vẫn là nguồn sự thật dự phòng** (không chỉ dựa vào socket): `saveMessage()` (được gọi từ handler `send_message`) kiểm tra lại cờ xoá của phía kia mỗi lần gửi — bị chặn ngay cả khi phía nhận lỡ mất sự kiện socket (mất kết nối đúng lúc, tab chưa mount lại listener...). `GET /conversations` cũng luôn trả đúng 2 cờ `*DeletedAt` hiện tại, nên client mở lại trang (bỏ qua socket) vẫn thấy đúng trạng thái khoá ngay từ lần fetch đầu.
5. **Không cho phép reopen job post quay lại trạng thái cho phép xoá** — không có cơ chế "un-eligible" cần xử lý (đã xác nhận qua code hiện tại, xem điểm 1).

**Lý do:** giữ đúng nguyên tắc "1 nguồn sự thật, socket chỉ là kênh đẩy nhanh" đã áp dụng nhất quán từ AD-8 (outbox email) tới bổ sung Phase 9 (notification tin nhắn) — không có nhánh nào chỉ đúng khi socket không rớt.

**Ảnh hưởng:** `schema.prisma` (`Conversation` thêm `candidateDeletedAt`/`employerDeletedAt`, cần migration); `messaging.repository.ts` (2 query list + 2 câu raw SQL đếm chưa đọc phải lọc thêm theo cờ xoá của người gọi); `messaging.service.ts` (thêm `deleteConversation()`, guard trong `saveMessage()`); `messaging.controller.ts`/`.routes.ts` (`DELETE /conversations/:id`); `RealtimeNotifier` port + 2 impl (method mới); `AppError` (thêm field `code?: string` tuỳ chọn để phân biệt lỗi "không còn khả dụng" ở tầng socket); `packages/shared-types` (`Conversation` thêm 2 field, `ConversationJobPostInfo` thêm `status`); frontend `messaging-store.ts`, `useSocket.ts`, `lib/messaging.ts`, `ChatLayout.tsx`. Chi tiết đầy đủ ở 2 file PLAN nêu trên.

## AD-12 — Thông báo cho Admin khi có việc cần duyệt, tái dùng hạ tầng `notify()` chung theo `userId` (Phase 10, bổ sung)

**Ngày:** 2026-09-17 · **Phase liên quan:** 06-backend/05-frontend Phase 10 (Notification & Email), bổ sung. Kế hoạch chi tiết: `docs/06-backend/phase-10-notification-email/ADMIN_MODERATION_NOTIFICATIONS_PLAN.md` và `docs/05-frontend/phases/phase-10-notification-email/ADMIN_MODERATION_NOTIFICATIONS_PLAN.md`.

> **Trạng thái: ĐÃ TRIỂN KHAI (2026-09-17).**

**Quyết định:**

1. **Không cần event socket mới, không sửa `RealtimeNotifier`**: `NotificationsService.notify()`/`notifyMany()` đã tổng quát theo `userId`, không phân biệt role — chỉ cần thêm 2 giá trị `NotificationType` (`COMPANY_LINK_REQUESTED`, `JOB_POST_SUBMITTED`) và gọi `notifyMany(type, adminIds, ...)` tại đúng 2 điểm nghiệp vụ (`employers.service.ts#createOrResubmitCompany` nhánh `MANUAL_REVIEW`, `job-posts.service.ts#submitForApproval` nhánh `PENDING`).
2. **Không gửi email cho 2 loại thông báo này** (`email: null` trong renderer) — Admin làm việc trực tiếp trên dashboard trong giờ hành chính (hàng đợi công việc), khác candidate/employer chờ kết quả nhiều ngày; gửi email mỗi lần sẽ spam mà không thêm giá trị.
3. **Mỗi sự kiện là 1 dòng riêng trong NotificationBell, không gộp theo kiểu hội thoại**: khác tin nhắn (gộp theo `Conversation` vì là luồng trao đổi liên tục), mỗi yêu cầu liên kết công ty / mỗi tin chờ duyệt là 1 action item Admin cần xử lý (duyệt/từ chối) độc lập — gộp lại sẽ khó biết còn bao nhiêu việc tồn đọng và khó đánh dấu đã xử lý riêng từng cái.
4. **Mở rộng tầng socket/browser-notification frontend từ `MessagingArea` sang `AuthArea`, có type guard tường minh chặn phần tin nhắn cho admin**: `useSocketConnection`/`SocketProvider`/`useBrowserNotification`/`SettingsPage` trước đây cố ý loại `"admin"` (đúng vì admin không có hội thoại). Thêm `isMessagingArea()` type guard tại các điểm gọi API riêng cho tin nhắn (`markConversationUnavailable`, `MESSAGES_HREF[area]`) thay vì dựa vào "server sẽ không emit event tin nhắn cho admin" để bỏ qua kiểm tra kiểu.
5. **Admin có socket connection lần đầu** (`AdminConsoleShell` mount `SocketProvider area="admin"`) — trước đây khu admin chạy hoàn toàn bằng polling 30s cho `NotificationBell`; polling vẫn giữ làm dự phòng (không đổi `UNREAD_POLL_MS`), giống nguyên tắc "socket chỉ là kênh đẩy nhanh, REST vẫn là nguồn sự thật" đã dùng từ AD-8/AD-11.
6. **Trang Cài đặt (`/admin/settings`) dùng lại `SettingsPage` component chung**, ẩn toggle "Tin nhắn mới" khi `area === "admin"` thay vì tách component riêng — tránh trùng lặp UI, đúng tinh thần tái dùng đã áp dụng cho `NotificationBell`.

**Lý do:** tận dụng tối đa hạ tầng generic đã có (notification theo `userId`, không theo role) thay vì dựng cơ chế riêng cho Admin — chi phí biên chỉ là 2 giá trị enum + 2 điểm gọi `notifyMany` ở backend, và nới kiểu `AuthArea` có kiểm soát ở frontend.

**Ảnh hưởng:** `schema.prisma` (`NotificationType` thêm 2 giá trị, cần migration); `notification.types.ts`/`notification-templates.ts` (payload + renderer mới, `email: null`); `user.repository.ts` (method `findAdminIds()` mới); `employers.service.ts`, `job-posts.service.ts` (điểm gọi `notifyMany` mới); frontend `useSocket.ts`, `SocketProvider.tsx`, `AdminConsoleShell.tsx` (mount `SocketProvider` + mục nav "Cài đặt"), `lib/browser-notification.ts`, `useBrowserNotification.ts`, `SettingsPage.tsx`, route mới `app/admin/(console)/settings/page.tsx`. Chi tiết đầy đủ ở 2 file PLAN nêu trên.

## AD-13 — Job Matcher (A2): một bộ chấm điểm thuần, ba giai đoạn rule → embedding → LLM (chuẩn bị Phase 11)

**Ngày:** 2026-09-20 · **Phase liên quan:** không thuộc phase đánh số — đi trước Phase 11 (AI Features Boundary), dùng lại nền của `skills` (AD-9) và CV extraction. Kế hoạch chi tiết: `docs/06-backend/job-matcher-phase1|2/PLAN.md`, `docs/05-frontend/phases/job-matcher-phase1|2/PLAN.md`. Bản nháp lập luận đầy đủ: `docs/temp/A2_JOB_MATCHER_3_PHASES.md` (không commit).

> **Trạng thái: GĐ1 ĐÃ TRIỂN KHAI (2026-09-21; FE chưa kiểm thử trên trình duyệt). GĐ2 ĐÃ LẬP KẾ HOẠCH (2026-09-20), CHƯA TRIỂN KHAI.** **GĐ3 (LLM trích yêu cầu từ tin) mới ở mức quyết định dự kiến, CHƯA có PLAN chi tiết** — cố ý hoãn tới khi có số liệu đánh giá của GĐ2, vì chấm điểm GĐ3 dựa trên cấu hình cuối cùng của GĐ2 (trọng số, `lo/hi`, mẫu văn bản embed).

**Quyết định:**

1. **Một hàm chấm điểm thuần, ba cấu hình.** `ScoringJobMatcher(weights).match(MatchInput) → MatchResult` là hàm đồng bộ, không chạm DB/mạng. `RULE` / `EMBEDDING_ONLY` / `HYBRID` chỉ là ba bảng trọng số khác nhau (`job-matching.config.ts`, có `version`), không phải ba matcher. Nhờ vậy test đơn vị không cần DB, script đánh giá dùng đúng code của service thật, và hướng A3 (xếp hạng ứng viên) tái dùng nguyên vẹn.
2. **Phân công theo thế mạnh của từng kỹ thuật** (luận điểm học thuật, không chỉ là chi tiết cài đặt): luật xử lý phần **định lượng** (kỹ năng, số năm) — giải thích được từng điểm; embedding bổ sung **ngữ nghĩa** — chạy local; LLM chỉ dùng chỗ máy không đọc được **văn bản tự do** (yêu cầu của tin) và luôn có **Employer xác nhận**. GĐ1 là baseline để GĐ2 có cái so sánh; "embedding không tốt hơn luật" vẫn là kết quả hợp lệ.
3. **Điểm là gợi ý, không phải quyết định:** không đổi `ApplicationStatus`, không ẩn/loại ứng viên, không sắp xếp danh sách đơn theo điểm; API luôn trả kèm bằng chứng (khớp/thiếu, thành phần, `weightsVersion`, `confidence`). Thiếu dữ liệu làm giảm **độ tin cậy**, không trừ điểm ("unknown ≠ 0"): thành phần không áp dụng bị loại và trọng số chia lại. (Xem mục 9 — vế "không sắp xếp danh sách đơn theo điểm" chỉ áp dụng cho **thứ tự mặc định do hệ thống tự chọn**, không cấm Employer chủ động chọn sắp xếp.)
4. **Vị trí port khác phác thảo ban đầu của Phase 11:** `shared/ports/JobMatcher.ts` (và `EmbeddingProvider.ts` ở GĐ2), adapter ở `infrastructure/`, logic ở `modules/job-matching/` — đúng chỗ repo đang đặt `CvExtractor.ts`/`CatalogMatchVerifier.ts`, thay vì `modules/ai/` như sơ đồ gốc của Phase 11. Phase 11 nên đọc theo quyết định này.
5. **Quyết định dữ liệu (D1–D5):** `CandidateSkill.yearsOfExperience = 0` nghĩa là *chưa khai*, không migrate cột nullable; GĐ1 dùng **tổng thời gian làm việc** từ `WorkExperience` (hợp các khoảng, chồng lấp tính một lần) — **hạn chế đã biết và chấp nhận:** chưa xét công việc có liên quan tới tin hay không, GĐ3 sửa bằng số năm theo từng kỹ năng; thành phố/`jobType`/ngành/giới tính/ngày sinh/tên trường **không vào điểm** và **không vào văn bản embed** (tránh thiên lệch, đồng thời `WorkExperience` không có liên kết kỹ năng nên không thể tự suy ra độ liên quan); điểm Employer thấy tính theo hồ sơ hiện tại (không snapshot lúc nộp).
6. **Embedding (GĐ2):** dùng lại đúng model đang chạy cho Skill qua adapter uỷ quyền `SkillEmbeddingService.embed` (không nạp model ~465MB lần hai, không sửa module `skills`); vector lưu ở **bảng riêng** `candidate_embeddings`/`job_post_embeddings` (cột `vector(384)`, pgvector đã bật từ AD-9), tính **lười theo hash nội dung** (`sha256(templateVersion|modelId|text)`) — không dirty flag, không cron, không index vector (chỉ so một cặp mỗi lần). Thiếu vector/model lỗi ⇒ điểm rơi về `rule-v1` và ghi đúng `weightsVersion`, không âm thầm chạy `hybrid` với trọng số bị lệch.
7. **Quy trình đánh giá chặn "chỉnh tham số trên dữ liệu khoe kết quả":** bộ nhãn ~30–50 cặp chia dev/test **cố định trong file**; `lo/hi` của chuẩn hoá cosine, ngưỡng nhãn và lưới trọng số chỉ chỉnh trên dev; test chỉ để báo cáo. **Quy tắc đổi mặc định `JOB_MATCHER_MODE` sang `hybrid` chốt trước khi có số** (xem PLAN backend GĐ2). Cỡ mẫu nhỏ ⇒ chỉ mang tính chỉ báo, phải nói rõ trong báo cáo.
8. **GĐ3 (dự kiến):** thêm `JobPost.requirementsConfirmed Json?` + `requirementsConfirmedAt`; `JobPostSkill` vẫn là nguồn sự thật của kỹ năng (LLM chỉ đề xuất `importance`), JSON chỉ chứa phần chưa có chỗ trong schema; bản nháp của LLM **không lưu DB** (giữ ở FE + cache Redis theo hash văn bản), chỉ ghi khi Employer bấm "Áp dụng"; AI không bao giờ tự ghi đè dữ liệu nghiệp vụ. Chỉ gửi nội dung **tin tuyển dụng** (công khai) tới LLM ngoài, **không** gửi dữ liệu cá nhân Candidate. Chi tiết sẽ nằm ở PLAN GĐ3 khi được viết.
9. **A3 — Xếp hạng ứng viên (mở rộng, chốt 2026-09-27):** hướng A3 (đứng riêng) bị bỏ vì trùng giá trị với A2; giữ lại đúng một việc: cho Employer **chủ động** chọn sắp xếp danh sách đơn theo `ApplicationMatchSummary.score` (tie-break: đơn có `coverLetter` xếp trước khi điểm bằng nhau) bên cạnh thứ tự mặc định "Mới nhất" (không đổi). Không đổi `ApplicationStatus`, không ẩn/loại đơn, **không thêm endpoint hay migration** — `score` và `coverLetter` đã có sẵn ở 2 endpoint hiện có (`GET .../application-matches`, `GET .../applications`), toàn bộ xử lý ở FE. Không làm vòng đánh giá số liệu riêng cho phần sort này (khác GĐ2, vì đây chỉ là sắp xếp một danh sách đã có điểm, không phải mô hình chấm điểm mới). Kế hoạch: `docs/05-frontend/phases/candidate-ranker/PLAN.md` (không có PLAN backend vì không đổi code backend).

**Lý do:** tách rõ "cái nào máy tính chắc chắn được" (luật) khỏi "cái cần ngữ nghĩa" (embedding) và "cái cần đọc hiểu văn bản" (LLM) để mỗi giai đoạn tự chạy và demo được, có thể dừng ở bất kỳ giai đoạn nào mà vẫn có sản phẩm nguyên vẹn — và để việc thêm AI có **số liệu so sánh** thay vì chỉ khẳng định là tốt hơn.

**Ảnh hưởng (GĐ1–2):** `schema.prisma` (enum `SkillImportance`; `JobPostSkill.importance`; `JobPost.minExperienceYears`; GĐ2: 2 bảng embedding + 2 quan hệ ngược — cần migration, **viết tay và xin xác nhận trước khi áp Neon**); module mới `apps/server/src/modules/job-matching/`; port `JobMatcher.ts`/`EmbeddingProvider.ts` + adapter `skill-embedding-provider.ts`; `job-posts` (DTO/service/repository/mapper nhận `preferredSkillIds`, `minExperienceYears`; `setSkills` nhận `importance`); `shared/config/env.ts` (`JOB_MATCHER_MODE`, `MATCH_EMBEDDING_TEMPLATE_VERSION`); `main.ts` (mount `jobMatchingRouter` **sau** `skillsRouter`); `packages/shared-types`; frontend: `hooks/useJobMatch.ts`, `JobMatchCard`, `MatchScoreBadge`, `SkillMultiSelect` (prop tuỳ chọn), `JobPostForm`, `app/jobs/[id]/page.tsx`, 2 trang đơn của Employer. **Không sửa** `applications`, `candidates`, `skills`.

## AD-14 — Trợ lý hồ sơ Candidate (gộp A1 + A4 + B2): tái dùng hạ tầng Job Matcher, LLM chỉ diễn đạt

**Ngày:** 2026-09-27, cập nhật 2026-09-28 (tách "Việc làm phù hợp" thành năng lực độc lập ở `job-matching`, không dùng LLM; thêm ngưỡng điểm và các trạng thái rỗng). **Phase liên quan:** không thuộc phase đánh số — đi sau AD-13, tái dùng `ScoringJobMatcher`/`MatchEmbeddingService` của Job Matcher (A2) và chuỗi fallback LLM của CV-extraction. Kế hoạch chi tiết: `docs/06-backend/candidate-insights/PLAN.md`, `docs/05-frontend/phases/candidate-insights/PLAN.md`. Bản nháp lập luận đầy đủ: `docs/temp/AI_A1_A3_A4_B2_B3_MERGE_NOTES.md` (không commit).

> **Trạng thái: MỚI LẬP KẾ HOẠCH (2026-09-28, đã cập nhật lần 1), CHƯA TRIỂN KHAI.**

**Quyết định:**

1. **3 hướng gốc tách thành 2 phần rõ rệt, không gộp chung vào một nút bấm duy nhất:**
   - A1 (CV Analyzer) + A4 (CV Improver) → tính năng **"Phân tích hồ sơ"** (Candidate chủ động bấm, dùng LLM, có hạn mức/ngày): trả `completenessScore` (rule, tái dùng cờ `completeness` ở `candidate-match-profile.loader.ts`), `strengths[]` (LLM), `suggestions[]` (LLM — gồm cả góp ý cách viết và insight lệch ngành có bằng chứng; không có field `suggestedIndustry` riêng).
   - B2 (Job Recommendation) → trang **"Việc làm phù hợp"** độc lập (không dùng LLM, không hạn mức, tính "live" mỗi lần mở trang) — xem mục 2–3.
   - `suggestions[]` của "Phân tích hồ sơ" vẫn tái dùng kết quả của "Việc làm phù hợp" để tổng hợp gợi ý thiếu-kỹ-năng, nhưng **2 tính năng không phụ thuộc thứ tự nhau** — Candidate mở cái nào trước cũng được.
2. **"Tìm top-N tin phù hợp với 1 hồ sơ" là năng lực dùng chung, đặt ở module `job-matching`** (không phải `candidate-insights`, vì không cần LLM) — đối xứng với năng lực đã có "tìm điểm của N hồ sơ với 1 tin" (phục vụ Employer). Gồm: (A) SQL lọc thô (`PUBLISHED`, gần đây, cùng `industry`/`jobType`) còn ~30–50 tin — **nếu dưới 10 tin thì nới lỏng bỏ điều kiện `industry`/`jobType`, chạy lại một lần** (không cascade nhiều tầng, không phải lỗi ứng viên); (B) chấm `RULE_WEIGHTS_V1` toàn bộ, lấy top ~20, tinh chỉnh bằng `HYBRID_WEIGHTS_V2` (cần thêm method đối xứng `similarityForJobs`/`cosinesForCandidate` ở `MatchEmbeddingService`/`MatchEmbeddingRepository`, cùng bảng vector đã có, không thêm bảng mới); (C) lọc bỏ tin có điểm dưới ngưỡng `MIN_RECOMMENDATION_SCORE = 20`, lấy tối đa 10 tin còn lại — **không phân trang**, có thể trả về ít hơn 10 nếu không đủ tin đạt ngưỡng (không độn tin không liên quan cho đủ số).
3. **Hai nơi dùng chung năng lực ở mục 2, độc lập nhau, không ràng buộc thứ tự:**
   - `GET /candidate/job-recommendations` (thuộc `job-matching`) — trang "Việc làm phù hợp", **không LLM, không rate-limit**, tính lại mỗi lần gọi (không cache danh sách kết quả, vì tin có thể đóng/hết hạn bất kỳ lúc nào).
   - `candidate-insights.service.ts` — gọi lại đúng hàm ở mục 2 để lấy `topJobPostIds` + thống kê thiếu-kỹ-năng, làm input cho LLM.
4. **3 trạng thái "không có kết quả mạnh" phải phân biệt, không dùng chung 1 thông báo:** (a) `INSUFFICIENT_PROFILE` (chưa có kỹ năng nào) → CTA "thêm kỹ năng vào hồ sơ"; (b) có điểm nhưng không tin nào ≥ 20% → CTA khác ("chưa có tin đủ phù hợp lúc này, thử bổ sung kỹ năng/kinh nghiệm") — **không** dùng lại câu của (a) vì nguyên nhân khác nhau (hồ sơ có dữ liệu, chỉ là chưa đủ mạnh); (c) pool sau lọc SQL còn dưới 10 tin trước khi chấm điểm → xử lý bằng nới lỏng ở mục 2(A), không hiển thị thành trạng thái riêng cho người dùng.
5. **Cold-start không cần xử lý đặc biệt:** lần đầu Candidate vào trang mà chưa có vector embedding nào (chưa từng xem tin, chưa từng phân tích hồ sơ) — bước chấm rule (mục 2B) đã đủ để ra kết quả đầy đủ ngay lập tức; phần hybrid tự bổ sung dần theo đúng cơ chế `maxNew`/tự "trả nợ" của `MatchEmbeddingService` (đã có từ Job Matcher GĐ2) — không thêm cron/trigger làm nóng trước lúc lưu hồ sơ.
6. **Lưu kết quả LLM persistent** (không đổi): bảng `candidate_profile_insights` chỉ lưu đầu ra của "Phân tích hồ sơ" (`completenessScore`/`strengths`/`suggestions`) — **không** lưu danh sách của "Việc làm phù hợp" (luôn tính live, xem mục 3).
7. **Hạn mức gọi LLM/ngày:** chỉ áp cho `POST /candidate/profile/insights` — tái dùng **giá trị** `REQUIREMENT_EXTRACTION_DAILY_LIMIT_PER_USER` (=20) nhưng đếm ở namespace Redis riêng, không cộng dồn với Job Matcher GĐ3. **Không áp giới hạn nào cho `GET /candidate/job-recommendations`** (không LLM nên không có gì để giới hạn).
8. **Module `candidate-insights`** giờ chỉ còn giữ phần LLM + lưu trữ + rate-limit; phần SQL lọc thô + chấm điểm tin (mục 2) sở hữu hẳn bởi `job-matching` — điều chỉnh so với bản đầu (lúc đó dự tính đặt SQL lọc thô ngay trong `candidate-insights.repository.ts`).
9. **LLM chỉ dùng để diễn đạt** (không đổi), không tự quyết định hay ghi dữ liệu nghiệp vụ, không tự sửa hồ sơ Candidate, dùng chung chuỗi fallback Gemini → Gemini dự phòng → OpenRouter đã có.

**Lý do:** tách "Việc làm phù hợp" khỏi "Phân tích hồ sơ" vì bản chất kỹ thuật khác hẳn nhau (rule+hybrid thuần vs. cần LLM) — gộp chung sẽ khiến một tính năng đáng lẽ miễn phí, xem bao nhiêu lần cũng được, bị giới hạn oan bởi hạn mức LLM của tính năng kia. Đặt năng lực chấm điểm ở `job-matching` (không nhân bản sang `candidate-insights`) giữ đúng nguyên tắc "một hàm chấm điểm, dùng lại ở mọi hướng" đã đặt ra từ AD-13.

**Ảnh hưởng:** `schema.prisma` (bảng mới `candidate_profile_insights` — viết tay migration, `prisma migrate diff`, xin xác nhận trước khi áp Neon); `apps/server/src/modules/job-matching/` (thêm service + repository cho năng lực ở mục 2, route `GET /candidate/job-recommendations`; thêm method đối xứng ở `match-embedding.service.ts`/`match-embedding.repository.ts`, additive); `apps/server/src/modules/candidate-insights/` (mới, chỉ còn phần LLM/lưu trữ/rate-limit); `shared/config/env.ts` (namespace Redis mới, không thêm biến ngưỡng mới); `packages/shared-types` (kiểu `ProfileInsight`, `JobRecommendation`); frontend: hook + component mới ở `/candidate/profile` (Phân tích hồ sơ) và trang mới "Việc làm phù hợp". Không sửa `candidates`, `cv`.

## AD-15 — Tìm & mời ứng viên chưa ứng tuyển (B3): opt-in bắt buộc, công khai hồ sơ khi bật (ẩn SĐT/email)

**Ngày:** 2026-09-27 · **Phase liên quan:** không thuộc phase đánh số — tái dùng hạ tầng Job Matcher (A2) theo chiều đã có (1 tin ↔ N hồ sơ), module Notification (Phase 10) và `node-cron` (mẫu `job-post-expiry.job.ts`). Kế hoạch chi tiết: `docs/06-backend/candidate-outreach/PLAN.md`, `docs/05-frontend/phases/candidate-outreach/PLAN.md`. Bản nháp lập luận đầy đủ (đối chiếu TopCV/ITviec): `docs/temp/AI_A1_A3_A4_B2_B3_MERGE_NOTES.md` (không commit).

> **Trạng thái: ĐÃ LẬP KẾ HOẠCH (2026-09-27), SỬA 2026-09-28 (mục 3, 5, 6 — bỏ ẩn danh, hạn mức theo công ty; thêm mục 8 — tách "Gợi ý"/"Đã mời", lưu điểm lúc mời), ĐANG TRIỂN KHAI.**

**Quyết định:**

1. **Opt-in mặc định tắt, không được suy diễn**: `Candidate.isOpenToOutreach Boolean @default(false)` — Employer chỉ tìm thấy/mời được Candidate đã tự bật cờ này ở `/profile`. Đây là điều kiện bắt buộc, không phải tuỳ chọn.
2. **Tìm ứng viên — cùng khuôn 2 giai đoạn với AD-14 mục 2, đổi chiều**: (A) SQL lọc thô — `isOpenToOutreach = true`, chưa ứng tuyển tin đó, chưa có lời mời `PENDING`/`ACCEPTED`/`DECLINED` cho đúng cặp (candidate, tin) (sửa 2026-09-28 theo mục 8), có giao ít nhất một kỹ năng với tin — còn ~30–50 người; (B) xếp hạng bằng `ScoringJobMatcher(HYBRID_WEIGHTS_V2)` + `MatchEmbeddingService.similarityForCandidates(job, candidates[], maxNew)` **đã có sẵn** (đúng chiều 1 tin ↔ N hồ sơ, không cần method mới) — lấy top 10.
3. **(Sửa 2026-09-28) Bật cờ = công khai hồ sơ cho NTD, luôn ẩn liên hệ**: bật `isOpenToOutreach` nghĩa là "cho phép NTD tìm thấy và xem hồ sơ của tôi" — NTD thấy tên, ảnh, học vấn, kỹ năng, kinh nghiệm và mở được trang hồ sơ (`getEmployerCandidateProfile` mở rộng điều kiện truy cập: đã ứng tuyển **hoặc** có lời mời `ACCEPTED` **hoặc** đang bật cờ); `phone` luôn ẩn nếu chưa ứng tuyển, `email` chỉ hiện khi đã ứng tuyển hoặc đã Accept. ~~Ẩn danh tới khi Accept~~ bị bỏ vì: phải trả `candidateId` thật để gửi lời mời, trong khi `MessagingService.createConversation` cho NTD tạo hội thoại với `candidateId` bất kỳ cho tin của mình và DTO hội thoại trả `email`/`avatarUrl` ⇒ ẩn danh bị vượt qua dễ dàng; vá đúng tốn công không tương xứng với khoá luận. Ẩn danh dời sang "Hướng phát triển".
4. **Lời mời có vòng đời, hết hạn 14 ngày**: bảng mới `CandidateOutreachInvitation` (`employerId`/`jobPostId`/`candidateId`, `status`: `PENDING`/`ACCEPTED`/`DECLINED`/`EXPIRED`, `createdAt`, `expiresAt`, `respondedAt`); sweep hết hạn bằng `node-cron` cùng lịch với `job-post-expiry.job.ts`. Không cho tạo lời mời mới nếu đã có lời mời `PENDING` cho cùng cặp (candidate, tin).
5. **Rate-limit gửi lời mời theo gói Subscription, tính chung cho cả công ty** (sửa 2026-09-28 — khoá theo `companyId` giống cách đếm hạn mức đăng tin, không theo từng Employer; bảng lời mời có thêm `companyId`): thêm `SubscriptionPlan.outreachInvitationDailyQuota Int?`; công ty chưa có gói/hết hạn dùng ngưỡng mặc định thấp cố định trong code (không phải `null` = không giới hạn). Đây là điểm khác biệt duy nhất so với bản nháp gốc — chọn nhánh này cần thêm cột ở `SubscriptionPlan`, không chỉ 2 migration như bản nháp ước tính ban đầu.
6. **Accept tạo hội thoại bằng cách tái dùng nguyên `MessagingService.createConversation`** (sửa 2026-09-28: gọi theo luồng Candidate — `userId` của ứng viên, `role = "CANDIDATE"` — vì người bấm Accept là ứng viên) — hàm này đã không kiểm tra "đã ứng tuyển chưa" nên dùng lại được ngay, không sửa module `messaging`.
7. **Quy tắc nghiệp vụ (chốt 2026-09-28)**: công ty `BLOCKED` không được tìm/mời, công ty trial dùng hạn mức mặc định; chỉ tìm cho tin `PUBLISHED`; tin hết hạn/bị gỡ ⇒ lời mời `PENDING` của tin chuyển `EXPIRED`; đã `DECLINED` thì không mời lại cùng tin (chỉ `EXPIRED` mới mời lại); Candidate tắt cờ ⇒ lời mời đang chờ vẫn giữ nhưng không còn xuất hiện trong kết quả tìm. Chi tiết: Q1–Q5 trong PLAN backend.
8. **(2026-09-28) Tách "Gợi ý"/"Đã mời" và lưu điểm lúc gửi lời mời**: kết quả tìm (mục 2) chỉ gồm người chưa bị chặn mời; lời mời đã gửi xem ở danh sách "Đã mời" theo từng tin, không chấm lại hybrid. Lời mời lưu `matchScore` + `matchWeightsVersion` do server tự chấm lại riêng ứng viên đó lúc mời (không nhận từ client) — là ảnh chụp "điểm lúc gửi", không phải điểm hiện tại; chấm lỗi thì vẫn mời, điểm để trống. Cần 1 migration bổ sung (2 cột nullable). Dữ liệu này cho phép đo tỉ lệ Accept theo khoảng điểm trong báo cáo.
9. **Module mới `apps/server/src/modules/candidate-outreach/`**; thêm 2 giá trị `NotificationType`: nhận lời mời (Candidate) và lời mời được phản hồi (Employer) — dùng lại `notification-templates.ts`/`notification.types.ts`, không đổi cách render (FE không cần đổi gì, chỉ hiển thị `title`/`body`/`link` như mọi loại khác).

**Lý do:** giá trị của B3 (Employer chủ động tiếp cận nhân tài) chỉ chấp nhận được về mặt đạo đức/pháp lý nếu Candidate hoàn toàn kiểm soát việc có bị tìm thấy hay không — mô phỏng đúng cơ chế đã kiểm chứng ở TopCV/ITviec (opt-in hiển thị + lời mời có Accept/Decline) thay vì Employer tự tạo hội thoại thẳng với người lạ.

**Ảnh hưởng:** `schema.prisma` (`Candidate.isOpenToOutreach`, bảng mới `CandidateOutreachInvitation`, `SubscriptionPlan.outreachInvitationDailyQuota`, thêm 2 giá trị `NotificationType` — viết tay migration, `prisma migrate diff`, xin xác nhận trước khi áp Neon); `apps/server/src/modules/candidate-outreach/` (mới); `notifications/notification.types.ts` + `templates/notification-templates.ts` (thêm 2 khoá, additive); `main.ts` (mount router mới + khởi động cron mới); frontend: trang tìm ứng viên (Employer), trang riêng `/job-invitations` "Lời mời ứng tuyển" + toggle trong `/profile` (Candidate — chốt trang riêng 2026-09-28). Không sửa `applications`, `messaging`, `subscriptions`. **Có sửa** `candidates` (sửa 2026-09-28): mở rộng quyền `getEmployerCandidateProfile` theo mục 3 và trả thêm `isOpenToOutreach` trong hồ sơ của chính ứng viên.

## AD-16 — Dashboard Employer & Admin: module `dashboard` chỉ đọc, module `audit-log`, `dedupeKey` cho thông báo, quy ước phễu

**Ngày:** 2026-09-29 · **Phase liên quan:** không thuộc phase đánh số — dùng lại hạ tầng Notification (Phase 10), `node-cron` (mẫu `job-post-expiry.job.ts`), `JobPostsService`, `CandidateOutreachService`, `SubscriptionsService`. Kế hoạch chi tiết: `docs/06-backend/dashboard-employer-admin/PLAN.md`, `docs/05-frontend/phases/dashboard-employer-admin/PLAN.md`. Các lựa chọn D1–D11 đã được chủ dự án đồng ý ngày 2026-09-29.

> **Trạng thái: ĐÃ LẬP KẾ HOẠCH và ĐƯỢC DUYỆT (2026-09-29), ĐANG TRIỂN KHAI: backend bước 0–4 xong (M1 đã áp lên Neon); bước 5 (Interview, M2, kèm D12–D13 duyệt 2026-09-29, mục 10–11) xong phần code, migration M2 chưa áp lên Neon; frontend chưa làm.**

> **Cập nhật 2026-11-04 (dashboard Employer bản 2, `docs/05-frontend/phases/dashboard-v2/PLAN.md`):** phía Employer bỏ luồng "việc cần làm" thao tác tại chỗ (`GET /employer/dashboard/tasks`) và phễu (`analytics.funnel`, `firstResponse`); dashboard Employer giờ chỉ là điểm chuyển trang, việc đang chờ hiện bằng số trên 4 thẻ. Mục 6 (quy ước phễu) không còn API nào dùng; bảng `application_status_history` vẫn ghi theo mục 3. Phần nói về "việc cần làm" ở mục 5 nay chỉ còn đúng với dashboard Admin. Các nguyên tắc còn lại (module `dashboard` chỉ đọc, đọc qua service của module chủ) giữ nguyên.

> **Cập nhật 2026-11-15 (dashboard Admin bản D2, `docs/05-frontend/phases/dashboard-v2/PLAN.md`):** dashboard Admin cũng bỏ thao tác tại chỗ. Bàn duyệt (duyệt tin, xác minh công ty, duyệt danh mục) và `GET /admin/dashboard/tasks` đã gỡ; ba thẻ hàng chờ dẫn sang trang quản lý. Từ nay cả hai dashboard chỉ là điểm nhìn tổng quan và điểm chuyển trang: câu "thao tác tại chỗ … gọi lại API hiện có" ở mục 1 và phần "việc cần làm" ở mục 5 không còn màn hình nào dùng; việc đang chờ chỉ hiện bằng số (thẻ hàng chờ, số trên menu), tính từ trạng thái hiện tại, không lưu. Các nguyên tắc còn lại giữ nguyên.

**Quyết định:**

1. **Module `dashboard` chỉ đọc.** `apps/server/src/modules/dashboard/` gồm repository (SQL tổng hợp, `$queryRaw` cho nhóm theo ngày giờ Việt Nam), `employer-dashboard.service.ts`, `admin-dashboard.service.ts`, controller, routes, DTO. Module **không sở hữu tài nguyên nào và không ghi dữ liệu**; khi cần logic có sẵn thì gọi service của module chủ (`JobPostsService.ownStats/moderationStats`, `CandidateOutreachService.getDailyQuotaStatus`, `SubscriptionsService.getCompanySubscriptionAccess`, `MessagingService.getUnreadSummary`). Nhờ vậy không vi phạm quy tắc "không có module `admin` riêng" (`PROJECT_STRUCTURE.md` §5): đây là lớp truy vấn tổng hợp theo actor, không phải nơi đặt quyền Admin. Thao tác tại chỗ trên dashboard (đổi trạng thái hồ sơ, duyệt tin, xác minh công ty, duyệt danh mục) **gọi lại API hiện có** của module chủ, không có API thao tác riêng trong `dashboard`.
2. **Module `audit-log`** (`AuditLogService.record(entry, tx?)` + repository đọc theo trang) là dịch vụ dùng chéo, đăng ký ở `*.routes.ts` giống `notificationsService`. Bảng `audit_logs` lưu `summary` là câu tiếng Việt **đã render lúc ghi** (snapshot, giống `Notification`), `action` là hằng số trong `audit-log.actions.ts`. Không thay thế `job_post_moderation_actions` (giữ nguyên). `GET /admin/activity` do `audit-log` hoặc `dashboard` phục vụ, chỉ đọc. *(Cập nhật 2026-10-18: trang Nhật ký hoạt động, nhóm Bảo mật, chuyển dòng cũ sang bảng lưu trữ thay cho xoá và số liệu biểu đồ gộp theo giờ: xem AD-20.)*
3. **`ApplicationStatusHistory`, `JobPostDailyStat`, `AuditLog` ghi từ giờ trở đi** (D4). Hồ sơ hiện có được backfill đúng một dòng lịch sử ban đầu (`fromStatus = NULL`, `toStatus` = trạng thái hiện tại, `createdAt` = `applications.createdAt`, `actorId = NULL`) trong cùng file migration; `AuditLog` và `JobPostDailyStat` không backfill.
4. **`Notification.dedupeKey String? @unique`** để tác vụ quét định kỳ (tin/gói sắp hết hạn, nhắc lịch phỏng vấn) mỗi đối tượng chỉ báo một lần dù cron chạy lặp; gặp vi phạm unique thì bỏ qua. Định dạng (mỗi người nhận là một dòng nên khoá luôn kèm `userId`): `JOB_POST_EXPIRING:{jobPostId}:{userId}`, `SUBSCRIPTION_EXPIRING:{subscriptionId}:{userId}`, `INTERVIEW_REMINDER:{interviewId}:{userId}:{scheduledAt epoch ms}` (kèm giờ hẹn để lịch bị dời sau khi đã nhắc vẫn được nhắc lại). Cron chạy 08:00 hằng ngày múi giờ `Asia/Ho_Chi_Minh`.
5. **Hai luồng thông báo (D3).** *Thông báo* (đã xảy ra) lưu ở `notifications`, phân nhóm bằng ánh xạ `type → nhóm` trong code (`notification-groups.ts`), không thêm cột nhóm. *Việc cần làm* (đang chờ xử lý) tính trực tiếp từ trạng thái hiện tại, không lưu, để không lệch dữ liệu gốc. Email (qua outbox có sẵn) chỉ cho lịch phỏng vấn và gói sắp hết hạn.
6. **Quy ước phễu tuyển dụng.** Hồ sơ "đã đạt bước X" khi có dòng history với `toStatus = X` **hoặc** trạng thái hiện tại nằm ở/sau bước X trên đường chính `PENDING → REVIEWING → SHORTLISTED → INTERVIEWING → ACCEPTED`. Hồ sơ cũ bị `REJECTED` (không có history chi tiết) chỉ được tính ở bước "Ứng tuyển"; giao diện ghi chú điều này. Dòng `fromStatus IS NULL` không được tính vào chỉ số thời gian xử lý.
7. **Doanh thu (D11)** = `SUM(amount)` của `Payment` có `status = COMPLETED`, nhóm theo `updatedAt` giờ Việt Nam; không thêm cột `paidAt`. **Nút 7/30/90 ngày (D10)** chỉ đổi các biểu đồ theo chuỗi thời gian và phễu; KPI có kỳ cố định ghi trong nhãn.
8. **Migration chia hai đợt.** M1 (`ApplicationStatusHistory`, `JobPostDailyStat`, `AuditLog`, `Notification.dedupeKey`, giá trị `NotificationType` mới, index thống kê, backfill) và M2 (`Interview`, `INTERVIEW_*`, `Company.verificationSubmittedAt`), để tách được `Interview` nếu cần thu gọn. Không dùng giá trị enum vừa `ADD VALUE` trong cùng migration. **Shadow DB phải là cơ sở dữ liệu tạm riêng, tuyệt đối không dùng `DATABASE_URL`** (Prisma reset shadow DB — đã làm mất dữ liệu Neon ngày 2026-09-28). Chỉ áp lên Neon thật bằng `db:deploy` sau khi chủ dự án đồng ý và đã chụp/sao lưu nhánh.
9. **Biểu đồ vẽ bằng SVG/CSS thuần, không thêm thư viện** (D1). Không thêm test runner (phải hỏi riêng nếu muốn).
10. **Module `interviews` và lên lịch hàng loạt (D12).** Module mới sở hữu bảng `interviews`; thao tác theo phạm vi công ty. Đặt lịch lần đầu cho hồ sơ `SHORTLISTED` chuyển sang `INTERVIEWING` trong cùng transaction (khoá dòng hồ sơ bằng `SELECT … FOR UPDATE`, ghi history). `POST /employer/interviews/batch` nhận tối đa 20 hồ sơ, kiểu `SEQUENTIAL` (chia khung giờ liên tiếp) hoặc `GROUP` (cùng giờ), **tất cả hoặc không** (409 kèm lỗi theo từng hồ sơ); mỗi ứng viên vẫn là một dòng `Interview` và một thông báo/email riêng. Trùng giờ chỉ cảnh báo ở giao diện. `ApplicationsService` huỷ các lịch sắp tới khi hồ sơ sang `REJECTED`/`ACCEPTED` (ghi qua `InterviewsRepository`, không gửi thêm thông báo).
11. **`Company.verificationSubmittedAt` (D13)** là mốc chờ của công ty chờ xác minh, ghi ở `EmployersService.createOrResubmitCompany`; thay `updatedAt` vốn bị đổi bởi thao tác không phải nộp hồ sơ. Gộp vào M2, backfill cho công ty `PENDING` từ `audit_logs` (`COMPANY_SUBMITTED`) hoặc `updatedAt`.

**Lý do:** dashboard cần số liệu xuyên nhiều module; nếu mỗi module tự đếm thì lặp SQL và lệch số giữa các màn hình, còn nếu đặt vào một module `admin` thì trái nguyên tắc đã chốt ở AD-6/§5. Một module chỉ đọc gọi lại service chủ giữ được ranh giới sở hữu dữ liệu. Ba bảng lịch sử/thống kê là bắt buộc vì `viewCount` và `status` hiện chỉ là giá trị cuối, không dựng được phễu hay xu hướng theo ngày; `dedupeKey` là cách nhỏ nhất để cron quét hằng ngày không lặp thông báo.

**Ảnh hưởng:** `schema.prisma` và hai migration (viết bằng `prisma migrate diff` giữa hai datamodel + kiểm chứng trên shadow DB tạm); module mới `dashboard` và `audit-log`; `applications` (bọc transaction ở `createApplication`/`cancelApplication`, ghi history, thêm `APPLICATION_RECEIVED`), `job-posts` (upsert `JobPostDailyStat` ở `getPublicDetail`, ghi `AuditLog`), `companies`, `employers`, `catalog`/`skills`/`education-catalog`, `payments` (ghi `AuditLog`, thông báo Admin); `notifications` (nhóm, tham số `group`, đếm theo nhóm, loại mới + template); `candidate-outreach` (tách `getDailyQuotaStatus` thành method public); hai cron mới (`job-post-expiring-notice`, `subscription-expiring-notice`); `packages/shared-types`; `main.ts` (mount router, khởi động cron). Frontend theo `docs/05-frontend/phases/dashboard-employer-admin/PLAN.md`.

## AD-17 — Khoá tài khoản có hiệu lực ngay (Redis), mã lỗi trong response HTTP, module `support`

**Ngày:** 2026-10-07 · **Phase liên quan:** không thuộc phase đánh số — dùng lại `TokenBlacklist` (Phase 2), Socket.IO (Phase 9), `notify()`/outbox (Phase 10, AD-8), `audit-log` (AD-16). Kế hoạch chi tiết: `docs/06-backend/admin-users-support/PLAN.md`, `docs/05-frontend/phases/admin-users-support/PLAN.md`. Câu hỏi đã chốt: `docs/temp/ADMIN_USERS_AND_SIMILAR_JOBS_DECISIONS.md` (chủ dự án chấp nhận toàn bộ khuyến nghị ngày 2026-10-07).

> **Trạng thái: ĐÃ DUYỆT (2026-10-07, gồm P1–P4). Đang triển khai: backend B0–B7 xong, còn frontend.**

**Quyết định:**

1. **Trạng thái khoá được kiểm ở mỗi request.** Port `AccountSuspensionStore` (adapter Redis, khoá `user-suspended:{userId}`, không TTL) được `authenticate` và handshake Socket.IO kiểm sau bước blacklist `jti`. Khoá thì ghi khoá Redis và ngắt mọi socket của user (`RealtimeNotifier.disconnectUser`); mở khoá thì xoá khoá. Ghi Redis **sau** khi transaction commit. DB vẫn là nguồn sự thật: `refresh()` và đăng nhập tiếp tục kiểm `User.status`. Mất khoá Redis thì kẽ hở tối đa vẫn là thời hạn access token (15 phút).
2. **Response lỗi HTTP mang `code`.** `errorHandler` trả thêm `AppError.code` (nếu có), `ApiResponse` có `code?: string`, `ApiError` ở frontend có `code`. Frontend phân nhánh theo mã (ví dụ `ACCOUNT_SUSPENDED`), không so chuỗi thông báo.
3. **Quản lý người dùng nằm trong module `users`** (route `/admin/users*` có `authorize("ADMIN")`), không tạo module `admin` (`PROJECT_STRUCTURE.md` §5). Khoá/mở khoá ghi `AuditLog` (`USER_SUSPENDED`/`USER_REACTIVATED`, `entityType = "User"`, lý do trong `metadata.reason`) và gọi `notify()` trong cùng transaction.
4. **Module `support` riêng** cho trang hỗ trợ (bản A: `POST /support/contact` công khai, giới hạn theo IP + email, gửi tới mọi Admin bằng `notifyMany`). Bản B/C chỉ thêm bảng vào module này.
5. **`NotificationType` thêm `ACCOUNT_SUSPENDED`, `ACCOUNT_REACTIVATED`, `SUPPORT_CONTACT_RECEIVED`** trong một migration chỉ gồm `ALTER TYPE ... ADD VALUE`. Kiểm chứng bằng shadow DB tạm riêng (không bao giờ dùng `DATABASE_URL`, xem AD-16 mục 8), áp Neon bằng `db:deploy` sau khi chủ dự án đồng ý. Nhóm thông báo mới `ACCOUNT`. *(Thực tế 2026-10-07: máy không có shadow DB tạm, nên kiểm bằng `prisma migrate diff` giữa schema HEAD và schema mới, không kết nối DB; đã áp Neon sau khi chủ dự án đồng ý.)*
6. **Đăng nhập Google chỉ tin email khi Google đã xác thực, và không giữ mật khẩu chưa xác thực** (bổ sung 2026-10-07, sau B5).
   - `GoogleAuthClient` từ chối token có `email_verified !== true`: 401, mã `GOOGLE_EMAIL_UNVERIFIED`.
   - G1: liên kết Google vào tài khoản `PENDING_VERIFICATION` thì kích hoạt (`ACTIVE`, `emailVerifiedAt`) **và xoá `passwordHash`**, trong một câu cập nhật có điều kiện trạng thái (`UserRepository.linkGoogleToUnverified`).
   - Tài khoản `ACTIVE` liên kết Google vẫn giữ mật khẩu. `SUSPENDED` chỉ liên kết, vẫn bị chặn 403.
   - Lý do: chống chiếm tài khoản trước. Kẻ xấu đăng ký trước bằng email nạn nhân (không có OTP nên kẹt ở `PENDING_VERIFICATION`). Nếu G1 kích hoạt mà giữ mật khẩu, kẻ xấu đăng nhập được ngay khi nạn nhân dùng Google. Firebase Auth xử lý tương tự.
   - Hệ quả: người dùng đó chỉ đăng nhập được bằng Google, giống người đăng ký bằng Google từ đầu. Hộp thoại xác nhận liên kết để sau, cùng đợt với trang hỗ trợ bản B (`docs/01-project/FEATURE_BACKLOG.md`).
7. **Lấy đúng IP khách khi đi qua gateway Nginx** (bổ sung 2026-10-07, sau B7, chủ dự án đồng ý).
   - Vấn đề: Nginx không gửi IP khách và Express không tin proxy, nên `req.ip` là IP của Nginx với mọi khách. Mọi giới hạn theo IP (`/support/contact`, OTP) thành giới hạn chung toàn hệ thống; `vnp_IpAddr` của VNPay cũng sai.
   - Nginx (`infra/nginx/nginx.conf`, mọi `location /api`): `proxy_set_header X-Forwarded-For $remote_addr;` — **ghi đè**, không nối (`$proxy_add_x_forwarded_for`), để giá trị `X-Forwarded-For` khách tự gửi lên bị bỏ ở gateway.
   - Express (`main.ts`): `app.set("trust proxy", ["loopback", "uniquelocal"])` — chỉ tin header khi kết nối đến từ loopback/mạng nội bộ (Nginx trong Docker), không dùng `true` hay đếm số hop. Khách gọi thẳng cổng 4000 từ Internet không giả được IP.
   - Giới hạn còn lại: ai gọi thẳng cổng 4000 từ mạng nội bộ vẫn tự đặt được `X-Forwarded-For`. Khi triển khai thật chỉ mở cổng của Nginx.
   - Giới hạn OTP theo IP (1000/giờ) giữ nguyên; hạ xuống là quyết định riêng.

**Lý do:** JWT không trạng thái nên khoá trong DB không thu hồi được access token đang còn hạn. Kiểm DB ở mỗi request thì tốn thêm một truy vấn; một khoá Redis (hạ tầng sẵn có, cùng mẫu blacklist) là cách rẻ nhất để chặn ngay. Mã lỗi máy đọc được đã có ở `AppError` và kênh socket nhưng bị bỏ ở HTTP; bổ sung chung một lần thay vì để từng màn hình so chuỗi tiếng Anh.

**Ảnh hưởng:** `shared/middleware/authenticate.ts`, `shared/middleware/errorHandler.ts`, `infrastructure/socket/index.ts`, `shared/ports/` (port mới + `RealtimeNotifier.disconnectUser`), `container.ts`, `modules/users`, `modules/auth` (mã lỗi; sửa liên kết Google cho tài khoản chưa xác thực), `infrastructure/google-auth-client.ts` (`email_verified`), `modules/audit-log` (hành động + truy vấn bản ghi mới nhất theo đối tượng), `modules/notifications` (3 loại, template, nhóm), module mới `support`, `main.ts` (kèm `trust proxy`), `infra/nginx/nginx.conf` (`X-Forwarded-For`), `packages/shared-types`, `schema.prisma` + 1 migration. Frontend: `lib/api-client.ts`, `LoginForm`, `/admin/users`, `/support`, map thông báo.

## AD-18 — Thu hồi mọi phiên của một người dùng: mốc `sessionsRevokedAt` (DB) + khoá Redis sống bằng access token

**Ngày:** 2026-10-07 · **Phase liên quan:** không thuộc phase đánh số — Mở rộng 1 của quản lý người dùng (sau AD-17). Kế hoạch: `docs/06-backend/admin-users-ext1/PLAN.md`, `docs/05-frontend/phases/admin-users-ext1/PLAN.md`.

> **Trạng thái: ĐÃ DUYỆT (2026-10-07).** Chủ dự án chọn cách "DB + Redis" và duyệt plan Mở rộng 1.

**Bối cảnh:** JWT không lưu trạng thái, refresh token cũng không được lưu ở server (AD-2), nên không có danh sách phiên để xoá. Blacklist theo `jti` chỉ thu hồi được token mà server đang cầm (lúc đăng xuất). Cờ khoá của AD-17 chặn theo người nhưng là khoá vĩnh viễn, không dùng được cho "đăng xuất mọi nơi rồi cho đăng nhập lại".

**Quyết định:**

1. **Mốc thời gian theo người dùng.** Cột `User.sessionsRevokedAt DateTime?` là nguồn sự thật. Mọi token (access lẫn refresh) có `iat <= mốc` (tính bằng giây) bị từ chối với 401, mã `SESSION_REVOKED`.
2. **Ai đọc ở đâu:**
   - `refresh()` so `iat` của refresh token với cột DB, trong truy vấn user đã có sẵn (kiểm `status`), không thêm truy vấn.
   - `authenticate` và handshake Socket.IO đọc khoá Redis `sessions-revoked-at:{userId}` (port `SessionRevocationStore`), không đọc DB.
3. **Khoá Redis có TTL = `JWT_ACCESS_EXPIRY`**, không phải thời hạn refresh token. Sau khoảng đó mọi access token cấp trước mốc đã tự hết hạn; refresh token cũ thì luôn bị DB chặn. Thiếu khoá Redis nghĩa là không còn gì cần chặn, nên `authenticate` không hỏi lại DB.
4. **Thứ tự ghi:** cột DB trong transaction của thao tác (cùng `AuditLog` nếu có); sau commit mới ghi Redis và ngắt socket (`RealtimeNotifier.disconnectUser`), giống AD-17 mục 1. Redis lỗi chỉ log: kẽ hở tối đa là thời hạn access token.
5. **Ai kích hoạt:** Admin (nút "Buộc đăng xuất", chỉ với tài khoản `ACTIVE`, ghi `AuditLog USER_SESSIONS_REVOKED`) và người dùng tự đặt lại mật khẩu (`resetPassword`, cùng transaction với đổi mật khẩu). Đổi mật khẩu từ trang Cài đặt cũng đi qua `resetPassword` (dùng luồng OTP, quyết định E9), nên không có đường đổi mật khẩu nào bỏ qua bước thu hồi. Logic gói trong `SessionRevocationService` (module `auth`, đăng ký ở `container.ts`).
6. **Thời hạn token được kiểm định dạng lúc khởi động** (`durationToSeconds`), vì TTL Redis tính từ `JWT_ACCESS_EXPIRY`.

**Phương án không chọn:**

- *Chỉ Redis, TTL = thời hạn refresh token (7 ngày):* không cần migration, nhưng Redis mất dữ liệu thì refresh token cũ dùng lại được tới 7 ngày.
- *Chỉ DB, đọc ở mỗi request:* thêm một truy vấn Neon (vài chục – vài trăm ms) vào mọi API.
- *Lưu từng refresh token (quản lý phiên):* đá được từng thiết bị nhưng phải viết lại đăng nhập / làm mới / đăng xuất. Để cùng đợt bỏ token khỏi `localStorage` (backlog).

**Hạn chế:** chỉ đăng xuất được **mọi** thiết bị cùng lúc. Buộc đăng xuất không đổi mật khẩu: người biết mật khẩu vẫn đăng nhập lại được, nên khi nghi tài khoản bị chiếm cần kèm đặt lại mật khẩu.

**Tương thích về sau:** khi chuyển refresh token sang cookie httpOnly, cơ chế giữ nguyên (chỉ đổi chỗ đọc token trong `refresh()` và xoá cookie khi trả `SESSION_REVOKED`). Nếu thêm quản lý phiên thì thay phần trong `SessionRevocationService`, giữ khoá Redis để chặn access token còn sống.

**Ảnh hưởng:** `schema.prisma` + 1 migration (cột + 2 giá trị `NotificationType` của cùng đợt), `shared/config` (`duration.ts`, `env.ts`), `shared/ports/SessionRevocationStore.ts`, `infrastructure/redis-session-revocation-store.ts`, `container.ts`, `shared/middleware/authenticate.ts`, `infrastructure/socket/index.ts`, `modules/auth` (`refresh`, `resetPassword`, service mới), `modules/users`, `user.repository.ts`.

## AD-19 — Cache `userId → {employerId, companyId}` trong bộ nhớ server (ngoại lệ của "cache dùng Redis")

**Ngày:** 2026-10-17 · **Phase liên quan:** không thuộc phase đánh số, là việc tăng tốc sau trang Ứng viên. Kế hoạch: `docs/06-backend/employer-identity-cache/PLAN.md`.

> **Trạng thái: ĐÃ DUYỆT (2026-10-17), ĐÃ TRIỂN KHAI (2026-10-17), đã kiểm trên trình duyệt.** Chủ dự án chốt trần 10.000 mục, thêm `dashboard` và `candidate-outreach` vào phạm vi. Chi tiết và số đo sau khi làm: `docs/06-backend/employer-identity-cache/PLAN.md`.

**Bối cảnh:** gần như mọi API của Employer bắt đầu bằng việc tra `Employer` theo `userId` để lấy `companyId` hoặc `employerId`. Mỗi lần tra là 1 lượt đi về Neon. Riêng `findByUserId` có `include: company` nên Prisma chạy 2 câu, tức 2 lượt. Đo ngày 2026-10-17 trên Neon thật (máy dev, Neon và Redis ở Singapore, trung vị 25 lần, chỉ đọc):

| Chức năng | Không cache | Cache thử | Giảm |
|---|---|---|---|
| Số tin nhắn chưa đọc (chuông, hỏi lại mỗi khi có tin mới hoặc 30 giây/lần khi mất socket) | 156–173 ms | 52–57 ms | ~110 ms |
| Mở hội thoại, tải tin nhắn (cũng là đường kiểm quyền của mỗi tin gửi qua socket) | 517–575 ms | 414–459 ms | ~110 ms |
| Trang Ứng viên, trang 1 | 116 ms | 58 ms | ~58 ms |

Kết quả có cache trùng hoàn toàn với không cache ở cả 3 trường hợp.

**Quyết định:**

1. **Chỉ cache danh tính, không cache dữ liệu đổi được.** Giá trị là `{ userId, employerId, companyId }`. Không cache `isCompanyAdmin`, `title`, `phone` và mọi trường của `Company` (`verificationStatus`, `verifiedAt`, `name`…). Chỗ nào cần các trường đó vẫn đọc DB như hiện nay.
2. **Lý do an toàn:** đọc code ngày 2026-10-17 thấy `Employer` chỉ được **tạo** (`employers.service.ts`: tạo công ty, vào công ty bằng mã mời) và sửa `title`/`phone` (`updateProfile`). Không có code đổi `companyId`, không có code xoá `Employer` hay xoá cứng `User`. Vì vậy, một khi đã tra được thì `employerId` và `companyId` không đổi.
3. **Lưu trong bộ nhớ process, không qua Redis.** Map có TTL 10 phút (lưới an toàn) và trần 10.000 mục (~4,2 MB, đo 2026-10-17). Vượt trần thì dọn mục đã hết hạn trước, vẫn vượt mới bỏ mục cũ nhất còn hạn, kèm `logger.warn` tối đa 1 lần/phút. Vượt trần không gây lỗi hay sai dữ liệu, người bị bỏ chỉ tra DB lại như hiện nay. Không cache kết quả "không tìm thấy", vì Employer đang làm thủ tục sẽ có bản ghi ngay sau đó (AD-5). Không cache lỗi. Nhiều request cùng lúc thiếu cache thì chỉ chạy một câu DB (gộp promise).
4. **Xoá cache chủ động:** có hàm `invalidate(userId)` và cơ chế thế hệ theo `userId` (cài bằng chính promise đang tra: `invalidate` xoá nó, lần tra cũ thấy mình không còn là promise hiện hành thì không lưu), để một lần đọc DB bắt đầu trước khi xoá không ghi đè giá trị cũ vào cache. **Hiện chưa có chỗ nào cần gọi** (mục 2). Quy tắc cho sau này: code nào đổi `Employer.companyId`, xoá `Employer`, hay xoá cứng `User` của Employer thì phải gọi `invalidate` **sau khi transaction commit**. Nếu quyền truy cập bị mất (rời công ty, bị gỡ khỏi công ty) thì gọi thêm thu hồi phiên AD-18. Không đưa việc xoá cache vào outbox, vì outbox chạy theo cron và chậm từ 1 đến 30 phút.
5. **Phạm vi:** các service chỉ cần id: `messaging`, `applications` (phía employer), `interviews`, `job-posts`, `job-post-requirements`, `job-matching`. Thêm `dashboard`: id lấy từ cache, còn chỗ cần trường company thì **đọc company theo `companyId` từ DB** (vẫn mới nhất). `candidate-outreach` làm cùng kiểu với `dashboard`. Không đổi `subscriptions` (cần `isCompanyAdmin` mới nhất cho quyền mua gói) và `employers`.
6. **Không đổi bảo mật:** khoá tài khoản (AD-17) và thu hồi phiên (AD-18) vẫn được `authenticate` kiểm ở mỗi request, không phụ thuộc cache này.

**Phương án không chọn:**

- *Cache trong Redis:* mỗi lần đọc vẫn mất 1 lượt Redis (đo được ~33 ms từ máy dev), và phải tự lo hạn sống và đồng bộ. Lợi duy nhất là dùng chung được cho nhiều instance, mà dự án đang chạy một instance (`INITIAL_ARCHITECTURE_PLAN.md` §5).
- *Đưa `companyId` vào JWT:* không tốn lượt nào. Nhưng token cũ giữ `companyId` tới hết hạn, và phải sửa đăng nhập, làm mới token, các test token. Đổi công ty thì phải thu hồi phiên mới có hiệu lực.
- *Chỉ bỏ `include: company` trong `findByUserId`:* bớt được 1 trong 2 lượt cho các module dùng hàm này, nhưng vẫn còn 1 lượt mỗi request. Phần này vẫn được làm như một phần của plan: lúc thiếu cache thì chỉ `select` id.

**Hạn chế:** chạy nhiều instance thì `invalidate` chỉ xoá được cache của instance đang chạy. Khi đó phải thêm kênh xoá qua Redis pub/sub (Redis sẵn có), TTL vẫn là lưới an toàn. Hiện chưa có chỗ nào gọi `invalidate` nên hạn chế này chưa ảnh hưởng gì. Lợi về tốc độ phụ thuộc vào khoảng cách tới Neon: server đặt cùng vùng với DB thì mỗi lượt chỉ còn vài ms.

**Ảnh hưởng:** `modules/employers` (lớp cache mới, 1 method `select` id ở `employer.repository.ts`), `container.ts` (đăng ký singleton), 8 service ở mục 5 (kèm 1 method `select` company ở `candidate-outreach.repository.ts`), test unit của các service đó và test mới cho cache. Không đổi schema, API hay frontend. Không thêm dependency.

## AD-20 — Nhật ký kiểm toán: không bao giờ xoá, chuyển dòng cũ sang bảng lưu trữ, số liệu biểu đồ gộp theo giờ

**Ngày:** 2026-10-18 · **Phase liên quan:** không thuộc phase đánh số, nối tiếp module `audit-log` của AD-16. Kế hoạch: `docs/06-backend/admin-audit-log/PLAN.md` (L16–L25), `docs/05-frontend/phases/admin-audit-log/PLAN.md`.

> **Trạng thái: ĐÃ DUYỆT (2026-10-18), ĐANG TRIỂN KHAI.** Chủ dự án duyệt plan lần sửa 3 cùng Q1–Q9.

**Bối cảnh:** trang nhật ký hoạt động của Admin cần lọc theo nhóm, ngày, người làm và vẽ biểu đồ theo ngày, nhóm, vai trò, lưới thứ × giờ. Bảng `audit_logs` chỉ thêm dòng, không bao giờ nhỏ đi. Nếu mỗi lần mở trang đều đếm lại toàn bảng thì trang chậm dần theo thời gian. Server dev không chạy liên tục, nên cron có thể lỡ nhiều lần chạy.

**Quyết định:**

1. **Nhật ký kiểm toán không bao giờ bị xoá.** Không có API sửa hay xoá dòng nhật ký. Retention chỉ **chuyển** dòng sang bảng `audit_logs_archive` (cùng cột, thêm `archivedAt`). Bảng lưu trữ giữ mãi. Muốn dọn bảng lưu trữ thì phải có AD riêng.
2. **Chuyển dòng cũ bằng một câu lệnh** `WITH moved AS (DELETE … RETURNING *) INSERT INTO audit_logs_archive …`, mỗi lô 1.000 dòng cũ nhất. Xoá và chép cùng thành công hoặc cùng thất bại, không mất dòng.
3. **Thời hạn giữ trong bảng chính:** env `AUDIT_RETENTION_DAYS`, mặc định 365, nhỏ nhất 30 (sai thì server không khởi động). Cron 03:00 giờ Việt Nam, mỗi lần tối đa 50 lô. Script tay dùng chung hàm, có `--dry-run`; chỉ cho `--days` nhỏ hơn 30 trên branch Neon đo hiệu năng. Mốc chuyển cắt tròn theo giờ, và không bao giờ vượt quá giờ mới nhất đã gộp số lùi 2 giờ (bảng thống kê rỗng thì không chuyển gì), để không giờ nào bị chuyển đi trước khi được gộp số.
4. **Đọc bảng lưu trữ tách riêng** (`?archived=true`), không trộn hai bảng trong một danh sách. Riêng chỗ cần dòng cũ cho nghiệp vụ (lý do khoá tài khoản, AD-17) thì tìm thêm trong bảng lưu trữ khi bảng chính không có.
5. **Bảng `audit_log_hourly_stats`** gộp số dòng theo giờ (UTC) × nhóm hành động × loại người làm × người làm. Không có unique key; mỗi giờ được tính lại bằng "xoá rồi ghi lại" trong một transaction, nên tính lại bao nhiêu lần cũng ra cùng kết quả. Bảng này không bị dọn theo retention.
6. **Cron gộp số tự bù:** chạy một lần khi server khởi động, rồi phút 5 mỗi giờ. Mỗi lần tính lại giờ mới nhất đã có **lùi thêm 2 giờ**. Phần mới thì tính từ giờ của dòng nhật ký đầu tiên sau đó, tối đa 24 × 31 giờ mỗi lần, thiếu thì lần sau làm tiếp; nhảy qua quãng không có dòng nào nên luôn tiến lên, kể cả khi server tắt lâu. Bảng rỗng thì bắt đầu từ dòng cũ nhất. Không bao giờ tính giờ đang chạy dở, và không tính lại giờ đã chuyển sang lưu trữ: cron chỉ lùi 2 giờ, nên mốc chuyển lưu trữ (tối thiểu 30 ngày) cắt tròn theo giờ.
7. **`/stats` cộng hai nguồn:** các giờ đã gộp đọc bảng thống kê, phần từ giờ gộp gần nhất tới hiện tại đếm trực tiếp trên `audit_logs`. Lúc ghi nhật ký không tốn thêm gì. Bảng thống kê chỉ gộp theo nhóm, nên khi lọc theo `action` (hoặc cờ gửi lại) thì đếm trực tiếp cả khoảng, nhờ index `(action, createdAt)`. Phần đếm trực tiếp đọc thêm `audit_logs_archive` khi khoảng của nó lấn qua dòng lưu trữ mới nhất (hai bảng không trùng dòng nên cộng thẳng).
8. **Thêm 2 index B-tree** trên `audit_logs`: `(actorId, createdAt)` và `(action, createdAt)`. Không dùng partial index (Prisma 6 không khai báo được) và không đổi index `createdAt` sang BRIN (truy vấn "50 dòng mới nhất" cần thứ tự).

**Phương án không chọn:**

- *Xoá dòng cũ theo thời hạn:* đơn giản nhất, nhưng mất dấu vết kiểm toán, và làm hỏng chỗ đọc "lý do khoá" của AD-17.
- *Đếm trực tiếp trên `audit_logs` mỗi lần mở trang:* đúng tới từng giây nhưng chậm dần khi bảng lớn.
- *Materialized view:* phải `REFRESH` toàn bộ, và Prisma không quản lý được view trong migration.
- *Chia bảng theo tháng, read replica, kho log riêng:* chỉ cần khi bảng lên hàng chục triệu dòng; ghi ở mục "Hướng mở rộng" của plan, mỗi bước cần AD riêng.

**Ảnh hưởng:** `schema.prisma` + 1 migration (2 index, 2 bảng mới), `modules/audit-log` (2 cron, hàm chuyển lưu trữ, `buildActivityWhere`, API `/stats`, `/export`, `/:id`), `main.ts` (khởi động cron), `shared/config/env.ts` (`AUDIT_RETENTION_DAYS`), script `audit-archive.ts`, `docs/03-database/DATABASE_DESIGN.md`. Cùng đợt nhưng không đổi kiến trúc: 4 hành động bảo mật ghi ở `auth.service` (đếm đăng nhập sai bằng `RateLimiter` sẵn có), `metadata.resubmit` cho `JOB_POST_SUBMITTED`. Không thêm dependency.

## AD-21 — Chatbot hỗ trợ (F1): lịch sử ở client, FAQ trong bộ nhớ, pipeline nhiều bậc trước khi gọi LLM

**Ngày:** 2026-10-19 · **Phase liên quan:** không thuộc phase đánh số, là tính năng AI F1. Kế hoạch: `docs/06-backend/support-chatbot/PLAN.md`, `docs/05-frontend/phases/support-chatbot/PLAN.md`.

> **Trạng thái: ĐÃ DUYỆT (2026-10-19), ĐÃ TRIỂN KHAI ĐỦ ĐỢT A–F (2026-10-20); đợt F chờ chủ dự án kiểm.** Chủ dự án duyệt cùng plan backend/frontend (D1–D13, quyết định frontend 1–11, tầng OpenRouter).

**Bối cảnh:** cần trợ lý trả lời câu hỏi về nền tảng cho cả khách và người đã đăng nhập. Hệ thống sắp được test tải, trong khi quota Gemini miễn phí có hạn, Redis chỉ có 30 MB (đang giữ khoá auth, OTP, rate-limit) và Neon có 500 MB.

**Quyết định:**

1. **Server không lưu hội thoại.** Lịch sử nằm ở `sessionStorage` của trình duyệt, mỗi request gửi kèm tối đa 10 tin gần nhất. Server coi lịch sử là input không tin cậy: chỉ nhận text, `role ∈ {user, model}`, mỗi tin ≤ 1.000 ký tự; không bao giờ nhận system prompt hay kết quả tool từ client.
2. **FAQ là file markdown trong repo** (`apps/server/content/support-faq/`). Index embedding (model local của AD-9/AD-13) được tính sẵn bằng script, commit kèm, và giữ trong bộ nhớ process. Không dùng pgvector, không truy vấn DB nào cho chatbot.
3. **Câu hỏi đi qua bậc 0–3 trước khi tới LLM:** kiểm tra và rate-limit, câu xã giao, so khớp FAQ bằng embedding local (đủ chắc thì trả thẳng đáp án, quá xa thì từ chối là ngoài phạm vi), cache câu trả lời trong bộ nhớ (LRU, cùng lập luận AD-19). Mỗi câu trả lời gắn nhãn nguồn (`faq`, `smalltalk`, `out_of_scope`, `cache`, `llm`, `unavailable`). Ngưỡng so khớp chốt bằng bộ eval, ưu tiên độ chính xác khi trả thẳng.
4. **Streaming SSE trên `POST`.** Chuỗi tầng LLM: Gemini (`GEMINI_MODEL`, gemini-3.6-flash) → Gemini flash-lite (`GEMINI_FALLBACK_MODEL`) → OpenRouter. Thứ tự hai tầng Gemini đổi trước đợt E (2026-10-20): flash-lite chậm 8–17 s tới mẩu chữ đầu, vòng gọi tool còn cộng dồn độ trễ. Chỉ chuyển tầng khi chưa gửi mẩu chữ nào. OpenRouter chỉ trả lời dựa trên FAQ, không nhận dữ liệu cá nhân. Mọi tầng lỗi thì trả câu mẫu kèm link `/support`; bậc 0–3 vẫn chạy khi không có LLM.
5. **GĐ2 — tool chỉ đọc**, phạm vi lấy từ `userId` của JWT, không nhận id người dùng hay đối tượng từ LLM. Tool chỉ chạy qua 2 tầng Gemini. Người đã đăng nhập luôn được kèm tool ở bậc 4; câu hỏi về dữ liệu của chính họ (nhận ra bằng luật trên bản bỏ dấu) bỏ qua trả thẳng FAQ, chặn ngoài phạm vi và cache, và không rơi xuống OpenRouter. Mỗi vai trò 3 tool: Candidate (đơn ứng tuyển, lịch phỏng vấn, độ hoàn thiện hồ sơ — đợt E) và Employer (tin tuyển dụng, tóm tắt hồ sơ trên tin đang hiển thị, gói dịch vụ — đợt F). Khách và Admin không có tool.
6. **Có adapter LLM giả** (`SUPPORT_CHAT_LLM_PROVIDER=fake`) cho test tải. Server từ chối khởi động nếu bật nó ở production.

**Lý do:** không thêm tải ghi vào Neon, không có nguy cơ làm đầy Redis đang giữ khoá auth; phần lớn câu hỏi không tốn token; server không giữ trạng thái hội thoại nên chịu tải tốt; quyền truy cập dữ liệu không phụ thuộc vào việc LLM "nghe lời".

**Phương án không chọn:**

- *Lưu lịch sử trong Redis:* mỗi hội thoại vài KB, dưới tải dễ chạm 30 MB; lúc đó hoặc Redis xoá bớt key (có thể mất khoá auth), hoặc từ chối ghi (lỗi toàn hệ thống).
- *Lưu lịch sử trong Neon:* thêm tải ghi mỗi tin nhắn, bảng phình theo thời gian, phải có cơ chế dọn.
- *FAQ trong bảng pgvector:* cần migration và truy vấn DB cho mỗi câu hỏi, trong khi kho chỉ ~40 mục (~200 vector) so sánh trong bộ nhớ mất dưới 1 ms.
- *Xoay vòng nhiều key/tài khoản Gemini:* vi phạm điều khoản dịch vụ. Dùng tầng OpenRouter và pipeline bậc 0–3 thay thế.

**Đánh đổi:** đóng tab là mất lịch sử; sửa FAQ phải qua commit và chạy lại script index; cache và index nằm theo từng process (chạy nhiều instance thì mỗi instance một bản, chấp nhận được với quy mô đồ án). Không có 👍/👎 vì không có chỗ ghi.

**Ảnh hưởng:** module mới `modules/support-chat`, port `SupportChatResponder` + 4 adapter + prompt ở `infrastructure/`, middleware mới `optional-authenticate.ts` (bọc `authenticate`, không sửa file cũ), 2 script (`support-chat:index`, `support-chat:eval`). Sửa thêm (chỉ thêm, không đổi hành vi cũ): `packages/shared-types`, `shared/config/env.ts` (5 biến `SUPPORT_CHAT_*`), `main.ts`, `apps/server/package.json`, `infra/nginx/nginx.conf` (block `/api/support/chat` tắt buffering). GĐ2 dùng lại hàm đọc sẵn có của các module; chỉ thêm một hàm đọc mới cho tool Employer `getApplicationsSummary` (đợt F): `ApplicationsRepository.countByStatusOnOpenJobs` + `ApplicationsService.summarizeOpenJobApplications`, viết riêng để không đụng truy vấn của trang "Ứng viên". Frontend: thư mục `components/support-chat/` và gắn một dòng vào `app/provider.tsx`. Không đổi schema, không thêm dependency.

---

## AD-22 — Đồng bộ phiên đăng nhập giữa các tab cùng trình duyệt (bổ sung AD-4)

**Ngày:** 2026-10-20 · **Phase liên quan:** sửa lỗi của 05-frontend Phase 2 (AD-4), phát hiện khi kiểm chatbot đợt D.

> **Trạng thái: ĐÃ DUYỆT (2026-10-20), ĐÃ TRIỂN KHAI; ĐÃ KIỂM TRÊN TRÌNH DUYỆT 2026-11-23 (sau AD-31 F1): Test 1, 3 (bản rút gọn), 4, 5 đạt; Test 2 chưa chạy.** Chủ dự án duyệt hướng sửa 3 mục sau khi tự tái hiện được lỗi (Test 1, Test 2 bên dưới). Chi tiết lần kiểm: `docs/05-frontend/phases/auth-hardening/PLAN.md`, "Đợt 1 — F1".

**Triệu chứng:** mở Candidate và Employer ở 2 tab cùng một Chrome. Sau một lúc (để máy tắt màn hình rồi quay lại), một tab vẫn hiện "đã đăng nhập" nhưng bấm menu quản lý hoặc sidebar thì không vào được, hoặc bị đưa về trang chủ của khu vực (`/` hoặc `/employer`). Chỉ nút Đăng xuất còn chạy. Đăng nhập lại thì hết. Tải lại tab kia thì thấy nó cũng đã bị đăng xuất. Console của tab bị kẹt cho `sip_session_<khu vực>` không còn và `localStorage["sip-auth-<khu vực>"]` rỗng, trong khi giao diện vẫn hiện tên người dùng.

**Nguyên nhân (code cũ của AD-4, không phải code chatbot):**

1. localStorage (`sip-auth-*`) và cookie (`sip_session_*`) dùng chung cho **mọi tab** cùng trình duyệt. Còn store zustand trong bộ nhớ thì **mỗi tab một bản**, chụp từ localStorage lúc tab tải trang. Trước AD-22, các tab không báo cho nhau khi phiên đổi.
2. Mỗi tab chạy `SessionSync` cho **cả 3 khu vực** (`app/provider.tsx`), kể cả khu vực tab đó không hiển thị. TanStack Query gọi lại `/users/me` mỗi khi tab được focus.
3. Tab A đăng xuất rồi đăng nhập lại ⇒ phiên cũ bị server thu hồi. Tab B vẫn giữ bản sao phiên cũ trong bộ nhớ.
4. Tab B được focus lại (vd. bật màn hình lên) ⇒ gọi `/users/me` bằng token cũ ⇒ 401 ⇒ refresh bằng refresh token cũ ⇒ thất bại ⇒ `endSession` gọi `clear()` ⇒ xoá **cookie và localStorage dùng chung** ⇒ phiên **mới** của tab A cũng mất.
5. Tab A thành tab "nửa sống": bộ nhớ vẫn có token hợp lệ (gọi API vẫn được, nút Đăng xuất chạy), nhưng `proxy.ts` chỉ nhìn cookie nên chặn mọi trang cần đăng nhập và đưa về trang chủ khu vực ⇒ trông như bấm không phản ứng. Tải lại trang thì đọc localStorage rỗng ⇒ thấy đã bị đăng xuất.

Phần xoá phiên khi chat hết hạn của chatbot (`lib/support-chat-stream.ts`, đợt D) cũng gọi `clear()` nên cũng có thể tạo tab "nửa sống" theo cùng cơ chế; sửa ở dưới đã che luôn đường này.

**Quyết định:**

1. **Các tab đồng bộ phiên qua sự kiện `storage`** (`stores/auth-store.ts`, `syncFromOtherTab`). Tab nào ghi `sip-auth-<khu vực>` (đăng nhập, đăng xuất, refresh access token) thì các tab khác nạp lại bản đó vào bộ nhớ ngay. Nếu phiên kết thúc hoặc đổi sang tài khoản khác mà tab đang ở đúng khu vực đó thì tab về trang chủ khu vực (tải lại trang, giống `endSession`), để không còn hiện dữ liệu của phiên cũ. Tab ở khu vực khác chỉ cập nhật âm thầm.
2. **Refresh luôn dùng refresh token mới nhất trong localStorage** (`latestRefreshToken` + `refreshAccessToken` trong `lib/api-client.ts`), không dùng bản tab đang giữ. Nếu trong lúc chờ server mà tab khác đổi phiên thì bỏ kết quả, refresh lại bằng phiên mới (tối đa 2 lần). Vì vậy refresh chỉ trả `null` (và `endSession` chỉ xoá phiên) khi **phiên mới nhất** thật sự hết hạn. Mọi chỗ gọi `refreshAccessTokenShared` (apiFetch/apiDownload/apiUpload, socket, chatbot) đều được hưởng.
3. **Tự chữa cookie** (`components/auth/SessionSync.tsx`): `/users/me` thành công ⇒ ghi lại `sip_session_<khu vực>`. Đồng thời bỏ qua kết quả `/users/me` nếu nó thuộc tài khoản khác với tài khoản đang lưu (phiên đã đổi trong lúc request chưa về), để không ghi user cũ đè lên phiên mới.

**Hành vi sau khi sửa — cần nhớ khi đọc lại:**

- **Hai tab khác khu vực** (Candidate và Employer): hoàn toàn độc lập như AD-4. Đăng xuất Candidate không ảnh hưởng Employer.
- **Hai tab cùng khu vực** (hai tab Candidate): **dùng chung một phiên**, như Gmail/Facebook. Đăng xuất ở tab này thì tab kia cũng thành chưa đăng nhập; đăng nhập tài khoản khác ở tab này thì tab kia chuyển theo. Đây là giới hạn của trình duyệt (localStorage/cookie dùng chung theo trang web), không phải lỗi.
- **Muốn dùng 2 tài khoản cùng vai trò cùng lúc** (vd. test ứng viên A và B): dùng một cửa sổ thường + một cửa sổ ẩn danh, hoặc 2 Chrome profile, hoặc 2 trình duyệt khác nhau.

**Phương án không chọn:**

- *Mỗi tab một phiên riêng (`sessionStorage`):* mở link sang tab mới hay mở tab mới là phải đăng nhập lại; cookie cho `proxy.ts` vẫn dùng chung nên phải thiết kế lại cách chặn route; đổi chiến lược lưu token của AD-2/AD-4 mà người dùng thật không cần.
- *`BroadcastChannel`:* sự kiện `storage` đã đủ (mọi thay đổi phiên đều đi qua localStorage) và không cần thêm kênh riêng.
- *Sửa phía server:* server làm đúng (token cũ bị thu hồi thì phải từ chối); lỗi nằm ở việc client xoá nhầm phiên dùng chung.

**Cách kiểm (chạy ở cửa sổ ẩn danh, mỗi lần kiểm dán vào Console của từng tab):**

```js
["candidate","employer"].map(a => ({ area: a,
  cookie: document.cookie.includes(`sip_session_${a}=1`),
  storedUserId: JSON.parse(localStorage.getItem(`sip-auth-${a}`) || "null")?.state?.user?.id ?? null }))
```

| Test | Các bước | Trước AD-22 | Kỳ vọng sau AD-22 |
|---|---|---|---|
| 1 | Tab 1 đăng nhập Candidate → tab 2 đăng nhập Employer → tab 1 đăng xuất rồi đăng nhập lại Candidate → bấm sang tab 2 rồi quay về tab 1 → bấm menu tài khoản | Kẹt; tab 1 `cookie: false`, `storedUserId: null` cho candidate | Vào được trang quản lý; cả 2 khu vực `cookie: true`, đúng user id |
| 2 | Như Test 1, đổi vai (Employer đăng xuất/đăng nhập lại) → bấm sidebar | Bị đưa về `/employer` | Vào được trang trong portal |
| 3 | Đăng nhập 2 tab, không đăng xuất lần nào, để yên ~20 phút | (đối chứng) không kẹt | Không kẹt; access token 15 phút tự refresh |
| 4 | Hai tab **cùng là Candidate**; đăng xuất ở tab 1 | Tab 2 vẫn hiện đã đăng nhập | Tab 2 tự về `/`, hiện chưa đăng nhập |
| 5 | Tab 1 Candidate, tab 2 Employer; đăng xuất Candidate ở tab 1, rồi F5 tab 2 | — | Tab 2 vẫn đăng nhập Employer |

**Ảnh hưởng:** chỉ frontend: `stores/auth-store.ts` (listener `storage`, `syncFromOtherTab`, `latestRefreshToken`; kiểu `AuthStore` thêm API `persist`), `lib/api-client.ts` (`refreshAccessToken`), `components/auth/SessionSync.tsx`. Server, `proxy.ts`, cách lưu token (AD-2/AD-4) không đổi. Không thêm dependency. Việc còn lại (chưa làm, ghi ở `docs/01-project/FEATURE_BACKLOG.md` §1): refresh thất bại vì **mất mạng/server lỗi 5xx** hiện vẫn bị coi như phiên hết hạn và xoá phiên; client Redis phía server chưa đặt timeout. *Cả hai đã sửa ở AD-31 (server 2026-11-22, web F1 2026-11-23).*

## Phần ghi chú của chủ dự án

*(để trống)*

---

## AD-19 — Module Báo cáo tin vi phạm (`job-reports`)

**Ngày:** 2026-10-31 · **Phase liên quan:** Job Reports Feature

> **Trạng thái: ĐÃ TRIỂN KHAI (2026-10-31).**

**Bối cảnh:** Hệ thống cần cơ chế để Candidate báo cáo tin tuyển dụng vi phạm (lừa đảo, thu phí bất hợp pháp, nội dung không phù hợp, ...) và Admin xem xét, xử lý báo cáo đó.

**Quyết định:**

1. **Module độc lập `job-reports`** (không đặt trong `job-posts`). Lý do: quan hệ N-N giữa Job và User (reporter), vòng đời riêng (PENDING → RESOLVED/REJECTED), và Admin action logic tách biệt với CRUD job thông thường.

2. **Schema DB:**
   - Enum `ReportReason`: `SCAM | CHARGING_FEE | INAPPROPRIATE | MISLEADING | OTHER`
   - Enum `ReportStatus`: `PENDING | RESOLVED | REJECTED`
   - Model `JobReport` với `jobId`, `reporterId`, `reason`, `description?`, `evidenceUrls String[]`, `status`, `adminNote?`
   - Index trên `(jobId, reporterId, status)` để kiểm tra duplicate pending nhanh.

3. **Chống báo cáo trùng lặp:** Server kiểm tra `PENDING` report từ cùng `reporterId` + `jobId` trước khi tạo mới. Trả `400` nếu đã tồn tại. Khi report trước đã `RESOLVED`/`REJECTED`, Candidate có thể gửi lại.

4. **Ảnh minh chứng:** Tái sử dụng port `MediaStorage` (Cloudinary) có sẵn — upload qua endpoint riêng `POST /api/job-reports/upload-evidence` (multer, max 5 ảnh, 5 MB/ảnh). URL lưu vào `evidenceUrls String[]`.

5. **Admin actions (tinh gọn thành 2 loại quyết định rõ ràng):**
   - `TAKE_DOWN_JOB` — Gỡ tin tuyển dụng (`JobPost.status = TAKEN_DOWN`), đánh dấu `JobReport.status = RESOLVED`, lưu `adminNote`.
   - `DISMISS_REPORT` — Bỏ qua báo cáo và giữ lại tin đăng (xác nhận tin hợp lệ / báo cáo sai sự thật), đánh dấu `JobReport.status = REJECTED`, lưu `adminNote`.
   *(Lưu ý: Hành động khóa tài khoản Nhà tuyển dụng không thực hiện trong modal xử lý báo cáo đơn lẻ để tránh lạm quyền/sai sót; Admin thực hiện tại trang Quản lý Người dùng).*

6. **Audit Log:** Mọi hành động Admin ghi `AuditLog` với action `JOB_REPORT_RESOLVED | JOB_REPORT_REJECTED | JOB_REPORT_ACTION_EXECUTED`. Entity type `"JobReport"` đã thêm vào `AuditEntityType`.

7. **Không gửi notification cho reporter** theo thiết kế hiện tại (có thể mở rộng sau bằng `NotificationService` có sẵn).

8. **Route structure:**
   - Candidate: `POST /api/jobs/:jobId/reports`, `GET /api/jobs/:jobId/reports/check`, `POST /api/job-reports/upload-evidence`
   - Admin: `GET /api/admin/job-reports/stats`, `GET /api/admin/job-reports`, `GET /api/admin/job-reports/:id`, `PATCH /api/admin/job-reports/:id`, `POST /api/admin/job-reports/:id/action`

9. **DI:** `JobReportRepository` và `JobReportsService` đăng ký `singleton` trong `job-reports.routes.ts`, inject vào `JobReportsController`. Không thêm vào global `container.ts`.

**Phương án không chọn:**
- *Đặt trong module `job-posts`*: làm phức tạp service và repository của job-posts, khó maintain.
- *Dùng lại `JobPostModerationAction`*: `ModerationAction` gắn với moderation flow của Employer submit, không phù hợp với flow Candidate report → Admin review.

**Ảnh hưởng:**
- `schema.prisma` (2 enum mới, 1 model mới, 2 relation mới)
- Migration `20261031120000_add_job_reports`
- `packages/shared-types` (6 type/interface mới)
- `apps/server/src/modules/job-reports/` (4 file mới)
- `apps/server/src/modules/audit-log/audit-log.actions.ts` (3 action mới, 1 entity type mới)
- `apps/server/src/main.ts` (mount router)
- `apps/web/src/hooks/useJobReports.ts`, `useAdminJobReports.ts`
- `apps/web/src/components/jobs/ReportJobModal.tsx`
- `apps/web/src/components/admin/AdminJobReportDetailModal.tsx`
- `apps/web/src/app/jobs/[id]/page.tsx` (thêm nút Báo cáo)
- `apps/web/src/app/admin/(console)/job-reports/page.tsx` (trang Admin mới)
- `apps/web/src/components/layout/AdminConsoleShell.tsx` (thêm nav item)

---

## AD-23 — Tự động mời ứng viên theo tin (0.2): chỉ tiêu tuyển, hạn mức tính theo gói, chia lượt giữa các tin (sửa một phần AD-15)

**Ngày:** 2026-11-09 · **Phase liên quan:** không thuộc phase đánh số. Mục 0.2 của `docs/01-project/FEATURE_BACKLOG.md`, theo nhận xét của giáo viên ở buổi demo 05/11/2026. Kế hoạch chi tiết: `docs/06-backend/auto-outreach/PLAN.md`, `docs/05-frontend/phases/auto-outreach/PLAN.md`.

> **Trạng thái: ĐÃ CHỐT HƯỚNG (2026-11-09, chủ dự án duyệt từng câu hỏi). ĐÃ TRIỂN KHAI ĐỦ BACKEND VÀ FRONTEND (2026-11-10), đã kiểm trên Neon.** Ghi chú triển khai chi tiết ở `docs/06-backend/auto-outreach/PLAN.md` (backend) và `docs/05-frontend/phases/auto-outreach/PLAN.md` (frontend, kết quả kiểm F5).

**Bối cảnh:** AD-15 chỉ cho mời tay từng người, hạn mức mặc định 3 lời mời/ngày/công ty và cả ba gói đều để `null`. Giáo viên yêu cầu: đăng tin xong thì hệ thống tự gợi ý và tự gửi lời mời, nhà tuyển dụng không phải vào từng tin để mời từng người.

**Quyết định:**

1. **Hai bước.** (a) Nút "Mời tất cả gợi ý" trên trang tìm ứng viên của một tin, có ở mọi gói kể cả Dùng thử. (b) Tự động mời: hệ thống tự tìm và tự gửi lời mời cho các tin đã bật. Gói Dùng thử **không** có tự động mời (tham khảo: Indeed chỉ cho "mời ứng tuyển" với tin Premium Sponsored).
2. **Cài đặt theo từng tin, lưu thẳng trên `JobPost`:** `autoOutreachEnabled` (mặc định **tắt**), `autoOutreachMinScore` (ngưỡng điểm, mặc định 80, chủ dự án chọn), `hiringTarget` (số người cần tuyển, mặc định 1). Sửa được ở mọi trạng thái của tin, qua API riêng. Không đi qua `updateDraft`, vì tin đã gửi duyệt hoặc đang hiển thị thì không sửa nội dung được.
3. **Mỗi tin giữ một số lời mời đang hoạt động:** mục tiêu = `hiringTarget × H` (H là hệ số mời của gói). "Đang hoạt động" là lời mời `PENDING` hoặc `ACCEPTED`. Có người từ chối hoặc lời mời hết hạn thì mời bù cho đủ. Hệ thống **dừng** khi số đơn `ACCEPTED` của tin ≥ `hiringTarget`, hoặc khi tin không còn `PUBLISHED`. Không còn ứng viên nào mời được thì tin được đánh dấu "hết ứng viên" (`autoOutreachExhaustedAt` + lý do). Có hai lý do: `CANDIDATE_CAP` (người phù hợp hôm nay đã nhận đủ lời mời) thì kiểm lại sau mốc đặt lại hằng ngày (7h sáng giờ Việt Nam); `NO_MATCH` (không ai đạt ngưỡng) thì kiểm lại mỗi 3 giờ, vì ứng viên mới hoặc hồ sơ thay đổi có thể đổi kết quả trong ngày. Nhà tuyển dụng hạ ngưỡng hoặc tăng số người cần tuyển thì bỏ dấu ngay.
4. **Hạn mức/ngày tính theo gói:**

   > hạn mức/ngày = max( S × C × H / T ,  C × H )

   S là số tin của gói, C = 2 là số người cần tuyển trung bình một tin (**giả định**), H là hệ số mời của gói, T = 14 là số ngày hiệu lực của lời mời. Vế trái đủ để giữ đầy lời mời cho mọi tin, theo cách tính sức chứa: tổng số chỗ chia cho thời gian một lời mời chiếm chỗ. Vế phải là mức sàn, đủ để lấp đầy lời mời cho một tin ngay trong ngày đăng.

   | Gói | S | H | Hạn mức/ngày |
   |---|---|---|---|
   | Dùng thử | 2 | 3 | 6 (chỉ mời tay) |
   | Cơ bản | 5 | 4 | 8 |
   | Tiêu chuẩn | 20 | 5 | 14 |
   | Doanh nghiệp | 100 | 6 | 86 |

   **Không có nguồn khoa học cho các con số cụ thể.** Đã tìm và không thấy bài báo hay tài liệu chính thức nào cho công thức hạn mức lời mời. Các bài tìm được chỉ ủng hộ việc **phải có giới hạn**: Arnosti, Johari & Kanoria (*Managing Congestion in Matching Markets*, MSOM) và Kanoria & Saban (*Management Science* 2021) về nghẽn thị trường; Coles, Kushnir & Niederle (*AEJ: Micro* 2013) về việc tín hiệu bị giới hạn thì mới đáng tin. H = 5 ở giữa dựa trên số liệu phễu tuyển dụng do các công ty bán công cụ tuyển dụng tự công bố (khoảng 15–20% ứng viên trả lời). H = 3/4/6 là **lựa chọn kinh doanh**, để gói cao giữ nhiều lời mời hơn cho mỗi tin. C, H và T đều là tham số có thể chỉnh.
5. **Hạn mức dùng chung cho mời tay và tự động, công ty chỉnh tỉ lệ.** Thêm `Company.outreachAutoSharePercent` (0–100, mặc định 80; chỉ quản trị viên công ty được sửa). Tự động chỉ được gửi khi số đã gửi tự động hôm nay < hạn mức × tỉ lệ **và** tổng số đã gửi hôm nay < hạn mức. Mời tay dùng được mọi lượt còn lại của tổng hạn mức. Không tách hai hạn mức, vì công thức ở mục 4 chỉ tính ra một con số; tham khảo LinkedIn Hiring Assistant cũng trừ chung vào hạn mức InMail. Mức 80% là giá trị mặc định do thiết kế, không có nguồn.
6. **Chia lượt giữa các tin khi không đủ hạn mức:** chia lần lượt, mỗi vòng một lời mời cho mỗi tin còn thiếu. Tin thiếu nhiều nhất **theo tỉ lệ** (thiếu / mục tiêu) đi trước, bằng nhau thì tin sắp hết hạn trước. Trong một tin, mời người điểm cao nhất mà đạt ngưỡng trước.
7. **Mỗi ứng viên nhận tối đa 10 lời mời/ngày**, tính trên mọi công ty và cả mời tay lẫn tự động. Gặp người đã đủ thì tự động mời bỏ qua, chuyển sang người kế tiếp; mời tay thì trả 409. Lý do: tránh làm phiền và tránh lời mời dồn vào một nhóm nhỏ ứng viên điểm cao (Pizzato và cộng sự về quá tải người nhận; Mashayekhi và cộng sự, *ReCon*, RecSys 2023 về nghẽn trong gợi ý việc làm). Con số 10 do chủ dự án chọn.
8. **Chạy nền ngay trong process hiện tại, không thêm hạ tầng.** Có ba lối kích hoạt: (a) tin vừa chuyển `PUBLISHED`, gồm tự đăng khi công ty không cần duyệt và Admin duyệt tin; (b) ứng viên từ chối lời mời; (c) cron `node-cron` mỗi 15 phút, quét mọi công ty có tin đang bật tự mời. Cron lo luôn việc mời bù khi lời mời hết hạn, mời ứng viên mới đổ vào, và chạy lại nếu (a)/(b) lỗi. (a) và (b) chạy **sau khi transaction xong**, không chờ kết quả, lỗi chỉ ghi log. Mỗi công ty chỉ có một lượt chạy cùng lúc, nhờ khoá Redis. Bảo vệ tải: lọc phần thiếu bằng một câu SQL gộp trước khi chấm điểm, giới hạn 60 giây mỗi lượt cron, không chạy chồng, nhường lượt cho request web giữa các tin, xoay vòng công ty theo lần chạy gần nhất. Người đã đủ trần trong ngày bị loại ngay ở bước lọc SQL. Tạo lời mời dùng advisory lock của Postgres theo ứng viên để không tạo trùng và không vượt trần khi chạy đồng thời. Có cần tách worker hay không sẽ quyết định theo số đo độ trễ event loop (bước 7 của plan backend); nếu cần thì viết AD riêng.
9. **Lời mời ghi nguồn gửi:** thêm `CandidateOutreachInvitation.source` (`MANUAL`/`AUTO`). Lời mời tự động đứng tên người đăng tin (`employerId = jobPost.employerId`). Ứng viên nhận lời mời như cũ, không thấy khác biệt.
10. **Báo cho nhà tuyển dụng gộp theo ngày:** loại thông báo mới `AUTO_OUTREACH_SENT`, gửi qua `notifyOnce` với khoá `auto-outreach:<jobPostId>:<ngày>`. Mỗi tin tối đa một thông báo/ngày, không gửi một thông báo cho mỗi lời mời.
11. **Chưa có bảng điểm lưu sẵn.** Mỗi lượt chạy chấm lại lúc chạy, như trang tìm ứng viên (lọc SQL ≤ 50 người rồi chấm hybrid). Bảng điểm theo cặp tin–ứng viên để mục 0.3 làm.

**Sửa so với AD-15:** mục 5 (hạn mức mặc định 3 lời mời/ngày, cả ba gói `null`) được thay bằng mục 4–5 ở trên. Mục 4 của AD-15 (không mời lại nếu đã có lời mời `PENDING`) và Q4 (đã `DECLINED` thì không mời lại cùng tin) giữ nguyên, áp dụng cho cả lời mời tự động. Opt-in bắt buộc (AD-15 mục 1) giữ nguyên: chỉ ứng viên tự bật `isOpenToOutreach` mới được mời.

**Phương án không chọn:**

- *Tách hạn mức tự động và mời tay:* cần hai con số cho mỗi gói nhưng con số cho mời tay không có căn cứ, và lượt không dùng ở bên này thì bên kia không dùng được.
- *Hạn mức tính theo tháng có cộng dồn (như Indeed, LinkedIn):* phải làm lại bộ đếm Redis theo ngày đang có. Không đáng công cho khoá luận.
- *Hàng đợi việc nền riêng (BullMQ...):* CLAUDE.md không cho thêm hạ tầng khi chưa có lý do. Cron cùng process đủ dùng cho quy mô demo.
- *Dồn hết hạn mức cho tin thiếu nhiều nhất:* một tin mới đăng sẽ ăn hết lượt trong ngày, các tin chỉ cần mời bù 1–2 người lại không được gì.
- *Tự động mời bật sẵn cho tin mới:* gửi lời mời thay mặt nhà tuyển dụng nên để họ chủ động bật.

**Ảnh hưởng:**

- `schema.prisma` + 1 migration viết tay:
  - `JobPost`: `autoOutreachEnabled`, `autoOutreachMinScore`, `hiringTarget`, `autoOutreachExhaustedAt`, `autoOutreachExhaustedReason` (enum mới);
  - `Company.outreachAutoSharePercent`;
  - `SubscriptionPlan.outreachPoolMultiplier`;
  - enum `OutreachInvitationSource` + cột `source`;
  - `NotificationType.AUTO_OUTREACH_SENT`;
  - index `(candidateId, createdAt)` trên bảng lời mời;
  - cập nhật hạn mức và hệ số của ba gói theo tên.
- `apps/server/src/modules/candidate-outreach/`: thêm service, cron và bộ chia lượt cho tự động mời; sửa bộ đếm hạn mức và `invite`.
- `job-posts.service.ts`: gọi lối kích hoạt (a) sau khi tin chuyển `PUBLISHED`.
- `notifications`: thêm 1 khoá template.
- `main.ts`: khởi động cron mới.
- `packages/shared-types`: thêm type mới.
- Frontend:
  - trang tìm ứng viên của tin: nút "Mời tất cả gợi ý";
  - trang chi tiết tin: thẻ "Tự động mời ứng viên";
  - trang "Lời mời": cài đặt tỉ lệ và nhãn "Tự động".

**Ghi chú triển khai backend (2026-11-10):**

- Thêm lối kích hoạt thứ tư ngoài ba lối ở mục 8: `PATCH` cài đặt tự mời của tin, khi bật lại, hạ ngưỡng điểm hoặc tăng số người cần tuyển lúc tin đang `PUBLISHED`.
- Bảo vệ tải (plan Q4): lọc rẻ bằng một câu SQL; mỗi lượt cron tối đa 60 giây; khoá Redis theo công ty để không chạy chồng; nhường event loop giữa các tin; cron xoay vòng công ty theo lần chạy gần nhất. Tin không còn ai đạt ngưỡng được đánh dấu "hết ứng viên" (`NO_MATCH` kiểm lại sau 3 giờ, `CANDIDATE_CAP` sau mốc đặt lại hằng ngày).
- Mục 8 được giữ sau khi đo (plan bước 7c–7d):
  - Lượt cron cho 10 công ty: event loop p99 22 ms như lúc không chạy; API nhẹ chậm thêm khoảng 14%.
  - Lúc phải tính nhiều embedding mới: API nhẹ chậm khoảng 2,5 lần trong 1–1,7 giây. Trang tìm ứng viên hiện có cũng gây mức này, nên không phải lý do riêng để tách.
  - Không tách worker, không cần AD mới.
- Mục 4: hạn mức không tính bằng hàm mà đọc từ cột `outreachInvitationDailyQuota` của gói; đã kiểm trên Neon ra đúng 8 / 14 / 86 (Dùng thử là hằng số 6 trong code).

## AD-24 — Bảng điểm lưu sẵn theo cặp tin–ứng viên (0.3)

**Ngày:** 2026-11-11 · **Phase liên quan:** không thuộc phase đánh số. Mục 0.3 của `docs/01-project/FEATURE_BACKLOG.md`, theo nhận xét của giáo viên ở buổi demo 05/11/2026. Kế hoạch chi tiết: `docs/06-backend/hiring-progress/PLAN.md`, `docs/05-frontend/phases/hiring-progress/PLAN.md`.

> **Trạng thái: ĐÃ CHỐT HƯỚNG (2026-11-10). ĐÃ TRIỂN KHAI BACKEND (2026-11-11), đã nạp bảng và kiểm trên Neon.** Mục 6 chốt 2026-11-11, sau số đo. Frontend (F1–F5) xong 2026-11-11, ghi chú ở `docs/05-frontend/phases/hiring-progress/PLAN.md`. Ghi chú triển khai chi tiết ở `docs/06-backend/hiring-progress/PLAN.md`.

**Bối cảnh:** trang tổng quan của nhà tuyển dụng cần số ứng viên phù hợp cho mọi tin đang hiển thị. Hiện chưa có điểm nào được lưu: trang tìm ứng viên và tự mời (AD-23) đều lọc SQL ≤ 50 người rồi chấm hybrid lúc chạy (khoảng 1 giây cho 50 người). Đo ngày 2026-11-11: 309/311 tin có hơn 50 người chung kỹ năng, nên muốn đếm đúng thì phải chấm cả pool. Trung vị pool là 438 người, chấm một tin mất khoảng 5 giây. Không chấm lúc mở trang được.

**Quyết định:**

1. **Bảng `job_candidate_match_scores`** lưu điểm mới nhất của từng cặp (tin, ứng viên): `score`, `semanticPending` (điểm rule-only vì chưa có embedding), `weightsVersion`, `scoredAt`. Thêm `JobPost.matchScoresAt`. Đây là **dữ liệu dẫn xuất**: xoá hết vẫn tính lại được.
2. **Phạm vi chấm:** mọi ứng viên có chung ≥ 1 kỹ năng đã duyệt với tin `PUBLISHED`. Không giới hạn số người, không lọc opt-in, đơn hay lời mời. Chỉ lưu kết quả có điểm. Tin hết hiển thị thì xoá dòng.
3. **Ngưỡng, lời mời và đơn không lưu trong bảng** mà so lúc đọc. Đổi ngưỡng tự mời của tin không cần chấm lại.
4. **Cùng bộ chấm** với trang tìm ứng viên và tự mời (`CandidateOutreachService`: cùng quy tắc, cùng cosine, cùng cách xử lý khi thiếu embedding), để điểm trong bảng khớp điểm nhà tuyển dụng thấy.
5. **Cập nhật:**
   - (a) khi tin chuyển `PUBLISHED` (tự đăng hoặc Admin duyệt): chấm riêng tin đó, chạy sau commit, không chờ;
   - (b) job đêm 3h30 giờ Việt Nam: chấm lại mọi tin đang hiển thị, tin chấm lâu nhất trước, giới hạn 45 phút mỗi lượt.

   Chạy chung process như AD-23 mục 8, nhường event loop giữa các lô. Tin đang hiển thị không sửa được nội dung, nên không cần lối "sửa tin".
6. **Job đêm nạp hồ sơ ứng viên một lần mỗi lượt** rồi dùng lại cho mọi tin.
   - Số đo: khoảng 80% thời gian chấm một tin là nạp hồ sơ. Mỗi hồ sơ nằm trong pool của khoảng 87 tin.
   - Chấm từng tin như (a) thì cả đêm ≈ 24 phút. Nạp một lần thì ≈ 2–3 phút.
   - Cách làm: `CandidateOutreachService` tách phần chấm thành `scoreProfiles(job, profiles, …)`, nhận hồ sơ đã nạp. `scoreCandidates` hiện có nạp hồ sơ rồi gọi lại hàm này, nên điểm ở mọi nơi vẫn từ một chỗ (mục 4).
   - Cache hồ sơ chỉ sống trong một lượt, trần 20.000 hồ sơ (vượt thì xoá sạch rồi nạp tiếp). Ứng viên sửa hồ sơ trong lúc chạy thì đêm sau mới vào bảng.
   - Lối (a) dùng cache mới, chỉ nạp hồ sơ của pool tin đó.
7. **Tự mời (AD-23) và trang tìm ứng viên vẫn chấm trực tiếp.** Chỉ chuyển sang đọc bảng sau khi mục 0.6 có chấm lại theo ứng viên (đánh dấu tường minh ứng viên "cần chấm lại", quét mỗi 15 phút; job đêm giữ làm lưới an toàn).

**Số đo (2026-11-11, Neon, chỉ đọc):**

- 311 tin, 1.523 ứng viên.
- 131.928 cặp. Ước bảng ≈ 34 MB, cả DB hiện là 35 MB.
- 1.521/1.523 hồ sơ đã có embedding đúng hash.
- Chi tiết ở Ghi chú triển khai của plan backend.
- **Lần nạp đầu (2026-11-11, có ghi):** 311 tin, 131.928 dòng, bảng thật 22 MB (thấp hơn ước 34 MB), chạy 301 giây. Dài hơn ước 2–3 phút ở mục 6 vì ước tính đó chưa tính phần ghi (≈ 118 giây) và phần nạp hồ sơ tin (≈ 73 giây). Vẫn rất xa giới hạn 45 phút.
- **Kiểm thử (2026-11-11, bước 8 của plan backend):**
  - mục 4 đúng: top 10 của bảng trùng trang tìm ứng viên ở tin có ≤ 50 người được tìm; ở 8 tin lớn nhất, 10/10 người trang tìm ứng viên trả về có cùng điểm trong bảng;
  - mục 3 đúng: đổi ngưỡng 80 → 70 thì số Phù hợp đổi ngay (19 → 46), không chấm lại;
  - mục 5a: tin có điểm khoảng 4 giây sau khi Admin bắt đầu duyệt;
  - mục 5b: một lượt đêm chạy 291 giây cho 312 tin, không làm chậm web (event loop p99 22,4 → 22,6 ms, `/api/health` p50 giữ 48 ms, danh sách tin công khai p50 475 → 485 ms). Giữ chạy chung process;
  - mục 7: giới hạn 50 của trang tìm ứng viên bỏ sót 8/114 người phù hợp (≈ 7%) ở 8 tin lớn nhất. Lợi ích chính của việc chuyển sang đọc bảng sau 0.6 là nhanh hơn.

**Phương án không chọn:**

- *Gắn vào cron 15 phút của 0.2:* lượt tự mời chỉ có 60 giây (đủ khoảng 38 tin pool 50), không đủ cho pool đầy đủ. Một cron cũng không nên làm hai việc.
- *Chấm phần thay đổi theo thời gian sửa của ứng viên:* dễ sót, vì sửa kỹ năng không đổi `updatedAt` của ứng viên. Việc này để 0.6 làm bằng đánh dấu tường minh.
- *Chấm lúc mở trang:* quá chậm (mục Bối cảnh).
- *Chỉ lưu dòng điểm cao để giảm dung lượng:* ngưỡng của tin cho chỉnh 0–100, nên dòng nào cũng có thể cần.
- *Job đêm gọi `scorePool` cho từng tin (bản đầu của plan):* ≈ 24 phút, sát ngưỡng 30 phút đặt ra ở bước 0, và hầu hết thời gian là nạp lại cùng một hồ sơ.

**Ảnh hưởng:**

- 1 bảng mới, `JobPost.matchScoresAt`, 1 migration viết tay.
- Module mới `apps/server/src/modules/match-scores/`, 1 cron, 1 script chạy tay.
- `job-posts.service.ts`: gọi lối kích hoạt (a).
- 1 endpoint dashboard; mở rộng `AutoOutreachStatus` và thêm `JobPost.matchedCount` (danh sách tin của Employer) trong `packages/shared-types`.
- `candidate-outreach.service.ts`: tách `scoreProfiles` và thêm `loadJobProfile` public (mục 6). Hành vi của trang tìm ứng viên, tự mời và chấm lúc gửi lời mời không đổi.

## AD-25 — Hệ thống tự xử lý hồ sơ ứng tuyển (0.4): tự chuyển "Đang xem xét", đề xuất từ chối, nhắc hằng tuần, tự đóng hồ sơ của tin đã đóng (sửa một phần AD-13)

**Ngày:** 2026-11-11 · **Phase liên quan:** không thuộc phase đánh số. Mục 0.4 của `docs/01-project/FEATURE_BACKLOG.md`, theo nhận xét của giáo viên ở buổi demo 05/11/2026 ("chờ 40 ngày, 70 ngày rồi vẫn còn đang chờ xử lý", "chưa thấy tính tự động"). Kế hoạch chi tiết: `docs/06-backend/application-automation/PLAN.md`, `docs/05-frontend/phases/application-automation/PLAN.md`.

> **Trạng thái: ĐÃ CHỐT HƯỚNG (2026-11-11, chủ dự án duyệt từng điểm). ĐÃ TRIỂN KHAI BACKEND VÀ FRONTEND (2026-11-12): backend đã chạy và kiểm trên Neon, frontend F1–F6 đã kiểm trên trình duyệt.** Ba câu hỏi nhỏ của plan backend (Q1–Q3) đã chốt 2026-11-12. Ghi chú triển khai và số đo ở `docs/06-backend/application-automation/PLAN.md`. Lượt chạy đầu trên Neon đã đổi 387 hồ sơ (258 sang "Đang xem xét", 129 sang "Tin đã đóng"); đo tải lượt 8h30 cho thấy web không chậm đi, nên giữ chạy chung process (mục 9).

**Bối cảnh:** hồ sơ nằm ở "Chờ duyệt" hàng chục ngày mà hệ thống không làm gì; nhà tuyển dụng phải tự mở từng hồ sơ. AD-13 mục 3 cấm hệ thống đổi `ApplicationStatus` và cấm tự sắp danh sách đơn theo điểm. Từ 0.3 (AD-24) đã có bảng điểm lưu sẵn, nên đọc điểm của mọi hồ sơ không còn đắt.

**Tham khảo cách làm của các nền tảng khác (tìm ngày 2026-11-11):**

- Tài liệu chính thức của Greenhouse, LinkedIn và Indeed: tự từ chối chỉ dựa trên **câu hỏi sàng lọc bắt buộc** do nhà tuyển dụng đặt, không dựa trên điểm phù hợp. LinkedIn và Indeed gửi thư từ chối trễ 3 ngày.
- Blog của nhà cung cấp và tư vấn (không phải chuẩn ngành): chia ba dải, tự chuyển bước khi điểm cao, người xem ở dải giữa, điểm thấp đưa vào nhóm chờ rà thay vì tự từ chối.
- **Không tìm thấy** nền tảng nào công bố việc tự đóng hồ sơ vì nhà tuyển dụng để quá lâu, hay chu kỳ nhắc nhà tuyển dụng. Các con số ở dưới (7, 14, 30 ngày; ngưỡng 50) vì vậy là **số do thiết kế, không có nguồn**.

**Quyết định:**

1. **Điểm ở trang "Ứng viên" đọc từ bảng điểm của AD-24**, không chấm lúc mở trang. Hồ sơ không có dòng điểm (tin không còn hiển thị, ứng viên không chung kỹ năng nào với tin, hoặc chưa tới lượt chấm đêm) hiện "Chưa có điểm" và không được hệ thống tự xử lý theo điểm.
2. **Ba dải theo điểm, áp cho hồ sơ "Chờ duyệt" của tin đang hiển thị:**
   - điểm ≥ X: hệ thống **tự chuyển** sang "Đang xem xét". Có công tắc theo tin `JobPost.autoReviewEnabled`, mặc định bật. Công tắc này **chỉ** điều khiển bước chuyển này; đề xuất từ chối, nhắc tuần và tự đóng (mục 5–8) không phụ thuộc nó;
   - Y ≤ điểm < X: để nguyên cho người xem;
   - điểm < Y: hệ thống **đề xuất từ chối**, nhà tuyển dụng bấm xác nhận một lần cho cả nhóm. Hệ thống **không bao giờ tự từ chối**.
3. **Ngưỡng:** X dùng lại `JobPost.autoOutreachMinScore` (mặc định 80), để "Phù hợp" có một nghĩa ở tự mời, tiến độ tuyển và xử lý hồ sơ. Y là cột mới `JobPost.rejectSuggestBelowScore` (mặc định 50, phải nhỏ hơn X), sửa theo từng tin.
4. **Thứ tự mặc định theo điểm:** tab "Chờ duyệt" và "Đang xem xét" của trang "Ứng viên", và trang hồ sơ theo tin, mặc định xếp "Phù hợp nhất". Nhà tuyển dụng vẫn đổi được.
5. **Nhắc hằng tuần:** thứ Hai 8h (giờ Việt Nam), mỗi công ty một thông báo gộp cho mọi employer của công ty, chỉ khi còn việc tồn. "Tồn" là hồ sơ đứng yên quá 7 ngày, tính từ dữ liệu sẵn có: "Chờ duyệt" tính từ ngày nộp; trạng thái sau tính từ lần đổi trạng thái gần nhất (`application_status_history`); hồ sơ đã phỏng vấn tính từ buổi phỏng vấn gần nhất đã diễn ra. Không thêm cột, không cho công ty chỉnh số ngày.
6. **Trạng thái mới `JOB_CLOSED` ("Tin đã đóng")** cho hồ sơ bị hệ thống đóng vì tin đã ngừng tuyển (`EXPIRED`, `CLOSED`, `TAKEN_DOWN`). Là trạng thái cuối. Không dùng `REJECTED`, vì chưa ai đánh giá ứng viên và số liệu phễu sẽ sai. Ứng viên nhận thông báo "tin đã ngừng nhận hồ sơ", không phải "không được chọn".
7. **Lịch tự đóng sau khi tin đóng**, hệ thống ghi lịch sử với `actorId = null`:

   | Nhóm hồ sơ | Tự đóng |
   |---|---|
   | Chờ duyệt | ngay, không chờ: ở lượt chạy hằng ngày đầu tiên sau khi tin đóng |
   | Đang xem xét; Rút gọn / Mời phỏng vấn chưa có buổi nào diễn ra và không có lịch sắp tới | sau 14 ngày, lần nhắc tuần trước đó báo ngày sẽ đóng |
   | Có lịch phỏng vấn sắp tới | không đóng |
   | Đã phỏng vấn, chưa có kết quả | **không** tự đóng, trừ khi tin bật mục 8 |

8. **Công tắc theo tin `JobPost.autoCloseInterviewedEnabled` (mặc định tắt):** khi bật, hồ sơ đã phỏng vấn mà chưa có kết quả được tự đóng sau 30 ngày, tính từ mốc muộn hơn giữa ngày tin đóng và buổi phỏng vấn gần nhất đã diễn ra. Chỉ áp khi tin đã đóng: tin còn mở thì chỉ nhắc. Khi tắt, hệ thống chỉ nhắc và trang "Ứng viên" có nhóm lọc "Cần kết quả".
9. **Chạy nền chung process**, như AD-23 mục 8 và AD-24: thêm một cron hằng ngày (tự chuyển, tự đóng) và một cron hằng tuần (nhắc). Tự chuyển còn chạy ngay sau khi ứng viên nộp đơn, nếu đã có điểm trong bảng.

**Sửa so với AD-13:**

- Mục 3, vế "không đổi `ApplicationStatus`": hệ thống được tự đổi theo đúng hai lối ở trên (`PENDING → REVIEWING` theo điểm; `→ JOB_CLOSED` theo tin đã đóng). Vế "không ẩn/loại ứng viên" **giữ nguyên**: điểm không bao giờ tự từ chối ai.
- Mục 3 và mục 9, vế "không sắp xếp danh sách đơn theo điểm ở thứ tự mặc định": bỏ, thay bằng mục 4 ở trên.
- Phần còn lại của AD-13 (điểm kèm bằng chứng, thiếu dữ liệu không trừ điểm) giữ nguyên.

**Phương án không chọn:**

- *Tự từ chối theo điểm:* không nền tảng nào trong các tài liệu tìm được làm vậy; từ chối không hoàn tác được và gửi email cho ứng viên; điểm chỉ là gợi ý (AD-13).
- *Tự từ chối theo câu hỏi sàng lọc (kiểu LinkedIn, Greenhouse):* hệ thống chưa có câu hỏi sàng lọc; là việc riêng ở backlog mục 3.
- *Dùng `REJECTED` cho hồ sơ của tin đã đóng:* sai nghĩa với ứng viên, làm bẩn phễu và số "Phù hợp" của 0.3.
- *Tự đóng hồ sơ đã phỏng vấn mặc định:* người đã phỏng vấn cần câu trả lời thật; hệ thống không biết kết quả buổi phỏng vấn. Để công ty tự bật theo tin.
- *Cho công ty nhập số ngày nhắc / số ngày tự đóng:* thêm cài đặt ít ai chỉnh; để hằng số trong code.
- *Chấm điểm trực tiếp ở trang "Ứng viên":* lý do như AD-24 (quá chậm cho mọi tin của công ty).

**Ảnh hưởng:**

- `schema.prisma` + 1 migration viết tay: `ApplicationStatus.JOB_CLOSED`; `NotificationType.APPLICATIONS_NEED_ATTENTION`; `JobPost.rejectSuggestBelowScore`, `JobPost.autoCloseInterviewedEnabled`, `JobPost.autoReviewEnabled`.
- Module mới `apps/server/src/modules/application-automation/` (service, repository, 2 cron, 1 script chạy tay); `applications` mở một lối đổi trạng thái cho hệ thống và thêm điểm, sort, bộ lọc gợi ý vào `GET /employer/applications`.
- Mọi chỗ liệt kê `ApplicationStatus` phải thêm `JOB_CLOSED`: state machine, `statusCounts`, nhãn ở server và web, câu đếm "Phù hợp" của AD-24, công cụ của chatbot hỗ trợ, bộ sinh dữ liệu demo.
- Đơn `JOB_CLOSED` không nộp lại được (sửa 2026-11-12 sau bước 0 của plan backend): tin `EXPIRED`, `CLOSED`, `TAKEN_DOWN` hiện không có lối hiển thị lại. Khi có tính năng gia hạn tin (`FEATURE_BACKLOG.md` mục 4) thì cho nộp lại cùng lối với đơn `CANCELLED`.
- Frontend: trang "Ứng viên", trang hồ sơ theo tin, thẻ cài đặt ở trang tin, form tạo tin, nhãn trạng thái phía ứng viên và Admin, trung tâm thông báo.

## AD-26 — Ứng viên thấy nhiều việc phù hợp, xếp theo ưu tiên (0.5): "Việc làm phù hợp" đọc bảng điểm, điểm trên `/jobs`, job alert tự động, độ hoàn thiện hồ sơ (sửa một phần AD-14)

**Ngày:** 2026-11-12 · **Phase liên quan:** không thuộc phase đánh số. Mục 0.5 của `docs/01-project/FEATURE_BACKLOG.md`, theo nhận xét của giáo viên ở buổi demo 05/11/2026 ("hệ thống sẽ giúp em làm sao tìm được công việc phù hợp với mình nhất", "không phải chỉ có một cái phù hợp mà có rất nhiều cái phù hợp tại vì có quá nhiều tiêu chí", "tự động nó làm"). Kế hoạch chi tiết: `docs/06-backend/job-discovery/PLAN.md`, `docs/05-frontend/phases/job-discovery/PLAN.md`.

> **Trạng thái: ĐÃ CHỐT HƯỚNG (2026-11-12, chủ dự án duyệt từng điểm trong buổi trao đổi). BACKEND XONG (bước 0–9, 2026-11-13); FRONTEND XONG (F1–F6, 2026-11-13, `docs/05-frontend/phases/job-discovery/PLAN.md`).** Bước 0 (đo trên Neon, chỉ đọc) xong 2026-11-13. Kết quả ở plan backend, đã dẫn tới chỉnh trọng số ở mục 8. Bước 1 (schema, migration `20261113120000_add_job_discovery`) đã áp lên Neon 2026-11-13. Bước 2 (“Việc làm phù hợp” đọc bảng điểm) bước 3 (độ hoàn thiện hồ sơ, `GET /candidate/profile-completeness`) bước 4 (`GET /job-posts` theo người xem, sắp theo điểm, bộ lọc mới) bước 5 (job alert trong ứng dụng: module `job-alerts`, `NotificationsService.upsertDaily`, `GET`/`PATCH /candidate/job-alert-settings`) bước 6 (email gộp và nhắc thêm kỹ năng lúc 8h, script `job-alerts`) và bước 7 (`NotificationType` của shared-types thêm `JOB_ALERT`, `PROFILE_SKILLS_REMINDER`; các kiểu khác của bước 7 đã thêm dần ở bước 2–5) xong 2026-11-13. Bước 8 (kiểm thử qua gateway 8080: "Việc làm phù hợp", `/job-posts` p50 539–617 ms, job alert realtime gộp "2 tin", email gộp, nhắc một lần, độ hoàn thiện) xong 2026-11-13, kết quả ở plan backend.
>
> Số đo chính của bước 0:
> - mỗi ứng viên có trung vị 61 tin điểm ≥ 20;
> - 46% tin đang hiển thị đăng quá 30 ngày;
> - một trang "Việc làm phù hợp" ≈ 0,8 giây (đường cũ 1,36 giây);
> - nếu 20 tin gần nhất được duyệt cùng ngày, 31% ứng viên nhận báo sẽ nhận ≥ 2 tin.

**Bối cảnh:**

- "Việc làm phù hợp" (`JobRecommendationService.getTopMatches`, AD-14) chấm lúc mở trang: SQL lấy ≤ 50 tin đăng trong 30 ngày gần nhất, chấm rule cho cả 50, chấm hybrid lại top 20, trả top 10 có điểm ≥ 20. Hệ quả:
  - tin đăng quá 30 ngày không bao giờ hiện;
  - tin có điểm hybrid cao mà điểm rule thấp có thể bị bỏ sót;
  - thứ tự có thể lệch với điểm nhà tuyển dụng thấy trong bảng điểm (AD-24);
  - tin đã ứng tuyển vẫn hiện;
  - mỗi thẻ chỉ có "Phù hợp x%", không có lý do.
- Từ 0.3 (AD-24) đã có điểm hybrid của mọi cặp (tin đang hiển thị, ứng viên có chung ≥ 1 kỹ năng), nhưng phía ứng viên chưa dùng.
- `/jobs` chỉ hiện 20 tin đầu (API có `cursor` nhưng trang không có "Xem thêm"), không có điểm phù hợp, không sắp xếp được. Bộ lọc kỹ năng liệt kê toàn bộ danh mục thành chip và buộc tin có **đủ** mọi kỹ năng đã chọn.
- Chưa có job alert. Ứng viên chưa có kỹ năng nào không nằm trong bảng điểm, nên đứng ngoài mọi tính năng tự động mà không được báo.
- Thanh độ hoàn thiện (`CompletenessBar`) chỉ hiện sau khi bấm "Phân tích hồ sơ" (gọi LLM, có hạn mức), và lấy số từ bản chụp của lần phân tích trước.

**Quyết định:**

1. **"Việc làm phù hợp" đọc từ bảng điểm của AD-24.**
   - Lấy các tin đang hiển thị có dòng điểm của ứng viên, xếp theo điểm, **bỏ giới hạn 30 ngày**, có "Xem thêm" thay cho top 10 cố định.
   - Mỗi trang chấm đầy đủ lại (cùng bộ chấm hybrid) các tin được hiển thị, để có `MatchResult` làm lý do xếp hạng và để điểm phản ánh hồ sơ mới nhất. Điểm hiện trên thẻ là điểm vừa chấm.
   - **Dự phòng:** ứng viên chưa có dòng nào trong bảng (mới tạo hồ sơ, hoặc vừa thêm kỹ năng đầu tiên mà chưa tới lượt đêm) thì dùng đường chấm trực tiếp hiện có, bỏ giới hạn 30 ngày. Khi 0.6 có chấm lại theo ứng viên thì đường này chỉ còn là lưới an toàn.
   - **Loại tin đã ứng tuyển** (có đơn ở mọi trạng thái trừ `CANCELLED`) và **tin mà ứng viên đã nhận lời mời** (lời mời `PENDING`, `ACCEPTED`, `DECLINED`; lời mời `EXPIRED` không loại).
2. **Lý do xếp hạng theo từng tiêu chí** hiện trên mỗi thẻ, lấy từ `MatchResult` đã có: kỹ năng bắt buộc x/y, kỹ năng ưu tiên, kinh nghiệm, học vấn, mức tương đồng nội dung, kỹ năng còn thiếu. Không thêm tiêu chí chấm mới.
3. **Địa điểm chỉ dùng để lọc, không vào công thức chấm.** Trọng số đã hiệu chỉnh ở GĐ2/GĐ3 giữ nguyên, bảng điểm không phải chấm lại.
4. **`GET /job-posts` (công khai) nhận token ứng viên nhưng không bắt buộc** (`optionalAuthenticate`).
   - Khách chưa đăng nhập nhận đúng kết quả như cũ.
   - Ứng viên đăng nhập nhận thêm trên từng tin: điểm từ bảng điểm, đã lưu, đã ứng tuyển. Họ được dùng `sort=match` và bộ lọc "Chỉ tin phù hợp với tôi" (≥ 70).
   - Không tách endpoint riêng, để chỉ có một danh sách tin.
5. **Bộ lọc mới ở `/jobs`, chỉ dựa trên cột đã có:**
   - kinh nghiệm yêu cầu (`minExperienceYears`);
   - lương: có ghi rõ / thoả thuận;
   - kỹ năng: "có ít nhất một" hoặc "đủ tất cả";
   - từ khoá tìm cả trong tên kỹ năng của tin;
   - kèm tổng số kết quả.

   Không thêm cột mới cho tin (hình thức làm việc, cấp bậc). Không làm tìm không dấu, vì cần `unaccent` hoặc cột chuẩn hoá, tức là thay đổi hạ tầng DB, nên làm riêng.
6. **Job alert tự động dựa trên bảng điểm**, ứng viên không phải lưu bộ lọc:
   - Khi tin chuyển `PUBLISHED` và lối (a) của AD-24 chấm xong tin đó, hệ thống báo cho ứng viên có điểm ≥ **max(ngưỡng tự mời của tin, 70)**. Lượt chấm đêm **không** sinh báo: chỉ tin mới được báo.
   - Bỏ qua: ứng viên đã ứng tuyển hoặc đã nhận lời mời của tin đó (cùng quy tắc mục 1); ứng viên tắt job alert; tin khác thành phố nếu ứng viên bật "chỉ thành phố của tôi".
   - Mỗi cặp (ứng viên, tin) chỉ được báo một lần, ghi ở bảng mới `job_alerts`.
   - **Thông báo trong ứng dụng gửi ngay nhưng gộp theo ngày.** Mỗi ứng viên có một thông báo `JOB_ALERT` mỗi ngày. Các tin tiếp theo trong ngày **cập nhật** thông báo đó ("N tin mới phù hợp với bạn"), đánh dấu lại là chưa đọc và đẩy realtime. Đây là lối mới của module `notifications`, vì `dedupeKey` hiện chỉ bỏ qua bản trùng.
   - **Email gộp mỗi ngày một lần** (8h giờ Việt Nam), liệt kê các tin mới chưa gửi email, chỉ gửi khi có tin. Đi qua outbox (AD-8) như mọi email khác.
   - **Bật sẵn** cho mọi ứng viên, tắt được trong Cài đặt (job alert, email job alert, chỉ thành phố của tôi). Khác lời mời của AD-15 (phải tự bật), vì job alert không công khai gì của ứng viên.
7. **Nhắc một lần cho ứng viên chưa có kỹ năng:** thông báo `PROFILE_SKILLS_REMINDER` kèm email, gửi một lần duy nhất cho mỗi ứng viên (khoá `dedupeKey` theo ứng viên), cho tài khoản đã tạo từ 24 giờ trở lên mà chưa có kỹ năng nào.
8. **Độ hoàn thiện hồ sơ tính bằng code, luôn hiện, không gọi LLM.**
   - Endpoint riêng, tính trực tiếp mỗi lần gọi, không đọc bản chụp `CandidateProfileInsight`.
   - **Tám mục, chia theo hậu quả khi thiếu** (chốt 2026-11-13):

     | Nhóm | Mục | Trọng số |
     |---|---|---|
     | Cửa vào: thiếu là mất hẳn một tính năng | Kỹ năng (không có gợi ý, báo tin, không được tìm thấy) | 30 |
     | | CV (nộp đơn bắt buộc chọn CV) | 15 |
     | | Bật cho nhà tuyển dụng liên hệ (không nhận lời mời, kể cả tự động) | 10 |
     | Ảnh hưởng điểm phù hợp (trọng số `hybrid-v2`: kỹ năng ≈ 43%, nội dung 40%, kinh nghiệm ≈ 13%, học vấn ≈ 4%) | Kinh nghiệm | 15 |
     | | Dự án (vào văn bản nội dung; với sinh viên thường thay cho kinh nghiệm) | 10 |
     | | Tiêu đề và giới thiệu (vào văn bản nội dung) | 5 |
     | | Học vấn **có chọn ngành trong danh mục** (không chọn ngành thì bộ chấm coi như chưa có) | 10 |
     | Chỉ dùng để lọc | Thành phố | 5 |

     Thứ tự giữa các nhóm có căn cứ trong code. Con số trong từng nhóm là **số do thiết kế**. Riêng nhóm "ảnh hưởng điểm" được chỉnh ngày 2026-11-13 theo khảo sát NACE: kinh nghiệm 10 → 15, tiêu đề/giới thiệu 10 → 5. Nguồn:
     - *Job Outlook 2022*: thực tập ở chính công ty 4,4/5; thực tập cùng ngành 4,3; ngành học 3,8; kinh nghiệm làm việc chung 3,7; GPA 3,1.
     - *Job Outlook 2026 Spring Update*: khi hai ứng viên ngang nhau, nhà tuyển dụng chọn người có kinh nghiệm thực tập.

     Đây là khảo sát nhà tuyển dụng ở Mỹ, chỉ dùng để định hướng. Link và số đo ở bước 0 của plan backend.
   - **"Nên làm trước" theo từng ứng viên:** một mục còn thiếu được chọn từ chính các tin hợp nhất với ứng viên (trang đầu "Việc làm phù hợp"). Thứ tự: thiếu kỹ năng thì luôn là kỹ năng; sau đó mục mà ≥ 3/10 tin hợp nhất cần nhưng hồ sơ chưa có dữ liệu (tin yêu cầu kinh nghiệm mà kinh nghiệm `UNKNOWN`; tin ghi ngành mà học vấn `UNKNOWN`), kèm số tin làm bằng chứng; không có thì mục thiếu có trọng số cao nhất. Tính bằng code từ `MatchResult`, không gọi LLM.
   - **Lời khuyên nói "giúp điểm chính xác hơn", không hứa "tăng điểm":** theo AD-13, mục thiếu bị bỏ ra khỏi công thức, nên khai ngành khác hoặc ít năm hơn tin yêu cầu có thể làm điểm giảm.
   - Độ hoàn thiện **chỉ để hiển thị**, không ảnh hưởng điểm phù hợp hay độ tin cậy. Giữ D10 của candidate-insights và quy tắc "thiếu dữ liệu không trừ điểm" của AD-13. Độ tin cậy của bộ chấm vẫn tính trên bốn cờ cũ của `CandidateMatchProfile.completeness`; tám mục mới tính riêng, không sửa cờ đó.
   - Gợi ý thiếu kỹ năng và lệch ngành (`SKILL_GAP`, `INDUSTRY_MISMATCH`, do code tạo) hiện ở trang "Việc làm phù hợp", tính từ danh sách đang xem.

**Sửa so với AD-14:**

- "Việc làm phù hợp" không còn chấm toàn bộ lúc mở trang và không còn giới hạn 30 ngày (mục 1). `getTopMatches`, mà trợ lý hồ sơ đang dùng, đi cùng lối mới để hai nơi ra cùng một danh sách.
- "Phân tích hồ sơ" thu hẹp về phần LLM làm: đổi tên thành "Nhận xét cách viết hồ sơ (AI)", thẻ kết quả chỉ hiện điểm mạnh và gợi ý cách viết. Điểm độ hoàn thiện và gợi ý do code tạo chuyển ra ngoài (mục 8). Backend của chức năng phân tích và hạn mức giữ nguyên; không xoá cột hay dữ liệu đã lưu.
- Phần còn lại của AD-14 ("LLM chỉ diễn đạt", không gọi LLM ở "Việc làm phù hợp") giữ nguyên.

**Phương án không chọn:**

- *Giữ chấm trực tiếp, chỉ nới giới hạn 30 ngày:* vẫn chỉ xét 50 tin, vẫn lệch điểm với phía nhà tuyển dụng, không phân trang được.
- *Đưa địa điểm vào công thức chấm:* phải hiệu chỉnh lại trọng số đã có căn cứ ở GĐ2/GĐ3 và chấm lại cả bảng. Lọc là đủ cho nhu cầu "tìm việc gần nhà".
- *Job alert theo bộ lọc ứng viên tự lưu (kiểu TopCV):* chỉ là khớp điều kiện, ứng viên phải tự tạo, không thể hiện được phần tự động. Để lại ở backlog mục 3.
- *Ngưỡng báo dùng thẳng ngưỡng của tin:* nhà tuyển dụng hạ ngưỡng thấp thì ứng viên nhận tin rác. *Ngưỡng riêng hoàn toàn:* có hai nghĩa "phù hợp". Chọn ngưỡng của tin, có sàn 70.
- *Mỗi tin một thông báo và một email:* Admin duyệt nhiều tin cùng lúc thì thành spam.
- *Endpoint danh sách tin riêng cho ứng viên:* hai danh sách, hai bộ lọc phải giữ khớp nhau.
- *Đưa độ hoàn thiện vào điểm:* điểm đo độ hợp giữa hồ sơ và một tin, không đo hồ sơ tốt hay dở.

**Ảnh hưởng:**

- `schema.prisma` + 1 migration viết tay:
  - `NotificationType.JOB_ALERT`, `NotificationType.PROFILE_SKILLS_REMINDER`;
  - `Candidate.jobAlertEnabled`, `Candidate.jobAlertEmailEnabled`, `Candidate.jobAlertSameCityOnly`;
  - bảng `job_alerts`;
  - index `(candidateId, score)` trên `job_candidate_match_scores`.
- `job-matching`: "Việc làm phù hợp" đọc bảng điểm, có phân trang và lý do; `getTopMatches` đi cùng lối.
- `job-posts`: `GET /job-posts` có `optionalAuthenticate`, thông tin theo người xem, `sort=match`, bộ lọc mới, tổng số.
- `candidate-insights`: endpoint độ hoàn thiện.
- Module mới `apps/server/src/modules/job-alerts/` (service, repository, cron email hằng ngày, cron nhắc một lần, API cài đặt, script chạy tay). `match-scores` gọi job alert sau lối (a). `notifications` thêm lối cập nhật thông báo gộp theo ngày.
- `packages/shared-types`: kiểu mới cho danh sách gợi ý, thông tin theo người xem, độ hoàn thiện, cài đặt job alert.
- Frontend: "Việc làm phù hợp", `/jobs`, `/profile`, Cài đặt, trung tâm thông báo, FAQ của chatbot hỗ trợ.

## AD-27 — Chấm lại theo ứng viên gần thời gian thực (0.6): đánh dấu tường minh, chờ người dùng ngừng sửa rồi chấm, tự mời và trang tìm ứng viên đọc bảng điểm (sửa một phần AD-23, AD-24)

**Ngày:** 2026-11-14 · **Phase liên quan:** không thuộc phase đánh số. Mục 0.6 của `docs/01-project/FEATURE_BACKLOG.md`, theo nhận xét của giáo viên ở buổi demo 05/11/2026 ("dữ liệu của mình liên tục đẩy lên… hồ sơ người ta liên tục đẩy lên, em phải xử lý được những cái đó", "tự động nó làm"). Kế hoạch chi tiết: `docs/06-backend/live-rescore/PLAN.md`, `docs/05-frontend/phases/live-rescore/PLAN.md`.

> **Trạng thái: ĐÃ TRIỂN KHAI BACKEND (2026-11-14, bước 0–11 của `docs/06-backend/live-rescore/PLAN.md`, đã kiểm qua gateway 8080 và đo tải 200 ứng viên một đợt). Frontend chưa làm.** Hướng chốt cùng ngày, chủ dự án duyệt từng điểm trong buổi trao đổi. Q1–Q6 của plan backend đã chốt cùng ngày (chấm lại theo tin khi danh mục đổi; thêm cột `matchProfileChangedAt`; job alert lần đầu dùng lại `JOB_ALERT`; script mô phỏng gọi HTTP API; tóm tắt lượt gần nhất lưu ở Redis; realtime cho nhà tuyển dụng qua sự kiện Socket.IO `match-scores:updated`, tối đa một sự kiện mỗi công ty mỗi 15 giây, dự phòng bằng `refetchOnWindowFocus`). Bước 0 của plan (đo, chỉ đọc) đã làm ngày 2026-11-14. Kết quả dẫn tới hai quyết định chủ dự án chốt cùng ngày, ghi ở mục 5 và mục 11:
> - **Q8:** chấm theo lô thay cho từng ứng viên;
> - **Q7:** model embedding chạy trong một `worker_threads` duy nhất.

**Bối cảnh:**

- Bảng điểm `job_candidate_match_scores` (AD-24) chỉ cập nhật khi tin chuyển `PUBLISHED` (lối a) và ở lượt đêm 3h30. Ứng viên mới hoặc vừa sửa hồ sơ phải chờ tới đêm mới có điểm. Hệ quả:
  - số "Phù hợp" (0.3) cũ tới gần 24 giờ;
  - đơn của ứng viên chưa có điểm không được tự chuyển "Đang xem xét" (AD-25 mục 1);
  - "Việc làm phù hợp" của ứng viên chưa có dòng điểm đi đường chấm trực tiếp (AD-26 mục 1, dự phòng); `/jobs` phải ghi "điểm cập nhật hằng đêm".
- Tự mời (AD-23) và trang tìm ứng viên vẫn chấm trực tiếp trên ≤ 50 người lọc bằng SQL (AD-24 mục 7), bỏ sót khoảng 7% người phù hợp ở tin lớn. Tin bị đánh dấu `NO_MATCH` chỉ được kiểm lại sau 3 giờ; ứng viên bật cho liên hệ hay thêm kỹ năng không xoá được dấu này.
- Không suy được "ai vừa đổi hồ sơ" từ `Candidate.updatedAt`, vì sửa kỹ năng, học vấn, kinh nghiệm, dự án không đổi cột này (AD-24, phương án không chọn).
- Script `seed-large-demo` ghi thẳng bằng Prisma, không qua service, nên không kích hoạt việc tự động nào. Chưa có cách demo "dữ liệu đổ vào liên tục".

**Quyết định:**

1. **Đánh dấu tường minh bằng một cột trên `Candidate`:** `matchRescoreRequestedAt DateTime?` (chủ dự án chọn cách A, 2026-11-14). Mọi chỗ ghi dữ liệu mà bộ chấm đọc đặt cột này bằng `now()`:
   - `CandidateService`: `updateProfile` (tiêu đề, giới thiệu), thêm / sửa / xoá kỹ năng, học vấn (kể cả đặt học vấn hiện tại), kinh nghiệm, dự án;
   - `CandidateCvImportService.importFromCv` (AI trích xuất CV);
   - phía danh mục: Admin duyệt / từ chối / gộp kỹ năng, duyệt / gộp ngành: đánh dấu **mọi** ứng viên có kỹ năng hoặc ngành đó bằng một câu SQL (mục 3 của buổi trao đổi). *Chính xác hoá khi làm bước 2 (2026-11-14):* danh sách người lấy **trước** khi đổi (từ chối / gộp xoá hoặc chuyển liên kết), đánh dấu sau khi đổi thành công. Lối ngành là sửa tên rồi duyệt / từ chối / gộp; duyệt ngành chỉ đổi trạng thái mà bộ chấm không đọc trạng thái ngành, nên không đánh dấu. Cron gộp tự động mục PENDING (LLM) cũng đánh dấu như Admin gộp. *Bước 5 (Q1, 2026-11-14):* cùng lúc lấy người, lấy luôn các tin đang hiển thị gắn mục đó; sau khi đổi thì xếp các tin này vào một hàng chờ trong bộ nhớ của lượt chấm theo ứng viên, chấm lại theo tin (`rescoreJob`, không sinh job alert) sau phần theo ứng viên, trong cùng giới hạn thời gian. Hàng chờ mất khi khởi động lại server (lượt đêm sửa). Các dòng do hàng chờ này ghi không có việc kéo theo của mục 6, giống lối theo tin hiện có.

   Chứng chỉ, giải thưởng, ảnh đại diện không vào bộ chấm nên không đánh dấu. Bật / tắt `isOpenToOutreach` không đổi điểm nên không đánh dấu, nhưng xoá dấu "hết ứng viên" và kích hoạt tự mời (mục 6).
2. **Chỉ xoá dấu khi dấu không mới hơn lúc bắt đầu chấm** (`UPDATE … SET "matchRescoreRequestedAt" = NULL WHERE "matchRescoreRequestedAt" <= <lúc bắt đầu>`). Ứng viên sửa tiếp trong lúc đang chấm thì dấu mới còn lại và được chấm ở lượt sau.
3. **Hai lối kích hoạt, cùng một hàm "rút hàng":**
   - **chờ người dùng ngừng sửa (debounce):** mỗi lần đánh dấu thì đặt lại hẹn giờ của ứng viên đó; hết khoảng chờ (mặc định 45 giây, trong khoảng 30–60 giây chủ dự án duyệt) thì gọi lượt chấm. Hẹn giờ nằm trong bộ nhớ của process;
   - **cron mỗi 15 phút:** chấm mọi ứng viên còn dấu. Đây là lưới an toàn khi server khởi động lại (hẹn giờ mất nhưng dấu còn trong DB) hoặc khi lượt trước hết thời gian.

   Lượt chấm đêm của AD-24 giữ nguyên.
4. **Chấm lại một ứng viên = chấm hồ sơ đó với mọi tin đang hiển thị có chung ≥ 1 kỹ năng `APPROVED`**, bằng **cùng bộ chấm** với bảng điểm (AD-24 mục 4: cùng quy tắc, cùng cosine, cùng cách xử lý thiếu embedding), rồi thay toàn bộ dòng điểm của ứng viên với các tin đang hiển thị trong một transaction. Tin không còn chung kỹ năng thì dòng bị xoá. Kết quả phải bằng đúng kết quả chấm theo tin; có test so hai chiều.
5. **Bảo vệ tải, chạy chung process** (giữ AD-23 mục 8; chủ dự án chốt không tách process riêng, 2026-11-14; model embedding chạy trong một luồng phụ của cùng process, xem mục 11):
   - mỗi lúc chỉ một lượt chấm; chấm **lần lượt từng lô** ứng viên (mặc định 50 người, dấu cũ nhất trước); nhường event loop giữa hai lô (sửa sau bước 0, Q8 của plan):
     - mỗi lô dùng chung một câu lấy pool ngược, một lần nạp hồ sơ, một câu hash và một câu cosine;
     - mỗi lô ghi điểm và xoá dấu trong **một** transaction. Mục 2 áp theo lúc bắt đầu lô.
     - Lý do: bước 0 đo thời gian chấm gần như toàn là round trip tới Neon (~44 ms mỗi câu từ máy dev). Chấm từng người mất khoảng 0,7 giây mỗi người (11 câu cộng 4 round trip ghi), 200 người khoảng 140 giây. Theo lô thì ước khoảng 17 round trip mỗi lô, 200 người khoảng 10 giây;
   - mỗi lượt có giới hạn thời gian (mặc định 60 giây); hết giờ thì dừng, người còn lại giữ dấu;
   - giới hạn số embedding mới mỗi lượt; người vượt có điểm rule-only (`semanticPending`) và giữ dấu;
   - **cache hồ sơ tin đang hiển thị trong bộ nhớ** (`JobMatchProfile` kèm vector), singleton. Xoá khi danh mục kỹ năng / ngành đổi, mỗi mục sống tối đa 1 giờ. Tin `PUBLISHED` không sửa được nội dung (AD-24 mục 5), và câu lấy pool luôn lọc tin đang hiển thị, nên mục của tin đã thôi hiển thị không bao giờ được đọc. Cache chỉ dùng cho chấm theo ứng viên (và "Việc làm phù hợp" nếu bước 0 thấy có lợi); lượt chấm theo tin giữ cách cũ;
   - các con số (khoảng chờ, giới hạn thời gian, số embedding mới, TTL cache) là **số do thiết kế**, đặt trong `live-rescore.config.ts`, chỉnh theo số đo ở bước 0 và bước kiểm thử.
   - **Chính xác hoá khi làm bước 3 (2026-11-14):**
     - Cache chỉ giữ `JobMatchProfile`. Hash vector tin đọc lại mỗi lô (một câu), vì vector tin có thể được tính ở lối khác. Giới hạn vector mới dùng chung cho tin và hồ sơ, tin trước.
     - Mốc "lúc bắt đầu lô" (mục 2) lấy từ đồng hồ DB ngay trong câu chọn lô, trước khi nạp hồ sơ. Người giữ dấu (lỗi, vượt giới hạn embedding) không bị chọn lại trong cùng lượt.
     - Lượt dừng vì hết giờ mà còn dấu, hoặc có yêu cầu chấm trong lúc chạy, thì chạy tiếp sau 1 giây, không chờ cron.
     - Ghi theo lô dùng `skipDuplicates`: nếu lượt theo tin ghi cùng cặp xen vào giữa thì giữ dòng của lượt kia thay vì hỏng cả lô. Q2 sửa nếu dòng đó tính từ hồ sơ cũ.
6. **Việc kéo theo sau khi chấm lại một ứng viên** (mục 4 của buổi trao đổi):
   - **tự mời:** với các tin bật tự mời mà ứng viên vừa đạt ngưỡng và còn mời được (bật cho liên hệ, chưa nộp đơn, chưa có lời mời chặn, chưa đủ trần ngày), xoá dấu "hết ứng viên" của tin rồi kích hoạt lượt tự mời của công ty (`autoOutreachTrigger`, có khoá theo công ty sẵn);
   - **tự chuyển "Đang xem xét":** gọi `autoReviewTrigger` cho đơn "Chờ duyệt" của ứng viên ở tin đang hiển thị (thêm dạng `{ candidateId }`);
   - **job alert chỉ lần đầu:** ứng viên **lần đầu** có dòng điểm (trước lượt này không có dòng nào) thì báo các tin ≥ max(ngưỡng tin, 70) theo đúng luật AD-26 mục 6. Sửa hồ sơ về sau **không** sinh báo, để tránh spam;
   - **realtime cho nhà tuyển dụng:** gộp theo lượt, mỗi công ty có tin vừa thêm người đạt ngưỡng nhận một sự kiện nhẹ để giao diện làm mới số "Phù hợp" (không ghi bảng `notifications`).
   - **Chính xác hoá khi làm bước 4 (2026-11-14):**
     - "Vừa đạt ngưỡng" lấy từ dòng cũ mà câu xoá trong transaction ghi trả lại (`DELETE … RETURNING`), so với dòng mới. Không thêm round trip.
     - Tự chuyển và job alert chạy theo lô ứng viên (`autoReviewTrigger({ candidateIds })`, một câu ghi `job_alerts` cho cả lô), không theo từng người.
     - "Lần đầu có điểm" chỉ tính dòng có phần ngữ nghĩa: người đang chờ embedding (điểm rule-only) được báo ở lượt có điểm đầy đủ. Ứng viên đã từng có dòng `job_alerts` không được báo lần đầu.
     - Realtime gửi cả khi có người vừa rớt khỏi ngưỡng, vì số "Phù hợp" giảm cũng cần làm mới.
     - Tự mời kích hoạt cả tin chưa có dấu "hết ứng viên", nhưng chỉ khi có người vừa đạt ngưỡng và còn mời được.
     - Việc kéo theo chỉ ghi log khi lỗi. Các lô đã ghi vẫn được kích hoạt tự mời và realtime khi lượt hỏng giữa chừng.
     - **Model lỗi lúc chấm (chủ dự án chọn D+, 2026-11-14):** người chỉ có dòng rule-only vì model lỗi bị xoá dấu. Lượt đêm sửa điểm của họ và báo luôn job alert lần đầu:
       - câu xoá theo tin của lượt đêm trả người có dòng cũ rule-only (không thêm câu);
       - cuối lượt, người có **mọi** dòng cũ đều rule-only được gửi sang job alert lần đầu;
       - job alert lần đầu chỉ báo theo dòng có điểm đầy đủ.

       Không chọn giữ dấu (chấm lại vô ích mỗi 15 phút khi model hỏng) hay dò định kỳ `semanticPending` (quét bảng, hoặc phải có cờ trong bộ nhớ dễ mất khi khởi động lại). Script `rescore-match-scores` không báo.

       **Hạn chế đã biết (ghi 2026-11-14, chưa xử lý):**
       - Tình huống: model lỗi đúng lúc tin X được đăng. Dòng (X, B) là rule-only và dưới ngưỡng, nên `insertForJob(X)` không báo B. Đêm sau, điểm đầy đủ của B với X vượt ngưỡng.
       - Kết quả: B không bao giờ nhận job alert về X. Lượt đêm không báo theo tin (AD-26 D7). B cũng không được báo lần đầu vì còn có dòng đầy đủ ở tin khác.
       - Vì sao chấp nhận: B vẫn thấy X trong "Việc làm phù hợp"; nhà tuyển dụng và tự mời vẫn thấy B. Trường hợp hiếm.
       - Cách bịt nếu cần: lượt đêm báo các cặp vừa chuyển từ rule-only sang đầy đủ và đạt ngưỡng, chỉ với tin đăng gần đây. Câu xoá theo tin đã trả sẵn danh sách người.
7. **Tự mời (AD-23) đọc bảng điểm** thay cho lọc SQL ≤ 50 rồi chấm. Chọn từ bảng những người điểm ≥ ngưỡng và còn mời được, điểm giảm dần, và **không chấm lại**: lời mời chỉ lưu `matchScore` và `matchWeightsVersion` (AD-15), cả hai có sẵn trong bảng. Độ mới của điểm do mục 3–4 bảo đảm. Tin chưa được chấm lần nào (`matchScoresAt = null`) thì đi đường cũ. (Sửa 2026-11-14: bản đầu chấm trực tiếp lại người sắp mời với lý do cần `MatchResult`, lý do đó không đúng.) *Bước 6 (2026-11-14):* mỗi tin lấy tối đa 2R người (R = số lượt tự động còn lại của công ty), câu đọc bảng đã lọc người không mời được. `createInvitation` nhận phần điểm `{ score, weightsVersion }` thay cho cả `MatchResult`. Đo trên Neon: 34 tin của Mây Xanh ~1,9 giây, so với ~27 giây của đường cũ. *Bước 7 (2026-11-14):* trang tìm ứng viên dùng cùng câu đọc bảng (ngưỡng 0, 10 người, không lọc trần ngày để vẫn hiện người đủ trần), rồi chấm lại 10 người đó để có lý do; tin chưa chấm đi đường cũ. Top 10 khớp cách tính độc lập trên 6 / 6 tin.
8. **Trang tìm ứng viên đọc bảng điểm** (mục 5 của buổi trao đổi): lấy top 10 người còn mời được theo điểm lưu, chấm trực tiếp lại 10 người đó để có lý do, tổng số "phù hợp" lấy từ bảng. Hết giới hạn 50. Tin chưa được chấm thì đi đường cũ.
9. **Script mô phỏng dữ liệu đổ vào** (mục 6 của buổi trao đổi): thêm ứng viên và tin theo từng đợt, **đi qua service** để mọi lối kích hoạt chạy như người dùng thật. Dùng lại bộ thư viện của `large-demo`, tiền tố email / id riêng để `--reset` xoá được. Chi tiết (gọi HTTP qua gateway hay dựng container trong script) ở plan backend.
10. **Bổ sung đi kèm:**
    - sửa lỗi còn treo của 0.2: tỉ lệ tự động của công ty là 0% thì trạng thái thẻ tự mời không ghi "Hệ thống tự mời bù…" (mục 8 của buổi trao đổi);
    - Admin có thẻ "Hệ thống tự động": số ứng viên đang chờ chấm lại, dấu cũ nhất, lượt chấm gần nhất, số lời mời tự động / báo tin hôm nay (frontend 7h).
    - *Bước 8 (2026-11-14):*
      - Thẻ tự mời thêm trạng thái `PAUSED_BY_COMPANY_SHARE`, xét khi phần tự động **làm tròn ra 0 lời mời/ngày** (tỉ lệ 0%, hoặc tỉ lệ quá nhỏ so với hạn mức), xếp ngay sau `NOT_PUBLISHED`.
      - `GET /admin/automation-status` (chỉ Admin) ghép dấu (DB), lượt chấm theo ứng viên gần nhất (Redis), số hôm nay theo giờ Việt Nam (DB), và lượt đêm gần nhất. Lượt đêm lưu ở một khoá Redis mới do cron ghi, vì `matchScoresAt` cũng bị lối chấm theo tin ghi.
      - Redis lỗi thì phần lượt gần nhất là null, phần DB vẫn trả.
    - *Bước 9 (2026-11-14):*
      - Script `simulate-inflow` gửi ứng viên và tin (lấy từ bộ sinh demo lớn) qua gateway như người dùng thật.
      - Dữ liệu mô phỏng nhận ra bằng miền email `@inflow-demo.local` và tiền tố tiêu đề `[Mô phỏng] `; `--reset` xoá theo hai dấu này.
      - Lượt chấm rỗng không ghi đè tóm tắt lượt gần nhất.
    - *Bước 10 (2026-11-14), đo qua gateway 8080:*
      - Lượt chấm 200 người (200 vector mới) xong trong 16,6 s; event loop p99 11 ms, API như lúc nền. Chung process (D5) giữ nguyên.
      - Lượt đêm 314 tin, 150.712 dòng, 330 s, web không chậm.
      - Realtime `match-scores:updated` tới đúng nhà tuyển dụng, cách nhau ~15 s.
      - Phát hiện ngoài phạm vi: `bcryptjs` cost 12 chặn luồng chính khi nhiều người đăng ký / đăng nhập cùng lúc (event loop ~0,8–1,2 s với 8 song song). Chờ chủ dự án quyết.
11. **Model embedding chạy trong một `worker_threads` duy nhất** (Q7 của plan, chủ dự án chốt 2026-11-14 sau bước 0):
    - **Số đo của bước 0:** 200 văn bản hồ sơ thật, request nhẹ gửi mỗi 50 ms.
      - Mỗi lần embed **chặn luồng chính** khoảng 24 ms, tức suốt thời gian suy luận. Với model trên luồng chính: event loop p99 44 ms, request nhẹ p95 31 ms so với 1,8 ms lúc rảnh.
      - Trong worker: event loop như lúc rảnh, request p95 1,1 ms, tốc độ embed không đổi.
      - Giới hạn số luồng onnxruntime làm mỗi lần chặn **dài hơn**; embed theo lô chặn cả lô (event loop p50 0,6–1,3 giây). Cả hai đều loại.
      - Nguyên nhân là luồng chính bị chặn, không phải tranh CPU. Khi nhiều người dùng cùng lúc, đây là điểm nghẽn đầu tiên: mỗi lần embed bắt **mọi** request phải chờ.
    - **Một bản model:** worker nạp model **một lần**; luồng chính không nạp nữa. RAM giữ khoảng 0,8 GB như hiện tại.
    - **Sửa ở `SkillEmbeddingService`, không sửa ở port `EmbeddingProvider`:**
      - Mọi nơi dùng model đều đi qua `SkillEmbeddingService.embed`: chấm điểm và chatbot qua port; khử trùng kỹ năng và cron bổ sung vector kỹ năng gọi thẳng.
      - Nếu chỉ thay bản cài của port thì khử trùng kỹ năng vẫn nạp model trên luồng chính, thành hai bản model (~1,6 GB).
      - Chữ ký `embed(text): Promise<number[] | null>` giữ nguyên, nên các module gọi không đổi.
    - **Giữ hành vi khi lỗi:** nạp model lỗi, worker chết, hoặc một lần embed quá thời gian chờ thì trả `null` (các tính năng lùi về cách không có embedding, như hiện tại). Worker chết thì lần gọi sau tạo lại; nạp model hỏng thì đánh dấu không dùng được như cờ `unavailable` hiện có.
    - **Worker vẫn xử lý tuần tự** từng văn bản. Tốc độ embed không tăng; chỉ request web không còn bị chặn.
    - **Đóng worker khi server dừng**, để `tsx watch` ở dev không để lại worker thừa giữ RAM. Chọn đúng file worker cho cả hai cách chạy: `tsx` (`.ts`) và bản build (`dist/*.js`).
    - Trên máy chỉ có 1 vCPU, worker vẫn chia CPU với luồng chính. Request được xen vào nhờ hệ điều hành chia thời gian, nhưng không nhanh hơn. Từ 2 vCPU trở lên thì lợi ích mới đầy đủ.
    - **Chính xác hoá khi làm bước 2b (2026-11-14):**
      - `main.ts` không có xử lý dừng server nên không thêm. Worker thread chết cùng process (kể cả khi `tsx watch` khởi động lại). Worker chỉ giữ process sống khi đang có việc (`ref` / `unref`), nên script cũng tự thoát. `close()` có sẵn cho ai cần dừng chủ động.
      - Thời gian chờ (10 giây) đo đúng một lần embed: client gửi từng việc một, không tính lúc nạp model hay lúc xếp hàng. Quá giờ thì dựng lại worker ở lần gọi sau. Worker chết **trước** khi nạp xong model thì coi như model không dùng được.
      - RAM: worker tốn thêm khoảng 30–55 MB so với model trên luồng chính (đo cùng một script, 931 → 961 MB sau khi nạp model). Không có bản model thứ hai.

**Sửa so với AD-23:** mục 11 ("chưa có bảng điểm, mỗi lượt chấm lại lúc chạy") được thay bằng mục 7 ở trên. Quy tắc kiểm lại `NO_MATCH` sau 3 giờ giữ làm lưới an toàn, nhưng dấu được xoá sớm khi có ứng viên mới đạt ngưỡng (mục 6).

**Sửa so với AD-24:** mục 7 ("tự mời và trang tìm ứng viên vẫn chấm trực tiếp") được thực hiện bằng mục 7–8 ở trên. Câu "ứng viên sửa hồ sơ trong lúc chạy thì đêm sau mới vào bảng" (mục 6) không còn đúng: dấu của ứng viên đó vẫn còn và được chấm trong vài phút.

**Phương án không chọn:**

- *Bảng hàng đợi riêng (`candidate_rescore_queue`, mỗi thay đổi một dòng):* biết được lý do và lịch sử, nhưng phải gộp nhiều dòng của cùng người, phải dọn dòng cũ, và không màn hình nào cần lịch sử này. Ghi log là đủ để gỡ lỗi.
- *Chấm ngay trong request lưu hồ sơ:* vài giây cho khoảng 87 tin mỗi lần lưu; ứng viên mới sửa 5–10 mục liên tiếp thì chấm lại 5–10 lần vô ích.
- *Chỉ cron 15 phút:* demo trực tiếp phải chờ tới 15 phút mới thấy hệ thống phản ứng.
- *Tách việc chấm ra process riêng hoặc dùng BullMQ:* số đo của AD-23 (bước 7c–7d) và AD-24 cho thấy chung process vẫn ổn ở quy mô demo. Process riêng còn phải xử lý lại realtime (Socket.IO chạy chung process với Express), thêm pool kết nối Neon, và web vẫn phải nạp model vì có nhiều chỗ embed trong request. (Chỉ model embedding chuyển sang luồng phụ, xem mục 11.)
- *Giới hạn số luồng của onnxruntime, embed theo lô (bước 0):* đều làm luồng chính bị chặn lâu hơn (mục 11).
- *Bật preview `relationJoins` của Prisma để nạp hồ sơ bằng một câu (bước 0, Q8):* bước 0 đo hồ sơ ứng viên giảm 319 → 47 ms, hồ sơ tin 466 → 108 ms. Không chọn ở 0.6 vì hai lý do:
  - bật preview thì **mọi** truy vấn có `include` / `select` quan hệ trong app đổi sang join, phải kiểm lại gần như mọi trang, và tính năng preview có thể đổi khi nâng Prisma;
  - khi đã chấm theo lô (mục 5), nó chỉ bớt thêm khoảng 6 round trip mỗi lô.

  Có thể làm thành việc tối ưu riêng cho cả app, có AD và đo từng trang. Khi server đặt cùng vùng với Neon (round trip ~1–2 ms), lợi ích nhỏ đi nhiều.
- *Cache hồ sơ tin trên Redis:* chỉ có một process nên không cần chia sẻ; Redis Cloud ở xa nên một lượt `MGET` cộng chuyển đổi khoảng 87 vector gần bằng một lượt đọc Neon; xoá cache phức tạp hơn. Cache đặt sau interface nhỏ (`getMany`, `invalidate`, `clear`) để sau này đổi sang cache hai tầng (bộ nhớ + Redis, xoá qua pub/sub) khi chạy nhiều instance.
- *Báo job alert mỗi khi sửa hồ sơ làm có thêm tin đạt ngưỡng:* ứng viên sửa hồ sơ nhiều lần thì nhận báo liên tục.
- *Suy thay đổi từ `updatedAt`:* sót các thay đổi ở bảng con (Bối cảnh).

**Khi triển khai lên hosting:**
- Đặt server **cùng vùng với Neon**: round trip giảm từ ~44 ms (máy dev) còn ~1–2 ms, nên mọi thời gian chấm ở bước 0 nhỏ đi nhiều lần.
- Chọn máy tối thiểu ~2 GB RAM (model ~0,8 GB) và 2 vCPU (mục 11).
- **Chạy nhiều instance cần AD riêng.** Khoá "một lượt mỗi lúc", hẹn giờ chờ ngừng sửa và cache hồ sơ tin hiện nằm trong bộ nhớ của một process; khi đó phải chuyển sang Redis / DB.

**Hướng mở rộng (không làm ở 0.6):** embedding chạy trên máy riêng (thêm một `HttpEmbeddingProvider` sau port `EmbeddingProvider` có sẵn), hàng đợi kèm nhiều worker khi phải chấm hàng chục nghìn người cùng lúc, truy hồi hai tầng bằng index vector, read replica của Neon cho các trang chỉ đọc.

**Ảnh hưởng:**

- `schema.prisma` + 1 migration viết tay: `Candidate.matchRescoreRequestedAt` kèm index một phần (`WHERE … IS NOT NULL`); `Candidate.matchProfileChangedAt` (chống lượt chấm theo tin ghi đè điểm mới, Q2 của plan backend). Không thêm index `job_post_skills("skillId")`: bước 0 đo mọi câu < 2 ms.
- `skills/skill-embedding.service.ts` (gửi việc sang worker) và một file worker mới trong `apps/server/src/infrastructure/` (mục 11). Các module gọi `embed` và port `EmbeddingProvider` không đổi.
- `main.ts`: đóng worker khi server dừng.
- Module mới `apps/server/src/modules/live-rescore/` (đánh dấu, hẹn giờ, lượt chấm, cron 15 phút, cache hồ sơ tin, số liệu cho Admin).
- `candidates`, `skills`, `education-catalog`, `candidate-outreach` (đặt dấu, tự mời và trang tìm ứng viên đọc bảng), `match-scores` (ghi theo ứng viên), `application-automation` (`autoReviewTrigger` theo ứng viên), `job-alerts` (báo lần đầu), `RealtimeNotifier` (một sự kiện mới), `main.ts` (cron mới).
- Script mới `simulate-inflow`.
- `packages/shared-types`: trạng thái thẻ tự mời khi tỉ lệ 0%, DTO thẻ "Hệ thống tự động", payload sự kiện realtime.
- Frontend: dòng chú thích ở `/jobs`, thẻ tự mời, làm mới số "Phù hợp" theo realtime, thẻ "Hệ thống tự động" của Admin, FAQ chatbot.

---

## AD-28 — Nhận lời mời là ứng tuyển vào tin (0.7): tạo đơn "Đang xem xét" gắn với lời mời (sửa một phần AD-15)

**Ngày:** 2026-11-17 · **Phase liên quan:** không thuộc phase đánh số. Mục 0.7 của `docs/01-project/FEATURE_BACKLOG.md`. Kế hoạch chi tiết: `docs/06-backend/invitation-apply/PLAN.md`, `docs/05-frontend/phases/invitation-apply/PLAN.md`.

> **Trạng thái: ĐÃ TRIỂN KHAI (2026-11-17).** Chủ dự án duyệt từng điểm, gồm Q1–Q4 của plan backend. Migration `20261117120000_add_application_invitation` đã áp lên Neon; backend và frontend đã kiểm trên trình duyệt.

**Bối cảnh:** theo AD-15 mục 6, ứng viên chấp nhận lời mời thì hệ thống chỉ mở hội thoại. Ứng viên không có trong danh sách ứng viên của tin, nên nhà tuyển dụng không xét duyệt, hẹn phỏng vấn hay tuyển được theo luồng chuẩn; muốn vậy ứng viên phải tự vào tin nộp đơn lần nữa.

**Quyết định:**

1. **Nhận lời = ứng tuyển.** Nút "Nhận lời & ứng tuyển" mở hộp thoại chọn CV (chọn sẵn CV mặc định) và thư giới thiệu không bắt buộc. Lời mời chuyển `ACCEPTED` và đơn được tạo trong **một transaction**; hội thoại vẫn mở sau đó như AD-15 mục 6. Bỏ lối "nhận lời mà chưa nộp đơn".
2. **Cột mới `Application.invitationId`** (nullable, unique, `ON DELETE SET NULL`) gắn đơn với lời mời. Dùng cho nhãn "Được mời" ở danh sách ứng viên và tỉ lệ mời → đơn.
3. **Đơn từ lời mời vào thẳng `REVIEWING`**, không phụ thuộc điểm hay công tắc `autoReviewEnabled` của AD-25: nhà tuyển dụng đã chủ động chọn người này. Lịch sử trạng thái ghi dòng khởi tạo `null → REVIEWING` (hoặc `CANCELLED → REVIEWING` khi mở lại đơn đã huỷ), `actorId` là ứng viên; không bị đếm là "hệ thống tự chuyển".
4. **Một thông báo gộp** "X đã nhận lời và ứng tuyển", dùng lại loại `CANDIDATE_OUTREACH_INVITATION_RESPONDED` với payload thêm `applicationId`; không gửi thêm `APPLICATION_RECEIVED`. Người nhận là **người mời và người đăng tin** (bỏ trùng; lời mời tự động đứng tên người đăng tin nên chỉ một người). Hệ thống không có người phụ trách đơn, mọi employer của công ty vẫn thấy và xử lý được đơn; nhắc tuần của AD-25 là lưới an toàn cho cả công ty.
5. **Lời mời đã `ACCEPTED` trước thay đổi này** không được tạo đơn tự động (cần CV và sự đồng ý của ứng viên). Ứng viên có nút "Ứng tuyển ngay" (endpoint `POST /candidate/outreach-invitations/:id/apply`) khi tin còn tuyển.
6. **Kiểm lại tin trong transaction**: tin không còn `PUBLISHED` hoặc đã quá hạn thì trả 409 và không ghi gì.
7. **Lời mời và đơn tự nộp trùng tin:** ứng viên có lời mời `PENDING` mà nộp đơn thường thì coi như nhận lời (đơn `REVIEWING`, gắn lời mời); ứng viên đã có đơn mà nhận lời thì chỉ gắn lời mời vào đơn, không đổi trạng thái đơn. Ứng viên luôn được báo trước và sau rằng hồ sơ vào thẳng "Đang xem xét".
8. **Đơn từ lời mời không huỷ được** (giữ quy tắc chỉ huỷ đơn `PENDING`); hộp thoại nhận lời ghi rõ.
9. Logic tạo đơn nằm ở `ApplicationsService` (hàm lõi nhận `tx`); `candidate-outreach` gọi qua DI, không tự ghi bảng `applications`. Nộp đơn thường không đổi hành vi.

**Phương án không chọn:**

- *Nhận lời thì tự tạo đơn bằng CV mặc định:* ứng viên không chọn được CV, không biết mình đã nộp đơn; lỗi khi chưa có CV mặc định.
- *Giữ nhận lời = chat, thêm nút dẫn sang trang ứng tuyển:* hai bước nên dễ bỏ dở, và hệ thống không biết đơn đến từ lời mời.
- *Đơn từ lời mời để `PENDING` rồi để AD-25 tự chuyển:* với lời mời tự động gần như luôn lên `REVIEWING` ngay (cùng ngưỡng `autoOutreachMinScore`), nhưng lời mời thủ công dưới ngưỡng hoặc tin tắt công tắc sẽ để đơn nằm "Chờ duyệt" dù nhà tuyển dụng đã chủ động mời.

**Ảnh hưởng:**

- `schema.prisma` + 1 migration viết tay (cột `applications."invitationId"`).
- `applications` (tách hàm lõi tạo đơn), `candidate-outreach` (`respond` nhận `cvId`, endpoint `apply`, DTO lời mời có `applicationId`), `notifications` (template gộp), DTO danh sách / chi tiết đơn phía employer có `invitation`.
- `packages/shared-types`: request / response của `respond`, `ApplyFromInvitationRequest`, `CandidateOutreachInvitationDto.applicationId`, `EmployerApplicationListItem.invitation`.
- Frontend: hộp thoại nhận lời, hộp lời mời, nhãn "Được mời".
- FAQ trợ lý hỗ trợ: các câu nói "chấp nhận lời mời sẽ tạo hội thoại".

## AD-29 — Chấm điểm chất lượng tin và duyệt / từ chối hàng loạt: điểm theo quy tắc có trọng số lưu trong `job_posts`, ba vùng gợi ý, đổi trạng thái có điều kiện (sửa một phần quy trình kiểm duyệt của `INITIAL_ARCHITECTURE_PLAN.md` §12)

**Ngày:** 2026-11-20 · **Phase liên quan:** không thuộc phase đánh số. Dòng 📌 ở mục 2 của `docs/01-project/FEATURE_BACKLOG.md`. Kế hoạch chi tiết: `docs/06-backend/job-quality-moderation/PLAN.md`, `docs/05-frontend/phases/job-quality-moderation/PLAN.md`.

> **Trạng thái: ĐÃ DUYỆT, đang triển khai (2026-11-20).** Chủ dự án chốt Q1–Q7 của plan backend và duyệt code. Migration `20261120120000_add_job_quality_score` đã áp lên Neon; bộ chấm thuần (bước 2), hiệu chỉnh (bước 3), lưu điểm khi gửi duyệt + API / script chấm lại (bước 4), chấm lại theo sự kiện công ty / sửa tin đang hiển thị (bước 4b), đổi trạng thái có điều kiện cho duyệt / từ chối / thu hồi (bước 5) và hàng đợi lọc theo vùng / sắp theo điểm hoặc ngày gửi, phân trang theo khoá (bước 6), duyệt / từ chối hàng loạt (bước 7: mỗi tin một transaction, tối đa 5 tin cùng lúc, chờ tối đa 7 s rồi chạy tiếp ở nền, kết quả lô giữ trong bộ nhớ) và việc sau lô duyệt (bước 8: `PublishFollowUpService`, hàng đợi trong bộ nhớ chạy một lượt tại một thời điểm, chấm bảng điểm lần lượt với một cache hồ sơ cho cả lượt, rồi tự mời mỗi công ty một lần) và DTO (bước 9: `JobPost.submittedAt`, `JobPost.quality` chỉ API của Admin điền) đã có. Bước 10 đã đối chiếu danh sách test với plan và bổ sung các case sát ngưỡng / mép vùng (757/757). Bước 11 đã kiểm qua gateway 8080 bằng API trên Neon (2026-11-20): vùng gợi ý, 409 khi duyệt trùng, duyệt / từ chối hàng loạt, bảng điểm sau duyệt, Q4, báo Admin khi sửa tin đang hiển thị đều đúng. Script đã ghi điểm cho 18 tin đang chờ duyệt trên Neon. **Backend AD-29 xong**; còn giao diện (plan frontend riêng).
>
> **Sửa đổi v2 (2026-11-30, chủ dự án duyệt):** thêm luật vùng theo mã lỗi (quyết định 2b), sửa ba chỗ bắt nhầm từ khoá, `QUALITY_SCORE_VERSION` = 2. Trọng số và mức trừ giữ nguyên. Lý do và số đo: mục A7 của `docs/06-backend/demo-scenarios/PLAN.md` (bộ 81 tin có nhãn: v1 chỉ đúng vùng 58/81, vì một lỗi mềm chỉ làm tổng giảm 2–5 điểm nên vùng *Cần xem kỹ* gần như chỉ tới được qua tiêu chí rủi ro).
>
> **Sửa đổi v3 (2026-12-01, chủ dự án duyệt):** chỉ mở rộng từ khoá và ngoại lệ của tiêu chí 5 ("ký quỹ", "làm nhiệm vụ / thả tim / đơn hàng ảo", "Facebook / Messenger cá nhân", ngoại lệ "hỗ trợ đặt cọc", "phản hồi tin nhắn inbox của khách"), `QUALITY_SCORE_VERSION` = 3. Luật vùng, trọng số và mức trừ giữ nguyên. Lý do: 6 ca lệch của đợt kiểm tra 1 (v2 đúng 14/20); v3 được đo lại bằng đợt kiểm tra 2 soạn trước khi viết code. Chi tiết: mục A8 của `docs/06-backend/demo-scenarios/PLAN.md`.

**Bối cảnh:** Admin phải mở từng tin để duyệt hoặc từ chối. Hàng đợi chỉ xem được trang đầu, sắp theo ngày tạo tin thay vì ngày gửi duyệt. `approve` / `reject` / `retract` kiểm trạng thái ngoài transaction, nên hai admin xử lý cùng lúc có thể cùng thành công. Duyệt xong hệ thống tự gửi lời mời ngay (AD-23), nên duyệt nhầm tin kém hoặc tin lừa đảo ảnh hưởng tới ứng viên trước khi Admin kịp thu hồi.

**Quyết định:**

1. **Điểm chất lượng 0–100 theo quy tắc có trọng số**, không học máy (chưa có dữ liệu gán nhãn; EMSCAD không khớp ngôn ngữ, loại việc, schema). Sáu tiêu chí: độ đầy đủ 20%, chất lượng nội dung 20%, minh bạch 15%, phù hợp thực tập 10%, dấu hiệu rủi ro 25%, uy tín công ty 10%. Mỗi tiêu chí bắt đầu 100, mỗi lỗi trừ một mức cố định, có mã và câu giải thích. Số liệu nằm trong một file cấu hình có version.
2. **Ba vùng gợi ý:** *Đề xuất duyệt* (tổng ≥ 80, không cờ chặn, không tiêu chí nào < 50), *Đề xuất từ chối* (tổng < 50, hoặc có cờ chặn, hoặc tiêu chí 1–5 nào < 40), *Cần xem kỹ* (còn lại). **Cờ chặn** (ví dụ đòi ứng viên nộp tiền) không bao giờ cho tin vào vùng duyệt. Ngưỡng đã chốt sau bước hiệu chỉnh trên dữ liệu (2026-11-20): thêm điểm sàn cứng 40 vì tin chỉ thiếu thông tin không bao giờ có tổng < 50.
2b. **Luật vùng theo mã lỗi (v2, 2026-11-30).** Điểm số giữ nghĩa "tin đầy đủ, rõ ràng tới đâu"; luật vùng nói "loại lỗi nào cần người xem", cùng kiểu với cờ chặn:
   - *Mã cần người xem* (`QUALITY_REVIEW_CODES`: `TITLE_SHOUTING`, `SPAMMY_FORMAT`, `CONTACT_IN_CONTENT`, `TOO_GOOD_TO_BE_TRUE`, `INTERN_EXPERIENCE_HIGH`, `SALARY_RANGE_WIDE`): có một mã thì tin không vào vùng *Đề xuất duyệt*.
   - *Tổ hợp từ chối* (`QUALITY_REJECT_COMBOS`): mô tả quá ngắn + không có yêu cầu; hứa hẹn quá mức + mô tả ngắn / quá ngắn; kênh ngoài nền tảng + để liên hệ riêng trong tin. Có đủ một tổ hợp thì tin vào *Đề xuất từ chối*, dù tổng cao.
   - Không phạt theo số mã lỗi, và mô tả ngắn một mình không chặn vùng duyệt: điểm tổng đã trừ, việc đơn giản thì mô tả ngắn là bình thường. Thận trọng với công ty mới để ở luật tự duyệt (nếu làm sau này), không ở vùng gợi ý.
   - Kết quả chấm có `bandRules` (vùng, mã luật, câu giải thích), lưu trong `qualityBreakdown`, không cần migration. Thẻ điểm của Admin hiện các dòng này; lý do từ chối tự sinh có câu của tổ hợp.
3. **Điểm chỉ là gợi ý.** Hệ thống không tự duyệt, không tự từ chối; Admin luôn bấm xác nhận.
4. **Lưu điểm vào cột của `job_posts`** (`qualityScore`, `qualityBand`, `qualityBreakdown`, `qualityVersion`, `qualityScoredAt`, `submittedContentHash`) và thêm `submittedAt`. **Chấm ngay theo sự kiện**, không theo giờ hay ban đêm: khi gửi duyệt (cả công ty được miễn kiểm duyệt); khi công ty có báo cáo vi phạm mới, báo cáo được xử lý bằng gỡ tin, hoặc bị thu hồi tin (chấm lại các tin `PENDING` của công ty đó); khi NTD sửa tin đang hiển thị; khi Admin bấm "Chấm lại"; bằng script khi đổi version. Lỗi chấm không chặn việc gửi duyệt hay sửa tin. *Chính xác hoá khi làm bước 4 (2026-11-20):* lúc gửi duyệt, điểm được chấm **ngay trước** transaction gửi duyệt và ghi vào cùng lệnh đổi trạng thái trong transaction; không chấm bên trong, vì một câu lỗi trong transaction Postgres làm hỏng cả transaction nên không thể bắt lỗi rồi gửi duyệt tiếp. Tín hiệu lịch sử được tính như thể lần gửi này đã ghi, nên điểm lúc gửi bằng điểm của một lần chấm lại ngay sau đó.
5. **"Gửi lại mà không sửa"** nhận biết bằng mã băm nội dung lưu ở `submittedContentHash`, **chỉ ghi lúc gửi duyệt** (các lần chấm lại không ghi đè), không bằng `updatedAt`. Gửi lại có sửa thì không bị trừ.
5b. **Tin đang hiển thị bị sửa** (sửa không cần duyệt lại) mà tụt xuống *Đề xuất từ chối* hoặc mới dính cờ chặn thì báo mọi Admin bằng thông báo mới `JOB_POST_QUALITY_DROPPED`, chỉ báo khi chuyển sang xấu. Hệ thống không tự gỡ tin.
6. **Đổi trạng thái có điều kiện** (`updateMany where status = <trạng thái mong đợi>`) cho duyệt, từ chối, thu hồi; không khớp thì 409 và không ghi gì.
7. **Duyệt / từ chối hàng loạt** tối đa 50 tin mỗi lần, mỗi tin một transaction riêng, trả danh sách thành công / bỏ qua. Từ chối không có lý do chung thì dùng lý do tự sinh từ lỗi của từng tin. Moderation action lưu điểm, vùng và cờ `bulk`, làm dữ liệu hiệu chỉnh về sau.
8. **Việc sau khi duyệt hàng loạt chạy lần lượt:** chấm bảng điểm từng tin (AD-24) rồi tự mời một lần mỗi công ty (AD-23), không bắn song song. Duyệt một tin giữ hành vi cũ.
9. **Điểm chỉ Admin thấy**; API công khai và của nhà tuyển dụng không trả điểm.

**Phương án không chọn:**

- *Học máy (hồi quy logistic, XGBoost) ngay từ đầu:* chưa có dữ liệu gán nhãn; ghi lại thành hướng phát triển khi đã lưu đủ quyết định thật của Admin.
- *Tự duyệt tin điểm cao:* duyệt kéo theo tự gửi lời mời, sai một lần là ứng viên đã nhận lời mời của tin xấu.
- *Bảng điểm riêng 1–1:* hàng đợi phải join để sắp / lọc theo điểm, không có lợi gì thêm.
- *Tính điểm lúc xem, không lưu:* không lọc / sắp / chọn hàng loạt theo điểm trên server được, và không giữ được điểm lúc Admin quyết định.

**Ảnh hưởng:**

- `schema.prisma` + 1 migration viết tay (cột mới ở `job_posts`, `job_post_moderation_actions`, enum `JobQualityBand`, giá trị `JOB_POST_QUALITY_DROPPED` của `NotificationType`, backfill `submittedAt`).
- `job-reports` (`createReport`, `executeAction` gỡ tin) và `retract` gọi trigger chấm lại theo công ty sau commit; `updateDraft` chấm lại tin đang hiển thị; `notifications` thêm template mới.
- `job-posts`: bộ chấm thuần + cấu hình, `JobQualityService`, lõi duyệt / từ chối nhận `tx`, endpoint hàng loạt, hàng đợi có `band` / `sort` / `total`, `PublishFollowUpService`.
- `packages/shared-types`: `JobQualityDto`, request / response hàng loạt, `submittedAt`, `pendingByBand`.
- Frontend Admin: hàng đợi theo vùng có "Xem thêm", thanh chọn hàng loạt, thẻ điểm ở trang chi tiết thay cho phần kiểm tự động của `ReviewChecklist`.

---

## AD-30 — Tăng hiển thị tin (nổi bật, tuyển gấp, làm mới): lượt theo gói + mua lẻ, một bảng lịch sử lượt dùng, khối nổi bật tách khỏi danh sách tìm kiếm, `Payment` không còn chỉ gắn với gói (sửa một phần AD-6)

**Ngày:** 2026-11-22 · **Phase liên quan:** không thuộc phase đánh số. Dòng "Tin nổi bật / đẩy tin trả phí" ở mục 4 của `docs/01-project/FEATURE_BACKLOG.md`. Kế hoạch chi tiết: `docs/06-backend/job-promotions/PLAN.md`, `docs/05-frontend/phases/job-promotions/PLAN.md`.

> **Trạng thái: ĐÃ DUYỆT (2026-11-29), ĐỢT 1 VÀ ĐỢT 2 ĐÃ CODE VÀ KIỂM (2026-11-29), đã gộp vào `quang_minh`.** Migration `20261129120000_add_job_promotions` (đợt 1) và `20261130120000_add_job_promotion_purchases` (đợt 2) đã áp lên Neon. Đợt 2: mua lẻ lượt qua VNPay / MoMo / SePay (`Payment` gắn với gói hoặc với một lần mua lẻ), trang Admin `/admin/subscription-plans` (gói, giá lẻ, số liệu tổng); đã kiểm qua 8080 với `DEV_SKIP_PAYMENT_GATEWAY` và qua SePay sandbox thật (mua lẻ, huỷ, mua gói mới ⇒ lượt lẻ chưa dùng mất cùng gói cũ, Q4). Bản đầu (2026-11-22, Q1–Q5 đã chốt) bị hoãn vì hạn nộp báo cáo cho GVHD trước 06/12/2026; nay GVHD cho phép làm tiếp sau 06/12 nên mở lại. *Rà lại 2026-11-29:* đã bổ sung cổng SePay (AD-32) vào mục 3.
>
> **Chia đợt:** *Đợt 1* — mục 1, 2 (chỉ lượt theo gói), 4–11 trừ phần mua lẻ và thống kê Admin; **không đụng `payments`**. *Đợt 2* (hạn chót 15/12/2026, nhánh riêng, không xong thì không merge) — mua lẻ (mục 2 phần *Mua lẻ*, mục 3), trang Admin cấu hình gói / giá lẻ, số liệu tổng. Mỗi đợt một migration. Chi tiết: mục "Chia đợt" của plan backend.

**Bối cảnh:** Nhà tuyển dụng chỉ có một cách để tin được nhiều người thấy hơn: chờ tin mới được xếp đầu `/jobs`. Các trang tuyển dụng thực tế đều bán "tin nổi bật", "làm mới tin" và nhãn "tuyển gấp", thường gộp trong gói dịch vụ và có bán lẻ. Hệ thống đã có gói (`SubscriptionPlan`, `CompanySubscription`), thanh toán sandbox VNPay / Momo (AD-6) và SePay (AD-32), điểm chất lượng tin (AD-29) và lượt xem theo ngày (`job_post_daily_stats`, AD-16). Nhưng `Payment.companySubscriptionId` bắt buộc, nên mọi khoản thanh toán đều phải là mua gói.

**Quyết định:**

1. **Ba loại tăng hiển thị, một cơ chế.** `FEATURED` (nổi bật, có thời hạn), `URGENT` (nhãn tuyển gấp, có thời hạn), `REFRESH` (làm mới, xảy ra một lần). Mỗi lần dùng là một dòng trong bảng mới `job_promotions` (tin, công ty, gói, loại, nguồn lượt, bắt đầu, kết thúc). Đếm lượt đã dùng bằng cách đếm dòng, không lưu bộ đếm riêng (cùng tinh thần `SUBSCRIPTION_BILLING_DESIGN.md` §3.1).
2. **Lượt có hai nguồn.**
   - *Theo gói:* `SubscriptionPlan` thêm `featuredQuota`, `featuredDays`, `urgentQuota`, `urgentDays`, `refreshQuota` (mặc định 0 / 7). Lượt tính trong khoảng `startDate`–`endDate` của gói đang `ACTIVE`.
   - *Mua lẻ:* bảng catalog `job_promotion_products` (một dòng mỗi loại: giá một lượt, số ngày mỗi lượt, đang bán hay không), Admin sửa. Mỗi lần mua là một dòng `job_promotion_purchases` (loại, số lượt, đơn giá và số ngày chụp lại lúc mua, trạng thái). Lượt mua lẻ **gắn với gói đang `ACTIVE` lúc mua** và hết hạn cùng gói; công ty đang dùng thử hoặc không có gói thì không mua được.
   - Dùng lượt của gói trước, rồi tới lượt mua lẻ cũ nhất. Số ngày của một lượt lấy theo nguồn: lượt của gói dùng `featuredDays` / `urgentDays` của gói, lượt mua lẻ dùng số ngày đã chụp lúc mua.
3. **`Payment` thanh toán được cho gói hoặc cho lượt mua lẻ.** `Payment.companySubscriptionId` thành không bắt buộc, thêm `Payment.promotionPurchaseId` (unique, không bắt buộc); ràng buộc CHECK trong migration: đúng một trong hai cột có giá trị. IPN thành công thì rẽ nhánh: gói thì kích hoạt gói như cũ, lượt lẻ thì chuyển dòng mua sang `ACTIVE`. Adapter VNPay / Momo / SePay, ký chữ ký, idempotency, kiểm số tiền IPN của SePay (AD-32 mục 4), log callback giữ nguyên; rẽ nhánh chỉ diễn ra sau các bước chung này. Mua lẻ dùng được cả ba cổng, kể cả checkout dạng form POST của SePay. Huỷ từ trang return ở nhánh lẻ chỉ huỷ lần mua, không đụng gói `PENDING`. Không tạo bảng thanh toán thứ hai.
4. **Điều kiện dùng lượt.** Tin phải `PUBLISHED`. `FEATURED` cần điểm chất lượng không ở vùng *Đề xuất từ chối* và không có cờ chặn (AD-29; tin chưa có điểm thì chấm ngay rồi xét). Không bật `FEATURED` / `URGENT` khi tin đang còn hiệu lực loại đó. `REFRESH` cách lần làm mới trước (hoặc lúc đăng) tối thiểu 24 giờ. Thời điểm kết thúc = `min(bắt đầu + số ngày, endDate của gói)`. Kiểm lượt và ghi dòng trong một transaction có khoá dòng `CompanySubscription` (`SELECT … FOR UPDATE`) để hai người bấm cùng lúc không vượt lượt.
5. **Lượt đã dùng không hoàn.** Tin bị đóng, hết hạn, bị gỡ giữa chừng thì ngừng hiển thị vì điều kiện hiển thị luôn có `status = PUBLISHED`; không có job dọn. Mua gói mới giữa kỳ huỷ gói cũ (AD-6 §3.2), nên lượt mua lẻ chưa dùng của gói cũ mất: giao diện mua gói phải cảnh báo.
6. **Cột phi chuẩn hoá trên `job_posts`:** `featuredUntil`, `urgentUntil`, `listedAt`. Bảng `job_promotions` là nguồn sự thật để đếm và thống kê; ba cột này chỉ để đọc nhanh ở danh sách (huy hiệu, bộ lọc, thứ tự) mà không phải join. Ghi cùng transaction với dòng `job_promotions`.
7. **Khối nổi bật tách khỏi danh sách tìm kiếm.** API riêng `GET /job-posts/featured` (tin `PUBLISHED`, chưa hết hạn, `featuredUntil > now`, theo `cityId` / `industryId` nếu có, xáo ngẫu nhiên, tối đa vài tin). Trang chủ và đầu `/jobs` hiển thị khối này. Danh sách `/jobs` **không đổi** truy vấn, cursor hay đường `sort=match`; tin nổi bật vẫn xuất hiện bình thường trong danh sách.
8. **Làm mới đổi thứ tự "mới nhất".** `SEARCH_ORDER` đổi từ `publishedAt desc, id desc` sang `listedAt desc, id desc`. `listedAt` = `publishedAt` khi đăng (mọi chỗ đang ghi `publishedAt`), = thời điểm làm mới khi làm mới; backfill bằng `publishedAt`. `publishedAt` giữ nguyên ý nghĩa: huy hiệu "Mới", job alert, gợi ý việc làm không coi tin làm mới là tin mới.
9. **Tuyển gấp chỉ là huy hiệu và bộ lọc** (`urgent=1` trên `/jobs`), không đổi thứ tự.
10. **Tăng hiển thị không ảnh hưởng điểm AI.** Không đổi điểm phù hợp, bảng điểm (AD-24), "Việc làm phù hợp", việc làm tương tự, tự mời (AD-23). Tin nổi bật luôn có nhãn "Nổi bật".
11. **Thống kê đo ở server.** `job_post_daily_stats` thêm `featuredImpressions`, `featuredClicks`. Mỗi lần `GET /job-posts/featured` trả về một tin là một lượt xuất hiện; bấm từ khối nổi bật mở trang tin với `?src=featured`, API chi tiết tăng `featuredClicks` cùng lúc tăng lượt xem. Nhà tuyển dụng xem hiệu quả theo tin (trung bình mỗi ngày trước và trong lúc tăng hiển thị); Admin xem số liệu tổng.

**Phương án không chọn:**

- *Chen tin nổi bật vào danh sách `/jobs`:* phải đổi thứ tự và cursor, lo lặp / sót tin giữa các trang, và xung đột với `sort=match`.
- *Chỉ một cột `isFeatured` trên `job_posts`:* không đếm được lượt đã dùng theo gói, không có lịch sử để thống kê.
- *Bảng thanh toán riêng cho lượt lẻ:* lặp lại toàn bộ luồng IPN, idempotency và log callback của AD-6.
- *"Quỹ ngày" nổi bật chia tuỳ ý:* linh hoạt hơn nhưng khó tính và khó hiển thị số dư.
- *Lượt lẻ có hạn riêng, không gắn gói:* phải tính số dư độc lập với gói; trái với quy tắc "không có gói thì không đăng tin".
- *Tính phí theo lượt bấm (như Indeed):* cần chống gian lận lượt bấm, quá phạm vi khoá luận.

**Ảnh hưởng:**

- `schema.prisma` + 1 migration viết tay: enum `JobPromotionType`, `JobPromotionSource`, `JobPromotionPurchaseStatus`; bảng `job_promotions`, `job_promotion_products`, `job_promotion_purchases`; cột mới ở `subscription_plans`, `job_posts`, `job_post_daily_stats`; `payments.companySubscriptionId` bỏ NOT NULL + cột `promotionPurchaseId` + CHECK; backfill `listedAt`; seed 3 dòng `job_promotion_products`.
- Module mới `job-promotions` (awilix). `payments` rẽ nhánh kích hoạt; `subscriptions` thêm hạn mức vào DTO gói và trả số dư lượt; `job-posts` đổi `SEARCH_ORDER`, ghi `listedAt`, thêm `GET /job-posts/featured`, bộ lọc `urgent`, `src=featured`.
- Doanh thu ở dashboard Admin (`revenueThisMonth`, `revenueWeekly`) đọc thẳng bảng `payments` (không join `company_subscriptions`, đã kiểm 2026-11-22) nên tự gồm tiền mua lẻ.
- `packages/shared-types`: kiểu lượt, số dư, sản phẩm, lần mua, thống kê; `JobPostDto` thêm `featuredUntil`, `urgentUntil`.
- Frontend: khối nổi bật (trang chủ, `/jobs`), huy hiệu ở `JobCard`, bộ lọc tuyển gấp; Employer: "Tăng hiển thị" ở trang tin, số dư và mua lẻ ở `/employer/subscription`, thẻ hiệu quả; Admin: trang cấu hình gói / giá lẻ và số liệu tổng.
- `docs/designs/SUBSCRIPTION_BILLING_DESIGN.md`, `docs/03-database/DATABASE_DESIGN.md` cập nhật khi làm bước schema.

## AD-31 — Đăng nhập, đăng ký bền và an toàn hơn: lỗi hạ tầng không làm mất phiên, giới hạn nhập sai OTP và mật khẩu, băm mật khẩu trong worker (bổ sung AD-17, AD-18, AD-22)

**Ngày:** 2026-11-22 · **Phase liên quan:** 12 (rà soát bảo mật). Plan: `docs/06-backend/auth-hardening/PLAN.md`, `docs/05-frontend/phases/auth-hardening/PLAN.md`.

> **Trạng thái: ĐÃ DUYỆT; ĐÃ TRIỂN KHAI. Backend xong 2026-11-22 (mục 1–5, đã kiểm qua gateway 8080 và giả lập Redis hỏng); frontend xong 2026-11-23 (F1–F6, đã kiểm trên trình duyệt). Bổ sung 2026-11-23: đặt lại mật khẩu thành công thì gỡ chặn đăng nhập của cặp email + IP (mục "Bổ sung sau khi kiểm frontend" của plan backend).** Chủ dự án đồng ý phạm vi, ngưỡng chặn đăng nhập, cách xử lý đăng ký dở dang, gộp worker băm mật khẩu, gợi ý hỗ trợ ở form OTP và Q1–Q4 trong plan backend.

**Bối cảnh:** rà luồng đăng nhập / đăng ký ngày 2026-11-22 trước khi viết báo cáo, sau khi AD-22 đã sửa lỗi "văng tài khoản khi tab khác đăng nhập lại". Còn lại:

- `authenticate` đổi mọi lỗi, kể cả lỗi Redis, thành 401. `/auth/refresh` gặp lỗi Redis trả 500, và web coi mọi lỗi refresh là hết phiên ⇒ xoá phiên dùng chung của mọi tab cùng khu vực. Client Redis không có timeout / keepAlive. Đây là đường văng tài khoản còn lại khi Redis Cloud hoặc server trục trặc.
- Không giới hạn số lần nhập sai OTP ⇒ dò được mã 6 số của quên mật khẩu ⇒ chiếm tài khoản.
- Đăng nhập sai chỉ được ghi nhật ký (AD-20, L4), không bị chặn.
- Đăng ký lại email chờ xác thực ⇒ lỗi tiếng Anh "Email already registered", người dùng không biết đi tiếp.
- `bcryptjs` cost 12 chạy trên luồng chính: 8 người đăng nhập cùng lúc làm request khác chờ ~0,8–1,2 s (đo 2026-11-14).

**Quyết định:**

1. **Lỗi hạ tầng là 503, không phải 401.** `authenticate` và `/auth/refresh` trả 503 `AUTH_STORE_UNAVAILABLE` khi không kiểm được token vì Redis / DB lỗi; 401 chỉ dành cho token sai, hết hạn, bị thu hồi, tài khoản không hoạt động. Web chỉ xoá phiên khi `/auth/refresh` trả 401 / 403; mất mạng, 5xx, 429 thì giữ phiên và báo lỗi tạm thời. Redis client đặt `commandTimeout` 3 s, `keepAlive` 30 s, `maxRetriesPerRequest` 3.
2. **OTP sai 5 lần thì huỷ mã** (đăng ký và đặt lại mật khẩu). Bộ đếm sống cùng thời hạn với mã, về 0 khi xin mã mới. Trả `attemptsLeft` để web báo số lần còn lại.
3. **Chặn đăng nhập sai:** 5 lần / 15 phút theo cặp email + IP, 30 lần / 15 phút theo IP; chặn 15 phút, trả 429 `LOGIN_LOCKED` kèm thời gian còn lại. Không khoá theo riêng tài khoản, để người khác không cố ý gõ sai mà khoá được tài khoản của chủ thật. Đếm cả email không tồn tại. Redis lỗi thì bộ đếm cho qua. Đăng nhập Google và Quên mật khẩu không bị chặn.
4. **Đăng ký dở dang:** 409 tách `EMAIL_TAKEN` và `EMAIL_PENDING_VERIFICATION`; với mã sau, web gửi lại OTP và chuyển sang bước nhập mã. **Không** ghi đè mật khẩu cũ: nếu ghi đè, kẻ xấu đặt trước mật khẩu cho một email đang chờ xác thực, chủ email nhập OTP xong là tài khoản chạy bằng mật khẩu của kẻ xấu.
5. **Băm mật khẩu trong `worker_threads`** (pool 2 worker), vẫn `bcryptjs` cost 12, qua port `PasswordHasher`. Không thêm dependency; hash cũ dùng nguyên. Script seed / tạo Admin vẫn gọi `bcryptjs` trực tiếp.
6. **Nhập OTP mãi không được** ⇒ form gợi ý gửi yêu cầu ở `/support` (loại "Vấn đề khác", điền sẵn email và nội dung). Admin xử lý bằng "Kích hoạt thủ công" đã có (AD-18, E3). Chỉ sửa frontend.

**Phương án không chọn:**

- *Khoá theo riêng tài khoản* (5 lần sai là khoá, bất kể IP): dễ bị lợi dụng để khoá tài khoản người khác.
- *Ghi đè mật khẩu khi đăng ký lại email chờ xác thực:* lý do ở mục 4.
- *Thư viện băm native (`bcrypt`, `argon2`):* phải thêm dependency, kiểm cài trên Windows / Docker; worker đủ để gỡ chặn luồng chính.
- *Giới hạn ở Nginx (`limit_req`):* không phân biệt được đúng / sai mật khẩu, không theo email; có thể thêm sau như lớp ngoài.
- *Cookie httpOnly cho refresh token:* khối lượng lớn (thay AD-2 / AD-4), rủi ro làm hỏng đăng nhập trước buổi bảo vệ; để sau khoá luận.

**Ảnh hưởng:**

- Server: `shared/middleware/authenticate.ts`, `modules/auth/auth.service.ts`, `infrastructure/redis.ts`, `redis-rate-limiter.ts` (+ `peek`, `reset`), `redis-otp-store.ts` (+ `recordFailure`), port `PasswordHasher` + worker mới, `container.ts`. Không migration.
- Web: `lib/api-client.ts` (refresh ba kết quả), `lib/support-chat-stream.ts`, `hooks/useSocket.ts` (kiểu trả về), `lib/auth-errors.ts` mới, `LoginForm`, `RegisterForm`, `OtpForm`, `ResetPasswordForm`, trang đăng nhập Admin, `app/support/page.tsx` + `SupportContactForm` (nội dung điền sẵn).
- AD-22: sau khi làm, chạy lại 5 bước kiểm và đổi trạng thái thành đã kiểm.
- Còn lại (không làm): gia hạn refresh token khi còn hoạt động (phiên luôn hết sau 7 ngày), thu hồi refresh token cũ khi đăng nhập tài khoản khác cùng vai trò, cân bằng thời gian trả lời theo email có / không có tài khoản.

## AD-32 — Thêm SePay làm cổng thanh toán thứ ba; port `PaymentGatewayAdapter` hỗ trợ checkout dạng form POST và IPN xác thực bằng header (bổ sung AD-6)

**Ngày:** 2026-11-28 · **Phase liên quan:** 5 (Subscription & Payment). Plan: `docs/06-backend/sepay-payment-gateway/PLAN.md`.

> **Trạng thái: ĐÃ DUYỆT (2026-11-28); ĐÃ TRIỂN KHAI; ĐÃ THỬ THÀNH CÔNG TRÊN SANDBOX SEPAY (2026-11-28).** Chủ dự án chọn sản phẩm *Cổng thanh toán* của SePay (sandbox), không dùng Webhook theo dõi chuyển khoản.

**Bối cảnh:** sandbox MoMo đang lỗi, cần thêm một cổng để thử luồng thanh toán thật. MoMo và VNPay giữ nguyên. SePay khác hai cổng cũ ở hai điểm:

- Checkout là **form HTML do trình duyệt POST** tới `https://pay-sandbox.sepay.vn/v1/checkout/init`, không có API trả về link như MoMo, cũng không phải link GET như VNPay.
- IPN là POST JSON, xác thực bằng header `X-Secret-Key` (IPN Secret Key cấu hình trên dashboard); **payload không có chữ ký**.

**Quyết định:**

1. Thêm `SepayGatewayAdapter` (`infrastructure/sepay-gateway-adapter.ts`), đăng ký vào map `paymentGatewayAdapters` như VNPay/MoMo. Enum `PaymentProvider` thêm `SEPAY` (migration chỉ thêm giá trị enum), seed thêm `PaymentMethod` "SePay". Không dùng SDK `sepay-pg-node`: chỉ cần một HMAC-SHA256 base64 và một phép so sánh header, viết bằng `node:crypto` như hai cổng cũ.
2. Mở rộng port ở mức tối thiểu, mọi trường đều tuỳ chọn nên VNPay/MoMo không phải sửa:
   - `CreateCheckoutResult.paymentForm?: { action, fields }`. Có trường này thì frontend tạo form ẩn và submit; không có thì vẫn `location.href = paymentUrl`. `CheckoutResponse` ở shared-types thêm trường tương ứng.
   - `RawIpnPayload.headers?` để adapter đọc `X-Secret-Key`.
   - `IpnResult.amount?` và `IpnResult.ignored?`.
3. Chữ ký checkout: các cặp `field=value` theo thứ tự cố định của SePay, nối bằng `,`, bỏ trường rỗng, HMAC-SHA256 với Merchant Secret Key, mã hoá base64. `X-Secret-Key` so bằng `timingSafeEqual`.
4. **Kiểm tra số tiền:** khi adapter trả `amount` (hiện chỉ SePay), `PaymentsService.handleIpn` so với `Payment.amount`; lệch thì đánh dấu FAILED, không kích hoạt gói, vẫn trả 200. Đây là lớp bù cho việc payload IPN không được ký.
5. `notification_type` khác `ORDER_PAID` (ví dụ `TRANSACTION_VOID`) chỉ ghi log, trả 200, không đổi trạng thái. Hoàn tiền nằm ngoài phạm vi.
6. Return URL do server tự dựng theo từng đơn: `SEPAY_RETURN_URL?orderCode=…&result=success|error|cancel` (nằm trong chuỗi ký). Như VNPay/MoMo, trang return chỉ hiển thị; `result=cancel` chỉ dùng cho `reportClientCancellation` (PENDING → FAILED).

**Phương án không chọn:**

- *Webhook theo dõi chuyển khoản + "cấu trúc mã thanh toán" + tự sinh QR:* phải tự đối soát nội dung chuyển khoản, khác hẳn khuôn VNPay/MoMo; sandbox của sản phẩm này chỉ mô phỏng giao dịch thủ công.
- *Server tự POST checkout/init rồi trả link:* SePay thiết kế cho trình duyệt POST, trang thanh toán gắn với phiên trình duyệt.
- *Bỏ qua kiểm tra số tiền vì đã có `X-Secret-Key`:* lộ secret thì kẻ xấu gửi IPN với số tiền tuỳ ý; kiểm thêm số tiền rẻ và an toàn hơn.

**Ảnh hưởng:**

- Server: `prisma/schema.prisma` + migration `add_sepay_provider`, `scripts/seed.ts`, port `PaymentGatewayAdapter`, `shared/utils/payment-signing.ts`, adapter mới, `container.ts`, `shared/config/env.ts` (`SEPAY_CHECKOUT_URL`, `SEPAY_RETURN_URL`; bắt buộc 3 secret ở production), `modules/payments` (route `POST /payments/sepay/ipn`, controller, service), `subscriptions.dto.ts`. `.env.example`.
- Shared types: `PaymentProvider` thêm `"SEPAY"`, `CheckoutResponse.paymentForm?`.
- Web: `PlanCard`, trang subscription (submit form), trang return `/employer/subscription/return/sepay`, `PaymentReturnStatus`.
- API_CONVENTIONS §12 và SUBSCRIPTION_BILLING_DESIGN §6 bổ sung SePay.

---

## AD-33 — Giao diện v3: bảng màu Cobalt / Violet / Amber, font Be Vietnam Pro, shell chung cho ba khu vực (`apps/web`, sửa một phần AD-3, AD-7)

**Ngày:** 2026-11-28 · **Phase liên quan:** 05-frontend (làm mới giao diện). Nguồn: PR #28 (nhánh `van_phat`, commit `a783235`, `bb2ccbc`), bản sửa lỗi sau đó `9278da4`.

> **Trạng thái: ĐÃ TRIỂN KHAI (gộp vào `quang_minh` 2026-11-28).** Mục này ghi lại quyết định đã thực hiện trong code để tài liệu khớp với giao diện đang chạy.

**Bối cảnh:** bảng màu gốc của `docs/template_ui` (Pine xanh rêu cho Candidate, Indigo, Plum) và font Geist/Arial trong code bị đánh giá là cũ và thiếu đồng bộ giữa ba khu vực. Thành viên nhóm làm lại toàn bộ lớp giao diện trong PR #28.

**Quyết định:**

1. **Bảng màu theo khu vực** (cơ chế alias `brand-*` + `[data-role]` của AD-7 giữ nguyên, chỉ đổi đích trỏ):

   | Khu vực | `data-role` | Bảng | `brand-500` |
   | --- | --- | --- | --- |
   | Candidate và trang công khai | (mặc định) | `cobalt-*` | `#2563eb` |
   | Employer (portal, landing `/employer`) | `employer` | `violet-*` | `#7c3aed` |
   | Admin (console, trang đăng nhập `/admin`) | `admin` | `amberbrand-*` | `#d97706` |

   - `brand-800` của mỗi bảng là màu gần đen (Cobalt `#0d1117`), dùng cho khối tối; `surface-brand-deep` cũng là `#0d1117`.
   - `success-{100,600,700}` thành mã xanh lá riêng (`#dcfce7`, `#16a34a`, `#15803d`), không còn trỏ tới `pine-*`. Lý do tách giữ nguyên như AD-7.
   - Marigold giữ nguyên nghĩa "đang chờ con người xử lý".
   - Nền và chữ đổi sang thang xám lạnh: `surface-page` `#f4f6f9`, `text-strong` `#0d1117`, `text-body` `#24292f`, `text-muted` `#57606a`.
   - Trang marketing `/`, `/employer` cũng dùng `brand-*`. Ngoại lệ "marketing dùng thẳng pine/indigo" của AD-7 không còn cần.
2. **Font:** `next/font` nạp Be Vietnam Pro (400–800) cho `font-sans` và JetBrains Mono cho `font-mono`/`font-num`, khớp với `docs/template_ui/readme.md`. Bỏ Geist và quy tắc ép `body { font-family: Arial }`. Chữ thân mặc định 15px.
3. **Hình khối:** `Card`/`StatCard` bo 16px kèm bóng rất nhẹ. Thẻ bấm được nhấc 2px khi hover. `Button` bo 10px, nhấn thu nhỏ 0,98. Có thêm `.animate-fade-up` (hiệu ứng vào trang) và `.dot-pattern` (nền trang đăng nhập).
4. **Shell chung cho ba khu vực:**
   - `CandidatePortalShell` có sidebar giống Employer/Admin. Sidebar 256px, sticky cao bằng màn hình.
   - Topbar 64px tự vẽ trong từng shell, tiêu đề và phụ đề trang lấy từ `PAGE_TITLES`; bỏ breadcrumb.
   - Ngăn kéo mobile rộng 320px.
   - Route ứng viên cần đăng nhập phải nằm trong `CANDIDATE_ONLY_PREFIXES` của `proxy.ts` (bản sửa `9278da4` thêm `/dashboard`, `/notifications`).
5. `Input type="password"` có sẵn nút hiện/ẩn mật khẩu.

**Còn tồn (chưa quyết):**

- Brand của Admin (amber `#d97706`) rất gần marigold (`#f0a93a`), nên ở console Admin màu không còn tự phân biệt "hành động chính" với "đang chờ". Tạm thời quy ước: chỗ chờ xử lý luôn có chữ hoặc số kèm theo (`.claude/skills/sip-ui`). Muốn tách hẳn thì phải chọn lại bảng Admin.
- Thang `pine-*`, `indigo-*`, `plum-*` vẫn khai báo trong `globals.css` vì còn nhiều chỗ dùng thẳng:
  - `components/candidate/*`, `components/jobs/*`, `CandidateHomeHeader`;
  - các lớp `.cv-*`;
  - `Button variant="accent"`, `Badge tone="info"`.

  Ở khu vực ứng viên, những chỗ này hiện màu xanh rêu lệch với Cobalt. Dọn dần sang `brand-*` khi sửa từng file; chưa xoá thang cũ.
- Một số trang Admin không còn đè `--font-num` về font chữ thường như quy ước dashboard Admin bản D2, nên số hiện bằng JetBrains Mono.

**Ảnh hưởng:**

- `app/globals.css`, `app/layout.tsx`.
- `components/ui/{Button,Card,Input,JobCard,StatCard}.tsx`.
- `components/layout/*` (ba shell, `SideNav`, `MobileNavDrawer`, `PortalTopbar`).
- Các trang marketing, auth, admin.
- `docs/template_ui/readme.md` được ghi chú lại phần màu, hình khối và motion cho khớp.

## AD-34 — Nút "Chạy ngay" cho các lượt tự động: endpoint vận hành chỉ bật ở môi trường demo, gọi đúng hàm của cron, ghi audit nhóm riêng

**Ngày:** 2026-12-01 · **Phase liên quan:** demo-scenarios phần B (`docs/06-backend/demo-scenarios/PLAN.md`, quyết định D1–D5, Q1, Q4).

> **Trạng thái: ĐÃ CHỐT (chủ dự án 2026-11-30), đang triển khai.**

**Bối cảnh:** giáo viên hướng dẫn muốn xem các tính năng tự động (tự mời, tự chuyển "Đang xem xét", tự đóng, nhắc hồ sơ chờ lâu, job alert, chấm lại bảng điểm) chạy ngay trong buổi demo. Các lượt này chỉ chạy theo cron (15 phút, 8h, 8h30, 3h30, mỗi giờ). Script chạy tay có sẵn nhưng chạy ở process riêng: không đẩy realtime, không dùng chung khoá chống chạy chồng với cron, và phải gõ lệnh giữa buổi demo.

**Quyết định:**

1. **Module riêng `apps/server/src/modules/automation-run-now/`**, không sửa hàm cron nào:
   - `run-now.tasks.ts`: bảng lượt, mỗi dòng gồm khoá, nhãn và hàm gọi tới đúng hàm cron đang có (`runAutoOutreachCycle`, `liveRescoreService.drain`, `applicationAutomationService.runDaily` / `runWeeklyReminder`, `jobAlertService.runDaily`, `runMatchScoreNightly`, `matchScoreService.rescoreAll({ companyId })`, `runCandidateOutreachExpirySweep`). Hàm trả kết quả tóm tắt một câu, hoặc báo "lượt khác đang chạy" khi hàm cron trả `LOCKED` / `BUSY`.
   - `run-now.service.ts`: kiểm công tắc → kiểm "đang chạy" → giữ thời gian chờ → chạy nền → ghi audit → lưu kết quả lần gần nhất.
   - `run-now.routes.ts`: hai route, đăng ký qua composition root như các module khác.
2. **Công tắc `DEMO_RUN_NOW_ENABLED`** (mặc định `false`): tắt thì cả hai route trả 404, giao diện không hiện khối. **Thời gian chờ `DEMO_RUN_NOW_COOLDOWN_SECONDS`** (mặc định 60) theo từng lượt, khoá Redis `SET NX EX`. Lượt email gộp chỉ chạy được khi `DEV_SKIP_EMAIL_SENDING=true`.
3. **Chạy nền, không giữ request:** `POST` trả **202** ngay khi lượt bắt đầu; giao diện đọc `GET` (hỏi lại vài giây một lần khi có lượt đang chạy) để thấy trạng thái và kết quả. Lý do: chấm lại toàn bộ bảng điểm mất khoảng 5 phút, vượt thời gian chờ của gateway. (Bản plan ghi "trả 202 kèm kết quả khi chạy xong"; đổi thành chạy nền vì lý do trên.)
   - Đang chạy (cờ trong process, theo lượt) ⇒ **409**. Còn trong thời gian chờ ⇒ **429** kèm số giây còn lại.
   - Hàm cron trả "lượt khác đang chạy" (cron đang chạy cùng lúc) ⇒ lượt coi như không chạy: nhả thời gian chờ, không ghi audit, kết quả ghi "Bỏ qua".
   - Kết quả lần gần nhất lưu Redis theo lượt (7 ngày), để tải lại trang vẫn thấy.
4. **Audit `AUTOMATION_RUN_NOW`**, `entityType` `Automation`, `entityId` là khoá lượt, nhóm mới **`AUTOMATION`** ("Lượt tự động") trong `AUDIT_ACTION_GROUPS`. Metadata: `companyId` (nếu có), `result` (câu tóm tắt), `durationMs`, `ok`. Chỉ ghi khi lượt thật sự chạy, kể cả khi lượt lỗi (`ok: false`); không ghi khi bị chặn bởi công tắc, thời gian chờ, đang chạy hay lượt khác đang chạy. Nhóm thứ 7 cần token màu thứ 7 `--color-audit-automation` (xám xanh, chỉ dùng ở trang nhật ký, luôn kèm icon và nhãn như ba màu tương phản thấp).
5. **Giao diện:** khối "Chạy ngay (môi trường demo)" nằm dưới thẻ "Hệ thống tự động" của dashboard Admin. Mỗi lượt một nút, có hộp xác nhận; lượt chấm lại một công ty có ô chọn công ty (danh sách công ty có tin đang hiển thị, trả kèm `GET`).

**Hệ quả:**

- Nút chạy trong process server nên dùng chung các cờ / khoá chống chạy chồng của cron (tất cả service đăng ký singleton) và đẩy realtime như cron thật.
- Thêm lượt mới chỉ cần một dòng trong bảng lượt; bỏ audit chỉ cần xoá một lời gọi trong service.
- Bản chạy thật để công tắc tắt nên gần như không có dòng audit nhóm mới; giá trị chủ yếu ở môi trường demo (xem lợi hại ở Q1 của plan).
- Cờ "đang chạy" nằm trong bộ nhớ: khởi động lại server giữa lượt thì lượt mất, cờ tự hết; thời gian chờ ở Redis vẫn còn tới hết hạn.

**Ảnh hưởng:** `packages/shared-types` (nhóm audit, kiểu API), `audit-log.actions.ts`, `audit-log.dto.ts`, `audit-log.service.ts` (thứ tự nhóm), `shared/config/env.ts`, `.env.example`, `main.ts`; web: `lib/audit-activity.ts`, `ActivityLegendDialog.tsx`, `globals.css` (token), `AutomationStatusPanel` / khối mới trên dashboard Admin.

## AD-35 — Triển khai demo lên một máy EC2 chạy docker compose; dịch vụ dữ liệu giữ ở nhà cung cấp managed hiện có; gửi email qua Gmail SMTP bằng adapter mới

**Ngày:** 2026-12-07 · **Phase liên quan:** Phase 14 (`docs/06-backend/phase-14-deployment/PLAN.md`, Q1–Q8).

> **Trạng thái: ĐÃ CHỐT (chủ dự án 2026-12-07), đang triển khai.**

**Bối cảnh:** cần bản demo truy cập công khai có HTTPS cho buổi bảo vệ 23/12/2026; còn credit AWS; ngân sách nhỏ; khoảng 2 tuần. Repo chưa có Dockerfile; compose dev chỉ chạy Nginx trỏ về server/web trên host. Resend gửi từ `@resend.dev` chỉ tới được email của chủ tài khoản Resend, nên OTP trên bản deploy không tới người dùng khác.

**Quyết định:**

1. **Một EC2 t3.medium** (ap-southeast-1, cùng vùng với Neon và Redis Cloud) trong VPC riêng, chạy `server`, `web`, `nginx` bằng docker compose (`infra/docker-compose.prod.yaml`, `restart: unless-stopped`, healthcheck). Image dùng `node:24-bookworm-slim` (Debian, không Alpine để tránh lỗi binary của Prisma và onnxruntime; cùng major với máy dev).
2. **Dữ liệu giữ nguyên nhà cung cấp:** Neon (dùng chung database dev), Redis Cloud, Cloudinary. Không chuyển sang RDS/ElastiCache/S3.
3. **HTTPS bằng Let's Encrypt** (certbot trên host, xác minh webroot), tên miền `minhbqinternhub.xyz` (công ty thực tập mua hộ ngày 2026-12-09, DNS ở iNET, chủ dự án tự quản lý bản ghi; thay cho tên miền phụ `minhbq.internhub.top` dự kiến ban đầu).
4. **Email qua Gmail SMTP:** adapter mới `SmtpEmailSender` (dependency `nodemailer`) sau port `EmailSender` sẵn có, chọn bằng `EMAIL_PROVIDER` (`resend` | `smtp`, mặc định `resend` để dev không đổi hành vi). Adapter SMTP **không gửi** tới địa chỉ thuộc tên miền dành riêng cho thử nghiệm (`.local`, `.test`, `.invalid`, `.example`, `example.com/.org/.net` — RFC 2606/6761), chỉ ghi log và coi như đã gửi, để dữ liệu giả không làm cạn hạn mức Gmail. `NODE_ENV=production` chỉ bắt buộc khoá của nhà cung cấp đang chọn.
5. **Tự khởi động lại:** Docker restart policy (tiến trình) + EC2 Simplified Automatic Recovery và CloudWatch Alarm `StatusCheckFailed_Instance` → Reboot (máy ảo). **Giám sát:** CloudWatch Agent (RAM, ổ đĩa, log container), một dashboard.
6. **CI/CD:** GitHub Actions — CI chạy thêm unit test; CD build image lên GHCR rồi SSH vào EC2 `docker compose pull/up`, chỉ từ `main`, tắt trigger push từ 20/12.
7. **Nút "Chạy ngay" (AD-34)** bật/tắt bằng script `infra/scripts/demo-run-now.sh on|off` (sửa `.env.production`, khởi động lại container `server`), không sửa code.

**Không chọn:** ALB/Auto Scaling (một máy thì không có gì để cân bằng; nhiều máy cần sticky session và Socket.IO Redis adapter, là thay đổi kiến trúc); ECS/EKS (phức tạp quá mức cho một bản demo); RDS/ElastiCache/S3 (đã có dịch vụ managed chạy ổn, chuyển sang tốn credit và công); CodePipeline/CodeDeploy (GitHub Actions đủ dùng và gần repo hơn); Resend với tên miền riêng (cần thêm bản ghi DKIM/SPF và xác minh; Gmail SMTP không cần gì thêm).

**Hệ quả:**

- Một điểm lỗi duy nhất là máy EC2, được giảm nhẹ bằng auto recovery và bản compose chạy được trên laptop (dự phòng hôm bảo vệ).
- Image web gắn với tên miền: `NEXT_PUBLIC_*` inline lúc build, đổi tên miền phải build lại.
- Compose và `nginx.conf` dev giữ nguyên; production dùng file riêng (`docker-compose.prod.yaml`, `nginx.prod.conf`).
- Bản demo và máy dev dùng chung một database: migration hay script dữ liệu chạy từ laptop ảnh hưởng ngay bản demo; cron chạy ở cả hai nơi nếu cùng bật.
- Gmail giới hạn khoảng 500 người nhận/ngày; đủ cho demo nhờ luật bỏ qua địa chỉ giả.

**Ảnh hưởng:** file mới `.dockerignore`, `apps/server/Dockerfile`, `apps/web/Dockerfile`, `infra/docker-compose.prod.yaml`, `infra/nginx/nginx.prod.conf`, `infra/scripts/demo-run-now.sh`, `.env.production.example`, `apps/server/src/infrastructure/smtp-email-sender.ts`, `apps/server/src/shared/email/reserved-email-domains.ts`; sửa `apps/server/src/shared/config/env.ts`, `apps/server/src/container.ts`, `apps/server/package.json` (`nodemailer`), `.env.example`, `.github/workflows/ci.yml`.

---

## AD-36 — Refresh token chuyển sang cookie HttpOnly theo từng khu vực; access token vẫn ở localStorage (thay một phần AD-2, AD-4, AD-22)

**Ngày:** 2026-12-19 · **Phase liên quan:** sửa theo nhận xét phản biện khoá luận (GVPB, 18/12), mục "refresh token lưu localStorage dễ lộ khi bị XSS".

> **Trạng thái: ĐÃ DUYỆT (2026-12-19), ĐÃ TRIỂN KHAI, ĐÃ KIỂM TRÊN TRÌNH DUYỆT (localhost:8080, 2026-12-19): đăng nhập, tự refresh, đăng xuất, nhiều tab, nhiều khu vực, Google, OTP đều đạt.** Chủ dự án chọn phương án "chỉ chuyển refresh token" sau khi so với phương án chuyển cả access token sang bộ nhớ.

**Bối cảnh:** AD-2 lưu cả access token (15 phút) và refresh token (7 ngày) trong localStorage và ghi rõ đây là rủi ro chấp nhận ở mức MVP. AD-31 đã cân nhắc cookie httpOnly nhưng hoãn vì sợ làm hỏng đăng nhập trước buổi bảo vệ. Phản biện chỉ ra đúng rủi ro này: script XSS đọc được refresh token rồi dùng ở máy khác suốt 7 ngày.

**Quyết định:**

1. **Server** (`apps/server/src/modules/auth`):
   - `login`, `verify-otp`, `google` vẫn tạo cặp token như cũ (`AuthService` không đổi), nhưng controller đặt refresh token vào cookie và **chỉ trả `accessToken` trong JSON**.
   - Mỗi khu vực một cookie, theo role của tài khoản: `sip_rt_candidate`, `sip_rt_employer`, `sip_rt_admin`. Như vậy ba khu vực vẫn độc lập như AD-4: đăng xuất Candidate không đụng phiên Admin cùng trình duyệt.
   - Thuộc tính cookie: `HttpOnly`, `SameSite=Strict`, `Path=/api/auth` (chỉ gửi kèm các lời gọi auth, không gửi kèm mọi API), `Secure` khi `NODE_ENV=production`, `Max-Age` bằng `JWT_REFRESH_EXPIRY`.
   - `POST /auth/refresh` nhận body `{ role }` để biết đọc cookie nào. Không nhận refresh token trong body nữa.
   - `POST /auth/logout` đọc cookie theo role trong access token đang dùng, blacklist cả hai `jti` như cũ, rồi xoá cookie.
   - Đọc header `Cookie` bằng một hàm nhỏ tự viết; ghi bằng `res.cookie`/`res.clearCookie` có sẵn của Express. **Không thêm `cookie-parser`.**
   - CORS bật `credentials: true` (origin vẫn là `CORS_ORIGIN` cố định) để chạy web ở cổng 3000 gọi thẳng API ở cổng 8080 khi dev. Bản triển khai thật cùng origin nên không phụ thuộc điều này.
2. **Web** (`apps/web`):
   - Store theo khu vực bỏ trường `refreshToken`. localStorage chỉ còn `user` và `accessToken`.
   - Axios gửi kèm cookie (`withCredentials`). `/auth/refresh` gửi `{ role }` của khu vực.
   - AD-22, đồng bộ nhiều tab: cookie đã dùng chung giữa các tab, nên không cần đọc refresh token mới nhất từ localStorage nữa. Để giữ đúng tinh thần AD-22 (không ghi token của phiên cũ đè lên phiên mới), sau khi refresh, web so `sub` của access token mới với `user.id` đang lưu. Lệch thì thử lại một lần, rồi mới coi là hết phiên.
   - Trang `/admin` nếu đăng nhập nhầm bằng tài khoản không phải Admin: server đã đặt cookie của khu vực tương ứng, nên trang gọi `/auth/logout` với token đó để thu hồi và xoá cookie. Hệ quả chấp nhận: nếu cùng trình duyệt đang đăng nhập khu vực đó, phiên ấy cũng phải đăng nhập lại. Không có rủi ro lẫn tài khoản, vì kiểm tra `sub` ở trên chặn.
3. **Không đổi:** access token vẫn trong localStorage, sống 15 phút; chưa thêm xoay vòng refresh token (`/auth/refresh` vẫn chỉ cấp access token mới); cookie `sip_session_*` / `sip_employer_stage` cho `proxy.ts` giữ nguyên.

**Lý do không chuyển luôn access token sang bộ nhớ:** script XSS đã chạy trên trang thì vẫn gọi được `/auth/refresh` (cookie tự gửi kèm) và đọc access token mới trong phản hồi, nên lợi ích thêm nhỏ. Trong khi đó có khoảng 23 chỗ trong 15 file dựa vào "có access token" để biết đã đăng nhập, sẽ nháy giao diện hoặc chuyển hướng sai sau khi tải lại trang. Ghi vào hướng phát triển.

**Phương án khác đã cân nhắc:**
- *Một cookie chung cho mọi khu vực:* phá vỡ AD-4, vì đăng nhập Employer sẽ đè phiên Candidate cùng trình duyệt.
- *`SameSite=Lax`:* không cần, vì web và API cùng site. `Strict` chặn CSRF tốt hơn với `/auth/refresh` và `/auth/logout`.

**Ảnh hưởng:**
- Server: `auth.controller.ts`, `auth.dto.ts`, file mới `refresh-cookie.ts` và test của nó, `main.ts` (CORS).
- Shared types: `AuthTokensResponse` chỉ còn `accessToken`; `RefreshRequest` thành `{ role }`; `LogoutRequest` rỗng.
- Web: `stores/auth-store.ts`, `lib/api-client.ts`, `app/admin/page.tsx`, 5 shell/header gọi logout.
- Người đang đăng nhập lúc triển khai bản này sẽ phải đăng nhập lại một lần, vì refresh token cũ nằm trong localStorage và không còn được nhận.
