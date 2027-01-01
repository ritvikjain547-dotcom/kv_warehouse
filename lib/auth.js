"use strict";

const crypto = require("node:crypto");
const { getCols, newId } = require("./db");

const SESSION_COOKIE = "kv_sid";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

// Lightweight in-memory login rate limiter (per IP + username)
const attempts = new Map();
const MAX_ATTEMPTS = 12;
const WINDOW_MS = 1000 * 60 * 10;

function checkRateLimit(key) {
  const now = Date.now();
  const rec = attempts.get(key);
  if (!rec || now > rec.resetAt) {
    attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  if (rec.count >= MAX_ATTEMPTS) return false;
  rec.count += 1;
  return true;
}

function clearRateLimit(key) {
  attempts.delete(key);
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(":")) return false;
  const [salt, keyHex] = stored.split(":");
  const keyBuf = Buffer.from(keyHex, "hex");
  const derived = crypto.scryptSync(String(password), salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

function parseCookies(req) {
  const raw = req.headers.cookie || "";
  const out = {};
  raw.split(";").forEach((part) => {
    const idx = part.indexOf("=");
    if (idx === -1) return;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  });
  return out;
}

async function createSession(userId) {
  const { sessions } = getCols();
  const token = crypto.randomBytes(32).toString("hex");
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  await sessions.insertOne({
    token,
    userId,
    createdAt: now,
    expiresAt,
    expiresAtDate: new Date(expiresAt)
  });
  return token;
}

async function destroySession(token) {
  if (!token) return;
  const { sessions } = getCols();
  await sessions.deleteOne({ token });
}

async function getSessionUser(req) {
  const cookies = parseCookies(req);
  const authHeader = req.headers.authorization || "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const token = cookies[SESSION_COOKIE] || bearer;
  if (!token) return null;

  const { sessions, users } = getCols();
  const sess = await sessions.findOne({ token });
  if (!sess) return null;
  if (sess.expiresAt < Date.now()) {
    await sessions.deleteOne({ token });
    return null;
  }
  const user = await users.findOne({ id: sess.userId });
  if (!user) return null;
  return { user, token };
}

function isSecureReq(req) {
  if (process.env.VERCEL === "1" || process.env.NODE_ENV === "production") return true;
  const proto = req && req.headers && req.headers["x-forwarded-proto"];
  return typeof proto === "string" && proto.toLowerCase().startsWith("https");
}

function setSessionCookie(res, token, req) {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  const secure = isSecureReq(req) ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`
  );
}

function clearSessionCookie(res, req) {
  const secure = isSecureReq(req) ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`
  );
}

function sanitizeUser(u) {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName || u.username,
    company: u.company || "",
    createdAt: u.createdAt
  };
}

async function ensureDemoUser() {
  const { users, warehouses } = getCols();
  const exists = await users.findOne({ username: "demo" });
  if (exists) return;

  const id = newId("usr");
  await users.insertOne({
    id,
    username: "demo",
    displayName: "Demo Manager",
    company: "KV Logistics India",
    passwordHash: hashPassword("demo1234"),
    createdAt: new Date().toISOString()
  });
  await warehouses.insertMany([
    {
      id: newId("wh"),
      userId: id,
      name: "Mumbai Port Hub",
      state: "Maharashtra",
      city: "Mumbai",
      lat: 19.0760,
      lng: 72.8777,
      lengthM: 48,
      widthM: 30,
      type: "Fulfillment",
      capacityPallets: 1800,
      createdAt: new Date().toISOString()
    },
    {
      id: newId("wh"),
      userId: id,
      name: "Pune Cold Dock",
      state: "Maharashtra",
      city: "Pune",
      lat: 18.5204,
      lng: 73.8567,
      lengthM: 40,
      widthM: 28,
      type: "Cold Storage",
      capacityPallets: 1200,
      createdAt: new Date().toISOString()
    }
  ]);
}

module.exports = {
  SESSION_COOKIE,
  hashPassword,
  verifyPassword,
  checkRateLimit,
  clearRateLimit,
  createSession,
  destroySession,
  getSessionUser,
  setSessionCookie,
  clearSessionCookie,
  sanitizeUser,
  ensureDemoUser
};
