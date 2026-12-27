import { z } from "zod";

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const createRequestSchema = z.object({
  items: z
    .array(
      z.object({
        categoryId: z
          .string()
          .regex(objectIdRegex, "Invalid waste category ID"),
        estimatedWeightKg: z.coerce
          .number()
          .min(0.5, "Estimated weight must be at least 0.5 kg")
          .max(5000, "Estimated weight exceeds single-pickup limit"),
        description: z
          .string()
          .trim()
          .max(300, "Item description is too long")
          .optional()
          .default(""),
        wasteImage: z
          .string()
          .trim()
          .url("Invalid waste image URL")
          .or(z.literal(""))
          .optional()
          .default(""),
      })
    )
    .min(1, "Please select at least one waste category")
    .max(15, "Maximum 15 categories per request"),
  pickupAddress: z
    .string()
    .trim()
    .min(5, "Pickup address must be at least 5 characters")
    .max(300, "Pickup address is too long"),
  serviceAreaId: z.string().regex(objectIdRegex, "Please select a valid service area"),
  preferredDate: z
    .string()
    .min(1, "Preferred pickup date is required")
    .refine((val) => !Number.isNaN(new Date(val).getTime()), {
      message: "Invalid preferred pickup date",
    }),
  preferredTimeSlot: z
    .string()
    .trim()
    .min(3, "Preferred time slot is required")
    .max(60, "Time slot is too long"),
  instructions: z
    .string()
    .trim()
    .max(500, "Additional instructions are too long")
    .optional()
    .default(""),
});

export const approveRequestSchema = z.object({
  operatorId: z.string().trim().min(1, "Please select an active Operator"),
});

export const reassignOperatorSchema = z.object({
  operatorId: z.string().trim().min(1, "Please select an active Operator"),
});

export const rejectRequestSchema = z.object({
  rejectionReason: z
    .string()
    .trim()
    .min(5, "Please provide a clear rejection reason (min 5 characters)")
    .max(500, "Rejection reason is too long"),
});

export const schedulePickupSchema = z.object({
  confirmedPickupDate: z
    .string()
    .min(1, "Confirmed pickup date is required")
    .refine((val) => !Number.isNaN(new Date(val).getTime()), {
      message: "Invalid confirmed pickup date",
    }),
  confirmedTimeSlot: z
    .string()
    .trim()
    .min(3, "Confirmed time slot is required")
    .max(60, "Time slot is too long"),
});

export const recordCollectionSchema = z.object({
  items: z
    .array(
      z.object({
        categoryId: z.string().regex(objectIdRegex, "Invalid category ID"),
        actualWeightKg: z.coerce
          .number()
          .min(0.1, "Actual weight must be at least 0.1 kg")
          .max(10000, "Actual weight exceeds limit"),
      })
    )
    .min(1, "Actual weights are required for each category"),
  collectionProofImage: z
    .string()
    .trim()
    .url("Invalid proof image URL")
    .or(z.literal(""))
    .optional()
    .default(""),
  collectionNotes: z
    .string()
    .trim()
    .max(600, "Collection notes are too long")
    .optional()
    .default(""),
  collectedAt: z
    .string()
    .optional()
    .refine((val) => !val || !Number.isNaN(new Date(val).getTime()), {
      message: "Invalid collection date",
    }),
});

export const recordRecyclingSchema = z.object({
  items: z
    .array(
      z.object({
        categoryId: z.string().regex(objectIdRegex, "Invalid category ID"),
        recyclableWeightKg: z.coerce
          .number()
          .min(0, "Recyclable weight cannot be negative"),
        nonRecyclableWeightKg: z.coerce
          .number()
          .min(0, "Non-recyclable weight cannot be negative"),
        recyclingCenterId: z
          .string()
          .trim()
          .regex(objectIdRegex, "Invalid recycling center ID")
          .or(z.literal(""))
          .optional()
          .default(""),
        processingNotes: z
          .string()
          .trim()
          .max(500, "Processing notes are too long")
          .optional()
          .default(""),
        processingStatus: z.enum(["PENDING", "PROCESSED"]),
      })
    )
    .min(1, "At least one category recycling record is required"),
});
