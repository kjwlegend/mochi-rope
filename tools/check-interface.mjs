// npm run build && node tools/check-interface.mjs [chromium webkit firefox]
// Set PLAYWRIGHT_PATH to a local Playwright ESM entry when it isn't installed here.
// The room, player profiles and HTTP requests stay on a temporary loopback server.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { access, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMochiServer } from '../server/index.ts';

const driver = await import(process.env.PLAYWRIGHT_PATH || 'playwright');
const distDir = fileURLToPath(new URL('../dist/', import.meta.url));
await access(path.join(distDir, 'index.html'));
const supported = ['chromium', 'webkit', 'firefox'];
const engines = process.argv.length > 2 ? process.argv.slice(2) : supported;
for (const name of engines) assert(supported.includes(name), 'Unknown browser ' + name);

const dataDir = await mkdtemp(path.join(tmpdir(), 'mochi-interface-'));
const instance = createMochiServer({ distDir, dataDir });
const errors = [];
let base;

async function screen(browser, width, height, touch, code) {
  const page = await browser.newPage({
    viewport: { width, height }, locale: 'zh-CN', hasTouch: touch,
    reducedMotion: 'reduce',
    ...(browser.browserType().name() === 'firefox' ? {} : { isMobile: touch }),
  });
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route =>
    new URL(route.request().url()).origin === base ? route.continue() : route.abort()
  );
  // Exercise the server relay without contacting a public ICE server.
  await page.addInitScript(() => {
    window.RTCPeerConnection = undefined;
    const Socket = window.WebSocket;
    window.settingsSent = 0;
    window.WebSocket = class extends Socket {
      constructor(...args) {
        super(...args);
        window.roomSocket = this;
      }
      send(message) {
        if (typeof message === 'string') {
          const { type } = JSON.parse(message);
          if (type === 'update_settings') window.settingsSent++;
          if (type === 'set_ready' && window.holdReady) {
            window.confirmReady = () => super.send(message);
            return;
          }
        }
        super.send(message);
      }
    };
    const fetch = window.fetch.bind(window);
    window.musicAtEntry = [];
    window.fetch = (url, options) => {
      if (String(url).includes('/music/')) {
        window.musicAtEntry.push(Boolean(document.querySelector('#room-active-view:not(.hidden)')));
      }
      return fetch(url, options);
    };
  });
  await page.goto(base + (code ? '/?room=' + code : '/'));
  await page.locator('#boot-loader.hidden').waitFor({ state: 'attached' });
  await page.locator('#setup-nick-input').waitFor();
  await fits(page, '#btn-setup-save', '#setup-nick-input');
  await page.locator('#setup-nick-input').fill(code ? '青团' : '奶糖');
  await page.locator('#btn-setup-save').click();
  await page.locator('#profile-setup-modal').waitFor({ state: 'hidden' });
  return page;
}

// Check before clicking. Playwright can otherwise scroll an unreachable control into view.
async function fits(page, ...selectors) {
  const issues = await page.evaluate(list => list.filter(selector => {
    const el = document.querySelector(selector);
    if (!el || !el.getClientRects().length) return true;
    const b = el.getBoundingClientRect();
    return b.left < -0.5 || b.right > innerWidth + 0.5 || b.top < -0.5 ||
      b.bottom > innerHeight + 0.5 || el.scrollWidth > el.clientWidth + 2 ||
      !el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
  }), selectors);
  assert.deepEqual(issues, [], JSON.stringify({ viewport: page.viewportSize(), issues }));
}

async function keyboard(browser) {
  const p = await screen(browser, 1024, 576, false);
  const key = name => p.keyboard.press(name);
  const focused = () => p.evaluate(() =>
    document.activeElement.querySelector('.stage-code-tag')?.textContent || document.activeElement.id
  );
  await key('ArrowDown');
  await key('Enter');
  await p.locator('#course-modal:not(.hidden)').waitFor();
  assert.equal(await focused(), 'STAGE 01');
  await key('ArrowRight');
  assert.equal(await focused(), 'STAGE 02');
  await key('Tab');
  assert.equal(await focused(), 'STAGE 03');
  await key('Shift+Tab');
  assert.equal(await focused(), 'STAGE 02');
  await key('Escape');
  assert.equal(await focused(), 'btn-title-courses');
  await key('Enter');
  await key('ArrowRight');
  await key('Enter');
  await p.locator('#hud-course-name').filter({ hasText: '02' }).waitFor();
  await p.context().close();
}

