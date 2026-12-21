import type { ApplicationStatus } from "@sip/shared-types";

/**
 * Từ vựng trạng thái hồ sơ ứng tuyển — lấy nguyên `APPLICATION_STATUS_LABEL` của
 * server (`notifications/templates/notification-templates.ts`), để chữ trên giao
 * diện khớp email và thông báo ứng viên nhận. Tone map sang `Badge`.
 */
type BadgeTone = "neutral" | "brand" | "accent" | "success" | "warning" | "danger" | "info";

export const APPLICATION_STATUS_LABEL: Record<ApplicationStatus, { label: string; tone: BadgeTone }> = {
  PENDING: { label: "Chờ duyệt", tone: "warning" },
  REVIEWING: { label: "Đang xem xét", tone: "brand" },
  SHORTLISTED: { label: "Vào danh sách rút gọn", tone: "brand" },
  INTERVIEWING: { label: "Mời phỏng vấn", tone: "brand" },
  ACCEPTED: { label: "Được nhận", tone: "success" },
  REJECTED: { label: "Bị từ chối", tone: "danger" },
  CANCELLED: { label: "Đã huỷ", tone: "neutral" },
  // Hệ thống đặt khi tin ngừng tuyển (AD-25). Không phải bị từ chối nên không dùng đỏ.
  JOB_CLOSED: { label: "Tin đã đóng", tone: "neutral" },
};

/** Thứ tự theo state machine (H3 plan backend `employer-applications`). */
export const APPLICATION_STATUSES: ApplicationStatus[] = [
  "PENDING",
  "REVIEWING",
  "SHORTLISTED",
  "INTERVIEWING",
  "ACCEPTED",
  "REJECTED",
  "CANCELLED",
  "JOB_CLOSED",
];

/** Trạng thái cuối: không chuyển tiếp được nữa. */
export function isFinalApplicationStatus(status: ApplicationStatus): boolean {
  return status === "ACCEPTED" || status === "REJECTED" || status === "CANCELLED" || status === "JOB_CLOSED";
}

/** Năm bước của một hồ sơ thuận lợi, theo state machine (dải tiến trình ở chi tiết hồ sơ). */
export const APPLICATION_PROGRESS: ApplicationStatus[] = ["PENDING", "REVIEWING", "SHORTLISTED", "INTERVIEWING", "ACCEPTED"];

export type NextStep = "REVIEWING" | "SHORTLISTED" | "SCHEDULE" | "ACCEPTED";

/**
 * Bước tiếp theo API cho phép (ngoài "Từ chối"). `SCHEDULE` cùng điều kiện "Chờ đặt lịch"
 * của server (`AWAITING_SCHEDULE`): Vào danh sách rút gọn, hoặc Mời phỏng vấn mà không còn
 * lịch SCHEDULED. Trạng thái cuối trả null.
 */
export function nextStepOf(status: ApplicationStatus, hasScheduledInterview: boolean): NextStep | null {
  switch (status) {
    case "PENDING":
      return "REVIEWING";
    case "REVIEWING":
      return "SHORTLISTED";
    case "SHORTLISTED":
      return "SCHEDULE";
    case "INTERVIEWING":
      return hasScheduledInterview ? "ACCEPTED" : "SCHEDULE";
    default:
      return null;
  }
}
