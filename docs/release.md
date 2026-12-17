# Auri 发布、升级与回滚

## 0.5.0 浏览器同步

0.5.0 起支持浏览器同步。升级后需再次确认数据使用说明，原有密钥会保留。

### 功能与披露边界

- 仅在同一浏览器（Chrome 或 Edge）、同一浏览器账号、同一扩展 ID，且浏览器自带的扩展同步已开启时工作。Chrome 与 Edge 不会互相同步，不同扩展 ID 也不共享数据。
- 第一台设备在「设置」→「偏好」→「浏览器同步」主动开启。已经保存密钥的设备必须明确开启，不会自动上传已有数据。新设备或新浏览器资料看到同一浏览器账号下的 Auri 同步数据后，在接受 Auri 数据处理说明前不读取同步数据；接受后自动加入。首次关联需要至少一台已开启同步的现有设备在线。
- 同步范围仅包括密钥条目（名称、备注、匹配域名、验证码参数）和主题、紧凑排列、自动筛选偏好；不同步备份位置、权限、凭据或数据处理同意记录。
- 每台设备在本机生成并保管私钥，设备间只交换公开设备密钥和本机加密的压缩变更文档，云端不含明文密钥或偏好；每台设备只写入自己的文档，不重写其他设备的文档。不增加额外主密码或同步口令。自动信任同一浏览器同步账号及服务提供方（Google 或 Microsoft），不抵御账号被接管、共用电脑未退出账号、账号切换或同步服务主动篡改。
- 浏览器同步空间上限为 102,400 字节（约 100 KB），单项上限 8,192 字节，最多 512 项；超限时暂停同步并显示错误，不截断数据，也不回滚已有更改。同步依赖浏览器同步服务，可能延迟，离线设备上线后才收到更改。
- 关闭本地同步后停止后续处理，但本机数据和已上传到云端的副本都会保留，其他设备的数据也不会被删除；不能立即撤销已加入设备。如需撤销，请重置对应网站两步验证并清理浏览器同步数据或设备。同步不是备份，不能替代离线导出、手动远程备份或网站恢复码。
- 手动远程备份与浏览器同步保持独立：远程备份由用户手动触发并用独立备份口令在本机加密上传，不自动同步，也不使用浏览器同步空间。
- 浏览器同步启用后，公开设备密钥和加密文档作为浏览器扩展同步数据交由 Chrome 对应的 Google 或 Edge 对应的 Microsoft 处理；需在隐私政策和商店数据使用说明中披露这一传输。`storage`、`alarms` 用于同步。后台程序保存偏好并处理同步，不读取网页内容。

### 发布前核对清单

- [ ] 候选版本已更新版本号与安装包，`package.json`、清单和商店稿件一致；0.4.1 的提交材料未被改写成支持同步。
- [ ] 新增权限仅为同步所需的 `storage`、`alarms`，后台程序保存偏好并处理同步事件与重试；未改变 `activeTab`、`scripting`、`clipboardWrite` 和可选的 `identity`、`https://*/*` 理由。同步不需要额外网站主机权限。
- [ ] 默认关闭；第一台设备需主动开启；已保存密钥的设备不会自动加入；新设备在同意前不读取同步数据，同意后自动加入；首次关联有现有设备在线。
- [ ] 已验证同一浏览器、同一账号、同一扩展 ID、浏览器扩展同步开启四个条件；Chrome 与 Edge 不互通。
- [ ] 已验证仅同步密钥条目和三项偏好，不包含备份位置、权限、凭据或同意记录；云端只有公开设备密钥和加密文档，无明文密钥或偏好。
- [ ] 已核对无额外主密码或同步口令、信任边界（账号与服务提供方）、账号切换风险和无立即撤销机制，并在 README、SECURITY、隐私政策和商店稿件中披露。
- [ ] 已验证 102,400 字节总容量、8,192 字节单项、512 项上限；超限暂停并显示错误，不截断、不回滚；同步延迟和离线设备行为已说明。
- [ ] 已验证关闭本地同步后本机与云端副本保留、其他设备数据不受影响；同步不被描述为备份；手动远程备份仍独立且需单独口令。
- [ ] 已更新 `public/privacy.html` 日期与浏览器同步章节、两份商店稿件的同步说明、README、SECURITY 和 CHANGELOG；披露经加密的同步数据传给 Google 或 Microsoft。
- [ ] 升级、卸载和清除扩展本地数据的说明已核对：云端同步副本可能保留，需在对应浏览器账号的同步设置中另行清理。
- [ ] 仅使用隔离浏览器资料、隔离测试账号和合成数据验证，不涉及真实密钥、验证码或恢复码。