async function browseCourses(browser) {
  const page = await screen(browser, 320, 480, true);
  await fits(page, '#btn-title-settings', '#btn-title-play', '#btn-title-profile', '#btn-title-courses');
  await page.locator('#btn-title-settings').tap();
  await page.locator('#pause-modal:not(.hidden)').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#pause-modal.hidden').waitFor({ state: 'attached' });
  await page.locator('#btn-title-courses').tap();
  await page.locator('.race-card img').first().waitFor();
  assert.equal(await page.locator('.race-card').count(), 206);
  await fits(page, '#course-search', '#btn-course-confirm', '#btn-course-close', '#course-sandbox', '#png-dropzone');
  assert(await page.locator('.race-card').first().evaluate(card => card.clientHeight >= 70));
  await page.locator('#course-search').fill('不存在的关卡');
  assert(await page.locator('#btn-course-confirm').isDisabled());
  await page.locator('#course-clear').tap();
  await page.locator('#course-search').fill('不落城');
  await page.locator('.race-card').tap();
  assert.match(await page.locator('#course-preview-name').innerText(), /206/);
  await page.locator('#course-preview').tap();
  assert(await page.locator('#course-tip').isVisible());
  await page.setViewportSize({ width: 568, height: 320 });
  await page.locator('#app:not(.mode-portrait)').waitFor();
  await fits(page, '#btn-course-confirm', '#course-search', '#btn-course-close');
  await page.locator('#btn-course-confirm').tap();
  await page.locator('#app:not(.mode-title)').waitFor();
  await page.waitForFunction(() => document.querySelector('#hud-stage-code').textContent === '206');
  for (const [width, height] of [[568,320], [320,568], [844,390], [390,844]]) {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(flag => document.querySelector('#app').classList.contains('mode-portrait') === flag, height > width);
    const bad = await page.evaluate(() => {
      const controls = document.querySelector('#btn-rooms').getBoundingClientRect();
      return ['hud-timer', 'hud-speed', 'hud-stars', 'hud-flags', 'hud-next-medal', 'hud-progress-track']
        .filter(id => {
          const el = document.getElementById(id);
          const rect = el.getBoundingClientRect();
          return !rect.width || rect.left < 0 || rect.top < 0 || rect.right > controls.left ||
            rect.bottom > 78 || el.scrollWidth > el.clientWidth + 2;
        });
    });
    assert.deepEqual(bad, [], `race readouts at ${width}×${height}: ${bad.join(', ')}`);
    await fits(page, '#btn-rooms', '#btn-pause', '#touch-btn-rope', '#touch-btn-jump');
  }
  await page.context().close();
}

async function standings(browser) {
  const page = await screen(browser, 320, 480, true);
  // Use local fixtures so a long player name, three-digit milliseconds and
  // challenge actions are always present. Do not post any demonstration times.
  await page.route(base + '/api/leaderboard/**', route => {
    const courseId = new URL(route.request().url()).pathname.split('/').at(-1);
    const entries = Array.from({ length: 6 }, (_, i) => ({
      id: String(i), courseId, playerId: 'fixture_' + i, nickname: '队员名字很长也不能挤掉时间',
      colorHex: '#06B6D4', timeSec: 28.258 + i, medal: 'gold', rank: 'S',
      stars: 3, totalStars: 3, falls: 0, splits: {}, hasGhost: true, updatedAt: 1,
    }));
    return route.fulfill({ json: { courseId, entries, myEntry: null, myRank: null, totalPlayers: entries.length } });
  });
  await page.locator('#btn-title-leaderboard').tap();
  await page.locator('.lb-row').first().waitFor();
  assert.equal(await page.locator('.lb-col-time').first().innerText(), '00:28.258');
  for (const [width, height] of [[320,480], [480,320], [568,320], [390,844]]) {
    await page.setViewportSize({ width, height });
    await fits(page, '#btn-lb-close', '#btn-lb-profile', '#btn-lb-refresh',
      '.lb-tier-tabs .active', '.lb-course-tabs .active', '.lb-row .lb-challenge-btn', '.lb-col-time');
    assert(await page.locator('.lb-row').first().evaluate(row => {
      const time = row.querySelector('.lb-col-time').getBoundingClientRect();
      const button = row.querySelector('button').getBoundingClientRect();
      const player = row.querySelector('.lb-col-player').getBoundingClientRect();
      return player.right < time.left && time.right < button.left;
    }), 'The player name, time and challenge button must stay separate');
    await page.locator('#btn-lb-profile').tap();
    await fits(page, '#lb-nickname-input', '#btn-lb-save-nick');
    await page.locator('#btn-lb-profile').tap();
  }
  await page.locator('#btn-lb-close').tap();
  await page.context().close();
}

