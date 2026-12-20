# Côté serveur

Testé sur **Debian 12** (conteneur Proxmox), 3 cœurs, 8 Go de RAM.

## 1. Serveur Forge

```bash
apt install temurin-8-jre screen        # dépôt Adoptium
useradd -r -m -d /opt/minecraft -s /bin/bash minecraft
mkdir -p /opt/minecraft/forge-1.12.2 && cd /opt/minecraft/forge-1.12.2
wget https://maven.minecraftforge.net/net/minecraftforge/forge/1.12.2-14.23.5.2860/forge-1.12.2-14.23.5.2860-installer.jar
java -jar forge-1.12.2-14.23.5.2860-installer.jar --installServer
echo eula=true > eula.txt
cp /chemin/du/depot/server/start.sh . && chmod +x start.sh
chown -R minecraft:minecraft /opt/minecraft
```

## 2. Panel + site

```bash
apt install python3-flask python3-waitress sudo
cp -r server/panel /opt/minecraft/panel
python3 /opt/minecraft/panel/init_config.py      # affiche le mot de passe du panel
chown -R minecraft:minecraft /opt/minecraft/panel
cp server/systemd/*.service /etc/systemd/system/
install -m 440 server/systemd/sudoers-minecraft-panel /etc/sudoers.d/minecraft-panel
systemctl daemon-reload && systemctl enable --now minecraft minecraft-panel
```

Dans `config.json`, mets `"launcher_repo": "martinxeur/du100-minecraft"` pour activer le bouton de téléchargement.

## 3. Tunnels (aucun port ouvert)

- **Web** : Cloudflare Tunnel (`cloudflared tunnel create …`, puis `server/cloudflared/config.example.yml`).
- **Jeu** : agent [playit.gg](https://playit.gg), tunnel *Minecraft Java* vers `127.0.0.1:25565`, puis un enregistrement DNS **SRV** `_minecraft._tcp.<domaine>` → adresse et port playit. Détails dans [docs/architecture.md](../docs/architecture.md).
