#!/usr/bin/env python3
"""Panel web pour le serveur Minecraft Forge 1.12.2 (servi sous /panel)."""
import glob, json, os, re, shutil, socket, struct, subprocess, tarfile, threading, time, zipfile
from functools import wraps
from flask import Flask, abort, jsonify, redirect, render_template, request, send_file, session
from werkzeug.security import check_password_hash, generate_password_hash
from werkzeug.utils import secure_filename

BASE = os.path.dirname(os.path.abspath(__file__))
CFG_PATH = os.path.join(BASE, "config.json")
SERVER_DIR = "/opt/minecraft/forge-1.12.2"
MODS_DIR = os.path.join(SERVER_DIR, "mods")
CONF_DIR = os.path.join(SERVER_DIR, "config")
BACKUP_DIR = "/opt/minecraft/backups"
LOG = os.path.join(SERVER_DIR, "logs", "latest.log")
PROPS = os.path.join(SERVER_DIR, "server.properties")
START = os.path.join(SERVER_DIR, "start.sh")
SERVICE = "minecraft"
CONF_EXT = (".cfg", ".json", ".toml", ".txt", ".properties", ".conf", ".yml", ".yaml", ".ini", ".zs")

os.makedirs(BACKUP_DIR, exist_ok=True)
_cfg_lock = threading.Lock()

def load_cfg():
    with open(CFG_PATH) as f:
        return json.load(f)

def save_cfg(c):
    with _cfg_lock:
        tmp = CFG_PATH + ".tmp"
        with open(tmp, "w") as f:
            json.dump(c, f, indent=1)
        os.chmod(tmp, 0o600)
        os.replace(tmp, CFG_PATH)

CFG = load_cfg()
CFG.setdefault("auto_backup", {"enabled": False, "hour": 4, "keep": 7, "last": ""})
CFG.setdefault("client_exclude", [])          # mods présents seulement côté serveur
CFG.setdefault("launcher_news", "Bienvenue sur le serveur ! Clique sur JOUER, le launcher s'occupe de tout.")
CFG.setdefault("launcher_repo", "")           # owner/repo GitHub qui publie le launcher
PUBLIC_ADDRESS = "test.du100.ovh"

app = Flask(__name__, static_url_path="/panel/static", static_folder=os.path.join(BASE, "static"))
app.secret_key = CFG["secret_key"]
app.config.update(SESSION_COOKIE_SECURE=True, SESSION_COOKIE_HTTPONLY=True,
                  SESSION_COOKIE_SAMESITE="Strict", SESSION_COOKIE_PATH="/panel",
                  PERMANENT_SESSION_LIFETIME=7 * 24 * 3600, MAX_CONTENT_LENGTH=512 * 1024 * 1024)
_fails = {}

# ---------------------------------------------------------------- utilitaires
def client_ip():
    return request.headers.get("Cf-Connecting-Ip") or request.remote_addr

def login_required(f):
    @wraps(f)
    def w(*a, **k):
        if not session.get("ok"):
            if request.path.startswith("/panel/api/"):
                abort(401)
            return redirect("/panel/login")
        if request.method == "POST" and request.headers.get("X-Panel") != "1":
            abort(403)  # anti-CSRF : seul le JS du panel envoie cet en-tête
        return f(*a, **k)
    return w

def body():
    return request.get_json(silent=True) or {}

def err(msg, code=400):
    return jsonify(ok=False, error=msg), code

def inside(base, rel):
    """Chemin absolu de rel dans base, ou None s'il en sort."""
    p = os.path.realpath(os.path.join(base, rel))
    return p if p.startswith(os.path.realpath(base) + os.sep) else None

def state():
    return subprocess.run(["systemctl", "is-active", SERVICE], capture_output=True, text=True).stdout.strip()

def systemctl(act):
    return subprocess.run(["sudo", "-n", "/usr/bin/systemctl", "--no-block", act, SERVICE],
                          capture_output=True, text=True, timeout=60)

