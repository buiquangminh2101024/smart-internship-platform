"use client";

import { useState } from "react";
import type { RunNowLastResult, RunNowOverview, RunNowTaskState } from "@sip/shared-types";
import { isRunNowDisabled, useRunNowOverview, useStartRunNow } from "@/hooks/useRunNow";
import { ApiError } from "@/lib/api-client";
import { formatDecimal, formatNumber, formatVnDate, formatVnDayMonth, formatVnTime } from "@/lib/dashboard-format";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Icon } from "@/components/ui/Icon";
import { BlockError } from "@/components/dashboard/BlockState";
import { DashButton } from "@/components/dashboard/DashButton";
import { AdminPanel, AdminPanelHead } from "./AdminPanel";

/*
 * Khối "Chạy ngay (môi trường demo)" dưới thẻ "Hệ thống tự động" (AD-34, demo-scenarios phần B).
 * Mỗi lượt một nút gọi đúng hàm của cron; có hộp xác nhận. Công tắc tắt (API 404) thì không hiện.
 */

const TITLE_ID = "admin-run-now-title";

type Notify = (tone: "success" | "danger" | "info", message: string) => void;

/** "14:30", hoặc "14:30 ngày 13/11" khi không phải hôm nay. */
function formatAt(iso: string): string {
  const time = formatVnTime(iso);
  return formatVnDate(iso) === formatVnDate(Date.now()) ? time : `${time} ngày ${formatVnDayMonth(iso)}`;
}

function formatDuration(ms: number): string {
  const seconds = ms / 1000;
  if (seconds < 10) return `${formatDecimal(seconds)} giây`;
  if (seconds < 120) return `${formatNumber(Math.round(seconds))} giây`;
  return `${formatNumber(Math.round(seconds / 60))} phút`;
}

const OUTCOME_VIEW: Record<RunNowLastResult["outcome"], { icon: string; className: string; prefix: string }> = {
  DONE: { icon: "circle-check", className: "text-success-700", prefix: "" },
  SKIPPED: { icon: "circle-minus", className: "text-text-muted", prefix: "Bỏ qua: " },
  FAILED: { icon: "circle-alert", className: "text-red-700", prefix: "Lỗi: " },
};

function LastResult({ result }: { result: RunNowLastResult }) {
  const view = OUTCOME_VIEW[result.outcome];
  return (
    <p className="flex items-start gap-1.5 text-[13px] text-text-body">
      <Icon name={view.icon} size={14} className={`mt-[3px] shrink-0 ${view.className}`} />
      <span>
        <span className="text-text-muted tabular-nums">
          {formatAt(result.finishedAt)}
          {result.companyName ? ` · ${result.companyName}` : ""} · {formatDuration(result.durationMs)}
        </span>{" "}
        {view.prefix}
        {result.summary}
      </span>
    </p>
  );
}

