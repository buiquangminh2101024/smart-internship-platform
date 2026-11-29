import { z } from "zod";

const promotionTypeEnum = z.enum(["FEATURED", "URGENT", "REFRESH"], { message: "Loại tăng hiển thị không hợp lệ" });

export const applyJobPromotionSchema = z.object({
  type: promotionTypeEnum,
});

// ─── Đợt 2 — Admin (bước 2.3) ───────────────────────────────────────────────

export const promotionTypeParamSchema = z.object({ type: promotionTypeEnum });

/** Giá một lượt 1.000đ – 10.000.000đ; số ngày 1–60 như hạn mức gói. */
export const updateJobPromotionProductSchema = z
  .object({
    unitPrice: z.number().int().min(1000).max(10_000_000).optional(),
    durationDays: z.number().int().min(1).max(60).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: "Cần ít nhất một trường để cập nhật" });

export const adminPromotionStatsQuerySchema = z.object({
  range: z
    .enum(["7", "30", "90"], { message: "range phải là 7, 30 hoặc 90" })
    .default("30")
    .transform((value) => Number(value) as 7 | 30 | 90),
});

// ─── Đợt 2 — mua lẻ (bước 2.2) ──────────────────────────────────────────────

export const promotionCheckoutSchema = z.object({
  type: promotionTypeEnum,
  quantity: z
    .number({ message: "Số lượt phải là số" })
    .int("Số lượt phải là số nguyên")
    .min(1, "Mua ít nhất 1 lượt")
    .max(20, "Mua tối đa 20 lượt mỗi lần"),
  provider: z.enum(["VNPAY", "MOMO", "SEPAY"]),
});

export const purchaseHistoryQuerySchema = z.object({
  cursor: z.string().optional(),
});

export type AdminPromotionStatsQuery = z.infer<typeof adminPromotionStatsQuerySchema>;
