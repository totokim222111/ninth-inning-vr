export const PITCH_BRANCHES=[
  {id:'fastball',name:'직구 계통'}, {id:'breaking',name:'브레이킹 계통'},
  {id:'offspeed',name:'오프스피드 계통'}, {id:'trick',name:'트릭·너클 계통'}
];

function pitch(id,name,shortName,en,branch,tier,mph,rpm,[x,y,z],color,breakHint,breakLabel,staminaCost,strainCost,prereq,learnXp,desc,special={}){
  return {id,name,shortName,en,branch,tier,mph,rpm,axis:{x,y,z},color,breakHint,breakLabel,staminaCost,strainCost,prereq,learnXp,desc,special};
}

// Keep the original four in keyboard-shortcut order. Branch and tier define the tree.
export const PITCH_CATALOG={
  fast:pitch('fast','포심','포심','4-Seam','fastball',1,91,2300,[-.97,.17,.12],'#f9bd58',[-.10,.40],'백스핀',1.05,.72,[],0,'백스핀으로 낙폭을 줄이는 기본 직구.'),
  slider:pitch('slider','슬라이더','슬라이더','Slider','breaking',1,82,2400,[.21,-.52,.82],'#ff936f',[.58,-.23],'글러브 쪽',1.18,1.18,['fast'],95,'글러브 쪽으로 밀리며 낮아지는 변화구.'),
  curve:pitch('curve','커브','커브','Curveball','breaking',1,75,2590,[.90,-.25,.35],'#86d4ce',[.30,-.85],'큰 낙폭',1.05,.95,['fast'],95,'탑스핀으로 큰 포물선을 그리며 떨어지는 공.'),
  change:pitch('change','서클 체인지업','체인지업','Circle Changeup','offspeed',1,80,1510,[-.46,.77,.44],'#bdace5',[-.55,-.26],'팔 쪽 페이드',.88,.58,['fast'],95,'직구와 비슷한 팔 동작으로 타이밍을 뺏고 팔 쪽으로 흐르는 공.'),
  twoSeam:pitch('twoSeam','투심','투심','Two-Seam','fastball',2,90,2150,[-.74,.62,.25],'#f59f4d',[-.52,.12],'팔 쪽 무브먼트',1,.70,['fast'],100,'포심보다 팔 쪽 움직임이 크고 낮게 들어오는 직구.'),
  cutter:pitch('cutter','커터','커터','Cutter','fastball',2,88,2420,[-.55,-.62,.56],'#ffd670',[.55,.16],'글러브 쪽 커트',1.12,.92,['fast'],115,'직구 구속을 유지하며 글러브 쪽으로 잘리는 공.'),
  shuuto:pitch('shuuto','슈트볼','슈트볼','Shuuto','fastball',3,87,2280,[-.34,.89,.30],'#ff8a5b',[-.83,-.22],'강한 팔 쪽 무브먼트',1.25,1.32,['twoSeam'],155,'투심보다 크게 팔 쪽으로 흐르는 구종.'),
  rising:pitch('rising','라이징 패스트볼','라이징','Rising Fastball','fastball',3,94,2780,[-.99,.08,.08],'#ffe87c',[-.05,.74],'낮은 유도 낙폭',1.55,1.62,['fast','cutter'],210,'강한 백스핀으로 포심보다 덜 떨어져 떠오르는 듯 보이는 직구.'),
  slurve:pitch('slurve','슬러브','슬러브','Slurve','breaking',2,79,2620,[.62,-.58,.52],'#6ec5e9',[.66,-.65],'대각선 브레이크',1.24,1.28,['slider','curve'],155,'슬라이더의 횡이동과 커브의 낙폭이 섞인 변화구.'),
  powerCurve:pitch('powerCurve','파워 커브','파워 커브','Power Curve','breaking',2,80,2820,[.94,-.20,.27],'#53b8d4',[.23,-.95],'빠른 수직 브레이크',1.32,1.42,['curve'],165,'높은 회전과 구속으로 가파르게 떨어지는 커브.'),
  gyro:pitch('gyro','자이로볼','자이로','Gyroball','breaking',3,86,2700,[.08,-.14,.98],'#ff6f91',[.14,-.28],'자이로 회전',1.50,1.72,['slider','cutter'],225,'총알처럼 회전축이 진행 방향과 나란해 횡 변화가 작은 공.'),
  splitter:pitch('splitter','스플리터','스플리터','Splitter','offspeed',2,85,1220,[.68,.14,.72],'#9c92f0',[-.12,-.62],'낮은 회전과 낙폭',1.28,1.46,['change'],150,'직구처럼 출발해 낮은 회전으로 가라앉는 공.'),
  fork:pitch('fork','포크볼','포크볼','Forkball','offspeed',3,81,920,[.84,.08,.53],'#7f78e8',[-.06,-.80],'깊은 수직 낙폭',1.38,1.66,['splitter'],195,'손가락 사이에 깊게 끼워 스플리터보다 느리고 깊게 떨어지는 공.'),
  screwball:pitch('screwball','스크루볼','스크루볼','Screwball','offspeed',3,77,2320,[.54,.76,-.36],'#d48cff',[-.78,-.66],'팔 쪽 역회전',1.36,1.78,['change','shuuto'],215,'커브와 반대 방향인 팔 쪽으로 꺾이면서 떨어지는 공.'),
  palm:pitch('palm','팜볼','팜볼','Palmball','offspeed',2,73,1080,[.62,.34,.70],'#8fd9a8',[-.25,-.50],'느린 낙폭',.82,.54,['change'],115,'손바닥으로 감싸 구속과 회전을 줄이는 공.'),
  knuckle:pitch('knuckle','너클볼','너클볼','Knuckleball','trick',2,68,240,[.25,.12,.96],'#76e8c8',[.16,-.36],'불규칙한 흔들림',.68,.42,['palm'],175,'회전이 적어 실밥 주변 공기 흐름에 따라 흔들리는 공.',{flutter:2.25}),
  eephus:pitch('eephus','이퓨스볼','이퓨스','Eephus','trick',3,58,680,[.85,.04,.52],'#a3f78f',[0,-1],'높은 포물선',.62,.38,['knuckle'],200,'높은 포물선으로 타자의 타이밍을 빼앗는 느린 공.',{eephusArc:true})
};

