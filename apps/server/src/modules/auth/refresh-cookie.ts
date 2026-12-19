import type { CookieOptions } from "express";
import type { Role } from "@sip/shared-types";
import { durationToSeconds } from "../../shared/config/duration";

// AD-36 — Refresh token nằm trong cookie HttpOnly, mỗi khu vực (theo role) một
// cookie để ba khu vực vẫn độc lập như AD-4. Path giới hạn ở /api/auth: trình
// duyệt chỉ gửi cookie kèm các lời gọi auth, không gửi kèm mọi API.
export const REFRESH_COOKIE_PATH = "/api/auth";

export function refreshCookieName(role: Role): string {
  return `sip_rt_${role.toLowerCase()}`;
}

export interface RefreshCookieConfig {
  NODE_ENV: "development" | "production" | "test";
  JWT_REFRESH_EXPIRY: string;
}

function baseOptions(config: RefreshCookieConfig): CookieOptions {
  return {
    httpOnly: true,
    sameSite: "strict",
    secure: config.NODE_ENV === "production",
    path: REFRESH_COOKIE_PATH,
  };
}

/** Tuỳ chọn cho `res.cookie` khi đặt refresh token; sống bằng đúng thời hạn token. */
export function refreshCookieOptions(config: RefreshCookieConfig): CookieOptions {
  return { ...baseOptions(config), maxAge: durationToSeconds(config.JWT_REFRESH_EXPIRY) * 1000 };
}

/** Tuỳ chọn cho `res.clearCookie`: phải cùng path/thuộc tính thì trình duyệt mới xoá. */
export function clearRefreshCookieOptions(config: RefreshCookieConfig): CookieOptions {
  return baseOptions(config);
}

/**
 * Đọc một cookie từ header `Cookie` (không dùng `cookie-parser`, AD-36).
 * Trả null nếu không có, hoặc giá trị mã hoá hỏng.
 */
export function readCookie(header: string | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() !== name) continue;
    const raw = part.slice(separator + 1).trim();
    try {
      const value = decodeURIComponent(raw.startsWith('"') && raw.endsWith('"') ? raw.slice(1, -1) : raw);
      return value || null;
    } catch {
      return null;
    }
  }
  return null;
}
