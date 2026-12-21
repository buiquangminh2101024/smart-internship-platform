"use client";

import { useState } from "react";
import type { ApplicationStatus, EmployerApplicationView } from "@sip/shared-types";
import { ApiError } from "@/lib/api-client";
import {
  APPLICATION_PROGRESS,
  APPLICATION_STATUS_LABEL,
  isFinalApplicationStatus,
  nextStepOf,
  type NextStep,
} from "@/lib/application-status";
import { useUpdateApplicationStatus } from "@/hooks/useApplications";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Icon } from "@/components/ui/Icon";
import type { ToastData } from "@/components/ui/Toast";
import { SCHEDULE_BLOCK_ID } from "@/components/interviews/ApplicationInterviewsCard";

type Notify = (tone: ToastData["tone"], message: string) => void;
type Target = "REVIEWING" | "SHORTLISTED" | "ACCEPTED" | "REJECTED";

const STEP_BUTTON: Record<Exclude<NextStep, "SCHEDULE">, { label: string; icon: string }> = {
  REVIEWING: { label: "Xem xét", icon: "check" },
  SHORTLISTED: { label: "Vào danh sách rút gọn", icon: "list-checks" },
  ACCEPTED: { label: "Được nhận", icon: "badge-check" },
};

/** Câu cho hồ sơ đã có kết quả (không còn nút). */
const FINAL_TEXT: Partial<Record<ApplicationStatus, string>> = {
  ACCEPTED: "Hồ sơ đã có kết quả: Được nhận.",
  REJECTED: "Hồ sơ đã có kết quả: Bị từ chối.",
  CANCELLED: "Ứng viên đã rút hồ sơ.",
  JOB_CLOSED: "Tin đã ngừng nhận hồ sơ. Hồ sơ này không đổi trạng thái được nữa.",
};

function errorText(error: unknown): string {
  if (error instanceof ApiError && error.status === 409) return error.message;
  if (error instanceof ApiError && (error.status === 400 || error.status === 404)) {
    return "Hồ sơ vừa đổi trạng thái hoặc không còn. Tải lại trang để xem trạng thái mới.";
  }
  return "Không cập nhật được hồ sơ. Kiểm tra kết nối rồi thử lại.";
}

/** Cuộn tới khối lịch phỏng vấn và focus nút "Đặt lịch phỏng vấn" trong đó. */
function goToScheduling() {
  const block = document.getElementById(SCHEDULE_BLOCK_ID);
  if (!block) return;
  const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  block.scrollIntoView({ block: "center", behavior: smooth ? "smooth" : "auto" });
  block.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
}

/**
 * Thẻ "Bước tiếp theo" (employer-application-pages 6.3): dải 5 bước, một nút cho bước API cho phép,
 * "Từ chối hồ sơ". "Được nhận" và "Từ chối" hỏi xác nhận vì không hoàn tác được (L2, Q5).
 */
