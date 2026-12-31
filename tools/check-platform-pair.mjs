// Invoked by check-platform-parity.mjs --browser, after building both targets.
// Use the same origin and browser profile for both tabs to catch storage leaks.
// Only the Web tab can reach the temporary Web server. The other tab gets the
// actual Steam bundle from disk and never forwards a request to the server.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { access, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

async function checkConcurrentClients(browser, origin, server, assets) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 }, locale: 'zh-CN', reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  context.setDefaultTimeout(12000);
  const errors = [];
  const web = await context.newPage();
  web.on('pageerror', error => errors.push(error.message));
  await web.route('**/*', route =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort()
  );
  await web.addInitScript(() => {
    window.RTCPeerConnection = undefined;
    if (!localStorage.getItem('mochi_rope_profile_v1')) {
      localStorage.setItem('mochi_rope_profile_v1', JSON.stringify({
        playerId: 'web-legacy-1234', nickname: '原网页玩家', colorHex: '#10B981',
        onboarded: true, hasCustomNickname: true,
      }));
      localStorage.setItem('mochi_rope_locale_v1', 'zh-CN');
      localStorage.setItem('mochi_rope_records_v1', '{}');
    }
  });
  const checkWebPlayer = async () => {
    await web.locator('#boot-loader.hidden').waitFor({ state: 'attached' });
    await web.locator('#title-profile-name').filter({ hasText: '原网页玩家' }).waitFor();
  };
  await web.goto(origin + '/');
  await checkWebPlayer();
  const board = web.waitForResponse(response =>
    response.url().includes('/api/leaderboard/') && response.request().method() === 'GET'
  );
  await web.locator('#btn-title-leaderboard').click();
  const result = await board;
  assert.equal(result.status(), 200);
  assert.equal(new URL(result.url()).searchParams.get('playerId'), 'web-legacy-1234');
  await web.locator('#btn-lb-close').click();
  await web.locator('#btn-title-rooms').click();
  await web.locator('#btn-room-create').click();
  await web.locator('#room-active-view:not(.hidden)').waitFor();
  const code = await web.locator('#room-active-code').innerText();
  assert.match(code, /^[A-Z0-9]{4}$/);
  const snapshot = () => web.evaluate(() => Object.fromEntries(
    Object.entries(localStorage).filter(([key]) => key.startsWith('mochi_rope_'))
  ));
  const before = await snapshot();

  const steam = await context.newPage();
  steam.on('pageerror', error => errors.push(error.message));
  steam.on('websocket', socket => errors.push(socket.url()));
  await steam.route('**/*', route => {
    const url = new URL(route.request().url());
    const file = assets.get(url.pathname);
    if (url.origin === origin && file && route.request().method() === 'GET') {
      return route.fulfill({ path: file });
    }
    errors.push(route.request().url());
    return route.abort();
  });
  await steam.goto(origin + '/steam/index.html?room=' + code);
  await steam.locator('#boot-loader.hidden').waitFor({ state: 'attached' });
  await steam.locator('#setup-nick-input').fill('桌面玩家');
  await steam.locator('#btn-setup-save').click();
  await steam.locator('#profile-setup-modal').waitFor({ state: 'hidden' });
  await steam.locator('#btn-title-play').click();
  await steam.locator('#app:not(.mode-title)').waitFor();
  await steam.keyboard.down('ArrowRight');
  await steam.waitForFunction(() => document.querySelector('#hud-timer').textContent !== '00:00.00');
  await steam.keyboard.up('ArrowRight');
  assert.deepEqual(await snapshot(), before);
  const local = await web.evaluate(() => JSON.parse(localStorage.getItem('steam-dev:mochi_rope_profile_v1')));
  assert.equal(local.nickname, '桌面玩家');
  const room = server.roomManager.listPublicRooms().find(candidate => candidate.code === code);
  assert.equal(room?.playerCount, 1);
  assert.equal(room.hostNickname, '原网页玩家');
  assert.equal(await web.locator('#room-active-code').innerText(), code);
  await web.locator('#btn-room-leave').click();
  await web.reload();
  await checkWebPlayer();
  assert.deepEqual(errors, []);
}

export async function checkPair(webRoot, steamRoot) {
  const driver = await import(process.env.PLAYWRIGHT_PATH || 'playwright');
  const { createMochiServer } = await import(pathToFileURL(path.join(webRoot, 'server/index.ts')).href);
  const distDir = process.env.MOCHI_WEB_DIST || path.join(webRoot, 'dist');
  const desktop = path.join(steamRoot, 'dist/steam');
  await access(path.join(distDir, 'index.html'));
  await access(path.join(desktop, 'index.html'));
  const assets = new Map();
  for (const item of await readdir(desktop, { withFileTypes: true, recursive: true })) {
    if (!item.isFile()) continue;
    const file = path.join(item.parentPath, item.name);
    assets.set('/steam/' + path.relative(desktop, file).split(path.sep).join('/'), file);
  }
  const dataDir = await mkdtemp(path.join(tmpdir(), 'mochi-coexistence-'));
  const server = createMochiServer({ distDir, dataDir });
  try {
    server.server.listen(0, '127.0.0.1');
    await once(server.server, 'listening');
    const origin = 'http://127.0.0.1:' + server.server.address().port;
    for (const name of ['chromium', 'webkit', 'firefox']) {
      const browser = await (driver[name] ?? driver.default[name]).launch({ headless: true });
      try {
        await checkConcurrentClients(browser, origin, server, assets);
        console.log(name, '同一浏览器双端通过，旧档案和 Web 房间保持独立。');
      } finally {
        await browser.close();
      }
    }
  } finally {
    server.closeAll();
    await new Promise(resolve => server.server.close(resolve));
    await rm(dataDir, { recursive: true, force: true });
  }
}
