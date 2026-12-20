# Jouer sur Du100

## Ce qu'il te faut

- Un compte **Microsoft qui possède Minecraft Java Edition** (pas Bedrock, pas la démo).
- Windows 10/11, macOS 11+ (Intel ou Apple Silicon) ou Linux 64 bits.
- Environ **1,5 Go d'espace libre** et 4 Go de RAM minimum (8 Go conseillés).

## 1. Télécharger

Va sur **[test.du100.ovh](https://test.du100.ovh)** et clique sur **Télécharger le launcher** : le site détecte ton système.

<img src="images/site.png" width="700" alt="Le site">

Liens directs : [Windows](https://github.com/martinxeur/du100-minecraft/releases/latest/download/Du100-Launcher-Setup.exe) · [macOS](https://github.com/martinxeur/du100-minecraft/releases/latest/download/Du100-Launcher.dmg) · [Linux AppImage](https://github.com/martinxeur/du100-minecraft/releases/latest/download/Du100-Launcher.AppImage) · [Linux .deb](https://github.com/martinxeur/du100-minecraft/releases/latest/download/Du100-Launcher.deb)

## 2. Installer

### Windows
Double-clique sur `Du100-Launcher-Setup.exe`. Si Windows affiche **« Windows a protégé votre ordinateur »** (SmartScreen), clique sur **Informations complémentaires → Exécuter quand même**. Ce message apparaît pour toutes les applis non signées par un certificat payant, ce n'est pas un virus.

### macOS
Ouvre le `.dmg` et glisse **Du100 Launcher** dans **Applications**. Au premier lancement, macOS bloque les applis non signées :
- fais **clic droit → Ouvrir** sur l'appli, puis **Ouvrir** ;
- si macOS dit que l'appli est « endommagée », ouvre le Terminal et tape :
  ```bash
  xattr -cr "/Applications/Du100 Launcher.app"
  ```

**Mac Apple Silicon (M1, M2, M3…)** : Minecraft 1.12.2 tourne via **Rosetta**. Si le launcher te le demande, tape dans le Terminal :
```bash
softwareupdate --install-rosetta --agree-to-license
```

### Linux
- **AppImage** : rends-la exécutable puis lance-la :
  ```bash
  chmod +x Du100-Launcher.AppImage && ./Du100-Launcher.AppImage
  ```
- **Debian/Ubuntu** :
  ```bash
  sudo apt install ./Du100-Launcher.deb
  ```

## 3. Se connecter

<img src="images/launcher-connexion.png" width="700" alt="Connexion">

Clique sur **Se connecter avec Microsoft**. Une fenêtre officielle de Microsoft s'ouvre : c'est là que tu tapes ton mot de passe, le launcher ne le voit jamais. Le launcher vérifie ensuite que ton compte possède bien Minecraft Java.

Ta session est retenue (chiffrée par ton système) : pas besoin de te reconnecter à chaque fois.

## 4. JOUER

<img src="images/launcher-installation.png" width="700" alt="Installation">

Le premier lancement télécharge environ 500 Mo (Java, Minecraft, Forge, sons et textures, mods) : compte quelques minutes. Les fois suivantes, le launcher vérifie juste que tes mods sont à jour et lance le jeu en quelques secondes.

Le jeu s'ouvre **directement sur le serveur**. Il est aussi dans ta liste **Multijoueur** sous le nom *Du100*.

## Réglages

<img src="images/launcher-reglages.png" width="700" alt="Réglages">

- **Mémoire** : 4 à 6 Go pour un pack moddé, sans dépasser la moitié de la RAM de ton PC.
- **Quand le jeu démarre** : cacher le launcher (par défaut), le laisser ouvert, ou le fermer.
- **Réparer l'installation** : retélécharge Java, Minecraft et Forge. Tes mondes solo, captures et réglages sont gardés.

## Où sont mes fichiers ?

| Système | Dossier |
|---|---|
| Windows | `%APPDATA%\Du100` |
| macOS | `~/Library/Application Support/Du100` |
| Linux | `~/.config/du100-launcher` |

Dedans : `instance/` (ton jeu : mods, captures d'écran, options), `minecraft/` (fichiers du jeu), `runtime/` (Java), `logs/launcher.log`.

> Le launcher garde le dossier `mods/` **identique au serveur** : un mod que tu ajoutes toi-même sera retiré au prochain lancement. C'est voulu, sinon tu ne pourrais pas te connecter.

## Problèmes courants

| Problème | Solution |
|---|---|
| « Ce compte Microsoft ne possède pas Minecraft Java Edition » | Connecte-toi avec le compte qui a acheté le jeu (Réglages → Se déconnecter). |
| « Pas de connexion Internet » | Vérifie ta connexion ; le site [test.du100.ovh](https://test.du100.ovh) doit s'ouvrir. |
| Le jeu plante au démarrage | Baisse ou monte la RAM dans Réglages, puis *Réparer l'installation*. |
| Mac : « Bad CPU type » / Rosetta | `softwareupdate --install-rosetta --agree-to-license` |
| Autre chose | Réglages → **Journaux**, et envoie `launcher.log` à un admin ou ouvre une [issue](https://github.com/martinxeur/du100-minecraft/issues/new?template=bug.md). |
