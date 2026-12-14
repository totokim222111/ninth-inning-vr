import * as THREE from 'three';

export const FIELD_CONTACT_PHASE = .70;
export const FIELD_TRANSFER_PHASE = .60;
export const FIELD_THROW_RELEASE = .66;

const turn = Math.PI * 2;
const up = new THREE.Vector3(0, 1, 0);
const zero = () => new THREE.Vector3();
const clamp = THREE.MathUtils.clamp;
const smooth = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;
const wrap = time => time - Math.floor(time);
const captureActions = new Set(['ground', 'fly', 'receive', 'relay', 'stretch', 'tag']);

// The ball-side palm travels behind the ear, over the plant foot, then down
// across the body. Samples around release preserve forward wrist velocity.
const throwingHand = [
  [0, -.082, 1.130, .217], [.16, -.272, 1.185, .045],
  [.36, -.434, 1.390, -.205], [.48, -.462, 1.552, -.202],
  [.56, -.407, 1.625, -.108], [.615, -.318, 1.646, .091],
  [FIELD_THROW_RELEASE, -.213, 1.594, .382], [.728, -.080, 1.449, .536],
  [.84, .115, 1.158, .386], [1, .170, .936, .178],
];
const throwingGlove = [
  [0, .139, 1.156, .188], [.22, .277, 1.250, .326],
  [.43, .229, 1.333, .446], [.62, .129, 1.205, .264],
  [.79, .114, 1.112, .168], [1, .166, 1.013, .158],
];

function samplePath(keys, phase, out) {
  let i = 0;
  while (i < keys.length - 2 && phase > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1];
  const prev = keys[Math.max(0, i - 1)], next = keys[Math.min(keys.length - 1, i + 2)];
  const span = b[0] - a[0], t = clamp((phase - a[0]) / span, 0, 1), t2 = t * t, t3 = t2 * t;
  for (let axis = 0; axis < 3; axis++) {
    const n = axis + 1;
    const va = (b[n] - prev[n]) / (b[0] - prev[0]);
    const vb = (next[n] - a[n]) / (next[0] - a[0]);
    out.setComponent(axis, (2*t3 - 3*t2 + 1)*a[n] + (t3 - 2*t2 + t)*span*va
      + (3*t2 - 2*t3)*b[n] + (t3 - t2)*span*vb);
  }
  return out;
}

function sideFrame() {
  return {
    foot: zero(), footAngles: zero(), palm: zero(), handAngles: zero(),
    elbow: zero(), knee: zero(),
  };
}

