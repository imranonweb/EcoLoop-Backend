import Stripe from "stripe";

let stripeInstance = null;

export function getStripeClient() {
  if (stripeInstance) return stripeInstance;

  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) {
    throw new Error("STRIPE_SECRET_KEY is not configured in server environment");
  }

  stripeInstance = new Stripe(secretKey);
  return stripeInstance;
}
