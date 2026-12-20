"use strict";
/* Tests du cœur du launcher : node test/core.test.js (aucun compte Minecraft requis). */
const test = require("node:test");
const assert = require("node:assert");
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { syncMods } = require("../src/core/mods");
const { ensureServerEntry } = require("../src/core/instance");
const { resolve, status } = require("../src/core/server");
const nbt = require("prismarine-nbt");

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "du100-"));
const sha1 = b => crypto.createHash("sha1").update(b).digest("hex");

test("synchronise les mods : télécharge les manquants, remplace les modifiés, retire les anciens", async () => {
  const files = { "a.jar": Buffer.from("mod A v2"), "b.jar": Buffer.from("mod B") };
  const srv = http.createServer((req, res) => { const f = files[path.basename(req.url)]; if (!f) { res.writeHead(404); return res.end(); } res.end(f); });
  await new Promise(r => srv.listen(0, r));
  const base = `http://127.0.0.1:${srv.address().port}/`;
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "a.jar"), "mod A v1");      // version obsolète
  fs.writeFileSync(path.join(dir, "vieux.jar"), "ancien");     // plus sur le serveur
  fs.writeFileSync(path.join(dir, "notes.txt"), "à garder");   // pas un mod
  const manifest = { mods: Object.entries(files).map(([file, b]) => ({ file, sha1: sha1(b), size: b.length, url: base + file })) };
  const r = await syncMods(dir, manifest, () => {});
  srv.close();
  assert.deepStrictEqual(r.added.sort(), ["a.jar", "b.jar"]);
  assert.deepStrictEqual(r.removed, ["vieux.jar"]);
  assert.strictEqual(fs.readFileSync(path.join(dir, "a.jar"), "utf8"), "mod A v2");
  assert.ok(fs.existsSync(path.join(dir, "notes.txt")));
  const again = await syncMods(dir, manifest, () => {});          // 2e passage : rien à faire
  assert.strictEqual(again.added.length + again.removed.length, 0);
});

test("refuse un mod corrompu (SHA-1 différent)", async () => {
  const srv = http.createServer((_q, res) => res.end("contenu piraté"));
  await new Promise(r => srv.listen(0, r));
  const dir = tmp();
  const manifest = { mods: [{ file: "x.jar", sha1: sha1("bon contenu"), size: 11, url: `http://127.0.0.1:${srv.address().port}/x.jar` }] };
  await assert.rejects(syncMods(dir, manifest, () => {}));
  srv.close();
  assert.ok(!fs.existsSync(path.join(dir, "x.jar")));
});

test("ajoute le serveur en tête de la liste multijoueur sans doublon", async () => {
  const dir = tmp();
  await ensureServerEntry(dir, "Du100", "test.du100.ovh");
  await ensureServerEntry(dir, "Du100", "test.du100.ovh");
  const { parsed } = await nbt.parse(fs.readFileSync(path.join(dir, "servers.dat")));
  const list = parsed.value.servers.value.value;
  assert.strictEqual(list.length, 1);
  assert.strictEqual(list[0].ip.value, "test.du100.ovh");
});

test("résout le SRV du serveur et le ping répond (réseau)", { skip: !!process.env.OFFLINE }, async () => {
  const r = await resolve("test.du100.ovh");
  assert.ok(r.port > 0 && r.host);
  const s = await status("test.du100.ovh");
  assert.strictEqual(typeof s.online, "boolean");
});
