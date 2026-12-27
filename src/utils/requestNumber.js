import crypto from "node:crypto";

export function generateRequestNumber() {
  const year = new Date().getFullYear();
  const suffix = crypto.randomInt(100000, 999999);
  return `ECL-${year}-${suffix}`;
}
