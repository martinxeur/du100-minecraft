"use strict";
/* Pipeline complet du bouton JOUER : Java → Forge → mods → lancement direct sur le serveur. */
const fs = require("fs");
const fsp = fs.promises;
const path = require("path");
const { Client } = require("minecraft-launcher-core");
const Handler = require("minecraft-launcher-core/components/handler");

// MCLC vérifie Java avec « java -version » et plante si la sortie est vide (cas de javaw.exe sous Windows).
// Java est déjà installé et vérifié par ensureJava : on remplace ce test par une simple vérification d'existence.
Handler.prototype.checkJava = function (java) {
  return Promise.resolve(fs.existsSync(java) ? { run: true } : { run: false, message: `Java introuvable : ${java}` });
};
const { fetchJson, download, exists } = require("./util");
const { ensureJava } = require("./java");
const { syncMods } = require("./mods");
const { resolve } = require("./server");
const { ensureServerEntry, ensureOptions } = require("./instance");

const MANIFEST_URL = "https://test.du100.ovh/launcher/manifest.json";
// Poids de chaque étape dans la barre de progression globale
const STEPS = { manifest: [0, 0.02], java: [0.02, 0.22], forge: [0.22, 0.26], mods: [0.26, 0.45], game: [0.45, 0.98] };

function paths(root) {
  return { root, runtime: path.join(root, "runtime"), mc: path.join(root, "minecraft"), game: path.join(root, "instance"),
           cache: path.join(root, "cache"), logs: path.join(root, "logs") };
}

async function ensureForge(cacheDir, mc, forge, onProgress) {
  const id = `${mc}-${forge}`;
  const url = `https://maven.minecraftforge.net/net/minecraftforge/forge/${id}/forge-${id}-installer.jar`;
  const dest = path.join(cacheDir, `forge-${id}-installer.jar`);
  if (await exists(dest)) return dest;
  const sha1 = (await (await fetch(url + ".sha1")).text()).trim().slice(0, 40);
  await download(url, dest, { sha1, onBytes: () => onProgress(0.5, "Téléchargement de Forge") });
  return dest;
}

/**
 * Lance le jeu. Options : root, user (objet MCLC), ramGb, onProgress(fraction, texte), onLog(ligne), onStarted(), onExit(code)
 */
async function play({ root, user, ramGb = 4, onProgress = () => {}, onLog = () => {}, onStarted = () => {}, onExit = () => {}, log = () => {} }) {
  const P = paths(root);
  let high = 0; // la barre ne recule jamais
  const step = (name, label) => (f, txt) => { const [a, b] = STEPS[name]; high = Math.max(high, a + (b - a) * Math.min(1, Math.max(0, f))); onProgress(high, txt || label); };

  step("manifest", "Connexion au serveur")(0);
  const manifest = await fetchJson(MANIFEST_URL);
  log(`Manifest : MC ${manifest.minecraft}, Forge ${manifest.forge}, ${manifest.mods.length} mods`);

  const javaPath = await ensureJava(P.runtime, step("java", "Installation de Java"), log);
  step("java")(1, "Java prêt");

  const forgeJar = await ensureForge(P.cache, manifest.minecraft, manifest.forge, step("forge", "Téléchargement de Forge"));
  step("forge")(1, "Forge prêt");

  await syncMods(path.join(P.game, "mods"), manifest, step("mods", "Vérification des mods"), log);
  step("mods")(1, "Mods à jour");

  await ensureOptions(P.game);
  await ensureServerEntry(P.game, manifest.name, manifest.address);
  const target = await resolve(manifest.address);
  log(`Connexion directe : ${target.host}:${target.port} (${target.via})`);

  const launcher = new Client();
  const gstep = step("game", "Installation de Minecraft");
  const seen = {};
  launcher.on("progress", e => { seen[e.type] = e; const parts = Object.values(seen); const f = parts.reduce((s, x) => s + (x.total ? x.task / x.total : 0), 0) / Math.max(4, parts.length);
    gstep(f, { assets: "Téléchargement des sons et textures", natives: "Installation des bibliothèques", classes: "Installation des bibliothèques", "assets-copy": "Préparation des ressources", "forge": "Installation de Forge" }[e.type] || "Installation de Minecraft"); });
  const secret = new RegExp([user.access_token, user.client_token].filter(Boolean).map(t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") || "$^", "g");
  launcher.on("debug", m => log(String(m).replace(secret, "***")));
  let started = false;
  launcher.on("data", d => {
    const s = String(d); onLog(s);
    if (!started && /LWJGL Version|Setting user:|Loading tweak class|Forge Mod Loader version/.test(s)) { started = true; onProgress(1, "Le jeu démarre !"); onStarted(); }
  });
  launcher.on("close", code => { log(`Jeu fermé (code ${code})`); onExit(code); });

  const proc = await launcher.launch({
    root: P.mc,
    version: { number: manifest.minecraft, type: "release" },
    forge: forgeJar,
    javaPath,
    authorization: user,
    memory: { max: `${ramGb}G`, min: "1G" },
    quickPlay: { type: "legacy", identifier: `${target.host}:${target.port}` },
    overrides: { gameDirectory: P.game, detached: false, maxSockets: 16 },
    customArgs: ["-XX:+UseG1GC", "-XX:+ParallelRefProcEnabled", "-XX:MaxGCPauseMillis=200", "-Dfml.ignorePatchDiscrepancies=true", "-Dfml.ignoreInvalidMinecraftCertificates=true"],
  });
  if (!proc) throw new Error("Le jeu n'a pas pu être lancé (voir les journaux).");
  gstep(1, "Lancement du jeu…");
  return proc;
}

module.exports = { play, paths, MANIFEST_URL };
