import {newGame, lockGameHands, syncGameLinescore, effectiveSkills} from './league.js';
import {clubLabel, divisions, randomFor, upcoming, weekDay} from './season.js';
import {ledger, matchCard, seasonNumbers, simulateProGame, offers, facilities, trainingDay, trainingNames, proPlayer} from './pro-career.js';
import {
  PINUP_CATALOG, PINUP_BY_ID, STARTER_PINUPS, LOCKER_TIERS,
  lockerTierFor, nextLockerTier, cardRuleSatisfied,
} from './pinup-catalog.js';
import {baseballEdition,arcs,dialogues} from './career-edition.js';
import {PERK_CATALOG,ensurePerksState,awardPerkXp,heroineBondValue} from './perks.js';
import {addDirectStatPoint,awardStatXp,statEffectiveValue,LEGACY_SKILL_KEYS} from './progression.js';

// A baseball save can retain an old inbox and interrupted scenes as data.
// Only legacy clients load the interpreter. No messenger state is created
// or edited by opening those archives in the baseball edition.
const storyEngine = baseballEdition ? null : await import('./story-engine.js');
export const {
  ensureMessengerState = c => c?.pro?.meta?.messenger ?? null,
  markThreadRead = () => false, replyMessenger = () => false,
  pushMatchMessages = () => [], syncStoryMessages = () => [],
  unreadMessengerCount = () => 0,
} = storyEngine ?? {};
const isMultiCutEvent = storyEngine?.isMultiCutEvent ?? (() => false);

export const NATIONAL_CLUBS = {
  KOR: {name: '대한민국', tag: 'KOR', off: 1.05, pit: 1.04},
  JPN: {name: '일본', tag: 'JPN', off: 1.08, pit: 1.14},
  USA: {name: '미국', tag: 'USA', off: 1.15, pit: 1.06},
  DOM: {name: '도미니카', tag: 'DOM', off: 1.14, pit: 1.02},
  MEX: {name: '멕시코', tag: 'MEX', off: 1.01, pit: 1.05},
  TPE: {name: '대만', tag: 'TPE', off: .99, pit: 1.00},
};
export const nationalClubs = NATIONAL_CLUBS;
export const ALL_STAR_CLUBS = {
  ALS: {name: '아메리칸 올스타', tag: 'ALS', off: 1.16, pit: 1.12},
  NLS: {name: '내셔널 올스타', tag: 'NLS', off: 1.15, pit: 1.13},
};
export const allStarClub = team => divisions.slice(0, 3).some(division => division.teams.includes(team)) ? 'ALS' : 'NLS';

export const MILESTONE_CATALOG = [
  ['first-hit', '첫 안타', 'bat', '통산 첫 안타를 기록했다.', 500, 1],
  ['first-hr', '첫 홈런', 'bat', '통산 첫 홈런을 기록했다.', 800, 1],
  ['first-k', '첫 탈삼진', 'pitch', '통산 첫 탈삼진을 기록했다.', 500, 1],
  ['hits-50', '통산 50안타', 'bat', '통산 안타 50개에 도달했다.', 2400, 2, true],
  ['hits-100', '통산 100안타', 'bat', '통산 안타 100개에 도달했다.', 5000, 3, true],
  ['hr-10', '통산 10홈런', 'bat', '통산 홈런 10개에 도달했다.', 2200, 2, true],
  ['hr-30', '통산 30홈런', 'bat', '통산 홈런 30개에 도달했다.', 5500, 3, true],
  ['k-50', '통산 50탈삼진', 'pitch', '통산 탈삼진 50개에 도달했다.', 2400, 2, true],
  ['k-100', '통산 100탈삼진', 'pitch', '통산 탈삼진 100개에 도달했다.', 5000, 3, true],
  ['streak-5', '5경기 연속 안타', 'bat', '5경기 연속 안타를 기록했다.', 1200, 1],
  ['streak-10', '10경기 연속 안타', 'bat', '10경기 연속 안타를 기록했다.', 3600, 3, true],
  ['multi-hr', '한 경기 멀티홈런', 'bat', '한 경기에서 홈런 두 개 이상을 기록했다.', 1800, 2, true],
  ['hot-3hit', '한 경기 3안타', 'bat', '한 경기에서 안타 세 개 이상을 기록했다.', 1100, 1],
  ['hits-200', '통산 200안타', 'bat', '통산 안타 200개에 도달했다.', 7500, 4, true],
  ['hr-50', '통산 50홈런', 'bat', '통산 홈런 50개에 도달했다.', 8000, 4, true],
  ['k-200', '통산 200탈삼진', 'pitch', '통산 탈삼진 200개에 도달했다.', 7500, 4, true],
  ['avg-300', '시즌 3할 타자', 'bat', '규정 40타수 이상에서 시즌 타율 .300 이상을 기록했다.', 4200, 3, true],
  ['era-250', '시즌 철벽 마운드 (ERA 2.50↓)', 'pitch', '시즌 15이닝 이상 투구하며 평균자책점 2.50 이하를 유지했다.', 4600, 3, true],
  ['cycle-hit', '사이클링 히트', 'bat', '한 경기에서 단타·2루타·3루타·홈런을 모두 기록했다.', 12000, 6, true],
  ['ten-k', '닥터 K (한 경기 10탈삼진)', 'pitch', '한 경기에서 탈삼진 10개 이상을 뽑아냈다.', 6500, 4, true],
  ['no-hit-start', '선발 무피안타 역투', 'pitch', '선발 등판 5이닝 이상 무피안타 역투를 펼쳤다.', 11000, 5, true],
  ['walk-off', '끝내기 히어로', 'bat', '홈 경기 끝내기 승리를 장식했다.', 4800, 3, true],
  ['two-way-dom', '투타 완벽 지배', 'honor', '한 경기에서 홈런과 5탈삼진 이상을 동시에 기록했다.', 7200, 4, true],
  ['all-star', '올스타 선정', 'honor', '미드서머 클래식 올스타 명단에 이름을 올렸다.', 2500, 2],
  ['wbc-champ', '베이스볼 클래식 우승', 'team', '대한민국 대표팀과 베이스볼 클래식에서 우승했다.', 7500, 4],
  ['ws-champ', '월드 시리즈 우승', 'team', '소속 구단과 월드 시리즈에서 우승했다.', 10000, 5],
].map(([id, title, category, detail, rewardCash, rewardFame, major = false]) =>
  ({id, title, category, detail, rewardCash, rewardFame, major}));

export const HEROINES = [
  {id: 'chatjip', name: '지피짱', title: '수석 팀 매니저', specialty: '일정 · 중재 · 브랜딩', accent: '#7fd4c4'},
  {id: 'claude', name: '클로드짱', title: '수석 전력 분석관', specialty: '훈련 · 목표 · 계약', accent: '#e09b63'},
  {id: 'gemhwang', name: '젬짱', title: '마케팅 · 홍보 디렉터', specialty: '팬덤 · 굿즈 · 화제성', accent: '#72cf8d'},
  {id: 'grok', name: '그록짱', title: '멘탈 · 클러치 코치', specialty: '인터뷰 · 라이벌 · 각성', accent: '#e38b96'},
  {id: 'deepseek', name: '딥시크짱', title: '컨디셔닝 · 회복 서포터', specialty: '어깨 관리 · 슬럼프 해법', accent: '#78a8e6'},
].map(heroine => ({...heroine, rig: './assets/heroines/' + heroine.id + '/rig.json'}));

export const FAME_TIERS = [
  {name: '루키', threshold: 0, demand: 1},
  {name: '주전 주축', threshold: 24, demand: 1.22},
  {name: '올스타 스타', threshold: 45, demand: 1.60},
  {name: '프랜차이즈 아이콘', threshold: 68, demand: 2.10},
  {name: '글로벌 레전드', threshold: 88, demand: 2.80},
];
export const SPONSOR_CATALOG = [
  {id: 'harbor', name: '하버 스포츠 드링크', fame: 24, fans: 4500, royaltyBoost: .06, signingBonus: 1500, metric: 'games', target: 30, milestoneBonus: 3500},
  {id: 'atlas', name: '아틀라스 배트 워크스', fame: 43, fans: 9000, royaltyBoost: .09, signingBonus: 3500, metric: 'hr', target: 16, milestoneBonus: 8000},
  {id: 'marine', name: '마린 퍼포먼스 기어', fame: 63, fans: 17000, royaltyBoost: .12, signingBonus: 6500, metric: 'k', target: 40, milestoneBonus: 12000},
  {id: 'crown', name: '크라운 글로벌 워치', fame: 84, fans: 30000, royaltyBoost: .18, signingBonus: 12000, metric: 'games', target: 100, milestoneBonus: 25000},
];

const bounded = (value, max = 100) => Math.max(0, Math.min(max, value));
const emptyWbcStats = () => ({games: 0, pa: 0, hits: 0, hr: 0, rbi: 0, outs: 0, k: 0});
export const fameTier = fame => FAME_TIERS.findLast(tier => fame >= tier.threshold) || FAME_TIERS[0];

export const CATCHBALL_COUNTS = Object.freeze([5, 7, 10]);
export const CATCHBALL_DEFAULT = 7;
export const CATCHBALL_PARTNERS = Object.freeze(['chatjip', 'gemhwang']);
export const CATCHBALL_PARTNER_NAMES = Object.freeze({chatjip: '지피짱', gemhwang: '젬짱'});
export const CATCHBALL_MIN_INTERVAL = 5;
export const CATCHBALL_MAX_INTERVAL = 8;
export const CATCHBALL_UNLOCK_NOTICE = '지피짱·젬짱의 공원 캐치볼 이벤트가 열렸습니다! (5~8경기마다 초대 발생)';
export const catchballCount = value => CATCHBALL_COUNTS.find(count => value === count || value === String(count)) ?? CATCHBALL_DEFAULT;
export const catchballPartner = id => (CATCHBALL_PARTNERS.includes(id) ? id : 'chatjip');

export function nextCatchballInterval(c, rng = null) {
  const span = CATCHBALL_MAX_INTERVAL - CATCHBALL_MIN_INTERVAL + 1;
  if (typeof rng === 'function') {
    const r = Math.min(0.999999, Math.max(0, Number(rng())));
    return CATCHBALL_MIN_INTERVAL + Math.floor(r * span);
  }
  const p = c?.pro;
  const sessions = p?.meta?.catchball?.sessions ?? 0;
  const seed = ((p?.world?.year ?? 2026) * 31 + (p?.gamesPlayed ?? 0) * 17 + sessions * 53 + 7) >>> 0;
  return CATCHBALL_MIN_INTERVAL + Math.floor(randomFor(seed)() * span);
}

export function takeCatchballUnlock(c) {
  if (!c?.pro || c.pro.meta?.baseballOnly) return false;
  const state = ensureMeta(c).catchball;
  if (!state.unlocked || state.unlockSeen) return false;
  state.unlockSeen = true;
  return true;
}

function catchballDay(c) {
  const {world, trainedThrough} = c.pro;
  const fixture = c.game?.proMatch?.fixture || allStarFixture(c) || wbcFixture(c) || upcoming(c)[0];
  const day = fixture?.day ?? trainedThrough;
  return `${world.year}:${day}`;
}

export function gamesUntilCatchball(c) {
  if (!c?.pro) return null;
  const state = ensureMeta(c).catchball;
  if (!state.unlocked) return null;
  const games = c.pro.gamesPlayed ?? 0;
  return Math.max(0, (state.nextEventGame ?? games) - games);
}

export function catchballEventReady(c) {
  if (!c?.pro) return false;
  const state = ensureMeta(c).catchball;
  return state.unlocked && (c.pro.gamesPlayed ?? 0) >= (state.nextEventGame ?? 0);
}

export const catchballRewardReady = catchballEventReady;

export function completeCatchball(c, {total, catches, bestStreak, partner = 'chatjip'}, rng = null) {
  if (!c?.pro || !CATCHBALL_COUNTS.includes(total) || !Number.isInteger(catches) || catches < 0 || catches > total ||
      !Number.isInteger(bestStreak) || bestStreak < 0 || bestStreak > catches) return null;
  const meta = ensureMeta(c), state = meta.catchball;
  if (!state.unlocked) return null;
  const partnerId = catchballPartner(partner);
  const gamesPlayed = c.pro.gamesPlayed ?? 0;
  const day = catchballDay(c), rewarded = gamesPlayed >= (state.nextEventGame ?? 0);
  const rate = catches / total;
  let bond = 0, xp = 0, control = 0;
  const pitchingXp = {control: 0, movement: 0, velocity: 0, armHealth: 0};
  const pitchingGains = {control: 0, movement: 0, velocity: 0, armHealth: 0};
  if (rewarded) {
    const beforeBond = meta.affinity[partnerId] ?? 15;
    meta.affinity[partnerId] = bounded(beforeBond + (rate >= .85 ? 5 : rate >= .50 ? 4 : 3));
    bond = meta.affinity[partnerId] - beforeBond;

    const roundMult = total === 10 ? 1.18 : total === 5 ? 0.85 : 1.0;
    const scale = roundMult * (0.65 + 0.55 * rate);
    const beforeCtrlInt = Math.floor(statEffectiveValue(c, 'control'));
    const rawXp = {
      control: +(9.5 * scale).toFixed(1),
      movement: +(5.2 * scale).toFixed(1),
      velocity: +(4.2 * scale).toFixed(1),
      armHealth: +(3.8 * scale).toFixed(1),
    };
    for (const key of ['control', 'movement', 'velocity', 'armHealth']) {
      pitchingXp[key] = rawXp[key];
      pitchingGains[key] = +awardStatXp(c, key, rawXp[key]).toFixed(3);
    }
    xp = pitchingXp.control;
    control = Math.max(0, Math.floor(statEffectiveValue(c, 'control')) - beforeCtrlInt);
    if (c.pro.attrs?.control !== undefined && c.pro.attrs.control < 99) {
      c.pro.attrs.control = Math.min(99, Math.floor(statEffectiveValue(c, 'control')));
    }
    const interval = nextCatchballInterval(c, rng);
    state.lastRewardDay = day;
    state.lastEventGame = gamesPlayed;
    state.nextEventGame = gamesPlayed + interval;
    state.controlXp = +(c.pro.statXp?.control ?? 0).toFixed(2);
  }
  state.sessions++;
  state.lastPartner = partnerId;
  state.bestStreak = Math.max(state.bestStreak, bestStreak);
  const nextInGames = Math.max(0, (state.nextEventGame ?? gamesPlayed) - gamesPlayed);
  return state.lastSummary = {
    day, gamesPlayed, nextEventGame: state.nextEventGame, nextInGames,
    partner: partnerId, partnerName: CATCHBALL_PARTNER_NAMES[partnerId],
    total, catches, misses: total - catches, bestStreak, rewarded, bond, xp, control,
    pitchingXp, pitchingGains,
  };
}

