import type { Prisma, Skill } from "@prisma/client";
import type { AdminSkillDto, AdminSkillListResponse, BulkSkillResult, SuggestSkillResponse } from "@sip/shared-types";
import { AppError } from "../../shared/errors/AppError";
import type { AuditLogService } from "../audit-log/audit-log.service";
import type { CandidateRescoreMarker } from "../live-rescore/candidate-rescore-marker";
import type { SkillDedupeService } from "./skill-dedupe.service";
import type { AdminSkillListQuery } from "./skills.dto";
import { ADMIN_SKILL_PAGE_SIZE, SkillsChangedError, type AdminSkillRow, type SkillsRepository } from "./skills.repository";

export class SkillsService {
  private readonly skillsRepository: SkillsRepository;
  private readonly skillDedupeService: SkillDedupeService;
  private readonly auditLogService: AuditLogService;
  private readonly rescoreMarker: CandidateRescoreMarker;

  constructor({
    skillsRepository,
    skillDedupeService,
    auditLogService,
    candidateRescoreMarker,
  }: {
    skillsRepository: SkillsRepository;
    skillDedupeService: SkillDedupeService;
    auditLogService: AuditLogService;
    candidateRescoreMarker: CandidateRescoreMarker;
  }) {
    this.skillsRepository = skillsRepository;
    this.skillDedupeService = skillDedupeService;
    this.auditLogService = auditLogService;
    this.rescoreMarker = candidateRescoreMarker;
  }

  // ─── Candidate / Employer ────────────────────────────────────────────────

  suggest(userId: string, name: string): Promise<SuggestSkillResponse> {
    return this.skillDedupeService.suggest(userId, name);
  }

  // ─── Admin ───────────────────────────────────────────────────────────────

  async listForAdmin(query: AdminSkillListQuery): Promise<AdminSkillListResponse> {
    const filter = { ...(query.status ? { status: query.status } : {}), ...(query.match ? { match: query.match } : {}) };
    const [page, counts] = await Promise.all([
      this.skillsRepository.listForAdminPage(filter, query.sort, query.page),
      query.status === "PENDING" ? this.skillsRepository.countPendingByMatch() : Promise.resolve(undefined),
    ]);
    return {
      items: page.items.map(toAdminSkillDto),
      hasMore: query.page * ADMIN_SKILL_PAGE_SIZE < page.total,
      total: page.total,
      ...(counts ? { counts } : {}),
    };
  }

  // Nhật ký ghi SAU khi repository commit (không truyền tx): reject/merge tự mở
  // transaction riêng, AuditLogService chỉ log lỗi ở nhánh này (AD-16).
  //
  // AD-27 D6: duyệt / từ chối / gộp đổi pool và hồ sơ chấm của người đang có kỹ năng đó
  // (tin chỉ tính kỹ năng APPROVED; từ chối xoá liên kết; gộp chuyển liên kết). Đánh dấu
  // họ qua rescoreMarker.markSkillHolders: danh sách lấy trước khi đổi, đánh dấu sau khi
  // đổi thành công. Phía tin (Q1) làm ở bước 5 của plan live-rescore.

  async approve(actorId: string, id: string): Promise<AdminSkillDto> {
    const skill = await this.requirePending(id);
    await this.rescoreMarker.markSkillHolders([id], () => this.skillsRepository.approve(id));
    await this.recordAudit(actorId, "CATALOG_ENTRY_APPROVED", id, `Duyệt kỹ năng "${skill.name}"`);

    const row = await this.skillsRepository.findAdminRow(id);
    if (!row) {
      throw new AppError(404, "Skill not found");
    }
    return toAdminSkillDto(row);
  }

  async reject(actorId: string, id: string): Promise<void> {
    const skill = await this.requirePending(id);
    await this.rescoreMarker.markSkillHolders([id], () => this.skillsRepository.reject(id));
    await this.recordAudit(actorId, "CATALOG_ENTRY_REJECTED", id, `Từ chối kỹ năng "${skill.name}"`);
  }

  async merge(actorId: string, id: string, targetSkillId: string): Promise<void> {
    const skill = await this.requirePending(id);
    if (id === targetSkillId) {
      throw new AppError(400, "Cannot merge a skill into itself");
    }

    const target = await this.skillsRepository.findById(targetSkillId);
    if (!target) {
      throw new AppError(404, "Target skill not found");
    }
    // Gộp vào một skill cũng đang chờ duyệt sẽ tạo ra chuỗi PENDING → PENDING,
    // liên kết rồi lại phải gộp lần nữa. Chỉ cho gộp vào skill đã duyệt.
    if (target.status !== "APPROVED") {
      throw new AppError(409, "A skill can only be merged into an approved skill");
    }

    await this.rescoreMarker.markSkillHolders([id], () => this.skillsRepository.merge(id, targetSkillId, "ADMIN_MERGE"));
    await this.recordAudit(actorId, "CATALOG_ENTRY_MERGED", id, `Gộp kỹ năng "${skill.name}" vào "${target.name}"`, {
      targetId: targetSkillId,
    });
  }

  // ─── Hàng loạt (docs/06-backend/admin-skill-bulk/PLAN.md) ────────────────
  // Kiểm trước ngoài transaction để có thông báo kèm tên; repository kiểm lại trong
  // transaction (B4) phòng admin khác hoặc cron LLM xử lý mục đó giữa hai lần đọc.

  async bulkApprove(actorId: string, ids: string[]): Promise<BulkSkillResult> {
    const skills = await this.requireAllPending(ids);
    await this.runBulk(skills, () =>
      this.rescoreMarker.markSkillHolders(ids, () => this.skillsRepository.approveMany(ids)),
    );
    for (const skill of skills) {
      await this.recordAudit(actorId, "CATALOG_ENTRY_APPROVED", skill.id, `Duyệt kỹ năng "${skill.name}"`, {
        bulk: true,
      });
    }
    return { count: skills.length };
  }

