import type { NextFunction, Request, Response } from "express";
import type { JobPromotionType } from "@prisma/client";
import type {
  AdminJobPromotionStatsDto,
  ApiResponse,
  ApplyJobPromotionRequest,
  ApplyJobPromotionResponse,
  JobPostPromotionsDto,
  JobPromotionBalanceDto,
  JobPromotionProductDto,
  UpdateJobPromotionProductRequest,
} from "@sip/shared-types";
import type { JobPromotionAdminService } from "./job-promotion-admin.service";
import type { AdminPromotionStatsQuery } from "./job-promotions.dto";
import type { JobPromotionsService } from "./job-promotions.service";

export class JobPromotionsController {
  private readonly jobPromotionsService: JobPromotionsService;
  private readonly jobPromotionAdminService: JobPromotionAdminService;

  constructor({
    jobPromotionsService,
    jobPromotionAdminService,
  }: {
    jobPromotionsService: JobPromotionsService;
    jobPromotionAdminService: JobPromotionAdminService;
  }) {
    this.jobPromotionsService = jobPromotionsService;
    this.jobPromotionAdminService = jobPromotionAdminService;
  }

  balance = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.jobPromotionsService.getBalanceForUser(req.user!.id);
      const body: ApiResponse<JobPromotionBalanceDto> = { success: true, data: result };
      res.json(body);
    } catch (error) {
      next(error);
    }
  };

  apply = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { type } = req.body as ApplyJobPromotionRequest;
      const result = await this.jobPromotionsService.apply(req.user!.id, req.params.id as string, type);
      const body: ApiResponse<ApplyJobPromotionResponse> = { success: true, data: result };
      res.status(201).json(body);
    } catch (error) {
      next(error);
    }
  };

  listForJobPost = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.jobPromotionsService.getJobPostPromotions(req.user!.id, req.params.id as string);
      const body: ApiResponse<JobPostPromotionsDto> = { success: true, data: result };
      res.json(body);
    } catch (error) {
      next(error);
    }
  };

  // ─── Đợt 2 — giá lẻ và số liệu tổng (bước 2.3) ─────────────────────────────

  listProducts = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.jobPromotionAdminService.listProducts();
      const body: ApiResponse<JobPromotionProductDto[]> = { success: true, data: result };
      res.json(body);
    } catch (error) {
      next(error);
    }
  };

  updateProduct = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.jobPromotionAdminService.updateProduct(
        req.params.type as JobPromotionType,
        req.body as UpdateJobPromotionProductRequest,
      );
      const body: ApiResponse<JobPromotionProductDto> = { success: true, data: result };
      res.json(body);
    } catch (error) {
      next(error);
    }
  };

  adminStats = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { range } = req.query as unknown as AdminPromotionStatsQuery;
      const result = await this.jobPromotionAdminService.stats(range);
      const body: ApiResponse<AdminJobPromotionStatsDto> = { success: true, data: result };
      res.json(body);
    } catch (error) {
      next(error);
    }
  };
}
