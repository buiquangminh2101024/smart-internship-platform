"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { RunNowOverview, RunNowStartRequest, RunNowStartResponse, RunNowTask } from "@sip/shared-types";
import { ApiError, apiFetch } from "@/lib/api-client";
import { ADMIN_DASHBOARD_KEY } from "./useAdminDashboard";

/*
 * Nút "Chạy ngay" (AD-34, chỉ môi trường demo). API trả 404 khi công tắc tắt ⇒ hook trả
 * `disabled` và khối không hiện. Lượt chạy nền: có lượt đang chạy hoặc còn thời gian chờ thì
 * hỏi lại mỗi 3 giây để thấy kết quả và số giây còn lại.
 */

const RUN_NOW_KEY = [...ADMIN_DASHBOARD_KEY, "run-now"] as const;
const BUSY_REFRESH_MS = 3_000;
const IDLE_REFRESH_MS = 30_000;

export function isRunNowDisabled(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

export function useRunNowOverview() {
  return useQuery({
    queryKey: RUN_NOW_KEY,
    queryFn: () => apiFetch<RunNowOverview>("admin", "/admin/automation/run-now"),
    retry: (count, error) => !isRunNowDisabled(error) && count < 2,
    refetchInterval: (query) => {
      if (isRunNowDisabled(query.state.error)) return false;
      const tasks = query.state.data?.tasks ?? [];
      return tasks.some((task) => task.running || task.cooldownSeconds > 0) ? BUSY_REFRESH_MS : IDLE_REFRESH_MS;
    },
    refetchIntervalInBackground: false,
  });
}

export function useStartRunNow() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ task, companyId }: { task: RunNowTask } & RunNowStartRequest) =>
      apiFetch<RunNowStartResponse>("admin", `/admin/automation/run-now/${task}`, {
        method: "POST",
        body: JSON.stringify(companyId ? { companyId } : {}),
      }),
    // Chạy xong hay bị chặn đều đọc lại trạng thái; kết quả lượt cũng làm đổi số của thẻ
    // "Hệ thống tự động" nên làm mới cả dashboard.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ADMIN_DASHBOARD_KEY }),
  });
}
