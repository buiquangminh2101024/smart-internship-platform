// Kiểu dữ liệu dùng chung server + web cho smart-internship-platform.
// Không import Prisma Client ở đây — package này được apps/web dùng trực tiếp,
// và Prisma Client chỉ nên chạy ở phía server.

// ─── Enums (mirror của schema.prisma) ────────────────────────────────────

export type Role = "CANDIDATE" | "EMPLOYER" | "ADMIN";

export type UserStatus = "PENDING_VERIFICATION" | "ACTIVE" | "SUSPENDED";

export type JobPostType = "INTERNSHIP" | "PART_TIME" | "FULL_TIME" | "CONTRACT";

export type JobPostStatus = "DRAFT" | "PENDING" | "PUBLISHED" | "EXPIRED" | "CLOSED" | "TAKEN_DOWN";

export type ModerationActionType = "SUBMITTED" | "APPROVED" | "REJECTED" | "RETRACTED";

export type ApplicationStatus =
  | "PENDING"
  | "REVIEWING"
  | "SHORTLISTED"
  | "INTERVIEWING"
  | "ACCEPTED"
  | "REJECTED"
  | "CANCELLED"
  // AD-25 — hệ thống đóng vì tin đã ngừng tuyển (trạng thái cuối, chỉ hệ thống chuyển)
  | "JOB_CLOSED";

export type NotificationType =
  | "APPLICATION_STATUS_CHANGED"
  | "JOB_POST_APPROVED"
  | "JOB_POST_REJECTED"
  | "JOB_POST_TAKEN_DOWN"
  | "COMPANY_VERIFIED"
  | "COMPANY_REJECTED"
  | "COMPANY_LINK_REQUESTED"
  | "JOB_POST_SUBMITTED"
  | "CANDIDATE_OUTREACH_INVITATION_RECEIVED"
  | "CANDIDATE_OUTREACH_INVITATION_RESPONDED"
  | "APPLICATION_RECEIVED"
  | "JOB_POST_EXPIRING"
  | "SUBSCRIPTION_EXPIRING"
  | "CATALOG_ENTRY_SUGGESTED"
  | "PAYMENT_COMPLETED"
  | "INTERVIEW_SCHEDULED"
  | "INTERVIEW_RESCHEDULED"
  | "INTERVIEW_CANCELLED"
  | "INTERVIEW_REMINDER"
  // AD-17 — khoá/mở khoá tài khoản, yêu cầu hỗ trợ
  | "ACCOUNT_SUSPENDED"
  | "ACCOUNT_REACTIVATED"
  | "SUPPORT_CONTACT_RECEIVED"
  // AD-18 — Admin kích hoạt thủ công, gửi hướng dẫn đặt lại mật khẩu
  | "ACCOUNT_ACTIVATED"
  | "PASSWORD_RESET_SUGGESTED"
  // AD-23 — hệ thống đã tự gửi lời mời cho tin (gộp tối đa 1 thông báo/tin/ngày)
  | "AUTO_OUTREACH_SENT"
  // AD-25 — nhắc hằng tuần công ty về hồ sơ tồn (gộp 1 thông báo/employer/tuần)
  | "APPLICATIONS_NEED_ATTENTION"
  // AD-26 — tin mới phù hợp (gộp 1 thông báo/ứng viên/ngày); nhắc một lần thêm kỹ năng
  | "JOB_ALERT"
  | "PROFILE_SKILLS_REMINDER"
  // AD-29 — Admin: tin đang hiển thị được sửa và tụt xuống vùng đề xuất từ chối / mới có cờ chặn
  | "JOB_POST_QUALITY_DROPPED"
  // Ứng viên: Báo cáo tin tuyển dụng vi phạm đã được Admin xử lý
  | "JOB_REPORT_RESOLVED";

/** Loại vấn đề của form /support (AD-17). */
export type SupportCategory = "ACCOUNT_SUSPENDED" | "OTHER";

export type InterviewMode = "ONLINE" | "ONSITE";

export type InterviewStatus = "SCHEDULED" | "CANCELLED";

export type OutreachInvitationStatus = "PENDING" | "ACCEPTED" | "DECLINED" | "EXPIRED";

// ─── Wrapper response chuẩn cho REST API ─────────────────────────────────

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  /** Mã lỗi máy đọc được khi lỗi mang `AppError.code` (AD-17), ví dụ "ACCOUNT_SUSPENDED". */
  code?: string;
  message?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  nextCursor?: string;
  hasMore: boolean;
  /** Tổng số kết quả cùng điều kiện lọc — chỉ endpoint nào ghi rõ mới có (vd. GET /job-posts, AD-26). */
  total?: number;
}

// ─── Health check (Phase 1) ──────────────────────────────────────────────

export interface HealthCheckResult {
  status: "ok";
  db: "connected";
}

// ─── Auth & Users (Phase 2) ──────────────────────────────────────────────
// Role đăng ký được qua API luôn giới hạn CANDIDATE/EMPLOYER — ADMIN chỉ
// tồn tại qua bootstrap script (apps/server/scripts/create-admin.ts).
export type RegistrableRole = Exclude<Role, "ADMIN">;

