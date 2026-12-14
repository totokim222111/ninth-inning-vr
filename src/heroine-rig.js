import { CanvasPortrait, RigAnimator, loadRig } from '../vendor/rig2d.js';
import { managerVoice } from './manager-voice.js';

const artCache = new Map();
let preloadStarted = false;

export function preloadHeroine(url) {
  if (!url) return Promise.resolve(null);
  let pending = artCache.get(url);
  if (!pending) {
    pending = loadRig(url).catch(err => {
      if (artCache.get(url) === pending) artCache.delete(url);
      throw err;
    });
    artCache.set(url, pending);
  }
  return pending;
}

export function preloadAllHeroines(urls = []) {
  if (preloadStarted || !urls.length) return;
  preloadStarted = true;
  (async () => {
    for (const url of urls) {
      try { await preloadHeroine(url); } catch {}
      await new Promise(r => setTimeout(r, 120));
    }
  })();
}

function pickClip(actor, want) {
  const lib = actor?.library || {};
  if (want && lib[want]) return want;
  const fallbacks = {
    cheer: ['cheer', 'praise', 'greet', 'signatureA', 'ack', 'nod'],
    greet: ['greet', 'cheer', 'signatureA', 'ack', 'nod'],
    think: ['signatureB', 'talk', 'signatureA', 'ack'],
    signatureA: ['signatureA', 'praise', 'cheer', 'greet'],
    signatureB: ['signatureB', 'talk', 'signatureA', 'greet'],
    talk: ['talk', 'signatureA', 'greet'],
    praise: ['praise', 'cheer', 'greet'],
    warn: ['warn', 'talk', 'greet'],
    nod: ['ack', 'nod', 'greet', 'cheer'],
    sigh: ['signatureB', 'pout', 'talk']
  };
  for (const id of fallbacks[want] || ['greet', 'cheer', 'signatureA', 'ack']) {
    if (lib[id]) return id;
  }
  return Object.keys(lib)[0] || null;
}

function speakerFromUrl(url) {
  const m = String(url || '').match(/heroines\/([a-z0-9_-]+)\/rig\.json/i);
  return m ? m[1] : null;
}

/**
 * Mounts an animated Rig2D heroine bust on a Canvas element with idle breathing,
 * eye blinking, gesture clips, real-time Web Audio RMS voice lip-sync, and
 * Korean subtitle lip-sync fallback.
 *
 * Set `autoLoop: false` when embedded inside a WebXR render loop (Quest 2 pauses
 * window.requestAnimationFrame while immersive-vr is presenting) and call
 * `stage.step(nowSec)` directly inside renderer.setAnimationLoop.
 */
