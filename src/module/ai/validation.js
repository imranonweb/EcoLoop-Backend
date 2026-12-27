import { z } from "zod";

export const aiChatSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z
          .string()
          .trim()
          .min(1, "Message cannot be empty")
          .max(2000, "Message is too long (max 2000 characters)"),
      })
    )
    .min(1, "Please enter a message"),
});
