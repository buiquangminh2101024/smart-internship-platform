"use client";

import { useCallback, useState } from "react";
import { useEmployerDashboardOverview } from "@/hooks/useEmployerDashboard";
import { useEmployerMe } from "@/hooks/useEmployerMe";
import { useCompanySubscription } from "@/hooks/useSubscription";
import { formatVnDate, formatVnTime } from "@/lib/dashboard-format";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { ToastViewport, type ToastData } from "@/components/ui/Toast";
import { BlockError } from "@/components/dashboard/BlockState";
import { DashButton } from "@/components/dashboard/DashButton";
import { EmployerSummaryCards, EmployerSummaryCardsSkeleton } from "@/components/dashboard/employer/EmployerSummaryCards";
import { ApplicationsTrendPanel } from "@/components/dashboard/employer/ApplicationsTrendPanel";
import { HiringProgressPanel } from "@/components/dashboard/employer/HiringProgressPanel";
import { SubscriptionReminder } from "@/components/dashboard/employer/SubscriptionReminder";
import { NotificationCenter } from "@/components/dashboard/NotificationCenter";

let toastIdCounter = 0;

function useToast() {
  const [toasts, setToasts] = useState<ToastData[]>([]);
  const push = useCallback((tone: ToastData["tone"], message: string) => {
    const id = ++toastIdCounter;
    setToasts((prev) => [...prev, { id, tone, message }]);
  }, []);
  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);
  return { toasts, push, dismiss };
}

/**
 * Tổng quan của Employer (docs/05-frontend/phases/dashboard-v2/PLAN.md):
 * dòng nhắc gói dịch vụ (chỉ khi cần) → 4 thẻ việc đang chờ (bấm sang trang quản lý) →
 * biểu đồ hồ sơ theo ngày → tiến độ tuyển theo tin (0.3, thay "Hiệu quả tin đang hiển thị",
 * docs/05-frontend/phases/hiring-progress/PLAN.md) → trung tâm thông báo.
 * Mỗi khối tải và báo lỗi độc lập.
 */
export default function EmployerDashboardPage() {
  const overview = useEmployerDashboardOverview();
  const { data: me } = useEmployerMe();
  const { data: subscriptionAccess } = useCompanySubscription();
  const { toasts, push, dismiss } = useToast();

  const companyName = overview.data?.company.name ?? me?.company?.name;
  const notVerified = overview.data !== undefined && overview.data.company.verificationStatus !== "VERIFIED";
  const quota = overview.data?.outreach.quota;
  const activeQuota = quota && quota.mode !== "BLOCKED" ? quota : null;
  const planBadgeLabel =
    subscriptionAccess?.mode === "SUBSCRIBED"
      ? (subscriptionAccess.subscription?.plan.name ?? "Gói đã kích hoạt")
      : subscriptionAccess?.mode === "TRIAL" || activeQuota?.mode === "TRIAL"
        ? "Gói dùng thử"
        : activeQuota
          ? "Gói đã kích hoạt"
          : "Cần kích hoạt";

  return (
    <div className="@container mx-auto grid w-full max-w-[1240px] grid-cols-1 content-start gap-7 p-5 text-[15px] text-text-body sm:p-7">
      <header className="animate-fade-up flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-bold tracking-wider text-brand-600 uppercase">Không gian nhà tuyển dụng</span>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-text-strong sm:text-4xl">Tổng quan</h1>
          <p className="mt-1.5 text-base text-text-muted">
            {companyName ?? "Công ty của bạn"}
            {overview.data ? (
              <>
                {" "}
                · cập nhật lúc{" "}
                <span className="font-mono text-sm">
                  {formatVnTime(overview.dataUpdatedAt)} ngày {formatVnDate(overview.dataUpdatedAt)}
                </span>
              </>
            ) : null}
          </p>
        </div>
        <DashButton href="/employer/jobs/new" icon="plus">
          Đăng tin mới
        </DashButton>
      </header>

      {overview.data && !notVerified ? <SubscriptionReminder quota={overview.data.outreach.quota} /> : null}

      {overview.isPending ? (
        <EmployerSummaryCardsSkeleton />
      ) : overview.isError ? (
        <BlockError what="số liệu tổng quan" onRetry={() => void overview.refetch()} retrying={overview.isFetching} minHeight={120} />
      ) : notVerified ? (
        <Card tone="warning" padding="md" className="flex flex-wrap items-center justify-between gap-4">
          <p className="inline-flex items-start gap-2 text-sm text-marigold-800">
            <Icon name="triangle-alert" size={18} className="mt-0.5 shrink-0" />
            Công ty của bạn chưa được xác minh. Hoàn tất hồ sơ công ty để đăng tin và nhận hồ sơ.
          </p>
          <Button as="a" href="/employer/profile" variant="secondary" size="sm">
            Xem hồ sơ công ty
          </Button>
        </Card>
      ) : (
        <EmployerSummaryCards overview={overview.data} />
      )}

      {/* Bento Grid 12 cols: 7 Left + 5 Right (đồng bộ employer-portal-showcase.html) */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="grid gap-6 lg:col-span-7">
          {overview.data && !notVerified ? <HiringProgressPanel /> : null}
          {notVerified ? null : <ApplicationsTrendPanel />}
        </div>

        <div className="grid gap-6 lg:col-span-5">
          {/* Dark Quota / Subscription Card */}
          <div className="grid gap-4 rounded-2xl bg-[#0d1117] p-6 text-white shadow-[0_12px_32px_-6px_rgba(13,17,23,0.2)]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold tracking-wider text-slate-400 uppercase">Hạn ngạch tuyển dụng</span>
              <span className="font-mono text-xs font-bold text-brand-300">
                {planBadgeLabel}
              </span>
            </div>

            {activeQuota ? (
              <div className="grid gap-2">
                <div className="flex justify-between text-sm text-slate-300">
                  <span>Lời mời ứng tuyển hôm nay</span>
                  <span className="font-mono font-bold text-white">
                    {activeQuota.usedToday} / {activeQuota.dailyQuota}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-brand-500 transition-all duration-700"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round((activeQuota.usedToday / Math.max(1, activeQuota.dailyQuota)) * 100),
                      )}%`,
                    }}
                  />
                </div>
                <p className="text-xs text-slate-400">
                  Còn {activeQuota.remainingToday} lượt mời ứng viên trong hôm nay.
                </p>
              </div>
            ) : (
              <p className="text-sm text-slate-300">
                Kích hoạt hoặc nâng cấp gói dịch vụ để đăng tin và gửi lời mời ứng tuyển.
              </p>
            )}

            <Button as="a" href="/employer/subscription" variant="primary" fullWidth iconAfter="arrow-right">
              Quản lý gói dịch vụ
            </Button>
          </div>

          <NotificationCenter area="employer" limit={5} notify={push} />
        </div>
      </div>

      <ToastViewport toasts={toasts} onDismiss={dismiss} />
    </div>
  );
}