export function ensureMeta(c) {
  const p = c.pro;
  const meta = p.meta ??= {};
  ensurePerksState(c);
  const matchBet = meta.matchBet ??= {};
  matchBet.active ??= null;
  matchBet.history ??= [];
  const coTrain = meta.coTrain ??= {};
  coTrain.partnerId ??= null;
  meta.openingSeen ??= false;
  meta.trust ??= 55;
  meta.fame ??= 12;
  meta.fans ??= 3200;
  meta.affinity ??= {};
  for (const {id} of HEROINES) meta.affinity[id] ??= 15;
  const catchball = meta.catchball ??= {};
  const wasUnlocked = !!catchball.unlocked;
  catchball.unlocked ||= meta.affinity.chatjip >= 15 || meta.affinity.gemhwang > 15 || (p.gamesPlayed ?? 0) >= 1;
  catchball.unlockSeen ??= false;
  catchball.sessions ??= 0;
  catchball.bestStreak ??= 0;
  catchball.lastRewardDay ??= null;
  catchball.lastEventGame ??= null;
  if (catchball.nextEventGame === undefined) {
    if (!catchball.unlocked) catchball.nextEventGame = null;
    else if (catchball.sessions > 0) catchball.nextEventGame = (p.gamesPlayed ?? 0) + nextCatchballInterval(c);
    else catchball.nextEventGame = p.gamesPlayed ?? 0;
  } else if (!wasUnlocked && catchball.unlocked && catchball.nextEventGame == null) {
    catchball.nextEventGame = p.gamesPlayed ?? 0;
  }
  catchball.controlXp ??= 0;
  catchball.lastSummary ??= null;
  meta.favoriteHeroine ??= 'chatjip';
  meta.interactions ??= {};
  meta.talkDay ??= {};
  meta.milestones ??= [];
  meta.hitStreak ??= 0;
  meta.bestHitStreak ??= 0;
  meta.rivalStats ??= {wins: 0, losses: 0, showdowns: 0};
  meta.goals ??= [];
  meta.merch ??= {};
  for (const key of ['jersey', 'bat', 'glove', 'towel', 'totalSales', 'totalRevenue', 'unclaimed', 'lastWeekRevenue']) {
    meta.merch[key] ??= 0;
  }
  meta.merch.hotFactor ??= 1;
  meta.sponsors ??= {};
  meta.sponsors.active ??= [];
  meta.sponsors.unclaimed ??= 0;
  meta.sponsors.totalPaid ??= 0;
  meta.news ??= [];
  meta.pendingEvents ??= [];
  meta.deferredEvents ??= [];
  meta.resolvedEvents ??= [];
  meta.wbc ??= {};
  const wbc = meta.wbc;
  wbc.eligibleYear ??= p.world.year;
  wbc.status ??= 'idle';
  wbc.round ??= 0;
  wbc.tournamentYear ??= 0;
  wbc.wins ??= 0;
  wbc.losses ??= 0;
  wbc.bracket ??= [];
  wbc.stats ??= emptyWbcStats();
  wbc.history ??= [];
  wbc.currentFixture ??= null;
  if (wbc.status === 'active') wbc.currentFixture = wbc.bracket[wbc.round] || wbc.currentFixture;
  const allStar = meta.allStar ??= {};
  allStar.eligibleYear ??= p.world.year;
  allStar.status ??= 'idle';
  allStar.tournamentYear ??= 0;
  allStar.invitedOn ??= 0;
  allStar.fixture ??= null;
  allStar.mvp ??= false;
  allStar.history ??= [];
  meta.awards ??= [];
  meta.seenEvents ??= {};
  meta.storyFlags ??= {};
  meta.arcsSeen ??= {};
  meta.seasonPartner ??= null;
  meta.completedRoutes ??= [];
  if (!baseballEdition && !meta.baseballOnly) ensureMessengerState(c);
  meta.goalYear ??= p.world.year;
  if (!meta.goals.length) makeGoals(p, meta);
  ensureGalleryState(meta);
  if (baseballEdition && !meta.baseballOnly) archiveStory(c, meta);
  if (!meta.baseballOnly) queueEvent(meta, 'manager-entry', 'manager', 'manager', '입단 면담',
    '오늘부터 3번 타자야. 투수로도 부를 거고. 첫 시즌에 코칭스태프가 어디부터 봐 주면 좋겠나?', [
      choice('타석에서 기회를 쌓겠습니다', 'bat', '좋아. 우선 네 존부터 정해. 좋은 공을 놓치지 않는지 볼게.', {trust: 3, trainingIdx: 1, trainingDelta: .4}),
      choice('마운드에서 제구를 보여 드리겠습니다', 'pitch', '좋다. 연습 때부터 포수 미트 한쪽을 꾸준히 찍어 봐.', {trust: 3, trainingIdx: 3, trainingDelta: .4}),
    ], 'arrival');
  return meta;
}

// The playable career no longer depends on a dialogue queue. Archive any
// interrupted scene once, preserving earned photos, records and rewards.
export function useBaseballCareer(c) {
  if (!c?.pro) return c;
  const meta = ensureMeta(c);
  if (!meta.baseballOnly) archiveStory(c, meta);
  return c;
}

function archiveStory(c, meta) {
  c.pro.autoRest ??= !c.pro.revision;
  meta.baseballOnly = true;
  if (!c.pro.revision) meta.gallery.frames.fill(null);
  if (meta.pendingEvents.length || meta.deferredEvents.length || meta.seasonPartner || meta.coTrain.partnerId) {
    meta.storyArchive = {
      pending: meta.pendingEvents, deferred: meta.deferredEvents,
      partner: meta.seasonPartner, training: meta.coTrain.partnerId,
    };
  }
  meta.pendingEvents = [];
  meta.deferredEvents = [];
  meta.seasonPartner = meta.coTrain.partnerId = null;
  // Preserve the current match's objective and its sports rewards.
  syncPinupUnlocks(c);
}

const betTemplates = {
  chatjip: ['승리 약속', '팀 승리', 'win', 1, 'late_clutch'],
  claude: ['빈틈을 찾아서', '안타 2개 이상', 'hits', 2, 'two_strike'],
  gemhwang: ['담장 너머로', '홈런 1개 이상', 'hr', 1, 'first_pitch'],
  grok: ['한 방의 승부', '장타 1개 이상', 'extraBase', 1, 'oppo_power'],
  deepseek: ['가볍게 마무리', '등판하고 어깨 피로 30 이하', 'arm', 30, 'inning_eater']
};

export function ensureMatchBets(c, fixture = c.game?.proMatch?.fixture || allStarFixture(c) || wbcFixture(c) || upcoming(c)[0]) {
  const {matchBet} = ensureMeta(c);
  if (!fixture) return [];
  if (matchBet.fixtureId === fixture.id && matchBet.offers?.length === 3) return matchBet.offers;
  const {seed} = c.pro;
  const fixtureSeed = [...fixture.id].reduce((hash,char) => Math.imul(hash,31)+char.charCodeAt(0)|0, seed);
  const rng = randomFor(fixtureSeed);
  const scheduled = matchCard(c,fixture).scheduled;
  const pool = HEROINES.filter(({id}) => id !== 'deepseek' || scheduled);
  const offers = Array.from({length:3}, () => {
    const {id:heroineId} = pool.splice(Math.floor(rng()*pool.length),1)[0];
    let [title, desc, stat, value, perkId] = betTemplates[heroineId];
    if (heroineId === 'claude' && rng() < .5) [title, desc, stat, value, perkId] =
      ['빈틈을 찾아서', '타점 1점 이상', 'rbi', 1, 'clutch_risp'];
    if (heroineId === 'deepseek' && rng() < .5) [title, desc, stat, value, perkId] =
      ['미트로 보내는 답', '탈삼진 2개 이상', 'k', 2, 'doctor_k'];
    return {id:fixture.id+'/'+heroineId,fixtureId:fixture.id,heroineId,title,desc,rule:{stat,value},
      reward:{cash:750,fans:180,affinity:3,trust:1,fame:.5,arm:-4,perkId,perkXp:40}};
  });
  Object.assign(matchBet,{fixtureId:fixture.id,offers});
  return offers;
}

export function selectMatchBet(c, offerId, fixture) {
  if (c.game) return false;
  if (fixture) {
    fixture = [allStarFixture(c),wbcFixture(c),upcoming(c)[0]].find(next => next?.id === fixture.id);
    if (!fixture) return false;
  }
  const offers = ensureMatchBets(c,fixture);
  const offer = offers.find(item => item.id === offerId);
  if (!offer) return false;
  const {matchBet} = ensureMeta(c);
  matchBet.active = offer;
  return true;
}

export function matchBetForFixture(c, fixture) {
  const {active} = ensureMeta(c).matchBet;
  return active?.fixtureId === fixture.id ? structuredClone(active) : null;
}

function settleMatchBet(c, g, report) {
  const p = c.pro, meta = p.meta, {matchBet} = meta, m = g.proMatch, bet = m.bet;
  matchBet.lastSettledFixtureId = m.fixture.id;
  if (!bet || matchBet.history.some(item => item.id === bet.id)) return;
  const {stat,value} = bet.rule, hitKinds = m.hitKinds || {};
  const actual = stat === 'extraBase' ? (hitKinds.double||0)+(hitKinds.triple||0)+(m.hr||0) : m[stat] ?? report[stat];
  const won = stat === 'arm' ? !!m.entered && p.arm <= value : Number(actual) >= value;
  const summary = (meta.baseballOnly ? (won ? '목표 달성 · ' : '목표 미달 · ') : (won ? '약속 달성 · ' : '약속 미달성 · ')) + bet.desc;
  const outcome = {...bet,won,summary,day:report.day};
  meta.lastBetOutcome = outcome;
  matchBet.history.unshift(outcome);
  matchBet.history.length = Math.min(matchBet.history.length,20);
  if (matchBet.active?.id === bet.id) matchBet.active = null;
  if (!won) return;
  const reward = bet.reward;
  ledger(p,reward.cash,meta.baseballOnly?'경기 목표 보상':'경기 약속 보상',report.day);
  meta.fans += reward.fans;
  if (!meta.baseballOnly) meta.affinity[bet.heroineId] = bounded(meta.affinity[bet.heroineId]+reward.affinity);
  meta.trust = bounded(meta.trust+reward.trust);
  meta.fame = bounded(meta.fame+reward.fame);
  p.arm = bounded(p.arm+reward.arm);
  awardPerkXp(c,reward.perkId,reward.perkXp);
  addNews(c,'bet-'+bet.id,report.day,meta.baseballOnly?'경기 목표':'경기 약속',(meta.baseballOnly?bet.desc:bet.title)+' 달성',summary,
    meta.baseballOnly?p.name+' 선수가 오늘의 목표를 달성해 성과급과 특성 경험치를 받았다.':
    p.name+' 선수가 '+HEROINES.find(h => h.id === bet.heroineId).name+'과의 약속을 지켰다.',[]);
}

export const CO_TRAIN_SPECIALTIES = {
  chatjip:{1:'two_strike'},
  claude:{3:'battery_sync'},
  gemhwang:{0:'oppo_power'},
  grok:{2:'closer_instinct',4:'doctor_k'},
  deepseek:{5:'inning_eater'}
};

export function setCoTrainPartner(c, heroineId) {
  if (baseballEdition || c.pro?.meta?.baseballOnly || c.game || heroineId !== null && !Object.hasOwn(CO_TRAIN_SPECIALTIES,heroineId)) return false;
  ensureMeta(c).coTrain.partnerId = heroineId;
  return true;
}

function makeGoals(p, meta) {
  const batting = p.archetype === 'park' ? ['홈런', 'hr', 24] : ['안타', 'hits', 120];
  const pitching = {
    starter: ['탈삼진', 'k', 115],
    middle: ['탈삼진', 'k', 65],
    setup: ['탈삼진', 'k', 45],
    closer: ['세이브', 'saves', 12],
  }[p.duty];
  meta.goals = [batting, pitching, ['감독 신뢰도', 'trust', 76]].map(([label, metric, target], i) => ({
    id: p.world.year + '-' + metric, title: label + ' ' + target, metric, target, progress: 0,
    rewardCash: [4800, 5400, 3200][i], rewardTrust: [4, 4, 2][i], rewardFame: [3, 3, 2][i],
    done: false, claimed: false,
  }));
  meta.goalYear = p.world.year;
  meta.goals[2].progress = Math.min(meta.trust, meta.goals[2].target);
}

export function syncSeasonGoals(c, force = false) {
  const meta = ensureMeta(c);
  const {year} = c.pro.world;
  if (meta.goalYear !== year) makeGoals(c.pro, meta);
  if (force) queueEvent(meta, 'camp-' + year, 'manager', 'manager', '새 시즌 목표 면담',
    year + '시즌 타순표와 등판 계획을 가져왔어. 개막 시리즈에서 무엇부터 맞춰 볼까?', managerChoices, 'contract');
  return meta.goals;
}

export function checkGoals(c) {
  const meta = ensureMeta(c), line = seasonNumbers(c);
  const completed = [];
  for (const goal of syncSeasonGoals(c)) {
    if (goal.done) continue;
    goal.progress = Math.min(goal.target, goal.metric === 'trust' ? meta.trust : line[goal.metric]);
    if (goal.progress < goal.target) continue;
    goal.done = true;
    meta.sponsors.unclaimed += goal.rewardCash;
    meta.trust = bounded(meta.trust + goal.rewardTrust);
    meta.fame = bounded(meta.fame + goal.rewardFame);
    completed.push(goal);
  }
  return completed;
}

// Each card describes one full, healthy regular season for a fictional rival.
const rivals = [
  ['에런 콜린스', 'NYY', 570, .297, 49, 113, 0, 0, 0],
  ['마테오 리베라', 'LAD', 592, .315, 35, 102, 116, 127, 3.34],
  ['루이스 산토스', 'SD', 538, .303, 36, 98, 0, 0, 0],
  ['줄리언 뱅크스', 'CHC', 585, .321, 25, 94, 0, 0, 0],
  ['브라이스 밀러턴', 'PHI', 550, .286, 46, 120, 0, 0, 0],
  ['카를로스 베가', 'ATL', 600, .311, 36, 97, 0, 0, 0],
  ['앤드루 코너', 'BAL', 548, .296, 37, 105, 0, 0, 0],
  ['빅터 델가도', 'HOU', 575, .310, 28, 99, 0, 0, 0],
  ['잭 휘태커', 'SEA', 0, 0, 0, 0, 190, 232, 2.77],
  ['노아 베넷', 'DET', 0, 0, 0, 0, 184, 221, 2.58],
  ['카이 리드', 'PIT', 0, 0, 0, 0, 178, 217, 2.82],
  ['레오 하야시', 'SF', 0, 0, 0, 0, 182, 206, 2.89],
];

export function leagueLeaders(c) {
  const p = c.pro;
  const rows = rivals.map(([name, team, ab, avg, hr, rbi, ip, k, era], i) => {
    const [wins, losses] = p.world.records[team], games = wins + losses;
    const rng = randomFor(p.seed ^ Math.imul(p.world.year, 37337) ^ Math.imul(i + 1, 2654435761));
    const scale = games / 162, form = .92 + rng() * .16;
    const atBats = Math.round(ab * scale), outs = Math.round(ip * 3 * scale);
    return {id: 'rival-' + (i + 1), name, team, games, ab: atBats, pa: Math.round(ab * 1.11 * scale),
      hits: Math.round(atBats * avg * (.97 + rng() * .06)), hr: Math.round(hr * scale * form),
      rbi: Math.round(rbi * scale * form), outs, earned: Math.round(outs * era / (27 * form)),
      k: Math.round(k * scale * form), saves: 0, player: false};
  });
  rows.push({...seasonNumbers(c), id: p.id, name: p.name, team: p.team, player: true});
  for (const row of rows) {
    row.avg = row.ab ? row.hits / row.ab : null;
    row.era = row.outs ? row.earned * 27 / row.outs : null;
    row.mvp = Math.max(0, row.hits * .24 + row.hr * 1.55 + row.rbi * .65 + row.k * .28
      + (row.outs * (4.35 - (row.era ?? 4.35))) / 13 + row.saves * 1.7);
  }
  return Object.fromEntries(['avg', 'hr', 'rbi', 'k', 'era', 'mvp'].map(metric => {
    const board = rows.map(row => ({...row, value: row[metric],
      eligible: metric === 'avg' ? row.ab > 0 && row.pa >= 3.1 * row.games :
        metric === 'era' ? row.outs > 0 && row.outs >= 3 * row.games : row[metric] > 0}));
    board.sort((a, b) => Number(b.eligible) - Number(a.eligible)
      || (metric === 'era' ? (a.era ?? Infinity) - (b.era ?? Infinity) : (b.value ?? 0) - (a.value ?? 0))
      || (metric === 'era' ? b.outs - a.outs : metric === 'avg' ? b.pa - a.pa : 0)
      || a.id.localeCompare(b.id));
    return [metric, board.map((row, i) => ({...row, rank: i + 1}))];
  }));
}

