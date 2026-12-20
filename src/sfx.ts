/**
 * Starborn's sound (20/12/2026): every sound is synthesised with Web Audio nodes, so there are no audio files
 * and next to no bundle weight. Kept free of three.js so the phone's Settings screen can import it cheaply.
 *
 * - Soft wooden clicks on buttons (one delegated listener, installed from main.ts).
 * - A shimmering chime for gems that climbs a pentatonic step on quick consecutive pick-ups.
 * - A warm coin and bell chime when a shop trade goes through.
 * - Filtered-noise footsteps and a whoosh for portals (called from the 3D walk).
 * - A quiet breeze and distant wave wash during 3D walks, faded in and paused when the app is in the background.
 *
 * Browsers only allow audio after a tap, so nothing is created until the first pointerdown. Where there is no
 * AudioContext (tests, old WebViews) every call quietly does nothing.
 */
export const SOUND_KEY = "starborn.sound.v1";
export interface SoundPrefs { on: boolean; volume: number }
export const SOUND_DEFAULT: SoundPrefs = { on: true, volume: 0.6 };
interface PrefStore { getItem(k: string): string | null; setItem(k: string, v: string): void }

function prefStore(): PrefStore | undefined {
  try { return typeof localStorage === "undefined" ? undefined : localStorage; } catch { return undefined; }
}

export function loadSound(store: PrefStore | undefined = prefStore()): SoundPrefs {
  try {
    const raw = JSON.parse(store?.getItem(SOUND_KEY) ?? "null") as Partial<SoundPrefs> | null;
    if (!raw || typeof raw !== "object") return { ...SOUND_DEFAULT };
    const volume = typeof raw.volume === "number" && Number.isFinite(raw.volume) ? Math.min(1, Math.max(0, raw.volume)) : SOUND_DEFAULT.volume;
    return { on: raw.on !== false, volume };
  } catch { return { ...SOUND_DEFAULT }; }
}

export function saveSound(prefs: SoundPrefs, store: PrefStore | undefined = prefStore()): void {
  try { store?.setItem(SOUND_KEY, JSON.stringify(prefs)); } catch { /* private mode: keep the default */ }
  prefs_ = prefs;
  applyVolume();
}

/** Pentatonic steps for the gem chime: each pick-up within GEM_STREAK_MS of the last climbs one, up to the top. */
export const GEM_STEPS = [0, 2, 4, 7, 9, 12, 14];
export const GEM_STREAK_MS = 4000;
export function nextGemStep(step: number, sinceLast: number): number {
  return sinceLast <= GEM_STREAK_MS ? Math.min(step + 1, GEM_STEPS.length - 1) : 0;
}

let prefs_: SoundPrefs | undefined;
let ctx: AudioContext | undefined;
let master: GainNode | undefined;
let noise: AudioBuffer | undefined;
let gemStep = 0, gemAt = -Infinity;

function prefs(): SoundPrefs { return (prefs_ ??= loadSound()); }
function level(): number { const p = prefs(); return p.on ? p.volume : 0; }

function applyVolume(): void {
  if (!ctx || !master) return;
  master.gain.setTargetAtTime(level(), ctx.currentTime, 0.05);
}

/** The shared context, or undefined before the first tap, with sound off, or where Web Audio is missing. */
function audio(): AudioContext | undefined {
  if (!ctx || !master || level() === 0 || ctx.state !== "running") return undefined;
  return ctx;
}

