"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { useParams } from "next/navigation";
import { ApiError } from "@/lib/api-client";
import { useEmployerApplication } from "@/hooks/useApplications";
import { useEmployerApplicationMatch } from "@/hooks/useJobMatch";
import { JobMatchCard, JobMatchCardSkeleton } from "@/components/jobs/JobMatchCard";
import { ApplicationInterviewsCard } from "@/components/interviews/ApplicationInterviewsCard";
import { Card } from "@/components/ui/Card";
import { ToastViewport, type ToastData } from "@/components/ui/Toast";
import { BlockError, BlockSkeleton } from "@/components/dashboard/BlockState";
import { ApplicationDetailHeader } from "@/components/applications/detail/ApplicationDetailHeader";
import { CandidateSummaryCard, CoverLetterCard } from "@/components/applications/detail/CandidateSummaryCard";
import { EvaluationCard } from "@/components/applications/detail/EvaluationCard";
import { NextStepCard } from "@/components/applications/detail/NextStepCard";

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

const SHELL = "mx-auto flex w-full max-w-[1240px] flex-col gap-6 p-5 text-[15px] text-text-body sm:p-7";

/**
 * Chi tiết hồ sơ (employer-application-pages mục 6). Từ `lg`: trái là ứng viên, thư và CV,
 * mức độ phù hợp, đánh giá; phải (dính khi cuộn) là bước tiếp theo và lịch phỏng vấn.
 * Dưới `lg` là một cột theo đúng thứ tự DOM: bước tiếp theo và lịch lên trước.
 */
export default function EmployerApplicationDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { toasts, push, dismiss } = useToast();
  const query = useEmployerApplication(id);
  const match = useEmployerApplicationMatch(id);
  const application = query.data;

  if (query.isPending) {
    return (
      <div className={SHELL} aria-busy="true">
        <BlockSkeleton height={96} />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-6">
            <BlockSkeleton height={280} />
            <BlockSkeleton height={200} />
          </div>
          <div className="flex flex-col gap-6">
            <BlockSkeleton height={260} />
            <BlockSkeleton height={160} />
          </div>
        </div>
      </div>
    );
  }

  if (query.isError || !application) {
    const notFound = query.error instanceof ApiError && (query.error.status === 404 || query.error.status === 403);
    return (
      <div className={SHELL}>
        {notFound ? (
          <Card padding="md" className="flex flex-col items-start gap-3">
            <p className="text-text-strong">Không tìm thấy hồ sơ này hoặc hồ sơ không thuộc công ty bạn.</p>
            <Link href="/employer/applications" className="font-semibold text-brand-700 hover:underline">
              Về trang Ứng viên
            </Link>
          </Card>
        ) : (
          <BlockError what="hồ sơ" onRetry={() => void query.refetch()} retrying={query.isFetching} />
        )}
      </div>
    );
  }

  return (
    <div className={SHELL}>
      <ApplicationDetailHeader application={application} notify={push} />

      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
        <div className="flex flex-col gap-6 lg:sticky lg:top-20 lg:col-start-2 lg:row-start-1">
          <NextStepCard application={application} notify={push} />
          <ApplicationInterviewsCard application={application} />
        </div>
        <div className="flex flex-col gap-6 lg:col-start-1 lg:row-start-1">
          <CandidateSummaryCard candidate={application.candidate} />
          <CoverLetterCard coverLetter={application.coverLetter} cv={application.cv} />
          {match.isPending ? (
            <JobMatchCardSkeleton />
          ) : match.data ? (
            <JobMatchCard result={match.data} audience="employer" />
          ) : (
            <Card as="section" padding="sm" className="sm:p-6">
              <h2 className="text-base font-bold text-text-strong">Mức độ phù hợp với tin</h2>
              <p className="mt-1 text-text-muted">Chưa chấm được mức độ phù hợp của hồ sơ này.</p>
            </Card>
          )}
          <EvaluationCard application={application} notify={push} />
        </div>
      </div>

      <ToastViewport toasts={toasts} onDismiss={dismiss} />
    </div>
  );
}
