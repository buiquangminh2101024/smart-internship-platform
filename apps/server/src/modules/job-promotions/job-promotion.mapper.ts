import type { JobPostPromotionState, JobPromotionDto } from "@sip/shared-types";
import { activeUntil } from "../job-posts/job-post.mapper";
import type { JobPromotionWithEmployer, PromotionJobPost } from "./job-promotion.repository";
import { refreshAvailableAt } from "./job-promotion.rules";

export function toJobPromotionDto(promotion: JobPromotionWithEmployer): JobPromotionDto {
  return {
    id: promotion.id,
    jobPostId: promotion.jobPostId,
    type: promotion.type,
    source: promotion.source,
    startAt: promotion.startAt.toISOString(),
    endAt: promotion.endAt?.toISOString() ?? null,
    employerEmail: promotion.employer.user.email,
    createdAt: promotion.createdAt.toISOString(),
  };
}

/** Cột tăng hiển thị của tin; mốc nổi bật / tuyển gấp chỉ trả khi còn hiệu lực. */
export function toPromotionState(
  post: Pick<PromotionJobPost, "featuredUntil" | "urgentUntil" | "listedAt">,
  lastRefreshAt: Date | null,
  now: Date,
): JobPostPromotionState {
  return {
    featuredUntil: activeUntil(post.featuredUntil, now),
    urgentUntil: activeUntil(post.urgentUntil, now),
    listedAt: post.listedAt?.toISOString() ?? null,
    lastRefreshAt: lastRefreshAt?.toISOString() ?? null,
    refreshAvailableAt: refreshAvailableAt(lastRefreshAt, now)?.toISOString() ?? null,
  };
}
