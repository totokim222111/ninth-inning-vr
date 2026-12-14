import * as THREE from 'three';
import { clubKit } from './appearance.js';

const PI = Math.PI;
const Y_UP = new THREE.Vector3(0, 1, 0);

const SKIN_TONES = [
  '#d8a17d', '#c38761', '#a56b49', '#e1b291', '#8e5a3e',
  '#cf966f', '#b27855', '#dca987', '#9c6345', '#c88e68'
];
const HAIR_TONES = ['#221c1a', '#3a2a21', '#1c1918', '#523c2c', '#7c7e82', '#2d2420'];

// Lean Quest 2 vertex-colored mesh builder: athletic tapered torso + open 5-sided limb tubes + 6x4 spheres
// keeps 20 detailed dugout people + full MLB dugout equipment under ~7.5K triangles & 2 draw calls total.
class DugoutBuilder {
  constructor() {
    this.pos = [];
    this.norm = [];
    this.col = [];
    this.anim = []; // (phase, swayMask, cheerMask)
    this.fin = [];  // (roughness, metalness) of the surface being built
    this.rm = [0.56, 0.14];
    this.idx = [];
    this.tags = []; // [vertexStart, vertexEnd, side ('home'|'away'), roleSlot]
    this._p = new THREE.Vector3();
    this._n = new THREE.Vector3();
    this._c = new THREE.Color();
    this._q = new THREE.Quaternion();
    this._m = new THREE.Matrix4();
    this._nm = new THREE.Matrix3();
    this._s = new THREE.Vector3();
    this._t = new THREE.Vector3();
    this._shapes = {
      box: new THREE.BoxGeometry(1, 1, 1),
      torso: new THREE.CylinderGeometry(0.62, 0.42, 1, 6),
      cyl: new THREE.CylinderGeometry(1, 1, 1, 6),
      limb: new THREE.CylinderGeometry(0.90, 1.0, 1, 5, 1, true),
      sph: new THREE.SphereGeometry(1, 6, 4),
      ring: new THREE.RingGeometry(0.80, 1.0, 14),
      disc: new THREE.CircleGeometry(0.82, 14)
    };
  }

  // Lacquered ash, powder-coated steel, moulded plastic and terry cloth all sit in
  // one draw call; each keeps its own response to the floodlights.
  surface(roughness, metalness = 0) { this.rm = [roughness, metalness]; return this; }

  addGeo(shape, matrix, hex, animVec = [0, 0, 0], tagSide = null, tagSlot = null) {
    const pAttr = shape.getAttribute('position');
    const nAttr = shape.getAttribute('normal');
    const base = this.pos.length / 3;
    this._nm.getNormalMatrix(matrix);
    this._c.set(hex);
    for (let i = 0; i < pAttr.count; i++) {
      this._p.fromBufferAttribute(pAttr, i).applyMatrix4(matrix);
      this._n.fromBufferAttribute(nAttr, i).applyNormalMatrix(this._nm).normalize();
      this.pos.push(this._p.x, this._p.y, this._p.z);
      this.norm.push(this._n.x, this._n.y, this._n.z);
      this.col.push(this._c.r, this._c.g, this._c.b);
      this.anim.push(animVec[0], animVec[1], animVec[2]);
      this.fin.push(this.rm[0], this.rm[1]);
    }
    if (shape.index) {
      for (const k of shape.index.array) this.idx.push(base + k);
    } else {
      for (let i = 0; i < pAttr.count; i++) this.idx.push(base + i);
    }
    if (tagSide && tagSlot) {
      this.tags.push([base, base + pAttr.count, tagSide, tagSlot]);
    }
  }

