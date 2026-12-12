// Chạy: node --import tsx --test tests/unit/payments/vnpay-date.test.ts (từ apps/server)
// Phase 14 (2026-12-09): container trên EC2 chạy UTC, formatVnpDate cũ dùng getHours() nên gửi
// vnp_CreateDate/vnp_ExpireDate sớm 7 tiếng và VNPay báo mã 15. VNPay đọc hai giá trị này theo
// giờ Việt Nam (GMT+7), nên kết quả phải đúng giờ Việt Nam bất kể múi giờ của máy chạy server.
// Ép múi giờ của tiến trình test về UTC: cài đặt dùng getHours() sẽ sai cả trên máy dev giờ VN.
process.env.TZ = "UTC";

import { test } from "node:test";
import assert from "node:assert/strict";
import { VnpayGatewayAdapter, formatVnpDate } from "../../../src/infrastructure/vnpay-gateway-adapter";

test("formatVnpDate đổi UTC sang giờ Việt Nam (GMT+7)", () => {
  assert.equal(new Date("2026-12-09T10:09:16Z").getHours(), 10, "tiến trình test phải chạy UTC");
  assert.equal(formatVnpDate(new Date("2026-12-09T10:09:16Z")), "20261209170917");
});

test("formatVnpDate sang ngày hôm sau khi UTC còn ở tối hôm trước", () => {
  assert.equal(formatVnpDate(new Date("2026-12-09T20:30:00Z")), "20261210033000");
  assert.equal(formatVnpDate(new Date("2026-12-31T17:00:05Z")), "20270101000005");
});

test("createCheckoutUrl gửi CreateDate theo giờ Việt Nam và ExpireDate sau 15 phút", async () => {
  const adapter = new VnpayGatewayAdapter({
    config: {
      VNPAY_TMN_CODE: "TESTCODE",
      VNPAY_HASH_SECRET: "secret",
      VNPAY_PAY_URL: "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
      VNPAY_RETURN_URL: "https://minhbqinternhub.xyz/employer/subscription/return/vnpay",
    },
  });

  const before = Date.now();
  const { paymentUrl } = await adapter.createCheckoutUrl({
    orderCode: "ORDER1",
    amount: 100000,
    orderInfo: "Thanh toan goi",
    clientIp: "1.2.3.4",
  });
  const after = Date.now();

  const params = new URL(paymentUrl).searchParams;
  const created = params.get("vnp_CreateDate");
  const expires = params.get("vnp_ExpireDate");
  assert.ok(created && expires);
  assert.ok(
    [formatVnpDate(new Date(before)), formatVnpDate(new Date(after))].includes(created),
    `vnp_CreateDate ${created} phải là giờ Việt Nam lúc gọi`,
  );

  const toUtcMs = (value: string) =>
    Date.UTC(+value.slice(0, 4), +value.slice(4, 6) - 1, +value.slice(6, 8), +value.slice(8, 10), +value.slice(10, 12), +value.slice(12, 14));
  assert.equal(toUtcMs(expires) - toUtcMs(created), 15 * 60 * 1000);
});
