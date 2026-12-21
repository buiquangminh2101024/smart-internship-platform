# Kế hoạch: gộp trang hồ sơ theo tin, đổi lịch trên danh sách, làm lại trang chi tiết hồ sơ

Ngày lập: 2026-12-21. Trạng thái: **đã duyệt 2026-12-21; mục 1–6 đã code**, server 997 test qua, `tsc` và lint web sạch. Mục 7: đã kiểm trên trình duyệt, cả phần ghi DB trên dữ liệu giả (đã xoá sạch); sửa thêm 2 lỗi tìm được khi kiểm. Xem "Ghi chú triển khai" ở cuối.

## Quyết định đã chốt (2026-12-21)

| Mã | Quyết định |
|---|---|
| Hướng | (B): `/employer/jobs/[id]/applications` chuyển hướng sang trang "Ứng viên" đã lọc tin, kèm dải đầu trang theo tin (mục 3). Ưu tiên trải nghiệm, không phải ít code. |
| Q1 | Sửa lỗi API lộ `passwordHash` của ứng viên trong đợt này (mục 1). |
| Q2 | Không bỏ "Đổi lịch": thêm "Đổi lịch" trên từng dòng và "Đổi lịch (N)" hàng loạt (mục 4, 5). |
| Q3 | Danh sách không có điểm phù hợp cho tin đã đóng; trang chi tiết vẫn chấm trực tiếp. Ghi vào backlog. |
| Q4 | Thẻ ứng viên ở trang chi tiết hiện số điện thoại (ứng viên đã nộp hồ sơ cho công ty; AD-15 chỉ áp cho tìm ứng viên chưa nộp). |
| Q5 | "Được nhận" hỏi xác nhận như "Từ chối". |
| Đổi lịch hàng loạt | Dùng **API mới** đổi trong một transaction, mỗi ứng viên nhận **một** thông báo "lịch đã đổi". Không làm kiểu huỷ rồi đặt lại (hai email). |

Ngoài phạm vi:

- Không đổi state machine hay API đổi trạng thái hồ sơ.
- Không xoá endpoint `GET /employer/job-posts/:jobId/applications` (chỉ sửa lỗi lộ dữ liệu).
- Không thêm đổi lịch hàng loạt vào trang `/employer/interviews` (ghi backlog; API mới dùng lại được).

Thứ tự làm: mục 1 → 2 → 4–5 (backend rồi frontend) → 3 → 6 → 7 (kiểm tra).

## 1. Backend: không trả thông tin tài khoản ứng viên (Q1)

`applications.repository.ts` (dòng 194, 279, 306) lấy `candidate.user` bằng `user: true`, và `toEmployerApplicationDetail` (`application.mapper.ts:54`) trải nguyên object. Vì vậy hai API sau trả cho nhà tuyển dụng cả `passwordHash`, `googleId`, `sessionsRevokedAt`, `status`, `role` của tài khoản ứng viên:

- `GET /employer/applications/:id`;
- `GET /employer/job-posts/:jobId/applications`.

Kết luận này đến từ đọc code; khi kiểm (mục 7) sẽ xác nhận bằng response thật trước và sau khi sửa.

Sửa:

- Đổi cả ba chỗ thành `user: { select: { id: true, email: true } }`, sửa kiểu `ApplicationWithEmployerRelations` và mapper.
- Trong `packages/shared-types`, thay `candidate: any` của `EmployerApplicationDetail` bằng `EmployerApplicationCandidate`. Kiểu này gồm:
  - `id`, `fullName`, `headline`, `avatarUrl`, `phone`, `city`;
  - `user: { id, email }`;
  - `educations` (trường, ngành, thời gian), `skills` (tên kỹ năng, số năm), `workExperiences`, `projects`, `certificates`, `awards`.
- Build lại shared-types.
- Test mới `apps/server/tests/unit/applications/employer-application-detail-mapper.test.ts`: response không có `passwordHash`, `googleId`, `sessionsRevokedAt`, vẫn có `user.email`.

## 2. Backend: lịch sắp tới trên mỗi dòng danh sách

