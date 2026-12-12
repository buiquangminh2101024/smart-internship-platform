"use client";

import { useState } from "react";
import type { PaymentProvider, SubscriptionStatus } from "@sip/shared-types";
import { useSubscriptionHistory, useCheckout } from "@/hooks/useSubscription";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ToastViewport, type ToastData } from "@/components/ui/Toast";
import { PlanList } from "@/components/employer/PlanList";
import { SubscriptionStatusCard } from "@/components/employer/SubscriptionStatusCard";
import { PromotionBalanceCard } from "@/components/employer/PromotionBalanceCard";
import { PromotionPurchaseSection } from "@/components/employer/PromotionPurchaseSection";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Pagination } from "@/components/ui/Pagination";
import { useCursorPagination } from "@/hooks/useCursorPagination";
import { usePromotionBalance } from "@/hooks/useJobPromotions";
import { formatVnd, redirectToGateway } from "@/lib/payment-checkout";

let nextToastId = 0;

const STATUS_LABEL: Record<SubscriptionStatus, { label: string; tone: "success" | "warning" | "danger" | "neutral" }> = {
  ACTIVE: { label: "Đang hoạt động", tone: "success" },
  PENDING: { label: "Đang chờ thanh toán", tone: "warning" },
  EXPIRED: { label: "Đã hết hạn", tone: "neutral" },
  CANCELLED: { label: "Đã huỷ", tone: "danger" },
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("vi-VN");
}

export default function EmployerSubscriptionPage() {
  const checkout = useCheckout();
  const historyQuery = useSubscriptionHistory();
  const historyItems = historyQuery.data?.pages.flatMap((p) => p.items) ?? [];
  const {
    page: historyPage,
    pageCount: historyPageCount,
    pagedItems: pagedHistoryItems,
    goToPage: goToHistoryPage,
  } = useCursorPagination({
    items: historyItems,
    hasNextPage: Boolean(historyQuery.hasNextPage),
    isFetchingNextPage: historyQuery.isFetchingNextPage,
    fetchNextPage: () => historyQuery.fetchNextPage(),
    pageSize: 10,
  });
  const [checkingOutPlanId, setCheckingOutPlanId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastData[]>([]);
  // AD-30 đợt 2 — mua gói mới khi còn lượt mua lẻ chưa dùng: lượt lẻ hết cùng gói hiện tại.
  const { data: balance } = usePromotionBalance();
  const [pendingCheckout, setPendingCheckout] = useState<{ planId: string; provider: PaymentProvider } | null>(null);
  const unusedPurchased = (balance?.items ?? []).reduce((sum, item) => sum + Math.max(0, item.purchased - item.purchasedUsed), 0);

  function dismissToast(id: number) {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }

  function requestCheckout(planId: string, provider: PaymentProvider) {
    if (unusedPurchased > 0) {
      setPendingCheckout({ planId, provider });
      return;
    }
    void handleCheckout(planId, provider);
  }

  async function handleCheckout(planId: string, provider: PaymentProvider) {
    setPendingCheckout(null);
    setCheckingOutPlanId(planId);
    try {
      const result = await checkout.mutateAsync({ planId, provider });
      redirectToGateway(result);
    } catch (err) {
      // Không hiển thị message chi tiết (lỗi cổng thanh toán, cấu hình, v.v.)
      // cho khách hàng — chỉ log ra console để dev tự tra, còn UI luôn chung
      // chung để không lộ nội bộ hệ thống (xem momo-gateway-adapter.ts).
      console.error("Checkout failed", err);
      setToasts((prev) => [
        ...prev,
        { id: nextToastId++, tone: "danger", message: "Đã có lỗi xảy ra, vui lòng thử lại sau." },
      ]);
      setCheckingOutPlanId(null);
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-[1240px] gap-8 p-5 text-[15px] sm:p-7">
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />

      <div className="animate-fade-up grid gap-1.5">
        <Button as="a" href="/employer/profile" variant="link" className="w-fit">
          ← Quay lại hồ sơ
        </Button>
        <h1 className="text-3xl font-extrabold tracking-tight text-text-strong">Gói dịch vụ</h1>
        <p className="text-base text-text-muted">Mua gói đăng tin tuyển dụng hoặc mua thêm lượt tăng hiển thị.</p>
      </div>

      <SubscriptionStatusCard variant="full" />

      <PromotionBalanceCard />

      <PromotionPurchaseSection />

      <div className="grid gap-3">
        <h2 className="text-lg font-semibold text-text-strong">Chọn gói</h2>
        <PlanList onCheckout={requestCheckout} checkingOutPlanId={checkingOutPlanId} />
      </div>

      {historyItems.length > 0 ? (
        <div className="grid gap-3">
          <h2 className="text-lg font-semibold text-text-strong">Lịch sử mua gói</h2>
          <Card padding="none" className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-page text-text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Gói</th>
                  <th className="px-4 py-3 font-medium">Giá</th>
                  <th className="px-4 py-3 font-medium">Thời hạn</th>
                  <th className="px-4 py-3 font-medium">Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {pagedHistoryItems.map((item) => (
                  <tr key={item.id} className="border-t border-border-subtle">
                    <td className="px-4 py-3 text-text-strong">{item.plan.name}</td>
                    <td className="px-4 py-3">{formatVnd(item.plan.price)}</td>
                    <td className="px-4 py-3">
                      {formatDate(item.startDate)} — {formatDate(item.endDate)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={STATUS_LABEL[item.status].tone}>{STATUS_LABEL[item.status].label}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Pagination
            page={historyPage}
            pageCount={historyPageCount}
            onChange={(nextPage) => void goToHistoryPage(nextPage)}
            label="Phân trang lịch sử mua gói"
          />
        </div>
      ) : null}

      <ConfirmDialog
        isOpen={pendingCheckout !== null}
        title="Mua gói mới?"
        message={`Công ty còn ${unusedPurchased} lượt mua lẻ chưa dùng. Các lượt này sẽ mất cùng gói hiện tại khi gói mới được kích hoạt và không được hoàn tiền.`}
        confirmLabel="Tiếp tục mua gói"
        cancelLabel="Giữ gói hiện tại"
        onConfirm={() => {
          if (pendingCheckout) void handleCheckout(pendingCheckout.planId, pendingCheckout.provider);
        }}
        onCancel={() => setPendingCheckout(null)}
      />
    </div>
  );
}
