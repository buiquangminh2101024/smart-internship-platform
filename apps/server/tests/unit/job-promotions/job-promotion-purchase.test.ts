// Chạy: node --import tsx --test tests/unit/job-promotions/job-promotion-purchase.test.ts (từ apps/server)
// Mua lẻ lượt tăng hiển thị (AD-30 đợt 2, docs/06-backend/job-promotions/PLAN.md bước 2.2):
// checkout, kích hoạt / huỷ idempotent, kiểm quyền ở trang return dùng chung với mua gói.
import { test } from "node:test";
import assert from "node:assert/strict";
import { JobPromotionPurchaseService, toJobPromotionPurchaseDto } from "../../../src/modules/job-promotions/job-promotion-purchase.service";
import type { PurchaseWithDetails } from "../../../src/modules/job-promotions/job-promotion-purchase.repository";
import { SubscriptionsService } from "../../../src/modules/subscriptions/subscriptions.service";
import type { PaymentOrderStatus } from "../../../src/modules/payments/payments.service";
import { AppError } from "../../../src/shared/errors/AppError";

const logger = { info: () => {}, warn: () => {}, error: () => {} };

async function rejectsWith(promise: Promise<unknown>, status: number, code?: string): Promise<void> {
  await assert.rejects(promise, (error: unknown) => {
    assert.ok(error instanceof AppError);
    assert.equal(error.statusCode, status);
    if (code) assert.equal(error.code, code);
    return true;
  });
}

function setup(options: {
  isCompanyAdmin?: boolean;
  hasSubscription?: boolean;
  product?: { type: "FEATURED" | "URGENT" | "REFRESH"; unitPrice: number; durationDays: number | null; isActive: boolean } | null;
  purchaseStatus?: "PENDING" | "ACTIVE" | "CANCELLED";
  subscriptionStatus?: string;
} = {}) {
  const calls = {
    created: [] as Array<Record<string, unknown>>,
    checkouts: [] as Array<Record<string, unknown>>,
    transitions: [] as Array<{ id: string; status: string }>,
    warnings: [] as unknown[],
  };
  let status = options.purchaseStatus ?? "PENDING";
  const product = options.product === undefined ? { type: "FEATURED" as const, unitPrice: 50000, durationDays: 7, isActive: true } : options.product;

  const service = new JobPromotionPurchaseService({
    jobPromotionPurchaseRepository: {
      create: async (data: Record<string, unknown>) => {
        calls.created.push(data);
        return { id: "purchase-1", ...data };
      },
      transitionFromPending: async (id: string, next: "ACTIVE" | "CANCELLED") => {
        if (status !== "PENDING") return false;
        status = next;
        calls.transitions.push({ id, status: next });
        return true;
      },
      findWithContext: async () => ({
        id: "purchase-1",
        companyId: "co-1",
        companySubscriptionId: "sub-1",
        type: "FEATURED",
        quantity: 3,
        company: { name: "Mây Xanh" },
        companySubscription: { status: options.subscriptionStatus ?? "ACTIVE", endDate: new Date(Date.now() + 86_400_000) },
      }),
      findById: async () => ({ id: "purchase-1", companyId: "co-1", status }),
    } as never,
    jobPromotionAdminRepository: { findProduct: async () => product } as never,
    companySubscriptionRepository: {
      findActiveByCompany: async () => (options.hasSubscription === false ? null : { id: "sub-1" }),
    } as never,
    employerRepository: {
      findByUserId: async () => ({ id: "emp-1", companyId: "co-1", isCompanyAdmin: options.isCompanyAdmin ?? true }),
    } as never,
    paymentsService: {
      createCheckout: async (params: Record<string, unknown>) => {
        calls.checkouts.push(params);
        return { paymentUrl: "https://pay.example/checkout", orderCode: "VNPAY-pay-1-AAAA" };
      },
    } as never,
    logger: { ...logger, warn: (...args: unknown[]) => void calls.warnings.push(args) } as never,
  });
  return { service, calls, status: () => status };
}

