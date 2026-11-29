import type { JobPromotion, JobPromotionSource, JobPromotionType, Prisma, PrismaClient, SubscriptionPlan } from "@prisma/client";
import type { DailyCountsByKey, DailyPromotionCounts, PromotionUsage } from "./job-promotion.rules";

type Db = PrismaClient | Prisma.TransactionClient;

/** Cột của tin mà tăng hiển thị đọc. */
const PROMOTION_POST_SELECT = {
  id: true,
  companyId: true,
  title: true,
  status: true,
  publishedAt: true,
  expiresAt: true,
  listedAt: true,
  featuredUntil: true,
  urgentUntil: true,
  qualityBand: true,
} satisfies Prisma.JobPostSelect;

export type PromotionJobPost = Prisma.JobPostGetPayload<{ select: typeof PROMOTION_POST_SELECT }>;

export type JobPromotionWithEmployer = JobPromotion & { employer: { user: { email: string } } };

export type PromotionSubscription = {
  id: string;
  endDate: Date;
  plan: SubscriptionPlan;
  company: { name: string };
};

/** Ba cột tăng hiển thị của tin — module này chỉ ghi đúng ba cột này (PLAN Phần 2). */
export interface PromotionColumnsUpdate {
  featuredUntil?: Date;
  urgentUntil?: Date;
  listedAt?: Date;
}

// AD-30 — lượt tăng hiển thị. Đọc / ghi bảng job_promotions và ba cột
// featuredUntil / urgentUntil / listedAt của job_posts; không gọi JobPostsService.
export class JobPromotionRepository {
  private readonly prisma: PrismaClient;

  constructor({ prisma }: { prisma: PrismaClient }) {
    this.prisma = prisma;
  }

  findJobPost(id: string, db: Db = this.prisma): Promise<PromotionJobPost | null> {
    return db.jobPost.findUnique({ where: { id }, select: PROMOTION_POST_SELECT });
  }

  /**
   * Khoá dòng gói ACTIVE mới nhất của công ty tới hết transaction: mọi lần dùng lượt của
   * cùng công ty chạy lần lượt, nên hai lần bấm cùng lúc với 1 lượt còn lại chỉ một lần
   * thành công. Trả id gói; null = không có gói ACTIVE còn hạn.
   */
  async lockActiveSubscriptionId(companyId: string, tx: Prisma.TransactionClient): Promise<string | null> {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "company_subscriptions"
      WHERE "companyId" = ${companyId} AND "status" = 'ACTIVE' AND "endDate" > now()
      ORDER BY "createdAt" DESC
      LIMIT 1
      FOR UPDATE
    `;
    return rows[0]?.id ?? null;
  }

  /** Gói (kèm hạn mức của plan, tên công ty cho audit log) theo id. */
  findSubscription(id: string, db: Db = this.prisma): Promise<PromotionSubscription | null> {
    return db.companySubscription.findUnique({
      where: { id },
      select: { id: true, endDate: true, plan: true, company: { select: { name: true } } },
    });
  }

  /** Số lượt gói đã dùng theo loại của một kỳ gói (đếm dòng, không lưu counter). */
  async countPlanUsage(companySubscriptionId: string, db: Db = this.prisma): Promise<PromotionUsage> {
    const rows = await db.jobPromotion.groupBy({
      by: ["type"],
      where: { companySubscriptionId, source: "PLAN" },
      _count: { _all: true },
    });
    const usage: PromotionUsage = {};
    for (const row of rows) usage[row.type] = row._count._all;
    return usage;
  }

  /** Lần làm mới gần nhất của tin. */
  async findLastRefreshAt(jobPostId: string, db: Db = this.prisma): Promise<Date | null> {
    const row = await db.jobPromotion.findFirst({
      where: { jobPostId, type: "REFRESH" },
      orderBy: { startAt: "desc" },
      select: { startAt: true },
    });
    return row?.startAt ?? null;
  }

  create(
    data: {
      jobPostId: string;
      companyId: string;
      companySubscriptionId: string;
      employerId: string;
      type: JobPromotionType;
      source: JobPromotionSource;
      /** Đợt 2 — chỉ khi source = PURCHASE. */
      purchaseId: string | null;
      startAt: Date;
      endAt: Date | null;
    },
    tx: Prisma.TransactionClient,
  ): Promise<JobPromotionWithEmployer> {
    return tx.jobPromotion.create({ data, include: { employer: { select: { user: { select: { email: true } } } } } });
  }

  updateJobPostColumns(jobPostId: string, data: PromotionColumnsUpdate, tx: Prisma.TransactionClient): Promise<PromotionJobPost> {
    return tx.jobPost.update({ where: { id: jobPostId }, data, select: PROMOTION_POST_SELECT });
  }

  /** Lịch sử lượt của tin, mới nhất trước. */
  listForJobPost(jobPostId: string): Promise<JobPromotionWithEmployer[]> {
    return this.prisma.jobPromotion.findMany({
      where: { jobPostId },
      orderBy: [{ startAt: "desc" }, { id: "desc" }],
      include: { employer: { select: { user: { select: { email: true } } } } },
    });
  }

  /**
   * Số liệu theo ngày (giờ Việt Nam) của tin từ `fromDate`: lượt xem, lượt xuất hiện / bấm ở
   * khối nổi bật (job_post_daily_stats) và số hồ sơ nộp (applications.createdAt).
   */
  async findDailyCounts(jobPostId: string, fromDate: Date): Promise<DailyCountsByKey> {
    const [stats, applications] = await Promise.all([
      this.prisma.jobPostDailyStat.findMany({
        where: { jobPostId, date: { gte: fromDate } },
        select: { date: true, views: true, featuredImpressions: true, featuredClicks: true },
      }),
      this.prisma.$queryRaw<Array<{ day: Date; count: number }>>`
        SELECT ((a."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS "day", COUNT(*)::int AS "count"
        FROM "applications" a
        WHERE a."jobPostId" = ${jobPostId}
          AND ((a."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >= ${fromDate}::date
        GROUP BY 1
      `,
    ]);
    const daily = new Map<string, DailyPromotionCounts>();
    const entry = (key: string): DailyPromotionCounts => {
      let row = daily.get(key);
      if (!row) {
        row = { views: 0, applications: 0, featuredImpressions: 0, featuredClicks: 0 };
        daily.set(key, row);
      }
      return row;
    };
    for (const row of stats) {
      const target = entry(row.date.toISOString().slice(0, 10));
      target.views += row.views;
      target.featuredImpressions += row.featuredImpressions;
      target.featuredClicks += row.featuredClicks;
    }
    for (const row of applications) entry(row.day.toISOString().slice(0, 10)).applications += row.count;
    return daily;
  }
}
