/* Interface du Du100 Launcher */
"use strict";
PX.apply();
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const hour = new Date().getHours();
PixelLandscape($("bg"), { block: 8, night: hour >= 20 || hour < 7, seed: 4242 });

function toast(title, msg, bad = false) {
  const t = document.createElement("div"); t.className = "toast" + (bad ? " bad" : "");
  t.innerHTML = `<div class="tt">${esc(title)}</div><div>${esc(msg)}</div>`;
  $("toasts").append(t); setTimeout(() => t.remove(), bad ? 9000 : 5000);
}

$("w-min").onclick = () => du100.win.minimize();
$("w-close").onclick = () => du100.win.close();
$("site").onclick = () => du100.open.url("https://test.du100.ovh");

const SPLASH = ["Serveur moddé 1.12.2 !", "Clique sur JOUER !", "Mods auto-installés !", "Fait maison !", "100% pixels !", "Sans creeper (presque) !", "Ne pas creuser tout droit !"];
$("splash").textContent = SPLASH[Math.floor(Math.random() * SPLASH.length)];

/* ---------- navigation ---------- */
document.querySelectorAll(".nav[data-page]").forEach(b => b.onclick = () => {
  document.querySelectorAll(".nav[data-page]").forEach(x => x.classList.toggle("on", x === b));
  document.querySelectorAll(".page").forEach(p => p.classList.toggle("on", p.id === "p-" + b.dataset.page));
  if (b.dataset.page === "mods") loadMods();
});

/* ---------- compte ---------- */
let profile = null;
function showApp(p) {
  profile = p;
  $("v-login").classList.add("hidden"); $("v-app").classList.remove("hidden");
  $("a-name").textContent = p.name;
  $("a-head").src = `https://mc-heads.net/avatar/${p.uuid}/64`;
  $("a-head").onerror = () => { $("a-head").src = PX.icon("players", 8); };
}
function showLogin(err = "") {
  profile = null;
  $("v-app").classList.add("hidden"); $("v-login").classList.remove("hidden");
  $("login-err").textContent = err;
}
$("login").onclick = async () => {
  $("login").disabled = true; $("login-err").textContent = "";
  const r = await du100.account.login();
  $("login").disabled = false;
  if (r.ok) { showApp(r.profile); toast("Connecté !", `Salut ${r.profile.name} 👋`); }
  else $("login-err").textContent = r.error;
};
$("logout").onclick = async () => { await du100.account.logout(); showLogin(); };

/* ---------- serveur ---------- */
async function refreshServer() {
  const s = await du100.server.status();
  $("s-dot").className = "dot " + (s.online ? "on" : "off");
  $("s-txt").textContent = s.online ? "En ligne" : "Hors ligne";
  $("s-players").textContent = s.online ? `${s.players} / ${s.max} joueur${s.players > 1 ? "s" : ""}` : "Le serveur ne répond pas";
  $("s-ping").textContent = s.online ? `${s.latency} ms` : "";
  $("s-heads").innerHTML = (s.names || []).slice(0, 12).map(n => `<img title="${esc(n)}" src="https://mc-heads.net/avatar/${encodeURIComponent(n)}/30">`).join("");
}
let manifest = null;
async function refreshManifest() {
  const m = await du100.server.manifest();
  if (m.error) { $("news").textContent = "Impossible de joindre le site du serveur. Vérifie ta connexion."; return; }
  manifest = m; $("news").textContent = m.news || "Bon jeu !";
}
async function loadMods() {
  if (!manifest) await refreshManifest();
  const local = new Set(await du100.server.localMods());
  const mods = manifest ? manifest.mods : [];
  $("m-count").textContent = mods.length;
  $("modlist").innerHTML = mods.length ? mods.map(m => `<div class="mod"><img src="${PX.icon("mods", 4)}" alt=""><span class="n" title="${esc(m.file)}">${esc(m.file.replace(/\.jar$/, ""))}</span>
     <span class="st ${local.has(m.file) ? "" : "no"}">${local.has(m.file) ? "installé" : "à installer"}</span></div>`).join("")
    : '<div class="empty">Pas encore de mods sur le serveur : Forge tout seul pour l\'instant.</div>';
}

/* ---------- réglages ---------- */
let settings = {};
async function loadSettings() {
  settings = await du100.settings.get();
  $("ram").max = Math.max(2, settings.totalGb - 1); $("ram").value = settings.ram; $("ram-v").textContent = settings.ram + " Go";
  $("ram-hint").textContent = `Ton ordinateur a ${settings.totalGb} Go. Conseillé : 4 à 6 Go pour un pack moddé, sans dépasser la moitié de ta RAM.`;
  document.querySelectorAll("#after button").forEach(b => b.classList.toggle("on", b.dataset.v === settings.afterLaunch));
  $("ver").textContent = `Du100 Launcher v${settings.version} · ${settings.platform}/${settings.arch}`;
}
$("ram").oninput = () => $("ram-v").textContent = $("ram").value + " Go";
$("ram").onchange = async () => { settings = await du100.settings.set({ ram: +$("ram").value }); toast("Mémoire", `${settings.ram} Go pour le jeu`); };
document.querySelectorAll("#after button").forEach(b => b.onclick = async () => { settings = await du100.settings.set({ afterLaunch: b.dataset.v }); loadSettings(); });
document.querySelectorAll("[data-open]").forEach(b => b.onclick = () => du100.open.folder(b.dataset.open));
$("repair").onclick = async () => { const r = await du100.repair(); if (r.ok) toast("Réparation", "Tout sera réinstallé au prochain clic sur JOUER."); else if (r.error) toast("Réparation", r.error, true); };

/* ---------- JOUER ---------- */
let busy = false;
function setProgress(f, text) {
  $("p-bar").style.width = Math.round(f * 100) + "%";
  $("p-pct").textContent = f > 0 && f < 1 ? Math.round(f * 100) + "%" : "";
  if (text) $("p-txt").textContent = text;
}
du100.game.onProgress(({ f, text }) => setProgress(f, text));
du100.game.onState(state => {
  if (state === "running") { $("play").querySelector("span").textContent = "EN JEU"; $("p-txt").textContent = "Bon jeu !"; document.querySelector(".xp").classList.remove("busy"); }
  if (state === "stopped") { busy = false; $("play").disabled = false; $("play").querySelector("span").textContent = "JOUER"; setProgress(0, "Prêt à jouer"); loadMods(); }
});
$("play").onclick = async () => {
  if (busy) return;
  busy = true; $("play").disabled = true; $("play").querySelector("span").textContent = "…";
  document.querySelector(".xp").classList.add("busy"); setProgress(0, "Préparation…");
  const r = await du100.game.play();
  if (!r.ok) {
    busy = false; $("play").disabled = false; $("play").querySelector("span").textContent = "JOUER";
    document.querySelector(".xp").classList.remove("busy"); setProgress(0, "Échec du lancement");
    toast("Impossible de lancer", r.error, true);
    if (/Connecte-toi/.test(r.error)) showLogin();
  }
};

/* ---------- mise à jour ---------- */
du100.update.onReady(v => { $("update").classList.remove("hidden"); $("update").querySelector("span").textContent = `Le launcher v${v} est prêt.`; });
$("upd").onclick = () => du100.update.install();

/* ---------- démarrage ---------- */
(async () => {
  loadSettings(); refreshServer(); refreshManifest();
  setInterval(refreshServer, 20000); setInterval(refreshManifest, 120000);
  const p = await du100.account.get();
  if (p) showApp(p); else showLogin();
})();
