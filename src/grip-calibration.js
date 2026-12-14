import * as THREE from '../vendor/three.module.min.js';
import {batPalm} from './physics.js';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const BAT_BASE_PITCH_RAD = -69 * DEG2RAD;
const BAT_LENGTH = 0.84;
const BAT_BASE_QUAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), BAT_BASE_PITCH_RAD);
const BAT_BASE_INV = BAT_BASE_QUAT.clone().invert();
const Y_AXIS = new THREE.Vector3(0, 1, 0);

// Meta Quest 2 Touch gripSpace defaults:
// - gripSpace -Z points forward out of the knuckles/trigger, +Y up along the fist, +X right (inward thumb on left hand).
// - field-mitt.glb has +Z palm pocket, +Y fingertips, -X thumb -> rotY=180 deg aims palm forward (-Z) and thumb inward (+X)!
// - rotX=+12 deg matches natural relaxed wrist tilt when holding a Quest 2 Touch controller in catching posture.
export const GRIP_DEFAULTS = Object.freeze({
  batX: 0, batY: 0, batZ: 0,
  batPosX: 0, batPosY: 0, batPosZ: 0,
  gloveX: 12, gloveY: 180, gloveZ: 0,
  glovePosX: 0, glovePosY: 2, glovePosZ: -2,
});

export const GRIP_LIMITS = Object.freeze({
  angleMin: -180, angleMax: 180, angleStep: 1,
  posMin: -20, posMax: 20, posStep: 0.5,
});

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const roundHalf = v => Math.round(v * 2) / 2;
const wrapDeg = deg => {
  let d = ((deg + 180) % 360 + 360) % 360 - 180;
  if (Object.is(d, -0)) d = 0;
  if (d <= -180) d = 180;
  return Math.round(d);
};

function toVec3(p) {
  return p instanceof THREE.Vector3 ? p.clone() : new THREE.Vector3(p.x || 0, p.y || 0, p.z || 0);
}

function toQuat(q) {
  return q instanceof THREE.Quaternion ? q.clone() : new THREE.Quaternion(q.x || 0, q.y || 0, q.z || 0, q.w ?? 1);
}

export function gripUserQuat(settings, prefix) {
  const rx = (Number(settings?.[prefix + 'X']) || 0) * DEG2RAD;
  const ry = (Number(settings?.[prefix + 'Y']) || 0) * DEG2RAD;
  const rz = (Number(settings?.[prefix + 'Z']) || 0) * DEG2RAD;
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'ZXY'));
}

export function gripPosOffsetMeters(settings, prefix) {
  return new THREE.Vector3(
    (Number(settings?.[prefix + 'PosX']) || 0) * 0.01,
    (Number(settings?.[prefix + 'PosY']) || 0) * 0.01,
    (Number(settings?.[prefix + 'PosZ']) || 0) * 0.01
  );
}

// Compute live world-space Bat pose from controller gripSpace pose + saved settings.
export function applyBatGrip(controllerPos, controllerQuat, settings, batHand = 'right') {
  const cp = toVec3(controllerPos);
  const cq = toQuat(controllerQuat);
  const rotation = cq.clone().multiply(gripUserQuat(settings, 'bat')).multiply(BAT_BASE_QUAT);
  const offsetWorld = gripPosOffsetMeters(settings, 'bat').applyQuaternion(cq);
  const anchor = cp.add(offsetWorld);
  const palm = batPalm(batHand);
  const palmWorld = new THREE.Vector3(palm.x, palm.y, palm.z).applyQuaternion(rotation);
  const grip = anchor.sub(palmWorld);
  const axis = Y_AXIS.clone().applyQuaternion(rotation);
  const tip = grip.clone().addScaledVector(axis, BAT_LENGTH);
  return {grip, tip, rotation};
}

