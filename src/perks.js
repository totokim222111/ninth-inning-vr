import {clutchLevel} from './duel.js';

export const xpThresholds=[0,80,220,450];
const perk=(role,name,description,values)=>({role,name,description,values,xpThresholds});
export const PERK_CATALOG={
  first_pitch:perk('bat','초구 킬러','초구 타격 파워',[.08,.13,.18]),
  clutch_risp:perk('bat','득점권의 사나이','득점권 배럴 범위',[.08,.14,.20]),
  two_strike:perk('bat','끈질김','2스트라이크 컨택 범위·타이밍',[.10,.16,.22]),
  oppo_power:perk('bat','광각 타법','밀어친 타구 파워',[.08,.14,.20]),
  late_clutch:perk('bat','클러치 히터','7회 이후 2점차 이내 컨택·파워',[.07,.12,.17]),
  rival_killer:perk('both','라이벌 킬러','라이벌전 타격·투구 능력',[.08,.14,.20]),
  escape_artist:perk('pitch','위기탈출 A','득점권 제구·회전',[.08,.13,.18]),
  doctor_k:perk('pitch','닥터 K','2스트라이크 변화구 회전',[.08,.14,.20]),
  poker_face:perk('pitch','포커페이스','실점·피안타 직후 제구',[.08,.13,.18]),
  inning_eater:perk('pitch','이닝이터','등판 후 피로 누적 감소',[.12,.20,.28]),
  closer_instinct:perk('pitch','마무리 본능','8회 이후 리드 시 구속 증가',[2,3.5,5]),
  battery_sync:perk('pitch','배합의 마술사','포수 사인과 같은 구종의 제구·유도',[.08,.14,.20])
};

export const HEROINE_BOND_PERKS={
  chatjip:{name:'훈련과 회복',description:'훈련 효과·휴식 효율 증가',values:[.08,.15,.22]},
  gemhwang:{name:'팬들의 응원',description:'홈런·승리 시 팬·굿즈 수익 증가',values:[.15,.30,.50]},
  claude:{name:'구종 분석',description:'타석에서 구종 경향을 알려줄 확률',values:[.25,.45,.65]},
  grok:{name:'승부사의 감각',description:'승부처 타격 파워·라이벌전 능력 증가',values:[.05,.09,.14]},
  deepseek:{name:'어깨 관리',description:'등판 후 어깨 회복률 증가',values:[.15,.30,.45]}
};

export function ensurePerksState(c){
  if(!c?.pro)return null;
  const meta=c.pro.meta??={};
  return meta.perks??={};
}

const levelFor=xp=>xpThresholds.findLastIndex(threshold=>xp>=threshold);
export function awardPerkXp(c,perkId,amount){
  if(!Object.hasOwn(PERK_CATALOG,perkId)||!Number.isFinite(amount)||amount<=0)return null;
  const state=ensurePerksState(c);
  if(!state)return null;
  const before=state[perkId]?.xp||0;
  const xp=Math.min(xpThresholds.at(-1),before+amount);
  return state[perkId]={xp,level:levelFor(xp)};
}

export function heroineBondTier(affinity){
  return affinity>=95?3:affinity>=70?2:affinity>=40?1:0;
}

function effectiveBondTier(c,id){
  const meta=c?.pro?.meta;
  return Math.min(3,heroineBondTier(meta?.affinity?.[id])+Number(meta?.seasonPartner===id));
}

export function heroineBondPassives(c){
  return Object.entries(HEROINE_BOND_PERKS).map(([id,bond])=>{
    const tier=effectiveBondTier(c,id);
    return {id,...bond,tier,value:bond.values[tier-1]||0};
  });
}

export function heroineBondValue(c,id){
  if(c?.pro?.meta?.baseballOnly)return 0;
  const tier=effectiveBondTier(c,id);
  return HEROINE_BOND_PERKS[id].values[tier-1]||0;
}

export function perkSummaryList(c){
  const state=ensurePerksState(c);
  return Object.entries(PERK_CATALOG).map(([id,perk])=>{
    const xp=state?.[id]?.xp||0,level=levelFor(xp);
    return {id,...perk,xp,level,nextXp:xpThresholds[level+1]??null};
  });
}

export function activePerksForState(c,g,role,ctx={}){
  const active=[],mods={};
  if(!c?.pro||!g||g.done||ctx.round)return {active,mods};
  const state=ensurePerksState(c);
  const risp=!!(g.bases?.[1]||g.bases?.[2]);
  const lead=(g.home-g.away)*(g.proMatch?.ownSide===0?-1:1);
  const rival=!!g.proMatch?.rival;
  const breaking=ctx.pitchType==='slider'||ctx.pitchType==='curve';
  const add=(keys,value)=>{
    for(const key of keys)mods[key]=(mods[key]||0)+value;
  };
  const apply=(id,condition,...keys)=>{
    if(!condition)return;
    const level=levelFor(state[id]?.xp||0);
    if(!level)return;
    const perk=PERK_CATALOG[id];
    active.push({id,name:perk.name,level});
    add(keys,perk.values[level-1]);
  };
  const allStats=role==='bat'?['power','contact','timing']:['command','spin','velocity'];
  apply('rival_killer',rival,...allStats);
  if(role==='bat'){
    apply('first_pitch',g.balls===0&&g.strikes===0,'power');
    apply('clutch_risp',risp,'contact');
    apply('two_strike',g.strikes===2,'contact','timing');
    apply('oppo_power',ctx.opposite===true,'oppoPower');
    apply('late_clutch',g.inning>=7&&Math.abs(lead)<=2,'contact','power');
  }else{
    apply('escape_artist',risp,'command','spin');
    apply('doctor_k',g.strikes===2&&breaking,'spin');
    apply('poker_face',ctx.afterTrouble??g.proMatch?.afterTrouble,'command');
    apply('inning_eater',true,'fatigueReduction');
    apply('closer_instinct',g.inning>=8&&lead>0,'speedKmh');
    apply('battery_sync',!!ctx.call?.type&&ctx.pitchType===ctx.call.type,'command','induce');
  }
  const grok=heroineBondValue(c,'grok');
  if(grok&&(rival||role==='bat'&&clutchLevel(g,role).level>=.55)){
    active.push({id:'grok',name:HEROINE_BOND_PERKS.grok.name,level:effectiveBondTier(c,'grok')});
    add(rival?allStats:['power'],grok);
  }
  for(const key of Object.keys(mods))mods[key]=Math.min(key==='speedKmh'?5:.45,mods[key]);
  return {active,mods};
}
