"use strict";
/* Outils partagés : téléchargements vérifiés (SHA-1), pool de concurrence, journal. */
const fs = require("fs");
const fsp = fs.promises;
const path = require("path");
const crypto = require("crypto");
const { Readable } = require("stream");
const { pipeline } = require("stream/promises");

const UA = "Du100Launcher/1.0 (+https://test.du100.ovh)";

async function sha1File(file) {
  const h = crypto.createHash("sha1");
  await pipeline(fs.createReadStream(file), h);
  return h.digest("hex");
}

async function exists(p) { try { await fsp.access(p); return true; } catch { return false; } }

async function fetchJson(url, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`HTTP ${r.status} sur ${url}`);
      return await r.json();
    } catch (e) { last = e; await new Promise(r => setTimeout(r, 800 * (i + 1))); }
  }
  throw last;
}

/** Télécharge url -> dest (fichier temporaire puis renommage), vérifie le SHA-1 si fourni. */
async function download(url, dest, { sha1, onBytes, tries = 4 } = {}) {
  await fsp.mkdir(path.dirname(dest), { recursive: true });
  let last;
  for (let i = 0; i < tries; i++) {
    const tmp = dest + ".part";
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(120000) });
      if (!r.ok || !r.body) throw new Error(`HTTP ${r.status} sur ${url}`);
      const h = crypto.createHash("sha1");
      const src = Readable.fromWeb(r.body);
      src.on("data", c => { h.update(c); onBytes && onBytes(c.length); });
      await pipeline(src, fs.createWriteStream(tmp));
      const got = h.digest("hex");
      if (sha1 && got !== sha1.toLowerCase()) throw new Error(`Fichier corrompu (${path.basename(dest)})`);
      await fsp.rename(tmp, dest);
      return got;
    } catch (e) {
      last = e; await fsp.rm(tmp, { force: true });
      await new Promise(r => setTimeout(r, 1000 * (i + 1)));
    }
  }
  throw last;
}

/** Exécute fn sur chaque élément avec au plus `n` tâches en parallèle. */
async function pool(items, n, fn) {
  let i = 0;
  const workers = Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const idx = i++; await fn(items[idx], idx); }
  });
  await Promise.all(workers);
}

function makeLogger(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  try { if (fs.statSync(file).size > 5e6) fs.renameSync(file, file + ".old"); } catch {}
  const out = fs.createWriteStream(file, { flags: "a" });
  return (...a) => {
    const line = `[${new Date().toISOString()}] ${a.map(x => (x instanceof Error ? x.stack : typeof x === "string" ? x : JSON.stringify(x))).join(" ")}\n`;
    out.write(line);
    if (process.env.DU100_DEBUG) process.stdout.write(line);
  };
}

module.exports = { UA, sha1File, exists, fetchJson, download, pool, makeLogger };
