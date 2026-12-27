import { z } from "zod";

export const updateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(80, "Full name is too long")
    .optional(),
  phone: z
    .string()
    .trim()
    .min(7, "Phone number must be at least 7 characters")
    .max(25, "Phone number is too long")
    .or(z.literal(""))
    .optional(),
  address: z.string().trim().max(250, "Address is too long").optional(),
  image: z.string().trim().url("Invalid image URL").or(z.literal("")).optional(),
});