export function currentRival(c) {
  const p = c.pro, {rivalStats} = ensureMeta(c);
  const rivals = leagueLeaders(c).mvp.filter(row => !row.player);
  const {id, name, team, avg, hr, rbi, k, era, rank} = rivals.find(row => row.team !== p.team) || rivals[0];
  const [next] = upcoming(c);
  return {id, name, team, teamName: clubLabel(team), avg, hr, rbi, k, era, rank, ...rivalStats,
    nextIsRival: next?.home === team || next?.away === team};
}

export function checkMilestones(c, day = c.pro.trainedThrough) {
  const p = c.pro, meta = ensureMeta(c), {hits, hr, k} = c.totals;
  const {allStar, wbc, bestHitStreak, milestones} = meta;
  const season = seasonNumbers(c);
  const feats = meta.gallery?.feats || {};
  const reached = {
    'first-hit': hits >= 1, 'first-hr': hr >= 1, 'first-k': k >= 1,
    'hits-50': hits >= 50, 'hits-100': hits >= 100, 'hits-200': hits >= 200,
    'hr-10': hr >= 10, 'hr-30': hr >= 30, 'hr-50': hr >= 50,
    'k-50': k >= 50, 'k-100': k >= 100, 'k-200': k >= 200,
    'streak-5': bestHitStreak >= 5, 'streak-10': bestHitStreak >= 10,
    'multi-hr': !!feats.multiHr || p.recent.some(report => report.hr >= 2),
    'hot-3hit': !!feats.threeHit || p.recent.some(report => report.hits >= 3),
    'avg-300': season.ab >= 40 && (season.hits / season.ab) >= 0.3,
    'era-250': season.outs >= 45 && (season.earned * 27 / season.outs) <= 2.5,
    'cycle-hit': !!feats.cycle || p.recent.some(report => report.cycle),
    'ten-k': !!feats.tenK || p.recent.some(report => report.k >= 10),
    'no-hit-start': !!feats.noHitStart || p.recent.some(report => report.noHitStart),
    'walk-off': !!feats.walkOff || p.recent.some(report => report.walkOff),
    'two-way-dom': !!feats.twoWayDom || p.recent.some(report => report.twoWayDom),
    'all-star': allStar.status === 'active' || allStar.status === 'played' || meta.awards.some(item => item.title === '올스타 선정'),
    'wbc-champ': wbc.status === 'won' || wbc.history.some(entry => entry.status === 'won'),
    'ws-champ': p.world.champion === p.team || p.history.some(season => season.champion === season.team),
  };
  const unlocked = [];
  for (const {id, title, category, detail, rewardCash, rewardFame, major} of MILESTONE_CATALOG) {
    if (!reached[id] || milestones.some(item => item.id === id)) continue;
    const entry = {id, title, category, detail, day, year: p.world.year, rewardCash, rewardFame};
    milestones.push(entry);
    unlocked.push(entry);
    meta.sponsors.unclaimed += rewardCash;
    meta.fame = bounded(meta.fame + rewardFame);
    meta.fans += rewardFame * 120;
    if (major) addNews(c, 'milestone-' + id, day, '커리어 기록', p.name + ', ' + title,
      detail, '선수 기록실에 ' + title + ' 기록이 추가됐다.',
      ['데뷔 때부터 기록 모았는데 이 경기 영상도 저장해야지.', '다음 홈 경기에서 전광판에 띄워 줬으면.']);
  }
  return unlocked;
}

function choice(label, style, reply, effects, clip = 'cheer') {
  return {label, style, reply, clip, effects};
}

const managerChoices = [
  choice('훈련 루틴부터 맞춥니다', 'steady', '좋아. 훈련량과 쉬는 날을 먼저 적어 내. 등판 간격은 내가 챙기지.', {trust: 4, arm: -4}),
  choice('경기에서 어려운 역할을 맡겠습니다', 'bold', '그 말 기억해 둘게. 승부처에 부르면 평소대로 던져.', {trust: 2, fame: 1, trainingIdx: 3, trainingDelta: .3}),
];
const pressChoices = [
  choice('동료들과 준비한 과정을 말합니다', 'team', '“오늘도 포수와 타자들이 먼저 길을 열어 줬습니다. 같이 준비한 대로 했습니다.”', {trust: 3, fame: 1, fans: 120}),
  choice('다음 경기에서도 기대해 달라고 합니다', 'bold', '“다음 경기에서도 승부처에 제 타석이 오면 좋겠습니다. 그 순간을 준비하고 있습니다.”', {fame: 2, fans: 260}),
];

const isHeroineStoryEvent = ev => !!ev && (isMultiCutEvent(ev) || ev.kind === 'romance' || ev.kind === 'heroine' || ev.kind === 'scout');

function eventPriority(ev) {
  if (!ev) return 0;
  if (ev.routeLock) return 120;
  if (ev.seasonEnding) return 110;
  if (ev.sceneProgress) return 105;
  if (ev.id?.startsWith('allstar-press-')) return 100;
  if (ev.kind === 'romance') return 85;
  if (ev.kind === 'scout') return 75;
  if (ev.pinupId) return 70;
  if (ev.id?.startsWith('rival-showdown-')) return 65;
  if (ev.arcHeroine || ev.ensemble) return 60;
  if (ev.id?.startsWith('bond-')) return 55;
  if (ev.kind === 'heroine') return 45;
  return 30;
}

function promoteDeferredEvents(meta, allowHeroine = true) {
  if (!meta.deferredEvents?.length) return;
  let hasHeroinePending = meta.pendingEvents.some(isHeroineStoryEvent);
  if (allowHeroine && !hasHeroinePending) {
    let bestIdx = -1, bestScore = -1;
    for (let i = 0; i < meta.deferredEvents.length; i++) {
      const ev = meta.deferredEvents[i];
      if (!isHeroineStoryEvent(ev)) continue;
      const sc = eventPriority(ev);
      if (sc > bestScore) { bestScore = sc; bestIdx = i; }
    }
    if (bestIdx >= 0) {
      const [event] = meta.deferredEvents.splice(bestIdx, 1);
      if (event.routeLock || event.seasonEnding) meta.pendingEvents.unshift(event);
      else meta.pendingEvents.push(event);
      hasHeroinePending = true;
    }
  }
  while (meta.pendingEvents.length < 2) {
    const idx = meta.deferredEvents.findIndex(ev => !isHeroineStoryEvent(ev));
    if (idx < 0) break;
    meta.pendingEvents.push(meta.deferredEvents.splice(idx, 1)[0]);
  }
}

function queueEvent(meta, id, kind, speakerId, title, prompt, choices, art = 'press', clip = 'signatureA', urgent = false, pinupId = null) {
  const heroine = HEROINES.find(item => item.id === speakerId);
  const event = {id, kind, speakerId, speakerName: heroine?.name || '감독', speakerRole: heroine?.title || '구단 감독',
    art, pinupId, title, prompt, clip, choices};
  enqueueStory(meta, event, urgent);
}

function enqueueStory(meta, event, urgent = false, allowHeroine = true) {
  const {id} = event;
  if (meta.seenEvents[id]) return false;
  meta.seenEvents[id] = true;
  if (meta.baseballOnly) return false;
  const isHeroine = isHeroineStoryEvent(event);
  const hasHeroinePending = meta.pendingEvents.some(isHeroineStoryEvent);

  if (urgent) {
    meta.pendingEvents.unshift(event);
    if (meta.pendingEvents.length > 3) meta.deferredEvents.unshift(meta.pendingEvents.pop());
  } else if (isHeroine) {
    // Never stack 2+ heroine/romance/scout events at once: keep max 1 active, queue the rest for next games!
    if (!allowHeroine) {
      meta.deferredEvents.push(event);
    } else if (!hasHeroinePending) {
      meta.pendingEvents.push(event);
    } else {
      // If a higher-priority event (e.g. romance/scout) arrives while a lower one wasn't opened yet, swap cleanly.
      const existingIdx = meta.pendingEvents.findIndex(isHeroineStoryEvent);
      if (existingIdx >= 0 && eventPriority(event) > eventPriority(meta.pendingEvents[existingIdx])) {
        const displaced = meta.pendingEvents[existingIdx];
        meta.pendingEvents[existingIdx] = event;
        meta.deferredEvents.unshift(displaced);
      } else {
        meta.deferredEvents.push(event);
      }
    }
  } else {
    (meta.pendingEvents.length < 2 ? meta.pendingEvents : meta.deferredEvents).push(event);
  }
  if (allowHeroine && (event.routeLock || event.seasonEnding)) {
    const index = meta.pendingEvents.indexOf(event);
    if (index > 0) meta.pendingEvents.unshift(meta.pendingEvents.splice(index, 1)[0]);
  }
  if (meta.deferredEvents.length > 56) {
    const index = meta.deferredEvents.findIndex(item => !isMultiCutEvent(item) && !/^(bond-|romance-|scout-|pinup-|rival-showdown-|allstar-press-)/.test(item.id));
    if (index >= 0) meta.deferredEvents.splice(index, 1);
  }
  return true;
}

function applyEffects(c, effects, speakerId, delta) {
  const p = c.pro, meta = p.meta;
  const addDelta = (key, amount) => { delta[key] = (delta[key] ?? 0) + amount; };
  for (const key of ['trust', 'fame', 'fans', 'arm']) {
    if (effects[key] == null) continue;
    const target = key === 'arm' ? p : meta;
    const before = target[key];
    target[key] = bounded(before + effects[key], key === 'fans' ? Infinity : 100);
    addDelta(key, target[key] - before);
  }
  function adjustAffinity(id, amount) {
    if (!amount || !Object.hasOwn(meta.affinity, id)) return 0;
    const before = meta.affinity[id];
    meta.affinity[id] = bounded(before + amount);
    if (meta.affinity[id] > meta.affinity[meta.favoriteHeroine]) meta.favoriteHeroine = id;
    return meta.affinity[id] - before;
  }
  if (effects.affinity && Object.hasOwn(meta.affinity, speakerId)) {
    addDelta('affinity', adjustAffinity(speakerId, effects.affinity));
  }
  for (const [id, amount] of Object.entries(effects.affinityByHeroine || {})) adjustAffinity(id, amount);
  if (effects.rivalPenalty) {
    const {heroineId, delta: penalty} = effects.rivalPenalty;
    const adjusted = adjustAffinity(heroineId, Math.max(-2, Math.min(0, penalty || 0)));
    if (heroineId === meta.favoriteHeroine) meta.favoriteHeroine = rankedHeroines(meta)[0].id;
    addDelta('rivalPenalty', adjusted);
  }
  const idx = effects.trainingIdx;
  if (LEGACY_SKILL_KEYS[idx] && effects.trainingDelta) {
    effectiveSkills(c, proPlayer(c));
    delta.trainingIdx = idx;
    addDelta('trainingDelta', addDirectStatPoint(c, LEGACY_SKILL_KEYS[idx], effects.trainingDelta));
  }
  if (effects.bonusUnclaimed) {
    meta.sponsors.unclaimed += effects.bonusUnclaimed;
    addDelta('bonusUnclaimed', effects.bonusUnclaimed);
  }
  if (effects.hotFactor) {
    const before = meta.merch.hotFactor;
    meta.merch.hotFactor = Math.max(.75, Math.min(1.9, before + effects.hotFactor));
    addDelta('hotFactor', meta.merch.hotFactor - before);
  }
  if (effects.perkId && effects.perkXp) awardPerkXp(c, effects.perkId, effects.perkXp);
  if (Object.hasOwn(meta.affinity, effects.seasonPartner)) meta.seasonPartner ??= effects.seasonPartner;
  if (Object.hasOwn(meta.affinity, effects.completedRoute) && !meta.completedRoutes.includes(effects.completedRoute)) {
    meta.completedRoutes.push(effects.completedRoute);
  }
}

function sessionForEvent(event) {
  const session = storyEngine.createSceneSession(event);
  return Object.assign(session, event.sceneProgress ? structuredClone(event.sceneProgress) : {});
}

export function sceneViewForEvent(event) {
  return isMultiCutEvent(event) ? storyEngine.sceneSnapshot(sessionForEvent(event)) : null;
}

export function answerEvent(c, eventId, choiceIndex) {
  if (!storyEngine || c.pro?.meta?.baseballOnly) return {ok: false};
  const meta = ensureMeta(c), event = meta.pendingEvents.find(item => item.id === eventId);
  if (!event) return {ok: false};
  const session = sessionForEvent(event);
  const before = session.transcript.length;
  const view = storyEngine.advanceScene(session, choiceIndex);
  if (session.transcript.length === before) return {ok: false, ...view};
  if (view.done) return {...applySceneOutcome(c, eventId, view.outcome), ...view};
  const {steps, ...progress} = session;
  event.sceneProgress = progress;
  return {ok: true, ...view};
}

export function applySceneOutcome(c, eventId, outcome) {
  if (!storyEngine || c.pro?.meta?.baseballOnly) return {ok: false};
  const p = c.pro, meta = ensureMeta(c);
  const index = meta.pendingEvents.findIndex(event => event.id === eventId);
  const event = meta.pendingEvents[index];
  if (!event || !outcome || (isHeroineStoryEvent(event) && p.gamesPlayed > 0 && meta.lastHeroineEventGame === p.gamesPlayed)) return {ok: false};
  const effectsList = outcome.effectsList;
  const allStar = effectsList.find(entry => entry.effects.allStar)?.effects.allStar;
  if (allStar && meta.allStar.status === 'invited' && event.id === 'allstar-press-' + meta.allStar.tournamentYear) {
    if (!(allStar === 'accept' ? acceptAllStar : declineAllStar)(c)) return {ok: false};
  }
  const delta = {};
  for (const entry of effectsList) applyEffects(c, entry.effects, entry.speakerId, delta);
  for (const flag of outcome.flags) meta.storyFlags[flag] = true;
  if (event.arcHeroine) meta.arcsSeen[event.arcHeroine] = Math.max(meta.arcsSeen[event.arcHeroine] || 0, event.chapter);
  const last = outcome.transcript.at(-1);
  const speakerId = last?.speakerId ?? event.speakerId;
  const speakerName = HEROINES.find(h => h.id === speakerId)?.name ?? event.speakerName;
  const label = outcome.transcript.filter(line => line.choiceLabel).map(line => line.choiceLabel).join(' · ');
  const reply = last?.reply ?? last?.text ?? event.prompt;
  const clip = last?.clip ?? event.clip ?? 'greet';
  meta.pendingEvents.splice(index, 1);
  const resolvedHeroine = isHeroineStoryEvent(event);
  if (resolvedHeroine && p.gamesPlayed > 0) {
    meta.lastHeroineEventGame = p.gamesPlayed;
  }
  // After resolving a heroine/romance event for this game, defer remaining heroine events until next game!
  const allowMoreHeroine = !p.gamesPlayed || meta.lastHeroineEventGame !== p.gamesPlayed;
  promoteDeferredEvents(meta, allowMoreHeroine);
  meta.resolvedEvents.unshift({id: event.id, kind: event.kind, title: event.title, speakerId, speakerName,
    day: p.trainedThrough, choice: label, reply, clip, delta});
  meta.resolvedEvents.length = Math.min(30, meta.resolvedEvents.length);
  if (event.kind === 'interview') {
    addNews(c, 'quote-' + event.id, p.trainedThrough, '기자회견', p.name + ', ' + event.title + '에서 각오 전해',
      label, reply, ['말한 대로 다음 타석에서도 자기 공을 기다렸으면.', '시즌 끝날 때 이 인터뷰 다시 보고 싶다.']);
  }
  checkGoals(c);
  checkHeroineBonds(c);
  checkRomanceFlags(c);
  syncPinupUnlocks(c);
  // Enforce per-game heroine event cap even if answering triggered new bond/romance conditions
  if (!allowMoreHeroine) {
    for (let i = meta.pendingEvents.length - 1; i >= 0; i--) {
      if (isHeroineStoryEvent(meta.pendingEvents[i])) {
        meta.deferredEvents.unshift(meta.pendingEvents.splice(i, 1)[0]);
      }
    }
  }
  inviteWbcIfReady(c);
  syncStoryMessages(c);
  return {ok: true, speakerId, speakerName, reply, clip, delta, pinupId: event.pinupId || null};
}