Dòng của `GET /employer/applications` hiện chỉ có `nextInterviewAt` (subquery, `applications.repository.ts:349`). Hộp "Đổi lịch" cần id lịch và các trường hiện tại (thời lượng, hình thức, địa điểm, ghi chú, người đặt).

- Thay subquery bằng `LEFT JOIN LATERAL` lấy lịch `SCHEDULED` sớm nhất còn ở tương lai: `id`, `scheduledAt`, `durationMinutes`, `mode`, `location`, `note`, `createdById`.
- Thêm vào `EmployerApplicationListItem`: `nextInterview: ApplicationNextInterview | null`. Giữ `nextInterviewAt` (bằng `nextInterview?.scheduledAt`) để không phải sửa các chỗ đang đọc nó.
- Test: thêm vào `employer-applications-service.test.ts` hoặc test repository hiện có, kiểm `nextInterview` có đủ trường và là `null` khi lịch đã qua hoặc đã huỷ.

## 3. Trang hồ sơ theo tin → trang "Ứng viên" có dải đầu trang theo tin

### 3.1 Chuyển hướng

- `app/employer/(portal)/jobs/[id]/applications/page.tsx` chỉ còn một server component gọi `redirect()` tới `/employer/applications?job=<id>&sort=match` (`encodeURIComponent`). Trước khi viết, đọc hướng dẫn `redirect` và `params` (Promise) trong `node_modules/next/dist/docs/` (`apps/web/AGENTS.md`).
- Id lạ hoặc của công ty khác: trang "Ứng viên" đã tự bỏ `job` khi API trả 404 (`jobNotFound`).
- Nút "Xem danh sách" ở `jobs/[id]/page.tsx:290` trỏ thẳng URL mới.
- Xoá thứ chỉ trang cũ dùng, sau khi grep xác nhận: hook `useEmployerJobApplications` (`hooks/useApplications.ts`), `useToast` và `useAwaitingSchedule` riêng của trang cũ.

### 3.2 Dải đầu trang theo tin (`components/applications/JobContextBar.tsx`, mới)

Chỉ hiện khi URL có `job`. Nằm giữa tiêu đề trang và hàng tab trạng thái, là `Card` thường; chỗ duy nhất có màu là nhãn trạng thái tin.

```text
← Tin tuyển dụng
Data Analyst Intern  [Đang hiển thị]                        [Xem tin]  [Bỏ lọc tin]
Hạn nộp 15/01/2027 · còn 25 ngày · 13 hồ sơ · 41 ứng viên phù hợp chưa nộp →
```

- "← Tin tuyển dụng": link về `/employer/jobs/<id>`.
- Tên tin là `h2`; nhãn trạng thái theo bộ từ cố định (`JOB_STATUS_LABEL`).
- Dòng phụ:
  - hạn nộp `DD/MM/YYYY` và số ngày còn lại; tin đã đóng hoặc hết hạn thì ghi ngày đóng hay ngày hết hạn;
  - số hồ sơ lấy từ `jobCounts` của API danh sách, không gọi thêm;
  - `MatchedCount` có sẵn (link sang trang tìm ứng viên), chỉ với tin đang hiển thị.
- "Xem tin": `Button as="a" variant="secondary" size="sm"`. "Bỏ lọc tin": `variant="ghost"`, xoá `job` và `page` khỏi URL (`update(..., "push")`).
- Tin không còn hiển thị: thêm một dòng chữ `text-muted`: "Tin đã ngừng nhận hồ sơ. Điểm phù hợp chỉ xem được ở trang chi tiết từng hồ sơ." (Q3).
- Dữ liệu tin lấy bằng `useEmployerJobPost(id)` có sẵn. Đang tải: khung xương cao bằng dải. Lỗi: dải chỉ hiện tên tin lấy từ `jobCounts`, không chặn danh sách.
- 375px: các dòng xếp dọc, hai nút cùng một hàng ở cuối.
- Ô "Tin" trong thanh lọc giữ nguyên; đổi tin thì dải đổi theo.

## 4. Backend: đổi lịch hàng loạt

`POST /employer/interviews/batch-reschedule`, cùng module `interviews`.

