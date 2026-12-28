import { createRemoteJWKSet, decodeJwt, jwtVerify } from "jose";
import { findAuthUserById, sanitizeUserDoc } from "../utils/userLookup.js";

const jwksCache = new Map();

function getAllowedClientOrigins() {
  return (process.env.CLIENT_URL || "http://localhost:3000")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

function resolveJwksOrigin(req, token) {
  const allowed = getAllowedClientOrigins();

  // 1. Prefer JWT issuer if it matches an allowed client origin
  try {
    const unverified = decodeJwt(token);
    if (typeof unverified.iss === "string") {
      const normalizedIss = unverified.iss.trim().replace(/\/+$/, "");
      if (allowed.includes(normalizedIss)) {
        return normalizedIss;
      }
    }
  } catch {
    // Fall through to origin/default resolution
  }

  // 2. Otherwise match request Origin header if allowed
  const reqOrigin = req.headers.origin?.trim().replace(/\/+$/, "");
  if (reqOrigin && allowed.includes(reqOrigin)) {
    return reqOrigin;
  }

  return allowed[0] || "http://localhost:3000";
}

function getJWKSForOrigin(origin) {
  const jwksUrl = `${origin}/api/auth/jwks`;
  if (!jwksCache.has(jwksUrl)) {
    jwksCache.set(jwksUrl, createRemoteJWKSet(new URL(jwksUrl)));
  }
  return jwksCache.get(jwksUrl);
}

/**
 * Verifies the Better Auth JWT from `Authorization: Bearer <token>` via JWKS
 * and hydrates authoritative role & active status from MongoDB.
 */
export async function verifyToken(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({
      success: false,
      message: "Authorization token is required",
    });
  }

  const [scheme, token] = authHeader.split(" ");
  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({
      success: false,
      message: "Invalid authorization header format. Use: Bearer <token>",
    });
  }

  try {
    const jwksOrigin = resolveJwksOrigin(req, token);
    const { payload } = await jwtVerify(token, getJWKSForOrigin(jwksOrigin));
    const userId = payload.id || payload.sub;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Token payload missing user identifier",
      });
    }

    const dbUser = await findAuthUserById(userId);
    if (!dbUser) {
      return res.status(401).json({
        success: false,
        message: "User account no longer exists",
      });
    }

    if (dbUser.isActive === false) {
      return res.status(403).json({
        success: false,
        message: "Account has been deactivated. Contact an administrator.",
      });
    }

    req.user = sanitizeUserDoc(dbUser);
    req.tokenPayload = payload;
    next();
  } catch (error) {
    console.error("JWT verification failed:", error.message);
    return res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token",
    });
  }
}
