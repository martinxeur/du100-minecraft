/* Panel Minecraft : logique de l'interface */
PX.apply();
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmtSize = n => n == null ? "–" : n < 1024 ? n + " o" : n < 1048576 ? (n/1024).toFixed(0) + " Ko" : n < 1073741824 ? (n/1048576).toFixed(1) + " Mo" : (n/1073741824).toFixed(2) + " Go";
const fmtUp = s => { const d = Math.floor(s/86400), h = Math.floor(s%86400/3600), m = Math.floor(s%3600/60); return (d ? d+"j " : "") + (h ? h+"h " : "") + m + "min"; };
const fmtDate = t => new Date(t*1000).toLocaleString("fr-FR", {dateStyle:"short", timeStyle:"short"});
const ICON = {}; ["mods","players","backups","heart","emerald","redstone","pick","configs","account"].forEach(n => ICON[n] = PX.icon(n, 4));
const head = n => `<img class="head" src="https://mc-heads.net/avatar/${encodeURIComponent(n)}/32" alt="" loading="lazy" onerror="this.src='${ICON.players}'">`;

/* ---------- API ---------- */
async function api(path, data) {
  const opt = data !== undefined ? {method: "POST", headers: {"Content-Type": "application/json", "X-Panel": "1"}, body: JSON.stringify(data)} : {};
  const r = await fetch("/panel/api/" + path, opt);
  if (r.status === 401) { location = "/panel/login"; throw new Error("déconnecté"); }
  let j = {}; try { j = await r.json(); } catch (e) {}
  if (!r.ok && j.ok === undefined) j = {ok: false, error: "Erreur " + r.status};
  return j;
}

/* ---------- Notifications ---------- */
function toast(title, msg, bad = false, icon = bad ? "redstone" : "emerald") {
  const t = document.createElement("div"); t.className = "toast" + (bad ? " bad" : "");
  t.innerHTML = `<img src="${ICON[icon] || ICON.emerald}" alt=""><div><div class="tt">${esc(title)}</div><div class="tm">${esc(msg || "")}</div></div>`;
  $("toasts").append(t); setTimeout(() => t.remove(), 4500);
}
const done = (r, okTitle, okMsg) => { if (r.ok) toast(okTitle, okMsg); else toast("Oups !", r.error || "Échec", true); return r.ok; };

/* ---------- Confirmation ---------- */
function confirmBox(title, msg, okLabel = "Oui") {
  return new Promise(res => {
    $("mo-t").textContent = title; $("mo-m").textContent = msg; $("mo-ok").textContent = okLabel; $("modal").classList.add("on");
    const close = v => { $("modal").classList.remove("on"); $("mo-ok").onclick = $("mo-no").onclick = null; res(v); };
    $("mo-ok").onclick = () => close(true); $("mo-no").onclick = () => close(false);
  });
}

/* ---------- Onglets (clic ou touches 1-8 comme la hotbar) ---------- */
const loaders = {};
let current = "home";
function show(tab) {
  current = tab;
  document.querySelectorAll(".slot-tab").forEach(b => b.classList.toggle("on", b.dataset.tab === tab));
  document.querySelectorAll(".page").forEach(p => p.classList.toggle("on", p.id === "p-" + tab));
  history.replaceState(null, "", "#" + tab);
  loaders[tab] && loaders[tab]();
}
document.querySelectorAll(".slot-tab").forEach(b => b.onclick = () => show(b.dataset.tab));
document.addEventListener("keydown", e => {
  if (e.target.matches("input,textarea,select") || e.ctrlKey || e.metaKey || e.altKey) return;
  const b = document.querySelectorAll(".slot-tab")[+e.key - 1]; if (b) show(b.dataset.tab);
});
document.addEventListener("wheel", e => {
  if (!e.target.closest(".hotbar")) return; e.preventDefault();
  const tabs = [...document.querySelectorAll(".slot-tab")]; const i = tabs.findIndex(b => b.dataset.tab === current);
  show(tabs[(i + (e.deltaY > 0 ? 1 : -1) + tabs.length) % tabs.length].dataset.tab);
}, {passive: false});

