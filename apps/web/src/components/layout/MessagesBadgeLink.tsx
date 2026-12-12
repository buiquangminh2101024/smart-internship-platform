"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Icon } from "@/components/ui/Icon";
import { fetchUnreadConversationSummary, unreadSummaryQueryKey, type MessagingArea } from "@/lib/messaging";

const POLL_INTERVAL_MS = 60_000;

interface MessagesBadgeLinkProps {
  area: MessagingArea;
  variant?: "rounded" | "circle";
  className?: string;
}

/**
 * Nút icon Tin nhắn trên thanh đầu trang kèm badge số hội thoại có tin nhắn mới.
 * Dùng chung query key `unreadSummaryQueryKey(area)` để tự cập nhật khi đọc tin hoặc có socket mới.
 */
export function MessagesBadgeLink({ area, variant = "rounded", className }: MessagesBadgeLinkProps) {
  const { data } = useQuery({
    queryKey: unreadSummaryQueryKey(area),
    queryFn: () => fetchUnreadConversationSummary(area),
    refetchInterval: POLL_INTERVAL_MS,
  });

  const count = data?.count ?? 0;
  const href = area === "employer" ? "/employer/messages" : "/messages";
  const defaultClass =
    variant === "circle"
      ? "relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-border-default text-text-body transition-colors hover:border-pine-300 hover:bg-pine-50 hover:text-pine-700 focus:outline-none focus:ring-2 focus:ring-pine-200"
      : "relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border-subtle bg-white text-text-muted transition-colors hover:bg-surface-hover hover:text-text-strong";

  return (
    <Link
      href={href}
      aria-label={count > 0 ? `Tin nhắn (${count} hội thoại chưa đọc)` : "Tin nhắn"}
      className={className ?? defaultClass}
    >
      <Icon name="messages-square" size={18} />
      {count > 0 ? (
        <span className="absolute -right-0.5 -top-0.5 inline-flex min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-semibold leading-[18px] text-white">
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}
