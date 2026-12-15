import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'Auri',
    description: '本地身份验证器，无主密码，离线生成验证码。请妥善保护浏览器资料与明文备份。',
    version: '0.4.0',
    minimum_chrome_version: '124',
    permissions: ['clipboardWrite', 'activeTab', 'scripting'],
    optional_permissions: ['identity'],
    optional_host_permissions: ['https://*/*'],
    icons: { 16: '/icon/16.png', 32: '/icon/32.png', 48: '/icon/48.png', 128: '/icon/128.png' },
    content_security_policy: {
      extension_pages: "script-src 'self'; object-src 'none'; connect-src https:; img-src 'self' data: https:; base-uri 'none'; form-action 'none'",
    },
  },
});
