import {PLATE,RADIUS,STEP,v,clamp,makeBall,advance,atPlane,zoneTouch,pitchTypes} from './physics.js';
import {batterPaSummary} from './pa-history.js';

export const sectorNames=['좌익','중견','우익'];
export const roundLength=6;
export const targetRadius=56;
const centerZ=-.2159;
const choose=(items,rng)=>items[Math.floor(rng()*items.length)];
function shuffle(items,rng){
  const deck=items.slice();
  for(let i=deck.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];}
  return deck;
}
export function newRound(best=0,rng=Math.random){
  // Four hittable pitches and two chase pitches per card. Shuffle the tasks and
  // pitches independently so the highlighted field never reveals a ball.
  return {played:0,points:0,streak:0,best,previousBest:best,
    maxExit:0,maxDistance:0,maxPitch:0,barrels:0,homers:0,exactCalls:0,
    sectors:shuffle([0,0,1,1,2,2],rng),
    pitches:shuffle(['fast','fast','slider','change','curve','slider'],rng),
    strikes:shuffle([true,true,true,true,false,false],rng),
    calls:shuffle([['fast',true,true],['fast',false,true],['slider',false,false],
      ['change',true,false],['curve',false,false],['change',false,true]],rng)};
}
export function clutchLevel(g,role){
  if(!g||g.done)return {level:0,label:''};
  const risp=!!(g.bases?.[1]||g.bases?.[2]);
  const ownSide=g.proMatch?g.proMatch.ownSide:1;
  const diff=(g.home-g.away)*(ownSide===1?1:-1);
  if(role==='pitch'&&g.inning>=9&&diff>=1&&diff<=3)return {level:1,label:'세이브 승부처'};
  if(g.bases?.length===3&&g.bases.every(Boolean))return {level:g.outs===2?.96:.84,label:'만루 승부처'};
  if(risp&&(g.outs===2||(g.balls===3&&g.strikes===2)))return {level:.9,label:'득점권 승부처'};
  if(g.balls===3&&g.strikes===2)return {level:.75,label:'풀카운트'};
  if(g.inning>=9&&Math.abs(diff)<=1)return {level:.65,label:'9회 접전'};
  if(risp)return {level:.55,label:'득점권'};
  return {level:0,label:''};
}
const challenges=[
  {id:'safe',label:'출루',detail:'안타·볼넷으로 출루',xp:2,perkId:'two_strike'},
  {id:'normal',label:'안타·타점',detail:'안타를 치거나 타점 올리기',xp:4,perkId:'clutch_risp'},
  {id:'bold',label:'장타·2타점',detail:'장타를 치거나 2타점 이상',xp:7,perkId:'late_clutch'}
];
export function atBatChallenges(g,round=null){
  return !round&&clutchLevel(g,'bat').level>=.55?challenges:[];
}
export function challengeWon(choiceId,result){
  if(!result?.completed)return false;
  const hitBases=result.hitBases||({single:1,double:2,triple:3,home:4}[result.kind]??0);
  const rbi=result.rbi??result.runs??0;
  if(choiceId==='safe')return hitBases>0||result.kind==='walk';
  if(choiceId==='normal')return hitBases>0||rbi>=1;
  return choiceId==='bold'&&(hitBases>=2||rbi>=2);
}
export function sectorForVelocity(velocity){
  const angle=Math.atan2(velocity.x,-velocity.z)*180/Math.PI;
  if(Math.abs(angle)>45.5)return null;
  return angle < -15?0:angle>15?2:1;
}
export function outfieldSector(prev,p){
  if(p.x*p.x+p.z*p.z<targetRadius*targetRadius)return null;
  const old=Math.hypot(prev.x,prev.z);
  if(old>=targetRadius)return null;
  const f=clamp((targetRadius-old)/(Math.hypot(p.x,p.z)-old),0,1);
  return sectorForVelocity({x:prev.x+(p.x-prev.x)*f,z:prev.z+(p.z-prev.z)*f});
}
// This follows the same fixed steps and plate volume as the umpire. It allows a
// review of an intercepted pitch without ever revealing its destination before contact.
export function readPitch(ball){
  const copy=makeBall(ball.p,ball.vel,ball.spin,ball.meta);
  let mark=null,front=null,zone=false;
  while(copy.time<2.4&&copy.vel.z>.1&&copy.p.z<PLATE.back+RADIUS){
    const prev={...copy.p};advance(copy,STEP);
    if(copy.p.y<=RADIUS&&copy.vel.y<0)break;
    zone||=zoneTouch(prev,copy.p);
    mark??=atPlane(prev,copy.p,centerZ);
    if(!front&&prev.z<=-.41&&copy.p.z>=-.41){
      front=atPlane(prev,copy.p,-.41);
      if(front)front.time=copy.time-STEP+STEP*(-.41-prev.z)/(copy.p.z-prev.z);
    }
  }
  return {mark,zone,front};
}
export function swingAtFront(prev,now,time,dt,front){
  if(!front)return null;
  const barrelZ=pose=>pose.grip.z+(pose.tip.z-pose.grip.z)*.76;
  const before=barrelZ(prev),after=barrelZ(now);
  if(before<-.41||after>-.41||before-after<2*dt)return null;
  const f=(before+.41)/(before-after);
  return Math.round((time-dt+dt*f-front.time)*1000);
}
export function plateHistory(g,role){
  const id=[g.inning,g.half,g.plateApps,role].join('/');
  if(g.duel?.id!==id)g.duel={id,entries:[]};
  return g.duel.entries;
}
export function catcherCall(g,hand,entries,round,availablePitches=null){
  const inside=hand==='left'?1:-1,last=entries.at(-1);
  let type,near,high;
  if(round){[type,near,high]=round.calls[round.played];}
  else if(!last){const slot=g.line[g.half==='bottom'?1:0];type=g.balls>=2?'fast':slot%3===1?'change':'fast';near=slot%2===1;high=type==='fast';}
  else{
    near=last.mark?last.mark.x*inside<=0:g.balls%2===1;
    high=last.mark?last.mark.y<.805:false;
    type=g.balls>=3?'fast':g.strikes===2?(last.type==='slider'?'change':'slider'):
      last.type==='fast'?(high?'fast':'change'):'fast';
    if(type==='slider'||type==='change')high=false;
  }
  if(availablePitches?.length&&!availablePitches.includes(type)){
    type=availablePitches.find(id=>id!=='fast'&&id!==last?.type)??availablePitches.find(id=>id!=='fast')??availablePitches[0];
    if(type==='fast')high=g.strikes!==2;
  }
  // Regular-game two-strike breaking balls can finish just off the plate.
  const chase=!round&&g.strikes===2&&g.balls<3&&type!=='fast';
  return {type,x:inside*(near?1:-1)*(chase?.275:.145),y:high?.985:.635,
    label:(near?'몸쪽':'바깥쪽')+' '+(high?'높게':'낮게')};
}
function opponentPitchMix(g,last){
  if(g.proMatch?.rival&&g.strikes===2)
    return last?.type==='slider'?['curve','curve','slider','change','fast']:['slider','slider','curve','change','fast'];
  if(g.balls>g.strikes)return ['fast','fast','fast','change','slider'];
  if(g.strikes===2)return last?.type==='fast'?['slider','curve','change','fast']:['fast','fast','slider','curve'];
  return last?.type==='fast'?['slider','change','fast','curve']:['fast','fast','fast','slider','change'];
}
export function pitchTendency(g,entries){
  const mix=opponentPitchMix(g,entries.at(-1));
  const fast=mix.filter(type=>type==='fast').length;
  if(fast>mix.length/2)return '직구 비중 높음';
  if(fast*2<mix.length)return '변화구 비중 높음';
  return '직구와 변화구를 섞는 중';
}
export function opponentPitch(g,hand,entries,round,rng=Math.random){
  const last=entries.at(-1),side=hand==='left'?1:-1,rival=!round&&!!g.proMatch?.rival;
  const strike=round?round.strikes[round.played]:rng()<(g.balls===3?.85:g.balls>g.strikes?.76:g.strikes===2?.46:.69);
  const type=round?round.pitches[round.played]:choose(opponentPitchMix(g,last),rng);
  // Change eye level or cross the plate after showing a hitter a pitch.
  const changeSide=last?.mark&&rng()<.68;
  const sign=changeSide?Math.sign(-last.mark.x)||side:rng()<.5?side:-side;
  let x=sign*(.035+rng()*.138),y=.635+rng()*.335;
  if(last?.mark&&rng()<.60)y=last.mark.y>.805?.63+rng()*.115:.89+rng()*.105;
  if(rival&&strike){
    x=sign*(.151+rng()*.055);
    y=y>.805?1.02+rng()*.105:.51+rng()*.12;
  }else if(!strike){
    if(type==='curve'||type==='change'&&rng()<.62)y=.29+rng()*.11;
    else if(type==='fast'&&rng()<.48)y=1.21+rng()*.10;
    else x=sign*(.32+rng()*.12);
    if(rival){
      if(Math.abs(x)>.30)x=sign*(.265+rng()*.052);
      else y=y<.5?.395+rng()*.055:1.19+rng()*.06;
    }
  }
  return {type,target:v(x,y,centerZ)};
}
export function familiarity(entries,type,plate){
  let n=0;
  for(const previous of entries.slice(-2))
    if(previous.type===type&&previous.mark&&Math.hypot(previous.mark.x-plate.x,previous.mark.y-plate.y)<.20)n++;
  return n;
}
const situations={
  third:'3루 주자 불러들이기',rbi:'득점권 주자 불러들이기',advance:'1루 주자 진루시키기',
  reach:'3볼에서 안타 또는 볼넷',protect:'2스트라이크에서 안타 또는 볼넷'
};
export function battingSituation(g){
  if(g.bases[2]&&g.outs<2)return 'third';
  if(g.bases[1]||g.bases[2])return 'rbi';
  if(g.balls===3)return 'reach';
  if(g.strikes===2)return 'protect';
  if(g.bases[0]&&g.outs<2)return 'advance';
  return null;
}
export function situationWon(task,result){
  if(!task||!result.completed)return false;
  if(task==='third')return result.runs>0&&result.moves.some(([from,to])=>from===2&&to===3);
  if(task==='rbi')return (result.rbi??result.runs)>0;
  if(task==='advance')return result.kind!=='doublePlay'&&result.moves.some(([from,to])=>from===0&&to>0);
  return result.kind==='walk'||result.hitBases>0;
}
function location(mark,hand){
  if(!mark)return '홈 통과 전';
  const where=mark.x*(hand==='left'?1:-1);
  return (mark.y>1.10?'높은 ':mark.y<.51?'낮은 ':'')+(Math.abs(mark.x)<.095?'가운데':where>0?'몸쪽':'바깥쪽');
}
export function judgePitch({role,type,mark,zone,swung,call,sector,reachedSector,target,requestedSector,hand,projected=false,timingMs}){
  const fair=!['foul','foulCatch','ball','strike'].includes(call);
  let note,base=0,success=false,distance=null;
  if(role==='bat'){
    if(fair){
      note=(sector==null?'페어 타구':sectorNames[sector]+' 방향 타구');
      const onTarget=reachedSector!=null&&reachedSector===requestedSector;
      base=(zone?100:60)+(onTarget?100:0);success=zone||onTarget;
      if(onTarget)note='목표 적중 · '+note;
    }else if(call==='foul'||call==='foulCatch'){
      note=call==='foulCatch'?'파울 플라이 아웃':zone?'존 안 파울':'볼에 배트 접촉';
      if(call==='foul'&&Number.isFinite(timingMs)&&Math.abs(timingMs)>=20)note+=' · '+Math.abs(timingMs)+' ms '+(timingMs<0?'빠름':'늦음');
      base=zone?40:0;
    }
    else if(!swung&& !zone){note='잘 골랐습니다';success=true;base=100;}
    else if(!swung){note='존 안 공을 보냈습니다';}
    else{
      note=zone?'존 안 헛스윙':'존 밖 공에 헛스윙';
      if(zone&&Number.isFinite(timingMs)&&Math.abs(timingMs)>=25)note+=' · '+Math.abs(timingMs)+' ms '+(timingMs<0?'빠름':'늦음');
    }
  }else{
    distance=mark&&target?Math.hypot(mark.x-target.x,mark.y-target.y):null;
    const exact=distance!==null&&distance<=.12,close=distance!==null&&distance<=.23,match=target?.type===type;
    note=exact?'요구 코스 적중':close?'요구 코스 근접':distance===null?'홈까지 닿지 않음':'요구 코스 벗어남';
    base=exact?100:close?50:0;success=close;
    if(close&&match){base+=50;note+=' · 구종 일치';}
  }
  return {type,mark:mark?{x:mark.x,y:mark.y}:null,zone,swung,projected,requested:target||null,
    note,location:location(mark,hand),distance,base,success};
}
export function logPitch(entries,entry){
  entry.number=(entries.at(-1)?.number||0)+1;
  entries.push(entry);if(entries.length>3)entries.shift();
}
export function award(round,entry){
  round.played++;round.streak=entry.success?round.streak+1:0;
  entry.multiplier=round.streak>=3?2:1;
  entry.points=entry.base*entry.multiplier;round.points+=entry.points;
}
export function pitchingLoad(g){
  const m=g?.proMatch;
  return m?{stamina:m.stamina,armStrain:m.armStrain,pitches:m.pitches,pitchCap:m.pitchCap,
    inningCap:m.inningCap,finished:m.finished,pulledReason:m.pulledReason??null,label:m.pulledReason?'강제 교체':null}:null;
}

