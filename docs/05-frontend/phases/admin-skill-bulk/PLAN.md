# Duyệt, gộp, từ chối kỹ năng hàng loạt (Frontend)

API và quy tắc nghiệp vụ: `docs/06-backend/admin-skill-bulk/PLAN.md` (B1–B10). File này chỉ ghi phần giao diện. Trang: `apps/web/src/app/admin/(console)/skills/page.tsx`. Tuân theo skill `sip-ui` (token, component có sẵn).

**Trạng thái: ĐÃ CODE (2026-12-21), chưa kiểm trên trình duyệt (F-9).** Không thêm dependency. Ghi chú triển khai ở cuối file. Dùng component có sẵn: `Button`, `Badge`, `Card`, `Input`, `Pagination`, `Dialog` / `DialogHeader` / `DialogBody` / `DialogFooter`, `Toast`.

## Quyết định đã chốt với chủ dự án (2026-12-20)

| # | Quyết định |
|---|---|
| F1 | Thao tác hàng loạt chỉ trong **một trang** (10 mục). Đổi trang, đổi bộ lọc, đổi sắp xếp thì bỏ hết các mục đã chọn. |
| F2 | Gộp hàng loạt là **một hộp, một chế độ**: bảng `nguồn → đích`, mỗi dòng có ô chọn đích riêng điền sẵn từ gợi ý, cộng ô "Đặt cùng một đích cho tất cả" ở đầu và nút "Khôi phục gợi ý". |
| F3 | Mỗi dòng trong hộp Duyệt / Gộp / Từ chối có nút **×** để bỏ khỏi lượt. Bỏ ở hộp thì ô tick ngoài danh sách cũng bỏ. Bỏ hết thì hộp tự đóng. |
| F4 | Sắp xếp: Mới thêm (mặc định), Cũ trước, A→Z, Z→A, Theo kỹ năng gợi ý gộp. Sắp xếp ở server. |
| F5 | Chống bấm nhầm, cả 3 lớp: (1) cảnh báo nghi trùng trong hộp Duyệt; (2) bộ lọc Nghi trùng / Kỹ năng mới với nút chính khác nhau; (3) nhãn nút ghi rõ hành động + số lượng, ba hộp khác hình thức, Từ chối tách xa, bỏ chọn sau mỗi lượt. |
| F6 | Có **Từ chối hàng loạt**. |

## Bố cục trang

```
Quản lý kỹ năng
[Chờ duyệt] [Đã duyệt] [Tất cả]                    Sắp xếp: [Mới thêm ▾]
  (khi Chờ duyệt) [Tất cả (24)] [Nghi trùng (9)] [Kỹ năng mới (15)]

[ ] Chọn tất cả 10 kỹ năng trên trang này   [Chọn các mục nghi trùng]

── (khi sắp xếp "Theo kỹ năng gợi ý gộp") ──
[ ] Gợi ý gộp vào React (3)
  [ ] ReactJS     ... Có thể trùng "React"        [Duyệt] [Gộp] [Từ chối]
  [ ] React.js    ...
  [ ] react js    ...
[ ] Gợi ý gộp vào Node.js (1)
  ...
Không có gợi ý
  [ ] Rust        ...

                         « 1 2 3 »

┌ thanh dính dưới màn hình, khi đã chọn ≥ 1 ─────────────────────────────┐
│ Đã chọn 4   [Gộp 4 kỹ năng] [Duyệt 4 kỹ năng]   …   [Từ chối] [Bỏ chọn] │
└────────────────────────────────────────────────────────────────────────┘
```

- Ô tick, ô "chọn tất cả", nút "Chọn các mục nghi trùng" và thanh thao tác chỉ có ở tab **Chờ duyệt**.
- Nút chính trên thanh (lớp 2): ở **Nghi trùng** là Gộp; ở **Kỹ năng mới** là Duyệt; ở **Tất cả** hai nút ngang nhau (đều `secondary`). Từ chối luôn đặt cuối, tách bằng khoảng trống, kiểu `ghost` chữ đỏ.
- Sắp xếp "Theo kỹ năng gợi ý gộp" chỉ hiện khi đang lọc Nghi trùng. Rời bộ lọc đó thì về "Mới thêm".
- Tiêu đề nhóm có ô **chọn cả nhóm** (chỉ chọn các mục của nhóm nằm trong trang này).
- Bộ lọc, sắp xếp và số trang nằm trên URL (`?status=&match=&sort=&page=`) để tải lại trang không mất chỗ.