export function createHeroineStage(canvas, options = {}) {
  let portrait = null;
  let actor = null;
  let raf = 0;
  let currentUrl = '';
  let currentSpeaker = null;
  let loadToken = 0;
  let disposed = false;
  let wasAudioSpeaking = false;

  const width = options.width || 360;
  const height = options.height || 440;
  const autoLoop = options.autoLoop !== false;
  const onRender = typeof options.onRender === 'function' ? options.onRender : null;
  canvas.width = width;
  canvas.height = height;

  function drawLoadingPlaceholder() {
    const g = canvas.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, width, height);
    g.fillStyle = 'rgba(13, 41, 46, 0.72)';
    g.fillRect(0, 0, width, height);
    g.strokeStyle = 'rgba(255, 194, 83, 0.45)';
    g.lineWidth = 2;
    g.strokeRect(10, 10, width - 20, height - 20);
    g.fillStyle = '#ffd98a';
    g.font = 'bold 20px Arial, "Malgun Gothic", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('매니저 연결 중…', width / 2, height / 2);
    onRender?.();
  }

  function step(nowSec = performance.now() / 1000) {
    if (disposed || !portrait || !actor) return false;
    const mouth = currentSpeaker ? managerVoice.getMouthLevel(currentSpeaker) : null;
    if (mouth !== null) {
      actor.setMouthOpen(mouth);
      if (!wasAudioSpeaking) {
        wasAudioSpeaking = true;
        if (!actor.motion && actor.library?.talk) actor.play('talk', nowSec, 1);
      }
    } else if (wasAudioSpeaking) {
      wasAudioSpeaking = false;
      actor.setMouthOpen(null);
    }
    portrait.apply(actor.update(nowSec));
    return true;
  }

  function renderFrame(ms) {
    if (disposed) return;
    step(ms / 1000);
    raf = requestAnimationFrame(renderFrame);
  }

  function startLoop() {
    if (autoLoop && !raf && !disposed) raf = requestAnimationFrame(renderFrame);
  }

  async function triggerSpeech(speakerId, voiceSlot, speakText, nowSec, playVoice) {
    if (!actor || disposed) return;
    let startedAudio = false;
    if (playVoice && speakerId && voiceSlot) {
      startedAudio = await managerVoice.playMatched(speakerId, voiceSlot, speakText || '');
    }
    if (disposed || !actor) return;
    if (!startedAudio && speakText) {
      actor.setMouthOpen(null);
      actor.speak(speakText, performance.now() / 1000);
    } else if (startedAudio) {
      actor.track = [];
    }
  }

  async function show(url, { clip = 'greet', speakText = '', speakerId = null, voiceSlot = null, playVoice = false } = {}) {
    if (disposed || !url) return false;
    const token = ++loadToken;
    const resolvedSpeaker = speakerId || speakerFromUrl(url);
    currentSpeaker = resolvedSpeaker;
    canvas.dataset.loading = 'true';
    try {
      if (currentUrl !== url || !portrait) {
        if (portrait) {
          portrait.dispose();
          portrait = null;
        }
        if (!artCache.has(url)) drawLoadingPlaceholder();
        const art = await preloadHeroine(url);
        if (disposed || token !== loadToken) return false;
        const view = new CanvasPortrait(canvas, art);
        portrait = view;
        actor = new RigAnimator(art.definition.animation);
        currentUrl = url;
      }
      const now = performance.now() / 1000;
      if (actor) {
        actor.reset();
        wasAudioSpeaking = false;
        const clipId = pickClip(actor, clip);
        if (clipId) actor.play(clipId, now, 2);
        if (speakText && !(playVoice && resolvedSpeaker && voiceSlot)) {
          actor.speak(speakText, now);
        }
      }
      canvas.dataset.loading = 'false';
      canvas.dataset.rigReady = 'true';
      step(now);
      onRender?.();
      startLoop();
      if (playVoice && resolvedSpeaker && voiceSlot) {
        void triggerSpeech(resolvedSpeaker, voiceSlot, speakText, now, true);
      }
      return true;
    } catch (err) {
      if (!disposed && token === loadToken) {
        canvas.dataset.loading = 'error';
        canvas.dataset.rigReady = 'false';
        console.warn('Rig2D load fallback:', err);
      }
      return false;
    }
  }

  function react(clip = 'cheer', speakText = '', { speakerId = null, voiceSlot = null, playVoice = false } = {}) {
    if (!actor || disposed) return;
    const now = performance.now() / 1000;
    const resolvedSpeaker = speakerId || currentSpeaker;
    currentSpeaker = resolvedSpeaker;
    const clipId = pickClip(actor, clip);
    if (clipId) actor.play(clipId, now, 3);
    if (playVoice && resolvedSpeaker && voiceSlot) {
      void triggerSpeech(resolvedSpeaker, voiceSlot, speakText, now, true);
    } else if (speakText) {
      actor.speak(speakText, now);
    }
  }

  function dispose() {
    disposed = true;
    loadToken++;
    wasAudioSpeaking = false;
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    if (portrait) {
      portrait.dispose();
      portrait = null;
    }
    actor = null;
    currentUrl = '';
    currentSpeaker = null;
  }

  return {
    show,
    react,
    step,
    dispose,
    get ready() { return !!portrait; },
    get speaker() { return currentSpeaker; }
  };
}
