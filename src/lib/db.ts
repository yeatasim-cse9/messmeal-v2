import mongoose from "mongoose";
import { getMongoUri } from "./env";

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  var mongooseCache: MongooseCache | undefined;
}

/**
 * HMR-safe & serverless-safe connection singleton: the cache lives on
 * globalThis so Next.js hot reloads and warm serverless invocations
 * reuse one connection pool instead of opening a new one each time.
 */
const cache: MongooseCache = globalThis.mongooseCache ?? {
  conn: null,
  promise: null,
};
globalThis.mongooseCache = cache;

export async function connectDB(): Promise<typeof mongoose> {
  if (cache.conn) {
    return cache.conn;
  }
  if (!cache.promise) {
    cache.promise = mongoose.connect(getMongoUri(), {
      bufferCommands: false,
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
    });
  }
  try {
    cache.conn = await cache.promise;
  } catch (error) {
    // Allow a later call to retry instead of caching a failed promise.
    cache.promise = null;
    throw error;
  }
  return cache.conn;
}

/**
 * Run `fn` inside a MongoDB ACID transaction (requires a replica set /
 * Atlas). Majority read/write concern; session always ended.
 */
export async function withMongoTransaction<T>(
  fn: (session: mongoose.ClientSession) => Promise<T>,
): Promise<T> {
  await connectDB();
  const session = await mongoose.startSession();
  try {
    let result: T | undefined;
    await session.withTransaction(
      async () => {
        result = await fn(session);
      },
      {
        readConcern: { level: "majority" },
        writeConcern: { w: "majority" },
      },
    );
    return result as T;
  } finally {
    await session.endSession();
  }
}
