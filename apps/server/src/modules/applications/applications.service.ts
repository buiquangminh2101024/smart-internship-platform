import type {
  BulkStatusSkipReason,
  BulkUpdateApplicationStatusResult,
  CreateApplicationRequest,
  EmployerApplicationsFocus,
  EmployerApplicationsPage,
  EmployerApplicationsSort,
  UpdateApplicationEvaluationRequest,
  UpdateApplicationStatusRequest,
} from "@sip/shared-types";
import { AppError } from "../../shared/errors/AppError";
import type { CloseReason } from "../application-automation/application-automation.policy";
import type { AutoReviewTrigger } from "../application-automation/application-automation.service";
import type { InvitationApplicationService } from "../candidate-outreach/invitation-application.service";
import type { EmployerRepository } from "../employers/employer.repository";
import type { EmployerIdentityCache } from "../employers/employer-identity-cache";
import type { InterviewsRepository } from "../interviews/interviews.repository";
import type { NotificationsService } from "../notifications/notifications.service";
import { toEmployerApplicationListItem } from "./application.mapper";
import { submitApplicationInTx } from "./application-submit";
import type { BulkUpdateApplicationStatusDto, ListCompanyApplicationsQuery } from "./applications.dto";
import type { ApplicationsRepository, StatusChangeTarget } from "./applications.repository";
import type { PrismaClient, Prisma, ApplicationStatus } from "@prisma/client";

/**
 * cancelReason của lịch chưa diễn ra bị huỷ tự động khi hồ sơ kết thúc (AD-16 M2). Hệ thống
 * chỉ đóng hồ sơ không còn lịch sắp tới (G3 không đóng), nên dòng `JOB_CLOSED` chỉ phòng
 * trường hợp lịch được đặt chen vào giữa lúc chọn và lúc đóng.
 */
const INTERVIEW_CANCEL_REASON: Partial<Record<ApplicationStatus, string>> = {
  ACCEPTED: "Hồ sơ đã có kết quả",
  REJECTED: "Hồ sơ đã có kết quả",
  JOB_CLOSED: "Tin tuyển dụng đã ngừng tuyển",
};

/**
 * Lối hệ thống đổi trạng thái (AD-25): đích → các trạng thái được đi từ. Tách khỏi
 * `STATUS_TRANSITIONS` (lối người dùng) để người dùng không bao giờ chuyển được sang `JOB_CLOSED`.
 */
const SYSTEM_TRANSITIONS = {
  REVIEWING: ["PENDING"],
  JOB_CLOSED: ["PENDING", "REVIEWING", "SHORTLISTED", "INTERVIEWING"],
} as const satisfies Partial<Record<ApplicationStatus, readonly ApplicationStatus[]>>;

export type SystemStatusTarget = keyof typeof SYSTEM_TRANSITIONS;

/** Dữ liệu thêm vào thông báo APPLICATION_STATUS_CHANGED (chỉ lối hệ thống dùng). */
interface StatusChangeExtra {
  closeReason?: CloseReason;
}
/** Lô 50 hồ sơ ghi vài trăm câu lệnh (trạng thái, history, thông báo, outbox), như đặt lịch hàng loạt. */
const BULK_TRANSACTION_TIMEOUT_MS = 30_000;

/**
 * State machine hồ sơ phía employer. Không có chuyển ngược: mọi lần đổi đều không hoàn tác được.
 * `JOB_CLOSED` (AD-25) không nằm trong bảng đích nào: chỉ hệ thống chuyển sang, người dùng
 * (API đơn lẻ và hàng loạt) không chuyển được.
 */
const STATUS_TRANSITIONS: Record<ApplicationStatus, readonly ApplicationStatus[]> = {
  PENDING: ["REVIEWING", "REJECTED"],
  REVIEWING: ["SHORTLISTED", "REJECTED"],
  SHORTLISTED: ["INTERVIEWING", "REJECTED"],
  INTERVIEWING: ["ACCEPTED", "REJECTED"],
  ACCEPTED: [],
  REJECTED: [],
  CANCELLED: [],
  JOB_CLOSED: [],
};

