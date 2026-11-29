"use client";

import { PromotionProductsPanel } from "@/components/admin/promotions/PromotionProductsPanel";
import { PromotionStatsPanel } from "@/components/admin/promotions/PromotionStatsPanel";
import { SubscriptionPlansPanel } from "@/components/admin/promotions/SubscriptionPlansPanel";

// Gói dịch vụ và tăng hiển thị (AD-30 đợt 2, docs/05-frontend/phases/job-promotions/PLAN.md F6b).
// Số dùng font chữ thường kèm tabular-nums như console Admin bản D (sip-ui).
export default function AdminSubscriptionPlansPage() {
  return (
    <div className="mx-auto grid w-full max-w-[1240px] gap-6 p-5 text-[15px] [--font-num:var(--font-sans)] sm:p-7">
      <div className="animate-fade-up grid gap-1">
        <h1 className="text-3xl font-extrabold tracking-tight text-text-strong">Gói dịch vụ</h1>
        <p className="text-base text-text-muted">
          Cấu hình gói, lượt tăng hiển thị trong gói và giá lượt mua lẻ. Theo dõi lượt dùng và doanh thu mua lẻ.
        </p>
      </div>
      <PromotionStatsPanel />
      <SubscriptionPlansPanel />
      <PromotionProductsPanel />
    </div>
  );
}
