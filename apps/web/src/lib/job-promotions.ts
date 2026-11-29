import type { JobPromotionErrorCode, JobPromotionType } from "@sip/shared-types";
import { ApiError } from "@/lib/api-client";
import { formatVnDate, formatVnTime } from "@/lib/dashboard-format";

// Tăng hiển thị tin (AD-30). docs/05-frontend/phases/job-promotions/PLAN.md, F1.

export const PROMOTION_TYPE_LABEL: Record<JobPromotionType, string> = {
  FEATURED: "Nổi bật",
  URGENT: "Tuyển gấp",
  REFRESH: "Làm mới",
};

/** Nút dùng lượt — động từ cụ thể. */
export const PROMOTION_ACTION_LABEL: Record<JobPromotionType, string> = {
  FEATURED: "Đặt nổi bật",
  URGENT: "Gắn tuyển gấp",
  REFRESH: "Làm mới",
};

export const PROMOTION_TYPE_DESCRIPTION: Record<JobPromotionType, string> = {
  FEATURED: "Tin vào khối Việc làm nổi bật ở trang chủ và đầu trang tìm việc.",
  URGENT: "Tin có huy hiệu Tuyển gấp, ứng viên lọc được tin tuyển gấp.",
  REFRESH: "Tin lên lại đầu danh sách mới nhất ở trang tìm việc.",
};

export const PROMOTION_TYPE_ICON: Record<JobPromotionType, string> = {
  FEATURED: "star",
  URGENT: "zap",
  REFRESH: "refresh-cw",
};

const ERROR_MESSAGE: Record<JobPromotionErrorCode, string> = {
  JOB_NOT_PUBLISHED: "Chỉ tin đang hiển thị mới dùng được lượt tăng hiển thị.",
  PROMOTION_ALREADY_ACTIVE: "Tin đang trong thời gian tăng hiển thị loại này. Bạn dùng lại được khi hết hạn.",
  REFRESH_TOO_SOON: "Tin vừa được làm mới. Mỗi tin làm mới được một lần trong 24 giờ.",
  QUALITY_TOO_LOW: "Tin chưa đủ điều kiện nổi bật. Hãy bổ sung mô tả, yêu cầu và quyền lợi rồi thử lại.",
  PROMOTION_QUOTA_EXHAUSTED: "Đã dùng hết lượt trong gói. Xem các gói để có thêm lượt.",
};

export function formatVnDateTime(value: string): string {
  return `${formatVnTime(value)} ${formatVnDate(value)}`;
}

/** Thông điệp cho lỗi dùng lượt; mã lạ thì dùng message của server. */
export function promotionErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const code = error.code as JobPromotionErrorCode | undefined;
    if (code === "REFRESH_TOO_SOON") {
      const availableAt = (error.data as { availableAt?: string } | undefined)?.availableAt;
      if (availableAt) return `Tin vừa được làm mới. Bạn làm mới lại được sau ${formatVnDateTime(availableAt)}.`;
    }
    if (code && code in ERROR_MESSAGE) return ERROR_MESSAGE[code];
    return error.message;
  }
  return "Không dùng được lượt. Vui lòng thử lại.";
}

/** Mốc còn hiệu lực (API đã trả null khi hết hạn; kiểm lại phía client vì trang có thể mở lâu). */
export function isActiveUntil(until: string | null | undefined, now: number = Date.now()): boolean {
  return !!until && Date.parse(until) > now;
}