export function canTransition(from: ApplicationStatus, to: ApplicationStatus): boolean {
  return STATUS_TRANSITIONS[from].includes(to);
}

/**
 * AD-25: tab Chờ duyệt và Đang xem xét ⇒ phù hợp nhất trước. Nhóm gợi ý (`focus`) ⇒ nộp lâu
 * nhất trước. Còn lại ⇒ mới nhất trước. (Tab Chờ duyệt trước đây mặc định `oldest`; vẫn chọn được.)
 */
export function defaultSort(
  status: ApplicationStatus | undefined,
  focus?: EmployerApplicationsFocus | undefined,
): EmployerApplicationsSort {
  if (focus) return "oldest";
  return status === "PENDING" || status === "REVIEWING" ? "match" : "newest";
}

/** Đủ mọi trạng thái, trạng thái không có hồ sơ là 0. */
function toStatusCounts(rows: Array<{ status: ApplicationStatus; count: number }>): Record<ApplicationStatus, number> {
  const counts = Object.fromEntries(Object.keys(STATUS_TRANSITIONS).map((status) => [status, 0])) as Record<ApplicationStatus, number>;
  for (const row of rows) counts[row.status] = row.count;
  return counts;
}

export class ApplicationsService {
  private readonly prisma: PrismaClient;
  private readonly applicationsRepository: ApplicationsRepository;
  private readonly employerRepository: EmployerRepository;
  private readonly employerIdentityCache: EmployerIdentityCache;
  private readonly notificationsService: NotificationsService;
  private readonly interviewsRepository: InterviewsRepository;
  private readonly autoReviewTrigger: AutoReviewTrigger;
  private readonly invitationApplicationService: InvitationApplicationService;

  constructor({
    prisma,
    applicationsRepository,
    employerRepository,
    employerIdentityCache,
    notificationsService,
    interviewsRepository,
    autoReviewTrigger,
    invitationApplicationService,
  }: {
    prisma: PrismaClient;
    applicationsRepository: ApplicationsRepository;
    employerRepository: EmployerRepository;
    employerIdentityCache: EmployerIdentityCache;
    notificationsService: NotificationsService;
    interviewsRepository: InterviewsRepository;
    /** AD-25 — resolve ApplicationAutomationService lúc gọi, không tạo vòng phụ thuộc. */
    autoReviewTrigger: AutoReviewTrigger;
    /** AD-28 — nộp đơn khi có lời mời đang chờ ⇒ coi như nhận lời (Q4). */
    invitationApplicationService: InvitationApplicationService;
  }) {
    this.prisma = prisma;
    this.applicationsRepository = applicationsRepository;
    this.employerRepository = employerRepository;
    this.employerIdentityCache = employerIdentityCache;
    this.notificationsService = notificationsService;
    this.interviewsRepository = interviewsRepository;
    this.autoReviewTrigger = autoReviewTrigger;
    this.invitationApplicationService = invitationApplicationService;
  }

