import { storageKeys } from '../../platform/storageKeys';
import { TerrainMat } from '../physics/PixelTerrain';
import { BiomeId } from '../../maps/BiomeTheme';
import { BgmSceneState, BgmSequencer } from './BgmSequencer';
import {
  BGM_PLAYLIST,
  BGM_SONGS,
  BgmMode,
  BgmSong,
  BgmTrackId,
  getBiomeDefaultTrack,
} from './BgmSongs';

const AUDIO_PREFS_STORAGE_KEY = storageKeys.audio;

export const BGM_VOLUME_PRESETS = [
  { value: 0.24, label: '默认 24%' },
  { value: 0.48, label: '柔和 48%' },
  { value: 0.76, label: '适中 76%' },
  { value: 1.0, label: '明亮 100%' },
] as const;

/**
 * Web Audio engine for rendered music and procedural effects:
 * - Master DynamicsCompressor prevents clipping during rapid combos & explosions
 * - Per-biome stereo loops on a separate music bus
 * - 3 material-specific grappling hook impacts (Dirt / Steel / Fragile Brick)
 * - Live velocity-modulated rushing wind ambience during high-speed swings
 * - Elastic Mochi Jelly bounce/landing foley, grenade fuse ticks, layered boom & bubbly splash
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windStarted = false;

  private bgm = new BgmSequencer();
  private bgmMode: BgmMode = 'auto';
  private bgmVolIdx = 0; // Default: 默认 24%
  private lastBiome: BiomeId = 'emerald';

  muted = false;
  musicEnabled = true;

  constructor() {
    this.loadAudioPrefs();
  }

  private loadAudioPrefs(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(AUDIO_PREFS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<{
        musicEnabled: boolean;
        bgmMode: BgmMode;
        bgmVolIdx: number;
      }>;
      if (typeof parsed.musicEnabled === 'boolean') {
        this.musicEnabled = parsed.musicEnabled;
      }
      if (
        parsed.bgmMode === 'auto' ||
        (typeof parsed.bgmMode === 'string' && Object.hasOwn(BGM_SONGS, parsed.bgmMode))
      ) {
        this.bgmMode = parsed.bgmMode;
      }
      if (
        typeof parsed.bgmVolIdx === 'number' &&
        parsed.bgmVolIdx >= 0 &&
        parsed.bgmVolIdx < BGM_VOLUME_PRESETS.length
      ) {
        this.bgmVolIdx = Math.floor(parsed.bgmVolIdx);
      }
    } catch {
      // Ignore corrupt storage
    }
    this.bgm.setEnabled(this.musicEnabled);
    this.bgm.setVolume(BGM_VOLUME_PRESETS[this.bgmVolIdx].value);
  }

  private saveAudioPrefs(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(
        AUDIO_PREFS_STORAGE_KEY,
        JSON.stringify({
          musicEnabled: this.musicEnabled,
          bgmMode: this.bgmMode,
          bgmVolIdx: this.bgmVolIdx,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }

  toggleMusic(): boolean {
    this.musicEnabled = !this.musicEnabled;
    this.bgm.setEnabled(this.musicEnabled);
    if (this.musicEnabled && !this.muted) {
      this.ensureInit();
    }
    this.saveAudioPrefs();
    return this.musicEnabled;
  }

  getBgmMode(): BgmMode {
    return this.bgmMode;
  }

  getActiveTrackId(biome: BiomeId = this.lastBiome): BgmTrackId {
    return this.bgmMode === 'auto' ? getBiomeDefaultTrack(biome) : this.bgmMode;
  }

  getActiveSong(biome: BiomeId = this.lastBiome): BgmSong {
    return BGM_SONGS[this.getActiveTrackId(biome)];
  }

  setBgmMode(mode: BgmMode, biome: BiomeId = this.lastBiome): BgmSong {
    this.bgmMode = mode;
    this.lastBiome = biome;
    const trackId = this.getActiveTrackId(biome);
    this.bgm.setSong(trackId);
    if (!this.muted && this.musicEnabled) {
      this.ensureInit();
    }
    this.saveAudioPrefs();
    return BGM_SONGS[trackId];
  }

  cycleBgmMode(biome: BiomeId = this.lastBiome): { mode: BgmMode; song: BgmSong } {
    const order: BgmMode[] = ['auto', ...BGM_PLAYLIST];
    const curIdx = order.indexOf(this.bgmMode);
    const nextMode = order[(curIdx + 1) % order.length];
    const song = this.setBgmMode(nextMode, biome);
    return { mode: nextMode, song };
  }

  getBgmVolumePreset(): { index: number; value: number; label: string } {
    const preset = BGM_VOLUME_PRESETS[this.bgmVolIdx];
    return { index: this.bgmVolIdx, value: preset.value, label: preset.label };
  }

  cycleBgmVolume(): { index: number; value: number; label: string } {
    this.bgmVolIdx = (this.bgmVolIdx + 1) % BGM_VOLUME_PRESETS.length;
    const preset = BGM_VOLUME_PRESETS[this.bgmVolIdx];
    this.bgm.setVolume(preset.value);
    this.saveAudioPrefs();
    return { index: this.bgmVolIdx, value: preset.value, label: preset.label };
  }

  /**
   * Called whenever the player switches to another stage/course:
   * resets manual track override back to 'auto' and switches smoothly to the new stage's signature BGM!
   */
  onCourseChanged(biome: BiomeId): BgmSong {
    this.bgmMode = 'auto';
    this.lastBiome = biome;
    const trackId = getBiomeDefaultTrack(biome);
    this.bgm.setSong(trackId);
    this.saveAudioPrefs();
    return BGM_SONGS[trackId];
  }

  /**
   * Updates biome-aware track selection
   * and adaptive scene mixing (title / play / pause / flow).
   */
  updateBgm(biome: BiomeId, scene: BgmSceneState, deferLoad = false): void {
    this.lastBiome = biome;
    const trackId = this.getActiveTrackId(biome);
    this.bgm.setSong(trackId);
    this.bgm.setScene(scene);
    // Existing playback and scene transitions continue during room entry.
    if (!deferLoad) this.bgm.tick();
  }

  duckBgm(durationSec = 1.65): void {
    this.bgm.duck(durationSec);
  }

  unlock(): void {
    if (this.muted) return;
    this.ensureInit();
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    this.bgm.setMuted(this.muted);
    if (!this.muted) {
      this.ensureInit();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.02);
    }
    return this.muted;
  }

  private ensureInit(): AudioContext | null {
    if (this.muted || typeof AudioContext === 'undefined') return null;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.004;
      comp.release.value = 0.14;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.85;
      this.masterGain.connect(comp);
      comp.connect(this.ctx.destination);

      // Pre-bake 1.5s reusable pink-ish noise buffer (zero per-SFX allocations)
      const len = Math.floor(this.ctx.sampleRate * 1.5);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.25) * 1.4));
      }

      // The music bus and generated SFX meet only at the master gain.
      this.bgm.attach(this.ctx, this.masterGain);
      this.bgm.setEnabled(this.musicEnabled);
      this.bgm.setMuted(this.muted);
      this.bgm.setVolume(BGM_VOLUME_PRESETS[this.bgmVolIdx].value);
      this.bgm.setSong(this.getActiveTrackId(this.lastBiome));
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    if (!this.windStarted && this.noiseBuffer && this.masterGain) {
      this.windStarted = true;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;

      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 380;
      this.windFilter.Q.value = 1.6;

      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;

      src.connect(this.windFilter).connect(this.windGain).connect(this.masterGain);
      src.start();
    }

    return this.ctx;
  }

  private get out(): AudioNode {
    return this.masterGain!;
  }

  /**
   * Subtle high-speed air rush (> 420 px/s only, keeping rope swings crisp and clean).
   */
  updateWind(speedPxPerSec: number): void {
    if (!this.ctx || !this.windGain || !this.windFilter || this.muted) return;
    const now = this.ctx.currentTime;
    const norm = Math.max(0, Math.min(1, (speedPxPerSec - 420) / 380));
    const targetGain = norm * norm * 0.055;
    const targetFreq = 420 + norm * 780;
    this.windGain.gain.setTargetAtTime(targetGain, now, 0.05);
    this.windFilter.frequency.setTargetAtTime(targetFreq, now, 0.05);
  }

  playRopeShoot(): void {
    const ctx = this.ensureInit();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Short, dry, zero-echo crisp rope zip
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(1120, now + 0.055);
    g.gain.setValueAtTime(0.13, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.062);
    osc.connect(g).connect(this.out);
    osc.start(now);
    osc.stop(now + 0.066);
  }

  playHookAttach(mat: TerrainMat): void {
    const ctx = this.ensureInit();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (mat === TerrainMat.Steel) {
      // Crisp, dry metallic "tink!" (no lingering bell echo)
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1420, now);
      osc.frequency.exponentialRampToValueAtTime(860, now + 0.048);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.056);
      osc.connect(g).connect(this.out);
      osc.start(now);
      osc.stop(now + 0.06);
    } else if (mat === TerrainMat.Fragile) {
      // Dry crisp brick knock
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.045);
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.052);
      osc.connect(g).connect(this.out);
      osc.start(now);
      osc.stop(now + 0.056);
    } else {
      // Tight, punchy dry rock/dirt hook bite
      const thud = ctx.createOscillator();
      const tGain = ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(250, now);
      thud.frequency.exponentialRampToValueAtTime(92, now + 0.045);
      tGain.gain.setValueAtTime(0.18, now);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.052);
      thud.connect(tGain).connect(this.out);
      thud.start(now);
      thud.stop(now + 0.056);
    }
  }

  playReelTick(_reelingIn: boolean): void {
    // Kept silent for clean, zero-echo rope feel
  }

  playRopeDetach(): void {
    const ctx = this.ensureInit();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.05);
    g.gain.setValueAtTime(0.085, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.058);
    osc.connect(g).connect(this.out);
    osc.start(now);
    osc.stop(now + 0.062);
  }

  playRopeMiss(): void {
    const ctx = this.ensureInit();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(380, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.085);
    g.gain.setValueAtTime(0.065, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(g).connect(this.out);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playWallBounce(impactSpeed: number, onRope: boolean): void {
    const ctx = this.ensureInit();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const intensity = Math.min(1, Math.max(0.22, impactSpeed / 420));

    // Elastic Mochi Jelly boing-thump!
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = onRope ? 'triangle' : 'sine';
    if (onRope) {
      // Lively upward jelly boing resonance for wall-kicks!
      osc.frequency.setValueAtTime(115 + intensity * 65, now);
      osc.frequency.exponentialRampToValueAtTime(235 + intensity * 120, now + 0.045);
      osc.frequency.exponentialRampToValueAtTime(105, now + 0.13);
    } else {
      osc.frequency.setValueAtTime(135 + intensity * 45, now);
      osc.frequency.exponentialRampToValueAtTime(68, now + 0.08);
    }
    g.gain.setValueAtTime((onRope ? 0.24 : 0.15) * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (onRope ? 0.14 : 0.09));
    osc.connect(g).connect(this.out);
    osc.start(now);
    osc.stop(now + 0.15);

    // Subtle rock dust grit on brisk impacts
    if (impactSpeed > 150) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1100;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.08 * intensity, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      n.connect(bp).connect(ng).connect(this.out);
      n.start(now, Math.random() * 0.6, 0.08);
    }
  }

  playLand(impactSpeed: number): void {
    const ctx = this.ensureInit();
    if (!ctx) return;
    const now = ctx.currentTime;
    const intensity = Math.min(1, Math.max(0.2, impactSpeed / 220));
    // Soft adorable mochi squish-plop
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(84, now + 0.055);
    g.gain.setValueAtTime(0.11 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(g).connect(this.out);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playJump(kind: 'forward' | 'high' | 'backflip'): void {
    const ctx = this.ensureInit();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = kind === 'backflip' ? 'triangle' : 'sine';

    if (kind === 'backflip') {
      // Playful twin ninja somersault sparkle
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.07);
      osc.frequency.exponentialRampToValueAtTime(990, now + 0.16);
      g.gain.setValueAtTime(0.15, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g).connect(this.out);
      osc.start(now);
      osc.stop(now + 0.19);
    } else {
      const f0 = kind === 'high' ? 245 : 210;
      const f1 = kind === 'high' ? 660 : 490;
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f1, now + 0.1);
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.115);
      osc.connect(g).connect(this.out);
      osc.start(now);
      osc.stop(now + 0.12);
    }
  }

  playGrenadeBounce(impactSpeed: number): void {
    const ctx = this.ensureInit();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = Math.min(0.13, 0.035 + (impactSpeed / 500) * 0.095);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1240, now);
    osc.frequency.exponentialRampToValueAtTime(720, now + 0.042);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g).connect(this.out);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playGrenadeTick(secLeft: number): void {
    const ctx = this.ensureInit();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(secLeft <= 1 ? 1040 : 780, now);
    g.gain.setValueAtTime(0.065, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(g).connect(this.out);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  playExplosion(): void {
    const ctx = this.ensureInit();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    // 1. Sub-bass shockwave punch
    const sub = ctx.createOscillator();
    const sGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(145, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.34);
    sGain.gain.setValueAtTime(0.4, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    sub.connect(sGain).connect(this.out);
    sub.start(now);
    sub.stop(now + 0.4);

    // 2. Wide low-pass blast rumble
    const boom = ctx.createBufferSource();
    boom.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400, now);
    lp.frequency.exponentialRampToValueAtTime(95, now + 0.56);
    const bGain = ctx.createGain();
    bGain.gain.setValueAtTime(0.38, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    boom.connect(lp).connect(bGain).connect(this.out);
    boom.start(now, 0, 0.62);

    // 3. Initial sharp crack transient
    const crack = ctx.createBufferSource();
    crack.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1600;
    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.22, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    crack.connect(hp).connect(cGain).connect(this.out);
    crack.start(now, 0.25, 0.1);
  }

  playWaterSplash(impactSpeed = 280): void {
    const ctx = this.ensureInit();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const power = Math.max(0.45, Math.min(1.25, impactSpeed / 300));

    // 1. Deep resonant water-tension break "PLUNK!"
    const plunk = ctx.createOscillator();
    const pGain = ctx.createGain();
    plunk.type = 'sine';
    plunk.frequency.setValueAtTime(215 + power * 55, now);
    plunk.frequency.exponentialRampToValueAtTime(68, now + 0.14);
    pGain.gain.setValueAtTime(0.24 * power, now);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    plunk.connect(pGain).connect(this.out);
    plunk.start(now);
    plunk.stop(now + 0.17);

    // 2. Lush high-to-mid spray cascade noise
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1750, now);
    bp.frequency.exponentialRampToValueAtTime(320, now + 0.42);
    bp.Q.value = 1.0;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.28 * power, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    src.connect(bp).connect(gain).connect(this.out);
    src.start(now, Math.random() * 0.3, 0.48);

    // 3. Muffled sinking underwater bubbles ("blub-blub-blub")
    [0.07, 0.17, 0.29].forEach((offset, idx) => {
      const b = ctx.createOscillator();
      const bg = ctx.createGain();
      b.type = 'sine';
      const t = now + offset;
      b.frequency.setValueAtTime(190 + idx * 75, t);
      b.frequency.exponentialRampToValueAtTime(460 + idx * 120, t + 0.085);
      bg.gain.setValueAtTime((0.1 - idx * 0.02) * power, t);
      bg.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
      b.connect(bg).connect(this.out);
      b.start(t);
      b.stop(t + 0.1);
    });
  }

  playStarCollect(starCount: number): void {
    const ctx = this.ensureInit();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Ascending sparkling chime (higher pitch for 1st -> 2nd -> 3rd star!)
    const base = 660 * Math.pow(1.18, Math.min(3, Math.max(0, starCount - 1)));
    const notes = [base, base * 1.25, base * 1.5];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.048;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.13, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(g).connect(this.out);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  }

  playBouncePad(): void {
    const ctx = this.ensureInit();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(580, now + 0.11);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.22);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g).connect(this.out);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playBoostRing(): void {
    const ctx = this.ensureInit();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    // Bright resonant energy whoosh + synth shimmer
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(380, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.16);
    g.gain.setValueAtTime(0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(g).connect(this.out);
    osc.start(now);
    osc.stop(now + 0.2);

    const n = ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(600, now);
    bp.frequency.exponentialRampToValueAtTime(2400, now + 0.14);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.14, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    n.connect(bp).connect(ng).connect(this.out);
    n.start(now, 0.2, 0.18);
  }

  playUiClick(): void {
    const ctx = this.ensureInit();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.03);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(g).connect(this.out);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  playChime(isFinish = false, aheadOfPb = false): void {
    const ctx = this.ensureInit();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = isFinish
      ? aheadOfPb
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98]
        : [523.25, 659.25, 783.99, 1046.5]
      : aheadOfPb
        ? [659.25, 987.77, 1318.5]
        : [587.33, 880];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.065;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.13, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain).connect(this.out);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  playCountdownBeep(isGo: boolean): void {
    const ctx = this.ensureInit();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = isGo ? [587.33, 880, 1174.66] : [523.25];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = isGo ? 'triangle' : 'sine';
      const t = now + i * 0.03;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(isGo ? 0.14 : 0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (isGo ? 0.34 : 0.16));
      osc.connect(g).connect(this.out);
      osc.start(t);
      osc.stop(t + (isGo ? 0.36 : 0.18));
    });
  }

  /** Playful bubble-chime alert for zero-chat multiplayer nudges ("快准备！" / "快发车！"). */
  playNudgePop(targetedAtMe: boolean): void {
    const ctx = this.ensureInit();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = targetedAtMe ? [659.25, 880, 1174.66] : [523.25, 739.99];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = targetedAtMe ? 'triangle' : 'sine';
      const t = now + i * 0.06;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(targetedAtMe ? 0.14 : 0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain).connect(this.out);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }
}
