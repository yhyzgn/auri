<h1 align="center">
  <img src="docs/images/auri.png" alt="Auri · 浏览器里的动态验证码。浅色主页展示网站名称、验证码和倒计时。" width="100%" />
</h1>

<p align="center">Auri 在本机生成验证码，无需主密码。打开扩展，点一下匹配的网站即可尝试填充。</p>

<p align="center">
  <a href="docs/images/settings.png"><img src="docs/images/settings.png" alt="导入与备份：合并 JSON 或 TXT 文件、导出密钥、加密备份到远端，或从备份恢复。" width="408" /></a>
  <a href="docs/images/qr.png"><img src="docs/images/qr.png" alt="扫码添加：框选网页二维码后，在确认页核对密钥名称和验证参数再保存。" width="408" /></a>
</p>

<p align="center"><sub>截图使用模拟数据。点击图片可查看大图。</sub></p>

## 在本地 Chrome 使用

需要 Chrome 124+。生产构建已位于 `.output/chrome-mv3/`。

1. 打开 `chrome://extensions`，启用“开发者模式”。
2. 点击“加载已解压的扩展程序”，选择工程目录内的 `.output/chrome-mv3/`，不是工程根目录。
3. 若已经加载旧版，点击 Auri 的刷新按钮，确认版本为 **0.3.5**。不要卸载重装，以免丢失浏览器内数据。
4. 固定工具栏 Auri 图标。首次使用时阅读数据处理与明文风险说明，主动勾选并点击“我已了解并继续”；之后无需创建、输入主密码或解锁。

首次确认适用于工具栏、独立页面、导入恢复与扫码入口；未确认前不会挂载密钥界面、读取本地密钥、查询当前网址或启动扫码。可直接关闭页面，原有密钥不删除。确认版本仅保存在本机，数据处理说明变化后重新确认。确认不是加密，也不替代浏览器授权。

## 导入与备份

点右上角齿轮进入“设置 → 导入与备份”。文件导入、恢复和远程备份在独立标签页操作。**本地密钥和导出的 JSON、TXT 文件都是明文。** 请妥善保管，核对验证码前保留原验证器和网站恢复码。

- **导入密钥**支持 Auri v2 JSON 和 Authenticator TXT。整份文件校验通过才合并。密钥、算法、位数和周期均相同的条目会跳过，已有名称、备注和网站规则不变。TXT 出错只提示行号和原因，不显示密钥。
- **导出 JSON** 适合完整迁移密钥，保留标识、名称、备注、验证码参数和网站规则。备份不含界面偏好。选择“恢复备份”并确认后，JSON 中的密钥会替换全部本地密钥。
- **导出 TXT** 适合与其他验证器交换。UTF-8 文本每行一个标准 `otpauth://totp/` 地址，支持 BOM 和 CRLF。导出不含标识和网站规则，空备注用名称代替。名称或备注含冒号、编码后文件过大时请改用 JSON。

支持 SHA1／SHA256／SHA512、6／8 位、1–300 秒周期，默认 SHA1／6 位／30 秒。每份明文文件最多 1 MiB，本地列表最多 1000 条。不支持 HOTP 或其他产品专有加密备份。

## 远程备份

在“导入与备份 → 远程备份”选择“备份位置”。只有点击“加密备份”或“从远端恢复”才连接备份服务，不自动同步。“记住备份位置”默认关闭。勾选后，成功操作时在本机保存最近的服务类型和位置参数，可在此页清除。请勿把令牌或密码写入地址。Auri 不保存服务凭据或备份口令。

| 备份位置 | 首次设置 |
| --- | --- |
| Google Drive | 在 Google Cloud 启用 Drive API，配置同意屏幕，测试阶段添加测试用户。创建“Web 应用”OAuth 客户端，原样登记“如何配置 Google Drive？”下的重定向 URI，保留末尾斜杠。在 Auri 只填公开客户端 ID。在 `accounts.google.com` 授权，仅申请 `drive.appdata`，文件位于应用专用的 `appDataFolder/auri-backup.json`。换设备时使用同一 Google 账号和 Cloud 项目，并登记新设备显示的重定向 URI。 |
| WebDAV | 填写已有目录下包含文件名的完整 HTTPS 地址、用户名和应用密码。服务需支持 GET、PUT 和强 ETag 条件更新。 |
| Git 仓库 | 选择 GitHub（含 Enterprise Server）或 GitLab（含自托管），填写已有仓库的 HTTPS 地址、已有分支（默认 `main`）及文件路径（默认 `auri-backup.json`）。每次备份会新增提交，强烈建议使用私有仓库。GitHub 令牌需有目标仓库 Contents 读写权限，GitLab 可用仅限该项目的 `api` 令牌。 |