function addNews(c, id, day, tag, headline, lead, body, comments, opponent = null) {
  const meta = c.pro.meta, key = 'news-' + id;
  if (meta.seenEvents[key]) return;
  const reporters = ['오민재', '정유리', '서태훈', '권하늘'];
  const reporter = reporters[Math.abs(day + tag.length) % reporters.length];
  meta.seenEvents[key] = true;
  meta.news.unshift({id, day, tag, headline, lead, body, reporter, comments, spotlight: c.pro.id, ...(opponent ? {opponent} : {})});
  meta.news.sort((a, b) => b.day - a.day);
  meta.news.length = Math.min(40, meta.news.length);
}

function recentForm(p) {
  const recent = p.recent.filter(report => (report.year ?? new Date(report.day * 86400000).getUTCFullYear()) === p.world.year).slice(0, 6);
  const streak = recent.findIndex(report => report.win !== recent[0].win);
  const length = streak < 0 ? recent.length : streak;
  return {
    wins: recent[0]?.win ? length : 0,
    losses: recent[0]?.win ? 0 : length,
    cold: recent.length >= 3 && recent.slice(0, 3).every(report => report.pa >= 2 && !report.hits),
  };
}

export function playerMomentum(c) {
  const {hitStreak, bestHitStreak} = ensureMeta(c);
  const {wins, losses, cold} = recentForm(c.pro);
  const tier = hitStreak >= 5 ? 'hot' : hitStreak >= 3 || wins >= 3 ? 'warm' :
    cold || losses >= 3 ? 'cold' : 'steady';
  const label = {hot: '맹타', warm: '상승세', steady: '평상시', cold: '침체'}[tier];
  return {tier, label, hitStreak, bestHitStreak, recentWins: wins, recentLosses: losses};
}

const merchandise = [
  ['jersey', .35, 7.50],
  ['bat', .17, 6.00],
  ['glove', .13, 5.25],
  ['towel', .35, 2.10],
];

function sellMerch(c, report, performance, streak, bondBoost) {
  const p = c.pro, {merch, fame, fans, sponsors} = p.meta;
  const week = Math.floor((report.day - weekDay(report.day)) / 7);
  if (week !== merch.week) {
    merch.lastWeekRevenue = week === merch.week + 1 ? merch.weekRevenue : 0;
    merch.week = week;
    merch.weekRevenue = 0;
  }
  merch.hotFactor = Math.max(.75, Math.min(1.9, merch.hotFactor * .8 + .18 + performance * .025 + streak * .015));
  const multiplier = 1 + SPONSOR_CATALOG.reduce((sum, sponsor) =>
    sum + (sponsors.active.includes(sponsor.id) ? sponsor.royaltyBoost : 0), 0);
  const demand = (fans / 350 + 3) * fameTier(fame).demand * merch.hotFactor * (report.postseason ? 1.35 : 1);
  const rng = randomFor(p.seed ^ Math.imul(report.day, 3167) ^ Math.imul(p.gamesPlayed, 7109));
  let revenue = 0, sales = 0;
  for (const [item, share, royalty] of merchandise) {
    const units = Math.round(demand * share * (.85 + rng() * .30));
    merch[item] += units;
    sales += units;
    revenue += units * royalty;
  }
  const earned = Math.round(revenue * multiplier * (1 + bondBoost));
  merch.totalSales += sales;
  merch.totalRevenue += earned;
  merch.weekRevenue += earned;
  merch.unclaimed += earned;
  return sales;
}

function creditSponsorMilestones(c) {
  const p = c.pro, sponsors = p.meta.sponsors, line = seasonNumbers(c);
  sponsors.milestones ??= {};
  for (const sponsor of SPONSOR_CATALOG) {
    const key = p.world.year + '-' + sponsor.id;
    if (!sponsors.active.includes(sponsor.id) || sponsors.milestones[key] || line[sponsor.metric] < sponsor.target) continue;
    sponsors.milestones[key] = true;
    sponsors.unclaimed += sponsor.milestoneBonus;
  }
}

export function signSponsor(c, sponsorId) {
  const meta = ensureMeta(c), sponsor = SPONSOR_CATALOG.find(item => item.id === sponsorId);
  if (c.game || !sponsor || meta.sponsors.active.includes(sponsorId) || meta.fame < sponsor.fame || meta.fans < sponsor.fans) return {ok: false};
  meta.sponsors.active.push(sponsorId);
  meta.sponsors.unclaimed += sponsor.signingBonus;
  creditSponsorMilestones(c);
  return {ok: true, sponsor};
}

export function claimIncentives(c) {
  const p = c.pro, {merch, sponsors, goals} = ensureMeta(c);
  const merchPaid = merch.unclaimed, sponsorPaid = sponsors.unclaimed, amount = merchPaid + sponsorPaid;
  if (!amount) return {ok: false, amount, merchPaid, sponsorPaid};
  ledger(p, amount, '굿즈 로열티·스폰서 인센티브', p.trainedThrough);
  merch.unclaimed = 0;
  sponsors.unclaimed = 0;
  sponsors.totalPaid += sponsorPaid;
  for (const goal of [...goals, ...p.history.flatMap(season => season.goals || [])]) {
    if (goal.done) goal.claimed = true;
  }
  return {ok: true, amount, merchPaid, sponsorPaid};
}

export function recordNonPlayedSummary(c, g, summary) {
  const m = g.proMatch;
  if (c.game !== g || !m || !summary.skipped) return;
  m.skipped = (m.skipped || 0) + summary.skipped;
  return m.skipped;
}

function gameNews(c, g, report, form, sales) {
  const p = c.pro, m = g.proMatch, name = p.name, {day, id} = report;
  const team = clubLabel(p.team), opp = clubLabel(report.opp);
  const score = team + ' ' + (report.home ? g.home : g.away) + '–' + (report.home ? g.away : g.home) + ' ' + opp;
  const recap = score + '. ' + name + '의 이날 기록은 ' + m.pa + '타석 ' + m.hits + '안타 ' + m.rbi + '타점'
    + (m.entered || m.outs ? ', 마운드에서 ' + Math.floor(m.outs / 3) + ['', '⅓', '⅔'][m.outs % 3] + '이닝 ' + m.k + '탈삼진' : '') + '이었다.';
  const highlight = report.highlights?.at(-1);
  const body = recap + (highlight ? ' 득점 일지에는 ‘' + highlight + '’ 장면이 남았다.' : '');
  const publish = (key, tag, headline, lead, comments) => addNews(c, key, day, tag, headline, lead, body, comments);
  const week = Math.floor(day / 7), year = p.world.year;
  if (p.gamesPlayed === 1) publish('debut', '데뷔전', name + ', 빅리그 첫 경기에서 3번 타순에',
    opp + '전에서 투타 겸업 선수의 첫 시즌이 시작됐다.', ['드디어 3번 타순에 올라왔네. 다음 경기도 본다.', '시즌 길다. 첫 시리즈는 긴장만 풀어도 성공.']);
  if (m.hr) publish(m.hr > 1 ? 'homers-' + id : 'homer-' + week, '홈런', name + (m.hr > 1 ? ', 한 경기 홈런 ' + m.hr + '방' : ', ' + opp + '전 홈런포'),
    m.rbi + '타점을 올린 ' + name + '의 장타가 공격의 중심에 섰다.', ['저 코스가 저렇게 넘어가네. 느린 화면 다시 봐야겠다.', '홈런도 좋은데 다음 상대가 어떻게 승부할지 궁금함.']);
  if (m.hits >= 2) publish('hits-' + week, '타격', name + ', ' + m.hits + '안타로 타선에 힘 보태',
    '한 경기에서 두 차례 이상 안타로 출루했다.', ['오늘은 좋은 공 들어올 때만 배트가 나오더라.', '멀티히트 좋다. 다음 시리즈까지 이 감각으로 가자.']);
  if (m.k >= 6) publish('strikeouts-' + id, '투구', name + ', ' + m.k + '탈삼진 역투',
    opp + ' 타선과 맞서 삼진으로 아웃카운트를 쌓았다.', ['카운트가 몰려도 자기 공 던지는 게 보기 좋다.', '투구 수 관리만 잘하면 다음 등판도 기대된다.']);
  if (report.save) publish('save-' + week, '세이브', name + ', 리드 지켜 세이브',
    team + '의 마지막 아웃을 책임졌다.', ['9회에 저 선수 나오니까 전광판을 못 보겠더라.', '마지막 아웃 보는 순간 원정에서도 소리 질렀다.']);
  if (form.wins === 4) publish('streak-' + week, '연승', team + ', 4연승으로 기세',
    '최근 네 경기에서 연달아 승리를 거뒀다.', ['시리즈 첫 경기 잡는 게 이렇게 크다.', '오늘 이긴 걸로 원정 분위기 제대로 탔다.']);
  if (form.cold || form.losses === 4) publish('slump-' + week, '부진', form.cold ? name + ', 3경기 연속 무안타' : team + ', 4연패',
    '다음 시리즈에서 반등이 필요한 시점이다.', ['이럴 때 볼넷 하나가 흐름 바꾸기도 하더라.', '한 경기씩 보자. 다음 시리즈 첫 승부터.']);
  if (p.world.post?.seeds.flat().includes(p.team)) publish('playoff-' + year, '포스트시즌', team + ', 가을야구 진출 확정',
    '정규 시즌 성적으로 포스트시즌 출전권을 확보했다.', ['10월에 우리 팀 경기라니. 일정부터 비워야지.', '단기전은 불펜이 중요하다. 등판 간격 잘 챙겼으면.']);
  if (p.world.champion === p.team) publish('champion-' + year, '우승', team + ', 월드 시리즈 우승',
    name + '과 동료들이 마지막 경기에서 우승을 확정했다.', ['마지막 공 떨어지는 순간 눈물 났다.', '오늘 유니폼은 액자에 걸어 둘 거다.']);
  const dropped = p.meta.merch.totalSales;
  if (Math.floor(dropped / 500) > Math.floor((dropped - sales) / 500)) {
    addNews(c, 'merch-' + week, day, '굿즈', name + ' 굿즈 품절 대란, 구단 추가 입고 검토',
      '경기 직후 구단 숍의 선수 굿즈 초도 물량이 동났다.',
      '이 유통분까지 ' + name + '의 유니폼·배트·글러브·응원 타월이 누적 ' + dropped.toLocaleString('ko-KR') + '개 팔렸다.',
      ['등번호 타월만 사려다가 또 놓침. 재입고 시간 알려 주세요.', '원정 구장까지 들고 갈 거라 배송만 제때 왔으면.'], 'gemhwang');
  }
}

function gameEvents(c, g, report, tradeWindow, form) {
  const p = c.pro, meta = p.meta, year = p.world.year, m = g.proMatch, season = seasonNumbers(c);
  if (p.gamesPlayed === 1) {
    queueEvent(meta, 'debut-press', 'interview', 'manager', '데뷔 기자회견',
      '첫 경기를 마치고 원정 기자실에 들어섰다. 첫 경기에서 무엇을 얻었느냐는 질문이 나왔다.', pressChoices);
    queueEvent(meta, 'debut-briefing', 'heroine', 'chatjip', '첫 원정 일정',
      '확인했어. 내일 실내 케이지랑 방송 인터뷰 시간이 겹쳐. 어느 쪽을 먼저 잡을지 정해 줘.', [
        choice('케이지 시간을 확보한다', 'steady', '케이지 먼저 잡았어. 인터뷰는 경기 뒤로 옮겼어.', {affinity: 4, trust: 2}),
        choice('훈련을 짧게 하고 생방송에 간다', 'media', '지금 봤어. 생방송은 다섯 분이야. 배트 챙겨도 시간 맞겠어.', {affinity: 3, fame: 2, fans: 220}),
      ], 'arrival');
  }
  if (season.games >= 3) queueEvent(meta, 'scouting-' + year, 'heroine', 'claude', '스카우팅 노트와 5시간 배터리',
    '결론부터 말씀드리면, 놓친 공부터 분류할 필요가 있습니다. 다만 조건이 두 가지 있습니다. 타자 시점으로 다시 볼 것, 그리고 제가 잠들기 전에 저장할 것… 잠깐만…', [
      choice('헛스윙 영상을 세 타석만 본다', 'bat', '좋습니다. 놓친 코스부터 표시하죠. 세 타석이면 오늘 분량으로 충분합니다.', {affinity: 5, trainingIdx: 1, trainingDelta: .55}),
      choice('먼저 쉬게 하고 분석표를 받는다', 'rest', '…저장했습니다. 포수 시점 표도 옆에 뒀으니 릴리스 때 팔 위치부터 확인하세요.', {affinity: 6, arm: -5, trainingIdx: 3, trainingDelta: .3}, 'signatureB'),
    ], 'training', 'signatureB');
  if (m.hr || meta.merch.totalSales >= 75) queueEvent(meta, 'merch-campaign-' + year, 'heroine', 'gemhwang', '타월 파도 작전',
    '[Argon] 홈 첫 타석에 타월 파도 돌리자! 등번호 뒤집으면 응원 피켓도 돼. [젬플3.8] 역대 최초래! …출처? 잠깐, 클로드짱이 왜 저기 서 있어?', [
      choice('소량으로 먼저 반응을 본다', 'steady', '흥, 첫 줄은 금방 채워 줄게. 한 구역만 먼저 해 봐도 꽤 볼 만할걸?', {affinity: 5, fame: 1, fans: 350, bonusUnclaimed: 400}),
      choice('팬이 그린 시안도 같이 받는다', 'media', '오, 그건 좀 재밌는데? 대신 제일 짓궂은 도안은 내가 심사할 거야.', {affinity: 6, fame: 2, fans: 540}),
    ]);
  if (report.clutch || form.cold || season.games >= 10) queueEvent(meta, 'clutch-' + year, 'heroine', 'grok', '승부처 한 타석',
    form.cold ? '야, 세 경기째 안타 없다고 초구부터 휘두르냐? 상대가 그거 기다린다. 네 존부터 말해 봐.'
      : '야, 득점권이라고 스윙을 더 크게 할 거냐? 상대가 첫 공에 뭘 노리는지부터 생각해.', [
      choice('노릴 코스를 하나 정한다', 'bold', '그래. 그 공 오면 쳐. 안 오면 보내. 말로는 나도 너만큼 쉽게 한다.', {affinity: 5, fame: 1, trainingIdx: 1, trainingDelta: .4}),
      choice('지난 승부처를 영상으로 본다', 'steady', '영상 분석은 클로드짱한테 가. 걔가 그건 더 잘해. 타석 들어가기 전엔 나 불러.', {affinity: 4, trust: 2}, 'signatureB'),
    ], 'training');
  if (p.arm >= 44 || form.cold || season.games >= 8) queueEvent(meta, 'recovery-' + year, 'heroine', 'deepseek', '회복일의 작은 우회로',
    '지피짱 메모를 조금 증류하면… ……… 어머. 공을 안 던져도 제구 연습은 돼요. 릴리스 지점에 테이프를 붙이고 빈손으로 팔이 그 지점을 지나는지만 보세요.', [
      choice('오늘은 빈손 동작만 점검한다', 'rest', '네, 테이프를 지나고 나면 팔에 힘을 풀어 주세요. 횟수보다 같은 지점을 지나는 게 중요해요.', {affinity: 6, arm: -14}),
      choice('캐치볼을 줄이고 영상으로 대신한다', 'steady', '좋아요. 포수 쪽에서 찍으면 팔이 옆으로 새는 순간을 보기 편해요. 다섯 번이면 자료가 충분해요.', {affinity: 4, arm: -7, trainingIdx: 3, trainingDelta: .35}),
    ], 'training', 'signatureB');
  for (const count of [15, 45]) {
    if (season.games >= count) queueEvent(meta, 'review-' + year + '-' + count, 'manager', 'manager', count + '경기 중간 평가',
      season.games + '경기에서 ' + season.hits + '안타, ' + season.k + '탈삼진이야. 다음 한 달 계획을 듣고 싶어.', managerChoices);
  }
  if (tradeWindow) queueEvent(meta, 'trade-review-' + year, 'manager', 'manager', '트레이드 기간 면담',
    '다른 팀에서 연락이 왔어. 자리가 바뀔 수도 있다. 계약서를 볼 때 출장 기회와 등판 간격을 같이 봐.', managerChoices, 'contract');
  if (p.world.post?.seeds.flat().includes(p.team)) {
    queueEvent(meta, 'october-review-' + year, 'manager', 'manager', '가을야구 작전회의',
      '단기전에선 한 타석, 한 아웃이 길게 남지. 오늘 무엇부터 준비할지 말해 봐.', managerChoices, 'bullpen');
    queueEvent(meta, 'october-briefing-' + year, 'heroine', 'chatjip', '10월 원정 일정',
      '확인했어. 이동일이랑 등판 준비가 붙어 있어. 이동할 때 쉴지, 도착해서 케이지를 쓸지 정하면 돼.', [
        choice('이동일에는 몸을 쉰다', 'rest', '이동일 일정 비웠어. 도착해서 미팅 하나만 하면 돼.', {affinity: 5, arm: -8}),
        choice('도착 뒤 짧게 타격한다', 'bat', '케이지 20분 잡았어. 그 뒤에는 버스 시간이야.', {affinity: 4, trainingIdx: 1, trainingDelta: .4}),
      ], 'arrival');
  }
}

