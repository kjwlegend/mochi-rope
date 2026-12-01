import { BGM_SONGS, BgmSong, BgmTrackId, DrumHit, SynthVoice, midiToFreq } from './BgmSongs';

export type BgmSceneState = 'title' | 'play' | 'pause' | 'flow';

/**
 * Sample-accurate 8-Track Cute MIDI Synthesizer & Lookahead Sequencer:
 * - Zero-jitter 130ms Web Audio lookahead clock
 * - 8 stereo-spread simultaneous tracks:
 *   Lead · Harmony · Cheeky Counter-Riff · 16th Sparkle Arp · Off-Beat Chords · Bright Air Pad · Bouncy Bass · Cute Drums
 * - 10 adorable bright MIDI voices + 8 crisp light-percussion drum instruments (including Sleigh Bells!)
 * - Dedicated BGM bus with warm Pause lowpass + music-only stereo shimmer (100% isolated from dry rope SFX!)
 */
export class BgmSequencer {
  private ctx: AudioContext | null = null;
  private bgmBus: GainNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;
  private echoSend: GainNode | null = null;
  private echoDelayL: DelayNode | null = null;
  private echoDelayR: DelayNode | null = null;
  private echoFeedback: GainNode | null = null;
  private echoFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private trackPans: Record<string, AudioNode> = {};

  private currentSongId: BgmTrackId = 'flowpiano';
  private stepIndex = 0;
  private nextNoteTime = 0;
  private scene: BgmSceneState = 'title';
  private userVolume = 0.24;
  private enabled = true;
  private muted = false;
  private duckUntilTime = 0;

  attach(ctx: AudioContext, destination: AudioNode, noiseBuffer: AudioBuffer): void {
    if (this.ctx === ctx && this.bgmBus) return;
    this.ctx = ctx;
    this.noiseBuffer = noiseBuffer;

    this.bgmFilter = ctx.createBiquadFilter();
    this.bgmFilter.type = 'lowpass';
    this.bgmFilter.frequency.value = 16500;
    this.bgmFilter.Q.value = 0.6;

    this.bgmBus = ctx.createGain();
    this.bgmBus.gain.value = this.computeBusGain();

    this.bgmFilter.connect(this.bgmBus);
    this.bgmBus.connect(destination);

    // Stereo shimmer / hall-space send ONLY for melodic BGM tracks (zero bleed into SFX!)
    this.echoSend = ctx.createGain();
    this.echoSend.gain.value = 0.15;
    const delayL = ctx.createDelay(0.8);
    const delayR = ctx.createDelay(0.8);
    delayL.delayTime.value = 0.20;
    delayR.delayTime.value = 0.30;
    const echoFilter = ctx.createBiquadFilter();
    echoFilter.type = 'lowpass';
    echoFilter.frequency.value = 3400;
    const fb = ctx.createGain();
    fb.gain.value = 0.20;

    this.echoDelayL = delayL;
    this.echoDelayR = delayR;
    this.echoFilter = echoFilter;
    this.echoFeedback = fb;

    this.echoSend.connect(echoFilter);
    echoFilter.connect(delayL);
    echoFilter.connect(delayR);
    delayL.connect(fb);
    delayR.connect(fb);
    fb.connect(echoFilter);

    if (typeof ctx.createStereoPanner === 'function') {
      const panL = ctx.createStereoPanner();
      const panR = ctx.createStereoPanner();
      panL.pan.value = -0.48;
      panR.pan.value = 0.48;
      delayL.connect(panL).connect(this.bgmFilter);
      delayR.connect(panR).connect(this.bgmFilter);
    } else {
      delayL.connect(this.bgmFilter);
      delayR.connect(this.bgmFilter);
    }

    // Wide, balanced 8-track stereo panorama + low-end HPF carving on mid/high layers
    // so bouncyBass & kick stay crystal-punchy even with all 8 tracks playing!
    const panMap: Record<string, { pan: number; hpf?: number }> = {
      lead: { pan: 0.0 },
      harmony: { pan: -0.24, hpf: 240 },
      counter: { pan: 0.36, hpf: 320 },
      arp: { pan: -0.34, hpf: 260 },
      chords: { pan: 0.22, hpf: 220 },
      pad: { pan: 0.0, hpf: 210 },
      bass: { pan: 0.0 },
      drums: { pan: 0.06 },
    };
    this.trackPans = {};
    for (const [key, cfg] of Object.entries(panMap)) {
      let destNode: AudioNode = this.bgmFilter;
      if (typeof ctx.createStereoPanner === 'function') {
        const p = ctx.createStereoPanner();
        p.pan.value = cfg.pan;
        p.connect(this.bgmFilter);
        destNode = p;
      } else {
        const g = ctx.createGain();
        g.connect(this.bgmFilter);
        destNode = g;
      }
      if (cfg.hpf) {
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = cfg.hpf;
        hp.Q.value = 0.65;
        hp.connect(destNode);
        this.trackPans[key] = hp;
      } else {
        this.trackPans[key] = destNode;
      }
    }

    this.nextNoteTime = ctx.currentTime + 0.07;
    this.syncSpaceParams();
  }

  get song(): BgmSong {
    return BGM_SONGS[this.currentSongId];
  }

  get songId(): BgmTrackId {
    return this.currentSongId;
  }

