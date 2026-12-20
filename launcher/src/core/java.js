"use strict";
/* Installe le Java 8 officiel de Mojang (composant « jre-legacy »), celui qu'utilise le launcher officiel pour 1.12.2. */
const fs = require("fs");
const fsp = fs.promises;
const path = require("path");
const { fetchJson, download, pool, sha1File, exists } = require("./util");

const ALL = "https://launchermeta.mojang.com/v1/products/java-runtime/2ec0cc96c44e5a76b9c8b7c39df7210883d12871/all.json";

/** Clé de plateforme Mojang. Mac ARM et Windows ARM utilisent la version x64 (Rosetta / émulation) : LWJGL 2 n'existe pas en ARM. */
function platformKey() {
  if (process.platform === "win32") return process.arch === "ia32" ? "windows-x86" : "windows-x64";
  if (process.platform === "darwin") return "mac-os";
  return process.arch === "ia32" ? "linux-i386" : "linux";
}

function javaBinary(home) {
  if (process.platform === "win32") return path.join(home, "bin", "javaw.exe");
  if (process.platform === "darwin") return path.join(home, "jre.bundle", "Contents", "Home", "bin", "java");
  return path.join(home, "bin", "java");
}

/**
 * S'assure que Java 8 est installé dans runtimeDir. Renvoie le chemin de l'exécutable.
 * onProgress(fraction, texte)
 */
async function ensureJava(runtimeDir, onProgress, log = () => {}) {
  const key = platformKey();
  const home = path.join(runtimeDir, "jre-legacy", key);
  const marker = path.join(home, ".du100-ok");
  const bin = javaBinary(home);
  const all = await fetchJson(ALL);
  const entry = (all[key] || {})["jre-legacy"];
  if (!entry || !entry.length) throw new Error(`Aucun Java 8 officiel pour ${key}`);
  const version = entry[0].version.name;
  if ((await exists(marker)) && (await fsp.readFile(marker, "utf8")) === version && (await exists(bin))) return bin;

  log(`Java ${version} (${key}) : installation`);
  const manifest = await fetchJson(entry[0].manifest.url);
  const files = Object.entries(manifest.files);
  for (const [rel, f] of files) if (f.type === "directory") await fsp.mkdir(path.join(home, rel), { recursive: true });
  const toGet = files.filter(([, f]) => f.type === "file");
  const total = toGet.reduce((s, [, f]) => s + f.downloads.raw.size, 0);
  let done = 0;
  await pool(toGet, 16, async ([rel, f]) => {
    const dest = path.join(home, rel);
    const ok = (await exists(dest)) && (await sha1File(dest)) === f.downloads.raw.sha1;
    if (!ok) await download(f.downloads.raw.url, dest, { sha1: f.downloads.raw.sha1, onBytes: n => { done += n; onProgress(done / total, "Installation de Java"); } });
    else { done += f.downloads.raw.size; onProgress(done / total, "Installation de Java"); }
    if (f.executable && process.platform !== "win32") await fsp.chmod(dest, 0o755);
  });
  if (process.platform !== "win32") {
    for (const [rel, f] of files) if (f.type === "link") {
      const p = path.join(home, rel);
      await fsp.rm(p, { force: true }); await fsp.mkdir(path.dirname(p), { recursive: true });
      await fsp.symlink(f.target, p);
    }
  }
  await fsp.writeFile(marker, version);
  return bin;
}

module.exports = { ensureJava, platformKey, javaBinary };
