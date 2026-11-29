import type { JobPromotionType, PrismaClient } from "@prisma/client";
import type {
  ApplyJobPromotionResponse,
  JobPostPromotionState,
  JobPostPromotionsDto,
  JobPromotionBalanceDto,
} from "@sip/shared-types";
import { AppError } from "../../shared/errors/AppError";
import type { Logger } from "../../shared/logger";
import type { AuditLogService } from "../audit-log/audit-log.service";
import type { EmployerIdentityCache } from "../employers/employer-identity-cache";
import type { JobQualityService } from "../job-posts/job-quality.service";
import type { CompanySubscriptionRepository } from "../subscriptions/company-subscription.repository";
import { toJobPromotionDto, toPromotionState } from "./job-promotion.mapper";
import type { JobPromotionPurchaseRepository } from "./job-promotion-purchase.repository";
import type { JobPromotionRepository, PromotionJobPost } from "./job-promotion.repository";
import {
  BEFORE_STATS_MAX_DAYS,
  DAY_MS,
  buildBalanceItems,
  nextPromotionSource,
  promotionEndAt,
  promotionRefusal,
  promotionWindowStats,
  type PromotionRefusal,
} from "./job-promotion.rules";

const REFUSAL_MESSAGES: Record<PromotionRefusal["code"], string> = {
  JOB_NOT_PUBLISHED: "Chỉ tin đang hiển thị mới dùng được lượt tăng hiển thị.",
  PROMOTION_ALREADY_ACTIVE: "Tin đang trong thời gian tăng hiển thị loại này.",
  REFRESH_TOO_SOON: "Tin vừa được làm mới. Mỗi tin chỉ làm mới được một lần trong 24 giờ.",
  QUALITY_TOO_LOW: "Tin chưa đủ điều kiện nổi bật.",
  PROMOTION_QUOTA_EXHAUSTED: "Đã dùng hết lượt trong gói và lượt mua thêm.",
};

const TYPE_VERB: Record<JobPromotionType, string> = {
  FEATURED: "đặt nổi bật",
  URGENT: "gắn tuyển gấp",
  REFRESH: "làm mới",
};

function refusalError(refusal: PromotionRefusal): AppError {
  return new AppError(409, REFUSAL_MESSAGES[refusal.code], refusal.code, refusal.data);
}

function formatVnDate(date: Date): string {
  // DD/MM/YYYY (06/12/2026) theo quy ước hiển thị ngày.
  return date.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" });
}

/**
 * AD-30 — tăng hiển thị tin (đợt 1: lượt theo gói). Mọi thành viên công ty dùng được
 * lượt (Q3). docs/06-backend/job-promotions/PLAN.md, bước 1.3 / 1.5.
 */
export class JobPromotionsService {
  private readonly prisma: PrismaClient;
  private readonly jobPromotionRepository: JobPromotionRepository;
  private readonly jobPromotionPurchaseRepository: JobPromotionPurchaseRepository;
  private readonly companySubscriptionRepository: CompanySubscriptionRepository;
  private readonly employerIdentityCache: EmployerIdentityCache;
  private readonly jobQualityService: JobQualityService;
  private readonly auditLogService: AuditLogService;
  private readonly logger: Logger;

  constructor(deps: {
    prisma: PrismaClient;
    jobPromotionRepository: JobPromotionRepository;
    jobPromotionPurchaseRepository: JobPromotionPurchaseRepository;
    companySubscriptionRepository: CompanySubscriptionRepository;
    employerIdentityCache: EmployerIdentityCache;
    jobQualityService: JobQualityService;
    auditLogService: AuditLogService;
    logger: Logger;
  }) {
    this.prisma = deps.prisma;
    this.jobPromotionRepository = deps.jobPromotionRepository;
    this.jobPromotionPurchaseRepository = deps.jobPromotionPurchaseRepository;
    this.companySubscriptionRepository = deps.companySubscriptionRepository;
    this.employerIdentityCache = deps.employerIdentityCache;
    this.jobQualityService = deps.jobQualityService;
    this.auditLogService = deps.auditLogService;
    this.logger = deps.logger;
  }