## 0.4.1 升级与商店提交

升级前请备份密钥并保留网站恢复码。用同一扩展 ID 和浏览器资料更新，打开 Auri，确认数据处理说明后重新打开核对密钥和已记住的备份位置。迁移失败不要卸载或清空数据。旧版不能直接读取新密文；需要回退时，先在新版导出 JSON，在独立浏览器资料中导入并核对，切勿在原资料中用旧版覆盖恢复。

[按渠道准备商店资料](store-listing.md)。提交前核对安装包版本和公开隐私政策，截图使用对应浏览器和模拟数据。旧版安装包不能使用新版的加密声明；0.4.1 也不支持浏览器同步，不能使用同步说明或权限声明。

## 0.4.0 升级注意事项

升级前先离线保留当前明文 JSON，使用原浏览器资料和扩展 ID 更新。不要卸载。升级后确认数据处理说明，核对名称、备注、网站规则、验证码参数和偏好。本地无主密码，导出的 JSON 和 TXT 都是明文。导入任一格式会去重合并，恢复 JSON 或从远端恢复会替换全部当前密钥。回滚前保留可供旧版本读取的 JSON，旧版无法直接恢复新的加密远端文件。

发布前使用隔离资料和合成数据核对以下变化。

- [ ] 编辑密钥后检查网站匹配。验证 JSON 完整恢复、TXT 往返、重复导入及错误文件不覆盖现有数据。
- [ ] 核对 `connect-src https:` 和可选主机权限。只有主动操作 Google Drive 才一起申请 `identity` 和 `www.googleapis.com`。拒绝授权后本地验证码仍可用。
- [ ] 分别验证 [远程备份](../README.md#远程备份) 的加密、恢复确认、错误口令和文件冲突。确认默认不记住备份位置，开启后仅保存非机密参数，并可清除。不要在日志或截图中包含凭据。
- [ ] 针对候选构建重新核对 Chrome 和 Edge 行为、权限披露、隐私政策和商店截图。下方记录仅对应旧版本。

## GitHub Release 扩展包

发布正式版 GitHub Release 后，[Release packages](../.github/workflows/release.yml) 自动为该 Release 添加 `auri-vX.Y.Z-chrome.zip` 和 `auri-vX.Y.Z-chrome.crx`。两家商店使用同一份经过检查的 ZIP。CRX 用于自行分发，浏览器或组织策略可能限制安装。默认只上传 GitHub 附件，可按渠道开启下方的商店送审。

### 首次配置签名

已有 CRX 时请沿用原签名私钥。**更换私钥会改变扩展 ID，用户将无法按原 ID 升级。** 仅在首次发布且没有原私钥时，在可信设备的仓库目录之外生成一次密钥。请离线安全备份，切勿提交到仓库、写入日志或上传为附件。

```sh
umask 077
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out auri.pem
```

用 OpenSSL 核对密钥和扩展 ID。以下命令只输出检查结果和公开 ID。

```sh
openssl rsa -in auri.pem -check -noout
openssl pkey -in auri.pem -pubout -outform DER | openssl dgst -sha256 -r | cut -c1-32 | tr '0-9a-f' 'a-p'
```

在目标仓库的 **Settings → Secrets and variables → Actions** 中，将完整的未加密 RSA PEM（保留换行）保存为 Secret `AURI_CRX_PRIVATE_KEY`。建议将核对过的 32 位扩展 ID 保存为 Variable `AURI_CRX_EXTENSION_ID`，这样意外更换密钥会在签名前中止发布。缺少私钥或私钥无效时工作流会失败，不会自动生成新密钥。

### 发布和重试

1. 确认候选提交已通过 CI，`package.json` 和 `wxt.config.ts` 的版本均为 `X.Y.Z`。从该提交创建 `vX.Y.Z` 标签并发布正式版 GitHub Release。仅推送标签或保存草稿不会触发打包。工作流拒绝预发布版和带后缀的标签。
2. 在 Actions 日志中核对扩展 ID，到对应 Release 确认两个附件。工作流只在独立的签名环境中使用私钥，并在上传前比对 ZIP 和 CRX 内的文件。构建好的 ZIP 和通过检查的 CRX 会分别作为 Actions 产物保留 14 天。
3. 需要补传时，打开 **Actions → Release packages → Run workflow**，选择默认分支，在 `release_tag` 填写已发布的完整标签。也可以运行 `gh workflow run release.yml --ref main -f release_tag=vX.Y.Z`（替换为实际标签）。工作流从该标签重新构建，只覆盖对应 Release 的上述两个同名附件。若仓库启用了不可变发布，GitHub 会禁止修改已发布版本的附件。

## 自动提交商店更新

只在发布正式版 GitHub Release 时送审。开启任一渠道后，标签对应的提交必须已在 `main` 的历史中。工作流完成 ZIP、CRX 检查和附件上传后，分别向已启用的商店提交同一份 ZIP。一个渠道失败不会阻止另一个渠道。手动 **Run workflow** 只补包，推送标签、草稿和预发布版都不会送审。

### 一次性配置

在 [Settings → Environments](https://github.com/yhyzgn/auri/settings/environments) 为要启用的商店创建下表对应的环境。建议在 **Deployment branches and tags** 只允许 `v*` 标签，并限制谁可以创建或移动这些标签。希望每次上传前人工核对时可设置 **Required reviewers**。在环境中填写下列变量，只有最后一项放入 **Environment secrets**。

| 环境 | 名称 | 从哪里取得 |
| --- | --- | --- |
| `chrome-web-store` | `CHROME_EXTENSION_ID` | [Chrome 开发者信息中心](https://chrome.google.com/webstore/devconsole) → Auri → Package，或商店链接末尾 32 个字母。自签包的 `AURI_CRX_EXTENSION_ID` 不能代替它。 |
| `chrome-web-store` | `CHROME_PUBLISHER_ID` | 发布 Auri 的 Publisher → Settings → Publisher ID。 |
| `chrome-web-store` | `CHROME_SERVICE_ACCOUNT` | Google Cloud 中专用于发布的服务账号邮箱。 |
| `chrome-web-store` | `CHROME_WORKLOAD_IDENTITY_PROVIDER` | 下方命令输出的完整提供方名称，以 `projects/项目编号/locations/global/` 开头。 |
| `edge-addons` | `EDGE_PRODUCT_ID` | [Partner Center](https://partner.microsoft.com/dashboard/microsoftedge/public/login?ref=dd) → Microsoft Edge → Overview → Auri → Extension identity → Product ID，带连字符的 GUID。商店网址中的扩展 ID 不能用在这里。 |
| `edge-addons` | `EDGE_CLIENT_ID` | Microsoft Edge → Publish API → Client ID。 |
| `edge-addons` | `EDGE_API_KEY`（Secret） | Publish API → Create API credentials 生成的 API Key，记下过期日。只在 GitHub 环境中保存，或用 `gh secret set EDGE_API_KEY --env edge-addons` 交互输入。 |

### Chrome 的短期授权

Chrome 0.4.1 已上架，沿用原商品。Google 允许 GitHub Actions 临时以[服务账号](https://developer.chrome.com/docs/webstore/service-accounts)的身份提交更新，无需下载私钥或长期保存刷新令牌。每个发布者目前只能关联一个服务账号，已有关联时沿用原账号并跳过创建步骤。

在 Google Cloud Shell 中选择项目，将 `PROJECT_ID` 换成实际项目 ID。以下命令为 `yhyzgn/auri` 创建专用的身份池，仅信任本仓库正式发布工作流使用 `chrome-web-store` 环境的版本标签。仓库或所有者变更后需要重新核对数字 ID。详见 [Google 部署流水线授权指南](https://cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines)。

```bash
PROJECT_ID='你的项目ID'
PROJECT_NUMBER=$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')
SERVICE_ACCOUNT="auri-publisher@$PROJECT_ID.iam.gserviceaccount.com"
gcloud services enable chromewebstore.googleapis.com iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com cloudresourcemanager.googleapis.com --project="$PROJECT_ID"
gcloud iam service-accounts create auri-publisher --project="$PROJECT_ID"
gcloud iam workload-identity-pools create auri-releases --location=global --project="$PROJECT_ID"
gcloud iam workload-identity-pools providers create-oidc github \
  --project="$PROJECT_ID" --location=global --workload-identity-pool=auri-releases \
  --issuer-uri='https://token.actions.githubusercontent.com' \
  --attribute-mapping='google.subject=assertion.sub,attribute.repository_id=assertion.repository_id' \
  --attribute-condition="assertion.repository_owner_id == '20694902' && assertion.repository_id == '1473003798' && assertion.event_name == 'release' && assertion.environment == 'chrome-web-store' && assertion.ref.startsWith('refs/tags/v') && assertion.workflow_ref == 'yhyzgn/auri/.github/workflows/release.yml@' + assertion.ref"
gcloud iam service-accounts add-iam-policy-binding "$SERVICE_ACCOUNT" --project="$PROJECT_ID" \
  --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/auri-releases/attribute.repository_id/1473003798"
echo "$SERVICE_ACCOUNT"
gcloud iam workload-identity-pools providers describe github --project="$PROJECT_ID" \
  --location=global --workload-identity-pool=auri-releases --format='value(name)'
```

到 Chrome 开发者信息中心 **Account** 添加该服务账号邮箱。确认开发者账号已启用两步验证。工作流使用 [Chrome Web Store API v2](https://developer.chrome.com/docs/webstore/using-api) 请求正常审核，通过后按现有分发设置发布。普通提醒会写入发布日志。商店拒绝提交、商品收到政策警告、其他版本正在审核或等待手动发布时，工作流会停止，请检查后台。

### Edge 首发和后续更新

若 Auri 还没在 Edge 上架，先在 [Partner Center 手动首发](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension)。通过后再启用 [Publish API v1.1](https://learn.microsoft.com/en-us/microsoft-edge/extensions/update/api/using-addons-api)，选择使用 API Key 的界面。API 只能更新已发布商品。工作流会等上传完成再提交，并检查是否成功创建审核申请。

### 开启、停用和重试

核对[分渠道英文稿和商店资料](store-listing.md)。商品介绍、图片、隐私披露和新增权限理由需要在商店后台维护。Edge 的审核员备注不会显示在商品页。发布同步版前先更新公开隐私政策和两家商店的声明，确认 `storage`、`alarms` 的用途。若商店要求先上传新包才能填写，可先保持对应开关关闭，手动提交这版更新，再启用后续自动送审。

最后在 [Settings → Secrets and variables → Actions → Variables](https://github.com/yhyzgn/auri/settings/variables/actions) 新建**仓库变量**。任选需要的渠道执行，开关必须放在仓库级，不能放在环境中。

```sh
gh variable set CHROME_PUBLISH_ENABLED --body true --repo yhyzgn/auri
gh variable set EDGE_PUBLISH_ENABLED --body true --repo yhyzgn/auri
```

设为 `false` 或删除对应变量可停用后续送审。新版本号必须高于已上架的版本，不要重发 0.4.1。提交期间不要同时编辑商店草稿。Actions 成功表示商店接受申请，审核结果请在各自后台查看。遇到超时或失败，先确认后台是否已有申请，若已受理请等待审核。确认未提交且原构建产物仍可用时，在原工作流中只重跑失败的渠道。不要为重试移动标签或重新发布已上线版本。
## 0.3.5 历史发布说明

状态：**0.3.5 源码版本，未上架**。源码使用 `main` 和 `v0.3.5` tag 记录；这不代表商店已审核、隐私政策已公开或任何安全认证已完成。具体已运行检查见 [浏览器验证记录](browser-verification.md)。

## 发布边界

0.3.5 继续是无主密码、本地运行的版本。以下事项明确不在本次发布中，必须保持未勾选：

- [ ] 加密密钥或主密码方案
- [ ] 加密主密钥的保管、恢复和迁移方案
- [ ] 公开 HTTPS 隐私政策页面的部署
- [ ] Chrome Web Store 提交或 Microsoft Edge Add-ons 提交
- [ ] 商店审核通过或合规认证
- [ ] Auri 品牌名称查重、商标注册或品牌独占证明

公开隐私政策源文件仍是 `public/privacy.html`；在部署公开 HTTPS 地址前，不得把扩展内部 URL 填入商店后台。

## 发布前检查清单

- [x] `package.json`、`wxt.config.ts` 和构建清单版本均为 `0.3.5`。
- [ ] 在同一浏览器资料中先导出当前 0.3.4 明文备份，并离线妥善保管；不要使用真实密钥生成商店截图或测试附件。
- [x] 明确告知升级者：本地密钥和导出备份仍为明文，升级不会增加加密或主密码保护。
- [x] 首次使用说明显示本地处理范围和明文风险；主动勾选并点击“我已了解并继续”后，弹窗和扫码页面才加载。
- [x] 完成独立 Chromium 与 Microsoft Edge Stable 自动化回归，并使用 RFC 6238 单元向量核对算法；具体次数、修正及 headless/平台边界见验证记录，不冒充正式版 Chrome 或人工桌面验收。
- [ ] `store-assets/*.png` 中的 `home.png`、`settings.png`、`qr.png` 已生成并人工复核；若用于 Edge 提交，已确认截图由 Edge 生成或完成 Edge 实机复核，且无真实密钥、验证码、账号、邮箱、网址或备份内容。
- [x] `public/third-party-notices.txt` 已随生产包提供，包含完整 MIT 授权和版权文字。
- [x] 本地执行类型检查、117 条单元测试、依赖审计、生产打包和浏览器回归；云端运行状态以 `main` 的 Actions 记录为准。CI 工作流只读仓库，不含发布或部署 job。
- [ ] 支持与私下安全漏洞报告地址 `yhyzgn@gmail.com` 真实可用；公开问题时不要发送密钥、验证码或备份。

推荐格式验证向量：RFC 6238 SHA-1 测试密钥的 Base32 表示 `GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ`，配置 SHA-1、8 位、30 秒。自动化 RFC 6238 校验在 `tests/otp.test.ts` 使用计数时间 59 秒并预期 `94287082`；手动测试不要修改系统时间，也不要使用真实账户。

## 构建与打包

在干净工作区执行：

```sh
bun install --frozen-lockfile
bun run typecheck
bun run test
bun audit --audit-level=high
bun run build
bun run zip
bun run test:e2e
```

生产扩展目录为 `.output/chrome-mv3/`，压缩包由 `bun run zip` 生成。CI 使用 Node.js 22、Bun 1.3.14，并安装完整 Chromium（不使用 headless shell）运行 Playwright；CI 不发布包、不部署隐私页面、不提交商店。

## 从 0.3.4 升级到 0.3.5

1. 在旧版本设置中导出备份，并在浏览器下载目录之外建立一份离线保留副本。备份是明文，不能上传到公共仓库、工单或聊天。
2. **不要卸载 Auri。** 在扩展管理页直接刷新已加载的解压目录，或使用同一商店扩展 ID 安装升级；这样才能保留浏览器扩展来源的 IndexedDB、localStorage 和旧版归档。
3. 打开 Auri，阅读并确认数据处理说明。此同意记录使用 localStorage 键 `auri-data-use-consent` 和版本 `2026-11-27-issuer-icons`；旧版确认需重新确认远程 favicon 与本地名称字典说明。未配置域名的导入密钥也可能命中字典并请求图标；未同意时不应加载弹窗验证码、请求站点图标或启动扫码。
4. 验证密钥名称、备注、域名规则、验证码参数和偏好仍在；在合成测试页验证填充、剪贴板兜底和扫码流程。
5. 继续保留旧版导出备份，直到新版本已在目标浏览器确认可用。不要把恢复操作当作升级步骤：恢复会覆盖全部当前密钥，而不是合并。

### 旧版加密记录

0.3.5 不解密、迁移或静默清除旧版加密保险库。无密码版本不能直接读取它。若必须迁移：先下载并保留原加密备份，再从原始文本或新版明文备份导入；只有在核对数量、名称和参数后，明确确认替换。替换事务会先在本地 IndexedDB 归档旧版记录，但清除浏览器资料或卸载扩展仍可能丢失本地归档。

## 回滚

回滚的目标是恢复代码版本，不是删除扩展数据。

1. 先停止继续修改，再从当前版本导出明文备份并离线保留；记录浏览器、扩展版本和失败现象，不要发送密钥或备份。
2. 对解压加载版本，将同一扩展目录替换为已知可用的旧构建并在扩展管理页点击刷新；保持原扩展 ID、浏览器资料和用户数据不变。
3. 对商店安装版本，商店通常不接受低于当前已安装版本号的直接降级。不要卸载，也不要承诺手动替换商店安装包；安全回滚方式是发布一个更高版本号、内容回退的修复版本，并先验证商店政策和版本规则。在此之前保持当前安装并使用备份与支持流程。
4. 回滚后检查密钥列表、域名规则、偏好、旧版归档和备份导出；若旧代码不认识新字段，先停止写入并使用升级前备份恢复。恢复前再次确认覆盖警告，避免把回滚误操作成数据替换。
5. 发现数据损坏时不要清除扩展存储或卸载。保留浏览器资料和所有备份，记录控制台错误，再联系 `yhyzgn@gmail.com`；联系时只提供脱敏日志。

## 回滚风险与停止条件

- 版本回退不会保护本地明文密钥或本地导出文件。
- 恢复会覆盖当前密钥。保留已有密钥时请使用导入。
- 浏览器清除扩展存储、删除用户资料或卸载扩展可能使本地密钥和旧版归档无法恢复。
- 若无法确认备份可读、扩展 ID 未改变、或 Chrome/Edge 实机行为与预期不一致，应停止发布，不以“重新安装”作为修复手段。
