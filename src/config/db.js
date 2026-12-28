import mongoose from "mongoose";

let connectionPromise = null;
let listenersAttached = false;

function attachConnectionListeners() {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on("disconnected", () => {
    connectionPromise = null;
  });
  mongoose.connection.on("close", () => {
    connectionPromise = null;
  });
  mongoose.connection.on("error", () => {
    if (mongoose.connection.readyState !== 1) {
      connectionPromise = null;
    }
  });
}

export async function connectDB() {
  attachConnectionListeners();

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is not configured");
  }

  if (!connectionPromise) {
    const dbName = process.env.MONGODB_DB_NAME || "ecoloop";
    connectionPromise = mongoose
      .connect(process.env.MONGODB_URI, {
        dbName,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 15000,
        family: 4,
      })
      .then((conn) => {
        console.log(`Successfully connected to MongoDB (${dbName})`);
        return conn.connection;
      })
      .catch((error) => {
        connectionPromise = null;
        throw error;
      });
  }

  return connectionPromise;
}

export function getNativeDB() {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    throw new Error("Database is not connected. Call connectDB() first.");
  }
  return mongoose.connection.db;
}
