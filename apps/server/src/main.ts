import { config } from "./shared/config/env";
import express from "express";
import cors from "cors";
import { createServer } from "http";
import type { Server as SocketIOServer } from "socket.io";
import { setupSocketIo } from "./infrastructure/socket";
import { buildContainer, registerRealtime } from "./container";
import { healthRouter } from "./modules/health/health.routes";
import { authRouter } from "./modules/auth/auth.routes";
import { usersRouter } from "./modules/users/users.routes";
import { employersRouter } from "./modules/employers/employers.routes";
import { companiesRouter } from "./modules/companies/companies.routes";
import { catalogRouter } from "./modules/catalog/catalog.routes";
import { paymentsRouter } from "./modules/payments/payments.routes";
import { subscriptionsRouter } from "./modules/subscriptions/subscriptions.routes";
import { startSubscriptionExpiryJob } from "./modules/subscriptions/subscription-expiry.job";
import type { CompanySubscriptionRepository } from "./modules/subscriptions/company-subscription.repository";
import type { SubscriptionsService } from "./modules/subscriptions/subscriptions.service";
import { jobPostsRouter } from "./modules/job-posts/job-posts.routes";
import { jobPromotionsRouter } from "./modules/job-promotions/job-promotions.routes";
import { startJobPostExpiryJob } from "./modules/job-posts/job-post-expiry.job";
import type { JobPostRepository } from "./modules/job-posts/job-post.repository";
import { candidatesRouter } from "./modules/candidates/candidates.routes";
import { skillsRouter } from "./modules/skills/skills.routes";
import { educationCatalogRouter } from "./modules/education-catalog/education-catalog.routes";
import { startCatalogSuggestionQueueJob } from "./modules/shared/catalog-suggestion-queue.job";
import type { SkillsRepository } from "./modules/skills/skills.repository";
import type { SkillEmbeddingService } from "./modules/skills/skill-embedding.service";
import type { UniversityRepository } from "./modules/education-catalog/university.repository";
import type { MajorRepository } from "./modules/education-catalog/major.repository";
import type { CatalogMatchVerifier } from "./shared/ports/CatalogMatchVerifier";
import { cvRouter } from "./modules/cv/cv.routes";
import { savedJobsRouter } from "./modules/saved-jobs/saved-jobs.routes";
import { applicationsRouter } from "./modules/applications/applications.routes";
import { jobMatchingRouter } from "./modules/job-matching/job-matching.routes";
import { candidateInsightsRouter } from "./modules/candidate-insights/candidate-insights.routes";
import { candidateOutreachRouter } from "./modules/candidate-outreach/candidate-outreach.routes";
import { startCandidateOutreachExpiryJob } from "./modules/candidate-outreach/candidate-outreach-expiry.job";
import type { CandidateOutreachRepository } from "./modules/candidate-outreach/candidate-outreach.repository";
import { startAutoOutreachJob } from "./modules/candidate-outreach/auto-outreach.job";
import { registerMatchScores } from "./modules/match-scores/match-scores.module";
import { jobAlertsRouter } from "./modules/job-alerts/job-alerts.routes";
import { startJobAlertsJob } from "./modules/job-alerts/job-alerts.job";
import type { JobAlertService } from "./modules/job-alerts/job-alert.service";
import { applicationAutomationRouter } from "./modules/application-automation/application-automation.module";
import { startApplicationAutomationJob } from "./modules/application-automation/application-automation.job";
import { startStaleApplicationReminderJob } from "./modules/application-automation/stale-application-reminder.job";
import type { ApplicationAutomationService } from "./modules/application-automation/application-automation.service";
import { startMatchScoreJob } from "./modules/match-scores/match-score.job";
import type { MatchScoreRunStore } from "./modules/match-scores/match-score-run-store";
import type { MatchScoreRepository } from "./modules/match-scores/match-score.repository";
import type { MatchScoreService } from "./modules/match-scores/match-score.service";
import type { AutoOutreachRepository } from "./modules/candidate-outreach/auto-outreach.repository";
import type { AutoOutreachRunStore } from "./modules/candidate-outreach/auto-outreach-run-store";
import type { AutoOutreachService } from "./modules/candidate-outreach/auto-outreach.service";
import { registerLiveRescore } from "./modules/live-rescore/live-rescore.module";
import { automationStatusRouter } from "./modules/live-rescore/automation-status.routes";
import { automationRunNowRouter } from "./modules/automation-run-now/run-now.routes";
import { startLiveRescoreJob } from "./modules/live-rescore/live-rescore.job";
import type { LiveRescoreService } from "./modules/live-rescore/live-rescore.service";
import type { CandidateRescoreMarker } from "./modules/live-rescore/candidate-rescore-marker";

