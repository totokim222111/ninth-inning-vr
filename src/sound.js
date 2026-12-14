// Recordings, authors and license links are in assets/audio/CREDITS.txt.
const clips = {
  hit: 'hit.wav', hitHeavy: 'hit-heavy.wav', hitMishit: 'hit-mishit.wav',
  glove: 'glove.wav', stands: 'stands.mp3', cheer: 'cheer.mp3', swell: 'cheer-swell.mp3',
  organ: 'organ.mp3', strike: 'strike.mp3', out: 'out.mp3', walk: 'walk.mp3'
};

const bounded = (value, low, high) => Math.max(low, Math.min(high, value));
const unit = value => bounded(Number.isFinite(value) ? value : 0, 0, 1);

// Pitch frequencies (Hz) for stadium organ fanfares & ballpark cheer chants.
const NOTE = {
  G3: 196.0, A3: 220.0, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0, C6: 1046.5
};

// Classic & lively ballpark cheer melodies: [noteHz, offsetSec, durSec, gain]
const CHANT_MELODIES = [
  // 1. Classic "Charge!" rally fanfare
  {
    notes: [
      [NOTE.G4, 0.00, 0.13, 0.24], [NOTE.C5, 0.14, 0.13, 0.25], [NOTE.E5, 0.28, 0.13, 0.26],
      [NOTE.G5, 0.42, 0.26, 0.30], [NOTE.E5, 0.72, 0.12, 0.24], [NOTE.G5, 0.86, 0.44, 0.34]
    ],
    claps: [1.38, 1.56, 1.74, 1.92],
    roarAt: 1.32,
    length: 2.3
  },
  // 2. Upbeat ballpark stadium chant (짝! 짝! 짝짝짝! 응원가 리듬)
  {
    notes: [
      [NOTE.C5, 0.00, 0.16, 0.23], [NOTE.E5, 0.18, 0.16, 0.24], [NOTE.G5, 0.36, 0.24, 0.28],
      [NOTE.E5, 0.64, 0.14, 0.22], [NOTE.G5, 0.80, 0.14, 0.25], [NOTE.A5, 0.96, 0.28, 0.28],
      [NOTE.G5, 1.28, 0.16, 0.24], [NOTE.E5, 1.46, 0.16, 0.22], [NOTE.D5, 1.64, 0.16, 0.22],
      [NOTE.C5, 1.82, 0.36, 0.28]
    ],
    claps: [0.00, 0.36, 0.64, 0.80, 0.96, 1.28, 1.64, 1.82, 1.98, 2.14],
    roarAt: 1.85,
    length: 2.6
  },
  // 3. Energetic brass rally anthem (안타/득점권 응원가)
  {
    notes: [
      [NOTE.D5, 0.00, 0.14, 0.23], [NOTE.D5, 0.16, 0.14, 0.23], [NOTE.E5, 0.32, 0.18, 0.25],
      [NOTE.G5, 0.52, 0.24, 0.28], [NOTE.E5, 0.80, 0.14, 0.24], [NOTE.D5, 0.96, 0.14, 0.22],
      [NOTE.E5, 1.12, 0.18, 0.25], [NOTE.G5, 1.32, 0.16, 0.27], [NOTE.A5, 1.50, 0.16, 0.28],
      [NOTE.C6, 1.68, 0.42, 0.32]
    ],
    claps: [0.00, 0.32, 0.52, 0.80, 1.12, 1.32, 1.50, 1.68],
    roarAt: 1.72,
    length: 2.4
  }
];

