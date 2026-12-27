import mongoose from "mongoose";

let connectionPromise = null;

export async function connectDB() {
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
