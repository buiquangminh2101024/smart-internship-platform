// Chạy: node --import tsx --test tests/unit/job-promotions/job-promotion-rules.test.ts (từ apps/server)
// Quy tắc thuần của tăng hiển thị (AD-30, docs/06-backend/job-promotions/PLAN.md bước 1.7):
// số dư, nguồn lượt, ngày kết thúc, điều kiện theo tin, thống kê trước / trong.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildBalanceItems,
  nextPromotionSource,
  promotionEndAt,
  promotionRefusal,
  promotionWindowStats,
  refreshAvailableAt,
  vnDateKey,
  type DailyPromotionCounts,
  type PromotionPlanQuota,
  type PromotionTarget,
} from "../../../src/modules/job-promotions/job-promotion.rules";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const NOW = new Date("2026-12-01T03:00:00Z"); // 10:00 giờ Việt Nam

const PLAN: PromotionPlanQuota = { featuredQuota: 2, featuredDays: 7, urgentQuota: 3, urgentDays: 5, refreshQuota: 10 };

function post(overrides: Partial<PromotionTarget> = {}): PromotionTarget {
  return { status: "PUBLISHED", expiresAt: null, featuredUntil: null, urgentUntil: null, ...overrides };
}

// ─── Số dư và nguồn lượt ─────────────────────────────────────────────────────

test("số dư: đủ 3 loại theo thứ tự, còn lại = tổng − đã dùng, đợt 1 mua lẻ luôn 0", () => {
  const items = buildBalanceItems(PLAN, { FEATURED: 1, REFRESH: 10 });
  assert.deepEqual(
    items.map((item) => [item.type, item.planTotal, item.planUsed, item.remaining, item.nextDurationDays]),
    [
      ["FEATURED", 2, 1, 1, 7],
      ["URGENT", 3, 0, 3, 5],
      ["REFRESH", 10, 10, 0, null],
    ],
  );
  assert.ok(items.every((item) => item.purchased === 0 && item.purchasedUsed === 0));
});

test("số dư: không có gói ACTIVE (dùng thử / hết gói) ⇒ mọi số bằng 0", () => {
  const items = buildBalanceItems(null, {});
  assert.ok(items.every((item) => item.planTotal === 0 && item.remaining === 0 && item.nextDurationDays === null));
});

test("số dư: gói bị Admin hạ hạn mức dưới số đã dùng ⇒ còn lại 0, không âm", () => {
  const [featured] = buildBalanceItems({ ...PLAN, featuredQuota: 1 }, { FEATURED: 2 });
  assert.equal(featured!.remaining, 0);
});

test("nguồn kế tiếp: còn lượt gói ⇒ PLAN với số ngày theo gói; hết ⇒ null", () => {
  assert.deepEqual(nextPromotionSource(PLAN, "URGENT", { URGENT: 2 }), { source: "PLAN", durationDays: 5, purchaseId: null });
  assert.deepEqual(nextPromotionSource(PLAN, "REFRESH", {}), { source: "PLAN", durationDays: null, purchaseId: null });
  assert.equal(nextPromotionSource(PLAN, "FEATURED", { FEATURED: 2 }), null);
  assert.equal(nextPromotionSource({ ...PLAN, featuredQuota: 0 }, "FEATURED", {}), null);
});

test("ngày kết thúc: now + số ngày, cắt về ngày hết gói; làm mới không có", () => {
  const farEnd = new Date(NOW.getTime() + 30 * DAY);
  assert.equal(promotionEndAt(7, NOW, farEnd)!.getTime(), NOW.getTime() + 7 * DAY);
  const nearEnd = new Date(NOW.getTime() + 3 * DAY);
  assert.equal(promotionEndAt(7, NOW, nearEnd)!.getTime(), nearEnd.getTime());
  assert.equal(promotionEndAt(null, NOW, farEnd), null);
});

// ─── Điều kiện theo tin ──────────────────────────────────────────────────────

