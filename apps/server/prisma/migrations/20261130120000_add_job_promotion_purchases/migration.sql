-- Tăng hiển thị tin — đợt 2: mua lẻ lượt (AD-30). Thêm enum
-- JobPromotionPurchaseStatus, bảng job_promotion_products (catalog giá lẻ, 1 dòng
-- mỗi loại) và job_promotion_purchases, cột job_promotions.purchaseId.
-- payments: companySubscriptionId bỏ NOT NULL (FK cũ giữ nguyên), thêm
-- promotionPurchaseId (unique) và CHECK đúng một trong hai cột có giá trị.
-- Mọi dòng payments hiện có đều có companySubscriptionId (cột đang NOT NULL) nên
-- CHECK không lỗi. Seed giá lẻ theo Q1 (chốt 2026-11-22).
-- docs/06-backend/job-promotions/PLAN.md (Bước 2.1)

-- CreateEnum
CREATE TYPE "JobPromotionPurchaseStatus" AS ENUM ('PENDING', 'ACTIVE', 'FAILED', 'CANCELLED');

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "promotionPurchaseId" TEXT,
ALTER COLUMN "companySubscriptionId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "job_promotions" ADD COLUMN     "purchaseId" TEXT;

-- CreateTable
CREATE TABLE "job_promotion_products" (
    "type" "JobPromotionType" NOT NULL,
    "unitPrice" INTEGER NOT NULL,
    "durationDays" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "job_promotion_products_pkey" PRIMARY KEY ("type")
);

-- CreateTable
CREATE TABLE "job_promotion_purchases" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "companySubscriptionId" TEXT NOT NULL,
    "employerId" TEXT NOT NULL,
    "type" "JobPromotionType" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" INTEGER NOT NULL,
    "durationDays" INTEGER,
    "amount" INTEGER NOT NULL,
    "status" "JobPromotionPurchaseStatus" NOT NULL DEFAULT 'PENDING',
    "activatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "job_promotion_purchases_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "job_promotion_purchases_companySubscriptionId_type_status_idx" ON "job_promotion_purchases"("companySubscriptionId", "type", "status");

-- CreateIndex
CREATE INDEX "job_promotion_purchases_companyId_createdAt_idx" ON "job_promotion_purchases"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "payments_promotionPurchaseId_key" ON "payments"("promotionPurchaseId");

-- CreateIndex
CREATE INDEX "job_promotions_purchaseId_idx" ON "job_promotions"("purchaseId");

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_promotionPurchaseId_fkey" FOREIGN KEY ("promotionPurchaseId") REFERENCES "job_promotion_purchases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_promotions" ADD CONSTRAINT "job_promotions_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "job_promotion_purchases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_promotion_purchases" ADD CONSTRAINT "job_promotion_purchases_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_promotion_purchases" ADD CONSTRAINT "job_promotion_purchases_companySubscriptionId_fkey" FOREIGN KEY ("companySubscriptionId") REFERENCES "company_subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_promotion_purchases" ADD CONSTRAINT "job_promotion_purchases_employerId_fkey" FOREIGN KEY ("employerId") REFERENCES "employers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Mỗi payment trả cho đúng một thứ: một kỳ gói hoặc một lần mua lẻ.
ALTER TABLE "payments" ADD CONSTRAINT "payments_target_check"
  CHECK (num_nonnulls("companySubscriptionId", "promotionPurchaseId") = 1);

-- Số lượt và giá phải dương (zod cũng kiểm, đây là lớp chặn cuối).
ALTER TABLE "job_promotion_purchases" ADD CONSTRAINT "job_promotion_purchases_amount_check"
  CHECK ("quantity" > 0 AND "unitPrice" >= 0 AND "amount" = "quantity" * "unitPrice");

-- Catalog giá lẻ (Q1): nổi bật 50.000đ / 7 ngày, tuyển gấp 20.000đ / 7 ngày, làm mới 10.000đ.
INSERT INTO "job_promotion_products" ("type", "unitPrice", "durationDays", "isActive", "updatedAt") VALUES
  ('FEATURED', 50000, 7, true, CURRENT_TIMESTAMP),
  ('URGENT', 20000, 7, true, CURRENT_TIMESTAMP),
  ('REFRESH', 10000, NULL, true, CURRENT_TIMESTAMP)
ON CONFLICT ("type") DO NOTHING;
