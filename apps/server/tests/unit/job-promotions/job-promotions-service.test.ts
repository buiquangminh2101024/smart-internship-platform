// Chạy: node --import tsx --test tests/unit/job-promotions/job-promotions-service.test.ts (từ apps/server)
// JobPromotionsService (AD-30 đợt 1, docs/06-backend/job-promotions/PLAN.md bước 1.7): số dư,
// dùng lượt, điều kiện điểm chất lượng, lịch sử. Repository là bản giả; khoá dòng gói
// (SELECT … FOR UPDATE) không kiểm được ở đây — kiểm tay trên Neon ở bước 1.8.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { JobPromotionType, SubscriptionPlan } from "@prisma/client";
import { AppError } from "../../../src/shared/errors/AppError";
import type {
  JobPromotionWithEmployer,
  PromotionColumnsUpdate,
  PromotionJobPost,
} from "../../../src/modules/job-promotions/job-promotion.repository";
import { JobPromotionsService } from "../../../src/modules/job-promotions/job-promotions.service";

const DAY = 24 * 60 * 60 * 1000;
const TX = { tx: true };

const PLAN = {
  id: "plan-1",
  name: "Tiêu chuẩn",
  featuredQuota: 2,
  featuredDays: 7,
  urgentQuota: 3,
  urgentDays: 7,
  refreshQuota: 10,
} as unknown as SubscriptionPlan;

function makePost(overrides: Partial<PromotionJobPost> = {}): PromotionJobPost {
  return {
    id: "job-1",
    companyId: "co-1",
    title: "Thực tập sinh Frontend",
    status: "PUBLISHED",
    publishedAt: new Date(Date.now() - 10 * DAY),
    expiresAt: null,
    listedAt: new Date(Date.now() - 10 * DAY),
    featuredUntil: null,
    urgentUntil: null,
    qualityBand: "SUGGEST_APPROVE",
    ...overrides,
  };
}

function setup(options: {
  post?: PromotionJobPost | null;
  hasSubscription?: boolean;
  subscriptionEndsInDays?: number;
  usage?: Partial<Record<JobPromotionType, number>>;
  lastRefreshAt?: Date | null;
  scoredBand?: "SUGGEST_APPROVE" | "SUGGEST_REJECT" | null;
  purchases?: Array<{ id: string; type: JobPromotionType; quantity: number; used: number; durationDays: number | null }>;
} = {}) {
  const purchases = (options.purchases ?? []).map((item) => ({ ...item }));
  let post = options.post === undefined ? makePost() : options.post;
  const usage = { ...(options.usage ?? {}) };
  const endDate = new Date(Date.now() + (options.subscriptionEndsInDays ?? 30) * DAY);
  const hasSubscription = options.hasSubscription ?? true;
  const calls = {
    created: [] as Array<Record<string, unknown>>,
    columns: [] as PromotionColumnsUpdate[],
    audits: [] as Array<{ entry: Record<string, unknown>; tx: unknown }>,
    scored: [] as string[],
    locks: 0,
  };
  const subscription = { id: "sub-1", endDate, plan: PLAN, company: { name: "Mây Xanh" } };

  const jobPromotionRepository = {
    findJobPost: async () => post,
    lockActiveSubscriptionId: async (_companyId: string, tx: unknown) => {
      assert.equal(tx, TX);
      calls.locks++;
      return hasSubscription ? "sub-1" : null;
    },
    findSubscription: async () => subscription,
    countPlanUsage: async () => ({ ...usage }),
    findLastRefreshAt: async () => options.lastRefreshAt ?? null,
    create: async (data: Record<string, unknown>, tx: unknown) => {
      assert.equal(tx, TX);
      calls.created.push(data);
      const type = data.type as JobPromotionType;
      if (data.source === "PURCHASE") {
        const credit = purchases.find((item) => item.id === data.purchaseId);
        if (credit) credit.used++;
      } else {
        usage[type] = (usage[type] ?? 0) + 1;
      }
      return { ...data, id: "promo-1", createdAt: data.startAt, employer: { user: { email: "hr@mayxanh.vn" } } } as unknown as JobPromotionWithEmployer;
    },
    updateJobPostColumns: async (_id: string, data: PromotionColumnsUpdate) => {
      calls.columns.push(data);
      post = { ...post!, ...data };
      return post;
    },
    listForJobPost: async () => [],
    findDailyCounts: async () => new Map(),
  };

  const service = new JobPromotionsService({
    prisma: { $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(TX) } as never,
    jobPromotionRepository: jobPromotionRepository as never,
    jobPromotionPurchaseRepository: { listCredits: async () => purchases.map((item) => ({ ...item })) } as never,
    companySubscriptionRepository: {
      findActiveByCompany: async () => (hasSubscription ? { id: "sub-1", endDate, plan: PLAN } : null),
    } as never,
    employerIdentityCache: { require: async () => ({ userId: "u-1", employerId: "emp-1", companyId: "co-1" }) } as never,
    jobQualityService: {
      scoreAndStore: async (id: string) => {
        calls.scored.push(id);
        return options.scoredBand === undefined || options.scoredBand === null
          ? null
          : { result: { band: options.scoredBand } };
      },
    } as never,
    auditLogService: { record: async (entry: Record<string, unknown>, tx: unknown) => void calls.audits.push({ entry, tx }) } as never,
    logger: { info: () => {}, warn: () => {}, error: () => {} } as never,
  });
  return { service, calls, endDate };
}

