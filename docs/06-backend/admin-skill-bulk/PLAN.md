# Duyệt, gộp, từ chối kỹ năng hàng loạt (Backend)

Kế hoạch frontend đi kèm: `docs/05-frontend/phases/admin-skill-bulk/PLAN.md`. Gốc của trang kỹ năng: `docs/06-backend/jobpost-skill-huong-b/PLAN.md` (AD-9).

**Trạng thái: BACKEND ĐÃ CODE (2026-12-20), chưa kiểm qua gateway 8080 (bước 6).** Duyệt plan 2026-12-20. Không migration, không thêm dependency. Ghi chú triển khai ở cuối file.

## Mục tiêu

Admin xử lý nhiều kỹ năng chờ duyệt trong **một trang** (tối đa 10 mục) bằng một lần bấm:

- Duyệt hàng loạt.
- Gộp hàng loạt, mỗi kỹ năng nguồn có đích riêng. "Gộp tất cả vào một kỹ năng" chỉ là trường hợp mọi đích giống nhau.
- Từ chối hàng loạt.

Danh sách đổi sang phân trang bằng số, có sắp xếp và lọc "Nghi trùng" / "Kỹ năng mới".

## Hiện trạng (đọc code 2026-12-20)

| # | Phát hiện | Hệ quả |
|---|---|---|
| H1 | `GET /admin/skills` (`skills.repository.ts` `listForAdmin`) phân trang bằng cursor, 20 mục mỗi lần, cứng `createdAt desc`. Trang admin tự chia 10 mục/trang (`useCursorPagination`). | Không sắp xếp được ở server. Sắp xếp trên giao diện chỉ đúng trong trang đang xem. |
| H2 | Chỉ có thao tác từng mục: `POST /admin/skills/:id/approve`, `/reject`, `/merge`. Đích gộp phải `APPROVED` (409 nếu không). Nguồn phải `PENDING` (`requirePending`). | Cần thêm endpoint hàng loạt. Giữ nguyên quy tắc đích phải đã duyệt. |
| H3 | `merge` và `reject` tự mở `$transaction` riêng. `reject` xoá hẳn skill, liên kết `CandidateSkill`/`JobPostSkill` bị cascade xoá. | Muốn "thành công hết hoặc không làm gì" thì phải tách phần thân ra để chạy trong một transaction chung. |
| H4 | `pendingMatchSkillId` chỉ được gán ở `skill-dedupe.service.ts` khi điểm rơi vào vùng xám, trỏ tới kỹ năng đã duyệt gần nhất. Cron `catalog-suggestion-queue.job.ts` hỏi LLM rồi tự gộp các mục này. | "Nghi trùng" = `PENDING` và `pendingMatchSkillId` khác null. Mục nghi trùng có thể **tự biến mất** do cron gộp trong lúc admin đang xem (xem B4). |
| H5 | `rescoreMarker.markSkillHolders(ids, change)` nhận một mảng id. | Gọi **một lần** cho cả lượt hàng loạt. |
| H6 | Nhật ký ghi sau khi commit (AD-16), mỗi kỹ năng một dòng `CATALOG_ENTRY_APPROVED` / `_REJECTED` / `_MERGED`. | Giữ nguyên: mỗi kỹ năng vẫn một dòng nhật ký. |
| H7 | `GET /admin/skills` chỉ có một nơi gọi là `admin/(console)/skills/page.tsx`. | Đổi hình dạng tham số an toàn, không ảnh hưởng chỗ khác. |

## Quyết định

