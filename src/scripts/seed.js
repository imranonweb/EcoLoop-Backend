import "dotenv/config";
import mongoose from "mongoose";
import { connectDB, getNativeDB } from "../config/db.js";
import { hashPassword } from "../utils/hashPassword.js";

const { ObjectId } = mongoose.Types;

async function ensureAuthUser({ name, email, password, phone, address, role }) {
  const db = getNativeDB();
  const normalizedEmail = email.trim().toLowerCase();
  const usersCol = db.collection("user");
  const accountsCol = db.collection("account");

  const existing = await usersCol.findOne({ email: normalizedEmail });
  if (existing) {
    // Ensure role & active flags are properly set for seeded accounts
    if (existing.role !== role || existing.isActive === undefined) {
      await usersCol.updateOne(
        { _id: existing._id },
        { $set: { role, isActive: true, updatedAt: new Date() } }
      );
    }
    console.log(`[seed] ${role} already exists: ${normalizedEmail}`);
    return existing._id;
  }

  const now = new Date();
  const userId = new ObjectId();

  await usersCol.insertOne({
    _id: userId,
    name,
    email: normalizedEmail,
    emailVerified: true,
    image: "",
    role,
    phone: phone || "",
    address: address || "",
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });

  await accountsCol.insertOne({
    _id: new ObjectId(),
    accountId: userId.toString(),
    providerId: "credential",
    userId,
    password: hashPassword(password),
    createdAt: now,
    updatedAt: now,
  });

  console.log(`[seed] Created ${role}: ${normalizedEmail}`);
  return userId;
}

async function seedInitialData() {
  const db = getNativeDB();
  const now = new Date();

  const categoriesCol = db.collection("wastecategories");
  if ((await categoriesCol.countDocuments()) === 0) {
    await categoriesCol.insertMany([
      {
        name: "Plastic & Polymers",
        description:
          "Clean household and commercial plastics sorted for pelletizing and circular remanufacturing.",
        image:
          "https://res.cloudinary.com/h8ww3zqf/image/upload/v1798656311/ecoloop/categories/klslrdlxtjzmatnt2wes.jpg",
        pricePerKg: 1.5,
        examples: [
          "PET water & beverage bottles",
          "HDPE detergent jugs",
          "Clean food containers",
          "Packaging films",
        ],
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        name: "Paper & Cardboard",
        description:
          "Dry cardboard boxes, office paper, and newspapers pulped into recycled fiber stock.",
        image:
          "https://res.cloudinary.com/h8ww3zqf/image/upload/v1798656313/ecoloop/categories/gyqre77rfnjkwhr1skjw.jpg",
        pricePerKg: 1.0,
        examples: [
          "Corrugated shipping boxes",
          "Office & printer paper",
          "Newspapers & magazines",
          "Paperboard cartons",
        ],
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        name: "Glass Containers",
        description:
          "Color-sorted glass jars and bottles crushed into cullet for energy-saving remelting.",
        image:
          "https://res.cloudinary.com/h8ww3zqf/image/upload/v1798656315/ecoloop/categories/rhexky82qyytrl46gjrm.jpg",
        pricePerKg: 1.8,
        examples: [
          "Clear & amber bottles",
          "Jam and sauce jars",
          "Beverage glass bottles",
        ],
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        name: "Metals & Aluminum",
        description:
          "Ferrous and non-ferrous scrap metals recovered for infinite closed-loop smelting.",
        image:
          "https://res.cloudinary.com/h8ww3zqf/image/upload/v1798656316/ecoloop/categories/nkbx8gjrry8k5fyenm4m.jpg",
        pricePerKg: 2.2,
        examples: [
          "Aluminum drink cans",
          "Tin & steel food cans",
          "Clean foil trays",
          "Household scrap metal",
        ],
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        name: "Electronic Waste (E-Waste)",
        description:
          "Responsible dismantling of electronics to safely recover precious metals and prevent toxins.",
        image:
          "https://res.cloudinary.com/h8ww3zqf/image/upload/v1798656318/ecoloop/categories/hfx55knxdnmb0lvobkch.jpg",
        pricePerKg: 3.5,
        examples: [
          "Old laptops & smartphones",
          "Cables & chargers",
          "Keyboards & routers",
          "Small kitchen appliances",
        ],
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        name: "Organic & Compostables",
        description:
          "Biodegradable kitchen and yard trimmings converted into nutrient-rich municipal compost.",
        image:
          "https://res.cloudinary.com/h8ww3zqf/image/upload/v1798656319/ecoloop/categories/fwv5erbuusi6lt1uhymn.jpg",
        pricePerKg: 0.9,
        examples: [
          "Fruit & vegetable scraps",
          "Coffee grounds & tea leaves",
          "Garden leaves & clippings",
        ],
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    ]);
    console.log("[seed] Inserted 6 default Waste Categories");
  }

  const areasCol = db.collection("serviceareas");
  if ((await areasCol.countDocuments()) === 0) {
    await areasCol.insertMany([
      {
        name: "Greenfield Downtown",
        city: "Metro City",
        description: "Central commercial and high-density residential pickup zone.",
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        name: "Oakridge North",
        city: "Metro City",
        description: "Suburban households, schools, and neighborhood hubs.",
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        name: "Harborview District",
        city: "Bayport",
        description: "Waterfront residences, cafes, and retail corridors.",
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        name: "TechPark East",
        city: "Bayport",
        description: "Office campuses, coworking hubs, and light commercial centers.",
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    ]);
    console.log("[seed] Inserted 4 default Service Areas");
  }

  const centersCol = db.collection("recyclingcenters");
  if ((await centersCol.countDocuments()) === 0) {
    await centersCol.insertMany([
      {
        name: "EcoLoop Central Material Recovery Facility",
        location: "Industrial Park Way, Metro City",
        description: "Primary multi-stream optical sorting and baling facility.",
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        name: "Bayport GreenTech E-Waste & Metals Hub",
        location: "440 Harbor Blvd, Bayport",
        description: "Certified electronics dismantling and ferrous/non-ferrous recovery.",
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        name: "Verdant Compost & Organics Works",
        location: "92 Meadow Rd, Oakridge",
        description: "Aerated windrow composting and organic soil recovery plant.",
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    ]);
    console.log("[seed] Inserted 3 default Recycling Centers");
  }
}

async function runSeed() {
  try {
    await connectDB();

    await ensureAuthUser({
      name: process.env.ADMIN_NAME || "EcoLoop Admin",
      email: process.env.ADMIN_EMAIL || "admin@ecoloop.com",
      password: process.env.ADMIN_PASSWORD || "Admin@123456",
      phone: process.env.ADMIN_PHONE || "+15550100001",
      address: "100 Green Plaza, Metro City",
      role: "admin",
    });

    await ensureAuthUser({
      name: "Marcus Rivera",
      email: "operator@ecoloop.com",
      password: "Operator@123456",
      phone: "+15550100002",
      address: "24 Fleet Depot, Metro City",
      role: "operator",
    });

    await ensureAuthUser({
      name: "Clara Chen",
      email: "customer@ecoloop.com",
      password: "Customer@123456",
      phone: "+15550100003",
      address: "78 Maple Avenue, Greenfield Downtown",
      role: "customer",
    });

    await seedInitialData();

    console.log("\nEcoLoop seed completed successfully!");
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error("Seed failed:", error);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  }
}

runSeed();
