"use client";

import { useState } from "react";
import type { DashboardRange } from "@sip/shared-types";
import { useAdminPromotionStats } from "@/hooks/useJobPromotions";
import { formatDecimal, formatNumber, formatVnd, formatVnDate } from "@/lib/dashboard-format";
import { PROMOTION_TYPE_ICON, PROMOTION_TYPE_LABEL } from "@/lib/job-promotions";
import { AdminPanel, AdminPanelHead, SegmentedControl } from "@/components/dashboard/admin/AdminPanel";
import { BlockError, BlockSkeleton } from "@/components/dashboard/BlockState";
import { Icon } from "@/components/ui/Icon";
import { StatCard } from "@/components/ui/StatCard";

// "Số liệu tăng hiển thị" ở /admin/subscription-plans (AD-30 đợt 2, F6b).

const RANGE_OPTIONS: { value: DashboardRange; label: string }[] = [
  { value: 7, label: "7 ngày" },
  { value: 30, label: "30 ngày" },
  { value: 90, label: "90 ngày" },
];

function formatPercent(rate: number | null): string {
  return rate === null ? "—" : `${formatDecimal(rate * 100)}%`;
}

export function PromotionStatsPanel() {
  const [range, setRange] = useState<DashboardRange>(30);
  const { data, isPending, isError, isFetching, refetch } = useAdminPromotionStats(range);

  let body: React.ReactNode;
  if (isPending) {
    body = <BlockSkeleton height={220} className="mx-4 mb-4 @xl:mx-5 @xl:mb-5" />;
  } else if (isError) {
    body = <BlockError what="số liệu tăng hiển thị" onRetry={() => void refetch()} retrying={isFetching} className="mx-4 mb-4 @xl:mx-5 @xl:mb-5" />;
  } else {
    const purchaseCount = data.byType.reduce((sum, item) => sum + item.purchaseCount, 0);
    const totalUsed = data.byType.reduce((sum, item) => sum + item.usedFromPlan + item.usedFromPurchase, 0);
    const before = data.featuredViewsPerDayBefore;
    const during = data.featuredViewsPerDayDuring;
    body = (
      <div className="grid gap-4 px-4 pb-4 @xl:px-5 @xl:pb-5">
        <p className="text-[13px] text-text-muted">
          Từ {formatVnDate(data.from)} đến {formatVnDate(data.to)}.
        </p>
        <div className="grid gap-3 @xl:grid-cols-2 @4xl:grid-cols-4">
          <StatCard label="Lượt đã dùng" icon="sparkles" value={formatNumber(totalUsed)} unit="lượt" hint="Cả lượt gói và lượt mua lẻ" />
          <StatCard
            label="Doanh thu mua lẻ"
            icon="wallet"
            value={formatVnd(data.totalRevenue)}
            hint={`${formatNumber(purchaseCount)} lần mua đã thanh toán`}
          />
          <StatCard
            label="Tỉ lệ bấm khối nổi bật"
            icon="mouse-pointer-click"
            value={formatPercent(data.featuredClickRate)}
            hint={`${formatNumber(data.featuredClicks)} lượt bấm / ${formatNumber(data.featuredImpressions)} lượt xuất hiện`}
          />
          <StatCard
            label="Đang tăng hiển thị"
            icon="star"
            value={formatNumber(data.activeFeaturedNow)}
            unit="tin nổi bật"
            hint={`${formatNumber(data.activeUrgentNow)} tin tuyển gấp, tính đến lúc này`}
          />
        </div>

        <div className="relative overflow-x-auto rounded-xl border border-border-subtle">
          <table className="w-full min-w-[640px] text-left text-sm">
            <caption className="sr-only">Lượt dùng và doanh thu theo loại</caption>
            <thead className="bg-surface-page text-text-muted">
              <tr>
                <th className="px-4 py-2.5 font-medium">Loại</th>
                <th className="px-4 py-2.5 text-right font-medium">Dùng từ gói</th>
                <th className="px-4 py-2.5 text-right font-medium">Dùng từ mua lẻ</th>
                <th className="px-4 py-2.5 text-right font-medium">Lần mua</th>
                <th className="px-4 py-2.5 text-right font-medium">Lượt đã bán</th>
                <th className="px-4 py-2.5 text-right font-medium">Doanh thu</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {data.byType.map((item) => (
                <tr key={item.type} className="border-t border-border-subtle">
                  <th scope="row" className="px-4 py-2.5 font-semibold text-text-strong">
                    <span className="inline-flex items-center gap-2">
                      <Icon name={PROMOTION_TYPE_ICON[item.type]} size={16} className="text-brand-600" />
                      {PROMOTION_TYPE_LABEL[item.type]}
                    </span>
                  </th>
                  <td className="px-4 py-2.5 text-right">{formatNumber(item.usedFromPlan)}</td>
                  <td className="px-4 py-2.5 text-right">{formatNumber(item.usedFromPurchase)}</td>
                  <td className="px-4 py-2.5 text-right">{formatNumber(item.purchaseCount)}</td>
                  <td className="px-4 py-2.5 text-right">{formatNumber(item.purchasedQuantity)}</td>
                  <td className="px-4 py-2.5 text-right">{formatVnd(item.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid gap-1 rounded-xl bg-surface-page px-4 py-3">
          <span className="text-sm font-semibold text-text-strong">Lượt xem mỗi ngày của tin, trước và trong khi nổi bật</span>
          {before !== null && during !== null ? (
            <span className="text-sm text-text-body tabular-nums">
              Trước: <strong className="text-text-strong">{formatDecimal(before)}</strong> lượt / ngày · Trong:{" "}
              <strong className="text-text-strong">{formatDecimal(during)}</strong> lượt / ngày
            </span>
          ) : (
            <span className="text-sm text-text-muted">Chưa có lần nổi bật nào đủ dữ liệu để so sánh trong khoảng này.</span>
          )}
          <span className="text-[13px] text-text-muted">Gộp mọi lần nổi bật bắt đầu trong khoảng đã chọn.</span>
        </div>
      </div>
    );
  }

  return (
    <AdminPanel labelledBy="promotion-stats-title">
      <AdminPanelHead
        id="promotion-stats-title"
        title="Số liệu tăng hiển thị"
        subtitle="Lượt dùng, doanh thu mua lẻ và hiệu quả khối Việc làm nổi bật."
        actions={<SegmentedControl label="Khoảng thời gian" options={RANGE_OPTIONS} value={range} onChange={setRange} />}
      />
      {body}
    </AdminPanel>
  );
}
