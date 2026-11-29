import type { JobPromotionProduct, JobPromotionType } from "@prisma/client";
import type {
  AdminJobPromotionStatsDto,
  DashboardRange,
  JobPromotionProductDto,
  UpdateJobPromotionProductRequest,
} from "@sip/shared-types";
import { AppError } from "../../shared/errors/AppError";
import type { Logger } from "../../shared/logger";
import type { JobPromotionAdminRepository } from "./job-promotion-admin.repository";
import {
  BEFORE_STATS_MAX_DAYS,
  PROMOTION_TYPES,
  addDaysToKey,
  aggregateFeaturedLift,
  rangeStartKey,
  vnDayStart,
} from "./job-promotion.rules";

export function toJobPromotionProductDto(product: JobPromotionProduct): JobPromotionProductDto {
  return {
    type: product.type,
    unitPrice: product.unitPrice,
    durationDays: product.durationDays,
    isActive: product.isActive,
    updatedAt: product.updatedAt.toISOString(),
  };
}

/**
 * AD-30 đợt 2 — giá lẻ và số liệu tổng cho Admin (bước 2.3). Catalog có đúng một dòng
 * mỗi loại, seed trong migration add_job_promotion_purchases: Admin chỉ sửa, không thêm
 * hay xoá. docs/06-backend/job-promotions/PLAN.md, Phần 4–5.
 */
export class JobPromotionAdminService {
  private readonly jobPromotionAdminRepository: JobPromotionAdminRepository;
  private readonly logger: Logger;

  constructor(deps: { jobPromotionAdminRepository: JobPromotionAdminRepository; logger: Logger }) {
    this.jobPromotionAdminRepository = deps.jobPromotionAdminRepository;
    this.logger = deps.logger;
  }

  /** Đủ 3 loại theo thứ tự cố định; thiếu dòng (DB chưa seed) thì bỏ qua loại đó. */
  async listProducts(): Promise<JobPromotionProductDto[]> {
    const products = await this.jobPromotionAdminRepository.listProducts();
    const byType = new Map(products.map((product) => [product.type, product]));
    return PROMOTION_TYPES.flatMap((type) => {
      const product = byType.get(type);
      return product ? [toJobPromotionProductDto(product)] : [];
    });
  }

  async updateProduct(type: JobPromotionType, input: UpdateJobPromotionProductRequest): Promise<JobPromotionProductDto> {
    if (type === "REFRESH" && input.durationDays !== undefined) {
      throw new AppError(400, "Làm mới không có số ngày hiệu lực.");
    }
    const existing = await this.jobPromotionAdminRepository.findProduct(type);
    if (!existing) throw new AppError(404, "Job promotion product not found");
    const updated = await this.jobPromotionAdminRepository.updateProduct(type, input);
    this.logger.info("Sửa giá lẻ tăng hiển thị", { type, ...input });
    return toJobPromotionProductDto(updated);
  }

  /** Số liệu `range` ngày gần nhất, tính cả hôm nay (giờ Việt Nam). */
  async stats(range: DashboardRange, now: Date = new Date()): Promise<AdminJobPromotionStatsDto> {
    const fromKey = rangeStartKey(range, now);
    const from = vnDayStart(fromKey);
    const fromDate = new Date(`${fromKey}T00:00:00Z`);

    const [usage, revenue, traffic, windows, active] = await Promise.all([
      this.jobPromotionAdminRepository.countUsageSince(from),
      this.jobPromotionAdminRepository.sumPurchaseRevenueSince(from),
      this.jobPromotionAdminRepository.sumFeaturedTraffic(fromDate),
      this.jobPromotionAdminRepository.findFeaturedWindowsSince(from),
      this.jobPromotionAdminRepository.countActiveNow(now),
    ]);

    // Khoảng "trước" của lần nổi bật sớm nhất có thể lùi tới 7 ngày trước `from`.
    const daily = await this.jobPromotionAdminRepository.findDailyViews(
      [...new Set(windows.map((item) => item.jobPostId))],
      new Date(`${addDaysToKey(fromKey, -BEFORE_STATS_MAX_DAYS)}T00:00:00Z`),
    );
    const lift = aggregateFeaturedLift(
      windows.map((item) => ({ ...item, daily: daily.get(item.jobPostId) ?? new Map() })),
      now,
    );

    const byType = PROMOTION_TYPES.map((type) => {
      const paid = revenue.find((row) => row.type === type);
      return {
        type,
        usedFromPlan: usage.find((row) => row.type === type && row.source === "PLAN")?.count ?? 0,
        usedFromPurchase: usage.find((row) => row.type === type && row.source === "PURCHASE")?.count ?? 0,
        purchaseCount: paid?.purchaseCount ?? 0,
        purchasedQuantity: paid?.quantity ?? 0,
        revenue: paid?.revenue ?? 0,
      };
    });

    return {
      range,
      from: from.toISOString(),
      to: now.toISOString(),
      byType,
      totalRevenue: byType.reduce((sum, item) => sum + item.revenue, 0),
      featuredImpressions: traffic.impressions,
      featuredClicks: traffic.clicks,
      featuredClickRate:
        traffic.impressions > 0 ? Math.round((traffic.clicks / traffic.impressions) * 10_000) / 10_000 : null,
      featuredViewsPerDayBefore: lift.viewsPerDayBefore,
      featuredViewsPerDayDuring: lift.viewsPerDayDuring,
      activeFeaturedNow: active.featured,
      activeUrgentNow: active.urgent,
    };
  }
}