export const STARTER_BREAKING_CHOICES=['slider','curve','change'];
export const WHEEL_DIRS=['N','NE','E','SE','S','SW','W','NW'];
export const PRACTICE_WHEEL=['fast','twoSeam','shuuto','change','fork','curve','slider','cutter'];

export function defaultArsenal(starterPitch='slider'){
  const starter=STARTER_BREAKING_CHOICES.includes(starterPitch)?starterPitch:'slider';
  const slots=Array(8).fill(null);
  slots[0]='fast';
  const starterSlot=PRACTICE_WHEEL.indexOf(starter);
  slots[starterSlot>0?starterSlot:6]=starter;
  return {learned:['fast',starter],slots,learning:null,learnXp:{},noCenterMigrated:true};
}

export function ensureArsenal(c,starterPitch){
  const p=c?.pro;
  if(!p)return null;
  if(!p.arsenal){
    p.arsenal=defaultArsenal(starterPitch);
    return p.arsenal;
  }
  const arsenal=p.arsenal;
  if(!Array.isArray(arsenal.slots)||arsenal.slots.length!==8)arsenal.slots=Array(8).fill(null);
  if(!arsenal.noCenterMigrated){
    if(arsenal.learned?.includes('fast')&&!arsenal.slots.includes('fast')){
      const targetSlot=arsenal.slots[0]===null?0:arsenal.slots.indexOf(null);
      if(targetSlot>=0)arsenal.slots[targetSlot]='fast';
    }
    arsenal.noCenterMigrated=true;
  }
  if(!arsenal.slots.some(Boolean)){
    arsenal.slots[0]=arsenal.learned?.[0]||'fast';
  }
  return arsenal;
}

