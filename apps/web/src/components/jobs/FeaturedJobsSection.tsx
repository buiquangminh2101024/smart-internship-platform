"use client";

import { useFeaturedJobs } from "@/hooks/useJobPromotions";
import { JOB_TYPE_LABEL, formatDeadline, formatSalary, isRecentlyPublished } from "@/lib/job-post-display";
import { isActiveUntil } from "@/lib/job-promotions";
import { Icon } from "@/components/ui/Icon";
import { JobCard } from "@/components/ui/JobCard";

export interface FeaturedJobsSectionProps {
  /** Trang chủ 6 tin, /jobs 3 tin (AD-30). */
  limit: number;
  /** /jobs: khối nổi bật chỉ theo thành phố / ngành đang lọc (Q2). */
  cityId?: string | undefined;
  industryId?: string | undefined;
  /** Bố cục đầu trang: trang chủ có khung riêng, /jobs nằm trong luồng trang. */
  variant: "home" | "jobs";
}

/**
 * Khối "Việc làm nổi bật" (AD-30, docs/05-frontend/phases/job-promotions/PLAN.md F2). Không có
 * tin, đang tải hoặc lỗi thì ẩn hẳn — không hiện khung trống. Link mang `?src=featured` để
 * server đếm lượt bấm từ khối.
 */
export function FeaturedJobsSection({ limit, cityId, industryId, variant }: FeaturedJobsSectionProps) {
  const { data } = useFeaturedJobs({
    limit,
    ...(cityId ? { cityId } : {}),
    ...(industryId ? { industryId } : {}),
  });
  const jobs = data ?? [];
  if (jobs.length === 0) return null;

  const heading = (
    <div className="flex items-center gap-2">
      <Icon name="star" size={variant === "home" ? 22 : 18} className="text-brand-600" />
      <h2
        className={
          variant === "home"
            ? "text-2xl font-extrabold tracking-tight text-text-strong sm:text-3xl"
            : "text-lg font-bold tracking-tight text-text-strong"
        }
      >
        Việc làm nổi bật
      </h2>
    </div>
  );

  const grid = (
    <div className={variant === "home" ? "grid gap-3 md:grid-cols-2 lg:grid-cols-3" : "grid gap-3 md:grid-cols-3"}>
      {jobs.map((job) => (
        <JobCard
          key={job.id}
          href={`/jobs/${job.id}?src=featured`}
          title={job.title}
          company={job.company.name}
          verified={job.company.isVerified}
          location={job.cityName ?? job.address ?? undefined}
          salary={formatSalary(job)}
          deadline={formatDeadline(job.expiresAt)}
          tags={[JOB_TYPE_LABEL[job.jobType], ...(job.industryName ? [job.industryName] : [])]}
          featured
          urgent={isActiveUntil(job.urgentUntil)}
          isNew={isRecentlyPublished(job.publishedAt)}
        />
      ))}
    </div>
  );

  if (variant === "home") {
    return (
      <section aria-label="Việc làm nổi bật" className="mx-auto grid w-full max-w-7xl gap-6 px-6 pt-16">
        {heading}
        {grid}
      </section>
    );
  }
  return (
    <section aria-label="Việc làm nổi bật" className="grid gap-3">
      {heading}
      {grid}
    </section>
  );
}