test("checkout: chụp đơn giá / số ngày, amount = số lượt × đơn giá, thanh toán cho lần mua", async () => {
  const { service, calls } = setup();
  const result = await service.checkout("u-1", { type: "FEATURED", quantity: 3, provider: "VNPAY" }, "127.0.0.1");
  assert.deepEqual(calls.created, [
    {
      companyId: "co-1",
      companySubscriptionId: "sub-1",
      employerId: "emp-1",
      type: "FEATURED",
      quantity: 3,
      unitPrice: 50000,
      durationDays: 7,
      amount: 150000,
    },
  ]);
  assert.deepEqual(calls.checkouts, [
    {
      provider: "VNPAY",
      promotionPurchaseId: "purchase-1",
      amount: 150000,
      orderInfo: "Thanh toan luot tang hien thi purchase-1",
      clientIp: "127.0.0.1",
    },
  ]);
  assert.equal(result.orderCode, "VNPAY-pay-1-AAAA");
});

test("checkout làm mới: không có số ngày", async () => {
  const { service, calls } = setup({ product: { type: "REFRESH", unitPrice: 10000, durationDays: null, isActive: true } });
  await service.checkout("u-1", { type: "REFRESH", quantity: 2, provider: "MOMO" }, "127.0.0.1");
  assert.equal(calls.created[0]!.durationDays, null);
  assert.equal(calls.created[0]!.amount, 20000);
});

test("checkout: không phải quản trị viên công ty ⇒ 403, không tạo gì", async () => {
  const { service, calls } = setup({ isCompanyAdmin: false });
  await rejectsWith(service.checkout("u-1", { type: "FEATURED", quantity: 1, provider: "VNPAY" }, "127.0.0.1"), 403);
  assert.equal(calls.created.length, 0);
});

test("checkout: không có gói ACTIVE ⇒ 409 NO_ACTIVE_SUBSCRIPTION", async () => {
  const { service, calls } = setup({ hasSubscription: false });
  await rejectsWith(
    service.checkout("u-1", { type: "FEATURED", quantity: 1, provider: "VNPAY" }, "127.0.0.1"),
    409,
    "NO_ACTIVE_SUBSCRIPTION",
  );
  assert.equal(calls.created.length, 0);
});

test("checkout: loại đang tắt bán lẻ hoặc chưa có ⇒ 409 PRODUCT_NOT_AVAILABLE", async () => {
  const off = setup({ product: { type: "FEATURED", unitPrice: 50000, durationDays: 7, isActive: false } });
  await rejectsWith(
    off.service.checkout("u-1", { type: "FEATURED", quantity: 1, provider: "VNPAY" }, "127.0.0.1"),
    409,
    "PRODUCT_NOT_AVAILABLE",
  );
  const missing = setup({ product: null });
  await rejectsWith(
    missing.service.checkout("u-1", { type: "FEATURED", quantity: 1, provider: "VNPAY" }, "127.0.0.1"),
    409,
    "PRODUCT_NOT_AVAILABLE",
  );
});

test("activate: PENDING → ACTIVE một lần; gọi lại không đổi", async () => {
  const { service, calls, status } = setup();
  await service.activate("purchase-1");
  await service.activate("purchase-1");
  assert.deepEqual(calls.transitions, [{ id: "purchase-1", status: "ACTIVE" }]);
  assert.equal(status(), "ACTIVE");
  assert.equal(calls.warnings.length, 0);
});

test("activate sau khi gói đã đổi (Q4) ⇒ vẫn ACTIVE, ghi cảnh báo", async () => {
  const { service, calls, status } = setup({ subscriptionStatus: "CANCELLED" });
  await service.activate("purchase-1");
  assert.equal(status(), "ACTIVE");
  assert.equal(calls.warnings.length, 1);
});

test("cancel: lần mua đã ACTIVE (IPN về trước) ⇒ giữ ACTIVE", async () => {
  const { service, status } = setup({ purchaseStatus: "ACTIVE" });
  await service.cancel("purchase-1");
  assert.equal(status(), "ACTIVE");
});

test("describe: nội dung cho nhật ký / thông báo", async () => {
  const { service } = setup();
  assert.deepEqual(await service.describe("purchase-1"), {
    companyId: "co-1",
    companyName: "Mây Xanh",
    description: "3 lượt nổi bật",
  });
});

// ─── Trang return dùng chung (SubscriptionsService) ─────────────────────────