  async getBalanceForUser(userId: string): Promise<JobPromotionBalanceDto> {
    const { companyId } = await this.employerIdentityCache.require(userId);
    return this.getBalance(companyId);
  }

  /** Số dư của gói ACTIVE (lượt gói + lượt lẻ đã thanh toán); không có gói ⇒ mọi số bằng 0. */
  async getBalance(companyId: string): Promise<JobPromotionBalanceDto> {
    const subscription = await this.companySubscriptionRepository.findActiveByCompany(companyId);
    if (!subscription) {
      return { subscriptionId: null, planName: null, subscriptionEndsAt: null, items: buildBalanceItems(null, {}) };
    }
    const [usage, purchases] = await Promise.all([
      this.jobPromotionRepository.countPlanUsage(subscription.id),
      this.jobPromotionPurchaseRepository.listCredits(subscription.id),
    ]);
    return {
      subscriptionId: subscription.id,
      planName: subscription.plan.name,
      subscriptionEndsAt: subscription.endDate.toISOString(),
      items: buildBalanceItems(subscription.plan, usage, purchases),
    };
  }

  /**
   * Dùng một lượt cho tin. Kiểm điều kiện hai lần: trước transaction để báo lỗi sớm (và
   * chấm điểm tin chưa có điểm), rồi trong transaction sau khi khoá dòng gói — lần này
   * mới quyết định, nên hai lần bấm cùng lúc không vượt hạn mức hay chồng hiệu lực.
   */
  async apply(userId: string, jobPostId: string, type: JobPromotionType): Promise<ApplyJobPromotionResponse> {
    const { employerId, companyId } = await this.employerIdentityCache.require(userId);
    const post = await this.requireOwnPost(jobPostId, companyId);

    const lastRefreshAt = await this.jobPromotionRepository.findLastRefreshAt(jobPostId);
    const early = promotionRefusal(post, type, lastRefreshAt, new Date());
    if (early) throw refusalError(early);
    if (type === "FEATURED") await this.assertFeaturedQuality(post);

    const { promotion, updated } = await this.prisma.$transaction(async (tx) => {
      const subscriptionId = await this.jobPromotionRepository.lockActiveSubscriptionId(companyId, tx);
      const subscription = subscriptionId ? await this.jobPromotionRepository.findSubscription(subscriptionId, tx) : null;
      if (!subscription) throw refusalError({ code: "PROMOTION_QUOTA_EXHAUSTED" });

      const now = new Date();
      const fresh = await this.jobPromotionRepository.findJobPost(jobPostId, tx);
      if (!fresh || fresh.companyId !== companyId) throw new AppError(404, "Job post not found");
      const refusal = promotionRefusal(fresh, type, await this.jobPromotionRepository.findLastRefreshAt(jobPostId, tx), now);
      if (refusal) throw refusalError(refusal);

      // Lần mua cũng gắn với dòng gói đang khoá ⇒ đếm lượt lẻ ở đây cũng tuần tự.
      const usage = await this.jobPromotionRepository.countPlanUsage(subscription.id, tx);
      const purchases = await this.jobPromotionPurchaseRepository.listCredits(subscription.id, tx);
      const pick = nextPromotionSource(subscription.plan, type, usage, purchases);
      if (!pick) throw refusalError({ code: "PROMOTION_QUOTA_EXHAUSTED" });

      const endAt = promotionEndAt(pick.durationDays, now, subscription.endDate);
      const created = await this.jobPromotionRepository.create(
        {
          jobPostId,
          companyId,
          companySubscriptionId: subscription.id,
          employerId,
          type,
          source: pick.source,
          purchaseId: pick.purchaseId,
          startAt: now,
          endAt,
        },
        tx,
      );
      const columns =
        type === "FEATURED" ? { featuredUntil: endAt! } : type === "URGENT" ? { urgentUntil: endAt! } : { listedAt: now };
      const saved = await this.jobPromotionRepository.updateJobPostColumns(jobPostId, columns, tx);

      await this.auditLogService.record(
        {
          actorId: userId,
          actorRole: "EMPLOYER",
          action: "JOB_PROMOTION_APPLIED",
          entityType: "JobPost",
          entityId: jobPostId,
          summary:
            `${subscription.company.name} ${TYPE_VERB[type]} tin "${fresh.title}"` +
            (endAt ? ` đến ${formatVnDate(endAt)}` : "") +
            (pick.source === "PURCHASE" ? " (lượt mua lẻ)" : " (lượt trong gói)"),
          metadata: {
            type,
            source: pick.source,
            promotionId: created.id,
            companySubscriptionId: subscription.id,
            ...(pick.purchaseId ? { purchaseId: pick.purchaseId } : {}),
          },
        },
        tx,
      );
      return { promotion: created, updated: saved };
    });

    this.logger.info("Dùng lượt tăng hiển thị", { jobPostId, type, source: promotion.source });
    const [balance, refreshAt] = await Promise.all([
      this.getBalance(companyId),
      type === "REFRESH" ? Promise.resolve(promotion.startAt) : this.jobPromotionRepository.findLastRefreshAt(jobPostId),
    ]);
    return {
      promotion: toJobPromotionDto(promotion),
      jobPost: { id: jobPostId, ...toPromotionState(updated, refreshAt, new Date()) },
      balance,
    };
  }

