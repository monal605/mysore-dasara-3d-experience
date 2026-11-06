import type { SceneId } from '../scenes/shared';

/**
 * Generated soundscape: every sound is synthesised with Web Audio (no recordings).
 * One-shot sounds and rhythm loops can be placed in the world with a panner, and the listener
 * follows the player, so a drum on your left is heard on your left and fades with distance.
 */
type Vec = [number, number, number];
type Loop = { pos: Vec; pattern: number[]; freq: number; step: number; timer: number };

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private wind: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private crowd: GainNode | null = null;
  private crickets: GainNode | null = null;
  private fire: GainNode | null = null;
  private drone: GainNode | null = null;
  private enabled = true;
  private volume = 0.6;
  private loops = new Map<string, Loop>();
  private ambience: { scene: SceneId; night: boolean } = { scene: 'palace', night: true };

  /** Must be called from a user gesture; browsers block audio before one. */
  unlock() {
    if (!this.ctx) this.build();
    void this.ctx?.resume();
  }

  private build() {
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.enabled ? this.volume : 0;
    const limiter = ctx.createDynamicsCompressor();
    this.master.connect(limiter);
    limiter.connect(ctx.destination);
    const length = ctx.sampleRate * 3;
    this.noise = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;

    const layer = (type: BiquadFilterType, freq: number, q: number) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.master!);
      src.start();
      return { gain, filter };
    };
    const wind = layer('lowpass', 420, 0.6);
    this.wind = wind.gain;
    this.windFilter = wind.filter;
    this.crowd = layer('bandpass', 950, 0.7).gain;
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.21;
    lfoGain.gain.value = 0.012;
    lfo.connect(lfoGain).connect(this.crowd.gain);
    lfo.start();
    this.fire = layer('highpass', 1800, 0.4).gain;

    // Tanpura-like drone, so the world never falls completely silent.
    this.drone = ctx.createGain();
    this.drone.gain.value = 0;
    this.drone.connect(this.master);
    [110, 164.81, 220].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = i === 0 ? 'triangle' : 'sine';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = [0.5, 0.25, 0.18][i];
      o.connect(g).connect(this.drone!);
      o.start();
    });

    // Crickets: a high tone gated by a fast oscillator.
    this.crickets = ctx.createGain();
    this.crickets.gain.value = 0;
    this.crickets.connect(this.master);
    const chirp = ctx.createOscillator();
    chirp.frequency.value = 4300;
    const am = ctx.createGain();
    am.gain.value = 0.3;
    const gate = ctx.createOscillator();
    gate.type = 'square';
    gate.frequency.value = 17;
    const gateGain = ctx.createGain();
    gateGain.gain.value = 0.3;
    gate.connect(gateGain).connect(am.gain);
    chirp.connect(am).connect(this.crickets);
    chirp.start();
    gate.start();
    this.applyAmbience();
  }

  setOutput(enabled: boolean, volume: number) {
    this.enabled = enabled;
    this.volume = volume;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(enabled ? volume : 0, this.ctx.currentTime, 0.1);
  }

  setAmbience(scene: SceneId, night: boolean) {
    this.ambience = { scene, night };
    this.applyAmbience();
  }

  private applyAmbience() {
    const { ctx } = this;
    if (!ctx || !this.wind) return;
    const { scene, night } = this.ambience;
    const t = ctx.currentTime;
    const indoors = scene === 'durbar';
    const busy = scene === 'savari' || scene === 'exhibition' || scene === 'parade';
    this.wind.gain.setTargetAtTime(indoors ? 0.004 : scene === 'chamundi' ? 0.06 : 0.018, t, 1);
    this.crowd!.gain.setTargetAtTime(busy ? 0.05 : 0, t, 1);
    this.crickets!.gain.setTargetAtTime(night && !indoors && !busy ? 0.012 : 0, t, 1);
    this.fire!.gain.setTargetAtTime(scene === 'parade' ? 0.006 : 0, t, 1);
    this.drone!.gain.setTargetAtTime(indoors ? 0.05 : 0.022, t, 1);
  }

  /** Wind rises with speed while flying. */
  setWindSpeed(speed: number) {
    if (!this.ctx || !this.wind || !this.windFilter) return;
    if (speed <= 0) return this.applyAmbience();
    const t = this.ctx.currentTime;
    this.wind.gain.setTargetAtTime(0.02 + speed * 0.006, t, 0.4);
    this.windFilter.frequency.setTargetAtTime(420 + speed * 90, t, 0.4);
  }

  updateListener(p: { x: number; y: number; z: number }, f: { x: number; y: number; z: number }) {
    const l = this.ctx?.listener;
    if (!l || !this.ctx) return;
    if (l.positionX) {
      const t = this.ctx.currentTime;
      l.positionX.setTargetAtTime(p.x, t, 0.02);
      l.positionY.setTargetAtTime(p.y, t, 0.02);
      l.positionZ.setTargetAtTime(p.z, t, 0.02);
      l.forwardX.setTargetAtTime(f.x, t, 0.02);
      l.forwardY.setTargetAtTime(f.y, t, 0.02);
      l.forwardZ.setTargetAtTime(f.z, t, 0.02);
    } else {
      l.setPosition(p.x, p.y, p.z);
      l.setOrientation(f.x, f.y, f.z, 0, 1, 0);
    }
  }

  private out(pos?: Vec) {
    if (!this.ctx || !this.master) return null;
    if (!pos) return this.master as AudioNode;
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = 3;
    p.rolloffFactor = 1.2;
    p.positionX.value = pos[0];
    p.positionY.value = pos[1];
    p.positionZ.value = pos[2];
    p.connect(this.master);
    return p;
  }

  private burst(freq: number, type: BiquadFilterType, dur: number, level: number, pos?: Vec, q = 1) {
    const { ctx, noise } = this;
    const dest = this.out(pos);
    if (!ctx || !noise || !dest) return;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(dest);
    src.start(t, Math.random() * 2);
    src.stop(t + dur + 0.02);
  }

  private tone(freq: number, dur: number, level: number, type: OscillatorType, pos?: Vec, endFreq?: number) {
    const { ctx } = this;
    const dest = this.out(pos);
    if (!ctx || !dest) return;
    const o = ctx.createOscillator();
    o.type = type;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  footstep(surface: 'stone' | 'earth' | 'grass') {
    const f = surface === 'stone' ? 1500 : surface === 'earth' ? 620 : 380;
    this.burst(f * (0.9 + Math.random() * 0.2), 'bandpass', surface === 'stone' ? 0.09 : 0.14, surface === 'stone' ? 0.1 : 0.14, undefined, 0.8);
  }
  click(pos?: Vec) { this.burst(3200, 'bandpass', 0.05, 0.5, pos, 2); this.tone(180, 0.05, 0.3, 'square', pos); }
  drum(freq: number, pos?: Vec, level = 0.7) { this.tone(freq, 0.32, level, 'sine', pos, freq * 0.55); this.burst(1400, 'lowpass', 0.05, level * 0.5, pos); }
  bell(pos?: Vec) { [523, 1047, 1570, 2350, 3140].forEach((f, i) => this.tone(f, 3.6 - i * 0.5, 0.26 / (i + 1), 'sine', pos)); }
  splash(pos?: Vec) { this.burst(1800, 'bandpass', 0.7, 0.4, pos, 0.5); }
  ignite(pos?: Vec) { this.burst(900, 'lowpass', 0.55, 0.35, pos); }
  whoosh() { this.burst(700, 'bandpass', 0.8, 0.22, undefined, 0.5); }
  launch(pos?: Vec) { this.tone(240, 0.7, 0.22, 'sawtooth', pos, 1100); }
  boom(pos?: Vec) { this.tone(70, 1.1, 0.9, 'sine', pos, 30); this.burst(2400, 'lowpass', 0.9, 0.5, pos); }
  trumpet(pos?: Vec) { [370, 554, 740].forEach((f) => this.tone(f, 1.0, 0.16, 'sawtooth', pos, f * 1.28)); }
  cheer() { this.burst(1250, 'bandpass', 1.8, 0.24, undefined, 0.6); }
  chime(step: number, pos?: Vec) { const f = 392 * Math.pow(2, [0, 2, 4, 7, 9, 12, 14, 16, 19][step % 9] / 12); this.tone(f, 2.2, 0.26, 'sine', pos); this.tone(f * 2, 1.4, 0.08, 'sine', pos); }

  /** Starts, moves or (with null) stops a repeating rhythm in the world. */
  setLoop(id: string, pos: Vec | null, pattern: number[] = [1, 0, 1, 1, 0, 1, 0, 1], freq = 150, step = 190) {
    const existing = this.loops.get(id);
    if (!pos) {
      if (existing) { window.clearInterval(existing.timer); this.loops.delete(id); }
      return;
    }
    if (existing) { existing.pos = pos; return; }
    const loop: Loop = { pos, pattern, freq, step, timer: 0 };
    let i = 0;
    loop.timer = window.setInterval(() => {
      const hit = loop.pattern[i++ % loop.pattern.length];
      if (hit && this.ctx && this.ctx.state === 'running') this.drum(loop.freq * (i % 4 === 1 ? 1 : 1.3), loop.pos, 0.45);
    }, step);
    this.loops.set(id, loop);
  }
}

export const sound = new SoundEngine();