Body (zod, `interviews.dto.ts`):

| Trường | Quy tắc |
|---|---|
| `interviewIds` | 1–`BATCH_MAX_APPLICATIONS` (20), không trùng. Thứ tự trong mảng là thứ tự xếp giờ. |
| `arrangement` | `SEQUENTIAL` hoặc `GROUP`, như đặt lịch hàng loạt. |
| `startAt`, `durationMinutes`, `gapMinutes` | Như `batchScheduleInterviewsSchema`. |
| `mode`, `location` | Tuỳ chọn. Không gửi thì mỗi lịch giữ hình thức và địa điểm cũ. Gửi `mode` thì bắt buộc có `location` (cùng quy tắc với `reschedule`). |
| `note` | Tuỳ chọn; không gửi thì giữ ghi chú cũ. |

Xử lý (`InterviewsService.rescheduleBatch`):

- Tính giờ mới như `scheduleBatch`; `assertBookable` cho giờ đầu và giờ cuối.
- Một transaction:
  - đọc mọi lịch theo id, lọc theo công ty;
  - lịch nào không tìm thấy, không còn `SCHEDULED` hoặc đã qua giờ thì ghi vào danh sách lỗi;
  - có lỗi thì không đổi gì, trả `{ ok: false, failures: [{ interviewId, reason }] }`, cùng dạng với kết quả `scheduleBatch`;
  - không lỗi thì `updateIfUpcoming` từng lịch, đếm lại; có lịch đếm 0 (bị đổi song song) thì ném lỗi để rollback, trả 409.
- Mỗi lịch gửi **một** `INTERVIEW_RESCHEDULED` kèm `previousScheduledAt`, trong cùng transaction như `reschedule` đang làm. Không gửi thông báo huỷ.
- Lịch có giờ mới trùng giờ cũ và không đổi trường nào thì bỏ qua, không gửi thông báo.
- Hai lịch thuộc cùng một hồ sơ không xảy ra (mỗi hồ sơ chỉ một lịch `SCHEDULED`), nhưng vẫn kiểm để chắc.

Controller, route, kiểu `BatchRescheduleInterviewsRequest` và kết quả trong shared-types.

Test mới `apps/server/tests/unit/interviews/interview-batch-reschedule.test.ts`:

- xếp lần lượt và cùng giờ ra đúng giờ;
- một lịch đã huỷ, đã qua hoặc của công ty khác thì không lịch nào đổi, có danh sách lỗi;
- đổi song song (đếm 0) thì rollback, trả 409;
- mỗi lịch một thông báo `INTERVIEW_RESCHEDULED`, không có thông báo huỷ;
- gửi `mode` thiếu `location` thì 400; id trùng thì 400; quá 20 thì 400.

## 5. Frontend: "Đổi lịch" trên dòng và hàng loạt (trang "Ứng viên")

### 5.1 Trên từng dòng

Cột thao tác giữ tối đa 3 thứ như hiện nay (nút bước tiếp theo, "Từ chối", nút mở hồ sơ). "Đổi lịch" đặt **ngay dưới ngày phỏng vấn trong cột Trạng thái**:

```text
Mời phỏng vấn
Phỏng vấn 24/12 · 09:00
Đổi lịch
```

- `ApplicationRow.tsx`, khối `Status`: khi có `item.nextInterview` và trạng thái chưa kết thúc, thêm nút dạng link nhỏ "Đổi lịch" (`aria-label` "Đổi lịch phỏng vấn của <tên>"). Prop mới `onReschedule`.
- Bấm thì mở `InterviewDialog` ở chế độ đổi lịch qua `useInterviewActions` có sẵn. `EmployerInterview` dựng từ `item.nextInterview` cùng tên ứng viên và tên tin trên dòng. Hộp này đã có lối sang "Huỷ lịch".
- Đổi xong: dòng ghi nhãn xanh "Đã đổi lịch 26/12 · 09:00" (cơ chế `note`/`markHandled` hiện có), kèm toast.
- Dạng thẻ (dưới 768px): giống hệt, vì `ApplicationCard` cũng dùng khối `Status`.

### 5.2 Hàng loạt