| # | Quyết định |
|---|---|
| B1 | **Phân trang bằng số** cho `GET /admin/skills`: thêm `page` (≥ 1), `pageSize` cố định **10**. Bỏ `cursor`, vì chỉ trang admin dùng (H7). Trả thêm `total`. Cách làm giống `findOwnedByCompanyPage` (commit `f1e6c89`): `skip/take` + `count` cùng điều kiện, thứ tự hoà theo `id`. |
| B2 | **Sắp xếp** `sort`: `newest` (mặc định, `createdAt desc`), `oldest`, `name_asc`, `name_desc`, `suggestion` (tên kỹ năng gợi ý A→Z, rồi tên của chính mục đó A→Z; mục không có gợi ý xếp cuối). Mọi kiểu đều thêm `id` cuối cùng để hoà ổn định. |
| B3 | **Lọc** `match`: `suspected` (có `pendingMatchSkillId`) hoặc `new` (không có). Chỉ hợp lệ khi `status=PENDING`. Khi `status=PENDING`, phản hồi có thêm `counts: { suspected, new }` để giao diện hiện số trên hai nút lọc. |
| B4 | **Thành công hết hoặc không làm gì.** Mỗi endpoint hàng loạt chạy trong **một** transaction. Bước đầu trong transaction: đọc lại mọi nguồn. Có mục không còn `PENDING` hoặc đã bị xoá (admin khác hoặc cron vừa xử lý) thì trả **409** kèm danh sách tên mục đó, không đổi gì. |
| B5 | **Giới hạn**: mỗi request 1–10 mục (`ADMIN_SKILL_BULK_MAX = 10`, bằng cỡ trang). Id trùng trong cùng request thì 400. |
| B6 | **Gộp hàng loạt** nhận `items: [{ sourceId, targetId }]`. Kiểm: đích tồn tại và `APPROVED`; đích không được là một nguồn trong cùng lượt; `sourceId ≠ targetId`. Vi phạm thì 400/409 như thao tác từng mục, không đổi gì. |
| B7 | **Giữ nguyên** ba endpoint từng mục (không xoá chức năng hiện có). Nút trên từng thẻ vẫn dùng chúng. |
| B8 | **Chấm lại điểm**: một lần `markSkillHolders(allSourceIds, …)` bọc cả transaction. |
| B9 | **Nhật ký**: sau commit, ghi mỗi kỹ năng một dòng như hiện tại, `metadata` thêm `bulk: true` (và `targetId` với gộp). Không thêm loại hành động mới, để trang nhật ký và dashboard không phải sửa. |
| B10 | **Thời gian transaction**: gộp 10 mục có thể vượt 5 giây mặc định của Prisma trên Neon. Đặt `{ maxWait: 10_000, timeout: 30_000 }` như `match-score.repository.ts`. Đo thực tế ở bước kiểm. |

## API

### `GET /admin/skills` (đổi)

Query: `status?` (`PENDING` | `APPROVED`), `match?` (`suspected` | `new`, chỉ đi với `PENDING`), `sort?` (B2), `page?` (mặc định 1, tối đa 500).

Phản hồi: `PaginatedResponse<AdminSkillDto>` có `total`, `hasMore = page * 10 < total`, cộng `counts?: { suspected: number; new: number }`.

### `POST /admin/skills/bulk-approve` (mới)

Body: `{ ids: string[] }` (1–10). Phản hồi: `{ count: number }` (`BulkSkillResult`).

### `POST /admin/skills/bulk-reject` (mới)

Body: `{ ids: string[] }` (1–10). Phản hồi: `{ count: number }`.

### `POST /admin/skills/bulk-merge` (mới)

Body: `{ items: { sourceId: string; targetId: string }[] }` (1–10). Phản hồi: `{ count: number }`.

Lỗi chung của ba endpoint mới:

| Mã | Khi nào | Thông báo |
|---|---|---|
| 400 | Sai số lượng, id trùng, nguồn = đích, đích nằm trong danh sách nguồn | Câu tiếng Việt cụ thể, ví dụ "Kỹ năng đích không được là một kỹ năng đang được gộp" |
| 404 | Đích không tồn tại | "Không tìm thấy kỹ năng đích" |
| 409 | Nguồn không còn chờ duyệt / đã bị xoá; đích chưa duyệt | Liệt kê tên: "Các kỹ năng sau đã được xử lý: ReactJS, Nodejs. Tải lại danh sách rồi thử lại." |

## Các bước

| Bước | Việc | File |
|---|---|---|
| 0 | Shared types: `AdminSkillSort`, `AdminSkillMatchFilter`, `AdminSkillListResponse` (= `PaginatedResponse<AdminSkillDto> & { counts? }`), `BulkSkillIdsRequest`, `BulkMergeSkillsRequest`, các kiểu phản hồi. | `packages/shared-types/src/index.ts` |
| 1 | DTO zod: sửa `adminSkillListQuerySchema` (`page`, `sort`, `match`, refine `match` chỉ đi với `PENDING`); thêm `bulkSkillIdsSchema`, `bulkMergeSkillsSchema` (giới hạn, id trùng, nguồn = đích, đích nằm trong nguồn). | `skills.dto.ts` |
| 2 | Repository: `listForAdminPage(filter, sort, page)` thay `listForAdmin`; `countPendingByMatch()`. Tách thân của `approve` / `reject` / `merge` thành hàm nhận `tx`, rồi thêm `approveMany`, `rejectMany`, `mergeMany` chạy trong một transaction (B4, B10). Hàm từng mục gọi lại hàm nhận `tx` để không nhân đôi logic. | `skills.repository.ts` |
| 3 | Service: `listForAdmin` mới; `bulkApprove`, `bulkReject`, `bulkMerge` (kiểm B4 / B6 trong transaction, B8, B9). Lỗi 409 liệt kê tên mục. | `skills.service.ts` |
| 4 | Controller + routes: ba route `POST /admin/skills/bulk-*`, khai báo **trước** `/admin/skills/:id/...`. | `skills.controller.ts`, `skills.routes.ts` |
| 5 | Unit test (mục dưới). | `apps/server/tests/unit/catalog/` |
| 6 | Kiểm qua gateway 8080 bằng tài khoản admin: lọc, sắp xếp, ba thao tác hàng loạt, ca 409 (mở hai tab, xử lý một mục ở tab kia). Đo thời gian gộp 10 mục. | |
| 7 | Cập nhật tài liệu: `FEATURE_BACKLOG.md` (dòng trang Admin kỹ năng), ghi chú triển khai cuối file này. | |