  /** Lịch sử lượt của tin + so trước / trong (PLAN Phần 5, bước 1.5). */
  async getJobPostPromotions(userId: string, jobPostId: string): Promise<JobPostPromotionsDto> {
    const { companyId } = await this.employerIdentityCache.require(userId);
    const post = await this.requireOwnPost(jobPostId, companyId);
    const now = new Date();
    const promotions = await this.jobPromotionRepository.listForJobPost(jobPostId);
    const lastRefreshAt = promotions.find((item) => item.type === "REFRESH")?.startAt ?? null;
    const state: JobPostPromotionState = toPromotionState(post, lastRefreshAt, now);
    if (promotions.length === 0) return { jobPostId, ...state, items: [] };

    // Ngày sớm nhất cần: khoảng "trước" của lần dùng đầu tiên.
    const earliestStart = promotions[promotions.length - 1]!.startAt;
    const daily = await this.jobPromotionRepository.findDailyCounts(
      jobPostId,
      new Date(earliestStart.getTime() - (BEFORE_STATS_MAX_DAYS + 1) * DAY_MS),
    );
    return {
      jobPostId,
      ...state,
      items: promotions.map((item) => ({
        ...toJobPromotionDto(item),
        isActive: item.endAt !== null && item.endAt > now,
        ...promotionWindowStats(item, post.publishedAt, daily, now),
      })),
    };
  }

  private async requireOwnPost(jobPostId: string, companyId: string): Promise<PromotionJobPost> {
    const post = await this.jobPromotionRepository.findJobPost(jobPostId);
    // Tin công ty khác ⇒ 404 như các API Employer khác, không lộ tin tồn tại.
    if (!post || post.companyId !== companyId) throw new AppError(404, "Job post not found");
    return post;
  }

  /**
   * Nổi bật cần điểm chất lượng không ở vùng đề xuất từ chối (AD-29; cờ chặn luôn kéo về
   * vùng này). Tin hiển thị trước AD-29 chưa có điểm ⇒ chấm và lưu trước, ngoài transaction.
   */
  private async assertFeaturedQuality(post: PromotionJobPost): Promise<void> {
    let band = post.qualityBand;
    if (band === null) {
      const stored = await this.jobQualityService.scoreAndStore(post.id, { reason: "PROMOTION" });
      band = stored?.result.band ?? null;
    }
    if (band === "SUGGEST_REJECT") throw refusalError({ code: "QUALITY_TOO_LOW" });
  }
}
