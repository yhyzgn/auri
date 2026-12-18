# Auri for Chrome

## What's new in 0.5.2

Confirmation dialogs for deleting keys, exporting JSON or TXT, restoring local or remote backups, and replacing legacy keys now stay inside the extension window. Long notices scroll independently while the title, Cancel and Confirm buttons remain visible.

Press Esc or choose Cancel to stop without downloading a file or changing keys. Keyboard focus returns to the button that opened the dialog. Long key names and small windows are supported in English and Simplified Chinese, with both light and dark themes.

This update adds no permissions and does not change key storage or browser sync.

## What's new in 0.5.1

Choose English, Simplified Chinese or Use browser language under Settings → Prefs → Language. Auri follows Chrome's language by default. A manual language choice stays on the current device and does not sync.

The browser sync confirmation now scrolls so you can read the complete notice in the toolbar popup. Sync stays off until you accept.

The default README is now in English, with Chinese, Japanese, Spanish, French and German editions. It includes the Chrome Web Store install link, development-to-store migration steps, supported formats, import limits and troubleshooting. Documentation languages do not add interface languages; the interface supports English and Simplified Chinese.

## What's new in 0.4.1

Auri now encrypts your saved two-step verification keys and any backup locations you choose to remember. After you accept the updated data notice, Auri migrates existing records on this Chrome profile. You can keep using Auri without a master password.

Before you export a JSON or TXT file, Auri asks you to confirm that the file will contain unencrypted keys. This update leaves earlier exports unchanged.

## Chrome Web Store description for 0.4.1 and 0.5.0

Open Auri from the Chrome toolbar to find a verification code for the site you're visiting. Check the address, then click the code to fill it in. If Auri can't fill the field, it copies the code so you can paste it yourself.

Add a key by entering it manually or by selecting a QR code on a setup page. Auri captures the visible tab temporarily, reads the selected area on your device and discards the image. Review the details before saving. Six- and eight-digit time-based codes work offline.

You can add a note and match a key to several domains or subdomains. When no entry matches, Auri shows all your keys. You can also turn off filtering. Loading site icons may contact those websites directly and reveal your IP address and the time of the request.

Auri requires no separate account. Chrome keeps the encryption key in your local profile, so anyone with access to that unlocked profile can use your codes. Keep a separate copy of your recovery codes.

Import Auri JSON or Authenticator TXT files to move your keys. Imports skip duplicates. A JSON restore replaces your current list. Both export formats contain unencrypted keys, and only JSON preserves website rules.

For a separate encrypted backup, choose Google Drive, WebDAV, GitHub or GitLab. Auri encrypts the backup on your device with a passphrase you choose. Google Drive requires your own Google Cloud client. Backups run only when you start them.

## Auri 0.5.0 — optional Chrome sync

### What's new in 0.5.0

Auri now follows Chrome’s display language. The interface, QR scanner and privacy notice are available in English and Simplified Chinese. Other languages use English.

You can now keep your verification keys, website rules, theme, compact layout and site filtering preferences in sync across Chrome devices. Enable extension sync in Chrome and turn on Browser Sync in Auri under Settings → Preferences (设置 → 偏好设置 → 浏览器同步). No extra password is required.

Sign in to the same Google Account and use the same Chrome Web Store extension on each device. A fresh profile joins after you accept the data notice. If the profile already has keys, turn on sync there too. Keep a connected device online while the new one joins.

Auri encrypts your data before sending it through Chrome sync. Protect your Google Account, since new devices on the account can read and change your keys. Changes can take time to arrive. Deletions and restores sync too. Turning sync off keeps existing copies. Keep an independent backup. Chrome and Edge sync separately.

### Notes for reviewers

The `storage` permission stores local sync status and exchanges encrypted records and public device keys through Chrome sync. The `alarms` permission lets the background worker check for changes and retry interrupted transfers. The worker does not inspect web pages. Backup credentials, backup locations and site permissions stay out of sync.

Test with a sample key and two dedicated Chrome profiles on the same test account. Enable sync on the first profile, accept the data notice in an empty second profile and wait for the entry to appear. Rename the entry on the second profile and check the first. Offline code generation remains available with sync disabled.