  async bulkReject(actorId: string, ids: string[]): Promise<BulkSkillResult> {
    const skills = await this.requireAllPending(ids);
    await this.runBulk(skills, () =>
      this.rescoreMarker.markSkillHolders(ids, () => this.skillsRepository.rejectMany(ids)),
    );
    for (const skill of skills) {
      await this.recordAudit(actorId, "CATALOG_ENTRY_REJECTED", skill.id, `Từ chối kỹ năng "${skill.name}"`, {
        bulk: true,
      });
    }
    return { count: skills.length };
  }

  /** Mỗi nguồn có đích riêng; gộp chung một đích khi mọi targetId giống nhau. Kiểm cặp trùng / tự gộp ở DTO. */
  async bulkMerge(actorId: string, items: Array<{ sourceId: string; targetId: string }>): Promise<BulkSkillResult> {
    const sourceIds = items.map((item) => item.sourceId);
    const sources = await this.requireAllPending(sourceIds);

    const targetIds = [...new Set(items.map((item) => item.targetId))];
    const targets = await this.skillsRepository.findManyByIds(targetIds);
    if (targets.length !== targetIds.length) {
      throw new AppError(404, "Không tìm thấy kỹ năng đích");
    }
    // Cùng lý do với merge(): đích chờ duyệt tạo chuỗi PENDING → PENDING.
    const unapproved = targets.filter((target) => target.status !== "APPROVED");
    if (unapproved.length > 0) {
      throw new AppError(409, `Chỉ gộp được vào kỹ năng đã duyệt: ${joinNames(unapproved)}`);
    }

    await this.runBulk([...sources, ...targets], () =>
      this.rescoreMarker.markSkillHolders(sourceIds, () => this.skillsRepository.mergeMany(items, "ADMIN_MERGE")),
    );

    const byId = new Map([...sources, ...targets].map((skill) => [skill.id, skill]));
    for (const { sourceId, targetId } of items) {
      await this.recordAudit(
        actorId,
        "CATALOG_ENTRY_MERGED",
        sourceId,
        `Gộp kỹ năng "${byId.get(sourceId)?.name}" vào "${byId.get(targetId)?.name}"`,
        { targetId, bulk: true },
      );
    }
    return { count: items.length };
  }

  /** Có mục không tồn tại hoặc không còn chờ duyệt thì 409 kèm tên (mục đã xoá thì không còn tên để báo). */
  private async requireAllPending(ids: string[]): Promise<Skill[]> {
    const found = await this.skillsRepository.findManyByIds(ids);
    const byId = new Map(found.map((skill) => [skill.id, skill]));
    const missing = ids.filter((id) => !byId.has(id));
    const handled = found.filter((skill) => skill.status !== "PENDING");
    if (missing.length > 0 || handled.length > 0) {
      throw staleSkillsError(handled, missing.length);
    }
    return ids.map((id) => byId.get(id)!);
  }

  private async runBulk(known: Skill[], action: () => Promise<void>): Promise<void> {
    try {
      await action();
    } catch (error) {
      if (!(error instanceof SkillsChangedError)) throw error;
      const byId = new Map(known.map((skill) => [skill.id, skill]));
      const named = error.skillIds.flatMap((id) => byId.get(id) ?? []);
      throw staleSkillsError(named, error.skillIds.length - named.length);
    }
  }

  private recordAudit(
    actorId: string,
    action: "CATALOG_ENTRY_APPROVED" | "CATALOG_ENTRY_REJECTED" | "CATALOG_ENTRY_MERGED",
    entityId: string,
    summary: string,
    metadata?: Prisma.InputJsonValue,
  ): Promise<void> {
    return this.auditLogService.record({
      actorId,
      actorRole: "ADMIN",
      action,
      entityType: "Skill",
      entityId,
      summary,
      ...(metadata ? { metadata } : {}),
    });
  }

  private async requirePending(id: string): Promise<Skill> {
    const skill = await this.skillsRepository.findById(id);
    if (!skill) {
      throw new AppError(404, "Skill not found");
    }
    if (skill.status !== "PENDING") {
      throw new AppError(409, "Only a pending skill can be moderated");
    }
    return skill;
  }
}

function joinNames(skills: Array<{ name: string }>): string {
  return skills.map((skill) => skill.name).join(", ");
}

function staleSkillsError(named: Array<{ name: string }>, unnamedCount: number): AppError {
  const parts = [
    ...(named.length > 0 ? [`Các kỹ năng sau đã được xử lý: ${joinNames(named)}.`] : []),
    ...(unnamedCount > 0 ? [`${unnamedCount} kỹ năng không còn tồn tại.`] : []),
  ];
  return new AppError(409, `${parts.join(" ")} Tải lại danh sách rồi thử lại.`);
}

export function toAdminSkillDto(row: AdminSkillRow): AdminSkillDto {
  return {
    id: row.id,
    name: row.name,
    status: row.status,
    // Chưa có bảng profile chung — dùng email làm tên hiển thị, giống
    // job-post.mapper.ts với actor kiểm duyệt.
    createdByEmail: row.createdBy?.email ?? null,
    pendingMatchSkill: row.pendingMatchSkill,
    // Số hồ sơ/tin đang gắn skill này — Admin cần biết reject sẽ làm mất bao
    // nhiêu liên kết trước khi bấm.
    usageCount: row._count.candidateSkills + row._count.jobPostSkills,
    createdAt: row.createdAt.toISOString(),
  };
}
