// Smoke-test the public site or the complete offline edition without posting anything.
import path from 'node:path';
import { access, mkdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const driver = await import(process.env.PLAYWRIGHT_PATH || 'playwright');
const input = process.argv[2] || 'https://mochi.kjwlabs.com/promo/';
const web = /^https?:/.test(input);
const src = web ? new URL(input) : pathToFileURL(path.resolve(input));
const trackSrc = (id) => (web ? 'audio/' + id + '.mp3' : 'soundtrack/' + id + '.wav');
const engines = process.argv.length > 3 ? process.argv.slice(3) : ['chromium', 'webkit', 'firefox'];
const out = process.env.SCREENSHOTS;
if (out) await mkdir(out, { recursive: true });
const sizes = [
  [1440, 900],
  [1280, 720],
  [1024, 576],
  [844, 390],
  [768, 1024],
  [390, 844],
  [320, 568],
];

async function run(name) {
  const browser = await driver[name].launch({ headless: true });
  const page = await browser.newPage({ offline: !web && name !== 'webkit', locale: 'zh-CN' });
  // Playwright's WebKit offline emulation also disables file: URLs.
  if (!web) await page.route(/^https?:/, (route) => route.abort());
  const problems = [];
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('request', (req) => {
    if (/^https?:/.test(req.url()) && (!web || new URL(req.url()).origin !== src.origin))
      problems.push(req.url());
  });
  page.setDefaultTimeout(web ? 25000 : 9000);
  const q = (s) => page.locator(s);
  const press = (s) => q(s).click();
  const show = async (k, opts = {}) => {
    if (out)
      await page.screenshot({ path: path.join(out, k + '-' + name + '.jpg'), quality: 89, ...opts });
  };
  const playing = (id, part, min = 0, max = Infinity) =>
    page.waitForFunction(
      ([id, part, min, max]) => {
        const el = document.getElementById(id);
        return (
          !el.paused &&
          !el.seeking &&
          el.readyState >= 2 &&
          el.currentSrc.includes(part) &&
          el.currentTime >= min &&
          el.currentTime <= max
        );
      },
      [id, part, min, max],
    );
  const nearEnd = (id) =>
    q('#' + id).evaluate((el) => {
      el.currentTime = el.duration - 0.24;
    });
  const verifyLinks = async () => {
    const links = await page.evaluate(() => Array.from(document.links, (a) => a.href));
    for (const url of links) {
      if (url === 'https://mochi.kjwlabs.com/') continue;
      if (web) {
        assert.equal(new URL(url).origin, src.origin, url);
      } else if (!url.startsWith('https://mochi.kjwlabs.com/promo/downloads/')) {
        assert(url.startsWith('file:'), url);
        await access(fileURLToPath(url));
      }
    }
  };
  const title = async () => q('#album-title').innerText();
  const status = () =>
    page.evaluate(() => {
      const current = (id) => {
        const el = document.getElementById(id);
        return (
          el && [el.currentSrc, el.currentTime, el.duration, el.readyState, el.paused, el.error?.message]
        );
      };
      return [current('movie'), current('song'), document.getElementById('error')?.innerText];
    });
  try {
    await page.goto(src.href + '#three-stars');
    assert.equal(await q('#film-title').innerText(), '三井三星');
    assert.equal(await q('#movie').evaluate((el) => el.paused), true);
    await page.goto(src.href + '#wallride');
    await page.waitForFunction(() => document.getElementById('film-title').textContent === '借墙起飞');
    await page.waitForSelector('.option');
    await page.evaluate(() => {
      // Keep the test silent on the workstation. Leave the OS volume alone.
      for (const el of document.querySelectorAll('audio,video')) el.muted = true;
    });
    await page.waitForFunction(() =>
      Array.from(document.images).every((img) => img.complete && img.naturalWidth > 0),
    );
    assert.equal(await q('.option').count(), 3);
    assert.equal(await q('.track').count(), 10);
    assert(
      await page.evaluate(() =>
        Array.from(document.querySelectorAll('video,audio')).every((e) => e.paused),
      ),
    );
    await verifyLinks();
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      for (const [tab, section] of [
        ['films', 'cinema'],
        ['music', 'studio'],
      ]) {
        await press('#' + tab + '-tab');
        await q('#' + section).waitFor({ state: 'visible' });
        const report = await page.evaluate(() => {
          const overflow = Array.from(document.querySelectorAll('button,a.nav,.actions a,#which,.track'))
            .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 2)
            .map((el) => el.innerText.slice(0, 25));
          return [document.documentElement.scrollWidth, overflow];
        });
        assert.deepEqual(
          report,
          [width, []],
          name + ' ' + tab + ' ' + width + ' ' + JSON.stringify(report),
        );
        if (width === 1440 || width === 390) await show(tab + '-' + width, { fullPage: true });
      }
    }
    console.log(name, '14 layouts ready');
    await page.setViewportSize({ width: 1280, height: 840 });
    await press('#films-tab');
    await press('#start');
    await playing('movie', '01-wallride', 0.1);
    await press('#beats button:nth-child(2)');
    await playing('movie', '01-wallride', 5.09, 6.55);
    await show('dive');
    await nearEnd('movie');
    await playing('movie', '02-three-stars', 0.2);
    await verifyLinks();
    await press('#beats button:nth-child(3)');
    await playing('movie', '02-three-stars', 7.45, 8.7);
    await show('climb');
    await press('.option:nth-child(3)');
    await playing('movie', '03-rebound', 0.1);
    await verifyLinks();
    await nearEnd('movie');
    await page.waitForFunction(() => document.querySelector('#play-label').innerText === '再看一次');
    await press('#start');
    await playing('movie', '03-rebound', 0.1, 1.4);
    await press('#try-blind');
    await playing('song', 'blind-50s', 0.15);
    assert(await q('#movie').evaluate((el) => el.paused));
    assert.equal(await q('#which').innerText(), '第 01 段');
    await press('#slots button:nth-child(4)');
    await playing('song', 'blind-50s', 15, 16.5);
    await press('#reveal');
    assert.equal(await q('#which').innerText(), '竹影追风');
    await press('#open-track');
    await playing('song', trackSrc('bamboo'), 0.22, 2.5);
    assert.equal(await title(), '竹影追风');
    await show('bamboo');
    await press('#back-blind');
    await playing('song', 'blind-50s', 14.99, 16.5);
    await press('#next');
    await playing('song', 'blind-50s', 20, 21.5);
    assert.equal(await q('#which').innerText(), '深渊脉冲');
    await press('#previous');
    await playing('song', 'blind-50s', 15, 16.5);
    await press('#toggle-audio');
    assert(await q('#song').evaluate((el) => el.paused));
    const tunes = await page.evaluate(() => window.musicLibrary.tracks);
    for (const [i, tune] of tunes.entries()) {
      await q('.choose').nth(i).click();
      await playing('song', trackSrc(tune.id), 0.05);
      assert(
        Math.abs((await q('#song').evaluate((el) => el.duration)) - tune.seconds) < (web ? 0.08 : 0.01),
        tune.id,
      );
      assert.equal(await title(), tune.title);
      await verifyLinks();
    }
    await press('#next');
    await playing('song', trackSrc('flowpiano'), 0.05);
    await press('#loop');
    await nearEnd('song');
    await playing('song', trackSrc('flowpiano'), 0.05, 1.7);
    await press('#loop');
    await nearEnd('song');
    await playing('song', trackSrc('candy'), 0.05);
    await q('#seek').evaluate((el) => {
      el.value = '12';
      el.dispatchEvent(new Event('input'));
    });
    await playing('song', trackSrc('candy'), 12, 13.5);
    await press('#listen-live');
    const mixes = await page.evaluate(() => window.liveMixes);
    for (const [i, tune] of tunes.entries()) {
      await playing('song', 'gameplay/' + tune.id + '.wav', 0.02);
      assert.equal(await title(), tune.title);
      assert.equal(await q('#song').evaluate((el) => el.duration), 5);
      if (i === 3) await show('live');
      if (i === 0) await nearEnd('song');
      else if (i !== tunes.length - 1) await press('#next');
    }
    await press('#compare');
    await playing('song', trackSrc('reef'), mixes.reef.offset - 0.02, mixes.reef.offset + 1.4);
    assert.equal(await q('#compare').innerText(), '听实机混音');
    assert((await q('#song').evaluate((el) => el.duration)) > 80);
    await press('#compare');
    await playing('song', 'gameplay/reef.wav', 0.05, 1.5);
    await press('#films-tab');
    await q('#cinema').waitFor({ state: 'visible' });
    assert(await q('#song').evaluate((el) => el.paused));
    await page.setViewportSize({ width: 390, height: 844 });
    await press('.option:nth-child(2)');
    await playing('movie', '02-three-stars', 0.15);
    await show('phone-movie');
    await press('#music-tab');
    await q('#studio').waitFor({ state: 'visible' });
    assert(await q('#movie').evaluate((el) => el.paused));
    await press('.track:nth-child(10) button');
    await playing('song', trackSrc('reef'), 0.05);
    assert((await q('#song').evaluate((el) => el.duration)) > 80);
    await show('phone-track');
    assert((await q('#sleeve').boundingBox()).y >= 0, 'cover is out of view after choosing');
    assert(await q('#error').isHidden());
    assert.deepEqual(problems, []);
    console.log(
      name,
      '3 films, chapter seeks, autoplay, replay, 10 scores + 10 live mixes, same-passage A/B, blind reel, reveal, seek, loop and mobile OK',
    );
  } catch (err) {
    console.error(name, err.message, page.url(), await status().catch(() => null), problems);
    await show('error');
    throw err;
  } finally {
    await browser.close();
  }
}
for (const name of engines) await run(name);