export function NextStepCard({ application, notify }: { application: EmployerApplicationView; notify: Notify }) {
  const mutation = useUpdateApplicationStatus();
  const [confirming, setConfirming] = useState<"ACCEPTED" | "REJECTED" | null>(null);
  const [running, setRunning] = useState<Target | null>(null);
  const [error, setError] = useState<string | null>(null);

  const status = application.status;
  // Như AWAITING_SCHEDULE của server: lịch đã diễn ra vẫn là SCHEDULED, nên hồ sơ đã phỏng vấn
  // xong có bước tiếp theo là "Được nhận", không phải đặt lịch.
  const hasScheduled = application.interviews.some((interview) => interview.status === "SCHEDULED");
  const [now] = useState(Date.now);
  const hasUpcoming = application.interviews.some(
    (interview) => interview.status === "SCHEDULED" && new Date(interview.scheduledAt).getTime() > now,
  );
  const step = nextStepOf(status, hasScheduled);
  const final = isFinalApplicationStatus(status);
  const reached = APPLICATION_PROGRESS.indexOf(status);

  async function change(to: Target) {
    setError(null);
    setRunning(to);
    try {
      await mutation.mutateAsync({ id: application.id, data: { status: to } });
      notify(
        "success",
        to === "REJECTED" ? "Đã từ chối hồ sơ." : `Đã chuyển hồ sơ sang ${APPLICATION_STATUS_LABEL[to].label}.`,
      );
    } catch (err) {
      setError(errorText(err));
    } finally {
      setRunning(null);
      setConfirming(null);
    }
  }

  return (
    <Card as="section" padding="sm" aria-labelledby="next-step-title" className="flex flex-col gap-4 sm:p-5">
      <h2 id="next-step-title" className="text-base font-bold text-text-strong">
        Bước tiếp theo
      </h2>

      <ol aria-label="Tiến trình hồ sơ" className="flex flex-col gap-2">
        {APPLICATION_PROGRESS.map((item, index) => {
          const current = item === status;
          const past = reached > index;
          return (
            <li
              key={item}
              aria-current={current ? "step" : undefined}
              className={`flex items-center gap-2.5 ${current ? "font-bold text-brand-700" : past ? "text-text-body" : "text-text-muted"}`}
            >
              <span
                aria-hidden
                className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border text-xs font-bold ${
                  current
                    ? "border-brand-500 bg-brand-500 text-white"
                    : past
                      ? "border-brand-100 bg-brand-100 text-brand-700"
                      : "border-border-default bg-surface-card"
                }`}
              >
                {past ? <Icon name="check" size={14} /> : index + 1}
              </span>
              {APPLICATION_STATUS_LABEL[item].label}
              {past ? <span className="sr-only"> (đã qua)</span> : null}
            </li>
          );
        })}
      </ol>

      {final ? (
        <p className="text-text-body">{FINAL_TEXT[status]}</p>
      ) : (
        <div className="flex flex-col gap-2 border-t border-border-subtle pt-4">
          {step === "SCHEDULE" ? (
            <>
              <p className="text-text-body">Bước tiếp theo là đặt lịch phỏng vấn.</p>
              <Button variant="secondary" size="sm" icon="calendar-plus" onClick={goToScheduling} className="w-fit">
                Đặt lịch
              </Button>
            </>
          ) : step ? (
            <Button
              variant="primary"
              icon={STEP_BUTTON[step].icon}
              loading={running === step}
              disabled={running !== null}
              fullWidth
              onClick={() => (step === "ACCEPTED" ? setConfirming("ACCEPTED") : void change(step))}
            >
              {STEP_BUTTON[step].label}
            </Button>
          ) : null}
          <Button
            variant="ghost"
            icon="x"
            disabled={running !== null}
            onClick={() => setConfirming("REJECTED")}
            className="w-fit text-red-700! hover:bg-red-50!"
          >
            Từ chối hồ sơ
          </Button>
          {error ? (
            <p role="alert" className="flex items-start gap-1.5 text-[13px] font-semibold text-red-700">
              <Icon name="circle-alert" size={14} className="mt-0.5 shrink-0" />
              {error}
            </p>
          ) : null}
        </div>
      )}

      <ConfirmDialog
        isOpen={confirming !== null}
        title={confirming === "ACCEPTED" ? "Nhận ứng viên này?" : "Từ chối hồ sơ này?"}
        message={`Hồ sơ cho tin "${application.jobPost.title}" sẽ chuyển sang ${
          confirming === "ACCEPTED" ? "Được nhận" : "Bị từ chối"
        }.${hasUpcoming ? " Lịch phỏng vấn sắp tới sẽ bị huỷ." : ""} Ứng viên sẽ nhận email thông báo. Bạn không thể hoàn tác.`}
        confirmLabel={confirming === "ACCEPTED" ? "Nhận ứng viên" : "Từ chối hồ sơ"}
        cancelLabel="Giữ lại"
        isDestructive={confirming === "REJECTED"}
        isConfirming={running !== null}
        onConfirm={() => confirming && void change(confirming)}
        onCancel={() => setConfirming(null)}
      />
    </Card>
  );
}
