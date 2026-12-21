"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AdminSkillListResponse,
  AdminSkillMatchFilter,
  AdminSkillSort,
  BulkMergeSkillsRequest,
  BulkSkillResult,
  CatalogEntryStatus,
} from "@sip/shared-types";
import { apiFetch } from "@/lib/api-client";
import { ADMIN_DASHBOARD_KEY } from "@/hooks/useAdminDashboard";

/** Cỡ trang của `GET /admin/skills`, cũng là số mục tối đa mỗi lượt hàng loạt. */
export const ADMIN_SKILL_PAGE_SIZE = 10;

export const ADMIN_SKILLS_KEY = ["adminSkills"] as const;

export interface AdminSkillListParams {
  status: CatalogEntryStatus | "ALL";
  match?: AdminSkillMatchFilter | undefined;
  sort: AdminSkillSort;
  page: number;
}

export function useAdminSkills(params: AdminSkillListParams) {
  return useQuery({
    queryKey: [...ADMIN_SKILLS_KEY, params],
    queryFn: () => {
      const search = new URLSearchParams();
      if (params.status !== "ALL") search.set("status", params.status);
      if (params.match) search.set("match", params.match);
      search.set("sort", params.sort);
      search.set("page", String(params.page));
      return apiFetch<AdminSkillListResponse>("admin", `/admin/skills?${search.toString()}`);
    },
    // Đổi trang vẫn hiện trang cũ tới khi trang mới về, không nháy "Đang tải".
    placeholderData: keepPreviousData,
  });
}

export type BulkSkillAction =
  | { kind: "approve"; ids: string[] }
  | { kind: "reject"; ids: string[] }
  | { kind: "merge"; items: BulkMergeSkillsRequest["items"] };

/**
 * Ba thao tác hàng loạt (docs/06-backend/admin-skill-bulk/PLAN.md). Sau khi xong thì làm mới
 * danh sách, danh mục công khai (duyệt thêm mục, gộp / từ chối bớt mục) và số chờ duyệt trên
 * thanh bên (cùng query với dashboard Admin).
 */
export function useBulkSkillAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (action: BulkSkillAction) =>
      apiFetch<BulkSkillResult>("admin", `/admin/skills/bulk-${action.kind}`, {
        method: "POST",
        body: JSON.stringify(action.kind === "merge" ? { items: action.items } : { ids: action.ids }),
      }),
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ADMIN_SKILLS_KEY }),
        queryClient.invalidateQueries({ queryKey: ["catalog", "skills"] }),
        queryClient.invalidateQueries({ queryKey: ADMIN_DASHBOARD_KEY }),
      ]);
    },
  });
}
