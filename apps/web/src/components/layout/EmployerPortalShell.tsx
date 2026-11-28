"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { apiFetch } from "@/lib/api-client";
import { useEmployerMe } from "@/hooks/useEmployerMe";
import { useEmployerDashboardOverview } from "@/hooks/useEmployerDashboard";
import { useCurrentUser, useEmployerAuthStore } from "@/stores/auth-store";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { MobileNavDrawer, useMobileNav } from "./MobileNavDrawer";
import { SideNav, type SideNavItem } from "./SideNav";
import { SocketProvider } from "@/components/realtime/SocketProvider";

const NAV_ITEMS: SideNavItem[] = [
  { label: "Tổng quan", icon: "layout-dashboard", href: "/employer/dashboard" },
  { label: "Thông báo", icon: "bell", href: "/employer/notifications" },
  { label: "Tin tuyển dụng", icon: "briefcase", href: "/employer/jobs", matchNested: true },
  { label: "Ứng viên", icon: "users", href: "/employer/applications", matchNested: true },
  { label: "Lịch phỏng vấn", icon: "calendar-days", href: "/employer/interviews" },
  { label: "Lời mời", icon: "send", href: "/employer/outreach" },
  { label: "Tin nhắn", icon: "messages-square", href: "/employer/messages", matchNested: true },
  { label: "Hồ sơ công ty", icon: "building-2", href: "/employer/profile" },
  { label: "Gói dịch vụ", icon: "credit-card", href: "/employer/subscription", matchNested: true },
  { label: "Cài đặt", icon: "settings", href: "/employer/settings" },
];

const PAGE_TITLES: Array<{ prefix: string; title: string; subtitle: string }> = [
  { prefix: "/employer/dashboard", title: "Dashboard tuyển dụng", subtitle: "Theo dõi hồ sơ ứng tuyển, lịch phỏng vấn và tiến độ tin đăng." },
  { prefix: "/employer/jobs/new", title: "Đăng tin tuyển dụng mới", subtitle: "Tạo tin tuyển dụng thực tập mới và gửi kiểm duyệt." },
  { prefix: "/employer/jobs", title: "Tin tuyển dụng", subtitle: "Quản lý danh sách tin đăng và trạng thái kiểm duyệt." },
  { prefix: "/employer/applications", title: "Hồ sơ ứng viên", subtitle: "Xem xét CV, lọc ứng viên và cập nhật trạng thái tuyển dụng." },
  { prefix: "/employer/interviews", title: "Lịch phỏng vấn", subtitle: "Quản lý lịch hẹn phỏng vấn trực tuyến và trực tiếp." },
  { prefix: "/employer/outreach", title: "Lời mời ứng tuyển", subtitle: "Chủ động mời các ứng viên tiềm năng tham gia ứng tuyển." },
  { prefix: "/employer/messages", title: "Tin nhắn", subtitle: "Trao đổi trực tiếp với ứng viên." },
  { prefix: "/employer/profile", title: "Hồ sơ công ty", subtitle: "Thông tin doanh nghiệp và trạng thái xác thực." },
  { prefix: "/employer/subscription", title: "Gói dịch vụ", subtitle: "Quản lý gói đăng tin và hạn mức sử dụng." },
  { prefix: "/employer/notifications", title: "Thông báo", subtitle: "Cập nhật mới nhất từ hệ thống và ứng viên." },
  { prefix: "/employer/settings", title: "Cài đặt tài khoản", subtitle: "Quản lý bảo mật và tùy chọn thông báo." },
];

/**
 * App shell cho mọi trang trong `employer/(portal)`. `data-role="employer"` ở
 * thẻ ngoài cùng trỏ alias `brand-*` sang bảng màu Violet.
 */
