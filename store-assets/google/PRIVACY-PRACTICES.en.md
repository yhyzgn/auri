# Auri 0.5.2 · Chrome Web Store · Privacy practices

[打开 Auri 编辑页](https://chrome.google.com/webstore/devconsole/df645e93-4542-40cc-b100-394169d02f85/nhhjmpknnnhjobdflpeleniacedkmgea/edit) → 隐私权规范。按页面顺序复制以下英文。保存草稿前，请确认已填入本版新增的 storage 和 alarms 两项。

## 单一用途说明

```text
Auri helps users sign in with time-based one-time passwords (TOTP). It stores their verification keys, generates codes locally, and fills a code into the current sign-in page when the user clicks it. QR scanning, file import and export, optional encrypted backups, and optional browser sync let users add, transfer, and recover those same keys.
```

## clipboardWrite

```text
When the user clicks a verification code and Auri cannot fill it into the current page, Auri copies that code to the clipboard so the user can paste it manually. Auri does not read the clipboard.
```

## activeTab

```text
When the user clicks the Auri toolbar icon, Auri temporarily accesses the current tab's URL to find matching keys and identify the page where the user wants to fill a code. When the user selects a QR code, Auri briefly captures the visible tab, decodes the selected area locally in memory, and discards the screenshot. Auri does not upload screenshots or keep a browsing history.
```

## scripting

```text
When the user clicks a code, Auri runs a bundled script in the current page to identify the verification field from its attributes, labels, and hints. It checks existing values to avoid overwriting text, fills the selected code, and returns only the result to the extension. For QR scanning, Auri displays a temporary selection overlay that returns the selected coordinates and is removed after completion, cancellation, or timeout.
```

## storage

```text
Auri uses chrome.storage.local to remember this device's sync settings and status. For optional browser sync, chrome.storage.sync exchanges encrypted verification keys, entry names, notes, website rules, and display preferences, along with public device keys and encrypted key material needed to connect devices. Auri encrypts sensitive records locally before sending them through Chrome sync.
```

## alarms

```text
While browser sync is enabled, Auri schedules a check every five minutes to receive updates and retry interrupted transfers, even when the popup is closed. This lets changes to verification keys and preferences reach other devices on the same browser account. Auri removes the alarm when the user turns off sync on this device.
```

## identity（可选）

```text
Auri requests this optional permission only when the user chooses to back up to or restore from Google Drive. It uses chrome.identity.launchWebAuthFlow to authorize access through accounts.google.com. Auri requests only the drive.appdata scope to read and write its encrypted backup in its private application data folder. It does not retain access tokens after the operation.
```

## 主机权限（可选）

```text
Auri supports encrypted backups to Google Drive, WebDAV, GitHub, and GitLab. Users can choose their own WebDAV or self-hosted Git servers, so their domains cannot be listed in advance. Auri declares https://*/* as optional and requests access only to the selected HTTPS API host when the user starts a backup or restore. Google Drive uses www.googleapis.com. Users can revoke access in Settings. Local code generation works without these permissions.
```

## 远程代码

No, I am not using remote code.

如需说明，可使用以下文字。

```text
Auri bundles all executable code, including the QR decoder, in the extension package. It treats site icons, API responses, and backup files as data and never executes them as code.
```

## 英文隐私政策

https://yhyzgn.github.io/auri/privacy.en.html