function unlock(): void {
  try {
    if (!ctx) {
      const Ctor = (globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
        ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = level();
      master.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended" && !document.hidden) void ctx.resume().catch(() => undefined);
  } catch { ctx = undefined; master = undefined; }
}

/** One short envelope: rises in `attack` seconds to `peak`, then dies away over `decay`. */
function envelope(c: AudioContext, at: number, peak: number, attack: number, decay: number): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  g.connect(master!);
  return g;
}

function tone(c: AudioContext, freq: number, at: number, peak: number, decay: number, type: OscillatorType = "sine"): void {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  o.connect(envelope(c, at, peak, 0.006, decay));
  o.start(at);
  o.stop(at + decay + 0.05);
}

function burst(c: AudioContext, at: number, peak: number, decay: number, filter: BiquadFilterType, freq: number, q = 1): AudioBufferSourceNode {
  const s = c.createBufferSource();
  s.buffer = noise!;
  s.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = c.createBiquadFilter();
  f.type = filter;
  f.frequency.value = freq;
  f.Q.value = q;
  s.connect(f).connect(envelope(c, at, peak, 0.004, decay));
  s.start(at, Math.random() * 0.5);
  s.stop(at + decay + 0.05);
  return s;
}

function play(fn: (c: AudioContext, now: number) => void): void {
  const c = audio();
  if (!c) return;
  try { fn(c, c.currentTime + 0.005); } catch { /* a sound is never worth an error */ }
}

/** A soft wooden/parchment click for HUD buttons. */
export function sfxTap(): void {
  play((c, t) => {
    burst(c, t, 0.16, 0.035, "bandpass", 1900 + Math.random() * 300, 1.4);
    tone(c, 520 + Math.random() * 40, t, 0.08, 0.05, "triangle");
  });
}

/** A shimmering harmonic chime for a gem or crystal, a little higher on each quick consecutive pick-up. */
export function sfxGem(): void {
  const now = typeof performance === "undefined" ? Date.now() : performance.now();
  gemStep = nextGemStep(gemStep, now - gemAt);
  gemAt = now;
  play((c, t) => {
    const f = 880 * 2 ** (GEM_STEPS[gemStep] / 12);
    tone(c, f, t, 0.16, 1.3);
    tone(c, f * 2, t + 0.01, 0.07, 0.9);
    tone(c, f * 3.01, t + 0.02, 0.035, 0.6);
    tone(c, f * 1.5, t + 0.09, 0.08, 1.1);
  });
}

/** A warm coin clink and bell when a shop trade goes through. */
export function sfxCoin(): void {
  play((c, t) => {
    tone(c, 1568, t, 0.1, 0.25, "triangle");
    tone(c, 2093, t + 0.07, 0.1, 0.35, "triangle");
    // Bell partials (inharmonic 2.76 ratio) give the warm ring under the clink.
    tone(c, 659, t + 0.07, 0.12, 1.2);
    tone(c, 659 * 2.76, t + 0.07, 0.03, 0.7);
  });
}

/** A bright rising three-note chime with a bell shimmer for cheering a Starling on. */
export function sfxCheer(): void {
  play((c, t) => {
    [784, 988, 1175].forEach((f, i) => tone(c, f, t + i * 0.075, 0.11, 0.55, "triangle"));
    tone(c, 1568, t + 0.22, 0.06, 1.1);
    tone(c, 1568 * 2.76, t + 0.22, 0.015, 0.6);
  });
}

/** One soft footstep: low-passed noise, varied a touch each time so a walk never sounds like a metronome. */
export function sfxStep(): void {
  play((c, t) => burst(c, t, 0.07 + Math.random() * 0.03, 0.07, "lowpass", 520 + Math.random() * 260, 0.7));
}

/** A gentle whoosh for jumps and portals: noise through a band-pass that sweeps up and back down. */
export function sfxWhoosh(): void {
  play((c, t) => {
    const s = c.createBufferSource();
    s.buffer = noise!;
    const f = c.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 1.1;
    f.frequency.setValueAtTime(280, t);
    f.frequency.exponentialRampToValueAtTime(1500, t + 0.3);
    f.frequency.exponentialRampToValueAtTime(380, t + 0.75);
    s.connect(f).connect(envelope(c, t, 0.22, 0.25, 0.5));
    s.start(t);
    s.stop(t + 0.85);
  });
}

/** A soft camera shutter for Photo Mode: two quick paper-soft clicks with a tiny wind-on whirr between. */
export function sfxShutter(): void {
  play((c, t) => {
    burst(c, t, 0.2, 0.03, "highpass", 2400, 0.8);
    burst(c, t + 0.012, 0.09, 0.05, "bandpass", 900, 1.2);
    burst(c, t + 0.09, 0.14, 0.035, "highpass", 1800, 0.8);
    burst(c, t + 0.15, 0.035, 0.18, "bandpass", 3200, 4);
  });
}

let bed: { stop(): void; weather(rain: number, wind: number): void } | undefined;
let wantBed = false;
let rainLevel = 0, windLevel = .5;
/** Weather in the ambient bed (skyCycle.ts): 0..1 soft rain hiss, and the breeze (0.5 = as before). Eases over 2 s. */
export function ambientWeather(rain: number, wind: number): void {
  rainLevel = Math.min(1, Math.max(0, rain));
  windLevel = Math.min(1, Math.max(0, wind));
  try { bed?.weather(rainLevel, windLevel); } catch { /* a sound is never worth an error */ }
}
/** Starts the breeze and wave wash (fades in over 3 s). Safe to call more than once. */
export function ambientStart(): void {
  wantBed = true;
  if (bed) return;
  const c = audio();
  if (!c) {
    // The very first tap may still be waking the context: start once it is running.
    if (ctx && ctx.state !== "running" && level() > 0 && !document.hidden) void ctx.resume().then(() => { if (wantBed) ambientStart(); }).catch(() => undefined);
    return;
  }
  try {
    const t = c.currentTime;
    const out = c.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.5, t + 3);
    out.connect(master!);
    const parts: AudioScheduledSourceNode[] = [];
    /** One looping noise layer, filtered, whose loudness drifts with a slow LFO. */
    const layer = (freq: number, base: number, swing: number, rate: number, type: BiquadFilterType = "lowpass", level = 1) => {
      const s = c.createBufferSource();
      s.buffer = noise!;
      s.loop = true;
      s.playbackRate.value = 0.5;
      const f = c.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      const v = c.createGain();
      v.gain.value = level;
      const g = c.createGain();
      g.gain.value = base;
      const lfo = c.createOscillator();
      lfo.frequency.value = rate;
      const depth = c.createGain();
      depth.gain.value = swing;
      lfo.connect(depth).connect(g.gain);
      s.connect(f).connect(v).connect(g).connect(out);
      s.start(t, Math.random());
      lfo.start(t);
      parts.push(s, lfo);
      return { filter: f, level: v };
    };
    const breeze = layer(380, 0.05, 0.03, 0.07); // the breeze: low, slow swells
    layer(700, 0.035, 0.035, 0.11); // distant waves: a wash that rolls in and out every ~9 s
    // Soft drizzle: a high, gentle hiss with a slow patter swell. Silent until the weather asks for it.
    const drizzle = layer(2600, 0.04, 0.012, 0.3, "bandpass", 0);
    const weather = (rain: number, wind: number) => {
      const now = c.currentTime;
      drizzle.level.gain.setTargetAtTime(rain, now, 0.7);
      // A stronger breeze opens the filter (brighter, gustier); a still night closes it. 0.5 = the old 380 Hz.
      breeze.filter.frequency.setTargetAtTime(220 + wind * 320, now, 0.7);
    };
    weather(rainLevel, windLevel);
    bed = {
      weather,
      stop() {
        const now = c.currentTime;
        out.gain.cancelScheduledValues(now);
        out.gain.setValueAtTime(Math.max(out.gain.value, 0.0001), now);
        out.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
        for (const p of parts) p.stop(now + 0.9);
      },
    };
  } catch { bed = undefined; }
}

/** Fades the ambient bed out. */
export function ambientStop(): void {
  wantBed = false;
  try { bed?.stop(); } catch { /* already gone */ }
  bed = undefined;
}

let installed = false;
/** Unlocks audio on the first tap, clicks for buttons, and pauses everything while the app is in the background. */
export function installSfx(): void {
  if (installed || typeof document === "undefined") return;
  installed = true;
  document.addEventListener("pointerdown", unlock, { capture: true, passive: true });
  document.addEventListener("keydown", unlock, { capture: true, passive: true });
  document.addEventListener("click", (e) => {
    const target = e.target instanceof Element ? e.target.closest("button, summary, [role='button'], [role='tab']") : null;
    if (!target || (target as HTMLButtonElement).disabled || target.closest("[data-sfx='none'], .isl-bazaar-buy")) return;
    sfxTap();
  }, { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => {
    if (!ctx) return;
    if (document.hidden) void ctx.suspend().catch(() => undefined);
    else void ctx.resume().catch(() => undefined);
  });
}