  addLocal(parentMat, kind, x, y, z, sx, sy, sz, hex, rot = null, animVec = [0, 0, 0], tagSide = null, tagSlot = null) {
    this._t.set(x, y, z);
    this._s.set(sx, sy, sz);
    if (rot && rot.isQuaternion) this._q.copy(rot);
    else if (Array.isArray(rot)) this._q.setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2]));
    else this._q.identity();
    this._m.compose(this._t, this._q, this._s).premultiply(parentMat);
    this.addGeo(this._shapes[kind], this._m, hex, animVec, tagSide, tagSlot);
  }

  addLimb(parentMat, a, b, radius, hex, animVec, tagSide = null, tagSlot = null) {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
    const dir = vb.clone().sub(va), len = dir.length();
    if (len < 0.001) return;
    const mid = va.addScaledVector(dir, 0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(Y_UP, dir.normalize());
    this.addLocal(parentMat, 'limb', mid.x, mid.y, mid.z, radius, len, radius, hex, q, animVec, tagSide, tagSlot);
  }

  finish(name, withAnim = true, withFinish = false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.norm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (withAnim) g.setAttribute('dugoutAnim', new THREE.Float32BufferAttribute(this.anim, 3));
    if (withFinish) g.setAttribute('finishRM', new THREE.Float32BufferAttribute(this.fin, 2));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    g.name = name;
    Object.values(this._shapes).forEach(s => s.dispose());
    return { geometry: g, tags: this.tags };
  }
}