import { messagingRoutes } from "./modules/messaging/messaging.routes";

import { notificationsRouter } from "./modules/notifications/notifications.routes";
import { startOutboxJob } from "./modules/notifications/outbox/outbox.job";
import type { OutboxRepository } from "./modules/notifications/outbox/outbox.repository";
import type { NotificationsService } from "./modules/notifications/notifications.service";
import type { EmailSender } from "./shared/ports/EmailSender";
import { auditLogRouter } from "./modules/audit-log/audit-log.routes";
import { startAuditLogStatsJob } from "./modules/audit-log/audit-log-stats.job";
import { startAuditLogRetentionJob } from "./modules/audit-log/audit-log-retention.job";
import type { AuditLogRepository } from "./modules/audit-log/audit-log.repository";
import { dashboardRouter } from "./modules/dashboard/dashboard.routes";
import { supportRouter } from "./modules/support/support.routes";
import { jobReportsRouter } from "./modules/job-reports/job-reports.routes";
import { supportChatRouter } from "./modules/support-chat/support-chat.routes";
import { startJobPostExpiringNoticeJob } from "./modules/job-posts/job-post-expiring-notice.job";
import { startSubscriptionExpiringNoticeJob } from "./modules/subscriptions/subscription-expiring-notice.job";
import type { EmployerRepository } from "./modules/employers/employer.repository";
import { interviewsRouter } from "./modules/interviews/interviews.routes";
import { startInterviewReminderJob } from "./modules/interviews/interview-reminder.job";
import type { InterviewsRepository } from "./modules/interviews/interviews.repository";

import { errorHandler } from "./shared/middleware/errorHandler";
import { logger } from "./shared/logger";

const container = buildContainer();

const app = express();
// Sau gateway Nginx (AD-17 mục 7): lấy req.ip từ X-Forwarded-For, nhưng chỉ khi
// kết nối đến từ loopback/mạng nội bộ — gọi thẳng cổng 4000 từ ngoài không giả được IP.
app.set("trust proxy", ["loopback", "uniquelocal"]);

// Tạo httpServer + Socket.IO trước khi mount router để realtimeNotifier có mặt
// trong container ngay từ đầu (route vẫn thêm được vào `app` sau đó). Socket.IO
// lỗi thì chỉ mất realtime, không được kéo sập REST API.
const server = createServer(app);
let io: SocketIOServer | null = null;
try {
  io = setupSocketIo(server, container);
} catch (error) {
  logger.error("Socket.IO khởi tạo thất bại, notification/chat realtime sẽ không hoạt động", { error });
}
registerRealtime(container, io);

// credentials: cho trình duyệt gửi cookie refresh token (AD-36) khi web chạy khác cổng lúc dev.
app.use(cors({ origin: config.CORS_ORIGIN, credentials: true }));
app.use(express.json());

// Chấm lại theo ứng viên (AD-27): đăng ký trước mọi router vì candidateService,
// candidateCvImportService, skillsService, educationCatalogService nhận candidateRescoreMarker.
registerLiveRescore(container);

app.use("/api", healthRouter(container));
app.use("/api", authRouter(container));
app.use("/api", usersRouter(container));
app.use("/api", employersRouter(container));
app.use("/api", companiesRouter(container));
app.use("/api", catalogRouter(container));
app.use("/api", paymentsRouter(container));
app.use("/api", subscriptionsRouter(container));
app.use("/api", jobPostsRouter(container));
// Tăng hiển thị tin (AD-30): dùng jobQualityService do jobPostsRouter đăng ký, resolve lúc có request.
app.use("/api", jobPromotionsRouter(container));
app.use("/api", candidatesRouter(container));
// Mount trước cron bên dưới: skillsRouter/educationCatalogRouter là nơi đăng ký
// skillsRepository/skillEmbeddingService/universityRepository/majorRepository
// vào container (giống notificationsRouter).
app.use("/api", skillsRouter(container));
app.use("/api", educationCatalogRouter(container));
app.use("/api", cvRouter(container));
app.use("/api", savedJobsRouter(container));
app.use("/api", applicationsRouter(container));
// Lịch phỏng vấn (AD-16 M2). Đăng ký interviewsRepository/interviewsService mà
// applicationsService và dashboard dùng — cả hai resolve lúc có request.
app.use("/api", interviewsRouter(container));
// Sau skillsRouter: Job Matcher GĐ2 dùng skillEmbeddingService do router đó đăng ký.
app.use("/api", jobMatchingRouter(container));
// Sau jobMatchingRouter: dùng jobRecommendationService/candidateMatchProfileLoader do router đó đăng ký.
app.use("/api", candidateInsightsRouter(container));
// Sau jobMatchingRouter: dùng ruleJobMatcher/hybridJobMatcher/matchEmbeddingService/loader do router đó đăng ký.
app.use("/api", candidateOutreachRouter(container));
// Bảng điểm lưu sẵn (AD-24): dùng candidateOutreachService/candidateMatchProfileLoader, chưa có route riêng.
registerMatchScores(container);
// Job alert (AD-26 D7–D9): đăng ký jobScoredListener mà matchScoreService cần — trước khi
// startMatchScoreJob bên dưới resolve service đó; notificationsService resolve lúc dùng.
app.use("/api", jobAlertsRouter(container));
// Tự xử lý hồ sơ (AD-25): applicationsService và autoOutreachService cần autoReviewTrigger do
// hàm này đăng ký — resolve lúc có request hoặc lúc start job bên dưới.
app.use("/api", applicationAutomationRouter(container));

