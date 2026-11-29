import type { JobPostStatus, JobPromotionSource, JobPromotionType } from "@prisma/client";
import type { JobPromotionBalanceItem, JobPromotionErrorCode, JobPromotionPeriodStats } from "@sip/shared-types";

// Quy tắc thuần của tăng hiển thị (AD-30) — không đọc DB, để test unit không cần
// repository giả. docs/06-backend/job-promotions/PLAN.md, Phần 3 "Tính số dư lượt".

/** Thứ tự cố định của số dư / giao diện. */
export const PROMOTION_TYPES: readonly JobPromotionType[] = ["FEATURED", "URGENT", "REFRESH"];

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;
/** Làm mới cách nhau ít nhất 24 giờ. */
export const REFRESH_COOLDOWN_MS = DAY_MS;
/** Khoảng "trong" của một lần làm mới khi tính thống kê. */
export const REFRESH_STATS_DAYS = 3;
/** Khoảng "trước" tối đa khi so sánh. */
export const BEFORE_STATS_MAX_DAYS = 7;

/** Cột hạn mức của gói (SubscriptionPlan). */
export interface PromotionPlanQuota {
  featuredQuota: number;
  featuredDays: number;
  urgentQuota: number;
  urgentDays: number;
  refreshQuota: number;
}

export type PromotionUsage = Partial<Record<JobPromotionType, number>>;

export function planTotalOf(plan: PromotionPlanQuota, type: JobPromotionType): number {
  switch (type) {
    case "FEATURED":
      return plan.featuredQuota;
    case "URGENT":
      return plan.urgentQuota;
    case "REFRESH":
      return plan.refreshQuota;
  }
}

/** Số ngày hiệu lực mỗi lượt của gói; làm mới không có. */
export function planDaysOf(plan: PromotionPlanQuota, type: JobPromotionType): number | null {
  switch (type) {
    case "FEATURED":
      return plan.featuredDays;
    case "URGENT":
      return plan.urgentDays;
    case "REFRESH":
      return null;
  }
}

/** Lượt lẻ của một lần mua ACTIVE (đợt 2). */
export interface PurchaseCredit {
  id: string;
  type: JobPromotionType;
  quantity: number;
  used: number;
  /** Chụp lúc mua; null với làm mới. */
  durationDays: number | null;
}

/** Nguồn của lượt kế tiếp; null = hết lượt. */
export interface PromotionSourcePick {
  source: JobPromotionSource;
  durationDays: number | null;
  /** Chỉ khi source = PURCHASE. */
  purchaseId: string | null;
}

/**
 * "Lấy nguồn kế tiếp" (PLAN Phần 3): lượt gói trước; hết thì lần mua lẻ ACTIVE cũ nhất
 * còn dư (`purchases` đã xếp cũ nhất trước), số ngày theo số đã chụp lúc mua.
 */
export function nextPromotionSource(
  plan: PromotionPlanQuota,
  type: JobPromotionType,
  usage: PromotionUsage,
  purchases: readonly PurchaseCredit[] = [],
): PromotionSourcePick | null {
  if ((usage[type] ?? 0) < planTotalOf(plan, type)) {
    return { source: "PLAN", durationDays: planDaysOf(plan, type), purchaseId: null };
  }
  const credit = purchases.find((item) => item.type === type && item.used < item.quantity);
  if (credit) return { source: "PURCHASE", durationDays: credit.durationDays, purchaseId: credit.id };
  return null;
}

/** Số dư từng loại; `plan` null = không có gói ACTIVE ⇒ mọi số bằng 0. */
export function buildBalanceItems(
  plan: PromotionPlanQuota | null,
  usage: PromotionUsage,
  purchases: readonly PurchaseCredit[] = [],
): JobPromotionBalanceItem[] {
  return PROMOTION_TYPES.map((type) => {
    const planTotal = plan ? planTotalOf(plan, type) : 0;
    const planUsed = usage[type] ?? 0;
    const own = plan ? purchases.filter((item) => item.type === type) : [];
    const purchased = own.reduce((sum, item) => sum + item.quantity, 0);
    // Một lần mua không thể dùng quá số lượt của nó; chặn để số dư không âm nếu dữ liệu lệch.
    const purchasedUsed = own.reduce((sum, item) => sum + Math.min(item.used, item.quantity), 0);
    const next = plan ? nextPromotionSource(plan, type, usage, purchases) : null;
    return {
      type,
      planTotal,
      planUsed,
      purchased,
      purchasedUsed,
      remaining: Math.max(0, planTotal - planUsed) + (purchased - purchasedUsed),
      nextDurationDays: next?.durationDays ?? null,
    };
  });
}

