"use strict";

const ROAD_FACTOR = 1.24;
const AVG_KMPH = 52;

function haversineKm(a, b) {
  if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return null;
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s))) * ROAD_FACTOR;
}

async function fetchOSRMTable(stops) {
  const coords = stops.map((h) => `${Number(h.lng).toFixed(5)},${Number(h.lat).toFixed(5)}`).join(";");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  try {
    const res = await fetch(
      `https://router.project-osrm.org/table/v1/driving/${coords}?annotations=distance,duration`,
      { signal: ctrl.signal }
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (data.code !== "Ok" || !Array.isArray(data.distances)) return null;
    const matrix = {};
    for (let i = 0; i < stops.length; i++) {
      for (let j = 0; j < stops.length; j++) {
        const d = data.distances?.[i]?.[j];
        const t = data.durations?.[i]?.[j];
        if (d != null && t != null) {
          matrix[`${stops[i].id}->${stops[j].id}`] = { km: d / 1000, sec: t };
        }
      }
    }
    return matrix;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchOSRMGeometry(seq) {
  if (seq.length < 2) return null;
  const coords = seq.map((h) => `${Number(h.lng).toFixed(5)},${Number(h.lat).toFixed(5)}`).join(";");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  try {
    const res = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${coords}?overview=simplified&geometries=geojson`,
      { signal: ctrl.signal }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const line = data.routes?.[0]?.geometry?.coordinates;
    if (!Array.isArray(line)) return null;
    return line.map(([lng, lat]) => ({ lat, lng }));
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function pairInfo(a, b, matrix) {
  const key = `${a.id}->${b.id}`;
  if (matrix && matrix[key]) return matrix[key];
  const km = haversineKm(a, b);
  if (km == null) return null;
  return { km, sec: (km / AVG_KMPH) * 3600 };
}

function solveOrder(stops, closed, matrix) {
  if (stops.length <= 2) return [...stops];
  const used = new Set([0]);
  const path = [0];
  while (path.length < stops.length) {
    const cur = path[path.length - 1];
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < stops.length; i++) {
      if (used.has(i)) continue;
      const d = pairInfo(stops[cur], stops[i], matrix)?.km ?? Infinity;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best === -1) break;
    used.add(best);
    path.push(best);
  }

  const cost = (p) => {
    let total = 0;
    for (let i = 0; i < p.length - 1; i++) total += pairInfo(stops[p[i]], stops[p[i + 1]], matrix)?.km || 0;
    if (closed) total += pairInfo(stops[p[p.length - 1]], stops[p[0]], matrix)?.km || 0;
    return total;
  };

  let bestCost = cost(path);
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 1; i < path.length - 1; i++) {
      for (let k = i + 1; k < path.length; k++) {
        const cand = [...path.slice(0, i), ...path.slice(i, k + 1).reverse(), ...path.slice(k + 1)];
        const c = cost(cand);
        if (c + 0.05 < bestCost) {
          path.splice(0, path.length, ...cand);
          bestCost = c;
          improved = true;
        }
      }
    }
  }
  return path.map((i) => stops[i]);
}

function sumSeq(seq, closed, matrix) {
  let km = 0;
  let sec = 0;
  const legs = [];
  const pairs = [];
  for (let i = 0; i < seq.length - 1; i++) pairs.push([seq[i], seq[i + 1]]);
  if (closed && seq.length > 2) pairs.push([seq[seq.length - 1], seq[0]]);
  for (const [a, b] of pairs) {
    const p = pairInfo(a, b, matrix);
    if (p) {
      km += p.km;
      sec += p.sec;
    }
    legs.push({
      fromId: a.id,
      fromName: a.name,
      toId: b.id,
      toName: b.name,
      km: p ? Math.round(p.km * 10) / 10 : null,
      sec: p ? Math.round(p.sec) : null
    });
  }
  return { km: Math.round(km * 10) / 10, sec: Math.round(sec), legs };
}

function buildGoogleMapsUrl(seq, closed) {
  if (!seq.length) return "https://www.google.com/maps";
  const param = (h) => (h.lat != null && h.lng != null ? `${Number(h.lat).toFixed(4)},${Number(h.lng).toFixed(4)}` : h.loc || h.city || h.name);
  if (seq.length === 1) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(param(seq[0]))}`;
  const origin = param(seq[0]);
  const destination = closed ? origin : param(seq[seq.length - 1]);
  const wps = (closed ? seq.slice(1) : seq.slice(1, -1)).slice(0, 9);
  const qs = new URLSearchParams({ api: "1", origin, destination, travelmode: "driving" });
  if (wps.length) qs.set("waypoints", wps.map(param).join("|"));
  return `https://www.google.com/maps/dir/?${qs.toString()}`;
}

async function optimizeRoute({ stops, roundTrip = false, useLiveRoad = true, kmpl = 6, fuelPrice = 95 }) {
  const cleanStops = (stops || []).map((s, idx) => ({
    id: String(s.id || `stop_${idx}`),
    name: String(s.name || s.city || `Stop ${idx + 1}`),
    loc: String(s.loc || s.city || ""),
    state: s.state || "",
    lat: s.lat != null && Number.isFinite(Number(s.lat)) ? Number(s.lat) : null,
    lng: s.lng != null && Number.isFinite(Number(s.lng)) ? Number(s.lng) : null
  }));

  const geo = cleanStops.filter((s) => s.lat != null && s.lng != null);
  const addrOnly = cleanStops.filter((s) => s.lat == null || s.lng == null);

  let matrix = null;
  let engine = "haversine";
  if (useLiveRoad && geo.length >= 2 && geo.length <= 25) {
    matrix = await fetchOSRMTable(geo);
    if (matrix) engine = "osrm";
  }

  const manualSeq = [...geo, ...addrOnly];
  const optSeq = [...solveOrder(geo, roundTrip, matrix), ...addrOnly];

  const manualStats = sumSeq(manualSeq, roundTrip, matrix);
  const optStats = sumSeq(optSeq, roundTrip, matrix);
  const savedKm = Math.max(0, Math.round((manualStats.km - optStats.km) * 10) / 10);
  const pctSaved = manualStats.km > 0 ? Math.round((savedKm / manualStats.km) * 100) : 0;

  let geometry = null;
  if (engine === "osrm") {
    const drawSeq = roundTrip && optSeq.filter((s) => s.lat != null).length > 2
      ? [...optSeq.filter((s) => s.lat != null), optSeq.filter((s) => s.lat != null)[0]]
      : optSeq.filter((s) => s.lat != null);
    geometry = await fetchOSRMGeometry(drawSeq);
  }

  const eff = Math.max(0.5, Number(kmpl) || 6);
  const price = Math.max(1, Number(fuelPrice) || 95);

  return {
    engine,
    roundTrip: Boolean(roundTrip),
    manualSeq,
    optSeq,
    manual: manualStats,
    optimized: optStats,
    savedKm,
    pctSaved,
    fuelCostINR: Math.round((optStats.km / eff) * price),
    fuelSavedINR: Math.round((savedKm / eff) * price),
    matrix: matrix || {},
    geometry,
    googleMapsUrl: buildGoogleMapsUrl(optSeq, roundTrip)
  };
}

module.exports = { optimizeRoute, haversineKm, buildGoogleMapsUrl };
