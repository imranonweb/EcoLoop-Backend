import { getStripeClient } from "../../config/stripe.js";
import { isValidObjectId } from "../../middleware/validateRequest.js";
import { notifyAllAdmins, notifyUser } from "../../utils/notificationHelper.js";
import { getCollectionRequestDocById } from "../request/model.js";
import {
  createPaymentInDB,
  findPaidPaymentForRequest,
  findPaymentBySessionId,
  getPaymentByIdFromDB,
  markStalePendingPaymentsFailed,
  queryPaymentsFromDB,
} from "./model.js";

function getClientBaseUrl(req) {
  const allowed = (process.env.CLIENT_URL || "http://localhost:3000")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  const reqOrigin = req?.headers?.origin?.trim().replace(/\/+$/, "");
  if (reqOrigin && allowed.includes(reqOrigin)) {
    return reqOrigin;
  }

  return allowed[0] || "http://localhost:3000";
}

// 1. Customer: Create Stripe Checkout Session
export async function createCheckoutSession(req, res) {
  try {
    const { requestId } = req.validatedBody;
    const requestDoc = await getCollectionRequestDocById(requestId);

    if (!requestDoc) {
      return res.status(404).json({
        success: false,
        message: "Collection request not found",
      });
    }

    // Strict ownership verification
    if (String(requestDoc.customerId) !== String(req.user.id)) {
      return res.status(403).json({
        success: false,
        message: "You can only pay for your own collection requests",
      });
    }

    // Challenge 4: Prevent multiple successful payments for the same request
    if (requestDoc.paymentStatus === "PAID" || requestDoc.requestStatus === "PAID") {
      return res.status(409).json({
        success: false,
        message: "This collection request has already been paid",
      });
    }

    const existingPaid = await findPaidPaymentForRequest(requestId);
    if (existingPaid) {
      return res.status(409).json({
        success: false,
        message: "A verified payment already exists for this collection request",
      });
    }

    if (requestDoc.requestStatus !== "AWAITING_PAYMENT") {
      return res.status(400).json({
        success: false,
        message: `Payment is only available when request status is AWAITING_PAYMENT (current: ${requestDoc.requestStatus})`,
      });
    }

    // Read authoritative backend-calculated finalFee (never trust frontend amounts)
    const finalFee = Number(requestDoc.finalFee);
    if (Number.isNaN(finalFee) || finalFee < 0.5) {
      return res.status(400).json({
        success: false,
        message:
          "Final collection fee must be at least $0.50 USD to process via Stripe",
      });
    }

    const amountCents = Math.round(finalFee * 100);
    const itemsSummary = requestDoc.items
      .map(
        (item) =>
          `${item.categoryName}: ${item.actualWeightKg}kg × $${item.unitPricePerKg.toFixed(2)}/kg`
      )
      .join(" | ");

    const stripe = getStripeClient();
    const clientUrl = getClientBaseUrl(req);

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      customer_email: req.user.email,
      line_items: [
        {
          price_data: {
            currency: "usd",
            unit_amount: amountCents,
            product_data: {
              name: `EcoLoop Waste Collection — ${requestDoc.requestNumber}`,
              description: itemsSummary.slice(0, 480),
            },
          },
          quantity: 1,
        },
      ],
      metadata: {
        userId: String(req.user.id),
        requestId: requestDoc._id.toString(),
        requestNumber: requestDoc.requestNumber,
        customerEmail: req.user.email,
        expectedAmountCents: String(amountCents),
      },
      success_url: `${clientUrl}/dashboard/payments/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${clientUrl}/dashboard/payments/cancel?requestId=${requestDoc._id.toString()}`,
    });

    // Mark any prior abandoned pending sessions as FAILED before saving the fresh PENDING record
    await markStalePendingPaymentsFailed(requestDoc._id.toString(), session.id);

    await createPaymentInDB({
      requestId: requestDoc._id.toString(),
      requestNumber: requestDoc.requestNumber,
      customerId: String(req.user.id),
      customerName: requestDoc.customerName,
      customerEmail: req.user.email,
      amount: finalFee,
      currency: "usd",
      paymentMethod: "Stripe Checkout",
      paymentStatus: "PENDING",
      stripeSessionId: session.id,
      stripeStatus: session.status || "open",
      stripePaymentStatus: session.payment_status || "unpaid",
    });

    requestDoc.paymentStatus = "PENDING";
    await requestDoc.save();

    res.status(201).json({
      success: true,
      sessionId: session.id,
      url: session.url,
    });
  } catch (error) {
    console.error("Stripe checkout session error:", error.message);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to initialize Stripe Checkout session",
    });
  }
}