test("điều kiện: tin không PUBLISHED hoặc đã quá hạn (cron chưa hạ) ⇒ JOB_NOT_PUBLISHED", () => {
  for (const status of ["DRAFT", "PENDING", "EXPIRED", "CLOSED", "TAKEN_DOWN"] as const) {
    assert.equal(promotionRefusal(post({ status }), "FEATURED", null, NOW)?.code, "JOB_NOT_PUBLISHED");
  }
  assert.equal(promotionRefusal(post({ expiresAt: NOW }), "URGENT", null, NOW)?.code, "JOB_NOT_PUBLISHED");
  assert.equal(promotionRefusal(post({ expiresAt: new Date(NOW.getTime() + HOUR) }), "URGENT", null, NOW), null);
});

test("điều kiện: nổi bật / tuyển gấp đang còn hiệu lực ⇒ PROMOTION_ALREADY_ACTIVE; đã hết thì được bật lại", () => {
  const until = new Date(NOW.getTime() + DAY);
  const featured = promotionRefusal(post({ featuredUntil: until }), "FEATURED", null, NOW);
  assert.equal(featured?.code, "PROMOTION_ALREADY_ACTIVE");
  assert.equal(featured?.data?.activeUntil, until.toISOString());
  assert.equal(promotionRefusal(post({ urgentUntil: until }), "URGENT", null, NOW)?.code, "PROMOTION_ALREADY_ACTIVE");
  // Loại khác vẫn dùng được trong lúc một loại đang hiệu lực.
  assert.equal(promotionRefusal(post({ featuredUntil: until }), "URGENT", null, NOW), null);
  assert.equal(promotionRefusal(post({ featuredUntil: NOW }), "FEATURED", null, NOW), null);
});

test("điều kiện: làm mới < 24 giờ ⇒ REFRESH_TOO_SOON kèm availableAt; đúng mốc 24 giờ là được", () => {
  const last = new Date(NOW.getTime() - 23 * HOUR);
  const refusal = promotionRefusal(post(), "REFRESH", last, NOW);
  assert.equal(refusal?.code, "REFRESH_TOO_SOON");
  assert.equal(refusal?.data?.availableAt, new Date(last.getTime() + DAY).toISOString());
  assert.equal(promotionRefusal(post(), "REFRESH", new Date(NOW.getTime() - DAY), NOW), null);
  assert.equal(promotionRefusal(post(), "REFRESH", null, NOW), null);
  assert.equal(refreshAvailableAt(new Date(NOW.getTime() - DAY), NOW), null);
});

// ─── Thống kê trước / trong ──────────────────────────────────────────────────

function counts(views: number, applications = 0, featuredImpressions = 0, featuredClicks = 0): DailyPromotionCounts {
  return { views, applications, featuredImpressions, featuredClicks };
}

test("ngày Việt Nam: 17:00 UTC là ngày hôm sau ở Việt Nam", () => {
  assert.equal(vnDateKey(new Date("2026-11-30T16:59:00Z")), "2026-11-30");
  assert.equal(vnDateKey(new Date("2026-11-30T17:00:00Z")), "2026-12-01");
});

test("thống kê: trước = tối đa 7 ngày liền trước, trong = từ ngày bắt đầu tới hôm nay; nổi bật có tỉ lệ bấm", () => {
  const startAt = new Date("2026-11-28T03:00:00Z");
  const daily = new Map<string, DailyPromotionCounts>([
    ["2026-11-20", counts(100)], // ngoài khoảng "trước" 7 ngày
    ["2026-11-21", counts(7, 1)],
    ["2026-11-27", counts(7)],
    ["2026-11-28", counts(30, 2, 100, 5)],
    ["2026-11-30", counts(30, 1, 100, 5)],
  ]);
  const stats = promotionWindowStats(
    { type: "FEATURED", startAt, endAt: new Date(startAt.getTime() + 7 * DAY) },
    new Date("2026-11-01T03:00:00Z"),
    daily,
    NOW,
  );
  assert.deepEqual(stats.before, { days: 7, viewsPerDay: 2, applicationsPerDay: 0.14 });
  // 28/11 → 01/12 = 4 ngày (ngày chưa có dòng tính 0).
  assert.deepEqual(stats.during, { days: 4, viewsPerDay: 15, applicationsPerDay: 0.75 });
  assert.equal(stats.featuredImpressions, 200);
  assert.equal(stats.featuredClicks, 10);
  assert.equal(stats.featuredClickRate, 0.05);
});

