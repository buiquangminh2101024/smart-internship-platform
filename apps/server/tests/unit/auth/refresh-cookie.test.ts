// Chạy: node --import tsx --test tests/unit/auth/refresh-cookie.test.ts (từ apps/server)
// AD-36 — cookie HttpOnly chứa refresh token, mỗi khu vực một cookie.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  REFRESH_COOKIE_PATH,
  clearRefreshCookieOptions,
  readCookie,
  refreshCookieName,
  refreshCookieOptions,
} from "../../../src/modules/auth/refresh-cookie";

test("tên cookie theo role, mỗi khu vực một cookie", () => {
  assert.equal(refreshCookieName("CANDIDATE"), "sip_rt_candidate");
  assert.equal(refreshCookieName("EMPLOYER"), "sip_rt_employer");
  assert.equal(refreshCookieName("ADMIN"), "sip_rt_admin");
});

test("thuộc tính cookie: HttpOnly, Strict, path auth, sống bằng refresh token", () => {
  const dev = refreshCookieOptions({ NODE_ENV: "development", JWT_REFRESH_EXPIRY: "7d" });
  assert.equal(dev.httpOnly, true);
  assert.equal(dev.sameSite, "strict");
  assert.equal(dev.path, REFRESH_COOKIE_PATH);
  assert.equal(dev.secure, false);
  assert.equal(dev.maxAge, 7 * 24 * 60 * 60 * 1000);
  assert.equal(refreshCookieOptions({ NODE_ENV: "production", JWT_REFRESH_EXPIRY: "7d" }).secure, true);
});

test("xoá cookie dùng cùng path và thuộc tính, không có maxAge", () => {
  const clear = clearRefreshCookieOptions({ NODE_ENV: "production", JWT_REFRESH_EXPIRY: "7d" });
  assert.equal(clear.path, REFRESH_COOKIE_PATH);
  assert.equal(clear.httpOnly, true);
  assert.equal(clear.secure, true);
  assert.equal(clear.maxAge, undefined);
});

test("đọc cookie từ header", () => {
  const header = "sip_session_candidate=1; sip_rt_candidate=abc.def.ghi; sip_rt_admin=xyz";
  assert.equal(readCookie(header, "sip_rt_candidate"), "abc.def.ghi");
  assert.equal(readCookie(header, "sip_rt_admin"), "xyz");
  assert.equal(readCookie(header, "sip_rt_employer"), null);
  assert.equal(readCookie(undefined, "sip_rt_candidate"), null);
  assert.equal(readCookie("", "sip_rt_candidate"), null);
});

test("không nhầm tên cookie có tiền tố giống nhau, giải mã giá trị", () => {
  assert.equal(readCookie("xsip_rt_candidate=bad; sip_rt_candidate=good", "sip_rt_candidate"), "good");
  assert.equal(readCookie('sip_rt_candidate="a%2Bb"', "sip_rt_candidate"), "a+b");
  assert.equal(readCookie("sip_rt_candidate=%E0%A4%A", "sip_rt_candidate"), null);
  assert.equal(readCookie("sip_rt_candidate=", "sip_rt_candidate"), null);
});
