// Chạy: node --import tsx --test tests/unit/payments/promotion-purchase-payment.test.ts (từ apps/server)
// AD-30 đợt 2 (docs/06-backend/job-promotions/PLAN.md bước 2.2): PaymentsService với payment
// của một lần mua lẻ. Dùng SepayGatewayAdapter thật (cổng có kiểm số tiền) và repository giả.
// - IPN thành công ⇒ kích hoạt lần mua, KHÔNG đụng gói; gọi lại ⇒ không xử lý lần hai.
// - Lệch tiền ⇒ FAILED, lần mua không được kích hoạt.
// - Báo huỷ ⇒ huỷ đúng lần mua, không gọi cancelPending của gói.
// - DEV_SKIP ⇒ kích hoạt ngay; tra đơn trả kind PROMOTION_PURCHASE.
// - Nhật ký / thông báo Admin ghi nội dung lần mua.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PaymentsService } from "../../../src/modules/payments/payments.service";
import { SepayGatewayAdapter } from "../../../src/infrastructure/sepay-gateway-adapter";

const silentLogger = { info: () => {}, warn: () => {}, error: () => {} };
const ORDER_CODE = "SEPAY-pay-2-0A1B2C3D";
const HEADERS = { "x-secret-key": "ipn-secret" };

function buildService(options: { devSkip?: boolean } = {}) {
  const payment = {
    id: "pay-2",
    companySubscriptionId: null as string | null,
    promotionPurchaseId: "purchase-1" as string | null,
    amount: 150000,
    status: "PENDING",
  };
  const transaction: { id: string; paymentId: string; orderCode: string; status: string; providerTransactionId: string | null } = {
    id: "tx-2",
    paymentId: "pay-2",
    orderCode: ORDER_CODE,
    status: "INIT",
    providerTransactionId: null,
  };
  const calls = {
    createdPayments: [] as unknown[],
    subscriptionActivated: [] as string[],
    cancelPending: [] as string[],
    purchaseActivated: [] as string[],
    purchaseCancelled: [] as string[],
    audits: [] as Array<Record<string, unknown>>,
    notifications: [] as Array<Record<string, unknown>>,
  };
  let purchaseStatus: "PENDING" | "ACTIVE" | "CANCELLED" = "PENDING";

  const adapter = new SepayGatewayAdapter({
    config: {
      SEPAY_MERCHANT_ID: "SP-TEST",
      SEPAY_SECRET_KEY: "merchant-secret",
      SEPAY_AUTH_TYPE_SECRET: "ipn-secret",
      SEPAY_CHECKOUT_URL: "https://pay-sandbox.sepay.vn/v1/checkout/init",
      SEPAY_RETURN_URL: "http://localhost:3000/employer/subscription/return/sepay",
    },
    logger: silentLogger,
  });

  const service = new PaymentsService({
    paymentRepository: {
      create: async (data: unknown) => {
        calls.createdPayments.push(data);
        return payment;
      },
      findById: async (id: string) => (id === payment.id ? payment : null),
      updateStatus: async (_id: string, status: string) => {
        payment.status = status;
      },
    },
    transactionRepository: {
      create: async () => {},
      findByOrderCode: async (code: string) => (code === transaction.orderCode ? transaction : null),
      findByProviderTransactionId: async (id: string) => (transaction.providerTransactionId === id ? transaction : null),
      updateStatus: async (_id: string, data: { status: string; providerTransactionId?: string }) => {
        transaction.status = data.status;
        if (data.providerTransactionId) transaction.providerTransactionId = data.providerTransactionId;
      },
    },
    paymentMethodRepository: { findByProcessorType: async () => ({ id: "pm-sepay" }) },
    paymentCallbackLogRepository: { create: async () => {} },
    companySubscriptionRepository: {
      findById: async () => ({ id: "sub-1", companyId: "co-1", plan: { durationDays: 30, name: "Pro" } }),
      cancelActive: async () => {},
      activate: async (id: string) => void calls.subscriptionActivated.push(id),
      cancelPending: async (companyId: string) => void calls.cancelPending.push(companyId),
    },
    paymentGatewayAdapters: { SEPAY: adapter },
    logger: silentLogger,
    config: {
      DEV_SKIP_PAYMENT_GATEWAY: options.devSkip ?? false,
      VNPAY_RETURN_URL: "http://localhost:3000/r/vnpay",
      MOMO_RETURN_URL: "http://localhost:3000/r/momo",
      SEPAY_RETURN_URL: "http://localhost:3000/r/sepay",
    },
    prisma: { $transaction: (fn: (tx: unknown) => Promise<unknown>) => fn({}) },
    companyRepository: { findById: async () => ({ name: "Mây Xanh" }) },
    userRepository: { findAdminIds: async () => ["admin-1"] },
    notificationsService: {
      notifyMany: async (_type: string, _ids: string[], data: Record<string, unknown>) => void calls.notifications.push(data),
    },
    auditLogService: { record: async (entry: Record<string, unknown>) => void calls.audits.push(entry) },
    promotionPurchaseHooks: {
      activate: async (id: string) => {
        calls.purchaseActivated.push(id);
        if (purchaseStatus === "PENDING") purchaseStatus = "ACTIVE";
      },
      cancel: async (id: string) => {
        calls.purchaseCancelled.push(id);
        if (purchaseStatus === "PENDING") purchaseStatus = "CANCELLED";
      },
      getOwnership: async (id: string) => (id === "purchase-1" ? { companyId: "co-1", status: purchaseStatus } : null),
      describe: async () => ({ companyId: "co-1", companyName: "Mây Xanh", description: "3 lượt nổi bật" }),
    },
  } as unknown as ConstructorParameters<typeof PaymentsService>[0]);

  return { service, payment, transaction, calls, purchaseStatus: () => purchaseStatus };
}