export function duelBoard(s){
  const r=s.round,last=s.history?.at(-1),done=s.phase==='final',pitch=s.role==='pitch';
  const between=['ready','regroup','held','delivery','lead','windup','pitch'].includes(s.phase);
  const target=pitch&&between?s.call:null;
  let goal='';
  if(target)goal='포수 사인 · '+pitchTypes[target.type].name+' / '+target.label;
  else if(r&&!pitch&&!done&&between)goal=sectorNames[s.sector]+' 방향 타격 · 볼은 골라내세요';
  else if(r&&!pitch&&s.phase==='flight'&&s.metrics.reachedSector===s.sector)goal=sectorNames[s.sector]+' 표식 통과';
  else if(!r&&!pitch&&s.situation&&between)goal='타석 목표 · '+situations[s.situation];
  else if(!r&&last?.teamPlay)goal=situations[last.teamPlay]+' 성공 · +2 XP';
  const review=last?[pitchTypes[last.type].name,last.projected?'예상 '+last.location:last.location,last.note,
    last.distance!=null?'오차 '+Math.round(last.distance*100)+' cm':''].filter(Boolean).join(' · '):'';
  const clutch=!r&&s.g&&!done?clutchLevel(s.g,s.role):{level:0,label:''};
  const challenge=s.challenge;
  const side=s.batter?.side??(s.g?.half==='top'?0:1);
  const paSummary=!r&&s.g?batterPaSummary(s.g,side,s.batter?.slot??s.g.line[side]):null;
  return {goal,review,target,entries:s.history||[],role:s.role,clutch,
    paSummary,pitchingLoad:pitchingLoad(s.g),
    batteryStreak:s.batteryStreak||0,lastSignEffect:s.lastSignEffect?{...s.lastSignEffect}:null,zone:s.zone?.snapshot?.()||null,
    activePerks:done?[]:s.activePerks||[],challenge:!done&&challenge?{
      id:challenge.id,options:challenge.options,chosen:challenge.chosen,resolved:challenge.resolved,won:challenge.won
    }:null,
    bet:done?null:s.g?.proMatch?.bet||null,rival:s.g?.proMatch?.rival||null,pitchHint:between?s.pitchHint:null,
    round:r?{played:r.played,total:roundLength,points:r.points,streak:r.streak,best:r.best,
      maxExit:Math.round(r.maxExit||0),maxDistance:Math.round(r.maxDistance||0),maxPitch:Math.round(r.maxPitch||0),
      barrels:r.barrels||0,homers:r.homers||0,exactCalls:r.exactCalls||0,
      number:Math.min(roundLength,r.played+(between||s.phase==='flight'?1:0)),last:last?.points??null,
      multiplier:last?.multiplier||1,done}:null};
}
