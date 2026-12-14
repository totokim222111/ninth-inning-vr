import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createGlove} from './actors.js';
import {CATCHBALL_DEFAULT, CATCHBALL_PARTNER_NAMES, catchballCount, catchballPartner} from './career-meta.js';
import {CATCHBALL_MOTION_META} from './catchball-motion-meta.js';
import {VOICED_LINES, managerVoice} from './manager-voice.js';

export const CATCHBALL_SPOT = Object.freeze({x: -12, y: 0, z: -30});
export const CATCHBALL_PICKUP_DISTANCE = 0.24;
export const CATCHBALL_RESULT_BUFFER_AT = 0.30;
const SEPARATION = 7.8;
const FREE_PLAY = '연습 캐치볼 (이벤트 외)';
const clamp = T.MathUtils.clamp;
const smooth = T.MathUtils.smoothstep;

export function catchballFingerTarget(ballOwner) {
  if (ballOwner === 'gripped') return 0;
  if (ballOwner === 'hand' || ballOwner === 'transfer') return 0.42;
  return 1;
}

export function resolveCatchballVRThrow(raw) {
  if (!Number.isFinite(raw) || raw < 0.32) return null;
  if (raw < 0.72) {
    const t = (raw - 0.32) / 0.40;
    return {speedKmh: 38 + t * 18, arc: 0.24, assistDot: 0.78};
  }
  return {speedKmh: clamp(raw * 12.5, 56, 124), arc: 0.17, assistDot: 0.86};
}

const PARTNER_URLS = Object.freeze({
  chatjip: new URL('../assets/heroines/chatjip-catch.glb', import.meta.url).href,
  gemhwang: new URL('../assets/heroines/gemhwang-catch.glb', import.meta.url).href,
});

export function gradeCatchballThrow(speedKmh, missMeters) {
  if (!Number.isFinite(speedKmh) || !Number.isFinite(missMeters) ||
      speedKmh < 33 || missMeters > (speedKmh >= 88 ? .53 : .68)) return 'wild';
  return speedKmh >= 88 ? 'hard' : 'nice';
}

export function gradeGloveCatch(distance) {
  if (distance < .26) return 'perfect';
  if (distance < .46) return 'save';
  return 'miss';
}

export function catchballPitches(count, rng = Math.random) {
  const total = catchballCount(count), hardCount = Math.round(total * .30);
  const hard = Array.from({length: total}, (_, i) => i >= total - hardCount);
  for (let i = total - 1; i > 1; i--) {
    const j = 1 + Math.floor(rng() * i);
    [hard[i], hard[j]] = [hard[j], hard[i]];
  }
  return hard.map(strong => ({
    strong, speedKmh: (strong ? 96 : 58) + rng() * 20,
    x: rng() * 2 - 1, y: rng() * 2 - 1
  }));
}