  async createApplication(userId: string, dto: CreateApplicationRequest) {
    const candidate = await this.prisma.candidate.findUnique({ where: { userId } });
    if (!candidate) {
      throw new AppError(404, "Candidate profile not found");
    }

    const jobPost = await this.prisma.jobPost.findUnique({ where: { id: dto.jobPostId } });
    if (!jobPost) {
      throw new AppError(404, "Job post not found");
    }
    if (jobPost.status !== "PUBLISHED") {
      throw new AppError(400, "Cannot apply to a job post that is not published");
    }
    if (jobPost.expiresAt && jobPost.expiresAt.getTime() < Date.now()) {
      throw new AppError(400, "Cannot apply to a job post that has expired");
    }

    const cv = await this.prisma.cv.findUnique({ where: { id: dto.cvId } });
    if (!cv || cv.candidateId !== candidate.id) {
      throw new AppError(400, "Invalid CV");
    }

    const existing = await this.applicationsRepository.findByJobAndCandidate(dto.jobPostId, candidate.id);
    if (existing && existing.status !== "CANCELLED") {
      throw new AppError(400, "You have already applied to this job post");
    }

    // Hồ sơ + lịch sử trạng thái + thông báo cho employer ghi chung một
    // transaction (AD-16), cùng lý do với updateApplicationStatus bên dưới.
    const result = await this.prisma.$transaction(async (tx) => {
      // AD-28 Q4 — có lời mời đang chờ cho đúng tin ⇒ nộp đơn = nhận lời: đơn vào thẳng
      // "Đang xem xét", gắn lời mời, thông báo gộp thay cho APPLICATION_RECEIVED.
      const invitation = await this.invitationApplicationService.findOpenPendingForJob(candidate.id, jobPost.id, tx);
      if (invitation) {
        const accepted = await this.invitationApplicationService.acceptInTx(tx, invitation, userId, {
          cvId: dto.cvId,
          coverLetter: dto.coverLetter,
        });
        return { applicationId: accepted.applicationId, invitationId: invitation.id };
      }

      const id = await submitApplicationInTx(this.applicationsRepository, tx, {
        candidateId: candidate.id,
        actorUserId: userId,
        jobPostId: jobPost.id,
        cvId: dto.cvId,
        coverLetter: dto.coverLetter,
        initialStatus: "PENDING",
      });
      const employers = await this.employerRepository.findManyByCompanyId(jobPost.companyId, tx);
      await this.notificationsService.notifyMany(
        "APPLICATION_RECEIVED",
        employers.map((employer) => employer.userId),
        { applicationId: id, jobPostId: jobPost.id, jobPostTitle: jobPost.title, candidateName: candidate.fullName },
        tx,
      );
      return { applicationId: id, invitationId: null };
    });
    const { applicationId } = result;

    if (result.invitationId) {
      // Như nhận lời ở hộp lời mời: mở hội thoại sau commit (AD-15 mục 6).
      await this.invitationApplicationService.openConversation(userId, jobPost.id, result.invitationId);
    } else {
      // AD-25 lối 2: hồ sơ đã có điểm ≥ X thì tự chuyển "Đang xem xét" ngay; chưa có điểm thì
      // chờ lượt hằng ngày. Sau commit, không chờ: đơn trả về vẫn là "Chờ duyệt".
      this.autoReviewTrigger({ applicationId });
    }

    return this.applicationsRepository.findCandidateApplicationById(applicationId, candidate.id);
  }

  async listCandidateApplications(userId: string) {
    const candidate = await this.prisma.candidate.findUnique({ where: { userId } });
    if (!candidate) return [];
    return this.applicationsRepository.findCandidateApplications(candidate.id);
  }

  async getCandidateApplicationDetail(userId: string, id: string) {
    const candidate = await this.prisma.candidate.findUnique({ where: { userId } });
    if (!candidate) throw new AppError(404, "Application not found");
    
    const app = await this.applicationsRepository.findCandidateApplicationById(id, candidate.id);
    if (!app) throw new AppError(404, "Application not found");
    
    return app;
  }

  async cancelApplication(userId: string, id: string) {
    const candidate = await this.prisma.candidate.findUnique({ where: { userId } });
    if (!candidate) throw new AppError(404, "Application not found");
    
    const app = await this.applicationsRepository.findCandidateApplicationById(id, candidate.id);
    if (!app) throw new AppError(404, "Application not found");

    // Chỉ cho phép hủy khi đơn đang ở trạng thái PENDING
    if (app.status !== "PENDING") {
      throw new AppError(400, "Chỉ có thể hủy đơn khi đang ở trạng thái chờ duyệt (PENDING). Đơn đã được nhà tuyển dụng tiếp nhận không thể hủy.");
    }

    await this.prisma.$transaction(async (tx) => {
      await this.applicationsRepository.update(id, { status: "CANCELLED" }, tx);
      await this.applicationsRepository.createStatusHistory(
        { applicationId: id, fromStatus: "PENDING", toStatus: "CANCELLED", actorId: userId },
        tx,
      );
    });
    return this.applicationsRepository.findCandidateApplicationById(id, candidate.id);
  }

