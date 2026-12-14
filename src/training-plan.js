import {weekDay,upcoming} from './season.js';
import {applyWorkoutProgression,progressionSummary} from './progression.js';
import {advancePitchLearning} from './pitches.js';
import {growthSnapshot,compareGrowth} from './player-development.js';

export const trainingNames=['타구 파워','배럴 컨택','구속','제구','변화구','회복','구종 훈련'];
export const routineNames={balance:'균형',bat:'타격 집중',arm:'투구 집중',learn:'구종 습득',rest:'회복 우선'};
export const routines={
  balance:[1,3,5,0,2,4,5],bat:[1,0,5,1,3,0,5],arm:[2,3,5,2,4,3,5],
  learn:[6,3,5,6,1,4,5],rest:[5,1,5,3,5,0,5]
};
const validTask=n=>Number.isInteger(n)&&n>=0&&n<trainingNames.length;
const validWeek=w=>Array.isArray(w)&&w.length===7&&w.every(validTask);
const sameWeek=(a,b)=>a.every((n,i)=>n===b?.[i]);
export const trainingDays=['월','화','수','목','금','토','일'];
export const trainingQuality=p=>1+p.trainer*.30+p.room*.24+p.trainer*p.room*.035;
export function routineKey(p){
  return Object.keys(routines).find(id=>sameWeek(routines[id],p.week))||'custom';
}
export function trainingAdvice(c){
  const p=c.pro,{stats:s}=progressionSummary(c);
  const hit=(s.contact+s.power+s.eye)/3,pit=(s.control+s.velocity+s.movement)/3;
  if(p.arm>=55)return {id:'rest',reason:'어깨 피로가 높아 다음 등판 전 회복이 필요합니다.'};
  if(p.arsenal?.learning)return {id:'learn',reason:'배우는 구종에 주 2회 집중 훈련을 배정합니다.'};
  if(pit-hit>2.5)return {id:'bat',reason:'투구에 비해 타격 성장이 느려 컨택과 파워에 집중합니다.'};
  if(hit-pit>2.5||p.duty==='starter'&&s.stamina+2<s.contact)
    return {id:'arm',reason:'구속과 제구를 높이고 등판을 준비합니다.'};
  return {id:'balance',reason:'타격과 투구를 나눠 훈련하고 이틀은 회복합니다.'};
}
function snapshot(p){return {week:[...p.week],autoRest:!!p.autoRest};}
function edit(c,next){
  if(!c?.pro||c.game||!validWeek(next?.week))return false;
  const p=c.pro;
  if(sameWeek(p.week,next.week)&&!!p.autoRest===!!next.autoRest)return true;
  p.previousRoutine=snapshot(p);
  p.week=next.week.slice();p.autoRest=!!next.autoRest;
  return true;
}
export function applyRoutine(c,id){
  const p=c?.pro;
  if(!p||c.game)return false;
  if(id==='undo'){
    const old=p.previousRoutine;
    if(!edit(c,old))return false;
    p.previousRoutine=null;return true;
  }
  if(id==='save'){p.savedRoutine=snapshot(p);return true;}
  if(id==='load')return edit(c,p.savedRoutine);
  if(id==='autoRest')return edit(c,{week:p.week,autoRest:!p.autoRest});
  const recommended=id==='coach';
  const key=recommended?trainingAdvice(c).id:id;
  if(!Object.hasOwn(routines,key)||key==='learn'&&!p.arsenal?.learning)return false;
  return edit(c,{week:routines[key],autoRest:recommended||p.autoRest});
}
export function setWorkout(c,weekday,activity){
  if(!c?.pro||c.game||!Number.isInteger(weekday)||weekday<0||weekday>6||!validTask(activity))return false;
  const next=snapshot(c.pro);
  next.week[weekday]=activity;
  return edit(c,next);
}
export function resolveWorkout(p,day){
  const planned=p.week[weekDay(day)];
  const rest=!!p.autoRest&&p.arm>=48&&planned!==5;
  // If a new pitch finishes early, the rest of its sessions still improve movement.
  const task=rest?5:planned===6&&!p.arsenal?.learning?4:planned;
  return {day,planned,task,rest};
}
// The projection and the live game deliberately share the same daily accrual.
// The projection has a private copy of the skills, XP and pitch inventory.
export function runWorkout(c,day){
  const p=c.pro,slot=resolveWorkout(p,day),{task}=slot;
  const before=growthSnapshot(c),armBefore=p.arm;
  const health=Math.max(0,(before.stats.armHealth-37)/59);
  p.arm=Math.max(0,p.arm-(task===5?20:12)*(1+.14*health));
  const quality=trainingQuality(p)*(p.arm>47?.7:1);
  const gain=applyWorkoutProgression(c,task,quality);
  const learned=task===6||task===4?advancePitchLearning(c,24*quality*(task===6?1:.35)):null;
  if(task!==5){
    p.workouts++;
    if(task===2||task===4||task===6)p.arm=Math.min(100,p.arm+2.4);
  }
  const after=growthSnapshot(c);
  p.trainedThrough=day;
  const result={...slot,gain,armBefore,armAfter:p.arm,progress:compareGrowth(before,after)};
  if(learned)result.learned=learned;
  p.lastTraining=result;
  return result;
}
export function forecastWeek(c){
  const p=c.pro,before=growthSnapshot(c);
  const shadow={pro:{...p,stats10:{...p.stats10},statXp:{...p.statXp},
    attrs:{...p.attrs},arsenal:structuredClone(p.arsenal)}};
  const games=new Map(upcoming(c,8).map(f=>[f.day,f]));
  const days=[];
  for(let i=1;i<=7;i++){
    const day=p.trainedThrough+i;
    const res=runWorkout(shadow,day);
    days.push({...res,weekday:weekDay(day),fixture:games.get(day)??null});
  }
  const growth=compareGrowth(before,growthSnapshot(shadow));
  return {days,growth,arm:shadow.pro.arm,arsenal:shadow.pro.arsenal};
}
