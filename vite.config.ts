import { Plugin, defineConfig } from 'vite';

// Keep full-size pixel terrain construction off the phone's launch path.
// Dev and test use live geometry so editing a map never needs a server restart.
function coursePreviews(): Plugin {
  const id = 'virtual:course-previews';
  let build = false;
  return {
    name: 'course-previews',
    configResolved(config) { build = config.command === 'build'; },
    resolveId(name) { if (name === id) return '\0' + id; },
    async load(name) {
      if (name !== '\0' + id) return;
      if (!build) return 'export default {};';
      const { COURSE_CATALOG } = await import('./src/maps/OfficialCourses');
      const { sampleThumbnail } = await import('./src/maps/ThumbnailData');
      const data = Object.fromEntries(COURSE_CATALOG.map(m => [m.id, sampleThumbnail(m)]));
      return `export default ${JSON.stringify(data)};`;
    },
  };
}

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
  plugins: [stripDevOnlyHtml(), coursePreviews()],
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