const SPLASH = ["Forge 1.12.2 !", "100% pixels !", "Aussi en vert !", "Sans creeper !", "Mods à volonté !", "Fait maison !", "Ne pas creuser tout droit !", "Redstone inside !"];
$("splash").textContent = SPLASH[Math.floor(Math.random() * SPLASH.length)];
$("addr").onclick = () => { navigator.clipboard?.writeText("test.du100.ovh"); toast("Copié !", "test.du100.ovh"); };

/* ---------- Statut ---------- */
const LBL = {active: ["En ligne", "c-on", ""], inactive: ["Arrêté", "c-off", "off"], failed: ["En erreur", "c-off", "off"],
             activating: ["Démarrage…", "c-wait", "wait"], deactivating: ["Arrêt…", "c-wait", "wait"]};
let S = {}, lastCpu = null;
function setBar(id, frac, text) { $(id).style.width = Math.max(0, Math.min(100, frac * 100)) + "%"; $(id + "-t").textContent = text; }
async function status() {
  let s; try { s = await api("status"); } catch (e) { return; }
  S = s;
  const [lbl, cls, blk] = LBL[s.state] || [s.state, "c-wait", "wait"];
  const loading = s.state === "active" && !s.ping;
  $("slabel").textContent = loading ? "Chargement…" : lbl;
  $("slabel").className = "label " + (loading ? "c-wait" : cls);
  $("sblock").className = "block " + (loading ? "wait" : blk);
  $("sdesc").textContent = s.state === "active" ? (s.ping ? `${s.ping.online}/${s.ping.max} joueurs · depuis ${fmtUp(s.uptime || 0)}` : "Le monde se charge, patience…") : s.state === "inactive" ? "Clique sur Démarrer pour lancer le serveur" : "";
  $("b-start").disabled = !["inactive", "failed"].includes(s.state);
  $("b-stop").disabled = $("b-restart").disabled = s.state !== "active";
  setBar("m-ram", s.memory && s.ram_max ? s.memory / s.ram_max : 0, s.memory ? `${fmtSize(s.memory)} / ${fmtSize(s.ram_max)}` : "–");
  if (lastCpu && s.cpu_ns != null && s.state === "active") {
    const pct = (s.cpu_ns - lastCpu.ns) / ((s.t - lastCpu.t) * 1e9) / s.cpus;
    setBar("m-cpu", pct, Math.round(pct * 100) + " %");
  } else if (s.state !== "active") setBar("m-cpu", 0, "–");
  lastCpu = {ns: s.cpu_ns, t: s.t};
  setBar("m-disk", s.disk_used / s.disk_total, `${fmtSize(s.disk_used)} / ${fmtSize(s.disk_total)}`);
  $("i-ver").textContent = "Forge " + s.version;
  $("i-players").textContent = s.ping ? `${s.ping.online} / ${s.ping.max}` : "–";
  $("i-mods").textContent = s.mods;
  $("i-up").textContent = s.uptime != null ? fmtUp(s.uptime) : "–";
  $("i-motd").textContent = s.ping ? s.ping.motd : "–";
  const names = s.ping ? s.ping.names : [];
  $("home-online").innerHTML = names.length ? names.map(n => `<div class="item">${head(n)}<div class="main"><div class="t1">${esc(n)}</div></div></div>`).join("")
    : `<div class="empty">${s.ping && s.ping.online ? s.ping.online + " joueur(s) connecté(s)" : "Personne pour l'instant"}</div>`;
}
async function act(a) {
  if (a !== "start" && !await confirmBox(a === "stop" ? "Arrêter le serveur ?" : "Redémarrer le serveur ?",
      "Les joueurs connectés seront déconnectés. Le monde est sauvegardé avant l'arrêt.", a === "stop" ? "Arrêter" : "Redémarrer")) return;
  const r = await api("action", {action: a});
  done(r, {start: "Démarrage !", stop: "Arrêt demandé", restart: "Redémarrage !"}[a], "Ça prend quelques secondes.");
  setTimeout(status, 800);
}
$("b-start").onclick = () => act("start"); $("b-stop").onclick = () => act("stop"); $("b-restart").onclick = () => act("restart");
$("mods-restart").onclick = () => S.state === "active" ? act("restart") : act("start");
$("b-tps").onclick = async () => {
  $("tps").innerHTML = '<span class="spin">◆</span>';
  const r = await api("tps", {});
  if (r.ok) { const c = r.tps >= 19 ? "#55ff55" : r.tps >= 15 ? "#ffaa00" : "#ff5555"; $("tps").innerHTML = `<span style="color:${c}">${r.tps.toFixed(1)} TPS</span> <span style="font-family:var(--tx);font-size:19px">(${r.mspt.toFixed(1)} ms/tick)</span>`; }
  else { $("tps").textContent = ""; toast("TPS", r.error, true); }
};

