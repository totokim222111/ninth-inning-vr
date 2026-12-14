import * as T from 'three';

const PITCH_TINTS = {
  fast: [1.0, .94, .82],
  slider: [1.0, .74, .58],
  curve: [.72, .94, .92],
  change: [.86, .80, 1.0]
};

const HIT_STYLES = {
  graze: { life: .15, width: .86, alpha: .66, rgb: [.96, .93, .84] },
  end: { life: .22, width: 1.08, alpha: .82, rgb: [1.0, .86, .52] },
  handle: { life: .20, width: .98, alpha: .78, rgb: [.98, .79, .46] },
  barrel: { life: .48, width: 1.48, alpha: .95, rgb: [1.0, .84, .34] },
  heavy: { life: .84, width: 1.88, alpha: .99, rgb: [1.0, .62, .16] },
  throw: { life: .34, width: 1.24, alpha: .88, rgb: [.56, .95, 1.0] }
};

// The trail ages on the simulation clock and has a legible width in both eyes.
export function createBallTrail(parent) {
  const capacity = 64, points = new Float32Array(capacity * 6), colors = new Float32Array(capacity * 8), indices = [];
  for (let i = 0; i < capacity - 1; i++) {
    const a = 2 * i; indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }
  const geometry = new T.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new T.BufferAttribute(points, 3).setUsage(T.DynamicDrawUsage));
  geometry.setAttribute('color', new T.BufferAttribute(colors, 4).setUsage(T.DynamicDrawUsage));
  // These ribbons and rings have no thickness. One double-sided pass
  // covers both eyes even when the ribbon turns edge-on to the player.
  const trail = new T.Mesh(geometry, new T.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false,
    side: T.DoubleSide, forceSinglePass: true, toneMapped: false
  }));
  trail.frustumCulled = false; trail.visible = false; parent.add(trail);

  const canvas = document.createElement('canvas'); canvas.width = 64; canvas.height = 64;
  const ctx = canvas.getContext('2d'), glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, 'rgba(255,255,255,1)'); glow.addColorStop(.24, 'rgba(255,248,210,1)');
  glow.addColorStop(.39, 'rgba(255,233,161,.84)'); glow.addColorStop(.53, 'rgba(31,48,40,.66)');
  glow.addColorStop(.72, 'rgba(38,48,40,.20)'); glow.addColorStop(1, 'rgba(38,48,40,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, 64, 64);
  const marker = new T.Sprite(new T.SpriteMaterial({
    map: new T.CanvasTexture(canvas), transparent: true, depthWrite: false,
    sizeAttenuation: false, toneMapped: false
  }));
  marker.visible = false; parent.add(marker);

  const history = [], eye = new T.Vector3(), sight = new T.Vector3(), along = new T.Vector3(), width = new T.Vector3();
  let hitStyle = HIT_STYLES.barrel;

  function reset(point, time, cue) {
    history.length = 0; trail.visible = false; marker.visible = false;
    hitStyle = cue ? (cue.heavy ? HIT_STYLES.heavy : HIT_STYLES[cue.kind] || HIT_STYLES.barrel) : HIT_STYLES.barrel;
    if (point) history.push({ x: point.x, y: point.y, z: point.z, time });
  }

  function update(ball, camera, time, flight, pitchType, isThrow = false) {
    if (!ball) { reset(); return; }
    eye.setFromMatrixPosition(camera.matrixWorld);
    const range = eye.distanceTo(ball);
    const style = isThrow ? HIT_STYLES.throw : flight ? hitStyle : null;
    const life = style ? style.life : .088;
    marker.visible = range > 3; marker.position.copy(ball);
    marker.scale.setScalar(isThrow ? .015 : flight ? (style === HIT_STYLES.heavy ? .023 : .018) : .011);
    marker.material.opacity = T.MathUtils.clamp((range - 3) / 9, 0, 1);
    const last = history.at(-1);
    if (!last || Math.hypot(ball.x - last.x, ball.y - last.y, ball.z - last.z) > .004)
      history.push({ x: ball.x, y: ball.y, z: ball.z, time });
    while (history.length && (time - history[0].time > life || history.length > capacity)) history.shift();
    trail.visible = history.length > 1;
    if (!trail.visible) return;
    const rgb = style ? style.rgb : (PITCH_TINTS[pitchType] || PITCH_TINTS.fast);
    const widthScale = style ? style.width : .80;
    const baseAlpha = style ? style.alpha : .58;
    for (let i = 0; i < history.length; i++) {
      const p = history[i], next = history[i + 1] || p, prev = history[i - 1] || p;
      along.subVectors(next, prev); sight.subVectors(eye, p); width.crossVectors(along, sight);
      if (width.lengthSq() < 1e-8) width.setFromMatrixColumn(camera.matrixWorld, 0);
      const fade = 1 - (time - p.time) / life;
      width.setLength(T.MathUtils.clamp(sight.length() * .00125, .012, .16) * fade * widthScale);
      for (let j = 0; j < 2; j++) {
        const sign = j ? 1 : -1, k = 2 * i + j;
        points[3 * k] = p.x + width.x * sign; points[3 * k + 1] = p.y + width.y * sign; points[3 * k + 2] = p.z + width.z * sign;
        colors[4 * k] = rgb[0]; colors[4 * k + 1] = rgb[1]; colors[4 * k + 2] = rgb[2];
        colors[4 * k + 3] = fade * baseAlpha;
      }
    }
    geometry.setDrawRange(0, 6 * (history.length - 1));
    geometry.attributes.position.needsUpdate = true; geometry.attributes.color.needsUpdate = true;
  }
  function setZoneHighlight(active) {
    trail.material.color.setHex(active ? 0xffe5a5 : 0xffffff);
    trail.material.opacity = active ? .95 : 1;
  }
  return { reset, update, setZoneHighlight };
}