- `ApplicationBulkActions`: thêm thao tác `RESCHEDULE` "Đổi lịch (N)", icon `calendar-clock`. N là số hồ sơ đã chọn có `nextInterview`; bằng 0 thì nút khoá kèm lý do "Không có hồ sơ nào có lịch sắp tới được chọn".
- Hộp mới `components/interviews/BatchRescheduleDialog.tsx`:
  - phần nhập dùng lại `InterviewFields` và cách xếp giờ của `BatchScheduleDialog` (giờ bắt đầu, thời lượng, khoảng nghỉ, lần lượt hoặc cùng giờ, ô "Đổi hình thức và địa điểm" mặc định tắt);
  - bảng xem trước "Ứng viên · Giờ cũ → Giờ mới", xếp theo giờ cũ; thứ tự này cũng là thứ tự gửi lên API;
  - dòng nhắc "Mỗi ứng viên sẽ nhận một thông báo báo lịch mới.";
  - nút "Giữ lịch cũ" và "Đổi lịch N hồ sơ";
  - hồ sơ đã chọn mà không có lịch sắp tới thì ghi một dòng "N hồ sơ không có lịch sắp tới, sẽ bỏ qua.";
  - API trả lỗi từng lịch: giữ hộp, đánh dấu đỏ các dòng lỗi, kèm nút "Tải lại danh sách", như hộp kỹ năng hàng loạt.
- Hook `useBatchRescheduleInterviews` trong `hooks/` cạnh các hook lịch phỏng vấn; xong thì invalidate danh sách hồ sơ, lịch phỏng vấn và số trên dashboard.

## 6. Trang chi tiết hồ sơ `/employer/applications/[id]`

### 6.1 Lỗi chức năng

| # | Lỗi | Sửa |
|---|---|---|
| L1 | 5 nút trạng thái luôn bật trừ trạng thái hiện tại. "Phỏng vấn" và "Nhận" bấm được khi hồ sơ đang "Đang xem xét", và server trả 400. | Chỉ hiện bước API cho phép (6.3). |
| L2 | Đổi trạng thái không hỏi xác nhận dù không hoàn tác được. | "Từ chối" và "Được nhận" (Q5) qua `ConfirmDialog`, câu chữ theo trang "Ứng viên": "Ứng viên sẽ nhận email thông báo. Bạn không thể hoàn tác.", nút huỷ "Giữ lại". "Xem xét" và "Vào danh sách rút gọn" không hỏi, giống trang "Ứng viên". |
| L3 | Thao tác xong bật hộp "Thành công" phải bấm đóng. | Thành công hiện toast. Lỗi hiện một dòng đỏ dưới nút vừa bấm. |
| L4 | "Tên:" hiện email. | Tên từ `candidate.fullName`, không có thì "Ứng viên chưa đặt tên" (như `candidateName`). |
| L5 | Ô điểm là `input number`; xoá trắng thì gửi `NaN`. | 5 nút chọn điểm (6.4). |
| L6 | "Quay lại danh sách" dùng `router.back()`, không đúng khi mở từ thông báo hay tab mới. | Link "← Hồ sơ của tin này" tới `/employer/applications?job=<jobPostId>`. |

### 6.2 Bố cục

Từ `lg`: hai cột, trái khoảng 2/3, phải 1/3 `sticky top-20`. Dưới `lg`: một cột theo thứ tự đầu trang → Bước tiếp theo → Lịch phỏng vấn → Ứng viên → Thư và CV → Mức độ phù hợp → Đánh giá nội bộ.

Đầu trang:

- link "← Hồ sơ của tin này";
- ô chữ cái đầu tên 48px (`initialsOf`, nền `brand-50`, chữ `brand-700`; có `avatarUrl` thì dùng ảnh);
- tên ứng viên là `h1`, cạnh đó Badge trạng thái và `InvitedBadge`;
- dòng phụ "Ứng tuyển *<tên tin>* · Nộp DD/MM/YYYY", tên tin là link sang trang tin;
- nút "Nhắn tin" (secondary, `messages-square`) bên phải. Giữ lời gọi `POST /conversations`, import `apiFetch` bình thường, có `loading`, lỗi hiện toast.