app.use("/api/conversations", messagingRoutes(container));

// Mount trước khi start outbox job bên dưới: notificationsRouter là nơi đăng ký
// notificationsService/outboxRepository vào container.
app.use("/api", notificationsRouter(container));
// auditLogService dùng chéo (AD-16) + GET /admin/activity — resolve lúc có
// request nên thứ tự mount không ảnh hưởng các module gọi nó.
app.use("/api", auditLogRouter(container));
// Chỉ đọc (AD-16); các service nó gọi resolve lúc có request.
app.use("/api", dashboardRouter(container));
// Thẻ "Hệ thống tự động" của Admin (0.6 bước 8): đọc dấu, tóm tắt lượt ở Redis, số hôm nay.
app.use("/api", automationStatusRouter(container));
// Nút "Chạy ngay" cho các lượt tự động (AD-34): chỉ bật khi DEMO_RUN_NOW_ENABLED=true. Gọi đúng
// hàm của các cron ở trên, resolve lúc bấm.
app.use("/api", automationRunNowRouter(container));
// Trang hỗ trợ bản A (AD-17) — công khai; notificationsService resolve lúc có request.
app.use("/api", supportRouter(container));
app.use("/api", jobReportsRouter(container));
// Chatbot hỗ trợ (AD-21) — sau jobMatchingRouter vì dùng embeddingProvider do router đó đăng ký.
app.use("/api", supportChatRouter(container));

app.use(errorHandler);

