import { getNativeDB } from "../../config/db.js";
import { CollectionRequest } from "../request/model.js";
import { Payment } from "../payment/model.js";

function round2(n) {
  return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
}

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function formatMonthLabel(ym) {
  if (!ym || typeof ym !== "string" || !ym.includes("-")) return ym || "";
  const [year, monthStr] = ym.split("-");
  const idx = Number(monthStr) - 1;
  return `${MONTH_NAMES[idx] || monthStr} ${year}`;
}

export async function getCustomerAnalyticsFromDB(customerId) {
  const cid = String(customerId);

  const [requestFacets, paymentTotals, recentRequests] = await Promise.all([
    CollectionRequest.aggregate([
      { $match: { customerId: cid } },
      {
        $facet: {
          summary: [
            {
              $addFields: {
                collectedKg: {
                  $sum: {
                    $map: {
                      input: { $ifNull: ["$items", []] },
                      as: "it",
                      in: { $ifNull: ["$$it.actualWeightKg", 0] },
                    },
                  },
                },
                recycledKg: {
                  $sum: {
                    $map: {
                      input: { $ifNull: ["$items", []] },
                      as: "it",
                      in: { $ifNull: ["$$it.recyclableWeightKg", 0] },
                    },
                  },
                },
              },
            },
            {
              $group: {
                _id: null,
                totalRequests: { $sum: 1 },
                pendingRequests: {
                  $sum: {
                    $cond: [
                      { $in: ["$requestStatus", ["REQUESTED", "APPROVED"]] },
                      1,
                      0,
                    ],
                  },
                },
                scheduledPickups: {
                  $sum: {
                    $cond: [{ $eq: ["$requestStatus", "SCHEDULED"] }, 1, 0],
                  },
                },
                completedCollections: {
                  $sum: {
                    $cond: [{ $eq: ["$requestStatus", "COMPLETED"] }, 1, 0],
                  },
                },
                totalWasteCollectedKg: { $sum: "$collectedKg" },
                totalRecycledWasteKg: { $sum: "$recycledKg" },
              },
            },
          ],
          statusBreakdown: [
            {
              $group: {
                _id: "$requestStatus",
                count: { $sum: 1 },
              },
            },
            { $sort: { count: -1 } },
          ],
        },
      },
    ]),
    Payment.aggregate([
      { $match: { customerId: cid, paymentStatus: "PAID" } },
      {
        $group: {
          _id: null,
          totalAmountPaid: { $sum: "$amount" },
          paidTransactions: { $sum: 1 },
        },
      },
    ]),
    CollectionRequest.find({ customerId: cid })
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
  ]);

  const facet = requestFacets[0] || { summary: [], statusBreakdown: [] };
  const summaryRow = facet.summary[0] || {};
  const paidRow = paymentTotals[0] || {};

  return {
    summary: {
      totalRequests: summaryRow.totalRequests || 0,
      pendingRequests: summaryRow.pendingRequests || 0,
      scheduledPickups: summaryRow.scheduledPickups || 0,
      completedCollections: summaryRow.completedCollections || 0,
      totalWasteCollectedKg: round2(summaryRow.totalWasteCollectedKg),
      totalRecycledWasteKg: round2(summaryRow.totalRecycledWasteKg),
      totalAmountPaid: round2(paidRow.totalAmountPaid),
    },
    statusOverview: (facet.statusBreakdown || []).map((row) => ({
      status: row._id,
      count: row.count,
    })),
    recentRequests,
  };
}

