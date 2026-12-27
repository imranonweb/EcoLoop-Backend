import { z } from "zod";

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const createCheckoutSessionSchema = z.object({
  requestId: z
    .string()
    .trim()
    .regex(objectIdRegex, "Invalid collection request ID"),
});

export const verifyCheckoutSchema = z.object({
  sessionId: z
    .string()
    .trim()
    .min(10, "A valid Stripe Checkout Session ID is required"),
});

export const markCancelledSchema = z.object({
  requestId: z
    .string()
    .trim()
    .regex(objectIdRegex, "Invalid collection request ID"),
});