// Build one articulated dugout person (Manager, Coach, Rail-leaning Player, or Seated Player).
// Local person coordinates: +Z faces toward the diamond (-Z in dugout space).
function addPerson(builder, dugoutMat, side, spec, idx) {
  const {
    x, z, yaw = 0, pose = 'rail', role = 'player', scale = 1,
    helmet = false, clipboard = false, fungo = false, phase = 0
  } = spec;
  const skin = SKIN_TONES[(idx + (side === 'away' ? 4 : 0)) % SKIN_TONES.length];
  const hair = role === 'manager' ? '#92969c' : HAIR_TONES[(idx * 3 + (side === 'away' ? 2 : 0)) % HAIR_TONES.length];
  const isStaff = role === 'manager' || role === 'coach';
  const topSlot = isStaff ? 'jacket' : 'jersey';
  const pantsSlot = isStaff ? 'coachPants' : 'pants';
  const hatSlot = helmet ? 'helmet' : 'cap';
  const floorY = 0.16;
  const seated = pose.startsWith('seated');

  const personMat = new THREE.Matrix4().compose(
    new THREE.Vector3(x, floorY, z),
    new THREE.Quaternion().setFromAxisAngle(Y_UP, PI + yaw),
    new THREE.Vector3(scale, scale, scale)
  ).premultiply(dugoutMat);

  const cheerAmp = isStaff ? 0.35 : (pose === 'railCheer' ? 1.0 : seated ? 0.60 : 0.82);
  const aLow = [phase, 0.0, 0.0];
  const aMid = [phase, 0.45, cheerAmp * 0.45];
  const aTop = [phase, 1.0, cheerAmp];

  // Seated hips rest cleanly atop the cedar bench (bench top y = 0.52 -> local 0.36 + pelvis half 0.10 = 0.46)
  const hipY = seated ? 0.46 : 0.90;
  const torsoBaseY = seated ? 0.51 : 0.94;
  const torsoH = seated ? 0.54 : 0.52;
  const torsoLean = pose === 'rail' || pose === 'railCheer' ? 0.17 : pose === 'seatedLean' ? 0.22 : 0.05;
  const shoulderY = torsoBaseY + torsoH * Math.cos(torsoLean) - 0.04;
  const shoulderZ = torsoH * Math.sin(torsoLean);
  const headY = shoulderY + 0.17;
  const headZ = shoulderZ + 0.02;

  // 1. Articulated Legs & Cleats (planted on y = 0.16 floor)
  for (const s of [-1, 1]) {
    const lx = s * 0.105;
    if (seated) {
      const knee = [lx * 1.24, 0.44, 0.35];
      const ankle = [lx * 1.18, 0.05, 0.38 + (s > 0 ? 0.05 : -0.03)];
      builder.addLimb(personMat, [lx, hipY, 0.01], knee, 0.078, '#ede7d5', aLow, side, pantsSlot);
      builder.addLimb(personMat, knee, ankle, 0.060, '#ede7d5', aLow, side, pantsSlot);
      builder.addLocal(personMat, 'box', ankle[0], 0.04, ankle[2] + 0.05, 0.098, 0.078, 0.22, '#242b2e', null, aLow);
    } else {
      const stanceX = lx * (pose === 'crossed' ? 1.32 : 1.22);
      const footZ = s > 0 ? 0.08 : -0.06;
      const knee = [stanceX, 0.47, footZ * 0.4 + 0.03];
      const ankle = [stanceX, 0.05, footZ];
      builder.addLimb(personMat, [lx, hipY, 0], knee, 0.082, '#ede7d5', aLow, side, pantsSlot);
      builder.addLimb(personMat, knee, ankle, 0.062, '#ede7d5', aLow, side, pantsSlot);
      builder.addLocal(personMat, 'box', ankle[0], 0.04, ankle[2] + 0.05, 0.10, 0.078, 0.23, '#242b2e', null, aLow);
    }
  }

  // 2. Pelvis + Belt + Athletic V-Tapered Torso & Rounded Shoulders
  builder.addLocal(personMat, 'torso', 0, hipY, 0.01, 0.34, 0.15, 0.25, '#ede7d5', null, aLow, side, pantsSlot);
  builder.addLocal(personMat, 'box', 0, hipY + 0.06, 0.015, 0.31, 0.042, 0.21, '#262d30', null, aLow);
  const torsoCenterY = torsoBaseY + (torsoH * 0.5) * Math.cos(torsoLean);
  const torsoCenterZ = (torsoH * 0.5) * Math.sin(torsoLean);
  builder.addLocal(personMat, 'torso', 0, torsoCenterY, torsoCenterZ, 0.43, torsoH, 0.26, '#15525a', [torsoLean, 0, 0], aMid, side, topSlot);
  // Front placket / jacket center strip + chest team emblem patch
  builder.addLocal(personMat, 'box', 0, torsoCenterY + 0.02, torsoCenterZ + 0.125, isStaff ? 0.055 : 0.030, torsoH * 0.84, 0.014, '#f6c78a', [torsoLean, 0, 0], aMid, side, 'trim');
  builder.addLocal(personMat, 'box', 0.092, torsoCenterY + 0.10, torsoCenterZ + 0.124, 0.062, 0.062, 0.012, '#f6c78a', [torsoLean, 0, 0], aMid, side, 'trim');
  if (isStaff) {
    // Manager/Coach white undershirt V-collar peeking out of jacket
    builder.addLocal(personMat, 'box', 0, shoulderY + 0.005, shoulderZ + 0.095, 0.09, 0.07, 0.03, '#f2efe4', null, aTop);
  }

  // 3. Head + Neck + Facial Detail + Hair + Team Cap / Batting Helmet
  builder.addLocal(personMat, 'limb', 0, shoulderY + 0.05, shoulderZ + 0.01, 0.052, 0.10, 0.052, skin, null, aTop);
  builder.addLocal(personMat, 'sph', 0, headY, headZ, 0.096, 0.112, 0.098, skin, null, aTop);
  builder.addLocal(personMat, 'box', -0.034, headY + 0.012, headZ + 0.088, 0.022, 0.014, 0.014, '#241e1d', null, aTop);
  builder.addLocal(personMat, 'box', 0.034, headY + 0.012, headZ + 0.088, 0.022, 0.014, 0.014, '#241e1d', null, aTop);
  builder.addLocal(personMat, 'sph', 0, headY + 0.015, headZ - 0.038, 0.092, 0.086, 0.072, hair, null, aTop);
  // Cap crown + bill (or batting helmet)
  builder.addLocal(personMat, 'sph', 0, headY + 0.056, headZ - 0.004, helmet ? 0.114 : 0.106, helmet ? 0.086 : 0.072, helmet ? 0.114 : 0.106, '#15454c', null, aTop, side, hatSlot);
  builder.addLocal(personMat, 'box', 0, headY + 0.044, headZ + 0.095, 0.152, 0.016, 0.105, '#15454c', [0.08, 0, 0], aTop, side, hatSlot);
  builder.addLocal(personMat, 'box', 0, headY + 0.072, headZ + 0.098, 0.034, 0.034, 0.014, '#f6c78a', null, aTop, side, 'trim');
  if (helmet) {
    builder.addLocal(personMat, 'box', -0.106, headY - 0.005, headZ + 0.008, 0.022, 0.085, 0.075, '#15454c', null, aTop, side, hatSlot);
  }

  // 4. Arms & Authentic Role Props
  const shL = [0.22, shoulderY - 0.02, shoulderZ];
  const shR = [-0.22, shoulderY - 0.02, shoulderZ];
  const sleeveSlot = topSlot;

  if (pose === 'rail' || pose === 'railCheer') {
    const elL = [0.25, shoulderY - 0.24, shoulderZ + 0.17];
    const elR = [-0.25, shoulderY - 0.24, shoulderZ + 0.17];
    const haL = [0.12, 0.77, 0.37];
    const haR = clipboard ? [-0.14, 0.88, 0.34] : [-0.12, 0.77, 0.37];
    builder.addLimb(personMat, shL, elL, 0.056, '#15525a', aTop, side, sleeveSlot);
    builder.addLimb(personMat, elL, haL, 0.044, isStaff ? '#15525a' : skin, aTop, isStaff ? side : null, isStaff ? sleeveSlot : null);
    builder.addLimb(personMat, shR, elR, 0.056, '#15525a', aTop, side, sleeveSlot);
    builder.addLimb(personMat, elR, haR, 0.044, isStaff ? '#15525a' : skin, aTop, isStaff ? side : null, isStaff ? sleeveSlot : null);
    if (clipboard) {
      builder.addLocal(personMat, 'box', haR[0] + 0.06, haR[1] + 0.03, haR[2] + 0.08, 0.22, 0.018, 0.29, '#6e472a', [0.58, -0.18, 0.08], aTop);
      builder.addLocal(personMat, 'box', haR[0] + 0.06, haR[1] + 0.042, haR[2] + 0.08, 0.18, 0.008, 0.23, '#f6f2e6', [0.58, -0.18, 0.08], aTop);
    }
  } else if (pose === 'crossed') {
    const elL = [0.25, shoulderY - 0.24, shoulderZ + 0.07];
    const elR = [-0.25, shoulderY - 0.24, shoulderZ + 0.07];
    const haL = [-0.10, shoulderY - 0.22, shoulderZ + 0.20];
    const haR = [0.10, shoulderY - 0.25, shoulderZ + 0.18];
    builder.addLimb(personMat, shL, elL, 0.056, '#15525a', aTop, side, sleeveSlot);
    builder.addLimb(personMat, elL, haL, 0.046, isStaff ? '#15525a' : skin, aTop, isStaff ? side : null, isStaff ? sleeveSlot : null);
    builder.addLimb(personMat, shR, elR, 0.056, '#15525a', aTop, side, sleeveSlot);
    builder.addLimb(personMat, elR, haR, 0.046, isStaff ? '#15525a' : skin, aTop, isStaff ? side : null, isStaff ? sleeveSlot : null);
  } else {
    const leanFwd = pose === 'seatedLean';
    const elL = [0.24, shoulderY - 0.24, shoulderZ + (leanFwd ? 0.17 : 0.07)];
    const elR = [-0.24, shoulderY - 0.24, shoulderZ + (leanFwd ? 0.17 : 0.07)];
    const haL = [0.14, leanFwd ? 0.48 : 0.52, leanFwd ? 0.34 : 0.22];
    const haR = [-0.14, leanFwd ? 0.48 : 0.54, leanFwd ? 0.34 : 0.24];
    builder.addLimb(personMat, shL, elL, 0.055, '#15525a', aMid, side, sleeveSlot);
    builder.addLimb(personMat, elL, haL, 0.043, isStaff ? '#15525a' : skin, aMid, isStaff ? side : null, isStaff ? sleeveSlot : null);
    builder.addLimb(personMat, shR, elR, 0.055, '#15525a', aMid, side, sleeveSlot);
    builder.addLimb(personMat, elR, haR, 0.043, isStaff ? '#15525a' : skin, aMid, isStaff ? side : null, isStaff ? sleeveSlot : null);
    if (fungo) {
      builder.addLimb(personMat, [-0.16, 0.02, 0.36], [-0.12, 0.90, 0.24], 0.020, '#c89258', aMid);
    }
  }
}

