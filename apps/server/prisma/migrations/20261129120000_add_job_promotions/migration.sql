-- Tăng hiển thị tin — đợt 1: lượt theo gói (AD-30). Chỉ thêm mới: 2 enum, bảng
-- job_promotions, 5 cột hạn mức ở subscription_plans (mặc định 0 lượt / 7 ngày),
-- 3 cột cho phép null ở job_posts, 2 cột đếm ở job_post_daily_stats, 5 index.
-- Không đụng payments / company_subscriptions. Backfill: listedAt = publishedAt;
-- hạn mức cho 3 gói mẫu theo tên (Q1, Q6 — chốt 2026-11-29).
-- docs/06-backend/job-promotions/PLAN.md (Bước 1.1)

-- CreateEnum
CREATE TYPE "JobPromotionType" AS ENUM ('FEATURED', 'URGENT', 'REFRESH');

-- CreateEnum
CREATE TYPE "JobPromotionSource" AS ENUM ('PLAN', 'PURCHASE');

-- AlterTable
ALTER TABLE "subscription_plans" ADD COLUMN     "featuredDays" INTEGER NOT NULL DEFAULT 7,
ADD COLUMN     "featuredQuota" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "refreshQuota" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "urgentDays" INTEGER NOT NULL DEFAULT 7,
ADD COLUMN     "urgentQuota" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "job_posts" ADD COLUMN     "featuredUntil" TIMESTAMP(3),
ADD COLUMN     "listedAt" TIMESTAMP(3),
ADD COLUMN     "urgentUntil" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "job_post_daily_stats" ADD COLUMN     "featuredClicks" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "featuredImpressions" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "job_promotions" (
    "id" TEXT NOT NULL,
    "jobPostId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "companySubscriptionId" TEXT NOT NULL,
    "employerId" TEXT NOT NULL,
    "type" "JobPromotionType" NOT NULL,
    "source" "JobPromotionSource" NOT NULL,
    "startAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "job_promotions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "job_promotions_companySubscriptionId_type_source_idx" ON "job_promotions"("companySubscriptionId", "type", "source");

-- CreateIndex
CREATE INDEX "job_promotions_jobPostId_type_startAt_idx" ON "job_promotions"("jobPostId", "type", "startAt");

-- CreateIndex
CREATE INDEX "job_promotions_type_startAt_idx" ON "job_promotions"("type", "startAt");

-- CreateIndex
CREATE INDEX "job_posts_status_listedAt_idx" ON "job_posts"("status", "listedAt");

-- CreateIndex
CREATE INDEX "job_posts_status_featuredUntil_idx" ON "job_posts"("status", "featuredUntil");

-- AddForeignKey
ALTER TABLE "job_promotions" ADD CONSTRAINT "job_promotions_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "job_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_promotions" ADD CONSTRAINT "job_promotions_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_promotions" ADD CONSTRAINT "job_promotions_companySubscriptionId_fkey" FOREIGN KEY ("companySubscriptionId") REFERENCES "company_subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_promotions" ADD CONSTRAINT "job_promotions_employerId_fkey" FOREIGN KEY ("employerId") REFERENCES "employers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Backfill: tin đã từng đăng giữ nguyên thứ tự hiện tại của /jobs.
UPDATE "job_posts" SET "listedAt" = "publishedAt" WHERE "publishedAt" IS NOT NULL;

-- Hạn mức tăng hiển thị cho các gói mẫu (scripts/seed.ts). Gói khác giữ 0 lượt,
-- Admin sửa qua PATCH /subscription-plans/:id.
UPDATE "subscription_plans" SET "featuredQuota" = 0, "urgentQuota" = 1, "refreshQuota" = 3 WHERE "name" = 'Cơ bản';
UPDATE "subscription_plans" SET "featuredQuota" = 2, "urgentQuota" = 3, "refreshQuota" = 10 WHERE "name" = 'Tiêu chuẩn';
UPDATE "subscription_plans" SET "featuredQuota" = 5, "urgentQuota" = 5, "refreshQuota" = 20 WHERE "name" = 'Doanh nghiệp';