export interface RegisterRequest {
  email: string;
  password: string;
  role: RegistrableRole;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface VerifyOtpRequest {
  email: string;
  otp: string;
}

export interface ResendOtpRequest {
  email: string;
}

export interface GoogleAuthRequest {
  idToken: string;
  role: RegistrableRole;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ResetPasswordRequest {
  email: string;
  otp: string;
  newPassword: string;
  /** `change` khi đổi mật khẩu từ trang Cài đặt — chỉ đổi câu nhật ký (AD-20, L30). Mặc định `reset`. */
  via?: "reset" | "change";
}

/** AD-36: refresh token nằm trong cookie HttpOnly `sip_rt_<role>`; body chỉ cho biết khu vực. */
export interface RefreshRequest {
  role: Role;
}

/** AD-36: server đọc cookie theo role của access token, body để trống. */
export type LogoutRequest = Record<string, never>;

/** Phản hồi login / verify-otp / google. Refresh token không còn trong JSON (AD-36). */
export interface AuthTokensResponse {
  accessToken: string;
}

export interface RefreshResponse {
  accessToken: string;
}

/**
 * Mã lỗi của luồng đăng nhập / đăng ký / OTP (AD-31), trả ở `code` của body lỗi.
 * - `AUTH_STORE_UNAVAILABLE` (503): Redis / DB lỗi khi kiểm token hoặc refresh — lỗi tạm
 *   thời, web giữ phiên, không đăng xuất.
 * - `OTP_INVALID` (400): mã sai / hết hạn; sai mã còn hạn thì kèm `OtpInvalidErrorData`.
 * - `OTP_ATTEMPTS_EXCEEDED` (400): sai 5 lần, mã đã bị huỷ — phải xin mã mới.
 * - `LOGIN_LOCKED` (429): sai mật khẩu quá nhiều, kèm `LoginLockedErrorData`.
 * - `EMAIL_TAKEN` (409), `EMAIL_PENDING_VERIFICATION` (409): đăng ký email đã có tài khoản
 *   (đã kích hoạt / bị khoá, hoặc đang chờ xác thực).
 * - `EMAIL_NOT_VERIFIED` (403): đăng nhập đúng mật khẩu nhưng chưa nhập mã xác thực.
 */
export type AuthErrorCode =
  | "AUTH_STORE_UNAVAILABLE"
  | "OTP_INVALID"
  | "OTP_ATTEMPTS_EXCEEDED"
  | "LOGIN_LOCKED"
  | "EMAIL_TAKEN"
  | "EMAIL_PENDING_VERIFICATION"
  | "EMAIL_NOT_VERIFIED";

/** `data` của 400 `OTP_INVALID` khi nhập sai mã còn hạn: số lần còn được thử (4 → 1). */
export interface OtpInvalidErrorData {
  attemptsLeft: number;
}

/** `data` của 401 sai mật khẩu khi còn ≤ 2 lần trước khi bị chặn (không có mã lỗi). */
export interface LoginFailedErrorData {
  attemptsLeft: number;
}

/** `data` của 429 `LOGIN_LOCKED`: số giây tới khi được thử lại. */
export interface LoginLockedErrorData {
  retryAfterSeconds: number;
}

export interface UserProfile {
  id: string;
  email: string;
  role: Role;
  status: UserStatus;
  emailVerifiedAt: string | null;
  /** false ⇒ tài khoản chỉ đăng nhập bằng Google, không có mật khẩu để đổi (AD-18, E9). */
  hasPassword: boolean;
}

// ─── Quản lý người dùng (Admin, AD-17) ───────────────────────────────────

/** Phương thức đăng nhập của tài khoản: chỉ mật khẩu, chỉ Google, hoặc cả hai. */
export type AdminUserLoginMethod = "PASSWORD" | "GOOGLE" | "BOTH";

export type AdminUserSort = "newest" | "oldest" | "email";

/**
 * GET /admin/users — phân trang theo số trang, 20 dòng/trang (E6). `q` tìm theo
 * email, họ tên ứng viên hoặc tên công ty, không phân biệt hoa thường. Ngày tạo
 * dạng `YYYY-MM-DD` theo giờ Việt Nam, tính cả hai đầu.
 */
export interface AdminUserListQuery {
  role?: Role;
  status?: UserStatus;
  q?: string;
  loginMethod?: AdminUserLoginMethod;
  emailVerified?: boolean;
  createdFrom?: string;
  createdTo?: string;
  /** Mặc định `newest`. */
  sort?: AdminUserSort;
  /** Bắt đầu từ 1, mặc định 1. */
  page?: number;
}

export interface AdminUserListResponse {
  items: AdminUserListItem[];
  total: number;
  page: number;
  pageSize: number;
}

/** Lần khoá gần nhất (AuditLog `USER_SUSPENDED`), chỉ có khi đang `SUSPENDED`. */
export interface AdminUserSuspension {
  reason: string | null;
  /** Email Admin đã khoá; null nếu tài khoản Admin đó không còn. */
  byEmail: string | null;
  at: string;
}

export interface AdminUserListItem {
  id: string;
  email: string;
  role: Role;
  status: UserStatus;
  /** Ứng viên: họ tên; Employer: tên công ty; null nếu chưa có hồ sơ hoặc là Admin. */
  name: string | null;
  /** Công ty của Employer, để mở trang công ty; null với vai trò khác. */
  companyId: string | null;
  /** null ⇒ mở khoá sẽ về `PENDING_VERIFICATION` (U4). */
  emailVerifiedAt: string | null;
  createdAt: string;
  suspension: AdminUserSuspension | null;
  /** false ⇒ chỉ đăng nhập bằng Google: không gửi được hướng dẫn đặt lại mật khẩu (P4). */
  hasPassword: boolean;
  hasGoogle: boolean;
}

/** POST /admin/users/:id/suspend */
export interface SuspendUserRequest {
  reason: string;
}

// ─── Quản lý người dùng — Mở rộng 1 (AD-18) ──────────────────────────────

/** POST /admin/users/:id/revoke-sessions — đăng xuất mọi thiết bị; lý do không bắt buộc (E2). */
export interface RevokeSessionsRequest {
  reason?: string;
}

/** POST /admin/users/:id/activate — kích hoạt thủ công tài khoản chưa xác thực email (E3). */
export interface ActivateUserRequest {
  reason: string;
}

/** POST /admin/users/bulk/suspend — tối đa 20 người, chung một lý do (E7). */
export interface BulkSuspendUsersRequest {
  userIds: string[];
  reason: string;
}

/** POST /admin/users/bulk/reactivate */
export interface BulkReactivateUsersRequest {
  userIds: string[];
}

/** Kết quả của từng người trong thao tác hàng loạt; lỗi mang mã HTTP và message như khi gọi lẻ. */
export interface AdminBulkActionResult {
  userId: string;
  ok: boolean;
  status?: number;
  message?: string;
}

/** Luôn trả 200, kể cả khi không người nào thành công — kết quả nằm trong `results`. */
export interface AdminBulkActionResponse {
  results: AdminBulkActionResult[];
}

/** Tối đa 20 dòng mới nhất kèm tổng số (P6). */
export interface AdminLimitedList<T> {
  total: number;
  items: T[];
}

export interface AdminUserAccount extends AdminUserListItem {
  /** Lần buộc đăng xuất gần nhất (Admin hoặc tự đặt lại mật khẩu); null nếu chưa từng. */
  sessionsRevokedAt: string | null;
}

/** Nhật ký thao tác trên tài khoản (AuditLog `entityType = "User"`). */
export interface AdminUserHistoryEntry {
  id: string;
  action: string;
  summary: string;
  reason: string | null;
  /** null ⇒ hệ thống, hoặc tài khoản người thao tác không còn. */
  actorEmail: string | null;
  at: string;
}

export interface AdminUserEducation {
  universityName: string | null;
  majorName: string | null;
  degree: string | null;
  startYear: number | null;
  endYear: number | null;
  isCurrent: boolean;
}

export interface AdminUserCandidateProfile {
  fullName: string | null;
  headline: string | null;
  isOpenToOutreach: boolean;
  educations: AdminUserEducation[];
  skills: string[];
}

/** Chỉ tên file và ngày tải — không có link tải (E4). */
export interface AdminUserCv {
  id: string;
  fileName: string;
  uploadedAt: string;
  isDefault: boolean;
  isHidden: boolean;
}

export interface AdminUserJobRef {
  id: string;
  title: string;
}

export interface AdminUserCompanyRef {
  id: string;
  name: string;
}

export interface AdminUserApplication {
  id: string;
  jobPost: AdminUserJobRef;
  company: AdminUserCompanyRef;
  status: ApplicationStatus;
  createdAt: string;
}

export interface AdminUserInvitation {
  id: string;
  jobPost: AdminUserJobRef;
  company: AdminUserCompanyRef;
  status: OutreachInvitationStatus;
  createdAt: string;
  expiresAt: string;
}

/** Không có số điện thoại, ngày sinh (E4). */
export interface AdminUserCandidateDetail {
  /** null ⇒ ứng viên chưa tạo hồ sơ (dòng hồ sơ chỉ được tạo khi cần). */
  profile: AdminUserCandidateProfile | null;
  cvs: AdminUserCv[];
  applications: AdminLimitedList<AdminUserApplication>;
  invitations: AdminLimitedList<AdminUserInvitation>;
}

export interface AdminUserEmployerDetail {
  company: { id: string; name: string; verificationStatus: CompanyVerificationStatus };
  isCompanyAdmin: boolean;
  title: string | null;
  /** Số tin do chính người này tạo, theo trạng thái; trạng thái không có tin = 0. */
  jobPostCounts: Record<JobPostStatus, number>;
}

/**
 * GET /admin/users/:id (E4, E5). Admin xem Admin (E8): chỉ `account` + `history`.
 * Employer chưa gắn công ty thì `employer` là null.
 */
export interface AdminUserDetail {
  account: AdminUserAccount;
  history: AdminLimitedList<AdminUserHistoryEntry>;
  candidate: AdminUserCandidateDetail | null;
  employer: AdminUserEmployerDetail | null;
}

/** POST /support/contact — công khai, luôn trả "Đã gửi yêu cầu" (AD-17, H1–H4). */
export interface SupportContactRequest {
  email: string;
  category: SupportCategory;
  /** 20–2000 ký tự sau khi trim. */
  message: string;
}

// ─── Catalog (danh mục dùng chung, admin-managed) ────────────────────────
// Chỉ Industry/CompanyType/City — cần cho form công ty (Phase 4). University/
// Major thuộc phạm vi Candidate (Phase 3, module khác đảm nhiệm).

export interface CatalogItem {
  id: string;
  name: string;
}

/**
 * Vòng đời một mục catalog do người dùng đóng góp — dùng chung cho Skill,
 * University, Major (docs/06-backend/cv-ai-extraction-phase2/PLAN.md Quyết định #1).
 */
export type CatalogEntryStatus = "APPROVED" | "PENDING";

// ─── Skills (JobPost Skill — Hướng B) ────────────────────────────────────
// Xem docs/06-backend/jobpost-skill-huong-b/PLAN.md. Catalog kỹ năng cho phép
// Candidate/Employer tự gõ tên chưa có; hệ thống khử trùng lặp rồi Admin duyệt.

/**
 * Cách một tên gõ vào được giải quyết (Skill/University/Major):
 * - ALIAS: trùng một tên gọi khác đã biết của mục có sẵn;
 * - AUTO: khớp đủ gần với mục có sẵn (so khớp chuỗi, hoặc embedding với Skill);
 * - PENDING_REVIEW: đã tạo mục mới, đang chờ duyệt — UI phải báo rõ cho người
 *   dùng biết mục này chưa công khai.
 */
export type CatalogMatchType = "ALIAS" | "AUTO" | "PENDING_REVIEW";

export interface SuggestSkillRequest {
  name: string;
}

export interface SuggestSkillResponse {
  skillId: string;
  name: string;
  status: CatalogEntryStatus;
  matchType: CatalogMatchType;
}

export interface AdminSkillDto {
  id: string;
  name: string;
  status: CatalogEntryStatus;
  createdByEmail: string | null;
  /** Skill gần nhất hệ thống tìm được — gợi ý sẵn cho Admin khi gộp. */
  pendingMatchSkill: { id: string; name: string } | null;
  /** Số hồ sơ + tin tuyển dụng đang gắn skill này (mất hết nếu từ chối). */
  usageCount: number;
  createdAt: string;
}

export interface MergeSkillRequest {
  targetSkillId: string;
}

/** Thứ tự danh sách `GET /admin/skills`. `suggestion`: theo tên kỹ năng gợi ý gộp, mục không có gợi ý xếp cuối. */
export type AdminSkillSort = "newest" | "oldest" | "name_asc" | "name_desc" | "suggestion";

/** Lọc kỹ năng chờ duyệt: `suspected` = có gợi ý trùng (`pendingMatchSkill`), `new` = không có. */
export type AdminSkillMatchFilter = "suspected" | "new";

/** `GET /admin/skills`: phân trang bằng số, 10 mục mỗi trang. */
export interface AdminSkillListResponse extends PaginatedResponse<AdminSkillDto> {
  total: number;
  /** Chỉ có khi lọc `status=PENDING`: số mục chờ duyệt theo từng loại, để hiện trên nút lọc. */
  counts?: { suspected: number; new: number };
}

/** `POST /admin/skills/bulk-approve` và `bulk-reject`: 1–10 id. */
export interface BulkSkillIdsRequest {
  ids: string[];
}

/** `POST /admin/skills/bulk-merge`: 1–10 cặp; mỗi nguồn có đích riêng, gộp chung một đích khi mọi `targetId` giống nhau. */
export interface BulkMergeSkillsRequest {
  items: { sourceId: string; targetId: string }[];
}

/** Số kỹ năng đã xử lý trong một lượt hàng loạt. */
export interface BulkSkillResult {
  count: number;
}

/**
 * Kỹ năng gắn trên tin tuyển dụng. API công khai chỉ trả skill APPROVED; API của
 * chính Employer trả cả PENDING để form sửa tin không làm mất kỹ năng họ vừa đề xuất.
 */
export interface JobPostSkillDto extends CatalogItem {
  status: CatalogEntryStatus;
  /** REQUIRED = bắt buộc, PREFERRED = ưu tiên (Job Matcher — docs/06-backend/job-matcher-phase1/PLAN.md). */
  importance: SkillImportance;
  /** Số năm kinh nghiệm tối thiểu riêng cho kỹ năng này; null = không yêu cầu cụ thể (Job Matcher GĐ3). */
  minYears: number | null;
}

export type SkillImportance = "REQUIRED" | "PREFERRED";

/** PRIMARY = đúng ngành yêu cầu, RELATED = ngành liên quan được xác nhận là chấp nhận được (Job Matcher GĐ3). */
export type MajorRelevance = "PRIMARY" | "RELATED";

export interface JobPostMajorDto {
  majorId: string;
  name: string;
  relevance: MajorRelevance;
}

// ─── Education catalog: University / Major ───────────────────────────────
// docs/06-backend/cv-ai-extraction-phase2/PLAN.md. Cùng cơ chế PENDING/duyệt với
// Skill, thêm hành động "Sửa tên & duyệt".

export interface SuggestCatalogEntryRequest {
  name: string;
}

export interface SuggestCatalogEntryResponse {
  id: string;
  name: string;
  status: CatalogEntryStatus;
  matchType: CatalogMatchType;
}

export type SuggestUniversityResponse = SuggestCatalogEntryResponse;
export type SuggestMajorResponse = SuggestCatalogEntryResponse;

export interface AdminEducationCatalogEntryDto {
  id: string;
  name: string;
  /** Mã trường theo Bộ GD&ĐT — chỉ University seed sẵn mới có; Major luôn null. */
  code: string | null;
  status: CatalogEntryStatus;
  createdByEmail: string | null;
  /** Mục gần nhất hệ thống tìm được — gợi ý sẵn cho Admin khi gộp. */
  pendingMatch: { id: string; name: string } | null;
  /** Số dòng học vấn đang gắn mục này (mất liên kết nếu từ chối). */
  usageCount: number;
  createdAt: string;
}

export type AdminUniversityDto = AdminEducationCatalogEntryDto;
export type AdminMajorDto = AdminEducationCatalogEntryDto;

export interface MergeCatalogEntryRequest {
  targetId: string;
}

export interface RenameApproveCatalogRequest {
  correctedName: string;
}

// ─── Companies & Employers (Phase 4) ─────────────────────────────────────

export type CompanyVerificationStatus = "PENDING" | "VERIFIED" | "REJECTED";

export type CompanyVerificationMethod = "AUTO_TAX_MATCH" | "MANUAL_REVIEW";

// Trạng thái onboarding của một tài khoản Employer, dùng để điều hướng
// /employer/hoan-tat-thu-tuc vs /employer/profile vs /employer (xem
// GET /employers/me và apps/web/src/proxy.ts).
export type EmployerStage = "ONBOARDING" | "PENDING_VERIFICATION" | "ACTIVE";

export interface Company {
  id: string;
  name: string;
  description: string | null;
  logoUrl: string | null;
  bannerUrl: string | null;
  website: string | null;
  industryId: string | null;
  companyTypeId: string | null;
  cityId: string | null;
  address: string | null;
  taxCode: string | null;
  foundedYear: number | null;
  isVerified: boolean;
  requiresApproval: boolean;
  verifiedAt: string | null;
  verificationStatus: CompanyVerificationStatus;
  verificationMethod: CompanyVerificationMethod | null;
  businessLicenseUrl: string | null;
  verificationNote: string | null;
  rejectedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CompanyDetail extends Company {
  /** Đếm JobPostModerationAction action=RETRACTED — derived, xem DATABASE_DESIGN.md. */
  retractionCount: number;
}

export interface EmployerProfile {
  id: string;
  userId: string;
  companyId: string;
  isCompanyAdmin: boolean;
  title: string | null;
  phone: string | null;
}

export interface EmployerMeResponse {
  hasEmployerProfile: boolean;
  stage: EmployerStage;
  employer?: EmployerProfile;
  company?: Company;
}

export interface UpdateEmployerProfileRequest {
  title?: string;
  phone?: string;
}

export interface VerificationCheckRequest {
  taxCode: string;
}

export type VerificationOutcomeReason =
  | "COMMON_EMAIL_DOMAIN"
  | "DOMAIN_MISMATCH"
  | "NO_MAIL_SERVER"
  | "TAX_CODE_INVALID"
  | "TAX_CODE_NOT_FOUND"
  | "TAX_LOOKUP_FAILED";

export type VerificationCheckResponse =
  | { outcome: "AUTO_VERIFIED"; shortName: string }
  | { outcome: "NEEDS_MANUAL_REVIEW"; reason: "COMMON_EMAIL_DOMAIN" | "DOMAIN_MISMATCH"; shortName?: string }
  | { outcome: "BLOCKED"; reason: "NO_MAIL_SERVER" | "TAX_CODE_INVALID" | "TAX_CODE_NOT_FOUND" | "TAX_LOOKUP_FAILED" };

export interface CreateCompanyRequest {
  name: string;
  taxCode: string;
  industryId?: string;
  companyTypeId?: string;
  cityId?: string;
  address?: string;
  description?: string;
  website?: string;
  foundedYear?: number;
  title?: string;
  phone?: string;
  /** Gửi lại true khi employer chủ động xác nhận nộp thủ công sau outcome BLOCKED. */
  forceManualReview?: boolean;
}

export interface JoinCompanyRequest {
  inviteCode: string;
}

export interface InviteCodeResponse {
  code: string;
  expiresInSeconds: number;
}

export interface RejectCompanyRequest {
  reason: string;
}

export interface SetRequiresApprovalRequest {
  requiresApproval: boolean;
}

// ─── Subscription & Payment (Phase 5) ────────────────────────────────────

export type SubscriptionStatus = "PENDING" | "ACTIVE" | "EXPIRED" | "CANCELLED";

export type PaymentStatus = "PENDING" | "COMPLETED" | "FAILED";

export type TransactionStatus = "INIT" | "SUCCESS" | "FAILED";

export type PaymentProvider = "VNPAY" | "MOMO" | "SEPAY";

export interface SubscriptionPlan {
  id: string;
  name: string;
  description: string | null;
  jobPostQuota: number;
  durationDays: number;
  price: number;
  isActive: boolean;
  /** AD-30 — lượt tăng hiển thị mỗi kỳ gói và số ngày mỗi lượt (làm mới không có số ngày). */
  featuredQuota: number;
  featuredDays: number;
  urgentQuota: number;
  urgentDays: number;
  refreshQuota: number;
  createdAt: string;
  updatedAt: string;
}

export interface CompanySubscriptionSummary {
  id: string;
  planId: string;
  plan: SubscriptionPlan;
  startDate: string;
  endDate: string;
  status: SubscriptionStatus;
  createdAt: string;
}

export type SubscriptionAccessMode = "TRIAL" | "SUBSCRIBED" | "BLOCKED";

/**
 * Trạng thái quyền đăng tin của 1 company, trả bởi
 * GET /employers/company/subscription (xem SUBSCRIPTION_BILLING_DESIGN.md §5).
 * - TRIAL: publishRemaining/draftRemaining là 2 hạn mức MIỄN PHÍ tách biệt.
 * - SUBSCRIBED: publishRemaining là tổng quota JobPost còn lại của gói hiện
 *   tại trong kỳ (1 con số duy nhất, không tách publish/draft) — draftRemaining
 *   không có ý nghĩa ở mode này.
 * - BLOCKED: hết trial (hết hạn/chạm hạn mức) và chưa có gói ACTIVE.
 */
export interface SubscriptionAccessStatus {
  mode: SubscriptionAccessMode;
  publishRemaining?: number;
  draftRemaining?: number;
  trialEndsAt?: string;
  subscription?: CompanySubscriptionSummary;
}

export interface CheckoutRequest {
  planId: string;
  provider: PaymentProvider;
}

export interface CheckoutResponse {
  paymentUrl: string;
  orderCode: string;
  /**
   * Chỉ có với cổng checkout bằng form POST (SePay, AD-32): frontend tạo form ẩn
   * `method="POST" action={action}` với các input `fields` rồi submit. Không có
   * thì redirect bằng `paymentUrl` như VNPay/MoMo.
   */
  paymentForm?: { action: string; fields: Record<string, string> };
}

/** Payment trả cho một kỳ gói hay một lần mua lẻ lượt tăng hiển thị (AD-30 đợt 2). */
export type PaymentKind = "SUBSCRIPTION" | "PROMOTION_PURCHASE";

export interface PaymentStatusResponse {
  status: PaymentStatus;
  /** Đợt 2 — thiếu (bản cũ) nghĩa là SUBSCRIPTION. */
  kind?: PaymentKind;
  /** Chỉ khi kind = SUBSCRIPTION. */
  companySubscriptionStatus?: SubscriptionStatus;
  /** Chỉ khi kind = PROMOTION_PURCHASE. */
  promotionPurchaseStatus?: JobPromotionPurchaseStatus;
}

export interface CreateSubscriptionPlanRequest {
  name: string;
  description?: string;
  jobPostQuota: number;
  durationDays: number;
  price: number;
  featuredQuota?: number;
  featuredDays?: number;
  urgentQuota?: number;
  urgentDays?: number;
  refreshQuota?: number;
}

export interface UpdateSubscriptionPlanRequest {
  name?: string;
  description?: string;
  jobPostQuota?: number;
  durationDays?: number;
  price?: number;
  isActive?: boolean;
  featuredQuota?: number;
  featuredDays?: number;
  urgentQuota?: number;
  urgentDays?: number;
  refreshQuota?: number;
}

// ─── Tăng hiển thị tin (AD-30) ──────────────────────────────────────────────
// docs/06-backend/job-promotions/PLAN.md. Đợt 1: lượt chỉ lấy từ gói (PLAN);
// trường mua lẻ có sẵn để đợt 2 không đổi hợp đồng API, đợt 1 luôn bằng 0.

export type JobPromotionType = "FEATURED" | "URGENT" | "REFRESH";
export type JobPromotionSource = "PLAN" | "PURCHASE";

/** Mã lỗi 409 của POST /employer/job-posts/:id/promotions (`error.code`). */
export type JobPromotionErrorCode =
  | "JOB_NOT_PUBLISHED"
  | "PROMOTION_ALREADY_ACTIVE"
  /** Kèm `data.availableAt` (ISO) — lúc làm mới lại được. */
  | "REFRESH_TOO_SOON"
  | "QUALITY_TOO_LOW"
  | "PROMOTION_QUOTA_EXHAUSTED";

export interface JobPromotionBalanceItem {
  type: JobPromotionType;
  planTotal: number;
  planUsed: number;
  /** Đợt 2 — tổng lượt mua lẻ còn hiệu lực; đợt 1 luôn 0. */
  purchased: number;
  purchasedUsed: number;
  remaining: number;
  /** Số ngày hiệu lực của lượt kế tiếp; null với làm mới hoặc khi hết lượt. */
  nextDurationDays: number | null;
}

/** GET /employers/company/promotions/balance. */
export interface JobPromotionBalanceDto {
  /** null = không có gói ACTIVE (dùng thử / hết gói) ⇒ mọi số dư bằng 0. */
  subscriptionId: string | null;
  planName: string | null;
  /** Lượt hết hạn cùng gói. */
  subscriptionEndsAt: string | null;
  /** Luôn đủ 3 loại, thứ tự FEATURED, URGENT, REFRESH. */
  items: JobPromotionBalanceItem[];
}

export interface JobPromotionDto {
  id: string;
  jobPostId: string;
  type: JobPromotionType;
  source: JobPromotionSource;
  startAt: string;
  /** null với làm mới. */
  endAt: string | null;
  /** Email người dùng lượt (Employer không có trường tên riêng). */
  employerEmail: string;
  createdAt: string;
}

export interface ApplyJobPromotionRequest {
  type: JobPromotionType;
}

/** Cột tăng hiển thị của tin sau khi dùng lượt. */
export interface JobPostPromotionState {
  /** Chỉ khác null khi còn hiệu lực. */
  featuredUntil: string | null;
  urgentUntil: string | null;
  listedAt: string | null;
  /** Lần làm mới gần nhất; null = chưa làm mới lần nào. */
  lastRefreshAt: string | null;
  /** Lúc làm mới lại được (lần gần nhất + 24 giờ); null = làm mới được ngay. */
  refreshAvailableAt: string | null;
}

/** 201 của POST /employer/job-posts/:id/promotions. */
export interface ApplyJobPromotionResponse {
  promotion: JobPromotionDto;
  jobPost: JobPostPromotionState & { id: string };
  balance: JobPromotionBalanceDto;
}

/** Trung bình mỗi ngày trong một khoảng (ngày theo giờ Việt Nam). */
export interface JobPromotionPeriodStats {
  days: number;
  viewsPerDay: number;
  applicationsPerDay: number;
}

export interface JobPromotionStatsItem extends JobPromotionDto {
  /** Còn hiệu lực (nổi bật / tuyển gấp); làm mới luôn false. */
  isActive: boolean;
  /** null = tin hiển thị chưa đủ 1 ngày trước lúc dùng ⇒ "chưa đủ dữ liệu để so sánh". */
  before: JobPromotionPeriodStats | null;
  /** Làm mới: 3 ngày kể từ lúc làm mới. */
  during: JobPromotionPeriodStats;
  /** Chỉ nổi bật: tổng lượt xuất hiện / bấm từ khối nổi bật trong khoảng "trong". */
  featuredImpressions: number | null;
  featuredClicks: number | null;
  /** clicks / impressions (0–1); null khi chưa có lượt xuất hiện hoặc không phải nổi bật. */
  featuredClickRate: number | null;
}

/** GET /employer/job-posts/:id/promotions — mới nhất trước. */
export interface JobPostPromotionsDto extends JobPostPromotionState {
  jobPostId: string;
  items: JobPromotionStatsItem[];
}

// ─── Tăng hiển thị — đợt 2: mua lẻ + Admin (AD-30) ──────────────────────────

export type JobPromotionPurchaseStatus = "PENDING" | "ACTIVE" | "FAILED" | "CANCELLED";

/** Mã lỗi 409 riêng của mua lẻ (`error.code`). */
export type JobPromotionPurchaseErrorCode = "NO_ACTIVE_SUBSCRIPTION" | "PRODUCT_NOT_AVAILABLE";

/** GET /job-promotion-products — giá lẻ một lượt; luôn đủ 3 loại, thứ tự FEATURED, URGENT, REFRESH. */
export interface JobPromotionProductDto {
  type: JobPromotionType;
  /** VND một lượt. */
  unitPrice: number;
  /** Số ngày hiệu lực mỗi lượt; null với làm mới. */
  durationDays: number | null;
  isActive: boolean;
  updatedAt: string;
}

/** PATCH /admin/job-promotion-products/:type. `durationDays` không áp cho REFRESH. */
export interface UpdateJobPromotionProductRequest {
  unitPrice?: number;
  durationDays?: number;
  isActive?: boolean;
}

/** POST /employer/promotion-purchases — trả `CheckoutResponse` như checkout gói. */
export interface PromotionCheckoutRequest {
  type: JobPromotionType;
  /** 1–20. */
  quantity: number;
  provider: PaymentProvider;
}

/** Một lần mua lẻ (GET /employer/promotion-purchases). */
export interface JobPromotionPurchaseDto {
  id: string;
  type: JobPromotionType;
  quantity: number;
  /** Số lượt đã dùng (đếm job_promotions theo lần mua). */
  used: number;
  /** Đơn giá và số ngày chụp lúc mua. */
  unitPrice: number;
  durationDays: number | null;
  amount: number;
  status: JobPromotionPurchaseStatus;
  /** Lượt hết hạn cùng gói của lần mua. */
  subscriptionEndsAt: string;
  /**
   * Gói của lần mua: ACTIVE = còn dùng; EXPIRED = hết hạn; REPLACED = bị huỷ khi mua gói
   * mới (Q4, endDate giữ nguyên). Khác ACTIVE ⇒ lượt chưa dùng của lần mua đã mất.
   */
  subscriptionState: "ACTIVE" | "EXPIRED" | "REPLACED";
  employerEmail: string;
  activatedAt: string | null;
  createdAt: string;
}

/** Số liệu một loại trong khoảng chọn. */
export interface AdminJobPromotionTypeStats {
  type: JobPromotionType;
  /** Số lượt đã dùng theo nguồn. */
  usedFromPlan: number;
  usedFromPurchase: number;
  /** Số lần mua lẻ đã thanh toán và số lượt trong các lần đó. */
  purchaseCount: number;
  purchasedQuantity: number;
  /** Doanh thu lẻ (VND) — payments COMPLETED có promotionPurchaseId. */
  revenue: number;
}

/** GET /admin/job-promotions/stats?range=7|30|90 (PLAN Phần 5, phần Admin). */
export interface AdminJobPromotionStatsDto {
  range: DashboardRange;
  from: string;
  to: string;
  /** Đủ 3 loại, thứ tự FEATURED, URGENT, REFRESH. */
  byType: AdminJobPromotionTypeStats[];
  totalRevenue: number;
  /** Khối "Việc làm nổi bật" trong khoảng chọn. */
  featuredImpressions: number;
  featuredClicks: number;
  /** clicks / impressions (0–1); null khi chưa có lượt xuất hiện. */
  featuredClickRate: number | null;
  /**
   * Lượt xem trung bình mỗi ngày của tin trong lúc nổi bật so với trước đó, gộp mọi lần
   * nổi bật bắt đầu trong khoảng chọn. null = chưa có lần nào đủ dữ liệu "trước".
   */
  featuredViewsPerDayBefore: number | null;
  featuredViewsPerDayDuring: number | null;
  /** Số tin đang nổi bật / tuyển gấp lúc này (không phụ thuộc khoảng chọn). */
  activeFeaturedNow: number;
  activeUrgentNow: number;
}

/** GET /job-posts/featured. */
export interface FeaturedJobPostsQuery {
  cityId?: string;
  industryId?: string;
  /** Mặc định 6, tối đa 12. */
  limit?: number;
}

// ─── Job Posts (Phase 6) ─────────────────────────────────────────────────
// Vòng đời: DRAFT → PENDING → PUBLISHED → EXPIRED/CLOSED/TAKEN_DOWN
// (xem INITIAL_ARCHITECTURE_PLAN.md §12 và
// docs/06-backend/phase-06-job-recruitment/PLAN.md).

// Hạn tối đa của JobPost.expiresAt là 90 ngày kể từ lúc đặt — hằng số đặt
// riêng ở mỗi app (package này chỉ chứa type, không export giá trị runtime):
// MAX_EXPIRY_DAYS ở apps/server/src/modules/job-posts/job-posts.service.ts và
// apps/web/src/lib/job-post-display.ts.

export interface JobPostModerationActionDto {
  id: string;
  action: ModerationActionType;
  /** null khi hệ thống tự hành động (company.requiresApproval=false, cron hết hạn). */
  actorName: string | null;
  reason: string | null;
  createdAt: string;
}

/** Thông tin công ty kèm theo tin — đủ để render card "Thông tin công ty". */
export interface JobPostCompanySummary {
  id: string;
  name: string;
  logoUrl: string | null;
  website: string | null;
  isVerified: boolean;
  industryId: string | null;
  cityId: string | null;
  address: string | null;
  taxCode: string | null;
  description: string | null;
}

export interface JobPost {
  id: string;
  companyId: string;
  company: JobPostCompanySummary;
  title: string;
  description: string;
  jobType: JobPostType;
  status: JobPostStatus;
  salaryMin: number | null;
  salaryMax: number | null;
  isNegotiable: boolean;
  requirements: string | null;
  benefits: string | null;
  cityId: string | null;
  cityName: string | null;
  address: string | null;
  industryId: string | null;
  industryName: string | null;
  publishedAt: string | null;
  /** AD-30 — thứ tự /jobs: = publishedAt lúc đăng, = lúc làm mới khi dùng lượt làm mới. */
  listedAt: string | null;
  /** AD-30 — chỉ khác null khi còn hiệu lực. */
  featuredUntil: string | null;
  urgentUntil: string | null;
  expiresAt: string | null;
  closedAt: string | null;
  viewCount: number;
  /** Số năm kinh nghiệm tối thiểu; null = không yêu cầu. */
  minExperienceYears: number | null;
  /** Kỹ năng yêu cầu — chỉ skill đã duyệt mới lộ ra API công khai. */
  skills: JobPostSkillDto[];
  /** Ngành học phù hợp (Job Matcher GĐ3). */
  majors: JobPostMajorDto[];
  /** { languages: [...], other: string[] } trích từ AI — chỉ hiển thị, không chấm điểm (Job Matcher GĐ3). */
  requirementsExtra: { languages: Array<{ language: string; level: string | null; importance: SkillImportance }>; other: string[] } | null;
  /** null = Employer chưa dùng tính năng AI xác nhận yêu cầu (Job Matcher GĐ3). */
  requirementsConfirmedAt: string | null;
  /** Số hồ sơ ứng tuyển — luôn 0 cho tới Phase 8 (module applications). */
  applicationCount: number;
  /** Hành động kiểm duyệt mới nhất — nguồn dữ liệu banner từ chối/thu hồi. */
  latestModerationAction: JobPostModerationActionDto | null;
  /** AD-29 — lần gửi duyệt gần nhất. null = chưa gửi duyệt lần nào, hoặc API công khai. */
  submittedAt: string | null;
  /** AD-29 — điểm chất lượng tin. Chỉ API của Admin điền; API công khai và của employer luôn null (Q1). */
  quality: JobQualityDto | null;
  createdAt: string;
  updatedAt: string;
  /**
   * Số ứng viên phù hợp (0.3), cùng định nghĩa với `HiringProgressItem.matched`. Chỉ có ở
   * GET /employer/job-posts và chỉ với tin đang hiển thị (PUBLISHED, chưa quá hạn); tin
   * khác trạng thái thì không có trường này.
   */
  matchedCount?: number;
  /**
   * Người xem là người đăng tin ⇒ được tìm và mời ứng viên cho tin (B3: API tìm / mời trả 404
   * cho người khác cùng công ty). Chỉ có ở GET /employer/job-posts và GET /employer/job-posts/:id.
   */
  isOwner?: boolean;
  /**
   * AD-26 (D5) — chỉ có ở GET /job-posts khi người xem đăng nhập vai trò ứng viên.
   * Khách và vai trò khác không có trường này.
   */
  viewer?: JobPostViewerInfo;
}

// ─── AD-29 — điểm chất lượng tin (chỉ Admin thấy) ───────────────────────────
// docs/06-backend/job-quality-moderation/PLAN.md. Bước 4 dùng cho POST
// /admin/job-posts/:id/quality/rescore; bước 9 gắn vào `JobPost.quality` (mapper Admin).

export type JobQualityBand = "SUGGEST_APPROVE" | "NEEDS_REVIEW" | "SUGGEST_REJECT";

/** Vì sao tin được chấm lần gần nhất. */
/** `PROMOTION` (AD-30) — tin chưa có điểm, được chấm khi nhà tuyển dụng đặt nổi bật. */
export type JobQualityScoredReason = "SUBMITTED" | "COMPANY_EVENT" | "PUBLISHED_EDIT" | "MANUAL" | "SCRIPT" | "PROMOTION";

export type JobQualityCriterionKey = "COMPLETENESS" | "CONTENT" | "TRANSPARENCY" | "INTERNSHIP_FIT" | "RISK" | "COMPANY";

export interface JobQualityIssueDto {
  /** Mã lỗi trong `job-quality.config.ts` (ví dụ `ASKS_FOR_MONEY`). */
  code: string;
  message: string;
  penalty: number;
}

export interface JobQualityCriterionDto {
  key: JobQualityCriterionKey;
  label: string;
  /** Điểm của tiêu chí, thang 100. */
  score: number;
  /** Trọng số (tổng 100). */
  weight: number;
  issues: JobQualityIssueDto[];
}

export interface JobQualityBandRuleDto {
  /** Vùng tối đa luật cho phép. */
  band: Exclude<JobQualityBand, "SUGGEST_APPROVE">;
  /** Mã tổ hợp (ví dụ `THIN_CONTENT`) hoặc mã lỗi cần người xem (ví dụ `TITLE_SHOUTING`). */
  code: string;
  message: string;
}

export interface JobQualityDto {
  score: number;
  band: JobQualityBand;
  version: number;
  scoredAt: string;
  /** null khi dữ liệu đã lưu không ghi lý do (không xảy ra với điểm do bước 4 trở đi ghi). */
  scoredReason: JobQualityScoredReason | null;
  criteria: JobQualityCriterionDto[];
  /** Mã lỗi chặn (ví dụ đòi nộp tiền): có cờ thì luôn ở vùng đề xuất từ chối. */
  flags: string[];
  /**
   * Bộ chấm v2 — luật vùng theo mã lỗi đã khớp, mỗi luật kèm câu giải thích: `SUGGEST_REJECT` là
   * tổ hợp lỗi đẩy tin vào vùng đề xuất từ chối, `NEEDS_REVIEW` là mã lỗi cần người xem (tin không
   * vào vùng đề xuất duyệt). Điểm v1 đã lưu ⇒ mảng rỗng.
   */
  bandRules: JobQualityBandRuleDto[];
  /** Lý do từ chối tự sinh; null = không có lỗi nào được đưa vào lý do. */
  suggestedRejectReason: string | null;
  /** `version` khác phiên bản bộ chấm hiện tại. */
  outdated: boolean;
}

export interface JobPostViewerInfo {
  /**
   * Điểm phù hợp lưu trong bảng điểm (AD-24: chấm khi tin được đăng và mỗi đêm), không
   * chấm lại theo hồ sơ vừa sửa. null = chưa có điểm (không chung kỹ năng nào với tin).
   */
  matchScore: number | null;
  saved: boolean;
  /** Có đơn vào tin ở mọi trạng thái trừ CANCELLED (Q1, cùng quy tắc D3). */
  applied: boolean;
}

export interface CreateJobPostRequest {
  title: string;
  description: string;
  jobType: JobPostType;
  industryId?: string;
  cityId?: string;
  address?: string;
  salaryMin?: number;
  salaryMax?: number;
  isNegotiable?: boolean;
  requirements?: string;
  benefits?: string;
  /** ISO date — bắt buộc trước khi gửi duyệt, tối đa 90 ngày kể từ lúc đặt. */
  expiresAt?: string;
  /**
   * Danh sách kỹ năng yêu cầu — ghi đè toàn bộ (diff-write) khi có mặt, bỏ qua
   * khi undefined. Chấp nhận cả skill PENDING mà chính employer vừa đề xuất.
   * Các skill này có importance REQUIRED.
   */
  skillIds?: string[];
  /**
   * Kỹ năng ưu tiên (PREFERRED). Chỉ có tác dụng khi gửi kèm `skillIds` — cả hai
   * được ghi thành một khối; skill có ở cả hai danh sách được tính là REQUIRED.
   */
  preferredSkillIds?: string[];
  /** Số năm kinh nghiệm tối thiểu (0–20); null/0 = không yêu cầu. */
  minExperienceYears?: number | null;
  /**
   * Số năm tối thiểu cho từng kỹ năng (Job Matcher GĐ3), khoá = skillId. Chỉ có
   * tác dụng khi gửi kèm `skillIds`; kỹ năng không có trong map giữ nguyên giá
   * trị đang lưu, `null`/0 = xoá yêu cầu.
   */
  skillMinYears?: Record<string, number | null>;
  /** Ngành học phù hợp — ghi đè toàn bộ khi có mặt, bỏ qua khi undefined (Job Matcher GĐ3). */
  majors?: Array<{ majorId: string; relevance: MajorRelevance }>;
}

export type UpdateJobPostRequest = Partial<CreateJobPostRequest>;

// ─── Job Matcher GĐ3: AI phân tích yêu cầu của tin ──────────────────────
// docs/06-backend/job-matcher-phase3/PLAN.md. Bản nháp AI trả về, KHÔNG lưu DB
// tới khi Employer bấm "Áp dụng".

export type ExtractionConfidence = "LOW" | "MEDIUM" | "HIGH";

/** Cách một tên do AI đọc ra được khớp vào catalog APPROVED (chỉ tra cứu, không tạo mới). */
export type CatalogResolveMatchType = "ALIAS" | "EXACT" | "TOKEN";

export interface ExtractedJobRequirements {
  skills: Array<{
    rawName: string;
    importance: SkillImportance;
    /** "6 tháng" → 0.5; tin không nêu số → null (không bịa). */
    minYears: number | null;
    /** Câu trích trong tin, để Employer đối chiếu. */
    evidence: string;
    resolved: { skillId: string; name: string; matchType: CatalogResolveMatchType } | null;
    /** Chỉ để tô màu bảng xem trước, không vào công thức chấm điểm. */
    confidence: ExtractionConfidence;
  }>;
  overallMinExperienceYears: number | null;
  majors: Array<{
    rawName: string;
    resolved: { majorId: string; name: string; matchType: CatalogResolveMatchType } | null;
    relevance: MajorRelevance;
    evidence: string;
    confidence: ExtractionConfidence;
  }>;
  languages: Array<{ language: string; level: string | null; importance: SkillImportance; evidence: string }>;
  /** Yêu cầu khác — chỉ hiển thị. */
  other: string[];
  confidence: ExtractionConfidence;
}

/** Body của PUT /employer/job-posts/:id/requirements — Employer xác nhận bản đã sửa. */
export interface ConfirmRequirementsRequest {
  /** Đồng bộ toàn bộ tập kỹ năng của tin (importance + minYears). */
  skills: Array<{ skillId: string; importance: SkillImportance; minYears: number | null }>;
  minExperienceYears: number | null;
  /** Đồng bộ toàn bộ tập ngành của tin. */
  majors: Array<{ majorId: string; relevance: MajorRelevance }>;
  languages: Array<{ language: string; level: string | null; importance: SkillImportance }>;
  other: string[];
}

// ─── Job Matcher (A2) ────────────────────────────────────────────────────
// docs/06-backend/job-matcher-phase1/PLAN.md. Điểm chỉ mang tính tham khảo —
// không dùng để lọc/ẩn đơn ứng tuyển.

export type MatchStatus = "SCORED" | "INSUFFICIENT_PROFILE" | "INSUFFICIENT_JOB_DATA";

export type MatchConfidence = "LOW" | "MEDIUM" | "HIGH";

export type MatchComponentKey = "requiredSkills" | "preferredSkills" | "experience" | "education" | "semantic";

export interface MatchComponentResult {
  key: MatchComponentKey;
  applicable: boolean;
  /** 0..1; null khi không áp dụng. */
  score: number | null;
  weight: number;
  /** Trọng số sau khi chia lại trên các thành phần áp dụng được. */
  effectiveWeight: number;
}

export interface MatchSkillEvidence {
  skillId: string;
  name: string;
  importance: SkillImportance;
  status: "MATCHED" | "MISSING";
  /** Số năm ứng viên khai cho kỹ năng này; null = chưa khai (hoặc không có). */
  candidateYears: number | null;
  /** Số năm tin yêu cầu riêng cho kỹ năng này; null = không yêu cầu (GĐ3). */
  requiredYears: number | null;
}

/**
 * PRIMARY/RELATED = có ngành khớp; NONE = có học vấn nhưng không khớp ngành nào;
 * UNKNOWN = chưa có học vấn đối chiếu được; NOT_REQUIRED = tin không nêu ngành (GĐ3).
 */
export type MatchEducationStatus = "PRIMARY" | "RELATED" | "NONE" | "UNKNOWN" | "NOT_REQUIRED";

export interface MatchEducationEvidence {
  status: MatchEducationStatus;
  /** Ngành của ứng viên đã khớp (PRIMARY/RELATED); null ở các trạng thái khác. */
  matchedMajorName: string | null;
  /** Tên ngành tin yêu cầu, PRIMARY trước. */
  requiredMajors: string[];
}

export type MatchExperienceStatus = "MATCH" | "PARTIAL" | "BELOW" | "UNKNOWN" | "NOT_REQUIRED";

export interface MatchExperienceEvidence {
  status: MatchExperienceStatus;
  requiredYears: number | null;
  /** Tổng thời gian làm việc (chưa xét mức liên quan); null = không xác định. */
  candidateYears: number | null;
}

export interface MatchSemanticInfo {
  /** Cấu hình đang bật thành phần semantic (GĐ2). GĐ1 luôn false. */
  enabled: boolean;
  /** Đã có độ tương đồng cho cặp này. */
  available: boolean;
  similarity: number | null;
  normalized: number | null;
}

export interface MatchResult {
  status: MatchStatus;
  /** 0..100 nguyên; null khi status khác SCORED. */
  score: number | null;
  confidence: MatchConfidence;
  weightsVersion: string;
  components: MatchComponentResult[];
  skills: MatchSkillEvidence[];
  experience: MatchExperienceEvidence;
  education: MatchEducationEvidence;
  semantic: MatchSemanticInfo;
  /** Câu giải thích tiếng Việt do server sinh. */
  notes: string[];
}

export type MatchSemanticStatus = "OFF" | "AVAILABLE" | "PENDING";

export interface ApplicationMatchSummary {
  applicationId: string;
  candidateId: string;
  score: number | null;
  confidence: MatchConfidence;
  status: MatchStatus;
  semanticStatus: MatchSemanticStatus;
}

// ─── Việc làm phù hợp (B2, AD-14) ────────────────────────────────────────
// docs/06-backend/candidate-insights/PLAN.md. Không LLM, không lưu — tính lại
// mỗi lần gọi.

export interface JobRecommendation {
  jobPost: JobPost;
  match: MatchResult;
}

/**
 * INSUFFICIENT_PROFILE = hồ sơ chưa có kỹ năng nào (items luôn rỗng); OK với
 * items rỗng = có hồ sơ nhưng không tin nào đạt ngưỡng tối thiểu.
 */
export type JobRecommendationStatus = "OK" | "INSUFFICIENT_PROFILE";

/**
 * AD-26 — TABLE: đọc bảng điểm lưu sẵn, có "Xem thêm". LIVE: ứng viên chưa có dòng
 * nào trong bảng điểm (vd. vừa tạo hồ sơ), chấm trực tiếp, chỉ một trang.
 */
export type JobRecommendationSource = "TABLE" | "LIVE";

export interface JobRecommendationList {
  status: JobRecommendationStatus;
  source: JobRecommendationSource;
  /** Một trang (tối đa 10), giảm dần theo điểm vừa chấm; có thể ít hơn — không phải lỗi. */
  items: JobRecommendation[];
  /** Tổng số tin phù hợp (mọi trang). LIVE: bằng số tin của trang. */
  total: number;
  /** Gửi lại qua `?cursor=` để lấy trang sau; null = hết. */
  nextCursor: string | null;
  /** SKILL_GAP / INDUSTRY_MISMATCH tính bằng code từ trang đầu; trang sau luôn rỗng. */
  suggestions: ProfileInsightSuggestion[];
}

// ─── Việc làm tương tự (trang chi tiết tin) ──────────────────────────────
// docs/06-backend/similar-jobs/PLAN.md. Công khai, tối đa 4 tin; rỗng ⇒ ẩn khối.

export interface SimilarJobItem {
  jobPost: JobPost;
  /** Cosine giữa vector hai tin; null khi xếp theo kỹ năng trùng (nhánh dự phòng S6). */
  similarity: number | null;
  /** Tên kỹ năng (đã duyệt) trùng với tin đang xem, tối đa 3; có thể rỗng ở nhánh vector. */
  sharedSkills: string[];
}

// ─── Tìm & mời ứng viên (B3, AD-15) ──────────────────────────────────────
// docs/06-backend/candidate-outreach/PLAN.md. Không bao giờ có phone/email/
// dateOfBirth — NTD liên hệ qua lời mời/hội thoại.

/** Phần thẻ dùng chung cho "Gợi ý" và "Đã mời". */
export interface OutreachCandidateCardDto {
  candidateId: string;
  fullName: string | null;
  avatarUrl: string | null;
  headline: string | null;
  cityName: string | null;
  /** 1 dòng học vấn đại diện: đang học trước, rồi năm kết thúc mới nhất. */
  education: {
    universityName: string | null;
    majorName: string | null;
    degree: string | null;
  } | null;
}

/** Danh sách "Gợi ý" (D6) — tối đa 10, giảm dần theo điểm. */
export interface CandidateSearchResultDto extends OutreachCandidateCardDto {
  match: MatchResult;
  /** Từng có lời mời cho tin này nhưng đã hết hạn — được mời lại. */
  previouslyInvitedExpired: boolean;
  /**
   * AD-23 — ứng viên đã nhận đủ lời mời trong hôm nay (mọi công ty). Vẫn hiện trong
   * danh sách nhưng mời sẽ bị 409; mời lại được từ 0h UTC (7h sáng giờ Việt Nam).
   */
  cappedToday: boolean;
}

/** Danh sách "Đã mời" (D6) — không chấm lại điểm. */
export interface SentOutreachInvitationDto extends OutreachCandidateCardDto {
  invitationId: string;
  status: OutreachInvitationStatus;
  createdAt: string;
  expiresAt: string;
  respondedAt: string | null;
  /** D7 — điểm LÚC GỬI lời mời (không phải điểm hiện tại); null nếu lúc đó không chấm được. */
  matchScore: number | null;
  matchWeightsVersion: string | null;
  canViewProfile: boolean;
  /** AD-23 mục 9 — MANUAL: mời tay hoặc "Mời tất cả gợi ý"; AUTO: hệ thống tự mời. */
  source: OutreachInvitationSource;
}

export type OutreachInvitationSource = "MANUAL" | "AUTO";

/**
 * AD-23 — lý do một ứng viên không được mời: không còn hồ sơ, tắt cho phép mời, đã ứng
 * tuyển, đã có lời mời cho tin (Q4), đã nhận đủ lời mời hôm nay, công ty hết hạn mức.
 */
export type OutreachInviteSkipReason = "NOT_FOUND" | "NOT_OPEN" | "APPLIED" | "BLOCKED" | "CANDIDATE_CAP" | "QUOTA";

/** POST /employer/job-posts/:jobId/invitations/bulk — "Mời tất cả gợi ý" (AD-23 mục 1a). */
export interface BulkInviteRequest {
  /** Danh sách đang hiện ở tab "Gợi ý", tối đa 10 id, thứ tự = thứ tự mời. */
  candidateIds: string[];
}

export interface BulkInviteResponse {
  /** Lời mời đã tạo, theo thứ tự gửi lên. */
  invited: SentOutreachInvitationDto[];
  /** Người không được mời. Hết hạn mức giữa chừng thì người đó và mọi người sau đều là QUOTA. */
  skipped: { candidateId: string; reason: OutreachInviteSkipReason }[];
  /** Hạn mức sau khi mời. */
  quota: OutreachDailyQuotaStatus;
}

// ─── Tự động mời theo tin (AD-23) — docs/06-backend/auto-outreach/PLAN.md ──

/** Cài đặt tự động mời của một tin, lưu trên JobPost. */
export interface AutoOutreachSettings {
  enabled: boolean;
  /** Ngưỡng điểm phù hợp 0–100, mặc định 80. */
  minScore: number;
  /** Số người cần tuyển 1–100, mặc định 1. Ngừng tự mời khi số đơn ACCEPTED ≥ số này. */
  hiringTarget: number;
}

/** PATCH /employer/job-posts/:jobId/auto-outreach — gửi ít nhất một trường. */
export type UpdateAutoOutreachSettingsRequest = Partial<AutoOutreachSettings>;

/**
 * Trạng thái hiển thị của thẻ "Tự động mời ứng viên", xét theo thứ tự:
 * - `PLAN_NOT_ALLOWED`: công ty dùng thử hoặc không có gói còn hiệu lực;
 * - `OFF`: chưa bật;
 * - `TARGET_MET`: số đơn ACCEPTED ≥ hiringTarget, hệ thống ngừng mời;
 * - `NOT_PUBLISHED`: tin không ở trạng thái PUBLISHED;
 * - `PAUSED_BY_COMPANY_SHARE`: tỉ lệ tự động của công ty cho phần tự động 0 lời mời/ngày
 *   (tỉ lệ 0%, hoặc quá nhỏ so với hạn mức nên làm tròn xuống 0), hệ thống không tự mời (0.6 bước 8);
 * - `NO_MATCH` / `CANDIDATES_CAPPED`: tạm dừng vì hết ứng viên, tới `nextCheckAt` thì kiểm lại;
 * - `RUNNING`: đang giữ đủ lời mời và tự mời bù.
 */
export type AutoOutreachState =
  | "OFF"
  | "RUNNING"
  | "TARGET_MET"
  | "NO_MATCH"
  | "CANDIDATES_CAPPED"
  | "NOT_PUBLISHED"
  | "PAUSED_BY_COMPANY_SHARE"
  | "PLAN_NOT_ALLOWED";

/** Số liệu của tin. Lời mời tay và tự động đều được tính. */
export interface AutoOutreachStatus {
  /** Số lời mời đang hoạt động cần giữ = hiringTarget × hệ số mời của gói; null khi gói không có tự động mời. */
  target: number | null;
  /** Lời mời đang hoạt động = pending + acceptedInvitations. */
  active: number;
  /** Lời mời PENDING chưa quá hạn. */
  pending: number;
  /** Lời mời ứng viên đã nhận lời. */
  acceptedInvitations: number;
  /** Số đơn ứng tuyển của tin ở trạng thái ACCEPTED. */
  hiredCount: number;
  /** Lời mời tự động của tin gửi từ 0h UTC (7h sáng giờ Việt Nam) hôm nay. */
  autoSentToday: number;
  /** Chỉ có khi state là NO_MATCH hoặc CANDIDATES_CAPPED (ISO). */
  nextCheckAt: string | null;
  /**
   * Số ứng viên phù hợp, đọc từ bảng điểm lưu sẵn (0.3), cùng định nghĩa với
   * `HiringProgressItem.matched`. Tin không hiển thị thì không có điểm, nên là 0.
   */
  matched: number;
  /** Phần của `matched` đã có đơn đang xét hoặc đã tuyển. */
  matchedApplied: number;
  /** Số đơn của tin ở trạng thái INTERVIEWING. */
  interviewing: number;
  /** Lần chấm gần nhất của tin (ISO); null ⇒ chưa chấm hoặc tin không hiển thị. */
  matchScoresAt: string | null;
}

/** GET/PATCH /employer/job-posts/:jobId/auto-outreach — chỉ người đăng tin. */
export interface JobAutoOutreachDto extends AutoOutreachSettings {
  state: AutoOutreachState;
  status: AutoOutreachStatus;
}

/** GET/PATCH /employer/outreach/settings — chỉ quản trị viên công ty được sửa. */
export interface CompanyOutreachSettings {
  /** Phần trăm hạn mức/ngày tự động mời được dùng, 0–100, mặc định 80. */
  autoSharePercent: number;
}

/** Hộp lời mời của Candidate. */
export interface CandidateOutreachInvitationDto {
  invitationId: string;
  status: OutreachInvitationStatus;
  createdAt: string;
  expiresAt: string;
  respondedAt: string | null;
  jobPost: { id: string; title: string; status: JobPostStatus };
  company: { id: string; name: string; logoUrl: string | null };
  /** Chỉ có khi ACCEPTED và hội thoại đã được tạo. */
  conversationId: string | null;
  /**
   * AD-28 — đơn (khác CANCELLED) của ứng viên vào tin này, nếu có. Lời mời ACCEPTED mà
   * null ⇒ nhận lời theo kiểu cũ, chưa có đơn: frontend hiện "Ứng tuyển ngay".
   */
  applicationId: string | null;
}

export type OutreachInvitationAction = "ACCEPT" | "DECLINE";

/** AD-28 — nhận lời = ứng tuyển, nên ACCEPT phải kèm CV. */
export type RespondOutreachInvitationRequest =
  | { action: "DECLINE" }
  | { action: "ACCEPT"; cvId: string; coverLetter?: string };

export interface RespondOutreachInvitationResponse {
  status: OutreachInvitationStatus;
  conversationId: string | null;
  /** AD-28 — đơn vừa tạo, hoặc đơn có sẵn được gắn lời mời; null khi DECLINE. */
  applicationId: string | null;
  /** true ⇒ ứng viên đã có đơn từ trước: chỉ gắn lời mời, trạng thái đơn không đổi. */
  linkedExisting: boolean;
}

/** AD-28 — POST /candidate/outreach-invitations/:id/apply (lời mời ACCEPTED chưa có đơn). */
export interface ApplyFromInvitationRequest {
  cvId: string;
  coverLetter?: string;
}

export interface ApplyFromInvitationResponse {
  applicationId: string;
}

export interface OutreachSettings {
  isOpenToOutreach: boolean;
}

// ─── Job alert (AD-26 D7–D9, docs/06-backend/job-discovery/PLAN.md bước 5) ──
/** GET/PATCH /candidate/job-alert-settings. Bật sẵn `enabled`, `emailEnabled`. */
export interface JobAlertSettings {
  /** Báo khi có tin mới phù hợp (điểm ≥ max(ngưỡng tự mời của tin, 70)). */
  enabled: boolean;
  /** Email tổng hợp mỗi ngày 8h; chỉ có tác dụng khi `enabled`. */
  emailEnabled: boolean;
  /** Chỉ tin cùng thành phố với hồ sơ. Bật khi hồ sơ chưa có thành phố ⇒ 400 `JOB_ALERT_CITY_REQUIRED`. */
  sameCityOnly: boolean;
  /** Thành phố trên hồ sơ (chỉ đọc); null ⇒ chưa điền, `sameCityOnly` không báo tin nào. */
  cityName: string | null;
}

/** PATCH: gửi ít nhất một công tắc. */
export type UpdateJobAlertSettingsRequest = Partial<Pick<JobAlertSettings, "enabled" | "emailEnabled" | "sameCityOnly">>;

// ─── Trang "Lời mời" của Employer (docs/06-backend/outreach-hub/PLAN.md) ──
// Cấp công ty (Q1). Trạng thái luôn là trạng thái hiển thị (PENDING quá hạn hoặc
// tin không còn PUBLISHED ⇒ EXPIRED), ở cả bộ lọc lẫn số đếm.

export interface OutreachInvitationCounts {
  total: number;
  pending: number;
  accepted: number;
  declined: number;
  expired: number;
}

export interface OutreachJobSummary {
  jobPostId: string;
  title: string;
  status: JobPostStatus;
  expiresAt: string | null;
  /** Người xem là người đăng tin ⇒ được tìm / mời (B3). */
  isOwner: boolean;
  invitations: OutreachInvitationCounts;
}

/** GET /employer/outreach/summary */
export interface EmployerOutreachSummary {
  quota: OutreachDailyQuotaStatus;
  /** Lời mời của công ty gửi trong 30 ngày qua. */
  last30Days: { sent: number; accepted: number; declined: number; pending: number };
  /**
   * Tin PUBLISHED của công ty (Q3) cùng các tin khác đã có lời mời (cho bộ lọc theo
   * tin). PUBLISHED trước: tin của người xem trước, rồi hạn gần nhất.
   */
  jobs: OutreachJobSummary[];
}

/** Một dòng của GET /employer/outreach/invitations. */
export interface CompanyOutreachInvitationDto extends SentOutreachInvitationDto {
  jobPost: { id: string; title: string; status: JobPostStatus };
  /** Người xem là người gửi lời mời. */
  sentByMe: boolean;
}

export interface CompanyOutreachInvitationQuery {
  status?: OutreachInvitationStatus;
  jobPostId?: string;
  /** Chỉ lời mời do người xem gửi. */
  mine?: boolean;
  cursor?: string;
  /** 1–50, mặc định 20. */
  limit?: number;
}

// ─── Độ hoàn thiện hồ sơ (AD-26 mục 8) ──────────────────────────────────
// docs/06-backend/job-discovery/PLAN.md bước 3. Tính bằng code mỗi lần gọi, không LLM,
// chỉ để hiển thị (không ảnh hưởng điểm phù hợp hay độ tin cậy). Nhãn, lợi ích và
// link của từng mục do frontend giữ theo `key`.

export type ProfileCompletenessKey =
  | "skills"
  | "cv"
  | "outreach"
  | "experience"
  | "projects"
  | "headlineOrBio"
  | "educationMajor"
  | "city";

/** GATE = thiếu là mất hẳn một tính năng; MATCH = ảnh hưởng điểm phù hợp; FILTER = chỉ để lọc. */
export type ProfileCompletenessGroup = "GATE" | "MATCH" | "FILTER";

export interface ProfileCompletenessItem {
  key: ProfileCompletenessKey;
  done: boolean;
  weight: number;
  group: ProfileCompletenessGroup;
}

export interface ProfileCompletenessNextStep {
  key: ProfileCompletenessKey;
  /** `jobCount`/`ofJobs` tin hợp nhất cần mục này mà hồ sơ chưa có; null = chọn theo trọng số. */
  evidence: { jobCount: number; ofJobs: number } | null;
}

export interface ProfileCompleteness {
  /** 0..100 — tổng trọng số các mục đã có. */
  score: number;
  /** Đủ tám mục, theo thứ tự cố định (nhóm GATE → MATCH → FILTER). */
  items: ProfileCompletenessItem[];
  /** "Nên làm trước"; null khi đủ cả tám mục. */
  nextStep: ProfileCompletenessNextStep | null;
}

// ─── Phân tích hồ sơ (A1 + A4, AD-14) ───────────────────────────────────
// docs/06-backend/candidate-insights/PLAN.md. Lưu persistent, chỉ tính lại khi
// Candidate bấm "Phân tích hồ sơ".

/**
 * WRITING do LLM viết; SKILL_GAP/INDUSTRY_MISMATCH do code tạo từ kết quả
 * "Việc làm phù hợp" — luôn kèm evidence.
 */
export type ProfileInsightSuggestionKind = "WRITING" | "SKILL_GAP" | "INDUSTRY_MISMATCH";

export interface ProfileInsightSuggestion {
  kind: ProfileInsightSuggestionKind;
  text: string;
  evidence?: string[];
}

export interface ProfileInsight {
  /** 0..100 — cùng công thức `ProfileCompleteness.score` (AD-26 mục 8) lúc phân tích. */
  completenessScore: number;
  strengths: string[];
  suggestions: ProfileInsightSuggestion[];
  /** Số tin phù hợp dùng để tạo SKILL_GAP/INDUSTRY_MISMATCH lúc phân tích. */
  basedOnJobCount: number;
  generatedAt: string;
}

export interface JobPostSearchQuery {
  q?: string;
  companyId?: string;
  cityId?: string;
  industryId?: string;
  jobType?: JobPostType;
  salaryMin?: number;
  /** Lọc theo kỹ năng; cách kết hợp theo `skillMode`. */
  skillIds?: string[];
  /** `any` (mặc định, Q4) = tin có ít nhất một kỹ năng đã chọn; `all` = có đủ tất cả. */
  skillMode?: JobPostSkillMode;
  /** Kinh nghiệm tin yêu cầu (Q3): không yêu cầu / dưới 1 năm / 1–2 năm / trên 2 năm. */
  experience?: JobPostExperienceFilter;
  /** `disclosed` = có ghi mức lương; `negotiable` = thoả thuận. */
  salaryKind?: JobPostSalaryKind;
  /** AD-30 — "Chỉ tin tuyển gấp" (`urgent=1` trên URL); chỉ nhận 1. */
  urgent?: 1;
  /** `match` chỉ có tác dụng khi đăng nhập vai trò ứng viên; khách luôn `newest`. */
  sort?: JobPostSort;
  /** "Chỉ tin phù hợp với tôi" — chỉ nhận 70, chỉ có tác dụng khi đăng nhập vai trò ứng viên. */
  minMatch?: 70;
  /**
   * `sort=newest` (không `minMatch`): id của tin cuối trang trước. `sort=match` hoặc có
   * `minMatch`: offset do trang trước trả về. Đổi cách sắp / bộ lọc thì bỏ cursor.
   */
  cursor?: string;
}

export type JobPostSkillMode = "any" | "all";
export type JobPostExperienceFilter = "none" | "lt1" | "1to2" | "gt2";
export type JobPostSalaryKind = "disclosed" | "negotiable";
export type JobPostSort = "newest" | "match";

export interface EmployerJobPostListQuery {
  status?: JobPostStatus;
  /**
   * "1" = chỉ tin cần chú ý: bị Admin từ chối (DRAFT, thao tác kiểm duyệt gần
   * nhất là REJECTED) hoặc PUBLISHED hết hạn trong 7 ngày tới. Không đi cùng `status`.
   */
  attention?: "1";
  q?: string;
  cursor?: string;
  /**
   * Phân trang bằng số, từ 1 (20 tin/trang). Có `page` thì không gửi `cursor`; response
   * có thêm `total` (tổng số tin cùng bộ lọc) để hiện số trang.
   */
  page?: number;
}

/** Số tin cần chú ý — cùng điều kiện với `EmployerJobPostListQuery.attention`. */
export interface JobPostAttentionSummary {
  /** = rejected + expiringIn7Days (hai tập khác trạng thái nên không trùng). */
  total: number;
  rejected: number;
  expiringIn7Days: number;
}

export interface RejectJobPostRequest {
  reason: string;
}

export interface RetractJobPostRequest {
  reason: string;
}

/** Kết quả gửi duyệt — frontend dùng để chọn bước dừng của stepper. */
export interface SubmitJobPostResponse {
  jobPost: JobPost;
  /** true khi company.requiresApproval=false → publish thẳng, không qua hàng đợi Admin. */
  autoPublished: boolean;
}

/** Thống kê cho dashboard Employer (/employer/jobs) và Admin (/admin/jobs). */
export interface JobPostStats {
  published: number;
  pending: number;
  draft: number;
  closed: number;
  /** AD-29 — số tin PENDING theo vùng chất lượng; chỉ GET /admin/job-posts/stats có. */
  pendingByBand?: Record<JobQualityBandFilter, number>;
}

/** AD-29 — bộ lọc vùng của hàng đợi Admin; `UNSCORED` = tin chưa có điểm. */
export type JobQualityBandFilter = JobQualityBand | "UNSCORED";

/**
 * AD-29 — thứ tự hàng đợi Admin. Mặc định `submitted_asc` khi lọc PENDING (gửi trước
 * xử lý trước), `created_desc` cho trạng thái khác. Tin chưa có giá trị luôn xếp cuối.
 */
export type ModerationQueueSort = "submitted_asc" | "submitted_desc" | "score_desc" | "score_asc" | "created_desc";

/** Query của GET /admin/job-posts (có `cursor`) và GET /admin/job-posts/ids (không có). */
export interface ModerationQueueQuery {
  status?: JobPostStatus;
  band?: JobQualityBandFilter;
  sort?: ModerationQueueSort;
  cursor?: string;
}

/**
 * GET /admin/job-posts/ids — tối đa 50 id (trần một lần thao tác hàng loạt, Q2)
 * khớp bộ lọc, theo đúng sort.
 */
export interface ModerationQueueIdsResponse {
  ids: string[];
  /** Số tin khớp bộ lọc; lớn hơn `ids.length` nghĩa là danh sách đã bị cắt. */
  total: number;
}

/** AD-29 bước 7 — POST /admin/job-posts/bulk-approve (1–50 id, không trùng). */
export interface BulkApproveRequest {
  ids: string[];
}

/**
 * POST /admin/job-posts/bulk-reject. Có `reason` ⇒ dùng cho mọi tin; không có ⇒ mỗi tin
 * dùng lý do tự sinh từ điểm chất lượng của chính nó.
 */
export interface BulkRejectRequest {
  ids: string[];
  reason?: string;
}

/**
 * NOT_FOUND: không có tin. NOT_PENDING: tin không còn chờ duyệt (kể cả Admin khác vừa xử lý).
 * REASON_REQUIRED: từ chối không kèm lý do mà tin không sinh được lý do. FAILED: lỗi bất ngờ.
 */
export type BulkModerationSkipReason = "NOT_FOUND" | "NOT_PENDING" | "REASON_REQUIRED" | "FAILED";

/**
 * Kết quả một lô duyệt / từ chối. `pending` khác rỗng ⇒ lô chưa xong trong thời gian chờ,
 * phần còn lại chạy nền; hỏi lại bằng GET /admin/job-posts/bulk/:batchId.
 */
export interface BulkModerationResult {
  batchId: string;
  action: "APPROVE" | "REJECT";
  succeeded: string[];
  skipped: { id: string; reason: BulkModerationSkipReason }[];
  pending: string[];
}

// ─── CV & Saved Jobs (Phase 7) ───────────────────────────────────────────

export interface CvRecord {
  id: string;
  candidateId: string;
  fileUrl: string;
  fileName: string;
  isDefault: boolean;
  uploadedAt: string;
}

/**
 * CV nhìn từ phía chính chủ (GET/POST /candidates/me/cvs...) — thêm kết quả
 * phân tích AI. Tách khỏi CvRecord vì CvRecord còn đi kèm Application sang
 * phía Employer, không có lý do để lộ dữ liệu trích xuất ra đó.
 */
export interface CandidateCvRecord extends CvRecord {
  extractionStatus: CvExtractionStatus;
  extractedData: CvExtractionResult | null;
  extractedAt: string | null;
  isBuilder?: boolean;
  templateId?: string | null;
  builderData?: any | null;
}

// ─── CV AI Extraction (docs/06-backend/cv-ai-extraction-phase1/PLAN.md) ───

export type CvExtractionStatus = "NOT_STARTED" | "PROCESSING" | "DONE" | "FAILED";

/**
 * Kết quả LLM đọc CV, lưu nguyên vào Cv.extractedData. Ngày tháng giữ dạng
 * chuỗi như model trả về ("YYYY-MM" hoặc "YYYY-MM-DD") — Phase 2 mới chuẩn hoá
 * khi ghi vào hồ sơ.
 */
export interface CvExtractionResult {
  isValidCv: boolean;
  invalidReason: string | null;
  extractionConfidence: "high" | "low";
  // Chỉ có giá trị khi cả 2 LLM đều lỗi và phải rơi về OCR offline (Tesseract).
  rawOcrText: string | null;
  candidate: {
    // Không có field tương ứng trong hồ sơ — giữ lại để dùng sau.
    fullName: string | null;
    headline: string | null;
    bio: string | null;
    phone: string | null;
    dateOfBirth: string | null;
    gender: "MALE" | "FEMALE" | "OTHER" | null;
    // Thêm ở Phase 2 (map sang Candidate.cityId) — CV phân tích trước đó không có.
    city?: string | null;
  };
  educations: Array<{
    universityName: string | null;
    majorName: string | null;
    degree: string | null;
    startYear: number | null;
    endYear: number | null;
    isCurrent: boolean;
    description: string | null;
  }>;
  workExperiences: Array<{
    company: string;
    position: string;
    startDate: string | null;
    endDate: string | null;
    isCurrent: boolean;
    description: string | null;
  }>;
  projects: Array<{
    name: string;
    description: string | null;
    url: string | null;
    isWorkingOn: boolean;
    startDate: string | null;
    endDate: string | null;
  }>;
  certificates: Array<{
    name: string;
    issuer: string | null;
    issueDate: string | null;
    credentialUrl: string | null;
    description: string | null;
  }>;
  awards: Array<{
    name: string;
    issuer: string | null;
    date: string | null;
    description: string | null;
  }>;
  skills: string[];
}

// ─── CV → hồ sơ (docs/06-backend/cv-ai-extraction-phase2/PLAN.md) ────────

/**
 * Field đơn lẻ trên Candidate được ghi đè bằng giá trị trích từ CV. Không có
 * cờ (hoặc false) = giữ giá trị hiện tại (Quyết định #8).
 */
export interface ImportFromCvFieldOverrides {
  headline?: boolean;
  bio?: boolean;
  phone?: boolean;
  dateOfBirth?: boolean;
  gender?: boolean;
  cityId?: boolean;
}

/**
 * Kỹ năng ở bước import: khác `CvExtractionResult.skills` (chỉ là tên) vì
 * Candidate nhập thêm số năm kinh nghiệm ngay trong preview. `0` nghĩa là
 * CHƯA KHAI, không phải "chắc chắn 0 năm" — cột không cho null nên đây là quy
 * ước chung của hệ thống.
 */
export interface ImportFromCvSkill {
  name: string;
  yearsOfExperience: number;
}

export interface ImportFromCvRequest {
  /** Chỉ để truy vết nguồn gốc, không bắt buộc. */
  cvId?: string;
  /** Kết quả trích xuất SAU KHI Candidate đã bỏ bớt mục/kỹ năng ở preview. */
  extractedData: Pick<
    CvExtractionResult,
    "candidate" | "educations" | "workExperiences" | "projects" | "certificates" | "awards"
  > & {
    skills: ImportFromCvSkill[];
  };
  fieldOverrides: ImportFromCvFieldOverrides;
}

export interface ImportFromCvResponse {
  created: {
    educations: number;
    workExperiences: number;
    projects: number;
    certificates: number;
    awards: number;
    /** Kỹ năng mới gắn vào hồ sơ (không tính kỹ năng đã có sẵn). */
    skills: number;
  };
  updatedFields: Array<keyof ImportFromCvFieldOverrides>;
  /**
   * Phần không ghi được nhưng không làm hỏng cả lần import (hết lượt đề xuất
   * kỹ năng/trường mới, tên thành phố không có trong danh mục...).
   */
  warnings: string[];
}

export interface SavedJobEntry {
  id: string;
  candidateId: string;
  jobPostId: string;
  createdAt: string;
  jobPost: JobPost;
}

export interface SavedJobCheckResponse {
  jobPostId: string;
  saved: boolean;
}
// ─── Applications (Phase 8) ──────────────────────────────────────────────

export interface Application {
  id: string;
  jobPostId: string;
  candidateId: string;
  cvId: string;
  status: ApplicationStatus;
  coverLetter: string | null;
  employerNotes?: string | null;
  rating?: number | null;
  /** AD-28 — đơn đến từ lời mời (nhận lời = ứng tuyển); null = ứng viên tự nộp. */
  invitationId: string | null;
  createdAt: string;
  updatedAt: string;
}

/** AD-28 — lời mời sinh ra đơn, cho nhãn "Được mời" / "Được mời · Tự động". */
export interface ApplicationInvitationInfo {
  id: string;
  source: OutreachInvitationSource;
}

export interface CreateApplicationRequest {
  jobPostId: string;
  cvId: string;
  coverLetter?: string;
}

export interface UpdateApplicationStatusRequest {
  status: ApplicationStatus;
}

export interface UpdateApplicationEvaluationRequest {
  employerNotes?: string | null;
  rating?: number | null;
}

export interface CandidateApplicationSummary extends Application {
  jobPost: JobPost;
  cv: CvRecord;
}

/**
 * Ứng viên trong chi tiết hồ sơ của nhà tuyển dụng. Chỉ trường của hồ sơ ứng viên;
 * tài khoản chỉ có `id` và `email` (không trả mật khẩu, Google id hay cài đặt).
 * Có số điện thoại vì ứng viên đã nộp hồ sơ cho công ty (AD-15 chỉ áp khi chưa nộp).
 */
export interface EmployerApplicationCandidate {
  id: string;
  fullName: string | null;
  headline: string | null;
  bio: string | null;
  phone: string | null;
  avatarUrl: string | null;
  city: { id: string; name: string } | null;
  user: { id: string; email: string };
  /** Mới nhất trước: đang học, rồi năm kết thúc lớn nhất. */
  educations: Array<{
    id: string;
    universityName: string | null;
    majorName: string | null;
    degree: string | null;
    startYear: number | null;
    endYear: number | null;
    isCurrent: boolean;
  }>;
  /** Số năm kinh nghiệm nhiều nhất trước. */
  skills: Array<{ skillId: string; name: string; yearsOfExperience: number }>;
  /** Mới nhất trước: đang làm, rồi ngày bắt đầu muộn nhất. */
  workExperiences: Array<{
    id: string;
    company: string;
    position: string;
    startDate: string | null;
    endDate: string | null;
    isCurrent: boolean;
  }>;
  projects: Array<{ id: string; name: string }>;
  certificates: Array<{ id: string; name: string; issuer: string | null }>;
  awards: Array<{ id: string; name: string }>;
}

export interface EmployerApplicationDetail extends Application {
  jobPost: JobPost;
  cv: CvRecord;
  candidate: EmployerApplicationCandidate;
  invitation: ApplicationInvitationInfo | null;
}

/** GET /employer/applications/:id — chi tiết hồ sơ kèm mọi lịch phỏng vấn, sớm nhất trước. */
export interface EmployerApplicationView extends EmployerApplicationDetail {
  interviews: ApplicationInterview[];
}

/**
 * `oldest`/`newest` theo ngày nộp; `skills`: khớp kỹ năng nhiều nhất (D10);
 * `match`: điểm phù hợp lưu sẵn cao nhất trước, hồ sơ chưa có điểm xếp cuối (AD-25).
 */
export type EmployerApplicationsSort = "oldest" | "newest" | "skills" | "match";

/**
 * Nhóm gợi ý của trang "Ứng viên" (AD-25), không dùng chung với `status`:
 * - `reject`: hồ sơ Chờ duyệt của tin đang hiển thị có điểm dưới ngưỡng đề xuất từ chối Y;
 * - `result`: hồ sơ `needsResult`.
 */
export type EmployerApplicationsFocus = "reject" | "result";

/**
 * GET /employer/applications — query. `sort` mặc định `match` khi `status` là `PENDING` hoặc
 * `REVIEWING`, `oldest` khi có `focus`, còn lại `newest`.
 */
export interface EmployerApplicationsQuery {
  status?: ApplicationStatus;
  jobPostId?: string;
  /** 2–100 ký tự, tìm trong tên hoặc email ứng viên. */
  q?: string;
  sort?: EmployerApplicationsSort;
  /** Không gửi cùng `status` (400). */
  focus?: EmployerApplicationsFocus;
  page?: number;
  /** 1–50, mặc định 20. */
  pageSize?: number;
}

/** Kỹ năng của ứng viên trùng với kỹ năng của tin hồ sơ ứng tuyển (cùng `skillId`, không xét số năm). */
export interface ApplicationSkillMatch {
  requiredMatched: number;
  /** 0 ⇒ tin chưa có kỹ năng bắt buộc. */
  requiredTotal: number;
  optionalMatched: number;
  optionalTotal: number;
}

/** Một hàng của trang "Ứng viên" (mọi tin của công ty). */
export interface EmployerApplicationListItem {
  applicationId: string;
  status: ApplicationStatus;
  /** Lần nộp gần nhất: `reappliedAt`, không có thì `createdAt`. */
  appliedAt: string;
  candidate: { id: string; fullName: string | null; avatarUrl: string | null; universityName: string | null };
  jobPost: { id: string; title: string; status: JobPostStatus };
  /** SHORTLISTED, hoặc INTERVIEWING chưa có lịch SCHEDULED — cùng định nghĩa với `AwaitingScheduleApplication`. */
  awaitingSchedule: boolean;
  /** AD-28 — đơn đến từ lời mời. */
  invitation: ApplicationInvitationInfo | null;
  /** Lịch SCHEDULED gần nhất còn ở tương lai, nếu có. Bằng `nextInterview?.scheduledAt`. */
  nextInterviewAt: string | null;
  /** Lịch đó, đủ trường để mở hộp "Đổi lịch" ngay trên dòng. */
  nextInterview: ApplicationInterview | null;
  /** Buổi phỏng vấn (SCHEDULED) gần nhất đã diễn ra, nếu có — cho "phỏng vấn N ngày trước". */
  lastInterviewAt: string | null;
  skillMatch: ApplicationSkillMatch;
  /** Điểm phù hợp lưu sẵn (AD-24). null ⇒ chưa có điểm. */
  matchScore: number | null;
  /** Dải theo ngưỡng của tin (AD-25). null khi không có điểm. */
  matchBand: ApplicationMatchBand | null;
  /** Lần đổi trạng thái gần nhất do hệ thống làm (không phải dòng khởi tạo). */
  changedBySystem: boolean;
  /**
   * Đã có buổi phỏng vấn diễn ra, không có lịch sắp tới, chưa có kết quả
   * (Rút gọn hoặc Mời phỏng vấn).
   */
  needsResult: boolean;
}

/**
 * Dải điểm theo ngưỡng của tin (AD-25): `ABOVE` ≥ X (ngưỡng phù hợp); `BELOW` < Y (ngưỡng
 * đề xuất từ chối); `MIDDLE` ở giữa.
 */
export type ApplicationMatchBand = "ABOVE" | "MIDDLE" | "BELOW";

/** Một tin có ít nhất một hồ sơ (theo `q`, không theo `status`), cho ô lọc theo tin. */
export interface EmployerApplicationJobCount {
  jobPostId: string;
  title: string;
  status: JobPostStatus;
  count: number;
}

/**
 * GET /employer/applications — phân trang theo số trang (ngoại lệ thứ hai của
 * API_CONVENTIONS.md, như AwaitingSchedulePage).
 */
export interface EmployerApplicationsPage {
  items: EmployerApplicationListItem[];
  /** Số hồ sơ theo đủ bộ lọc hiện tại. */
  total: number;
  /** Trang thực sự trả về: yêu cầu vượt trang cuối thì là trang cuối. */
  page: number;
  pageSize: number;
  /** Theo `jobPostId` và `q`, không theo `status` — số trên tab khớp danh sách khi bấm tab. */
  statusCounts: Record<ApplicationStatus, number>;
  /** Xếp theo tên tin. */
  jobCounts: EmployerApplicationJobCount[];
  /** Số hồ sơ của từng nhóm gợi ý (AD-25), theo `jobPostId` và `q`, không theo `status`. */
  focusCounts: Record<EmployerApplicationsFocus, number>;
}

/** Trạng thái đích được phép đổi hàng loạt (D4). "Được nhận" chỉ làm từng hồ sơ. */
export type BulkApplicationTargetStatus = "REVIEWING" | "SHORTLISTED" | "REJECTED";

/** POST /employer/applications/bulk-status — 1–50 id, không trùng. */
export interface BulkUpdateApplicationStatusRequest {
  applicationIds: string[];
  status: BulkApplicationTargetStatus;
}

/**
 * NOT_FOUND: không tồn tại hoặc thuộc công ty khác. INVALID_TRANSITION: trạng thái hiện
 * tại không chuyển được sang đích. STATUS_CHANGED: trạng thái vừa bị người khác đổi.
 */
export type BulkStatusSkipReason = "NOT_FOUND" | "INVALID_TRANSITION" | "STATUS_CHANGED";

/** Phản hồi 200, kể cả khi `updated` rỗng. Hồ sơ hợp lệ vẫn được đổi khi có hồ sơ bị bỏ qua. */
export interface BulkUpdateApplicationStatusResult {
  /** Theo thứ tự gửi lên. */
  updated: string[];
  skipped: Array<{ applicationId: string; reason: BulkStatusSkipReason }>;
}

/**
 * GET/PATCH /employer/job-posts/:jobId/application-automation — cài đặt tự xử lý hồ sơ của tin
 * (0.4, AD-25). Chỉ người đăng tin; đọc và sửa được ở mọi trạng thái của tin.
 */
export interface JobApplicationAutomationSettings {
  /** Tự chuyển hồ sơ Chờ duyệt có điểm ≥ X sang "Đang xem xét". Mặc định bật. */
  autoReviewEnabled: boolean;
  /** X (`autoOutreachMinScore`), chỉ đọc ở đây: sửa ở cài đặt tự mời. */
  matchThreshold: number;
  /** Y: hồ sơ Chờ duyệt có điểm < Y vào nhóm đề xuất từ chối. 0 ≤ Y < X, mặc định 50. */
  rejectSuggestBelowScore: number;
  /** Tự đóng hồ sơ đã phỏng vấn chưa có kết quả, 30 ngày sau khi tin đóng. Mặc định tắt. */
  autoCloseInterviewedEnabled: boolean;
}

/** Gửi ít nhất một trường. Y ≥ X ⇒ 400. */
export type UpdateJobApplicationAutomationRequest = Partial<
  Pick<JobApplicationAutomationSettings, "autoReviewEnabled" | "rejectSuggestBelowScore" | "autoCloseInterviewedEnabled">
>;

// --- Messaging (Phase 9)-------------------------------------------------

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  createdAt: string;
}

export interface ConversationParticipant {
  id: string; // Candidate/Employer ID
  name: string;
  avatarUrl: string | null;
}

export interface ConversationJobPostInfo {
  id: string;
  title: string;
  companyName: string;
  /** CLOSED/EXPIRED/TAKEN_DOWN → hội thoại được phép xoá (AD-11). */
  status: JobPostStatus;
}

export interface Conversation {
  id: string;
  jobPostId: string;
  candidateId: string;
  employerId: string;
  candidateLastReadAt: string | null;
  employerLastReadAt: string | null;
  /** Soft-delete từng phía — phía kia đã xoá thì hội thoại chỉ còn xem lịch sử. */
  candidateDeletedAt: string | null;
  employerDeletedAt: string | null;
  createdAt: string;
  updatedAt: string;