// Mirror props cleanly with mX (+1 home, -1 away) so equipment NEVER collides with mirrored standing players!
function addDugoutProps(builder, dugoutMat, side, sign) {
  const floorY = 0.16;
  const mX = side === 'away' ? -1 : 1;

  // 1. Back-left Wooden Bat Rack with 7 Maple/Walnut Bats (away mirrors cleanly to back-right)
  builder.surface(0.74, 0);
  builder.addLocal(dugoutMat, 'box', mX * -6.15, floorY + 0.52, 0.96, 1.18, 0.05, 0.22, '#4c3422');
  builder.addLocal(dugoutMat, 'box', mX * -6.15, floorY + 0.04, 0.96, 1.18, 0.06, 0.24, '#3d2819');
  builder.addLocal(dugoutMat, 'box', mX * -6.70, floorY + 0.50, 0.96, 0.06, 0.98, 0.20, '#3d2819');
  builder.addLocal(dugoutMat, 'box', mX * -5.60, floorY + 0.50, 0.96, 0.06, 0.98, 0.20, '#3d2819');
  for (let i = 0; i < 7; i++) {
    const bx = mX * (-6.54 + i * 0.13);
    const col = i % 3 === 0 ? '#78482c' : i % 2 === 0 ? '#d8a268' : '#b8834d';
    builder.surface(0.34, 0).addLocal(dugoutMat, 'limb', bx, floorY + 0.48, 0.92, 0.026, 0.84, 0.026, col);
    builder.surface(0.88, 0).addLocal(dugoutMat, 'limb', bx, floorY + 0.78, 0.92, 0.015, 0.24, 0.015, '#262f33');
  }

  // 2. Helmet Cubby Shelf with 5 Team Batting Helmets
  builder.surface(0.44, 0.72);
  builder.addLocal(dugoutMat, 'box', mX * 6.05, floorY + 0.96, 0.94, 1.38, 0.05, 0.30, '#3a4a4e');
  builder.addLocal(dugoutMat, 'box', mX * 6.05, floorY + 0.54, 0.94, 1.38, 0.05, 0.30, '#3a4a4e');
  for (let i = 0; i < 5; i++) {
    const hx = mX * (5.49 + i * 0.28);
    builder.surface(0.19, 0.06);
    builder.addLocal(dugoutMat, 'sph', hx, floorY + 1.07, 0.92, 0.115, 0.095, 0.120, '#15454c', null, [0, 0, 0], side, 'helmet');
    builder.addLocal(dugoutMat, 'box', hx, floorY + 1.05, 0.80, 0.14, 0.016, 0.075, '#15454c', null, [0, 0, 0], side, 'helmet');
  }

  // 3. Iconic Bright Orange Sports Water Cooler + Stand + Paper Cup Stack
  builder.surface(0.36, 0.02);
  builder.addLocal(dugoutMat, 'box', mX * 6.62, floorY + 0.28, -0.32, 0.44, 0.56, 0.44, '#313d42');
  builder.addLocal(dugoutMat, 'cyl', mX * 6.62, floorY + 0.84, -0.32, 0.21, 0.56, 0.21, '#ea6c1e');
  builder.addLocal(dugoutMat, 'cyl', mX * 6.62, floorY + 1.14, -0.32, 0.22, 0.07, 0.22, '#f2f0e6');
  builder.addLocal(dugoutMat, 'box', mX * 6.62, floorY + 0.68, -0.54, 0.06, 0.06, 0.08, '#e8eceb');
  builder.addLocal(dugoutMat, 'limb', mX * 6.92, floorY + 0.88, -0.28, 0.042, 0.34, 0.042, '#f4f6f2');

  // 4. White Practice Ball Bucket + Team Gear Bag
  builder.surface(0.82, 0);
  builder.addLocal(dugoutMat, 'cyl', mX * -6.62, floorY + 0.21, -0.38, 0.16, 0.42, 0.16, '#eceae0');
  builder.addLocal(dugoutMat, 'sph', mX * -6.62, floorY + 0.42, -0.38, 0.13, 0.06, 0.13, '#f8f2de');
  builder.addLocal(dugoutMat, 'box', mX * -6.58, floorY + 0.16, 0.18, 0.42, 0.30, 0.66, '#1c353e', null, [0, 0, 0], side, 'jacket');

  // 5. White Team Towels draped naturally over the front padded rail (y = 0.90, z = -1.64)
  builder.surface(0.95, 0);
  for (const tx of [1.45, -1.52]) {
    builder.addLocal(dugoutMat, 'box', mX * tx, 0.915, -1.64, 0.30, 0.03, 0.18, '#f0eee4');
    builder.addLocal(dugoutMat, 'box', mX * tx, 0.72, -1.72, 0.29, 0.38, 0.025, '#e8e6dc');
    builder.addLocal(dugoutMat, 'box', mX * tx, 0.74, -1.56, 0.29, 0.34, 0.025, '#dcdad0');
  }

  // 6. On-Deck Circle Mat + Pine-Tar / Warmup Bat Stand (outside dugout toward home plate)
  const odX = -sign * 9.3, odZ = -2.55;
  builder.surface(0.90, 0);
  const flatQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-PI / 2, 0, 0));
  builder.addLocal(dugoutMat, 'disc', odX, 0.016, odZ, 0.95, 0.95, 1, '#1d4d52', flatQ, [0, 0, 0], side, 'cap');
  builder.addLocal(dugoutMat, 'ring', odX, 0.019, odZ, 1.06, 1.06, 1, '#ebe7d8', flatQ);
  builder.addLocal(dugoutMat, 'ring', odX, 0.021, odZ, 0.42, 0.42, 1, '#f6c78a', flatQ, [0, 0, 0], side, 'trim');
  builder.addLocal(dugoutMat, 'limb', odX + sign * 1.15, 0.30, odZ + 0.72, 0.10, 0.60, 0.10, '#2a393c');
  builder.addLimb(dugoutMat, [odX + sign * 1.10, 0.04, odZ + 0.72], [odX + sign * 1.24, 0.88, odZ + 0.66], 0.024, '#d39b62', [0, 0, 0]);
  builder.addLimb(dugoutMat, [odX + sign * 1.22, 0.04, odZ + 0.74], [odX + sign * 1.08, 0.86, odZ + 0.68], 0.024, '#704126', [0, 0, 0]);

  // 7. Poured steps down to the grass at both walkways, worn pale on the tread.
  builder.surface(0.93, 0);
  for (const wx of [-4.45, 4.45]) {
    builder.addLocal(dugoutMat, 'box', wx, 0.075, -1.93, 1.30, 0.15, 0.46, '#8f8a7c');
    builder.addLocal(dugoutMat, 'box', wx, 0.152, -1.93, 1.22, 0.012, 0.40, '#aaa493');
  }

  // 8. Slim steel posts from the padded rail to the roof, at the ends and beside the
  //    walkways only, so nothing crosses in front of the bench.
  builder.surface(0.36, 0.86);
  for (const px of [-7.6, -5.18, -3.72, 3.72, 5.18, 7.6]) {
    builder.addLocal(dugoutMat, 'box', px, 1.52, -1.66, 0.045, 1.22, 0.045, '#3f4d50');
  }
  // 9. Housings of the four strip lights under the roof (the lenses themselves are
  //    floodlight-lens instances so they glow with the park at dusk and night).
  builder.surface(0.48, 0.62);
  for (const lx of DUGOUT_LIGHTS) builder.addLocal(dugoutMat, 'box', lx, 2.115, -0.18, 1.04, 0.07, 0.30, '#2f3b3d');
}

