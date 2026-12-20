# Architecture

```mermaid
flowchart TB
  subgraph Internet
    J[Joueur]
    GH[GitHub Releases<br/>installateurs]
    MS[Microsoft / Xbox Live]
    MJ[Mojang + Forge<br/>Java, jeu, bibliothèques]
    CF[Cloudflare<br/>test.du100.ovh]
    PG[playit.gg<br/>tunnel du jeu]
  end
  subgraph Serveur[Serveur Debian]
    CFD[cloudflared] --> WEB[Panel Flask :8080<br/>site + manifest + admin]
    PA[agent playit] --> MC[(Forge 1.12.2 :25565)]
    WEB -->|systemctl / screen| MC
  end
  J --> L[Du100 Launcher]
  L --> MS & MJ
  L -->|manifest.json + mods| CF --> CFD
  L -->|Minecraft| PG --> PA
  J -->|télécharge| GH
```

## Les deux tunnels

Aucun port n'est ouvert sur la box :

| Trafic | Passe par | Pourquoi |
|---|---|---|
| Web : site, panel, manifest et mods (`https://test.du100.ovh`) | **Cloudflare Tunnel** (`cloudflared`) | HTTPS gratuit, protection Cloudflare |
| Jeu Minecraft (TCP) | **playit.gg** | Cloudflare gratuit ne transporte pas le TCP brut d'un jeu |

Pour que les joueurs tapent quand même `test.du100.ovh` dans Minecraft, un enregistrement DNS **SRV** `_minecraft._tcp.test.du100.ovh` pointe vers l'adresse playit (`stalling-helmet.tun.ply.gg:39812`). Minecraft lit le SRV avant l'adresse normale, donc le site et le jeu partagent le même nom.

> playit coupe les connexions dont la poignée de main n'annonce pas son propre nom d'hôte. Minecraft 1.12.2 envoie la **cible** du SRV, donc ça marche. Le launcher résout lui-même le SRV (DNS du système, puis DNS-over-HTTPS en secours) et lance le jeu avec `--server <cible> --port <port>`.

## Le manifest des mods

`GET https://test.du100.ovh/launcher/manifest.json` (public) :

```json
{
  "name": "Du100", "address": "test.du100.ovh",
  "minecraft": "1.12.2", "forge": "14.23.5.2860",
  "news": "Bienvenue !",
  "mods": [{ "file": "OpenComputers-….jar", "sha1": "…", "size": 16641399, "url": "https://test.du100.ovh/launcher/mods/OpenComputers-….jar" }]
}
```

- Liste générée à la volée depuis `mods/` du serveur (seulement les `.jar` actifs, hors mods marqués *Serveur seul*). SHA-1 mis en cache.
- La version de Forge est lue dans le nom du jar serveur : mettre à jour Forge côté serveur met à jour les joueurs.

## Ce que fait le bouton JOUER

| Étape | Module | Détail |
|---|---|---|
| 1. Manifest | `core/game.js` | Version de Minecraft/Forge, liste des mods |
| 2. Java 8 | `core/java.js` | Runtime officiel Mojang `jre-legacy`, fichier par fichier, vérifié en SHA-1. Mac ARM et Windows ARM : build x64 (LWJGL 2 n'existe pas en ARM) |
| 3. Forge | `core/game.js` | Installateur depuis `maven.minecraftforge.net`, vérifié en SHA-1 |
| 4. Mods | `core/mods.js` | Télécharge les manquants/modifiés, retire ceux en trop |
| 5. Instance | `core/instance.js` | `servers.dat` (serveur en tête de liste), `options.txt` en français au premier lancement |
| 6. Lancement | [minecraft-launcher-core](https://github.com/Pierce01/MinecraftLauncher-core) | Jeu, bibliothèques, assets, ForgeWrapper, connexion directe |

La connexion Microsoft utilise [msmc](https://github.com/Hanro50/MSMC) : fenêtre officielle Microsoft, vérification que le compte possède le jeu. Seul le jeton de rafraîchissement est stocké, chiffré avec `safeStorage` (trousseau du système).

## Fichiers côté serveur

| Chemin | Rôle |
|---|---|
| `/opt/minecraft/forge-1.12.2/` | Le serveur Forge (`start.sh`, `mods/`, `config/`, `world/`) |
| `/opt/minecraft/panel/` | Site + panel (`app.py`, `config.json` = secrets, **hors Git**) |
| `/opt/minecraft/backups/` | Sauvegardes `.tar.gz` |
| `/etc/cloudflared/config.yml` | Tunnel Cloudflare (voir `server/cloudflared/config.example.yml`) |
| Services systemd | `minecraft`, `minecraft-panel`, `cloudflared`, `playit` |
