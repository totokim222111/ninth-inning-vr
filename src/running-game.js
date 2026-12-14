import {add, clamp, fieldingSpots, length, mix, scale, sub, unit, v} from './physics.js';

// Seconds from the pitcher's first move, distances in the game's world metres.
// Base indices are first/second/third/home. Fielder indices match fieldingSpots.
const bags = [v(19.4, 0, -19.4), v(0, 0, -38.8), v(-19.4, 0, -19.4), v()];
const mound = v(0, .255, -18.44), catcher = v(0, 0, .95);
const limit = 2;
const count = g => clamp(Math.floor(g.disengagements || 0), 0, limit);
const occupied = (g, base) => Number.isInteger(base) && base >= 0 && base < 3 && !!g?.bases?.[base];
const playable = g => g && !g.done && (g.outs || 0) < 3;
const value = (n, fallback) => Number.isFinite(n) ? n : fallback;
const between = (rng, low, high) => low + (high - low) * rng();
const frame = (t, p, pose) => pose ? {t, ...p, pose} : {t, ...p};
const distance = (a, b) => length(sub(a, b));
const atHeight = (p, y) => v(p.x, y, p.z);
const toSecond = hand => hand === 'left' ? 1 : 2;
const defender = (base, hand) => [3, toSecond(hand), 0, 8][base];

// MLB's 2023 Statcast first-move sample measured 9.6, 10.4 and 11.1 ft leads
// at first after zero, one and two disengagements. Individual leads vary.
// https://www.mlb.com/news/baseball-savant-metric-pitcher-stolen-base-prevention
export function getLeads(game, readySeconds = 4) {
  const elapsed = Math.max(0, value(readySeconds, 12));
  const takingLead = 1 - Math.exp(-1.12 * elapsed);
  return bags.slice(0, 3).map((_, base) => {
    if (!playable(game) || !occupied(game, base)) return 0;
    const slot = game.line?.[game.half === 'bottom' ? 1 : 0] || 0;
    const variation = .22 * Math.sin(2.1 * (slot + 1) + 1.8 * base + (game.inning || 1));
    const fullLead = [2.95, 4.40, 3.00][base] + .23 * count(game) + variation;
    return fullLead * takingLead;
  });
}

export function runnerLeadPosition(base, metres = 0) {
  if (base === -1 || base === 3) return {...bags[3]};
  const lead = clamp(value(metres, 0), 0, 12);
  const p = add(bags[base], scale(unit(sub(bags[base + 1], bags[base])), lead));
  // At third runners take their primary lead in foul territory.
  if (base === 2) { const foul = Math.min(lead * .14, .40); p.x -= foul; p.z += foul; }
  return p;
}

function receivingPosition(base) {
  return [v(19.70, 0, -19.80), v(.18, 0, -39.23), v(-19.72, 0, -19.71), catcher][base];
}

export function getRunningDefense(game, batterHand = 'right') {
  const spots = fieldingSpots.map(([x, z]) => v(x, 0, z));
  spots[7] = {...mound}; spots[8] = {...catcher};
  if (occupied(game, 0)) spots[3] = receivingPosition(0);
  if (occupied(game, 1)) {
    const id = toSecond(batterHand);
    spots[id] = v(id === 1 ? -3.35 : 3.35, 0, -38.20);
  }
  if (occupied(game, 2)) spots[0] = v(-19.0, 0, -21.16);
  return spots;
}

export function chooseSteal(game, rng = Math.random, options = {}) {
  if (!playable(game)) return null;
  const attempt = [.014, .053, .104][count(game)];
  // A full-count, two-out forced runner goes on the pitch as part of the
  // batter's play. Do not record that routine movement as a steal attempt.
  const forcedStart = game.outs === 2 && game.balls === 3 && game.strikes === 2;
  for (let from = 2; from >= 0; from--) {
    if (!occupied(game, from) || (from < 2 && occupied(game, from + 1))) continue;
    if (forcedStart && game.bases.slice(0, from + 1).every(Boolean)) continue;
    let chance = attempt;
    if (from === 1) chance *= game.outs === 1 ? .66 : .27;
    // A straight steal of home needs an unusually long look at home. With a
    // normal delivery the catcher already has the ball before the runner.
    if (from === 2) chance = options.pitchCatchTime >= 2.6 && game.outs === 2 ? .003 : 0;
    if (chance && rng() < chance) return from;
  }
  return null;
}

