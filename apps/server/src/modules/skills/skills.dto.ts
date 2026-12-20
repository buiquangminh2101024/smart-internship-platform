import { z } from "zod";

export const MAX_SKILL_NAME_LENGTH = 50;

// Ít nhất một chữ cái hoặc chữ số (unicode-aware nên "Tiếng Nhật" hợp lệ,
// "!!!---" thì không).
const HAS_LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

/**
 * Validate đầu vào — KHÁC với chuẩn hoá ở skill-normalize.util.ts: chuẩn hoá chỉ
 * biến đổi chuỗi để so khớp, còn ở đây là từ chối thẳng input rác trước khi
 * chạm tới rate-limit và pipeline (PLAN quyết định 8).
 *
 * Lưu ý: rule "không có từ 1 ký tự" chỉ áp dụng cho tên người dùng TỰ GÕ qua
 * endpoint này. Skill seed sẵn tên một ký tự ("C", "R") ghi thẳng vào DB bằng
 * scripts/seed.ts nên không bị ảnh hưởng.
 */
export const suggestSkillSchema = z.object({
  // superRefine + return sớm thay vì chuỗi .refine(): các quy tắc chồng lên nhau
  // (chuỗi rỗng vi phạm cả ba) nên nếu để zod chạy hết, người dùng nhận một
  // thông báo gộp ba lỗi cho cùng một sai sót.
  name: z
    .string()
    .trim()
    .max(MAX_SKILL_NAME_LENGTH, `Tên kỹ năng không được dài quá ${MAX_SKILL_NAME_LENGTH} ký tự`)
    .superRefine((value, ctx) => {
      if (!value) {
        ctx.addIssue({ code: "custom", message: "Tên kỹ năng không được để trống" });
        return;
      }
      if (!HAS_LETTER_OR_DIGIT.test(value)) {
        ctx.addIssue({ code: "custom", message: "Tên kỹ năng phải có ít nhất một chữ cái hoặc chữ số" });
        return;
      }
      if (value.split(/\s+/).some((word) => word.length === 1)) {
        ctx.addIssue({ code: "custom", message: "Tên kỹ năng không được chứa từ chỉ có một ký tự" });
      }
    }),
});

export const ADMIN_SKILL_LIST_MAX_PAGE = 500;
/** Số mục tối đa mỗi lượt hàng loạt, bằng cỡ trang (`ADMIN_SKILL_PAGE_SIZE`): Admin chỉ xử lý trong một trang. */
export const ADMIN_SKILL_BULK_MAX = 10;

export const adminSkillListQuerySchema = z
  .object({
    status: z.enum(["APPROVED", "PENDING"]).optional(),
    match: z.enum(["suspected", "new"]).optional(),
    sort: z.enum(["newest", "oldest", "name_asc", "name_desc", "suggestion"]).default("newest"),
    page: z.coerce.number().int().min(1).max(ADMIN_SKILL_LIST_MAX_PAGE).default(1),
  })
  .refine((query) => !query.match || query.status === "PENDING", {
    message: "Bộ lọc nghi trùng / kỹ năng mới chỉ dùng cho kỹ năng chờ duyệt",
    path: ["match"],
  });

export type AdminSkillListQuery = z.infer<typeof adminSkillListQuerySchema>;

const skillIdSchema = z.string().trim().min(1, "Thiếu mã kỹ năng");

export const bulkSkillIdsSchema = z.object({
  ids: z
    .array(skillIdSchema)
    .min(1, "Chọn ít nhất một kỹ năng")
    .max(ADMIN_SKILL_BULK_MAX, `Mỗi lượt xử lý tối đa ${ADMIN_SKILL_BULK_MAX} kỹ năng`)
    .refine((ids) => new Set(ids).size === ids.length, "Danh sách kỹ năng bị trùng"),
});

export const bulkMergeSkillsSchema = z.object({
  items: z
    .array(z.object({ sourceId: skillIdSchema, targetId: skillIdSchema }))
    .min(1, "Chọn ít nhất một kỹ năng")
    .max(ADMIN_SKILL_BULK_MAX, `Mỗi lượt xử lý tối đa ${ADMIN_SKILL_BULK_MAX} kỹ năng`)
    .superRefine((items, ctx) => {
      const sources = new Set(items.map((item) => item.sourceId));
      if (sources.size !== items.length) {
        ctx.addIssue({ code: "custom", message: "Danh sách kỹ năng bị trùng" });
        return;
      }
      if (items.some((item) => item.sourceId === item.targetId)) {
        ctx.addIssue({ code: "custom", message: "Không thể gộp một kỹ năng vào chính nó" });
        return;
      }
      // Đích cũng bị gộp đi trong cùng lượt thì liên kết chuyển sang rồi lại mất theo.
      if (items.some((item) => sources.has(item.targetId))) {
        ctx.addIssue({ code: "custom", message: "Kỹ năng đích không được là một kỹ năng đang được gộp" });
      }
    }),
});

export const mergeSkillSchema = z.object({
  targetSkillId: z.string().trim().min(1, "Vui lòng chọn kỹ năng đích để gộp"),
});