def console(cmd):
    cmd = re.sub(r"[\x00-\x1f\x7f]", "", cmd).strip().lstrip("/")[:256]
    if not cmd:
        return False
    r = subprocess.run(["screen", "-p", "0", "-S", SERVICE, "-X", "stuff",
                        cmd.replace("\\", "\\\\").replace("^", "\\^") + "\r"], capture_output=True)
    return r.returncode == 0

def read_props():
    out = []
    try:
        for line in open(PROPS, encoding="utf-8"):
            line = line.rstrip("\n")
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                out.append((k, v))
    except FileNotFoundError:
        pass
    return out

def human(n):
    for u in ("o", "Ko", "Mo", "Go"):
        if n < 1024:
            return f"{n:.0f} {u}" if u == "o" else f"{n:.1f} {u}"
        n /= 1024
    return f"{n:.1f} To"

def dir_size(p):
    try:
        return int(subprocess.run(["du", "-sb", p], capture_output=True, text=True).stdout.split()[0])
    except Exception:
        return 0

def tail_lines(n):
    try:
        with open(LOG, "rb") as f:
            f.seek(0, 2); size = f.tell(); f.seek(max(0, size - 400_000))
            return f.read().decode("utf-8", "replace").splitlines()[-n:]
    except FileNotFoundError:
        return []

def _varint(n):
    out = b""
    while True:
        b = n & 0x7F; n >>= 7
        out += bytes([b | (0x80 if n else 0)])
        if not n:
            return out

def _read_varint(s):
    n = shift = 0
    while True:
        b = s.recv(1)
        if not b:
            raise IOError("eof")
        n |= (b[0] & 0x7F) << shift; shift += 7
        if not b[0] & 0x80:
            return n

def ping():
    try:
        with socket.create_connection(("127.0.0.1", 25565), timeout=2) as s:
            host = b"127.0.0.1"
            hs = _varint(0) + _varint(340) + _varint(len(host)) + host + struct.pack(">H", 25565) + _varint(1)
            s.sendall(_varint(len(hs)) + hs + b"\x01\x00")
            _read_varint(s); _read_varint(s); ln = _read_varint(s)
            data = b""
            while len(data) < ln:
                c = s.recv(ln - len(data))
                if not c:
                    break
                data += c
            j = json.loads(data.decode("utf-8", "replace"))
            p = j.get("players", {})
            desc = j.get("description", "")
            if isinstance(desc, dict):
                desc = desc.get("text", "")
            return {"online": p.get("online", 0), "max": p.get("max", 0),
                    "names": [x.get("name") for x in p.get("sample", []) or []],
                    "motd": re.sub(r"§.", "", desc),
                    "mods": len(j.get("modinfo", {}).get("modList", []))}
    except Exception:
        return None

