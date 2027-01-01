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
  try {
    await ensureReady();
    const proto = req.headers["x-forwarded-proto"] || "https";
    const host = req.headers.host || "localhost";
    const urlObj = new URL(req.url || "/", `${proto}://${host}`);
    await handleAPI(req, res, urlObj);
  } catch (err) {
    console.error("Vercel API error:", err);
    if (!res.headersSent) {
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
      res.end(
        JSON.stringify({
          error: "Database or server error. Verify MONGODB_URI is configured in Vercel Environment Variables."
        })
      );
    }
  }
};