  // --- Employer ---

  // AD-19: chỉ cần companyId (không đổi sau khi tạo Employer) ⇒ lấy từ cache,
  // kể cả cho bulk đổi trạng thái (đọc ngoài transaction như trước).
  private requireEmployer(userId: string) {
    return this.employerIdentityCache.require(userId);
  }

  async listEmployerApplications(userId: string, jobId: string, status?: ApplicationStatus) {
    const employer = await this.requireEmployer(userId);
    // Ensure employer owns the job
    const jobPost = await this.prisma.jobPost.findFirst({ where: { id: jobId, companyId: employer.companyId } });
    if (!jobPost) throw new AppError(404, "Job post not found");

    return this.applicationsRepository.findEmployerApplicationsByJobId(jobId, employer.companyId, status);
  }

  /**
   * Hồ sơ kèm mọi lịch phỏng vấn (D3). Hai truy vấn chạy song song, cả hai đều lọc theo
   * công ty; hồ sơ không thuộc công ty thì 404.
   */
  async getEmployerApplicationDetail(userId: string, id: string) {
    const employer = await this.requireEmployer(userId);
    const [app, interviews] = await Promise.all([
      this.applicationsRepository.findEmployerApplicationById(id, employer.companyId),
      this.interviewsRepository.listForApplication(id, employer.companyId),
    ]);
    if (!app) throw new AppError(404, "Application not found");
    return { app, interviews };
  }

  /**
   * Trang "Ứng viên" (mọi tin của công ty): phân trang theo số trang, `page` vượt trang
   * cuối thì trả trang cuối (như D18). `total` lấy từ `statusCounts` (hoặc `focusCounts` khi
   * có `focus`) nên không cần câu đếm riêng.
   */
  async listCompanyApplications(userId: string, query: ListCompanyApplicationsQuery): Promise<EmployerApplicationsPage> {
    const { companyId } = await this.requireEmployer(userId);
    const filter = { jobPostId: query.jobPostId, q: query.q };
    const sort = query.sort ?? defaultSort(query.status, query.focus);
    const listPage = (page: number) =>
      this.applicationsRepository.listForCompany(
        companyId,
        { ...filter, status: query.status, focus: query.focus },
        { sort, offset: (page - 1) * query.pageSize, limit: query.pageSize },
      );
    // Lấy trang được hỏi cùng lúc với các số đếm để chỉ chờ DB một lượt. Tin của công ty khác
    // thì trang rỗng (mọi câu đều lọc theo công ty) và vẫn trả 404 bên dưới.
    const [ownsJobPost, statusRows, jobCounts, focusCounts, requestedRows] = await Promise.all([
      query.jobPostId ? this.applicationsRepository.jobPostBelongsToCompany(query.jobPostId, companyId) : true,
      this.applicationsRepository.countByStatus(companyId, filter),
      this.applicationsRepository.countByJob(companyId, query.q),
      this.applicationsRepository.countFocus(companyId, filter),
      listPage(query.page),
    ]);
    if (!ownsJobPost) throw new AppError(404, "Job post not found");

    const statusCounts = toStatusCounts(statusRows);
    // DTO không cho dùng chung `status` với `focus`.
    const total = query.focus
      ? focusCounts[query.focus]
      : query.status
        ? statusCounts[query.status]
        : Object.values(statusCounts).reduce((sum, count) => sum + count, 0);
    const lastPage = Math.max(1, Math.ceil(total / query.pageSize));
    const page = Math.min(query.page, lastPage);
    // Trang vượt trang cuối (sửa URL, hay hồ sơ vừa đổi trạng thái) thì lấy lại trang cuối.
    const rows = page === query.page ? requestedRows : total === 0 ? [] : await listPage(page);
    return {
      items: rows.map(toEmployerApplicationListItem),
      total,
      page,
      pageSize: query.pageSize,
      statusCounts,
      jobCounts,
      focusCounts,
    };
  }

