# Auri 商店提交材料

| 提交渠道 | 独立填写稿与图片 | 提交入口 |
| --- | --- | --- |
| Google Chrome Web Store | [简体中文填写稿](../store-assets/google/README.md) · [Google 素材](../store-assets/google/) | [开发者信息中心](https://chrome.google.com/webstore/devconsole) |
| Microsoft Edge Add-ons | [简体中文填写稿](../store-assets/edge/README.md) · [Edge 素材](../store-assets/edge/) | [合作伙伴中心](https://partner.microsoft.com/dashboard/microsoftedge/public/login?ref=dd) |

每份填写稿包含商品说明、隐私字段建议、权限用途、审核步骤和图片清单。提交前请按[发布清单](release.md)核对安装包、公开[隐私政策](https://yhyzgn.github.io/auri/privacy.html)和各自后台的实际字段。目录中的材料不代表已提交或获批。

## 更新截图

在仓库根目录构建扩展后，分别运行[截图用例](../e2e/store-assets.spec.ts)。第二条截图命令需将 `AURI_CHROMIUM_PATH` 指向本机 Microsoft Edge 可执行文件。

```sh
bun run build
AURI_BROWSER=chromium bun run test:e2e e2e/store-assets.spec.ts
AURI_BROWSER=edge AURI_CHROMIUM_PATH=/path/to/msedge bun run test:e2e e2e/store-assets.spec.ts
```

两次运行分别写入 `store-assets/google/` 与 `store-assets/edge/` 下的 `home.png`、`settings.png`、`qr.png`。图标和宣传图单独维护。上传前逐张核对界面、裁切、可读性和合成数据，勿混入真实账号、密钥、验证码、网址或备份。
