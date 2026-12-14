import {clubs,players,defaults,newCareer,newGame,readLocal,writeLocal,playerHands,lockGameHands,normalizeHands,
  grades,effectiveSkills,atBatSide,plateResult,applyFieldResult,countPitch,recordPitch,syncGameLinescore} from './league.js';
import {newWorld,upcoming,advanceOtherTeams,commitFixture,clubName,weekDay,randomFor,teamRatings,playoffBracket} from './season.js';
import {NATIONAL_CLUBS,ensureMeta,onGameSettled,settleSeasonAwards,inviteWbcIfReady,wbcFixture,settleWbcGame,
  syncSeasonGoals,recordNonPlayedSummary,recordClubMove,ALL_STAR_CLUBS,allStarClub,inviteAllStarIfReady,
  allStarFixture,startAllStarGame,settleAllStarGame,delegateAllStarGame,currentRival,checkHeroineBonds,
  matchBetForFixture,CO_TRAIN_SPECIALTIES,resetSeasonStory} from './career-meta.js';
import {PERK_CATALOG,awardPerkXp,heroineBondValue} from './perks.js';
import {PITCH_CATALOG,ensureArsenal,equippedPitches,advancePitchLearning} from './pitches.js';
import {ensureProgression,progressionSummary,applyWorkoutProgression,addDirectStatPoint,awardStatXp,pitchingWorkloadLimits} from './progression.js';
import {trainingNames,trainingQuality,setWorkout,runWorkout,routines as weeklyPlans} from './training-plan.js';
import {growthSnapshot,compareGrowth,developmentFactors,simulatedCall} from './player-development.js';
import {marketWindow,openTradeMarket,contractChoices,advanceIncentive,recordDecision,incentiveLabel} from './transfer-market.js';
export {trainingNames,trainingQuality,setWorkout};

