#!/usr/bin/env python3
"""Crée config.json pour le panel : mot de passe aléatoire (affiché une seule fois) et clé de session."""
import json, os, secrets, sys
from werkzeug.security import generate_password_hash

path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "config.json")
if os.path.exists(path) and "--force" not in sys.argv:
    sys.exit("config.json existe déjà (ajoute --force pour le recréer).")
pw = secrets.token_urlsafe(12)
cfg = {"password_hash": generate_password_hash(pw), "secret_key": secrets.token_hex(32),
       "auto_backup": {"enabled": True, "hour": 4, "keep": 7, "last": ""},
       "client_exclude": [], "launcher_news": "Bienvenue sur le serveur !", "launcher_repo": ""}
with open(path, "w") as f:
    json.dump(cfg, f, indent=1)
os.chmod(path, 0o600)
print(f"Mot de passe du panel : {pw}")
