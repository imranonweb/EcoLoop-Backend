import { createRemoteJWKSet, jwtVerify } from "jose";
import { findAuthUserById, sanitizeUserDoc } from "../utils/userLookup.js";

let cachedJWKS = null;
let cachedJWKSUrl = null;

function getJWKS() {
  const rawClientUrl = (process.env.CLIENT_URL || "http://localhost:3000")
    .split(",")[0]
    .trim()
    .replace(/\/+$/, "");

  const jwksUrl = `${rawClientUrl}/api/auth/jwks`;

  if (!cachedJWKS || cachedJWKSUrl !== jwksUrl) {
    cachedJWKS = createRemoteJWKSet(new URL(jwksUrl));
    cachedJWKSUrl = jwksUrl;
  }

  return cachedJWKS;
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
    const { payload } = await jwtVerify(token, getJWKS());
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
