import { z } from "zod";

export const checkoutSchema = z.object({
  planId: z.string().trim().min(1, "Plan is required"),
  provider: z.enum(["VNPAY", "MOMO", "SEPAY"]),
});

export const historyQuerySchema = z.object({
  cursor: z.string().optional(),
});

// AD-30 — hạn mức tăng hiển thị (bước 1.3): lượt 0–100, số ngày mỗi lượt 1–60.
const promotionQuotaFields = {
  featuredQuota: z.number().int().min(0).max(100).optional(),
  featuredDays: z.number().int().min(1).max(60).optional(),
  urgentQuota: z.number().int().min(0).max(100).optional(),
  urgentDays: z.number().int().min(1).max(60).optional(),
  refreshQuota: z.number().int().min(0).max(100).optional(),
};

export const createSubscriptionPlanSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  description: z.string().trim().min(1).optional(),
  jobPostQuota: z.number().int().positive(),
  durationDays: z.number().int().positive(),
  price: z.number().int().min(0),
  ...promotionQuotaFields,
});

export const updateSubscriptionPlanSchema = z.object({
  name: z.string().trim().min(1).optional(),
  description: z.string().trim().min(1).optional(),
  jobPostQuota: z.number().int().positive().optional(),
  durationDays: z.number().int().positive().optional(),
  price: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
  ...promotionQuotaFields,
});
