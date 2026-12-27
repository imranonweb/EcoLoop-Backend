import { z } from "zod";

export const createOperatorSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(80, "Full name is too long"),
  email: z.string().trim().email("Please enter a valid email address"),
  phone: z
    .string()
    .trim()
    .min(7, "Please enter a valid phone number")
    .max(25, "Phone number is too long"),
  temporaryPassword: z
    .string()
    .min(8, "Temporary password must be at least 8 characters")
    .max(72, "Password is too long"),
  address: z.string().trim().max(250, "Address is too long").optional().default(""),
  image: z.string().trim().url("Invalid image URL").or(z.literal("")).optional().default(""),
});

export const updateOperatorSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(80, "Full name is too long")
    .optional(),
  phone: z
    .string()
    .trim()
    .min(7, "Please enter a valid phone number")
    .max(25, "Phone number is too long")
    .optional(),
  address: z.string().trim().max(250, "Address is too long").optional(),
  image: z.string().trim().url("Invalid image URL").or(z.literal("")).optional(),
  isActive: z.boolean().optional(),
  temporaryPassword: z
    .string()
    .min(8, "Temporary password must be at least 8 characters")
    .max(72, "Password is too long")
    .optional(),
});
