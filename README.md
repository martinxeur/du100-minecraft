<div align="center">

# ⛏️ Du100

**Serveur Minecraft moddé (Forge 1.12.2) : site, launcher et panel d'administration**

[![Launcher](https://github.com/martinxeur/du100-minecraft/actions/workflows/launcher.yml/badge.svg)](https://github.com/martinxeur/du100-minecraft/actions/workflows/launcher.yml)
[![Release](https://img.shields.io/github/v/release/martinxeur/du100-minecraft?label=launcher&color=43a82b)](https://github.com/martinxeur/du100-minecraft/releases/latest)
![Plateformes](https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-555)
![Licence](https://img.shields.io/badge/licence-MIT-blue)

<img src="docs/images/launcher-accueil.png" width="820" alt="Le Du100 Launcher">

**[🌐 test.du100.ovh](https://test.du100.ovh)** · **[⬇️ Télécharger le launcher](https://github.com/martinxeur/du100-minecraft/releases/latest)** · **[📖 Docs](docs/)**

</div>

---

## Pour les joueurs : 3 étapes

1. **Télécharge** le launcher sur [test.du100.ovh](https://test.du100.ovh) (Windows, macOS ou Linux).
2. **Connecte-toi** avec ton compte Microsoft (il faut posséder Minecraft Java Edition).
3. Clique sur **JOUER**.

Le launcher s'occupe de tout :

| Au premier lancement | À chaque clic sur JOUER |
|---|---|
| Installe **Java 8** (la version officielle de Mojang) | Récupère la liste des mods du serveur |
| Installe **Minecraft 1.12.2** et **Forge 14.23.5.2860** | Télécharge les mods **manquants ou mis à jour** (vérifiés par SHA-1) |
| Met le jeu en **français** | Retire les mods que le serveur n'utilise plus |
| Ajoute le serveur à la liste multijoueur | Lance le jeu **directement sur le serveur** |

➡️ Guide complet, problèmes courants (SmartScreen, macOS, Rosetta…) : **[docs/joueurs.md](docs/joueurs.md)**

## Ce que contient ce dépôt

| Dossier | Contenu |
|---|---|
| [`launcher/`](launcher/) | Le **Du100 Launcher** (Electron) : connexion Microsoft, installation de Java, Forge et des mods, lancement direct |
| [`server/panel/`](server/panel/) | Le **site public** (page d'accueil + bouton de téléchargement) et le **panel admin** façon Minecraft |
| [`server/`](server/) | Services systemd, script de démarrage, exemple de config Cloudflare Tunnel |
| [`docs/`](docs/) | Documentation joueurs, admin, architecture, développement |

## Aperçu

<table>
<tr>
<td><img src="docs/images/launcher-connexion.png" alt="Connexion Microsoft"><br><sub>Connexion avec un compte Microsoft</sub></td>
<td><img src="docs/images/launcher-installation.png" alt="Installation automatique"><br><sub>Installation et mise à jour automatiques</sub></td>
</tr>
<tr>
<td><img src="docs/images/launcher-mods.png" alt="Mods"><br><sub>Les mods du serveur, synchronisés</sub></td>
<td><img src="docs/images/launcher-reglages.png" alt="Réglages"><br><sub>RAM, comportement, dépannage</sub></td>
</tr>
<tr>
<td><img src="docs/images/site.png" alt="Site"><br><sub>Le site, avec le bouton de téléchargement</sub></td>
<td><img src="docs/images/panel-mods.png" alt="Panel"><br><sub>Le panel admin : ajouter un mod = le pousser aux joueurs</sub></td>
</tr>
</table>

## Comment ça marche

```mermaid
flowchart LR
  J[Joueur] -->|télécharge| GH[GitHub Releases]
  J -->|ouvre| L[Du100 Launcher]
  L -->|connexion| MS[Microsoft / Xbox Live]
  L -->|liste des mods| SITE[test.du100.ovh]
  L -->|Java, Minecraft, Forge| MOJ[Mojang / Forge]
  L -->|lance le jeu| MC[Minecraft 1.12.2 + Forge]
  MC -->|SRV test.du100.ovh| P[playit.gg]
  P --> SRV[(Serveur Forge)]
  SITE -. Cloudflare Tunnel .-> PANEL[Site + panel]
  PANEL --- SRV
```

Détails : **[docs/architecture.md](docs/architecture.md)**

## Pour les admins

- **Ajouter un mod pour tout le monde** : panel → onglet *Mods* → glisser le `.jar` → *Redémarrer*. Au prochain clic sur JOUER, chaque joueur le reçoit.
- **Mod uniquement serveur** : bouton *Joueurs : oui / Serveur seul* sur la ligne du mod.
- **Annonce dans le launcher** : panel → *Réglages* → *Annonce du launcher*.

➡️ **[docs/admin.md](docs/admin.md)**

## Développement

```bash
cd launcher
npm install
npm start          # lance le launcher
npm test           # tests du cœur (synchro des mods, SRV, liste des serveurs)
```

Une nouvelle version du launcher se publie en poussant un tag `vX.Y.Z` : la CI construit Windows, macOS et Linux et crée la release. Les launchers Windows et Linux se mettent à jour tout seuls.

➡️ **[docs/developpement.md](docs/developpement.md)**

---

<sub>Du100 n'est pas affilié à Mojang ni à Microsoft. Minecraft est une marque de Mojang Synergies AB. Polices Press Start 2P et VT323 sous licence SIL OFL.</sub>
