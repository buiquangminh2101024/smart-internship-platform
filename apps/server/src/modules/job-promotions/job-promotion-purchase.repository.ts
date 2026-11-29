import type { JobPromotionPurchase, JobPromotionPurchaseStatus, JobPromotionType, Prisma, PrismaClient } from "@prisma/client";
import type { PurchaseCredit } from "./job-promotion.rules";

type Db = PrismaClient | Prisma.TransactionClient;

const PAGE_SIZE = 20;

export type PurchaseWithDetails = JobPromotionPurchase & {
  employer: { user: { email: string } };
  companySubscription: { endDate: Date; status: string };
  _count: { promotions: number };
};

const DETAILS_INCLUDE = {
  employer: { select: { user: { select: { email: true } } } },
  companySubscription: { select: { endDate: true, status: true } },
  _count: { select: { promotions: true } },
} satisfies Prisma.JobPromotionPurchaseInclude;

// AD-30 đợt 2 — lần mua lẻ lượt tăng hiển thị (bước 2.2). Chuyển trạng thái luôn có
// điều kiện trạng thái cũ (`updateMany where status = …`) để IPN gọi lại không đổi gì.
export class JobPromotionPurchaseRepository {
  private readonly prisma: PrismaClient;

  constructor({ prisma }: { prisma: PrismaClient }) {
    this.prisma = prisma;
  }

  create(
    data: {
      companyId: string;
      companySubscriptionId: string;
      employerId: string;
      type: JobPromotionType;
      quantity: number;
      unitPrice: number;
      durationDays: number | null;
      amount: number;
    },
    db: Db = this.prisma,
  ): Promise<JobPromotionPurchase> {
    return db.jobPromotionPurchase.create({ data: { ...data, status: "PENDING" } });
  }

  findById(id: string, db: Db = this.prisma): Promise<JobPromotionPurchase | null> {
    return db.jobPromotionPurchase.findUnique({ where: { id } });
  }

  /** Lần mua kèm tên công ty và trạng thái gói — cho kích hoạt, nhật ký, thông báo. */
  findWithContext(id: string, db: Db = this.prisma) {
    return db.jobPromotionPurchase.findUnique({
      where: { id },
      include: {
        company: { select: { name: true } },
        companySubscription: { select: { status: true, endDate: true } },
      },
    });
  }

  /** PENDING → `status`; trả true nếu đổi được (false = đã xử lý trước đó). */
  async transitionFromPending(
    id: string,
    status: Exclude<JobPromotionPurchaseStatus, "PENDING">,
    activatedAt: Date | null,
    db: Db = this.prisma,
  ): Promise<boolean> {
    const result = await db.jobPromotionPurchase.updateMany({
      where: { id, status: "PENDING" },
      data: { status, ...(activatedAt ? { activatedAt } : {}) },
    });
    return result.count > 0;
  }

  /**
   * Lượt lẻ còn dùng được của một kỳ gói: lần mua ACTIVE, cũ nhất trước (theo lúc kích
   * hoạt), kèm số lượt đã dùng.
   */
  async listCredits(companySubscriptionId: string, db: Db = this.prisma): Promise<PurchaseCredit[]> {
    const rows = await db.jobPromotionPurchase.findMany({
      where: { companySubscriptionId, status: "ACTIVE" },
      orderBy: [{ activatedAt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      select: { id: true, type: true, quantity: true, durationDays: true, _count: { select: { promotions: true } } },
    });
    return rows.map((row) => ({
      id: row.id,
      type: row.type,
      quantity: row.quantity,
      used: row._count.promotions,
      durationDays: row.durationDays,
    }));
  }

  /** Lịch sử mua của công ty, mới nhất trước, phân trang cursor theo id. */
  async listByCompany(
    companyId: string,
    cursor: string | undefined,
  ): Promise<{ items: PurchaseWithDetails[]; hasMore: boolean; nextCursor?: string }> {
    const rows = await this.prisma.jobPromotionPurchase.findMany({
      where: { companyId },
      include: DETAILS_INCLUDE,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: PAGE_SIZE + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    const hasMore = rows.length > PAGE_SIZE;
    const items = hasMore ? rows.slice(0, PAGE_SIZE) : rows;
    const nextCursor = hasMore ? items[items.length - 1]?.id : undefined;
    return { items, hasMore, ...(nextCursor ? { nextCursor } : {}) };
  }
}
