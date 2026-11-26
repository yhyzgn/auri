# Auri 0.3.5 验证记录

## 环境与隔离边界

- 平台：Linux x86_64。浏览器测试始终使用新建临时 profile，不访问个人浏览器资料，不导入真实账号、密钥或备份。
- Edge：Microsoft Edge Stable **158.0.4370.45**，从微软官方 Linux 软件源下载并解包到临时目录，未安装到系统。已成功启动浏览器并通过 CDP 加载生产扩展。
- Edge 安装包 SHA-256：`cff51a8f3f86515ac406aa0fdd59cf74bd35b4e5a497fd40fdd8df92fa34f91c`，与微软软件源 Packages 元数据一致。
- Edge 测试加载使用 `--enable-unsafe-extension-debugging` 和 `Extensions.loadUnpacked`；用户安装仍通过浏览器扩展管理页，不能把测试开关推荐给普通用户。
- 功能回归使用浏览器真实 API、真实工具栏 action 与临时 `activeTab` 授权。模拟站点、二维码和 OTP 密钥均为公开合成测试数据；不会与真实登录网站通信。

## 已完成的基础检查

| 检查 | 观察结果 |
| --- | --- |
| 冻结依赖安装 | `bun install --frozen-lockfile` 成功，无依赖变更 |
| 单元测试 | `bun run test`：117 通过，0 失败 |
| 类型检查 | `bun run typecheck` 通过；修复了新增 E2E fixture 的 test/worker 作用域类型问题 |
| 依赖审计 | `bun audit`：No vulnerabilities found |
| 静态代码审查 | TypeScript 审查未发现新增确认流程的可执行缺陷；披露审查发现的数字类输入框兜底差异已按实际行为修正文案 |

## 复现命令

```sh
bun install --frozen-lockfile
bun run typecheck
bun run test
bun audit
bun run zip
bunx playwright install chromium
bun run test:e2e
AURI_BROWSER=edge AURI_CHROMIUM_PATH=/path/to/msedge bun run test:e2e
```

## 结论边界

这些检查不是独立安全审计，也不代表 Chrome Web Store 或 Edge Add-ons 审核通过。无主密码、明文密钥及明文备份是本版本明确保留的安全限制；未实施静态加密，不得声称符合两家商店的静态加密要求。没有部署公开隐私页面、填写商店后台或提交商店审核。

本记录不证明其他操作系统、正式版 Google Chrome、人工扩展管理页安装或屏幕阅读器体验已验证；不能把自动化 headless 测试等同于所有桌面环境兼容。

## 浏览器回归结果

| 浏览器 | 已观察结果 |
| --- | --- |
| Chrome for Testing / Chromium 159.0.8154.6 | 完整运行 36 条通过；新截图用例的框选坐标和等待条件修正后，单项重新执行通过。37 条均已覆盖；最终单次全量结果另见 GitHub Actions。 |
| Microsoft Edge Stable 158.0.4370.45 | 完整 E2E 单次运行 37/37 通过，包括 9 条首次确认测试、权限管理、真实 action 填充、剪贴板兜底、扫码、备份恢复和并发写入保护。 |

Edge 的 CDP 加载还需要移除 Playwright 默认的 `--disable-extensions` 启动参数；否则协议虽返回 ID，扩展管理页仍无扩展且访问被阻止。此修正仅属于测试 fixture，不增加生产权限。

首次确认验证覆盖未勾选不能继续、确认前无 IndexedDB/标签页/扫码 API 调用、导入恢复深链接、确认持久化、写入失败保持阻止、撤回确认后已有数据保留，以及 320/377px 的键盘焦点和明暗主题布局。

`store-assets/home.png`、`settings.png`、`qr.png` 已由真实扩展 UI 生成；最终文件来自完整 Edge 回归，PNG 头验证均为 **1280×800**。数据仅为公开合成测试样本。已生成截图，但当前工具未提供可解读的图像，未进行人眼逐像素外观验收；不得把自动布局检查称为人工视觉或屏幕阅读器验收。

## 分发包

- 本地产物：`.output/auri-0.3.5-chrome.zip`。
- SHA-256：`00eef86caaa417ff53e8973b87852268038b01d662042d394fb2bf8d10e5b534`。
- 已读取 ZIP 并断言：版本 `0.3.5`；权限恰为 `activeTab`、`scripting`、`clipboardWrite`；没有主机权限或常驻内容脚本；完整项目 MIT 授权及版权、第三方声明、隐私政策与源文件一致。
- [GitHub Actions](https://github.com/yhyzgn/auri/actions/workflows/ci.yml) 在 `main` 运行完整 Chromium E2E；云端产物因构建时间或环境不同，不保证与本地 ZIP 字节相同。

