# Développement

## Launcher

Prérequis : **Node.js 22**.

```bash
cd launcher
npm install
npm start                 # ouvre le launcher
DU100_DEMO=1 npm start    # faux profil, pour tester l'interface sans compte
npm test                  # tests du cœur
DU100_DEBUG=1 npm start   # journal aussi dans le terminal
```

### Organisation

```
launcher/
├── src/
│   ├── main.js          processus principal : fenêtre, compte Microsoft, IPC, mises à jour
│   ├── preload.js       pont sécurisé page ↔ processus principal
│   ├── core/            logique testable sans Electron
│   │   ├── game.js      pipeline du bouton JOUER
│   │   ├── java.js      Java 8 officiel Mojang
│   │   ├── mods.js      synchronisation des mods
│   │   ├── server.js    résolution SRV + ping (statut, joueurs)
│   │   ├── instance.js  servers.dat, options.txt
│   │   └── util.js      téléchargements vérifiés, pool, journal
│   └── ui/              interface (HTML/CSS/JS, paysage pixel généré, polices OFL)
├── test/core.test.js
└── build/icon.png
```

Sécurité de la fenêtre : `contextIsolation`, `sandbox`, pas de `nodeIntegration`, CSP stricte, navigation bloquée, liens externes ouverts dans le navigateur. Les jetons Microsoft sont masqués dans les journaux.

### Construire les installateurs en local

```bash
npm run dist:win     # Du100-Launcher-Setup.exe
npm run dist:mac     # Du100-Launcher.dmg (universel Intel + Apple Silicon, à faire sur un Mac)
npm run dist:linux   # Du100-Launcher.AppImage + .deb
```

## Publier une version

1. Ouvre une PR, la CI lance les tests puis construit les 3 systèmes (artefacts téléchargeables dans l'onglet *Actions*).
2. Merge dans `main`.
3. Tag la version :
   ```bash
   git tag v1.1.0 && git push origin v1.1.0
   ```
4. La CI construit et crée la release **Du100 Launcher v1.1.0** avec `Du100-Launcher-Setup.exe`, `.dmg`, `.AppImage`, `.deb` et les fichiers `latest*.yml`.

Les noms de fichiers ne changent pas d'une version à l'autre : les liens `releases/latest/download/…` du site pointent toujours vers la dernière. Les launchers **Windows et Linux (AppImage)** se mettent à jour tout seuls (electron-updater). Sur macOS, il faut retélécharger (l'auto-update Mac exige une app signée).

## Site et panel

Le code est dans `server/panel/` (Flask + waitress). Voir [server/README.md](../server/README.md) pour l'installation.