async function rejectsWith(promise: Promise<unknown>, status: number, code?: string): Promise<void> {
  await assert.rejects(promise, (error: unknown) => {
    assert.ok(error instanceof AppError);
    assert.equal(error.statusCode, status);
    if (code) assert.equal(error.code, code);
    return true;
  });
}

test("số dư: gói ACTIVE ⇒ hạn mức theo gói trừ lượt đã dùng; kèm tên gói và ngày hết gói", async () => {
  const { service, endDate } = setup({ usage: { FEATURED: 1 } });
  const balance = await service.getBalanceForUser("u-1");
  assert.equal(balance.subscriptionId, "sub-1");
  assert.equal(balance.planName, "Tiêu chuẩn");
  assert.equal(balance.subscriptionEndsAt, endDate.toISOString());
  assert.deepEqual(
    balance.items.map((item) => [item.type, item.remaining]),
    [["FEATURED", 1], ["URGENT", 3], ["REFRESH", 10]],
  );
});

test("số dư: dùng thử / không gói ⇒ 0 lượt, dùng lượt bị từ chối PROMOTION_QUOTA_EXHAUSTED", async () => {
  const { service, calls } = setup({ hasSubscription: false });
  const balance = await service.getBalanceForUser("u-1");
  assert.equal(balance.subscriptionId, null);
  assert.ok(balance.items.every((item) => item.remaining === 0));
  await rejectsWith(service.apply("u-1", "job-1", "URGENT"), 409, "PROMOTION_QUOTA_EXHAUSTED");
  assert.equal(calls.created.length, 0);
});

test("dùng lượt nổi bật: ghi lần dùng nguồn PLAN, featuredUntil = now + 7 ngày, audit trong transaction", async () => {
  const { service, calls } = setup();
  const before = Date.now();
  const result = await service.apply("u-1", "job-1", "FEATURED");

  assert.equal(calls.locks, 1);
  assert.equal(calls.created.length, 1);
  const created = calls.created[0]!;
  assert.equal(created.source, "PLAN");
  assert.equal(created.companySubscriptionId, "sub-1");
  assert.equal(created.employerId, "emp-1");
  const endAt = (created.endAt as Date).getTime();
  assert.ok(endAt >= before + 7 * DAY && endAt <= Date.now() + 7 * DAY);
  assert.deepEqual(calls.columns, [{ featuredUntil: created.endAt }]);

  assert.equal(calls.audits.length, 1);
  assert.equal(calls.audits[0]!.tx, TX);
  assert.equal(calls.audits[0]!.entry.action, "JOB_PROMOTION_APPLIED");
  assert.match(String(calls.audits[0]!.entry.summary), /^Mây Xanh đặt nổi bật tin "Thực tập sinh Frontend" đến .+ \(lượt trong gói\)$/);

  assert.equal(result.promotion.employerEmail, "hr@mayxanh.vn");
  assert.equal(result.jobPost.featuredUntil, (created.endAt as Date).toISOString());
  assert.equal(result.balance.items[0]!.remaining, 1);
});