// Pooled 3D impact ring, radial spark streaks and fast-swing bat ribbon.
// Pre-allocated once so Quest 2 72Hz frames never allocate during contact.
// pointLight: when enabled, the PointLight stays visible at intensity 0 so lit
// programs compile once at startup (zero mid-swing recompile). Quest 2 VR keeps
// it disabled by default (additive flash alone) to avoid per-pixel point-light cost.
export function createImpactVFX(parent, { pointLight = true } = {}) {
  let usePointLight = !!pointLight;
  const ringMat = new T.MeshBasicMaterial({
    color: 0xffd778, transparent: true, opacity: 0, depthWrite: false,
    side: T.DoubleSide, forceSinglePass: true, blending: T.AdditiveBlending, toneMapped: false
  });
  const ring = new T.Mesh(new T.RingGeometry(.045, .086, 28), ringMat);
  ring.visible = false; ring.renderOrder = 8; parent.add(ring);

  const ring2Mat = new T.MeshBasicMaterial({
    color: 0xfff0b2, transparent: true, opacity: 0, depthWrite: false,
    side: T.DoubleSide, forceSinglePass: true, blending: T.AdditiveBlending, toneMapped: false
  });
  const ring2 = new T.Mesh(new T.RingGeometry(.055, .076, 28), ring2Mat);
  ring2.visible = false; ring2.renderOrder = 8; parent.add(ring2);

  const flashMat = new T.MeshBasicMaterial({
    color: 0xfff8de, transparent: true, opacity: 0, depthWrite: false,
    blending: T.AdditiveBlending, toneMapped: false
  });
  const flash = new T.Mesh(new T.SphereGeometry(.058, 10, 8), flashMat);
  flash.visible = false; flash.renderOrder = 9; parent.add(flash);

  const SPARKS = 24;
  const sparkGeo = new T.BoxGeometry(.010, .010, .062);
  const sparkMat = new T.MeshBasicMaterial({
    color: 0xffe6a3, transparent: true, opacity: 0, depthWrite: false,
    blending: T.AdditiveBlending, toneMapped: false
  });
  const sparks = new T.InstancedMesh(sparkGeo, sparkMat, SPARKS);
  sparks.frustumCulled = false; sparks.visible = false; sparks.renderOrder = 8;
  parent.add(sparks);

  const particles = Array.from({ length: SPARKS }, () => ({
    p: new T.Vector3(), v: new T.Vector3(), life: 0, max: .25, size: 1
  }));

  // Bat swing ribbon (12 trail samples along barrel tip -> mid-barrel).
  const BAT_CAP = 12;
  const batPos = new Float32Array(BAT_CAP * 6), batCol = new Float32Array(BAT_CAP * 8), batIdx = [];
  for (let i = 0; i < BAT_CAP - 1; i++) {
    const a = 2 * i; batIdx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }
  const batGeo = new T.BufferGeometry();
  batGeo.setIndex(batIdx);
  batGeo.setAttribute('position', new T.BufferAttribute(batPos, 3).setUsage(T.DynamicDrawUsage));
  batGeo.setAttribute('color', new T.BufferAttribute(batCol, 4).setUsage(T.DynamicDrawUsage));
  const batRibbon = new T.Mesh(batGeo, new T.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false,
    side: T.DoubleSide, forceSinglePass: true, blending: T.AdditiveBlending, toneMapped: false
  }));
  batRibbon.frustumCulled = false; batRibbon.visible = false; batRibbon.renderOrder = 7;
  parent.add(batRibbon);

  const batSamples = [];
  const prevTip = new T.Vector3();
  let hasPrevTip = false, batClock = 0;

  let ringAge = 0, ringLife = 0, ringMaxScale = 1, activeSparks = 0;
  const dummy = new T.Object3D(), up = new T.Vector3(0, 1, 0), dir = new T.Vector3(), sideA = new T.Vector3(), sideB = new T.Vector3(), tmp = new T.Vector3();

  // Dynamic plate impact point light (kept visible at intensity 0 when enabled so
  // Three.js never toggles NUM_POINT_LIGHTS mid-swing and triggers shader recompile).
  const impactLight = new T.PointLight(0xffd074, 0, 7.5, 1.8);
  impactLight.visible = usePointLight;
  parent.add(impactLight);
  let lightActive = false, lightAge = 0, lightLife = 0, lightPeak = 0;
  function setPointLight(enabled) {
    usePointLight = !!enabled;
    impactLight.visible = usePointLight;
    if (!usePointLight) { impactLight.intensity = 0; lightActive = false; }
  }

  // Release glimmer & mitt catch shock ring (pooled)
  const auxRingMat = new T.MeshBasicMaterial({
    color: 0xaef6e8, transparent: true, opacity: 0, depthWrite: false,
    side: T.DoubleSide, forceSinglePass: true, blending: T.AdditiveBlending, toneMapped: false
  });
  const auxRing = new T.Mesh(new T.RingGeometry(.04, .085, 24), auxRingMat);
  auxRing.visible = false; auxRing.renderOrder = 8; parent.add(auxRing);
  let auxAge = 0, auxLife = 0, auxScale = 1;

  // Field dirt / turf dust puff pool (bounce, slide, dive)
  const DUST_N = 14;
  const dustGeo = new T.SphereGeometry(.075, 6, 5);
  const dustMat = new T.MeshBasicMaterial({
    color: 0xcab08a, transparent: true, opacity: 0, depthWrite: false
  });
  const dustMesh = new T.InstancedMesh(dustGeo, dustMat, DUST_N);
  dustMesh.frustumCulled = false; dustMesh.visible = false; dustMesh.renderOrder = 4;
  parent.add(dustMesh);
  const dustParts = Array.from({ length: DUST_N }, () => ({
    p: new T.Vector3(), v: new T.Vector3(), life: 0, max: .45, size: 1
  }));
  function setDensity(density) {
    sparks.count=Math.round(SPARKS*density);
    dustMesh.count=Math.round(DUST_N*density);
  }

  // 3D Landing zone reticle for fly balls & outfield hits (shows exact catch drama!)
  const landGroup = new T.Group();
  landGroup.visible = false;
  const landOuter = new T.Mesh(
    new T.RingGeometry(1.18, 1.38, 36).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xffd269, transparent: true, opacity: .66, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, toneMapped: false })
  );
  const landInner = new T.Mesh(
    new T.RingGeometry(.18, .32, 28).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0x99f2db, transparent: true, opacity: .88, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, toneMapped: false })
  );
  landGroup.add(landOuter, landInner);
  landGroup.renderOrder = 5;
  parent.add(landGroup);

  function releaseFlash(point, pitchType = 'fast') {
    if (!point) return;
    const tint = PITCH_TINTS[pitchType] || PITCH_TINTS.fast;
    auxRing.position.set(point.x, point.y, point.z);
    auxRingMat.color.setRGB(tint[0], tint[1], tint[2]);
    auxAge = 0; auxLife = .19; auxScale = 3.6;
    auxRing.scale.setScalar(.35);
    auxRing.visible = true;
  }

  function catchBurst(point, strikeout = false) {
    if (!point) return;
    auxRing.position.set(point.x, point.y, point.z);
    auxRingMat.color.setHex(strikeout ? 0x80ffea : 0xfff0c2);
    auxAge = 0; auxLife = strikeout ? .34 : .20; auxScale = strikeout ? 6.8 : 3.4;
    auxRing.scale.setScalar(.35);
    auxRing.visible = true;
    if (strikeout && usePointLight) {
      impactLight.position.set(point.x, point.y + .2, point.z);
      impactLight.color.setHex(0x88f7e4);
      lightActive = true; lightAge = 0; lightLife = .26; lightPeak = 3.2;
      impactLight.intensity = lightPeak;
    }
  }

  function dustBurst(point, scaleAmt = 1, tint = 0xcab08a) {
    if (!point) return;
    dustMat.color.setHex(tint);
    for (let i = 0; i < dustMesh.count; i++) {
      const d = dustParts[i];
      const th = (i / dustMesh.count) * Math.PI * 2 + Math.random() * .4;
      const spd = (.65 + Math.random() * 1.45) * scaleAmt;
      d.p.set(point.x + Math.cos(th) * .08, Math.max(.05, point.y), point.z + Math.sin(th) * .08);
      d.v.set(Math.cos(th) * spd, (.7 + Math.random() * 1.15) * scaleAmt, Math.sin(th) * spd);
      d.max = (.38 + Math.random() * .26) * Math.min(1.4, scaleAmt);
      d.life = d.max;
      d.size = (.7 + Math.random() * .9) * scaleAmt;
    }
    dustMesh.visible = true;
  }

  function updateLanding(point, progress, active) {
    if (!active || !point) { landGroup.visible = false; return; }
    landGroup.visible = true;
    landGroup.position.set(point.x, .045, point.z);
    const p = T.MathUtils.clamp(progress, 0, 1);
    const shrink = 1.0 - p * .72;
    landOuter.scale.setScalar(.75 + shrink * .55);
    landOuter.material.opacity = .32 + p * .48;
    landInner.scale.setScalar(.35 + (1 - p) * 2.4);
    landInner.material.opacity = .45 + p * .50;
  }

  function burst(point, outgoingVel, cue) {
    if (!point) return;
    const isHeavy = !!cue?.heavy;
    const isBarrel = cue?.kind === 'barrel';
    const isGraze = cue?.kind === 'graze';
    // A jam off the handle is dull and woody, a ball off the end pale and thin:
    // the mis-hits read differently from each other, not just from the barrel.
    const isHandle = cue?.kind === 'handle';

    ring.position.set(point.x, point.y, point.z);
    ring2.position.set(point.x, point.y, point.z);
    flash.position.set(point.x, point.y, point.z);
    ringAge = 0;
    ringLife = isHeavy ? .42 : isBarrel ? .31 : isGraze ? .17 : .23;
    ringMaxScale = isHeavy ? 9.8 : isBarrel ? 6.4 : isGraze ? 2.6 : isHandle ? 3.2 : 4.6;
    ringMat.color.setHex(isHeavy ? 0xffae2b : isBarrel ? 0xffdb74 : isGraze ? 0xebefe6 : isHandle ? 0xc98f58 : 0xcfe4ea);
    ring2Mat.color.setHex(isHeavy ? 0xfff3ba : 0xffe49c);
    flashMat.color.setHex(isHeavy ? 0xfff3c4 : 0xfffaf0);
    sparkMat.color.setHex(isHeavy ? 0xffc652 : isBarrel ? 0xffe494 : isHandle ? 0xc79a66 : 0xf4ecd6);
    ring.scale.setScalar(.4);
    ring.visible = true;
    ring2.scale.setScalar(.25);
    ring2.visible = isHeavy || isBarrel;
    flash.scale.setScalar((isHeavy ? 1.75 : isBarrel ? 1.25 : isHandle ? .62 : .78) * (usePointLight ? 1 : 1.22));
    flash.visible = true;
    if (usePointLight && (isHeavy || isBarrel)) {
      impactLight.position.set(point.x, point.y + .18, point.z + .12);
      impactLight.color.setHex(isHeavy ? 0xffb84d : 0xffe49e);
      lightActive = true; lightAge = 0; lightLife = isHeavy ? .30 : .20; lightPeak = isHeavy ? 5.2 : 3.0;
      impactLight.intensity = lightPeak;
    }

    if (outgoingVel && Math.hypot(outgoingVel.x, outgoingVel.y, outgoingVel.z) > .5) {
      dir.set(outgoingVel.x, outgoingVel.y, outgoingVel.z).normalize();
    } else {
      dir.set(0, .25, -1).normalize();
    }
    sideA.crossVectors(dir, up);
    if (sideA.lengthSq() < .01) sideA.set(1, 0, 0);
    else sideA.normalize();
    sideB.crossVectors(dir, sideA).normalize();

    const count = Math.max(1,Math.round((isHeavy ? SPARKS : isBarrel ? 18 : isGraze ? 7 : 12)*sparks.count/SPARKS));
    activeSparks = count;
    const speedBase = isHeavy ? 6.4 : isBarrel ? 4.8 : isGraze ? 2.3 : 3.6;
    for (let i = 0; i < sparks.count; i++) {
      const p = particles[i];
      if (i >= count) { p.life = 0; p.max = .01; continue; }
      const theta = (i / count) * Math.PI * 2 + (Math.random() - .5) * .35;
      const radial = (.55 + Math.random() * .75) * speedBase;
      const forward = (.25 + Math.random() * .65) * speedBase;
      p.p.set(point.x, point.y, point.z);
      p.v.copy(dir).multiplyScalar(forward)
        .addScaledVector(sideA, Math.cos(theta) * radial)
        .addScaledVector(sideB, Math.sin(theta) * radial);
      p.max = (isHeavy ? .34 : isBarrel ? .28 : .20) * (.78 + Math.random() * .44);
      p.life = p.max;
      p.size = (isHeavy ? 1.35 : isBarrel ? 1.05 : .72) * (.75 + Math.random() * .5);
    }
    sparks.visible = true;
  }

  function updateBatTrail(pose, dt, visible) {
    batClock += dt;
    if (!visible || !pose) {
      batSamples.length = 0; hasPrevTip = false; batRibbon.visible = false; return;
    }
    const speed = hasPrevTip && dt > 0
      ? Math.hypot(pose.tip.x - prevTip.x, pose.tip.y - prevTip.y, pose.tip.z - prevTip.z) / dt
      : 0;
    prevTip.set(pose.tip.x, pose.tip.y, pose.tip.z);
    hasPrevTip = true;
    const ribbonLife = .078;
    if (speed > 7.2) {
      const mx = pose.grip.x + (pose.tip.x - pose.grip.x) * .56;
      const my = pose.grip.y + (pose.tip.y - pose.grip.y) * .56;
      const mz = pose.grip.z + (pose.tip.z - pose.grip.z) * .56;
      batSamples.push({
        tx: pose.tip.x, ty: pose.tip.y, tz: pose.tip.z,
        mx, my, mz, t: batClock, power: T.MathUtils.clamp((speed - 7.2) / 18, .15, 1)
      });
    }
    while (batSamples.length && (batClock - batSamples[0].t > ribbonLife || batSamples.length > BAT_CAP)) {
      batSamples.shift();
    }
    batRibbon.visible = batSamples.length > 1;
    if (!batRibbon.visible) return;
    for (let i = 0; i < batSamples.length; i++) {
      const s = batSamples[i];
      const fade = T.MathUtils.clamp(1 - (batClock - s.t) / ribbonLife, 0, 1);
      const a = fade * fade * s.power * .34;
      const k0 = 2 * i, k1 = k0 + 1;
      batPos[3 * k0] = s.tx; batPos[3 * k0 + 1] = s.ty; batPos[3 * k0 + 2] = s.tz;
      batPos[3 * k1] = s.mx; batPos[3 * k1 + 1] = s.my; batPos[3 * k1 + 2] = s.mz;
      batCol[4 * k0] = 1.0; batCol[4 * k0 + 1] = .90; batCol[4 * k0 + 2] = .62; batCol[4 * k0 + 3] = a;
      batCol[4 * k1] = 1.0; batCol[4 * k1 + 1] = .84; batCol[4 * k1 + 2] = .48; batCol[4 * k1 + 3] = a * .18;
    }
    batGeo.setDrawRange(0, 6 * (batSamples.length - 1));
    batGeo.attributes.position.needsUpdate = true;
    batGeo.attributes.color.needsUpdate = true;
  }

  function update(dt, camera) {
    if (ring.visible) {
      ringAge += dt;
      const u = ringAge / (ringLife || .001);
      if (u >= 1) {
        ring.visible = false; ring2.visible = false; flash.visible = false;
      } else {
        const ease = 1 - (1 - u) * (1 - u);
        ring.scale.setScalar(.4 + ease * ringMaxScale);
        ringMat.opacity = (1 - u) * (1 - u) * .88;
        if (camera) ring.quaternion.copy(camera.quaternion);
        if (ring2.visible) {
          const u2 = T.MathUtils.clamp((u - .07) / .93, 0, 1);
          const ease2 = 1 - (1 - u2) * (1 - u2);
          ring2.scale.setScalar(.25 + ease2 * ringMaxScale * 1.38);
          ring2Mat.opacity = (1 - u2) * (1 - u2) * .62;
          if (camera) ring2.quaternion.copy(camera.quaternion);
        }
        const fu = T.MathUtils.clamp(u / .34, 0, 1);
        flash.visible = fu < 1;
        if (flash.visible) {
          flash.scale.setScalar((1 - fu * .65) * (ringMaxScale > 6 ? 1.75 : 1.15));
          flashMat.opacity = (1 - fu) * .94;
        }
      }
    }
    if (sparks.visible) {
      let alive = 0;
      const drag = Math.exp(-dt * 4.5);
      for (let i = 0; i < sparks.count; i++) {
        const p = particles[i];
        if (p.life <= 0) {
          dummy.position.set(0, -50, 0); dummy.scale.setScalar(0); dummy.updateMatrix();
          sparks.setMatrixAt(i, dummy.matrix);
          continue;
        }
        p.life -= dt;
        if (p.life <= 0) {
          dummy.position.set(0, -50, 0); dummy.scale.setScalar(0); dummy.updateMatrix();
          sparks.setMatrixAt(i, dummy.matrix);
          continue;
        }
        alive++;
        p.v.multiplyScalar(drag);
        p.v.y -= 6.8 * dt;
        p.p.addScaledVector(p.v, dt);
        const fade = p.life / p.max;
        dummy.position.copy(p.p);
        tmp.copy(p.p).add(p.v);
        dummy.lookAt(tmp);
        dummy.scale.set(p.size * fade, p.size * fade, p.size * (.45 + fade * 1.45));
        dummy.updateMatrix();
        sparks.setMatrixAt(i, dummy.matrix);
      }
      sparkMat.opacity = alive ? .92 : 0;
      sparks.instanceMatrix.needsUpdate = true;
      if (!alive && activeSparks >= 0) { sparks.visible = false; activeSparks = 0; }
    }
    if (auxRing.visible) {
      auxAge += dt;
      const u = auxAge / (auxLife || .001);
      if (u >= 1) auxRing.visible = false;
      else {
        const ease = 1 - (1 - u) * (1 - u);
        auxRing.scale.setScalar(.35 + ease * auxScale);
        auxRingMat.opacity = (1 - u) * (1 - u) * .88;
        if (camera) auxRing.quaternion.copy(camera.quaternion);
      }
    }
    if (lightActive) {
      lightAge += dt;
      const u = lightAge / (lightLife || .001);
      if (u >= 1) { impactLight.intensity = 0; lightActive = false; }
      else impactLight.intensity = (1 - u) * (1 - u) * lightPeak;
    }
    if (dustMesh.visible) {
      let alive = 0;
      const drag = Math.exp(-dt * 3.4);
      for (let i = 0; i < dustMesh.count; i++) {
        const d = dustParts[i];
        if (d.life <= 0) {
          dummy.position.set(0, -50, 0); dummy.scale.setScalar(0); dummy.updateMatrix();
          dustMesh.setMatrixAt(i, dummy.matrix);
          continue;
        }
        d.life -= dt;
        if (d.life <= 0) {
          dummy.position.set(0, -50, 0); dummy.scale.setScalar(0); dummy.updateMatrix();
          dustMesh.setMatrixAt(i, dummy.matrix);
          continue;
        }
        alive++;
        d.v.multiplyScalar(drag);
        d.v.y -= 3.2 * dt;
        d.p.addScaledVector(d.v, dt);
        if (d.p.y < .04) { d.p.y = .04; d.v.y *= -.15; }
        const fade = d.life / d.max;
        const grow = 1 + (1 - fade) * 1.45;
        dummy.position.copy(d.p);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(d.size * grow * (.35 + fade * .65));
        dummy.updateMatrix();
        dustMesh.setMatrixAt(i, dummy.matrix);
      }
      dustMat.opacity = alive ? .44 : 0;
      dustMesh.instanceMatrix.needsUpdate = true;
      if (!alive) dustMesh.visible = false;
    }
  }

  function reset() {
    ring.visible = false; ring2.visible = false; flash.visible = false; sparks.visible = false;
    auxRing.visible = false; lightActive = false; impactLight.intensity = 0;
    dustMesh.visible = false; landGroup.visible = false;
    batSamples.length = 0; hasPrevTip = false; batRibbon.visible = false;
  }

  return { burst, releaseFlash, catchBurst, dustBurst, updateLanding, updateBatTrail, update, reset, setDensity, setPointLight,
    impactLight, get pointLightEnabled() { return usePointLight; },
    get active() { return ring.visible || sparks.visible || auxRing.visible || dustMesh.visible; } };
}