输入独立的 **12–256 字符备份口令**，另行妥善保管。Auri 在本机用 PBKDF2-SHA256（600000 次迭代）派生密钥，用 AES-256-GCM 加密后上传。已有文件须先用该口令成功解密才能覆盖。遗忘口令后无法找回，服务商仍可能保留历史版本或 Git 提交。

从远端恢复时使用原位置和原口令。本地解密、校验并确认后会替换全部当前密钥，请先保留本地 JSON 副本。恢复到本机的密钥仍是明文。

## 从网页框选二维码添加

1. 在普通 HTTP/HTTPS 网页上显示服务提供的 TOTP 设置二维码，再点击工具栏中的 Auri。
2. 进入“设置 → 密钥管理 → 添加密钥”，点击“从网页框选二维码”。入口会在操作前说明临时截图用途。
3. 在网页上拖动框选完整二维码及其留白，可从任意方向拖动；Esc 或取消按钮退出。支持键盘方向键移动选点、Enter 开始与结束框选。
4. 识别成功后，在独立扩展标签页核对名称、备注和验证参数，再点击“保存密钥”。重复密钥按现有规则跳过，不覆盖已有记录。

扫描使用原有 `activeTab` + `scripting`，不新增全站、摄像头或后台监听权限。独立扫描标签页在工具栏弹窗关闭后继续工作；关闭扫描标签页会撤销网页框选层，新框选会替代同页旧框选。浏览器先临时截取当前可见页面，再仅解码所选区域；截图不落盘、不上传。坐标按截图像素与 CSS 视口比例转换，适配屏幕缩放；请只框选一个清晰、完整的二维码。

仅支持与 txt 导入相同的标准 `otpauth://totp/`，不支持 HOTP、普通网址二维码或其他产品专有迁移二维码。受限页面、缺少临时授权、切换标签页或页面变化时明确提示，不会改扫另一页，也不会自动保存无效内容。

## 设置与网站匹配

所有密钥共用一个本地列表。点首页右上角的齿轮进入设置，顶部有“密钥、备份、偏好、权限、关于”五个分区。

- **密钥管理**　点“添加密钥”扫码或手动填写。选择已有条目后可编辑密钥名称、备注和匹配网站，点“保存修改”生效。删除本地条目不会关闭网站的两步验证。
- **导入与备份**　“导入密钥”可合并 JSON 或 TXT。“导出到本机”提供两种明文格式。“远程备份”可手动加密备份或恢复。“恢复备份”会用所选 Auri JSON 替换全部本地密钥。
- **偏好设置**　选择跟随系统、浅色或深色主题，调整紧凑排列和当前网站自动筛选。设置保存在本机。
- **权限管理**　查看必要权限和已授权的备份网站。在“远程备份的可选权限”中，点对应网站旁的“移除授权”或点“移除身份授权”。也可打开“浏览器权限设置”。
- **关于**　查看版本、明文存储风险、网站图标、填充与扫码说明，以及可离线阅读的隐私政策。

移除浏览器授权不会撤销服务端授权，也不会删除远端文件。请到相应服务管理 OAuth 授权、应用密码、令牌和备份。要清除本机记录的位置，可在“远程备份”点“清除已记住的位置”。

### 网站图标

显示验证码时，若网站规则只有一个精确域名，Auri 会直接请求 `https://<域名>/favicon.ico`。没有规则或配置了通配符、多个域名时，若名称完整匹配[本地站点字典](lib/site-icons.ts)，则请求对应官方站点的图标。名称只在本机查询，备注和密钥不参与。图标不改变筛选规则，也不能证明网站身份。未知名称且无唯一精确域名、规则无效或加载失败时显示首字母，验证码仍可离线生成。

清空域名后仍可能请求图标。网站及其重定向服务器可观察 IP、时间、浏览器信息和浏览器允许的 Cookie。请求不附带密钥、验证码、名称、备注或来源网址。若不接受这些请求，请不要确认数据处理说明，或停用扩展。

### 匹配网站

添加或编辑密钥时可填写以下规则。

- `example.com`：仅匹配该域名，不含子域名。
- `*.example.com`：匹配 `login.example.com`、`a.b.example.com`，不含 `example.com`。
- 多条规则每行一条，也可用逗号分隔，最多 100 条。只填域名，不含协议、路径或端口；支持大小写归一化、国际化域名、localhost 及标准 IPv4，不支持 IPv6。

