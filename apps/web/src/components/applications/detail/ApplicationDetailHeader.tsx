"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { EmployerApplicationView } from "@sip/shared-types";
import { apiFetch } from "@/lib/api-client";
import { APPLICATION_STATUS_LABEL } from "@/lib/application-status";
import { formatVnDate, initialsOf } from "@/lib/dashboard-format";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import type { ToastData } from "@/components/ui/Toast";
import { InvitedBadge } from "@/components/applications/ApplicationRow";

type Notify = (tone: ToastData["tone"], message: string) => void;

/** Link về trang "Ứng viên" đã lọc tin của hồ sơ (không dùng `router.back()`, L6). */
export function jobApplicationsHref(jobPostId: string): string {
  return `/employer/applications?job=${encodeURIComponent(jobPostId)}`;
}

/** Đầu trang chi tiết hồ sơ: ứng viên, trạng thái, tin đã nộp, nút nhắn tin. */
export function ApplicationDetailHeader({ application, notify }: { application: EmployerApplicationView; notify: Notify }) {
  const router = useRouter();
  const [opening, setOpening] = useState(false);
  const { candidate } = application;
  const name = candidate.fullName?.trim() || "Ứng viên chưa đặt tên";
  const status = APPLICATION_STATUS_LABEL[application.status];

  async function openConversation() {
    setOpening(true);
    try {
      const conversation = await apiFetch<{ id: string }>("employer", "/conversations", {
        method: "POST",
        body: JSON.stringify({ jobPostId: application.jobPostId, candidateId: application.candidateId }),
      });
      router.push(`/employer/messages?conversationId=${encodeURIComponent(conversation.id)}`);
    } catch {
      notify("danger", "Không mở được cuộc trò chuyện. Kiểm tra kết nối rồi thử lại.");
      setOpening(false);
    }
  }

  return (
    <header className="flex flex-col gap-4">
      <Link
        href={jobApplicationsHref(application.jobPostId)}
        className="inline-flex w-fit items-center gap-1 text-[13px] font-semibold text-text-muted hover:text-brand-700 hover:underline"
      >
        <Icon name="arrow-left" size={14} />
        Hồ sơ của tin này
      </Link>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          {candidate.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- ảnh Cloudinary, cùng cách các trang khác hiện avatar.
            <img src={candidate.avatarUrl} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover" />
          ) : (
            <span
              aria-hidden
              className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand-50 text-base font-bold text-brand-700"
            >
              {initialsOf(candidate.fullName)}
            </span>
          )}
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <h1 className="text-2xl font-extrabold tracking-tight break-words text-text-strong">{name}</h1>
              <Badge tone={status.tone}>{status.label}</Badge>
              <InvitedBadge invitation={application.invitation} />
            </div>
            <p className="text-text-muted">
              Ứng tuyển{" "}
              <Link
                href={`/employer/jobs/${encodeURIComponent(application.jobPostId)}`}
                className="font-semibold text-text-strong hover:text-brand-700 hover:underline"
              >
                {application.jobPost.title}
              </Link>{" "}
              · Nộp <span className="font-num tabular-nums">{formatVnDate(application.createdAt)}</span>
            </p>
          </div>
        </div>
        <Button variant="secondary" icon="messages-square" loading={opening} onClick={() => void openConversation()} className="shrink-0 self-start">
          Nhắn tin
        </Button>
      </div>
    </header>
  );
}