/* ---------- Console ---------- */
function colorLine(l) {
  const e = esc(l);
  if (/\/(ERROR|FATAL)\]/.test(l)) return `<span class="e">${e}</span>`;
  if (/\/WARN\]/.test(l)) return `<span class="w">${e}</span>`;
  if (/joined the game|left the game/.test(l)) return `<span class="j">${e}</span>`;
  if (/\]: <[^>]+>/.test(l)) return `<span class="m">${e}</span>`;
  if (/\]: \[(Server|Rcon)\]/.test(l)) return `<span class="s">${e}</span>`;
  return `<span class="t">${e}</span>`;
}
let lastLog = "";
async function logs() {
  const big = current === "console";
  let r; try { r = await api("logs?lines=" + (big ? 500 : 14)); } catch (e) { return; }
  const key = (big ? "B" : "S") + r.lines.length + (r.lines[r.lines.length - 1] || "");
  if (key === lastLog) return; lastLog = key;
  const el = big ? $("chat") : $("mini");
  const stick = el.scrollTop + el.clientHeight >= el.scrollHeight - 40;
  el.innerHTML = r.lines.map(colorLine).join("\n");
  if (!big || ($("autoscroll").checked && stick) || el.dataset.first !== "1") { el.scrollTop = el.scrollHeight; el.dataset.first = "1"; }
}
const hist = []; let hi = -1;
async function send(cmd) {
  const r = await api("command", {command: cmd});
  if (!r.ok) toast("Commande", r.error, true);
  setTimeout(logs, 400); setTimeout(logs, 1200);
}
$("cmdf").onsubmit = e => { e.preventDefault(); const v = $("cmd").value.trim(); if (!v) return; hist.unshift(v); hi = -1; $("cmd").value = ""; send(v); };
$("cmd").onkeydown = e => {
  if (e.key === "ArrowUp" && hi < hist.length - 1) { hi++; $("cmd").value = hist[hi]; e.preventDefault(); }
  if (e.key === "ArrowDown") { hi = Math.max(-1, hi - 1); $("cmd").value = hi < 0 ? "" : hist[hi]; e.preventDefault(); }
};
document.querySelectorAll("[data-cmd]").forEach(b => b.onclick = () => send(b.dataset.cmd));
loaders.console = () => { lastLog = ""; logs(); setTimeout(() => $("cmd").focus(), 50); };

