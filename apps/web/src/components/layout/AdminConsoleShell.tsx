"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { apiFetch } from "@/lib/api-client";
import { useAdminDashboardOverview } from "@/hooks/useAdminDashboard";
import { useAdminJobReportStats } from "@/hooks/useAdminJobReports";
import { useAdminAuthStore, useCurrentUser } from "@/stores/auth-store";
import { Icon } from "@/components/ui/Icon";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { MobileNavDrawer, useMobileNav } from "./MobileNavDrawer";
import { SideNav, type SideNavItem } from "./SideNav";
import { SocketProvider } from "@/components/realtime/SocketProvider";

// Bố cục theo ảnh mẫu `Screenshot 2026-09-12 134326.png` (panel 1 & 2): header
// "Admin Panel / System Control" + các mục. "Tổng quan" là dashboard AD-16 ở
// `/admin/dashboard` vì `/admin` là trang đăng nhập bí mật (AD-1). "Người dùng"
// là trang quản lý tài khoản (AD-17); "Báo cáo" chưa có module nên để disable.
const NAV_ITEMS: SideNavItem[] = [
  { label: "Tổng quan", icon: "layout-dashboard", href: "/admin/dashboard" },
  { label: "Tin tuyển dụng", icon: "clipboard-check", href: "/admin/jobs", matchNested: true },
  { label: "Nhà tuyển dụng", icon: "building-2", href: "/admin/companies", matchNested: true },
  { label: "Kỹ năng", icon: "sparkles", href: "/admin/skills", matchNested: true },
  { label: "Danh mục học vấn", icon: "graduation-cap", href: "/admin/education-catalog", matchNested: true },
  { label: "Người dùng", icon: "users", href: "/admin/users", matchNested: true },
  { label: "Báo cáo vi phạm", icon: "flag", href: "/admin/job-reports", matchNested: true },
  { label: "Gói dịch vụ", icon: "credit-card", href: "/admin/subscription-plans" },
  { label: "Nhật ký hoạt động", icon: "scroll-text", href: "/admin/activity" },
  { label: "Cài đặt", icon: "settings", href: "/admin/settings" },
];

const PAGE_TITLES: Array<{ prefix: string; title: string; subtitle: string }> = [
  { prefix: "/admin/dashboard", title: "Tổng quan hệ thống", subtitle: "Hàng chờ kiểm duyệt, chỉ số nền tảng và hoạt động gần đây." },
  { prefix: "/admin/jobs", title: "Kiểm duyệt tin tuyển dụng", subtitle: "Duyệt, từ chối và theo dõi chất lượng tin đăng." },
  { prefix: "/admin/companies", title: "Nhà tuyển dụng", subtitle: "Xác minh doanh nghiệp và quản lý trạng thái hoạt động." },
  { prefix: "/admin/skills", title: "Quản lý kỹ năng", subtitle: "Kiểm duyệt và chuẩn hóa danh mục kỹ năng." },
  { prefix: "/admin/education-catalog", title: "Danh mục học vấn", subtitle: "Quản lý trường đại học và chuyên ngành đào tạo." },
  { prefix: "/admin/users", title: "Người dùng", subtitle: "Quản lý tài khoản ứng viên và nhà tuyển dụng." },
  { prefix: "/admin/job-reports", title: "Báo cáo vi phạm", subtitle: "Xem xét và xử lý các tin tuyển dụng bị báo cáo." },
  { prefix: "/admin/subscription-plans", title: "Gói dịch vụ", subtitle: "Gói, giá lượt mua lẻ và số liệu tăng hiển thị." },
  { prefix: "/admin/notifications", title: "Thông báo", subtitle: "Cập nhật hệ thống và cảnh báo kiểm duyệt." },
  { prefix: "/admin/activity", title: "Nhật ký hoạt động", subtitle: "Theo dõi lịch sử thao tác quản trị và hệ thống." },
  { prefix: "/admin/settings", title: "Cài đặt hệ thống", subtitle: "Quản lý bảo mật tài khoản quản trị." },
];

/**
 * App shell cho mọi trang trong `admin/(console)`. `data-role="admin"` ở thẻ
 * ngoài cùng trỏ alias `brand-*` sang bảng màu Plum, nên mọi component bên
 * trong (kể cả lồng sâu) tự lên đúng màu khu vực — xem AD-7.
 */
