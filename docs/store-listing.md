# Auri 商店提交材料

| 提交渠道 | 独立填写稿与图片 | 提交入口 |
| --- | --- | --- |
| Google Chrome Web Store | [简体中文填写稿](../store-assets/google/README.md) · [英文商品介绍和发布说明](../store-assets/google/RELEASE-NOTES.en.md) · [Google 素材](../store-assets/google/) | [开发者信息中心](https://chrome.google.com/webstore/devconsole) |
| Microsoft Edge Add-ons | [简体中文填写稿](../store-assets/edge/README.md) · [英文商品介绍和发布说明](../store-assets/edge/RELEASE-NOTES.en.md) · [Edge 素材](../store-assets/edge/) | [合作伙伴中心](https://partner.microsoft.com/dashboard/microsoftedge/public/login?ref=dd) |

[配置 GitHub Actions 自动提交商店更新](release.md#自动提交商店更新)。商品页文案需在各自后台填写。英文稿分为 0.4.1 和 0.5.0 浏览器同步两部分，请按实际安装包选择。

每份填写稿包含商品说明、隐私字段建议、权限用途、审核步骤和图片清单。提交前请按[发布清单](release.md)核对安装包、公开[隐私政策](https://yhyzgn.github.io/auri/privacy.html)和各自后台的实际字段。目录中的材料不代表已提交或获批。

从 0.5.0 起，商店介绍需要包含可选的浏览器同步，并在权限说明中填写 `storage` 和 `alarms` 的用途。0.4.1 没有这两项权限。

## 新版双语上架

英文为默认语言，简体中文浏览器显示中文。两种语言的名称均为 Auri。安装包内的 [英文摘要](../public/_locales/en/messages.json) 和 [中文摘要](../public/_locales/zh_CN/messages.json) 随版本上传。0.4.1 已发布的语言不受影响。

首次发布双语版时，在 [Chrome 开发者信息中心](https://chrome.google.com/webstore/devconsole) 上传新 ZIP，进入 **Store listing**，核对 English 和中文（简体）。在 [Edge Partner Center](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension#if-a-single-locale-appears-but-the-package-includes-multiple-languages) 的 **Store Listings** 也分别打开两种语言。英文页使用英文稿的商品介绍和新版同步段落，中文页使用中文稿及对应补充段落。分别上传同语言的截图，在 Edge 每种语言下都上传标志。审核员说明只填在审核备注中。公开隐私政策提供 [English](https://yhyzgn.github.io/auri/privacy.en.html) 和 [简体中文](https://yhyzgn.github.io/auri/privacy.html) 两版，部署后再核对链接。

GitHub Actions 会检查安装包内的两种语言。送审接口不会代填商店长描述、截图或隐私声明。首次更新建议先在后台补齐两种语言的资料并检查预览，然后再开启自动送审。

## 更新截图

在仓库根目录构建扩展后，分别运行[截图用例](../e2e/store-assets.spec.ts)。第二条截图命令需将 `AURI_CHROMIUM_PATH` 指向本机 Microsoft Edge 可执行文件。

```sh
bun run build
AURI_BROWSER=chromium bun run test:e2e e2e/store-assets.spec.ts
AURI_BROWSER=edge AURI_CHROMIUM_PATH=/path/to/msedge bun run test:e2e e2e/store-assets.spec.ts
```

两次运行分别写入 `store-assets/google/` 与 `store-assets/edge/` 下的 `home.png`、`settings.png`、`qr.png`。中文截图放在渠道目录，英文截图放在各自的 `en/` 子目录。图标和宣传图单独维护。上传前逐张核对界面、裁切、可读性和合成数据，勿混入真实账号、密钥、验证码、网址或备份。
