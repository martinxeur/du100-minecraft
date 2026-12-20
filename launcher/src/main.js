"use strict";
/* Processus principal Electron du Du100 Launcher. */
const { app, BrowserWindow, ipcMain, shell, safeStorage, dialog } = require("electron");
const path = require("path");
const fs = require("fs");
const os = require("os");
const { Auth } = require("msmc");
const { play, paths } = require("./core/game");
const { status } = require("./core/server");
const { fetchJson, makeLogger } = require("./core/util");

const ADDRESS = "test.du100.ovh";
const MANIFEST_URL = `https://${ADDRESS}/launcher/manifest.json`;
const ROOT = path.join(app.getPath("appData"), process.platform === "linux" ? "du100-launcher" : "Du100");
const P = paths(ROOT);
const log = makeLogger(path.join(P.logs, "launcher.log"));
const SETTINGS = path.join(ROOT, "settings.json");
const ACCOUNT = path.join(ROOT, "account.bin");

if (!app.requestSingleInstanceLock()) app.quit();

let win, game = null, mc = null;

/* ---------- réglages ---------- */
const totalGb = Math.floor(os.totalmem() / 1024 ** 3);
const defaults = { ram: Math.max(2, Math.min(6, Math.floor(totalGb / 2))), afterLaunch: "hide" };
function readSettings() { try { return { ...defaults, ...JSON.parse(fs.readFileSync(SETTINGS, "utf8")) }; } catch { return { ...defaults }; } }
function writeSettings(s) { fs.mkdirSync(ROOT, { recursive: true }); fs.writeFileSync(SETTINGS, JSON.stringify(s, null, 2)); }

/* ---------- compte Microsoft (jeton de rafraîchissement chiffré par le système) ---------- */
function saveRefresh(token) {
  fs.mkdirSync(ROOT, { recursive: true });
  const data = safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(token) : Buffer.from("plain:" + token);
  fs.writeFileSync(ACCOUNT, data, { mode: 0o600 });
}
function loadRefresh() {
  try {
    const b = fs.readFileSync(ACCOUNT);
    if (b.slice(0, 6).toString() === "plain:") return b.slice(6).toString();
    return safeStorage.decryptString(b);
  } catch { return null; }
}
const profileOf = m => ({ name: m.profile.name, uuid: m.profile.id });

async function finishLogin(xbox) {
  const m = await xbox.getMinecraft();
  if (!m.profile || m.isDemo()) {
    const e = new Error("Ce compte Microsoft ne possède pas Minecraft Java Edition."); e.code = "NOT_OWNED"; throw e;
  }
  mc = m;
  saveRefresh(xbox.msToken.refresh_token);
  log(`Connecté : ${m.profile.name}`);
  return profileOf(m);
}

// Mode démo (développement uniquement) : faux profil pour les captures d'écran de la doc
const DEMO = !app.isPackaged && process.env.DU100_DEMO === "1";

ipcMain.handle("account:get", async () => {
  if (DEMO) return { name: "Joueur_Du100", uuid: "c06f89064c8a49119c29ea1dbd1aab82" };
  if (mc && mc.validate()) return profileOf(mc);
  const rt = loadRefresh(); if (!rt) return null;
  try { return await finishLogin(await new Auth("select_account").refresh(rt)); }
  catch (e) { log("Rafraîchissement impossible", e); if (e.code === "NOT_OWNED") fs.rmSync(ACCOUNT, { force: true }); return null; }
});

ipcMain.handle("account:login", async () => {
  try {
    const xbox = await new Auth("select_account").launch("electron", {
      width: 520, height: 680, resizable: false, title: "Connexion Microsoft", parent: win, modal: true, autoHideMenuBar: true, backgroundColor: "#ffffff" });
    return { ok: true, profile: await finishLogin(xbox) };
  } catch (e) {
    log("Connexion échouée", e);
    const msg = e.code === "NOT_OWNED" ? e.message : /cancel|closed|error\.gui\.closed/i.test(String(e?.message || e)) ? "Connexion annulée." : "Connexion impossible. Réessaie.";
    return { ok: false, error: msg, notOwned: e.code === "NOT_OWNED" };
  }
});

ipcMain.handle("account:logout", () => { mc = null; fs.rmSync(ACCOUNT, { force: true }); return true; });

/* ---------- serveur / manifest ---------- */
ipcMain.handle("server:status", () => DEMO ? { online: true, latency: 28, players: 2, max: 20, names: ["MHF_Steve", "MHF_Alex"] } : status(ADDRESS));
ipcMain.handle("server:manifest", async () => { try { return await fetchJson(MANIFEST_URL); } catch (e) { return { error: String(e.message || e) }; } });
ipcMain.handle("mods:local", () => { try { return fs.readdirSync(path.join(P.game, "mods")).filter(f => f.endsWith(".jar")); } catch { return []; } });