// 2. Customer: Server-Side Stripe Payment Verification (Helper PDF + Challenge 4)
export async function verifyCheckoutPayment(req, res) {
  try {
    const { sessionId } = req.validatedBody;
    const stripe = getStripeClient();

    // Retrieve live Checkout Session directly from Stripe
    const session = await stripe.checkout.sessions.retrieve(sessionId);

    const {
      status,
      payment_status: stripePaymentStatus,
      customer_email: sessionEmail,
      customer_details: customerDetails,
      metadata,
      payment_intent: paymentIntent,
      amount_total: amountTotal,
      currency,
    } = session;

    // Verify ownership first
    if (!metadata?.userId || String(metadata.userId) !== String(req.user.id)) {
      return res.status(403).json({
        success: false,
        message: "This payment session does not belong to the logged-in user",
      });
    }

    // Locate the existing MongoDB payment record created during checkout
    const existingPayment = await findPaymentBySessionId(sessionId);
    if (!existingPayment) {
      return res.status(404).json({
        success: false,
        message: "Payment record for this Checkout Session was not found",
      });
    }

    // Idempotency: if already PAID, return success without creating duplicates or re-processing
    if (existingPayment.paymentStatus === "PAID") {
      return res.status(200).json({
        success: true,
        alreadyVerified: true,
        message: "Payment already verified",
        data: existingPayment,
      });
    }

    // Verify Stripe completion and paid status
    if (status !== "complete" || stripePaymentStatus !== "paid") {
      existingPayment.paymentStatus = "FAILED";
      existingPayment.stripeStatus = status || "expired";
      existingPayment.stripePaymentStatus = stripePaymentStatus || "unpaid";
      await existingPayment.save();

      const reqDoc = await getCollectionRequestDocById(existingPayment.requestId);
      if (reqDoc && reqDoc.paymentStatus !== "PAID") {
        reqDoc.paymentStatus = "FAILED";
        await reqDoc.save();
      }

      return res.status(400).json({
        success: false,
        message: "Payment verification failed: checkout session is not paid",
      });
    }

    // Verify expected amount & currency against MongoDB record
    const expectedCents = Math.round(Number(existingPayment.amount) * 100);
    if (
      amountTotal !== expectedCents ||
      String(currency || "").toLowerCase() !== existingPayment.currency.toLowerCase()
    ) {
      return res.status(400).json({
        success: false,
        message: "Payment amount or currency mismatch detected during verification",
      });
    }

    // Ensure no other payment already succeeded for the same collection request
    const requestDoc = await getCollectionRequestDocById(existingPayment.requestId);
    if (!requestDoc) {
      return res.status(404).json({
        success: false,
        message: "Associated collection request not found",
      });
    }

    const otherPaid = await findPaidPaymentForRequest(existingPayment.requestId);
    if (otherPaid && String(otherPaid._id) !== String(existingPayment._id)) {
      return res.status(409).json({
        success: false,
        message: "A successful payment already exists for this collection request",
      });
    }

    const paymentIntentId =
      typeof paymentIntent === "string"
        ? paymentIntent
        : paymentIntent?.id || "";

    // Atomically update existing PENDING record -> PAID
    existingPayment.paymentStatus = "PAID";
    existingPayment.stripeStatus = status;
    existingPayment.stripePaymentStatus = stripePaymentStatus;
    existingPayment.stripePaymentIntentId = paymentIntentId;
    existingPayment.customerEmail =
      customerDetails?.email || sessionEmail || existingPayment.customerEmail;
    existingPayment.paidAt = new Date();
    await existingPayment.save();

    // Update associated CollectionRequest (both paymentStatus and requestStatus become PAID)
    requestDoc.paymentStatus = "PAID";
    if (requestDoc.requestStatus === "AWAITING_PAYMENT") {
      requestDoc.requestStatus = "PAID";
    }
    await requestDoc.save();

    // Notify Customer, assigned Operator, and Admins
    await Promise.all([
      notifyUser({
        userId: requestDoc.customerId,
        title: "Payment Verified",
        message: `Your payment of $${existingPayment.amount.toFixed(2)} for ${requestDoc.requestNumber} is confirmed. Recycling processing will begin shortly.`,
        type: "PAYMENT_COMPLETED",
        relatedRequestId: requestDoc._id.toString(),
      }),
      requestDoc.assignedOperatorId
        ? notifyUser({
            userId: requestDoc.assignedOperatorId,
            title: "Payment Received — Ready for Sorting",
            message: `Customer completed payment for ${requestDoc.requestNumber}. You can now record sorting & recycling quantities.`,
            type: "PAYMENT_COMPLETED",
            relatedRequestId: requestDoc._id.toString(),
          })
        : Promise.resolve(),
      notifyAllAdmins({
        title: "Collection Payment Completed",
        message: `Verified Stripe payment of $${existingPayment.amount.toFixed(2)} received for ${requestDoc.requestNumber}.`,
        type: "PAYMENT_COMPLETED",
        relatedRequestId: requestDoc._id.toString(),
      }),
    ]);

    res.status(200).json({
      success: true,
      message: "Payment verified successfully",
      data: existingPayment,
    });
  } catch (error) {
    console.error("Stripe checkout verification error:", error.message);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to verify payment with Stripe",
    });
  }
}