在网站上点击工具栏的 Auri，有本站匹配项时只显示匹配的密钥，没有匹配项时自动显示全部密钥；点击验证码即可尝试填入当前页面的验证码输入框。没有可填输入框时，验证码静默复制到剪贴板；如需始终查看全部密钥，在“设置” → “偏好设置”中关闭“自动筛选当前网站”。配置过网站规则的密钥只按这些规则匹配；未配置或清空规则时，根据密钥名称（issuer）与域名中的服务标识自动匹配，例如 `Aliyun` 可匹配 `aliyun.com`、`www.aliyun.com` 和 `signin.aliyun.com`。名称比较忽略大小写与标点；不读取网页标题或正文，不修改密钥或写入猜测的域名。自动匹配是启发式：支持常见的 `com.cn`、`co.uk` 等二级后缀，不包含完整公共后缀表，也不翻译中文服务名称。名称差异或特殊后缀导致不匹配时，在“密钥管理”中指定网站规则。浏览器内部页、独立扩展标签页或临时授权不可用时也显示全部密钥；只有本地没有任何密钥时才显示空状态。

填充不按网站写专用适配：优先识别 `autocomplete`、名称、ID、placeholder 和关联 label 中的验证码提示（包括中文）；也支持先聚焦一个普通文本框再打开扩展，以及页面只有一个可填文本框的情况。分段验证码要求独立的共同容器，不跨整个表单或页面拼凑；写入后触发 `input`／`change`、聚焦并核对实际值。只替换空值、6／8 位数字或分段中的单个数字，保留其他已有内容，不用普通密码框兜底。无提示、未聚焦时会优先尝试数字类输入框（`inputmode="numeric"`、`number`、`tel`），可能在多个候选中选择首个适配长度的框；若仅剩普通非数字文本框，则要求候选唯一，否则改用剪贴板。数字类字段不一定是验证码框，请只在可信登录页面操作，或先聚焦正确输入框。当前仅访问主页面 DOM，不支持跨来源 iframe 或封闭 Shadow DOM。

明确标为验证码的输入框若已有非验证码内容，或长度不足且不是单字符分段框，则不转填其他字段，改用剪贴板。

