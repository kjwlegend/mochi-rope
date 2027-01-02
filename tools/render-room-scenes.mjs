// Pass stage numbers to refresh selected assets after a geometry change.
// PLAYWRIGHT_PATH works as in check-interface.mjs. The game loads one still
// on demand instead of building another full terrain on a player's device.
import { createServer } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const driver = await import(process.env.PLAYWRIGHT_PATH || 'playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const output = process.env.SCENE_DIR || path.join(root, 'public', 'room-scenes');
const requested = process.argv.slice(2).map(Number);
const vite = await createServer({
  root, configFile: false, server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
});
let browser;
try {
  await vite.listen();
  const base = `http://127.0.0.1:${vite.httpServer.address().port}`;
  browser = await (driver.chromium ?? driver.default.chromium).launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 960, height: 588 }, deviceScaleFactor: 1 });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== base) return route.abort();
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html',
      body: '<!doctype html><style>body{margin:0}canvas{width:100vw;height:100vh}</style><canvas></canvas>' });
    return route.continue();
  });
  await page.goto(base);
  const catalog = await page.evaluate(async () => {
    // No game entry point, account, sound, leaderboard or room connection.
    const { COURSE_CATALOG } = await import('/src/maps/OfficialCourses.ts');
    const { Renderer } = await import('/src/engine/render/Renderer.ts');
    const { Camera } = await import('/src/engine/render/Camera.ts');
    const { WormBody } = await import('/src/engine/physics/WormBody.ts');
    const { InteractiveWorld } = await import('/src/game/InteractiveWorld.ts');
    const { WaterSystem } = await import('/src/engine/render/WaterSystem.ts');
    const { ParticleSystem } = await import('/src/engine/render/Particles.ts');
    const canvas = document.querySelector('canvas');
    const renderer = new Renderer(canvas);
    window.renderScene = (order) => {
      const meta = COURSE_CATALOG.find(m => m.order === order);
      const course = meta.build(false);
      const { width, height, waterLevel } = course.terrain;
      const interactive = new InteractiveWorld();
      interactive.load(course.stars ?? [], course.pads ?? [], course.rings ?? [], course.sky);
      const camera = new Camera();
      const middle = course.checkpoints[Math.floor(course.checkpoints.length / 2)]?.pos;
      const point = middle ?? course.spawn;
      camera.zoom = Math.max(canvas.clientWidth / width, canvas.clientHeight / height, course.sky ? .70 : .84);
      const axis = (position, range, extent) => {
        const pad = extent / (2 * camera.zoom);
        return Math.min(range - pad, Math.max(pad, position));
      };
      camera.x = axis(point.x + 142, width, canvas.clientWidth);
      camera.y = axis(point.y - 58, height, canvas.clientHeight);
      renderer.render({
        course, worm: new WormBody(course.spawn), interactive, camera, ghosts: [], grenades: [],
        particles: new ParticleSystem(), water: new WaterSystem(width, height, waterLevel),
        timeSec: 2.25, activeCheckpointId: 0, finished: false, timerRunning: false,
        showDebug: false, showMinimap: false, maxRopeLength: 480,
      });
      const url = canvas.toDataURL('image/webp', .79);
      if (!url.startsWith('data:image/webp;')) throw new Error('WebP encoding required');
      return url.split(',')[1];
    };
    return COURSE_CATALOG.map(({ order, id }) => ({ order, id }));
  });
  await mkdir(output, { recursive: true });
  for (const { order, id } of catalog) {
    if (requested.length && !requested.includes(order)) continue;
    const scene = Buffer.from(await page.evaluate(i => window.renderScene(i), order), 'base64');
    await writeFile(path.join(output, `${id}.webp`), scene);
    console.log(order, id, scene.length);
  }
} finally {
  await browser?.close();
  await vite.close();
}