export const DUGOUT_LIGHTS = [-5.6, -1.9, 1.9, 5.6];

const CREW_LAYOUT = [
  // Front railing: Manager + Pitching Coach + 3 Rail-leaning Players (avoiding walkways at x ≈ ±4.45)
  { x: 0.62,  z: -1.24, yaw: -0.10, pose: 'rail',      role: 'manager', scale: 1.02, clipboard: true, phase: 0.3 },
  { x: -0.58, z: -1.16, yaw: 0.16,  pose: 'crossed',   role: 'coach',   scale: 1.00, phase: 1.4 },
  { x: -2.42, z: -1.22, yaw: 0.08,  pose: 'railCheer', role: 'player',  scale: 0.99, phase: 2.5 },
  { x: 2.52,  z: -1.22, yaw: -0.12, pose: 'railCheer', role: 'player',  scale: 1.03, helmet: true, phase: 3.7 },
  { x: -5.82, z: -1.22, yaw: 0.22,  pose: 'rail',      role: 'player',  scale: 0.98, phase: 4.8 },
  // Cedar bench (z = +0.62 squarely on the wooden seat!): Bench Coach + 4 Seated Players
  { x: 1.72,  z: 0.62,  yaw: -0.08, pose: 'seated',     role: 'coach',   scale: 1.02, fungo: true, phase: 5.9 },
  { x: -3.28, z: 0.62,  yaw: 0.10,  pose: 'seatedLean', role: 'player',  scale: 1.01, helmet: true, phase: 0.9 },
  { x: -1.28, z: 0.62,  yaw: 0.04,  pose: 'seated',     role: 'player',  scale: 0.99, phase: 2.1 },
  { x: 3.42,  z: 0.62,  yaw: -0.18, pose: 'seatedLean', role: 'player',  scale: 1.03, phase: 3.3 },
  { x: 5.42,  z: 0.62,  yaw: -0.22, pose: 'seated',     role: 'player',  scale: 1.00, phase: 4.4 }
];

