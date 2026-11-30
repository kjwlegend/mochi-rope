import { Plugin, defineConfig } from 'vite';

/**
 * Strips developer-only tuning panel HTML blocks from the production bundle
 * so online players cannot alter physics parameters in built releases.
 */
function stripDevOnlyHtml(): Plugin {
  return {
    name: 'strip-dev-only-html',
    apply: 'build',
    transformIndexHtml(html: string): string {
      return html.replace(/<!--\s*DEV_ONLY_START\s*-->[\s\S]*?<!--\s*DEV_ONLY_END\s*-->/g, '');
    },
  };
}

export default defineConfig({
  plugins: [stripDevOnlyHtml()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: false,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3456',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://127.0.0.1:3456',
        ws: true,
      },
    },
  },
});