// Use the count and bases BEFORE scoring the pitch. A walk protects only a
// forced advance. A strikeout with fewer than two outs leaves the ball live.
// 2026 OBR 5.06(b)(3)(B), 5.09(b)(4)-(5), 9.07.
// https://mktg.mlbstatic.com/mlb/official-information/2026-official-baseball-rules.pdf
export function stealIsLive(game, from, call) {
  if (!playable(game) || !occupied(game, from)) return false;
  if (!['ball', 'strike', 'walk', 'strikeout', 'foulTip'].includes(call)) return false;
  if (call === 'walk' || (call === 'ball' && game.balls === 3)) {
    return !game.bases.slice(0, from + 1).every(Boolean);
  }
  const strikeout = call === 'strikeout' || (call !== 'ball' && game.strikes === 2);
  return !(strikeout && game.outs === 2);
}

// Constant acceleration followed by peak sprint speed. Inverting this curve
// also gives the instant a returning hand or a sliding runner is in tag range.
function travelTime(metres, speed, acceleration, initial = 0) {
  const beforeCruise = (speed * speed - initial * initial) / (2 * acceleration);
  return metres < beforeCruise ? (Math.sqrt(initial * initial + 2 * metres * acceleration) - initial) / acceleration
    : (speed - initial) / acceleration + (metres - beforeCruise) / speed;
}

function coverTime(start, end) {
  const metres = distance(start, end);
  return metres < .09 ? 0 : .12 + travelTime(metres, 6.8, 7.8);
}

function pushFrame(frames, next) {
  const last = frames.at(-1);
  if (last && Math.abs(last.t - next.t) < 1e-7) frames[frames.length - 1] = next;
  else frames.push(next);
}

export function sampleRunningTrack(frames, time) {
  if (!frames?.length) return null;
  if (time <= frames[0].t) return {...frames[0]};
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1], b = frames[i];
    if (time < b.t) return frame(time, mix(a, b, (time - a.t) / (b.t - a.t)), a.pose);
  }
  return {...frames[frames.length - 1]};
}

function throwArc(frames, start, end, release, arrive) {
  const flight = arrive - release;
  for (let i = 0; i <= 8; i++) {
    const u = i / 8, p = mix(start, end, u);
    p.y += 4.9033 * flight * flight * u * (1 - u);
    pushFrame(frames, frame(release + flight * u, p));
  }
}

function runnerRace(start, target, reaction, speed, acceleration, isReturn, initial = 0) {
  const metres = distance(start, target), reach = isReturn ? .62 : .27;
  const stride = Math.max(0, metres - reach);
  const slide = Math.min(stride, isReturn ? 1.05 : 2.38);
  const headStart = metres <= .20 ? 0 : reaction;
  const when = d => headStart + travelTime(d, speed, acceleration, initial);
  const touch = when(stride), inReach = when(Math.max(0, stride - .65));
  const frames = [frame(0, start, 'lead')];
  const slideStart = stride - slide;
  const distances = [0, slideStart, Math.max(0, stride - .65), stride];
  const accelerating = Math.min((speed - initial) / acceleration, touch - headStart);
  // Key the actual acceleration as the runner plants and pushes off. After top
  // speed the straight segment is exactly linear up to the slide.
  for (let t = .14; t < accelerating; t += .14) distances.push(initial * t + .5 * acceleration * t * t);
  distances.push(Math.min(stride, initial * accelerating + .5 * acceleration * accelerating * accelerating));
  for (const d of distances.sort((a,b) => a-b)) {
    const position = mix(start, target, metres > 0 ? d / metres : 1);
    const pose = d >= slideStart ? 'slide' : isReturn ? 'return' : 'run';
    pushFrame(frames, frame(when(d), position, pose));
  }
  return {frames, touch, inReach};
}