async function room(browser) {
  const host = await screen(browser, 568, 320, true);
  // Return as a known player. The first tap both unlocks audio and opens
  // multiplayer, which used to start a large download before connecting.
  await host.reload();
  await host.locator('#boot-loader.hidden').waitFor({ state: 'attached' });
  await fits(host, '#btn-title-rooms', '#btn-title-sandbox', '#btn-title-profile');
  await host.locator('#btn-title-rooms').tap();
  await fits(host, '#btn-room-create', '#btn-room-join');
  await host.locator('#btn-room-create').tap();
  await host.locator('#room-active-view:not(.hidden)').waitFor();
  const code = await host.locator('#room-active-code').innerText();
  assert.match(code, /^[A-Z0-9]{4}$/);
  const guest = await screen(browser, 320, 480, true, code);
  // An invitation must be reviewable before starting the connection to this room.
  await guest.locator('#room-invitation.matched').waitFor();
  assert.equal(await guest.locator('#room-code-input').inputValue(), code);
  assert(await guest.locator('#room-active-view').isHidden());
  await fits(guest, '#room-code-input', '#btn-room-join');
  await guest.locator('#btn-room-join').tap();
  await guest.locator('#room-active-view:not(.hidden)').waitFor();
  assert.equal(await guest.locator('#room-active-code').innerText(), code);
  for (const p of [host, guest]) {
    await p.waitForFunction(() => window.musicAtEntry.length > 0);
    assert.deepEqual(await p.evaluate(() => window.musicAtEntry), [true]);
  }
  await host.locator('#room-ready-summary').filter({ hasText: '1/2' }).waitFor();
  assert(await host.locator('#btn-room-primary').isDisabled());
  assert(await guest.locator('#btn-room-change').isHidden());
  assert.equal(await guest.locator('.room-player-row').count(), 2);
  assert.match(await host.locator('#room-notice-title').innerText(), /青团/);
  await host.locator('#btn-room-stars').tap();
  await guest.locator('#btn-room-stars[aria-pressed="true"]').waitFor();
  assert(await guest.locator('#btn-room-stars').isDisabled());
  if ((await host.locator('#btn-room-checkpoints').getAttribute('aria-pressed')) !== 'true') {
    await host.locator('#btn-room-checkpoints').tap();
  }
  await guest.locator('#btn-room-checkpoints[aria-pressed="true"]').waitFor();
  for (const p of [host, guest]) {
    await fits(p, '#btn-room-primary', '#btn-room-secondary', '#btn-room-copy-link',
      '#btn-room-stars', '#btn-room-grenades', '#btn-room-checkpoints', '#btn-room-leave');
    assert(await p.locator('.room-active-grid').evaluate(el => el.clientHeight >= 80));
  }
  await guest.evaluate(() => { window.holdReady = true; });
  await guest.locator('#btn-room-primary').tap();
  await guest.locator('#btn-room-primary[aria-busy="true"]').waitFor();
  assert(await guest.locator('#btn-room-primary').isDisabled());
  assert.match(await host.locator('#room-ready-summary').innerText(), /1\/2/);
  await guest.evaluate(() => { window.holdReady = false; window.confirmReady(); });
  await host.locator('#room-ready-summary').filter({ hasText: '2/2' }).waitFor();
  const initial = await guest.locator('#room-selected-name').innerText();
  const sent = await host.evaluate(() => window.settingsSent);
  for (const confirm of [false, true]) {
    await host.locator('#btn-room-change').tap();
    await host.locator('#course-search').waitFor();
    assert.equal(await host.locator('.race-card').count(), 206);
    assert(await host.locator('#png-dropzone').isHidden());
    await host.locator('#course-search').fill('206');
    await host.locator('.race-card').tap();
    assert.equal(await guest.locator('#room-selected-name').innerText(), initial);
    assert.equal(await host.evaluate(() => window.settingsSent), sent);
    if (confirm) await host.locator('#btn-course-confirm').tap();
    else await host.keyboard.press('Escape');
    await host.locator('#course-modal').waitFor({ state: 'hidden' });
    assert.equal(await host.evaluate(() => document.activeElement.id), 'btn-room-change');
    if (!confirm) assert.equal(await host.locator('#room-selected-name').innerText(), initial);
  }
  // Each socket receives its own snapshot. The guest can see the new map
  // while the host still has the previous map and a pending settings change.
  await Promise.all([host, guest].map(p =>
    p.locator('#room-selected-name').filter({ hasText: '206' }).waitFor()
  ));
  assert.match(await guest.locator('#room-notice-title').innerText(), /206.*仍已准备/);
  assert.match(await host.locator('#room-ready-summary').innerText(), /2\/2/);
  assert.equal(await host.locator('#btn-room-primary').getAttribute('aria-busy'), 'false');
  assert(await host.locator('#btn-room-primary').isEnabled());
  assert.equal(await host.evaluate(() => window.settingsSent), sent + 1);
  // A room-list refresh must not cancel the automatic rejoin. The server
  // returns a fresh, unready seat even if the old connection was ready.
  await guest.evaluate(() => window.roomSocket.close());
  await host.locator('#room-ready-summary').filter({ hasText: '1/1' }).waitFor();
  await guest.locator('#room-ready-summary').filter({ hasText: '1/2' }).waitFor();
  await guest.locator('#room-active-view:not(.hidden)').waitFor();
  assert.equal(await guest.locator('#room-active-code').innerText(), code);
  assert.match(await guest.locator('#room-selected-name').innerText(), /206/);
  await guest.locator('#btn-room-primary').tap();
  await host.locator('#room-ready-summary').filter({ hasText: '2/2' }).waitFor();
  await host.setViewportSize({ width: 320, height: 568 });
  await guest.setViewportSize({ width: 480, height: 320 });
  await host.locator('#app.mode-portrait').waitFor();
  await guest.locator('#app:not(.mode-portrait)').waitFor();
  await fits(guest, '#btn-room-primary', '#btn-room-nudge-start', '#btn-room-secondary');
  await fits(host, '#btn-room-primary', '#btn-room-secondary');
  await host.locator('#btn-room-primary').tap();
  await Promise.all([host, guest].map(async p => {
    await p.locator('#race-countdown:not(.hidden)').waitFor();
    await p.waitForFunction(() => document.querySelector('#hud-timer').textContent !== '00:00.00');
    await fits(p, '#btn-rooms', '#btn-pause', '#touch-btn-rope', '#touch-btn-jump');
    assert.equal(await p.locator('#hud-bottom-speed').count(), 1);
    assert.equal(await p.locator('.clock-top-line #hud-bottom-speed').count(), p === host ? 1 : 0);
    await fits(p, '#btn-race-progress');
    await p.locator('#race-progress-need').filter({ hasText: /★3.*旗 1–5/ }).waitFor();
    assert.match(await p.locator('#race-progress-pct').innerText(), /^\d{1,2}%$/);
    assert(await p.locator('#hud-room-ladder').isHidden());
    await p.locator('#btn-race-progress').tap();
    await p.locator('#btn-race-progress[aria-expanded="true"]').waitFor();
    await p.locator('#hud-room-ladder .hud-ladder-row').first().waitFor();
    await fits(p, '#btn-race-progress', '.hud-ladder-collapse');
    assert.equal(await p.locator('.hud-ladder-row').count(), 2);
    await p.locator('.hud-ladder-collapse').tap();
    await p.locator('#hud-room-ladder').waitFor({ state: 'hidden' });
    assert.equal(await p.locator('#btn-race-progress').getAttribute('aria-expanded'), 'false');
  }));
  await guest.context().close();
  await host.context().close();
}

try {
  instance.server.listen(0, '127.0.0.1');
  await once(instance.server, 'listening');
  base = 'http://127.0.0.1:' + instance.server.address().port;
  for (const name of engines) {
    const browser = await (driver[name] ?? driver.default[name]).launch({ headless: true });
    try {
      await keyboard(browser);
      await browseCourses(browser);
      await standings(browser);
      await room(browser);
      assert.deepEqual(errors, []);
      console.log(name, 'passed keyboard selection, course search, top HUD, standings, touch onboarding, invite preview, music loading order, host preview and confirmation, rules, ready, reconnect, rotation, start and live finish requirements');
    } finally {
      await browser.close();
    }
  }
} finally {
  instance.closeAll();
  await new Promise(resolve => instance.server.close(resolve));
  await rm(dataDir, { recursive: true, force: true });
}