/* ---------- réglages ---------- */
ipcMain.handle("settings:get", () => ({ ...readSettings(), totalGb, version: app.getVersion(), platform: process.platform, arch: process.arch }));
ipcMain.handle("settings:set", (_e, s) => { const cur = readSettings(); const next = { ...cur, ram: Math.max(1, Math.min(totalGb, +s.ram || cur.ram)), afterLaunch: ["hide", "keep", "quit"].includes(s.afterLaunch) ? s.afterLaunch : cur.afterLaunch }; writeSettings(next); return next; });
ipcMain.handle("open:folder", (_e, which) => shell.openPath({ game: P.game, logs: P.logs, root: ROOT }[which] || ROOT));
ipcMain.handle("open:url", (_e, url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); });
ipcMain.handle("repair", async () => {
  if (game) return { ok: false, error: "Ferme le jeu d'abord." };
  const r = await dialog.showMessageBox(win, { type: "question", buttons: ["Réparer", "Annuler"], defaultId: 0, cancelId: 1,
    message: "Réparer l'installation ?", detail: "Java, Minecraft et Forge seront retéléchargés au prochain lancement. Tes mondes, réglages et captures d'écran sont conservés." });
  if (r.response !== 0) return { ok: false };
  for (const d of [P.runtime, P.mc, P.cache]) fs.rmSync(d, { recursive: true, force: true });
  return { ok: true };
});

/* ---------- JOUER ---------- */
ipcMain.handle("game:play", async () => {
  if (game) return { ok: false, error: "Le jeu est déjà lancé." };
  if (!mc) return { ok: false, error: "Connecte-toi d'abord." };
  const send = (ch, ...a) => win && !win.isDestroyed() && win.webContents.send(ch, ...a);
  try {
    if (!mc.validate()) mc = await mc.refresh(true);
    const s = readSettings();
    game = await play({
      root: ROOT, user: mc.mclc(), ramGb: s.ram, log,
      onProgress: (f, text) => send("game:progress", { f, text }),
      onLog: l => send("game:log", l),
      onStarted: () => { send("game:state", "running"); if (s.afterLaunch === "hide") win.hide(); if (s.afterLaunch === "quit") setTimeout(() => app.quit(), 3000); },
      onExit: code => { game = null; send("game:state", "stopped", code); if (win && !win.isDestroyed()) { win.show(); win.focus(); } },
    });
    return { ok: true };
  } catch (e) {
    game = null; log("Échec du lancement", e);
    let msg = String(e.message || e);
    if (/Bad CPU type|EBADARCH|-86/.test(msg)) msg = "Ton Mac a besoin de Rosetta. Ouvre le Terminal et tape : softwareupdate --install-rosetta";
    else if (/ENOTFOUND|ECONNREFUSED|fetch failed|ETIMEDOUT/.test(msg)) msg = "Pas de connexion Internet (ou serveur injoignable).";
    return { ok: false, error: msg };
  }
});

/* ---------- fenêtre ---------- */
ipcMain.on("win:minimize", () => win.minimize());
ipcMain.on("win:close", () => win.close());

function createWindow() {
  win = new BrowserWindow({
    width: 1180, height: 700, minWidth: 980, minHeight: 620, frame: false, show: false, backgroundColor: "#120d0a",
    title: "Du100 Launcher", icon: path.join(__dirname, "ui", "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.removeMenu();
  win.loadFile(path.join(__dirname, "ui", "index.html"));
  win.once("ready-to-show", () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", e => e.preventDefault());
}

app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });
app.whenReady().then(() => {
  log(`Démarrage v${app.getVersion()} ${process.platform}/${process.arch}`);
  createWindow();
  // Mises à jour automatiques du launcher (Windows et Linux AppImage ; macOS exige une app signée)
  if (app.isPackaged && process.platform !== "darwin") {
    try {
      const { autoUpdater } = require("electron-updater");
      autoUpdater.logger = { info: m => log("[maj]", m), warn: m => log("[maj]", m), error: m => log("[maj]", m), debug: () => {} };
      autoUpdater.on("update-downloaded", i => win.webContents.send("update:ready", i.version));
      autoUpdater.checkForUpdates().catch(e => log("maj", e));
      ipcMain.on("update:install", () => autoUpdater.quitAndInstall());
    } catch (e) { log("electron-updater", e); }
  }
});
app.on("window-all-closed", () => { if (!game) app.quit(); });
