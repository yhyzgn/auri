<h1 align="center">
  <img src="docs/images/auri.png" alt="Auri · codes de vérification temporaires dans le navigateur. La page d’accueil claire affiche le nom du site, le code et le compte à rebours." width="100%" />
</h1>

<p align="center">Auri est une extension de navigateur pour l’authentification à deux facteurs. Les codes sont générés sur votre appareil, fonctionnent hors ligne et ne nécessitent aucun mot de passe maître.</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/auri/nhhjmpknnnhjobdflpeleniacedkmgea"><img src="docs/images/chrome-web-store.png" alt="Installer Auri depuis le Chrome Web Store" width="206" height="58" /></a>
  &nbsp;&nbsp;
  <img src="docs/images/edge-addons-unavailable.svg" alt="Boutique de modules complémentaires Microsoft Edge : pas encore disponible" width="206" height="58" />
</p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ja.md">日本語</a> · <a href="README.es.md">Español</a> ·
  <strong>Français</strong> · <a href="README.de.md">Deutsch</a>
</p>

<p align="center">La documentation est disponible dans les langues ci-dessus. L’interface de l’extension est actuellement proposée uniquement en chinois simplifié et en anglais ; par défaut, elle suit la langue du navigateur.</p>

<p align="center">
  <a href="https://github.com/yhyzgn/auri/releases"><strong>Télécharger Auri</strong></a> ·
  <a href="CHANGELOG.md">Notes de version</a> ·
  <a href="SUPPORT.md">Aide</a>
</p>

<p align="center">
  <a href="docs/images/settings.png"><img src="docs/images/settings.png" alt="Importation et sauvegardes : fusionner des fichiers JSON ou TXT, exporter des clés, créer des sauvegardes chiffrées à distance ou restaurer une sauvegarde." width="408" /></a>
  <a href="docs/images/qr.png"><img src="docs/images/qr.png" alt="Ajout par QR code : sélectionnez le code QR d’une page, puis vérifiez le nom de la clé et les paramètres avant de l’enregistrer." width="408" /></a>
</p>

## Installation