/** Kết thúc của lượt: `now + số ngày`, cắt về ngày hết gói. Làm mới không có. */
export function promotionEndAt(durationDays: number | null, now: Date, subscriptionEndsAt: Date): Date | null {
  if (durationDays === null) return null;
  const end = now.getTime() + durationDays * DAY_MS;
  return new Date(Math.min(end, subscriptionEndsAt.getTime()));
}

/** Tin cần cho kiểm điều kiện dùng lượt. */
export interface PromotionTarget {
  status: JobPostStatus;
  expiresAt: Date | null;
  featuredUntil: Date | null;
  urgentUntil: Date | null;
}

export interface PromotionRefusal {
  code: JobPromotionErrorCode;
  data?: Record<string, unknown>;
}

/**
 * Điều kiện theo tin (không gồm điểm chất lượng — cần chấm bất đồng bộ, service kiểm riêng).
 * Tin PUBLISHED đã quá `expiresAt` nhưng cron chưa hạ ⇒ coi như không còn hiển thị.
 */
export function promotionRefusal(
  post: PromotionTarget,
  type: JobPromotionType,
  lastRefreshAt: Date | null,
  now: Date,
): PromotionRefusal | null {
  if (post.status !== "PUBLISHED" || (post.expiresAt !== null && post.expiresAt <= now)) {
    return { code: "JOB_NOT_PUBLISHED" };
  }
  if (type === "FEATURED" && post.featuredUntil && post.featuredUntil > now) {
    return { code: "PROMOTION_ALREADY_ACTIVE", data: { activeUntil: post.featuredUntil.toISOString() } };
  }
  if (type === "URGENT" && post.urgentUntil && post.urgentUntil > now) {
    return { code: "PROMOTION_ALREADY_ACTIVE", data: { activeUntil: post.urgentUntil.toISOString() } };
  }
  if (type === "REFRESH" && lastRefreshAt) {
    const availableAt = refreshAvailableAt(lastRefreshAt, now);
    if (availableAt) return { code: "REFRESH_TOO_SOON", data: { availableAt: availableAt.toISOString() } };
  }
  return null;
}

/** Lúc làm mới lại được; null = được ngay (đúng mốc 24 giờ là được). */
export function refreshAvailableAt(lastRefreshAt: Date | null, now: Date): Date | null {
  if (!lastRefreshAt) return null;
  const at = new Date(lastRefreshAt.getTime() + REFRESH_COOLDOWN_MS);
  return at > now ? at : null;
}

// ─── Thống kê theo tin (PLAN Phần 5) ─────────────────────────────────────────

/** Múi giờ Việt Nam cố định UTC+7, không có giờ mùa hè. */
const VN_OFFSET_MS = 7 * HOUR_MS;

/** Ngày theo giờ Việt Nam, dạng `YYYY-MM-DD` (khớp cột `date` của job_post_daily_stats). */
export function vnDateKey(at: Date): string {
  return new Date(at.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);
}