Cột trái:

1. Thẻ "Ứng viên":
   - liên hệ: email, số điện thoại (Q4), thành phố;
   - học vấn gần nhất (trường · ngành · năm);
   - tối đa 12 chip kỹ năng, còn lại "+N";
   - kinh nghiệm: số mục và vị trí gần nhất; dự án, chứng chỉ: chỉ ghi số;
   - mục trống thì không hiện dòng, không ghi "N/A";
   - cuối thẻ: link "Xem hồ sơ đầy đủ →" sang `/employer/candidates/<candidateId>`.
2. Thẻ "Thư xin việc và CV":
   - thư trong `Card tone="sunken"`, giữ xuống dòng; không có thì "Ứng viên không gửi thư xin việc.";
   - dòng CV: icon `file-text`, tên tệp, `Button as="a" variant="secondary" size="sm" icon="external-link"` "Mở CV" (tab mới).
3. `JobMatchCard` giữ nguyên; không có điểm thì dùng câu của `NO_SCORE_HINT`.

Cột phải: thẻ "Bước tiếp theo" (6.3), `ApplicationInterviewsCard` (giữ nguyên), thẻ "Đánh giá nội bộ" (6.4).

### 6.3 Thẻ "Bước tiếp theo"

- Dải tiến trình 5 bước, nhãn từ `APPLICATION_STATUS_LABEL`: Chờ duyệt → Đang xem xét → Vào danh sách rút gọn → Mời phỏng vấn → Được nhận. `<ol>`, bước đã qua có dấu tích, bước hiện tại tô `brand-500` và có `aria-current="step"`.
- Hàm `nextStepOf(status, hasScheduledInterview)` trong `lib/application-status.ts`, trả `"REVIEWING" | "SHORTLISTED" | "SCHEDULE" | "ACCEPTED" | null`, cùng điều kiện `AWAITING_SCHEDULE` của server (`interviews.repository.ts:58`):
  - Chờ duyệt → "Xem xét";
  - Đang xem xét → "Vào danh sách rút gọn";
  - Vào danh sách rút gọn, hoặc Mời phỏng vấn không còn lịch `SCHEDULED` → "SCHEDULE";
  - Mời phỏng vấn còn lịch → "Được nhận".
- `SCHEDULE`: không vẽ nút trùng với khối lịch. Hiện câu "Bước tiếp theo là đặt lịch phỏng vấn." và nút ghost "Đặt lịch" cuộn tới, focus nút "Đặt lịch" trong `ApplicationInterviewsCard`. Chọn cách ít sửa card nhất (ref hoặc `id`).
- "Từ chối hồ sơ": `Button variant="ghost"` chữ đỏ (`text-red-700!`), luôn qua ConfirmDialog.
- Trạng thái cuối: không có nút, một câu ("Hồ sơ đã có kết quả: Được nhận.", "Ứng viên đã rút hồ sơ.", với `JOB_CLOSED` giữ câu "Tin đã ngừng nhận hồ sơ…").
- `primaryActionOf` của danh sách giữ nguyên vì còn xử lý nhóm `focus`.

### 6.4 Đánh giá nội bộ

- Xem:
  - 5 sao chỉ đọc (`star`, sao có điểm tô `marigold-500`) kèm chữ "4/5";
  - ghi chú nguyên văn; chưa có gì thì "Chưa có đánh giá. Điểm và ghi chú chỉ người trong công ty bạn xem được.";
  - nút "Sửa đánh giá".
- Sửa:
  - 5 nút `role="radiogroup"`/`role="radio"`, nhãn "3 trên 5 điểm", ←/→ đổi điểm; link "Bỏ điểm" (gửi `rating: null`);
  - `Textarea` chung cho ghi chú;
  - "Lưu đánh giá" (`loading`) và "Huỷ"; thành công hiện toast "Đã lưu đánh giá."

### 6.5 Trạng thái trang và dọn giao diện

