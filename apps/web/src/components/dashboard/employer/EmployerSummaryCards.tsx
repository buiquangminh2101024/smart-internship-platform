import type { EmployerDashboardOverview } from "@sip/shared-types";
import { StatCard, type StatCardDelta } from "@/components/ui/StatCard";
import { MESSAGES_HREF } from "@/lib/messaging";
import {
  formatChange,
  formatNumber,
  trendOf,
} from "@/lib/dashboard-format";
import { BlockSkeleton } from "../BlockState";

/** Lưới 4 thẻ: 1 cột → 2 × 2 → 4 trên một hàng (theo bề rộng vùng nội dung, `@container` của trang). */
const GRID_CLASS = "grid grid-cols-1 gap-4 @xl:grid-cols-2 @4xl:grid-cols-4";

/** Chiều cao khung xám khi đang tải, xấp xỉ chiều cao một thẻ. */
const CARD_SKELETON_HEIGHT = 232;

/**
 * Bốn thẻ chính của dashboard Employer (docs/05-frontend/phases/dashboard-v2/PLAN.md, E2):
 * mỗi thẻ là một link sang trang quản lý tương ứng. Thẻ là **việc đang chờ**, không thao tác tại chỗ.
 */
export function EmployerSummaryCards({ overview }: { overview: EmployerDashboardOverview }) {
  const { applications, interviews, jobs, messages } = overview;
  const pending = applications.pendingCount;
  const newApps = applications.newLast7Days;
  const attention = jobs.attention;
  const latestMessage = messages.recent[0];

  return (
    <section aria-label="Việc đang chờ" className={GRID_CLASS}>
      <StatCard
        label="Hồ sơ chờ xử lý"
        icon="clock"
        tone={pending > 0 ? "attention" : "default"}
        href="/employer/applications?status=PENDING"
        cta="Xem hồ sơ chờ"
        value={formatNumber(pending)}
        unit="hồ sơ"
        delta={compare(newApps.current, newApps.previous, "Bằng 7 ngày trước")}
      />

      <StatCard
        label="Phỏng vấn 7 ngày tới"
        icon="calendar"
        href="/employer/interviews?view=upcoming"
        cta="Xem lịch phỏng vấn"
        value={formatNumber(interviews.upcomingCount)}
        unit="buổi"
        delta={compare(interviews.upcomingCount, interviews.last7Days, "Bằng 7 ngày qua")}
      />

      <StatCard
        label="Tin cần chú ý"
        icon="triangle-alert"
        tone={attention.total > 0 ? "attention" : "default"}
        href="/employer/jobs?attention=1"
        cta="Xem tin cần chú ý"
        value={formatNumber(attention.total)}
        unit="tin"
      />

      <StatCard
        label="Tin nhắn chưa đọc"
        icon="message-square"
        href={MESSAGES_HREF.employer}
        cta="Mở tin nhắn"
        value={formatNumber(messages.unreadConversations)}
        unit="cuộc trò chuyện"
      />
    </section>
  );
}

export function EmployerSummaryCardsSkeleton() {
  return (
    <div className={GRID_CLASS}>
      {Array.from({ length: 4 }, (_, i) => (
        <BlockSkeleton key={i} height={CARD_SKELETON_HEIGHT} />
      ))}
    </div>
  );
}

/** Nhãn tăng giảm: `+2 (+50%)` kèm dấu và icon; bằng nhau thì ghi rõ bằng chữ. */
function compare(current: number, previous: number, sameText: string): StatCardDelta {
  const trend = trendOf(current, previous);
  return { text: trend === "flat" ? sameText : formatChange(current, previous), trend };
}