function subscriptionsService(order: PaymentOrderStatus | null, companyId = "co-1") {
  const calls = { cancelled: 0, subscriptionLookups: 0 };
  const service = new SubscriptionsService({
    prisma: {} as never,
    subscriptionPlanRepository: {} as never,
    companySubscriptionRepository: {
      findById: async () => {
        calls.subscriptionLookups++;
        return { id: "sub-1", companyId: "co-1", status: "ACTIVE" };
      },
    } as never,
    employerRepository: { findByUserId: async () => ({ id: "emp-1", companyId }) } as never,
    paymentsService: {
      findStatusByOrderCode: async () =>
        order?.kind === "PROMOTION_PURCHASE" && calls.cancelled > 0 ? { ...order, promotionPurchaseStatus: "CANCELLED" } : order,
      reportClientCancellation: async () => {
        calls.cancelled++;
        return "FAILED";
      },
    } as never,
  } as unknown as ConstructorParameters<typeof SubscriptionsService>[0]);
  return { service, calls };
}

const PURCHASE_ORDER: PaymentOrderStatus = {
  status: "COMPLETED",
  kind: "PROMOTION_PURCHASE",
  promotionPurchaseId: "purchase-1",
  companyId: "co-1",
  promotionPurchaseStatus: "ACTIVE",
};

test("trạng thái đơn mua lẻ ⇒ kind + promotionPurchaseStatus, không tra gói", async () => {
  const { service, calls } = subscriptionsService(PURCHASE_ORDER);
  assert.deepEqual(await service.getPaymentStatusByOrderCode("u-1", "VNPAY-x"), {
    status: "COMPLETED",
    kind: "PROMOTION_PURCHASE",
    promotionPurchaseStatus: "ACTIVE",
  });
  assert.equal(calls.subscriptionLookups, 0);
});

test("đơn mua lẻ của công ty khác ⇒ 404, không huỷ", async () => {
  const { service, calls } = subscriptionsService(PURCHASE_ORDER, "co-other");
  await rejectsWith(service.getPaymentStatusByOrderCode("u-1", "VNPAY-x"), 404);
  await rejectsWith(service.reportPaymentCancellation("u-1", "VNPAY-x"), 404);
  assert.equal(calls.cancelled, 0);
});

test("báo huỷ đơn mua lẻ ⇒ trả trạng thái lần mua sau khi huỷ", async () => {
  const { service } = subscriptionsService({ ...PURCHASE_ORDER, status: "PENDING", promotionPurchaseStatus: "PENDING" });
  assert.deepEqual(await service.reportPaymentCancellation("u-1", "VNPAY-x"), {
    status: "FAILED",
    kind: "PROMOTION_PURCHASE",
    promotionPurchaseStatus: "CANCELLED",
  });
});

test("đơn mua gói ⇒ như cũ, thêm kind SUBSCRIPTION", async () => {
  const { service } = subscriptionsService({ status: "COMPLETED", kind: "SUBSCRIPTION", companySubscriptionId: "sub-1" });
  assert.deepEqual(await service.getPaymentStatusByOrderCode("u-1", "VNPAY-x"), {
    status: "COMPLETED",
    kind: "SUBSCRIPTION",
    companySubscriptionStatus: "ACTIVE",
  });
});

test("DTO lịch sử: subscriptionState theo trạng thái và hạn của gói (gói bị thay giữ endDate)", () => {
  const now = new Date("2026-11-29T12:00:00Z");
  const later = new Date("2027-02-27T07:31:00Z");
  const earlier = new Date("2026-11-01T00:00:00Z");
  const purchase = (status: string, endDate: Date) =>
    ({
      id: "p1",
      type: "FEATURED",
      quantity: 5,
      unitPrice: 20000,
      durationDays: 7,
      amount: 100000,
      status: "ACTIVE",
      activatedAt: now,
      createdAt: now,
      employer: { user: { email: "hr@example.com" } },
      companySubscription: { status, endDate },
      _count: { promotions: 0 },
    }) as unknown as PurchaseWithDetails;
  assert.equal(toJobPromotionPurchaseDto(purchase("ACTIVE", later), now).subscriptionState, "ACTIVE");
  assert.equal(toJobPromotionPurchaseDto(purchase("CANCELLED", later), now).subscriptionState, "REPLACED");
  assert.equal(toJobPromotionPurchaseDto(purchase("ACTIVE", earlier), now).subscriptionState, "EXPIRED");
  assert.equal(toJobPromotionPurchaseDto(purchase("EXPIRED", earlier), now).subscriptionState, "EXPIRED");
});
