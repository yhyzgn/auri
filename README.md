<h1 align="center">
  <img src="docs/images/auri.png" alt="Auri · Verification codes in your browser. The light home screen shows service names, codes and countdowns." width="100%" />
</h1>

<p align="center">Auri is a two-step verification extension for your browser. Generate codes locally, even offline, without a master password.</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/auri/nhhjmpknnnhjobdflpeleniacedkmgea"><img src="docs/images/chrome-web-store.png" alt="Install Auri from the Chrome Web Store" width="206" height="58" /></a>
  &nbsp;&nbsp;
  <img src="docs/images/edge-addons-unavailable.svg" alt="Microsoft Edge Add-ons: not yet available" width="206" height="58" />
</p>

<p align="center">
  <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ja.md">日本語</a> · <a href="README.es.md">Español</a> ·
  <a href="README.fr.md">Français</a> · <a href="README.de.md">Deutsch</a>
</p>

<p align="center">Documentation is available in the languages above. The extension interface supports English and Simplified Chinese and uses your browser language by default.</p>

<p align="center">
  <a href="https://github.com/yhyzgn/auri/releases"><strong>Download Auri</strong></a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="SUPPORT.md">Help</a>
</p>

<p align="center">
  <a href="docs/images/settings.png"><img src="docs/images/settings.png" alt="Import and backup: merge JSON or TXT files, export keys, create encrypted remote backups, or restore a backup." width="408" /></a>
  <a href="docs/images/qr.png"><img src="docs/images/qr.png" alt="Scan a QR code on a page, then check the key name and code settings before saving." width="408" /></a>
</p>

## Install

