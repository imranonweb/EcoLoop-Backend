const buckets = new Map();

/**
 * Lightweight in-memory IP rate limiter for public/AI endpoints.
 */
export function createRateLimiter({ windowMs = 60_000, maxRequests = 20 } = {}) {
  return (req, res, next) => {
    const forwarded = req.headers["x-forwarded-for"];
    const ip =
      (typeof forwarded === "string" ? forwarded.split(",")[0].trim() : "") ||
      req.ip ||
      "unknown";

    const now = Date.now();
    const record = buckets.get(ip);

    if (!record || now > record.resetAt) {
      buckets.set(ip, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (record.count >= maxRequests) {
      return res.status(429).json({
        success: false,
        message:
          "Too many AI requests in a short period. Please wait a moment and try again.",
      });
    }

    record.count += 1;
    next();
  };
}