- Đang tải: khung xương đúng bố cục. 404: "Không tìm thấy hồ sơ này hoặc hồ sơ không thuộc công ty bạn." kèm link "Về trang Ứng viên". Lỗi khác: một câu kèm "Thử lại".
- Bỏ `gray-*`, `border rounded`, `<a>` thô, `<hr>`, chữ tiếng Anh. Tiêu đề khối dùng `h2`, chữ tối thiểu 13px.
- Sau khi đổi trạng thái, kiểm danh sách "Ứng viên", số chờ trên menu và lịch phỏng vấn đều cập nhật; thiếu thì thêm invalidate trong hook `useUpdateApplicationStatus`.
- File quá 300 dòng thì tách khối ra `components/applications/detail/` (`ApplicationDetailHeader`, `CandidateSummaryCard`, `NextStepCard`, `EvaluationCard`).

## File dự kiến sửa

| File | Việc |
|---|---|
| `apps/server/src/modules/applications/applications.repository.ts`, `application.mapper.ts` | Mục 1, mục 2. |
| `apps/server/src/modules/interviews/interviews.{dto,service,controller,routes}.ts`, có thể cả `interviews.repository.ts` | Mục 4. |
| `packages/shared-types/src/index.ts` | `EmployerApplicationCandidate`, `ApplicationNextInterview`, kiểu đổi lịch hàng loạt. |
| `apps/server/tests/unit/applications/employer-application-detail-mapper.test.ts` (mới), `apps/server/tests/unit/interviews/interview-batch-reschedule.test.ts` (mới), test danh sách hiện có | Mục 1, 2, 4. |
| `apps/web/src/app/employer/(portal)/jobs/[id]/applications/page.tsx` | Chỉ còn `redirect`. |
| `apps/web/src/app/employer/(portal)/jobs/[id]/page.tsx` | Link "Xem danh sách". |
| `apps/web/src/app/employer/(portal)/applications/page.tsx` | Gắn `JobContextBar`, "Đổi lịch" trên dòng, `RESCHEDULE` hàng loạt. |
| `apps/web/src/components/applications/JobContextBar.tsx` (mới), `ApplicationRow.tsx`, `ApplicationBulkActions.tsx` | Mục 3.2, 5. |
| `apps/web/src/components/interviews/BatchRescheduleDialog.tsx` (mới), `useInterviewActions.tsx` nếu cần | Mục 5. |
| `apps/web/src/hooks/useApplications.ts`, hook lịch phỏng vấn | Bỏ `useEmployerJobApplications`; thêm `useBatchRescheduleInterviews`. |
| `apps/web/src/app/employer/(portal)/applications/[id]/page.tsx`, có thể `components/applications/detail/*` (mới) | Mục 6. |
| `apps/web/src/lib/application-status.ts` | `nextStepOf`. |
| `apps/web/src/components/interviews/ApplicationInterviewsCard.tsx` | Chỉ nếu cần cho nút "Đặt lịch" ở 6.3. |
| `docs/01-project/FEATURE_BACKLOG.md` | Dòng 137 (đổi lịch nay ở trang "Ứng viên", chi tiết hồ sơ, `/employer/interviews`); mục mới đã xong; Q3 và đổi lịch hàng loạt ở `/employer/interviews` vào backlog. |
| `docs/05-frontend/phases/employer-applications/PLAN.md` | Ghi chú Q1 cũ: trang theo tin đã gộp. |

Không thêm dependency.

## 7. Kiểm tra

1. Server: `npm test` (985 hiện có cộng test mới, tất cả qua); `npx tsc --noEmit -p .`.
2. Web: `npx next typegen` → `npx tsc --noEmit -p .` → `npx eslint` các file đã sửa.
3. Trình duyệt, tài khoản Mây Xanh, qua `localhost:8080`, ở 375px và ≥ 1280px:
   - `/employer/jobs/clargedemojob0283/applications` chuyển sang trang "Ứng viên" đã lọc tin, xếp "Phù hợp nhất", có dải đầu trang; id rác thì về danh sách không lọc; "Bỏ lọc tin" làm dải biến mất;
   - dải với tin đang hiển thị, tin đã đóng và tin hết hạn;
   - "Đổi lịch" chỉ hiện ở dòng có lịch sắp tới; hộp hàng loạt hiện đúng giờ cũ → giờ mới;
   - trang chi tiết ở từng trạng thái chỉ thấy đúng nút được phép;
   - Network: response chi tiết không còn `passwordHash`;
   - bàn phím: radiogroup điểm, focus khi mở và đóng hộp thoại.