Install from the [Chrome Web Store](https://chromewebstore.google.com/detail/auri/nhhjmpknnnhjobdflpeleniacedkmgea) to receive approved updates automatically. Auri is not yet listed on Microsoft Edge Add-ons; Edge users can install it manually using the steps below. GitHub releases may be newer while a store update is under review.

1. Open [GitHub Releases](https://github.com/yhyzgn/auri/releases). Under **Assets**, download the package ending in `-chrome.zip` and extract it to a folder you will keep. Do not select `Source code`.
2. In Chrome 124 or later, open `chrome://extensions` and turn on **Developer mode**. In Microsoft Edge, open `edge://extensions` instead.
3. Choose **Load unpacked** and select the folder containing `manifest.json`. Pin Auri to your toolbar for quick access when signing in.

**Do not uninstall Auri to update it.** Back up your keys first, extract the new version to the same folder, and click Auri's reload button on the extensions page. Uninstalling removes local keys.

<details>
<summary>No installation package? Build from source</summary>

Install Node.js 22+ and Bun 1.3.14+, then run these commands in the project root:

```sh
bun install --frozen-lockfile
bun run build
```

Load the `.output/chrome-mv3/` folder using the steps above.

</details>

### Moving from an unpacked extension to the store version

Different extension IDs have separate storage and browser sync data. Installing the store version does not automatically bring over keys from a development copy with a different ID. Export JSON from the old copy, install the store version, import the JSON there, and check that the keys and codes are correct before removing the old copy. Keep the plaintext export private and delete it securely when you no longer need it.

## Add your first code

Enable two-step verification in the website's security settings and choose an authenticator app. When the site displays a QR code:

1. Open Auri, click the gear in the upper-right corner, then choose **Keys → Add key**.
2. Choose **Scan QR code on page**. Drag a rectangle around the entire QR code, including the clear space around it. If the site only provides a text key, enter it manually instead.
3. Check the name and note, then choose **Save key**. Return to the website and enter the code from Auri to finish setup.

Keep the website's recovery codes somewhere safe. Deleting a key from Auri does not turn off two-step verification on that website.

**Moving from another authenticator?** Open **Settings → Backup → Import keys** and select an Auri JSON or Authenticator TXT file. Auri skips duplicates and keeps your existing keys. Check that you can sign in before removing your old authenticator.

## Fill a code when signing in

Click the verification code field on the login page, open Auri, then click the matching code. If Auri cannot fill the field, it copies the code so you can paste it yourself.

Auri shows keys matching the current website first. If nothing matches, it shows all keys. **Check the browser address bar before filling a code.** A name or icon alone does not prove a website is genuine.

### Match your usual websites

Auri matches websites by key name by default. For example, a key named `Aliyun` can match `signin.aliyun.com`. If a site does not match, open **Settings → Keys**, select the key, and enter domains under **Website domains**, one per line:

```text
example.com
*.example.com
```

The first line matches only `example.com`; the second matches subdomains such as `login.example.com`. Once you add domain rules, Auri uses only those rules for that key. To always see every key, turn off **Automatically filter by current site** in **Settings → Prefs**.

## Supported formats and limits

- Time-based codes (TOTP), with SHA-1, SHA-256 or SHA-512, 6 or 8 digits, and periods from 1 to 300 seconds. Use the settings supplied by the website.
- QR scanning accepts standard `otpauth://totp/` setup codes, not ordinary web links, counter-based HOTP codes or proprietary migration QR codes.
- File import accepts Auri JSON or UTF-8 Authenticator TXT with one TOTP URL per line. An arbitrary JSON export from another app is not an Auri backup. Files must be at most 1 MiB; a vault can contain up to 1,000 keys. Auri validates the whole import before saving, so an invalid entry does not leave a partial import.

## Interface language

Auri uses your browser's interface language by default: Simplified Chinese for Chinese browsers and English for other languages. Open **Settings → Prefs → Language** to choose **Use browser language**, **Chinese (Simplified)** or **English**. This choice stays on the current device and does not sync with your keys.

## Backups and moving devices

Open **Settings → Backup**. To move to another computer, choose **Export JSON** under **Export to device**, then **Import keys** on the new computer. This preserves names, notes and website rules without overwriting keys already on the new device.

| What you want to do | Choose |
| --- | --- |
| Add keys to your existing list | **Import keys**, using Auri JSON or Authenticator TXT |
| Move to another authenticator | **Export TXT**; one `otpauth://totp/` URL per line, without website rules |
| Replace all keys with a local JSON backup | **Restore backup**; back up the current list before confirming |
| Save an encrypted copy to your own storage | **Remote backup**, using Google Drive, WebDAV or a Git repository |
| Sync keys and preferences within the same browser and browser account | **Browser sync**, separate from manual remote backups; see below |

**Exported JSON and TXT files are not encrypted.** Anyone with the file can generate your codes. Keep exports safe. Do not share them or upload them to public repositories.

### Remote backups

Choose a backup location, enter a backup password of 12 to 256 characters, then click **Encrypt and back up**. Auri encrypts the data on your device before uploading it. Backups are manual: create a new one after adding or changing keys. Remote backups and browser sync are separate features; they do not share a password or storage space.

On a new device, select the original backup location, enter the original password, and choose **Restore from remote backup**. After you confirm, the backup **replaces all local keys**. Auri does not save backup passwords and cannot decrypt a backup if you forget yours. Keep it separately.

### Browser sync

Since 0.6.0, browser sync uses the browser account and its sync provider as its trust boundary; see the disclosure below.

- **Requirements:** Use the same browser (Chrome or Edge), browser account and extension ID, with the browser's extension sync enabled. Chrome and Edge do not sync with each other, and different extension IDs do not share data. Once an existing device has uploaded its sync data, it does not need to be online or respond when another device joins.
- **Getting started and upgrading:** Turn on extension sync in your browser and **Browser sync** in **Settings → Prefs** on a device holding your keys. Devices that already have keys require explicit opt-in. After upgrading to 0.6.0, accept the renewed data use notice before sync resumes on each device. A new, empty profile joins automatically after you accept the notice and the updated device's uploaded data is available; it does not need the source device to be online or respond. A new profile cannot decrypt old encrypted-only cloud data: first update a device that holds the keys, accept the notice, enable sync and let it upload. Update all devices. Upgrading preserves local keys and manual encrypted backups; do not uninstall Auri.
- **What syncs:** Key entries, including names, notes, matching domains and code settings, plus theme, compact layout and site filtering preferences. Backup locations, permissions, credentials, language choices and data use consent do not sync.
- **What the sync provider can read:** Browser sync sends readable key entries—including names, notes, matching domains and code settings—and theme, compact-layout and site-filtering preferences through the browser's extension sync service. Google (Chrome) or Microsoft (Edge) can access this sync data. Auri adds no encryption to browser-sync data; compression or encoding used for storage is not encryption. Chrome or Edge's own account security and network transport protections still apply; Auri adds no application-level sync encryption. No separate Auri sync password is used. Trust your browser account and provider; this does not protect against account compromise or provider access or tampering. Protect your account, especially on shared computers. Backup locations, permissions, credentials, language choices and data-use consent do not sync.
- **Timing and limits:** Delivery depends on your browser's sync service. Updates may be delayed, and offline devices receive them after reconnecting. The sync storage limit is 102,400 bytes (about 100 KB), with 8,192 bytes per item and up to 512 items. If these limits are exceeded, Auri pauses sync and shows an error. It does not truncate data or undo saved changes.
- **Turning sync off:** Disabling sync on this device stops future syncing but keeps local data, uploaded cloud copies and data on other devices. Sync is not a backup and cannot immediately revoke devices that have already joined. To revoke access, reset two-step verification on the relevant websites and manage your browser account or clear its sync data.

<details>
<summary>How do I set up Google Drive, WebDAV or a Git repository?</summary>

**Google Drive**

1. Enable the Drive API in Google Cloud and configure the OAuth consent screen. If your application is in testing, add your Google account as a test user.
2. Create a **Web application** OAuth client. Copy the full redirect URL shown under **How do I set up Google Drive?** in Auri into the authorized redirect URI list, including the trailing `/`.
3. Enter the client ID in Auri and sign in to authorize access. Backups go into the app-specific folder. On another device, use the same Google account and Cloud project, and register the redirect URL shown on that device.

**WebDAV**

Enter the full HTTPS file URL, username and app password, for example `https://cloud.example.com/backups/auri-backup.json`. Create the directory first. The server must support GET, PUT and strong ETags so Auri can check whether a file changed before updating it.

**GitHub or GitLab**

Use a private repository where possible. Enter its HTTPS URL, an existing branch and the backup file path. Defaults are `main` and `auri-backup.json`. A GitHub token needs read/write Contents access to the target repository. For GitLab, you can use an `api` token limited to that project. Every backup creates a commit; older versions remain in repository history.

</details>

## Privacy and security

- **Local storage:** Since 0.4.1, Auri encrypts your key list and any backup locations you choose to remember using AES-256-GCM. When upgrading from 0.4.0, open the extension and accept the new privacy notice to complete migration. Your browser decrypts the data automatically; anyone who can use your browser profile can still view and export keys.
- **Browser sync:** After you enable sync or a new device joins following consent, Auri sends readable keys, names, notes, matching domains, code settings and display preferences through the browser's extension sync service. Google provides Chrome sync and Microsoft provides Edge sync; those providers can access this data. Auri does not add encryption to browser-sync data; compression or encoding is not encryption. This describes the sync payload, not the security of network transport. The `storage` and `alarms` permissions support sync. The background worker saves preferences and handles sync; it does not read page contents. See the [privacy policy](https://yhyzgn.github.io/auri/privacy.en.html).
- **QR scanning:** Selecting an area temporarily captures the visible page. Auri reads only the selected area and never saves or uploads the screenshot.
- **Site icons:** Auri requests icons from the corresponding websites. Sites can see your IP address and request time; requests do not contain secret keys or verification codes.
- **Clipboard:** Other apps or clipboard history may retain copied codes.
- **Remote backups:** You do not need remote backups to generate codes. Remove optional access in **Settings → Access**; this does not delete remote files.
- **Sync is not a backup:** Keep offline exports or manual remote backups and your website recovery codes. Browser sync does not require an extra master password or sync password; manual remote backups still use the separate password you choose.

You can also read the complete [privacy policy](https://yhyzgn.github.io/auri/privacy.en.html) offline in **Settings → About**.

## Quick troubleshooting

- **Codes are rejected:** Enable automatic date and time on your device and check the algorithm, number of digits and period against the website. Wait for a new code and try again; do not delete your original authenticator before a successful sign-in.
- **QR scanning does not start:** Open the ordinary web page containing the setup QR code, then open Auri from its toolbar icon. Internal browser pages, extension pages and other protected pages cannot be scanned. Select the entire QR code and its blank margin; Esc cancels.
- **A code is not filled:** Click the intended input first, then open Auri from the toolbar. Filling cannot reach fields in cross-origin frames or closed shadow roots. If filling fails, paste the copied code manually. Website matching only filters the list; it is not access control.
- **New devices do not receive keys:** Check that both devices use the same browser, account and extension ID, and that extension sync is enabled in the browser. Update every device to 0.6.0 and accept the renewed notice before sync resumes. On the device holding your keys, enable **Settings → Prefs → Browser sync** and wait for its data to upload; an empty new profile joins after it accepts the notice, even if that device is offline. A new profile cannot read older encrypted-only cloud data. Do not uninstall Auri; the update preserves local keys and manual encrypted backups.
- **Storage or saving fails:** Close and reopen Auri to load the latest data. Do not uninstall and reinstall it to troubleshoot: that can permanently erase local keys. Use a separate backup or the website's recovery codes if needed.

## Help and feedback

See [Help](SUPPORT.md) if something goes wrong. Remove secret keys, codes and QR codes from reports, and never attach backup files. For security issues, contact us privately using the [security reporting guide](SECURITY.md).

[MIT license](LICENSE) · [Third-party notices](public/third-party-notices.txt)
