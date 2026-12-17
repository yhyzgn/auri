import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    default_locale: 'en',
    name: '__MSG_extensionName__',
    description: '__MSG_extensionDescription__',
    version: '0.5.0',
    minimum_chrome_version: '124',
    permissions: ['clipboardWrite', 'activeTab', 'scripting', 'storage', 'alarms'],
    optional_permissions: ['identity'],
    optional_host_permissions: ['https://*/*'],
    icons: { 16: '/icon/16.png', 32: '/icon/32.png', 48: '/icon/48.png', 128: '/icon/128.png' },
    content_security_policy: {
      extension_pages: "script-src 'self'; object-src 'none'; connect-src https:; img-src 'self' data: https:; base-uri 'none'; form-action 'none'",
    },
  },
});
