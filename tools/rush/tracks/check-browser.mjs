// npm run build && node tools/rush/tracks/check-browser.mjs [chromium webkit firefox]
// PLAYWRIGHT_PATH may point to the installed Playwright module's ESM entry.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMochiServer } from '../../../server/index.ts';
import { BGM_PLAYLIST, BGM_SONGS } from '../../../src/engine/audio/BgmSongs.ts';

const driver = await import(process.env.PLAYWRIGHT_PATH || 'playwright');
const root = fileURLToPath(new URL('../../../', import.meta.url));
const distDir = path.join(root, 'dist');
const supported = ['chromium', 'webkit', 'firefox'];
const engines = process.argv.length > 2 ? process.argv.slice(2) : supported;
const rates = [48000, 44100];

for (const name of engines) assert(supported.includes(name), 'Unknown browser ' + name);
for (const id of BGM_PLAYLIST) {
  const file = path.join('music', id + '.mp3');
  const master = await readFile(path.join(root, 'public', file));
  const built = await readFile(path.join(distDir, file));
  assert(master.equals(built), file + ' changed since the last build. Run npm run build.');
}

// Inject only into a fresh local test page. Tap the real game's music sources
// and compare a browser-rendered wrap with the adjacent decoded PCM samples.
function installProbe(sampleRate) {
  localStorage.setItem(
    'mochi_rope_profile_v1',
    JSON.stringify({
      playerId: 'p_test_music',
      nickname: 'Audio Lab',
      colorHex: '#E11D48',
      hasCustomNickname: true,
      onboarded: true,
    }),
  );
  window.AudioContext = class extends window.AudioContext {
    constructor(options) {
      super({ ...options, sampleRate });
    }
  };
  const probe = (window.musicProbe = { loops: [], meter: null });

  function checkSeam(source) {
    const { buffer, loopStart, loopEnd } = source;
    const rate = buffer.sampleRate;
    const first = Math.round(loopStart * rate);
    const end = Math.round(loopEnd * rate);
    const side = 1024;
    // Copy before start(). A browser can detach getChannelData() views.
    const reference = [];
    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      const data = buffer.getChannelData(ch);
      const frames = new Float32Array(side * 2);
      frames.set(data.subarray(end - side, end));
      frames.set(data.subarray(first, first + side), side);
      reference.push(frames);
    }
    const render = new OfflineAudioContext(2, side * 2, rate);
    const voice = render.createBufferSource();
    voice.buffer = buffer;
    voice.loop = true;
    voice.loopStart = loopStart;
    voice.loopEnd = loopEnd;
    voice.connect(render.destination);
    voice.start(0, loopEnd - side / rate);
    return render.startRendering().then((output) =>
      reference.map((expected, ch) => {
        const actual = output.getChannelData(ch);
        let peakError = 0;
        for (let i = 0; i < expected.length; i++) {
          peakError = Math.max(peakError, Math.abs(actual[i] - expected[i]));
        }
        return peakError;
      }),
    );
  }

  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args) {
    if (!(this.context instanceof OfflineAudioContext) && this.loop && this.buffer?.duration > 5) {
      const period = this.loopEnd - this.loopStart;
      probe.meter = this.context.createAnalyser();
      this.connect(probe.meter);
      probe.loops.push({
        rate: this.buffer.sampleRate,
        channels: this.buffer.numberOfChannels,
        start: this.loopStart,
        offset: args[1],
        period,
        guards: this.buffer.duration - period,
        errors: checkSeam(this),
      });
    }
    return start.apply(this, args);
  };

  // Tests never play through the host's speakers. Keep the measurement tap
  // upstream of this sink and leave OfflineAudioContext untouched.
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (...args) {
    if (!(this.context instanceof OfflineAudioContext) && args[0] === this.context.destination) {
      const quiet = this.context.createGain();
      quiet.gain.value = 0;
      connect.call(quiet, this.context.destination);
      args[0] = quiet;
    }
    return connect.apply(this, args);
  };
}