export function createCatchball({scene, camera, canvas, glove, ball, pitchingHand = null, contactMaterial, tier, sound, prepare, onFinish}) {
  const root = new T.Group();
  root.name = 'Park catch-ball';
  root.visible = false;
  scene.add(root);
  const hero = new T.Group();
  hero.position.set(CATCHBALL_SPOT.x, 0, CATCHBALL_SPOT.z - SEPARATION);
  root.add(hero);
  const shadow = new T.Mesh(new T.CircleGeometry(1, 18).rotateX(-Math.PI / 2), contactMaterial);
  shadow.position.set(0, .0035, 0);
  shadow.scale.set(.46, 1, .32);
  hero.add(shadow);
  const ring = new T.Mesh(new T.RingGeometry(.101, .114, 32), new T.MeshBasicMaterial({
    color: 0xf7cb78, transparent: true, opacity: .6, side: T.DoubleSide, depthWrite: false, toneMapped: false
  }));
  root.add(ring);
  const gripHalo = new T.Mesh(new T.TorusGeometry(.046, .0024, 8, 28), new T.MeshBasicMaterial({
    color: 0xffd578, transparent: true, opacity: .45, depthWrite: false, toneMapped: false
  }));
  gripHalo.visible = false;
  root.add(gripHalo);

  const aim = new T.Vector3(hero.position.x + .22, 1.29, hero.position.z + .40);
  const target = aim.clone(), gloveTarget = new T.Vector3(), glovePocket = new T.Vector3(), prevPocket = new T.Vector3();
  const handPos = new T.Vector3(), transferFrom = new T.Vector3();
  const playerBall = new T.Vector3(), landing = new T.Vector3(), catchTarget = new T.Vector3();
  const from = new T.Vector3(), to = new T.Vector3(), head = new T.Vector3();
  const point = new T.Vector3(), aimPoint = new T.Vector3(), axis = new T.Vector3();
  const a = new T.Quaternion(), b = new T.Quaternion(), delta = new T.Quaternion();
  const gloveSnapOffset = new T.Vector3(), gloveSnapEuler = new T.Euler(0, 0, 0, 'YXZ');
  const ray = new T.Raycaster(), plane = new T.Plane(new T.Vector3(0, 0, 1)), pointer = new T.Vector2();
  const eyeAxis = new T.Vector3(0, 0, -1), leftArmAxis = new T.Vector3(-1, 0, 0);
  const hud = document.getElementById('catchballHud'), status = document.getElementById('catchballStatus');
  const progress = document.getElementById('catchballProgress'), subtitle = document.getElementById('catchballLine');
  const power = document.getElementById('catchballPower'), summaryEl = document.getElementById('catchballSummary');
  const exit = document.getElementById('catchballExit');

  const partnerCache = new Map();
  const partnerPromises = new Map();

  let board, boardCanvas, boardKey = '';
  let activePartner = 'chatjip';
  let model, bones, mixer, actions = {}, currentClip = '', mitt, mittPocket, socket, faceMesh = null, morphDict = null, meshes = 0, loaded = false;
  let active = false, immersive = false, hand = 'right', phase = 'idle', remaining = 0;
  let total = CATCHBALL_DEFAULT, exchange = 0, catches = 0, misses = 0, streak = 0, bestStreak = 0;
  let lastLine = '', statusText = '', resultText = '', summaryText = '';
  let pitches, flight, quality, charge = null, centered = false, catchZ = 0, gloveTracked = false, handTracked = false;
  let ballOwner = 'none', transferT = 1, transferDur = .13, lastXr = null;
  let mounts = [], phaseElapsed = 0, warnDelay = 0, throwStarted = false, activeThrowClip = 'throw_casual';
  let playerCatchSnap = -1, previewLocked = false;
  let exprMode = 'fun', exprTimer = 0, blinkClock = 2.4;

  const LOOP_CLIPS = new Set(['idle', 'catch_ready']);
  const partnerName = () => CATCHBALL_PARTNER_NAMES[activePartner] || '지피짱';
  const partnerMeta = () => CATCHBALL_MOTION_META[activePartner] || CATCHBALL_MOTION_META.chatjip;

  function createBoard() {
    boardCanvas = document.createElement('canvas');
    boardCanvas.width = 1024;
    boardCanvas.height = 248;
    const map = new T.CanvasTexture(boardCanvas);
    map.colorSpace = T.SRGBColorSpace;
    board = new T.Mesh(new T.PlaneGeometry(1.65, .40), new T.MeshBasicMaterial({map, transparent: true, toneMapped: false, depthWrite: false}));
    root.add(board);
  }

  function syncHud() {
    const tally = `${partnerName()} 캐치볼 ${Math.min(exchange, total)}/${total} · 포구 ${catches}회`;
    if (!immersive) {
      progress.textContent = tally;
      if (status.textContent !== statusText) status.textContent = statusText;
      if (subtitle.textContent !== lastLine) subtitle.textContent = lastLine;
      summaryEl.textContent = summaryText;
      summaryEl.hidden = !summaryText;
      exit.textContent = phase === 'finished' ? '라커룸으로' : '나가기';
      return;
    }
    if (!board) createBoard();
    const key = [phase, tally, statusText, lastLine, summaryText].join('|');
    if (key === boardKey) return;
    boardKey = key;
    const ctx = boardCanvas.getContext('2d');
    ctx.clearRect(0, 0, 1024, 248);
    ctx.fillStyle = '#0b2229';
    ctx.fillRect(16, 22, 992, 204);
    ctx.fillStyle = '#e8bd73';
    const font = '"Noto Sans KR", "Malgun Gothic", sans-serif';
    ctx.font = '700 29px ' + font;
    ctx.fillText(tally, 44, 65, 936);
    ctx.fillStyle = '#fff7e4';
    ctx.font = '700 37px ' + font;
    ctx.fillText(statusText, 44, 120, 936);
    ctx.font = '500 31px ' + font;
    ctx.fillText(lastLine, 44, 171, 936);
    ctx.fillStyle = '#b8d3cd';
    ctx.font = '500 25px ' + font;
    ctx.fillText(summaryText ? summaryText + '   ·   미트 든 손 스틱 누르기 → 라커룸' : '미트 든 손 스틱 누르기 · 라커룸으로', 44, 209, 936);
    board.material.map.needsUpdate = true;
  }

  function setExpression(mode, hold = 1.6) {
    exprMode = mode;
    exprTimer = hold;
  }

  function updateFacialMorphs(dt) {
    if (!faceMesh || !morphDict || !faceMesh.morphTargetInfluences) return;
    const inf = faceMesh.morphTargetInfluences;
    if (exprTimer > 0) {
      exprTimer = Math.max(0, exprTimer - dt);
      if (exprTimer === 0) exprMode = 'fun';
    }
    const targetFun = exprMode === 'fun' ? 0.24 : 0;
    const targetJoy = exprMode === 'joy' ? 0.62 : 0;
    const targetAngry = exprMode === 'angry' ? 0.36 : 0;
    const rate = Math.min(1, dt * 8);
    if (morphDict.fun !== undefined) inf[morphDict.fun] += (targetFun - inf[morphDict.fun]) * rate;
    if (morphDict.joy !== undefined) inf[morphDict.joy] += (targetJoy - inf[morphDict.joy]) * rate;
    if (morphDict.angry !== undefined) inf[morphDict.angry] += (targetAngry - inf[morphDict.angry]) * rate;

    // Gentle autonomous blinking
    blinkClock -= dt;
    let blinkVal = 0;
    if (blinkClock <= 0) {
      const bPhase = -blinkClock;
      if (bPhase < 0.16) blinkVal = Math.sin((bPhase / 0.16) * Math.PI);
      else blinkClock = 3.0 + Math.random() * 2.2;
    }
    if (morphDict.blink !== undefined) inf[morphDict.blink] = blinkVal;
  }

  function announce(slot) {
    const bank = VOICED_LINES[activePartner] || VOICED_LINES.chatjip;
    lastLine = bank[slot] || VOICED_LINES.chatjip[slot] || '';
    void managerVoice.playMatched(activePartner, slot, lastLine);
  }

  function playClip(name, {fade = .16, timeScale = 1, reset = true} = {}) {
    const next = actions[name];
    if (!next) return;
    if (currentClip === name && !reset) {
      next.timeScale = timeScale;
      return;
    }
    const prev = actions[currentClip];
    next.enabled = true;
    next.timeScale = timeScale;
    if (reset) next.reset();
    next.setEffectiveWeight(1);
    next.play();
    if (prev && prev !== next && fade > 0) {
      prev.crossFadeTo(next, fade, false);
    } else if (prev && prev !== next) {
      prev.stop();
    }
    currentClip = name;
  }

  function transition(next, seconds, message) {
    phase = next;
    remaining = seconds;
    phaseElapsed = 0;
    statusText = message;
    if (loaded && !previewLocked) {
      if (next === 'intro' || next === 'finished') playClip('idle', {fade: .24, reset: false});
      else if (next === 'ready') playClip('catch_ready', {fade: .22, reset: false});
      else if (next === 'received') {
        playClip(quality === 'wild' ? 'flinch' : 'catch_receive', {fade: .05, reset: true});
      } else if (next === 'result') {
        playClip('catch_ready', {fade: .26, reset: false});
      }
    }
    syncHud();
  }

  function bindPartnerEntry(id, entry) {
    for (const [k, other] of partnerCache.entries()) {
      other.character.visible = (k === id);
    }
    model = entry.character;
    bones = entry.rig;
    mixer = entry.animation;
    actions = entry.builtActions;
    mitt = entry.mitt;
    mittPocket = entry.mittPocket;
    socket = entry.socket;
    faceMesh = entry.faceMesh;
    morphDict = entry.morphDict;
    meshes = entry.meshes;
    currentClip = '';
    playClip('catch_ready', {fade: 0, reset: true});
    mixer.update(0);
    loaded = true;
  }

  function loadModel(partnerId) {
    const id = catchballPartner(partnerId);
    if (partnerCache.has(id)) {
      bindPartnerEntry(id, partnerCache.get(id));
      return Promise.resolve(partnerCache.get(id));
    }
    if (!partnerPromises.has(id)) {
      const url = PARTNER_URLS[id] || PARTNER_URLS.chatjip;
      const meta = CATCHBALL_MOTION_META[id] || CATCHBALL_MOTION_META.chatjip;
      const p = new GLTFLoader().loadAsync(url).then(async gltf => {
        const character = gltf.scene;
        const lookup = name => character.getObjectByName('J_Bip_' + name);
        const rig = {
          hips: lookup('C_Hips'),
          chest: lookup('C_UpperChest'),
          head: lookup('C_Head'),
          left: [lookup('L_UpperArm'), lookup('L_LowerArm'), lookup('L_Hand')],
          right: [lookup('R_UpperArm'), lookup('R_LowerArm'), lookup('R_Hand')]
        };
        const requiredClips = ['idle', 'catch_ready', 'catch_receive', 'throw_casual', 'throw_strong'];
        const clipsByName = new Map(gltf.animations.map(clip => [clip.name, clip]));
        if (requiredClips.some(n => !clipsByName.has(n)) ||
            [rig.hips, rig.chest, rig.head, ...rig.left, ...rig.right].some(bone => !bone)) {
          throw new Error('캐치볼 모델에 필요한 본이나 모캡 클립이 없습니다.');
        }

        let fMesh = null, mDict = null;
        character.traverse(node => {
          if (!node.isMesh) return;
          node.castShadow = true;
          node.receiveShadow = true;
          if (node.isSkinnedMesh) node.frustumCulled = false;
          if (node.morphTargetDictionary && (node.morphTargetDictionary.blink !== undefined || node.morphTargetDictionary.joy !== undefined)) {
            fMesh = node;
            mDict = node.morphTargetDictionary;
          }
        });

        const animation = new T.AnimationMixer(character);
        const builtActions = {};
        for (const clip of gltf.animations) {
          const act = animation.clipAction(clip);
          if (LOOP_CLIPS.has(clip.name)) {
            act.setLoop(T.LoopRepeat, Infinity);
          } else {
            act.setLoop(T.LoopOnce, 1);
            act.clampWhenFinished = true;
          }
          builtActions[clip.name] = act;
        }

        // Ground character accurately in catch_ready stance
        builtActions.catch_ready.play();
        animation.update(0);
        character.updateMatrixWorld(true);
        const minY = new T.Box3().setFromObject(character, true).min.y;
        if (Number.isFinite(minY)) character.position.y -= minY;

        // Mount real TRELLIS fitted leather glove cleanly AROUND J_Bip_L_Hand
        const mountData = meta.mounts;
        const pMitt = createGlove(true, tier);
        await pMitt.userData.ready;
        pMitt.scale.set(.84, .84, 1.04);
        pMitt.position.set(...mountData.mittMountPos);
        pMitt.quaternion.set(...mountData.mittMountQuat);
        rig.left[2].add(pMitt);

        // Tuck the 5 fingers completely hidden inside the closed leather glove stalls so zero fingertips ever clip through the palm pocket
        for (const fName of ['L_Thumb1', 'L_Index1', 'L_Middle1', 'L_Ring1', 'L_Little1']) {
          const fBone = lookup(fName);
          if (fBone) fBone.scale.setScalar(0.05);
        }

        const pPocket = new T.Object3D();
        pPocket.name = `${id} mitt pocket socket`;
        pPocket.position.set(...mountData.mittPocketLocalPos);
        rig.left[2].add(pPocket);

        const pSocket = new T.Object3D();
        pSocket.name = `${id} right hand ball socket`;
        pSocket.position.set(...mountData.ballSocketLocalPos);
        rig.right[2].add(pSocket);

        await prepare(character);
        let meshCount = 0;
        character.traverse(node => {if (node.isMesh) meshCount++;});

        character.visible = false;
        hero.add(character);
        const entry = {
          character, rig, animation, builtActions,
          mitt: pMitt, mittPocket: pPocket, socket: pSocket,
          faceMesh: fMesh, morphDict: mDict, meshes: meshCount
        };
        partnerCache.set(id, entry);
        if (active && activePartner === id) bindPartnerEntry(id, entry);
        return entry;
      }).catch(error => {
        partnerPromises.delete(id);
        console.error('캐치볼 모델 준비 오류', error);
        if (active && activePartner === id) {
          transition('error', 0, `${CATCHBALL_PARTNER_NAMES[id] || '파트너'}을 불러오지 못했어. 라커룸에서 다시 시작해.`);
        }
      });
      partnerPromises.set(id, p);
    }
    return partnerPromises.get(id);
  }

  function start(count, {vr, throwHand, rewardReady, partner = 'chatjip'}) {
    if (active) return false;
    activePartner = catchballPartner(partner);
    loaded = false;
    active = root.visible = true;
    immersive = vr;
    hand = throwHand;
    total = catchballCount(count);
    pitches = catchballPitches(total);
    exchange = 1;
    catches = misses = streak = bestStreak = 0;
    flight = charge = null;
    centered = gloveTracked = handTracked = false;
    ballOwner = 'hand';
    transferT = 1;
    transferDur = .13;
    lastXr = null;
    previewLocked = false;
    playerCatchSnap = -1;
    exprMode = 'fun';
    exprTimer = 0;
    lastLine = resultText = '';
    summaryText = rewardReady ? '' : FREE_PLAY;
    const mountTargets = [ball, glove];
    if (pitchingHand) mountTargets.push(pitchingHand);
    mounts = mountTargets.map(object => {
      const state = {object, parent: object.parent, position: object.position.clone(), rotation: object.quaternion.clone(),
        scale: object.scale.clone(), visible: object.visible};
      root.add(object);
      object.visible = false;
      return state;
    });
    target.copy(aim);
    hero.visible = false;
    ring.visible = false;
    gripHalo.visible = false;
    hud.hidden = vr;
    power.hidden = true;
    document.body.classList.add('in-catchball');
    managerVoice.unlock();
    void managerVoice.preloadCatchball(activePartner);
    transition('loading', 0, `${partnerName()}을 기다리는 중`);
    void loadModel(activePartner);
    return true;
  }

  function stop() {
    if (!active) return;
    active = root.visible = false;
    previewLocked = false;
    playerCatchSnap = -1;
    ballOwner = 'none';
    lastXr = null;
    gripHalo.visible = false;
    managerVoice.stop();
    mounts.forEach(({object, parent, position, rotation, scale, visible}) => {
      parent.add(object);
      object.position.copy(position);
      object.quaternion.copy(rotation);
      object.scale.copy(scale);
      object.visible = visible;
    });
    mounts = [];
    flight = charge = null;
    phase = 'idle';
    hud.hidden = true;
    document.body.classList.remove('in-catchball');
  }

  function center(headPosition) {
    head.copy(headPosition);
    catchZ = head.z - (immersive ? .52 : 1.16);
    playerBall.set(head.x + (hand === 'right' ? .23 : -.23), head.y - .34, catchZ);
    if (!immersive) {
      gloveTarget.set(head.x, head.y - .34, catchZ);
      glove.position.copy(gloveTarget);
    }
    if (board) board.position.set(head.x, head.y - .88, head.z - 2.35);
    centered = true;
  }

  function pointAt(x, y, z, out) {
    const rect = canvas.getBoundingClientRect();
    pointer.set((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2);
    ray.setFromCamera(pointer, camera);
    plane.constant = -z;
    ray.ray.intersectPlane(plane, out);
  }

  function move(x, y) {
    if (!active || immersive || !centered) return;
    if (phase === 'ready') {
      pointAt(x, y, aim.z, target);
    } else {
      pointAt(x, y, catchZ, gloveTarget);
      gloveTarget.z = catchZ;
    }
  }

  function beginGloveTransfer(xr, {gripNow = false} = {}) {
    transferFrom.copy(glovePocket);
    transferT = 0;
    transferDur = gripNow ? .10 : .14;
    ballOwner = gripNow ? 'gripped' : 'transfer';
    sound('catch', .18);
    xr?.pulseGlove?.(.16, 16);
    xr?.haptic?.(gripNow ? .28 : .20, gripNow ? 22 : 16);
  }

  function advanceResultToReady(statusMsg) {
    if (exchange === Math.floor(total / 2)) announce('catch_halfway');
    exchange++;
    transition('ready', 0, statusMsg);
  }

  function hold(now) {
    if (charge !== null) return false;
    const canEarlyGrab = immersive && phase === 'result' && phaseElapsed >= CATCHBALL_RESULT_BUFFER_AT &&
      exchange < total && resultText !== '놓침';
    if (phase !== 'ready' && !canEarlyGrab) return false;
    if (canEarlyGrab) advanceResultToReady('공 쥠 · 팔을 휘둘러 릴리즈');
    charge = now;
    if (immersive) {
      if (ballOwner === 'glove') beginGloveTransfer(lastXr, {gripNow: true});
      else {
        ballOwner = 'gripped';
        lastXr?.haptic?.(.24, 20);
      }
      statusText = '공 쥠 · 팔을 휘둘러 릴리즈';
      syncHud();
    }
    return true;
  }

  function cancel() {
    charge = null;
    power.hidden = true;
    if (immersive && phase === 'ready' && ballOwner === 'gripped') {
      ballOwner = 'hand';
      statusText = '공 잡힘 · 트리거/그립을 쥐었다 놓아 송구';
      syncHud();
    }
  }

  function chargeRatio(now) {
    return clamp((now - charge) / 940, 0, 1);
  }

  function launch(startPos, endPos, speed, arc, duration = null) {
    from.copy(startPos);
    to.copy(endPos);
    flight = {elapsed: 0, duration: duration ?? clamp(from.distanceTo(to) * 3.6 / speed, .25, 1.18), arc};
    ball.position.copy(from);
    ball.visible = true;
  }

  function releaseWeb(now) {
    if (charge === null || phase !== 'ready') return;
    const speed = 53 + chargeRatio(now) * 59;
    cancel();
    ballOwner = 'flight';
    quality = gradeCatchballThrow(speed, target.distanceTo(aim));
    launch(playerBall, target, speed, .13);
    transition('playerFlight', 0, `${partnerName()}에게 가는 중`);
  }

  function releaseVR(delivery) {
    if (charge === null || phase !== 'ready') return;
    cancel();
    const profile = resolveCatchballVRThrow(delivery?.raw);
    if (!profile) return;
    const {origin, direction} = delivery;
    const speed = profile.speedKmh;
    point.set(aim.x - origin.x, aim.y - origin.y, aim.z - origin.z).normalize();
    axis.copy(direction).normalize();
    const alignment = point.dot(axis);
    if (alignment > profile.assistDot) axis.lerp(point, .74).normalize();
    const distance = axis.z < -.13 ? (aim.z - origin.z) / axis.z : 3.8;
    const forward = axis.z < -.13 && distance > 0;
    landing.copy(origin).addScaledVector(axis, clamp(distance, .35, 16));
    quality = gradeCatchballThrow(speed, forward ? landing.distanceTo(aim) : Infinity);
    ballOwner = 'flight';
    launch(origin, landing, speed, profile.arc);
    sound('pitch', speed >= 88 ? .52 : .34);
    lastXr?.haptic?.(clamp(.20 + delivery.raw * .08, .22, .52), 28);
    transition('playerFlight', 0, `${partnerName()}에게 가는 중`);
  }

  function aimBone(bone, localAxis, destination, weight) {
    if (weight <= 0.001) return;
    bone.getWorldPosition(point);
    aimPoint.copy(destination).sub(point);
    if (aimPoint.lengthSq() < 1e-6) return;
    aimPoint.normalize();
    bone.getWorldQuaternion(a);
    axis.copy(localAxis).applyQuaternion(a);
    delta.setFromUnitVectors(axis, aimPoint);
    bone.parent.getWorldQuaternion(b).invert();
    a.premultiply(delta).premultiply(b);
    bone.quaternion.slerp(a, weight);
    bone.updateWorldMatrix(false, true);
  }

  const reachPos = new T.Vector3();
  function poseCharacter(dt) {
    if (!mixer) return;
    mixer.update(dt);
    updateFacialMorphs(dt);
    model.updateMatrixWorld(true);
    if (previewLocked) return;

    if (phase === 'playerFlight' || phase === 'incoming') {
      aimBone(bones.head, eyeAxis, ball.position, .22);
    }

    if (phase === 'playerFlight' && flight && quality !== 'wild') {
      const u = clamp(flight.elapsed / Math.max(flight.duration, .01), 0, 1);
      const trackW = smooth(u, .25, .92) * .48;
      if (trackW > .01) {
        const dx = clamp(catchTarget.x - aim.x, -.24, .28);
        const dy = clamp(catchTarget.y - aim.y, -.24, .28);
        reachPos.set(hero.position.x + .22 + dx, 1.29 + dy, hero.position.z + .40);
        aimBone(bones.left[0], leftArmAxis, reachPos, trackW * .55);
        aimBone(bones.left[1], leftArmAxis, reachPos, trackW * .75);
      }
    }

    bones.hips.getWorldPosition(point);
    shadow.position.set(point.x - hero.position.x, .0035, point.z - hero.position.z);
  }

  function warn() {
    const pitch = pitches[exchange - 1];
    const webRange = Math.min(.43, Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * camera.aspect * 1.16 * .82);
    landing.set(
      head.x + (immersive ? (hand === 'right' ? -.19 : .19) : 0) + pitch.x * (immersive ? .23 : webRange),
      head.y - (immersive ? .36 : .10) + pitch.y * (immersive ? .23 : .15),
      catchZ
    );
    activeThrowClip = pitch.strong ? 'throw_strong' : 'throw_casual';
    const relTime = partnerMeta().clips[activeThrowClip].releaseTime;
    warnDelay = pitch.strong ? .72 : .04;
    throwStarted = false;
    if (pitch.strong) {
      setExpression('fun', 2.0);
      announce(exchange % 2 ? 'catch_hard_warn_1' : 'catch_hard_warn_2');
    }
    transition('windup', warnDelay + relTime, pitch.strong ? '빠른 공 · 미트 준비' : '받을 준비');
  }

  function finishCatch(xr, distance) {
    const grade = gradeGloveCatch(distance), pitch = pitches[exchange - 1];
    if (grade === 'miss') {
      misses++;
      streak = 0;
      resultText = '놓침';
      ballOwner = 'none';
      setExpression('fun', 1.4);
      announce(exchange % 2 ? 'catch_miss_1' : 'catch_miss_2');
    } else {
      catches++;
      streak++;
      bestStreak = Math.max(streak, bestStreak);
      resultText = grade === 'perfect' ? '나이스 캐치' : '포구 성공';
      ballOwner = 'glove';
      playerCatchSnap = 0;
      setExpression('joy', 1.8);
      sound('catch', (grade === 'perfect' ? .82 : .64) + (pitch.strong ? .12 : 0));
      xr?.pulseGlove(grade === 'perfect' ? .72 : .47, pitch.strong ? 84 : 60);
      if (pitch.strong) announce(exchange % 2 ? 'catch_hard_ok_1' : 'catch_hard_ok_2');
      else if (streak === 3) announce('catch_streak');
      else announce(grade === 'perfect' ? 'catch_good_1' : 'catch_good_2');
    }
    transition('result', 1.15, resultText);
  }

  function updatePlayerGloveWeb(dt) {
    glove.position.lerp(gloveTarget, 1 - Math.exp(-dt * 27));
    const mirror = hand === 'left' ? -1 : 1;
    glove.scale.set(mirror, 1, 1);

    if (playerCatchSnap >= 0) {
      playerCatchSnap += dt;
      const t = playerCatchSnap;
      if (t >= .68) {
        playerCatchSnap = -1;
        glove.quaternion.identity();
      } else {
        const impact = smooth(t, 0, .07) * (1 - smooth(t, .08, .20));
        const pull = smooth(t, .06, .26) * (1 - smooth(t, .38, .66));
        gloveSnapOffset.set(
          mirror * (.11 * pull),
          -.06 * pull + .018 * impact,
          .075 * impact + .10 * pull
        );
        glove.position.add(gloveSnapOffset);
        gloveSnapEuler.set(
          -.18 * impact + .34 * pull,
          mirror * (.68 * pull),
          mirror * (-.28 * pull)
        );
        glove.quaternion.setFromEuler(gloveSnapEuler);
      }
    } else {
      glove.quaternion.identity();
    }
  }

  function update(dt, now, xr, headPosition) {
    if (!active) return;
    lastXr = xr || null;
    if (!centered && headPosition) center(headPosition);
    if (phase === 'loading' && loaded && centered) {
      hero.visible = true;
      ballOwner = 'hand';
      setExpression('joy', 2.2);
      announce('catch_intro');
      transition('intro', 1.5, immersive ? '던지는 손의 트리거 또는 그립을 잡았다 놓아 던져' : '미트를 겨냥하고 화면을 눌렀다 놓아 던져');
    }
    if (!loaded || !centered || phase === 'error') return;

    if (previewLocked) {
      if (pitchingHand) pitchingHand.visible = false;
      gripHalo.visible = false;
      poseCharacter(0);
      return;
    }

    const vrGlove = immersive ? xr?.getGlove?.(hand) : null;
    const vrPrimary = immersive ? xr?.primary?.() : null;
    const gloveWasTracked = gloveTracked;
    prevPocket.copy(glovePocket);
    gloveTracked = !immersive || !!vrGlove;
    handTracked = !!vrPrimary;
    glove.visible = gloveTracked && phase !== 'finished' && (immersive || ['windup', 'incoming', 'result'].includes(phase));
    if (vrGlove) {
      glove.position.copy(vrGlove.position);
      glove.quaternion.copy(vrGlove.rotation);
      glove.scale.set(vrGlove.scaleX, 1, 1);
    } else if (!immersive) {
      updatePlayerGloveWeb(dt);
    }
    glovePocket.set(0, -.017, .035).applyQuaternion(glove.quaternion).add(glove.position);
    if (!immersive) glovePocket.z = catchZ;

    if (immersive && vrPrimary) xr.ballInHand(handPos, vrPrimary);
    if (pitchingHand) {
      pitchingHand.visible = immersive && handTracked && phase !== 'finished';
      if (pitchingHand.visible) {
        pitchingHand.position.copy(handPos);
        pitchingHand.quaternion.copy(vrPrimary.q);
        pitchingHand.scale.set(hand === 'left' ? -1 : 1, 1, 1);
        const fingers = pitchingHand.morphTargetInfluences;
        if (fingers && fingers.length) {
          fingers[0] = T.MathUtils.damp(fingers[0], catchballFingerTarget(ballOwner), 26, dt);
        }
      }
    }

    phaseElapsed += dt;
    remaining -= dt;

    // Proximity glove-to-hand pickup: bring throwing hand near the glove pocket to transfer the ball naturally!
    if (immersive && handTracked && gloveTracked && ballOwner === 'glove') {
      const canPickup = phase === 'ready' ||
        (phase === 'result' && phaseElapsed >= CATCHBALL_RESULT_BUFFER_AT && exchange < total && resultText !== '놓침');
      if (canPickup && handPos.distanceTo(glovePocket) <= CATCHBALL_PICKUP_DISTANCE) {
        if (phase === 'result') advanceResultToReady('공 잡힘 · 트리거/그립을 쥐었다 놓아 송구');
        else {
          statusText = '공 잡힘 · 트리거/그립을 쥐었다 놓아 송구';
          syncHud();
        }
        beginGloveTransfer(xr, {gripNow: false});
      }
    }

    if (phase === 'windup' && !throwStarted && phaseElapsed >= warnDelay) {
      throwStarted = true;
      playClip(activeThrowClip, {fade: .12, reset: true});
    }

    if ((phase === 'playerFlight' || phase === 'incoming') && flight) {
      const previous = flight.elapsed;
      flight.elapsed = Math.min(flight.duration, flight.elapsed + dt);
      const t = flight.elapsed / flight.duration;
      ball.position.lerpVectors(from, to, t);
      ball.position.y += 4 * flight.arc * t * (1 - t);
      ball.rotateX(dt * 18);
      if (phase === 'playerFlight') catchTarget.copy(to);
      if (t >= 1) {
        if (phase === 'playerFlight') {
          ballOwner = quality === 'wild' ? 'none' : 'partner';
          if (quality === 'wild') {
            setExpression('angry', 1.5);
            announce('catch_player_wild');
          } else if (quality === 'hard') {
            setExpression('joy', 1.4);
            announce('catch_player_hard');
          } else if (exchange === 1 || exchange % 4 === 0) {
            announce('catch_first');
          }
          if (quality !== 'wild') sound('catch', quality === 'hard' ? .58 : .43);
          const recvDur = quality === 'wild' ? .92 : partnerMeta().clips.catch_receive.duration;
          transition('received', recvDur, quality === 'wild' ? '빗나간 공' : quality === 'hard' ? '빠른 송구' : '좋은 송구');
        } else {
          const fraction = clamp((flight.duration - previous) / Math.max(dt, .001), 0, 1);
          point.copy(glovePocket);
          if (gloveWasTracked) point.lerpVectors(prevPocket, glovePocket, fraction);
          finishCatch(xr, gloveTracked ? to.distanceTo(point) : Infinity);
        }
      }
    }

    poseCharacter(dt);

    if (phase === 'intro' && remaining <= 0) {
      ballOwner = 'hand';
      transition('ready', 0, immersive ? '공 잡힘 · 트리거/그립을 쥐었다 놓아 송구' : '네가 던질 차례');
    } else if (phase === 'received' && remaining <= 0) {
      warn();
    } else if (phase === 'windup' && remaining <= 0) {
      remaining = 0;
      ballOwner = 'flight';
      socket.getWorldPosition(point);
      const pitch = pitches[exchange - 1];
      launch(point, landing, pitch.speedKmh, pitch.strong ? .06 : .17);
      sound('pitch', pitch.strong ? .55 : .33);
      transition('incoming', 0, Math.round(pitch.speedKmh) + ' km/h · 미트를 공 쪽으로');
    } else if (phase === 'result' && remaining <= 0) {
      if (exchange >= total) {
        ballOwner = 'none';
        const summary = onFinish({total, catches, bestStreak, partner: activePartner});
        if (summary?.rewarded) {
          const px = summary.pitchingXp || {};
          const parts = [`${partnerName()} 친밀도 +${summary.bond}`];
          if (px.control) parts.push('제구 +' + px.control + 'XP');
          if (px.movement) parts.push('구위 +' + px.movement + 'XP');
          if (px.velocity) parts.push('구속 +' + px.velocity + 'XP');
          if (summary.control) parts.push('제구 LV+' + summary.control);
          if (summary.nextInGames) parts.push('다음 초대 ' + summary.nextInGames + '경기 후');
          summaryText = parts.join(' · ');
        }
        setExpression('joy', 4.0);
        announce(catches / total >= .85 ? 'catch_finish_great' : 'catch_finish_ok');
        transition('finished', 0, '캐치볼 완료');
      } else {
        if (immersive && ballOwner === 'none') ballOwner = gloveTracked ? 'glove' : 'hand';
        const nextPrompt = immersive
          ? (ballOwner === 'glove' ? '글러브에 손을 대거나 트리거를 쥐어 공 잡기' : '공 잡힘 · 트리거/그립을 쥐었다 놓아 송구')
          : '네가 던질 차례';
        advanceResultToReady(nextPrompt);
      }
    }

    if (phase === 'intro') {
      if (immersive) {
        ball.visible = handTracked;
        if (ball.visible) {
          ball.position.copy(handPos);
          ball.quaternion.copy(vrPrimary.q);
        }
      } else {
        ball.visible = true;
        ball.position.copy(playerBall);
      }
    } else if (phase === 'ready') {
      if (!immersive) {
        ball.visible = true;
        ball.position.copy(playerBall);
      } else if (ballOwner === 'glove') {
        ball.visible = gloveTracked;
        if (ball.visible) ball.position.copy(glovePocket);
      } else if (ballOwner === 'transfer' || (ballOwner === 'gripped' && transferT < 1)) {
        transferT = Math.min(1, transferT + dt / Math.max(transferDur, .02));
        const e = 1 - Math.pow(1 - transferT, 3);
        const dest = handTracked ? handPos : glovePocket;
        ball.visible = handTracked || gloveTracked;
        if (ball.visible) {
          ball.position.lerpVectors(transferFrom, dest, e);
          ball.position.y += .045 * Math.sin(Math.PI * e);
          if (vrPrimary) ball.quaternion.copy(vrPrimary.q);
        }
        if (transferT >= 1 && ballOwner === 'transfer') ballOwner = 'hand';
      } else {
        ball.visible = handTracked;
        if (ball.visible) {
          ball.position.copy(handPos);
          ball.quaternion.copy(vrPrimary.q);
        }
      }
    } else if (phase === 'received') {
      if (quality === 'wild') {
        ball.visible = false;
      } else {
        ball.visible = true;
        const recvMeta = partnerMeta().clips.catch_receive;
        const transferTime = recvMeta.duration * recvMeta.transferNorm;
        (phaseElapsed < transferTime ? mittPocket : socket).getWorldPosition(ball.position);
      }
    } else if (phase === 'windup') {
      ball.visible = true;
      socket.getWorldPosition(ball.position);
    } else if (phase === 'result' || phase === 'finished') {
      ball.visible = phase === 'result' && resultText !== '놓침' && gloveTracked && ballOwner === 'glove';
      if (ball.visible) ball.position.copy(glovePocket);
    }

    gripHalo.visible = immersive && phase === 'ready' && ball.visible && ballOwner === 'gripped';
    if (gripHalo.visible) {
      gripHalo.position.copy(ball.position);
      gripHalo.lookAt(head);
      gripHalo.scale.setScalar(1 + .06 * Math.sin(now * .012));
    }

    ring.visible = phase === 'ready' && !immersive;
    if (ring.visible) {
      ring.position.copy(target);
      ring.material.color.set(0xf7cb78);
      ring.material.opacity = .69;
    }
    power.hidden = immersive || charge === null || phase !== 'ready';
    if (!power.hidden) power.value = chargeRatio(now);
  }

  function setPosePreview(clipName, normTime = 0, {showBall = true, hideRing = true} = {}) {
    if (!loaded || !actions[clipName]) return false;
    previewLocked = true;
    hero.visible = true;
    if (hideRing) ring.visible = false;
    glove.visible = false;
    for (const act of Object.values(actions)) act.stop();
    const act = actions[clipName];
    const dur = act.getClip().duration;
    act.enabled = true;
    act.reset();
    act.setEffectiveWeight(1);
    act.play();
    act.time = clamp(normTime, 0, 1) * dur;
    currentClip = clipName;
    mixer.update(0);
    model.updateMatrixWorld(true);
    bones.hips.getWorldPosition(point);
    shadow.position.set(point.x - hero.position.x, .0035, point.z - hero.position.z);

    if (showBall) {
      if (clipName === 'catch_receive') {
        ball.visible = true;
        const transferNorm = partnerMeta().clips.catch_receive.transferNorm;
        (normTime < transferNorm ? mittPocket : socket).getWorldPosition(ball.position);
      } else if (clipName === 'throw_casual' || clipName === 'throw_strong') {
        const relNorm = partnerMeta().clips[clipName].releaseNorm;
        ball.visible = normTime <= relNorm + .03;
        if (ball.visible) socket.getWorldPosition(ball.position);
      } else {
        ball.visible = false;
      }
    } else {
      ball.visible = false;
    }
    return true;
  }

  function clearPosePreview() {
    previewLocked = false;
  }

  function snapshot() {
    return {
      active, loaded, phase, clip: currentClip, partner: activePartner, partnerName: partnerName(),
      ballOwner, pitchingHandVisible: !!(pitchingHand && pitchingHand.visible),
      exchange, total, catches, misses, streak,
      partnerVisible: active && hero.visible && !!model, partnerMeshes: meshes, partnerPos: hero.position.toArray(),
      chatjipVisible: active && hero.visible && !!model, chatjipMeshes: meshes,
      chatjipPos: hero.position.toArray(), glovePos: glove.position.toArray(), ballPos: ball.position.toArray(),
      clips: Object.keys(actions), lastLine
    };
  }

  return {
    get active() {return active;},
    start, stop, move, hold, cancel, releaseWeb, releaseVR, update, snapshot,
    setPosePreview, clearPosePreview
  };
}