## Ba hộp thoại

### Hộp Duyệt (lớp 1)

```
Duyệt 5 kỹ năng
⚠ ReactJS   có thể trùng "React"     [Chuyển sang gộp] [×]
⚠ Nodejs    có thể trùng "Node.js"   [Chuyển sang gộp] [×]
  Rust                                                  [×]
  Terraform                                             [×]
  Figma                                                 [×]
[ ] Tôi đã kiểm tra 2 kỹ năng nghi trùng, vẫn duyệt
                                     [Hủy] [Duyệt 5 kỹ năng]
```

- Dòng nghi trùng lên đầu, nền vàng (`marigold`).
- Nút Duyệt khoá khi còn dòng nghi trùng mà chưa tick "vẫn duyệt".
- "Chuyển sang gộp": dòng rời hộp Duyệt, vào danh sách chờ gộp. Đóng hộp Duyệt (hoặc khi hộp hết dòng) thì mở hộp Gộp với các dòng đã chuyển, đích điền sẵn từ gợi ý. Nếu hộp Duyệt vẫn còn dòng thì admin duyệt xong trước, hộp Gộp mở tiếp sau đó.

### Hộp Gộp (F2)

```
Gộp 4 kỹ năng                         Không hoàn tác được
Đặt cùng một đích cho tất cả: [Tìm kỹ năng đã duyệt ▾]  [Khôi phục gợi ý]
ReactJS   →  [React     ▾]  gợi ý                    [×]
React.js  →  [React     ▾]  gợi ý                    [×]
react js  →  [Chọn đích ▾]  ⚠ chưa chọn               [×]
Nodejs    →  [Node.js   ▾]  gợi ý                    [×]
Kết quả: React ← 3 kỹ năng (37 nơi đang dùng) · Node.js ← 1 kỹ năng
                                       [Hủy] [Gộp 4 kỹ năng]
```

- Ô chọn đích: tìm trong danh mục đã duyệt (`useSkills()`, như `MergePanel` hiện tại), loại các mục đang là nguồn trong lượt.
- Dòng chưa có đích: nền vàng. Nút Gộp khoá tới khi mọi dòng có đích.
- Đổi đích bằng tay thì nhãn "gợi ý" đổi thành "đã đổi". "Khôi phục gợi ý" trả mọi dòng về giá trị ban đầu.
- Dòng "Kết quả" nhóm theo đích, cộng `usageCount` của các nguồn.

### Hộp Từ chối

- Danh sách tên + nút × mỗi dòng. Mục có `usageCount > 0` ghi "N nơi đang dùng sẽ mất kỹ năng này" (từ chối xoá liên kết).
- Câu "Không hoàn tác được". Nút xác nhận màu đỏ: "Từ chối 3 kỹ năng".

## Sau mỗi lượt

- Thành công: `Toast` "Đã gộp 4 kỹ năng", bỏ chọn hết, tải lại trang hiện tại. Nếu trang hiện tại trống và không phải trang 1 thì lùi một trang (như `/employer/jobs`).
- Làm mới `["adminSkills"]`, `["catalog", "skills"]` và query tổng quan admin (`useAdminDashboardOverview`) để số "kỹ năng chờ duyệt" trên thanh bên cập nhật. Hiện tại trang không làm mới query này, nên sửa luôn.
- Lỗi 409: hộp vẫn mở, hiện câu lỗi của server (có tên mục đã bị xử lý), kèm nút "Tải lại danh sách" (bỏ chọn, đóng hộp, tải lại).

## Các bước

