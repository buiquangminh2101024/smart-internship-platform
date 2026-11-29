"use client";

import { usePromotionBalance } from "@/hooks/useJobPromotions";
import { formatVnDate } from "@/lib/dashboard-format";
import { PROMOTION_TYPE_ICON, PROMOTION_TYPE_LABEL } from "@/lib/job-promotions";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";

// Khối "Lượt tăng hiển thị" ở /employer/subscription (AD-30, docs/05-frontend/phases/job-promotions/PLAN.md F4a).
// Không có gói đang dùng thì không hiện (thẻ trạng thái gói phía trên đã nói rõ). Cột mua lẻ chỉ hiện
// khi có lượt mua lẻ (đợt 2); đợt 1 luôn ẩn.

export function PromotionBalanceCard() {
  const { data, isPending, isError } = usePromotionBalance();
  if (isPending || isError || data.subscriptionId === null) return null;
  const showPurchased = data.items.some((item) => item.purchased > 0);

  return (
    <section aria-labelledby="promotion-balance-title" className="grid gap-3">
      <div className="grid gap-0.5">
        <h2 id="promotion-balance-title" className="text-lg font-semibold text-text-strong">
          Lượt tăng hiển thị
        </h2>
        {data.subscriptionEndsAt ? (
          <p className="text-sm text-text-muted">
            Lượt của gói {data.planName} hết hạn cùng gói ngày {formatVnDate(data.subscriptionEndsAt)}. Dùng lượt ở trang chi tiết từng tin đang hiển thị.
          </p>
        ) : null}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {data.items.map((item) => (
          <Card key={item.type} padding="md" className="grid gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-text-strong">
              <Icon name={PROMOTION_TYPE_ICON[item.type]} size={16} className="text-brand-600" />
              {PROMOTION_TYPE_LABEL[item.type]}
            </span>
            <span className="text-text-body">
              Còn <span className="font-num text-2xl font-bold tabular-nums text-text-strong">{item.remaining}</span> lượt
            </span>
            <span className="text-[13px] text-text-muted">
              Trong gói đã dùng <span className="font-num tabular-nums">{item.planUsed}</span> /{" "}
              <span className="font-num tabular-nums">{item.planTotal}</span>
              {showPurchased ? (
                <>
                  {" "}
                  · mua lẻ đã dùng <span className="font-num tabular-nums">{item.purchasedUsed}</span> /{" "}
                  <span className="font-num tabular-nums">{item.purchased}</span>
                </>
              ) : null}
            </span>
          </Card>
        ))}
      </div>
    </section>
  );
}
