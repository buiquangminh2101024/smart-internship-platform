// Chạy: node --import tsx --test tests/unit/job-promotions/job-promotion-admin.test.ts (từ apps/server)
// Giá lẻ và số liệu tổng cho Admin (AD-30 đợt 2, docs/06-backend/job-promotions/PLAN.md bước 2.3).
// Repository là bản giả — câu SQL thật kiểm trên Neon ở bước 2.5.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { JobPromotionProduct } from "@prisma/client";
import { JobPromotionAdminService } from "../../../src/modules/job-promotions/job-promotion-admin.service";
import type { JobPromotionAdminRepository } from "../../../src/modules/job-promotions/job-promotion-admin.repository";
import {
  aggregateFeaturedLift,
  rangeStartKey,
  vnDayStart,
  type DailyPromotionCounts,
} from "../../../src/modules/job-promotions/job-promotion.rules";
import { AppError } from "../../../src/shared/errors/AppError";

const logger = { info: () => {}, warn: () => {}, error: () => {}, debug: () => {} };

function views(entries: Record<string, number>): Map<string, DailyPromotionCounts> {
  return new Map(
    Object.entries(entries).map(([key, value]) => [key, { views: value, applications: 0, featuredImpressions: 0, featuredClicks: 0 }]),
  );
}

function product(type: JobPromotionProduct["type"], unitPrice: number, durationDays: number | null): JobPromotionProduct {
  return { type, unitPrice, durationDays, isActive: true, updatedAt: new Date("2026-11-30T00:00:00Z") };
}

function fakeRepository(overrides: Partial<JobPromotionAdminRepository> = {}) {
  const updates: unknown[] = [];
  const repository = {
    listProducts: async () => [product("REFRESH", 10000, null), product("FEATURED", 50000, 7), product("URGENT", 20000, 7)],
    findProduct: async (type: JobPromotionProduct["type"]) => product(type, 1, type === "REFRESH" ? null : 7),
    updateProduct: async (type: JobPromotionProduct["type"], data: Partial<JobPromotionProduct>) => {
      updates.push({ type, data });
      return { ...product(type, 1, null), ...data };
    },
    countUsageSince: async () => [],
    sumPurchaseRevenueSince: async () => [],
    sumFeaturedTraffic: async () => ({ impressions: 0, clicks: 0 }),
    findFeaturedWindowsSince: async () => [],
    findDailyViews: async () => new Map(),
    countActiveNow: async () => ({ featured: 0, urgent: 0 }),
    ...overrides,
  } as unknown as JobPromotionAdminRepository;
  return { repository, updates };
}

function service(repository: JobPromotionAdminRepository) {
  return new JobPromotionAdminService({ jobPromotionAdminRepository: repository, logger: logger as never });
}

test("rangeStartKey / vnDayStart: 7 ngày tính cả hôm nay, mốc 00:00 giờ Việt Nam", () => {
  const now = new Date("2026-11-30T20:00:00Z"); // 01/12 03:00 giờ VN
  assert.equal(rangeStartKey(7, now), "2026-11-25");
  assert.equal(vnDayStart("2026-11-25").toISOString(), "2026-11-24T17:00:00.000Z");
});

test("aggregateFeaturedLift: cộng lượt xem và số ngày của mọi lần rồi chia", () => {
  const now = new Date("2026-11-30T05:00:00Z");
  const result = aggregateFeaturedLift(
    [
      // Đăng 20/11, nổi bật 27/11 → 30/11: trước 7 ngày (20–26) = 14 lượt, trong 4 ngày (27–30) = 20 lượt.
      {
        publishedAt: new Date("2026-11-20T03:00:00Z"),
        startAt: new Date("2026-11-27T03:00:00Z"),
        endAt: new Date("2026-12-04T03:00:00Z"),
        daily: views({ "2026-11-20": 7, "2026-11-26": 7, "2026-11-27": 5, "2026-11-28": 5, "2026-11-29": 5, "2026-11-30": 5 }),
      },
      // Đăng 28/11, nổi bật 29/11: trước 1 ngày = 2 lượt, trong 2 ngày = 8 lượt.
      {
        publishedAt: new Date("2026-11-28T03:00:00Z"),
        startAt: new Date("2026-11-29T03:00:00Z"),
        endAt: new Date("2026-12-06T03:00:00Z"),
        daily: views({ "2026-11-28": 2, "2026-11-29": 4, "2026-11-30": 4 }),
      },
    ],
    now,
  );
  assert.deepEqual(result, { viewsPerDayBefore: 2, viewsPerDayDuring: 4.67 });
});

