import type { NextFunction, Request, Response } from "express";
import type {
  AdminSkillDto,
  AdminSkillListResponse,
  ApiResponse,
  BulkMergeSkillsRequest,
  BulkSkillIdsRequest,
  BulkSkillResult,
  SuggestSkillResponse,
} from "@sip/shared-types";
import type { AdminSkillListQuery } from "./skills.dto";
import type { SkillsService } from "./skills.service";

export class SkillsController {
  private readonly skillsService: SkillsService;

  constructor({ skillsService }: { skillsService: SkillsService }) {
    this.skillsService = skillsService;
  }

  suggest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.skillsService.suggest(req.user!.id, String(req.body.name));
      const body: ApiResponse<SuggestSkillResponse> = { success: true, data };
      res.json(body);
    } catch (error) {
      next(error);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      // validate(adminSkillListQuerySchema, "query") đã thay req.query bằng dữ liệu đã coerce + mặc định.
      const data = await this.skillsService.listForAdmin(req.query as unknown as AdminSkillListQuery);
      const body: ApiResponse<AdminSkillListResponse> = { success: true, data };
      res.json(body);
    } catch (error) {
      next(error);
    }
  };

  approve = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.skillsService.approve(req.user!.id, String(req.params.id));
      const body: ApiResponse<AdminSkillDto> = { success: true, data };
      res.json(body);
    } catch (error) {
      next(error);
    }
  };

  reject = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.skillsService.reject(req.user!.id, String(req.params.id));
      // Trả envelope rỗng thay vì 204: apiFetch phía web coi response không có
      // body là lỗi (parseBody trong lib/api-client.ts), và cả repo đều dùng
      // envelope { success, data } — không có ngoại lệ 204 nào khác.
      res.json({ success: true } satisfies ApiResponse);
    } catch (error) {
      next(error);
    }
  };

  merge = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.skillsService.merge(req.user!.id, String(req.params.id), String(req.body.targetSkillId));
      res.json({ success: true } satisfies ApiResponse);
    } catch (error) {
      next(error);
    }
  };

  bulkApprove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { ids } = req.body as BulkSkillIdsRequest;
      const data = await this.skillsService.bulkApprove(req.user!.id, ids);
      res.json({ success: true, data } satisfies ApiResponse<BulkSkillResult>);
    } catch (error) {
      next(error);
    }
  };

  bulkReject = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { ids } = req.body as BulkSkillIdsRequest;
      const data = await this.skillsService.bulkReject(req.user!.id, ids);
      res.json({ success: true, data } satisfies ApiResponse<BulkSkillResult>);
    } catch (error) {
      next(error);
    }
  };

  bulkMerge = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { items } = req.body as BulkMergeSkillsRequest;
      const data = await this.skillsService.bulkMerge(req.user!.id, items);
      res.json({ success: true, data } satisfies ApiResponse<BulkSkillResult>);
    } catch (error) {
      next(error);
    }
  };
}