// 3. Customer: Mark Cancelled Checkout (allows clean retry)
export async function markCheckoutCancelled(req, res) {
  try {
    const { requestId } = req.validatedBody;
    const requestDoc = await getCollectionRequestDocById(requestId);

    if (!requestDoc) {
      return res.status(404).json({
        success: false,
        message: "Collection request not found",
      });
    }

    if (String(requestDoc.customerId) !== String(req.user.id)) {
      return res.status(403).json({
        success: false,
        message: "Not authorized to update this payment",
      });
    }

    if (requestDoc.paymentStatus === "PAID") {
      return res.status(200).json({
        success: true,
        message: "Request is already paid",
      });
    }

    await markStalePendingPaymentsFailed(requestId);
    requestDoc.paymentStatus = "FAILED";
    await requestDoc.save();

    res.status(200).json({
      success: true,
      message: "Payment session marked cancelled. You may retry payment anytime.",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to update cancelled payment state",
      error: error.message,
    });
  }
}

// 4. Customer: Own Payment History
export async function listMyPayments(req, res) {
  try {
    const { search = "", status = "all", page = "1", limit = "10" } = req.query;
    const result = await queryPaymentsFromDB({
      baseFilter: { customerId: req.user.id },
      search: String(search).trim(),
      status: String(status),
      page: Number(page),
      limit: Number(limit),
    });

    res.status(200).json({
      success: true,
      data: result.items,
      pagination: result.pagination,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch payment history",
      error: error.message,
    });
  }
}

// 5. Admin: All Platform Payments
export async function listAllPaymentsAdmin(req, res) {
  try {
    const { search = "", status = "all", page = "1", limit = "10" } = req.query;
    const result = await queryPaymentsFromDB({
      baseFilter: {},
      search: String(search).trim(),
      status: String(status),
      page: Number(page),
      limit: Number(limit),
    });

    res.status(200).json({
      success: true,
      data: result.items,
      pagination: result.pagination,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch platform payments",
      error: error.message,
    });
  }
}

// 6. Single Payment Receipt Details (Admin or Owning Customer)
export async function getPaymentById(req, res) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment ID",
      });
    }

    const payment = await getPaymentByIdFromDB(id);
    if (!payment) {
      return res.status(404).json({
        success: false,
        message: "Payment record not found",
      });
    }

    if (
      req.user.role !== "admin" &&
      String(payment.customerId) !== String(req.user.id)
    ) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to view this transaction",
      });
    }

    res.status(200).json({
      success: true,
      data: payment,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch payment details",
      error: error.message,
    });
  }
}
