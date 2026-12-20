# Administrer le serveur

Le panel est sur **https://test.du100.ovh/panel** (mot de passe : voir `server/panel/init_config.py`, puis onglet *Compte* pour le changer). On peut changer d'onglet avec les touches **1 à 8**, comme la barre d'inventaire.

## Ajouter ou retirer un mod

<img src="images/panel-mods.png" width="760" alt="Onglet Mods">

1. Onglet **Mods** → glisse un ou plusieurs `.jar` **Forge 1.12.2** dans la zone.
2. Clique sur **Redémarrer pour appliquer**.
3. C'est tout : au prochain clic sur **JOUER**, le launcher de chaque joueur télécharge le nouveau mod.

Sur chaque mod :
- **Joueurs : oui / Serveur seul** : *Serveur seul* = le mod n'est pas envoyé aux joueurs (mods purement serveur : sauvegardes, permissions…).
- **Désactiver** : renomme le fichier en `.jar.disabled` (le serveur et les joueurs ne le chargent plus).
- **Supprimer** : définitif.

> Le launcher compare les fichiers par **SHA-1** : remplacer un mod par une nouvelle version suffit, les joueurs reçoivent la mise à jour et l'ancienne version est retirée.

## Annonce du launcher

Onglet **Réglages** → *Annonce du launcher* : le texte apparaît dans la carte **ANNONCE** du launcher de tous les joueurs (rafraîchi toutes les 2 minutes).

## Réglages du serveur

<img src="images/panel-reglages.png" width="760" alt="Réglages">

- **Mémoire** : RAM max de Java côté serveur (prise en compte au redémarrage).
- **server.properties** : tous les réglages, avec des noms en français et des boutons Oui/Non. Les cases modifiées s'entourent en doré.

## Joueurs

Onglet **Joueurs** : op/deop, whitelist (et l'interrupteur pour l'activer), kick, ban/débannir, mode de jeu. Le serveur doit être allumé.

## Sauvegardes

<img src="images/panel-sauvegardes.png" width="760" alt="Sauvegardes">

- **Sauvegarder maintenant** : monde + mods + configs + listes de joueurs, possible serveur allumé (la sauvegarde auto du jeu est mise en pause pendant la copie).
- **Sauvegarde auto** : tous les jours à l'heure choisie, en gardant les N dernières.
- **Restaurer** : serveur arrêté uniquement ; une copie de l'état actuel est faite juste avant.
- Les archives sont dans `/opt/minecraft/backups/`.

## Configs des mods

Onglet **Configs** : éditeur des fichiers du dossier `config/` (Ctrl+S pour enregistrer). Les JSON sont vérifiés avant l'enregistrement.

## Publier le launcher sur le site

Le bouton **Télécharger** du site pointe vers la dernière release GitHub. Le dépôt est réglé dans `config.json` du panel (`launcher_repo`, par ex. `martinxeur/du100-minecraft`).