async function checkGame(page, base, name, rate) {
  const files = [];
  const errors = [];
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === base ? route.continue() : route.abort(),
  );
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    const file = new URL(response.url()).pathname;
    if (file.endsWith('.mp3')) {
      files.push({ file, status: response.status(), type: response.headers()['content-type'] });
    }
  });
  await page.addInitScript(installProbe, rate);
  await page.goto(base);
  await page.locator('#boot-loader.hidden').waitFor({ state: 'attached' });
  assert.equal(files.length, 0, 'No music requests before a user gesture');
  await page.locator('#btn-title-play').click();

  for (const [i, id] of BGM_PLAYLIST.entries()) {
    const song = BGM_SONGS[id];
    // First N changes Auto to the already audible first song.
    if (i === 1) await page.keyboard.press('n');
    if (i > 0) await page.keyboard.press('n');
    await page.waitForFunction(
      (index) => {
        const { loops, meter } = window.musicProbe;
        if (loops.length <= index) return false;
        const out = new Float32Array(meter.fftSize);
        meter.getFloatTimeDomainData(out);
        return out.some((x) => Math.abs(x) > 0.0005);
      },
      i,
      { timeout: 15000 },
    );
    const loop = await page.evaluate(async (index) => {
      const result = window.musicProbe.loops[index];
      return { ...result, errors: await result.errors };
    }, i);

    const label = name + ' ' + rate + ' Hz ' + id;
    assert.deepEqual(files[i], { file: '/music/' + id + '.mp3', status: 200, type: 'audio/mpeg' }, label);
    assert.equal(loop.channels, 2, label);
    assert.equal(loop.rate, rate, label);
    assert.equal(loop.offset, loop.start, label);
    assert(Math.abs(loop.start - 0.5) < 0.03, label + ' unexpected downbeat');
    assert(Math.abs(loop.guards - 1) < 0.1, label + ' missing or extra guard material');
    assert(Math.abs(loop.period - (song.beats * 60) / song.bpm) <= 1 / rate, label + ' period drift');
    assert.equal(loop.errors.length, 2, label);
    assert(
      loop.errors.every((error) => error <= 1e-6),
      label + ' PCM mismatch ' + loop.errors,
    );
    console.log(label, 'period=' + loop.period.toFixed(6), 'maxError(L/R)=' + loop.errors.join('/'));
  }

  for (const enabled of [false, true]) {
    await page.keyboard.press('b');
    await page.waitForFunction(
      (target) => JSON.parse(localStorage.getItem('mochi_rope_audio_v2')).musicEnabled === target,
      enabled,
    );
  }
  await page.keyboard.press('Escape');
  const last = BGM_SONGS[BGM_PLAYLIST.at(-1)];
  await page.locator('#val-pause-bgm-track').waitFor({ state: 'visible' });
  assert((await page.locator('#val-pause-bgm-track').textContent()).includes(last.title));
  assert.equal(await page.locator('#pause-bgm-meta').textContent(), last.subtitle);
  assert.equal(files.length, BGM_PLAYLIST.length);
  assert.deepEqual(errors, []);
}

const dataDir = await mkdtemp(path.join(tmpdir(), 'mochi-soundtrack-'));
const instance = createMochiServer({ distDir, dataDir });
try {
  instance.server.listen(0, '127.0.0.1');
  await once(instance.server, 'listening');
  const base = 'http://127.0.0.1:' + instance.server.address().port;
  for (const name of engines) {
    const browser = await (driver[name] ?? driver.default[name]).launch({
      headless: true,
      executablePath: name === 'chromium' ? process.env.CHROMIUM_PATH : undefined,
    });
    try {
      for (const rate of rates) {
        const page = await browser.newPage({
          locale: 'zh-CN',
          viewport: { width: 1280, height: 720 },
          reducedMotion: 'reduce',
        });
        try {
          await checkGame(page, base, name, rate);
        } finally {
          await page.close();
        }
      }
    } finally {
      await browser.close();
    }
  }
  console.log('Passed', BGM_PLAYLIST.length * rates.length * engines.length, 'playback checks.');
} finally {
  instance.closeAll();
  await new Promise((resolve) => instance.server.close(resolve));
  await rm(dataDir, { recursive: true, force: true });
}
