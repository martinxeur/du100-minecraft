"use strict";
/* Synchronise le dossier mods/ du joueur avec la liste publiée par le serveur. */
const fs = require("fs");
const fsp = fs.promises;
const path = require("path");
const { download, pool, sha1File, exists } = require("./util");

/**
 * Télécharge les mods manquants ou modifiés, retire ceux que le serveur n'a plus.
 * Les mods que le joueur ajoute lui-même vont dans mods/perso/ et ne sont jamais touchés… mais Forge 1.12.2 ne les charge pas :
 * c'est voulu, le jeu doit correspondre exactement au serveur.
 */
async function syncMods(modsDir, manifest, onProgress, log = () => {}) {
  await fsp.mkdir(modsDir, { recursive: true });
  const wanted = new Map(manifest.mods.map(m => [m.file, m]));
  const removed = [], added = [];
  for (const f of await fsp.readdir(modsDir)) {
    const p = path.join(modsDir, f);
    if (!(await fsp.stat(p)).isFile()) continue;
    if (/\.(jar|zip|litemod)$/i.test(f) && !wanted.has(f)) { await fsp.rm(p, { force: true }); removed.push(f); }
  }
  const todo = [];
  for (const m of manifest.mods) {
    const p = path.join(modsDir, m.file);
    if (!(await exists(p)) || (await fsp.stat(p)).size !== m.size || (await sha1File(p)) !== m.sha1) todo.push(m);
  }
  const total = todo.reduce((s, m) => s + m.size, 0) || 1;
  let done = 0;
  await pool(todo, 6, async m => {
    await download(m.url, path.join(modsDir, m.file), { sha1: m.sha1, onBytes: n => { done += n; onProgress(done / total, `Téléchargement des mods (${added.length + 1}/${todo.length})`); } });
    added.push(m.file);
  });
  if (added.length || removed.length) log(`Mods : +${added.length} ${added.join(", ")} / -${removed.length} ${removed.join(", ")}`);
  return { added, removed, total: manifest.mods.length };
}

module.exports = { syncMods };