Installez Auri depuis le [Chrome Web Store](https://chromewebstore.google.com/detail/auri/nhhjmpknnnhjobdflpeleniacedkmgea) pour recevoir automatiquement les mises à jour approuvées. Auri n’est pas encore publié dans la boutique de modules complémentaires Edge ; les utilisateurs d’Edge peuvent l’installer manuellement en suivant les étapes ci-dessous. Pendant l’examen d’une version par la boutique, une version plus récente peut être disponible sur GitHub.

1. Dans **Assets** sur [GitHub Releases](https://github.com/yhyzgn/auri/releases), téléchargez l’archive dont le nom se termine par `-chrome.zip`, puis décompressez-la dans un dossier que vous conserverez. Ne choisissez pas `Source code`.
2. Dans Chrome 124 ou version ultérieure, ouvrez `chrome://extensions` et activez « Developer mode ». Dans Microsoft Edge, ouvrez `edge://extensions`.
3. Cliquez sur « Load unpacked » et sélectionnez le dossier contenant `manifest.json`. Épinglez Auri à la barre d’outils pour y accéder facilement lors de la connexion.

**Ne désinstallez pas Auri pour le mettre à jour.** Sauvegardez d’abord vos clés, décompressez la nouvelle version dans le dossier d’origine, puis cliquez sur le bouton d’actualisation d’Auri dans la page de gestion des extensions. La désinstallation de l’extension supprime les clés locales.

<details>
<summary>Vous ne trouvez pas l’archive d’installation ? Compilez depuis les sources</summary>

Installez Node.js 22+ et Bun 1.3.14+, puis exécutez les commandes suivantes à la racine du projet :

```sh
bun install --frozen-lockfile
bun run build
```

Chargez le dossier `.output/chrome-mv3/` en suivant les étapes ci-dessus.

</details>

### Passer de la version de développement à celle de la boutique

Des ID d’extension différents utilisent des stockages locaux et des données de synchronisation séparés. Si les versions de développement et de la boutique ont des ID différents, l’installation de la seconde ne transfère pas automatiquement vos clés. Exportez un fichier JSON depuis l’ancienne version, installez la version de la boutique et importez-y le fichier. Vérifiez les clés et les codes avant de supprimer l’ancienne version. L’export contient les clés en clair : ne le partagez pas et supprimez-le de manière sûre dès qu’il n’est plus nécessaire.

## Ajouter votre premier code de vérification

Activez l’authentification à deux facteurs dans les paramètres de sécurité du site et choisissez une application d’authentification. Lorsque le site affiche un QR code :

1. Ouvrez Auri, cliquez sur l’engrenage en haut à droite, puis accédez à « Keys » → « Add key ».
2. Cliquez sur « Scan QR code on page », puis faites glisser le curseur pour sélectionner l’intégralité du QR code ainsi que la marge blanche qui l’entoure. Si le site ne fournit qu’une clé sous forme de texte, vous pouvez également la saisir manuellement.
3. Vérifiez le nom et la note, puis cliquez sur « Save key ». Retournez sur le site et saisissez le code de vérification généré par Auri pour terminer l’association.

Conservez les codes de récupération fournis par le site dans un endroit sûr. La suppression d’une clé dans Auri ne désactive pas l’authentification à deux facteurs du site.

**Vous utilisez déjà une autre application d’authentification ?** Accédez à « Settings » → « Backup » → « Import keys », puis sélectionnez un fichier Auri JSON ou Authenticator TXT. Auri ignore les doublons et conserve les clés existantes. Une fois la connexion vérifiée, vous pouvez supprimer l’ancienne application d’authentification.

## Saisir un code lors de la connexion

Sur la page de connexion, cliquez dans le champ du code de vérification, ouvrez Auri, puis cliquez sur le code correspondant. Si le champ ne peut pas être rempli directement, Auri copie le code dans le presse-papiers afin que vous puissiez le coller manuellement.

Auri affiche en priorité les clés du site actuel. En l’absence de correspondance, toutes les clés s’affichent. **Avant de remplir un champ, vérifiez l’adresse dans la barre du navigateur** ; ne vous fiez pas uniquement au nom ou à l’icône pour juger de la fiabilité du site.

### Aider Auri à reconnaître les sites courants

Par défaut, Auri associe les sites au nom de la clé. Par exemple, une clé nommée `Aliyun` peut correspondre à `signin.aliyun.com`. Si un site n’est pas reconnu, accédez à « Settings » → « Keys », sélectionnez l’entrée concernée et saisissez les domaines dans « Website domains », à raison d’un domaine par ligne :

```text
example.com
*.example.com
```

La première ligne correspond à `example.com` lui-même ; la deuxième correspond aux sous-domaines tels que `login.example.com`. Une fois ces règles définies, Auri filtre uniquement selon celles-ci. Pour toujours afficher toutes les clés, désactivez « Automatically filter by current site » dans « Settings » → « Prefs ».

## Formats pris en charge et limites

- Codes temporels TOTP avec SHA-1, SHA-256 ou SHA-512, de 6 ou 8 chiffres, et des périodes de 1 à 300 secondes. Utilisez les paramètres fournis par le site.
- Le scan QR accepte les codes de configuration standard `otpauth://totp/`, mais pas les liens Web ordinaires, les codes HOTP basés sur un compteur ni les codes de migration propriétaires.
- L’importation accepte Auri JSON ou Authenticator TXT encodé en UTF-8 avec une URL TOTP par ligne. Un fichier JSON quelconque exporté par une autre application n’est pas une sauvegarde Auri. Les fichiers sont limités à 1 MiB et la liste à 1 000 clés. Auri valide l’ensemble avant l’enregistrement : une entrée invalide ne laisse pas une importation partielle.

## Langue de l’interface

Par défaut, Auri suit la langue de l’interface du navigateur : les navigateurs en chinois affichent le chinois simplifié, et les autres l’anglais. Vous pouvez choisir « Use browser language », « Chinese (Simplified) » ou « English » dans « Settings » → « Prefs » → « Language ». Le choix est enregistré uniquement sur l’appareil actuel et n’est pas synchronisé avec les clés.

## Sauvegardes et changement d’appareil

Accédez à « Settings » → « Backup ». Si vous changez simplement d’ordinateur, il est conseillé de choisir « Export to device » → « Export JSON », puis « Import keys » sur le nouvel ordinateur. Vous conserverez ainsi les noms, les notes et les règles de site sans remplacer les clés déjà présentes sur le nouvel ordinateur.

| Ce que vous voulez faire | Option |
| --- | --- |
| Ajouter des clés à la liste existante | **Import keys**, puis choisir Auri JSON ou Authenticator TXT |
| Passer à une autre application d’authentification | **Export TXT** : une URL `otpauth://totp/` par ligne, sans règles de site |
| Remplacer toutes les clés par un fichier JSON stocké localement | **Restore backup** ; sauvegardez la liste actuelle avant de confirmer |
| Conserver une copie chiffrée dans votre propre espace cloud ou dépôt | **Remote backup**, puis choisir Google Drive, WebDAV ou un dépôt Git |
| Synchroniser les clés et les préférences entre appareils utilisant le même navigateur et le même compte | **Browser sync** ; cette fonction est distincte des sauvegardes manuelles à distance, comme expliqué ci-dessous |

**Les fichiers JSON et TXT exportés ne sont pas chiffrés.** Toute personne qui obtient ces fichiers peut générer des codes de vérification. Conservez-les avec précaution ; ne les partagez pas et ne les téléversez pas dans un dépôt public.

### Sauvegardes à distance

Choisissez un emplacement de sauvegarde, définissez une phrase secrète de 12 à 256 caractères dans « Backup passphrase », puis cliquez sur « Encrypt and back up ». Auri chiffre les données localement avant de les téléverser ; la synchronisation n’est pas automatique. Pensez à refaire une sauvegarde après l’ajout ou la modification de clés. Les sauvegardes manuelles à distance et la synchronisation du navigateur sont deux fonctions indépendantes : elles ne partagent ni phrase secrète ni espace de synchronisation.

Lors d’un changement d’appareil, sélectionnez l’emplacement de sauvegarde d’origine, saisissez la phrase secrète d’origine et cliquez sur « Restore from remote backup ». Après confirmation, la sauvegarde **remplacera toutes les clés locales**. Auri ne conserve pas la phrase secrète de sauvegarde ; si vous l’oubliez, le déchiffrement sera impossible. Conservez-la séparément.

### Synchronisation du navigateur

Depuis la version 0.6.0, la synchronisation du navigateur repose sur votre compte de navigateur et son fournisseur ; consultez les détails ci-dessous.

- **Conditions requises** : utilisez le même navigateur (Chrome ou Edge), le même compte de navigateur et le même ID d’extension, et activez la synchronisation des extensions du navigateur. Chrome et Edge ne se synchronisent pas entre eux et des ID différents ne partagent pas les données. Une fois qu’un appareil existant a téléversé ses données, il n’a pas besoin d’être en ligne ni de répondre pour qu’un autre appareil rejoigne la synchronisation.
- **Activation et mise à niveau** : activez la synchronisation des extensions du navigateur et « Browser sync » dans « Settings » → « Prefs » sur un appareil contenant vos clés. Les appareils qui contiennent déjà des clés doivent s’inscrire explicitement. Après la mise à niveau vers 0.6.0, acceptez le nouvel avis d’utilisation des données sur chaque appareil avant la reprise de la synchronisation. Un nouveau profil vide rejoint automatiquement après acceptation de l’avis et disponibilité des données téléversées par l’appareil mis à niveau ; l’appareil source n’a pas besoin d’être en ligne ni de répondre. Un nouveau profil ne peut pas déchiffrer les anciennes données du cloud qui sont uniquement chiffrées : mettez d’abord à jour un appareil détenant les clés, acceptez l’avis, activez la synchronisation et attendez le téléversement. Mettez tous les appareils à jour. La mise à niveau conserve les clés locales et les sauvegardes manuelles chiffrées ; ne désinstallez pas Auri.
- **Données synchronisées** : les entrées de clé (nom, note, domaines associés et paramètres de code), ainsi que les préférences de thème, de disposition compacte et de filtrage automatique. La langue de l’interface, les emplacements de sauvegarde, les autorisations, les identifiants et les enregistrements de consentement à l’utilisation des données ne sont pas synchronisés.
- **Données lisibles et confiance** : la synchronisation transmet des entrées de clés lisibles — noms, notes, domaines associés et paramètres des codes — ainsi que les préférences de thème, de disposition compacte et de filtrage, via le service de synchronisation du navigateur. Google (Chrome) ou Microsoft (Edge) peut accéder à ces données. Auri n’ajoute aucun chiffrement aux données de synchronisation ; la compression ou l’encodage ne sont pas du chiffrement. Cela décrit le contenu synchronisé, pas la sécurité du transport réseau jusqu’au fournisseur. Aucun mot de passe de synchronisation Auri distinct n’est utilisé. La confiance repose sur votre compte de navigateur et le fournisseur ; cela ne protège pas contre une compromission du compte ni l’accès ou la falsification par le fournisseur. Protégez votre compte, surtout sur les ordinateurs partagés. Les emplacements de sauvegarde, autorisations, identifiants, langue et consentement ne sont pas synchronisés.
- **Délais et limites** : la synchronisation dépend du service du navigateur et peut prendre du temps ; les appareils hors ligne ne reçoivent les modifications qu’une fois reconnectés. L’espace de synchronisation du navigateur est limité à 102 400 octets (environ 100 Ko), chaque élément à 8 192 octets et le nombre d’éléments à 512. En cas de dépassement, Auri met la synchronisation en pause et affiche une erreur ; les données ne sont ni tronquées ni les modifications déjà effectuées annulées.
- **Désactivation et révocation** : désactiver la synchronisation sur cet appareil interrompt les synchronisations ultérieures, mais conserve les données locales et les copies déjà téléversées dans le cloud, et ne supprime pas les données des autres appareils. La synchronisation ne remplace pas une sauvegarde et ne permet pas de révoquer immédiatement les autres appareils déjà associés. Pour révoquer l’accès, reconfigurez l’authentification à deux facteurs sur le site concerné, puis gérez le compte de synchronisation du navigateur ou effacez ses données de synchronisation.

<details>
<summary>Comment configurer Google Drive, WebDAV ou un dépôt Git ?</summary>

**Google Drive**

1. Activez l’API Drive dans Google Cloud et configurez l’écran de consentement OAuth. Si l’application est en phase de test, ajoutez votre compte Google comme utilisateur test.
2. Créez un client OAuth de type « Web application ». Copiez intégralement, sans supprimer le `/` final, l’URL de redirection affichée par « How do I set up Google Drive? » dans Auri dans la liste des URI de redirection autorisés.
3. Saisissez l’ID client dans Auri et connectez-vous pour autoriser l’accès. La sauvegarde est stockée dans un dossier réservé à l’application. Lors d’un changement d’appareil, utilisez le même compte Google et le même projet Cloud, et enregistrez l’URL de redirection affichée sur le nouvel appareil.

**WebDAV**

Saisissez l’URL HTTPS complète, nom de fichier compris, le nom d’utilisateur et un mot de passe d’application. Par exemple : `https://cloud.example.com/backups/auri-backup.json`. Créez d’abord le dossier. Le serveur doit prendre en charge GET, PUT et les ETag forts afin de vérifier que le fichier n’a pas été modifié avant sa mise à jour.

**GitHub ou GitLab**

Un dépôt privé est recommandé. Saisissez l’URL HTTPS du dépôt, une branche existante et le chemin du fichier de sauvegarde. Les valeurs par défaut sont la branche `main` et `auri-backup.json`. Le jeton GitHub doit disposer des droits de lecture et d’écriture de Contents dans le dépôt cible. Avec GitLab, vous pouvez utiliser un jeton `api` limité à ce projet. Chaque sauvegarde crée un nouveau commit ; les versions précédentes restent dans l’historique du dépôt.

</details>

## Confidentialité et sécurité

- **Stockage local** : depuis la version 0.4.1, Auri chiffre avec AES-256-GCM la liste des clés et les emplacements de sauvegarde que vous choisissez de mémoriser. Après une mise à niveau depuis la version 0.4.0, ouvrez l’extension et acceptez le nouvel avis de confidentialité pour terminer la migration. Le navigateur déchiffre automatiquement les données ; toute personne pouvant utiliser votre navigateur peut toujours consulter et exporter les clés.
- **Synchronisation du navigateur** : lorsqu’elle est activée ou lorsqu’un nouvel appareil rejoint après avoir accepté l’avis, Auri transmet des clés lisibles, noms, notes, domaines associés, paramètres de code et préférences d’affichage via le service de synchronisation des extensions du navigateur. Google (Chrome) ou Microsoft (Edge) peut accéder à ces données. Auri n’ajoute aucun chiffrement aux données synchronisées ; la compression ou l’encodage ne sont pas du chiffrement. Cela décrit le contenu synchronisé, pas la sécurité du trafic réseau. `storage` et `alarms` servent à la synchronisation. Le processus en arrière-plan enregistre les préférences et gère la synchronisation sans lire le contenu des pages Web. Consultez la [politique de confidentialité](https://yhyzgn.github.io/auri/privacy.en.html).
- **Scan de QR code sur une page Web** : lors de la sélection, le navigateur capture temporairement la page visible. Auri ne reconnaît que la zone sélectionnée et n’enregistre ni ne téléverse la capture d’écran.
- **Icônes de site** : Auri demande l’icône au site correspondant. Le site peut voir votre adresse IP et l’heure de la requête ; celle-ci ne contient aucune clé ni aucun code de vérification.
- **Presse-papiers** : d’autres applications ou l’historique du presse-papiers peuvent conserver les codes copiés.
- **Sauvegardes à distance** : il n’est pas nécessaire d’utiliser les sauvegardes à distance pour générer des codes de vérification. Vous pouvez retirer l’autorisation dans « Settings » → « Access » ; les fichiers distants ne seront pas supprimés.
- **La synchronisation n’est pas une sauvegarde** : la synchronisation du navigateur maintient les données cohérentes entre les appareils d’un même compte de navigateur. Conservez également une exportation hors ligne ou une sauvegarde manuelle à distance, ainsi que les codes de récupération du site. La synchronisation du navigateur ne nécessite aucun mot de passe maître ni phrase secrète supplémentaire ; les sauvegardes manuelles à distance utilisent toujours la phrase secrète que vous avez définie séparément.

La [politique de confidentialité complète](https://yhyzgn.github.io/auri/privacy.en.html) est également consultable hors ligne dans « Settings » → « About ».

## Problèmes courants

- **Les codes sont refusés :** Activez le réglage automatique de la date et de l’heure et vérifiez l’algorithme, le nombre de chiffres et la période avec les paramètres du site. Attendez le code suivant et réessayez. Ne supprimez pas votre ancienne application d’authentification avant une connexion réussie.
- **Le scan QR ne démarre pas :** Ouvrez la page Web ordinaire contenant le code de configuration, puis Auri depuis la barre d’outils. Les pages internes du navigateur, les pages d’extension et les autres pages protégées ne peuvent pas être scannées. Sélectionnez le code entier et sa marge blanche. Esc annule la sélection.
- **Le code n’est pas saisi :** Cliquez d’abord dans le champ souhaité, puis ouvrez Auri depuis la barre d’outils. Les champs dans des cadres d’une autre origine ou des Shadow DOM fermés ne sont pas accessibles. En cas d’échec, collez le code copié manuellement. L’association des sites filtre seulement la liste ; ce n’est pas un contrôle d’accès.
- **Un nouvel appareil ne reçoit pas les clés :** vérifiez que les deux appareils utilisent le même navigateur, compte et ID d’extension et que la synchronisation des extensions est activée. Mettez tous les appareils à jour vers 0.6.0 et acceptez le nouvel avis avant la reprise de la synchronisation. Sur l’appareil contenant vos clés, activez « Settings » → « Prefs » → « Browser sync » et attendez le téléversement ; un nouveau profil vide rejoint après acceptation même si l’appareil source est hors ligne. Un nouveau profil ne peut pas lire les anciennes données du cloud uniquement chiffrées. Ne désinstallez pas Auri : la mise à niveau conserve les clés locales et les sauvegardes manuelles chiffrées.
- **Le stockage ou l’enregistrement échoue :** Fermez puis rouvrez Auri pour charger les données actuelles. Ne désinstallez pas l’extension pour résoudre le problème : vous risquez de supprimer définitivement les clés locales. Utilisez si nécessaire une sauvegarde conservée séparément ou les codes de récupération du site.

## Aide et commentaires

En cas de problème, consultez la [page d’aide](SUPPORT.md). Lorsque vous envoyez un commentaire, masquez les clés, les codes de vérification et les QR codes ; ne joignez pas de fichier de sauvegarde. Pour signaler un problème de sécurité, contactez-nous en privé en suivant le [guide de signalement de sécurité](SECURITY.md).

[Licence MIT](LICENSE) · [Mentions de licences tierces](public/third-party-notices.txt)