// Chạy chung process với Express (giống Socket.IO) — đúng nguyên tắc modular
// monolith, xem ARCHITECTURE_DECISIONS.md AD-6 mục 3.
startSubscriptionExpiryJob(container.resolve<CompanySubscriptionRepository>("companySubscriptionRepository"), logger);
// Hạ tin hết hạn + đóng tin của company đã hết quyền đăng (AD-6 mục 3, phần
// "auto-close khi hết gói" dời từ Phase 5 sang Phase 6).
startJobPostExpiryJob(
  container.resolve<JobPostRepository>("jobPostRepository"),
  container.resolve<SubscriptionsService>("subscriptionsService"),
  logger,
);
// Hạ lời mời ứng tuyển quá hạn / của tin không còn PUBLISHED (B3, AD-15).
startCandidateOutreachExpiryJob(
  container.resolve<CandidateOutreachRepository>("candidateOutreachRepository"),
  logger,
);
// Tự động mời theo tin (AD-23) — mỗi 15 phút, lưới an toàn cho các lối kích hoạt
// tức thì và nơi mời bù khi lời mời hết hạn. Resolve sau notificationsRouter vì
// autoOutreachService cần notificationsService.
startAutoOutreachJob({
  autoOutreachRepository: container.resolve<AutoOutreachRepository>("autoOutreachRepository"),
  autoOutreachRunStore: container.resolve<AutoOutreachRunStore>("autoOutreachRunStore"),
  autoOutreachService: container.resolve<AutoOutreachService>("autoOutreachService"),
  logger,
});
// Báo tin sắp hết hạn (3 ngày) và gói sắp hết hạn (7 ngày) — 08:00 giờ Việt
// Nam hằng ngày, mỗi đối tượng chỉ báo một lần nhờ Notification.dedupeKey (AD-16).
startJobPostExpiringNoticeJob({
  jobPostRepository: container.resolve<JobPostRepository>("jobPostRepository"),
  employerRepository: container.resolve<EmployerRepository>("employerRepository"),
  notificationsService: container.resolve<NotificationsService>("notificationsService"),
  logger,
});
startSubscriptionExpiringNoticeJob({
  companySubscriptionRepository: container.resolve<CompanySubscriptionRepository>("companySubscriptionRepository"),
  employerRepository: container.resolve<EmployerRepository>("employerRepository"),
  notificationsService: container.resolve<NotificationsService>("notificationsService"),
  logger,
});
// Nhắc lịch phỏng vấn ngày mai — 08:00 giờ Việt Nam (AD-16 D9).
startInterviewReminderJob({
  interviewsRepository: container.resolve<InterviewsRepository>("interviewsRepository"),
  notificationsService: container.resolve<NotificationsService>("notificationsService"),
  logger,
});
// Tự xử lý hồ sơ (AD-25): tự chuyển "Đang xem xét" và tự đóng "Tin đã đóng" lúc 08:30 giờ Việt
// Nam hằng ngày (sau lượt chấm điểm 03:30); nhắc hồ sơ tồn 08:00 thứ Hai. Resolve sau
// notificationsRouter và interviewsRouter vì service cần notificationsService, interviewsRepository.
startApplicationAutomationJob({
  applicationAutomationService: container.resolve<ApplicationAutomationService>("applicationAutomationService"),
  logger,
});
startStaleApplicationReminderJob({
  applicationAutomationService: container.resolve<ApplicationAutomationService>("applicationAutomationService"),
  logger,
});
// Job alert (AD-26 D8, D10): email gộp và nhắc thêm kỹ năng lúc 08:00 giờ Việt Nam. Resolve sau
// notificationsRouter vì service cần notificationsService, outboxRepository.
startJobAlertsJob({
  jobAlertService: container.resolve<JobAlertService>("jobAlertService"),
  logger,
});
// Gộp số nhật ký theo giờ cho biểu đồ của trang nhật ký (AD-20) — chạy bù khi
// khởi động, rồi phút 5 mỗi giờ.
startAuditLogStatsJob({
  auditLogRepository: container.resolve<AuditLogRepository>("auditLogRepository"),
  logger,
});
// Chuyển nhật ký cũ hơn AUDIT_RETENTION_DAYS sang bảng lưu trữ — 03:00 giờ Việt
// Nam, mỗi lần tối đa 50 lô (AD-20).
startAuditLogRetentionJob({
  auditLogRepository: container.resolve<AuditLogRepository>("auditLogRepository"),
  logger,
  retentionDays: config.AUDIT_RETENTION_DAYS,
});
// Bảng điểm lưu sẵn (AD-24) — 03:30 giờ Việt Nam: xoá điểm của tin hết hiển thị, chấm
// lại mọi tin đang hiển thị với một cache hồ sơ cho cả lượt, tối đa 45 phút.
startMatchScoreJob({
  matchScoreRepository: container.resolve<MatchScoreRepository>("matchScoreRepository"),
  matchScoreService: container.resolve<MatchScoreService>("matchScoreService"),
  matchScoreRunStore: container.resolve<MatchScoreRunStore>("matchScoreRunStore"),
  logger,
});
// Chấm lại theo ứng viên (0.6, AD-27) — cron 15 phút, lưới an toàn cho hẹn giờ chờ ngừng
// sửa 45 giây: hẹn giờ mất khi khởi động lại, vượt trần, lô lỗi, người vượt giới hạn embedding.
startLiveRescoreJob({
  liveRescoreService: container.resolve<LiveRescoreService>("liveRescoreService"),
  logger,
});
// Transactional Outbox cho email notification — quét mỗi phút (AD-8).
startOutboxJob(
  container.resolve<OutboxRepository>("outboxRepository"),
  container.resolve<EmailSender>("emailSender"),
  logger,
);

// Xác nhận bằng Gemini cho skill/trường/ngành "vùng xám" + backfill embedding
// skill — chạy lệch khỏi request để người dùng không phải chờ LLM.
startCatalogSuggestionQueueJob({
  skillsRepository: container.resolve<SkillsRepository>("skillsRepository"),
  skillEmbeddingService: container.resolve<SkillEmbeddingService>("skillEmbeddingService"),
  universityRepository: container.resolve<UniversityRepository>("universityRepository"),
  majorRepository: container.resolve<MajorRepository>("majorRepository"),
  catalogMatchVerifier: container.resolve<CatalogMatchVerifier>("catalogMatchVerifier"),
  candidateRescoreMarker: container.resolve<CandidateRescoreMarker>("candidateRescoreMarker"),
  logger,
});

server.listen(config.PORT, () => {
  logger.info(`Server listening on port ${config.PORT}`);
});
