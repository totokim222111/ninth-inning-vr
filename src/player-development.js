// Physical ratings are shared by live play, the coach's assessment and reports.
// All reference readings use the same input across players, without perks,
// placement error, dynamic fatigue, zone bonuses or launch assists.
import {progressionSummary,ROOKIE_BASELINES,SUB_STAT_KEYS,STAT_CAP} from './progression.js';
import {impact,makeBall,calibratedSpeed,v,clamp,pitchTypes} from './physics.js';

export const DEVELOPMENT_STAGES=[
  [37,'신인'],[45,'주전 경쟁'],[55,'주전'],[65,'팀의 핵심'],[75,'리그 정상급'],[85,'슈퍼스타'],[92,'전설']
];
export function developmentStage(ovr){
  const i=Math.max(0,DEVELOPMENT_STAGES.findLastIndex(([start])=>ovr>=start));
  const [start,title]=DEVELOPMENT_STAGES[i], [goal,next]=DEVELOPMENT_STAGES[i+1]||[STAT_CAP,'최고 능력치'];
  return {i,title,goal,next,pct:clamp((ovr-start)/(goal-start),0,1)};
}
const ability=(x,key)=>clamp((x-ROOKIE_BASELINES[key])/(STAT_CAP-ROOKIE_BASELINES[key]),-.1,1);
export function developmentFactors(stats){
  const power=ability(stats.power,'power'),contact=ability(stats.contact,'contact');
  const speed=ability(stats.velocity,'velocity'),control=ability(stats.control,'control');
  const eye=ability(stats.eye,'eye'),clutch=ability(stats.clutch,'clutch');
  return {
    swingGain:.941+.132*power,swingPower:.928+.195*power,
    batMargin:28+12.5*contact,batTiming:78+37*contact+6*eye,
    throwGain:.960+.086*speed,throwPower:.976+.067*speed,
    pitchAssist:.738+.232*control,
    // The batter's first step takes .23 s in field-play. Subsequent turns
    // are shorter. Other baserunners and the opposition keep their own pace.
    firstBaseTime:4.41-.56*ability(stats.speed,'speed'),
    readChance:.035+.445*eye,clutchBoost:.012+.075*clutch,
  };
}
export function referenceReadings(stats){
  const f=developmentFactors(stats);
  const velocity=calibratedSpeed(10,f.throwGain,f.throwPower,Math.floor(stats.velocity),true);
  const p=v(0,.87,-.40);
  const drive=impact(makeBall(p,v(0,0,37.5),v()),{velocity:v(0,0,-8.4),t:.76,p,normal:v(0,0,-1)},
    f.swingGain,f.swingPower,Math.floor(stats.power),true);
  return {fastball:velocity*3.6*pitchTypes.fast.mph/91,exit:drive.exit*3.6,
    sprint:f.firstBaseTime,timing:f.batTiming,readChance:f.readChance};
}
export const ROOKIE_READINGS=referenceReadings(ROOKIE_BASELINES);
export function growthSnapshot(c){
  const {ovr,stats}=progressionSummary(c);
  return {ovr,stats};
}
export function compareGrowth(before,after){
  const changes=SUB_STAT_KEYS.map(key=>({key,value:after.stats[key],gain:after.stats[key]-before.stats[key]}))
    .filter(row=>row.gain>1e-6).sort((a,b)=>b.gain-a.gain);
  const old=developmentStage(before.ovr),stage=developmentStage(after.ovr);
  const readings=referenceReadings(after.stats),base=referenceReadings(before.stats);
  return {ovr:after.ovr,delta:after.ovr-before.ovr,stage:stage.title,
    promoted:stage.i>old.i,changes:changes.slice(0,3),
    readings,improvement:{fastball:readings.fastball-base.fastball,exit:readings.exit-base.exit,sprint:base.sprint-readings.sprint}};
}
// Per-pitch probabilities. Contact & eyesight sustain the PA. A quick
// runner turns borderline grounders into singles. Power affects how far
// fair contact travels, independent of the chance of making contact.
export function simulatedCall(stats,pitching,risp,n,q){
  const z=k=>ability(stats[k],k);
  const clutch=risp?z('clutch'):0;
  const command=z('control'),movement=z('movement'),velocity=z('velocity');
  const balls=pitching?.367-.061*command:.333+.038*z('eye');
  const strikes=pitching?.256+.029*movement+.017*velocity:.305-.049*z('contact')-.02*z('eye')-.012*clutch;
  if(n<balls)return 'ball';
  if(n<balls+strikes)return 'strike';
  if(n<balls+strikes+.156)return 'foul';
  const hit=pitching?.393-.075*movement-.034*command-.020*velocity:
    .275+.092*z('contact')+.030*z('speed')+.022*z('eye')+.024*clutch;
  const homer=pitching?.157-.053*movement-.032*velocity:.077+.129*z('power')+.018*clutch;
  if(q<hit){
    const r=q/hit;
    if(r>1-homer)return 'home';
    if(r>1-homer-(pitching?.017:.009+.019*z('speed')))return 'triple';
    return r<(pitching?.63:.698-.17*z('power'))?'single':'double';
  }
  return q<.7?'ground':'fly';
}
