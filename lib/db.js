"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { MongoClient } = require("mongodb");

const ROOT = path.join(__dirname, "..");
const ENV_FILE = path.join(ROOT, ".env");
const LEGACY_JSON = path.join(ROOT, "data", "store.json");

// Lightweight built-in .env loader (no extra dotenv dependency needed)
function loadEnvFile() {
  if (!fs.existsSync(ENV_FILE)) return;
  const lines = fs.readFileSync(ENV_FILE, "utf8").split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (key && !(key in process.env)) process.env[key] = val;
  }
}
loadEnvFile();

const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017";
const MONGODB_DB = process.env.MONGODB_DB || "kv_warehouse";

// Cache across warm serverless invocations on Vercel
const g = globalThis;
if (!g.__kvMongo) g.__kvMongo = { client: null, db: null, cols: null, initPromise: null };
let client = g.__kvMongo.client;
let db = g.__kvMongo.db;
let cols = g.__kvMongo.cols;

function newId(prefix = "id") {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}

async function migrateLegacyJsonIfEmpty() {
  if (!fs.existsSync(LEGACY_JSON)) return;
  const existingUsers = await cols.users.estimatedDocumentCount();
  if (existingUsers > 0) return;

  let legacy;
  try {
    legacy = JSON.parse(fs.readFileSync(LEGACY_JSON, "utf8"));
  } catch {
    return;
  }

  let migrated = 0;
  if (Array.isArray(legacy.users) && legacy.users.length) {
    for (const u of legacy.users) {
      if (!u || !u.id || !u.username) continue;
      await cols.users.updateOne({ id: u.id }, { $setOnInsert: u }, { upsert: true });
      migrated++;
    }
  }
  if (Array.isArray(legacy.warehouses) && legacy.warehouses.length) {
    for (const w of legacy.warehouses) {
      if (!w || !w.id || !w.userId) continue;
      await cols.warehouses.updateOne({ id: w.id }, { $setOnInsert: w }, { upsert: true });
      migrated++;
    }
  }
  if (legacy.workspaces && typeof legacy.workspaces === "object") {
    for (const [userId, ws] of Object.entries(legacy.workspaces)) {
      if (!ws || typeof ws !== "object") continue;
      await cols.workspaces.updateOne(
        { userId },
        { $setOnInsert: { ...ws, userId } },
        { upsert: true }
      );
      migrated++;
    }
  }
  if (legacy.snapshots && typeof legacy.snapshots === "object") {
    for (const [userId, list] of Object.entries(legacy.snapshots)) {
      if (!Array.isArray(list)) continue;
      for (const s of list) {
        if (!s || !s.id) continue;
        await cols.snapshots.updateOne(
          { id: s.id, userId },
          { $setOnInsert: { ...s, userId } },
          { upsert: true }
        );
        migrated++;
      }
    }
  }
  if (legacy.sessions && typeof legacy.sessions === "object") {
    const now = Date.now();
    for (const [token, s] of Object.entries(legacy.sessions)) {
      if (!s || !s.userId || s.expiresAt < now) continue;
      await cols.sessions.updateOne(
        { token },
        {
          $setOnInsert: {
            token,
            userId: s.userId,
            createdAt: s.createdAt || now,
            expiresAt: s.expiresAt,
            expiresAtDate: new Date(s.expiresAt)
          }
        },
        { upsert: true }
      );
    }
  }
  if (migrated > 0) {
    console.log(`  Migrated ${migrated} records from data/store.json into MongoDB (${MONGODB_DB})`);
  }
}

async function initDB() {
  if (g.__kvMongo.db && g.__kvMongo.cols) {
    client = g.__kvMongo.client;
    db = g.__kvMongo.db;
    cols = g.__kvMongo.cols;
    return { db, cols };
  }
  if (!g.__kvMongo.initPromise) {
    g.__kvMongo.initPromise = (async () => {
      const c = new MongoClient(MONGODB_URI, { serverSelectionTimeoutMS: 8000, maxPoolSize: 10 });
      await c.connect();
      const d = c.db(MONGODB_DB);
      const cl = {
        users: d.collection("users"),
        sessions: d.collection("sessions"),
        warehouses: d.collection("warehouses"),
        workspaces: d.collection("workspaces"),
        snapshots: d.collection("snapshots")
      };

      // Indexes for fast lookups & automatic session expiry cleanup
      await Promise.all([
        cl.users.createIndex({ id: 1 }, { unique: true }),
        cl.users.createIndex({ username: 1 }, { unique: true }),
        cl.sessions.createIndex({ token: 1 }, { unique: true }),
        cl.sessions.createIndex({ expiresAtDate: 1 }, { expireAfterSeconds: 0 }),
        cl.warehouses.createIndex({ id: 1 }, { unique: true }),
        cl.warehouses.createIndex({ userId: 1 }),
        cl.workspaces.createIndex({ userId: 1 }, { unique: true }),
        cl.snapshots.createIndex({ userId: 1, ts: -1 }),
        cl.snapshots.createIndex({ id: 1 }, { unique: true })
      ]);

      client = g.__kvMongo.client = c;
      db = g.__kvMongo.db = d;
      cols = g.__kvMongo.cols = cl;
      await migrateLegacyJsonIfEmpty();
      return { db, cols };
    })().catch((err) => {
      g.__kvMongo.initPromise = null;
      throw err;
    });
  }
  return g.__kvMongo.initPromise;
}

function getCols() {
  if (!cols) throw new Error("MongoDB not initialized. Call initDB() first.");
  return cols;
}

async function getDbStatus() {
  if (!db || !cols) return { type: "mongodb", database: MONGODB_DB, connected: false };
  const [users, warehouses, workspaces, snapshots, sessions] = await Promise.all([
    cols.users.countDocuments(),
    cols.warehouses.countDocuments(),
    cols.workspaces.countDocuments(),
    cols.snapshots.countDocuments(),
    cols.sessions.countDocuments()
  ]);
  return {
    type: "mongodb",
    database: MONGODB_DB,
    connected: true,
    counts: { users, warehouses, workspaces, snapshots, sessions }
  };
}

async function closeDB() {
  if (client) {
    await client.close();
    client = null;
    db = null;
    cols = null;
  }
}

module.exports = { initDB, getCols, getDbStatus, closeDB, newId, MONGODB_URI, MONGODB_DB };
