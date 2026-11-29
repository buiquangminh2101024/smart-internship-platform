import { z } from "zod";

export const applyJobPromotionSchema = z.object({
  type: z.enum(["FEATURED", "URGENT", "REFRESH"]),
});