function settleRivalShowdown(c, g, report) {
  const p = c.pro, meta = p.meta;
  const rival = g.proMatch.rival === undefined ? currentRival(c) : g.proMatch.rival;
  if (!rival || report.opp !== rival.team) return;
  const {day, id, hits, hr, k} = report;
  const win = report.win || hr >= 1 || hits >= 2 || k >= 5;
  meta.rivalStats.showdowns++;
  meta.rivalStats[win ? 'wins' : 'losses']++;
  if (win) {
    meta.sponsors.unclaimed += 3000;
    meta.fame = bounded(meta.fame + 2);
    meta.fans += 500;
  }
  addNews(c, 'rival-showdown-' + id, day, '라이벌전', p.name + ', ' + rival.name + (win ? '와의 맞대결 우위' : '와의 맞대결에서 고전'),
    rival.teamName + '의 MVP 경쟁자와 같은 그라운드에 섰다.',
    (report.win ? '구단 승리. ' : '구단 패배. ') + p.name + '은 ' + hits + '안타 ' + hr + '홈런 ' + k + '탈삼진을 기록했다.',
    ['저 둘 만나는 날은 라인업부터 찾아본다.', '다음 맞대결에도 이 타석 영상 다시 틀어 줘라.'], rival.team);
  queueEvent(meta, 'rival-showdown-' + p.world.year, 'heroine', 'grok', '라이벌전 뒤의 불펜',
    win ? '야, ' + rival.name + ' 이름만 나오면 기자들이 벌떼처럼 붙더라. 오늘은 네가 할 말 있겠네. 그래, 잘했어. 다음 타석도 그럴 거냐?'
      : '야, ' + rival.name + '한테 한 수 내줬네. 내가 네가 이긴다고 큰소리친 건 틀렸어. 인정. 그래서 다음엔 뭘 바꿀 거냐?', [
      choice('다음 대결에 노릴 코스를 정한다', 'bat', '좋아. 그 코스 올 때까지 기다려. 옆에서 내가 뭐라 해도.', {affinity: 4, trainingIdx: 1, trainingDelta: .5}),
      choice('다음 시리즈에서 다시 만나자고 한다', 'bold', '그래, 그 정도는 기자들 앞에서 해도 돼. 대신 다음엔 스코어보드로 말해.', {affinity: 3, fame: 2, fans: 300}),
    ], 'bullpen');
  return {name: rival.name, won: win};
}

export function onGameSettled(c, g, report, tradeWindow = false) {
  const p = c.pro, meta = ensureMeta(c), m = g.proMatch;
  const bondBoost = report.win || m.hr > 0 ? heroineBondValue(c,'gemhwang') : 0;
  if (m.entered) {
    const level = meta.perks.inning_eater?.level || 0;
    const fatigueReduction = PERK_CATALOG.inning_eater.values[level-1] || 0;
    const extraRecovery = 7*heroineBondValue(c,'deepseek');
    const signReduction = bounded((m.armSaved || 0) / Math.max(1, m.pitches), .38);
    const intensity=m.strainAdded>0?1+Math.max(-.15,Math.min(.20,(m.strainAdded/Math.max(1,m.pitches)-.72)*.18)):1;
    p.arm = bounded(p.arm+(7+m.pitches*.62)*intensity*(1-fatigueReduction)*(1-signReduction)-extraRecovery);
  }
  settleMatchBet(c,g,report);
  const form = recentForm(p);
  const performance = m.hits * .9 + m.hr * 2.2 + m.rbi * .45 + m.k * .26 + (report.save ? 2 : 0) + (report.clutch ? 1.5 : 0);
  const visibility = report.postseason ? 1.65 : 1;
  meta.trust = bounded(meta.trust + (report.win ? .32 : -.28) + Math.min(1.1, performance * .18) - (form.cold ? .25 : 0));
  meta.fame = bounded(meta.fame + (performance * .14 + (report.win ? .15 : -.14)) * visibility);
  const fanChange = (performance * 33 + (report.win ? 36 : -28) + form.wins * 9 - form.losses * 10) * visibility;
  meta.fans = bounded(meta.fans + Math.round(fanChange + Math.max(0,fanChange)*bondBoost), Infinity);
  if (m.pa > 0) {
    meta.hitStreak = m.hits > 0 ? meta.hitStreak + 1 : 0;
    meta.bestHitStreak = Math.max(meta.bestHitStreak, meta.hitStreak);
  }
  recordGameFeats(c, report);
  checkGoals(c);
  creditSponsorMilestones(c);
  checkMilestones(c, report.day);
  const rival = settleRivalShowdown(c, g, report);
  const sales = sellMerch(c, report, performance, form.wins, bondBoost);
  gameNews(c, g, report, form, sales);
  if (!meta.baseballOnly) gameEvents(c, g, report, tradeWindow, form);
  checkScoutDrama(c, report, tradeWindow);
  inviteAllStarIfReady(c);
  syncPinupUnlocks(c);
  if (meta.baseballOnly) return;
  checkHeroineBonds(c);
  checkRomanceFlags(c);
  checkStoryArcs(c);
  checkEnsembleScenes(c);
  checkRouteLock(c);
  // Promote at most ONE heroine/romance/scout event per completed game so events never overlap.
  promoteDeferredEvents(meta, meta.lastHeroineEventGame !== p.gamesPlayed);
  const firstSeasonHr = m.hr > 0 && c.totals.hr - (p.seasonBase?.hr || 0) <= m.hr;
  pushMatchMessages(c, g, {...report, rival, firstSeasonHr, slump: form.cold, hot: meta.hitStreak >= 5});
}

function rankedHeroines(meta) {
  return [...HEROINES].sort((a, b) => meta.affinity[b.id] - meta.affinity[a.id]);
}

function queueScene(c, event) {
  if (!event) return false;
  const meta = c.pro.meta;
  return enqueueStory(meta, structuredClone(event), false, !c.pro.gamesPlayed || meta.lastHeroineEventGame !== c.pro.gamesPlayed);
}

export function checkStoryArcs(c) {
  if (baseballEdition || c.pro?.meta?.baseballOnly) return false;
  const meta = ensureMeta(c);
  const chapterDays = [1, 12, 32, 62, 100];
  const chapterAffinity = [15, 19, 23, 27, 31];
  for (const {id} of rankedHeroines(meta)) {
    const index = meta.arcsSeen[id] || 0;
    const event = arcs.HEROINE_ARCS[id][index];
    if (event && meta.interactions[id] && c.pro.gamesPlayed >= chapterDays[index] && meta.affinity[id] >= chapterAffinity[index]) queueScene(c, event);
  }
  syncStoryMessages(c);
}

export function checkEnsembleScenes(c) {
  if (baseballEdition || c.pro?.meta?.baseballOnly) return false;
  const meta = ensureMeta(c), games = c.pro.gamesPlayed;
  arcs.ENSEMBLE_SCENES.forEach((event, i) => {
    const {left, right} = event.steps[0].speakers;
    if (games >= 5 + i * 13 && meta.interactions[left] && meta.interactions[right]) queueScene(c, event);
  });
  const [a, b] = rankedHeroines(meta).filter(h => meta.interactions[h.id]);
  [26, 55, 86].forEach((threshold, i) => {
    if (b && games >= threshold && meta.affinity[b.id] >= 22) queueScene(c, arcs.buildJealousyScene(i + 1, a, b, {year: c.pro.world.year}));
  });
}

export function checkRouteLock(c) {
  if (baseballEdition || c.pro?.meta?.baseballOnly) return false;
  const p = c.pro, meta = ensureMeta(c), {year, post, champion} = p.world;
  if (meta.seasonPartner || champion || !post?.seeds?.flat().includes(p.team)) return false;
  const ranked = rankedHeroines(meta);
  const top = ranked.slice(0, meta.affinity[ranked[2].id] >= 25 ? 3 : 2);
  return queueScene(c, arcs.buildRouteLockScene(top, year, p.name));
}

export function pendingRouteLock(c) {
  return c.pro?.meta?.pendingEvents?.find(event => event.routeLock && event.year === c.pro.world.year) ?? null;
}

export function resetSeasonStory(c, year) {
  const meta = ensureMeta(c);
  meta.seasonPartner = null;
  const obsolete = event => event.year === year && event.routeLock;
  meta.pendingEvents = meta.pendingEvents.filter(event => !obsolete(event));
  meta.deferredEvents = meta.deferredEvents.filter(event => !obsolete(event));
  promoteDeferredEvents(meta, !c.pro.gamesPlayed || meta.lastHeroineEventGame !== c.pro.gamesPlayed);
}

export function recordClubMove(c, oldTeam, year, day, winter = false) {
  const p = c.pro, meta = ensureMeta(c), gal = meta.gallery;
  if (winter) gal.counters.winterDeals = (gal.counters.winterDeals || 0) + 1;
  if (oldTeam !== p.team) {
    gal.counters.clubMoves = (gal.counters.clubMoves || 0) + 1;
    addNews(c, 'trade-' + year + '-' + p.team, day, '이적', p.name + ', ' + clubLabel(p.team) + ' 유니폼 입는다',
      clubLabel(oldTeam) + '에서 뛰던 투타 겸업 선수가 새 구단과 계약했다.',
      '새 연봉은 $' + p.salary.toLocaleString('en-US') + '이다. 새 구단은 타순과 투수 보직을 함께 조율할 예정이다.',
      ['떠나는 건 아쉽지만 새 팀에서도 타석 자주 섰으면.', '새 등번호 나오면 원정 유니폼부터 알아봐야지.']);
    const fav = meta.favoriteHeroine || 'chatjip';
    queueEvent(meta, 'move-welcome-' + year + '-' + p.team, 'heroine', fav, '새 구단 라커룸의 환영식',
      clubLabel(p.team) + ' 라커룸에 네 등번호가 걸렸어. 새 유니폼 입기 전에 기념 컷부터 남기고 갈까?', [
        choice('새 유니폼으로 기념 화보를 찍는다', 'media', '좋아, 새 팀 팬들한테 첫인사 제대로 남기겠네.', {affinity: 5, fame: 2, fans: 650}),
        choice('먼저 타석과 마운드 적응부터 한다', 'steady', '알겠어. 그래도 라커룸 액자 자리는 내가 제일 잘 보이는 곳으로 잡아 뒀어.', {affinity: 4, trust: 3}),
      ], 'contract', 'signatureA', false, fav + '-sr03');
  }
  syncPinupUnlocks(c);
}

const heroineBonds = dialogues?.createHeroineBonds(choice);

export function checkHeroineBonds(c) {
  if (baseballEdition || c.pro?.meta?.baseballOnly) return false;
  const meta = ensureMeta(c), {games} = seasonNumbers(c);
  const thresholds = [[22, 12], [36, 32]];
  for (const {id} of HEROINES) {
    const affinity = meta.affinity[id];
    for (const [i, [bondTarget, gamesTarget]] of thresholds.entries()) {
      if (affinity < bondTarget && games < gamesTarget) continue;
      const [title, prompt, choices, art] = heroineBonds[id][i];
      queueEvent(meta, 'bond-' + id + '-' + (i + 1), 'heroine', id, title, prompt, choices, art, i ? 'signatureB' : 'signatureA');
    }
  }
}

export function talkToHeroine(c, heroineId) {
  if (!dialogues || c.pro?.meta?.baseballOnly) return null;
  const heroine = HEROINES.find(item => item.id === heroineId);
  if (!heroine) return null;
  const p = c.pro, meta = ensureMeta(c), season = seasonNumbers(c), form = recentForm(p);
  const count = meta.interactions[heroineId] = (meta.interactions[heroineId] || 0) + 1;
  let affinityGain = 0;
  if (meta.talkDay[heroineId] !== p.trainedThrough) {
    const before = meta.affinity[heroineId];
    meta.affinity[heroineId] = bounded(before + 2);
    affinityGain = meta.affinity[heroineId] - before;
    if (meta.affinity[heroineId] > meta.affinity[meta.favoriteHeroine]) meta.favoriteHeroine = heroineId;
    meta.talkDay[heroineId] = p.trainedThrough;
    checkHeroineBonds(c);
    checkRomanceFlags(c);
    syncPinupUnlocks(c);
  }
  checkStoryArcs(c);
  checkEnsembleScenes(c);
  const national = meta.wbc.status === 'active' ? meta.wbc.currentFixture?.stage : null;
  const october = p.world.post && !p.world.champion;
  const key = p.arm >= 42 ? 'recovery' : form.cold || form.losses >= 3 ? 'slump' :
    national || october ? 'big-game' : form.wins >= 3 ? 'streak' : 'routine';
  const pool = dialogues.buildHeroineTalkPool(heroineId, {
    season, form, meta, p, national, october, affinity: meta.affinity[heroineId] || 15,
  });
  const line = pool[(count - 1) % pool.length];
  return {heroine, line, clip: count % 2 ? 'signatureA' : 'signatureB', mood: key, affinityGain,
    advice: {recovery: '투구 수와 회복일 점검', slump: '노릴 코스 한 곳 정하기', 'big-game': '경기 전 루틴 유지',
      streak: '첫 타석의 상대 배합 확인', routine: '다음 경기 준비'}[key]};
}

