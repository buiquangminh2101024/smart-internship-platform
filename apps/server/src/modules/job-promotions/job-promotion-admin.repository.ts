import { Prisma, type JobPromotionProduct, type JobPromotionSource, type JobPromotionType, type PrismaClient } from "@prisma/client";
import type { DailyCountsByKey, DailyPromotionCounts } from "./job-promotion.rules";

export interface PromotionUsageRow {
  type: JobPromotionType;
  source: JobPromotionSource;
  count: number;
}

export interface PurchaseRevenueRow {
  type: JobPromotionType;
  purchaseCount: number;
  quantity: number;
  revenue: number;
}

export interface FeaturedWindowRow {
  jobPostId: string;
  startAt: Date;
  endAt: Date | null;
  publishedAt: Date | null;
}

// AD-30 đợt 2 — catalog giá lẻ và số liệu tổng cho Admin (bước 2.3). Chỉ đọc
// job_promotions / job_promotion_purchases / payments / job_post_daily_stats; ghi
// duy nhất bảng job_promotion_products.
export class JobPromotionAdminRepository {
  private readonly prisma: PrismaClient;

  constructor({ prisma }: { prisma: PrismaClient }) {
    this.prisma = prisma;
  }

  listProducts(): Promise<JobPromotionProduct[]> {
    return this.prisma.jobPromotionProduct.findMany();
  }

  findProduct(type: JobPromotionType): Promise<JobPromotionProduct | null> {
    return this.prisma.jobPromotionProduct.findUnique({ where: { type } });
  }

  updateProduct(
    type: JobPromotionType,
    data: { unitPrice?: number; durationDays?: number; isActive?: boolean },
  ): Promise<JobPromotionProduct> {
    return this.prisma.jobPromotionProduct.update({ where: { type }, data });
  }

  /** Số lượt đã dùng theo loại và nguồn, bắt đầu từ `from`. */
  async countUsageSince(from: Date): Promise<PromotionUsageRow[]> {
    const rows = await this.prisma.jobPromotion.groupBy({
      by: ["type", "source"],
      where: { startAt: { gte: from } },
      _count: { _all: true },
    });
    return rows.map((row) => ({ type: row.type, source: row.source, count: row._count._all }));
  }

  /**
   * Lần mua lẻ đã thanh toán theo loại: tiền lấy từ payments COMPLETED có
   * promotionPurchaseId, mốc thời gian là lúc payment chuyển COMPLETED (updatedAt) —
   * cùng cách tính doanh thu ở dashboard Admin.
   */
  sumPurchaseRevenueSince(from: Date): Promise<PurchaseRevenueRow[]> {
    return this.prisma.$queryRaw<PurchaseRevenueRow[]>(Prisma.sql`
      SELECT pp."type" AS "type",
             COUNT(*)::int AS "purchaseCount",
             COALESCE(SUM(pp."quantity"), 0)::int AS "quantity",
             COALESCE(SUM(p."amount"), 0)::float8 AS "revenue"
      FROM "payments" p
      JOIN "job_promotion_purchases" pp ON pp."id" = p."promotionPurchaseId"
      WHERE p."status" = 'COMPLETED' AND p."updatedAt" >= ${from}
      GROUP BY pp."type"
    `);
  }

  /** Tổng lượt xuất hiện / bấm của khối nổi bật từ ngày `fromDate` (giờ Việt Nam). */
  async sumFeaturedTraffic(fromDate: Date): Promise<{ impressions: number; clicks: number }> {
    const row = await this.prisma.jobPostDailyStat.aggregate({
      where: { date: { gte: fromDate } },
      _sum: { featuredImpressions: true, featuredClicks: true },
    });
    return { impressions: row._sum.featuredImpressions ?? 0, clicks: row._sum.featuredClicks ?? 0 };
  }

  /** Các lần nổi bật bắt đầu từ `from`, kèm ngày đăng của tin (để tính khoảng "trước"). */
  async findFeaturedWindowsSince(from: Date): Promise<FeaturedWindowRow[]> {
    const rows = await this.prisma.jobPromotion.findMany({
      where: { type: "FEATURED", startAt: { gte: from } },
      select: { jobPostId: true, startAt: true, endAt: true, jobPost: { select: { publishedAt: true } } },
    });
    return rows.map((row) => ({
      jobPostId: row.jobPostId,
      startAt: row.startAt,
      endAt: row.endAt,
      publishedAt: row.jobPost.publishedAt,
    }));
  }

  /** Lượt xem theo ngày của nhiều tin từ `fromDate` — Map jobPostId → (ngày → số liệu). */
  async findDailyViews(jobPostIds: string[], fromDate: Date): Promise<Map<string, DailyCountsByKey>> {
    const result = new Map<string, Map<string, DailyPromotionCounts>>();
    if (jobPostIds.length === 0) return result;
    const rows = await this.prisma.jobPostDailyStat.findMany({
      where: { jobPostId: { in: jobPostIds }, date: { gte: fromDate } },
      select: { jobPostId: true, date: true, views: true, featuredImpressions: true, featuredClicks: true },
    });
    for (const row of rows) {
      let daily = result.get(row.jobPostId);
      if (!daily) {
        daily = new Map();
        result.set(row.jobPostId, daily);
      }
      daily.set(row.date.toISOString().slice(0, 10), {
        views: row.views,
        applications: 0,
        featuredImpressions: row.featuredImpressions,
        featuredClicks: row.featuredClicks,
      });
    }
    return result;
  }

  /** Số tin đang nổi bật / tuyển gấp lúc này (tin còn hiển thị). */
  async countActiveNow(now: Date): Promise<{ featured: number; urgent: number }> {
    const visible: Prisma.JobPostWhereInput = { status: "PUBLISHED", OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] };
    const [featured, urgent] = await Promise.all([
      this.prisma.jobPost.count({ where: { ...visible, featuredUntil: { gt: now } } }),
      this.prisma.jobPost.count({ where: { ...visible, urgentUntil: { gt: now } } }),
    ]);
    return { featured, urgent };
  }
}
