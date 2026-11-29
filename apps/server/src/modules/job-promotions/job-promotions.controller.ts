import type { NextFunction, Request, Response } from "express";
import type {
  ApiResponse,
  ApplyJobPromotionRequest,
  ApplyJobPromotionResponse,
  JobPostPromotionsDto,
  JobPromotionBalanceDto,
} from "@sip/shared-types";
import type { JobPromotionsService } from "./job-promotions.service";

export class JobPromotionsController {
  private readonly jobPromotionsService: JobPromotionsService;

  constructor({ jobPromotionsService }: { jobPromotionsService: JobPromotionsService }) {
    this.jobPromotionsService = jobPromotionsService;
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
}
