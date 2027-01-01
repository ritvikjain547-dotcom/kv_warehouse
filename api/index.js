"use strict";

const { URL } = require("node:url");
const { initDB } = require("../lib/db");
const { ensureDemoUser } = require("../lib/auth");
const { handleAPI } = require("../server");

let bootPromise = null;

async function ensureReady() {
  if (!bootPromise) {
    bootPromise = (async () => {
      await initDB();
      await ensureDemoUser();
    })().catch((err) => {
      bootPromise = null;
      throw err;
    });
  }
  return bootPromise;
}

module.exports = async function handler(req, res) {
  const proto = req.headers["x-forwarded-proto"] || "https";
  const host = req.headers.host || "localhost";
  const urlObj = new URL(req.url || "/", `${proto}://${host}`);

  try {
    // Public cities directory needs no MongoDB connection
    if (!urlObj.pathname.startsWith("/api/cities")) {
      try {
        await ensureReady();
      } catch (dbErr) {
        if (urlObj.pathname === "/api/health") {
          res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
          return res.end(JSON.stringify({
            ok: false,
            status: "db_error",
            hasMongoUri: Boolean(process.env.MONGODB_URI),
            error: dbErr.message
          }));
        }
        throw dbErr;
      }
    }
    await handleAPI(req, res, urlObj);
  } catch (err) {
    console.error("Vercel API error:", err);
    if (!res.headersSent) {
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      res.end(JSON.stringify({
        error: "Server error: " + (err && err.message ? err.message : "unknown"),
        hint: "Verify MONGODB_URI & MONGODB_DB in Vercel Environment Variables and 0.0.0.0/0 in Atlas Network Access."
      }));
    }
  }
};
