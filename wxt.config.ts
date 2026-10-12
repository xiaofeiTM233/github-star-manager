import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: {
    name: 'GitHub Star 管理器',
    description: '在浏览器中更好地管理 GitHub Stars 与 Lists',
    permissions: ['storage'],
    host_permissions: ['https://api.github.com/*'],
  },
});