test("dùng lượt: thời hạn bị cắt về ngày hết gói", async () => {
  const { service, calls, endDate } = setup({ subscriptionEndsInDays: 2 });
  await service.apply("u-1", "job-1", "URGENT");
  assert.equal((calls.created[0]!.endAt as Date).getTime(), endDate.getTime());
  assert.deepEqual(calls.columns, [{ urgentUntil: endDate }]);
});

test("làm mới: listedAt = lúc làm mới, không có endAt; trả lúc làm mới lại được", async () => {
  const { service, calls } = setup();
  const result = await service.apply("u-1", "job-1", "REFRESH");
  assert.equal(calls.created[0]!.endAt, null);
  assert.deepEqual(calls.columns, [{ listedAt: calls.created[0]!.startAt }]);
  assert.equal(result.jobPost.lastRefreshAt, (calls.created[0]!.startAt as Date).toISOString());
  assert.ok(result.jobPost.refreshAvailableAt);
});

test("hết lượt gói ⇒ 409 PROMOTION_QUOTA_EXHAUSTED, không ghi gì", async () => {
  const { service, calls } = setup({ usage: { FEATURED: 2 } });
  await rejectsWith(service.apply("u-1", "job-1", "FEATURED"), 409, "PROMOTION_QUOTA_EXHAUSTED");
  assert.equal(calls.created.length, 0);
  assert.equal(calls.audits.length, 0);
});

test("tin của công ty khác hoặc không tồn tại ⇒ 404", async () => {
  await rejectsWith(setup({ post: makePost({ companyId: "co-2" }) }).service.apply("u-1", "job-1", "URGENT"), 404);
  await rejectsWith(setup({ post: null }).service.apply("u-1", "job-1", "URGENT"), 404);
  await rejectsWith(setup({ post: makePost({ companyId: "co-2" }) }).service.getJobPostPromotions("u-1", "job-1"), 404);
});

test("điều kiện theo tin: không PUBLISHED / đang hiệu lực / làm mới < 24 giờ ⇒ 409 đúng mã, trước khi khoá gói", async () => {
  const notPublished = setup({ post: makePost({ status: "PENDING" }) });
  await rejectsWith(notPublished.service.apply("u-1", "job-1", "URGENT"), 409, "JOB_NOT_PUBLISHED");
  assert.equal(notPublished.calls.locks, 0);

  const active = setup({ post: makePost({ urgentUntil: new Date(Date.now() + DAY) }) });
  await rejectsWith(active.service.apply("u-1", "job-1", "URGENT"), 409, "PROMOTION_ALREADY_ACTIVE");

  const tooSoon = setup({ lastRefreshAt: new Date(Date.now() - 2 * 60 * 60 * 1000) });
  await assert.rejects(tooSoon.service.apply("u-1", "job-1", "REFRESH"), (error: unknown) => {
    assert.ok(error instanceof AppError);
    assert.equal(error.code, "REFRESH_TOO_SOON");
    assert.equal(typeof error.data?.availableAt, "string");
    return true;
  });
});