  // Relations loaded for UI
  jobPost: ConversationJobPostInfo;
  candidate: ConversationParticipant;
  employer: ConversationParticipant;
  
  // Latest message for list view
  latestMessage?: Message | null;

  /**
   * Chỉ có ở phía employer: Application khớp (candidateId, jobPostId) để link
   * tới CV ứng viên — null khi ứng viên chưa nộp đơn vào tin này.
   */
  applicationId?: string | null;
}

/** Payload event socket `notification:new_message` (không gắn bản ghi Notification). */
export interface MessageNotificationEvent {
  conversationId: string;
  senderName: string;
  preview: string;
  createdAt: string;
}

/** Payload event socket `conversation:unavailable` — phía kia vừa xoá hội thoại. */
export interface ConversationUnavailableEvent {
  conversationId: string;
}

/** Response `DELETE /conversations/:id`. */
export interface DeleteConversationResponse {
  /** true khi cả 2 phía đã xoá → hội thoại bị xoá thật khỏi DB. */
  hardDeleted: boolean;
}

/** Payload event socket `notification:new` — thông báo nghiệp vụ (Phase 10). */
export interface NotificationEvent {
  id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  link: string | null;
  createdAt: string;
}

export interface CreateConversationRequest {
  jobPostId: string;
}

export interface SendMessageSocketPayload {
  conversationId: string;
  content: string;
}
// ─── Notifications (Phase 10) ────────────────────────────────────────────

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  link: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface UnreadCountResponse {
  count: number;
}

/**
 * Nhóm của trung tâm thông báo (AD-16). Mỗi loại thông báo thuộc đúng một nhóm;
 * mỗi vai trò chỉ thấy một số nhóm (ánh xạ ở server: notification-groups.ts).
 */
export type NotificationGroup =
  | "APPLICATIONS"
  | "JOB_POSTS"
  | "COMPANY"
  | "INVITATIONS"
  | "INTERVIEWS"
  | "SUBSCRIPTION"
  | "CATALOG"
  | "PAYMENTS"
  | "ACCOUNT";

/** GET /notifications/unread-count/by-group — `groups` chỉ gồm các nhóm của vai trò hiện tại, nhóm trống = 0. */
export interface UnreadCountByGroupResponse {
  total: number;
  groups: Partial<Record<NotificationGroup, number>>;
}

// ─── Dashboard Employer & Admin (AD-16) ──────────────────────────────────
// docs/06-backend/dashboard-employer-admin/PLAN.md. Mọi mốc "ngày" theo giờ
// Việt Nam (Asia/Ho_Chi_Minh); "7 ngày" = hôm nay và 6 ngày trước đó.

/** Nút 7/30/90 ngày — chỉ đổi chuỗi theo ngày (D10). */
export type DashboardRange = 7 | 30 | 90;

/** Một điểm của chuỗi theo ngày; server điền đủ ngày trống bằng 0. `date` dạng YYYY-MM-DD. */
export interface DailyPoint {
  date: string;
  value: number;
}

/** Kỳ này so với kỳ liền trước cùng độ dài. */
export interface PeriodComparison {
  current: number;
  previous: number;
}

/** Phân bố thời gian chờ của một hàng chờ (Dưới 24 giờ / 1 – 2 ngày / Trên 2 ngày). */
export interface WaitBuckets {
  under24h: number;
  oneToTwoDays: number;
  over2Days: number;
}

/**
 * Phân bố thời gian chờ của hàng chờ tin tuyển dụng (Dưới 6 giờ / 6 – 24 giờ /
 * Trên 24 giờ) — tin thường được duyệt trong ngày nên nhóm theo giờ (D14).
 */
export interface JobPostWaitBuckets {
  under6h: number;
  sixTo24h: number;
  over24h: number;
}

/**
 * Hạn mức lời mời ứng viên hôm nay của công ty (AD-15). BLOCKED = không có gói
 * còn hiệu lực. Bộ đếm làm mới lúc 7h sáng giờ Việt Nam.
 *
 * AD-23 mục 5 — mời tay và tự động dùng chung `dailyQuota`; tự động chỉ được dùng
 * `autoLimitToday` lượt (= dailyQuota × tỉ lệ của công ty, làm tròn xuống).
 * `usedToday` đã gồm `autoUsedToday`. Dùng thử: `autoAllowed = false`, `autoLimitToday = 0`.
 */
export type OutreachDailyQuotaStatus =
  | { mode: "BLOCKED" }
  | {
      mode: "TRIAL" | "SUBSCRIBED";
      dailyQuota: number;
      usedToday: number;
      remainingToday: number;
      autoAllowed: boolean;
      autoLimitToday: number;
      autoUsedToday: number;
    };

/** GET /employer/dashboard/overview — số liệu của cả công ty, trừ `messages` (của riêng employer). */
export interface EmployerDashboardOverview {
  company: { id: string; name: string; verificationStatus: CompanyVerificationStatus };
  jobs: JobPostStats & {
    /** Thẻ "Tin cần chú ý"; bằng số dòng của GET /employer/job-posts?attention=1. */
    attention: JobPostAttentionSummary;
  };
  applications: {
    /** Hồ sơ mới trong 7 ngày so với 7 ngày trước đó. */
    newLast7Days: PeriodComparison;
    /** Thẻ "Hồ sơ chờ xử lý" và số chờ trên menu của EmployerPortalShell. */
    pendingCount: number;
    /** Mốc bắt đầu chờ của hồ sơ PENDING lâu nhất (ISO), null nếu không có. */
    oldestPendingSince: string | null;
  };
  messages: {
    unreadConversations: number;
    /** Số ứng viên khác nhau trong các hội thoại chưa đọc (một ứng viên có thể có nhiều hội thoại). */
    unreadCandidates: number;
    /** Tối đa 3 hội thoại chưa đọc, tin mới nhất trước. */
    recent: Array<{ conversationId: string; candidateName: string; lastMessageAt: string }>;
  };
  /** Hạn mức lời mời hôm nay, cho dòng nhắc gói dịch vụ. */
  outreach: { quota: OutreachDailyQuotaStatus };
  /** Lịch SCHEDULED của hồ sơ đang INTERVIEWING, cả công ty. */
  interviews: {
    /** Số buổi chưa diễn ra trong 7 ngày tới (thẻ "Phỏng vấn"). */
    upcomingCount: number;
    /**
     * Số buổi SCHEDULED đã diễn ra trong 7 ngày qua (từ đầu ngày cách đây 6 ngày tới
     * hiện tại, giờ Việt Nam) — đối xứng với `upcomingCount` để so tăng giảm. Tính cả
     * hồ sơ đã có kết quả; không tính lịch đã huỷ.
     */
    last7Days: number;
    /** Buổi chưa diễn ra gần nhất (không giới hạn 7 ngày). */
    next: { interviewId: string; scheduledAt: string; candidateName: string | null; jobPostTitle: string } | null;
  };
}

/** GET /employer/dashboard/analytics?range= */
export interface EmployerDashboardAnalytics {
  range: DashboardRange;
  applicationsDaily: DailyPoint[];
  viewsDaily: DailyPoint[];
}

/**
 * Tiến độ tuyển của một tin đang hiển thị (0.3, AD-24). Số "Phù hợp" đọc từ bảng điểm
 * lưu sẵn, so với ngưỡng tự mời của tin lúc đọc (`autoOutreachMinScore`, mặc định 80):
 * - người bật cho liên hệ và chưa có đơn nào vào tin;
 * - người có đơn đang xét hoặc đã tuyển (không phải CANCELLED / REJECTED) — `matchedApplied`.
 */
export interface HiringProgressItem {
  jobPostId: string;
  title: string;
  /** ISO, null = không có hạn nộp. */
  expiresAt: string | null;
  /** Đã gồm `matchedApplied`. */
  matched: number;
  matchedApplied: number;
  /** Mọi lời mời của tin: cả tay lẫn tự động, mọi trạng thái. */
  invited: number;
  acceptedInvitations: number;
  /** Đơn INTERVIEWING. */
  interviewing: number;
  /** Đơn ACCEPTED. */
  hired: number;
  hiringTarget: number;
  autoOutreachEnabled: boolean;
  /** Người xem là người đăng tin ⇒ frontend được hiện link "Bật tự mời". */
  ownedByViewer: boolean;
  /** ISO. null ⇒ tin chưa được chấm lần nào (vừa đăng, đang chấm). */
  matchScoresAt: string | null;
  /** AD-30 — chỉ khác null khi còn hiệu lực. */
  featuredUntil: string | null;
  urgentUntil: string | null;
}

/** GET /employer/dashboard/hiring-progress — số liệu của cả công ty. */
export interface EmployerHiringProgress {
  /** Tổng trên mọi tin đang hiển thị của công ty, không chỉ các tin ở `items`. */
  totals: {
    publishedJobs: number;
    /** Cộng theo tin: một ứng viên hợp nhiều tin được đếm ở từng tin. */
    matched: number;
    hired: number;
    hiringTarget: number;
  };
  /**
   * Tối đa 5 tin, "cần chú ý" trước: chưa đạt chỉ tiêu → còn ≤ 7 ngày tới hạn →
   * tỉ lệ đã tuyển / chỉ tiêu thấp → hạn nộp gần.
   */
  items: HiringProgressItem[];
  /** Lần chấm cũ nhất trong các tin ở `items` đã được chấm (ISO), null khi chưa tin nào được chấm. */
  scoredAt: string | null;
}

/** GET /admin/dashboard/overview — `oldestSince`: mốc bắt đầu chờ của mục chờ lâu nhất (ISO), null nếu hàng chờ trống. */
export interface AdminDashboardOverview {
  queues: {
    companies: { total: number; wait: WaitBuckets; oldestSince: string | null };
    jobPosts: { total: number; wait: JobPostWaitBuckets; oldestSince: string | null };
    catalog: {
      total: number;
      skills: number;
      universities: number;
      majors: number;
      wait: WaitBuckets;
      oldestSince: string | null;
    };
  };
  /** Tài khoản Ứng viên + Nhà tuyển dụng mới, 7 ngày so với 7 ngày trước. */
  users: { newLast7Days: PeriodComparison };
  /** VND, theo thời điểm hoàn tất thanh toán (D11): tháng này so với tháng trước. */
  revenue: { thisMonth: PeriodComparison };
  subscriptions: {
    active: number;
    expiringIn7Days: number;
    byPlan: Array<{ planId: string; planName: string; count: number }>;
  };
}

export type CatalogEntryKind = "SKILL" | "UNIVERSITY" | "MAJOR";

/**
 * Người đề xuất một mục danh mục. `name`: họ tên ứng viên, tên công ty của nhà
 * tuyển dụng; null với Admin hoặc khi chưa khai tên (giao diện ghi theo vai trò).
 */
export interface CatalogSuggester {
  name: string | null;
  role: Role;
}

/**
 * GET /admin/automation-status — thẻ "Hệ thống tự động" của Admin (0.6 bước 8, AD-27 mục 10).
 * Thời điểm là ISO. "Hôm nay" tính từ 0h giờ Việt Nam.
 */
export interface AdminAutomationStatus {
  /** Chấm lại theo ứng viên (0.6). */
  rescore: {
    /** Số ứng viên đang chờ chấm lại (có dấu). */
    pending: number;
    /** Dấu cũ nhất; null khi không ai chờ. Cũ hơn ~15 phút mà lượt gần nhất đã lâu ⇒ cron có thể đã dừng. */
    oldestRequestedAt: string | null;
    /** Lượt gần nhất (lưu ở Redis); null khi chưa có lượt nào trong 7 ngày hoặc đọc Redis lỗi. */
    lastRun: {
      at: string;
      /** Số ứng viên đã chấm trong lượt. */
      candidates: number;
      durationMs: number;
      /** Số ứng viên còn dấu khi lượt kết thúc. */
      remaining: number;
      /** Lượt dừng vì hết thời gian (phần còn lại chạy tiếp). */
      timedOut: boolean;
    } | null;
  };
  today: {
    /** Lời mời tự động đã gửi. */
    autoInvitations: number;
    /** Cặp (ứng viên, tin) được báo trong job alert. */
    jobAlerts: number;
    /** Hồ sơ hệ thống tự chuyển từ "Chờ duyệt" sang "Đang xem xét". */
    autoReviewed: number;
  };
  /** Lượt chấm lại hằng đêm của bảng điểm (03:30); null khi chưa ghi nhận lượt nào trong 7 ngày. */
  nightly: {
    lastRunAt: string;
    jobsScored: number;
    /** Tin chưa kịp chấm vì hết thời gian, đêm sau chấm trước. */
    jobsDeferred: number;
  } | null;
}

/** Các lượt có nút "Chạy ngay" (AD-34, chỉ bật ở môi trường demo). */
export type RunNowTask =
  | "AUTO_OUTREACH"
  | "LIVE_RESCORE"
  | "APPLICATION_DAILY"
  | "STALE_REMINDER"
  | "JOB_ALERTS"
  | "MATCH_SCORE_ALL"
  | "MATCH_SCORE_COMPANY"
  | "OUTREACH_EXPIRY";

/** Kết quả lần bấm gần nhất của một lượt. `SKIPPED`: lượt do hệ thống đang chạy nên lần bấm không chạy. */
export interface RunNowLastResult {
  outcome: "DONE" | "SKIPPED" | "FAILED";
  /** Câu tóm tắt, ví dụ "Đã chuyển 12 hồ sơ, đóng 3". */
  summary: string;
  /** ISO, lúc lượt kết thúc. */
  finishedAt: string;
  durationMs: number;
  /** Tên công ty khi lượt chạy cho một công ty. */
  companyName: string | null;
}

export interface RunNowTaskState {
  task: RunNowTask;
  label: string;
  /** Lịch cron tương ứng, để hiện cạnh nút ("mỗi 15 phút", "8h30 hằng ngày"…). */
  schedule: string;
  /** Lượt cần chọn công ty (chấm lại một công ty). */
  needsCompany: boolean;
  running: boolean;
  /** Số giây còn phải chờ trước khi bấm lại; 0 khi bấm được. */
  cooldownSeconds: number;
  /** Lý do không bấm được ngoài đang chạy / thời gian chờ (vd. môi trường đang gửi email thật); null khi bấm được. */
  disabledReason: string | null;
  lastResult: RunNowLastResult | null;
}

/** GET /admin/automation/run-now — 404 khi `DEMO_RUN_NOW_ENABLED` tắt. */
export interface RunNowOverview {
  tasks: RunNowTaskState[];
  /** Công ty có tin đang hiển thị, cho ô chọn của lượt chấm lại một công ty. */
  companies: { id: string; name: string }[];
}

/** POST /admin/automation/run-now/:task — 202, lượt chạy nền. */
export interface RunNowStartRequest {
  companyId?: string | undefined;
}

export interface RunNowStartResponse {
  task: RunNowTask;
  startedAt: string;
}

/**
 * Payload của sự kiện Socket.IO `match-scores:updated` (0.6, AD-27 mục 6): số "Phù hợp" của
 * các tin này vừa đổi; giao diện nhà tuyển dụng làm mới các query đang hiển thị.
 */
export interface MatchScoresUpdatedPayload {
  jobPostIds: string[];
}

/** GET /admin/dashboard/analytics?range= */
export interface AdminDashboardAnalytics {
  range: DashboardRange;
  /** Tài khoản Ứng viên + Nhà tuyển dụng mới theo ngày. */
  newUsersDaily: DailyPoint[];
  /** Tháng hiện tại, bốn khối ngày 1–7, 8–14, 15–21, 22–hết tháng; không đổi theo `range`. */
  revenueWeekly: { month: string; weeks: Array<{ fromDay: number; toDay: number; amount: number }> };
  /** Số tài khoản hiện tại theo vai trò; không đổi theo `range`. */
  usersByRole: Record<Role, number>;
}

// ─── Lịch phỏng vấn (AD-16 M2, D12) ──────────────────────────────────────
// docs/06-backend/dashboard-employer-admin/PLAN.md mục "Giai đoạn 5 — Interview".
// Mọi mốc giờ là ISO; giao diện hiển thị theo giờ Việt Nam.

/** Hồ sơ chờ đặt lịch: SHORTLISTED, hoặc INTERVIEWING chưa có lịch SCHEDULED nào. */
export interface AwaitingScheduleApplication {
  applicationId: string;
  status: "SHORTLISTED" | "INTERVIEWING";
  candidateName: string | null;
  candidateAvatarUrl: string | null;
  jobPostId: string;
  jobPostTitle: string;
  /** Lúc hồ sơ vào trạng thái hiện tại. */
  waitingSince: string;
}

/** `oldest`: chờ lâu nhất trước (mặc định). `newest`: chờ ngắn nhất trước. */
export type AwaitingScheduleSort = "oldest" | "newest";

/** Số hồ sơ chờ đặt lịch của một tin, cho hàng nút lọc theo tin. */
export interface AwaitingScheduleJobCount {
  jobPostId: string;
  jobPostTitle: string;
  count: number;
}

/**
 * GET /employer/interviews/awaiting — phân trang theo số trang (D18, ngoại lệ của
 * API_CONVENTIONS.md), không dùng PaginatedResponse vì không có cursor.
 */
export interface AwaitingSchedulePage {
  items: AwaitingScheduleApplication[];
  /** Số hồ sơ chờ theo bộ lọc tin hiện tại. */
  total: number;
  /** Trang thực sự trả về: yêu cầu vượt trang cuối thì là trang cuối. */
  page: number;
  pageSize: number;
  /** Mọi tin có hồ sơ chờ, không phụ thuộc `jobPostId`; xếp theo tên tin. */
  jobCounts: AwaitingScheduleJobCount[];
}

/** GET /employer/interviews?scope= — `range` (mặc định): from/to; `upcoming`: từ đầu hôm nay, phân trang cursor. */
export type EmployerInterviewScope = "range" | "upcoming";

/** Lịch của một hồ sơ, trả kèm GET /employer/applications/:id (không lặp các trường hồ sơ đã có). */
export interface ApplicationInterview {
  id: string;
  scheduledAt: string;
  durationMinutes: number;
  mode: InterviewMode;
  location: string | null;
  note: string | null;
  status: InterviewStatus;
  cancelReason: string | null;
  createdById: string;
  createdAt: string;
}

export interface EmployerInterview {
  id: string;
  applicationId: string;
  candidateName: string | null;
  candidateAvatarUrl: string | null;
  jobPostId: string;
  jobPostTitle: string;
  scheduledAt: string;
  durationMinutes: number;
  mode: InterviewMode;
  location: string | null;
  /** Ghi chú gửi ứng viên. */
  note: string | null;
  status: InterviewStatus;
  cancelReason: string | null;
  /** userId của employer đặt lịch — giao diện dùng để cảnh báo trùng giờ với lịch của chính mình. */
  createdById: string;
  createdAt: string;
}

export interface CandidateInterview {
  id: string;
  applicationId: string;
  jobPostId: string;
  jobPostTitle: string;
  companyName: string;
  companyLogoUrl: string | null;
  scheduledAt: string;
  durationMinutes: number;
  mode: InterviewMode;
  location: string | null;
  note: string | null;
  status: InterviewStatus;
  cancelReason: string | null;
}

/** POST /employer/applications/:id/interviews */
export interface ScheduleInterviewRequest {
  scheduledAt: string;
  /** 15–240, mặc định 45. */
  durationMinutes?: number;
  mode: InterviewMode;
  /** Liên kết họp hoặc địa chỉ. */
  location: string;
  note?: string | null;
}

/** PATCH /employer/interviews/:id — gửi ít nhất một trường. */
export type RescheduleInterviewRequest = Partial<ScheduleInterviewRequest>;

/** POST /employer/interviews/:id/cancel */
export interface CancelInterviewRequest {
  reason: string;
}

/** SEQUENTIAL: chia khung giờ liên tiếp theo thứ tự `applicationIds`. GROUP: cùng một giờ. */
export type InterviewBatchArrangement = "SEQUENTIAL" | "GROUP";

/** POST /employer/interviews/batch — tối đa 20 hồ sơ, tất cả hoặc không (D12). */
export interface BatchScheduleInterviewsRequest {
  applicationIds: string[];
  arrangement: InterviewBatchArrangement;
  startAt: string;
  durationMinutes?: number;
  /** Chỉ dùng với SEQUENTIAL, 0–120, mặc định 0. */
  gapMinutes?: number;
  mode: InterviewMode;
  location: string;
  note?: string | null;
}

export type BatchScheduleFailureReason = "NOT_FOUND" | "INVALID_STATUS" | "ALREADY_SCHEDULED";

/** Nằm trong `data` của phản hồi 409 khi lô có hồ sơ không hợp lệ (không lịch nào được tạo). */
export interface BatchScheduleInterviewsFailure {
  failures: Array<{ applicationId: string; reason: BatchScheduleFailureReason }>;
}

/** Phản hồi 201: lịch vừa tạo, đúng thứ tự `applicationIds`. */
export interface BatchScheduleInterviewsResponse {
  items: EmployerInterview[];
}

/**
 * POST /employer/interviews/batch-reschedule — đổi giờ nhiều lịch sắp tới trong một lần,
 * tất cả hoặc không. Thứ tự `interviewIds` là thứ tự xếp giờ. Không gửi `mode`/`location`
 * thì mỗi lịch giữ hình thức và địa điểm cũ (hai trường đi cùng nhau); không gửi `note`
 * thì giữ ghi chú cũ. Mỗi lịch đổi giờ gửi một INTERVIEW_RESCHEDULED.
 */
export interface BatchRescheduleInterviewsRequest {
  interviewIds: string[];
  arrangement: InterviewBatchArrangement;
  startAt: string;
  durationMinutes?: number;
  /** Chỉ dùng với SEQUENTIAL, 0–120, mặc định 0. */
  gapMinutes?: number;
  mode?: InterviewMode;
  location?: string;
  note?: string | null;
}

/**
 * - `NOT_FOUND`: không có hoặc của công ty khác;
 * - `CANCELLED`: lịch đã huỷ;
 * - `ALREADY_TAKEN_PLACE`: lịch đã tới giờ;
 * - `APPLICATION_CLOSED`: hồ sơ không còn ở bước Mời phỏng vấn.
 */
export type BatchRescheduleFailureReason = "NOT_FOUND" | "CANCELLED" | "ALREADY_TAKEN_PLACE" | "APPLICATION_CLOSED";

/** Nằm trong `data` của phản hồi 409 khi lô có lịch không đổi được (không lịch nào bị đổi). */
export interface BatchRescheduleInterviewsFailure {
  failures: Array<{ interviewId: string; reason: BatchRescheduleFailureReason }>;
}

/** Phản hồi 200: mọi lịch của lô sau khi đổi, đúng thứ tự `interviewIds`. */
export interface BatchRescheduleInterviewsResponse {
  items: EmployerInterview[];
  /** Số lịch thực sự đổi (lịch không khác gì thì không đổi, không gửi thông báo). */
  changedCount: number;
}

/** GET /admin/activity?actor= — `admin` chỉ lấy thao tác của Admin, `all` (mặc định) lấy mọi dòng. */
export type ActivityActorFilter = "admin" | "all";

/** GET /admin/activity — một dòng nhật ký (AuditLog). */
export interface AuditActivityItem {
  id: string;
  actorId: string | null;
  actorRole: Role | null;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  /** Lý do Admin nhập khi từ chối/gỡ tin hoặc từ chối công ty; null với thao tác khác. */
  reason: string | null;
  createdAt: string;
  group: AuditActivityGroup;
  /** IP lúc xảy ra sự kiện, chỉ có ở dòng nhóm Bảo mật. */
  ip: string | null;
  /**
   * Chỉ có ở `JOB_POST_SUBMITTED`/`JOB_POST_AUTO_PUBLISHED`: `true` là gửi lại sau khi
   * bị từ chối. Dòng cũ chưa có thông tin này trả `false`. Hành động khác: `null`.
   */
  resubmit: boolean | null;
  /** Dòng thanh toán (`entityType = "Subscription"`): công ty mua gói, để dựng link. Dòng khác: `null`. */
  companyId: string | null;
}


// ─── Job Reports ─────────────────────────────────────────────────────────────

export type ReportReason = "SCAM" | "CHARGING_FEE" | "INAPPROPRIATE" | "MISLEADING" | "OTHER";
export type ReportStatus = "PENDING" | "RESOLVED";
export type ReportResolution = "TAKE_DOWN" | "DISMISS";

export interface CreateJobReportRequest {
  reason: ReportReason;
  description?: string | undefined;
  evidenceUrls?: string[] | undefined;
}

export interface JobReportDto {
  id: string;
  jobId: string;
  jobTitle?: string;
  jobStatus?: JobPostStatus;
  companyName?: string;
  companyId?: string;
  employerUserId?: string;
  reporterId: string;
  reporterEmail?: string;
  reporterName?: string | null;
  reason: ReportReason;
  description: string | null;
  evidenceUrls?: string[];
  status: ReportStatus;
  resolution: ReportResolution | null;
  adminNote: string | null;
  resolvedAt: string | null;
  resolvedById: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminJobReportListItem {
  id: string;
  jobId: string;
  jobTitle: string;
  jobStatus: JobPostStatus;
  companyId: string;
  companyName: string;
  employerUserId: string;
  reporterId: string;
  reporterEmail: string;
  reporterName: string | null;
  reason: ReportReason;
  description: string | null;
  evidenceUrls?: string[];
  status: ReportStatus;
  resolution: ReportResolution | null;
  adminNote: string | null;
  resolvedAt: string | null;
  resolvedById: string | null;
  resolvedByName?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminJobReportListQuery {
  page?: number | undefined;
  limit?: number | undefined;
  status?: ReportStatus | "ALL" | undefined;
  resolution?: ReportResolution | "ALL" | undefined;
  reason?: ReportReason | "ALL" | undefined;
  q?: string | undefined;
}

export interface AdminJobReportListResponse {
  items: AdminJobReportListItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AdminJobReportStats {
  pending: number;
  resolved: number;
  takeDownCount: number;
  dismissCount: number;
  total: number;
}

export interface JobReportActionRequest {
  resolution: ReportResolution;
  adminNote?: string | undefined;
  reason?: string | undefined;
}
/** Nhóm hành động của nhật ký (AD-20); bộ lọc `group` và biểu đồ theo nhóm. */
export type AuditActionGroup = "JOB_POST" | "COMPANY" | "CATALOG" | "PAYMENT" | "ACCOUNT" | "SECURITY" | "AUTOMATION";

/** Nhóm của một dòng; `OTHER` khi hành động cũ không xếp được vào nhóm nào. */
export type AuditActivityGroup = AuditActionGroup | "OTHER";

/** Lọc theo vai trò người làm; `SYSTEM` là dòng không có người làm (thanh toán). */
export type AuditActorRoleFilter = "ADMIN" | "EMPLOYER" | "CANDIDATE" | "SYSTEM";

/**
 * Tham số của `GET /admin/activity` (và `/export`, `/stats` — mỗi API bỏ các khoá không dùng).
 * Ngày `from`/`to` dạng `YYYY-MM-DD` theo giờ Việt Nam; `since`/`until` là ISO datetime
 * và không đi cùng `from`/`to`.
 */
export interface AuditActivityQuery {
  cursor?: string;
  limit?: number;
  /** Tham số cũ của dashboard; tương đương `actorRole=ADMIN`. Không gửi cùng `actorRole`. */
  actor?: ActivityActorFilter;
  /** Một hoặc nhiều nhóm, gửi dạng `a,b`. */
  group?: AuditActionGroup[];
  /** Một hoặc nhiều mã hành động, gửi dạng `a,b` (tối đa 10). */
  action?: string[];
  /** Chỉ dùng khi `action` gồm `JOB_POST_SUBMITTED` và/hoặc `JOB_POST_AUTO_PUBLISHED`. */
  resubmit?: boolean;
  /** Một hoặc nhiều vai trò, gửi dạng `a,b`. */
  actorRole?: AuditActorRoleFilter[];
  actorId?: string;
  from?: string;
  to?: string;
  since?: string;
  until?: string;
  /** 1 = Thứ Hai … 7 = Chủ Nhật, giờ Việt Nam; đi cùng `hour`. */
  dow?: number;
  /** 0–23, giờ Việt Nam; đi cùng `dow`. */
  hour?: number;
  /** Email (2–100 ký tự): khớp người làm hoặc đối tượng là người dùng. */
  q?: string;
  entityType?: string;
  entityId?: string;
  /** `asc` chỉ dùng được khi có lọc đối tượng hoặc `actorId`. */
  order?: "asc" | "desc";
  /** Đọc bảng lưu trữ thay cho bảng chính. */
  archived?: boolean;
}

export interface AuditActivityPage extends PaginatedResponse<AuditActivityItem> {
  /** Tổng số dòng khớp bộ lọc; chỉ có ở trang đầu (không gửi `cursor`). */
  total?: number;
  /** `q` khớp hơn 200 người dùng, kết quả chỉ tính 200 người đầu. */
  searchTruncated?: boolean;
  /**
   * Số dòng khớp bộ lọc theo từng ngày (`YYYY-MM-DD`, giờ Việt Nam), chỉ những ngày có
   * dòng, cùng chiều với `order`. Chỉ có ở trang đầu, cùng lúc với `total`.
   */
  dayCounts?: Array<{ date: string; count: number }>;
}

/** Khoảng của khối "Điểm chính" trên trang nhật ký. */
export type AuditHighlightDays = 7 | 30;

/** Một tài khoản trong một quy tắc "Cần xem", gộp mọi lần vi phạm trong khoảng. */
export interface AuditHighlightAccount {
  userId: string;
  /** null khi tài khoản đã bị xoá. */
  email: string | null;
  /** Số lần vi phạm của tài khoản trong khoảng. */
  count: number;
  /** Lần gần nhất: thời điểm và id dòng nhật ký (mở ngăn kéo chi tiết bằng `row=`). */
  latestAt: string;
  latestLogId: string;
}

/** (b) Admin đăng nhập từ IP mới. */
export interface AuditHighlightNewIpAccount extends AuditHighlightAccount {
  /** IP mới của lần gần nhất. */
  ip: string;
  /** Tối đa 3 IP đã dùng trong 30 ngày trước lần gần nhất, mới trước; rỗng khi chưa đăng nhập lần nào. */
  knownIps: string[];
}

/**
 * (c) Employer gửi duyệt tin dồn dập, (d) Admin thao tác nguy hiểm dồn dập;
 * `count` là số giờ vượt ngưỡng.
 */
export interface AuditHighlightBurstAccount extends AuditHighlightAccount {
  /** Số dòng nhiều nhất trong một giờ (số tin với (c), số thao tác với (d)). */
  maxPerHour: number;
  /** Giờ vượt ngưỡng gần nhất, dùng thẳng làm `since`/`until` của danh sách (`until` là ms cuối giờ). */
  latestHour: { since: string; until: string; count: number };
}

/** Một quy tắc "Cần xem": tổng số lần, số tài khoản, và tối đa 10 tài khoản có lần gần nhất mới nhất. */
export interface AuditHighlightRule<Account extends AuditHighlightAccount = AuditHighlightAccount> {
  count: number;
  accountCount: number;
  accounts: Account[];
}

/**
 * (e) Một tin bị nhiều người báo cáo trong thời gian ngắn mà chưa ai xử lý. Đếm trên
 * bảng báo cáo (tạo báo cáo không ghi nhật ký), chỉ các báo cáo đang chờ.
 */
export interface AuditHighlightReportedJob {
  jobId: string;
  title: string;
  companyName: string;
  /** Số báo cáo đang chờ của tin. */
  pendingReports: number;
  /** Lúc báo cáo thứ `reportedJobMinReports` trong vòng `reportedJobWindowHours` giờ được gửi. */
  crossedAt: string;
  /** Báo cáo cũ nhất đang chờ: thời điểm và id (mở ở trang Báo cáo vi phạm bằng `?report=`). */
  oldestPendingAt: string;
  oldestPendingReportId: string;
}

/** `GET /admin/activity/highlights?days=7|30` — khối "Điểm chính" của trang nhật ký. */
export interface AuditActivityHighlights {
  days: AuditHighlightDays;
  /** Khoảng đã đếm (`YYYY-MM-DD`, giờ Việt Nam), dùng thẳng làm `from`/`to` của danh sách. */
  from: string;
  to: string;
  /** Ngưỡng của các quy tắc (hằng số ở server), để giao diện ghi đúng số. */
  thresholds: {
    failedLoginAttempts: number;
    failedLoginWindowMinutes: number;
    newIpLookbackDays: number;
    submitBurstPerHour: number;
    dangerousActionsPerHour: number;
    reportedJobMinReports: number;
    reportedJobWindowHours: number;
  };
  attention: {
    /** (a) Đăng nhập sai liên tục; tài khoản là tài khoản bị dò (`entityId`). */
    failedLogins: AuditHighlightRule;
    /** (b) Admin đăng nhập từ IP chưa thấy trong 30 ngày trước đó. */
    adminNewIp: AuditHighlightRule<AuditHighlightNewIpAccount>;
    /** (c) Employer gửi duyệt từ `submitBurstPerHour` tin trong cùng một giờ. */
    employerSubmitBurst: AuditHighlightRule<AuditHighlightBurstAccount>;
    /**
     * (d) Admin có từ `dangerousActionsPerHour` thao tác nguy hiểm trong cùng một giờ:
     * khoá tài khoản, đăng xuất mọi thiết bị, tắt kiểm duyệt tin, từ chối công ty, hạ tin.
     */
    adminDangerBurst: AuditHighlightRule<AuditHighlightBurstAccount>;
    /** (e) Tin vượt ngưỡng báo cáo trong khoảng và vẫn còn đủ báo cáo đang chờ; tối đa 10 tin. */
    reportedJobs: { count: number; items: AuditHighlightReportedJob[] };
  };
  activity: {
    /** `approved` gồm tin tự đăng; `resubmitted` là tin gửi lại sau khi bị từ chối. */
    jobPosts: { approved: number; rejected: number; resubmitted: number };
    /** `verified` gồm công ty tự xác minh. */
    companies: { verified: number; rejected: number };
    payments: { completed: number };
    /** `approved` gồm đề xuất đổi tên được duyệt. */
    catalog: { approved: number; rejected: number; merged: number };
    /** `takenDown`: gỡ tin theo báo cáo; `dismissed`: bỏ qua báo cáo, giữ tin. */
    jobReports: { takenDown: number; dismissed: number };
  };
}

/** `GET /admin/activity/stats` — số liệu cho biểu đồ, cùng bộ lọc với danh sách. */
export interface AuditActivityStats {
  /** Khoảng ngày đã dùng (`YYYY-MM-DD`, giờ Việt Nam); mặc định 30 ngày gần nhất. */
  from: string;
  to: string;
  /** Đủ mọi ngày trong khoảng, kể cả ngày không có dòng nào. */
  byDay: Array<{ date: string; counts: Partial<Record<AuditActivityGroup, number>>; total: number }>;
  /** Bỏ qua bộ lọc `group` để vẫn thấy mọi nhóm. */
  byGroup: Array<{ group: AuditActivityGroup; count: number }>;
  /** Bỏ qua bộ lọc `actorRole`. */
  byRole: Array<{ role: AuditActorRoleFilter; count: number }>;
  topActors: Array<{ actorId: string; actorRole: Role | null; email: string | null; count: number }>;
  /** 7 hàng (Thứ Hai … Chủ Nhật) × 24 cột giờ, giờ Việt Nam. Bỏ qua bộ lọc `dow`/`hour`. */
  heatmap: number[][];
  /** Số dòng `AUTH_LOGIN_FAILED_REPEATED` khớp bộ lọc. */
  securityAlerts: number;
  /** Dòng chảy tin trong khoảng ngày; không áp `group`/`action`/`resubmit`. */
  jobPostFlow: {
    submittedFirst: number;
    submittedResubmit: number;
    autoPublished: number;
    approved: number;
    rejected: number;
    retracted: number;
  };
}

// ─── Chatbot hỗ trợ (F1, AD-21) ──────────────────────────────────────────
// docs/06-backend/support-chatbot/PLAN.md. Server không lưu lịch sử (D2): client
// gửi kèm tối đa 10 tin gần nhất, server coi là dữ liệu không tin cậy (D3).

export interface SupportChatHistoryItem {
  role: "user" | "model";
  /** ≤ 1.000 ký tự. */
  text: string;
}

export interface SupportChatRequest {
  /** 1–500 ký tự sau trim. */
  message: string;
  /** ≤ 10 tin, cũ trước mới sau. */
  history: SupportChatHistoryItem[];
  /** Có khi người dùng bấm câu gợi ý ⇒ trả thẳng đáp án mục đó. */
  faqId?: string;
}

/**
 * Bậc của pipeline đã trả lời: faq (bậc 0b/2), smalltalk (bậc 1), out_of_scope (bậc 2),
 * cache (bậc 3), llm (bậc 4), unavailable (bậc 4 không gọi được LLM hoặc hết hạn mức ngày).
 */
export type SupportChatSource = "faq" | "smalltalk" | "out_of_scope" | "cache" | "llm" | "unavailable";

export interface SupportChatSourceRef {
  faqId: string;
  title: string;
}

/** Một câu gợi ý của GET /support/chat/suggestions — bấm thì gửi kèm `faqId`. */
export interface SupportChatSuggestion {
  faqId: string;
  question: string;
}

/**
 * Sự kiện SSE của POST /support/chat: `event: <type>`, `data:` là phần còn lại (không có
 * `type`). Thứ tự: meta → delta… → done, hoặc meta → delta… → error khi LLM đứt giữa chừng.
 */
export type SupportChatEvent =
  | { type: "meta"; source: SupportChatSource }
  | { type: "delta"; text: string }
  | { type: "done"; source: SupportChatSource; sources: SupportChatSourceRef[]; suggestSupport: boolean }
  | { type: "error"; code: "LLM_INTERRUPTED"; message: string };
