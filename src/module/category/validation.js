import { z } from "zod";

export const createCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Category name must be at least 2 characters")
    .max(80, "Category name is too long"),
  description: z
    .string()
    .trim()
    .min(10, "Description must be at least 10 characters")
    .max(600, "Description is too long"),
  image: z.string().trim().url("A valid category image URL is required"),
  pricePerKg: z.coerce
    .number()
    .min(0.05, "Price per kg must be at least $0.05")
    .max(1000, "Price per kg is too high"),
  examples: z
    .array(z.string().trim().min(1))
    .max(15, "Maximum 15 examples allowed")
    .optional()
    .default([]),
  isActive: z.boolean().optional().default(true),
});

export const updateCategorySchema = createCategorySchema.partial();
