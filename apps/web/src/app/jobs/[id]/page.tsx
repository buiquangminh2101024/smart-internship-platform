"use client";

import { use, useState, useCallback } from "react";
import { usePublicJobPost } from "@/hooks/useJobPosts";
import { useSavedJobCheck, useSaveJob, useUnsaveJob } from "@/hooks/useSavedJobs";
import { useJobApplicationStatus } from "@/hooks/useApplications";
import { useCandidateJobMatch } from "@/hooks/useJobMatch";
import { useCheckJobReport } from "@/hooks/useJobReports";
import { JobMatchCard, JobMatchCardSkeleton } from "@/components/jobs/JobMatchCard";
import { JobPostContent, JobPostCompanyCard, JobPostHeaderCard } from "@/components/jobs/JobPostContent";
import { ReportJobModal } from "@/components/jobs/ReportJobModal";
import { SimilarJobsSection } from "@/components/jobs/SimilarJobsSection";
import { CandidateHomeHeader } from "@/components/marketing/CandidateHomeHeader";
import { SiteFooter } from "@/components/marketing/SiteFooter";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ToastViewport, type ToastData } from "@/components/ui/Toast";
import { useCandidateAuthStore } from "@/stores/auth-store";

let toastCounter = 0;

export default function PublicJobDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ src?: string | string[] }>;
}) {
  const { id } = use(params);
  // AD-30 — mở từ khối "Việc làm nổi bật" ⇒ server đếm thêm một lượt bấm.
  const { src } = use(searchParams);
  const { data: job, isLoading, isError } = usePublicJobPost(id, { fromFeatured: src === "featured" });

  // Chỉ CANDIDATE đăng nhập mới có thể lưu tin / báo cáo tin
  const user = useCandidateAuthStore((state) => state.user);
  const isLoggedIn = useCandidateAuthStore((state) => !!state.accessToken);
  const isCandidate = isLoggedIn && user?.role === "CANDIDATE";

  // Lấy trạng thái lưu từ backend — chỉ gọi khi là CANDIDATE.
  const { data: checkResult } = useSavedJobCheck(id, isCandidate);
  const saved = checkResult?.saved ?? false;

  // Kiểm tra xem ứng viên đã gửi báo cáo cho tin này chưa
  const { data: reportCheck } = useCheckJobReport(id, isCandidate);
  const hasPendingReport = reportCheck?.hasPendingReport ?? false;

  // Kiểm tra trạng thái đơn ứng tuyển hiện tại cho job này
  const { status: appStatus } = useJobApplicationStatus(id, isCandidate);

  // Mức độ phù hợp — chỉ CANDIDATE; lỗi thì ẩn thẻ, không chặn trang.
  const match = useCandidateJobMatch(id, isCandidate);

  const saveMutation = useSaveJob();
  const unsaveMutation = useUnsaveJob();
  const saving = saveMutation.isPending || unsaveMutation.isPending;

  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastData[]>([]);

  const pushToast = useCallback((tone: ToastData["tone"], message: string) => {
    const toastId = ++toastCounter;
    setToasts((prev) => [...prev, { id: toastId, tone, message }]);
  }, []);

  const dismissToast = useCallback((idToDismiss: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== idToDismiss));
  }, []);

  async function toggleSave() {
    if (!isCandidate) {
      window.location.href = "/login";
      return;
    }

    try {
      if (saved) {
        await unsaveMutation.mutateAsync(id);
      } else {
        await saveMutation.mutateAsync(id);
      }
    } catch {
      // Lỗi được phản ánh qua mutation state
    }
  }

  function handleReportClick() {
    if (!isLoggedIn || !isCandidate) {
      pushToast("info", "Vui lòng đăng nhập tài khoản Ứng viên để gửi báo cáo vi phạm.");
      return;
    }
    if (hasPendingReport) {
      pushToast("info", "Bạn đã gửi báo cáo cho tin tuyển dụng này và đang chờ Ban quản trị xử lý.");
      return;
    }
    setIsReportModalOpen(true);
  }

  // Xác định trạng thái nút ứng tuyển
  const applyHref = isCandidate ? `/jobs/${id}/apply` : "/login";
  const isApplied = appStatus !== undefined && appStatus !== "CANCELLED";
  const applyLabel = (() => {
    if (!isCandidate) return "Đăng nhập để ứng tuyển";
    switch (appStatus) {
      case "PENDING": return "Đang chờ duyệt";
      case "REVIEWING": return "Đang xem xét";
      case "SHORTLISTED": return "Đã vào danh sách";
      case "INTERVIEWING": return "Đang phỏng vấn";
      case "ACCEPTED": return "Đã được nhận";
      case "REJECTED": return "Đã bị từ chối";
      case "CANCELLED": return "Ứng tuyển lại";
      // Tin đã đóng không hiển thị lại được, nên không có lối nộp lại (F1, chốt 2026-11-12).
      case "JOB_CLOSED": return "Tin đã đóng";
      default: return "Ứng tuyển ngay";
    }
  })();

  return (
    <div className="flex min-h-screen flex-col">
      <CandidateHomeHeader />

      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-4 px-6 py-10">
        <Button as="a" href="/jobs" variant="link" className="w-fit" icon="arrow-left">
          Danh sách việc làm
        </Button>

        {isLoading ? (
          <p className="text-sm text-text-muted">Đang tải...</p>
        ) : isError || !job ? (
          <Card padding="lg" className="grid justify-items-center gap-3 text-center">
            <p className="text-text-body">Tin tuyển dụng này không còn hiển thị.</p>
            <Button as="a" href="/jobs" variant="secondary">
              Xem các tin khác
            </Button>
          </Card>
        ) : (
          <>
            <JobPostHeaderCard
              job={job}
              action={
                <div className="flex flex-wrap items-center gap-2">
                  {isApplied ? (
                    <Button
                      type="button"
                      disabled
                      variant="secondary"
                    >
                      {applyLabel}
                    </Button>
                  ) : (
                    <Button
                      as="a"
                      href={applyHref}
                      iconAfter="arrow-right"
                      variant="primary"
                    >
                      {applyLabel}
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant={saved ? "secondary" : "ghost"}
                    icon="bookmark"
                    loading={saving}
                    onClick={() => void toggleSave()}
                  >
                    {saved ? "Đã lưu" : "Lưu tin"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    icon="flag"
                    className={
                      hasPendingReport
                        ? "text-amber-700 bg-amber-50 hover:bg-amber-100"
                        : "text-text-muted hover:text-red-600 hover:bg-red-50"
                    }
                    onClick={handleReportClick}
                  >
                    {hasPendingReport ? "Đã báo cáo" : "Báo cáo"}
                  </Button>
                </div>
              }
            />
            <JobPostContent
              job={job}
              aside={
                <>
                  {isCandidate ? (
                    match.isLoading ? (
                      <JobMatchCardSkeleton />
                    ) : match.data ? (
                      <JobMatchCard result={match.data} audience="candidate" />
                    ) : null
                  ) : null}
                  <JobPostCompanyCard
                    job={job}
                    footer={
                      <div className="mt-4 flex items-center justify-between">
                        <p className="text-sm text-text-muted">
                          {job.viewCount} lượt xem tin này.
                        </p>
                        <Button as="a" href={`/companies/${job.company.id}`} variant="secondary" size="sm">
                          Xem trang công ty
                        </Button>
                      </div>
                    }
                  />
                </>
              }
            />
            <SimilarJobsSection jobId={job.id} />

            {job ? (
              <ReportJobModal
                open={isReportModalOpen}
                onClose={() => setIsReportModalOpen(false)}
                jobId={job.id}
                jobTitle={job.title}
                onSuccessToast={(msg) => pushToast("success", msg)}
              />
            ) : null}
          </>
        )}
      </main>

      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
      <SiteFooter />
    </div>
  );
}
