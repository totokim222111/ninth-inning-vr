const noMods = Object.freeze({});
const battingMods = Object.freeze({ batMargin:.15, batTiming:.15 });
const pitchingMods = Object.freeze({ pitchAssist:.08, speedKmh:3 });

export function createZoneController({ holdSeconds = .35 } = {}) {
  let charge = 0, used = false, active = false, holdTime = 0;
  function endPlateAppearance() { active = false; holdTime = 0; }
  function resetGame(saved) {
    charge = Number.isFinite(saved?.charge) ? Math.max(0, Math.min(100, saved.charge)) : 0;
    used = saved?.used === true;
    endPlateAppearance();
  }
  function addCharge(amount) {
    if (Number.isFinite(amount) && amount > 0) charge = Math.min(100, charge + amount);
    return charge;
  }
  function canActivate() { return charge >= 100 && !used; }
  function activate() {
    if (!canActivate()) return false;
    charge = 0;
    used = true;
    active = true;
    holdTime = 0;
    return true;
  }
  function updateHold(pressed, dt, eligible) {
    if (!pressed || !eligible || !canActivate()) { holdTime = 0; return false; }
    if (!Number.isFinite(dt) || dt <= 0) return false;
    holdTime = Math.min(holdSeconds, holdTime + dt);
    return holdTime + 1e-9 >= holdSeconds && activate();
  }
  return {
    resetGame, endPlateAppearance, addCharge, canActivate, activate, updateHold,
    timeScale:phase => active && phase === 'pitch' ? .72 : 1,
    mods:role => !active ? noMods : role === 'bat' ? battingMods : role === 'pitch' ? pitchingMods : noMods,
    snapshot:() => ({ charge, used, active, holdTime, ready:canActivate() })
  };
}