export function EmployerPortalShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const user = useCurrentUser("employer");
  const { data: me } = useEmployerMe();
  const company = me?.company;
  const { data: overview } = useEmployerDashboardOverview(me?.stage === "ACTIVE");
  const pendingCount = overview?.applications.pendingCount ?? 0;
  const navItems = NAV_ITEMS.map((item) =>
    item.href === "/employer/applications"
      ? { ...item, badge: pendingCount, badgeLabel: `${pendingCount} hồ sơ chờ duyệt` }
      : item,
  );

  const mobileNav = useMobileNav();

  async function handleLogout() {
    const refreshToken = useEmployerAuthStore.getState().refreshToken ?? undefined;
    try {
      await apiFetch("employer", "/auth/logout", { method: "POST", body: JSON.stringify({ refreshToken }) });
    } catch {
      // Ưu tiên clear phía client ngay cả khi API logout thất bại.
    } finally {
      useEmployerAuthStore.getState().clear();
      router.push("/employer");
    }
  }

  const pageMeta = PAGE_TITLES.find((p) => pathname.startsWith(p.prefix)) ?? {
    title: "Employer Portal",
    subtitle: company?.name ?? "Không gian quản lý tuyển dụng",
  };
  const initials = (user?.email?.slice(0, 2) ?? "HR").toUpperCase();

  return (
    <SocketProvider area="employer">
      <div data-role="employer" className="flex min-h-screen bg-surface-page">
        <div inert={mobileNav.open} className="flex min-w-0 flex-1">
          <SideNav
            items={navItems}
            header={
              <div className="grid gap-3">
                <div className="flex items-center justify-between border-b border-border-subtle pb-4">
                  <Link href="/employer/dashboard" className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-white shadow-xs">
                      <Icon name="layers" size={18} />
                    </span>
                    <span className="text-[17px] font-extrabold tracking-tight text-text-strong">
                      Intern<span className="text-brand-500">Hub</span>
                    </span>
                  </Link>
                  <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-700">
                    HR Portal
                  </span>
                </div>
                <CompanyHeader company={company} />
              </div>
            }
            footer={
              <div className="flex items-center gap-3 rounded-xl px-2.5 py-2 transition-colors hover:bg-surface-hover">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-brand-200 bg-brand-50 text-xs font-extrabold text-brand-700">
                  {initials}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-text-strong">Nhà tuyển dụng</p>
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
                <NotificationBell area="employer" />
                <Link
                  href="/employer/messages"
                  aria-label="Tin nhắn"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border-subtle bg-white text-text-muted transition-colors hover:bg-surface-hover hover:text-text-strong"
                >
                  <Icon name="messages-square" size={18} />
                </Link>
                <Button as="a" href="/employer/jobs/new" size="sm" icon="plus">
                  <span className="hidden sm:inline">Đăng tin mới</span>
                  <span className="sm:hidden">Đăng tin</span>
                </Button>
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
          header={<CompanyHeader company={company} />}
          footer={
            <Button as="a" href="/employer/jobs/new" icon="plus" fullWidth>
              Đăng tin mới
            </Button>
          }
          roleLabel="Doanh nghiệp"
          homeHref="/employer/dashboard"
          userEmail={user?.email}
          accountHref="/employer/profile"
          onLogout={handleLogout}
        />
      </div>
    </SocketProvider>
  );
}

/**
 * Tên công ty kèm huy hiệu xác minh (sidebar và ngăn kéo). Tên dài xuống tối đa 2 dòng; `min-w-0` để
 * ô grid không giãn theo chữ, nếu không tên tràn khỏi cột 240px và kéo dài cả huy hiệu.
 */
function CompanyHeader({ company }: { company: { name: string; isVerified: boolean } | undefined }) {
  const name = company?.name ?? "Employer Portal";
  return (
    <div className="grid min-w-0 justify-items-start gap-2 rounded-xl border border-brand-200/80 bg-brand-50/70 p-3">
      <span className="flex min-w-0 items-start gap-2 text-sm font-bold text-text-strong">
        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-brand-700">
          <Icon name="building-2" size={14} />
        </span>
        <span className="line-clamp-2 min-w-0 break-words" title={name}>
          {name}
        </span>
      </span>
      {company ? (
        <Badge tone={company.isVerified ? "success" : "warning"}>
          {company.isVerified ? "Đã xác minh" : "Chờ xác minh"}
        </Badge>
      ) : null}
    </div>
  );
}