// All planned contacts are the centre of the glove pocket, ball in the
// throwing fingers, or underside of the shoe. Bone lengths never change.
export function createFieldMotion({ root, bones, rig, solveLimb, pocketOffset, handOffset }) {
  const hips = bones[rig.pelvis], chest = bones[rig.spine], head = bones[rig.head];
  const right = sideFrame(), left = sideFrame();
  const hip = zero(), hipAngles = zero(), backAngles = zero(), headAngles = zero();
  const target = zero(), shoulder = zero(), wrist = zero(), scratch = zero(), pole = zero();
  const chestOrigin = zero(), nominalHip = zero(), support = zero();
  const previousPocket = zero(), previousPalm = zero(), previousHip = zero();
  const previousHipAngles = zero(), previousBack = zero(), previousHead = zero();
  const previousRight = sideFrame(), previousLeft = sideFrame();
  const joint = zero(), pickup = zero(), result = zero();
  const hipSocket = zero(), kneeAxis = zero(), kneeBend = zero(), circleUp = zero();
  const chestQ = new THREE.Quaternion(), chestInv = new THREE.Quaternion(), hipInv = new THREE.Quaternion();
  const rotation = new THREE.Quaternion(), localRotation = new THREE.Quaternion();
  const axes = new THREE.Euler(0, 0, 0, 'YXZ');
  const sole = new THREE.Vector3(0, -.042, .155), fingers = new THREE.Vector3(.013, -.130, .014);
  let lastAction = '', previousCapture = false, runningStart = false, runnerContact = 'foot';
  let alignPocket = false, bodyAim = 0, jump = 0, previousJump = 0;

  function remember() {
    previousHip.copy(hip); previousHipAngles.copy(hipAngles); previousBack.copy(backAngles);
    previousHead.copy(headAngles); previousJump = jump;
    for (const key of Object.keys(right)) {
      previousRight[key].copy(right[key]); previousLeft[key].copy(left[key]);
    }
    // World sockets include the final two-bone solution even if the previous
    // target was outside the player's reach.
    const hands = [[rig.left,pocketOffset,previousPocket],[rig.right,handOffset,previousPalm]];
    for (const [side,offset,out] of hands) {
      const bone = bones[side.hand]; bone.updateWorldMatrix(true,false);
      root.worldToLocal(out.copy(offset).applyMatrix4(bone.matrixWorld));
    }
  }

  function approachFromPrevious(weight, includePalms) {
    if (weight <= 0) return;
    hip.lerp(previousHip,weight); hipAngles.lerp(previousHipAngles,weight);
    backAngles.lerp(previousBack,weight); headAngles.lerp(previousHead,weight);
    jump = mix(jump,previousJump,weight);
    for (const key of ['foot','footAngles','handAngles','elbow','knee']) {
      right[key].lerp(previousRight[key],weight); left[key].lerp(previousLeft[key],weight);
    }
    if (includePalms) {
      right.palm.lerp(previousRight.palm,weight); left.palm.lerp(previousLeft.palm,weight);
    }
  }

  function frame() {
    hip.set(0, .766, -.047); hipAngles.set(0, 0, 0);
    backAngles.set(.295, 0, 0); headAngles.set(-.14, 0, 0);
    right.foot.set(-.26, .063, -.045); left.foot.set(.26, .063, .069);
    right.footAngles.set(0, -.13, 0); left.footAngles.set(0, .13, 0);
    right.palm.set(-.155, .825, .227); left.palm.set(.161, .810, .302);
    right.handAngles.set(-.38, -.12, -.12); left.handAngles.set(-.19, .09, .29);
    right.knee.set(-.31, .01, 1); left.knee.set(.31, .01, 1);
    right.elbow.set(-.83, -.39, -.32); left.elbow.set(.84, -.37, -.22);
    alignPocket = false; bodyAim = 0; jump = 0;
  }

  function orientation(out, angles) {
    return out.setFromEuler(axes.set(angles.x, angles.y, angles.z, 'YXZ'));
  }

  function torso() {
    hips.position.copy(hip); orientation(hips.quaternion, hipAngles);
    orientation(chest.quaternion, backAngles); orientation(head.quaternion, headAngles);
    chestQ.copy(hips.quaternion).multiply(chest.quaternion); chestInv.copy(chestQ).invert();
    hipInv.copy(hips.quaternion).invert();
    chestOrigin.copy(chest.position).applyQuaternion(hips.quaternion).add(hip);
  }

  function reach() {
    nominalHip.copy(hip);
    orientation(rotation, left.handAngles);
    wrist.copy(pocketOffset).applyQuaternion(rotation).negate().add(left.palm);
    shoulder.copy(bones[rig.left.upper].position).applyQuaternion(chestQ).add(chestOrigin);
    scratch.copy(wrist).sub(shoulder);
    const distance = scratch.length(), available = .556;
    if (distance <= available) return;
    // Take the shortest fraction of a weight shift which can actually reach
    // the pocket. A single radial correction becomes too short when its down
    // component hits the crouch limit on a low backhand.
    joint.copy(nominalHip).add(scratch);
    pole.set(
      clamp(joint.x, Math.max(-.74, nominalHip.x-.51), Math.min(.74, nominalHip.x+.51)),
      clamp(joint.y, nominalHip.y < .43 ? .185 : .22, 1.02+jump),
      clamp(joint.z, Math.max(-.48, nominalHip.z-.36), Math.min(.79, nominalHip.z+.52))
    ).sub(nominalHip);
    const span = pole.lengthSq(), projection = pole.dot(scratch);
    const discriminant = projection*projection - span*(distance*distance - available*available);
    const fraction = discriminant >= 0 && span > 1e-8
      ? clamp((projection - Math.sqrt(discriminant)) / span, 0, 1) : 1;
    hip.addScaledVector(pole, fraction);
    torso();
  }

  function limbs(frame, side, offset) {
    orientation(rotation, frame.footAngles);
    localRotation.copy(hipInv).multiply(rotation);
    joint.copy(frame.foot).sub(hip).applyQuaternion(hipInv);
    hipSocket.copy(bones[side.thigh].position).applyQuaternion(hips.quaternion).add(hip);
    kneeAxis.copy(frame.foot).sub(hipSocket);
    const length = clamp(kneeAxis.length(), .027, .8739);
    kneeAxis.normalize();
    const along = (.450*.450 - .424*.424 + length*length) / (2*length);
    const radius = Math.sqrt(Math.max(0, .450*.450 - along*along));
    kneeBend.copy(frame.knee).addScaledVector(kneeAxis,-frame.knee.dot(kneeAxis)).normalize();
    // The knee can swivel around the ankle–hip line. Keep the knee pad above
    // the dirt during a low cross-body tag without moving the planted cleat.
    const centre = hipSocket.y + kneeAxis.y*along;
    if (centre + radius*kneeBend.y < .077 && radius > .001) {
      circleUp.copy(up).addScaledVector(kneeAxis,-kneeAxis.y);
      const vertical = circleUp.length();
      if (vertical > .005) {
        circleUp.multiplyScalar(1/vertical);
        const needed = clamp((.077-centre)/(radius*vertical), -1, 1);
        const current = kneeBend.dot(circleUp);
        kneeBend.addScaledVector(circleUp,-current).normalize()
          .multiplyScalar(Math.sqrt(1-needed*needed)).addScaledVector(circleUp,needed);
      }
    }
    pole.copy(kneeBend).applyQuaternion(hipInv);
    solveLimb(bones[side.thigh], bones[side.shin], bones[side.foot], joint, pole, .450, .424, localRotation);
    orientation(rotation, frame.handAngles);
    localRotation.copy(chestInv).multiply(rotation);
    joint.copy(offset).applyQuaternion(rotation).negate().add(frame.palm).sub(chestOrigin).applyQuaternion(chestInv);
    pole.copy(frame.elbow).applyQuaternion(chestInv);
    solveLimb(bones[side.upper], bones[side.fore], bones[side.hand], joint, pole, .300, .263, localRotation);
  }

  function finish(bareHands = false) {
    if (bodyAim) {
      for (const side of [left, right]) {
        side.palm.applyAxisAngle(up, bodyAim); side.foot.applyAxisAngle(up, bodyAim);
        side.elbow.applyAxisAngle(up, bodyAim); side.knee.applyAxisAngle(up, bodyAim);
        side.handAngles.y += bodyAim; side.footAngles.y += bodyAim;
      }
      hip.applyAxisAngle(up, bodyAim); hipAngles.y += bodyAim;
    }
    torso();
    if (alignPocket) reach();
    limbs(right, rig.right, handOffset); limbs(left, rig.left, bareHands ? handOffset : pocketOffset);
    return root;
  }

  function strideLeg(side, sign, phase, pursuit) {
    const stride = wrap(phase), stance = .435;
    const length = pursuit ? .69 : .79;
    let z, lift, pitch;
    if (stride < stance) {
      const t = stride / stance;
      z = length * (.47 - t); lift = 0;
      pitch = mix(-.21, .64, smooth(t, .11, .97));
    } else {
      const t = (stride - stance) / (1 - stance);
      z = length * (smooth(t, .06, .98) - .53);
      lift = (pursuit ? .205 : .258) * Math.pow(Math.sin(Math.PI*t), .80);
      pitch = mix(.74, -.26, smooth(t, .15, .96));
    }
    // Rock from heel to spikes while the planted sole remains on the dirt.
    const floor = Math.max(.069*Math.cos(pitch) + .154*Math.sin(pitch),
      .062*Math.cos(pitch) - .063*Math.sin(pitch));
    side.foot.set(sign * (.102 + .021*Math.sin(turn*stride)), Math.max(.058, floor) + lift, z);
    side.footAngles.set(pitch, sign*.057, -sign*.035*Math.sin(turn*stride));
    side.knee.set(sign*.10, .03, 1);
    const hand = Math.cos(turn*stride);
    side.palm.set(sign*(.222 + .037*Math.max(0, hand)), 1.092 - .163*hand, .040 - .286*hand);
    side.elbow.set(sign*.29, -.66, -.90);
    side.handAngles.set(-.53 - .39*hand, sign*.10, sign*.17);
  }

  function running(phase, pursuit, returning) {
    const swing = Math.cos(turn * phase);
    hip.set(.018*Math.sin(turn*phase), .825 + .047*Math.pow(Math.sin(turn*phase), 2), .002);
    hipAngles.set(.018, -.107*swing, .039*swing);
    backAngles.set(pursuit ? .345 : .285, .248*swing + (returning ? .15 : 0), -.052*swing);
    headAngles.set(-.19, (returning ? .50 : 0) - .090*swing, .027*swing);
    strideLeg(right, -1, phase, pursuit); strideLeg(left, 1, phase+.5, pursuit);
    if (pursuit) {
      left.palm.y -= .105; left.handAngles.set(-.49, .14, .79);
      left.palm.z = left.palm.z*.70 + .11;
    }
  }

  function capture(action, p, actual) {
    const settle = smooth(p, .025, .52);
    alignPocket = true;
    if (action === 'ground') {
      hip.set(-.026*settle, .748 - .428*settle, -.078 + .098*settle);
      backAngles.set(.31 + .43*settle, -.09*settle, -.042*settle);
      headAngles.set(-.11 + .43*settle, -.08, .015);
      right.foot.set(-.287, .064, -.084); left.foot.set(.297, .064, .115);
      right.knee.set(-.40,1.22,1); left.knee.set(.43,1.08,1);
      left.palm.set(.131 - .102*settle, mix(.71, .090, settle), .287 + .156*settle);
      left.handAngles.set(-.39 - .51*settle, .04, .44 + 2.22*settle);
      left.elbow.set(.71, -.30, .41); right.elbow.set(-.64, -.21, .33);
    } else if (action === 'fly') {
      const high = actual ? target.y : 1.86;
      jump = clamp((high - 1.88)*.76, 0, .36) * settle;
      hip.set(-.025 + .065*settle, .790 + .118*settle + jump, -.060 - .020*settle);
      right.foot.set(-.158, .064 + jump + .062*settle*smooth(jump,.015,.093), -.142);
      left.foot.set(.177, .068 + jump, .128);
      right.footAngles.x = .12 + jump*.7; left.footAngles.x = .085 + jump*.4;
      backAngles.set(.18 - .30*settle, -.12, -.12*settle);
      headAngles.set(-.48 - .22*settle, -.095, .07);
      left.palm.set(.21, mix(1.075, 1.855, settle), .25 + .045*settle);
      left.handAngles.set(-.65 + .31*settle, -.1, .18 - .39*settle);
      left.elbow.set(.93, .14, -.26); right.elbow.set(-.66, .30, .10);
    } else if (action === 'stretch') {
      hip.set(.052 + .071*settle, .75 - .125*settle, .008 + .182*settle);
      right.foot.set(-.112, .066, -.142);
      left.foot.set(.214 + .077*settle, .067 + .093*Math.sin(Math.PI*settle), .096 + .456*settle);
      left.footAngles.y = .26; right.footAngles.y = -.29;
      right.knee.set(-.40,.52,1); left.knee.set(.27,.52,1);
      backAngles.set(.29 + .18*settle, -.23, -.10*settle);
      left.palm.set(.17 + .105*settle, 1.09, .28 + .35*settle);
      left.handAngles.set(-.21, .09, -.39); left.elbow.set(.91, -.16, -.15);
    } else if (action === 'tag') {
      const side = actual ? clamp(target.x*1.7, -.95, .95) : .61;
      hip.set(.17*side*settle, .77 - .274*settle, .085*settle);
      backAngles.set(.30 + .30*settle, .37*side*settle, -.16*side*settle);
      headAngles.set(.18, .33*side, 0);
      right.foot.set(-.265, .064, -.118); left.foot.set(.32, .065, .115);
      right.knee.set(-.39,.91,1); left.knee.set(.36,.85,1);
      left.palm.set(.12 + .26*side*settle, mix(1.045, .38, settle), .273 + .105*settle);
      left.handAngles.set(-.54, side*.30, .35 + 1.47*settle);
      left.elbow.set(.77, .02, -.31);
    } else {
      const relay = action === 'relay';
      hip.set(relay ? -.060 + .108*settle : .018*settle, .771 + .043*settle, -.042);
      hipAngles.y = relay ? -.34 + .17*settle : -.09;
      backAngles.set(.20 - .13*settle, relay ? -.32 + .14*settle : -.15, -.035);
      right.foot.set(-.22, .064, relay ? -.23 : -.105);
      left.foot.set(.206, .067, relay ? .24 : .155);
      headAngles.set(-.07, relay ? .29 : .07, .02);
      left.palm.set(.175, mix(.94, relay ? 1.36 : 1.18, settle), .30 + .14*settle);
      left.handAngles.set(-.20, -.09, .105); left.elbow.set(.84, -.30, -.24);
    }
    if (actual) {
      left.palm.lerp(target, settle);
      headAngles.y += clamp(Math.atan2(target.x, Math.max(.2, target.z)), -.72, .72) * settle * .55;
    }
    if (action === 'ground' || action === 'fly' || action === 'tag') {
      support.copy(left.palm);
      support.x -= action === 'fly' ? .225 : .080;
      support.y += action === 'ground' ? .142 : action === 'fly' ? -.265 : .057;
      support.z -= action === 'ground' ? .013 : .082;
      if (action === 'fly') {
        support.x = Math.min(-.204,support.x);
        support.y = Math.min(hip.y+.49,support.y);
      }
      right.palm.lerp(support, settle*.91);
    } else {
      right.palm.set(-.088, 1.005 + .087*settle, .261);
    }
  }

  function transfer(p) {
    const rise = smooth(p, 0, .60), separate = smooth(p, .63, 1);
    hip.set(-.018, .809, -.065);
    backAngles.set(.204 - .09*rise, -.105 - .19*separate, 0);
    right.foot.set(-.177, .067, -.111); left.foot.set(.216, .067, .108+.061*separate);
    pickup.set(.026, 1.105, .256);
    left.palm.copy(previousCapture ? previousPocket : support.set(.169,.956,.361)).lerp(pickup, rise);
    right.palm.copy(previousCapture ? previousPalm : support.set(-.193,.939,.232)).lerp(pickup, smooth(p,.07,.56));
    left.palm.lerp(support.set(.139,1.156,.188), separate);
    right.palm.lerp(support.set(-.082,1.130,.217), separate);
    left.handAngles.set(-.65, -.35, .59); right.handAngles.set(-.63, .21, -.46);
    left.elbow.set(.86,-.39,-.28); right.elbow.set(-.88,-.24,-.32);
    if (previousCapture) {
      approachFromPrevious(1-rise,false);
      alignPocket = p < FIELD_TRANSFER_PHASE;
    }
  }

  function throwing(p, actual) {
    const gather = smooth(p, 0, .39), step = smooth(p, .27, .63), follow = smooth(p, .64, .98);
    const swing = smooth(p, .42, .70), recovery = smooth(p, .77, 1);
    hip.set(-.05*gather + .096*step, .805 + .075*gather - .044*follow, -.073*gather + .205*step);
    hipAngles.set(.03, -.57*gather + .96*step - .14*recovery, -.064*gather + .105*swing);
    backAngles.set(.13 - .155*gather + .38*follow, -.64*gather + 1.12*swing, -.09*gather + .135*swing);
    headAngles.set(-.11, -(hipAngles.y+backAngles.y)*.69, -.035);
    right.foot.set(-.211, .065 + .156*follow, -.207 + .201*recovery);
    left.foot.set(.175, .068 + .146*Math.sin(Math.PI*step), .057 + .379*step);
    right.footAngles.set(.04 + .69*follow, -.28, -.05);
    left.footAngles.set(-.10 + .16*step, -.06, .02);
    samplePath(throwingHand, p, right.palm); samplePath(throwingGlove, p, left.palm);
    right.elbow.set(-.89, .26 + .31*gather - .40*follow, -.46);
    left.elbow.set(.76, -.40, -.33);
    right.handAngles.set(-.41 - .77*gather + 1.26*follow, -.30 + .88*swing, -.43 + .61*swing);
    left.handAngles.set(-.45, -.10, .50 + .72*follow);
    if (actual) bodyAim = clamp(Math.atan2(target.x, target.z), -.77, .77);
  }

  function fieldPose(action = 'ready', phase = 0, targetWorld, plantLift = 0) {
    const finite = Number.isFinite(phase) ? phase : 0;
    const p = action === 'charge' || action === 'ready' ? wrap(finite) : clamp(finite, 0, 1);
    let actual = false;
    if (targetWorld && Number.isFinite(targetWorld.x + targetWorld.y + targetWorld.z)) {
      target.copy(targetWorld); root.worldToLocal(target); actual = true;
    }
    if (action === 'transfer' && lastAction !== 'transfer') {
      previousCapture = captureActions.has(lastAction);
      if (previousCapture) remember();
    }
    lastAction = action; frame();
    if (captureActions.has(action)) {
      capture(action, p, actual);
      if(action==='stretch')right.foot.y+=plantLift;
    }
    else if (action === 'charge') running(p, true, false);
    else if (action === 'transfer') transfer(p);
    else if (action === 'throw') throwing(p, actual);
    else {
      hip.y += .014*Math.sin(turn*p); left.palm.y += .026*Math.sin(turn*p+.38);
    }
    if(actual&&(action==='ready'||action==='charge')){
      const range=Math.hypot(target.x,target.z);
      headAngles.y+=clamp(Math.atan2(target.x,target.z),-.95,.95)*.74;
      headAngles.x-=clamp(Math.atan2(target.y-1.52,Math.max(.3,range)),-.45,.82)*.82;
    }
    return finish();
  }

  function slide(p, headfirst) {
    const drop = smooth(p, .015, .67), extension = smooth(p, .16, .83), land = smooth(p,.54,.96);
    if (headfirst) {
      hip.set(-.031*drop, mix(.813,.197,drop)+.113*Math.sin(Math.PI*drop), -.04 + .04*drop);
      hipAngles.set(.14 + .65*drop, .10*drop, -.084*drop);
      backAngles.set(.23+.465*extension, -.10*drop, .07*drop);
      headAngles.set(-.23-.54*extension, -.08, 0);
      right.foot.set(-.119, .071+.252*Math.sin(Math.PI*drop)+.049*land, -.217-.50*extension);
      left.foot.set(.180, .065+.331*Math.sin(Math.PI*drop)+.125*land, .005-.704*extension);
      right.footAngles.x=.74*drop; left.footAngles.x=.92*drop;
      left.palm.set(.155,.945-.797*drop,.218+.608*extension);
      right.palm.set(-.112,.966-.875*drop,.260+.705*extension);
      right.handAngles.set(-1.15*extension,0,-.045); left.handAngles.set(-1.05*extension,0,.060);
      right.elbow.set(-.61,.40,-.49); left.elbow.set(.72,.40,-.56);
    } else {
      hip.set(-.039-.071*drop, mix(.816,.182,drop), .015);
      hipAngles.set(-.17*drop, -.34*drop, .19*drop);
      backAngles.set(.20-.56*drop, .31*drop, -.19*drop);
      headAngles.set(-.12+.23*drop, -.09, .09);
      left.foot.set(.107+.072*drop, .065+.159*Math.sin(Math.PI*drop)+.013*land, .073+.705*extension);
      right.foot.set(-.161-.11*drop, .071+.12*Math.sin(Math.PI*drop), -.133+.278*extension);
      left.footAngles.set(-.24*drop, .10, -.08);
      right.footAngles.set(-.12, -.63*drop, .42*drop);
      right.knee.set(-.87,.20,.60); left.knee.set(.16,.39,1);
      left.palm.set(.18+.23*drop, 1.07-.575*drop, .25-.42*extension);
      right.palm.set(-.21-.19*drop,.977-.65*drop,.074-.215*extension);
      right.elbow.set(-.40,.34,-.81); left.elbow.set(.48,.48,-.72);
    }
  }

  function runnerPose(action = 'stand', phase = 0) {
    const t = Number.isFinite(phase) ? phase : 0;
    const p = action === 'slide' || action === 'dive' ? clamp(t,0,1) : wrap(t);
    const sliding = action === 'slide' || action === 'dive';
    if (sliding && lastAction !== action) {
      runningStart = lastAction === 'sprint' || lastAction === 'return' || lastAction === 'lead';
      if (runningStart) remember();
    }
    lastAction = action; runnerContact = action === 'dive' ? 'hand' : 'foot'; frame();
    if (action === 'sprint' || action === 'return') running(p, false, action === 'return');
    else if (sliding) {
      slide(p, action === 'dive');
      if (runningStart) approachFromPrevious(1-smooth(p,0,.27),true);
    }
    else if (action === 'lead') {
      const bounce = Math.sin(turn*p), step = Math.cos(turn*p);
      hip.set(.061*step, .745+.023*bounce, -.060);
      hipAngles.set(.01,-.18,.042*step); backAngles.set(.36,.26,-.045*step);
      headAngles.set(-.22,-.58+.08*bounce,.02);
      right.foot.set(-.304,.065+.022*Math.max(0,step),-.071);
      left.foot.set(.301,.065+.019*Math.max(0,-step),.075);
      right.palm.set(-.235,.787+.040*bounce,.204);
      left.palm.set(.262,.856-.042*bounce,.232);
    } else {
      hip.set(.011,.925+.006*Math.sin(turn*p),-.021); backAngles.set(.047,-.09,0);
      right.foot.set(-.151,.067,-.036); left.foot.set(.140,.067,.061);
      right.palm.set(-.245,.801,.078); left.palm.set(.249,.791,.091);
      headAngles.set(-.045,.18,0);
    }
    return finish(true);
  }

  function runnerTouchWorld(out = result) {
    const hand = runnerContact === 'hand';
    const bone = bones[hand ? rig.right.hand : rig.left.foot];
    bone.updateWorldMatrix(true, false);
    return out.copy(hand ? fingers : sole).applyMatrix4(bone.matrixWorld);
  }
  return { fieldPose, runnerPose, runnerTouchWorld };
}
