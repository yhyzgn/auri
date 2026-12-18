<h1 align="center">
  <img src="docs/images/auri.png" alt="Auri · Einmalcodes im Browser. Die helle Startseite zeigt Dienstnamen, Codes und den Countdown." width="100%" />
</h1>

<p align="center">Auri ist eine Browser-Erweiterung für die Zwei-Faktor-Authentifizierung. Die Codes werden lokal erzeugt, funktionieren auch offline und benötigen kein Masterpasswort.</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/auri/nhhjmpknnnhjobdflpeleniacedkmgea"><img src="docs/images/chrome-web-store.png" alt="Auri im Chrome Web Store installieren" width="206" height="58" /></a>
  &nbsp;&nbsp;
  <img src="docs/images/edge-addons-unavailable.svg" alt="Microsoft Edge-Add-ons: noch nicht verfügbar" width="206" height="58" />
</p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ja.md">日本語</a> · <a href="README.es.md">Español</a> ·
  <a href="README.fr.md">Français</a> · <strong>Deutsch</strong>
</p>

<p align="center">Die Dokumentation ist in den oben aufgeführten Sprachen verfügbar. Die Erweiterungsoberfläche unterstützt derzeit vereinfachtes Chinesisch und Englisch und richtet sich standardmäßig nach der Browsersprache.</p>

<p align="center">
  <a href="https://github.com/yhyzgn/auri/releases"><strong>Auri herunterladen</strong></a> ·
  <a href="CHANGELOG.md">Änderungsprotokoll</a> ·
  <a href="SUPPORT.md">Hilfe</a>
</p>

<p align="center">
  <a href="docs/images/settings.png"><img src="docs/images/settings.png" alt="Import und Sicherung: JSON- oder TXT-Dateien zusammenführen, Schlüssel exportieren, verschlüsselte Sicherungen an einem entfernten Speicherort ablegen oder aus einer Sicherung wiederherstellen." width="408" /></a>
  <a href="docs/images/qr.png"><img src="docs/images/qr.png" alt="Per QR-Code hinzufügen: QR-Code auf einer Webseite markieren, anschließend auf der Bestätigungsseite den Schlüsselnamen und die Authentifizierungsparameter prüfen und speichern." width="408" /></a>
</p>

## Installation

