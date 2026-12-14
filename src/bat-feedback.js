import {clamp} from './physics.js';

// The Quest 2 Touch has one vibration motor per hand. Strong initial impulse and
// clear duration separation distinguish a clean barrel crack from handle sting.
// after: the second, weaker pulse once the first has finished. A barrel leaves a
// short clean ring, a jam off the handle a long sting, a graze nothing at all.
const profiles = {
  barrel: {label:'정타', strength:[.68,1.0], ms:[68,92], after:[.30,46],
    level:1.0, rate:1.03, cutoff:15500, crack:.54, body:.36, ring:.062, ringTime:.036},
  handle: {label:'손잡이 쪽', strength:[.58,.94], ms:[115,155], after:[.52,96],
    level:.82, rate:.80, cutoff:2100, crack:.09, body:.46, ring:.21, ringTime:.102},
  end: {label:'배트 끝', strength:[.50,.86], ms:[86,114], after:[.34,58],
    level:.76, rate:1.19, cutoff:7400, crack:.25, body:.11, ring:.18, ringTime:.068},
  graze: {label:'스친 공', strength:[.32,.64], ms:[42,58],
    level:.43, rate:1.32, cutoff:5600, crack:.10, body:.052, ring:.085, ringTime:.042}
};

export const batContactKinds = Object.keys(profiles);

export function batCue(kind, energy, extra = {}) {
  const profile = profiles[kind], power = clamp(energy, 0, 1);
  const between = ([low, high]) => low + (high - low) * power;
  return {
    kind,
    label: profile.label,
    strength: between(profile.strength),
    duration: Math.round(between(profile.ms)),
    level: profile.level * (.34 + .66 * power),
    rate: profile.rate * (1.04 - .08 * power),
    cutoff: profile.cutoff * (.62 + .38 * power),
    crack: profile.crack * (.28 + .72 * power),
    body: profile.body * (.30 + .70 * power),
    ring: profile.ring * (.30 + .70 * power),
    ringTime: profile.ringTime,
    heavy: !!extra.heavy,
    after: profile.after ? {
      strength: between(profile.strength) * profile.after[0] * (extra.heavy ? 1.3 : 1),
      duration: Math.round(profile.after[1] * (extra.heavy ? 1.45 : 1)),
      delay: Math.round(between(profile.ms)) + 18
    } : null
  };
}

export function cueForImpact({assisted, edge = 0, square, barrel, impulse, exit = 0}) {
  let kind = 'barrel';
  if (square < .38 || (assisted && edge > .52)) kind = 'graze';
  else if (barrel < .62) kind = 'handle';
  else if (barrel > .90) kind = 'end';
  // impulse is the normal change in ball velocity (m/s). A foul tip can
  // retain most of the incoming speed while transferring little to the bat.
  const impulseEnergy = impulse / 56;
  const energy = kind === 'graze' ? impulseEnergy : Math.max(impulseEnergy, clamp(exit / 45, 0, 1) * .92);
  const heavy = kind === 'barrel' && (exit >= 40 || impulse >= 46);
  return batCue(kind, energy, {heavy});
}

// Three-tier crowd swell keyed to exit velocity (m/s) and launch angle (deg):
//   1 'solid' — sharp liner / clean single-grade crack (short buzz)
//   2 'xbh'   — gap-splitter / warning-track drive (sustained mid swell)
//   3 'homer' — deep high-launch bomb (long climbing stadium roar)
export function contactSwell(exit, angle) {
  if (!Number.isFinite(exit) || !Number.isFinite(angle)) return null;
  if (exit >= 39 && angle >= 17 && angle <= 42) {
    return {tier: 3, name: 'homer', power: clamp((exit - 37) / 11, .35, 1)};
  }
  if ((exit >= 35.5 && angle >= 10 && angle <= 44) || (exit >= 40 && angle >= 5 && angle <= 46)) {
    return {tier: 2, name: 'xbh', power: clamp((exit - 34) / 10, .30, 1)};
  }
  if ((exit >= 31 && angle >= 4 && angle <= 48) || (exit >= 34 && angle >= -3 && angle <= 50)) {
    return {tier: 1, name: 'solid', power: clamp((exit - 30) / 9, .25, 1)};
  }
  return null;
}
