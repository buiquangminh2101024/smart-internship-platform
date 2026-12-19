"use client";

import { use, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { AuthTokensResponse } from "@sip/shared-types";
import { apiFetch, publicFetch } from "@/lib/api-client";
import { authErrorMessage, hasAuthCode, loginLockedMinutes } from "@/lib/auth-errors";
import { fetchProfileWithToken } from "@/lib/auth";
import { useAdminAuthStore, useCurrentUser } from "@/stores/auth-store";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PasswordChangedNote } from "@/components/auth/PasswordChangedNote";

// Trang bí mật — chỉ email/password, không Google, không link đăng ký, không
// có entry point từ nơi khác (xem AD-1). Sai role cũng chỉ báo lỗi chung,
// không tiết lộ đây là trang dành riêng cho Admin. `?reset=1`: vừa đổi mật khẩu
// ở trang Cài đặt (AD-18, E9).
export default function AdminLoginPage({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  const passwordChanged = use(searchParams).reset === "1";
  const router = useRouter();
  const user = useCurrentUser("admin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleLogout() {
    try {
      // Server đọc và xoá cookie refresh token của khu vực (AD-36).
      await apiFetch("admin", "/auth/logout", { method: "POST", body: "{}" });
    } catch {
      // Ưu tiên clear phía client ngay cả khi API logout thất bại.
    } finally {
      useAdminAuthStore.getState().clear();
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const tokens = await publicFetch<AuthTokensResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      const loggedInUser = await fetchProfileWithToken(tokens.accessToken);

      if (loggedInUser.role !== "ADMIN") {
        // Server đã đặt cookie refresh token của khu vực ứng với tài khoản này
        // (AD-36) ⇒ thu hồi ngay để cookie lạ không nằm lại trong trình duyệt.
        await publicFetch("/auth/logout", {
          method: "POST",
          body: "{}",
          headers: { Authorization: `Bearer ${tokens.accessToken}` },
        }).catch(() => undefined);
        setError("Sai email hoặc mật khẩu");
        return;
      }

      useAdminAuthStore.getState().setSession(tokens, loggedInUser);
      router.push("/admin/dashboard");
    } catch (err) {
      // AD-31 D4: trang Admin không có link Quên mật khẩu nên câu bị chặn không nhắc tới nó.
      setError(
        hasAuthCode(err, "LOGIN_LOCKED")
          ? `Bạn đã nhập sai quá nhiều lần. Thử lại sau ${loginLockedMinutes(err)} phút.`
          : authErrorMessage(err, "Sai email hoặc mật khẩu"),
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (user?.role === "ADMIN") {
    return (
      <div data-role="admin" className="dot-pattern flex min-h-screen items-center justify-center bg-[#0d1117] px-6">
        <div className="animate-fade-up grid w-full max-w-sm gap-4 rounded-2xl border border-white/10 bg-white p-8 text-center shadow-2xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-500 text-white shadow-sm">
            <span className="font-mono text-lg font-extrabold">IH</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-text-strong">Đã đăng nhập</h1>
          <p className="text-sm text-text-muted">Bạn đang đăng nhập với tư cách Admin ({user.email}).</p>
          <Button as="a" href="/admin/dashboard" fullWidth>
            Tổng quan
          </Button>
          <Button as="a" href="/admin/companies" variant="secondary" fullWidth>
            Quản lý công ty
          </Button>
          <Button as="a" href="/admin/jobs" variant="secondary" fullWidth>
            Kiểm duyệt tin tuyển dụng
          </Button>
          <Button variant="ghost" onClick={handleLogout} fullWidth>
            Đăng xuất
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div data-role="admin" className="dot-pattern flex min-h-screen items-center justify-center bg-[#0d1117] px-6">
      <form
        onSubmit={handleSubmit}
        className="animate-fade-up grid w-full max-w-sm gap-5 rounded-2xl border border-white/10 bg-white p-8 shadow-2xl"
      >
        <div className="grid gap-1.5 text-center">
          <span className="mx-auto mb-1 inline-flex w-fit items-center rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand-700">
            Admin Console
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight text-text-strong">Quản trị hệ thống</h1>
          <p className="text-sm text-text-muted">Đăng nhập bằng tài khoản Admin</p>
        </div>
        {passwordChanged ? <PasswordChangedNote /> : null}
        <Input
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
        />
        <Input
          label="Mật khẩu"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
        />
        {error ? (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        ) : null}
        <Button type="submit" loading={submitting} fullWidth>
          Đăng nhập
        </Button>
      </form>
    </div>
  );
}