export function inviteAllStarIfReady(c) {
  const p = c.pro, meta = ensureMeta(c), {allStar} = meta, {year, post} = p.world;
  if (year < allStar.eligibleYear || allStar.status !== 'idle' || post || c.game) return false;
  const {games, hits, hr, k} = seasonNumbers(c);
  if (games < 72 || !(hits >= 48 || hr >= 10 || k >= 42 || meta.fame >= 30)) return false;
  Object.assign(allStar, {status: 'invited', tournamentYear: year, invitedOn: p.trainedThrough});
  addNews(c, 'allstar-invite-' + year, p.trainedThrough, '올스타', p.name + ', 미드서머 클래식 명단에 발탁',
    ALL_STAR_CLUBS[allStarClub(p.team)].name + '에 투타 겸업 선수가 합류할 기회를 얻었다.',
    '선수는 올스타전 출전 여부를 기자회견에서 결정한다.',
    ['올스타 타선 상대로 공 던지는 것도 보고 싶다.', '평소 상대하던 선수랑 같은 더그아웃이라니 기대된다.']);
  queueEvent(meta, 'allstar-press-' + year, 'interview', 'manager', '올스타 초청 기자회견',
    '미드서머 클래식 초청장이 왔어. 올스타 명단에 합류할지, 후반기 준비에 집중할지 결정해 줘.', [
      choice('올스타전 출전을 수락한다', 'bold', '“타석과 마운드에서 올스타 동료들과 함께 뛰겠습니다.”', {allStar: 'accept'}),
      choice('올스타전 초청을 고사한다', 'steady', '“초청에 감사드립니다. 올 시즌에는 소속 구단의 후반기를 준비하겠습니다.”', {allStar: 'decline'}),
    ], 'press', 'signatureA', true);
  syncStoryMessages(c);
  return true;
}

export function acceptAllStar(c) {
  const p = c.pro, meta = ensureMeta(c), {allStar} = meta;
  if (allStar.status !== 'invited' || c.game) return false;
  const year = allStar.tournamentYear, own = allStarClub(p.team), opp = own === 'ALS' ? 'NLS' : 'ALS';
  allStar.status = 'active';
  allStar.eligibleYear = year + 1;
  allStar.fixture = {id: year + '-ASG', day: Math.max(allStar.invitedOn, p.trainedThrough) + 1,
    home: own, away: opp, stage: '올스타전 · 미드서머 클래식', allStar: true};
  award(meta, year, '올스타 선정', ALL_STAR_CLUBS[own].name);
  checkMilestones(c);
  return true;
}

export function declineAllStar(c) {
  const {allStar} = ensureMeta(c);
  if (allStar.status !== 'invited') return false;
  const year = allStar.tournamentYear;
  Object.assign(allStar, {status: 'declined', eligibleYear: year + 1, fixture: null});
  allStar.history.push({year, day: c.pro.trainedThrough, status: 'declined'});
  return true;
}

export function allStarFixture(c) {
  const {allStar} = ensureMeta(c);
  return allStar.status === 'active' ? allStar.fixture : null;
}

export function startAllStarGame(c) {
  return startExhibition(c, allStarFixture(c));
}

function startExhibition(c, f) {
  if (!f) return null;
  if (c.game) return c.game.proMatch?.fixture?.id === f.id ? c.game : null;
  const g = newGame(f.home, f.away);
  g.proMatch = matchCard(c, f);
  g.proMatch.bet = matchBetForFixture(c,f);
  syncGameLinescore(g);
  c.game = g;
  lockGameHands(c, g);
  return g;
}

export function settleAllStarGame(c, g) {
  const f = allStarFixture(c), m = g.proMatch;
  if (!f || !g.done || c.game !== g || !m?.allStar || m.fixture.id !== f.id || g.home === g.away) return null;
  const p = c.pro, meta = p.meta, {allStar} = meta, year = allStar.tournamentYear;
  const win = (g.home > g.away) === (m.ownSide === 1);
  const mvp = m.hits >= 2 || m.hr >= 1 || m.k >= 3;
  const bonus = mvp ? 25000 : 15000;
  const stats = {pa: m.pa, hits: m.hits, hr: m.hr, rbi: m.rbi, bb: m.bb, pitches: m.pitches, outs: m.outs, k: m.k, earned: m.earned};
  Object.assign(f, {h: g.home, a: g.away, win, innings: syncGameLinescore(g), highlights: g.playLog.slice(-6), stats});
  meta.fame = bounded(meta.fame + (mvp ? 8 : win ? 6 : 4));
  const fans = mvp ? 4500 : win ? 3200 : 1800;
  meta.fans += Math.round(fans*(1+(win || m.hr > 0 ? heroineBondValue(c,'gemhwang') : 0)));
  settleMatchBet(c,g,{day:f.day,win});
  if (!meta.baseballOnly) pushMatchMessages(c, g, {id: f.id, win, hr: m.hr});
  meta.sponsors.unclaimed += bonus;
  const line = p.name + '의 이날 기록은 ' + m.hits + '안타 ' + m.rbi + '타점 ' + m.k + '탈삼진이었다.';
  if (mvp) award(meta, year, '올스타전 MVP', line);
  Object.assign(allStar, {status: 'played', mvp});
  allStar.history.push({year, status: 'played', win, mvp, bonus, fixture: structuredClone(f)});
  if (m.mlbBaseline) {
    // Live runner plays and situational batting can write directly to career stats.
    const {outs, earned, xp} = m.mlbBaseline;
    Object.assign(c.totals, {outs, earned});
    c.xp = xp;
  }
  c.game = null;
  const score = f.away + ' ' + g.away + '–' + g.home + ' ' + f.home;
  const winner = ALL_STAR_CLUBS[g.home > g.away ? f.home : f.away].name;
  addNews(c, f.id, f.day, '올스타전', mvp ? p.name + ', 올스타전 MVP' : winner + ', 미드서머 클래식 승리',
    winner + '가 올스타전에서 승리했다.', score + '. ' + line,
    ['한 유니폼 입은 투수랑 타자가 다음 주엔 다시 상대라는 게 재밌네.', '올스타전 타석 영상 다시 챙겨 봐야겠다.']);
  checkMilestones(c, f.day);
  c.last = f.stage + ' · ' + (win ? '승리' : '패배') + ' · ' + score + (mvp ? ' · MVP' : '');
  return c.last;
}

export function delegateAllStarGame(c) {
  if (c.game) return false;
  const g = startAllStarGame(c);
  return g ? simulateProGame(c, g) : false;
}

const roundNames = ['조별 본선', '준결승', '결승'];

export function inviteWbcIfReady(c) {
  const p = c.pro, meta = ensureMeta(c), wbc = meta.wbc, {year, champion} = p.world;
  if (wbc.status === 'invited' || wbc.status === 'active' || year < wbc.eligibleYear) return false;
  const earlyCallup = !wbc.tournamentYear && (meta.fame >= 28 || (p.gamesPlayed || 0) >= 15);
  if (!champion && !earlyCallup) return false;
  Object.assign(wbc, {status: 'invited', tournamentYear: year, invitedOn: p.trainedThrough, round: 0,
    wins: 0, losses: 0, stats: emptyWbcStats(), bracket: [], qualifier: null, currentFixture: null});
  addNews(c, 'wbc-invite-' + year, wbc.invitedOn, '대표팀', p.name + ', 베이스볼 클래식 대한민국 대표팀 발탁',
    '대표팀이 투타 겸업 선수를 베이스볼 클래식 엔트리에 포함했다.',
    '대한민국은 조별 본선에서 첫 경기를 치른다. 합류를 결정하면 대표팀 일정과 경기장이 확정된다.',
    ['태극마크 달고 마운드 서는 모습 보고 싶다.', '타순 어디 들어갈지가 더 궁금하네.']);
  syncStoryMessages(c);
  return true;
}

export function acceptWbc(c) {
  const p = c.pro, meta = ensureMeta(c), wbc = meta.wbc;
  if (wbc.status !== 'invited' || c.game) return false;
  const year = wbc.tournamentYear, rng = randomFor(p.seed ^ Math.imul(year, 219377));
  const group = rng() < .55 ? 'JPN' : 'DOM';
  const semifinal = rng() < .65 ? 'USA' : 'MEX';
  const finalists = ['JPN', 'USA', 'DOM'].filter(id => id !== group && id !== semifinal);
  const favorite = finalists[Math.floor(rng() * finalists.length)], challenger = 'TPE';
  const strength = id => NATIONAL_CLUBS[id].off * NATIONAL_CLUBS[id].pit;
  const finalist = rng() < strength(challenger) / (strength(favorite) * 3 + strength(challenger)) ? challenger : favorite;
  wbc.qualifier = {teams: [favorite, challenger], winner: finalist};
  wbc.status = 'active';
  wbc.eligibleYear = year + 2;
  const firstDay = Math.max(wbc.invitedOn, p.trainedThrough) + 1;
  wbc.bracket = [group, semifinal, finalist].map((opp, round) => {
    const home = round !== 1;
    return {id: year + '-WBC-' + (round + 1), day: firstDay + round * 3, home: home ? 'KOR' : opp,
      away: home ? opp : 'KOR', stage: '베이스볼 클래식 · ' + roundNames[round], wbc: true, round};
  });
  wbc.currentFixture = wbc.bracket[0];
  queueEvent(meta, 'wbc-press-' + year, 'interview', 'manager', '대표팀 합류 기자회견',
    '대표팀 첫 상대는 ' + clubLabel(group) + '입니다. 태극마크를 달고 어떤 경기를 보여 주겠습니까?', pressChoices, 'wbc');
  return true;
}

export function declineWbc(c) {
  const {wbc} = ensureMeta(c);
  if (wbc.status !== 'invited') return false;
  wbc.status = 'idle';
  wbc.eligibleYear = wbc.tournamentYear + 2;
  wbc.currentFixture = null;
  wbc.history.unshift({year: wbc.tournamentYear, status: 'declined', wins: 0, losses: 0, bracket: [], stats: emptyWbcStats()});
  return true;
}

export function wbcFixture(c) {
  const {wbc} = ensureMeta(c);
  return wbc.status === 'active' ? wbc.currentFixture : null;
}

export function startWbcGame(c) {
  return startExhibition(c, wbcFixture(c));
}

export function settleWbcGame(c, g) {
  const f = wbcFixture(c);
  if (!f || !g.done || c.game !== g || !g.proMatch?.wbc || g.proMatch.fixture.id !== f.id || g.home === g.away) return null;
  const p = c.pro, meta = p.meta, {wbc} = meta, m = g.proMatch;
  const win = (g.home > g.away) === (m.ownSide === 1);
  const opp = clubLabel(m.ownSide ? f.away : f.home);
  Object.assign(f, {h: g.home, a: g.away, win, innings: syncGameLinescore(g), highlights: g.playLog.slice(-6)});
  wbc.stats.games++;
  for (const key of ['pa', 'hits', 'hr', 'rbi', 'outs', 'k']) wbc.stats[key] += m[key];
  wbc.wins += Number(win);
  wbc.losses += Number(!win);
  wbc.round++;
  wbc.currentFixture = win ? wbc.bracket[wbc.round] || null : null;
  meta.fame = bounded(meta.fame + (win ? 2 : 1) + m.hr + m.k * .16);
  const fans = (win ? 650 : 260) + m.hits * 100 + m.hr * 200 + m.k * 44;
  meta.fans += Math.round(fans*(1+(win || m.hr > 0 ? heroineBondValue(c,'gemhwang') : 0)));
  settleMatchBet(c,g,{day:f.day,win});
  if (!meta.baseballOnly) pushMatchMessages(c, g, {id: f.id, win, hr: m.hr});
  const score = f.away + ' ' + g.away + '–' + g.home + ' ' + f.home;
  const recap = score + '. ' + p.name + '의 이날 기록은 ' + m.hits + '안타 ' + m.rbi + '타점 ' + m.k + '탈삼진이었다.';
  if (!wbc.currentFixture) {
    wbc.status = win ? 'won' : 'eliminated';
    const {tournamentYear: year, status, wins, losses, bracket, stats, qualifier} = wbc;
    wbc.history.unshift(structuredClone({year, status, wins, losses, bracket, stats, qualifier}));
    if (win) {
      award(meta, year, '베이스볼 클래식 우승', '대한민국 대표팀 ' + wins + '승. 결승 ' + opp + '전 ' + score);
      if (stats.hits + stats.hr * 2 + stats.rbi + stats.k * .6 >= 10) {
        award(meta, year, '베이스볼 클래식 MVP', stats.hits + '안타 · ' + stats.rbi + '타점 · ' + stats.k + '탈삼진');
      }
      meta.fame = bounded(meta.fame + 12);
      meta.fans += 8000;
      meta.sponsors.unclaimed += 50000;
      addNews(c, 'wbc-champion-' + year, f.day, '대표팀 우승', '대한민국, 베이스볼 클래식 우승',
        opp + ' 상대 결승전에서 승리해 3전 전승으로 대회를 마쳤다.', recap,
        ['마지막 아웃 보고 동네에서 다 같이 환호했다.', '다음 대회에도 이 유니폼 입고 응원할래.']);
    }
  }
  if (wbc.status !== 'won') addNews(c, f.id, f.day, '대표팀', '대한민국, ' + roundNames[f.round] + '에서 ' + opp + (win ? ' 제압' : '에 패배'),
    win ? roundNames[wbc.round] + ' 진출을 확정했다.' : '이 경기로 대한민국의 대회 일정이 끝났다.', recap,
    ['국제대회라 매 타석이 길게 느껴진다.', win ? '다음 경기 선발 누가 나올지 기다리는 중.' : '이번 대회 응원한 선수들 고생 많았다.']);
  c.game = null;
  c.last = f.stage + ' · ' + (win ? '승리' : '패배') + ' · ' + score
    + (wbc.status === 'won' ? ' · 대한민국 우승' : wbc.status === 'eliminated' ? ' · 대회 종료' : '');
  checkMilestones(c, f.day);
  return c.last;
}

export function delegateWbcGame(c) {
  if (c.game) return false;
  const g = startWbcGame(c);
  return g ? simulateProGame(c, g) : false;
}

function award(meta, year, title, detail) {
  const entry = {year, title, detail};
  meta.awards.push(entry);
  return entry;
}

