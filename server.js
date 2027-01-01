"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { URL } = require("node:url");

const { initDB, getCols, getDbStatus, closeDB, newId, MONGODB_DB } = require("./lib/db");
const {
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
} = require("./lib/auth");
const { INDIA_STATES, ALL_CITIES } = require("./data/india-cities");
const { optimizeRoute } = require("./lib/optimizer");

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";
const ROOT = __dirname;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8"
};

function sendJSON(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  res.end(body);
}

function readJSON(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    let tooBig = false;
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 2 * 1024 * 1024) {
        tooBig = true;
        req.destroy();
        reject(new Error("Payload too large"));
      }
    });
    req.on("end", () => {
      if (tooBig) return;
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

async function requireAuth(req, res) {
  const sess = await getSessionUser(req);
  if (!sess) {
    sendJSON(res, 401, { error: "Authentication required. Please sign in." });
    return null;
  }
  return sess;
}

function serveStatic(req, res, pathname) {
  const targetRel = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  const safePath = path.normalize(path.join(ROOT, targetRel));

  // Block directory traversal and private backend files
  if (!safePath.startsWith(ROOT)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }
  const rel = path.relative(ROOT, safePath).replace(/\\/g, "/");
  if (
    rel.startsWith("lib/") ||
    rel.startsWith("data/") ||
    rel === "server.js" ||
    rel === "package.json" ||
    rel.startsWith(".")
  ) {
    res.writeHead(404);
    return res.end("Not found");
  }

  if (!fs.existsSync(safePath) || !fs.statSync(safePath).isFile()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Not found");
  }

  const ext = path.extname(safePath).toLowerCase();
  const stat = fs.statSync(safePath);
  const contentType = MIME[ext] || "application/octet-stream";

  // Support Range requests for MP4 video playback
  if (ext === ".mp4" && req.headers.range) {
    const range = req.headers.range.match(/bytes=(\d*)-(\d*)/);
    const start = range && range[1] ? Number(range[1]) : 0;
    const end = range && range[2] ? Math.min(Number(range[2]), stat.size - 1) : stat.size - 1;
    res.writeHead(206, {
      "Content-Range": `bytes ${start}-${end}/${stat.size}`,
      "Accept-Ranges": "bytes",
      "Content-Length": end - start + 1,
      "Content-Type": contentType
    });
    fs.createReadStream(safePath, { start, end }).pipe(res);
    return;
  }

  const headers = {
    "Content-Type": contentType,
    "Content-Length": stat.size,
    "X-Content-Type-Options": "nosniff"
  };
  if (ext === ".webp" || ext === ".jpg" || ext === ".png") {
    headers["Cache-Control"] = "public, max-age=86400";
  }
  res.writeHead(200, headers);
  fs.createReadStream(safePath).pipe(res);
}

async function handleAPI(req, res, urlObj) {
  const { pathname, searchParams } = urlObj;
  const method = req.method || "GET";

  // Health check
  if (pathname === "/api/health" && method === "GET") {
    const dbStatus = await getDbStatus();
    return sendJSON(res, 200, { ok: true, status: "running", db: dbStatus, states: INDIA_STATES.length, cities: ALL_CITIES.length });
  }

  // ---- AUTH ROUTES ----
  if (pathname === "/api/auth/register" && method === "POST") {
    let body;
    try { body = await readJSON(req); } catch (e) { return sendJSON(res, 400, { error: e.message }); }
    const username = String(body.username || "").trim().toLowerCase();
    const password = String(body.password || "");
    const displayName = String(body.displayName || body.username || "").trim().slice(0, 60);
    const company = String(body.company || "").trim().slice(0, 80);

    if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
      return sendJSON(res, 400, { error: "Username must be 3–32 characters (letters, numbers, _, ., -)." });
    }
    if (password.length < 6) {
      return sendJSON(res, 400, { error: "Password must be at least 6 characters." });
    }

    const { users } = getCols();
    const existing = await users.findOne({ username });
    if (existing) {
      return sendJSON(res, 409, { error: "That username is already registered. Please sign in or pick another." });
    }

    const user = {
      id: newId("usr"),
      username,
      displayName: displayName || username,
      company,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString()
    };
    await users.insertOne(user);

    const token = await createSession(user.id);
    setSessionCookie(res, token, req);
    return sendJSON(res, 201, { user: sanitizeUser(user), warehouseCount: 0 });
  }

  if (pathname === "/api/auth/login" && method === "POST") {
    let body;
    try { body = await readJSON(req); } catch (e) { return sendJSON(res, 400, { error: e.message }); }
    const username = String(body.username || "").trim().toLowerCase();
    const password = String(body.password || "");
    const ip = req.socket.remoteAddress || "local";
    const rlKey = `${ip}:${username}`;

    if (!checkRateLimit(rlKey)) {
      return sendJSON(res, 429, { error: "Too many login attempts. Please wait a few minutes and try again." });
    }

    const { users, warehouses } = getCols();
    const user = await users.findOne({ username });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return sendJSON(res, 401, { error: "Invalid username or password." });
    }

    clearRateLimit(rlKey);
    const token = await createSession(user.id);
    setSessionCookie(res, token, req);
    const warehouseCount = await warehouses.countDocuments({ userId: user.id });
    return sendJSON(res, 200, { user: sanitizeUser(user), warehouseCount });
  }

  if (pathname === "/api/auth/logout" && method === "POST") {
    const sess = await getSessionUser(req);
    if (sess) await destroySession(sess.token);
    clearSessionCookie(res, req);
    return sendJSON(res, 200, { ok: true });
  }

  if (pathname === "/api/auth/me" && method === "GET") {
    const sess = await getSessionUser(req);
    if (!sess) return sendJSON(res, 200, { authenticated: false, user: null, warehouseCount: 0 });
    const { warehouses } = getCols();
    const warehouseCount = await warehouses.countDocuments({ userId: sess.user.id });
    return sendJSON(res, 200, { authenticated: true, user: sanitizeUser(sess.user), warehouseCount });
  }

  // ---- CITIES DIRECTORY (Public metadata: All 28 States + 8 UTs, Capital + Top 3 Major Cities each) ----
  if (pathname === "/api/cities/states" && method === "GET") {
    return sendJSON(res, 200, { states: INDIA_STATES, totalStates: INDIA_STATES.length, totalCities: ALL_CITIES.length });
  }

  if (pathname === "/api/cities" && method === "GET") {
    const stateFilter = (searchParams.get("state") || "").trim().toLowerCase();
    const q = (searchParams.get("q") || "").trim().toLowerCase();
    const capitalsOnly = searchParams.get("capitalsOnly") === "true";

    let list = ALL_CITIES;
    if (stateFilter && stateFilter !== "all") {
      list = list.filter((c) => c.state.toLowerCase() === stateFilter);
    }
    if (capitalsOnly) list = list.filter((c) => c.isCapital);
    if (q) {
      list = list.filter(
        (c) => c.name.toLowerCase().includes(q) || c.state.toLowerCase().includes(q)
      );
    }
    return sendJSON(res, 200, {
      total: list.length,
      statesCount: INDIA_STATES.length,
      cities: list
    });
  }

  // ---- WAREHOUSES CRUD (Authenticated user only) ----
  if (pathname === "/api/warehouses" && method === "GET") {
    const sess = await requireAuth(req, res);
    if (!sess) return;
    const { warehouses } = getCols();
    const items = await warehouses.find({ userId: sess.user.id }, { projection: { _id: 0 } }).toArray();
    return sendJSON(res, 200, { warehouses: items });
  }

  if (pathname === "/api/warehouses" && method === "POST") {
    const sess = await requireAuth(req, res);
    if (!sess) return;
    let body;
    try { body = await readJSON(req); } catch (e) { return sendJSON(res, 400, { error: e.message }); }

    const name = String(body.name || "").trim().slice(0, 80);
    const state = String(body.state || "").trim().slice(0, 80);
    const city = String(body.city || "").trim().slice(0, 80);
    if (!name || !city) {
      return sendJSON(res, 400, { error: "Warehouse name and city are required." });
    }

    let lat = body.lat != null && body.lat !== "" ? Number(body.lat) : null;
    let lng = body.lng != null && body.lng !== "" ? Number(body.lng) : null;
    if (lat == null || lng == null || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      const matched = ALL_CITIES.find(
        (c) => c.name.toLowerCase() === city.toLowerCase() && (!state || c.state.toLowerCase() === state.toLowerCase())
      ) || ALL_CITIES.find((c) => c.name.toLowerCase() === city.toLowerCase());
      if (matched) { lat = matched.lat; lng = matched.lng; }
    }

    const wh = {
      id: newId("wh"),
      userId: sess.user.id,
      name,
      state: state || "Custom",
      city,
      lat,
      lng,
      lengthM: Math.min(500, Math.max(10, Math.round(Number(body.lengthM) || 48))),
      widthM: Math.min(500, Math.max(10, Math.round(Number(body.widthM) || 30))),
      type: String(body.type || "Fulfillment").slice(0, 40),
      capacityPallets: Math.max(0, Math.round(Number(body.capacityPallets) || 1000)),
      createdAt: new Date().toISOString()
    };

    const { warehouses } = getCols();
    await warehouses.insertOne({ ...wh });
    return sendJSON(res, 201, { warehouse: wh });
  }

  const whMatch = pathname.match(/^\/api\/warehouses\/([^/]+)$/);
  if (whMatch && (method === "PUT" || method === "PATCH")) {
    const sess = await requireAuth(req, res);
    if (!sess) return;
    let body;
    try { body = await readJSON(req); } catch (e) { return sendJSON(res, 400, { error: e.message }); }
    const { warehouses } = getCols();
    const wh = await warehouses.findOne({ id: whMatch[1], userId: sess.user.id }, { projection: { _id: 0 } });
    if (!wh) return sendJSON(res, 404, { error: "Warehouse not found." });

    const updates = { updatedAt: new Date().toISOString() };
    if (body.name != null) updates.name = String(body.name).trim().slice(0, 80) || wh.name;
    if (body.state != null) updates.state = String(body.state).trim().slice(0, 80);
    if (body.city != null) updates.city = String(body.city).trim().slice(0, 80);
    if (body.lat != null && Number.isFinite(Number(body.lat))) updates.lat = Number(body.lat);
    if (body.lng != null && Number.isFinite(Number(body.lng))) updates.lng = Number(body.lng);
    if (body.lengthM != null) updates.lengthM = Math.min(500, Math.max(10, Math.round(Number(body.lengthM) || wh.lengthM)));
    if (body.widthM != null) updates.widthM = Math.min(500, Math.max(10, Math.round(Number(body.widthM) || wh.widthM)));
    if (body.type != null) updates.type = String(body.type).slice(0, 40);
    if (body.capacityPallets != null) updates.capacityPallets = Math.max(0, Math.round(Number(body.capacityPallets) || 0));

    await warehouses.updateOne({ id: whMatch[1], userId: sess.user.id }, { $set: updates });
    return sendJSON(res, 200, { warehouse: { ...wh, ...updates } });
  }

  if (whMatch && method === "DELETE") {
    const sess = await requireAuth(req, res);
    if (!sess) return;
    const { warehouses } = getCols();
    const result = await warehouses.deleteOne({ id: whMatch[1], userId: sess.user.id });
    if (result.deletedCount === 0) return sendJSON(res, 404, { error: "Warehouse not found." });
    return sendJSON(res, 200, { ok: true });
  }

  // ---- ROUTE OPTIMISATION API ----
  if (pathname === "/api/routes/optimize" && method === "POST") {
    let body;
    try { body = await readJSON(req); } catch (e) { return sendJSON(res, 400, { error: e.message }); }
    if (!Array.isArray(body.stops) || body.stops.length < 2) {
      return sendJSON(res, 400, { error: "Provide at least 2 stops to optimise." });
    }
    const result = await optimizeRoute({
      stops: body.stops,
      roundTrip: Boolean(body.roundTrip),
      useLiveRoad: body.useLiveRoad !== false,
      kmpl: body.kmpl,
      fuelPrice: body.fuelPrice
    });
    return sendJSON(res, 200, result);
  }

  // ---- WORKSPACE SYNC API (Per-user indoor floor plan + network settings) ----
  if (pathname === "/api/workspace" && method === "GET") {
    const sess = await requireAuth(req, res);
    if (!sess) return;
    const { workspaces } = getCols();
    const ws = await workspaces.findOne({ userId: sess.user.id }, { projection: { _id: 0 } });
    return sendJSON(res, 200, { workspace: ws || null });
  }

  if (pathname === "/api/workspace" && method === "PUT") {
    const sess = await requireAuth(req, res);
    if (!sess) return;
    let body;
    try { body = await readJSON(req); } catch (e) { return sendJSON(res, 400, { error: e.message }); }
    const { workspaces } = getCols();
    const updatedAt = new Date().toISOString();
    const clean = { ...body };
    delete clean._id;
    delete clean.userId;
    await workspaces.updateOne(
      { userId: sess.user.id },
      { $set: { ...clean, userId: sess.user.id, updatedAt } },
      { upsert: true }
    );
    return sendJSON(res, 200, { ok: true, updatedAt });
  }

  // ---- SNAPSHOTS API (Per-user) ----
  if (pathname === "/api/snapshots" && method === "GET") {
    const sess = await requireAuth(req, res);
    if (!sess) return;
    const { snapshots } = getCols();
    const list = await snapshots.find({ userId: sess.user.id }, { projection: { _id: 0 } }).sort({ ts: -1 }).limit(20).toArray();
    return sendJSON(res, 200, { snapshots: list });
  }

  if (pathname === "/api/snapshots" && method === "POST") {
    const sess = await requireAuth(req, res);
    if (!sess) return;
    let body;
    try { body = await readJSON(req); } catch (e) { return sendJSON(res, 400, { error: e.message }); }
    const { snapshots } = getCols();
    const count = await snapshots.countDocuments({ userId: sess.user.id });
    const snap = {
      id: newId("snp"),
      userId: sess.user.id,
      name: String(body.name || `Snapshot ${count + 1}`).trim().slice(0, 60),
      ts: Date.now(),
      planner: body.planner || null,
      network: body.network || null
    };
    await snapshots.insertOne({ ...snap });
    // Keep newest 20 snapshots per user
    const list = await snapshots.find({ userId: sess.user.id }, { projection: { _id: 0 } }).sort({ ts: -1 }).toArray();
    if (list.length > 20) {
      const oldIds = list.slice(20).map((s) => s.id);
      await snapshots.deleteMany({ userId: sess.user.id, id: { $in: oldIds } });
    }
    return sendJSON(res, 201, { snapshot: snap, snapshots: list.slice(0, 20) });
  }

  const snpMatch = pathname.match(/^\/api\/snapshots\/([^/]+)$/);
  if (snpMatch && method === "DELETE") {
    const sess = await requireAuth(req, res);
    if (!sess) return;
    const { snapshots } = getCols();
    await snapshots.deleteOne({ id: snpMatch[1], userId: sess.user.id });
    const list = await snapshots.find({ userId: sess.user.id }, { projection: { _id: 0 } }).sort({ ts: -1 }).limit(20).toArray();
    return sendJSON(res, 200, { snapshots: list });
  }

  return sendJSON(res, 404, { error: "API endpoint not found." });
}