function runnerTrack(race, from, to, out, tagTime) {
  const stop = out ? tagTime : race.touch;
  const end = sampleRunningTrack(race.frames, stop);
  const frames = race.frames.filter(k => k.t < stop);
  pushFrame(frames, frame(stop, v(end.x, end.y, end.z), out ? 'out' : 'safe'));
  return {from, to, frames};
}

function others(game, focus, leads, decision, isSteal) {
  const tracks = [];
  for (let from = 0; from < 3; from++) {
    if (from === focus || !occupied(game, from)) continue;
    const lead = leads[from], p = runnerLeadPosition(from, lead);
    const frames = [frame(0, p, 'lead')];
    if (isSteal) {
      pushFrame(frames, frame(decision * .53, runnerLeadPosition(from, lead + .65), 'return'));
    } else pushFrame(frames, frame(Math.min(.15, decision * .2), p, 'return'));
    pushFrame(frames, frame(decision, bags[from], 'safe'));
    tracks.push({from, to:from, frames});
  }
  return tracks;
}

function fielderTrack(id, spot, covering, cover, catchTime, tagStart, tagTime, target) {
  const frames = [frame(0, spot, cover ? 'run' : 'ready')];
  pushFrame(frames, frame(cover, covering, 'ready'));
  pushFrame(frames, frame(catchTime, covering, 'receive'));
  pushFrame(frames, frame(tagStart, covering, 'tag'));
  pushFrame(frames, frame(tagTime, covering, 'tag'));
  return {id, target:{...target}, frames};
}

// OBR 5.09(b)(4): possessing the throw and touching the base is insufficient.
// The receiving fielder must tag the runner before the hand or foot reaches it.
function ruling(race, caught, sweep) {
  const tagTime = Math.max(caught + sweep, race.inReach);
  return {tagTime, tagStartTime:Math.max(caught, tagTime - sweep), out:tagTime + 1e-9 < race.touch, decisionTime:tagTime};
}

function getBaseState(game, result, from, to) {
  const bases = game.bases.slice(), moves = [];
  let disengagements = count(game), outsAdded = 0, runs = 0;
  if (result === 'balk') {
    moves.push(...bases.flatMap((on, base) => on ? [[base, base + 1]] : []));
    runs = Number(!!bases[2]); bases.unshift(false); bases.pop(); disengagements = 0;
  } else if (result === 'stolenBase') {
    const runner = bases[from]; bases[from] = false;
    if (to === 3) runs = 1; else bases[to] = runner;
    moves.push([from, to]); disengagements = 0;
  } else {
    if (result !== 'pickoffSafe') { bases[from] = false; outsAdded = 1; }
    if (result !== 'caughtStealing') disengagements = Math.min(limit, disengagements + 1);
  }
  const outs = (game.outs || 0) + outsAdded;
  if (outs === 3 || !bases.some(Boolean)) disengagements = 0;
  return {bases, outs, outsAdded, runs, disengagements, moves};
}

function awardBalk(tracks, decision) {
  let duration = decision;
  for (const track of tracks) {
    const start = decision + .36, previous = track.frames.at(-1);
    const p = v(previous.x, previous.y, previous.z);
    track.to = track.from + 1;
    pushFrame(track.frames, frame(start, p, 'advance'));
    const end = start + distance(p, bags[track.to]) / 5.65;
    pushFrame(track.frames, frame(end, bags[track.to], 'safe'));
    duration = Math.max(duration, end);
  }
  return duration;
}