export const duties={starter:'선발',middle:'중간계투',setup:'셋업',closer:'마무리'};
export const facilities={
  trainer:[['구단 코치',0],['개인 코치',7500],['전담 코칭팀',58000],['엘리트 코칭팀',190000]],
  room:[['공용 연습장',0],['개인 케이지',18000],['투구 분석실',72000],['전용 훈련 센터',240000]]
};
export const money=n=>'$'+Math.round(n).toLocaleString('en-US');
export const proControlKeys=['swingGain','swingPower','batMargin','batTiming','throwGain','throwPower','pitchAssist'];
const fullSchedule=162;
const validTeam=id=>clubs.some(([code])=>code===id);
export function proPlayer(c){
  const p=c.pro,base=players.find(a=>a.id===p.archetype)||players[0];
  return {...base,id:p.id,name:p.name,number:p.number,archetype:base.id,style:'투타겸업 · '+duties[p.duty]};
}
export function story(c,key,art,title,body,day){
  const p=c.pro;if(p.seen[key])return;
  p.seen[key]=true;p.journal.unshift({key,art,title,body,day:day??p.trainedThrough});p.journal.length=Math.min(64,p.journal.length);
}
export function ledger(p,amount,reason,day){
  p.cash+=amount;if(amount>0)p.income+=amount;
  p.ledger.unshift({day,amount,reason});p.ledger.length=Math.min(16,p.ledger.length);
}
function careerNumbers(c){
  const t=c.totals,p=c.pro,pitching=c.game?.proMatch?.mlbBaseline??t;
  return {games:p.gamesPlayed||0,pa:t.pa,ab:t.ab,hits:t.hits,hr:t.hr,rbi:t.rbi,
    appearances:p.appearances,starts:p.starts,pitches:t.pitches,outs:pitching.outs,k:t.k,earned:pitching.earned,saves:p.saves||0};
}
export function seasonNumbers(c,post=false){
  const p=c.pro,current=careerNumbers(c),last=post?current:p.octoberBase||current;
  const base=(post?p.octoberBase:p.seasonBase)||{};
  return Object.fromEntries(Object.entries(last).map(([key,n])=>[key,n-(base[key]||0)]));
}
export function createPro(data,previous=null){
  const c=previous?structuredClone(previous):newCareer();
  const template=players.find(p=>p.id===data.archetype)||players[0],team=validTeam(data.team)?data.team:'BOS';
  const id=data.id||crypto.randomUUID();
  const name=String(data.name||template.name).trim().slice(0,18)||template.name;
  const n=Number(data.number),number=Number.isInteger(n)&&n>=0&&n<=99?n:template.number;
  const world=newWorld(c.season);
  c.pro={id,revision:0,name,number,archetype:template.id,team,duty:Object.hasOwn(duties,data.duty)?data.duty:'starter',
    seed:Math.floor(Math.random()*4294967296),world,salary:780000,cash:0,income:0,ledger:[],trainer:0,room:0,
    week:[...weeklyPlans.balance],training:[0,0,0,0,0],workouts:0,arm:0,lastPitched:null,appearances:0,starts:0,
    journal:[],seen:{},recent:[],history:[],previousSeason:null,tradeYear:0,planChoice:null,look:data.look||null};
  const p=c.pro,first=upcoming(c)[0];p.trainedThrough=first.day-1;
  ensureProgression(c);
  ensureArsenal(c,data.starterPitch);
  c.hands=normalizeHands(previous?playerHands(previous):data.hands);c.handsConfirmed=true;
  if(previous){
    p.previousSeason={season:c.season,stage:c.stage,wins:c.wins,losses:c.losses,seriesW:c.seriesW,seriesL:c.seriesL};
    if(c.game&&!c.game.done){
      const g=c.game,m=matchCard(c,{id:'carry-'+id,day:first.day,home:g.homeCode,away:g.awayCode,stage:'이월 경기'},true);g.proMatch=m;
      if(atBatSide(g)!==m.ownSide&&(data.legacyRole==='pitch'||g.duel?.id.endsWith('/pitch'))){
        m.entered=true;m.entry=g.inning;p.appearances++;p.starts++;
      }
    }
    else c.game=null;
  }
  p.seasonBase=careerNumbers(c);
  c.stage=0;c.seasonGame=0;c.wins=0;c.losses=0;c.seriesW=0;c.seriesL=0;
  ledger(p,12000,'첫 계약금',first.day-1);
  story(c,'sign','arrival','라커에 걸린 두 개의 장갑',
    name+'의 라커에는 배팅 장갑과 투수 글러브가 나란히 놓여 있었다. 감독은 타순표를 건네며 말했다. “3번은 네 자리야. '+duties[p.duty]+'로 부를 때는 글러브도 챙겨.”',first.day-1);
  if(previous)story(c,'carry','arrival','이전 기록을 들고 합류하다','기존 통산 기록과 성장치를 이어받았다.'+(c.game?' 진행 중이던 경기를 마친 뒤 새 리그 일정에 합류한다.':' 새 리그의 개막 일정이 도착했다.'),first.day-1);
  ensureMeta(c);
  return c;
}
export function savePro(c){
  const p=c.pro,key='pro.'+p.id,previous=p.revision||0,saved=readLocal(key,null);
  if(saved&&(saved.pro?.revision||0)!==previous)return false;
  p.revision=previous+1;
  const baseline=c.game?.proMatch?.mlbBaseline;
  const snapshot=baseline?{...c,xp:baseline.xp,totals:{...c.totals,outs:baseline.outs,earned:baseline.earned}}:c;
  if(!writeLocal(key,snapshot)){p.revision=previous;return false;}
  const ids=readLocal('pro.slots',[])||[];
  return ids.includes(c.pro.id)||writeLocal('pro.slots',[...ids,c.pro.id]);
}
export function loadPro(id){
  const c=id?readLocal('pro.'+id,null):null;
  if(c?.pro?.id!==id||!c?.pro?.world)return null;
  ensureProgression(c,proPlayer(c).stats);
  ensureArsenal(c);
  if(c.game?.proMatch)matchLoad(c,c.game.proMatch);
  inviteWbcIfReady(c);inviteAllStarIfReady(c);checkHeroineBonds(c);
  return c;
}
export function proSlots(){return (readLocal('pro.slots',[])||[]).map(loadPro).filter(Boolean);}
export function chooseFocus(c,key){
  const p=c.pro;if(p.planChoice||!['balance','bat','arm'].includes(key)||c.game)return false;
  p.planChoice=key;p.week=[...weeklyPlans[key]];
  const line={balance:'타격과 투구를 번갈아 기록하기로 했다.',bat:'코치가 배트 손잡이에 테이프를 감았다. 이번 주에는 배럴이 지나는 자리를 먼저 익힌다.',arm:'포수가 미트를 내밀었다. 이번 주에는 공 한 개 너비의 오차부터 줄이기로 했다.'};
  story(c,'mentor','training','새벽 연습 약속',line[key]);return true;
}
export function roadMeeting(c,choice){
  const p=c.pro;if(c.game||!p.seen.roadtalk||p.seen.roadreply||!['rest','video'].includes(choice))return false;
  if(choice==='rest')p.arm=Math.max(0,p.arm-16);
  else{
    ensureProgression(c,proPlayer(c).stats);
    for(const key of ['contact','control'])addDirectStatPoint(c,key,.7);
    p.arm=Math.min(100,p.arm+6);
  }
  story(c,'roadreply','training',choice==='rest'?'빈 불펜을 지나쳐서':'원정 호텔의 영상실',
    choice==='rest'?'코치와 캐치볼만 하고 일찍 불을 껐다. 어깨 피로가 최대 16만큼 줄었다.':'타자가 놓친 공과 자신이 놓친 배트를 한 화면에 띄웠다. 컨택과 제구가 각각 0.7 올랐고 어깨 피로가 6 쌓였다.');return true;
}
export function seasonControls(c,player){
  ensureProgression(c,player?.stats);
  return {...defaults,...developmentFactors(progressionSummary(c).stats)};
}
export function trainThrough(c,date){
  const p=c.pro,meta=ensureMeta(c),heroineId=meta.coTrain.partnerId;
  ensureProgression(c,proPlayer(c).stats);
  let last=null;
  if(meta.baseballOnly){
    while(p.trainedThrough<date)last=runWorkout(c,p.trainedThrough+1);
    return last;
  }
  while(p.trainedThrough<date){
    const day=++p.trainedThrough,task=p.week[weekDay(day)];
    const bond=heroineBondValue(c,'chatjip');
    const perkId=CO_TRAIN_SPECIALTIES[heroineId]?.[task];
    const special=!!perkId&&randomFor(p.seed^Math.imul(day,31337)^Math.imul(task+1,9391))()<.20;
    const bonus=heroineId?(perkId?1.25:1.12)*(special?1.4:1):1;
    p.arm=Math.max(0,p.arm-(task===5?18*bonus:12)*(1+bond));
    const quality=trainingQuality(p)*(p.arm>47?.70:1)*(1+bond)*bonus;
    const gain=applyWorkoutProgression(c,task,quality);
    const learned=task===6||task===4?advancePitchLearning(c,24*quality*(task===6?1:.35)):null;
    if(task!==5){
      p.workouts++;
      if(task===2||task===4)p.arm=Math.min(100,p.arm+2.4);
    }
    last={day,task,gain};
    if(learned)last.learned=learned;
    if(heroineId){
      meta.affinity[heroineId]=Math.min(100,meta.affinity[heroineId]+1);
      if(perkId)awardPerkXp(c,perkId,24);
      if(special)last.coBonus={heroineId,perkName:PERK_CATALOG[perkId].name};
    }
    p.lastTraining=last;
  }
  return last;
}
export function trainingDay(c){
  if(!c?.pro||c.game||allStarFixture(c)||wbcFixture(c))return null;
  const f=upcoming(c)[0],day=c.pro.trainedThrough+1;
  return f&&day<=f.day?day:null;
}
export function trainNext(c){
  const day=trainingDay(c);
  if(day==null)return null;
  if(c.pro.meta?.baseballOnly)c.pro.growthAnchor??=growthSnapshot(c);
  return trainThrough(c,day);
}
export function buyUpgrade(c,kind){
  const p=c.pro;if(c.game||!Object.hasOwn(facilities,kind))return false;
  const next=facilities[kind][p[kind]+1];if(!next||p.cash<next[1])return false;
  ledger(p,-next[1],next[0],p.trainedThrough);p[kind]++;
  story(c,'buy-'+kind+'-'+p[kind],'training',next[0]+'에 투자하다',kind==='trainer'?'마지막 훈련이 끝난 뒤에도 코치가 남았다. 둘은 배트 궤적과 릴리스 영상을 돌려 보며 다음 훈련을 준비했다.':'예약 시간을 기다리던 날이 끝났다. 자신의 공과 배트를 두고 다음 일정부터 전용 설비에서 훈련한다.');return true;
}
export function contractBoard(c){
  return marketWindow(c)?contractChoices(c,seasonNumbers(c)):[];
}
export function offers(c){
  return contractBoard(c).filter(o=>!o.stay);
}
export function acceptOffer(c,team,key=null){
  const p=c.pro,offer=offers(c).find(o=>o.team===team);
  if(!offer||key!==null&&key!==offer.key)return false;
  const meta=ensureMeta(c);
  if(offer.winter)inviteWbcIfReady(c);
  else openTradeMarket(c);
  const old=p.team,year=p.world.year;
  recordDecision(p,offer);
  p.team=team;p.salary=offer.salary;p.duty=offer.duty;p.tradeYear=year;
  p.startSlot=offer.slot;p.rotation=offer.rotation;p.contractTerm=offer.term;
  p.tradeMarket=null;
  story(c,'contract-'+year+(offer.winter?'w':'t'),'contract',old===team?'다시 같은 유니폼을 입다':'원정 가방에 담은 새 유니폼',
    (old===team?clubName(team)+'과 재계약했다.':clubName(old)+'에서 '+clubName(team)+'으로 이적했다.')+' 연봉은 '+money(offer.salary)+', 보직은 '+duties[offer.duty]+'다. '+incentiveLabel[offer.term.stat]+' '+offer.term.target+'개를 기록하면 '+money(offer.term.amount)+'를 받는다.',offer.day);
  if(offer.bonus)ledger(p,offer.bonus,'계약 보너스',offer.day);
  recordClubMove(c,old,year,offer.day,!!offer.winter);
  if(offer.winter){
    c.season++;p.world=newWorld(c.season);p.arm=0;p.lastPitched=null;p.pitchDays=[];p.lastWorkload=0;p.trainedThrough=upcoming(c)[0].day-1;
    p.seasonBase=careerNumbers(c);p.octoberBase=null;
    c.stage=0;c.wins=0;c.losses=0;c.seasonGame=0;c.seriesW=0;c.seriesL=0;
    Object.assign(meta.allStar,{status:'idle',fixture:null,mvp:false});
    const press='allstar-press-'+year;
    meta.pendingEvents=meta.pendingEvents.filter(event=>event.id!==press);
    meta.deferredEvents=meta.deferredEvents.filter(event=>event.id!==press);
    resetSeasonStory(c,year);
    syncSeasonGoals(c,true);
  }else syncRecord(c);
  return true;
}
export function declineTrades(c,key=null){
  const stay=contractBoard(c).find(o=>o.stay);
  if(!stay||key!==null&&key!==stay.key)return false;
  recordDecision(c.pro,stay);
  c.pro.declinedYear=stay.year;c.pro.tradeMarket=null;
  story(c,'stay-'+stay.year,'contract','남은 시즌도 같은 유니폼으로',clubName(c.pro.team)+'에서 시즌을 마치기로 했다. 겨울 계약은 시즌이 끝나고 다시 검토한다.',stay.day);
  return true;
}
function syncRecord(c){
  const p=c.pro,[w,l]=p.world.records[p.team];c.wins=w;c.losses=l;c.seasonGame=w+l;c.stage=p.world.post?p.world.post.round+1:0;
}
export function startingDate(c,f,offset=0){
  const p=c.pro;
  if(p.world.post)return p.lastPitched==null||f.day-p.lastPitched>=4;
  const [wins,losses]=p.world.records[p.team];
  if(p.startSlot!=null&&p.lastPitched!=null&&f.day-p.lastPitched<4)return false;
  return (wins+losses+offset)%(p.rotation||5)===(p.startSlot||0);
}
export function matchCard(c,f,carry=false){
  const p=c.pro,selectedAllStars=p.meta?.allStar?.fixture;
  const team=f.wbc?'KOR':f.allStar?(selectedAllStars?.id===f.id?selectedAllStars.home:allStarClub(p.team)):p.team;
  const exhibition=f.allStar?{allStar:true,mlbBaseline:{outs:c.totals.outs,earned:c.totals.earned,xp:c.xp}}:f.wbc?{wbc:true}:{};
  return {fixture:f,carry,...exhibition,ownSide:f.home===team?1:0,duty:p.duty,...pitchingWorkloadLimits(c,p.duty),
    scheduled:!!f.allStar||p.duty!=='starter'||(f.wbc?f.round!==1:startingDate(c,f)),
    entered:false,finished:false,pulledReason:null,entry:0,pitches:0,strainAdded:0,armSaved:0,batteryStreak:0,lastSignEffect:null,faced:0,outs:0,k:0,pa:0,hits:0,hr:0,rbi:0,bb:0,earned:0,
    hitsAllowed:0,hitKinds:{single:0,double:0,triple:0,home:0}};
}
function matchLoad(c,m){
  if(m.pitchCap!=null&&m.inningCap!=null&&m.stamina!=null&&m.armStrain!=null&&m.staminaScale!=null&&m.strainScale!=null)return;
  const limits=pitchingWorkloadLimits(c,m.duty);
  // A resumed legacy game has a pitch count but no remaining-load fields.
  m.stamina??=Math.max(0,limits.stamina-m.pitches*PITCH_CATALOG.fast.staminaCost*limits.staminaScale);
  m.armStrain??=Math.min(100,limits.armStrain+m.pitches*PITCH_CATALOG.fast.strainCost*limits.strainScale);
  for(const key of ['pitchCap','inningCap','staminaScale','strainScale'])m[key]??=limits[key];
}