/* ---------- Mods ---------- */
let MODS = [];
function renderMods() {
  const q = $("mod-q").value.toLowerCase();
  const list = MODS.filter(m => !q || (m.name + m.file + m.modid).toLowerCase().includes(q));
  $("mods-count").textContent = MODS.filter(m => m.enabled).length + " actifs / " + MODS.length;
  $("mods").innerHTML = list.length ? list.map(m => `
    <div class="item ${m.enabled ? "" : "off"}">
      <div class="ic"><img src="${ICON.mods}" alt=""></div>
      <div class="main">
        <div class="t1">${esc(m.name || m.file.replace(/\.jar(\.disabled)?$/, ""))}${m.version ? `<span class="tag a">${esc(m.version)}</span>` : ""}${m.enabled ? "" : '<span class="tag r">désactivé</span>'}</div>
        <div class="t2" title="${esc(m.description || "")}">${esc(m.description || m.file)}</div>
        <div class="t2">${esc(m.file)} · ${fmtSize(m.size)}${m.authors ? " · " + esc(m.authors) : ""}</div>
      </div>
      <button class="btn sm toggle ${m.client ? "on" : "off"}" data-cl="${esc(m.file)}" title="Envoyé automatiquement aux joueurs par le launcher">${m.client ? "Joueurs : oui" : "Serveur seul"}</button>
      <button class="btn sm" data-tg="${esc(m.file)}">${m.enabled ? "Désactiver" : "Activer"}</button>
      <button class="btn sm red" data-del="${esc(m.file)}">Supprimer</button>
    </div>`).join("") : `<div class="empty">${MODS.length ? "Aucun mod ne correspond" : "Aucun mod installé pour l'instant. Dépose des .jar à gauche !"}</div>`;
  $("mods").querySelectorAll("[data-cl]").forEach(b => b.onclick = async () => { await api("launcher", {toggle_client: b.dataset.cl}); loadMods(); });
  $("mods").querySelectorAll("[data-tg]").forEach(b => b.onclick = async () => { done(await api("mods/toggle", {file: b.dataset.tg}), "Mod modifié", "Redémarre pour appliquer."); loadMods(); });
  $("mods").querySelectorAll("[data-del]").forEach(b => b.onclick = async () => {
    if (!await confirmBox("Supprimer ce mod ?", b.dataset.del, "Supprimer")) return;
    done(await api("mods/delete", {file: b.dataset.del}), "Mod supprimé", b.dataset.del); loadMods();
  });
}
async function loadMods() { const r = await api("mods"); MODS = r.mods || []; renderMods(); }
$("mod-q").oninput = renderMods;
function upload(files) {
  files = [...files].filter(f => f.name.toLowerCase().endsWith(".jar"));
  if (!files.length) return toast("Oups !", "Seuls les fichiers .jar sont acceptés.", true);
  const fd = new FormData(); files.forEach(f => fd.append("files", f));
  const x = new XMLHttpRequest(); x.open("POST", "/panel/api/mods/upload"); x.setRequestHeader("X-Panel", "1");
  $("up").style.display = ""; $("up-t").textContent = `Envoi de ${files.length} fichier(s)…`;
  x.upload.onprogress = e => { if (e.lengthComputable) { const p = e.loaded / e.total; $("up-bar").style.width = p * 100 + "%"; $("up-p").textContent = Math.round(p * 100) + "%"; } };
  x.onload = () => {
    $("up").style.display = "none"; $("up-bar").style.width = 0;
    let r = {}; try { r = JSON.parse(x.responseText); } catch (e) { r = {ok: false, error: "Erreur " + x.status}; }
    if (r.saved && r.saved.length) toast("Mod ajouté !", r.saved.join(", "), false, "mods");
    if (r.refused && r.refused.length) toast("Refusé", r.refused.join(", ") + " (pas un .jar valide)", true);
    if (!r.saved && r.error) toast("Oups !", r.error, true);
    loadMods(); status();
  };
  x.onerror = () => { $("up").style.display = "none"; toast("Oups !", "L'envoi a échoué.", true); };
  x.send(fd);
}
$("modfile").onchange = e => { upload(e.target.files); e.target.value = ""; };
const drop = $("drop");
["dragenter", "dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("hover"); }));
["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("hover"); }));
drop.addEventListener("drop", e => upload(e.dataTransfer.files));
loaders.mods = loadMods;

/* ---------- Joueurs ---------- */
const plRow = (n, extra, btns) => `<div class="item">${head(n)}<div class="main"><div class="t1">${esc(n)}</div>${extra ? `<div class="t2">${esc(extra)}</div>` : ""}</div>${btns}</div>`;
const pBtn = (a, n, label, cls = "") => `<button class="btn sm ${cls}" data-a="${a}" data-n="${esc(n)}">${label}</button>`;
async function playerAct(action, name, reason) {
  const r = await api("players/action", {action, name, reason});
  done(r, "C'est fait !", name || "", false); setTimeout(loadPlayers, 900);
}
async function loadPlayers() {
  const r = await api("players");
  $("pl-count").textContent = `${r.count} / ${r.max}`;
  $("pl-online").innerHTML = r.online.length ? r.online.map(n => plRow(n, r.ops.includes(n) ? "Opérateur" : "", pBtn("kick", n, "Kick", "gold") + pBtn("ban", n, "Ban", "red"))).join("")
    : `<div class="empty">${r.count ? r.count + " joueur(s), noms masqués" : "Personne n'est connecté"}</div>`;
  $("pl-wl").innerHTML = r.whitelist.length ? r.whitelist.map(n => plRow(n, "", pBtn("whitelist_remove", n, "Retirer"))).join("") : '<div class="empty">Liste vide</div>';
  $("pl-ops").innerHTML = r.ops.length ? r.ops.map(n => plRow(n, "", pBtn("deop", n, "Retirer"))).join("") : '<div class="empty">Aucun opérateur</div>';
  $("pl-ban").innerHTML = (r.banned.length || r.banned_ips.length) ? r.banned.map(b => plRow(b.name, b.reason, pBtn("pardon", b.name, "Débannir"))).join("")
    + r.banned_ips.map(b => `<div class="item"><div class="ic"><img src="${ICON.redstone}"></div><div class="main"><div class="t1">IP ${esc(b.ip)}</div><div class="t2">${esc(b.reason)}</div></div>${pBtn("pardon_ip", b.ip, "Débannir")}</div>`).join("")
    : '<div class="empty">Personne n\'est banni</div>';
  const t = $("wl-toggle"); t.textContent = r.whitelist_on ? "Activée" : "Désactivée"; t.className = "btn sm toggle right " + (r.whitelist_on ? "on" : "off");
  t.onclick = () => playerAct(r.whitelist_on ? "whitelist_off" : "whitelist_on", "");
  $("known").innerHTML = r.known.map(n => `<option value="${esc(n)}">`).join("");
  document.querySelectorAll("#p-players [data-a]").forEach(b => b.onclick = async () => {
    const a = b.dataset.a, n = b.dataset.n;
    if (a === "ban" && !await confirmBox("Bannir " + n + " ?", "Il ne pourra plus se connecter.", "Bannir")) return;
    playerAct(a, n, a === "ban" || a === "kick" ? $("pl-reason").value : "");
  });
}
document.querySelectorAll("[data-pa]").forEach(b => b.onclick = async () => {
  const n = $("pl-name").value.trim(); if (!n) return toast("Oups !", "Écris un pseudo d'abord.", true);
  if (b.dataset.pa === "ban" && !await confirmBox("Bannir " + n + " ?", "Il ne pourra plus se connecter.", "Bannir")) return;
  playerAct(b.dataset.pa, n, $("pl-reason").value);
});
loaders.players = loadPlayers;

/* ---------- Réglages ---------- */
const PROP = {
  "motd": ["Message du serveur (MOTD)"], "max-players": ["Joueurs max"], "difficulty": ["Difficulté", {"0": "Paisible", "1": "Facile", "2": "Normal", "3": "Difficile"}],
  "gamemode": ["Mode de jeu", {"0": "Survie", "1": "Créatif", "2": "Aventure", "3": "Spectateur"}], "pvp": ["PvP"], "online-mode": ["Mode en ligne (comptes officiels)"],
  "white-list": ["Whitelist"], "view-distance": ["Distance d'affichage (chunks)"], "spawn-protection": ["Protection du spawn (blocs)"],
  "allow-flight": ["Autoriser le vol (utile avec mods)"], "allow-nether": ["Autoriser le Nether"], "hardcore": ["Hardcore"],
  "spawn-monsters": ["Monstres"], "spawn-animals": ["Animaux"], "spawn-npcs": ["Villageois"], "generate-structures": ["Générer les structures"],
  "enable-command-block": ["Blocs de commande"], "force-gamemode": ["Forcer le mode de jeu"], "level-name": ["Nom du monde (dossier)"],
  "level-seed": ["Graine du monde (nouveau monde)"], "level-type": ["Type de monde", {"DEFAULT": "Normal", "FLAT": "Plat", "LARGEBIOMES": "Grands biomes", "AMPLIFIED": "Amplifié", "BIOMESOP": "Biomes O' Plenty"}],
  "max-world-size": ["Taille max du monde"], "player-idle-timeout": ["Expulsion si inactif (min, 0 = jamais)"], "op-permission-level": ["Niveau des opérateurs (1-4)"],
  "max-tick-time": ["Temps max par tick (ms, -1 = off)"], "server-port": ["Port"], "announce-player-achievements": ["Annoncer les progrès"],
  "enable-query": ["Query"], "enable-rcon": ["RCON"], "snooper-enabled": ["Statistiques Mojang"], "network-compression-threshold": ["Seuil de compression réseau"],
  "resource-pack": ["Pack de ressources (URL)"], "max-build-height": ["Hauteur de construction max"], "generator-settings": ["Réglages du générateur"],
  "prevent-proxy-connections": ["Bloquer les proxys"], "use-native-transport": ["Transport natif Linux"], "server-ip": ["IP d'écoute (vide = toutes)"],
};
const HIDE = new Set(["rcon.password", "rcon.port", "query.port", "resource-pack-sha1"]);
let PROPS = [], changed = {};
function renderProps() {
  const q = $("prop-q").value.toLowerCase();
  const ORDER = Object.keys(PROP), rank = k => { const i = ORDER.indexOf(k); return i < 0 ? 999 : i; };
  const ordered = [...PROPS].sort((a, b) => rank(a.key) - rank(b.key));
  $("props").innerHTML = ordered.filter(p => !HIDE.has(p.key) && (!q || (p.key + (PROP[p.key]?.[0] || "")).toLowerCase().includes(q))).map(p => {
    const [label, opts] = PROP[p.key] || [p.key];
    const v = p.key in changed ? changed[p.key] : p.value; let input;
    if (v === "true" || v === "false") input = `<button class="btn sm toggle ${v === "true" ? "on" : "off"}" data-k="${p.key}" data-bool="${v}">${v === "true" ? "Oui" : "Non"}</button>`;
    else if (opts) input = `<select data-k="${p.key}">${Object.entries(opts).map(([k, l]) => `<option value="${k}" ${k.toLowerCase() === v.toLowerCase() ? "selected" : ""}>${l}</option>`).join("")}${Object.keys(opts).some(k => k.toLowerCase() === v.toLowerCase()) ? "" : `<option selected value="${esc(v)}">${esc(v)}</option>`}</select>`;
    else input = `<input data-k="${p.key}" value="${esc(v)}" ${/^-?\d+$/.test(p.value) ? 'inputmode="numeric"' : ""}>`;
    return `<div class="prop ${p.key in changed ? "changed" : ""}"><div class="k">${esc(label)}<small>${esc(p.key)}</small></div>${input}</div>`;
  }).join("");
  $("props").querySelectorAll("[data-bool]").forEach(b => b.onclick = () => { mark(b.dataset.k, b.dataset.bool === "true" ? "false" : "true"); renderProps(); });
  $("props").querySelectorAll("input[data-k],select[data-k]").forEach(i => i.oninput = () => { mark(i.dataset.k, i.value); i.closest(".prop").classList.add("changed"); });
  $("props-save").disabled = !Object.keys(changed).length;
}
function mark(k, v) { const orig = PROPS.find(p => p.key === k).value; if (v === orig) delete changed[k]; else changed[k] = v; $("props-save").disabled = !Object.keys(changed).length; }
async function loadSettings() {
  const r = await api("properties"); PROPS = r.props; changed = {}; renderProps();
  $("ram").max = Math.max(1, r.ram_total - 1); $("ram").value = r.ram || 4; $("ram-v").textContent = $("ram").value + " Go";
}
$("prop-q").oninput = renderProps;
$("ram").oninput = () => $("ram-v").textContent = $("ram").value + " Go";
$("ram-save").onclick = async () => done(await api("ram", {ram: +$("ram").value}), "Mémoire réglée", $("ram").value + " Go au prochain redémarrage");
$("props-save").onclick = async () => { if (done(await api("properties", {values: changed}), "Réglages enregistrés", "Redémarre le serveur pour appliquer.")) loadSettings(); };
loaders.settings = async () => { await loadSettings(); const l = await api("launcher"); $("news").value = l.news; };
$("news-save").onclick = async () => done(await api("launcher", {news: $("news").value}), "Annonce enregistrée", "Visible dans le launcher.");

/* ---------- Configs ---------- */
let CFGS = [], cfgPath = null, cfgOrig = "";
function renderCfgs() {
  const q = $("cfg-q").value.toLowerCase();
  const l = CFGS.filter(f => !q || f.path.toLowerCase().includes(q));
  $("cfg-files").innerHTML = l.length ? l.map(f => `<button class="file ${f.path === cfgPath ? "on" : ""}" data-p="${esc(f.path)}" title="${esc(f.path)}">${esc(f.path)}</button>`).join("") : '<div class="empty" style="color:#ccc">Aucun fichier</div>';
  $("cfg-files").querySelectorAll("[data-p]").forEach(b => b.onclick = () => openCfg(b.dataset.p));
}
async function openCfg(p) {
  if (cfgPath && $("cfg-text").value !== cfgOrig && !await confirmBox("Modifications non enregistrées", "Les abandonner ?", "Abandonner")) return;
  const r = await api("configs/read?path=" + encodeURIComponent(p)); if (!r.ok) return toast("Oups !", r.error, true);
  cfgPath = p; cfgOrig = r.content; $("cfg-text").value = r.content; $("cfg-text").disabled = false; $("cfg-name").textContent = p; $("cfg-save").disabled = true; renderCfgs();
}
$("cfg-text").oninput = () => $("cfg-save").disabled = $("cfg-text").value === cfgOrig;
async function saveCfg() {
  if (!cfgPath) return;
  if (done(await api("configs/save", {path: cfgPath, content: $("cfg-text").value}), "Fichier enregistré", cfgPath)) { cfgOrig = $("cfg-text").value; $("cfg-save").disabled = true; }
}
$("cfg-save").onclick = saveCfg;
$("cfg-text").onkeydown = e => {
  if ((e.ctrlKey || e.metaKey) && e.key === "s") { e.preventDefault(); saveCfg(); }
  if (e.key === "Tab") { e.preventDefault(); const t = e.target, s = t.selectionStart; t.setRangeText("    ", s, t.selectionEnd, "end"); t.oninput(); }
};
$("cfg-q").oninput = renderCfgs;
loaders.configs = async () => { const r = await api("configs"); CFGS = r.files || []; renderCfgs(); };

/* ---------- Sauvegardes ---------- */
for (let h = 0; h < 24; h++) $("ab-hour").insertAdjacentHTML("beforeend", `<option value="${h}">${String(h).padStart(2, "0")}h00</option>`);
let abOn = false, jobWas = false;
async function loadBackups() {
  const r = await api("backups");
  $("bk-world").textContent = fmtSize(r.world_size); $("bk-free").textContent = fmtSize(r.disk_free);
  $("bk-count").textContent = r.backups.length;
  $("bk-list").innerHTML = r.backups.length ? r.backups.map(b => `
    <div class="item"><div class="ic"><img src="${ICON.backups}" alt=""></div>
     <div class="main"><div class="t1">${fmtDate(b.mtime)}${b.auto ? '<span class="tag g">auto</span>' : ""}</div><div class="t2">${esc(b.name)} · ${fmtSize(b.size)}</div></div>
     <a class="btn sm" href="/panel/api/backups/download/${encodeURIComponent(b.name)}">Télécharger</a>
     <button class="btn sm gold" data-rs="${esc(b.name)}">Restaurer</button>
     <button class="btn sm red" data-rm="${esc(b.name)}">Supprimer</button></div>`).join("") : '<div class="empty">Aucune sauvegarde pour l\'instant</div>';
  $("bk-list").querySelectorAll("[data-rs]").forEach(b => b.onclick = async () => {
    if (S.state !== "inactive") return toast("Serveur allumé", "Arrête d'abord le serveur pour restaurer.", true);
    if (!await confirmBox("Restaurer cette sauvegarde ?", "Le monde, les mods et les configs actuels seront remplacés (une copie est faite avant).", "Restaurer")) return;
    done(await api("backups/restore", {name: b.dataset.rs}), "Restauration lancée", "Patiente un peu…"); pollJob();
  });
  $("bk-list").querySelectorAll("[data-rm]").forEach(b => b.onclick = async () => {
    if (!await confirmBox("Supprimer cette sauvegarde ?", b.dataset.rm, "Supprimer")) return;
    done(await api("backups/delete", {name: b.dataset.rm}), "Sauvegarde supprimée", ""); loadBackups();
  });
  abOn = r.auto.enabled; $("ab-on").textContent = abOn ? "Activée" : "Désactivée"; $("ab-on").className = "btn toggle " + (abOn ? "on" : "off");
  $("ab-hour").value = r.auto.hour; $("ab-keep").value = r.auto.keep;
  showJob(r.job);
}
function showJob(j) {
  $("bk-create").disabled = j.running;
  $("bk-job").innerHTML = j.running ? `<span class="spin">◆</span> ${j.type === "restore" ? "Restauration" : "Sauvegarde"} en cours…` : "";
  if (jobWas && !j.running) { toast(j.ok ? "Terminé !" : "Échec", j.msg, !j.ok, "backups"); loadBackups(); }
  jobWas = j.running;
}
async function pollJob() { const s = await api("status"); showJob(s.job); if (s.job.running) setTimeout(pollJob, 1500); }
$("bk-create").onclick = async () => { if (done(await api("backups/create", {label: $("bk-label").value.trim()}), "Sauvegarde lancée", "Ça peut prendre une minute.")) { $("bk-label").value = ""; jobWas = true; pollJob(); } };
$("ab-on").onclick = () => { abOn = !abOn; $("ab-on").textContent = abOn ? "Activée" : "Désactivée"; $("ab-on").className = "btn toggle " + (abOn ? "on" : "off"); };
$("ab-save").onclick = async () => done(await api("backups/auto", {enabled: abOn, hour: +$("ab-hour").value, keep: +$("ab-keep").value}), "Sauvegarde auto", abOn ? `Tous les jours à ${$("ab-hour").value}h` : "Désactivée");
loaders.backups = loadBackups;

/* ---------- Compte ---------- */
$("pwf").onsubmit = async e => {
  e.preventDefault();
  if ($("pw-new").value !== $("pw-new2").value) return toast("Oups !", "Les deux mots de passe ne correspondent pas.", true);
  if (done(await api("password", {current: $("pw-cur").value, new: $("pw-new").value}), "Mot de passe changé", "Garde-le bien !")) $("pwf").reset();
};
$("copy-mods").onclick = async () => {
  const r = await api("mods"); const txt = (r.mods || []).filter(m => m.enabled).map(m => m.file).join("\n") || "(aucun mod)";
  navigator.clipboard?.writeText(txt); toast("Copié !", (r.mods || []).filter(m => m.enabled).length + " mod(s)");
};

/* ---------- Démarrage ---------- */
status(); logs();
setInterval(status, 3000);
setInterval(() => { if (current === "home" || current === "console") logs(); }, 2000);
setInterval(() => { if (current === "players") loadPlayers(); }, 8000);
const start = location.hash.slice(1); if (start && document.getElementById("p-" + start)) show(start);
