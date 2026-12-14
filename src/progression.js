export const SUB_STAT_KEYS=['contact','power','eye','clutch','speed','velocity','control','movement','stamina','armHealth'];
export const SUB_STAT_META={
  contact:{name:'컨택'},power:{name:'파워'},eye:{name:'선구안'},clutch:{name:'승부처'},speed:{name:'주루'},
  velocity:{name:'구속'},control:{name:'제구'},movement:{name:'구위'},stamina:{name:'스태미나'},armHealth:{name:'팔 내구력'}
};
export const ROOKIE_BASELINES={contact:38,power:35,eye:36,clutch:34,speed:41,velocity:38,control:36,movement:35,stamina:40,armHealth:37};
export const ROOKIE_BASELINE_AVG=SUB_STAT_KEYS.reduce((sum,key)=>sum+ROOKIE_BASELINES[key],0)/SUB_STAT_KEYS.length;
export const STAT_CAP=96;
export const LEGACY_SKILL_KEYS=['power','contact','velocity','control','movement'];
const bounded=(n,min,max)=>Math.max(min,Math.min(max,n));
const mean=values=>values.reduce((sum,value)=>sum+value,0)/values.length;

export function xpForNextStat(level){
  return 12*1.04**(level-36);
}

function effective(p,key){
  const level=p.stats10[key];
  return level+p.statXp[key]/xpForNextStat(level);
}

function setValue(p,key,value){
  const level=Math.floor(value);
  p.stats10[key]=level;
  p.statXp[key]=(value-level)*xpForNextStat(level);
}

function syncTraining(p){
  p.training=LEGACY_SKILL_KEYS.map(key=>Math.max(0,effective(p,key)-ROOKIE_BASELINES[key]));
  if(p.attrs?.control!==undefined&&p.attrs.control<99)p.attrs.control=p.stats10.control;
}

export function ensureProgression(c,legacySkills=null){
  const p=c?.pro;
  if(!p)return null;
  if(p.stats10&&p.statXp)return p;
  const oldTraining=p.training??[];
  p.stats10={...ROOKIE_BASELINES,...p.stats10};
  p.statXp={...Object.fromEntries(SUB_STAT_KEYS.map(key=>[key,0])),...p.statXp};
  for(const [i,key] of LEGACY_SKILL_KEYS.entries()){
    const baseline=legacySkills?.[i]??ROOKIE_BASELINES[key];
    const value=baseline+(oldTraining[i]||0)+Math.min(14,Math.sqrt(c.growth?.[i]||0)*.46);
    setValue(p,key,bounded(value,ROOKIE_BASELINES[key],STAT_CAP));
  }
  syncTraining(p);
  return p;
}

export function awardStatXp(c,key,amount){
  if(!Object.hasOwn(ROOKIE_BASELINES,key)||!Number.isFinite(amount)||amount<=0)return 0;
  const p=ensureProgression(c);
  if(!p||p.stats10[key]>=STAT_CAP)return 0;
  const before=effective(p,key);
  let bank=p.statXp[key]+amount,level=p.stats10[key];
  while(level<STAT_CAP&&bank>=xpForNextStat(level))bank-=xpForNextStat(level++);
  p.stats10[key]=level;p.statXp[key]=level===STAT_CAP?0:bank;
  syncTraining(p);
  return effective(p,key)-before;
}

export function addDirectStatPoint(c,key,amount=1){
  if(!Object.hasOwn(ROOKIE_BASELINES,key)||!Number.isFinite(amount)||amount<=0)return 0;
  const p=ensureProgression(c);
  if(!p)return 0;
  const before=effective(p,key),after=Math.min(STAT_CAP,before+amount);
  setValue(p,key,after);
  syncTraining(p);
  return after-before;
}

export function statEffectiveValue(c,key){
  const p=ensureProgression(c);
  return p?effective(p,key):ROOKIE_BASELINES[key];
}

export function mappedFiveSkills(c){
  const p=ensureProgression(c);
  return LEGACY_SKILL_KEYS.map(key=>p?effective(p,key):ROOKIE_BASELINES[key]);
}

export function progressionSummary(c){
  const p=ensureProgression(c);
  const stats=Object.fromEntries(SUB_STAT_KEYS.map(key=>[key,p?effective(p,key):ROOKIE_BASELINES[key]]));
  const ovr=mean(Object.values(stats));
  return {ovr,growthPct:100*(ovr-ROOKIE_BASELINE_AVG)/(STAT_CAP-ROOKIE_BASELINE_AVG),stats,statXp:{...p?.statXp}};
}

export function pitchingWorkloadLimits(c,duty=c?.pro?.duty??'starter'){
  const stamina=statEffectiveValue(c,'stamina'),armHealth=statEffectiveValue(c,'armHealth');
  const gained=Math.max(0,stamina-ROOKIE_BASELINES.stamina);
  const pitchCap=Math.round((duty==='starter'?90:duty==='middle'?39:25)+gained*(duty==='starter'?.38:.14));
  const inningCap=duty==='starter'?6+Math.floor(gained/20):duty==='middle'?2:1;
  return {pitchCap,inningCap,stamina:bounded(96+.14*gained-.40*(c?.pro?.arm||0),60,100),
    armStrain:bounded((c?.pro?.arm||0)*.45,0,100),staminaScale:1-gained*.004,
    strainScale:1-(armHealth-ROOKIE_BASELINES.armHealth)*.004};
}

const workoutXp=[
  {power:10,contact:2,speed:5,clutch:2},
  {contact:7,eye:7,clutch:4,speed:2},
  {velocity:9,stamina:5,armHealth:3,power:2},
  {control:9,movement:2,eye:3,clutch:4},
  {movement:9,control:3,velocity:2,armHealth:3},
  {armHealth:5,stamina:5,speed:4},
  {movement:6,control:4,eye:2,armHealth:2}
];

export function applyWorkoutProgression(c,workout,quality=1){
  let gain=0;
  for(const [key,xp] of Object.entries(workoutXp[workout]??{}))gain+=awardStatXp(c,key,xp*quality*.90);
  return gain;
}