## Unit test (dự kiến, chạy `npm test --workspace apps/server`)

`admin-skill-list-page.test.ts` (Prisma giả trong bộ nhớ, như `job-post-owned-page.test.ts`):

1. Trang 1 / 2 / trang cuối đúng 10 mục, `total` và `hasMore` đúng.
2. Năm kiểu sắp xếp đúng thứ tự; hoà theo `id`; `suggestion` đưa mục không có gợi ý xuống cuối.
3. `match=suspected` / `new` lọc đúng; `counts` đúng; `match` mà không có `status=PENDING` bị 400.

`admin-skill-bulk.test.ts` (repository và service giả):

4. Duyệt 3 mục: cả 3 thành `APPROVED`, 3 dòng nhật ký `bulk: true`, `markSkillHolders` gọi một lần với đủ 3 id.
5. Từ chối 3 mục: cả 3 bị xoá, 3 dòng nhật ký.
6. Gộp 3 mục, 2 đích khác nhau: liên kết chuyển đúng đích, tên nguồn thành alias của đích.
7. Gộp 3 mục cùng một đích.
8. Một nguồn đã không còn `PENDING`: 409 kèm tên, **không mục nào đổi**, không có nhật ký.
9. Đích `PENDING`: 409. Đích không tồn tại: 404. Đích là một nguồn trong lượt: 400.
10. 0 mục, 11 mục, id trùng: 400 (test schema).
11. Endpoint từng mục vẫn chạy như cũ sau khi tách hàm (chạy lại test hiện có).

## Ngoài phạm vi

- Gộp hai kỹ năng **đã duyệt** trùng nhau (dòng trong `FEATURE_BACKLOG.md` mục kỹ năng). Vẫn dùng script `merge-duplicate-skills`.
- Ô tìm theo tên `?q=` (dòng backlog 2026-10-18).
- Trường / ngành ở `/admin/education-catalog`: chưa làm hàng loạt.

## Cập nhật quyển báo cáo sau khi xong

- Bảng 3.2 và mục 1.4: sửa mô tả UC28 (thêm danh mục kỹ năng, duyệt / gộp / từ chối nhiều mục).
- Số test đơn vị ở Tóm tắt, mục 4.3.6, mục 5.1, phụ lục phân công, Bảng PL.11 (dòng `catalog`): lấy số từ lần chạy sau khi xong.

## Ghi chú triển khai (2026-12-20)

- Bước 0–5 xong. `npm test` (apps/server): 985/985 đạt (thêm 23 test: `admin-skill-list-page.test.ts` 9, `admin-skill-bulk.test.ts` 14). `tsc --noEmit` sạch, kể cả hai file test mới.
- Khác plan: ba endpoint hàng loạt cùng trả `{ count }` (`BulkSkillResult`) thay vì `approved` / `rejected` / `merged`, vì giao diện chỉ cần số mục đã xử lý.
- `docs/04-api` chưa có trang cho `/admin/skills`, nên bước 7 bỏ phần đó.
- Repository: thân của `reject` / `merge` tách thành `rejectInTx` / `mergeInTx` dùng chung cho thao tác từng mục và hàng loạt. Script `merge-duplicate-skills` và cron `catalog-suggestion-queue` vẫn gọi `merge()` như cũ.
- Kiểm trạng thái hai lần: service đọc trước để báo lỗi kèm tên; repository kiểm lại trong transaction và ném `SkillsChangedError`, service đổi thành 409. Mục đã bị xoá thì không còn tên, chỉ báo số mục.
- Thứ tự `suggestion` dựa vào việc Postgres đặt NULL cuối khi ASC. Test dùng Prisma giả, nên cần xác nhận lại trên Neon ở bước 6.
- Cho tới khi làm frontend: trang `/admin/skills` vẫn gửi `cursor`, server bỏ qua và luôn trả trang 1, nên nút sang trang trên trang cũ không còn đúng.