  setSong(id: BgmTrackId): void {
    if (this.currentSongId === id) return;
    this.currentSongId = id;
    this.stepIndex = 0;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      this.nextNoteTime = now + 0.06;
      this.syncSpaceParams();
      // Soft 55ms gain dip on track change for zero abrupt cut
      if (this.bgmBus && this.enabled && !this.muted) {
        const target = this.computeBusGain();
        this.bgmBus.gain.cancelScheduledValues(now);
        this.bgmBus.gain.setTargetAtTime(target * 0.25, now, 0.018);
        this.bgmBus.gain.setTargetAtTime(target, now + 0.055, 0.055);
      }
    }
  }

  /**
   * Temporarily dips BGM smoothly so Finish-Line victory chimes shine cleanly,
   * then swells the cheerful soundtrack right back up!
   */
  duck(durationSec = 1.65): void {
    if (!this.ctx || !this.bgmBus || this.muted || !this.enabled) return;
    const now = this.ctx.currentTime;
    this.duckUntilTime = Math.max(this.duckUntilTime, now + durationSec);
    const fullGain = this.computeBusGain();
    this.bgmBus.gain.cancelScheduledValues(now);
    this.bgmBus.gain.setTargetAtTime(fullGain * 0.22, now, 0.05);
    this.bgmBus.gain.setTargetAtTime(fullGain, now + durationSec, 0.22);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.syncBusParams();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncBusParams();
  }

  setVolume(vol: number): void {
    this.userVolume = Math.max(0, Math.min(1, vol));
    this.syncBusParams();
  }

  getVolume(): number {
    return this.userVolume;
  }

  setScene(scene: BgmSceneState): void {
    if (this.scene === scene) return;
    this.scene = scene;
    this.syncBusParams();
  }

  private computeBusGain(): number {
    if (this.muted || !this.enabled) return 0.0001;
    const sceneScale =
      this.scene === 'pause'
        ? 0.42
        : this.scene === 'title'
          ? 0.72
          : this.scene === 'flow'
            ? 1.05
            : 0.94;
    return Math.max(0.0001, this.userVolume * sceneScale);
  }

  private syncBusParams(): void {
    if (!this.ctx || !this.bgmBus || !this.bgmFilter) return;
    const now = this.ctx.currentTime;
    const targetGain = this.computeBusGain();
    const targetCutoff =
      this.scene === 'pause' ? 760 : this.scene === 'title' ? 9200 : 16500;

    if (now >= this.duckUntilTime || this.muted || !this.enabled) {
      this.bgmBus.gain.cancelScheduledValues(now);
      this.bgmBus.gain.setTargetAtTime(targetGain, now, 0.08);
    }
    this.bgmFilter.frequency.cancelScheduledValues(now);
    this.bgmFilter.frequency.setTargetAtTime(targetCutoff, now, 0.1);
  }

  private syncSpaceParams(): void {
    if (
      !this.ctx ||
      !this.echoSend ||
      !this.echoDelayL ||
      !this.echoDelayR ||
      !this.echoFeedback ||
      !this.echoFilter
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    const isEthereal = Boolean(this.song.etherealSpace);
    // Safe dual-tap stereo hall tail (2 * fb < 0.52 guarantees lush airy decay with zero buildup!)
    this.echoSend.gain.setTargetAtTime(isEthereal ? 0.34 : 0.14, now, 0.08);
    this.echoDelayL.delayTime.setTargetAtTime(isEthereal ? 0.34 : 0.20, now, 0.08);
    this.echoDelayR.delayTime.setTargetAtTime(isEthereal ? 0.51 : 0.30, now, 0.08);
    this.echoFeedback.gain.setTargetAtTime(isEthereal ? 0.24 : 0.10, now, 0.08);
    this.echoFilter.frequency.setTargetAtTime(isEthereal ? 2700 : 3400, now, 0.08);
  }

  tick(): void {
    if (!this.ctx || !this.bgmBus || this.ctx.state !== 'running') return;
    if (this.muted || !this.enabled) {
      this.nextNoteTime = this.ctx.currentTime + 0.06;
      return;
    }

    const song = this.song;
    const stepDur = 60 / song.bpm / 4;
    const lookahead = 0.13;

    if (this.nextNoteTime < this.ctx.currentTime - 0.25) {
      this.nextNoteTime = this.ctx.currentTime + 0.05;
    }

    while (this.nextNoteTime < this.ctx.currentTime + lookahead) {
      this.scheduleStep(song, this.stepIndex, this.nextNoteTime, stepDur);
      this.nextNoteTime += stepDur;
      this.stepIndex = (this.stepIndex + 1) % song.steps;
    }
  }

  private scheduleStep(song: BgmSong, step: number, time: number, stepDur: number): void {
    const isTitle = this.scene === 'title';
    const isFlow = this.scene === 'flow';
    // Per-song 16th-note micro-swing (default +7% for bouncy cute tracks; 0 for crisp straight 16th piano flow!)
    const swingAmount = song.swing ?? 0.07;
    const swingOffset = step % 2 === 1 ? stepDur * swingAmount : 0;
    const tNote = time + swingOffset;
    const barAccent = step % 16 === 0 ? 1.06 : step % 4 === 0 ? 1.02 : 0.98;

    // Track 1: Main Lead (+ sparkling octave shimmer during FLOW!)
    const leadEv = song.lead[step];
    if (leadEv) {
      const vol = song.volumes.lead * (leadEv.vel ?? 1) * barAccent;
      this.playVoice(
        song.voices.lead,
        midiToFreq(leadEv.midi),
        tNote,
        leadEv.dur * stepDur,
        vol,
        this.trackPans.lead,
        true
      );
      if (isFlow && step % 4 === 0 && leadEv.midi <= 84) {
        this.playVoice(
          song.flowShimmerVoice ?? 'glockenspiel',
          midiToFreq(leadEv.midi + 12),
          tNote,
          leadEv.dur * stepDur * 0.85,
          vol * 0.34,
          this.trackPans.counter,
          true
        );
      }
    }

    // Track 2: Duet Harmony
    const harmEv = song.harmony[step];
    if (harmEv) {
      this.playVoice(
        song.voices.harmony,
        midiToFreq(harmEv.midi),
        tNote,
        harmEv.dur * stepDur,
        song.volumes.harmony * (harmEv.vel ?? 1) * (isTitle ? 0.72 : 1.0),
        this.trackPans.harmony,
        true
      );
    }

    // Track 3: Playful Cheeky Call-and-Response Counter-Riff
    const counterEv = song.counter[step];
    if (counterEv && !isTitle) {
      this.playVoice(
        song.voices.counter,
        midiToFreq(counterEv.midi),
        tNote,
        counterEv.dur * stepDur,
        song.volumes.counter * (counterEv.vel ?? 1) * (isFlow ? 1.15 : 1.0),
        this.trackPans.counter,
        true
      );
    }

    // Track 4: Sparkling 16th-Note Broken-Chord Arpeggio
    const arpEv = song.arp[step];
    if (arpEv) {
      this.playVoice(
        song.voices.arp,
        midiToFreq(arpEv.midi),
        tNote,
        arpEv.dur * stepDur,
        song.volumes.arp * (arpEv.vel ?? 1) * (isTitle ? 0.8 : isFlow ? 1.12 : 1.0),
        this.trackPans.arp,
        true
      );
    }

    // Track 5: Rhythmic Chord Comping / Off-Beat Plucks
    const chordEv = song.chords[step];
    if (chordEv && (!isTitle || step % 4 === 0)) {
      const perNote =
        (song.volumes.chords * (chordEv.vel ?? 1) * (isTitle ? 0.55 : 1.0)) /
        Math.sqrt(chordEv.notes.length);
      const chordEcho =
        Boolean(song.etherealSpace) ||
        song.voices.chords === 'grandPiano' ||
        song.voices.chords === 'pianoArp';
      for (const m of chordEv.notes) {
        this.playVoice(
          song.voices.chords,
          midiToFreq(m),
          tNote,
          chordEv.dur * stepDur,
          perNote,
          this.trackPans.chords,
          chordEcho
        );
      }
    }

    // Track 6: Warm Sustained Harmonic Air Pad / Ethereal Strings
    const padEv = song.pad[step];
    if (padEv) {
      const perNote = (song.volumes.pad * (padEv.vel ?? 1)) / Math.sqrt(padEv.notes.length);
      const padEcho = Boolean(song.etherealSpace);
      for (const m of padEv.notes) {
        this.playVoice(
          song.voices.pad,
          midiToFreq(m),
          time,
          padEv.dur * stepDur,
          perNote,
          this.trackPans.pad,
          padEcho
        );
      }
    }

    // Track 7: Plump Bouncy Bassline
    const bassEv = song.bass[step];
    if (bassEv) {
      this.playVoice(
        song.voices.bass,
        midiToFreq(bassEv.midi),
        tNote,
        bassEv.dur * stepDur,
        song.volumes.bass * (bassEv.vel ?? 1) * (isTitle ? 0.78 : 1.0),
        this.trackPans.bass,
        false
      );
    }

    // Track 8: Crisp Cute Percussion Kit
    const drumHits = song.drums[step];
    if (drumHits) {
      for (const hit of drumHits) {
        if (!hit) continue;
        if (isTitle && hit !== 'T' && hit !== 'W' && hit !== 'B') continue;
        this.playDrum(
          hit,
          hit === 'K' || hit === 'S' ? time : tNote,
          song.volumes.drums * (isTitle ? 0.45 : isFlow ? 1.12 : 1.0),
          this.trackPans.drums
        );
      }
    }
  }

  private playVoice(
    voice: SynthVoice,
    freq: number,
    time: number,
    dur: number,
    vol: number,
    dest: AudioNode,
    sendEcho: boolean
  ): void {
    const ctx = this.ctx;
    if (!ctx || vol <= 0.0005) return;

    const safeDur = Math.max(0.05, dur);

    if (voice === 'grandPiano' || voice === 'pianoArp') {
      // Intimate Ethereal Felt Grand Piano (warm triple-string bloom + soft felt hammer + long sustain tail)
      const isArp = voice === 'pianoArp';
      const bodyTri = ctx.createOscillator();
      const strSaw = ctx.createOscillator();
      const overSine = ctx.createOscillator();
      const sawGain = ctx.createGain();
      const overGain = ctx.createGain();
      const lpf = ctx.createBiquadFilter();
      const g = ctx.createGain();

      // Gentle unison detune + delicate crystalline 2nd-harmonic shimmer
      bodyTri.type = 'triangle';
      strSaw.type = 'sawtooth';
      overSine.type = 'sine';
      bodyTri.frequency.setValueAtTime(freq * (isArp ? 0.9993 : 0.999), time);
      strSaw.frequency.setValueAtTime(freq * (isArp ? 1.0007 : 1.001), time);
      overSine.frequency.setValueAtTime(freq * 2.0012, time);

      // Long singing sustain-pedal decay for misty liquid continuity
      const pitchFactor = Math.max(0.66, Math.min(1.48, 1.32 - Math.log2(Math.max(110, freq) / 220) * 0.22));
      const tail = Math.max(isArp ? 0.58 : 0.72, safeDur * (isArp ? 2.6 : 1.95)) * pitchFactor;

      // Softer, warmer felt-piano harmonic balance (less brittle buzz, more singing roundness)
      sawGain.gain.setValueAtTime(isArp ? 0.16 : 0.24, time);
      sawGain.gain.exponentialRampToValueAtTime(0.035, time + Math.min(0.45, tail * 0.6));

      overGain.gain.setValueAtTime(isArp ? 0.22 : 0.30, time);
      overGain.gain.exponentialRampToValueAtTime(0.001, time + Math.min(isArp ? 0.22 : 0.34, tail * 0.55));

      // Silky felt-hammer lowpass sweep (airy bell attack -> warm wistful body)
      lpf.type = 'lowpass';
      lpf.Q.value = 0.65;
      const brightPeak = Math.min(isArp ? 4200 : 5400, freq * (isArp ? 4.4 : 5.4));
      const warmSettle = Math.min(isArp ? 1550 : 2100, Math.max(540, freq * (isArp ? 1.65 : 1.95)));
      lpf.frequency.setValueAtTime(brightPeak, time);
      lpf.frequency.exponentialRampToValueAtTime(warmSettle, time + Math.min(0.36, tail * 0.42));

      // Gentle felt touch -> liquid bloom -> long ethereal fade
      const peakVol = vol * (isArp ? 1.06 : 1.2);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(peakVol, time + (isArp ? 0.009 : 0.007));
      g.gain.exponentialRampToValueAtTime(peakVol * (isArp ? 0.58 : 0.66), time + 0.105);
      g.gain.exponentialRampToValueAtTime(0.0001, time + tail);

      bodyTri.connect(lpf);
      strSaw.connect(sawGain).connect(lpf);
      overSine.connect(overGain).connect(lpf);
      lpf.connect(g).connect(dest);
      if (sendEcho && this.echoSend) g.connect(this.echoSend);

      // Whisper-soft felt hammer puff on lead notes
      if (this.noiseBuffer && !isArp) {
        const hammer = ctx.createBufferSource();
        hammer.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = Math.min(2600, Math.max(900, freq * 2.4));
        bp.Q.value = 1.2;
        const hg = ctx.createGain();
        hg.gain.setValueAtTime(vol * 0.09, time);
        hg.gain.exponentialRampToValueAtTime(0.0001, time + 0.018);
        hammer.connect(bp).connect(hg).connect(dest);
        hammer.start(time, 0.08, 0.022);
      }

      bodyTri.start(time);
      strSaw.start(time);
      overSine.start(time);
      bodyTri.stop(time + tail + 0.04);
      strSaw.stop(time + tail + 0.04);
      overSine.stop(time + Math.min(0.38, tail) + 0.03);
      return;
    }

    if (voice === 'glassHarp') {
      // Ethereal Crystal Glass Harp / Singing Bowl (pure liquid sine + crystalline partials + gentle bloom)
      const fund = ctx.createOscillator();
      const p3 = ctx.createOscillator();
      const p5 = ctx.createOscillator();
      const p3G = ctx.createGain();
      const p5G = ctx.createGain();
      const g = ctx.createGain();

      fund.type = 'sine';
      p3.type = 'sine';
      p5.type = 'sine';
      fund.frequency.setValueAtTime(freq, time);
      p3.frequency.setValueAtTime(freq * 2.998, time);
      p5.frequency.setValueAtTime(freq * 4.992, time);

      const tail = Math.max(0.85, safeDur * 2.15);
      if (safeDur >= 0.25) {
        const lfo = ctx.createOscillator();
        const lfoG = ctx.createGain();
        lfo.frequency.value = 4.2;
        lfoG.gain.value = freq * 0.0024;
        lfo.connect(lfoG).connect(fund.frequency);
        lfo.start(time + 0.08);
        lfo.stop(time + tail + 0.06);
      }

      p3G.gain.setValueAtTime(0.18, time);
      p3G.gain.exponentialRampToValueAtTime(0.001, time + Math.min(0.45, tail * 0.55));
      p5G.gain.setValueAtTime(0.075, time);
      p5G.gain.exponentialRampToValueAtTime(0.001, time + Math.min(0.18, tail * 0.3));

      const atk = Math.min(0.055, safeDur * 0.22);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol * 1.05, time + atk);
      g.gain.exponentialRampToValueAtTime(vol * 0.52, time + Math.max(atk + 0.05, safeDur * 0.72));
      g.gain.exponentialRampToValueAtTime(0.0001, time + tail);

      fund.connect(g);
      p3.connect(p3G).connect(g);
      p5.connect(p5G).connect(g);
      g.connect(dest);
      if (sendEcho && this.echoSend) g.connect(this.echoSend);

      fund.start(time);
      p3.start(time);
      p5.start(time);
      fund.stop(time + tail + 0.04);
      p3.stop(time + Math.min(0.5, tail) + 0.03);
      p5.stop(time + Math.min(0.22, tail) + 0.02);
      return;
    }

    if (voice === 'mistFlute') {
      // Ethereal Breathy Flute / Shakuhachi (airy wind-chiff onset + lyrical triangle/sine + slow vibrato)
      const osc = ctx.createOscillator();
      const over = ctx.createOscillator();
      const overG = ctx.createGain();
      const lpf = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc.type = 'triangle';
      over.type = 'sine';
      osc.frequency.setValueAtTime(freq * 0.992, time);
      osc.frequency.exponentialRampToValueAtTime(freq, time + 0.038);
      over.frequency.setValueAtTime(freq * 2.0, time);
      overG.gain.value = 0.22;

      const tail = safeDur + 0.24;
      if (safeDur >= 0.22) {
        const lfo = ctx.createOscillator();
        const lfoG = ctx.createGain();
        lfo.frequency.value = 4.9;
        lfoG.gain.value = freq * 0.0046;
        lfo.connect(lfoG).connect(osc.frequency);
        lfo.start(time + 0.12);
        lfo.stop(time + tail + 0.04);
      }

      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(Math.min(4400, freq * 3.6), time);
      lpf.frequency.exponentialRampToValueAtTime(Math.min(2600, freq * 2.2), time + tail);

      const atk = Math.min(0.055, safeDur * 0.22);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol * 1.1, time + atk);
      g.gain.exponentialRampToValueAtTime(vol * 0.72, time + Math.max(atk + 0.04, safeDur * 0.8));
      g.gain.exponentialRampToValueAtTime(0.0001, time + tail);

      osc.connect(lpf);
      over.connect(overG).connect(lpf);
      lpf.connect(g).connect(dest);
      if (sendEcho && this.echoSend) g.connect(this.echoSend);

      // Soft breathy wind chiff at note onset
      if (this.noiseBuffer) {
        const breath = ctx.createBufferSource();
        breath.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = Math.min(3400, Math.max(900, freq * 2.3));
        bp.Q.value = 2.4;
        const bg = ctx.createGain();
        bg.gain.setValueAtTime(0.0001, time);
        bg.gain.linearRampToValueAtTime(vol * 0.24, time + 0.025);
        bg.gain.exponentialRampToValueAtTime(0.0001, time + 0.11);
        breath.connect(bp).connect(bg).connect(dest);
        if (sendEcho && this.echoSend) bg.connect(this.echoSend);
        breath.start(time, 0.22, 0.13);
      }

      osc.start(time);
      over.start(time);
      osc.stop(time + tail + 0.04);
      over.stop(time + tail + 0.04);
      return;
    }

    if (voice === 'etherealKoto') {
      // Poignant Twilight Koto / Guzheng (graceful pitch-bend pluck + warm woody silk resonance)
      const str = ctx.createOscillator();
      const body = ctx.createOscillator();
      const over = ctx.createOscillator();
      const bodyG = ctx.createGain();
      const overG = ctx.createGain();
      const lpf = ctx.createBiquadFilter();
      const g = ctx.createGain();

      str.type = 'sawtooth';
      body.type = 'triangle';
      over.type = 'sine';
      // Signature East-Asian koto string-pluck micro-bend
      str.frequency.setValueAtTime(freq * 1.015, time);
      str.frequency.exponentialRampToValueAtTime(freq, time + 0.026);
      body.frequency.setValueAtTime(freq, time);
      over.frequency.setValueAtTime(freq * 2.002, time);

      const tail = Math.max(0.68, safeDur * 1.85);
      bodyG.gain.value = 0.72;
      overG.gain.setValueAtTime(0.28, time);
      overG.gain.exponentialRampToValueAtTime(0.001, time + Math.min(0.26, tail * 0.45));

      lpf.type = 'lowpass';
      lpf.Q.value = 1.1;
      lpf.frequency.setValueAtTime(Math.min(6200, freq * 6.4), time);
      lpf.frequency.exponentialRampToValueAtTime(Math.min(1850, Math.max(620, freq * 1.85)), time + Math.min(0.28, tail * 0.4));

      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol * 1.08, time + 0.004);
      g.gain.exponentialRampToValueAtTime(vol * 0.52, time + 0.09);
      g.gain.exponentialRampToValueAtTime(0.0001, time + tail);

      str.connect(lpf);
      body.connect(bodyG).connect(lpf);
      over.connect(overG).connect(lpf);
      lpf.connect(g).connect(dest);
      if (sendEcho && this.echoSend) g.connect(this.echoSend);

      str.start(time);
      body.start(time);
      over.start(time);
      str.stop(time + tail + 0.04);
      body.stop(time + tail + 0.04);
      over.stop(time + Math.min(0.3, tail) + 0.03);
      return;
    }

    if (voice === 'soloViolin') {
      // Expressive Melancholic Solo Violin / Lyric Bowed Strings (bow swell + resonant singing body + vibrato)
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const body = ctx.createOscillator();
      const o2G = ctx.createGain();
      const bodyG = ctx.createGain();
      const lpf = ctx.createBiquadFilter();
      const g = ctx.createGain();

      o1.type = 'sawtooth';
      o2.type = 'sawtooth';
      body.type = 'triangle';
      o1.frequency.setValueAtTime(freq * 0.9988, time);
      o2.frequency.setValueAtTime(freq * 1.0014, time);
      body.frequency.setValueAtTime(freq, time);
      o2G.gain.value = 0.42;
      bodyG.gain.value = 0.65;

      const tail = safeDur + 0.28;
      if (safeDur >= 0.24) {
        const lfo = ctx.createOscillator();
        const lfoG = ctx.createGain();
        lfo.frequency.value = 5.3;
        lfoG.gain.value = freq * 0.0052;
        lfo.connect(lfoG).connect(o1.frequency);
        lfo.connect(lfoG).connect(o2.frequency);
        lfo.start(time + 0.13);
        lfo.stop(time + tail + 0.04);
      }

      lpf.type = 'lowpass';
      lpf.Q.value = 1.25;
      lpf.frequency.setValueAtTime(Math.min(2200, freq * 2.4), time);
      lpf.frequency.linearRampToValueAtTime(Math.min(3600, freq * 4.2), time + Math.min(0.18, safeDur * 0.35));
      lpf.frequency.exponentialRampToValueAtTime(Math.min(1800, Math.max(700, freq * 2.0)), time + tail);

      const atk = Math.min(0.085, safeDur * 0.26);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol * 0.88, time + atk);
      g.gain.setValueAtTime(vol * 0.78, time + Math.max(atk + 0.03, safeDur * 0.78));
      g.gain.exponentialRampToValueAtTime(0.0001, time + tail);

      o1.connect(lpf);
      o2.connect(o2G).connect(lpf);
      body.connect(bodyG).connect(lpf);
      lpf.connect(g).connect(dest);
      if (sendEcho && this.echoSend) g.connect(this.echoSend);

      o1.start(time);
      o2.start(time);
      body.start(time);
      o1.stop(time + tail + 0.05);
      o2.stop(time + tail + 0.05);
      body.stop(time + tail + 0.05);
      return;
    }

    if (voice === 'celestialHarp' || voice === 'harpArp') {
      // Luminous Concert Celestial Harp (velvety finger-pluck + luminous overtone bloom + floating tail)
      const isArp = voice === 'harpArp';
      const fund = ctx.createOscillator();
      const over = ctx.createOscillator();
      const sheen = ctx.createOscillator();
      const overG = ctx.createGain();
      const sheenG = ctx.createGain();
      const lpf = ctx.createBiquadFilter();
      const g = ctx.createGain();

      fund.type = 'triangle';
      over.type = 'sine';
      sheen.type = 'sawtooth';
      fund.frequency.setValueAtTime(freq, time);
      over.frequency.setValueAtTime(freq * 2.0, time);
      sheen.frequency.setValueAtTime(freq * 1.0006, time);

      const tail = Math.max(isArp ? 0.65 : 0.92, safeDur * (isArp ? 2.8 : 2.2));
      overG.gain.setValueAtTime(isArp ? 0.30 : 0.38, time);
      overG.gain.exponentialRampToValueAtTime(0.001, time + Math.min(0.28, tail * 0.45));
      sheenG.gain.setValueAtTime(isArp ? 0.11 : 0.16, time);
      sheenG.gain.exponentialRampToValueAtTime(0.015, time + Math.min(0.22, tail * 0.4));

      lpf.type = 'lowpass';
      lpf.Q.value = 0.6;
      lpf.frequency.setValueAtTime(Math.min(5200, freq * (isArp ? 4.8 : 5.6)), time);
      lpf.frequency.exponentialRampToValueAtTime(Math.min(1800, Math.max(600, freq * 1.7)), time + Math.min(0.32, tail * 0.42));

      const peak = vol * (isArp ? 1.04 : 1.16);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(peak, time + 0.005);
      g.gain.exponentialRampToValueAtTime(peak * 0.56, time + 0.095);
      g.gain.exponentialRampToValueAtTime(0.0001, time + tail);

      fund.connect(lpf);
      over.connect(overG).connect(lpf);
      sheen.connect(sheenG).connect(lpf);
      lpf.connect(g).connect(dest);
      if (sendEcho && this.echoSend) g.connect(this.echoSend);

      fund.start(time);
      over.start(time);
      sheen.start(time);
      fund.stop(time + tail + 0.04);
      over.stop(time + Math.min(0.32, tail) + 0.03);
      sheen.stop(time + tail + 0.04);
      return;
    }

    if (voice === 'silkStrings') {
      // Misty ethereal minor string ensemble + delicate high-octave glass halo
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const halo = ctx.createOscillator();
      const haloG = ctx.createGain();
      const lpf = ctx.createBiquadFilter();
      const g = ctx.createGain();

      o1.type = 'triangle';
      o2.type = 'sawtooth';
      halo.type = 'sine';
      o1.frequency.setValueAtTime(freq * 0.9978, time);
      o2.frequency.setValueAtTime(freq * 1.0024, time);
      halo.frequency.setValueAtTime(freq * 2.0, time);

      const sawMix = ctx.createGain();
      sawMix.gain.value = 0.38;
      haloG.gain.value = 0.22;

      lpf.type = 'lowpass';
      lpf.Q.value = 0.7;
      lpf.frequency.setValueAtTime(980, time);
      lpf.frequency.linearRampToValueAtTime(1750, time + Math.min(0.95, safeDur * 0.55));
      lpf.frequency.exponentialRampToValueAtTime(920, time + safeDur + 0.28);

      const attack = Math.min(0.45, safeDur * 0.28);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol * 0.82, time + attack);
      g.gain.setValueAtTime(vol * 0.72, time + Math.max(attack + 0.04, safeDur * 0.76));
      g.gain.exponentialRampToValueAtTime(0.0001, time + safeDur + 0.36);

      o1.connect(lpf);
      o2.connect(sawMix).connect(lpf);
      halo.connect(haloG).connect(lpf);
      lpf.connect(g).connect(dest);
      if (sendEcho && this.echoSend) g.connect(this.echoSend);

      o1.start(time);
      o2.start(time);
      halo.start(time);
      o1.stop(time + safeDur + 0.4);
      o2.stop(time + safeDur + 0.4);
      halo.stop(time + safeDur + 0.4);
      return;
    }

    if (voice === 'deepBass') {
      // Warm cello-like deep sub-bass cushion (smooth, singing, never harsh or arcade-bouncy)
      const sub = ctx.createOscillator();
      const body = ctx.createOscillator();
      const bodyG = ctx.createGain();
      const lpf = ctx.createBiquadFilter();
      const g = ctx.createGain();

      sub.type = 'sine';
      body.type = 'triangle';
      sub.frequency.setValueAtTime(freq, time);
      body.frequency.setValueAtTime(freq * 1.001, time);
      bodyG.gain.value = 0.42;

      lpf.type = 'lowpass';
      lpf.Q.value = 0.7;
      lpf.frequency.setValueAtTime(520, time);
      lpf.frequency.exponentialRampToValueAtTime(210, time + Math.min(0.32, safeDur * 0.85));

      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol * 1.18, time + 0.022);
      g.gain.exponentialRampToValueAtTime(vol * 0.74, time + safeDur * 0.72);
      g.gain.exponentialRampToValueAtTime(0.0001, time + safeDur + 0.12);

      sub.connect(lpf);
      body.connect(bodyG).connect(lpf);
      lpf.connect(g).connect(dest);

      sub.start(time);
      body.start(time);
      sub.stop(time + safeDur + 0.15);
      body.stop(time + safeDur + 0.15);
      return;
    }

    if (voice === 'cuteLead') {
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const lpf = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc.type = 'square';
      sub.type = 'triangle';
      osc.frequency.setValueAtTime(freq * 0.985, time);
      osc.frequency.exponentialRampToValueAtTime(freq, time + 0.02);
      sub.frequency.setValueAtTime(freq, time);

      if (safeDur >= 0.24) {
        const lfo = ctx.createOscillator();
        const lfoG = ctx.createGain();
        lfo.frequency.value = 5.8;
        lfoG.gain.value = freq * 0.0055;
        lfo.connect(lfoG).connect(osc.frequency);
        lfo.start(time + 0.08);
        lfo.stop(time + safeDur + 0.08);
      }

      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(Math.min(5400, freq * 5.2), time);
      lpf.frequency.exponentialRampToValueAtTime(Math.min(2600, freq * 2.8), time + safeDur);

      const subGain = ctx.createGain();
      subGain.gain.value = 0.58;

      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol, time + 0.011);
      g.gain.exponentialRampToValueAtTime(vol * 0.58, time + safeDur * 0.65);
      g.gain.exponentialRampToValueAtTime(0.0001, time + safeDur + 0.06);

      osc.connect(lpf);
      sub.connect(subGain).connect(lpf);
      lpf.connect(g).connect(dest);
      if (sendEcho && this.echoSend) g.connect(this.echoSend);

      osc.start(time);
      sub.start(time);
      osc.stop(time + safeDur + 0.08);
      sub.stop(time + safeDur + 0.08);
      return;
    }

    if (voice === 'bellCelesta' || voice === 'glockenspiel') {
      const isGlock = voice === 'glockenspiel';
      const osc = ctx.createOscillator();
      const over = ctx.createOscillator();
      const overG = ctx.createGain();
      const g = ctx.createGain();

      osc.type = 'sine';
      over.type = 'sine';
      osc.frequency.setValueAtTime(freq, time);
      over.frequency.setValueAtTime(freq * (isGlock ? 2.756 : 3.0), time);
      overG.gain.setValueAtTime(isGlock ? 0.30 : 0.22, time);
      overG.gain.exponentialRampToValueAtTime(0.001, time + Math.min(0.14, safeDur));

      const tail = Math.max(isGlock ? 0.28 : 0.22, safeDur * 1.35);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol * (isGlock ? 1.05 : 1.0), time + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, time + tail);

      osc.connect(g);
      over.connect(overG).connect(g);
      g.connect(dest);
      if (sendEcho && this.echoSend) g.connect(this.echoSend);

      osc.start(time);
      over.start(time);
      osc.stop(time + tail + 0.03);
      over.stop(time + Math.min(0.16, tail) + 0.02);
      return;
    }

    if (voice === 'marimba' || voice === 'pizzicato') {
      const isPizz = voice === 'pizzicato';
      const osc = ctx.createOscillator();
      const over = ctx.createOscillator();
      const overG = ctx.createGain();
      const g = ctx.createGain();

      osc.type = isPizz ? 'triangle' : 'sine';
      over.type = 'triangle';
      osc.frequency.setValueAtTime(freq, time);
      over.frequency.setValueAtTime(freq * (isPizz ? 2.0 : 4.0), time);
      overG.gain.setValueAtTime(isPizz ? 0.28 : 0.18, time);
      overG.gain.exponentialRampToValueAtTime(0.001, time + 0.04);

      const decay = Math.min(0.28, Math.max(0.11, safeDur * 0.95));
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol * 1.12, time + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, time + decay);

      osc.connect(g);
      over.connect(overG).connect(g);
      g.connect(dest);
      if (sendEcho && this.echoSend) g.connect(this.echoSend);

      osc.start(time);
      over.start(time);
      osc.stop(time + decay + 0.02);
      over.stop(time + 0.05);
      return;
    }

    if (voice === 'flute') {
      const osc = ctx.createOscillator();
      const lpf = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, time);
      // Warm expressive delayed flute vibrato on sustained notes!
      if (safeDur >= 0.22) {
        const lfo = ctx.createOscillator();
        const lfoG = ctx.createGain();
        lfo.frequency.value = 5.4;
        lfoG.gain.value = freq * 0.0048;
        lfo.connect(lfoG).connect(osc.frequency);
        lfo.start(time + 0.07);
        lfo.stop(time + safeDur + 0.08);
      }
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(Math.min(4800, freq * 3.8), time);

      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol, time + 0.026);
      g.gain.exponentialRampToValueAtTime(vol * 0.72, time + safeDur * 0.8);
      g.gain.exponentialRampToValueAtTime(0.0001, time + safeDur + 0.07);

      osc.connect(lpf).connect(g).connect(dest);
      if (sendEcho && this.echoSend) g.connect(this.echoSend);

      osc.start(time);
      osc.stop(time + safeDur + 0.09);
      return;
    }

    if (voice === 'kotoPluck') {
      const osc = ctx.createOscillator();
      const lpf = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq * 1.012, time);
      osc.frequency.exponentialRampToValueAtTime(freq, time + 0.018);

      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(Math.min(6200, freq * 7.5), time);
      lpf.frequency.exponentialRampToValueAtTime(Math.min(1800, freq * 2.2), time + 0.16);

      const decay = Math.max(0.18, safeDur * 1.15);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol * 1.02, time + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, time + decay);

      osc.connect(lpf).connect(g).connect(dest);
      if (sendEcho && this.echoSend) g.connect(this.echoSend);

      osc.start(time);
      osc.stop(time + decay + 0.02);
      return;
    }

    if (voice === 'chipBrass') {
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const lpf = ctx.createBiquadFilter();
      const g = ctx.createGain();

      o1.type = 'sawtooth';
      o2.type = 'square';
      o1.frequency.setValueAtTime(freq * 1.003, time);
      o2.frequency.setValueAtTime(freq * 0.997, time);

      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(Math.min(5600, freq * 5.8), time);
      lpf.frequency.exponentialRampToValueAtTime(Math.min(2500, freq * 2.8), time + safeDur);

      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol * 0.74, time + 0.01);
      g.gain.exponentialRampToValueAtTime(vol * 0.46, time + safeDur * 0.75);
      g.gain.exponentialRampToValueAtTime(0.0001, time + safeDur + 0.05);

      o1.connect(lpf);
      o2.connect(lpf);
      lpf.connect(g).connect(dest);
      if (sendEcho && this.echoSend) g.connect(this.echoSend);

      o1.start(time);
      o2.start(time);
      o1.stop(time + safeDur + 0.07);
      o2.stop(time + safeDur + 0.07);
      return;
    }

    if (voice === 'brightPad') {
      // Silky warm dual-detuned string/organ harmonic cushion (Track 6!)
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const lpf = ctx.createBiquadFilter();
      const g = ctx.createGain();

      o1.type = 'triangle';
      o2.type = 'sine';
      o1.frequency.setValueAtTime(freq * 1.002, time);
      o2.frequency.setValueAtTime(freq * 0.998, time);

      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(1650, time);

      const attack = Math.min(0.28, safeDur * 0.25);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol, time + attack);
      g.gain.setValueAtTime(vol * 0.85, time + Math.max(attack + 0.02, safeDur * 0.75));
      g.gain.exponentialRampToValueAtTime(0.0001, time + safeDur + 0.14);

      o1.connect(lpf);
      o2.connect(lpf);
      lpf.connect(g).connect(dest);

      o1.start(time);
      o2.start(time);
      o1.stop(time + safeDur + 0.18);
      o2.stop(time + safeDur + 0.18);
      return;
    }

    // bouncyBass: Plump joyful triangle bass!
    const osc = ctx.createOscillator();
    const lpf = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(760, time);
    lpf.frequency.exponentialRampToValueAtTime(340, time + safeDur);

    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol * 1.25, time + 0.008);
    g.gain.exponentialRampToValueAtTime(vol * 0.65, time + safeDur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, time + safeDur + 0.04);

    osc.connect(lpf).connect(g).connect(dest);
    osc.start(time);
    osc.stop(time + safeDur + 0.06);
  }

  private playDrum(hit: DrumHit, time: number, vol: number, dest: AudioNode): void {
    const ctx = this.ctx;
    if (!ctx || vol <= 0.0005) return;

    if (hit === 'K') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, time);
      osc.frequency.exponentialRampToValueAtTime(48, time + 0.085);
      g.gain.setValueAtTime(vol * 1.25, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.11);
      osc.connect(g).connect(dest);
      osc.start(time);
      osc.stop(time + 0.12);
    } else if (hit === 'S') {
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, time);
      osc.frequency.exponentialRampToValueAtTime(135, time + 0.055);
      og.gain.setValueAtTime(vol * 0.68, time);
      og.gain.exponentialRampToValueAtTime(0.0001, time + 0.07);
      osc.connect(og).connect(dest);
      osc.start(time);
      osc.stop(time + 0.08);

      if (this.noiseBuffer) {
        const n = ctx.createBufferSource();
        n.buffer = this.noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.value = 3400;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(vol * 0.56, time);
        ng.gain.exponentialRampToValueAtTime(0.0001, time + 0.08);
        n.connect(hp).connect(ng).connect(dest);
        n.start(time, 0.12, 0.09);
      }
    } else if (hit === 'H' || hit === 'O') {
      if (!this.noiseBuffer) return;
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 7800;
      const ng = ctx.createGain();
      const dur = hit === 'O' ? 0.13 : 0.038;
      ng.gain.setValueAtTime(vol * (hit === 'O' ? 0.35 : 0.27), time);
      ng.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      n.connect(hp).connect(ng).connect(dest);
      n.start(time, 0.3, dur + 0.02);
    } else if (hit === 'W') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(860, time);
      osc.frequency.exponentialRampToValueAtTime(690, time + 0.032);
      g.gain.setValueAtTime(vol * 0.62, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.042);
      osc.connect(g).connect(dest);
      osc.start(time);
      osc.stop(time + 0.05);
    } else if (hit === 'T') {
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const g = ctx.createGain();
      o1.type = 'sine';
      o2.type = 'sine';
      o1.frequency.setValueAtTime(2637, time);
      o2.frequency.setValueAtTime(3951, time);
      g.gain.setValueAtTime(vol * 0.22, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);
      o1.connect(g);
      o2.connect(g);
      g.connect(dest);
      o1.start(time);
      o2.start(time);
      o1.stop(time + 0.24);
      o2.stop(time + 0.24);
    } else if (hit === 'B') {
      // Sparkling festive sleigh-bell jingle shimmer!
      const freqs = [3135, 3951, 4698];
      freqs.forEach((f, idx) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(f, time + idx * 0.008);
        g.gain.setValueAtTime(vol * 0.14, time + idx * 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, time + 0.11);
        o.connect(g).connect(dest);
        o.start(time + idx * 0.008);
        o.stop(time + 0.13);
      });
    } else if (hit === 'C') {
      if (!this.noiseBuffer) return;
      for (const offset of [0, 0.014]) {
        const n = ctx.createBufferSource();
        n.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 2100;
        bp.Q.value = 1.6;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(vol * 0.42, time + offset);
        ng.gain.exponentialRampToValueAtTime(0.0001, time + offset + 0.055);
        n.connect(bp).connect(ng).connect(dest);
        n.start(time + offset, 0.45, 0.07);
      }
    } else if (hit === 'X') {
      // Shimmering crash cymbal accent for section lifts (Bar 1 / Bar 9)
      if (!this.noiseBuffer) return;
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 5400;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(vol * 0.42, time);
      ng.gain.exponentialRampToValueAtTime(0.0001, time + 0.56);
      n.connect(hp).connect(ng).connect(dest);
      n.start(time, 0.15, 0.6);
    }
  }
}