// MLB allows two penalty-free disengagements per PA. On another unsuccessful
// attempt all runners advance one; their advance resets the allowance.
// https://www.mlb.com/glossary/rules/pitch-timer
// https://www.mlb.com/news/mlb-new-rules-for-2023-faq
export function planPickoff(game, base, leadMetres, pitcherHand = 'right', options = {}) {
  if (!playable(game) || !occupied(game, base)) return null;
  const rng = options.rng || Math.random, hand = options.batterHand || 'right';
  const leads = options.leads || getLeads(game), lead = value(leadMetres, leads[base]);
  const start = runnerLeadPosition(base, lead), bag = bags[base];
  const id = defender(base, hand), spot = (options.starts || getRunningDefense(game, hand))[id];
  const covering = receivingPosition(base), cover = coverTime(spot, covering);
  const concealFirst = base === 0 && pitcherHand === 'left';
  const pivot = base === 1 ? .14 : base === 2 && pitcherHand === 'left' ? .06 : 0;
  const setup = clamp(value(options.releaseTime, between(rng, .29, .42) - (concealFirst ? .045 : 0) + pivot), .14, 2);
  const speed = clamp(value(options.throwSpeed, between(rng, 29, 36)), 12, 46);
  const gloveMiss = clamp(value(options.throwError, between(rng, .03, .54)), 0, 2.5);
  const towardRunner = unit(sub(start, bag));
  const tagSpot = atHeight(add(bag, scale(towardRunner, .56)), .34);
  const glove = add(atHeight(bag, .69), v(gloveMiss * .44, gloveMiss * .44, -.16));
  const origin = add(mound, v(pitcherHand === 'left' ? .37 : -.37, 1.60, -.08));
  const flight = distance(origin, glove) / speed;
  const releaseTime = Math.max(setup, cover - flight), catchTime = releaseTime + flight;
  const read = rng(), reaction = clamp(value(options.reactionTime, .105 + .13 * read + (read > .90 ? .15 : 0) + (concealFirst ? .02 : 0)), 0, .85);
  const race = runnerRace(start, bag, reaction, 6.5, between(rng, 8.2, 11.2), true);
  const sweep = .085 + gloveMiss * .20;
  const {tagTime, tagStartTime, out, decisionTime} = ruling(race, catchTime, sweep);
  const result = out ? 'pickoffOut' : count(game) === limit ? 'balk' : 'pickoffSafe';
  const ball = [frame(0, add(mound, v(0, 1.24, .12)))];
  throwArc(ball, origin, glove, releaseTime, catchTime);
  pushFrame(ball, frame(tagStartTime, glove));
  pushFrame(ball, frame(tagTime, tagSpot));
  const runners = [runnerTrack(race, base, base, out, tagTime), ...others(game, base, leads, decisionTime, false)];
  const settle = result === 'balk' ? awardBalk(runners, decisionTime) : decisionTime;
  const fielders = [
    {id:7, target:glove, frames:[frame(0, mound, 'throw'), frame(releaseTime, mound, 'release')]},
    fielderTrack(id, spot, covering, cover, catchTime, tagStartTime, tagTime, start)
  ];
  return {kind:'pickoff', result, from:base, to:base, thrower:7, receiver:id, releaseTime, catchTime, tagStartTime, tagTime, tagPoint:tagSpot,
    touchTime:race.touch, decisionTime, duration:settle + .32, ball, runners, fielders, ...getBaseState(game, result, base, base)};
}