function ipnBody(overrides: { amount?: string; transactionId?: string } = {}) {
  return {
    notification_type: "ORDER_PAID",
    order: { order_status: "CAPTURED", order_amount: overrides.amount ?? "150000.00", order_invoice_number: ORDER_CODE },
    transaction: { id: overrides.transactionId ?? "sepay-tx-uuid-2", transaction_status: "APPROVED" },
  };
}

test("createCheckout với promotionPurchaseId ⇒ Payment chỉ trỏ tới lần mua", async () => {
  const { service, calls } = buildService();
  const result = await service.createCheckout({
    provider: "SEPAY",
    promotionPurchaseId: "purchase-1",
    amount: 150000,
    orderInfo: "Thanh toan luot tang hien thi purchase-1",
    clientIp: "127.0.0.1",
  });
  assert.deepEqual(calls.createdPayments, [{ promotionPurchaseId: "purchase-1", amount: 150000, status: "PENDING" }]);
  assert.ok(result.paymentForm);
});

test("IPN thành công ⇒ kích hoạt lần mua, không kích hoạt gói; gọi lại ⇒ không xử lý lần hai", async () => {
  const { service, payment, calls, purchaseStatus } = buildService();
  const first = await service.handleIpn("SEPAY", { data: ipnBody(), headers: HEADERS });
  assert.equal(first.status, 200);
  assert.equal(payment.status, "COMPLETED");
  assert.deepEqual(calls.purchaseActivated, ["purchase-1"]);
  assert.deepEqual(calls.subscriptionActivated, []);
  assert.equal(purchaseStatus(), "ACTIVE");

  await service.handleIpn("SEPAY", { data: ipnBody(), headers: HEADERS });
  assert.deepEqual(calls.purchaseActivated, ["purchase-1"]);
});

test("IPN thành công ⇒ nhật ký và thông báo Admin ghi nội dung lần mua", async () => {
  const { service, calls } = buildService();
  await service.handleIpn("SEPAY", { data: ipnBody(), headers: HEADERS });
  assert.equal(calls.audits.length, 1);
  assert.equal(calls.audits[0]!.summary, "Mây Xanh mua 3 lượt nổi bật (150.000đ)");
  assert.equal(calls.audits[0]!.entityType, "Company");
  assert.equal(calls.notifications[0]!.purchaseDescription, "3 lượt nổi bật");
  assert.equal(calls.notifications[0]!.planName, undefined);
});

test("SePay lệch số tiền ⇒ FAILED, lần mua vẫn PENDING", async () => {
  const { service, payment, calls, purchaseStatus } = buildService();
  const ack = await service.handleIpn("SEPAY", { data: ipnBody({ amount: "1000.00" }), headers: HEADERS });
  assert.equal(ack.status, 200);
  assert.equal(payment.status, "FAILED");
  assert.deepEqual(calls.purchaseActivated, []);
  assert.equal(purchaseStatus(), "PENDING");
});

test("báo huỷ ⇒ huỷ đúng lần mua, không gọi cancelPending của gói", async () => {
  const { service, payment, calls, purchaseStatus } = buildService();
  const status = await service.reportClientCancellation(ORDER_CODE);
  assert.equal(status, "FAILED");
  assert.equal(payment.status, "FAILED");
  assert.deepEqual(calls.purchaseCancelled, ["purchase-1"]);
  assert.deepEqual(calls.cancelPending, []);
  assert.equal(purchaseStatus(), "CANCELLED");
});

test("tra đơn ⇒ kind PROMOTION_PURCHASE kèm công ty và trạng thái lần mua", async () => {
  const { service } = buildService();
  assert.deepEqual(await service.findStatusByOrderCode(ORDER_CODE), {
    status: "PENDING",
    kind: "PROMOTION_PURCHASE",
    promotionPurchaseId: "purchase-1",
    companyId: "co-1",
    promotionPurchaseStatus: "PENDING",
  });
});

test("DEV_SKIP ⇒ kích hoạt lần mua ngay, paymentUrl về trang return", async () => {
  const { service, calls, purchaseStatus } = buildService({ devSkip: true });
  const result = await service.createCheckout({
    provider: "SEPAY",
    promotionPurchaseId: "purchase-1",
    amount: 150000,
    orderInfo: "Thanh toan luot tang hien thi purchase-1",
    clientIp: "127.0.0.1",
  });
  assert.match(result.paymentUrl, /^http:\/\/localhost:3000\/r\/sepay\?orderCode=/);
  assert.deepEqual(calls.purchaseActivated, ["purchase-1"]);
  assert.deepEqual(calls.subscriptionActivated, []);
  assert.equal(purchaseStatus(), "ACTIVE");
});