export function AdminConsoleShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const user = useCurrentUser("admin");
  // Số chờ duyệt trên bốn mục kiểm duyệt (marigold). Cùng queryKey với trang
  // Tổng quan nên không gọi API hai lần; sau mỗi thao tác duyệt trên dashboard
  // số này tải lại cùng thẻ hàng chờ.
  const { data: overview } = useAdminDashboardOverview();
  const { data: reportStats } = useAdminJobReportStats();
  const queues = overview?.queues;
  const pendingByHref: Record<string, { count: number; label: string }> = queues
    ? {
        "/admin/jobs": { count: queues.jobPosts.total, label: "tin chờ duyệt" },
        "/admin/companies": { count: queues.companies.total, label: "công ty chờ xác minh" },
        "/admin/skills": { count: queues.catalog.skills, label: "kỹ năng chờ duyệt" },
        "/admin/education-catalog": {
          count: queues.catalog.universities + queues.catalog.majors,
          label: "trường, ngành chờ duyệt",
        },
      }
    : {};
  if (reportStats && reportStats.pending > 0) {
    pendingByHref["/admin/job-reports"] = { count: reportStats.pending, label: "báo cáo chờ xử lý" };
  }

  const navItems = NAV_ITEMS.map((item) => {
    const pending = item.href ? pendingByHref[item.href] : undefined;
    return pending
      ? { ...item, badge: pending.count, badgeTone: "attention" as const, badgeLabel: `${pending.count} ${pending.label}` }
      : item;
  });

  const mobileNav = useMobileNav();

  async function handleLogout() {
    const refreshToken = useAdminAuthStore.getState().refreshToken ?? undefined;
    try {
      await apiFetch("admin", "/auth/logout", { method: "POST", body: JSON.stringify({ refreshToken }) });
    } catch {
      // Ưu tiên clear phía client ngay cả khi API logout thất bại.
    } finally {
      useAdminAuthStore.getState().clear();
      router.push("/admin");
    }
  }

  const pageMeta = PAGE_TITLES.find((p) => pathname.startsWith(p.prefix)) ?? {
    title: "Admin Console",
    subtitle: "Quản trị hệ thống InternHub",
  };
  const initials = (user?.email?.slice(0, 2) ?? "AD").toUpperCase();

  return (
    <SocketProvider area="admin">
      <div data-role="admin" className="flex min-h-screen bg-surface-page">
        <div inert={mobileNav.open} className="flex min-w-0 flex-1">
          {/* ── Sidebar 256px ── */}
          <SideNav
            items={navItems}
            header={
              <div className="grid gap-3">
                <div className="flex items-center justify-between border-b border-border-subtle pb-4">
                  <Link href="/admin/dashboard" className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-white shadow-xs">
                      <Icon name="shield-check" size={18} />
                    </span>
                    <span className="text-[17px] font-extrabold tracking-tight text-text-strong">
                      Intern<span className="text-brand-500">Hub</span>
                    </span>
                  </Link>
                  <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-700">
                    Admin
                  </span>
                </div>
              </div>
            }
            footer={
              <div className="flex items-center gap-3 rounded-xl px-2.5 py-2 transition-colors hover:bg-surface-hover">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-brand-200 bg-brand-50 text-xs font-extrabold text-brand-700">
                  {initials}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-text-strong">Quản trị viên</p>
                  <p className="truncate text-xs text-text-muted">{user?.email ?? "—"}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  title="Đăng xuất"
                  aria-label="Đăng xuất"
                  className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-red-50 hover:text-red-600"
                >
                  <Icon name="log-out" size={16} />
                </button>
              </div>
            }
          />

          {/* ── Main area ── */}
          <div className="flex min-w-0 flex-1 flex-col">
            {/* Sticky Topbar (64px) */}
            <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-border-subtle bg-white/92 px-4 backdrop-blur-md sm:px-7">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  ref={mobileNav.buttonRef}
                  type="button"
                  aria-label="Mở menu điều hướng"
                  aria-expanded={mobileNav.open}
                  aria-controls={mobileNav.drawerId}
                  onClick={mobileNav.show}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-text-body transition-colors hover:bg-surface-hover lg:hidden"
                >
                  <Icon name="menu" size={20} />
                </button>
                <div className="min-w-0">
                  <h2 className="truncate text-base font-bold text-text-strong sm:text-lg">{pageMeta.title}</h2>
                  <p className="hidden truncate text-xs text-text-muted sm:block">{pageMeta.subtitle}</p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2.5">
                <NotificationBell area="admin" />
              </div>
            </header>

            <main className="min-w-0 flex-1">{children}</main>
          </div>
        </div>

        <MobileNavDrawer
          id={mobileNav.drawerId}
          open={mobileNav.open}
          onClose={mobileNav.close}
          items={navItems}
          header={
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-500 text-white">
                <Icon name="shield-check" size={16} />
              </span>
              <span className="text-[16px] font-extrabold tracking-tight text-text-strong">
                Intern<span className="text-brand-500">Hub</span>
              </span>
            </div>
          }
          roleLabel="Quản trị"
          homeHref="/admin/dashboard"
          userEmail={user?.email}
          onLogout={handleLogout}
        />
      </div>
    </SocketProvider>
  );
}