/** Cộng `days` ngày vào khoá ngày. */
export function addDaysToKey(key: string, days: number): string {
  return new Date(Date.parse(`${key}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Số ngày từ `from` tới `to` (khoá ngày), có thể âm. */
export function daysBetweenKeys(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

export interface DailyPromotionCounts {
  views: number;
  applications: number;
  featuredImpressions: number;
  featuredClicks: number;
}

export type DailyCountsByKey = ReadonlyMap<string, DailyPromotionCounts>;

export interface PromotionWindowInput {
  type: JobPromotionType;
  startAt: Date;
  endAt: Date | null;
}

export interface PromotionWindowStats {
  before: JobPromotionPeriodStats | null;
  during: JobPromotionPeriodStats;
  featuredImpressions: number | null;
  featuredClicks: number | null;
  featuredClickRate: number | null;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Tổng trong các ngày [fromKey, toKey] (gồm cả hai đầu). */
function sumRange(daily: DailyCountsByKey, fromKey: string, toKey: string): RangeTotal {
  const total = { views: 0, applications: 0, featuredImpressions: 0, featuredClicks: 0, days: 0 };
  for (let key = fromKey; key <= toKey; key = addDaysToKey(key, 1)) {
    total.days += 1;
    const row = daily.get(key);
    if (!row) continue;
    total.views += row.views;
    total.applications += row.applications;
    total.featuredImpressions += row.featuredImpressions;
    total.featuredClicks += row.featuredClicks;
  }
  return total;
}

function perDay(total: { views: number; applications: number; days: number }): JobPromotionPeriodStats {
  const days = Math.max(1, total.days);
  return { days: total.days, viewsPerDay: round2(total.views / days), applicationsPerDay: round2(total.applications / days) };
}

/**
 * - *Trước:* `min(7, số ngày tin đã hiển thị trước ngày bắt đầu)` ngày liền trước ngày bắt đầu;
 *   0 ngày (đăng cùng ngày) ⇒ null.
 * - *Trong:* từ ngày bắt đầu tới ngày của `min(endAt, now)`; làm mới: 3 ngày kể từ ngày làm mới.
 * Ngày tính theo giờ Việt Nam; ngày chưa có dòng thống kê tính là 0.
 */
export function promotionWindowStats(
  promotion: PromotionWindowInput,
  publishedAt: Date | null,
  daily: DailyCountsByKey,
  now: Date,
): PromotionWindowStats {
  return windowStats(promotion, publishedAt, daily, now).stats;
}

// ─── Số liệu tổng cho Admin (PLAN Phần 5, đợt 2) ─────────────────────────────

export interface FeaturedLiftInput {
  startAt: Date;
  endAt: Date | null;
  publishedAt: Date | null;
  daily: DailyCountsByKey;
}

/**
 * Lượt xem trung bình mỗi ngày trước / trong lúc nổi bật, gộp mọi lần: cộng lượt xem
 * và số ngày của từng lần rồi chia (lần dài nặng hơn lần ngắn). Chỉ gộp các lần có
 * khoảng "trước" để hai con số so được với nhau; không lần nào có ⇒ null.
 */
export function aggregateFeaturedLift(
  items: readonly FeaturedLiftInput[],
  now: Date,
): { viewsPerDayBefore: number | null; viewsPerDayDuring: number | null } {
  let beforeViews = 0;
  let beforeDays = 0;
  let duringViews = 0;
  let duringDays = 0;
  for (const item of items) {
    const { beforeTotal, duringTotal } = windowStats(
      { type: "FEATURED", startAt: item.startAt, endAt: item.endAt },
      item.publishedAt,
      item.daily,
      now,
    );
    if (!beforeTotal) continue;
    beforeViews += beforeTotal.views;
    beforeDays += beforeTotal.days;
    duringViews += duringTotal.views;
    duringDays += duringTotal.days;
  }
  if (beforeDays === 0 || duringDays === 0) return { viewsPerDayBefore: null, viewsPerDayDuring: null };
  return { viewsPerDayBefore: round2(beforeViews / beforeDays), viewsPerDayDuring: round2(duringViews / duringDays) };
}

/** Ngày đầu của khoảng `range` ngày tính cả hôm nay (giờ Việt Nam), dạng khoá ngày. */
export function rangeStartKey(range: number, now: Date): string {
  return addDaysToKey(vnDateKey(now), -(range - 1));
}

/** 00:00 giờ Việt Nam của khoá ngày. */
export function vnDayStart(key: string): Date {
  return new Date(Date.parse(`${key}T00:00:00Z`) - VN_OFFSET_MS);
}

type RangeTotal = DailyPromotionCounts & { days: number };

function windowStats(
  promotion: PromotionWindowInput,
  publishedAt: Date | null,
  daily: DailyCountsByKey,
  now: Date,
): { stats: PromotionWindowStats; beforeTotal: RangeTotal | null; duringTotal: RangeTotal } {
  const startKey = vnDateKey(promotion.startAt);

  let beforeTotal: RangeTotal | null = null;
  if (publishedAt) {
    const shownDays = daysBetweenKeys(vnDateKey(publishedAt), startKey);
    const beforeDays = Math.min(BEFORE_STATS_MAX_DAYS, shownDays);
    if (beforeDays >= 1) {
      beforeTotal = sumRange(daily, addDaysToKey(startKey, -beforeDays), addDaysToKey(startKey, -1));
    }
  }

  const plannedEnd =
    promotion.type === "REFRESH" || promotion.endAt === null
      ? addDaysToKey(startKey, REFRESH_STATS_DAYS - 1)
      : vnDateKey(promotion.endAt);
  const nowKey = vnDateKey(now);
  const endKey = plannedEnd < nowKey ? plannedEnd : nowKey;
  const duringTotal = sumRange(daily, startKey, endKey < startKey ? startKey : endKey);

  const isFeatured = promotion.type === "FEATURED";
  const stats: PromotionWindowStats = {
    before: beforeTotal ? perDay(beforeTotal) : null,
    during: perDay(duringTotal),
    featuredImpressions: isFeatured ? duringTotal.featuredImpressions : null,
    featuredClicks: isFeatured ? duringTotal.featuredClicks : null,
    featuredClickRate:
      isFeatured && duringTotal.featuredImpressions > 0
        ? Math.round((duringTotal.featuredClicks / duringTotal.featuredImpressions) * 10_000) / 10_000
        : null,
  };
  return { stats, beforeTotal, duringTotal };
}