function checkPitcherPull(g,m,halfEnded=false){
  if(g.done||m.finished||!m.entered)return;
  const changeAllowed=g.balls===0&&g.strikes===0&&(m.faced>=3||g.inning>m.entry||halfEnded);
  const innings=g.inning-m.entry+Number(halfEnded&&g.half==='bottom');
  let reason=null;
  if(m.armStrain>=100)reason='armStrain';
  else if(m.stamina<=0)reason='stamina';
  else if(changeAllowed&&m.pitches>=m.pitchCap)reason='pitchCap';
  else if(changeAllowed&&innings>=m.inningCap)reason='inningCap';
  if(reason){m.pulledReason=reason;m.finished=true;}
}
// Include automatic as well as manually completed workouts since last game.
function pregameSnapshot(c){
  if(!c.pro.meta?.baseballOnly)return null;
  return c.pro.growthAnchor||growthSnapshot(c);
}
export function startProGame(c){
  if(c.game)return c.game;
  if(allStarFixture(c))return startAllStarGame(c);
  const f=upcoming(c)[0];if(!f)return null;
  const rival=currentRival(c);
  if(f.index!=null)advanceOtherTeams(c,f.index);
  const before=pregameSnapshot(c);
  trainThrough(c,f.day);
  const g=newGame(f.home,f.away);g.proMatch=matchCard(c,f);
  if(before)g.proMatch.growthStart=before;
  g.proMatch.bet=matchBetForFixture(c,f);
  g.proMatch.rival=rival.nextIsRival?{team:rival.team,teamName:rival.teamName,name:rival.name}:null;
  syncGameLinescore(g);c.game=g;lockGameHands(c,g);return g;
}
export function careerTurn(c,g){
  const m=g.proMatch,p=c.pro;if(g.done)return null;
  matchLoad(c,m);
  if(atBatSide(g)===m.ownSide)return g.line[m.ownSide]===2?'bat':null;
  if(m.finished)return null;
  if(m.entered){
    checkPitcherPull(g,m);
    return m.finished?null:'pitch';
  }
  const days=p.pitchDays||[],yesterday=p.lastPitched===m.fixture.day-1;
  if(!m.scheduled||(!m.wbc&&!m.allStar&&(p.arm>52||p.lastPitched===m.fixture.day||
     yesterday&&(p.lastWorkload>=30||days.at(-2)===m.fixture.day-2))))return null;
  const lead=(g.home-g.away)*(m.ownSide===1?1:-1);
  const tyingChance=lead>=1&&lead<=Math.max(3,g.bases.filter(Boolean).length+2);
  const enter=m.duty==='starter'?g.inning===1:m.duty==='middle'?g.inning>=5&&g.inning<=7&&Math.abs(lead)<=6:
    m.duty==='setup'?g.inning===8&&lead>=-1&&lead<=3:g.inning>=9&&tyingChance;
  if(!enter)return null;
  m.entered=true;m.entry=g.inning;m.saveChance=tyingChance;m.protectedLead=lead>0;
  if(!m.wbc&&!m.allStar){
    p.appearances++;if(m.duty==='starter')p.starts++;
    story(c,'first-mound','bullpen',duties[m.duty]+' 등판을 알리는 전화',g.inning+'회, 불펜 문이 열렸다. 포수가 홈 앞에서 기다렸다. “첫 공은 내 미트만 봐.”',m.fixture.day);
  }
  return 'pitch';
}
function simulatePlateAppearance(g,bat,field,rng){
  const park=g.half==='bottom'?1.025:.995;
  const contact=park*bat.off/(field.pit**.60*(field.def??1)**.33);
  const walk=.083*bat.off/field.pit**.52;
  const single=walk+.145*contact,double=single+.043*contact,triple=double+.004*contact;
  const homer=triple+.030*park*bat.off**1.25/field.pit**.8;
  const strikeout=homer+.225*field.pit**.8/bat.off**.65;
  const n=rng(),extra=rng();
  const kind=n<walk?'walk':n<single?'single':n<double?'double':n<triple?'triple':n<homer?'home':
    n<strikeout?'strikeout':n<strikeout+.192?'fly':'ground';
  const sector=Math.floor(extra*3),pa={source:'simulated',sector,fielder:kind==='fly'?4+sector:Math.floor(extra*4)};
  const [first,second,third]=g.bases;
  if(kind==='ground'&&first&&g.outs<2&&extra<.20*(field.def??1)){
    const inningEnds=g.outs===1;
    return applyFieldResult(g,{kind:'doublePlay',outsMade:2,runs:Number(third&&!inningEnds),bases:[false,false,second],hitBases:0},pa);
  }
  // With two outs, runners break on contact. A single to the outfield can score them from second.
  if(kind==='single'&&second&&extra<(g.outs===2?.72:.54)){
    return applyFieldResult(g,{kind,outsMade:0,runs:1+Number(third),
      bases:[true,first&&extra>=.23,first&&extra<.23],hitBases:1},pa);
  }
  if(kind==='double'&&first&&extra<(g.outs===2?.58:.35)){
    return applyFieldResult(g,{kind,outsMade:0,runs:1+Number(second)+Number(third),bases:[false,true,false],hitBases:2},pa);
  }
  return plateResult(g,kind,extra<.24,pa);
}
export function advanceCareerTurns(c,g,rng=Math.random){
  syncGameLinescore(g);
  const old=g.plateApps;
  const {wbc,allStar}=g.proMatch;
  const specialClubs=wbc?NATIONAL_CLUBS:allStar?ALL_STAR_CLUBS:null;
  const ratings=team=>specialClubs?specialClubs[team]:teamRatings(c.pro.world,team,c.pro.seed);
  const teams=[ratings(g.awayCode),ratings(g.homeCode)];
  let role;
  while(!g.done&&!(role=careerTurn(c,g))){
    const side=atBatSide(g);
    simulatePlateAppearance(g,teams[side],teams[1-side],rng);
  }
  const summary={role,skipped:g.plateApps-old};
  recordNonPlayedSummary(c,g,summary);
  return summary;
}
export function recordProPitch(c,g,result,role,metrics={}){
  const m=g.proMatch,mlb=!m.wbc&&!m.allStar;
  ensureProgression(c,proPlayer(c).stats);
  if(mlb)recordPitch(c,result,role,metrics);
  syncGameLinescore(g);
  if(role==='pitch'){
    matchLoad(c,m);
    const pitch=Object.hasOwn(PITCH_CATALOG,metrics.type)?PITCH_CATALOG[metrics.type]:PITCH_CATALOG.fast;
    const strain=pitch.strainCost*m.strainScale;
    m.stamina=Math.max(0,m.stamina-pitch.staminaCost*m.staminaScale);
    m.armStrain=Math.min(100,m.armStrain+strain);
    m.strainAdded=(m.strainAdded||0)+strain;
    if((g.home-g.away)*(m.ownSide===1?1:-1)<=0)m.protectedLead=false;
    m.pitches++;if(result.completed){
      m.faced++;m.earned+=result.runs;m.outs+=result.outsMade??(['fly','ground','strikeout'].includes(result.kind)?1:0);
      if(result.hitBases>0||['single','double','triple','home'].includes(result.kind))m.hitsAllowed=(m.hitsAllowed||0)+1;
    }
    if(result.kind==='strikeout'){
      m.k++;
      if(mlb)story(c,'first-k','bullpen','미트에 남은 세 번째 스트라이크','포수가 그 공을 벤치로 굴려 보냈다. 기록원이 공에 데뷔 첫 탈삼진 날짜를 적었다.',m.fixture.day);
    }
    if(mlb){
      const strike=['strike','strikeout','foul'].includes(result.kind);
      awardStatXp(c,'control',strike?.16:.04);
      awardStatXp(c,'movement',pitch.id==='fast'?.03:.13);
      awardStatXp(c,'velocity',metrics.pitch>=140?.12:.03);
      awardStatXp(c,'stamina',.09);
      awardStatXp(c,'armHealth',.08);
    }
    checkPitcherPull(g,m,atBatSide(g)===m.ownSide);
  }else if(result.completed){
    m.pa++;m.rbi+=result.rbi??result.runs;
    const lead=(g.home-g.away)*(m.ownSide===1?1:-1);
    if(g.inning>=7&&result.runs>0&&lead>=0&&lead<=result.runs)m.clutch=true;
    if(result.hitBases>0||['single','double','triple','home'].includes(result.kind)){
      m.hits++;if(result.kind==='home')m.hr++;
      m.hitKinds??={single:0,double:0,triple:0,home:0};
      const hk=result.kind==='single'||result.kind==='double'||result.kind==='triple'||result.kind==='home'
        ?result.kind:result.hitBases>=4?'home':result.hitBases===3?'triple':result.hitBases===2?'double':'single';
      m.hitKinds[hk]=(m.hitKinds[hk]||0)+1;
      if(mlb){
        story(c,'first-hit','arrival','첫 안타구가 돌아온 날','더그아웃 끝에서 배트 보이가 공을 건넸다. 오늘의 타구가 통산 기록 첫 줄에 남았다.',m.fixture.day);
        if(result.kind==='home')story(c,'first-hr','arrival','더그아웃에서 기다린 사람들','홈을 밟자 동료들이 모른 척 자리를 비웠다. 헬멧을 벗는 순간 등 뒤에서 축하가 터졌다. 데뷔 첫 홈런이었다.',m.fixture.day);
      }
    }
    if(result.kind==='walk')m.bb++;
    if(mlb){
      const hit=result.hitBases>0||['single','double','triple','home'].includes(result.kind);
      awardStatXp(c,'contact',hit?1.1:.25);
      awardStatXp(c,'power',result.kind==='home'?2.2:hit?.76:.17);
      awardStatXp(c,'eye',result.kind==='walk'?1.7:result.kind==='strikeout'?.24:.48);
      awardStatXp(c,'speed',hit?.70:.22);
      awardStatXp(c,'clutch',(result.rbi??result.runs)>0?1.25:.25);
    }
  }
}
export function settleProGame(c,g){
  if(!g.done||c.game!==g||!g.proMatch)return null;
  if(g.proMatch.allStar)return settleAllStarGame(c,g);
  if(g.proMatch.wbc)return settleWbcGame(c,g);
  const p=c.pro,m=g.proMatch,f=m.fixture,w=p.world,win=(g.home>g.away)===(m.ownSide===1),wasPost=!!w.post;
  const games=w.records[p.team][0]+w.records[p.team][1];
  const pay=wasPost?1500+1250*w.post.round:Math.round(p.salary*(games+1)/fullSchedule)-Math.round(p.salary*games/fullSchedule);
  if(!m.carry&&!commitFixture(c,f,g.home,g.away))return null;
  if(m.entered){
    p.lastPitched=f.day;p.lastWorkload=m.pitches;
    p.pitchDays=[...(p.pitchDays||[]).slice(-1),f.day];
  }
  const save=win&&m.duty!=='starter'&&m.entered&&!m.finished&&m.protectedLead&&m.outs>0&&(m.saveChance||m.outs>=9)&&atBatSide(g)!==m.ownSide;
  if(save){p.saves=(p.saves||0)+1;story(c,'first-save','bullpen','마지막 아웃을 맡은 날','포수가 마지막 아웃의 공을 건넸다. 리드를 지킨 채 끝까지 마운드에 남아 첫 세이브를 기록했다.',f.day);}
  const bonus=m.hits*260+m.rbi*420+m.k*320+m.hr*550+(save?1100:0)+(win?180:0);
  ledger(p,pay,wasPost?'포스트시즌 수당':'경기 급여',f.day);if(bonus)ledger(p,bonus,'경기 성과급',f.day);
  ensureProgression(c,proPlayer(c).stats);
  const gameXp={power:m.hr*2.4,contact:m.hits*.65,velocity:m.k*.33,control:m.k*.70+(save?2:0),
    movement:m.k*.62,clutch:m.rbi*.42+(m.clutch?1:0),eye:m.bb*.4,speed:m.hits*.25,stamina:m.outs*.12,armHealth:m.outs*.12};
  const growth=Object.entries(gameXp).reduce((sum,[key,xp])=>sum+awardStatXp(c,key,xp),0);
  const progress=c.pro.meta?.baseballOnly?compareGrowth(m.growthStart||pregameSnapshot(c),growthSnapshot(c)):null;
  if(progress)c.pro.growthAnchor=growthSnapshot(c);
  c.xp+=win?9:4;syncRecord(c);
  const hk=m.hitKinds||{single:0,double:0,triple:0,home:0};
  const cycle=hk.single>0&&hk.double>0&&hk.triple>0&&hk.home>0;
  const walkOff=win&&m.ownSide===1&&g.half==='bottom'&&g.outs<3&&g.home>g.away;
  const noHitStart=!!(m.entered&&m.duty==='starter'&&m.outs>=15&&(m.hitsAllowed||0)===0);
  const shutoutStart=!!(m.entered&&m.duty==='starter'&&m.outs>=18&&(m.earned||0)===0);
  const twoWayDom=m.hr>=1&&m.k>=5;
  const report={id:f.id,day:f.day,year:w.year,stage:f.stage,team:p.team,opp:m.ownSide?f.away:f.home,home:m.ownSide===1,win,h:g.home,a:g.away,
    hits:m.hits,hr:m.hr,rbi:m.rbi,pa:m.pa,k:m.k,outs:m.outs,pitches:m.pitches,earned:m.earned||0,hitsAllowed:m.hitsAllowed||0,
    hitKinds:{...hk},cycle,walkOff,noHitStart,shutoutStart,twoWayDom,save:!!save,pay,bonus,
    postseason:wasPost,clutch:!!m.clutch,skipped:m.skipped||0,
    innings:syncGameLinescore(g),highlights:g.playLog.slice(-6),growth,progress,pulledReason:m.pulledReason??null};
  report.contractBonus=advanceIncentive(p,report);
  if(report.contractBonus){
    const t=p.contractTerm;
    ledger(p,report.contractBonus,'계약 옵션 달성',f.day);
    story(c,'option-'+w.year+'-'+p.team,'contract','계약 보너스 '+money(t.amount),incentiveLabel[t.stat]+' '+t.target+'개를 달성해 계약 보너스를 받았다.',f.day);
  }
  p.recent.unshift(report);p.recent.length=Math.min(20,p.recent.length);
  p.gamesPlayed=(p.gamesPlayed||0)+1;
  if(!wasPost&&w.post)p.octoberBase=careerNumbers(c);
  if(p.gamesPlayed===10)story(c,'roadtalk','training','원정 열 경기째, 코치가 문을 두드렸다','늦은 저녁, 코치가 노트북과 얼음주머니를 함께 들고 왔다. “영상을 볼까, 오늘은 팔을 쉴까?” 선수 일지에서 답할 수 있다.',f.day);
  if(p.gamesPlayed===30){
    const hits=p.recent.slice(0,5).reduce((n,r)=>n+r.hits,0);
    story(c,'first-month','training',hits>=5?'타순표에 이름이 남았다':'빈 케이지의 불을 다시 켰다','최근 다섯 경기 '+hits+'안타. '+(hits>=5?'코치는 초구에 덤비던 첫날의 영상을 꺼냈다. “이제 네가 기다릴 공을 아는구나.”':'코치는 타구 속도계를 치웠다. “오늘은 세게 치지 말고, 배럴 가운데가 지나가는 자리부터 보자.”'),f.day);
  }
  if(!wasPost&&w.post&&w.post.seeds.flat().includes(p.team))story(c,'october-'+w.year,'bullpen','10월에도 유니폼을 입는다','원정 가방을 풀기도 전에 포스트시즌 명단이 붙었다. 정규 시즌 성적으로 자리를 얻었다.',f.day);
  if(w.champion){
    if(w.champion===p.team){c.titles++;c.xp+=100;ledger(p,120000,'우승 보너스',f.day);}
    const year={year:w.year,team:p.team,w:c.wins,l:c.losses,champion:w.champion,line:seasonNumbers(c),playoffs:seasonNumbers(c,true),
      records:structuredClone(w.records),bracket:playoffBracket(w),seeds:structuredClone(w.post?.seeds||[]),
      transactions:(p.transactions||[]).filter(t=>t.year===w.year),term:p.contractTerm?{...p.contractTerm}:null};
    p.history.unshift(year);
    story(c,'winter-'+w.year,w.champion===p.team?'champion':'contract',w.champion===p.team?'마운드에 모인 아홉 명':'겨울에 도착한 계약서',
      clubName(w.champion)+'의 우승으로 시즌이 끝났다. 에이전트가 다음 시즌의 연봉과 역할이 적힌 제안을 가져왔다.',f.day);
  }
  c.game=null;
  const tradeWindow=!w.champion&&openTradeMarket(c);
  if(tradeWindow)story(c,'trade-'+w.year,'contract','에이전트의 부재중 전화','다른 구단에서 투타 기록을 보고 연락했다. 7월 말까지 제안을 비교하고 지금 팀에 남을 수도 있다.',f.day);
  onGameSettled(c,g,report,tradeWindow);
  if(w.champion){
    p.history[0].goals=structuredClone(p.meta.goals);
    settleSeasonAwards(c);
  }
  inviteWbcIfReady(c);
  c.last=(win?'승리':'패배')+' · '+f.away+' '+g.away+' – '+g.home+' '+f.home+' · '+money(pay+bonus+report.contractBonus);
  return c.last;
}
export function delegateGame(c){
  if(c.game)return false;
  if(allStarFixture(c))return delegateAllStarGame(c);
  if(!upcoming(c).length)return false;
  return simulateProGame(c,startProGame(c));
}
// Batch delegation stops on new decisions. A pending invitation never repeats
// its stop, and the last chance to sign isn't skipped by a long batch.
export function delegateSpan(c,count){
  const p=c.pro,limit=Math.min(30,Math.max(0,Math.trunc(count)||0));
  let played=0,reason='';
  if(!p||c.game||p.meta?.wbc?.status==='active'||p.meta?.allStar?.status==='active')return {played,reason:'대회 일정 확인'};
  const checkpoint=()=>{
    const w=marketWindow(c);
    return {open:!!w&&!w.winter,received:p.tradeMarket?.year===p.world.year,left:w?.left,last:w?.left===0,
      round:p.world.post?.round??-1,asg:p.meta?.allStar.status,wbc:p.meta?.wbc.status};
  };
  while(played<limit){
    const before=checkpoint();
    if(before.last&&limit>1){reason='오늘이 이적 마감일입니다. 제안을 확인하거나 1경기만 위임하세요.';break;}
    if(!delegateGame(c))break;
    played++;
    const after=checkpoint();
    if(p.world.champion)reason='시즌 종료 · 다음 시즌 계약';
    else if(before.round!==after.round)reason=before.round<0?'포스트시즌 진출':'다음 시리즈 진출';
    else if(!before.received&&!before.open&&after.open)reason='이적 제안 도착';
    else if(after.last)reason='7월 31일 이적 마감일 · 다음 경기 전에 결정하세요.';
    else if(before.left>3&&after.left<=3)reason='7월 31일 이적 마감 임박';
    else if(before.asg!==after.asg&&after.asg==='invited')reason='올스타 초청';
    else if(before.wbc!==after.wbc&&after.wbc==='invited')reason='대표팀 초청';
    else if(p.recent[0]?.contractBonus)reason='계약 보너스 달성';
    if(reason)break;
  }
  return {played,reason};
}
export function delegateNotice(result){
  const count=result.played?result.played+'경기 위임 완료':'';
  return [count,result.reason].filter(Boolean).join(' · ')||'대회 일정을 확인하세요.';
}
export function simulateProGame(c,g){
  const m=g.proMatch,player=proPlayer(c);
  const skill=grades(player,c).map((value,i)=>m.wbc||m.allStar?Math.max(value,player.stats[i]):value);
  const stats=c.pro.meta?.baseballOnly?progressionSummary(c).stats:null;
  const index=m.wbc?3001+m.fixture.round:m.allStar?4001:c.pro.world.cursor+1;
  const rng=randomFor(c.pro.seed+Math.imul(index,1723)+m.fixture.day*31+(m.fixture.number||0));
  const arsenal=equippedPitches(c),secondaries=arsenal.slice(1);
  while(!g.done){
    const {role}=advanceCareerTurns(c,g,rng);if(!role)break;
    const pitching=role==='pitch',good=(pitching?skill[3]:skill[1])-65,n=rng();
    let call;
    if(stats){
      call=simulatedCall(stats,pitching,!!(g.bases[1]||g.bases[2]),n,rng());
    }else{
      call=n<(pitching?.33:.35)?'ball':n<.63?'strike':n<.79?'foul':null;
      if(!call){const q=rng(),hit=.33+(pitching?-1:1)*good*.004;
        call=q<hit*.63?'single':q<hit*.82?'double':q<hit*.84?'triple':q<hit?'home':q<.70?'ground':'fly';}
    }
    const detail=rng(),sector=Math.floor(detail*3);
    const result=countPitch(g,call,detail<.25,{source:'simulated',sector,fielder:call==='fly'?4+sector:Math.floor(detail*4)});
    const speedRoll=rng(),pitchRoll=rng();
    const type=pitchRoll<.55||pitching&&!secondaries.length?'fast':pitching?secondaries[Math.floor((pitchRoll-.55)/.45*secondaries.length)]:'slider';
    const pitch=(120+skill[2]*.25+speedRoll*8)*PITCH_CATALOG[type].mph/91;
    recordProPitch(c,g,result,role,{pitch,type,exit:call==='home'?149:0});
  }
  return settleProGame(c,g)!==null;
}