function buildTeamPalette(code, road) {
  const k = clubKit(code || (road ? 'NYY' : 'BOS'), road);
  const cJersey = new THREE.Color(k.jersey || '#ebe7d8');
  const cTrim = new THREE.Color(k.trim || '#d9a441');
  const cPants = new THREE.Color(k.pants || '#ebe6d6');
  const cCap = new THREE.Color(k.cap || '#1c3342');
  const cJacket = cCap.clone().lerp(new THREE.Color('#141d22'), 0.28);
  const cCoachPants = new THREE.Color('#273138').lerp(cCap, 0.22);
  return {
    jersey: cJersey,
    trim: cTrim,
    pants: cPants,
    cap: cCap,
    helmet: cCap.clone().multiplyScalar(1.06),
    jacket: cJacket,
    coachPants: cCoachPants
  };
}

/**
 * Populates both Home (1st base) and Away (3rd base) dugouts with 20 animated people
 * (Managers, Pitching/Bench Coaches, Rail-leaning & Seated Players) + authentic MLB dugout props
 * in just 2 batched draw calls (~7.5K triangles total).
 */
export function createDugoutCrew(parent, dugoutMatrices, lightParkMaterial, lightState) {
  const crewBuilder = new DugoutBuilder();
  const propBuilder = new DugoutBuilder();

  // dugoutMatrices[0] is side = -1 (3rd-base Away dugout), dugoutMatrices[1] is side = +1 (1st-base Home dugout).
  const entries = [
    { mat: dugoutMatrices[0], side: 'away', sign: -1 },
    { mat: dugoutMatrices[1], side: 'home', sign: 1 }
  ];

  for (const { mat, side, sign } of entries) {
    if (!mat) continue;
    CREW_LAYOUT.forEach((spec, idx) => {
      const s = side === 'away' ? { ...spec, x: -spec.x, yaw: -spec.yaw } : spec;
      addPerson(crewBuilder, mat, side, s, idx);
    });
    addDugoutProps(propBuilder, mat, side, sign);
  }

  const crewBuilt = crewBuilder.finish('Dugout players, managers & coaches', true);
  const propBuilt = propBuilder.finish('Dugout bat racks, helmets, coolers & on-deck circles', false, true);

  const uDugoutTime = { value: 0 };
  const uDugoutCheer = { value: 0 };

  const crewMat = lightParkMaterial(
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.04, envMapIntensity: 0.35 }),
    lightState
  );
  const prevCompile = crewMat.onBeforeCompile;
  crewMat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile(shader, renderer);
    shader.uniforms.uDugoutTime = uDugoutTime;
    shader.uniforms.uDugoutCheer = uDugoutCheer;
    shader.vertexShader = 'attribute vec3 dugoutAnim; uniform float uDugoutTime, uDugoutCheer;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float dgPh = dugoutAnim.x;
         float dgSway = dugoutAnim.y;
         float dgCheer = dugoutAnim.z;
         float dgBreath = sin(uDugoutTime * 2.1 + dgPh) * 0.012;
         float dgHop = abs(sin(uDugoutTime * 7.8 + dgPh * 1.9)) * 0.14 * uDugoutCheer * dgCheer;
         transformed.y += (dgBreath + dgHop) * dgSway;
         transformed.x += sin(uDugoutTime * 1.35 + dgPh * 2.3) * 0.018 * dgSway;`
      );
  };
  crewMat.customProgramCacheKey = () => 'park-dugout-crew-anim-1';

  const propMat = lightParkMaterial(
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56, metalness: 0.14, envMapIntensity: 0.62 }),
    lightState, { finish: true }
  );

  const crewMesh = new THREE.Mesh(crewBuilt.geometry, crewMat);
  crewMesh.name = 'Dugout crew';
  crewMesh.castShadow = false;
  crewMesh.receiveShadow = true;

  const propMesh = new THREE.Mesh(propBuilt.geometry, propMat);
  propMesh.name = 'Dugout props';
  propMesh.castShadow = false;
  propMesh.receiveShadow = true;

  parent.add(crewMesh, propMesh);

  let lastKey = '';
  function applyPalette(geometry, tags, palettes) {
    const colAttr = geometry.getAttribute('color');
    for (let i = 0; i < tags.length; i++) {
      const [start, end, side, slot] = tags[i];
      const c = palettes[side]?.[slot];
      if (!c) continue;
      for (let v = start; v < end; v++) {
        colAttr.setXYZ(v, c.r, c.g, c.b);
      }
    }
    colAttr.needsUpdate = true;
  }

  function setTeams(homeCode = 'BOS', awayCode = 'NYY') {
    const key = homeCode + '|' + awayCode;
    if (key === lastKey) return;
    lastKey = key;
    const palettes = {
      home: buildTeamPalette(homeCode, false),
      away: buildTeamPalette(awayCode, true)
    };
    applyPalette(crewBuilt.geometry, crewBuilt.tags, palettes);
    applyPalette(propBuilt.geometry, propBuilt.tags, palettes);
  }

  setTeams('BOS', 'NYY');

  function update(time, excitement = 0) {
    uDugoutTime.value = time;
    uDugoutCheer.value = THREE.MathUtils.clamp((excitement - 0.22) * 1.35, 0, 1);
  }

  return { crewMesh, propMesh, setTeams, update };
}
