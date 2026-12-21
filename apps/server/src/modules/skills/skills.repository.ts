import type { CatalogAliasSource, CatalogEntryStatus, Prisma, PrismaClient, Skill } from "@prisma/client";
import type { AdminSkillMatchFilter, AdminSkillSort } from "@sip/shared-types";
import type { SkillAliasRepository } from "./skill-alias.repository";
import { planSkillMerge } from "./skill-merge-plan";

type Db = PrismaClient | Prisma.TransactionClient;

/** Cỡ trang của `GET /admin/skills`, cũng là số mục tối đa mỗi lượt hàng loạt (`ADMIN_SKILL_BULK_MAX`). */
export const ADMIN_SKILL_PAGE_SIZE = 10;

// Gộp 10 kỹ năng (mỗi mục vài truy vấn chuyển liên kết) có thể vượt 5 giây mặc định
// của transaction tương tác trên Neon. Cùng mức với match-score.repository.ts.
const BULK_TRANSACTION_OPTIONS = { maxWait: 10_000, timeout: 30_000 } as const;

// Mọi kiểu sắp xếp đều hoà theo id để trang không trùng / sót mục khi tên hoặc ngày trùng.
const ADMIN_SKILL_ORDER: Record<AdminSkillSort, Prisma.SkillOrderByWithRelationInput[]> = {
  newest: [{ createdAt: "desc" }, { id: "desc" }],
  oldest: [{ createdAt: "asc" }, { id: "asc" }],
  name_asc: [{ name: "asc" }, { id: "asc" }],
  name_desc: [{ name: "desc" }, { id: "desc" }],
  // Các mục cùng gợi ý gộp nằm liền nhau. Mục không có gợi ý xếp cuối: Postgres đặt NULL
  // sau cùng khi ASC.
  suggestion: [{ pendingMatchSkill: { name: "asc" } }, { name: "asc" }, { id: "asc" }],
};

export interface AdminSkillListFilter {
  status?: CatalogEntryStatus;
  match?: AdminSkillMatchFilter;
}

/**
 * Lượt hàng loạt bị huỷ vì có mục không còn ở trạng thái cần (admin khác hoặc cron LLM
 * vừa xử lý). Transaction đã rollback, không mục nào đổi. Service đổi thành 409 kèm tên.
 */
export class SkillsChangedError extends Error {
  constructor(readonly skillIds: string[]) {
    super(`Skills changed during bulk action: ${skillIds.join(", ")}`);
    this.name = "SkillsChangedError";
  }
}

const adminSkillSelect = {
  id: true,
  name: true,
  status: true,
  createdAt: true,
  createdBy: { select: { id: true, email: true, role: true } },
  pendingMatchSkill: { select: { id: true, name: true } },
  _count: { select: { candidateSkills: true, jobPostSkills: true } },
} satisfies Prisma.SkillSelect;

export type AdminSkillRow = Prisma.SkillGetPayload<{ select: typeof adminSkillSelect }>;

export interface PendingVerification {
  id: string;
  name: string;
  pendingMatchSkill: { id: string; name: string };
}

export class SkillsRepository {
  private readonly prisma: PrismaClient;
  private readonly skillAliasRepository: SkillAliasRepository;

  constructor({
    prisma,
    skillAliasRepository,
  }: {
    prisma: PrismaClient;
    skillAliasRepository: SkillAliasRepository;
  }) {
    this.prisma = prisma;
    this.skillAliasRepository = skillAliasRepository;
  }

  findById(id: string): Promise<Skill | null> {
    return this.prisma.skill.findUnique({ where: { id } });
  }

  findAdminRow(id: string): Promise<AdminSkillRow | null> {
    return this.prisma.skill.findUnique({ where: { id }, select: adminSkillSelect });
  }

