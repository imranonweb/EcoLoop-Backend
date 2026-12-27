import { z } from "zod";

export const createAreaSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Area name must be at least 2 characters")
    .max(80, "Area name is too long"),
  city: z
    .string()
    .trim()
    .min(2, "City or district must be at least 2 characters")
    .max(80, "City or district is too long"),
  description: z
    .string()
    .trim()
    .min(5, "Short description must be at least 5 characters")
    .max(400, "Description is too long"),
  isActive: z.boolean().optional().default(true),
});

export const updateAreaSchema = createAreaSchema.partial();
