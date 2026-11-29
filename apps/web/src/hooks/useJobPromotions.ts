"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  ApplyJobPromotionResponse,
  FeaturedJobPostsQuery,
  JobPost,
  JobPostPromotionsDto,
  JobPromotionBalanceDto,
  JobPromotionType,
} from "@sip/shared-types";
import { apiFetch, publicFetch } from "@/lib/api-client";
import { EMPLOYER_DASHBOARD_KEY } from "@/hooks/useEmployerDashboard";

// Tăng hiển thị tin (AD-30). docs/05-frontend/phases/job-promotions/PLAN.md, F1.

function featuredQueryString(query: FeaturedJobPostsQuery): string {
  const search = new URLSearchParams();
  if (query.cityId) search.set("cityId", query.cityId);
  if (query.industryId) search.set("industryId", query.industryId);
  if (query.limit) search.set("limit", String(query.limit));
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

/**
 * Khối "Việc làm nổi bật". Mỗi lần gọi ghi lượt xuất hiện ở server, nên không tự tải lại khi
 * focus cửa sổ và giữ kết quả 1 phút. Lỗi thì khối tự ẩn, không retry.
 */
export function useFeaturedJobs(query: FeaturedJobPostsQuery) {
  return useQuery({
    queryKey: ["featuredJobPosts", query.cityId ?? null, query.industryId ?? null, query.limit ?? null],
    queryFn: () => publicFetch<JobPost[]>(`/job-posts/featured${featuredQueryString(query)}`),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

/** GET /employers/company/promotions/balance — số dư lượt của gói đang dùng. */
export function usePromotionBalance() {
  return useQuery({
    queryKey: ["promotionBalance"],
    queryFn: () => apiFetch<JobPromotionBalanceDto>("employer", "/employers/company/promotions/balance"),
  });
}

/** GET /employer/job-posts/:id/promotions — trạng thái, lịch sử và thống kê từng lần dùng. */
export function useJobPromotionHistory(jobPostId: string, enabled = true) {
  return useQuery({
    queryKey: ["jobPostPromotions", jobPostId],
    queryFn: () => apiFetch<JobPostPromotionsDto>("employer", `/employer/job-posts/${jobPostId}/promotions`),
    enabled: enabled && !!jobPostId,
  });
}

/** POST /employer/job-posts/:id/promotions — xong thì làm mới số dư, chi tiết tin, danh sách tin. */
export function useApplyPromotion(jobPostId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (type: JobPromotionType) =>
      apiFetch<ApplyJobPromotionResponse>("employer", `/employer/job-posts/${jobPostId}/promotions`, {
        method: "POST",
        body: JSON.stringify({ type }),
      }),
    onSuccess: (result) => {
      queryClient.setQueryData(["promotionBalance"], result.balance);
      void queryClient.invalidateQueries({ queryKey: ["jobPostPromotions", jobPostId] });
      void queryClient.invalidateQueries({ queryKey: ["employerJobPost", jobPostId] });
      void queryClient.invalidateQueries({ queryKey: ["employerJobPosts"] });
      void queryClient.invalidateQueries({ queryKey: EMPLOYER_DASHBOARD_KEY });
    },
    onError: () => {
      // Lượt có thể đã đổi do người khác cùng công ty dùng.
      void queryClient.invalidateQueries({ queryKey: ["promotionBalance"] });
      void queryClient.invalidateQueries({ queryKey: ["jobPostPromotions", jobPostId] });
    },
  });
}