  /**
   * Toàn bộ skill APPROVED để so khớp token ở bậc 1. Catalog kỹ năng là danh mục
   * nhỏ (hàng trăm dòng, không phải hàng triệu) nên load hết vào RAM rồi tính
   * similarity trong process rẻ hơn nhiều so với đẩy fuzzy xuống SQL.
   */
  listApproved(): Promise<Array<{ id: string; name: string }>> {
    return this.prisma.skill.findMany({
      where: { status: "APPROVED" },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
  }

  createPending(data: {
    name: string;
    createdByUserId: string;
    pendingMatchSkillId?: string | null;
  }): Promise<Skill> {
    return this.prisma.skill.create({
      data: {
        name: data.name,
        status: "PENDING",
        createdByUserId: data.createdByUserId,
        pendingMatchSkillId: data.pendingMatchSkillId ?? null,
      },
    });
  }

  /** Hàng đợi của cron: skill vùng xám đang chờ Gemini xác nhận. */
  async findPendingVerification(limit: number): Promise<PendingVerification[]> {
    const rows = await this.prisma.skill.findMany({
      where: { status: "PENDING", pendingMatchSkillId: { not: null } },
      select: { id: true, name: true, pendingMatchSkill: { select: { id: true, name: true } } },
      orderBy: { createdAt: "asc" },
      take: limit,
    });
    return rows.filter((row): row is PendingVerification => row.pendingMatchSkill !== null);
  }

  /** Đánh dấu "đã qua LLM" — vòng cron sau không hỏi lại skill này nữa. */
  async clearPendingMatch(skillId: string, db: Db = this.prisma): Promise<void> {
    await db.skill.update({ where: { id: skillId }, data: { pendingMatchSkillId: null } });
  }

  findManyByIds(ids: string[]): Promise<Skill[]> {
    return this.prisma.skill.findMany({ where: { id: { in: ids } } });
  }

  async listForAdminPage(
    filter: AdminSkillListFilter,
    sort: AdminSkillSort,
    page: number,
  ): Promise<{ items: AdminSkillRow[]; total: number }> {
    const where = adminListWhere(filter);
    const [items, total] = await Promise.all([
      this.prisma.skill.findMany({
        where,
        select: adminSkillSelect,
        orderBy: ADMIN_SKILL_ORDER[sort],
        skip: (page - 1) * ADMIN_SKILL_PAGE_SIZE,
        take: ADMIN_SKILL_PAGE_SIZE,
      }),
      this.prisma.skill.count({ where }),
    ]);
    return { items, total };
  }

  async countPendingByMatch(): Promise<{ suspected: number; new: number }> {
    const [suspected, fresh] = await Promise.all([
      this.prisma.skill.count({ where: adminListWhere({ status: "PENDING", match: "suspected" }) }),
      this.prisma.skill.count({ where: adminListWhere({ status: "PENDING", match: "new" }) }),
    ]);
    return { suspected, new: fresh };
  }

  approve(id: string): Promise<Skill> {
    return this.prisma.skill.update({
      where: { id },
      data: { status: "APPROVED", pendingMatchSkillId: null },
    });
  }

  /**
   * Từ chối = xoá hẳn skill. CandidateSkill/JobPostSkill trỏ vào nó bị cascade
   * xoá theo — chấp nhận mất liên kết, vì skill này bị kết luận là không hợp lệ.
   */
  async reject(id: string): Promise<void> {
    await this.prisma.$transaction((tx) => this.rejectInTx([id], tx));
  }

  /**
   * Gộp skill `sourceId` vào `targetId`: chuyển mọi liên kết sang skill đích (giữ
   * mức yêu cầu / số năm, xem skill-merge-plan.ts), chuyển alias của nguồn sang
   * đích, ghi tên cũ thành alias (feedback loop — lần sau gõ đúng tên đó sẽ khớp
   * ngay ở bậc 0, không cần LLM), rồi xoá skill nguồn. Đường Admin chỉ gọi với
   * nguồn PENDING; script merge-duplicate-skills gọi với nguồn đã duyệt.
   */
  async merge(sourceId: string, targetId: string, aliasSource: CatalogAliasSource): Promise<void> {
    if (sourceId === targetId) return;
    await this.prisma.$transaction((tx) => this.mergeInTx(sourceId, targetId, aliasSource, tx));
  }

  // ─── Hàng loạt (docs/06-backend/admin-skill-bulk/PLAN.md, B4) ────────────
  // Một transaction cho cả lượt. Bước đầu kiểm lại trạng thái ngay trong transaction:
  // có mục đổi thì ném SkillsChangedError, rollback, không mục nào đổi.

  async approveMany(ids: string[]): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.assertStatus(ids, "PENDING", tx);
      await tx.skill.updateMany({
        where: { id: { in: ids } },
        data: { status: "APPROVED", pendingMatchSkillId: null },
      });
    }, BULK_TRANSACTION_OPTIONS);
  }

  async rejectMany(ids: string[]): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.assertStatus(ids, "PENDING", tx);
      await this.rejectInTx(ids, tx);
    }, BULK_TRANSACTION_OPTIONS);
  }

  /** Nguồn phải PENDING, đích phải APPROVED, kiểm trong cùng transaction với việc gộp. */
  async mergeMany(items: Array<{ sourceId: string; targetId: string }>, aliasSource: CatalogAliasSource): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.assertStatus(
        items.map((item) => item.sourceId),
        "PENDING",
        tx,
      );
      await this.assertStatus([...new Set(items.map((item) => item.targetId))], "APPROVED", tx);
      for (const { sourceId, targetId } of items) {
        await this.mergeInTx(sourceId, targetId, aliasSource, tx);
      }
    }, BULK_TRANSACTION_OPTIONS);
  }

  private async assertStatus(ids: string[], status: CatalogEntryStatus, tx: Prisma.TransactionClient): Promise<void> {
    const rows = await tx.skill.findMany({ where: { id: { in: ids }, status }, select: { id: true } });
    if (rows.length === ids.length) return;
    const found = new Set(rows.map((row) => row.id));
    throw new SkillsChangedError(ids.filter((id) => !found.has(id)));
  }

  private async rejectInTx(ids: string[], tx: Prisma.TransactionClient): Promise<void> {
    await this.detachPendingMatchReferences(ids, tx);
    await tx.skill.deleteMany({ where: { id: { in: ids } } });
  }

  private async mergeInTx(
    sourceId: string,
    targetId: string,
    aliasSource: CatalogAliasSource,
    tx: Prisma.TransactionClient,
  ): Promise<void> {
    const source = await tx.skill.findUnique({ where: { id: sourceId }, select: { name: true } });
    if (!source) return;

    // Ghi liên kết mới TRƯỚC khi xoá skill nguồn (xoá sẽ cascade mất liên kết cũ).
    await this.moveLinks(sourceId, targetId, tx);
    // Alias đang trỏ vào nguồn cũng bị cascade xoá theo nếu không chuyển trước.
    await tx.skillAlias.updateMany({ where: { skillId: sourceId }, data: { skillId: targetId } });
    await this.skillAliasRepository.upsert(source.name, targetId, aliasSource, tx);
    await this.detachPendingMatchReferences([sourceId], tx);
    await tx.skill.delete({ where: { id: sourceId } });
  }

  private async moveLinks(sourceId: string, targetId: string, tx: Prisma.TransactionClient): Promise<void> {
    const jobPostSelect = { jobPostId: true, importance: true, minYears: true } as const;
    const candidateSelect = { candidateId: true, yearsOfExperience: true } as const;
    const [sourceJobPosts, sourceCandidates] = await Promise.all([
      tx.jobPostSkill.findMany({ where: { skillId: sourceId }, select: jobPostSelect }),
      tx.candidateSkill.findMany({ where: { skillId: sourceId }, select: candidateSelect }),
    ]);
    if (sourceJobPosts.length === 0 && sourceCandidates.length === 0) return;

    const [targetJobPosts, targetCandidates] = await Promise.all([
      tx.jobPostSkill.findMany({
        where: { skillId: targetId, jobPostId: { in: sourceJobPosts.map((link) => link.jobPostId) } },
        select: jobPostSelect,
      }),
      tx.candidateSkill.findMany({
        where: { skillId: targetId, candidateId: { in: sourceCandidates.map((link) => link.candidateId) } },
        select: candidateSelect,
      }),
    ]);

    const plan = planSkillMerge(
      { jobPosts: sourceJobPosts, candidates: sourceCandidates },
      { jobPosts: targetJobPosts, candidates: targetCandidates },
    );

    if (plan.jobPostCreates.length > 0) {
      await tx.jobPostSkill.createMany({ data: plan.jobPostCreates.map((link) => ({ ...link, skillId: targetId })) });
    }
    for (const { jobPostId, importance, minYears } of plan.jobPostUpdates) {
      await tx.jobPostSkill.update({
        where: { jobPostId_skillId: { jobPostId, skillId: targetId } },
        data: { importance, minYears },
      });
    }
    if (plan.candidateCreates.length > 0) {
      await tx.candidateSkill.createMany({ data: plan.candidateCreates.map((link) => ({ ...link, skillId: targetId })) });
    }
    for (const { candidateId, yearsOfExperience } of plan.candidateUpdates) {
      await tx.candidateSkill.update({
        where: { candidateId_skillId: { candidateId, skillId: targetId } },
        data: { yearsOfExperience },
      });
    }
  }

  /**
   * pendingMatchSkillId không có onDelete: Cascade (cố ý — không muốn xoá lây
   * skill khác), nên phải gỡ tham chiếu trước khi xoá, nếu không Postgres chặn
   * vì ràng buộc khoá ngoại.
   */
  private async detachPendingMatchReferences(skillIds: string[], db: Db): Promise<void> {
    await db.skill.updateMany({ where: { pendingMatchSkillId: { in: skillIds } }, data: { pendingMatchSkillId: null } });
  }
}

function adminListWhere(filter: AdminSkillListFilter): Prisma.SkillWhereInput {
  return {
    ...(filter.status ? { status: filter.status } : {}),
    ...(filter.match === "suspected" ? { pendingMatchSkillId: { not: null } } : {}),
    ...(filter.match === "new" ? { pendingMatchSkillId: null } : {}),
  };
}