Wenn Sie Auri aus dem [Chrome Web Store](https://chromewebstore.google.com/detail/auri/nhhjmpknnnhjobdflpeleniacedkmgea) installieren, erhalten Sie freigegebene Updates automatisch. Im Edge-Add-on-Store ist die Erweiterung noch nicht verfügbar; Edge-Nutzer können sie anhand der folgenden Schritte manuell installieren. Während der Store-Prüfung kann die Version auf GitHub neuer sein.

1. Laden Sie unter **Assets** in den [GitHub Releases](https://github.com/yhyzgn/auri/releases) das Paket herunter, dessen Dateiname auf `-chrome.zip` endet, und entpacken Sie es in einen Ordner, den Sie dauerhaft behalten möchten. Wählen Sie nicht `Source code` aus.
2. Öffnen Sie in Chrome 124 oder höher `chrome://extensions` und aktivieren Sie den „Entwicklermodus“. Öffnen Sie in Microsoft Edge `edge://extensions`.
3. Klicken Sie auf „Entpackte Erweiterung laden“ und wählen Sie den Ordner aus, der `manifest.json` enthält. Heften Sie Auri an die Symbolleiste an, damit Sie die Erweiterung beim Anmelden schnell öffnen können.

**Deinstallieren Sie Auri nicht, um die Erweiterung zu aktualisieren.** Sichern Sie zuerst Ihre Schlüssel, entpacken Sie dann die neue Version in denselben Ordner und klicken Sie auf der Erweiterungsverwaltungsseite bei Auri auf die Aktualisieren-Schaltfläche. Beim Deinstallieren werden die lokal gespeicherten Schlüssel gelöscht.

<details>
<summary>Kein Installationspaket gefunden? Aus dem Quellcode erstellen</summary>

Installieren Sie Node.js 22+ und Bun 1.3.14+ und führen Sie im Stammverzeichnis des Projekts Folgendes aus:

```sh
bun install --frozen-lockfile
bun run build
```

Laden Sie anschließend wie oben beschrieben den Ordner `.output/chrome-mv3/`.

</details>

### Von der Entwicklungsversion zur Store-Version wechseln

Unterschiedliche Erweiterungs-IDs haben getrennte lokale Speicher und Synchronisierungsdaten. Hat die Entwicklungsversion eine andere ID als die Store-Version, werden ihre Schlüssel durch die Installation der Store-Version nicht automatisch übernommen. Exportieren Sie zuerst JSON aus der alten Version, installieren Sie die Store-Version und importieren Sie dort die Datei. Prüfen Sie Schlüssel und Codes, bevor Sie die alte Version entfernen. Der Export enthält unverschlüsselte Schlüssel. Geben Sie ihn nicht weiter und löschen Sie ihn sicher, sobald er nicht mehr benötigt wird.

## Den ersten Bestätigungscode hinzufügen

Aktivieren Sie in den Sicherheitseinstellungen der Website die Zwei-Faktor-Authentifizierung und wählen Sie die Verwendung einer Authentifizierungs-App. Sobald die Website einen QR-Code anzeigt:

1. Öffnen Sie Auri, klicken Sie oben rechts auf das Zahnradsymbol und wechseln Sie zu „Keys“ → „Add key“.
2. Klicken Sie auf „Scan QR code on page“ und ziehen Sie den Mauszeiger so, dass der ganze QR-Code einschließlich des umliegenden freien Bereichs markiert ist. Wenn die Website nur einen Textschlüssel anbietet, können Sie ihn auch manuell eingeben.
3. Prüfen Sie Name und Notiz und klicken Sie auf „Save key“. Kehren Sie zur Website zurück und geben Sie den von Auri erzeugten Code ein, um die Einrichtung abzuschließen.

Bewahren Sie die von der Website bereitgestellten Wiederherstellungscodes an einem sicheren Ort auf. Wenn Sie einen Schlüssel aus Auri löschen, wird dadurch die Zwei-Faktor-Authentifizierung auf der Website nicht deaktiviert.

**Sie verwenden bereits eine andere Authentifizierungs-App?** Öffnen Sie „Settings“ → „Backup“ → „Import keys“ und wählen Sie eine Auri-JSON- oder Authenticator-TXT-Datei aus. Auri überspringt Duplikate und behält vorhandene Schlüssel bei. Entfernen Sie die alte Authentifizierungs-App erst, nachdem Sie sich erfolgreich anmelden konnten.

## Beim Anmelden einen Code eingeben

Klicken Sie auf der Anmeldeseite in das Codefeld, öffnen Sie dann Auri und klicken Sie auf den passenden Code. Ist das automatische Ausfüllen nicht möglich, kopiert Auri den Code in die Zwischenablage, damit Sie ihn manuell einfügen können.

Auri zeigt bevorzugt die Schlüssel für die aktuelle Website an. Wenn kein Schlüssel passt, werden alle Schlüssel angezeigt. **Prüfen Sie vor dem Ausfüllen die Adressleiste des Browsers.** Beurteilen Sie die Vertrauenswürdigkeit einer Website nicht allein anhand ihres Namens oder Symbols.

### Auri häufig verwendete Websites erkennen lassen

Standardmäßig ordnet Auri Websites anhand des Schlüsselnamens zu. Ein Schlüssel namens `Aliyun` kann zum Beispiel zu `signin.aliyun.com` passen. Wird eine Website nicht erkannt, öffnen Sie „Settings“ → „Keys“, wählen Sie den betreffenden Eintrag aus und tragen Sie unter „Website domains“ pro Zeile eine Domain ein:

```text
example.com
*.example.com
```

Die erste Zeile passt auf `example.com` selbst, die zweite auf Subdomains wie `login.example.com`. Nach dem Eintragen filtert Auri ausschließlich anhand dieser Regeln. Wenn Sie immer alle Schlüssel sehen möchten, deaktivieren Sie unter „Settings“ → „Prefs“ die Option „Automatically filter by current site“.

## Unterstützte Formate und Grenzen

- Zeitbasierte TOTP-Codes mit SHA-1, SHA-256 oder SHA-512, 6 oder 8 Stellen und Zeitintervallen von 1 bis 300 Sekunden. Verwenden Sie die von der Website vorgegebenen Einstellungen.
- Der QR-Scan unterstützt standardmäßige `otpauth://totp/`-Einrichtungscodes, aber keine gewöhnlichen Weblinks, zählerbasierten HOTP-Codes oder proprietären Migrations-QR-Codes.
- Importiert werden Auri JSON oder UTF-8-kodierte Authenticator-TXT-Dateien mit einer TOTP-Adresse pro Zeile. Ein beliebiger JSON-Export einer anderen App ist keine Auri-Sicherung. Dateien dürfen höchstens 1 MiB groß sein; die Liste kann bis zu 1.000 Schlüssel enthalten. Auri prüft den gesamten Import vor dem Speichern. Ein ungültiger Eintrag führt daher nicht zu einem unvollständigen Import.

## Sprache der Oberfläche

Auri übernimmt standardmäßig die Sprache der Browseroberfläche. Bei einem chinesischsprachigen Browser wird vereinfachtes Chinesisch angezeigt, bei anderen Sprachen Englisch. Unter „Settings“ → „Prefs“ → „Language“ können Sie „Use browser language“, „Chinese (Simplified)“ oder „English“ auswählen. Die Einstellung wird nur auf diesem Gerät gespeichert und nicht zusammen mit den Schlüsseln synchronisiert.

## Sicherungen und Gerätewechsel

Öffnen Sie „Settings“ → „Backup“. Wenn Sie lediglich auf einen anderen Computer wechseln, empfiehlt sich „Export to device“ → „Export JSON“ und anschließend auf dem neuen Computer „Import keys“. So bleiben Namen, Notizen und Website-Regeln erhalten, ohne vorhandene Schlüssel auf dem neuen Computer zu überschreiben.

| Ziel | Auswahl |
| --- | --- |
| Schlüssel zur vorhandenen Liste hinzufügen | **Import keys** auswählen und eine Auri-JSON- oder Authenticator-TXT-Datei angeben |
| Zu einer anderen Authentifizierungs-App wechseln | **Export TXT**; jede Zeile enthält eine `otpauth://totp/`-Adresse, Website-Regeln sind nicht enthalten |
| Alle Schlüssel durch eine lokal gespeicherte JSON-Datei ersetzen | **Restore backup**; sichern Sie die aktuelle Liste, bevor Sie den Vorgang bestätigen |
| Eine verschlüsselte Kopie in einem eigenen Cloud-Speicher oder Repository ablegen | **Remote backup** auswählen und Google Drive, WebDAV oder ein Git-Repository angeben |
| Schlüssel und Einstellungen zwischen Geräten mit demselben Browser und Browserkonto synchronisieren | **Browser sync** auswählen. Diese Funktion ist von der manuellen Remote-Sicherung getrennt; siehe unten |

**Exportierte JSON- und TXT-Dateien sind nicht verschlüsselt.** Wer eine solche Datei erhält, kann damit Codes erzeugen. Bewahren Sie die Dateien sicher auf, senden Sie sie nicht an andere und laden Sie sie nicht in ein öffentliches Repository hoch.

### Remote-Sicherung

Wählen Sie den Sicherungsspeicherort, geben Sie im Feld „Backup passphrase“ eine Sicherungs-Passphrase mit 12 bis 256 Zeichen ein und klicken Sie dann auf „Encrypt and back up“. Auri verschlüsselt die Daten lokal, bevor sie hochgeladen werden; eine automatische Synchronisierung findet nicht statt. Denken Sie daran, nach dem Hinzufügen oder Ändern von Schlüsseln eine neue Sicherung anzulegen. Die manuelle Remote-Sicherung und die Browsersynchronisierung sind zwei getrennte Funktionen und verwenden weder dieselbe Passphrase noch denselben Synchronisierungsspeicher.

Wenn Sie das Gerät wechseln, wählen Sie den bisherigen Sicherungsspeicherort aus, geben Sie die ursprüngliche Passphrase ein und klicken Sie auf „Restore from remote backup“. Nach Ihrer Bestätigung **ersetzt die Sicherung alle Schlüssel auf diesem Gerät**. Auri speichert die Sicherungs-Passphrase nicht. Wenn Sie sie vergessen, kann die Sicherung nicht entschlüsselt werden; bewahren Sie sie daher separat auf.

### Browsersynchronisierung

Ab Version 0.6.0 gilt für die Browsersynchronisierung die Vertrauensgrenze des Browserkontos und seines Synchronisierungsanbieters; Einzelheiten stehen unten.

- **Voraussetzungen**: Die Synchronisierung für Erweiterungen muss im Browser aktiviert sein. Außerdem müssen derselbe Browser (Chrome oder Edge), dasselbe Browserkonto und dieselbe Erweiterungs-ID verwendet werden. Zwischen Chrome und Edge wird nicht synchronisiert; bei unterschiedlichen Erweiterungs-IDs werden ebenfalls keine Synchronisierungsdaten geteilt. Sobald ein vorhandenes Gerät seine Synchronisierungsdaten hochgeladen hat, muss es für den Beitritt eines weiteren Geräts weder online sein noch darauf reagieren.
- **Aktivierung und Aktualisierung**: Aktivieren Sie die Erweiterungssynchronisierung im Browser und „Browser sync“ unter „Settings“ → „Prefs“ auf einem Gerät mit Ihren Schlüsseln. Geräte mit vorhandenen Schlüsseln müssen ausdrücklich zustimmen. Nach dem Update auf 0.6.0 müssen Sie auf jedem Gerät den erneuerten Datenschutzhinweis akzeptieren, bevor die Synchronisierung fortgesetzt wird. Ein neues, leeres Profil tritt nach Zustimmung automatisch bei, sobald die Daten des aktualisierten Geräts hochgeladen wurden; das Quellgerät muss dafür weder online sein noch reagieren. Ein neues Profil kann ältere, ausschließlich verschlüsselte Cloud-Daten nicht entschlüsseln: Aktualisieren Sie zuerst ein Gerät mit den Schlüsseln, akzeptieren Sie den Hinweis, aktivieren Sie die Synchronisierung und warten Sie auf den Upload. Aktualisieren Sie alle Geräte. Das Update erhält lokale Schlüssel und manuelle verschlüsselte Sicherungen; deinstallieren Sie Auri nicht.
- **Synchronisierte Daten**: Schlüsseleinträge (Name, Notiz, zugeordnete Domains und Authentifizierungsparameter) sowie Einstellungen für Design, kompakte Anordnung und automatische Filterung. Die Sprache der Oberfläche, Sicherungsspeicherorte, Berechtigungen, Zugangsdaten und Einwilligungen zur Datennutzung werden nicht synchronisiert.
- **Lesbarkeit und Vertrauen**: Über den Synchronisierungsdienst des Browsers werden lesbare Schlüsseleinträge – einschließlich Namen, Notizen, zugeordneter Domains und Code-Einstellungen – sowie Design-, Kompaktansichts- und Filtereinstellungen übertragen. Google (Chrome) bzw. Microsoft (Edge) kann auf diese Synchronisierungsdaten zugreifen. Auri verschlüsselt Browser-Synchronisierungsdaten nicht zusätzlich; Komprimierung oder Kodierung ist keine Verschlüsselung. Diese Aussage betrifft die Synchronisierungsdaten, nicht die Sicherheit der Netzwerkübertragung zum Anbieter. Ein zusätzliches Auri-Synchronisierungspasswort wird nicht verwendet. Sie vertrauen Ihrem Browserkonto und dem Anbieter; das schützt nicht vor Kontenübernahme, Anbieterzugriff oder Manipulation. Schützen Sie Ihr Konto, besonders auf gemeinsam genutzten Computern. Sicherungsorte, Berechtigungen, Zugangsdaten, Sprachwahl und Einwilligungen werden nicht synchronisiert.
- **Verzögerung und Speicherplatz**: Die Synchronisierung hängt vom jeweiligen Browsersynchronisierungsdienst ab und kann verzögert sein. Offline-Geräte erhalten Änderungen erst wieder, wenn sie online sind. Der Synchronisierungsspeicher ist auf 102.400 Byte (etwa 100 KB), 8.192 Byte pro Eintrag und höchstens 512 Einträge begrenzt. Bei Überschreitung pausiert Auri die Synchronisierung und zeigt einen Fehler an. Daten werden weder abgeschnitten noch bereits vorgenommene Änderungen zurückgesetzt.
- **Deaktivieren und Widerrufen**: Wenn Sie die Browsersynchronisierung auf diesem Gerät deaktivieren, werden künftige Synchronisierungen beendet. Die lokalen Daten und bereits in die Cloud hochgeladenen Kopien bleiben erhalten; Daten auf anderen Geräten werden ebenfalls nicht gelöscht. Synchronisierung ist keine Sicherung und bereits hinzugefügte Geräte können nicht sofort widerrufen werden. Richten Sie bei Bedarf die Zwei-Faktor-Authentifizierung auf der betreffenden Website neu ein und verwalten Sie das Browser-Synchronisierungskonto oder löschen Sie die Synchronisierungsdaten.

<details>
<summary>Google Drive, WebDAV oder ein Git-Repository konfigurieren</summary>

**Google Drive**

1. Aktivieren Sie in Google Cloud die Drive API und konfigurieren Sie den OAuth-Zustimmungsbildschirm. Befindet sich die App im Testmodus, fügen Sie Ihr Google-Konto als Testnutzer hinzu.
2. Erstellen Sie einen OAuth-Client vom Typ „Webanwendung“. Kopieren Sie die unter „How do I set up Google Drive?“ in Auri angezeigte Weiterleitungsadresse vollständig in die Liste der autorisierten Weiterleitungs-URIs; das abschließende `/` muss erhalten bleiben.
3. Geben Sie die Client-ID in Auri ein und melden Sie sich zur Autorisierung an. Sicherungen werden in einem App-spezifischen Ordner gespeichert. Verwenden Sie beim Gerätewechsel dasselbe Google-Konto und Cloud-Projekt und registrieren Sie auch die Weiterleitungsadresse, die auf dem neuen Gerät angezeigt wird.

**WebDAV**

Geben Sie die vollständige HTTPS-Adresse einschließlich Dateiname, den Benutzernamen und ein App-Passwort ein, zum Beispiel `https://cloud.example.com/backups/auri-backup.json`. Erstellen Sie das Verzeichnis vorher. Der Server muss GET, PUT und starke ETags unterstützen, damit vor dem Aktualisieren geprüft werden kann, ob die Datei verändert wurde.

**GitHub oder GitLab**

Ein privates Repository wird empfohlen. Geben Sie die HTTPS-Adresse des Repositorys, einen vorhandenen Branch und den Pfad zur Sicherungsdatei an. Standardmäßig werden der Branch `main` und die Datei `auri-backup.json` verwendet. Ein GitHub-Token benötigt Lese- und Schreibzugriff auf Contents im Zielrepository; bei GitLab können Sie ein auf das Projekt beschränktes `api`-Token verwenden. Bei jeder Sicherung wird ein neuer Commit erstellt; ältere Versionen bleiben im Repository-Verlauf erhalten.

</details>

## Datenschutz und Sicherheit

- **Lokaler Speicher**: Seit Version 0.4.1 verschlüsselt Auri die Schlüsselliste und auf Wunsch gespeicherte Sicherungsspeicherorte mit AES-256-GCM. Wenn Sie von Version 0.4.0 aktualisieren, öffnen Sie die Erweiterung, bestätigen Sie den neuen Datenschutzhinweis und schließen Sie die Migration ab. Der Browser entschlüsselt die Daten automatisch. Personen, die Ihren Browser verwenden können, können die Schlüssel weiterhin ansehen und exportieren.
- **Browsersynchronisierung**: Nach Ihrer Aktivierung oder dem Beitritt eines neuen Geräts nach Zustimmung überträgt Auri lesbare Schlüssel, Namen, Notizen, zugeordnete Domains, Code-Einstellungen und Anzeigepräferenzen über den Erweiterungs-Synchronisierungsdienst des Browsers. Google (Chrome) bzw. Microsoft (Edge) kann auf diese Daten zugreifen. Auri verschlüsselt Browser-Synchronisierungsdaten nicht zusätzlich; Komprimierung oder Kodierung ist keine Verschlüsselung. Das beschreibt die Synchronisierungsdaten, nicht die Sicherheit der Netzwerkübertragung. `storage` und `alarms` dienen der Synchronisierung. Der Hintergrundprozess speichert Einstellungen und verarbeitet die Synchronisierung, liest aber keine Webseiteninhalte. Weitere Informationen enthält die [Datenschutzerklärung (Englisch)](https://yhyzgn.github.io/auri/privacy.en.html).
- **QR-Code-Scan auf Webseiten**: Beim Markieren erfasst der Browser vorübergehend die aktuell sichtbare Webseite. Auri wertet nur den markierten Bereich aus und speichert oder überträgt den Screenshot nicht.
- **Website-Symbole**: Auri fordert Symbole bei der jeweiligen Website an. Die Website kann Ihre IP-Adresse und den Zeitpunkt der Anfrage sehen. Die Symbolanfrage enthält weder Schlüssel noch Bestätigungscodes.
- **Zwischenablage**: Andere Apps oder der Verlauf der Zwischenablage können kopierte Bestätigungscodes speichern.
- **Remote-Sicherungen**: Bestätigungscodes funktionieren auch ohne Remote-Sicherungen. Unter „Settings“ → „Access“ können Sie Berechtigungen entfernen; dadurch werden Dateien am entfernten Speicherort nicht gelöscht.
- **Synchronisierung ist keine Sicherung**: Die Browsersynchronisierung hält Geräte mit demselben Browserkonto auf dem gleichen Stand, ist aber kein Backup. Bewahren Sie zusätzlich einen Offline-Export oder eine manuelle Remote-Sicherung sowie die Wiederherstellungscodes der Website auf. Für die Browsersynchronisierung ist kein zusätzliches Masterpasswort oder Synchronisierungs-Passphrase erforderlich; für manuelle Remote-Sicherungen verwenden Sie weiterhin die eigens festgelegte Sicherungs-Passphrase.

Die vollständige [Datenschutzerklärung (Englisch)](https://yhyzgn.github.io/auri/privacy.en.html) ist außerdem unter „Settings“ → „About“ offline verfügbar.

## Häufige Probleme

- **Codes werden abgelehnt:** Aktivieren Sie die automatische Einstellung von Datum und Uhrzeit und vergleichen Sie Algorithmus, Stellenzahl und Zeitintervall mit den Website-Einstellungen. Warten Sie auf einen neuen Code und versuchen Sie es erneut. Entfernen Sie die bisherige Authentifizierungs-App erst nach einer erfolgreichen Anmeldung.
- **Der QR-Scan startet nicht:** Öffnen Sie die gewöhnliche Webseite mit dem Einrichtungscode und anschließend Auri über das Symbol in der Symbolleiste. Browserinterne Seiten, Erweiterungsseiten und andere geschützte Seiten können nicht gescannt werden. Markieren Sie den gesamten Code einschließlich des freien Randes. Esc bricht ab.
- **Ein Code wird nicht eingetragen:** Klicken Sie zuerst in das gewünschte Eingabefeld und öffnen Sie Auri über die Symbolleiste. Felder in Frames anderer Herkunft oder geschlossenen Shadow DOMs können nicht ausgefüllt werden. Fügen Sie den kopierten Code bei Bedarf manuell ein. Website-Zuordnung filtert nur die Liste und ist keine Zugriffskontrolle.
- **Neue Geräte erhalten keine Schlüssel:** Prüfen Sie auf beiden Geräten Browser, Konto, Erweiterungs-ID und die aktivierte Erweiterungssynchronisierung im Browser. Aktualisieren Sie alle Geräte auf 0.6.0 und akzeptieren Sie den erneuerten Hinweis, bevor die Synchronisierung fortgesetzt wird. Aktivieren Sie auf dem Gerät mit Ihren Schlüsseln „Settings“ → „Prefs“ → „Browser sync“ und warten Sie, bis die Daten hochgeladen sind. Ein leeres neues Profil tritt nach Zustimmung auch bei einem offline befindlichen Quellgerät bei. Ein neues Profil kann ältere, ausschließlich verschlüsselte Cloud-Daten nicht lesen. Deinstallieren Sie Auri nicht; das Update erhält lokale Schlüssel und manuelle verschlüsselte Sicherungen.
- **Speichern oder lokaler Speicher schlägt fehl:** Schließen und öffnen Sie Auri erneut, um die neuesten Daten zu laden. Deinstallieren Sie die Erweiterung zur Fehlerbehebung nicht: Dies kann lokale Schlüssel dauerhaft löschen. Verwenden Sie bei Bedarf eine separat aufbewahrte Sicherung oder die Wiederherstellungscodes der Website.

## Hilfe und Feedback

Bei Problemen lesen Sie bitte die [Hilfe](SUPPORT.md). Entfernen Sie bei einer Meldung Schlüssel, Bestätigungscodes und QR-Codes und hängen Sie keine Sicherungsdatei an. Melden Sie Sicherheitsprobleme vertraulich gemäß dem [Leitfaden für Sicherheitsmeldungen](SECURITY.md).

[MIT-Lizenz](LICENSE) · [Lizenzen von Drittanbietern](public/third-party-notices.txt)