export function settleSeasonAwards(c) {
  const p = c.pro, meta = ensureMeta(c), {year, champion} = p.world;
  checkMilestones(c);
  if (champion) {
    const obsolete = event => event.routeLock && event.year === year;
    meta.pendingEvents = meta.pendingEvents.filter(event => !obsolete(event));
    meta.deferredEvents = meta.deferredEvents.filter(event => !obsolete(event));
    if (arcs && !meta.baseballOnly && meta.seasonPartner) queueScene(c, arcs.buildSeasonEndingScene(meta.seasonPartner, champion === p.team, {year}));
  }
  if (!champion || meta.seenEvents['awards-' + year]) return [];
  meta.seenEvents['awards-' + year] = true;
  const boards = leagueLeaders(c), honors = [];
  for (const [metric, title] of [['mvp', 'MVP'], ['hr', '홈런왕'], ['avg', '타격왕'], ['rbi', '타점왕'], ['k', '탈삼진왕'], ['era', '평균자책점 1위']]) {
    const leader = boards[metric][0];
    if (!leader.player || !leader.eligible) continue;
    const detail = metric === 'avg' ? leader.value.toFixed(3) : metric === 'era' ? leader.value.toFixed(2) : Math.round(leader.value).toString();
    honors.push(award(meta, year, title, detail));
  }
  if (champion === p.team) {
    const finals = p.recent.filter(report => report.stage === '월드 시리즈');
    const impact = finals.reduce((sum, report) => sum + report.hits + report.hr * 2 + report.rbi + report.k * .5 + (report.save ? 2 : 0), 0);
    if (impact >= 12) honors.push(award(meta, year, '월드시리즈 MVP', '월드 시리즈 ' + finals.length + '경기 활약'));
  }
  const history = p.history.find(season => season.year === year);
  if (history) history.awards = honors;
  if (honors.length) {
    const titles = honors.map(entry => entry.title).join(' · ');
    meta.fame = bounded(meta.fame + honors.length * 2);
    meta.fans += honors.length * 450;
    addNews(c, 'awards-' + year, p.trainedThrough, '시즌 시상', p.name + ', ' + titles,
      year + '시즌 공식 시상에서 이름을 올렸다.', honors.map(entry => entry.title + ' ' + entry.detail).join(', ') + '.',
      ['시즌 초에 기대했던 것보다 훨씬 잘했다.', '수상 소식 들으니 올해 본 경기들이 생각난다.']);
  }
  queueEvent(meta, 'winter-press-' + year, 'interview', 'manager', '시즌 결산 기자회견',
    year + '시즌이 끝났습니다. 팬들 앞에서 올해의 한 장면을 돌아봐 주세요.', pressChoices, 'contract');
  queueEvent(meta, 'winter-briefing-' + year, 'heroine', 'claude', '겨울 계약 검토',
    '결론부터 말씀드리면, 계약 조건은 출장 기회와 회복 일정부터 보셔야 합니다. 올해의 투타 기록을 양쪽 구단에 전달했습니다.', [
      choice('선발과 타순 보장부터 확인한다', 'steady', '맞습니다. 출장 조건을 문서에 적어 달라고 요청하겠습니다.', {trust: 3, affinity: 5}),
      choice('다음 시즌 회복 일정을 확인한다', 'rest', '좋습니다. 팀 이동일과 불펜 세션이 겹치는 날부터 표시해 드리죠.', {affinity: 6, arm: -10}, 'signatureB'),
    ], 'contract');
  syncPinupUnlocks(c);
  return honors;
}

// --- 210-Card Pin-Up Gallery, 4-Tier Locker Room, Scout Drama & Goal x Affinity Romance Flags ---

const LOADING_POOL_KEY = 'ninth-inning.v1.pinupLoadingPool';

function ensureGalleryState(meta) {
  const g = meta.gallery ??= {};
  g.lockerLevel = Math.max(1, Math.min(LOCKER_TIERS.length, Number(g.lockerLevel) || 1));
  g.unlocked = Array.isArray(g.unlocked) ? g.unlocked.filter(id => !!PINUP_BY_ID[id]) : [];
  for (const id of STARTER_PINUPS) if (!g.unlocked.includes(id)) g.unlocked.push(id);
  g.recentUnlocks = Array.isArray(g.recentUnlocks) ? g.recentUnlocks : [];
  const slotCount = lockerTierFor(g.lockerLevel).slots;
  if (!Array.isArray(g.frames)) g.frames = ['chatjip-n01', 'gemhwang-n01'];
  while (g.frames.length < slotCount) {
    const pick = g.unlocked.find(id => !g.frames.includes(id)) || STARTER_PINUPS[g.frames.length % STARTER_PINUPS.length];
    g.frames.push(meta.baseballOnly ? null : pick);
  }
  g.frames.length = slotCount;
  g.studioBought ??= {};
  g.visitedStadiums ??= {};
  g.visitedWeathers ??= {};
  g.six ??= {bat: 0, pitch: 0};
  g.feats ??= {};
  g.counters ??= {};
  for (const k of ['scoutRumors', 'scoutContacts', 'clubMoves', 'winterDeals', 'postseasons', 'wbcPlayed']) {
    g.counters[k] ??= 0;
  }
  g.romanceUnlocked ??= {};
  return g;
}

function mirrorLoadingPool(unlocked) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LOADING_POOL_KEY, JSON.stringify(unlocked.slice(-48)));
    }
  } catch {}
}

export function loadingPinupPool() {
  try {
    if (typeof localStorage !== 'undefined') {
      const parsed = JSON.parse(localStorage.getItem(LOADING_POOL_KEY) || 'null');
      if (Array.isArray(parsed) && parsed.length) {
        const valid = parsed.filter(id => !!PINUP_BY_ID[id]);
        if (valid.length) return valid;
      }
    }
  } catch {}
  return STARTER_PINUPS;
}

function recordGameFeats(c, report) {
  const p = c.pro, meta = ensureMeta(c), gal = meta.gallery, f = gal.feats;
  if (report.cycle) f.cycle = true;
  if (report.hits >= 4) f.fourHit = true;
  if (report.hits >= 3) f.threeHit = true;
  if (report.hr >= 2) f.multiHr = true;
  if (report.hr >= 3) f.threeHr = true;
  if (report.walkOff) f.walkOff = true;
  if (report.k >= 7) f.sevenK = true;
  if (report.k >= 10) f.tenK = true;
  if (report.noHitStart) f.noHitStart = true;
  if (report.shutoutStart) f.shutoutStart = true;
  if (report.twoWayDom) f.twoWayDom = true;
  if (report.postseason && report.win) f.postseasonWin = true;
  if (p.world.post?.seeds?.flat().includes(p.team)) gal.counters.postseasons = Math.max(gal.counters.postseasons || 0, 1);
  if (c.totals.hits >= 100 && c.totals.k >= 100) f.twoWay100 = true;
}

export function gallerySnapshot(c) {
  const p = c.pro, meta = ensureMeta(c), gal = meta.gallery;
  const season = seasonNumbers(c);
  const awards = meta.awards || [];
  const allGoalsDone = [...(meta.goals || []), ...p.history.flatMap(s => s.goals || [])].filter(g => g.done).length;
  const feats = {
    ...gal.feats,
    allStar: meta.allStar.status === 'active' || meta.allStar.status === 'played' || awards.some(a => a.title === '올스타 선정'),
    allStarMvp: !!meta.allStar.mvp || awards.some(a => a.title === '올스타전 MVP'),
    wbcChamp: meta.wbc.status === 'won' || meta.wbc.history.some(e => e.status === 'won'),
    wsChamp: p.world.champion === p.team || p.history.some(s => s.champion === s.team),
    mvpAward: awards.some(a => a.title === 'MVP'),
    hrTitle: awards.some(a => a.title === '홈런왕'),
    batTitle: awards.some(a => a.title === '타격왕'),
    cyYoung: awards.some(a => a.title === '평균자책점 1위' || a.title === '탈삼진왕'),
    twoWay100: !!gal.feats.twoWay100 || (c.totals.hits >= 100 && c.totals.k >= 100),
  };
  const wbcPlayed = (meta.wbc.stats?.games || 0) + meta.wbc.history.filter(e => e.status !== 'declined').length;
  return {
    baseballOnly: !!meta.baseballOnly,
    visitedStadiums: gal.visitedStadiums,
    visitedWeathers: gal.visitedWeathers,
    six: gal.six,
    feats,
    studioBought: gal.studioBought,
    affinity: meta.affinity,
    season,
    stats: {
      games: p.gamesPlayed || 0,
      hits: c.totals.hits || 0,
      hr: c.totals.hr || 0,
      rbi: c.totals.rbi || 0,
      k: c.totals.k || 0,
      saves: p.saves || 0,
      appearances: p.appearances || 0,
      bestStreak: meta.bestHitStreak || 0,
      scoutRumors: gal.counters.scoutRumors || 0,
      scoutContacts: gal.counters.scoutContacts || 0,
      clubMoves: gal.counters.clubMoves || 0,
      winterDeals: gal.counters.winterDeals || 0,
      sponsors: meta.sponsors.active.length,
      fans: meta.fans || 0,
      fame: meta.fame || 0,
      trust: meta.trust || 0,
      merchSales: meta.merch.totalSales || 0,
      eventsResolved: meta.baseballOnly ? p.workouts || 0 : meta.resolvedEvents.length,
      postseasons: gal.counters.postseasons || 0,
      rivalWins: meta.rivalStats?.wins || 0,
      goalsDone: allGoalsDone,
      upgrades: (p.trainer || 0) + (p.room || 0),
      wbcPlayed,
    },
  };
}

export function syncPinupUnlocks(c, extra = {}) {
  if (!c?.pro) return [];
  const meta = ensureMeta(c), gal = meta.gallery;
  if (extra.stadium) gal.visitedStadiums[extra.stadium] = true;
  if (extra.weather) gal.visitedWeathers[extra.weather] = true;
  if (extra.sixRole && Number.isFinite(extra.sixPoints)) {
    gal.six[extra.sixRole] = Math.max(gal.six[extra.sixRole] || 0, Math.round(extra.sixPoints));
  }
  const snap = gallerySnapshot(c);
  const owned = new Set(gal.unlocked);
  const newly = [];
  for (const card of PINUP_CATALOG) {
    if (owned.has(card.id)) continue;
    if (cardRuleSatisfied(card, snap)) {
      gal.unlocked.push(card.id);
      owned.add(card.id);
      newly.push(card);
      gal.recentUnlocks.unshift({id: card.id, at: Date.now()});
      // Queue full-screen celebratory pin-up event for prestigious SSR feats (respects 1-per-game queue!)
      if (!meta.baseballOnly && card.tier === 'SSR') {
        const cel = dialogues.getPinupCelebrationScene(card);
        queueEvent(
          meta, 'pinup-' + card.id, 'heroine', card.heroine,
          `★ 대기록 화보 획득 · ${card.title}`,
          cel.prompt, cel.choices, 'arrival', 'cheer', false, card.id
        );
      }
    }
  }
  gal.recentUnlocks.length = Math.min(24, gal.recentUnlocks.length);
  if (!meta.baseballOnly) mirrorLoadingPool(gal.unlocked);
  return newly;
}

export function consumeRecentPinupUnlocks(c) {
  if (!c?.pro) return [];
  const gal = ensureMeta(c).gallery;
  const items = gal.recentUnlocks.splice(0, gal.recentUnlocks.length);
  return items.map(it => PINUP_BY_ID[it.id]).filter(Boolean);
}

const SCOUT_RUMOR_LINES = {
  chatjip: ['관중석 뒤쪽 스카우트 포착', '확인했어. 오늘 홈플레이트 뒤쪽 지정석에 타 구단 스카우트 두 명이 앉아 있었어. 네 스윙이랑 릴리스 다 찍어 가더라.', '관중석을 신경 쓰지 않고 내 플레이에 집중한다', '응, 평소대로 치고 던지면 조건은 저쪽에서 먼저 올려서 올 거야.', '스카우트 앞에서 화끈하게 존재감을 보여 준다', '지금 봤어. 다음 경기 구속이랑 타구 속도 기사 크게 나겠네.'],
  gemhwang: ['특종! 스카우트들 눈 돌아갔다!', '야야, 스카우트들이 카메라 들고 너만 쫓아다니던데? [Argon] 이참에 몸값 떡상 가즈아!!', '지금 팀에서 기록부터 더 쌓는다', '흥, 진중한 척은! 근데 그게 또 팬들한테는 멋있어 보이더라~', '인터뷰에서 당당하게 실력을 어필한다', '오케이! 내가 오늘 하이라이트 썸네일 기가 막히게 뽑아 둘게!'],
  claude: ['스카우팅 리포트 유출 감지', '결론부터 말씀드리면, 타 구단 스카우트가 최근 3경기 연속 당신의 타석과 마운드를 기록 중입니다. 이적 시장 평가액이 오르고 있군요.', '데이터를 보완해 약점을 줄인다', '현명합니다. 바깥쪽 낮은 코스 대처만 다듬으면 평가액은 더 오릅니다.', '현재 팀에 대한 애정을 드러낸다', '충성도 지표도 연봉 협상에 유리합니다. 프런트에도 전해 두겠습니다.'],
  grok: ['스카우트? 보란 듯이 쳐 버려', '야, 뒤쪽 VIP석에 딴 팀 스카우트 앉아 있는 거 봤냐? 쫄지 말고 담장 밖으로 날려서 입 다물게 만들어.', '초구부터 강하게 쳐서 각인시킨다', '그래, 그 배짱이지! 스카우트 메모장 찢어지게 쳐 버려.', '쿨하게 평소 리듬을 유지한다', '오, 흔들리지 않네? 그런 여유가 더 비싸게 팔리는 법이지.'],
  deepseek: ['스카우트 노트를 살짝 엿본 날', '어머… 타 구단 스카우트가 당신의 투타 밸런스를 아주 높게 적고 있었어요. 잠깐 참고만 했답니다.', '건강한 몸 상태를 유지하는 데 집중한다', '네, 부상 없는 기록이 가장 값지죠. 어깨 관리는 제가 챙겨 드릴게요.', '더 많은 팬들에게 인상적인 경기를 보여 준다', '멋져요. 다음 등판과 타석도 분명 모두의 시선을 사로잡을 거예요.'],
};

const SCOUT_CONTACT_LINES = {
  chatjip: ['비밀 스카우트 접촉 보고', '확인했어. 다른 구단 단장 측에서 조용히 만날 수 있냐고 연락이 왔어. 연봉과 보직 조건은 내가 먼저 표로 정리해 뒀어.', '제안 조건을 차분히 비교해 본다', '알겠어. 계약 탭에 도착한 제안서랑 비교해서 가장 유리한 쪽으로 골라.', '현재 팀에 남겠다는 뜻을 먼저 전한다', '확인했어. 구단 프런트도 네 의지를 높게 평가할 거야.'],
  gemhwang: ['타 구단 스카우트 비밀 오퍼!', '잠깐! 다른 구단 스카우트가 진짜 엄청난 조건 들고 접촉해 왔대! …설마 나 두고 혼자 이적하려는 건 아니지?', '어디를 가든 젬짱과 함께라고 말한다', '어… 잠깐, 그런 말을 그렇게 훅 던지면 반칙이잖아!! 알았어, 어디든 따라갈게!', '몸값과 스타성을 최대한 끌어올린다', '좋아! 내가 미디어에 살짝 흘려서 역대급 조건 끌어내 볼게!'],
  claude: ['타 구단 스카우트 정밀 협상', '타 구단 스카우트가 비공식 접촉을 요청했습니다. 제시된 연봉 외에 출장 보장 조항과 보너스 구조를 제가 미리 검토했습니다.', '최고 조건을 끌어내는 협상을 맡긴다', '맡겨 주십시오. 계약서 한 줄도 손해 보지 않게 정리하겠습니다.', '팀 잔류를 전제로 연봉 인상을 요구한다', '논리적인 전략입니다. 구단 신뢰도와 협상력 모두 올라갈 겁니다.'],
  grok: ['스카우트 비밀 미팅? 나도 간다', '야, 딴 팀 스카우트가 너 데려가겠다고 수작 부린다더라. 조건 후려치면 내가 바로 엎어 버릴 거니까 걱정 마.', '강한 팀에서 우승할 조건을 본다', '그래, 야구는 이기려고 하는 거지. 우승 전력인지 제대로 따져 봐.', '지금 팀에서 내 힘으로 우승하겠다고 말한다', '…크으, 말 한마디는 진짜 멋있게 하네. 좋아, 끝까지 같이 가자.'],
  deepseek: ['스카우트 접촉과 숨겨진 조항', '타 구단 스카우트가 정중하게 연락을 보내왔어요. 계약서 뒤쪽에 등판 휴식 보장 조항이 빠지지 않게 제가 미리 표시해 뒀어요.', '세심하게 조건을 검토하고 결정한다', '다행이에요. 어떤 선택을 하시든 몸과 마음 다 편한 쪽이 좋으니까요.', '감사의 뜻을 전하고 현재 팀에 집중한다', '따뜻한 결정이네요. 지금 팀 동료들도 정말 든든해할 거예요.'],
};

