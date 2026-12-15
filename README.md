<h1 align="center">
  <img src="docs/images/auri.png" alt="Auri · 浏览器里的动态验证码。浅色主页展示网站名称、验证码和倒计时。" width="100%" />
</h1>

<p align="center">Auri 是一款浏览器两步验证扩展。验证码在本机生成，离线也能用，无需主密码。</p>

<p align="center">
  <a href="https://github.com/yhyzgn/auri/releases"><strong>下载 Auri</strong></a> ·
  <a href="CHANGELOG.md">更新记录</a> ·
  <a href="SUPPORT.md">使用帮助</a>
</p>

<p align="center">
  <a href="docs/images/settings.png"><img src="docs/images/settings.png" alt="导入与备份：合并 JSON 或 TXT 文件、导出密钥、加密备份到远端，或从备份恢复。" width="408" /></a>
  <a href="docs/images/qr.png"><img src="docs/images/qr.png" alt="扫码添加：框选网页二维码后，在确认页核对密钥名称和验证参数再保存。" width="408" /></a>
</p>

## 安装

1. 在 [GitHub Releases](https://github.com/yhyzgn/auri/releases) 的 **Assets** 中下载文件名以 `-chrome.zip` 结尾的安装包，解压到一个准备长期保留的文件夹。不要选 `Source code`。
2. 在 Chrome 124 或更高版本中打开 `chrome://extensions`，开启「开发者模式」。使用 Microsoft Edge 时打开 `edge://extensions`。
3. 点击「加载已解压的扩展程序」，选择包含 `manifest.json` 的文件夹。把 Auri 固定到工具栏，方便登录时打开。

**更新时不要卸载 Auri。** 先备份密钥，再把新版解压到原来的文件夹，在扩展管理页点击 Auri 的刷新按钮。卸载扩展会删除本地密钥。

<details>
<summary>没有找到安装包？从源码构建</summary>

安装 Node.js 22+ 和 Bun 1.3.14+，在项目根目录运行：

```sh
bun install --frozen-lockfile
bun run build
```

按上面的步骤加载 `.output/chrome-mv3/` 文件夹。

</details>

## 添加第一个验证码

在网站的安全设置中开启两步验证，选择使用身份验证器。等网站显示二维码后：

1. 打开 Auri，点击右上角的齿轮，进入「密钥」→「添加密钥」。
2. 点击「从网页框选二维码」，拖动鼠标框住完整的二维码和四周留白。网站只提供文字密钥时，也可以手动填写。
3. 核对名称和备注，点击「保存密钥」。回到网站，输入 Auri 生成的验证码，完成绑定。

请把网站提供的恢复码另存到安全的地方。删除 Auri 里的密钥并不会关闭网站的两步验证。

**已经在用其他验证器？** 打开「设置」→「备份」→「导入密钥」，选择 Auri JSON 或 Authenticator TXT 文件。Auri 会跳过重复项，保留已有密钥。确认能正常登录后，再移除旧验证器。

## 登录时填入验证码

在登录页点一下验证码输入框，再打开 Auri，点击对应的验证码。无法直接填入时，Auri 会将验证码复制到剪贴板，你可以手动粘贴。

Auri 会优先显示当前网站的密钥。没有匹配项时，所有密钥都会显示。**填充前请核对浏览器地址栏**，不要只凭名称或图标判断网站是否可信。

### 让 Auri 认出常用网站

默认情况下，Auri 会根据密钥名称匹配网站。例如，名为 `Aliyun` 的密钥可以匹配 `signin.aliyun.com`。如果网站没匹配上，打开「设置」→「密钥」，选中对应条目，在「匹配网站」中填写域名，每行一个：

```text
example.com
*.example.com
```

第一行匹配 `example.com` 本身，第二行匹配 `login.example.com` 等子域名。填写后，Auri 只按这些规则筛选。想一直查看全部密钥，可以在「设置」→「偏好」中关闭「自动筛选当前网站」。

## 备份与换机

打开「设置」→「备份」。如果只是换一台电脑，建议选「导出到本机」→「导出 JSON」，然后在新电脑上选择「导入密钥」。这样能保留名称、备注和网站规则，也不会覆盖新电脑上已有的密钥。

| 你想做什么 | 选择 |
| --- | --- |
| 把密钥添加到现有列表 | **导入密钥**，选择 Auri JSON 或 Authenticator TXT |
| 转到其他验证器 | **导出 TXT**，每行一个 `otpauth://totp/` 地址，不含网站规则 |
| 用本机保存的 JSON 替换全部密钥 | **恢复备份**，确认前先备份当前列表 |
| 把加密副本保存在自己的网盘或仓库 | **远程备份**，选择 Google Drive、WebDAV 或 Git 仓库 |

**导出的 JSON、TXT 文件未加密。** 拿到文件的人也能生成验证码。请妥善保管，不要把文件发给他人或上传到公开仓库。

### 远程备份

选择备份位置，设置一个 12 至 256 个字符的备份口令，再点击「加密备份」。Auri 在本机加密后才上传，不会自动同步。添加或修改密钥后，记得重新备份。

换设备时，选择原来的备份位置，输入原口令，点击「从远端恢复」。确认后，备份会**替换本机全部密钥**。Auri 不保存备份口令，忘记口令就无法解密，请另行保管。

<details>
<summary>如何配置 Google Drive、WebDAV 或 Git 仓库？</summary>

**Google Drive**

1. 在 Google Cloud 中启用 Drive API，配置授权同意屏幕。如果应用处于测试阶段，把自己的 Google 账号添加为测试用户。
2. 创建「Web 应用」类型的 OAuth 客户端。把 Auri「如何配置 Google Drive？」中显示的重定向地址完整复制到已获授权的重定向 URI 列表，保留末尾的 `/`。
3. 在 Auri 中填入客户端 ID 并登录授权。备份保存在应用专用文件夹中。换设备时使用同一 Google 账号和 Cloud 项目，并登记新设备显示的重定向地址。

**WebDAV**

填写包含文件名的完整 HTTPS 地址、用户名和应用密码，例如 `https://cloud.example.com/backups/auri-backup.json`。请先创建目录。服务器需支持 GET、PUT 和强 ETag，以便更新前检查文件是否被改动。

**GitHub 或 GitLab**

建议使用私有仓库。填写仓库的 HTTPS 地址、已有分支和备份文件路径，默认使用 `main` 分支和 `auri-backup.json`。GitHub 令牌需要目标仓库的 Contents 读写权限；GitLab 可使用仅限该项目的 `api` 令牌。每次备份都会新增一次提交，旧版本仍保留在仓库历史中。

</details>

## 隐私与安全

- **本地存储**：从 0.4.1 起，Auri 使用 AES-256-GCM 加密密钥列表和你选择记住的备份位置。从 0.4.0 升级后，请打开扩展并确认新的隐私说明，完成迁移。浏览器会自动解密，能使用你浏览器的人仍能查看和导出密钥。
- **网页扫码**：框选时，浏览器会临时截取当前可见页面。Auri 只识别选中区域，不保存或上传截图。
- **网站图标**：Auri 会向对应网站请求图标。网站可以看到你的 IP 地址和请求时间，图标请求不包含密钥或验证码。
- **剪贴板**：其他应用或剪贴板历史可能保留复制的验证码。
- **远程备份**：不使用远程备份也能正常生成验证码。你可以在「设置」→「权限」中移除授权，这不会删除远端文件。

完整的[隐私政策](https://yhyzgn.github.io/auri/privacy.html)也可以在「设置」→「关于」中离线阅读。

## 帮助与反馈

遇到问题请查看[使用帮助](SUPPORT.md)。反馈时请隐去密钥、验证码和二维码，不要附上备份文件。发现安全问题，请按[安全报告指南](SECURITY.md)私下联系。

[MIT 许可证](LICENSE) · [第三方许可声明](public/third-party-notices.txt)