4. **Ghi vào DB khi kiểm.** Đổi trạng thái, đổi lịch và lưu đánh giá đều ghi DB và gửi thông báo cho ứng viên. Hỏi trước khi làm, rồi chỉ làm trên **hồ sơ và lịch giả** tạo riêng cho lần kiểm (ứng viên giả, tin giả của Mây Xanh), xoá sạch sau khi xong, như lần kiểm kỹ năng. Kiểm hàng loạt bằng 3 lịch giả, có một ca lịch bị huỷ giữa chừng để xem rollback.

## Ảnh hưởng tới báo cáo Word

- Hình 4.13 (trang "Ứng viên" toàn công ty) không đổi; nếu muốn có thể chụp thêm hình trang lọc theo tin có dải đầu trang.
- Test case F11 (phụ lục E): bước "mở danh sách ứng viên của tin" sửa thành "bấm Xem danh sách, trang Ứng viên mở sẵn bộ lọc tin".
- Lịch phỏng vấn: thêm chức năng đổi lịch hàng loạt vào mô tả use case đặt / đổi lịch phỏng vấn, và test case tương ứng.
- Có hình trang chi tiết hồ sơ thì chụp lại.
- Số test server tăng theo số test mới.

## Ghi chú triển khai (2026-12-21)

Chỗ làm khác plan và lý do:

- Mục 2: `nextInterview` dùng lại kiểu `ApplicationInterview` có sẵn (cùng kiểu với lịch trong chi tiết hồ sơ), không thêm `ApplicationNextInterview`.
- Mục 4:
  - test ở `apps/server/tests/unit/applications/interview-batch-reschedule.test.ts`, cạnh các test lịch phỏng vấn khác;
  - `mode` và `location` phải gửi cùng nhau (gửi một trong hai là 400): áp một địa điểm cho cả lô mà giữ hình thức riêng từng lịch dễ thành link họp cho buổi tại văn phòng;
  - không kiểm hai lịch cùng một hồ sơ: nếu có thì ứng viên nhận hai thông báo, không sai dữ liệu;
  - 409 có `failures` là lô có lịch không đổi được; 409 không có `failures` là bị đổi chen vào (đã rollback).
- Mục 3.2: `GET /employer/job-posts/:id` không trả `matchedCount`, nên dải không hiện số ứng viên phù hợp mà có link "Tìm ứng viên phù hợp chưa nộp →" (chỉ người đăng tin, tin đang hiển thị). Không thêm API.
- Mục 5.2: hộp đổi lịch hàng loạt là một bước (thiết lập và xem trước cùng màn hình). Hình thức, địa điểm và ghi chú ẩn sau ô "Đổi cả hình thức, địa điểm và ghi chú" (mặc định tắt); `InterviewFields` có thêm prop `timeOnly`. Lỗi từng lịch: nút "Bỏ lịch lỗi và thử lại" và link "Tải lại danh sách".
- Mục 5.1: trang "Ứng viên" chuyển từ `useInterviewScheduling` sang `useInterviewActions` (đặt, đổi, huỷ lịch dùng chung). Huỷ lịch từ hộp đổi lịch thì dòng ghi "Đã huỷ lịch" và quay lại "chờ đặt lịch".
- Mục 6.2: thẻ "Đánh giá nội bộ" nằm cuối cột trái thay vì cột phải, để thứ tự DOM trùng thứ tự một cột trên điện thoại (không dùng `order`, đọc màn hình và Tab đúng thứ tự). Cột phải (dính khi cuộn) chỉ còn "Bước tiếp theo" và "Lịch phỏng vấn".
- Mục 6.3: lỗi tìm được khi kiểm: `nextStepOf` phải xét **mọi** lịch `SCHEDULED`, kể cả lịch đã qua giờ (lịch đã diễn ra vẫn giữ `SCHEDULED`, đúng `AWAITING_SCHEDULE` của server). Nếu chỉ xét lịch tương lai thì hồ sơ đã phỏng vấn xong bị gợi ý "Đặt lịch" thay vì "Được nhận".
- Mục 6.3: Q5 (xác nhận "Được nhận") mới làm ở trang chi tiết; nút "Được nhận" trên dòng của trang "Ứng viên" vẫn đổi ngay như trước.
- `ApplicationInterviewsCard`: tiêu đề khối thành `h2`, câu "Lọt vào vòng trong" sửa theo bộ từ cố định, khối nút đặt lịch có id để thẻ "Bước tiếp theo" cuộn tới.
- `useApplications.ts`: bỏ `useEmployerJobApplications` và các lệnh invalidate key danh sách theo tin cũ. `useEmployerApplicationMatches` (`hooks/useJobMatch.ts`) giờ không còn nơi dùng, chưa xoá.

