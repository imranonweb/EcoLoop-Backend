import { z } from "zod";

export const createRecyclingCenterSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Facility name must be at least 2 characters")
    .max(100, "Facility name is too long"),
  location: z
    .string()
    .trim()
    .min(3, "Location must be at least 3 characters")
    .max(160, "Location is too long"),
  description: z
    .string()
    .trim()
    .max(400, "Description is too long")
    .optional()
    .default(""),
  isActive: z.boolean().optional().default(true),
});

export const updateRecyclingCenterSchema = createRecyclingCenterSchema.partial();
