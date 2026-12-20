"use strict";
/* Statut du serveur (Server List Ping) et résolution de l'enregistrement SRV. */
const net = require("net");
const dns = require("dns").promises;

/** Résout l'enregistrement SRV Minecraft : DNS du système, puis DNS-over-HTTPS (certaines box/FAI cachent mal les SRV). */
async function resolve(address) {
  const [host, port] = address.split(":");
  if (port) return { host, port: +port };
  const name = `_minecraft._tcp.${host}`;
  try {
    const srv = await dns.resolveSrv(name);
    if (srv.length) { srv.sort((a, b) => a.priority - b.priority || b.weight - a.weight); return { host: srv[0].name, port: srv[0].port, via: "dns" }; }
  } catch {}
  for (const doh of ["https://cloudflare-dns.com/dns-query", "https://dns.google/resolve"]) {
    try {
      const r = await fetch(`${doh}?name=${encodeURIComponent(name)}&type=SRV`, { headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(6000) });
      const j = await r.json();
      const a = (j.Answer || []).filter(x => x.type === 33).map(x => x.data.split(" ")).sort((x, y) => x[0] - y[0]);
      if (a.length) return { host: a[0][3].replace(/\.$/, ""), port: +a[0][2], via: "doh" };
    } catch {}
  }
  return { host, port: 25565, via: "none" };
}

const varint = n => { const o = []; do { let b = n & 0x7f; n >>>= 7; if (n) b |= 0x80; o.push(b); } while (n); return Buffer.from(o); };

function readVarint(buf, off) {
  let n = 0, shift = 0, b;
  do { if (off >= buf.length) return null; b = buf[off++]; n |= (b & 0x7f) << shift; shift += 7; } while (b & 0x80);
  return [n, off];
}

/** Ping « Server List Ping » (protocole 340 = 1.12.2). */
function ping(host, port, timeout = 5000) {
  return new Promise((resolveP, reject) => {
    const t0 = Date.now();
    const s = net.createConnection({ host, port, timeout });
    let data = Buffer.alloc(0), latency = null;
    const fail = e => { s.destroy(); reject(e); };
    s.on("timeout", () => fail(new Error("délai dépassé")));
    s.on("error", fail);
    s.on("connect", () => {
      latency = Date.now() - t0;
      const h = Buffer.from(host, "utf8");
      const body = Buffer.concat([varint(0), varint(340), varint(h.length), h, Buffer.from([port >> 8, port & 255]), varint(1)]);
      s.write(Buffer.concat([varint(body.length), body, Buffer.from([1, 0])]));
    });
    s.on("data", c => {
      data = Buffer.concat([data, c]);
      const a = readVarint(data, 0); if (!a) return;
      const [len, o1] = a; if (data.length < o1 + len) return;
      const b = readVarint(data, o1); const c2 = readVarint(data, b[1]);
      const json = JSON.parse(data.slice(c2[1], c2[1] + c2[0]).toString("utf8"));
      s.destroy();
      const d = json.description;
      resolveP({ online: true, latency, players: json.players?.online ?? 0, max: json.players?.max ?? 0,
        names: (json.players?.sample || []).map(p => p.name), motd: (typeof d === "string" ? d : d?.text || "").replace(/§./g, ""),
        version: json.version?.name || "" });
    });
  });
}

async function status(address) {
  try { const r = await resolve(address); return await ping(r.host, r.port); }
  catch (e) { return { online: false, error: String(e.message || e) }; }
}

module.exports = { resolve, ping, status };
