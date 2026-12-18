# Auri for Microsoft Edge

## Current 0.6.0 Microsoft Edge Add-ons submission

### What's new in 0.6.0

Browser sync is optional. After each device accepts the renewed notice, devices with existing keys must explicitly enable sync. An empty new profile can join after the updated key-holding device uploads the new protocol; that device does not need to stay online or reply. Edge controls delivery timing, so updates are not necessarily immediate. New profiles cannot decrypt legacy encrypted-only sync data from 0.5.x; update a device that still has the keys, renew consent and upload before adding a new profile. Browser sync sends readable key records (keys, names, notes, matching domains and code settings) and display preferences to Microsoft through Edge sync. Auri adds no encryption; compression or encoding is not encryption. Edge account protections and network transport security remain part of the browser service. Sync is not a backup. Manual remote backups remain separately encrypted with the passphrase you choose.

### Microsoft Edge Add-ons description for 0.6.0

Open Auri from the Edge toolbar to find a verification code for the site you're visiting. Check the address, then click the code to fill it in. If Auri can't fill the field, it copies the code so you can paste it. Add keys manually or scan a TOTP QR code on a setup page. Auri reads the selected area locally and discards the temporary screenshot. Codes work offline.

Add notes and matching domains to organize entries. Auri filters by the current site when possible and can show all keys instead. Your local key list remains encrypted with AES-256-GCM. Exported JSON and TXT files are unencrypted. Manual remote backups remain separate: Auri encrypts them on your device with a backup passphrase before uploading.

Optional Edge sync sends readable keys, names, notes, matching domains, code settings and display preferences to Microsoft through Edge sync. Auri does not add app-level encryption; compression or encoding is not encryption. This disclosure concerns the sync payload, not network transport security. Use the same Edge account and extension ID with extension sync enabled. Existing-key devices require explicit opt-in and renewed consent after upgrading. A new empty profile can join after consent and after an upgraded device uploads; the source device need not stay online or reply. Edge determines delivery timing, so sync may be delayed. New profiles cannot decrypt older encrypted-only 0.5.x sync data; update and consent on a device holding the keys, enable sync and upload first. Browser sync is not a backup, and turning it off does not delete existing cloud or device copies. Limits are 102,400 bytes total, 8,192 bytes per item and 512 items; exceeding them pauses sync without truncating or reverting saved changes.

### Current permission disclosure

`storage` supports local sync status and readable browser extension sync records. `alarms` schedules sync checks and retries. The background worker handles sync without reading web pages.

## Historical release notes: 0.5.2 and earlier (not current listing text)

## What's new in 0.5.2

Confirmation dialogs for deleting keys, exporting JSON or TXT, restoring local or remote backups, and replacing legacy keys now stay inside the extension window. Long notices scroll independently while the title, Cancel and Confirm buttons remain visible.

Press Esc or choose Cancel to stop without downloading a file or changing keys. Keyboard focus returns to the button that opened the dialog. Long key names and small windows are supported in English and Simplified Chinese, with both light and dark themes.

This update adds no permissions and does not change key storage or browser sync.

## What's new in 0.5.1

Choose English, Simplified Chinese or Use browser language under Settings → Prefs → Language. Auri follows Edge's language by default. A manual language choice stays on the current device and does not sync.

The browser sync confirmation now scrolls so you can read the complete notice in the toolbar popup. Sync stays off until you accept.

The default README is now in English, with Chinese, Japanese, Spanish, French and German editions. It adds migration guidance, supported formats, import limits and troubleshooting. The Edge Add-ons badge remains disabled until the first store listing is available. Documentation languages do not add interface languages; the interface supports English and Simplified Chinese.

## Release notes for 0.4.1

Generate six- or eight-digit verification codes in Microsoft Edge, even when you're offline. Add a key from a QR code or enter it manually, then click a code to fill it in on a sign-in page.

Version 0.4.1 encrypts your saved verification keys and remembered backup locations on this device. If you're upgrading, Auri migrates existing records after you accept the updated data notice. You don't need a master password. Auri now warns you before exporting unencrypted keys to JSON or TXT. Existing exports remain unchanged.

## Microsoft Edge Add-ons description for 0.4.1 and 0.5.0

When a website asks for a two-step verification code, open Auri from the Edge toolbar. It shows matching entries first. If nothing matches, you'll see the full list. Check the site address, then click the code to fill it in. If the page doesn't support direct filling, Auri copies the code for you to paste.

To add a key, select a QR code on the website's setup page or type in the key. Auri temporarily captures the visible tab and reads the selected area on your device. It discards the screenshot after scanning. Check the details before saving.

Add notes and set multiple website rules for each entry. You can turn off site filtering in Preferences. Site icons load directly from websites, which may see your IP address and the time of the request.

Auri generates time-based one-time passwords locally. No Auri account is required. Your Edge profile holds the encryption key, so anyone who can use your unlocked profile can use your verification codes. Keep your website recovery codes in a safe place.

You can import Auri JSON or Authenticator TXT files. Imports skip duplicates, while a JSON restore replaces your entire list. Both export formats contain unencrypted keys. Choose JSON to preserve website rules.

You can also create a backup in Google Drive, WebDAV, GitHub or GitLab. Auri encrypts the file locally with a separate backup passphrase before uploading it. Google Drive requires your own Google Cloud client. Backups run only when you start them.

### Notes for certification — 0.4.1

The interface is in Simplified Chinese. Accept the data notice, open Settings (设置), choose Add key (添加密钥) and enter a sample TOTP key. Save it and return to the code list. Disconnect from the network to verify that codes still refresh. Export to JSON to check the warning about unencrypted keys. No Auri account or external backup service is required for these steps. Use test data only.

## Auri 0.5.0 — optional Edge sync

### What's new in 0.5.0

Auri now follows the display language in Microsoft Edge. The interface, QR scanner and privacy notice are available in English and Simplified Chinese. Other languages use English.

Auri can now sync your verification keys, notes, website rules and display preferences across devices signed in to the same Microsoft account in Edge. Enable extension sync in Edge, then open Settings → Preferences → Browser Sync (设置 → 偏好设置 → 浏览器同步) in Auri.

Install the same Edge Add-ons extension on each device. An empty profile joins after you accept the data notice. A profile with existing keys needs your approval in Preferences. Keep a connected device online during setup.

Auri encrypts records on your device before sending them through Edge sync. Protect your Microsoft account, since devices that join can view, edit and delete your keys. Updates may take time. Deletions and restores also sync. Disabling sync leaves existing copies in place. Keep a separate backup. Edge and Chrome sync independently.

### Additional notes for certification

Auri uses `storage` for local sync status, public device keys and encrypted sync records. It uses `alarms` to check for changes and retry interrupted transfers. The background worker does not read web pages. Sync excludes backup locations, credentials and website permissions.

Use two dedicated Edge profiles on the same test account. Turn on sync on the first profile, then accept the data notice on an empty second profile. Check that a sample key appears and that changing the theme on one device updates the other. Turn off sync and verify that local codes still work.