  /**
   * Tóm tắt hồ sơ trên các tin đang hiển thị, cho trợ lý hỗ trợ (F1, tool
   * `getApplicationsSummary`): số hồ sơ theo trạng thái và số hồ sơ của từng tin (kể cả đã huỷ,
   * như số trên tab ở trang "Ứng viên").
   */
  async summarizeOpenJobApplications(userId: string) {
    const { companyId } = await this.requireEmployer(userId);
    const [statusRows, jobCounts] = await Promise.all([
      this.applicationsRepository.countByStatusOnOpenJobs(companyId),
      this.applicationsRepository.countByJob(companyId, undefined),
    ]);
    return {
      statusCounts: toStatusCounts(statusRows),
      openJobs: jobCounts.filter((job) => job.status === "PUBLISHED"),
    };
  }

  async updateApplicationStatus(userId: string, id: string, dto: UpdateApplicationStatusRequest) {
    const employer = await this.requireEmployer(userId);
    const app = await this.applicationsRepository.findEmployerApplicationById(id, employer.companyId);
    if (!app) throw new AppError(404, "Application not found");

    if (!canTransition(app.status, dto.status)) {
      throw new AppError(400, "Cannot transition status to " + dto.status);
    }

    const target: StatusChangeTarget = {
      id: app.id,
      status: app.status,
      jobPostId: app.jobPostId,
      jobPostTitle: app.jobPost.title,
      companyName: app.jobPost.company.name,
      candidateUserId: app.candidate.user.id,
    };
    const changed = await this.prisma.$transaction((tx) => this.applyStatusChange(tx, target, dto.status, userId));
    if (!changed) throw new AppError(409, "Trạng thái hồ sơ vừa được thay đổi. Tải lại để xem trạng thái mới.");

    return this.applicationsRepository.findEmployerApplicationById(id, employer.companyId);
  }

  /**
   * Đổi trạng thái nhiều hồ sơ trong MỘT transaction (D4–D7). Hồ sơ không đổi được thì
   * bỏ qua kèm lý do, hồ sơ khác vẫn được đổi. Ghi theo thứ tự id (khoá dòng cùng một
   * thứ tự với đặt lịch hàng loạt, tránh khoá chéo); `updated` giữ thứ tự gửi lên.
   */
  async bulkUpdateStatus(userId: string, dto: BulkUpdateApplicationStatusDto): Promise<BulkUpdateApplicationStatusResult> {
    const employer = await this.requireEmployer(userId);
    return this.prisma.$transaction(
      async (tx) => {
        const applications = await this.applicationsRepository.findManyForStatusChange(dto.applicationIds, employer.companyId, tx);
        const byId = new Map(applications.map((application) => [application.id, application]));
        const reasons = new Map<string, BulkStatusSkipReason>();

        for (const id of [...dto.applicationIds].sort()) {
          const application = byId.get(id);
          if (!application) reasons.set(id, "NOT_FOUND");
          else if (!canTransition(application.status, dto.status)) reasons.set(id, "INVALID_TRANSITION");
          else if (!(await this.applyStatusChange(tx, application, dto.status, userId))) reasons.set(id, "STATUS_CHANGED");
        }

        return {
          updated: dto.applicationIds.filter((id) => !reasons.has(id)),
          skipped: dto.applicationIds.flatMap((id) => {
            const reason = reasons.get(id);
            return reason ? [{ applicationId: id, reason }] : [];
          }),
        };
      },
      { timeout: BULK_TRANSACTION_TIMEOUT_MS },
    );
  }