export async function getOperatorAnalyticsFromDB(operatorId) {
  const opId = String(operatorId);

  const [facets, recentAssigned] = await Promise.all([
    CollectionRequest.aggregate([
      { $match: { assignedOperatorId: opId } },
      {
        $facet: {
          summary: [
            {
              $addFields: {
                collectedKg: {
                  $sum: {
                    $map: {
                      input: { $ifNull: ["$items", []] },
                      as: "it",
                      in: { $ifNull: ["$$it.actualWeightKg", 0] },
                    },
                  },
                },
                recycledKg: {
                  $sum: {
                    $map: {
                      input: { $ifNull: ["$items", []] },
                      as: "it",
                      in: { $ifNull: ["$$it.recyclableWeightKg", 0] },
                    },
                  },
                },
              },
            },
            {
              $group: {
                _id: null,
                totalAssignedRequests: { $sum: 1 },
                newAssignedRequests: {
                  $sum: {
                    $cond: [{ $eq: ["$requestStatus", "APPROVED"] }, 1, 0],
                  },
                },
                scheduledPickups: {
                  $sum: {
                    $cond: [{ $eq: ["$requestStatus", "SCHEDULED"] }, 1, 0],
                  },
                },
                collectedRequests: {
                  $sum: {
                    $cond: [
                      {
                        $in: [
                          "$requestStatus",
                          ["COLLECTED", "AWAITING_PAYMENT", "PAID"],
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
                completedRequests: {
                  $sum: {
                    $cond: [{ $eq: ["$requestStatus", "COMPLETED"] }, 1, 0],
                  },
                },
                totalCollectedWasteKg: { $sum: "$collectedKg" },
                totalRecycledWasteKg: { $sum: "$recycledKg" },
              },
            },
          ],
          monthlyCollection: [
            {
              $addFields: {
                monthKey: {
                  $dateToString: { format: "%Y-%m", date: "$createdAt" },
                },
                collectedKg: {
                  $sum: {
                    $map: {
                      input: { $ifNull: ["$items", []] },
                      as: "it",
                      in: { $ifNull: ["$$it.actualWeightKg", 0] },
                    },
                  },
                },
              },
            },
            {
              $group: {
                _id: "$monthKey",
                requests: { $sum: 1 },
                completed: {
                  $sum: {
                    $cond: [{ $eq: ["$requestStatus", "COMPLETED"] }, 1, 0],
                  },
                },
                collectedKg: { $sum: "$collectedKg" },
              },
            },
            { $sort: { _id: 1 } },
            { $limit: 12 },
          ],
          categoryDistribution: [
            { $unwind: "$items" },
            {
              $group: {
                _id: "$items.categoryName",
                collectedKg: {
                  $sum: { $ifNull: ["$items.actualWeightKg", 0] },
                },
                estimatedKg: {
                  $sum: { $ifNull: ["$items.estimatedWeightKg", 0] },
                },
                count: { $sum: 1 },
              },
            },
            { $sort: { collectedKg: -1, estimatedKg: -1 } },
          ],
        },
      },
    ]),
    CollectionRequest.find({ assignedOperatorId: opId })
      .sort({ updatedAt: -1 })
      .limit(5)
      .lean(),
  ]);

  const facet = facets[0] || {};
  const s = (facet.summary && facet.summary[0]) || {};

  return {
    summary: {
      totalAssignedRequests: s.totalAssignedRequests || 0,
      newAssignedRequests: s.newAssignedRequests || 0,
      scheduledPickups: s.scheduledPickups || 0,
      collectedRequests: s.collectedRequests || 0,
      completedRequests: s.completedRequests || 0,
      totalCollectedWasteKg: round2(s.totalCollectedWasteKg),
      totalRecycledWasteKg: round2(s.totalRecycledWasteKg),
    },
    collectionStatistics: (facet.monthlyCollection || []).map((row) => ({
      month: formatMonthLabel(row._id),
      monthKey: row._id,
      requests: row.requests,
      completed: row.completed,
      collectedKg: round2(row.collectedKg),
    })),
    categoryDistribution: (facet.categoryDistribution || []).map((row) => ({
      category: row._id,
      collectedKg: round2(row.collectedKg),
      estimatedKg: round2(row.estimatedKg),
      count: row.count,
    })),
    recentAssigned,
  };
}

export async function getAdminAnalyticsFromDB() {
  const db = getNativeDB();

  const [userCounts, requestFacets, paymentFacets, recentRequests] = await Promise.all([
    db
      .collection("user")
      .aggregate([
        {
          $group: {
            _id: "$role",
            count: { $sum: 1 },
          },
        },
      ])
      .toArray(),

    CollectionRequest.aggregate([
      {
        $facet: {
          summary: [
            {
              $addFields: {
                collectedKg: {
                  $sum: {
                    $map: {
                      input: { $ifNull: ["$items", []] },
                      as: "it",
                      in: { $ifNull: ["$$it.actualWeightKg", 0] },
                    },
                  },
                },
                recycledKg: {
                  $sum: {
                    $map: {
                      input: { $ifNull: ["$items", []] },
                      as: "it",
                      in: { $ifNull: ["$$it.recyclableWeightKg", 0] },
                    },
                  },
                },
                nonRecycledKg: {
                  $sum: {
                    $map: {
                      input: { $ifNull: ["$items", []] },
                      as: "it",
                      in: { $ifNull: ["$$it.nonRecyclableWeightKg", 0] },
                    },
                  },
                },
              },
            },
            {
              $group: {
                _id: null,
                totalCollectionRequests: { $sum: 1 },
                pendingRequests: {
                  $sum: {
                    $cond: [{ $eq: ["$requestStatus", "REQUESTED"] }, 1, 0],
                  },
                },
                scheduledPickups: {
                  $sum: {
                    $cond: [{ $eq: ["$requestStatus", "SCHEDULED"] }, 1, 0],
                  },
                },
                completedRequests: {
                  $sum: {
                    $cond: [{ $eq: ["$requestStatus", "COMPLETED"] }, 1, 0],
                  },
                },
                totalWasteCollectedKg: { $sum: "$collectedKg" },
                totalRecycledWasteKg: { $sum: "$recycledKg" },
                totalNonRecycledWasteKg: { $sum: "$nonRecycledKg" },
              },
            },
          ],

          // Challenge 3 #1: Total collected waste by category
          wasteByCategory: [
            { $unwind: "$items" },
            {
              $group: {
                _id: "$items.categoryName",
                collectedKg: {
                  $sum: { $ifNull: ["$items.actualWeightKg", 0] },
                },
                recycledKg: {
                  $sum: { $ifNull: ["$items.recyclableWeightKg", 0] },
                },
                requestItems: { $sum: 1 },
              },
            },
            { $sort: { collectedKg: -1, requestItems: -1 } },
          ],

          // Challenge 3 #3: Monthly waste collection statistics
          monthlyCollections: [
            {
              $addFields: {
                monthKey: {
                  $dateToString: { format: "%Y-%m", date: "$createdAt" },
                },
                collectedKg: {
                  $sum: {
                    $map: {
                      input: { $ifNull: ["$items", []] },
                      as: "it",
                      in: { $ifNull: ["$$it.actualWeightKg", 0] },
                    },
                  },
                },
                recycledKg: {
                  $sum: {
                    $map: {
                      input: { $ifNull: ["$items", []] },
                      as: "it",
                      in: { $ifNull: ["$$it.recyclableWeightKg", 0] },
                    },
                  },
                },
              },
            },
            {
              $group: {
                _id: "$monthKey",
                requests: { $sum: 1 },
                collectedKg: { $sum: "$collectedKg" },
                recycledKg: { $sum: "$recycledKg" },
              },
            },
            { $sort: { _id: 1 } },
            { $limit: 12 },
          ],

          // Challenge 3 #5: Area-wise collection statistics
          areaStats: [
            {
              $addFields: {
                collectedKg: {
                  $sum: {
                    $map: {
                      input: { $ifNull: ["$items", []] },
                      as: "it",
                      in: { $ifNull: ["$$it.actualWeightKg", 0] },
                    },
                  },
                },
              },
            },
            {
              $group: {
                _id: {
                  area: "$serviceAreaName",
                  city: "$city",
                },
                requests: { $sum: 1 },
                completed: {
                  $sum: {
                    $cond: [{ $eq: ["$requestStatus", "COMPLETED"] }, 1, 0],
                  },
                },
                collectedKg: { $sum: "$collectedKg" },
              },
            },
            { $sort: { requests: -1, collectedKg: -1 } },
          ],

          // Challenge 3 #6: Recycling center performance
          recyclingCenterPerformance: [
            { $unwind: "$items" },
            {
              $match: {
                "items.recyclingCenterName": { $exists: true, $ne: "" },
              },
            },
            {
              $group: {
                _id: "$items.recyclingCenterName",
                batchesProcessed: { $sum: 1 },
                recycledKg: {
                  $sum: { $ifNull: ["$items.recyclableWeightKg", 0] },
                },
                nonRecycledKg: {
                  $sum: { $ifNull: ["$items.nonRecyclableWeightKg", 0] },
                },
                totalHandledKg: {
                  $sum: { $ifNull: ["$items.actualWeightKg", 0] },
                },
              },
            },
            { $sort: { recycledKg: -1 } },
          ],

          // Challenge 3 #7: Collection request status distribution
          statusDistribution: [
            {
              $group: {
                _id: "$requestStatus",
                count: { $sum: 1 },
              },
            },
            { $sort: { count: -1 } },
          ],
        },
      },
    ]),

    // Challenge 3 #4: Monthly revenue + Total verified revenue
    Payment.aggregate([
      { $match: { paymentStatus: "PAID" } },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                totalRevenue: { $sum: "$amount" },
                paidCount: { $sum: 1 },
              },
            },
          ],
          monthlyRevenue: [
            {
              $addFields: {
                effectiveDate: { $ifNull: ["$paidAt", "$createdAt"] },
              },
            },
            {
              $group: {
                _id: {
                  $dateToString: { format: "%Y-%m", date: "$effectiveDate" },
                },
                revenue: { $sum: "$amount" },
                transactions: { $sum: 1 },
              },
            },
            { $sort: { _id: 1 } },
            { $limit: 12 },
          ],
        },
      },
    ]),

    CollectionRequest.find({})
      .sort({ createdAt: -1 })
      .limit(8)
      .lean(),
  ]);

  const roleMap = new Map(userCounts.map((r) => [r._id, r.count]));
  const reqFacet = requestFacets[0] || {};
  const s = (reqFacet.summary && reqFacet.summary[0]) || {};
  const payFacet = paymentFacets[0] || {};
  const p = (payFacet.totals && payFacet.totals[0]) || {};

  const totalRecycledKg = round2(s.totalRecycledWasteKg);
  const totalNonRecycledKg = round2(s.totalNonRecycledWasteKg);

  return {
    summary: {
      totalCustomers: roleMap.get("customer") || 0,
      totalOperators: roleMap.get("operator") || 0,
      totalCollectionRequests: s.totalCollectionRequests || 0,
      pendingRequests: s.pendingRequests || 0,
      scheduledPickups: s.scheduledPickups || 0,
      completedRequests: s.completedRequests || 0,
      totalWasteCollectedKg: round2(s.totalWasteCollectedKg),
      totalRecycledWasteKg: totalRecycledKg,
      totalNonRecycledWasteKg: totalNonRecycledKg,
      totalRevenue: round2(p.totalRevenue),
    },
    monthlyCollectionRequests: (reqFacet.monthlyCollections || []).map(
      (row) => ({
        month: formatMonthLabel(row._id),
        monthKey: row._id,
        requests: row.requests,
        collectedKg: round2(row.collectedKg),
        recycledKg: round2(row.recycledKg),
      })
    ),
    monthlyRevenue: (payFacet.monthlyRevenue || []).map((row) => ({
      month: formatMonthLabel(row._id),
      monthKey: row._id,
      revenue: round2(row.revenue),
      transactions: row.transactions,
    })),
    wasteByCategory: (reqFacet.wasteByCategory || []).map((row) => ({
      category: row._id,
      collectedKg: round2(row.collectedKg),
      recycledKg: round2(row.recycledKg),
      requestItems: row.requestItems,
    })),
    recycledVsNonRecycled: [
      { name: "Recycled Waste", value: totalRecycledKg },
      { name: "Non-Recycled Waste", value: totalNonRecycledKg },
    ],
    statusDistribution: (reqFacet.statusDistribution || []).map((row) => ({
      status: row._id,
      count: row.count,
    })),
    areaStats: (reqFacet.areaStats || []).map((row) => ({
      area: row._id?.area || "Unknown",
      city: row._id?.city || "",
      requests: row.requests,
      completed: row.completed,
      collectedKg: round2(row.collectedKg),
    })),
    recyclingCenterPerformance: (reqFacet.recyclingCenterPerformance || []).map(
      (row) => {
        const total = Number(row.recycledKg || 0) + Number(row.nonRecycledKg || 0);
        const rate = total > 0 ? Math.round((row.recycledKg / total) * 100) : 0;
        return {
          center: row._id,
          batchesProcessed: row.batchesProcessed,
          recycledKg: round2(row.recycledKg),
          nonRecycledKg: round2(row.nonRecycledKg),
          recoveryRatePct: rate,
        };
      }
    ),
    recentRequests,
  };
}