test("thống kê: tin đăng cùng ngày với lúc dùng ⇒ không có \"trước\"; đăng hôm trước ⇒ 1 ngày", () => {
  const startAt = new Date("2026-12-01T02:00:00Z");
  const sameDay = promotionWindowStats({ type: "URGENT", startAt, endAt: null }, new Date("2026-12-01T01:00:00Z"), new Map(), NOW);
  assert.equal(sameDay.before, null);
  assert.equal(sameDay.featuredImpressions, null);
  assert.equal(sameDay.featuredClickRate, null);
  const dayBefore = promotionWindowStats({ type: "URGENT", startAt, endAt: null }, new Date("2026-11-30T10:00:00Z"), new Map(), NOW);
  assert.equal(dayBefore.before?.days, 1);
});

test("thống kê: làm mới tính 3 ngày kể từ ngày làm mới; nổi bật đã hết hạn dừng ở ngày kết thúc", () => {
  const refresh = promotionWindowStats(
    { type: "REFRESH", startAt: new Date("2026-11-20T03:00:00Z"), endAt: null },
    null,
    new Map([["2026-11-22", counts(9)], ["2026-11-23", counts(100)]]),
    NOW,
  );
  assert.deepEqual(refresh.during, { days: 3, viewsPerDay: 3, applicationsPerDay: 0 });
  assert.equal(refresh.before, null);

  const ended = promotionWindowStats(
    { type: "FEATURED", startAt: new Date("2026-11-20T03:00:00Z"), endAt: new Date("2026-11-21T03:00:00Z") },
    null,
    new Map([["2026-11-25", counts(50, 0, 50, 50)]]),
    NOW,
  );
  assert.equal(ended.during.days, 2);
  assert.equal(ended.featuredImpressions, 0);
  assert.equal(ended.featuredClickRate, null);
});

// ─── Đợt 2 — lượt mua lẻ (bước 2.2) ──────────────────────────────────────────

const CREDITS = [
  { id: "p-old", type: "FEATURED" as const, quantity: 2, used: 2, durationDays: 7 },
  { id: "p-mid", type: "FEATURED" as const, quantity: 3, used: 1, durationDays: 10 },
  { id: "p-new", type: "FEATURED" as const, quantity: 1, used: 0, durationDays: 14 },
  { id: "p-urgent", type: "URGENT" as const, quantity: 1, used: 0, durationDays: 7 },
];

test("nguồn kế tiếp: còn lượt gói ⇒ dùng gói trước, bỏ qua lượt lẻ", () => {
  assert.deepEqual(nextPromotionSource(PLAN, "FEATURED", { FEATURED: 1 }, CREDITS), {
    source: "PLAN",
    durationDays: 7,
    purchaseId: null,
  });
});

test("nguồn kế tiếp: hết lượt gói ⇒ lần mua cũ nhất còn dư, số ngày theo lần mua", () => {
  assert.deepEqual(nextPromotionSource(PLAN, "FEATURED", { FEATURED: 2 }, CREDITS), {
    source: "PURCHASE",
    durationDays: 10,
    purchaseId: "p-mid",
  });
  // Lượt lẻ loại khác không được dùng.
  assert.equal(nextPromotionSource(PLAN, "REFRESH", { REFRESH: 10 }, CREDITS), null);
});

test("số dư: cộng lượt lẻ vào remaining; không có gói ⇒ bỏ qua lượt lẻ", () => {
  const [featured, urgent] = buildBalanceItems(PLAN, { FEATURED: 2 }, CREDITS);
  assert.deepEqual(
    [featured!.planTotal, featured!.planUsed, featured!.purchased, featured!.purchasedUsed, featured!.remaining],
    [2, 2, 6, 3, 3],
  );
  assert.equal(featured!.nextDurationDays, 10);
  assert.deepEqual([urgent!.purchased, urgent!.remaining], [1, 4]);
  const [none] = buildBalanceItems(null, {}, CREDITS);
  assert.deepEqual([none!.purchased, none!.remaining], [0, 0]);
});
