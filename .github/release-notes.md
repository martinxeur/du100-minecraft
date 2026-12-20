<div align="center">

<img src="https://raw.githubusercontent.com/martinxeur/du100-minecraft/main/docs/images/launcher-accueil.png" width="720" alt="Du100 Launcher">

### Le launcher officiel du serveur Du100 : télécharge, connecte-toi, clique sur JOUER.

</div>

## ⬇️ Télécharger

| Système | Fichier |
|---|---|
| 🪟 **Windows** 10 / 11 | [**Du100-Launcher-Setup.exe**](https://github.com/martinxeur/du100-minecraft/releases/latest/download/Du100-Launcher-Setup.exe) |
| 🍎 **macOS** (Intel et Apple Silicon) | [**Du100-Launcher.dmg**](https://github.com/martinxeur/du100-minecraft/releases/latest/download/Du100-Launcher.dmg) |
| 🐧 **Linux** (toutes distributions) | [**Du100-Launcher.AppImage**](https://github.com/martinxeur/du100-minecraft/releases/latest/download/Du100-Launcher.AppImage) |
| 🐧 **Debian / Ubuntu** | [**Du100-Launcher.deb**](https://github.com/martinxeur/du100-minecraft/releases/latest/download/Du100-Launcher.deb) |

Ou plus simple : va sur **[test.du100.ovh](https://test.du100.ovh)**, le bouton choisit la bonne version pour toi.

## ✨ Ce que fait le launcher

- 🔐 **Connexion Microsoft** sur la page officielle de Microsoft, avec vérification que tu possèdes Minecraft Java Edition.
- ☕ **Java 8** installé tout seul (la version officielle de Mojang).
- 🧱 **Minecraft 1.12.2 + Forge 14.23.5.2860** installés au premier lancement.
- 📦 **Mods synchronisés à chaque clic sur JOUER** : ceux qui manquent ou qui ont changé sont téléchargés (vérifiés par SHA-1), ceux que le serveur n'utilise plus sont retirés.
- 🎯 **Connexion directe au serveur** : le jeu s'ouvre et te met tout de suite sur Du100.
- 🇫🇷 Jeu en **français** dès le premier lancement, serveur ajouté à ta liste Multijoueur.
- ⚙️ Réglage de la **RAM**, bouton **Réparer l'installation**, accès aux journaux.
- 🔄 **Mises à jour automatiques** du launcher sur Windows et Linux (AppImage).

## ⚠️ Premier lancement

- **Windows** : si SmartScreen affiche « Windows a protégé votre ordinateur », clique sur **Informations complémentaires → Exécuter quand même** (le launcher n'est pas signé avec un certificat payant).
- **macOS** : fais **clic droit → Ouvrir** la première fois. Si macOS dit que l'appli est endommagée : `xattr -cr "/Applications/Du100 Launcher.app"`. Sur Mac M1/M2/M3, Minecraft 1.12.2 a besoin de **Rosetta** : `softwareupdate --install-rosetta --agree-to-license`.
- **Linux (AppImage)** : `chmod +x Du100-Launcher.AppImage` puis lance-la.

Le premier lancement télécharge environ 500 Mo (Java, jeu, sons, mods) : compte quelques minutes. Ensuite, ça démarre en quelques secondes.

📖 Guide complet et dépannage : [docs/joueurs.md](https://github.com/martinxeur/du100-minecraft/blob/main/docs/joueurs.md)