test("aggregateFeaturedLift: lần không có khoảng trước bị bỏ; không còn lần nào ⇒ null", () => {
  const now = new Date("2026-11-30T05:00:00Z");
  const sameDay = {
    publishedAt: new Date("2026-11-30T01:00:00Z"),
    startAt: new Date("2026-11-30T02:00:00Z"),
    endAt: new Date("2026-12-07T02:00:00Z"),
    daily: views({ "2026-11-30": 50 }),
  };
  assert.deepEqual(aggregateFeaturedLift([sameDay], now), { viewsPerDayBefore: null, viewsPerDayDuring: null });
  assert.deepEqual(aggregateFeaturedLift([], now), { viewsPerDayBefore: null, viewsPerDayDuring: null });
});

test("listProducts: đủ 3 loại theo thứ tự FEATURED, URGENT, REFRESH", async () => {
  const { repository } = fakeRepository();
  const result = await service(repository).listProducts();
  assert.deepEqual(
    result.map((item) => [item.type, item.unitPrice, item.durationDays]),
    [
      ["FEATURED", 50000, 7],
      ["URGENT", 20000, 7],
      ["REFRESH", 10000, null],
    ],
  );
});

test("updateProduct: làm mới không nhận số ngày ⇒ 400, không ghi", async () => {
  const { repository, updates } = fakeRepository();
  await assert.rejects(service(repository).updateProduct("REFRESH", { durationDays: 3 }), (error: unknown) => {
    assert.ok(error instanceof AppError);
    assert.equal(error.statusCode, 400);
    return true;
  });
  assert.equal(updates.length, 0);
});

test("updateProduct: loại chưa có trong catalog ⇒ 404", async () => {
  const { repository } = fakeRepository({ findProduct: async () => null });
  await assert.rejects(service(repository).updateProduct("FEATURED", { unitPrice: 60000 }), (error: unknown) => {
    assert.ok(error instanceof AppError);
    assert.equal(error.statusCode, 404);
    return true;
  });
});

test("updateProduct: ghi đúng trường gửi lên", async () => {
  const { repository, updates } = fakeRepository();
  const result = await service(repository).updateProduct("FEATURED", { unitPrice: 60000, isActive: false });
  assert.deepEqual(updates, [{ type: "FEATURED", data: { unitPrice: 60000, isActive: false } }]);
  assert.equal(result.unitPrice, 60000);
  assert.equal(result.isActive, false);
});

test("stats: gộp lượt theo nguồn, doanh thu lẻ, tỉ lệ bấm, số tin đang chạy", async () => {
  const now = new Date("2026-11-30T05:00:00Z");
  let usageFrom: Date | null = null;
  const { repository } = fakeRepository({
    countUsageSince: async (from: Date) => {
      usageFrom = from;
      return [
        { type: "FEATURED", source: "PLAN", count: 3 },
        { type: "FEATURED", source: "PURCHASE", count: 1 },
        { type: "REFRESH", source: "PLAN", count: 5 },
      ];
    },
    sumPurchaseRevenueSince: async () => [{ type: "FEATURED", purchaseCount: 2, quantity: 3, revenue: 150000 }],
    sumFeaturedTraffic: async () => ({ impressions: 400, clicks: 10 }),
    countActiveNow: async () => ({ featured: 2, urgent: 5 }),
  });
  const result = await service(repository).stats(7, now);

  assert.equal(usageFrom!.toISOString(), "2026-11-23T17:00:00.000Z");
  assert.equal(result.from, "2026-11-23T17:00:00.000Z");
  assert.deepEqual(result.byType[0], {
    type: "FEATURED",
    usedFromPlan: 3,
    usedFromPurchase: 1,
    purchaseCount: 2,
    purchasedQuantity: 3,
    revenue: 150000,
  });
  assert.deepEqual(result.byType[1], {
    type: "URGENT",
    usedFromPlan: 0,
    usedFromPurchase: 0,
    purchaseCount: 0,
    purchasedQuantity: 0,
    revenue: 0,
  });
  assert.equal(result.byType[2]!.usedFromPlan, 5);
  assert.equal(result.totalRevenue, 150000);
  assert.equal(result.featuredClickRate, 0.025);
  assert.equal(result.featuredViewsPerDayBefore, null);
  assert.equal(result.activeFeaturedNow, 2);
  assert.equal(result.activeUrgentNow, 5);
});

test("stats: chưa có lượt xuất hiện ⇒ tỉ lệ bấm null", async () => {
  const { repository } = fakeRepository();
  const result = await service(repository).stats(30, new Date("2026-11-30T05:00:00Z"));
  assert.equal(result.featuredClickRate, null);
  assert.equal(result.totalRevenue, 0);
  assert.equal(result.byType.length, 3);
});