| Bước | Việc |
|---|---|
| F-1 | Hook `useAdminSkills({ status, match, sort, page })` dùng `useQuery` + `keepPreviousData`, thay `useInfiniteQuery` + `useCursorPagination`. Đồng bộ tham số với URL. |
| F-2 | Thanh lọc phụ (Tất cả / Nghi trùng / Kỹ năng mới, có số từ `counts`) và ô sắp xếp. |
| F-3 | Trạng thái chọn (`Set<string>` các id trong trang), ô tick từng thẻ, "chọn tất cả trên trang", "chọn các mục nghi trùng", nhóm theo gợi ý khi sắp xếp `suggestion`. |
| F-4 | Thanh thao tác dính dưới màn hình (lớp 2, lớp 3). |
| F-5 | `BulkApproveDialog` (lớp 1, "Chuyển sang gộp"). |
| F-6 | `BulkMergeDialog` (F2, F3). |
| F-7 | `BulkRejectDialog`. |
| F-8 | Xử lý sau lượt và lỗi 409 (mục trên). Giữ nút từng thẻ như cũ (gọi endpoint từng mục). |
| F-9 | `npm run typecheck` / `lint` cho `apps/web`. Kiểm qua gateway 8080 bằng tài khoản admin: mọi luồng ở bảng kiểm dưới, cả màn hình điện thoại (thanh dính và hộp phải dùng được ở 375 px). |

Các hộp đặt trong `apps/web/src/components/admin/skills/` để `page.tsx` không phình to.

## Bảng kiểm trên trình duyệt

1. Chuyển trang, đổi lọc, đổi sắp xếp: lựa chọn bị bỏ, URL đổi theo, tải lại trang giữ đúng chỗ.
2. Năm kiểu sắp xếp đúng thứ tự qua nhiều trang (không chỉ trong một trang).
3. Chọn 2 mục nghi trùng + 2 mục mới → Duyệt: hộp cảnh báo, nút khoá; "Chuyển sang gộp" một mục; tick "vẫn duyệt" cho mục còn lại; duyệt; hộp Gộp mở với mục đã chuyển.
4. Gộp 4 mục vào 2 đích khác nhau; gộp 3 mục bằng "Đặt cùng một đích"; sửa một dòng ngoại lệ; "Khôi phục gợi ý".
5. Bỏ dòng bằng × ở cả ba hộp; bỏ hết thì hộp đóng; ô tick ngoài danh sách khớp.
6. Từ chối 2 mục có `usageCount > 0`: có câu cảnh báo.
7. Hai tab: xử lý một mục ở tab A, rồi thao tác hàng loạt có mục đó ở tab B → 409, câu lỗi có tên, không mục nào đổi.
8. Số chờ duyệt trên thanh bên giảm ngay sau mỗi lượt.
9. Tab Đã duyệt / Tất cả: không có ô tick, không có thanh thao tác.

## Ghi chú triển khai (2026-12-21)

- File: `app/admin/(console)/skills/page.tsx` (viết lại), `hooks/useAdminSkills.ts`, `components/admin/skills/BulkSkillDialogs.tsx`, `components/admin/skills/SkillTargetPicker.tsx`. `tsc --noEmit` (sau `next typegen`) và `eslint` cho các file này sạch.
- **Khác plan (F-8):** nút Duyệt / Gộp / Từ chối trên từng thẻ giờ mở đúng hộp hàng loạt với một mục, gọi endpoint hàng loạt. Nhờ vậy duyệt một mục nghi trùng cũng có cảnh báo (lớp 1), và từ chối một mục cũng phải xác nhận (trước đây bấm là xoá ngay). Endpoint từng mục vẫn giữ ở server, giao diện không còn gọi.
- Trên từng thẻ, nút chính đổi theo mục: có gợi ý trùng thì Gộp là nút chính, không có thì Duyệt.
- Bộ lọc phụ dùng `SegmentedControl` có sẵn. Ô chọn đích (`SkillTargetPicker`) tự viết: nút hiện tên đích, bấm thì mở ô tìm + tối đa 6 kết quả. Enter chọn kết quả đầu, Esc chỉ đóng ô tìm, không đóng hộp thoại.
- Lùi trang khi trang hiện tại hết mục chạy trong `useEffect`, vì nó đổi URL.
- Trang này không còn dùng `useCursorPagination`. Hook vẫn được nhiều trang khác dùng nên giữ nguyên.