def read_ram():
    try:
        t = open(START).read()
        m = re.search(r"-Xmx(\d+)([GM])", t)
        if m:
            return int(m.group(1)) if m.group(2) == "G" else max(1, int(m.group(1)) // 1024)
    except Exception:
        pass
    return None

def total_ram_gb():
    return round(os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES") / 1024 ** 3)

# --------------------------------------------------------------- connexion
@app.route("/panel/login", methods=["GET", "POST"])
def login():
    e = None
    if request.method == "POST":
        ip = client_ip(); n, last = _fails.get(ip, (0, 0))
        if n >= 5 and time.time() - last < 300:
            e = "Trop de tentatives, réessaie dans 5 minutes."
        elif check_password_hash(CFG["password_hash"], request.form.get("password", "")):
            _fails.pop(ip, None); session.clear(); session["ok"] = True; session.permanent = True
            return redirect("/panel")
        else:
            _fails[ip] = (n + 1, time.time()); time.sleep(1)
            e = "Mot de passe incorrect."
    return render_template("login.html", err=e)

@app.route("/panel/logout")
def logout():
    session.clear()
    return redirect("/panel/login")

@app.route("/panel")
@app.route("/panel/")
@login_required
def index():
    return render_template("index.html")

# ------------------------------------------------------------- tableau de bord
@app.route("/panel/api/status")
@login_required
def api_status():
    st = state()
    r = subprocess.run(["systemctl", "show", SERVICE, "-p", "MemoryCurrent", "-p", "CPUUsageNSec",
                        "-p", "ActiveEnterTimestampMonotonic"], capture_output=True, text=True)
    d = dict(l.split("=", 1) for l in r.stdout.strip().splitlines() if "=" in l)
    num = lambda k: int(d[k]) if d.get(k, "").isdigit() else None
    up = None
    if st == "active" and num("ActiveEnterTimestampMonotonic"):
        up = int(time.clock_gettime(time.CLOCK_MONOTONIC) - num("ActiveEnterTimestampMonotonic") / 1e6)
    du = shutil.disk_usage(SERVER_DIR)
    jar = next(iter(glob.glob(os.path.join(SERVER_DIR, "forge-*.jar"))), "")
    ver = re.sub(r"^forge-|\.jar$", "", os.path.basename(jar))
    mods = len([f for f in os.listdir(MODS_DIR) if f.endswith(".jar")]) if os.path.isdir(MODS_DIR) else 0
    return jsonify(state=st, memory=num("MemoryCurrent") if st == "active" else None,
                   cpu_ns=num("CPUUsageNSec"), t=time.time(), cpus=os.cpu_count(),
                   uptime=up, ping=ping() if st == "active" else None,
                   ram_max=(read_ram() or 0) * 1024 ** 3, disk_used=du.used, disk_total=du.total,
                   version=ver, mods=mods, job=JOB)

@app.route("/panel/api/action", methods=["POST"])
@login_required
def api_action():
    act = body().get("action")
    if act not in ("start", "stop", "restart"):
        abort(400)
    r = systemctl(act)
    return jsonify(ok=r.returncode == 0, error=r.stderr.strip())

@app.route("/panel/api/tps", methods=["POST"])
@login_required
def api_tps():
    if state() != "active":
        return err("Le serveur est arrêté.")
    console("forge tps")
    time.sleep(1.5)
    for line in reversed(tail_lines(80)):
        m = re.search(r"Overall\s*:\s*Mean tick time:\s*([\d.,]+)\s*ms\. Mean TPS:\s*([\d.,]+)", line)
        if m:
            return jsonify(ok=True, mspt=float(m.group(1).replace(",", ".")), tps=float(m.group(2).replace(",", ".")))
    return err("Pas de réponse du serveur (il démarre peut-être encore).")

# ------------------------------------------------------------------- console
@app.route("/panel/api/logs")
@login_required
def api_logs():
    return jsonify(lines=tail_lines(min(int(request.args.get("lines", 300)), 2000)))

@app.route("/panel/api/command", methods=["POST"])
@login_required
def api_command():
    if state() != "active":
        return err("Le serveur est arrêté.")
    return jsonify(ok=console(body().get("command", "")))

# ---------------------------------------------------------------------- mods
_meta_cache = {}

def mod_meta(path):
    key = (path, os.path.getmtime(path))
    if key in _meta_cache:
        return _meta_cache[key]
    meta = {}
    try:
        with zipfile.ZipFile(path) as z:
            if "mcmod.info" in z.namelist():
                raw = z.read("mcmod.info").decode("utf-8", "replace")
                raw = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", " ", raw)
                j = json.loads(raw, strict=False)
                lst = j.get("modList", []) if isinstance(j, dict) else j
                if lst:
                    m = lst[0]
                    meta = {k: str(m.get(k, ""))[:300] for k in ("modid", "name", "version", "description", "mcversion")}
                    if isinstance(m.get("authorList"), list):
                        meta["authors"] = ", ".join(map(str, m["authorList"]))[:120]
    except Exception:
        pass
    _meta_cache[key] = meta
    return meta

@app.route("/panel/api/mods")
@login_required
def api_mods():
    os.makedirs(MODS_DIR, exist_ok=True)
    out = []
    for f in sorted(os.listdir(MODS_DIR), key=str.lower):
        p = os.path.join(MODS_DIR, f)
        if not os.path.isfile(p) or not (f.endswith(".jar") or f.endswith(".jar.disabled")):
            continue
        st = os.stat(p)
        out.append(dict(file=f, size=st.st_size, mtime=st.st_mtime, enabled=f.endswith(".jar"),
                        client=f.replace(".jar.disabled", ".jar") not in CFG["client_exclude"], **mod_meta(p)))
    return jsonify(mods=out)

@app.route("/panel/api/mods/upload", methods=["POST"])
@login_required
def api_mods_upload():
    os.makedirs(MODS_DIR, exist_ok=True)
    saved, refused = [], []
    for f in request.files.getlist("files"):
        name = secure_filename(f.filename or "")
        if not name.lower().endswith(".jar"):
            refused.append(f.filename); continue
        dst = os.path.join(MODS_DIR, name)
        tmp = dst + ".upload"
        f.save(tmp)
        if not zipfile.is_zipfile(tmp):
            os.remove(tmp); refused.append(f.filename); continue
        os.replace(tmp, dst)
        saved.append(name)
    return jsonify(ok=bool(saved), saved=saved, refused=refused)

@app.route("/panel/api/mods/toggle", methods=["POST"])
@login_required
def api_mods_toggle():
    p = inside(MODS_DIR, body().get("file", ""))
    if not p or not os.path.isfile(p):
        return err("Mod introuvable.")
    new = p[:-len(".disabled")] if p.endswith(".jar.disabled") else p + ".disabled"
    os.rename(p, new)
    return jsonify(ok=True)

@app.route("/panel/api/mods/delete", methods=["POST"])
@login_required
def api_mods_delete():
    p = inside(MODS_DIR, body().get("file", ""))
    if not p or not os.path.isfile(p):
        return err("Mod introuvable.")
    os.remove(p)
    return jsonify(ok=True)

# ------------------------------------------------------------------ joueurs
def jload(name):
    try:
        return json.load(open(os.path.join(SERVER_DIR, name)))
    except Exception:
        return []

@app.route("/panel/api/players")
@login_required
def api_players():
    p = ping() if state() == "active" else None
    props = dict(read_props())
    return jsonify(online=p["names"] if p else [], count=p["online"] if p else 0, max=p["max"] if p else int(props.get("max-players", 20)),
                   ops=[o.get("name") for o in jload("ops.json")],
                   whitelist=[o.get("name") for o in jload("whitelist.json")],
                   banned=[{"name": o.get("name"), "reason": o.get("reason", "")} for o in jload("banned-players.json")],
                   banned_ips=[{"ip": o.get("ip"), "reason": o.get("reason", "")} for o in jload("banned-ips.json")],
                   known=sorted({o.get("name") for o in jload("usercache.json") if o.get("name")}, key=str.lower),
                   whitelist_on=props.get("white-list") == "true")

PLAYER_CMDS = {"op": "op {n}", "deop": "deop {n}", "whitelist_add": "whitelist add {n}",
               "whitelist_remove": "whitelist remove {n}", "ban": "ban {n} {r}", "pardon": "pardon {n}",
               "kick": "kick {n} {r}", "pardon_ip": "pardon-ip {n}",
               "whitelist_on": "whitelist on", "whitelist_off": "whitelist off",
               "gm_survival": "gamemode survival {n}", "gm_creative": "gamemode creative {n}"}

@app.route("/panel/api/players/action", methods=["POST"])
@login_required
def api_players_action():
    b = body(); act = b.get("action"); name = (b.get("name") or "").strip()
    if act not in PLAYER_CMDS:
        return err("Action inconnue.")
    if "{n}" in PLAYER_CMDS[act]:
        ok_name = re.fullmatch(r"[0-9.]{7,15}", name) if act == "pardon_ip" else re.fullmatch(r"[A-Za-z0-9_]{1,16}", name)
        if not ok_name:
            return err("Pseudo invalide (lettres, chiffres et _ uniquement, 16 max).")
    if state() != "active":
        return err("Le serveur doit être allumé pour ça.")
    reason = re.sub(r"[\x00-\x1f]", "", b.get("reason") or "")[:100]
    console(PLAYER_CMDS[act].format(n=name, r=reason).strip())
    return jsonify(ok=True)

# ---------------------------------------------------------------- réglages
@app.route("/panel/api/properties")
@login_required
def api_props():
    return jsonify(props=[{"key": k, "value": v} for k, v in read_props()],
                   ram=read_ram(), ram_total=total_ram_gb())

@app.route("/panel/api/properties", methods=["POST"])
@login_required
def api_props_save():
    vals = body().get("values", {})
    if not isinstance(vals, dict):
        abort(400)
    lines = open(PROPS, encoding="utf-8").read().splitlines()
    out = []
    for line in lines:
        if line and not line.startswith("#") and "=" in line:
            k = line.split("=", 1)[0]
            if k in vals:
                v = re.sub(r"[\r\n]", "", str(vals[k]))[:500]
                line = f"{k}={v}"
        out.append(line)
    tmp = PROPS + ".tmp"
    open(tmp, "w", encoding="utf-8").write("\n".join(out) + "\n")
    os.replace(tmp, PROPS)
    return jsonify(ok=True)

@app.route("/panel/api/ram", methods=["POST"])
@login_required
def api_ram():
    try:
        g = int(body().get("ram"))
    except Exception:
        return err("Valeur invalide.")
    if not 1 <= g <= max(1, total_ram_gb() - 1):
        return err("Valeur hors limites.")
    t = open(START).read()
    t = re.sub(r"-Xmx\d+[GMgm]", f"-Xmx{g}G", t)
    t = re.sub(r"-Xms\d+[GMgm]", f"-Xms{min(2, g)}G", t)
    open(START, "w").write(t)
    return jsonify(ok=True)

# ---------------------------------------------------------- fichiers config
@app.route("/panel/api/configs")
@login_required
def api_configs():
    out = []
    for root, _, files in os.walk(CONF_DIR):
        for f in files:
            if f.lower().endswith(CONF_EXT):
                p = os.path.join(root, f)
                out.append({"path": os.path.relpath(p, CONF_DIR), "size": os.path.getsize(p)})
    out.sort(key=lambda x: x["path"].lower())
    return jsonify(files=out)

@app.route("/panel/api/configs/read")
@login_required
def api_config_read():
    p = inside(CONF_DIR, request.args.get("path", ""))
    if not p or not os.path.isfile(p):
        return err("Fichier introuvable.")
    if os.path.getsize(p) > 2_000_000:
        return err("Fichier trop gros pour l'éditeur.")
    return jsonify(ok=True, content=open(p, encoding="utf-8", errors="replace").read())

@app.route("/panel/api/configs/save", methods=["POST"])
@login_required
def api_config_save():
    b = body(); p = inside(CONF_DIR, b.get("path", ""))
    if not p or not os.path.isfile(p):
        return err("Fichier introuvable.")
    content = b.get("content", "")
    if not isinstance(content, str) or len(content) > 2_000_000:
        return err("Contenu invalide.")
    if p.endswith(".json"):
        try:
            json.loads(content)
        except ValueError as e:
            return err(f"JSON invalide : {e}")
    tmp = p + ".tmp"
    open(tmp, "w", encoding="utf-8").write(content)
    os.replace(tmp, p)
    return jsonify(ok=True)

# --------------------------------------------------------------- sauvegardes
JOB = {"type": None, "running": False, "msg": "", "ok": None}
_job_lock = threading.Lock()

def run_job(kind, fn, *args):
    with _job_lock:
        if JOB["running"]:
            return False
        JOB.update(type=kind, running=True, msg="En cours…", ok=None)
    def w():
        try:
            JOB["msg"] = fn(*args) or "Terminé."; JOB["ok"] = True
        except Exception as e:
            JOB["msg"] = f"Erreur : {e}"; JOB["ok"] = False
        finally:
            JOB["running"] = False
    threading.Thread(target=w, daemon=True).start()
    return True

def make_backup(label="manuel"):
    world = dict(read_props()).get("level-name", "world")
    running = state() == "active"
    if running:
        console("save-off"); console("save-all flush"); time.sleep(6)
    try:
        name = f"{time.strftime('%Y-%m-%d_%H-%M-%S')}_{secure_filename(label) or 'manuel'}.tar.gz"
        tmp = os.path.join(BACKUP_DIR, "." + name + ".part")
        with tarfile.open(tmp, "w:gz", compresslevel=6) as t:
            for item in (world, "mods", "config", "server.properties", "ops.json", "whitelist.json",
                         "banned-players.json", "banned-ips.json"):
                p = os.path.join(SERVER_DIR, item)
                if os.path.exists(p):
                    t.add(p, arcname=item)
        os.replace(tmp, os.path.join(BACKUP_DIR, name))
    finally:
        if running:
            console("save-on")
    return f"Sauvegarde {name} créée."

def list_backups():
    out = []
    for f in sorted(os.listdir(BACKUP_DIR), reverse=True):
        if f.endswith(".tar.gz") and not f.startswith("."):
            st = os.stat(os.path.join(BACKUP_DIR, f))
            out.append({"name": f, "size": st.st_size, "mtime": st.st_mtime, "auto": "_auto" in f})
    return out

def restore_backup(name):
    src = inside(BACKUP_DIR, name)
    if state() != "inactive":
        raise RuntimeError("arrête le serveur avant de restaurer")
    make_backup("avant-restauration")
    with tarfile.open(src, "r:gz") as t:
        members = t.getmembers()
        for m in members:
            dest = os.path.realpath(os.path.join(SERVER_DIR, m.name))
            if not dest.startswith(SERVER_DIR + os.sep) or m.issym() or m.islnk() or m.isdev():
                raise RuntimeError(f"archive suspecte ({m.name})")
        tops = {m.name.split("/")[0] for m in members}
        for top in tops:
            p = os.path.join(SERVER_DIR, top)
            if os.path.isdir(p):
                shutil.rmtree(p)
            elif os.path.exists(p):
                os.remove(p)
        t.extractall(SERVER_DIR)
    return f"Sauvegarde {name} restaurée (une copie de l'état précédent a été faite)."

def prune_auto(keep):
    autos = [b for b in list_backups() if b["auto"]]
    for b in autos[keep:]:
        os.remove(os.path.join(BACKUP_DIR, b["name"]))

def auto_backup_loop():
    while True:
        time.sleep(60)
        try:
            ab = CFG["auto_backup"]; today = time.strftime("%Y-%m-%d")
            if ab.get("enabled") and time.localtime().tm_hour == int(ab.get("hour", 4)) and ab.get("last") != today:
                ab["last"] = today; save_cfg(CFG)
                if run_job("backup", make_backup, "auto"):
                    while JOB["running"]:
                        time.sleep(5)
                    prune_auto(int(ab.get("keep", 7)))
        except Exception:
            pass

@app.route("/panel/api/backups")
@login_required
def api_backups():
    world = dict(read_props()).get("level-name", "world")
    du = shutil.disk_usage(BACKUP_DIR)
    return jsonify(backups=list_backups(), job=JOB, auto=CFG["auto_backup"],
                   world_size=dir_size(os.path.join(SERVER_DIR, world)), disk_free=du.free)

@app.route("/panel/api/backups/create", methods=["POST"])
@login_required
def api_backup_create():
    if not run_job("backup", make_backup, body().get("label") or "manuel"):
        return err("Une opération est déjà en cours.")
    return jsonify(ok=True)

@app.route("/panel/api/backups/restore", methods=["POST"])
@login_required
def api_backup_restore():
    name = body().get("name", "")
    p = inside(BACKUP_DIR, name)
    if not p or not os.path.isfile(p):
        return err("Sauvegarde introuvable.")
    if state() != "inactive":
        return err("Arrête d'abord le serveur.")
    if not run_job("restore", restore_backup, name):
        return err("Une opération est déjà en cours.")
    return jsonify(ok=True)

@app.route("/panel/api/backups/delete", methods=["POST"])
@login_required
def api_backup_delete():
    p = inside(BACKUP_DIR, body().get("name", ""))
    if not p or not os.path.isfile(p):
        return err("Sauvegarde introuvable.")
    os.remove(p)
    return jsonify(ok=True)

@app.route("/panel/api/backups/download/<path:name>")
@login_required
def api_backup_download(name):
    p = inside(BACKUP_DIR, name)
    if not p or not os.path.isfile(p):
        abort(404)
    return send_file(p, as_attachment=True, download_name=os.path.basename(p))

@app.route("/panel/api/backups/auto", methods=["POST"])
@login_required
def api_backup_auto():
    b = body()
    try:
        CFG["auto_backup"].update(enabled=bool(b.get("enabled")),
                                  hour=max(0, min(23, int(b.get("hour", 4)))),
                                  keep=max(1, min(60, int(b.get("keep", 7)))))
    except (TypeError, ValueError):
        return err("Valeurs invalides.")
    save_cfg(CFG)
    return jsonify(ok=True)

# ------------------------------------------------------------------- compte
@app.route("/panel/api/password", methods=["POST"])
@login_required
def api_password():
    b = body()
    if not check_password_hash(CFG["password_hash"], b.get("current", "")):
        return err("Mot de passe actuel incorrect.")
    new = b.get("new", "")
    if len(new) < 8:
        return err("Le nouveau mot de passe doit faire au moins 8 caractères.")
    CFG["password_hash"] = generate_password_hash(new)
    save_cfg(CFG)
    return jsonify(ok=True)

# ------------------------------------------------------- pages publiques
_sha_cache = {}

def sha1_of(path):
    import hashlib
    key = (path, os.path.getmtime(path), os.path.getsize(path))
    if key not in _sha_cache:
        h = hashlib.sha1()
        with open(path, "rb") as f:
            for chunk in iter(lambda: f.read(1 << 20), b""):
                h.update(chunk)
        _sha_cache[key] = h.hexdigest()
    return _sha_cache[key]

def forge_version():
    jar = next(iter(glob.glob(os.path.join(SERVER_DIR, "forge-*.jar"))), "")
    m = re.match(r"forge-([\d.]+)-([\d.]+)\.jar$", os.path.basename(jar))
    return (m.group(1), m.group(2)) if m else ("1.12.2", "14.23.5.2860")

_pub = {"t": 0, "v": None}

@app.route("/api/public/status")
def public_status():
    if time.time() - _pub["t"] > 10:
        st = state(); p = ping() if st == "active" else None
        _pub.update(t=time.time(), v={"online": bool(p), "players": p["online"] if p else 0, "max": p["max"] if p else 0,
                                      "names": p["names"] if p else [], "motd": p["motd"] if p else ""})
    r = jsonify(_pub["v"]); r.headers["Cache-Control"] = "no-store"; r.headers["Access-Control-Allow-Origin"] = "*"
    return r

@app.route("/launcher/manifest.json")
def launcher_manifest():
    mc, forge = forge_version()
    mods = []
    if os.path.isdir(MODS_DIR):
        for f in sorted(os.listdir(MODS_DIR), key=str.lower):
            p = os.path.join(MODS_DIR, f)
            if f.endswith(".jar") and os.path.isfile(p) and f not in CFG["client_exclude"]:
                mods.append({"file": f, "sha1": sha1_of(p), "size": os.path.getsize(p),
                             "url": f"https://{PUBLIC_ADDRESS}/launcher/mods/{f}"})
    r = jsonify(name="Du100", address=PUBLIC_ADDRESS, minecraft=mc, forge=forge, mods=mods,
                news=CFG["launcher_news"], generated=int(time.time()))
    r.headers["Cache-Control"] = "no-store"
    return r

@app.route("/launcher/mods/<path:name>")
def launcher_mod(name):
    p = inside(MODS_DIR, name)
    if not p or not p.endswith(".jar") or not os.path.isfile(p) or os.path.basename(p) in CFG["client_exclude"]:
        abort(404)
    return send_file(p, as_attachment=True, download_name=os.path.basename(p), mimetype="application/java-archive")

ASSETS = {"windows": "Du100-Launcher-Setup.exe", "mac": "Du100-Launcher.dmg", "linux": "Du100-Launcher.AppImage", "deb": "Du100-Launcher.deb"}

_rel = {"t": 0, "assets": {}}

def release_assets():
    """Liens directs des fichiers de la dernière release (cache 10 min) : évite le détour par
    github.com/…/releases/latest/download, qui renvoie parfois une erreur 500."""
    if time.time() - _rel["t"] > 600:
        import urllib.request
        try:
            req = urllib.request.Request(f"https://api.github.com/repos/{CFG['launcher_repo']}/releases/latest",
                                         headers={"Accept": "application/vnd.github+json", "User-Agent": "du100-panel"})
            with urllib.request.urlopen(req, timeout=8) as r:
                data = json.load(r)
            _rel.update(t=time.time(), assets={a["name"]: a["browser_download_url"] for a in data.get("assets", [])})
        except Exception:
            _rel["t"] = time.time() - 540  # réessaie dans 1 min
    return _rel["assets"]

_cdn = {}

class _NoRedirect(__import__("urllib.request").request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None

def cdn_url(url):
    """Adresse finale sur le CDN de GitHub (valable un moment, gardée 2 min). En cas d'échec : l'URL d'origine."""
    hit = _cdn.get(url)
    if hit and time.time() - hit[0] < 120:
        return hit[1]
    import urllib.request, urllib.error
    try:
        opener = urllib.request.build_opener(_NoRedirect)
        opener.open(urllib.request.Request(url, method="HEAD", headers={"User-Agent": "du100-panel"}), timeout=8)
    except urllib.error.HTTPError as e:
        loc = e.headers.get("Location", "")
        if e.code in (301, 302, 303, 307, 308) and loc.startswith("https://"):
            _cdn[url] = (time.time(), loc)
            return loc
    except Exception:
        pass
    return url

@app.route("/download/<osname>")
def download(osname):
    if osname not in ASSETS or not CFG.get("launcher_repo"):
        abort(404)
    name = ASSETS[osname]
    url = release_assets().get(name) or f"https://github.com/{CFG['launcher_repo']}/releases/latest/download/{name}"
    r = redirect(cdn_url(url))
    r.headers["Cache-Control"] = "no-store"
    return r

@app.route("/")
def home():
    return render_template("home.html", repo=CFG.get("launcher_repo", ""), address=PUBLIC_ADDRESS)

# réglages launcher dans le panel
@app.route("/panel/api/launcher")
@login_required
def api_launcher():
    return jsonify(news=CFG["launcher_news"], client_exclude=CFG["client_exclude"], repo=CFG.get("launcher_repo", ""))

@app.route("/panel/api/launcher", methods=["POST"])
@login_required
def api_launcher_save():
    b = body()
    if "news" in b:
        CFG["launcher_news"] = str(b["news"])[:2000]
    if "toggle_client" in b:
        f = secure_filename(str(b["toggle_client"]).replace(".jar.disabled", ".jar"))
        ex = set(CFG["client_exclude"]); ex.symmetric_difference_update({f}); CFG["client_exclude"] = sorted(ex)
    save_cfg(CFG)
    return jsonify(ok=True, client_exclude=CFG["client_exclude"])

if __name__ == "__main__":
    threading.Thread(target=auto_backup_loop, daemon=True).start()
    from waitress import serve
    serve(app, host="127.0.0.1", port=8080, threads=8, max_request_body_size=512 * 1024 * 1024)
