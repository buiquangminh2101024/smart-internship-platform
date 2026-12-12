"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api-client";
import { useCandidateAuthStore, useCurrentUser } from "@/stores/auth-store";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { NotificationBell } from "@/components/layout/NotificationBell";

const NAV_LINKS = [
  { label: "Việc thực tập", href: "/jobs" },
  { label: "Công ty", href: "/companies" },
  { label: "Cẩm nang", href: "/guides" },
  { label: "Dành cho doanh nghiệp", href: "/employer" },
];

const ACCOUNT_LINKS = [
  { label: "Tổng quan", href: "/dashboard", icon: "layout-dashboard" },
  { label: "Quản lý hồ sơ", href: "/profile", icon: "user-round" },
  { label: "Quản lý CV", href: "/cv", icon: "file-text" },
  { label: "Việc làm phù hợp", href: "/recommended-jobs", icon: "sparkles" },
  { label: "Việc làm đã lưu", href: "/saved-jobs", icon: "bookmark" },
  { label: "Quản lý tìm việc", href: "/applications", icon: "briefcase-business" },
];

export function CandidateHomeHeader() {
  const router = useRouter();
  const user = useCurrentUser("candidate");
  const hasHydrated = useCandidateAuthStore((state) => state.hasHydrated);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  useEffect(() => {
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setIsAccountMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsAccountMenuOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);

    const updateAvatar = (e: Event) => {
      const customEvent = e as CustomEvent<string>;
      setAvatarUrl(customEvent.detail);
    };
    window.addEventListener("avatar-updated", updateAvatar);

    if (user) {
      apiFetch<{ avatarUrl?: string }>("candidate", "/candidates/me")
        .then((res) => { if (res.avatarUrl) setAvatarUrl(res.avatarUrl); })
        .catch(() => {});
    }

    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("avatar-updated", updateAvatar);
    };
  }, [user]);

  async function handleLogout() {
    const refreshToken = useCandidateAuthStore.getState().refreshToken ?? undefined;
    try {
      await apiFetch("candidate", "/auth/logout", { method: "POST", body: JSON.stringify({ refreshToken }) });
    } catch {
      // Xóa session phía client ngay cả khi yêu cầu logout thất bại.
    } finally {
      setIsAccountMenuOpen(false);
      useCandidateAuthStore.getState().clear();
      router.refresh();
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-border-subtle bg-white/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:gap-8 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-white shadow-xs">
            <Icon name="layers" size={18} />
          </span>
          <span className="text-[18px] font-extrabold tracking-tight text-text-strong">
            Intern<span className="text-brand-500">Hub</span>
          </span>
        </Link>
        <nav className="hidden flex-1 gap-1 md:flex" aria-label="Điều hướng chính">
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
          <div className="ml-auto h-9 w-10" aria-hidden />
        ) : user ? (
          <div className="ml-auto flex items-center gap-3">
            <NotificationBell area="candidate" />
            <Link
              href="/messages"
              aria-label="Tin nhắn"
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-border-default text-text-body transition-colors hover:border-pine-300 hover:bg-pine-50 hover:text-pine-700 focus:outline-none focus:ring-2 focus:ring-pine-200"
            >
              <Icon name="messages-square" size={18} />
            </Link>
            <div ref={menuRef} className="relative">
              <button
                type="button"
                aria-label="Mở menu tài khoản"
                aria-haspopup="menu"
                aria-expanded={isAccountMenuOpen}
                onClick={() => setIsAccountMenuOpen((open) => !open)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border-default text-text-body transition-colors hover:border-pine-300 hover:bg-pine-50 hover:text-pine-700 focus:outline-none focus:ring-2 focus:ring-pine-200 overflow-hidden"
              >
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
                ) : (
                  <Icon name="user-round" size={19} />
                )}
              </button>
              {isAccountMenuOpen ? (
                <div role="menu" className="absolute right-0 top-12 z-30 w-72 overflow-hidden rounded-xl border border-border-subtle bg-white py-2 shadow-lg">
                  <div className="border-b border-border-subtle px-4 py-3">
                    <p className="text-xs font-semibold tracking-wide text-text-subtle uppercase">Tài khoản ứng viên</p>
                    <p className="mt-1 truncate text-sm text-text-body">{user.email}</p>
                  </div>
                  <div className="p-2">
                    {ACCOUNT_LINKS.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        role="menuitem"
                        onClick={() => setIsAccountMenuOpen(false)}
                        className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-text-body transition-colors hover:bg-pine-50 hover:text-pine-800"
                      >
                        <Icon name={item.icon} size={17} />
                        {item.label}
                      </Link>
                    ))}
                  </div>
                  <div className="border-t border-border-subtle p-2">
                    <Link
                      href="/notifications"
                      role="menuitem"
                      onClick={() => setIsAccountMenuOpen(false)}
                      className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-text-body transition-colors hover:bg-pine-50 hover:text-pine-800"
                    >
                      <Icon name="bell" size={17} />
                      <span className="flex-1">Thông báo</span>
                    </Link>
                    <Link
                      href="/settings"
                      role="menuitem"
                      onClick={() => setIsAccountMenuOpen(false)}
                      className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-text-body transition-colors hover:bg-pine-50 hover:text-pine-800"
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
            <Button as="a" href="/login" variant="ghost">Đăng nhập</Button>
            <Button as="a" href="/register">
              {/* Màn hình hẹp (375px) không đủ chỗ cho nhãn đầy đủ — trang bị cuộn ngang. */}
              <span className="sm:hidden">Tạo hồ sơ</span>
              <span className="hidden sm:inline">Tạo hồ sơ miễn phí</span>
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}
