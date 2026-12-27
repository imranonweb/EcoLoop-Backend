export function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. Required role: ${allowedRoles.join(" or ")}`,
      });
    }

    next();
  };
}

export const verifyAdmin = requireRoles("admin");
export const verifyOperator = requireRoles("operator");
export const verifyCustomer = requireRoles("customer");

/**
 * Resource ownership verification helper (Challenge 2).
 * Allows Admins or the exact resource owner.
 */
export function canAccessResource(req, ownerId) {
  if (!req.user) return false;
  if (req.user.role === "admin") return true;
  return Boolean(ownerId && String(ownerId) === String(req.user.id));
}
