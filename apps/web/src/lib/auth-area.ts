import type { Role } from "@sip/shared-types";

// Ngữ cảnh auth độc lập theo actor — xem AD-4 (docs/02-architecture/ARCHITECTURE_DECISIONS.md).
// Mỗi area có store/cookie/localStorage key riêng, không đọc chéo nhau.
export type AuthArea = "candidate" | "employer" | "admin";

export function areaForRole(role: Role): AuthArea {
  if (role === "EMPLOYER") return "employer";
  if (role === "ADMIN") return "admin";
  return "candidate";
}

/** Role tương ứng mỗi khu vực — dùng để xin làm mới đúng cookie `sip_rt_<role>` (AD-36). */
export const ROLE_OF_AREA: Record<AuthArea, Role> = {
  candidate: "CANDIDATE",
  employer: "EMPLOYER",
  admin: "ADMIN",
};

export const AREA_HOME: Record<AuthArea, string> = {
  candidate: "/",
  employer: "/employer",
  admin: "/admin",
};

/**
 * Khu vực của một đường dẫn: `/employer*` và `/admin*` thuộc khu riêng, còn
 * lại (kể cả trang công khai) thuộc Candidate — cùng quy tắc với
 * `CandidateSocketRoot` trong `app/provider.tsx`.
 */
export function areaForPath(pathname: string): AuthArea {
  if (/^\/admin(\/|$)/.test(pathname)) return "admin";
  if (/^\/employer(\/|$)/.test(pathname)) return "employer";
  return "candidate";
}