function TaskRow({
  task,
  companies,
  onRun,
  pending,
}: {
  task: RunNowTaskState;
  companies: RunNowOverview["companies"];
  onRun: (task: RunNowTaskState, company: { id: string; name: string } | null) => void;
  pending: boolean;
}) {
  const [companyId, setCompanyId] = useState("");
  const company = companies.find((item) => item.id === companyId) ?? null;
  const selectId = `run-now-company-${task.task}`;

  let buttonLabel = "Chạy ngay";
  if (task.running) buttonLabel = "Đang chạy";
  else if (task.cooldownSeconds > 0) buttonLabel = `Chờ ${formatNumber(task.cooldownSeconds)} giây`;
  const disabled =
    pending || task.running || task.cooldownSeconds > 0 || task.disabledReason !== null || (task.needsCompany && !company);

  return (
    <li className="flex flex-col gap-2 px-4 py-3 @xl:flex-row @xl:items-center @xl:gap-4 @xl:px-5">
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-text-strong">
          {task.label} <span className="text-[13px] font-normal text-text-muted">· theo lịch {task.schedule}</span>
        </p>
        {task.disabledReason ? (
          <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-text-muted">
            <Icon name="ban" size={14} className="shrink-0" />
            {task.disabledReason}.
          </p>
        ) : task.lastResult ? (
          <div className="mt-0.5">
            <LastResult result={task.lastResult} />
          </div>
        ) : (
          <p className="mt-0.5 text-[13px] text-text-muted">Chưa bấm lần nào trong 7 ngày qua.</p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {task.needsCompany ? (
          <>
            <label htmlFor={selectId} className="sr-only">
              Công ty cần chấm lại
            </label>
            <select
              id={selectId}
              value={companyId}
              onChange={(event) => setCompanyId(event.target.value)}
              className="h-8 max-w-[240px] rounded-lg border border-border-default bg-surface-card px-2 text-[13px] text-text-strong transition-colors hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
            >
              <option value="">Chọn công ty</option>
              {companies.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </>
        ) : null}
        <DashButton
          size="sm"
          variant="secondary"
          icon="play"
          loading={task.running}
          disabled={disabled}
          onClick={() => onRun(task, company)}
        >
          {buttonLabel}
        </DashButton>
      </div>
    </li>
  );
}

export function RunNowPanel({ notify }: { notify: Notify }) {
  const overview = useRunNowOverview();
  const start = useStartRunNow();
  const [confirm, setConfirm] = useState<{ task: RunNowTaskState; company: { id: string; name: string } | null } | null>(
    null,
  );

  // Công tắc tắt (404) hoặc đang tải lần đầu: không hiện gì, để dashboard bản chạy thật không đổi.
  if (overview.isPending || isRunNowDisabled(overview.error)) return null;
  if (overview.isError) {
    return (
      <BlockError
        what="các lượt chạy ngay"
        onRetry={() => void overview.refetch()}
        retrying={overview.isFetching}
        minHeight={120}
      />
    );
  }

  const run = () => {
    if (!confirm) return;
    const { task, company } = confirm;
    start.mutate(
      { task: task.task, ...(company ? { companyId: company.id } : {}) },
      {
        onSuccess: () => notify("success", `Đã bắt đầu "${task.label}". Kết quả hiện ở khối Chạy ngay khi xong.`),
        onError: (error) =>
          notify("danger", error instanceof ApiError ? error.message : "Không bắt đầu được lượt này, thử lại sau."),
        onSettled: () => setConfirm(null),
      },
    );
  };

  return (
    <AdminPanel labelledBy={TITLE_ID}>
      <AdminPanelHead
        id={TITLE_ID}
        title="Chạy ngay (môi trường demo)"
        subtitle="Chạy một lượt tự động ngay, không chờ tới giờ theo lịch. Mỗi lượt bấm lại được sau thời gian chờ."
      />
      <ul className="divide-y divide-border-subtle border-t border-border-subtle">
        {overview.data.tasks.map((task) => (
          <TaskRow
            key={task.task}
            task={task}
            companies={overview.data.companies}
            pending={start.isPending}
            onRun={(selected, company) => setConfirm({ task: selected, company })}
          />
        ))}
      </ul>
      <ConfirmDialog
        isOpen={confirm !== null}
        title={confirm ? `Chạy "${confirm.task.label}" ngay?` : ""}
        message={
          confirm
            ? `Lượt này chạy như khi hệ thống tự chạy theo lịch${
                confirm.company ? `, chỉ cho ${confirm.company.name}` : ""
              }: có thể gửi lời mời, đổi trạng thái hồ sơ và tạo thông báo thật cho người dùng. Lần bấm được ghi vào nhật ký hoạt động.`
            : ""
        }
        confirmLabel="Chạy ngay"
        cancelLabel="Huỷ"
        isConfirming={start.isPending}
        onConfirm={run}
        onCancel={() => setConfirm(null)}
      />
    </AdminPanel>
  );
}