export function createSound() {
  const mix = { effects: 0.85, music: 0.35 };
  const buffers = new Map();
  const rawBytes = new Map();
  const rawPending = new Map();
  const layers = new Map();
  const PRELOAD_ORDER = ['glove', 'hit', 'hitHeavy', 'hitMishit', 'strike', 'out', 'walk', 'cheer', 'swell', 'stands', 'organ'];
  let ctx, effects, batBus, music, musicDuck, lobbyBus, lobbyFilter, lobbyDuck, paBus, reflections, noise, requests;
  let active = true;
  let disposed = false;
  let spoken, crowdVoice, swingVoice, standsGain, rainSource = null, rainGain = null, rainOn = false, crowdTime = -10, crowdStrength = 0, tension = 0;
  let chantTimer = null, chantIndex = 0, lastChantAt = -20;
  let lobbyMode = 'off', lobbyTimer = null, lobbyStep = 0, lobbyNextAt = 0, voiceDucked = false;

  // 16-bar Harbor Clubhouse Jazz-Pop Lounge BGM (92 BPM, F Major coastal twilight groove)
  const LOBBY_STEP_SEC = 60 / 92 / 2; // eighth-note step (~0.326s)
  const LOBBY_BARS = [
    // Section A: warm coastal ballpark lounge
    { bass: [174.61, 261.63], chord: [261.63, 329.63, 392.00, 440.00], lead: [698.46, 0, 659.25, 587.33, 523.25, 0, 440.00, 523.25] },
    { bass: [146.83, 220.00], chord: [220.00, 261.63, 329.63, 349.23], lead: [587.33, 0, 523.25, 440.00, 392.00, 0, 440.00, 0] },
    { bass: [116.54, 174.61], chord: [233.08, 293.66, 349.23, 440.00], lead: [587.33, 659.25, 698.46, 0, 659.25, 587.33, 523.25, 0] },
    { bass: [130.81, 196.00], chord: [233.08, 293.66, 349.23, 392.00], lead: [523.25, 0, 587.33, 0, 659.25, 0, 523.25, 0] },
    // Section A': uplifting harbor lift
    { bass: [110.00, 164.81], chord: [220.00, 261.63, 329.63, 392.00], lead: [659.25, 0, 698.46, 783.99, 659.25, 0, 523.25, 587.33] },
    { bass: [146.83, 220.00], chord: [220.00, 261.63, 329.63, 349.23], lead: [698.46, 0, 659.25, 587.33, 523.25, 0, 440.00, 0] },
    { bass: [196.00, 146.83], chord: [233.08, 293.66, 349.23, 440.00], lead: [587.33, 0, 523.25, 440.00, 466.16, 0, 523.25, 587.33] },
    { bass: [130.81, 196.00], chord: [233.08, 329.63, 392.00, 440.00], lead: [659.25, 0, 587.33, 523.25, 523.25, 0, 0, 0] },
    // Section B: golden-hour stadium theme
    { bass: [116.54, 174.61], chord: [233.08, 293.66, 349.23, 440.00], lead: [783.99, 0, 698.46, 659.25, 587.33, 0, 698.46, 0] },
    { bass: [130.81, 196.00], chord: [261.63, 329.63, 392.00, 440.00], lead: [783.99, 880.00, 783.99, 0, 659.25, 587.33, 523.25, 0] },
    { bass: [110.00, 164.81], chord: [220.00, 261.63, 329.63, 392.00], lead: [659.25, 0, 587.33, 523.25, 587.33, 0, 659.25, 0] },
    { bass: [146.83, 220.00], chord: [220.00, 261.63, 329.63, 349.23], lead: [523.25, 0, 440.00, 523.25, 587.33, 0, 0, 0] },
    // Turnaround: soft glide home
    { bass: [196.00, 146.83], chord: [233.08, 293.66, 349.23, 440.00], lead: [587.33, 0, 659.25, 587.33, 523.25, 0, 466.16, 0] },
    { bass: [110.00, 164.81], chord: [220.00, 261.63, 329.63, 392.00], lead: [523.25, 0, 587.33, 659.25, 523.25, 0, 440.00, 0] },
    { bass: [116.54, 174.61], chord: [233.08, 293.66, 349.23, 440.00], lead: [466.16, 0, 523.25, 587.33, 659.25, 0, 587.33, 0] },
    { bass: [130.81, 196.00], chord: [233.08, 293.66, 349.23, 392.00], lead: [523.25, 0, 0, 440.00, 523.25, 0, 0, 0] }
  ];

  function panner(position) {
    if (!ctx.createStereoPanner) return ctx.createGain();
    const node = ctx.createStereoPanner();
    node.pan.value = bounded(position, -1, 1);
    return node;
  }

  function buildGraph() {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -4.5;
    limiter.knee.value = 6;
    limiter.ratio.value = 10;
    limiter.attack.value = 0.0018;
    limiter.release.value = 0.12;
    const master = ctx.createGain();
    master.gain.value = 0.92;
    const ceiling = ctx.createWaveShaper();
    const ceilCurve = new Float32Array(1024);
    for (let i = 0; i < ceilCurve.length; i++) {
      const x = (i * 2) / (ceilCurve.length - 1) - 1;
      ceilCurve[i] = Math.tanh(x * 1.18) / Math.tanh(1.18) * 0.94;
    }
    ceiling.curve = ceilCurve;
    master.connect(ceiling).connect(limiter).connect(ctx.destination);

    effects = ctx.createGain();
    effects.gain.value = mix.effects;
    effects.connect(master);

    // High-impact dry wooden bat crack bus: broad midrange/wood presence + warm soft-saturation (NO metallic ping!)
    batBus = ctx.createGain();
    batBus.gain.value = 1.48;
    const batWoodEq = ctx.createBiquadFilter();
    batWoodEq.type = 'peaking';
    batWoodEq.frequency.value = 1350;
    batWoodEq.Q.value = 0.55;
    batWoodEq.gain.value = 5.5;
    const batBodyEq = ctx.createBiquadFilter();
    batBodyEq.type = 'peaking';
    batBodyEq.frequency.value = 210;
    batBodyEq.Q.value = 0.85;
    batBodyEq.gain.value = 4.5;
    const batShaper = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) {
      const x = (i * 2) / (curve.length - 1) - 1;
      curve[i] = Math.tanh(x * 2.2) / Math.tanh(2.2);
    }
    batShaper.curve = curve;
    batShaper.oversample = '2x';
    batBus.connect(batWoodEq).connect(batBodyEq).connect(batShaper).connect(effects);

    music = ctx.createGain();
    music.gain.value = mix.music;
    music.connect(master);

    musicDuck = ctx.createGain();
    musicDuck.connect(music);

    // Warm Lobby / Title / Clubhouse / Pause BGM bus with stereo ambience & automatic voice ducking
    lobbyBus = ctx.createGain();
    lobbyBus.gain.value = 0.0001;
    lobbyDuck = ctx.createGain();
    lobbyDuck.gain.value = 1;
    lobbyFilter = ctx.createBiquadFilter();
    lobbyFilter.type = 'lowpass';
    lobbyFilter.frequency.value = 2850;
    lobbyFilter.Q.value = 0.65;
    lobbyBus.connect(lobbyFilter).connect(lobbyDuck).connect(music);
    for (const [d, a, s] of [[0.24, 0.22, -0.45], [0.37, 0.16, 0.45]]) {
      const del = ctx.createDelay(0.5);
      del.delayTime.value = d;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1900;
      const g = ctx.createGain();
      g.gain.value = a;
      lobbyFilter.connect(del).connect(lp).connect(g).connect(panner(s)).connect(lobbyDuck);
    }

    // Stadium PA megaphone/organ bus (warm arena speaker coloration + slapback)
    paBus = ctx.createBiquadFilter();
    paBus.type = 'bandpass';
    paBus.frequency.value = 1280;
    paBus.Q.value = 0.52;
    const paOut = ctx.createGain();
    paOut.gain.value = 0.62;
    paBus.connect(paOut).connect(musicDuck);
    for (const [d, a, s] of [[0.095, 0.24, -0.5], [0.175, 0.16, 0.55]]) {
      const del = ctx.createDelay(0.24);
      del.delayTime.value = d;
      const g = ctx.createGain();
      g.gain.value = a;
      paOut.connect(del).connect(g).connect(panner(s)).connect(musicDuck);
    }

    // Open-air Harbor Field stadium wall reflections for crisp bat cracks & mitt pops
    reflections = ctx.createGain();
    for (const [delay, amplitude, side, freq] of [
      [0.068, 0.13, -0.58, 2800],
      [0.124, 0.095, 0.62, 2200],
      [0.198, 0.055, -0.25, 1650]
    ]) {
      const wall = ctx.createDelay(0.26);
      wall.delayTime.value = delay;
      const muffled = ctx.createBiquadFilter();
      muffled.type = 'lowpass';
      muffled.frequency.value = freq;
      const wet = ctx.createGain();
      wet.gain.value = amplitude;
      reflections.connect(wall).connect(muffled).connect(wet).connect(panner(side)).connect(effects);
    }

    noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.80), ctx.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }

  function clearChantTimer() {
    if (chantTimer) {
      clearTimeout(chantTimer);
      chantTimer = null;
    }
  }

  function clearLobbyTimer() {
    if (lobbyTimer) {
      clearInterval(lobbyTimer);
      lobbyTimer = null;
    }
  }

  function lobbyTone(hz, when, dur, gainLevel, pan = 0, kind = 'ep') {
    if (!ctx || !lobbyBus || gainLevel <= 0.0005 || hz <= 20) return;
    const env = ctx.createGain();
    const pos = panner(pan);
    const atk = kind === 'bass' ? 0.018 : kind === 'lead' ? 0.012 : 0.045;
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(gainLevel, when + atk);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0001, gainLevel * (kind === 'ep' ? 0.35 : 0.22)), when + dur * 0.68);
    env.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    env.connect(pos).connect(lobbyBus);

    const o1 = ctx.createOscillator();
    o1.type = kind === 'bass' ? 'sine' : kind === 'lead' ? 'triangle' : 'sine';
    o1.frequency.setValueAtTime(hz, when);
    o1.connect(env);
    o1.start(when);
    o1.stop(when + dur + 0.03);

    let o2 = null, g2 = null;
    if (kind !== 'bass') {
      o2 = ctx.createOscillator();
      o2.type = 'sine';
      o2.frequency.setValueAtTime(hz * 2, when);
      g2 = ctx.createGain();
      g2.gain.setValueAtTime(kind === 'lead' ? 0.24 : 0.14, when);
      g2.gain.exponentialRampToValueAtTime(0.001, when + Math.min(dur * 0.45, 0.32));
      o2.connect(g2).connect(env);
      o2.start(when);
      o2.stop(when + dur + 0.03);
    }
    o1.onended = () => {
      o1.disconnect();
      if (o2) o2.disconnect();
      if (g2) g2.disconnect();
      env.disconnect();
      pos.disconnect();
    };
  }

  function lobbyKick(when, gainLevel = 0.11) {
    if (!ctx || !lobbyBus) return;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(106, when);
    o.frequency.exponentialRampToValueAtTime(46, when + 0.11);
    const env = ctx.createGain();
    env.gain.setValueAtTime(gainLevel, when);
    env.gain.exponentialRampToValueAtTime(0.0001, when + 0.16);
    o.connect(env).connect(lobbyBus);
    o.onended = () => { o.disconnect(); env.disconnect(); };
    o.start(when);
    o.stop(when + 0.18);
  }

  function lobbyBrush(when, gainLevel = 0.022, pan = 0.18) {
    if (!ctx || !lobbyBus || !noise) return;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5200;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(gainLevel, when + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, when + 0.048);
    const pos = panner(pan);
    src.connect(hp).connect(env).connect(pos).connect(lobbyBus);
    src.onended = () => { src.disconnect(); hp.disconnect(); env.disconnect(); pos.disconnect(); };
    src.start(when, Math.random() * 0.25, 0.06);
  }

  function scheduleLobbyNotes() {
    if (!ctx || disposed || lobbyMode === 'off' || !mix.music || ctx.state !== 'running') return;
    const horizon = ctx.currentTime + 0.28;
    if (lobbyNextAt < ctx.currentTime - 0.1) lobbyNextAt = ctx.currentTime + 0.04;
    while (lobbyNextAt < horizon) {
      const barIdx = Math.floor(lobbyStep / 8) % LOBBY_BARS.length;
      const beat8 = lobbyStep % 8;
      const bar = LOBBY_BARS[barIdx];
      const t = lobbyNextAt;
      const isPause = lobbyMode === 'pause';

      // Warm electric piano chord voicing on downbeat (beat 1) and gentle comping on beat 3.5
      if (beat8 === 0) {
        bar.chord.forEach((hz, i) => {
          lobbyTone(hz, t + i * 0.016, LOBBY_STEP_SEC * 7.4, 0.056, -0.32 + i * 0.21, 'ep');
        });
      } else if (beat8 === 5 && !isPause) {
        bar.chord.slice(1).forEach((hz, i) => {
          lobbyTone(hz, t + i * 0.012, LOBBY_STEP_SEC * 2.5, 0.028, 0.26 - i * 0.18, 'ep');
        });
      }

      // Warm smooth bass pulse
      if (beat8 === 0) lobbyTone(bar.bass[0], t, LOBBY_STEP_SEC * 3.4, 0.115, 0, 'bass');
      else if (beat8 === 3) lobbyTone(bar.bass[1], t, LOBBY_STEP_SEC * 2.1, 0.082, 0, 'bass');
      else if (beat8 === 6) lobbyTone(bar.bass[0] * 1.122, t, LOBBY_STEP_SEC * 1.6, 0.068, 0, 'bass');

      // Lyrical bright Rhodes-bell motif (sparse & calm in pause mode)
      const leadHz = bar.lead[beat8];
      if (leadHz && (!isPause || beat8 % 2 === 0)) {
        lobbyTone(leadHz, t, LOBBY_STEP_SEC * 2.35, isPause ? 0.036 : 0.058, Math.sin(lobbyStep * 0.35) * 0.28, 'lead');
      }

      // Ultra-soft lounge brushed groove (disabled in pause for tranquil calm)
      if (!isPause) {
        if (beat8 === 0 || beat8 === 4) lobbyKick(t, beat8 === 0 ? 0.095 : 0.065);
        if (beat8 % 2 === 1) lobbyBrush(t, beat8 === 3 || beat8 === 7 ? 0.024 : 0.015, beat8 === 3 ? -0.22 : 0.22);
      }

      lobbyStep = (lobbyStep + 1) % (LOBBY_BARS.length * 8);
      lobbyNextAt += LOBBY_STEP_SEC;
    }
  }

  function syncLobbyMusic() {
    if (!ctx || disposed || !lobbyBus || !lobbyFilter) return;
    const now = ctx.currentTime;
    const wantOn = lobbyMode !== 'off' && mix.music > 0.005;
    if (wantOn && ctx.state === 'running') {
      const targetGain = lobbyMode === 'pause' ? 0.54 : 0.86;
      const targetCutoff = lobbyMode === 'pause' ? 1280 : 2950;
      lobbyBus.gain.setTargetAtTime(targetGain, now, 0.22);
      lobbyFilter.frequency.setTargetAtTime(targetCutoff, now, 0.22);
      if (!lobbyTimer) {
        lobbyNextAt = now + 0.04;
        scheduleLobbyNotes();
        lobbyTimer = setInterval(scheduleLobbyNotes, 110);
      }
    } else {
      lobbyBus.gain.setTargetAtTime(0.0001, now, 0.14);
      clearLobbyTimer();
    }
  }

  function setLobbyMusic(mode = 'off') {
    const next = mode === 'pause' ? 'pause' : mode === 'lobby' || mode === 'title' ? 'lobby' : 'off';
    if (lobbyMode === next && (next === 'off' || lobbyTimer)) return;
    lobbyMode = next;
    syncLobbyMusic();
  }

  function setVoiceDuck(on) {
    voiceDucked = !!on;
    if (!ctx || disposed || !lobbyDuck) return;
    const now = ctx.currentTime;
    lobbyDuck.gain.setTargetAtTime(voiceDucked ? 0.26 : 1.0, now, voiceDucked ? 0.08 : 0.26);
  }

  function scheduleAmbientChant(delayMs = 15000) {
    clearChantTimer();
    if (!active || disposed || !ctx || !mix.music) return;
    chantTimer = setTimeout(() => {
      chantTimer = null;
      if (!active || disposed || !ctx || ctx.state !== 'running' || !mix.music) return;
      const now = ctx.currentTime;
      if (now - lastChantAt > 12) {
        const idx = tension >= 0.45 ? 0 : (chantIndex++ % CHANT_MELODIES.length);
        playStadiumChant(idx, 0.72 + tension * 0.28);
      }
      scheduleAmbientChant(16000 + Math.random() * 11000);
    }, delayMs);
  }

  function stopLayer(name) {
    const source = layers.get(name);
    if (!source) return;
    layers.delete(name);
    try { source.stop(); } catch {}
  }

  function startLayer(name, delay = 0) {
    const isOrgan = name === 'organ';
    if (!active || !(isOrgan ? mix.music : mix.effects)) {
      stopLayer(name);
      return;
    }
    if (!buffers.has(name) || layers.has(name) || !ctx) return;
    const src = ctx.createBufferSource();
    const level = ctx.createGain();
    level.gain.value = isOrgan ? 0.42 : 0.26 + tension * 0.22;
    if (!isOrgan) standsGain = level;
    src.buffer = buffers.get(name);
    src.loop = !isOrgan;
    if (!isOrgan && src.buffer.duration > 0.5) {
      // Bypass MP3 encoder priming/padding frames so ambience loops clicklessly.
      src.loopStart = 0.04;
      src.loopEnd = src.buffer.duration - 0.04;
    }
    src.connect(level).connect(isOrgan ? musicDuck : effects);
    layers.set(name, src);
    src.onended = () => {
      if (standsGain === level) standsGain = null;
      src.disconnect();
      level.disconnect();
      if (layers.get(name) !== src) return;
      layers.delete(name);
      if (isOrgan && !disposed) startLayer(name, 26);
    };
    src.start(ctx.currentTime + delay);
  }

  function syncRainLayer() {
    if (!ctx || disposed || !effects || !noise) return;
    const want = active && rainOn && mix.effects > 0.01 && ctx.state === 'running';
    if (want) {
      if (!rainSource) {
        const src = ctx.createBufferSource();
        src.buffer = noise;
        src.loop = true;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1850;
        bp.Q.value = 0.42;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 4200;
        const g = ctx.createGain();
        g.gain.value = 0.0001;
        src.connect(bp).connect(lp).connect(g).connect(effects);
        src.start(ctx.currentTime);
        rainSource = src;
        rainGain = g;
      }
      rainGain.gain.setTargetAtTime(0.085, ctx.currentTime, 0.35);
    } else if (rainSource && rainGain) {
      const src = rainSource, g = rainGain;
      rainSource = null; rainGain = null;
      try {
        g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.22);
        src.stop(ctx.currentTime + 0.65);
      } catch {}
    }
  }

  function setRain(on) {
    rainOn = !!on;
    syncRainLayer();
  }

  function syncLayers() {
    if (!ctx || disposed) return;
    startLayer('stands');
    startLayer('organ');
    if (active && mix.music) {
      if (!chantTimer) scheduleAmbientChant(9000);
    } else {
      clearChantTimer();
    }
    syncRainLayer();
    syncLobbyMusic();
  }

  async function fetchRawClip(name, filename) {
    if (disposed) return null;
    if (buffers.has(name)) return null;
    if (rawBytes.has(name)) return rawBytes.get(name);
    if (rawPending.has(name)) return rawPending.get(name);
    if (typeof fetch !== 'function') return null;
    if (!requests && typeof AbortController === 'function') requests = new AbortController();
    const job = (async () => {
      try {
        const path = new URL('../assets/audio/' + filename, import.meta.url);
        const response = await fetch(path, requests ? { signal: requests.signal } : undefined);
        if (!response.ok) throw new Error(String(response.status));
        const bytes = await response.arrayBuffer();
        if (disposed) return null;
        rawBytes.set(name, bytes);
        return bytes;
      } catch (error) {
        if (!disposed) console.warn('Audio file ' + filename + ' could not be fetched.', error);
        return null;
      } finally {
        rawPending.delete(name);
      }
    })();
    rawPending.set(name, job);
    return job;
  }

  function preload() {
    if (disposed || typeof fetch !== 'function') return;
    if (!requests && typeof AbortController === 'function') requests = new AbortController();
    const seen = new Set();
    for (const name of [...PRELOAD_ORDER, ...Object.keys(clips)]) {
      if (seen.has(name) || !clips[name]) continue;
      seen.add(name);
      void fetchRawClip(name, clips[name]);
    }
  }

  async function loadClip(name, filename) {
    try {
      if (buffers.has(name)) return;
      const bytes = await fetchRawClip(name, filename);
      if (disposed || !bytes || !ctx) return;
      // This context owns the only decode. Release the preload cache before
      // handing off its ArrayBuffer instead of retaining a second full copy.
      rawBytes.delete(name);
      const buffer = await ctx.decodeAudioData(bytes);
      if (disposed) return;
      buffers.set(name, buffer);
      if (name === 'stands' || name === 'organ') startLayer(name);
    } catch (error) {
      if (!disposed) console.warn('Audio file ' + filename + ' could not be decoded or loaded.', error);
    }
  }

  function unlock() {
    if (disposed) return Promise.resolve(false);
    if (!ctx) {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Audio) return Promise.resolve(false);
      try {
        ctx = new Audio({ latencyHint: 'interactive' });
        buildGraph();
      } catch {
        return Promise.resolve(false);
      }
      if (!requests && typeof AbortController === 'function') requests = new AbortController();
      const seen = new Set();
      for (const name of [...PRELOAD_ORDER, ...Object.keys(clips)]) {
        if (seen.has(name) || !clips[name]) continue;
        seen.add(name);
        void loadClip(name, clips[name]);
      }
    }
    if (ctx.state === 'running') {
      syncLayers();
      return Promise.resolve(true);
    }
    return ctx.resume().then(() => { syncLayers(); return true; }, () => false);
  }

  function setMix(values = {}) {
    for (const [key, bus] of [['effects', effects], ['music', music]]) {
      if (!Number.isFinite(values[key])) continue;
      mix[key] = unit(values[key]);
      if (bus && !disposed) bus.gain.setTargetAtTime(mix[key], ctx.currentTime, 0.024);
    }
    syncLayers();
  }

  function setActive(value) {
    active = !!value;
    syncLayers();
  }

  function setTension(value) {
    tension = unit(value);
    if (standsGain && ctx && !disposed) {
      standsGain.gain.setTargetAtTime(0.26 + tension * 0.22, ctx.currentTime, 0.35);
    }
  }

  function dipMusic(hold = 1.25) {
    const gain = musicDuck.gain;
    const t = ctx.currentTime;
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(t);
    else gain.cancelScheduledValues(t);
    gain.setTargetAtTime(0.16, t, 0.022);
    gain.setTargetAtTime(1, t + hold, 0.52);
  }

  function sample(name, options) {
    const buffer = buffers.get(name);
    if (!buffer) return null;
    const { volume, pan = 0, rate = 1, delay = 0, cutoff, echo, duration = buffer.duration, dest = effects } = options;
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    const panNode = panner(pan);
    const filter = cutoff ? ctx.createBiquadFilter() : null;
    const t = ctx.currentTime + delay;
    const length = Math.min(duration, buffer.duration) / rate;
    src.buffer = buffer;
    src.playbackRate.value = rate;
    if (filter) {
      filter.type = 'lowpass';
      filter.frequency.value = cutoff;
      filter.Q.value = 0.7;
      src.connect(filter).connect(gain);
    } else src.connect(gain);
    gain.connect(panNode).connect(dest);
    if (echo) gain.connect(reflections);
    gain.gain.value = volume;
    if (duration < buffer.duration) {
      gain.gain.setValueAtTime(volume, t + Math.max(length * 0.45, length - 0.85));
      gain.gain.linearRampToValueAtTime(0, t + length);
    }
    src.onended = () => {
      src.disconnect();
      if (filter) filter.disconnect();
      gain.disconnect();
      panNode.disconnect();
    };
    src.start(t, 0, Math.min(duration, buffer.duration));
    return src;
  }

  function resonance(hz, endHz, decay, volume, pan, type = 'sine', delay = 0) {
    if (volume <= 0.001) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    const env = ctx.createGain();
    const position = panner(pan);
    osc.frequency.setValueAtTime(Math.max(20, hz), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endHz), t + decay);
    env.gain.setValueAtTime(volume, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    osc.connect(env).connect(position).connect(effects);
    osc.onended = () => { osc.disconnect(); env.disconnect(); position.disconnect(); };
    osc.start(t);
    osc.stop(t + decay + 0.005);
  }

  function air(startHz, endHz, duration, volume, pan, attack = 0.26, trackSwing = false, q = 0.78, delay = 0, echo = false) {
    if (volume <= 0.001) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = q;
    band.frequency.setValueAtTime(Math.max(60, startHz), t);
    band.frequency.exponentialRampToValueAtTime(Math.max(60, endHz), t + duration);
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0.0001, t);
    envelope.gain.linearRampToValueAtTime(volume, t + duration * attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    const position = panner(pan);
    src.connect(band).connect(envelope).connect(position).connect(effects);
    if (echo) envelope.connect(reflections);
    if (trackSwing) swingVoice = { gain: envelope, src };
    src.onended = () => {
      if (swingVoice?.src === src) swingVoice = null;
      src.disconnect(); band.disconnect(); envelope.disconnect(); position.disconnect();
    };
    src.start(t, Math.random() * 0.22, duration + 0.01);
  }

  // Tight wooden barrel modal knock (authentic maple/ash bat acoustic ping)
  function woodMode(freq, decay, volume, pan, echo = false) {
    if (volume <= 0.001) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.86, t + decay);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = 2.6;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(volume, t + 0.0018);
    env.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    const pos = panner(pan);
    osc.connect(bp).connect(env).connect(pos).connect(effects);
    if (echo) env.connect(reflections);
    osc.onended = () => { osc.disconnect(); bp.disconnect(); env.disconnect(); pos.disconnect(); };
    osc.start(t);
    osc.stop(t + decay + 0.008);
  }

  // Stadium Hammond/pipe organ note routed through arena PA bus (music channel)
  function organNote(hz, delay, duration, gainLevel, targetBus = paBus) {
    if (!ctx || !targetBus || gainLevel <= 0.001) return;
    const t = ctx.currentTime + delay;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(gainLevel, t + 0.014);
    env.gain.setValueAtTime(gainLevel * 0.88, t + Math.max(0.02, duration - 0.04));
    env.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    env.connect(targetBus);
    // Warm drawbar harmonics: 8' fundamental + 4' octave + 2-2/3' fifth
    const oscs = [[1, 0.56, 'triangle'], [2, 0.30, 'sawtooth'], [3, 0.14, 'sine']].map(([mult, amp, type]) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(hz * mult, t);
      const g = ctx.createGain();
      g.gain.value = amp;
      o.connect(g).connect(env);
      o.start(t);
      o.stop(t + duration + 0.02);
      return [o, g];
    });
    oscs[0][0].onended = () => {
      for (const [o, g] of oscs) { o.disconnect(); g.disconnect(); }
      env.disconnect();
    };
  }

  // Rhythmic stadium crowd clap burst (stereo spread)
  function crowdClap(delay, volume = 0.16) {
    if (!mix.effects) return;
    air(1650, 920, 0.068, volume, -0.35 + Math.random() * 0.7, 0.08, false, 1.2, delay, true);
    air(2150, 1180, 0.055, volume * 0.72, 0.4 - Math.random() * 0.8, 0.10, false, 1.4, delay + 0.014, false);
  }

  // Stadium Home Run Harbor Foghorn (deep maritime dual-blast!)
  function harborHorn(delay = 0.08, volume = 0.24) {
    if (!mix.effects) return;
    for (const blast of [0, 0.78]) {
      const t = ctx.currentTime + delay + blast;
      const dur = blast === 0 ? 0.64 : 1.08;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 680;
      lp.Q.value = 1.6;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(volume, t + 0.055);
      env.gain.setValueAtTime(volume * 0.92, t + dur - 0.14);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      lp.connect(env).connect(effects);
      env.connect(reflections);
      const voices = [146.83, 185.0, 220.0].map(hz => {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(hz, t);
        o.frequency.linearRampToValueAtTime(hz * 0.985, t + dur);
        o.connect(lp);
        o.start(t);
        o.stop(t + dur + 0.02);
        return o;
      });
      voices[0].onended = () => {
        for (const o of voices) o.disconnect();
        lp.disconnect();
        env.disconnect();
      };
    }
  }

  // Outfield Fireworks Pop & Crackle
  function firework(delay, pan) {
    if (!mix.effects) return;
    resonance(118, 42, 0.24, 0.22, pan, 'sine', delay);
    air(2400, 680, 0.28, 0.19, pan, 0.04, false, 0.7, delay, true);
    for (let i = 0; i < 4; i++) {
      air(4200 + Math.random() * 1600, 1400, 0.055, 0.08, bounded(pan + (Math.random() - 0.5) * 0.5, -1, 1), 0.05, false, 1.4, delay + 0.07 + i * 0.055, false);
    }
  }

  function playStadiumChant(index = 0, scale = 1) {
    if (!ctx || !active || !mix.music) return;
    const chant = CHANT_MELODIES[index % CHANT_MELODIES.length];
    lastChantAt = ctx.currentTime;
    for (const [hz, off, dur, g] of chant.notes) {
      organNote(hz, off, dur, g * scale);
    }
    if (mix.effects) {
      for (const cAt of chant.claps) crowdClap(cAt, 0.13 * scale);
      if (chant.roarAt != null) {
        sample('cheer', {
          volume: 0.16 * scale, pan: (Math.random() - 0.5) * 0.3,
          delay: chant.roarAt, rate: 1.0 + Math.random() * 0.04, duration: 1.35, echo: true
        });
      }
    }
  }

  function playFanfare(kind, lead = 0) {
    if (!ctx || !active) return;
    const bus = mix.music > 0.05 ? paBus : effects;
    const gScale = mix.music > 0.05 ? 1.0 : 0.42;
    if (kind === 'home') {
      const notes = [
        [NOTE.C5, 0.12, 0.16, 0.28], [NOTE.E5, 0.28, 0.16, 0.30], [NOTE.G5, 0.44, 0.18, 0.32],
        [NOTE.C6, 0.64, 0.38, 0.36], [NOTE.G5, 1.06, 0.14, 0.28], [NOTE.C6, 1.22, 0.62, 0.38]
      ];
      for (const [hz, off, dur, g] of notes) organNote(hz, off + lead, dur, g * gScale, bus);
    } else if (kind === 'xbh') {
      const notes = [
        [NOTE.G4, 0.05, 0.12, 0.24], [NOTE.C5, 0.18, 0.12, 0.26],
        [NOTE.E5, 0.31, 0.14, 0.28], [NOTE.G5, 0.46, 0.36, 0.32]
      ];
      for (const [hz, off, dur, g] of notes) organNote(hz, off + lead, dur, g * gScale, bus);
    } else if (kind === 'hit') {
      const notes = [[NOTE.C5, 0.04, 0.11, 0.20], [NOTE.E5, 0.16, 0.11, 0.22], [NOTE.G5, 0.28, 0.24, 0.25]];
      for (const [hz, off, dur, g] of notes) organNote(hz, off + lead, dur, g * gScale, bus);
    } else if (kind === 'k_pitch') {
      // Snappy victorious K-whistle / punch sting
      const notes = [[NOTE.E5, 0.08, 0.10, 0.24], [NOTE.G5, 0.19, 0.10, 0.26], [NOTE.C6, 0.30, 0.28, 0.30]];
      for (const [hz, off, dur, g] of notes) organNote(hz, off + lead, dur, g * gScale, bus);
    } else if (kind === 'k_bat') {
      // Short dramatic descending organ sigh
      const notes = [[NOTE.G4, 0.10, 0.16, 0.18], [NOTE.E4, 0.28, 0.26, 0.17]];
      for (const [hz, off, dur, g] of notes) organNote(hz, off + lead, dur, g * gScale, bus);
    } else if (kind === 'walkup') {
      const notes = [
        [NOTE.G4, 0.00, 0.12, 0.18], [NOTE.C5, 0.13, 0.12, 0.20],
        [NOTE.D5, 0.26, 0.12, 0.21], [NOTE.E5, 0.40, 0.28, 0.24]
      ];
      for (const [hz, off, dur, g] of notes) organNote(hz, off + lead, dur, g * gScale, bus);
    } else if (kind === 'intro') {
      // Majestic ballpark broadcast opening fanfare
      const notes = [
        [NOTE.G4, 0.05, 0.22, 0.22], [NOTE.C5, 0.28, 0.22, 0.25],
        [NOTE.D5, 0.52, 0.22, 0.26], [NOTE.E5, 0.76, 0.34, 0.28],
        [NOTE.G5, 1.14, 0.62, 0.32], [NOTE.C6, 1.80, 0.72, 0.28]
      ];
      for (const [hz, off, dur, g] of notes) organNote(hz, off + lead, dur, g * gScale, bus);
    } else if (kind === 'playball') {
      // Crisp Play Ball broadcast stinger
      const notes = [
        [NOTE.C5, 0.00, 0.11, 0.24], [NOTE.G5, 0.12, 0.12, 0.28], [NOTE.C6, 0.25, 0.36, 0.32]
      ];
      for (const [hz, off, dur, g] of notes) organNote(hz, off + lead, dur, g * gScale, bus);
    } else if (kind === 'outro_loss') {
      // Bittersweet twilight descending ballpark organ cadence on defeat
      const notes = [
        [NOTE.A4, 0.10, 0.42, 0.19], [NOTE.G4, 0.56, 0.42, 0.18],
        [NOTE.F4, 1.02, 0.46, 0.17], [NOTE.E4, 1.52, 0.52, 0.16],
        [NOTE.D4, 2.08, 0.85, 0.15]
      ];
      for (const [hz, off, dur, g] of notes) organNote(hz, off + lead, dur, g * gScale, bus);
    }
  }

  function duckSwing() {
    if (!swingVoice || !ctx) return;
    const g = swingVoice.gain.gain, t = ctx.currentTime;
    try {
      if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t);
      else g.cancelScheduledValues(t);
      g.setTargetAtTime(0.0001, t, 0.006);
    } catch {}
    swingVoice = null;
  }

  function fireContact(cue, pan, level) {
    dipMusic(cue.heavy ? 2.2 : 1.45);
    duckSwing();
    // Briefly dip ambient crowd noise for 240ms so the wooden bat CRACK cuts straight through the stadium!
    if (standsGain && ctx) {
      const sg = standsGain.gain, now = ctx.currentTime;
      try {
        if (sg.cancelAndHoldAtTime) sg.cancelAndHoldAtTime(now);
        else sg.cancelScheduledValues(now);
        sg.setTargetAtTime(0.08, now, 0.008);
        sg.setTargetAtTime(0.26 + tension * 0.22, now + 0.22, 0.22);
      } catch {}
    }
    const isBarrel = cue.kind === 'barrel';
    const isHandle = cue.kind === 'handle';
    const isEnd = cue.kind === 'end';
    const isHeavy = !!cue.heavy;
    const heavyBoost = isHeavy ? 1.24 : 1.0;
    const dest = isBarrel || isEnd ? batBus : effects;
    const hitGain = cue.level * level * (isBarrel ? 2.15 : isEnd ? 1.75 : isHandle ? 1.45 : 1.15) * heavyBoost;
    const clipName = isHeavy ? 'hitHeavy' : isBarrel ? 'hit' : 'hitMishit';

    // 1. Dedicated wood bat contact samples (heavy XBH/HR blast, crisp sweet-spot barrel, muted mishit)
    const sampleOpts = {
      volume: hitGain, pan, rate: cue.rate + (Math.random() - 0.5) * 0.022,
      cutoff: cue.cutoff, echo: true, dest
    };
    const body = sample(clipName, sampleOpts) || (clipName !== 'hit' ? sample('hit', sampleOpts) : null);
    if (!body) {
      air(Math.min(5400, cue.cutoff), 950, 0.022, hitGain * 0.85, pan, 0.03, false, 0.52);
      resonance(210 * cue.rate, 82, 0.036, hitGain * 0.45, pan);
    }

    // 2. Ultra-dry aperiodic hardwood crack snap (broadband Q=0.55, 16ms decay — crisp wooden "딱!", zero metallic ping)
    const crack = (cue.crack ?? cue.level * 0.42) * level * (isBarrel ? 1.35 : 0.95) * heavyBoost;
    if (crack > 0.005) {
      air(
        Math.min(4800, cue.cutoff * 0.72),
        Math.max(580, Math.min(1650, cue.cutoff * 0.30)),
        isBarrel ? 0.019 : 0.015,
        crack, pan, 0.025, false, 0.55, 0, true
      );
    }

    // 3. Solid low-mid wood thwack & baseball exit punch (strictly below 350 Hz — dull wood knock, NO aluminum ring!)
    if (isHandle) {
      // Handle jam: muffled low woody thud + short dull rattle
      air(680, 260, 0.042, cue.level * level * 0.48, pan, 0.05, false, 0.65);
      resonance(165 * cue.rate, 74, 0.058, cue.body * level * 1.15, pan);
    } else if (isBarrel) {
      // Clean MLB barrel crack: tight solid chest punch + dry low-mid wood snap
      air(1150, 420, 0.020, cue.level * level * 0.52 * heavyBoost, pan, 0.03, false, 0.60, 0, true);
      resonance(178 * cue.rate, 76, 0.048, cue.body * level * 1.38 * heavyBoost, pan);
    } else if (isEnd) {
      // End of bat: lighter hollow dry wood clack
      air(1850, 620, 0.022, cue.level * level * 0.38, pan, 0.04, false, 0.62, 0, true);
      resonance(215 * cue.rate, 96, 0.036, cue.body * level * 0.75, pan);
    } else {
      // Graze / foul tip: short crisp leather tick
      air(2600, 1050, 0.013, cue.level * level * 0.24, pan, 0.04, false, 0.70);
    }
  }

  function contact(cue, pan = 0, level = 1, force = false) {
    if (disposed || (!active && !force) || !ctx || !mix.effects) return;
    if (ctx.state === 'running') {
      fireContact(cue, pan, level);
      return;
    }
    const at = performance.now();
    void ctx.resume().then(() => {
      if (!disposed && (active || force) && mix.effects && ctx.state === 'running' && performance.now() - at < 220) {
        fireContact(cue, pan, level);
      }
    }, () => {});
  }

  // Three-stage crowd swell curves keyed to batted-ball exit speed and launch angle.
  // Each rises beneath the ball's flight, hands over to full home-run roar if it
  // clears the wall, or settles back into the stands on its own / when caught.
  const SWELL_CURVES = {
    solid: { base: 0.070, span: 0.045, attack: 0.26, hold: 0.62, release: 0.20, stop: 1.55, rate: 0.89 },
    xbh:   { base: 0.145, span: 0.085, attack: 0.60, hold: 1.70, release: 0.36, stop: 3.45, rate: 0.91 },
    homer: { base: 0.255, span: 0.145, attack: 1.30, hold: 3.40, release: 0.52, stop: 5.75, rate: 0.94 }
  };
  let rising = null;
  function settleSwell(fall = 0.4) {
    if (!rising) return;
    const t = ctx.currentTime;
    rising.gain.gain.cancelScheduledValues(t);
    rising.gain.gain.setTargetAtTime(0.0001, t, fall);
    try { rising.src.stop(t + fall * 5); } catch {}
    rising = null;
  }
  function swell(power, stage = 'homer') {
    const buffer = buffers.get('swell') || buffers.get('cheer');
    if (!buffer) return;
    const c = SWELL_CURVES[stage] || SWELL_CURVES.homer;
    const p = unit(power);
    settleSwell(0.05);
    const src = ctx.createBufferSource(), gain = ctx.createGain(), t = ctx.currentTime;
    src.buffer = buffer;
    src.playbackRate.value = c.rate;
    const peak = c.base + c.span * p;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak, t + c.attack);
    gain.gain.setTargetAtTime(0.0001, t + c.hold, c.release);
    src.connect(gain).connect(effects);
    gain.connect(reflections);
    const offset = Math.min(0.35, buffer.duration * 0.1);
    const maxPlay = Math.max(0.2, (buffer.duration - offset) / c.rate - 0.05);
    src.start(t, offset);
    src.stop(t + Math.min(c.stop, maxPlay));
    rising = { src, gain };
    src.onended = () => { if (rising?.src === src) rising = null; };
  }

  function cheer(power, home, delay = 0) {
    const t = ctx.currentTime;
    const magnitude = home ? 1.2 : power;
    if (t - crowdTime < 1.0 && magnitude <= crowdStrength + 0.08) return;
    if (crowdVoice) { try { crowdVoice.stop(); } catch {} }
    crowdVoice = sample('cheer', {
      volume: home ? 0.78 : 0.24 + power * 0.42, pan: 0.05, delay,
      rate: 0.98 + Math.random() * 0.045, duration: home ? 6.2 : 1.5 + power * 2.7,
      echo: true
    });
    if (home || power >= 0.65) {
      for (let i = 0; i < (home ? 6 : 4); i++) {
        crowdClap(delay + 0.22 + i * 0.26, home ? 0.17 : 0.12);
      }
    }
    crowdTime = t;
    crowdStrength = magnitude;
  }

  function play(event, strength = 1, pan = 0, force = false) {
    if (event === 'start') {
      setActive(true);
      if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => {});
      return;
    }
    if (disposed || !ctx || (!active && !force)) return;
    if (ctx.state !== 'running') {
      void ctx.resume().catch(() => {});
      return;
    }
    const power = unit(strength);
    const side = bounded(Number.isFinite(pan) ? pan : 0, -1, 1);
    if (event === 'pitch' || event === 'swing') dipMusic(1.1);
    if (event === 'charge' || event === 'chant' || event === 'walkup') {
      if (event === 'charge') playStadiumChant(0, 0.85 + power * 0.2);
      else if (event === 'chant') playStadiumChant(1 + (chantIndex++ % 2), 0.8 + power * 0.2);
      else playFanfare('walkup');
      return;
    }
    if (!mix.effects) return;
    switch (event) {
      case 'pitch':
        // Two-stage throw: crisp finger-snap + arm whip + high-velocity baseball seam-zip
        air(540 + power * 420, 1680 + power * 520, 0.085, 0.10 + 0.13 * power, side, 0.28, false, 0.95);
        air(2550 + power * 900, 980 + power * 260, 0.13 + power * 0.04, 0.09 + 0.16 * power, side, 0.20, false, 1.35, 0.025);
        if (power >= 0.62) resonance(920, 540, 0.028, 0.045 * power, side, 'triangle', 0.01);
        break;
      case 'swing':
        // Muscular bat whip: shaft whoosh + crisp barrel air slice
        air(380 + power * 460, 210, 0.13 + power * 0.035, 0.08 + 0.22 * power, side, 0.30, false, 0.72);
        air(1180 + power * 1150, 340, 0.12 + power * 0.04, 0.10 + 0.32 * power, side, 0.24, true, 0.92);
        break;
      case 'target':
        resonance(659, 784, 0.14, 0.055 + power * 0.042, side);
        resonance(988, 1046, 0.12, 0.032 + power * 0.025, side, 'triangle', 0.05);
        break;
      case 'zone_on':
        resonance(175,262,.28,.13*power,0,'sine');
        resonance(349,523,.22,.06*power,0,'triangle',.08);
        break;
      case 'zone_beat':
        resonance(66,45,.10,.045*power,0,'sine');
        break;
      case 'perfect':
        // Crisp high-definition perfect release / sweet-spot snap chime
        resonance(784, 1175, 0.095, 0.09 + power * 0.06, side, 'triangle', 0);
        resonance(1175, 1568, 0.135, 0.065 + power * 0.05, side, 'sine', 0.035);
        air(3400, 1450, 0.026, 0.08 + power * 0.06, side, 0.04, false, 1.1);
        break;
      case 'heartbeat':
        // Subtle low-end clutch tension lub-dub pulse (2-strike / scoring position)
        resonance(62, 42, 0.11, 0.08 + power * 0.09, 0, 'sine', 0);
        resonance(54, 38, 0.14, 0.055 + power * 0.065, 0, 'sine', 0.16);
        break;
      case 'grip':
        // Short leather glove squeeze when holding pitch button
        air(950, 420, 0.048, 0.045 + power * 0.04, side, 0.08, false, 0.9);
        break;
      case 'catch': {
        // Snappy catcher leather mitt pop + deep pocket thud (stronger punch for 150+ km/h heat!)
        const pop = sample('glove', {
          volume: 0.48 + power * 0.64, pan: side, rate: 1.04 - 0.16 * power,
          cutoff: 3400 + power * 6200, echo: true
        });
        if (!pop) air(3400, 820, 0.044, 0.24 + power * 0.24, side, 0.05);
        air(3100, 1080, 0.026, 0.11 + power * 0.15, side, 0.05, false, 1.15, 0, power > 0.62);
        resonance(164, 58, 0.082, 0.10 + power * 0.17, side);
        if (power > 0.84) {
          // Real heat: a hard leather crack on top and a chest-deep thud under it.
          air(5600, 2500, 0.018, 0.09 + power * 0.11, side, 0.03, false, 1.7);
          resonance(98, 46, 0.12, 0.08 + power * 0.08, side);
        }
        break;
      }
      case 'walk':
      case 'strike':
      case 'out':
        if (event === 'out') settleSwell(0.24);
        // The umpire lets the mitt pop land, then punches the call.
        if (spoken) { try { spoken.stop(); } catch {} }
        spoken = sample(event, { volume: 0.56, pan: -0.18 + side * 0.15, delay: event === 'strike' ? 0.27 : 0.11, echo: true });
        break;
      case 'strikeout':
        // Pitching strikeout: umpire OUT + electric K-fanfare + full crowd K-roar!
        if (spoken) { try { spoken.stop(); } catch {} }
        // Pop, a held beat, the punch-out, then the house.
        spoken = sample('out', { volume: 0.58, pan: -0.15, delay: 0.24, echo: true });
        playFanfare('k_pitch', 0.34);
        cheer(Math.max(0.72, power), false, 0.44);
        break;
      case 'strikeout_bat':
        // Batting strikeout: umpire OUT + stadium organ sigh + crowd groan/murmur
        if (spoken) { try { spoken.stop(); } catch {} }
        spoken = sample('out', { volume: 0.56, pan: -0.15, delay: 0.24, echo: true });
        playFanfare('k_bat', 0.36);
        sample('cheer', { volume: 0.18, pan: 0, delay: 0.50, rate: 0.84, duration: 1.4, echo: true });
        break;
      case 'hit':
        playFanfare('hit');
        cheer(Math.max(0.58, power), false, 0.06);
        break;
      case 'xbh':
        playFanfare('xbh');
        cheer(Math.max(0.84, power), false, 0.05);
        break;
      case 'doublePlay':
        if (spoken) { try { spoken.stop(); } catch {} }
        spoken = sample('out', { volume: 0.56, pan: -0.12, delay: 0.06, echo: true });
        playFanfare('k_pitch');
        cheer(0.80, false, 0.10);
        break;
      case 'gasp':
        cheer(power * 0.64, false, 0.06);
        break;
      case 'swell':
        swell(power, 'homer');
        break;
      case 'swell_solid':
        swell(power, 'solid');
        break;
      case 'swell_xbh':
        swell(power, 'xbh');
        break;
      case 'swell_homer':
        swell(power, 'homer');
        break;
      case 'cheer':
        cheer(power, false);
        break;
      case 'home':
        // Home Run triple celebration: Harbor Foghorn + Organ Fanfare + Outfield Fireworks + Full Stadium Roar!
        settleSwell(0.10);
        harborHorn(0.08, 0.22);
        playFanfare('home');
        firework(0.58, -0.45);
        firework(1.18, 0.42);
        firework(1.74, 0.05);
        cheer(1.0, true, 0.04);
        break;
      case 'win':
        playFanfare('home');
        firework(0.45, -0.35);
        firework(1.05, 0.35);
        cheer(1.0, true, 0.04);
        break;
      case 'intro':
        playFanfare('intro');
        cheer(0.56, false, 0.16);
        break;
      case 'playball':
        playFanfare('playball');
        cheer(0.68, false, 0.05);
        break;
      case 'outro_loss':
        playFanfare('outro_loss');
        sample('cheer', { volume: 0.20, pan: 0, delay: 0.12, rate: 0.86, duration: 2.2, echo: true });
        break;
    }
  }

  function ui(kind = 'click') {
    if (disposed || !ctx || !mix.effects) return;
    if (ctx.state !== 'running') {
      void ctx.resume().catch(() => {});
      return;
    }
    if (kind === 'hover') {
      resonance(540, 660, 0.024, 0.042, 0, 'triangle');
    } else if (kind === 'click') {
      resonance(680, 920, 0.036, 0.105, 0, 'triangle');
      air(2400, 1100, 0.020, 0.045, 0, 0.08, false, 1.1);
    } else if (kind === 'tab') {
      resonance(460, 690, 0.062, 0.095, 0, 'triangle');
      resonance(690, 880, 0.055, 0.065, 0, 'sine', 0.028);
      air(1650, 780, 0.068, 0.055, 0, 0.16, false, 0.9);
    } else if (kind === 'vn_cut') {
      resonance(523, 587, 0.10, 0.035, 0, 'sine');
      resonance(784, 784, 0.14, 0.022, 0, 'sine', 0.055);
    } else if (kind === 'confirm') {
      resonance(523.25, 523.25, 0.085, 0.10, 0, 'triangle', 0);
      resonance(659.25, 659.25, 0.095, 0.105, 0, 'triangle', 0.055);
      resonance(783.99, 783.99, 0.145, 0.12, 0, 'triangle', 0.11);
    } else if (kind === 'back') {
      resonance(520, 355, 0.058, 0.085, 0, 'triangle');
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    clearChantTimer();
    clearLobbyTimer();
    requests?.abort();
    if (rainSource) { try { rainSource.stop(); } catch {} rainSource = null; rainGain = null; }
    for (const name of [...layers.keys()]) stopLayer(name);
    buffers.clear();
    rawBytes.clear();
    rawPending.clear();
    if (ctx) void ctx.close().catch(() => {});
  }

  function getState() {
    return {
      active,
      lobbyMode,
      lobbyRunning: !!lobbyTimer,
      voiceDucked,
      rainOn,
      ctxState: ctx ? ctx.state : 'none',
      music: mix.music,
      effects: mix.effects,
      warmCount: buffers.size,
      prefetchedCount: rawBytes.size
    };
  }

  return { unlock, preload, setMix, setActive, setLobbyMusic, setVoiceDuck, setRain, setTension, play, ui, contact, getState, dispose };
}