test("nổi bật: vùng đề xuất từ chối ⇒ QUALITY_TOO_LOW; tuyển gấp / làm mới không xét điểm", async () => {
  const low = setup({ post: makePost({ qualityBand: "SUGGEST_REJECT" }) });
  await rejectsWith(low.service.apply("u-1", "job-1", "FEATURED"), 409, "QUALITY_TOO_LOW");
  assert.equal(low.calls.created.length, 0);
  await low.service.apply("u-1", "job-1", "URGENT");
  assert.equal(low.calls.created.length, 1);
});

test("nổi bật: tin chưa có điểm ⇒ chấm trước rồi xét (lý do PROMOTION)", async () => {
  const rejected = setup({ post: makePost({ qualityBand: null }), scoredBand: "SUGGEST_REJECT" });
  await rejectsWith(rejected.service.apply("u-1", "job-1", "FEATURED"), 409, "QUALITY_TOO_LOW");
  assert.deepEqual(rejected.calls.scored, ["job-1"]);

  const approved = setup({ post: makePost({ qualityBand: null }), scoredBand: "SUGGEST_APPROVE" });
  await approved.service.apply("u-1", "job-1", "FEATURED");
  assert.equal(approved.calls.created.length, 1);
});

test("lịch sử: tin chưa dùng lượt ⇒ danh sách rỗng kèm trạng thái hiện tại", async () => {
  const until = new Date(Date.now() + DAY);
  const { service } = setup({ post: makePost({ featuredUntil: until, urgentUntil: new Date(Date.now() - DAY) }) });
  const result = await service.getJobPostPromotions("u-1", "job-1");
  assert.deepEqual(result.items, []);
  assert.equal(result.featuredUntil, until.toISOString());
  assert.equal(result.urgentUntil, null);
  assert.equal(result.refreshAvailableAt, null);
});

// ─── Đợt 2 — lượt mua lẻ (bước 2.2) ──────────────────────────────────────────

test("hết lượt gói ⇒ dùng lượt lẻ cũ nhất: source PURCHASE, purchaseId, số ngày theo lần mua, audit ghi lượt mua lẻ", async () => {
  const { service, calls } = setup({
    usage: { URGENT: 3 },
    purchases: [
      { id: "p-1", type: "URGENT", quantity: 1, used: 1, durationDays: 7 },
      { id: "p-2", type: "URGENT", quantity: 2, used: 0, durationDays: 10 },
    ],
  });
  const result = await service.apply("u-1", "job-1", "URGENT");
  const created = calls.created[0]!;
  assert.equal(created.source, "PURCHASE");
  assert.equal(created.purchaseId, "p-2");
  assert.equal(
    Math.round(((created.endAt as Date).getTime() - (created.startAt as Date).getTime()) / DAY),
    10,
  );
  assert.match(String(calls.audits[0]!.entry.summary), /lượt mua lẻ/);
  assert.equal((calls.audits[0]!.entry.metadata as Record<string, unknown>).purchaseId, "p-2");
  const urgent = result.balance.items.find((item) => item.type === "URGENT")!;
  assert.deepEqual([urgent.purchased, urgent.purchasedUsed, urgent.remaining], [3, 2, 1]);
});

test("còn lượt gói ⇒ không đụng lượt lẻ (purchaseId null)", async () => {
  const { service, calls } = setup({ purchases: [{ id: "p-1", type: "FEATURED", quantity: 1, used: 0, durationDays: 7 }] });
  await service.apply("u-1", "job-1", "FEATURED");
  assert.equal(calls.created[0]!.source, "PLAN");
  assert.equal(calls.created[0]!.purchaseId, null);
});

test("hết cả lượt gói và lượt lẻ ⇒ 409 PROMOTION_QUOTA_EXHAUSTED", async () => {
  const { service, calls } = setup({
    usage: { URGENT: 3 },
    purchases: [{ id: "p-1", type: "URGENT", quantity: 1, used: 1, durationDays: 7 }],
  });
  await rejectsWith(service.apply("u-1", "job-1", "URGENT"), 409, "PROMOTION_QUOTA_EXHAUSTED");
  assert.equal(calls.created.length, 0);
});
