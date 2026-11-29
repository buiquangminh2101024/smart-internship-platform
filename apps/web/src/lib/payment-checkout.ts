import type { CheckoutResponse, JobPromotionType, PaymentProvider } from "@sip/shared-types";

// Dùng chung cho checkout gói và mua lẻ lượt tăng hiển thị (AD-30 đợt 2,
// docs/05-frontend/phases/job-promotions/PLAN.md F4b).

export const PAYMENT_PROVIDERS: { value: PaymentProvider; label: string }[] = [
  { value: "VNPAY", label: "VNPay" },
  { value: "MOMO", label: "Momo" },
  { value: "SEPAY", label: "SePay" },
];

const PENDING_ORDER_KEY = "sip_pending_order_code";
const PENDING_PURCHASE_KEY = "sip_pending_promotion_purchase";

export interface PendingPromotionPurchase {
  orderCode: string;
  type: JobPromotionType;
  quantity: number;
}

// SePay (AD-32) nhận checkout bằng form POST từ trình duyệt, không có link GET
// như VNPay/MoMo — dựng form ẩn với đúng các trường server đã ký rồi submit.
function submitPaymentForm(form: { action: string; fields: Record<string, string> }) {
  const element = document.createElement("form");
  element.method = "POST";
  element.action = form.action;
  element.style.display = "none";
  for (const [name, value] of Object.entries(form.fields)) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    element.appendChild(input);
  }
  document.body.appendChild(element);
  element.submit();
}

/**
 * Chuyển sang cổng thanh toán. Lưu orderCode trước, phòng khi return URL của cổng
 * không giữ nguyên query string — trang return đọc lại từ đây trước tiên.
 */
export function redirectToGateway(result: CheckoutResponse, purchase?: Omit<PendingPromotionPurchase, "orderCode">) {
  window.sessionStorage.setItem(PENDING_ORDER_KEY, result.orderCode);
  if (purchase) {
    window.sessionStorage.setItem(PENDING_PURCHASE_KEY, JSON.stringify({ ...purchase, orderCode: result.orderCode }));
  } else {
    window.sessionStorage.removeItem(PENDING_PURCHASE_KEY);
  }
  if (result.paymentForm) {
    submitPaymentForm(result.paymentForm);
  } else {
    window.location.href = result.paymentUrl;
  }
}

/** Loại và số lượt của lần mua đang chờ (chỉ để hiện "Đã cộng N lượt …" ở trang return). */
export function readPendingPromotionPurchase(orderCode: string): PendingPromotionPurchase | null {
  try {
    const raw = window.sessionStorage.getItem(PENDING_PURCHASE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as PendingPromotionPurchase;
    return value.orderCode === orderCode ? value : null;
  } catch {
    return null;
  }
}

export function formatVnd(amount: number): string {
  return `${amount.toLocaleString("vi-VN")} ₫`;
}
