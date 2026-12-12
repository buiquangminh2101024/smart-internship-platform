"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api-client";
import { useEmployerMe } from "@/hooks/useEmployerMe";
import { useEmployerAuthStore, useCurrentUser } from "@/stores/auth-store";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { MessagesBadgeLink } from "@/components/layout/MessagesBadgeLink";

const NAV_LINKS = [
  { label: "Vì sao chọn InternHub", href: "/employer#vi-sao-chon" },
  { label: "Cách hoạt động", href: "/employer#cach-hoat-dong" },
  { label: "Dành cho sinh viên", href: "/" },
];

const ACCOUNT_LINKS = [
  { label: "Tổng quan", href: "/employer/dashboard", icon: "layout-dashboard" },
  { label: "Tin tuyển dụng", href: "/employer/jobs", icon: "briefcase" },
  { label: "Ứng viên", href: "/employer/applications", icon: "users" },
  { label: "Lịch phỏng vấn", href: "/employer/interviews", icon: "calendar-days" },
  { label: "Lời mời", href: "/employer/outreach", icon: "send" },
  { label: "Hồ sơ công ty", href: "/employer/profile", icon: "building-2" },
  { label: "Gói dịch vụ", href: "/employer/subscription", icon: "credit-card" },
];

export function EmployerHomeHeader() {
  const router = useRouter();
  const user = useCurrentUser("employer");
  const hasHydrated = useEmployerAuthStore((s) => s.hasHydrated);
  const { data: me } = useEmployerMe();
  const logoUrl = me?.company?.logoUrl;
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setIsAccountMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsAccountMenuOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  async function handleLogout() {
    const refreshToken = useEmployerAuthStore.getState().refreshToken ?? undefined;
    try {
      await apiFetch("employer", "/auth/logout", { method: "POST", body: JSON.stringify({ refreshToken }) });
    } catch {
      // Ưu tiên clear phía client ngay cả khi API logout thất bại.
    } finally {
      setIsAccountMenuOpen(false);
      useEmployerAuthStore.getState().clear();
      router.refresh();
    }
  }

  return (
    <header data-role="employer" className="sticky top-0 z-30 border-b border-border-subtle bg-white/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:gap-8 sm:px-6">
        <Link href="/employer" className="flex shrink-0 items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-white shadow-xs">
            <Icon name="layers" size={18} />
          </span>
          <span className="text-[18px] font-extrabold tracking-tight text-text-strong">
            Intern<span className="text-brand-500">Hub</span>
          </span>
          <span className="hidden rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-700 md:inline">
            Doanh nghiệp
          </span>
        </Link>
        <nav className="hidden flex-1 gap-1 xl:flex" aria-label="Điều hướng doanh nghiệp">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.label}
              href={link.href}
              className="rounded-lg px-3.5 py-2 text-[15px] font-medium text-text-body transition-colors hover:bg-surface-hover hover:text-brand-600"
            >
              {link.label}
            </Link>
          ))}
        </nav>
        {!hasHydrated ? (
          <div className="ml-auto h-9 w-10 sm:w-[260px]" aria-hidden />
        ) : user ? (
          <div className="ml-auto flex items-center gap-3">
            <NotificationBell area="employer" />
            <MessagesBadgeLink
              area="employer"
              variant="circle"
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-border-default text-text-body transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-200"
            />
            <div ref={menuRef} className="relative">
              <button
                type="button"
                aria-label="Mở menu tài khoản"
                aria-haspopup="menu"
                aria-expanded={isAccountMenuOpen}
                onClick={() => setIsAccountMenuOpen((open) => !open)}
                className="inline-flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-border-default text-text-body transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-200"
              >
                {logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logoUrl} alt={me?.company?.name ?? "Logo công ty"} className="h-full w-full object-cover" />
                ) : (
                  <Icon name="user-round" size={19} />
                )}
              </button>
              {isAccountMenuOpen ? (
                <div
                  role="menu"
                  className="absolute right-0 top-12 z-30 w-72 overflow-hidden rounded-xl border border-border-subtle bg-white py-2 shadow-lg"
                >
                  <div className="border-b border-border-subtle px-4 py-3">
                    <p className="text-xs font-semibold tracking-wide text-text-subtle uppercase">Tài khoản nhà tuyển dụng</p>
                    <p className="mt-1 truncate text-sm text-text-body">{user.email}</p>
                  </div>
                  <div className="p-2">
                    {ACCOUNT_LINKS.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        role="menuitem"
                        onClick={() => setIsAccountMenuOpen(false)}
                        className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-text-body transition-colors hover:bg-brand-50 hover:text-brand-800"
                      >
                        <Icon name={item.icon} size={17} />
                        {item.label}
                      </Link>
                    ))}
                  </div>
                  <div className="border-t border-border-subtle p-2">
                    <Link
                      href="/employer/notifications"
                      role="menuitem"
                      onClick={() => setIsAccountMenuOpen(false)}
                      className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-text-body transition-colors hover:bg-brand-50 hover:text-brand-800"
                    >
                      <Icon name="bell" size={17} />
                      <span className="flex-1">Thông báo</span>
                    </Link>
                    <Link
                      href="/employer/settings"
                      role="menuitem"
                      onClick={() => setIsAccountMenuOpen(false)}
                      className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-text-body transition-colors hover:bg-brand-50 hover:text-brand-800"
                    >
                      <Icon name="settings" size={17} />
                      <span className="flex-1">Cài đặt</span>
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void handleLogout()}
                      className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-red-600 transition-colors hover:bg-red-50"
                    >
                      <Icon name="log-out" size={17} />
                      Đăng xuất
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="ml-auto flex items-center gap-2">
            <Button as="a" href="/login?role=EMPLOYER" variant="ghost">
              <span>
                Đăng nhập<span className="hidden md:inline"> nhà tuyển dụng</span>
              </span>
            </Button>
            <Button as="a" href="/register?role=EMPLOYER">
              <span>
                Đăng tin<span className="hidden md:inline"> miễn phí</span>
              </span>
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}
