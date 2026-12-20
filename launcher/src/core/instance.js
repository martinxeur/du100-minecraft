"use strict";
/* Prépare le dossier de jeu : serveur dans la liste multijoueur, français par défaut. */
const fs = require("fs");
const fsp = fs.promises;
const path = require("path");
const nbt = require("prismarine-nbt");

async function ensureServerEntry(gameDir, name, address) {
  const file = path.join(gameDir, "servers.dat");
  let servers = [];
  try { const { parsed } = await nbt.parse(await fsp.readFile(file)); servers = parsed.value.servers?.value?.value || []; } catch {}
  servers = servers.filter(s => s.ip?.value !== address);
  servers.unshift({ name: { type: "string", value: name }, ip: { type: "string", value: address } });
  const root = { type: "compound", name: "", value: { servers: { type: "list", value: { type: "compound", value: servers } } } };
  await fsp.mkdir(gameDir, { recursive: true });
  await fsp.writeFile(file, nbt.writeUncompressed(root));
}

async function ensureOptions(gameDir) {
  const file = path.join(gameDir, "options.txt");
  if (fs.existsSync(file)) return;
  await fsp.mkdir(gameDir, { recursive: true });
  await fsp.writeFile(file, ["lang:fr_fr", "renderDistance:10", "fancyGraphics:true", "guiScale:2", "tutorialStep:none", "skipMultiplayerWarning:true"].join("\n") + "\n");
}

module.exports = { ensureServerEntry, ensureOptions };
