// AD-35 (Phase 14, H14): dữ liệu giả dùng email thuộc tên miền dành riêng cho thử nghiệm
// (RFC 2606, RFC 6761). Gửi thật tới các địa chỉ này chỉ bị trả về và làm cạn hạn mức
// người nhận mỗi ngày của Gmail, nên adapter gửi thật bỏ qua chúng.

/** Đuôi cấp cao nhất dành riêng (RFC 2606 §2, RFC 6761 §6). */
const RESERVED_TLDS = ["local", "test", "invalid", "example", "localhost"];

/** Tên miền cấp hai dành riêng (RFC 2606 §3). */
const RESERVED_DOMAINS = ["example.com", "example.org", "example.net"];

/**
 * true nếu địa chỉ thuộc tên miền dành riêng cho thử nghiệm (kể cả tên miền con,
 * ví dụ `a@mail.example.com`), hoặc không có phần tên miền: không gửi được.
 */
export function isReservedTestEmail(address: string): boolean {
  const at = address.lastIndexOf("@");
  if (at < 0) return true;

  const domain = address.slice(at + 1).trim().toLowerCase().replace(/\.$/, "");
  if (!domain) return true;

  const tld = domain.slice(domain.lastIndexOf(".") + 1);
  if (RESERVED_TLDS.includes(tld)) return true;

  return RESERVED_DOMAINS.some((reserved) => domain === reserved || domain.endsWith(`.${reserved}`));
}