  /**
   * Lối đổi trạng thái của hệ thống (AD-25): tự chuyển "Đang xem xét" và tự đóng "Tin đã đóng".
   * Cùng chuỗi ghi với người dùng (`applyStatusChange`) trong một transaction riêng, lịch sử ghi
   * `actorId = null`. Không kiểm quyền công ty: nơi gọi tự chọn hồ sơ bằng SQL.
   * Trả false nếu trạng thái vừa bị đổi (người khác chen vào), khi đó không ghi gì.
   * Đích hoặc trạng thái gốc ngoài `SYSTEM_TRANSITIONS` là lỗi lập trình ⇒ ném lỗi.
   */
  async changeStatusBySystem(
    target: StatusChangeTarget,
    to: SystemStatusTarget,
    extra: StatusChangeExtra = {},
  ): Promise<boolean> {
    const allowedFrom: readonly ApplicationStatus[] | undefined = SYSTEM_TRANSITIONS[to];
    if (!allowedFrom) throw new Error(`changeStatusBySystem: đích không hợp lệ ${String(to)}`);
    if (!allowedFrom.includes(target.status)) {
      throw new Error(`changeStatusBySystem: không chuyển ${target.status} → ${to}`);
    }
    if (extra.closeReason && to !== "JOB_CLOSED") {
      throw new Error("changeStatusBySystem: closeReason chỉ dùng với JOB_CLOSED");
    }
    return this.prisma.$transaction((tx) => this.applyStatusChange(tx, target, to, null, extra));
  }

  /**
   * Chuỗi ghi của một lần đổi trạng thái (AD-16), chạy trong transaction của nơi gọi:
   * đổi có điều kiện, lịch sử, (kết thúc) huỷ lịch sắp tới, thông báo + outbox email.
   * Ứng viên không bao giờ thấy trạng thái mới mà thiếu thông báo, và ngược lại.
   * Trả false (không ghi gì) nếu trạng thái đã khác `app.status`. `actorId = null` ⇒ hệ thống.
   */
  private async applyStatusChange(
    tx: Prisma.TransactionClient,
    app: StatusChangeTarget,
    to: ApplicationStatus,
    actorId: string | null,
    extra: StatusChangeExtra = {},
  ): Promise<boolean> {
    const count = await this.applicationsRepository.updateStatusIf(app.id, app.status, to, tx);
    if (count === 0) return false;
    await this.applicationsRepository.createStatusHistory(
      { applicationId: app.id, fromStatus: app.status, toStatus: to, actorId },
      tx,
    );
    // Hồ sơ kết thúc thì lịch phỏng vấn chưa diễn ra không còn ý nghĩa. Không
    // gửi INTERVIEW_CANCELLED: ứng viên đã nhận APPLICATION_STATUS_CHANGED ngay dưới.
    const cancelReason = INTERVIEW_CANCEL_REASON[to];
    if (cancelReason) {
      await this.interviewsRepository.cancelUpcomingForApplication(app.id, cancelReason, tx);
    }
    await this.notificationsService.notify(
      "APPLICATION_STATUS_CHANGED",
      app.candidateUserId,
      {
        applicationId: app.id,
        jobPostId: app.jobPostId,
        jobPostTitle: app.jobPostTitle,
        companyName: app.companyName,
        oldStatus: app.status,
        newStatus: to,
        ...(extra.closeReason ? { closeReason: extra.closeReason } : {}),
      },
      tx,
    );
    return true;
  }

  async updateApplicationEvaluation(userId: string, id: string, dto: UpdateApplicationEvaluationRequest) {
    const employer = await this.requireEmployer(userId);
    const app = await this.applicationsRepository.findEmployerApplicationById(id, employer.companyId);
    if (!app) throw new AppError(404, "Application not found");

    await this.applicationsRepository.update(id, { 
      ...(dto.employerNotes !== undefined ? { employerNotes: dto.employerNotes } : {}),
      ...(dto.rating !== undefined ? { rating: dto.rating } : {})
    });
    return this.applicationsRepository.findEmployerApplicationById(id, employer.companyId);
  }
}