// Grip the bat with the support trigger. Both controllers may point in
// different directions, so the initial hand spacing establishes the neutral
// pose. The lead hand steers the barrel without moving the dominant palm.
//
// The correction lives in bat coordinates. Turning the whole assembly
// therefore needs no filtering and introduces no lag in the main hand.
export function createSupportGrip(){
  const rest=new THREE.Vector3(),current=new THREE.Vector3(),anchor=new THREE.Vector3(),palm=new THREE.Vector3();
  const inv=new THREE.Quaternion(),correction=new THREE.Quaternion(),goal=new THREE.Quaternion();
  const zero=new THREE.Quaternion();
  let active=false,stamp=0;
  function localSpan(pose,main,other){
    current.subVectors(main,other);
    const d=current.length();
    if(d>0)current.multiplyScalar(1/d).applyQuaternion(inv.copy(pose.rotation).invert());
    return d;
  }
  function begin(pose,main,other,hand,now){
    const d=localSpan(pose,main,other);
    if(!(d>=.105&&d<=.32))return false;
    rest.copy(current);palm.copy(batPalm(hand));correction.identity();
    stamp=now;active=true;return true;
  }
  function end(){
    const was=active;
    active=false;
    return was;
  }
  function steer(pose,main,other,now){
    if(!active||!main||!other)return false;
    const elapsed=(now-stamp)*.001;
    if(!(elapsed>=0&&elapsed<=.09))return false;
    const d=localSpan(pose,main,other);
    if(!(d>.075&&d<.392&&current.dot(rest)>.27))return false;
    stamp=now;
    goal.setFromUnitVectors(rest,current);
    const radians=goal.angleTo(zero);
    // Absorb hand tremor. The amount and rate of the extra rotation are
    // bounded, even with a suddenly bad optical observation. A still primary
    // controller cannot create a full swing from offhand tracking alone.
    const angle=Math.min(.38,Math.max(0,radians-.022)*.68);
    if(angle===0)goal.identity();else goal.slerp(zero,1-angle/radians);
    const step=correction.angleTo(goal)*(1-Math.exp(-elapsed/.020));
    correction.rotateTowards(goal,Math.min(step,3.35*elapsed));
    anchor.copy(palm).applyQuaternion(pose.rotation).add(pose.grip);
    pose.rotation.multiply(correction);
    pose.grip.copy(palm).applyQuaternion(pose.rotation).negate().add(anchor);
    pose.tip.copy(Y_AXIS).applyQuaternion(pose.rotation).multiplyScalar(BAT_LENGTH).add(pose.grip);
    return true;
  }
  return {begin,steer,end,get active(){return active;}};
}

// Compute live world-space Glove pose from support-hand controller gripSpace pose + saved settings.
export function applyGloveGrip(controllerPos, controllerQuat, settings, throwHand = 'right') {
  const cp = toVec3(controllerPos);
  const cq = toQuat(controllerQuat);
  const rotation = cq.clone().multiply(gripUserQuat(settings, 'glove'));
  const position = cp.add(gripPosOffsetMeters(settings, 'glove').applyQuaternion(cq));
  const scaleX = throwHand === 'left' ? -1 : 1;
  return {position, rotation, scaleX};
}

// Trigger-hold re-grip solver:
// While the player holds the trigger, the bat or glove stays frozen at (frozenPos, frozenQuat) in world space.
// When the player moves/rotates their Quest 2 controller into a comfortable grip and releases the trigger,
// this computes the exact XYZ angles (deg) and XYZ position offsets (cm) that lock that grip permanently.
export function solveGripFromHold(frozenPos, frozenQuat, ctrlPos, ctrlQuat, kind, hand = 'right') {
  const fp = toVec3(frozenPos);
  const fq = toQuat(frozenQuat);
  const cp = toVec3(ctrlPos);
  const cq = toQuat(ctrlQuat);
  const cqInv = cq.clone().invert();

  if (kind === 'bat') {
    const userQ = cqInv.clone().multiply(fq).multiply(BAT_BASE_INV);
    const euler = new THREE.Euler().setFromQuaternion(userQ, 'ZXY');
    const palm = batPalm(hand);
    const anchor = fp.clone().add(new THREE.Vector3(palm.x, palm.y, palm.z).applyQuaternion(fq));
    const localPos = anchor.sub(cp).applyQuaternion(cqInv);
    return {
      batX: wrapDeg(euler.x * RAD2DEG),
      batY: wrapDeg(euler.y * RAD2DEG),
      batZ: wrapDeg(euler.z * RAD2DEG),
      batPosX: clamp(roundHalf(localPos.x * 100), GRIP_LIMITS.posMin, GRIP_LIMITS.posMax),
      batPosY: clamp(roundHalf(localPos.y * 100), GRIP_LIMITS.posMin, GRIP_LIMITS.posMax),
      batPosZ: clamp(roundHalf(localPos.z * 100), GRIP_LIMITS.posMin, GRIP_LIMITS.posMax),
    };
  }

  const userQ = cqInv.clone().multiply(fq);
  const euler = new THREE.Euler().setFromQuaternion(userQ, 'ZXY');
  const localPos = fp.clone().sub(cp).applyQuaternion(cqInv);
  return {
    gloveX: wrapDeg(euler.x * RAD2DEG),
    gloveY: wrapDeg(euler.y * RAD2DEG),
    gloveZ: wrapDeg(euler.z * RAD2DEG),
    glovePosX: clamp(roundHalf(localPos.x * 100), GRIP_LIMITS.posMin, GRIP_LIMITS.posMax),
    glovePosY: clamp(roundHalf(localPos.y * 100), GRIP_LIMITS.posMin, GRIP_LIMITS.posMax),
    glovePosZ: clamp(roundHalf(localPos.z * 100), GRIP_LIMITS.posMin, GRIP_LIMITS.posMax),
  };
}

export function resetGripSettings(settings, kind) {
  const keys = kind === 'bat'
    ? ['batX', 'batY', 'batZ', 'batPosX', 'batPosY', 'batPosZ']
    : ['gloveX', 'gloveY', 'gloveZ', 'glovePosX', 'glovePosY', 'glovePosZ'];
  for (const key of keys) settings[key] = GRIP_DEFAULTS[key];
  return settings;
}