// The original pitched ball stays under the game's pitch physics up to
// pitchCatchTime. Statcast Pop Time (mitt to base) averages ~2.0 s to second.
// https://www.mlb.com/glossary/statcast/pop-time
export function planSteal(game, from, leadMetres, options = {}) {
  if (!playable(game) || !occupied(game, from) || (from < 2 && occupied(game, from + 1))) return null;
  // Save the initial seed so a real release or catch can retime this same
  // break, including the part of the runner's path already drawn on screen.
  const seed = Number.isInteger(options.seed) ? options.seed >>> 0 : ((options.rng || Math.random)() * 4294967296) >>> 0;
  let sequence = seed;
  const rng = () => (sequence = (Math.imul(sequence, 1664525) + 1013904223) >>> 0) / 4294967296;
  const hand = options.batterHand || 'right';
  const to = from + 1, home = to === 3, bag = bags[to], leads = options.leads || getLeads(game);
  const start = runnerLeadPosition(from, value(leadMetres, leads[from]));
  const pitchCatchTime = clamp(value(options.pitchCatchTime, 1.44), .12, 12);
  const receivePitch = options.catchPoint || v(0, .84, .46);
  const reception = v(receivePitch.x, receivePitch.y, receivePitch.z);
  const id = defender(to, hand), spot = (options.starts || getRunningDefense(game, hand))[id];
  const covering = receivingPosition(to), cover = coverTime(spot, covering);
  const miss = clamp(value(options.throwError, between(rng, .03, .68)), 0, 2.5);
  const pitchOffset = Math.min(1.0, Math.abs(reception.x) + Math.abs(reception.y - 1) * .42);
  const exchange = clamp(value(options.exchangeTime, between(rng, .69, .91) + pitchOffset * .15), .28, 2.8);
  const speed = clamp(value(options.throwSpeed, between(rng, 31.2, 36.4)), 12, 46);
  const origin = v(-.29, 1.7, .70);
  const glove = home ? reception : add(atHeight(bag, .78), v(miss * .56, miss * .55, -.06));
  const flight = distance(origin, glove) / speed;
  const releaseTime = home ? clamp(value(options.pitchReleaseTime, pitchCatchTime - .45), 0, pitchCatchTime)
    : Math.max(pitchCatchTime + exchange, cover - flight);
  const catchTime = home ? pitchCatchTime : releaseTime + flight;
  const speedOnBases = clamp(value(options.runnerSpeed, between(rng, 7.9, 9.35)), 4.5, 10.8);
  const reaction = clamp(value(options.reactionTime, between(rng, .02, .22)), 0, .85);
  const movingLead = from === 0 ? between(rng, .15, 1.05) : between(rng, 1.55, 3.20);
  const initial = clamp(value(options.initialSpeed, movingLead), 0, speedOnBases);
  const race = runnerRace(start, bag, reaction, speedOnBases, between(rng, 6.2, 8.8), false, initial);
  const tagSpot = atHeight(add(bag, scale(unit(sub(start, bag)), .64)), .38);
  const sweep = home ? .12 + distance(reception, tagSpot) * .13 : .11 + miss * .20;
  const {tagTime, tagStartTime, out, decisionTime} = ruling(race, catchTime, sweep);
  const result = out ? 'caughtStealing' : 'stolenBase';
  const ball = [frame(pitchCatchTime, reception)];
  if (!home) throwArc(ball, origin, glove, releaseTime, catchTime);
  // If the ball beat the runner by a margin, show it waiting in the glove.
  pushFrame(ball, frame(tagStartTime, glove));
  pushFrame(ball, frame(tagTime, tagSpot));
  const runners = [runnerTrack(race, from, to, out, tagTime), ...others(game, from, leads, decisionTime, true)];
  const fielders = [fielderTrack(id, spot, covering, cover, catchTime, tagStartTime, tagTime, start)];
  if (!home) fielders.unshift({id:8, target:glove, frames:[frame(0, catcher, 'ready'), frame(pitchCatchTime, catcher, 'throw'), frame(releaseTime, catcher, 'release')]});
  return {kind:'steal', result, from, to, seed, thrower:home ? 7 : 8, receiver:id, pitchCatchTime, releaseTime,
    catchTime, tagStartTime, tagTime, tagPoint:tagSpot, touchTime:race.touch, decisionTime, duration:decisionTime + .36, ball, runners, fielders, ...getBaseState(game, result, from, to)};
}