function checkScoutDrama(c, report, tradeWindow) {
  const p = c.pro, meta = ensureMeta(c), gal = meta.gallery, year = p.world.year;
  const mayFirst = Date.UTC(year, 4, 1) / 86400000;
  const fav = meta.favoriteHeroine || 'chatjip';
  if (!p.world.post && (report.day >= mayFirst || (p.gamesPlayed || 0) >= 20) && !meta.seenEvents['scout-rumor-' + year]) {
    gal.counters.scoutRumors = (gal.counters.scoutRumors || 0) + 1;
    const [title, prompt, c1, r1, c2, r2] = SCOUT_RUMOR_LINES[fav] || SCOUT_RUMOR_LINES.chatjip;
    addNews(c, 'scout-rumor-' + year, report.day, '스카우트', '타 구단 스카우트, ' + p.name + ' 밀착 관전 포착',
      '최근 활약을 지켜보기 위해 복수 구단 스카우트들이 관중석 뒤쪽에 모습을 드러냈다.',
      '6~7월 트레이드 시장을 앞두고 투타 겸업 스타에 대한 시장 관심이 빠르게 달아오르고 있다.',
      ['우리 팀 에이스 절대 못 보낸다 프런트 정신 차려라.', '벌써 스카우트 붙는 거 보니까 올여름 대형 이적 터질 수도?']);
    queueEvent(meta, 'scout-rumor-' + year, 'scout', fav, title, prompt, [
      choice(c1, 'steady', r1, {affinity: 5, trust: 3}),
      choice(c2, 'bold', r2, {affinity: 5, fame: 3, fans: 420}),
    ], 'press', 'signatureA', false, fav + '-sr01');
  }
  if (tradeWindow && !meta.seenEvents['scout-contact-' + year]) {
    gal.counters.scoutContacts = (gal.counters.scoutContacts || 0) + 1;
    const [title, prompt, c1, r1, c2, r2] = SCOUT_CONTACT_LINES[fav] || SCOUT_CONTACT_LINES.chatjip;
    addNews(c, 'scout-contact-' + year, report.day, '이적 루머', '타 구단 단장, ' + p.name + ' 측과 비밀 접촉설',
      '트레이드 마감 시한을 앞두고 타 구단 스카우트 책임자가 파격 조건을 제시했다는 보도가 나왔다.',
      '계약 탭에서 도착한 이적 제안을 비교하거나 현재 구단 잔류를 선택할 수 있다.',
      ['연봉 얼마나 불렀길래 벌써 소문이 돌지?', '어느 팀을 가든 올해 우승 반지 꼭 꼈으면 좋겠다.']);
    queueEvent(meta, 'scout-contact-' + year, 'scout', fav, title, prompt, [
      choice(c1, 'bold', r1, {affinity: 6, fame: 3, bonusUnclaimed: 3500}),
      choice(c2, 'steady', r2, {affinity: 6, trust: 5, fans: 550}),
    ], 'contract', 'signatureB', false, fav + '-sr02');
  }
}

export function checkRomanceFlags(c) {
  if (baseballEdition || c.pro?.meta?.baseballOnly) return false;
  const meta = ensureMeta(c), gal = meta.gallery;
  const snap = gallerySnapshot(c);
  for (const card of PINUP_CATALOG) {
    if (card.tier !== 'LOVE') continue;
    const eventId = 'romance-' + card.id;
    if (gal.romanceUnlocked[card.id] || meta.seenEvents[eventId]) continue;
    if (!cardRuleSatisfied(card, snap)) continue;
    gal.romanceUnlocked[card.id] = true;
    const level = card.rule.level || 1;
    const scene = dialogues.getRomanceScene(card);
    queueEvent(
      meta,
      eventId,
      'romance',
      card.heroine,
      `♥ 연애 플래그 Lv.${level} · ${card.title}`,
      scene.prompt,
      scene.choices,
      'arrival',
      level % 2 ? 'signatureA' : 'signatureB',
      false,
      card.id
    );
  }
}

export function upgradeLocker(c) {
  if (!c?.pro) return {ok: false, reason: '커리어 선수가 필요합니다.'};
  const p = c.pro, meta = ensureMeta(c), gal = meta.gallery;
  const next = nextLockerTier(gal.lockerLevel);
  if (!next) return {ok: false, reason: '이미 최고 등급 로열 VIP 라커룸입니다.'};
  if (p.cash < next.cost) return {ok: false, reason: '자금이 부족합니다. 필요 금액: $' + next.cost.toLocaleString('en-US')};
  ledger(p, -next.cost, '라커룸 업그레이드 · ' + next.name, p.trainedThrough);
  gal.lockerLevel = next.level;
  if (next.bonusCard && PINUP_BY_ID[next.bonusCard]) {
    gal.studioBought[next.bonusCard] = true;
    if (!gal.unlocked.includes(next.bonusCard)) {
      gal.unlocked.push(next.bonusCard);
      gal.recentUnlocks.unshift({id: next.bonusCard, at: Date.now()});
    }
  }
  ensureGalleryState(meta);
  if (!meta.baseballOnly && next.bonusCard && !gal.frames.includes(next.bonusCard)) {
    gal.frames[gal.frames.length - 1] = next.bonusCard;
  }
  meta.fame = bounded(meta.fame + 3);
  meta.fans += 900 * next.level;
  addNews(c, 'locker-up-' + next.level, p.trainedThrough, '클럽하우스', p.name + ', ' + next.name + ' 오픈',
    '개인 클럽하우스를 ' + next.name + ' 등급으로 업그레이드했다.',
    '벽면 화보 전시 액자가 최대 ' + next.slots + '개로 확장되었으며, 인테리어와 조명이 한 단계 격상됐다.',
    ['와 저 라커룸 투어 영상 꼭 올려 줬으면 좋겠다.', '벽에 걸린 화보 액자들 엄청 크고 멋지네!']);
  syncPinupUnlocks(c);
  return {ok: true, tier: next, bonusCard: next.bonusCard ? PINUP_BY_ID[next.bonusCard] : null};
}

export function setLockerFrame(c, slotIndex, cardId) {
  if (!c?.pro) return false;
  const gal = ensureMeta(c).gallery;
  const maxSlots = lockerTierFor(gal.lockerLevel).slots;
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= maxSlots) return false;
  if (cardId !== null && (!gal.unlocked.includes(cardId) || !PINUP_BY_ID[cardId])) return false;
  gal.frames[slotIndex] = cardId;
  return true;
}

export function buyStudioShoot(c, cardId) {
  if (!c?.pro) return {ok: false, reason: '커리어 선수가 필요합니다.'};
  const p = c.pro, meta = ensureMeta(c), gal = meta.gallery;
  const card = PINUP_BY_ID[cardId];
  if (!card || card.rule?.kind !== 'studio') return {ok: false, reason: '촬영 의뢰 대상 화보가 아닙니다.'};
  if (gal.unlocked.includes(card.id)) return {ok: false, reason: '이미 보유 중인 화보입니다.'};
  if (gal.lockerLevel < card.lockerMin) return {ok: false, reason: `라커룸 Lv.${card.lockerMin} 이상에서 촬영할 수 있습니다.`};
  if (p.cash < card.price) return {ok: false, reason: '자금이 부족합니다. 필요 금액: $' + card.price.toLocaleString('en-US')};
  ledger(p, -card.price, '포토 스튜디오 촬영 · ' + card.heroineName, p.trainedThrough);
  gal.studioBought[card.id] = true;
  gal.unlocked.push(card.id);
  gal.recentUnlocks.unshift({id: card.id, at: Date.now()});
  meta.affinity[card.heroine] = bounded((meta.affinity[card.heroine] || 15) + 4);
  if (meta.affinity[card.heroine] > meta.affinity[meta.favoriteHeroine]) meta.favoriteHeroine = card.heroine;
  meta.fans += 400;
  checkRomanceFlags(c);
  syncPinupUnlocks(c);
  return {ok: true, card};
}

export function nextRandomStudioQuote(c, heroineId = null) {
  if (!c?.pro) return {available: false, poolCount: 0, tierCount: 0, regularPrice: 0, price: 0, discountPct: 15, minLockerNeeded: 1};
  const gal = ensureMeta(c).gallery;
  const allUnowned = PINUP_CATALOG.filter(card =>
    card.rule?.kind === 'studio' &&
    !gal.unlocked.includes(card.id) &&
    (!heroineId || card.heroine === heroineId)
  );
  const eligible = allUnowned.filter(card => gal.lockerLevel >= card.lockerMin);
  if (!eligible.length) {
    const nextLv = allUnowned.length ? Math.min(...allUnowned.map(card => card.lockerMin)) : 0;
    return {available: false, poolCount: 0, tierCount: 0, regularPrice: 0, price: 0, discountPct: 15, minLockerNeeded: nextLv};
  }
  const regularPrice = Math.min(...eligible.map(card => card.price));
  const tierPool = eligible.filter(card => card.price === regularPrice);
  const price = Math.round(regularPrice * 0.85 / 500) * 500;
  return {
    available: true,
    poolCount: eligible.length,
    tierCount: tierPool.length,
    regularPrice,
    price,
    discountPct: 15,
    minLockerNeeded: gal.lockerLevel,
    tierPool,
  };
}

export function buyRandomStudioShoot(c, heroineId = null) {
  if (!c?.pro) return {ok: false, reason: '커리어 선수가 필요합니다.'};
  const p = c.pro, meta = ensureMeta(c), gal = meta.gallery;
  const quote = nextRandomStudioQuote(c, heroineId);
  if (!quote.available) {
    return {
      ok: false,
      reason: quote.minLockerNeeded > gal.lockerLevel
        ? `남은 스튜디오 화보는 라커룸 Lv.${quote.minLockerNeeded} 업그레이드 후 촬영할 수 있습니다.`
        : '촬영 가능한 미보유 스튜디오 화보가 모두 해금되었습니다!',
    };
  }
  const pick = quote.tierPool[Math.floor(Math.random() * quote.tierPool.length)];
  const discounted = quote.price;
  if (p.cash < discounted) return {ok: false, reason: '자금이 부족합니다. 필요 금액: $' + discounted.toLocaleString('en-US')};
  ledger(p, -discounted, '포토 스튜디오 랜덤 촬영 · ' + pick.heroineName, p.trainedThrough);
  gal.studioBought[pick.id] = true;
  gal.unlocked.push(pick.id);
  gal.recentUnlocks.unshift({id: pick.id, at: Date.now()});
  meta.affinity[pick.heroine] = bounded((meta.affinity[pick.heroine] || 15) + 4);
  if (meta.affinity[pick.heroine] > meta.affinity[meta.favoriteHeroine]) meta.favoriteHeroine = pick.heroine;
  meta.fans += 450;
  checkRomanceFlags(c);
  syncPinupUnlocks(c);
  return {ok: true, card: pick, price: discounted, regularPrice: quote.regularPrice};
}

const actionStations = [
  'pc_desk', 'wall_tv', 'stats_board',
  'exit_door', 'player_locker', 'heroine_stage', 'gallery_stand',
];

export function markNewsRead(c, articleId) {
  if (!c?.pro) return false;
  const {news} = ensureMeta(c);
  const article = news.find(item => item.id === articleId);
  if (!article || article.read) return false;
  article.read = true;
  return true;
}

export function clubhouseActionCenter(c) {
  const alarms = [], actions = [];
  const badgeByStation = Object.fromEntries(actionStations.map(station => [station, 0]));
  const signableSponsors = [];
  let lockedNextSponsor = null;
  if (!c?.pro) return {alarms, actions, badgeByStation, signableSponsors, lockedNextSponsor};

  const p = c.pro, meta = ensureMeta(c);
  const item = (id, station, priority, title, sub, kind, extra = {}) =>
    ({id, station, priority, title, sub, kind, ...extra});
  const addAlarm = (entry, actionable = false) => {
    alarms.push(entry);
    if (actionable) actions.push(entry);
    badgeByStation[entry.station] += entry.count ?? 1;
  };
  const addAction = entry => {
    actions.push(entry);
    badgeByStation[entry.station]++;
  };

  if (!meta.baseballOnly && catchballEventReady(c)) {
    addAction(item('catchball', 'pc_desk', 2, '지피짱·젬짱 공원 캐치볼 초대', '이벤트 · 파트너 선택 · 투구 능력치·호감도 상승', 'catchball'));
  }

  for (const event of meta.pendingEvents) {
    addAlarm(item(event.id, 'heroine_stage', event.routeLock ? 1 : 2, event.title, event.speakerName, 'storyEvent'),
      !c.game && (!isHeroineStoryEvent(event) || !p.gamesPlayed || meta.lastHeroineEventGame !== p.gamesPlayed));
  }

  const unreadNews = meta.news.filter(article => !article.read);
  if (unreadNews.length) addAlarm(item('news', 'wall_tv', 4, '새 기사', unreadNews[0].headline, 'news',
    {count: unreadNews.length, articleIds: unreadNews.map(article => article.id)}), true);

  const claim = meta.merch.unclaimed + meta.sponsors.unclaimed;
  if (claim > 0) addAlarm(item('incentives', 'wall_tv', 3, '수령할 굿즈·스폰서 수익',
    '$' + claim.toLocaleString('ko-KR'), 'claimIncentives', {amount: claim}), !c.game);

  const unsigned = SPONSOR_CATALOG.filter(sp => !meta.sponsors.active.includes(sp.id));
  const unlocked = sp => meta.fame >= sp.fame && meta.fans >= sp.fans;
  const locked = unsigned.find(sp => !unlocked(sp));
  if (locked) lockedNextSponsor = {
    name: locked.name, needFame: locked.fame, needFans: locked.fans, curFame: meta.fame, curFans: meta.fans,
  };

  if (!c.game) {
    for (const sp of unsigned.filter(unlocked)) {
      signableSponsors.push(sp);
      addAlarm(item('sponsor-' + sp.id, 'wall_tv', 3, sp.name, '스폰서 계약 가능', 'signSponsor', {sponsorId: sp.id}), true);
    }
    for (const offer of offers(c)) {
      addAlarm(item('club-' + offer.team, 'stats_board', 2, clubLabel(offer.team) + ' 계약 제안',
        '연봉 $' + offer.salary.toLocaleString('ko-KR'), 'clubOffer', {offer}), true);
    }
    const day = trainingDay(c);
    if (day != null) addAction(item('today-training', 'pc_desk', 4, '오늘 훈련',
      trainingNames[p.week[weekDay(day)]], 'todayTrain', {day}));

    for (const [kind, levels] of Object.entries(facilities)) {
      const next = levels[p[kind] + 1];
      if (!next || p.cash < next[1]) continue;
      const [title, cost] = next;
      addAction(item('upgrade-' + kind, 'pc_desk', 5, title, '$' + cost.toLocaleString('ko-KR'),
        'buyUpgrade', {upgrade: kind, cost}));
    }
    const locker = nextLockerTier(meta.gallery.lockerLevel);
    if (locker && p.cash >= locker.cost) addAction(item('upgrade-locker', 'player_locker', 5, locker.name,
      '$' + locker.cost.toLocaleString('ko-KR'), 'upgradeLocker', {cost: locker.cost}));

  }
  const next = c.game?.proMatch?.fixture || allStarFixture(c) || wbcFixture(c) ||
    (!pendingRouteLock(c) && upcoming(c)[0]);
  if (next) addAction(item('next-match', 'exit_door', 4, c.game ? '경기 이어서 하기' : '다음 경기 출전',
    next.stage, 'startMatch', {fixture: next}));
  const newCards = meta.gallery.recentUnlocks.length;
  if (newCards) addAlarm(item('pinups', 'gallery_stand', 4, '새 화보', newCards + '장', 'pinups', {count: newCards}), true);
  alarms.sort((a,b) => a.priority - b.priority);
  actions.sort((a,b) => a.priority - b.priority);
  return {alarms, actions, badgeByStation, signableSponsors, lockedNextSponsor};
}