export function activePitchWheel(c){
  return {center:null,slots:[...(ensureArsenal(c)?.slots??PRACTICE_WHEEL)]};
}

export function equippedPitches(c){
  const arsenal=ensureArsenal(c);
  if(!arsenal)return Object.keys(PITCH_CATALOG);
  const slotted=arsenal.slots.filter(Boolean);
  return slotted.length?slotted:['fast'];
}

export function canLearnPitch(c,id){
  const arsenal=ensureArsenal(c),info=Object.hasOwn(PITCH_CATALOG,id)?PITCH_CATALOG[id]:null;
  return !!(arsenal&&info&&!arsenal.learned.includes(id)&&info.prereq.every(key=>arsenal.learned.includes(key)));
}

export function learnablePitches(c){
  return Object.keys(PITCH_CATALOG).filter(id=>canLearnPitch(c,id));
}

export function setLearningPitch(c,id){
  if(!canLearnPitch(c,id))return false;
  c.pro.arsenal.learning=id;
  return true;
}

export function advancePitchLearning(c,xp){
  const arsenal=ensureArsenal(c),id=arsenal?.learning;
  if(!id||!canLearnPitch(c,id)||!Number.isFinite(xp)||xp<=0)return null;
  const threshold=PITCH_CATALOG[id].learnXp;
  arsenal.learnXp[id]=Math.min(threshold,(arsenal.learnXp[id]??0)+xp);
  if(arsenal.learnXp[id]<threshold)return null;
  arsenal.learned.push(id);
  arsenal.learning=null;
  const slot=arsenal.slots.indexOf(null);
  if(slot>=0)assignWheelSlot(c,slot,id);
  return id;
}

export function assignWheelSlot(c,direction,id){
  const arsenal=ensureArsenal(c);
  if(!arsenal||!Number.isInteger(direction)||direction<0||direction>=WHEEL_DIRS.length)return false;
  if(id===null){
    const filled=arsenal.slots.filter(Boolean).length;
    if(arsenal.slots[direction]!==null&&filled<=1)return false;
    arsenal.slots[direction]=null;
    return true;
  }
  if(!arsenal.learned.includes(id))return false;
  const previous=arsenal.slots.indexOf(id);
  // When both directions are occupied, move the displaced pitch to the
  // original direction. Reorganising a full wheel keeps all eight choices.
  if(previous>=0&&previous!==direction)arsenal.slots[previous]=arsenal.slots[direction];
  arsenal.slots[direction]=id;
  return true;
}

export function directionFromStick(ax,ay){
  if(!Number.isFinite(ax)||!Number.isFinite(ay)||Math.hypot(ax,ay)<.36)return -1;
  return (Math.round(Math.atan2(ax,-ay)*4/Math.PI)+8)%8;
}

export function pitchFromStick(c,ax,ay,current=null){
  const wheel=activePitchWheel(c),direction=directionFromStick(ax,ay);
  if(direction<0)return current;
  return wheel.slots[direction]??current;
}

export function strainTier(pitch){
  const cost=typeof pitch==='string'?PITCH_CATALOG[pitch]?.strainCost:pitch?.strainCost;
  return cost>=1.5?'high':cost<=.65?'low':'medium';
}

// The screen and the clubhouse use the same thresholds and wording.
const strainBadges={
  low:{text:'팔 부담 낮음',color:'#8bf0bc'},
  medium:{text:'팔 부담 보통',color:'#ffd876'},
  high:{text:'팔 부담 높음',color:'#ff8b78'},
};
export function strainBadgeText(pitch){return strainBadges[strainTier(pitch)].text;}
export function strainBadgeColor(pitch){return strainBadges[strainTier(pitch)].color;}