通用选择顺序参考 [Authenticator 的 `pasteCode()`](https://github.com/Authenticator-Extension/Authenticator/blob/dev/src/content.ts)，未复制其源码；与上游“第一个普通文本框”兜底不同，Auri 对无提示、未聚焦的普通非数字文本框要求候选唯一。

网站筛选只影响显示，不能防范钓鱼网站。填充前请核对当前网址。

## 从旧版迁移

旧版的加密保险库不会被静默清空，也不会被当成空库。无密码版本不能直接解密它：可先下载保留原加密备份，再从原始 txt 或新版明文备份重新导入，明确确认后替换。替换事务会把旧加密记录归档到本地 IndexedDB 的 `legacy-backup:<revision>`，不会删除它；浏览器资料被删除或扩展卸载仍会丢失这些本地记录。

## 安全边界

- **本地无主密码。** 访问浏览器资料或明文 JSON、TXT 文件的人或软件可能读取密钥。远程备份口令只保护远端文件。请保护设备、磁盘和浏览器资料。
- 无遥测、常驻内容脚本或自动同步。所选备份服务可看到请求时间、IP、文件路径和大小等信息。删除本地密钥不会删除远端文件或历史版本。
- 存储写入遇到版本冲突会停止。损坏记录仅允许经过校验和确认的显式恢复。
- 剪贴板可能被其他应用或历史记录读取，不能保证清除。
- 尚未独立安全审计；重要账户需要独立保留恢复码和其他验证方式。

## 权限与商店提交

本地功能使用前三项权限。远程备份按操作申请可选权限，拒绝授权仍可离线生成验证码。

| 权限 | 当前用途 | 授权边界 |
| --- | --- | --- |
| `activeTab` | 取得当前页域名、确定填充标签页、框选后的可见页面截图 | 点击工具栏图标才临时获得网站访问权；跨来源导航或关闭标签页后失效，不额外弹全站授权框 |
| `scripting` | 点击验证码后执行一次填充，或扫描时显示临时框选层 | 只在已获访问权的目标主页面执行；填充只返回布尔结果，框选只返回坐标，结束后清理 |
| `clipboardWrite` | 无法填充时写入当次验证码 | 不读取剪贴板；权限用于异步生成和尝试填充后的复制兜底 |
| `identity`（可选） | 打开 Google OAuth 授权流程 | 仅主动操作 Google Drive 时与 `www.googleapis.com` 主机权限一起申请 |
| `optional_host_permissions` 中的 `https://*/*` | 允许选择自托管或公共备份服务 | 每次只申请所选 HTTPS API 主机，浏览器授权范围覆盖该主机，不限于备份文件 |

`tabs.query`、标签页事件及 `tabs.create` 本身不需要声明 `tabs`；敏感 URL 字段依靠 `activeTab` 的临时主机访问权。IndexedDB 和 localStorage 不需要 `storage` 权限。`permissions.getAll()` 用于读取 API 授权清单，不证明某个标签页当前已获临时授权。

扩展 CSP 使用 `connect-src https:` 连接备份服务，脚本仅限 `'self'`。远程图标由 `<img>` 显示，无需可选主机授权。浏览器可能保留已授予的权限，可在扩展管理页查看。

填充代码在目标页内检查输入控件的属性、提示、关联标签和现有值，并触发 `input`／`change`；原有表单值不返回扩展。网页能接收所填的验证码，剪贴板和你选择的备份文件也会离开扩展存储边界，不能笼统宣称“不读取网页”或“数据永不离开扩展”。

**当前不能标记为已满足上架要求：**

- 本地密钥和导出的 JSON、TXT 文件仍为明文。远程备份加密不保护本地数据。提交前需复核 [Chrome 用户数据 FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq) 和 [Edge 政策 1.5.5](https://learn.microsoft.com/en-us/legal/microsoft-edge/extensions/developer-policies#15-personal-information) 的静态存储要求。
- 隐私政策源文件为 [`public/privacy.html`](public/privacy.html)，随包构建，在“关于”中可打开。商店提交还需要将同一政策发布为无需登录的公开 HTTPS 页面，在两家开发者后台填写真实 URL；扩展内部 URL 不能替代商店要求的公开政策地址。目前未部署该网页、未填写后台、未提交审核。
- Chrome 与 Edge 的单一用途描述、逐项权限理由、数据声明和合成数据审核步骤见 [商店材料](docs/store-listing.md)。不要把“开发者不接收数据”误填为“不访问任何数据”；后台填报与提交不在本轮执行。
- 仅为身份验证用途处理数据，不出售、不用于广告、不允许开发者人工读取。首次明确确认与操作前提示见上文；支持与私密安全报告邮箱为 **yhyzgn@gmail.com**。反馈不得包含真实密钥、验证码或备份。
- 真实浏览器验证结果与范围见 [浏览器验证记录](docs/browser-verification.md)。测试通过不等于商店审核通过；未验证的平台不得宣称兼容。

依据：[Chrome 最小权限政策](https://developer.chrome.com/docs/webstore/program-policies/permissions)、[`activeTab` 官方说明](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab)、[Chrome 本地数据披露要求](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq)、[Edge 权限政策 1.6](https://learn.microsoft.com/en-us/legal/microsoft-edge/extensions/developer-policies#16-permissions)。


## 开发与验证

Auri 使用 React、TypeScript 和 WXT，未复用 Authenticator-Extension 的代码或素材。开发需要 Bun 1.3.14+、Node.js 22+。

```sh
bun install
bun run dev
bun run test
bun run typecheck
bun run build
bunx playwright install chromium
bun run test:e2e
```

Microsoft Edge 可使用独立临时测试资料运行相同 E2E：

```sh
AURI_BROWSER=edge AURI_CHROMIUM_PATH=/path/to/msedge bun run test:e2e
```

测试模式通过 CDP `Extensions.loadUnpacked` 加载扩展，不使用个人浏览器资料，也不改系统安装。需要浏览器支持 `--enable-unsafe-extension-debugging`；这个开关仅用于隔离测试环境，不是用户安装方式。商店截图由 `e2e/store-assets.spec.ts` 在真实扩展页面用公开合成密钥生成到 `store-assets/`。

E2E 使用独立临时 Chromium profile，不访问用户已有浏览器资料。可通过 `AURI_CHROMIUM_PATH` 指定支持加载扩展的 Chromium；当前站点测试使用 Chromium 的真实 `Extensions.triggerAction` 与 `PW_CHROMIUM_ATTACH_TO_OTHER` 挂接工具栏弹窗，需要支持该 CDP 命令的新版本 Chromium。Chrome 正式版可能不支持命令行加载扩展，但可以通过上面的扩展管理页手动加载。

修改代码后运行 `bun run build`，在扩展管理页刷新加载 `.output/chrome-mv3` 的 Auri，再关闭并重新打开弹窗；不要移动加载目录。`bun run dev` 的开发服务与加载目录须对应，不要将旧 ZIP 解压目录当作最新构建。`bun run zip` 仅生成包，不会发布。Auri 为工程名称，尚未完成品牌查重、商店发布或商标注册。

## 许可证、支持与发布记录

Auri 采用 [MIT](LICENSE) 许可证；打包分发包含 [第三方许可声明](public/third-party-notices.txt)。一般问题见 [SUPPORT.md](SUPPORT.md)，私密漏洞报告见 [SECURITY.md](SECURITY.md)。版本变更见 [CHANGELOG.md](CHANGELOG.md)，发布、升级和恢复流程见 [docs/release.md](docs/release.md)。

源码仓库为 [yhyzgn/auri](https://github.com/yhyzgn/auri)，默认分支使用 `main`。GitHub Actions 在 `main` 的推送和拉取请求上执行冻结依赖安装、类型检查、单元测试、依赖审计、生产打包和浏览器回归；不会自动部署隐私页或发布商店。云端运行状态以仓库 Actions 的实际结果为准。