Đã kiểm trên trình duyệt (chỉ đọc, tài khoản Mây Xanh):

- `/employer/jobs/clargedemojob0283/applications` chuyển sang trang "Ứng viên" lọc tin, xếp "Phù hợp nhất", có dải đầu trang ở 1536px và 375px; "Bỏ lọc tin" xoá `job` và dải; id rác thì bỏ lọc, giữ `sort=match`.
- Response `GET /employer/applications/:id`: `candidate.user` chỉ còn `id`, `email`, không còn `passwordHash`. Response danh sách có `nextInterview`.
- Trang chi tiết ở 1536px và 375px (không tràn ngang), khung xương lúc tải, radiogroup điểm chạy bằng ←/→ (mở form rồi bỏ, không lưu).
- Dữ liệu demo của Mây Xanh không có lịch nào còn ở tương lai, nên chưa thấy nút "Đổi lịch" trên dòng; cần dữ liệu giả ở bước kiểm ghi DB.

Đã kiểm ghi DB (mục 7, 2026-12-21) trên dữ liệu giả: 1 tin "Hết hạn" của Mây Xanh, 4 ứng viên giả đuôi `.local` (3 đang phỏng vấn có lịch sắp tới, 1 chờ duyệt). Kiểm xong đã xoá sạch (tin, tài khoản, hồ sơ, lịch, thông báo, outbox) và kiểm lại còn 0.

- Đổi lịch một dòng: dòng cập nhật giờ mới, ứng viên nhận 1 thông báo `INTERVIEW_RESCHEDULED`.
- Đổi lịch hàng loạt: "Đổi lịch 3" chỉ đếm hồ sơ có lịch sắp tới; xem trước xếp theo giờ cũ.
  - Huỷ một lịch trong DB ngay trước khi lưu: server trả 409, dòng lỗi "Lịch đã bị huỷ", DB không lịch nào đổi.
  - "Bỏ lịch lỗi và thử lại": 2 lịch còn lại đổi, mỗi người đúng 1 thông báo.
- Trang chi tiết:
  - "Được nhận" qua hộp xác nhận; lịch sắp tới bị huỷ với lý do "Hồ sơ đã có kết quả".
  - "Xem xét" → "Vào danh sách rút gọn" → "Đặt lịch" (cuộn và focus đúng nút) → "Từ chối hồ sơ" qua hộp xác nhận.
  - Lưu đánh giá 4/5 kèm ghi chú.

Hai lỗi tìm được khi kiểm, đã sửa:

- Trang "Ứng viên" giữ các dòng tại chỗ (`frozen`) nên sau "Bỏ lịch lỗi và thử lại" dòng lỗi vẫn hiện lịch cũ và vẫn được đếm vào "Đổi lịch". Giờ các dòng bị bỏ được lấy lại từ server (`refreshFrozenRows`) và bỏ chọn.
- `useUpdateApplicationStatus` báo xong trước khi chi tiết hồ sơ tải lại, nên khoảng 3 giây trang chi tiết đã báo thành công mà vẫn hiện bước cũ và nút cũ bấm được. Giờ `onSuccess` chờ chi tiết tải lại; ở trang danh sách chi tiết không mở nên không chậm thêm.