let readyPromise = null;
function ensureAppReady() {
  if (!readyPromise) {
    readyPromise = (async () => {
      await initDB();
      await ensureDemoUser();
    })().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  return readyPromise;
}

async function requestHandler(req, res) {
  try {
    const proto = req.headers["x-forwarded-proto"] || "http";
    const host = req.headers.host || "localhost";
    const urlObj = new URL(req.url || "/", `${proto}://${host}`);
    if (urlObj.pathname.startsWith("/api/")) {
      // Only connect to MongoDB for API requests so static landing & 3D pages always load instantly!
      if (!urlObj.pathname.startsWith("/api/cities")) {
        await ensureAppReady();
      }
      await handleAPI(req, res, urlObj);
    } else {
      serveStatic(req, res, decodeURIComponent(urlObj.pathname));
    }
  } catch (err) {
    console.error("Server error:", err);
    if (!res.headersSent) sendJSON(res, 500, { error: "Internal server error: " + (err.message || "unknown") });
  }
}

const server = http.createServer(requestHandler);

async function start() {
  await ensureAppReady();
  const dbStatus = await getDbStatus();

  server.listen(PORT, HOST, () => {
    console.log(`\n  KV Smart Warehouse Planner server running!`);
    console.log(`  Open:  http://localhost:${PORT}`);
    console.log(`  DB:    MongoDB (${MONGODB_DB}) · ${dbStatus.counts.users} users · ${dbStatus.counts.warehouses} warehouses`);
    console.log(`  Data:  ${INDIA_STATES.length} States/UTs · ${ALL_CITIES.length} Indian Cities (Capitals + Major 3)`);
    console.log(`  Demo:  username "demo"  /  password "demo1234"\n`);
  });
}

if (require.main === module) {
  process.on("SIGINT", async () => { await closeDB(); process.exit(0); });
  process.on("SIGTERM", async () => { await closeDB(); process.exit(0); });

  start().catch((err) => {
    console.error("Failed to connect to MongoDB:", err.message);
    console.error("Make sure MongoDB is running or update MONGODB_URI in .env");
    process.exit(1);
  });
}

// Export directly as a (req, res) handler function for Vercel's root entrypoint
requestHandler.handleAPI = handleAPI;
requestHandler.server = server;
module.exports = requestHandler;
