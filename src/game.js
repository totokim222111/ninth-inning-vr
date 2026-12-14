import {v,sub,scale,length,clamp,makeBall,advance,atPlane,zoneTouch,aimedPitch,playerPitch,releasePocket,pocketSize,prediction,spinFor,pitchTypes,calibratedSpeed,sweptContact,timingContact,batShapeContact,impact,swingPose,screenSwingPose,batterMotion,createBattedFlight,inFair,STEP,RADIUS} from './physics.js';
import {newGame,opponent,lockGameHands,normalizeHands,playerHands,playerSlot,countPitch,applyFieldResult,applyRunningResult,advanceTeammates,recordPitch,finishGame,grades} from './league.js';
import {bags,baseName,defensePositions,fieldBallAt,planFieldPlay,resetDefense,resetBallAt} from './field-play.js';
import {getLeads,getRunningDefense,chooseSteal,stealIsLive,planSteal,planPickoff,sampleRunningTrack} from './running-game.js';
import {PITCH_DURATION,PITCH_RELEASE_TIME,PITCH_GATHER_TIME,PITCH_STRETCH_DURATION,PITCH_STRETCH_RELEASE_TIME,PITCH_STRETCH_GATHER_TIME} from './pitch-motion.js';
import {cueForImpact} from './bat-feedback.js';
import {startProGame,advanceCareerTurns,recordProPitch,settleProGame,seasonControls,duties} from './pro-career.js';
import {roundLength,newRound,sectorForVelocity,outfieldSector,readPitch,swingAtFront,plateHistory,catcherCall,opponentPitch,familiarity,battingSituation,situationWon,judgePitch,logPitch,award,atBatChallenges,challengeWon,pitchTendency,pitchingLoad} from './duel.js';
import {activePitchWheel,equippedPitches} from './pitches.js';
import {battingAssist,releaseAssist,batMotion,crossingRead,swingReadout,timingAdvice} from './diamond-input.js';
import {createZoneController} from './vr-gestures.js';
import {randomFor} from './season.js';
import {dismissTutorial as markTutorialSeen,tutorialForTurn} from './tutorial.js';
const types=Object.keys(pitchTypes);
const labels={ball:'볼',strike:'스트라이크',strikeout:'삼진 아웃',walk:'볼넷',foul:'파울',fly:'뜬공 아웃',ground:'땅볼 아웃',single:'안타',double:'2루타',triple:'3루타',home:'홈런',choice:'야수선택',doublePlay:'병살',pickoffSafe:'귀루 세이프',pickoffOut:'견제 아웃',balk:'보크',stolenBase:'도루 성공',caughtStealing:'도루 저지'};
const random=(a,b)=>a+(b-a)*Math.random();
const scatter=()=>Math.random()+Math.random()-1;
const windup={duration:PITCH_DURATION,release:PITCH_RELEASE_TIME,gather:PITCH_GATHER_TIME};
const stretch={duration:PITCH_STRETCH_DURATION,release:PITCH_STRETCH_RELEASE_TIME,gather:PITCH_STRETCH_GATHER_TIME};
const noZoneMods={};
export function createGame(settings,hooks){
 const s={active:false,paused:false,phase:'menu',role:'bat',g:null,ball:null,type:'fast',selected:'fast',metrics:{},
   title:'',detail:'',metricLine:'',clock:0,timer:0,armTime:-1,follow:0,deskSwing:null,inPlay:null,animation:null,mark:null,fastForward:false,fastRate:1,hotCombo:0,
   batOpener:false,
   get waitForBat(){return this.phase==='lead'&&(settings.batReady==='pitch'||settings.batReady==='plate'&&this.batOpener);},
   batteryStreak:0,lastSignEffect:null,tutorial:null,zone:createZoneController(),gesturePlate:0};
 let profile,grade,motion=windup,afterContact=false,seenZone=false,bounced=false,ai=null,manualSwing=false,previousBat=null,pitchRead=null,homeSoundPlayed=false,plateCross=null;
 let controls=settings;
 let perkMods={};
 const swingHistory=[];
 let pendingSign=null;
 function dismissTutorial(){
   if(!s.tutorial)return false;
   markTutorialSeen(settings,s.role);
   s.tutorial=null;
   hooks.onTutorialChange?.(true);
   return true;
 }
 function refreshTutorial(){
   s.tutorial=s.active&&s.phase!=='final'?tutorialForTurn(settings,s.role,!s.round):null;
   hooks.onTutorialChange?.(false);
 }
 function evaluateSign(type,mark){
   const target=s.call;
   const distance=mark&&target?.type===type?Math.hypot(mark.x-target.x,mark.y-target.y):Infinity;
   const exact=distance<=.14,close=distance<=.25;
   return {match:exact?'exact':close?'close':'miss',armSavedPct:exact?.35:close?.20:0,
     suppressPct:exact?.28:close?.15:0,streak:close?s.batteryStreak+1:0};
 }
 function settleSign(){
   if(!pendingSign)return;
   const effect=pendingSign;pendingSign=null;
   s.lastSignEffect=effect;s.batteryStreak=effect.streak;
   const match=s.g.proMatch;
   if(match){
     match.armSaved=(match.armSaved||0)+effect.armSavedPct;
     match.batteryStreak=effect.streak;match.lastSignEffect=effect;
   }
   if(effect.streak)creditZone(effect.match==='exact'?15+Math.min(10,effect.streak*3):10);
   hooks.onSignEffect?.(effect);
 }
 function updatePerks(pitchType=s.selected,opposite=false){
   const perks=s.round?null:hooks.getActivePerks?.(s,{pitchType,call:s.call,opposite});
   s.activePerks=perks?.active||[];perkMods=perks?.mods||{};
 }
 const multiplier=key=>{
   const scoring=s.pro&&s.role==='bat'&&(s.g?.bases?.[1]||s.g?.bases?.[2]);
   const clutch=scoring&&(key==='contact'||key==='timing')?controls?.clutchBoost||0:0;
   return 1+clamp((perkMods[key]||0)+clutch,0,.45);
 };
 const gesturesEnabled=()=>hooks.isXR()&&settings.vrGestures!==false;
 const canGesture=()=>s.active&&!s.paused&&gesturesEnabled();
 function publishZone(saveNow=false){
   const state=s.zone.snapshot();
   s.g.vrZone={charge:state.charge,used:state.used};
   if(saveNow)persist();
   hooks.onZoneState?.(state);
 }
 function addZoneCharge(amount){
   if(!s.active||!gesturesEnabled()||s.phase==='final')return s.zone.snapshot().charge;
   return creditZone(amount);
 }
 function creditZone(amount){
   const before=s.zone.snapshot().charge,charge=s.zone.addCharge(amount);
   if(charge!==before)publishZone();
   return charge;
 }
 function zoneStarted(){
   if(s.phase==='pitch'&&s.running&&s.catchPoint){
     const timeLeft=Math.max(0,s.catchPoint.time-s.ball.time);
     s.running=stealPlan(s.running.from,s.clock-stealStart+timeLeft/.72);
   }
   publishZone(true);
   return true;
 }
 const zoneEligible=()=>canGesture()&&s.phase!=='final';
 function activateZone(){return zoneEligible()&&s.zone.activate()&&zoneStarted();}
 function updateZoneHold(pressed,dt,eligible){
   return s.zone.updateHold(pressed,dt,eligible&&zoneEligible())&&zoneStarted();
 }
 function resetPlateGestures(){
   s.gesturePlate++;
   const wasActive=s.zone.snapshot().active;
   s.zone.endPlateAppearance();
   if(wasActive)publishZone();
 }
 function syncGestureSettings(){
   if(!gesturesEnabled()&&s.zone.snapshot().active){
     s.zone.endPlateAppearance();
     publishZone();
   }
 }
 function settleGestures(result,entry,plateEnded=result.completed){
   if(gesturesEnabled()){
     let charge=0;
     if(s.role==='bat'){
       if(s.metrics.contactKind==='barrel')charge+=28;
       if(result.hitBases>0)charge+=18;
       if(entry?.swung===false&&['ball','walk'].includes(result.kind))charge+=10;
     }else{
       if(result.kind==='strikeout')charge+=15;
     }
     addZoneCharge(charge);
   }
   if(plateEnded)resetPlateGestures();
 }
 function zoneMods(){return gesturesEnabled()?s.zone.mods(s.role):noZoneMods;}
 function pitchTimeScale(){return gesturesEnabled()?s.zone.timeScale('pitch'):1;}
 function batMargin(){return controls.batMargin*.01*(1+(zoneMods().batMargin||0))*multiplier('contact');}
 function batTiming(){return controls.batTiming*.001*(1+(zoneMods().batTiming||0))*multiplier('timing');}
 function pitchVelocity(speed,pitchFactor=1){
   const boost=clamp((perkMods.speedKmh||0)+(zoneMods().speedKmh||0),0,8)/3.6/pitchFactor;
   return boost||perkMods.velocity?Math.max(speed,Math.min(49/pitchFactor,speed*multiplier('velocity')+boost)):speed;
 }
 function pitchFatigue(){
   const m=s.pro?s.g.proMatch:null;
   return m?clamp(Math.max((30-m.stamina)/30,(m.armStrain-75)/25),0,1):0;
 }
 const availablePitches=()=>s.pro?equippedPitches(profile.career):types;
 function announcePitcherPull(){
   const m=s.g.proMatch;
   if(m?.finished&&m.pulledReason&&!m.pullAnnounced){
     m.pullAnnounced=true;
     hooks.onPitcherPull?.(m.pulledReason,m);
   }
 }
 function prepareChallenge(){
   s.challenge=null;
   if(s.round||s.role!=='bat')return;
   const g=s.g,id=[g.inning,g.half,g.plateApps].join('/');
   if(g.atBatChallenge?.id===id){s.challenge=g.atBatChallenge;return;}
   const options=atBatChallenges(g,s.round);
   if(options.length)s.challenge=g.atBatChallenge={id,options,chosen:null,autoLeft:3.5,resolved:false};
 }
 function chooseChallenge(id,quiet=false){
   const challenge=s.challenge;
   if(!s.active||s.paused||!challenge||challenge.chosen||challenge.resolved||!challenge.options.some(option=>option.id===id))return false;
   challenge.chosen=id;
   if(!quiet){persist();hooks.onChallengeChange?.();}
   return true;
 }
 function preparePitchHint(){
   s.pitchHint=null;
   if(!s.pro||s.role!=='bat')return;
   const chance=controls.readChance||0;
   const g=s.g,seed=profile.career.pro.seed^Math.imul(g.proMatch.fixture.day,7727)^Math.imul(g.plateApps+1,32749)^Math.imul(s.history.length+1,2311);
   if(chance&&randomFor(seed)()<chance)s.pitchHint='배합 분석 · '+pitchTendency(g,s.history);
 }
 function batHaloScale(){
   const m=batMargin()*(1+((grade?.[1]??65)-65)*.0015);
   if(m<=.005)return 0;
   const touch=!!hooks.isTouch?.();
   return clamp(m/.28,.45,1.35*multiplier('contact'))*(touch?1.18:1);
 }
 function batTimingWindow(){
   const touch=!!hooks.isTouch?.();
   const base=s.pro?controls.batTiming*.001+(touch?.020:0):Math.max(controls.batTiming*.001,touch?.118:.092);
   return Math.min(.235,clamp(base+(touch?.036:.022),.04,.175)*multiplier('timing'));
 }
 let liveFlight=null,forecast=null,fieldOptions=null;
 let actualPitch=null,oldBases=[],skip=0,delivery=null,readyAt=0,stealStart=0,stealLead=0,stealAlignment=null,runSeed=0,pendingCall=null,eventIndex=0,cpuCheck=false;
 function syncScore(){hooks.score(s.liveScore||s.g);}
 function status(title,detail=''){
   s.title=title;s.detail=detail;
   const board=s.liveScore||s.g;
   hooks.status(board?((s.round?'6구 승부':board.inning+'회 '+(board.half==='top'?'초':'말'))+'   /   '+(s.role==='pitch'?'마운드':'타석')):'',title,detail);
 }
 function metric(label,num,detail){
   s.metricLine=(num?Math.round(num)+' km/h  ·  ':'')+(detail||'');
   hooks.metric(label,num,detail);
 }
 function persist(){if(profile&&!s.round)hooks.save(profile);}
 function recordResult(result){
   settleSign();
   if(s.round)return;
   if(s.pro){recordProPitch(profile.career,s.g,result,s.role,s.metrics);announcePitcherPull();}
   else recordPitch(profile.career,result,s.role,s.metrics);
   if(s.role==='bat'&&situationWon(s.situation,result)){
     if(!s.g.proMatch?.wbc)profile.career.xp+=2;
     s.history.at(-1).teamPlay=s.situation;
   }
 }
 function playContext(){
   const g=s.g,m=g.proMatch;
   const lead=(g.home-g.away)*(m?.ownSide===0?-1:1);
   return {balls:g.balls,strikes:g.strikes,risp:!!(g.bases[1]||g.bases[2]),inning:g.inning,
     rival:!!m?.rival,save:!!m?.entered&&m.duty!=='starter'&&m.protectedLead&&lead>0&&g.inning>=8&&
       (m.saveChance||m.outs>=8)};
 }
 function resolveProgress(result,entry,context){
   if(s.round)return;
   const xp=(id,amount)=>hooks.onPerkXp?.(id,amount);
   const m=s.g.proMatch,hit=result.hitBases>0,out=result.outsMade>0||result.kind==='strikeout';
   if(s.role==='bat'){
     if(hit){
       if(context.balls===0&&context.strikes===0)xp('first_pitch',20);
       if(context.risp)xp('clutch_risp',20);
       if(s.metrics.opposite)xp('oppo_power',20);
       if(context.inning>=7)xp('late_clutch',20);
       if(context.rival)xp('rival_killer',24);
     }
     if(context.strikes===2&&(hit||result.kind==='foul'))xp('two_strike',hit?18:8);
     const challenge=s.challenge;
     if(challenge&&!challenge.resolved&&result.completed){
       chooseChallenge('normal',true);
       challenge.resolved=true;
       challenge.won=challengeWon(challenge.chosen,result);
       const option=challenge.options.find(item=>item.id===challenge.chosen);
       if(challenge.won)xp(option.perkId,option.xp*4);
       hooks.onChallengeResult?.(challenge.won,option);
     }
   }else{
     if(entry.distance!=null&&entry.distance<=.12&&entry.type===s.call?.type)xp('battery_sync',12);
     if(out){
       xp('inning_eater',8);
       if(context.risp)xp('escape_artist',16);
       if(context.save)xp('closer_instinct',22);
       if(m?.afterTrouble)xp('poker_face',16);
     }
     if(result.kind==='strikeout'){
       if(context.strikes===2)xp('doctor_k',20);
       if(context.rival)xp('rival_killer',24);
     }
     if(m&&result.completed)m.afterTrouble=hit||result.runs>0;
   }
   updatePerks(s.type,s.metrics.opposite);
 }
 function currentDefense(){
   const spots=s.recovery?defensePositions(s.recovery,s.recovery.t):s.alignment?.slice();
   if(s.running&&spots&&(s.phase!=='result'||!s.recovery))for(const f of s.running.fielders)spots[f.id]=sampleRunningTrack(f.frames,s.runTime);
   return spots;
 }
 function regroup(from,to,owner=null,returnToMound=true){
   s.recovery=resetDefense(from,to,owner,returnToMound);s.recovery.t=0;
 }
 function start(role,p,mode='career',best=0){
   profile=p;grade=grades(p.player,p.career);s.role=role;
   s.round=mode==='six'?newRound(best):null;s.history=[];s.call=null;s.sector=null;
   const career=s.round?{...p.career,hands:playerHands(p.career),game:null}:p.career;
   s.pro=!!p.career.pro&&!s.round;
   const oldOpp=p.career.game?.homeCode===p.team?p.career.game.awayCode:p.career.game?.homeCode;
   s.g=s.pro?startProGame(career):career.game||newGame(p.team,oldOpp||opponent(career,p.team));
   if(!s.g)return false;
   career.game=s.g;controls=s.pro?seasonControls(career,p.player):settings;
   s.playerHands=lockGameHands(career,s.g);
   s.pitcherHand=s.playerHands.throwHand;s.batterHand=s.playerHands.batHand;
   s.active=true;s.paused=false;s.clock=0;s.animation=null;s.mark=null;s.lastOutcome=null;s.metrics={};s.recovery=null;s.running=null;s.fastForward=false;s.fastRate=1;s.hotCombo=0;s.challenge=null;s.pitchHint=null;s.activePerks=[];perkMods={};plateCross=null;
   s.batteryStreak=s.g.proMatch?.batteryStreak||0;
   s.lastSignEffect=s.g.proMatch?.lastSignEffect||null;
   pendingSign=null;
   s.zone.resetGame(s.round?null:s.g.vrZone);resetPlateGestures();
   prepare(true);return true;
 }
 function situationBrief(g,skipped){
   const on=g.bases.map((x,i)=>x?(i+1):'').filter(Boolean);
   const runners=on.length?on.join('·')+'루':'주자 없음';
   const parts=[];
   if(skipped){
     parts.push('동료 '+skipped+'타석 진행');
     const lastPlay=g.playLog?.at(-1);
     if(lastPlay)parts.push(lastPlay);
   }
   parts.push(g.outs+'사 '+runners);
   if(g.away||g.home)parts.push(g.awayCode+' '+g.away+'–'+g.home+' '+g.homeCode);
   return parts.join(' · ');
 }
 function prepare(initial=false){
   const round=s.round;
   s.fastForward=false;s.fastRate=1;homeSoundPlayed=false;
   hooks.banner?.(null);
   if(round?.played===roundLength){
     s.phase='final';s.awaitNext=false;s.liveScore=null;s.call=null;s.sector=null;
     syncScore();
     const highlights=s.role==='bat'
       ?[round.maxExit?'최고 '+Math.round(round.maxExit)+' km/h':'',round.maxDistance?'최장 '+Math.round(round.maxDistance)+' m':'',
         round.barrels?'정타 '+round.barrels+'회':'',round.points>round.previousBest?'개인 최고 경신':'최고 '+round.best+'점']
       :[round.maxPitch?'최고 '+Math.round(round.maxPitch)+' km/h':'','코스 적중 '+(round.exactCalls||0)+'/'+roundLength,
         round.points>round.previousBest?'개인 최고 경신':'최고 '+round.best+'점'];
     status(round.points+'점 · 6구 종료',highlights.filter(Boolean).join(' · '));
     return;
   }
   let returning=!initial&&(s.recovery||s.running)?currentDefense():null;
   liveFlight=null;forecast=null;fieldOptions=null;swingHistory.length=0;
   delivery=null;pendingCall=null;s.awaitNext=false;s.field=null;s.fieldBall=null;s.running=null;s.fieldTime=0;s.runTime=0;s.ballHidden=false;s.liveScore=null;
   const g=s.g;
   if(g.done){s.phase='final';status('경기 종료',profile.career.last+' · 버튼으로 다음 경기');return;}
   const previousRole=s.role,alreadyPitched=g.proMatch?.entered;
   if(round){
     // Each attempt starts at an empty diamond. Fair balls still get a full live
     // fielding play before the next attempt can use the field.
     g.half=s.role==='bat'?'bottom':'top';g.line=[0,playerSlot];
     g.bases=[false,false,false];g.balls=0;g.strikes=0;g.outs=0;g.home=0;g.away=0;g.disengagements=0;skip=0;
   }else if(s.pro){
     const turn=advanceCareerTurns(profile.career,g);skip=turn.skipped;
     announcePitcherPull();
     if(turn.role)s.role=turn.role;
     if(previousRole!==s.role||skip){returning=null;s.recovery=null;}
     s.history=plateHistory(g,s.role);
   }else{skip=advanceTeammates(g,s.role);s.history=plateHistory(g,s.role);}
   if(s.pro&&(initial||previousRole!==s.role))hooks.position?.(s.role);
   syncScore();
   if(g.done){completeGame();return;}
   grade=grades(profile.player,profile.career);
   if(s.pro)controls=seasonControls(profile.career,profile.player);
   // Treat the six-pitch drill as one turn. Resume in a fresh stance and
   // avoid asking again after a pickoff during the same plate appearance.
   s.batOpener=initial||previousRole!==s.role||(!round&&!g.strikes&&!g.balls&&!g.disengagements);
   s.phase=s.role==='bat'?'lead':'ready';s.timer=s.role==='bat'?(s.pro&&(initial||s.role!==previousRole)?2.1:initial?1.22:.80):0;
   s.pitcherHand=s.role==='pitch'?s.playerHands.throwHand:g.opponentHands.throwHand;
   const side=g.half==='top'?0:1,slot=g.line[side];
   s.batter={side,slot};
   s.batterHand=s.role==='bat'?s.playerHands.batHand:g.opponentHands.batHands[slot];
   const available=availablePitches();
   if(!available.includes(s.selected)){s.selected=available[0]||'fast';hooks.selected(s.selected);}
   s.call=s.role==='pitch'?catcherCall(g,s.batterHand,s.history,round,s.pro?available:null):null;
   refreshTutorial();
   prepareChallenge();preparePitchHint();updatePerks();
   s.sector=round&&s.role==='bat'?round.sectors[round.played]:null;
   s.situation=!round&&s.role==='bat'?battingSituation(g):null;
   readyAt=s.clock;s.leads=getLeads(g,0);s.alignment=getRunningDefense(g,s.batterHand);g.disengagements??=0;
   if(returning){
     regroup(returning,s.alignment);
     const battery=Math.max(s.recovery.arrivals[7],s.recovery.arrivals[8]);
     if(s.role==='bat')s.timer=Math.max(s.timer,battery);
     else if(battery>0){s.phase='regroup';s.timer=battery;}
   }
   s.stretch=g.bases.some(Boolean);motion=s.stretch?stretch:windup;
   cpuCheck=s.role==='bat'&&g.bases.some(Boolean)&&g.disengagements<2&&Math.random()<.17;
   s.ball=null;s.deskSwing=null;s.inPlay=null;s.animation=null;s.armTime=-1;s.follow=0;s.held=false;
   s.swingLoud=false;manualSwing=false;previousBat=null;ai=null;afterContact=false;seenZone=false;bounced=false;pitchRead=null;plateCross=null;
   const pitchHint=()=>hooks.isXR()?'구종을 정하고 검지 트리거를 쥐세요':'구종과 코스를 정하고 투구 버튼을 꾹 누르세요';
   const batHint=()=>{
     if(skip)return situationBrief(g,skip);
     const combo=s.hotCombo>=2?`◆ ${s.hotCombo}연속 정타 · `:'';
     if(g.strikes===2)return combo+'2스트라이크 · 배트 주변 영역까지 활용해 커트하세요';
     const last=s.history.at(-1);
     if(last?.type&&pitchTypes[last.type])return combo+'직전 '+pitchTypes[last.type].name+(last.zone?' (존 안)':' (볼)')+' · 릴리스 주목';
     return combo+(hooks.isXR()?'투수의 손을 보고 배트를 앞으로 휘두르세요':'투수의 릴리스와 타이밍 링을 보세요');
   };
   status(s.phase==='regroup'?'수비 복귀':s.role==='bat'?'타석 준비':'투구 준비',s.role==='bat'?batHint():s.phase==='regroup'?'투수와 포수가 자리로 돌아옵니다':pitchHint());
   if(s.pro&&(initial||previousRole!==s.role))status(s.role==='bat'?profile.player.name+' · 3번 타석':alreadyPitched?'마운드 복귀':duties[g.proMatch.duty]+' 등판',s.role==='bat'?situationBrief(g,skip):g.inning+'회 · '+situationBrief(g,0));
   if(!round&&g.balls===0&&g.strikes===0){
     const scoring=g.bases[1]||g.bases[2];
     if(scoring&&g.inning>=6)hooks.sound('charge',.88);
     else if(scoring||initial||previousRole!==s.role)hooks.sound('walkup',.72);
   }
   if(initial||previousRole!==s.role)metric('구속',0,s.role==='pitch'?pitchTypes[s.selected].name:'첫 투구 대기');
   persist();
 }
 function completeGame(){
   if(s.zone.snapshot().active)resetPlateGestures();
   const note=s.pro?settleProGame(profile.career,s.g):finishGame(profile.career,s.g);persist();s.phase='final';s.awaitNext=false;s.fastForward=false;s.fastRate=1;
   if(!s.field){s.ball=null;s.inPlay=null;}s.animation=null;syncScore();
   status('경기 종료',note+(s.pro?' · 구단 복귀':' · 다음 경기 준비'));hooks.sound(((s.g.home>s.g.away)===(s.g.proMatch?.ownSide!==0))?'win':'out',.86);
   if(note&&s.pro)hooks.onSettled?.(s.g,profile.career);
 }
 function leave(){
   if(s.active)resetPlateGestures();
   if(s.active)persist();
   hooks.banner?.(null);
   s.active=false;s.paused=false;s.phase='menu';s.held=false;s.ball=null;s.inPlay=null;s.animation=null;s.deskSwing=null;s.mark=null;s.armTime=-1;s.follow=0;s.fastForward=false;s.fastRate=1;
   previousBat=null;ai=null;delivery=null;s.field=null;s.running=null;pendingCall=null;s.fieldBall=null;
   liveFlight=null;forecast=null;fieldOptions=null;s.recovery=null;swingHistory.length=0;
   s.round=null;s.pro=false;s.history=[];s.call=null;s.sector=null;pitchRead=null;plateCross=null;s.hotCombo=0;controls=settings;
 }
 function select(type){
   if(!availablePitches().includes(type)||s.active&&(s.held||!['ready','lead'].includes(s.phase)))return;
   s.selected=type;if(s.active)updatePerks();hooks.selected(type);
   if(s.active&&s.role==='pitch'&&s.phase==='ready')status('투구 준비',pitchTypes[type].name+(hooks.isXR()?' · 트리거를 꾹 쥐면 구종 고정 · 검지를 놓으면 투구':' · 코스를 찍고 투구 버튼을 꾹 누르세요'));
 }
 function cycle(dir){
   const available=availablePitches();
   select(available[(available.indexOf(s.selected)+available.length+dir)%available.length]);
 }
 function grab(){
   if(!s.active||s.paused||s.role!=='pitch'||s.phase!=='ready')return false;
   s.held=true;s.phase='held';s.grabAt=s.clock;s.readMove=false;s.lastOutcome=null;
   if(!hooks.isXR()) s.armTime=0;
   const xrMode=hooks.isXR();
   const guide=xrMode&&releaseAssist(settings.vrRelease,controls.pitchAssist)>0&&settings.zone;
   const lockedName=pitchTypes[s.selected]?.name||'구종';
   status('릴리스 준비 · '+lockedName+' 고정',xrMode?(guide?'구종 고정됨 · 어깨 앞의 호 안에서 검지 트리거를 놓으세요':'구종 고정됨 · 던지는 방향으로 팔을 휘두른 뒤 놓으세요'):lockedName+' 고정 · 파워 게이지에 맞춰 손을 놓으세요');return true;
 }
 function cancel(){
   if(s.phase==='held'||s.phase==='delivery'){
     s.held=false;s.phase='ready';s.armTime=-1;delivery=null;s.running=null;status('투구 준비',pitchTypes[s.selected].name);
   }
   previousBat=null;
 }
 function weakThrow(backward=false){cancel();status('다시 쥐세요',backward?'미트 쪽으로 손이 나갈 때 검지를 놓으세요':'릴리스 직전 손을 조금 더 빠르게 움직이세요');}
 function stealPlan(from,catchAt,catchPoint){
   let seed=runSeed;const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
   return planSteal(s.g,from,stealLead,{pitchCatchTime:catchAt,catchPoint,leads:s.leads,starts:stealAlignment,batterHand:s.batterHand,rng});
 }
 function breakForBase(untilRelease,headStart=0){
   const from=chooseSteal(s.g,Math.random,{pitchCatchTime:untilRelease+headStart+.48});
   if(from==null)return;
   stealStart=s.clock-headStart;stealLead=s.leads[from];stealAlignment=currentDefense();runSeed=Math.floor(Math.random()*4294967296);
   s.running=stealPlan(from,headStart+untilRelease+.46);s.runTime=headStart;
 }
 function firstMove(){
   if(s.phase!=='held'||s.readMove||s.paused||!hooks.isXR())return;
   s.readMove=true;breakForBase(.85);
 }
 function pickoff(base){
   if(!s.active||s.paused||!['ready','lead'].includes(s.phase)||!s.g.bases[base])return false;
   const p=planPickoff(s.g,base,s.leads[base],s.pitcherHand,{leads:s.leads,starts:currentDefense(),batterHand:s.batterHand});
   if(!p)return false;
   s.running=p;s.runTime=0;stealStart=s.clock;s.phase='running';s.armTime=-1;s.lastOutcome=null;s.ballHidden=false;
   s.ball=makeBall(p.ball[0],v());s.mark=null;eventIndex=0;s.field=null;
   status(baseName(base)+' 견제','주자가 귀루합니다');hooks.release();return true;
 }
 function beginPitch(ball,type,raw=0){
   updatePerks(type);
   const flutter=pitchTypes[type].special.flutter;
   if(flutter)ball.meta={flutter,phase:Math.random()*Math.PI*2,hand:s.pitcherHand==='left'?-1:1};
   swingHistory.length=0;
   s.type=type;s.ball=ball;s.phase='pitch';s.held=false;s.inPlay=null;s.mark=null;s.animation=null;s.lastOutcome=null;
   manualSwing=false;previousBat=null;seenZone=false;bounced=false;afterContact=false;s.swingLoud=false;plateCross=null;
   actualPitch={...ball.p};s.catchPoint=prediction(ball,.52);pitchRead=readPitch(ball);
   s.metrics={pitch:length(ball.vel)*3.6,rawThrow:raw,type,release:{...ball.p}};
   if(s.role==='pitch'&&hooks.isXR()&&!s.readMove)breakForBase(0,clamp(s.clock-(s.grabAt??s.clock),0,.20));
   if(s.running)s.running=stealPlan(s.running.from,s.clock-stealStart+(s.catchPoint?.time||.52)/pitchTimeScale());
   pendingSign=s.role==='pitch'?evaluateSign(type,pitchRead.mark):null;
   const suppress=pendingSign?.suppressPct||0;s.metrics.signSuppress=suppress;
   if(s.role==='pitch'){
     if(hooks.isXR())dismissTutorial();
     const plate=pitchRead.front, strength=grade[4]*.00075;
     if(plate){
       s.metrics.crossing={x:plate.x,y:plate.y,z:plate.z};
       const awayX=Math.max(0,Math.abs(plate.x)-.21),awayY=Math.max(0,.50-plate.y,plate.y-1.14);
       const miss=Math.hypot(awayX,awayY);
       const repeats=familiarity(s.history,type,plate);
       const protect=s.g.strikes===2?.11:0,patient=s.g.balls===3?.14:0;
       const induce=clamp(perkMods.induce||0,0,.20);
       const chase=clamp((miss<.01?.82:.57-1.85*miss)+protect-patient+repeats*.055+(miss>.01?induce*.32:0),.03,.97);
       if(Math.random()<chase&&plate.time>0.08){
         const spread=(.10+(type==='fast'?0:.048)+strength)*(1-repeats*.16)*(1+induce)*(1+suppress);
         const pace=random(.92,1.11);
         ai={start:plate.time-.106/pace+scatter()*(.020+strength*.16)*(1-repeats*.20)*(1+suppress),
           aim:v(plate.x+scatter()*spread,clamp(plate.y+scatter()*spread,.32,1.39),-.41),pace};
       }else ai=null;
     }else ai=null;
     metric('구속',s.metrics.pitch,pitchTypes[type].name+' · 릴리스 '+(ball.p.y).toFixed(2)+' m');
   }else metric('구속',s.metrics.pitch,'');
   status(s.role==='bat'?'투구':'승부 중',s.role==='bat'?'공을 보고 스윙하세요':pitchTypes[type].name);
   hooks.sound('pitch',clamp(s.metrics.pitch/165,.32,.92));hooks.release(ball.p,type,s.metrics.pitch);
 }
 function aiPitch(){
   const {type,target}=opponentPitch(s.g,s.batterHand,s.history,s.round);
   const side=s.pitcherHand==='left'?-1:1,o=hooks.pitchOrigin()||v(-.44*side,1.98,-16.94);
   const speed=(pitchTypes[type].mph+random(-4,3))*.44704*settings.pitchPace;
   beginPitch(aimedPitch(o,target,speed,spinFor(type,side)),type);
 }
 function releaseFit(sample){
   const center=sample.pocket||releasePocket(v(0,1.88,-18.3),s.pitcherHand);
   const dist=Math.hypot((sample.origin.x-center.x)/pocketSize.x,(sample.origin.y-center.y)/pocketSize.y,(sample.origin.z-center.z)/pocketSize.z);
   const direct=settings.vrRelease==='direct';
   const isPerfect=!direct&&dist<=.68&&sample.direction.z>.91&&(sample.raw||0)>=5.2;
   return {center,dist,direct,isPerfect};
 }
 function trackedPitch(sample,fit=releaseFit(sample)){
   const {origin,direction,speed,spinQ}=sample;
   const kind=s.selected,fatigue=pitchFatigue();
   let spin=scale(spinFor(kind,s.pitcherHand==='right'?1:-1,grade[4]),multiplier('spin')*(1-.08*fatigue));
   spin=hooks.spinRotate(spin,spinQ);
   if(fit.isPerfect)spin=scale(spin,1.07);
   const velocity=pitchVelocity(speed,pitchTypes[kind].mph/91)*(1-.065*fatigue);
   const command=Math.min(100,grade[3]*multiplier('command'))-6*fatigue;
   const baseAssist=controls.pitchAssist*multiplier('command')*(1-.035*fatigue);
   const assistance=releaseAssist(settings.vrRelease,baseAssist+(zoneMods().pitchAssist||0));
   return playerPitch(origin,direction,velocity,spin,kind,fit.center,command,assistance);
 }
 function releaseVR(sample){
   if(s.phase!=='held'||s.paused)return;
   const fit=releaseFit(sample),{center,dist,direct,isPerfect}=fit;
   const pitched=trackedPitch(sample,fit);
   if(isPerfect){hooks.sound('perfect',.75);hooks.haptic(.72,34);}
   else hooks.haptic(.55,24);
   beginPitch(pitched,s.selected,sample.raw);
   s.metrics.releaseOffset={x:Math.round((sample.origin.x-center.x)*100),y:Math.round((sample.origin.y-center.y)*100),z:Math.round((sample.origin.z-center.z)*100)};
   s.metrics.vrRelease=settings.vrRelease||'standard';
   s.metrics.releaseQuality=direct?'direct':isPerfect?'perfect':dist>1?'wide':'normal';
   if(isPerfect)hooks.callout?.({kind:'perfect',title:'PERFECT RELEASE',sub:pitchTypes[s.selected].name+' · '+Math.round(s.metrics.pitch)+' km/h'});
 }
 function releaseScreen(aim,raw,quality='normal'){
   if(s.phase!=='held'||s.paused)return;
   delivery={aim:{...aim},raw,type:s.selected,side:s.pitcherHand==='right'?1:-1,quality};
   s.phase='delivery';s.held=false;
   breakForBase(Math.max(0,motion.release-s.armTime));
   status('투구 동작',pitchTypes[s.selected].name+(quality==='perfect'?' · 퍼펙트 릴리스':quality==='over'?' · 오버파워':''));
 }
 function launchDelivery(){
   const {aim,raw,type,side,quality='normal'}=delivery;delivery=null;
   const fatigue=pitchFatigue();
   let spin=scale(spinFor(type,side,grade[4]),multiplier('spin')*(1-.08*fatigue));
   if(quality==='perfect')spin=scale(spin,1.08);
   const base=calibratedSpeed(raw,controls.throwGain,controls.throwPower,grade[2],true)*pitchTypes[type].mph/91;
   const speed=pitchVelocity(base)*(1-.065*fatigue);
   const o=hooks.pitchOrigin();
   const jitterScale=quality==='perfect'?.32:quality==='over'?1.85:1;
   const jitter=(100-grade[3]+12*fatigue)*.00045*jitterScale/multiplier('command');
   const target=v(aim.x+scatter()*jitter,aim.y+scatter()*jitter,-.216);
   if(quality==='perfect'){hooks.sound('perfect',.82);hooks.haptic?.(.62,28);}
   const arc=pitchTypes[type].special.eephusArc?pitchTypes[type].special:undefined;
   beginPitch(aimedPitch(o,target,Math.max(11,speed),spin,arc),type,raw);
   if(quality==='perfect')hooks.callout?.({kind:'perfect',title:'PERFECT RELEASE!',sub:pitchTypes[type].name+' · '+Math.round(s.metrics.pitch)+' km/h'});
   else if(quality==='over')hooks.callout?.({kind:'over',title:'OVERPOWER',sub:'힘이 들어가 제구가 흔들립니다'});
 }
 function swing(aim){
   if(s.role!=='bat'||s.paused||s.phase!=='pitch'||s.deskSwing||manualSwing)return;
   chooseChallenge('normal');
   s.deskSwing={start:s.clock,aim:{...aim,z:-.41},side:s.batterHand==='right'?1:-1,pace:1.18};
   manualSwing=true;s.swingLoud=true;hooks.sound('swing',.66);
 }
 function deskPose(){const sw=s.deskSwing;if(!sw)return null;const t=s.clock-sw.start;if(t>.37)return null;return screenSwingPose(t,sw.aim,sw.side,sw.pace);}
 function finish(call){
   const g=s.g,detail=s.inPlay,m=s.metrics;
   const wasSwing=afterContact||manualSwing||s.role==='pitch'&&s.swingLoud;
   const projected=afterContact&&!s.mark;
   const reachedSector=m.reachedSector;
   const foulCatch=detail?.kind==='fly'&&detail.pickup&&!inFair(detail.pickup);
   const entry=judgePitch({role:s.role,type:s.type,mark:projected?pitchRead?.mark:s.mark,
     zone:afterContact?pitchRead?.zone:seenZone,swung:wasSwing,call:foulCatch?'foulCatch':call,sector:reachedSector??m.sector,
     reachedSector,target:s.call,requestedSector:s.sector,hand:s.batterHand,projected,timingMs:m.swingTiming});
   if(s.role==='pitch'&&bounced&&!entry.mark){entry.note='원바운드 투구';entry.location='홈 앞에서 바운드';}
   const liveSteal=s.running?.kind==='steal'&&stealIsLive(g,s.running.from,call);
   if(!liveSteal)logPitch(s.history,entry);
   if(s.round){
     award(s.round,entry);
     s.round.maxPitch=Math.max(s.round.maxPitch||0,m.pitch||0);
     s.round.maxExit=Math.max(s.round.maxExit||0,m.exit||0);
     if(detail?.distance)s.round.maxDistance=Math.max(s.round.maxDistance||0,detail.distance);
     if(m.contactKind==='barrel')s.round.barrels=(s.round.barrels||0)+1;
     if(call==='home')s.round.homers=(s.round.homers||0)+1;
     if(s.role==='pitch'&&entry.distance!==null&&entry.distance<=.12)s.round.exactCalls=(s.round.exactCalls||0)+1;
     if(s.role==='pitch'&&entry.success)hooks.sound('target',.55);
     if(s.round.played===roundLength){
       s.round.best=Math.max(s.round.best,s.round.points);
       s.round.best=hooks.roundFinished?.(s.role,s.round.best)??s.round.best;
     }
   }
   if(liveSteal){
     s.running=stealPlan(s.running.from,s.clock-stealStart,s.ball.p);
     pendingCall={call,entry};s.phase='running';eventIndex=0;s.ballHidden=false;
     status('포수 송구',baseName(s.running.to)+' 도루 시도 · '+labels[call]);
     const provisional={...g,bases:g.bases.slice(),line:g.line.slice(),paLog:undefined};countPitch(provisional,call);
     s.liveScore=provisional;hooks.score(provisional);hooks.sound('catch',.63);return;
   }
   const spots=s.field?defensePositions(s.field,s.fieldTime):currentDefense();
   s.running=null;oldBases=g.bases.slice();
   const half=g.half,inning=g.inning;
   const board=s.field?.result?{...g,line:g.line.slice()}:null;
   const context=playContext();
   const pa={sector:reachedSector??m.sector,fielder:detail?.fielder??s.field?.primary};
   const res=s.field?.result?applyFieldResult(g,s.field.result,pa):countPitch(g,call,false,pa);
   if(board)s.liveScore={...board,away:g.away,home:g.home,balls:0,strikes:0,outs:Math.min(3,board.outs+res.outsMade),bases:res.bases.slice()};
   recordResult(res);
   resolveProgress(res,entry,context);
   s.lastOutcome=res.kind;
   const roar=call==='home'?'home':res.runs>0?'score':res.kind==='strikeout'?'strikeout':res.kind==='doublePlay'?'doublePlay':res.hitBases>0?'hit':null;
   if(roar)hooks.crowd?.(roar,{half,runs:res.runs||0});
   s.animation=s.field?null:{moves:res.moves,oldBases,time:0,perBase:res.kind==='walk'?5.8:4.05};
   const zoneText=s.mark?' · '+(Math.abs(s.mark.x)<.18?'중앙':s.mark.x*(s.role==='pitch'?-1:1)<0?'좌측':'우측'):'';
   let info=call==='strike'?(wasSwing?'헛스윙':'루킹 스트라이크')+zoneText:
     call==='ball'?(bounced?'원바운드 투구':'존 바깥')+zoneText:'';
   if(call==='foul')info=(detail?.stands?'관중석 파울':'파울 라인 밖')+(g.strikes===2?' · 2스트라이크 유지':'');
   if(s.field?.result){
     const stamp=s.field.plays.filter(p=>p.out).map(p=>baseName(p.base)).join(' → ');
     const distance=detail.pickup?Math.round(Math.hypot(detail.pickup.x,detail.pickup.z))+' m 지점 포구':'담장 너머';
     info=[res.runs?res.runs+'득점':'',stamp?stamp+' 아웃':'',distance,board.outs+res.outsMade>=3?'공수 교대':''].filter(Boolean).join(' · ');
   }
   if(res.kind==='walk')info='볼넷 출루'+(res.runs?' · 밀어내기':'');
   if(s.role==='bat'&&wasSwing&&!afterContact){
     const feedback=swingReadout(m);
     if(feedback)info='헛스윙 · '+feedback;
   }
   if(s.role==='pitch'&&s.mark&&s.call){
     const miss=Math.round(Math.hypot(s.mark.x-s.call.x,s.mark.y-s.call.y)*100);
     if(Number.isFinite(miss))m.commandCm=miss;
   }
   if(m.targetHit)info='후원 표적 명중 · '+m.targetHit.name+(info?' · '+info:'');
   const longest=res.moves.reduce((n,[from,to])=>Math.max(n,to-from),0);
   const sameDefense=!g.done&&g.half===half&&g.inning===inning;
   const caughtPitch=!afterContact&&s.ball&&s.ball.p.z>0&&Math.abs(s.ball.p.x)<.95&&s.ball.p.y>RADIUS;
   const owner=s.field?s.fieldBall?.owner:caughtPitch?8:null;
   if(s.field||caughtPitch){
     regroup(spots,getRunningDefense(g,s.batterHand),owner,sameDefense);
     if(s.field&&owner!=null){
       const last=s.field.defense[owner].actions.findLast(a=>a.start<=s.fieldTime&&a.end>=s.fieldTime);
       if(last)s.recovery.defense[owner].actions.unshift({...last,start:last.start-s.fieldTime,end:Math.min(.13,last.end-s.fieldTime),contact:last.contact==null?undefined:last.contact-s.fieldTime});
     }
   }
   if(owner==null){s.ball=null;s.fieldBall=null;s.ballHidden=true;}
   else{s.fieldBall=resetBallAt(s.recovery,0);s.ballHidden=false;}
   s.phase='result';s.awaitNext=!!s.field?.result&&!g.done;
   const exchange=s.recovery?.pass?.end||0;
   s.timer=s.awaitNext?Math.max(.45,exchange):call==='foul'?.85:res.kind==='walk'?longest*s.animation.perBase+.15:res.completed?1.75:1.25;
   s.timer=Math.max(s.timer,exchange+.12);syncScore();
   if(!afterContact){
     const catchPower=clamp((m.pitch||132)/162,.48,1.0);
     hooks.sound('catch',catchPower);
     hooks.fieldFx?.('catch',s.ball?.p||v(0,.82,.62),res.kind==='strikeout');
     if(bounced)hooks.fieldFx?.('bounce',v(s.ball?.p.x||0,0,clamp(s.ball?.p.z||-.5,-2,.4)));
     if(call==='strike'){
       if(res.kind==='strikeout'){
         if(s.role==='bat')s.hotCombo=0;
         hooks.sound(s.role==='pitch'?'strikeout':'strikeout_bat',.85);
         hooks.callout?.({kind:'strikeout',title:s.role==='pitch'?'STRIKEOUT! K':'삼진 아웃',sub:pitchTypes[m.type].name+' · '+Math.round(m.pitch||0)+' km/h'});
       }else{
         hooks.sound('strike',.70);
         if(s.role==='bat'&&wasSwing&&m.swingTiming!=null){
           const note=swingReadout(m);
           hooks.callout?.({kind:'timing',title:timingAdvice(m.swingTiming),sub:note.startsWith('타이밍 양호')?'공이 지나간 높이와 코스를 확인하세요':note});
         }
       }
     }
     if(s.role==='pitch'&&res.kind==='strikeout')hooks.haptic(.68,52);
     if(res.kind==='walk')hooks.sound('walk',.70);
   }else if(res.kind==='doublePlay'){
     hooks.sound('doublePlay',.82);
   }else if(res.hitBases>0&&call!=='home'){
     hooks.sound(res.hitBases>=2||res.runs>0?'xbh':'hit',clamp(.66+(res.hitBases-1)*.16+res.runs*.12,.66,1.0));
     if(res.runs>0&&!s.round)hooks.sound('chant',.85);
   }
   if(!s.round){
     if(res.kind==='strikeout')hooks.banner?.({kind:'strikeout',kicker:pitchTypes[m.type].name+'  ·  '+Math.round(m.pitch||0)+' km/h',title:'STRIKEOUT',sub:s.role==='pitch'?'탈삼진':'삼진 아웃',accent:'#94e3cd',duration:2.2});
     else if(res.kind==='doublePlay')hooks.banner?.({kind:'doublePlay',kicker:'DEFENSE',title:'DOUBLE PLAY',sub:'병살 처리 완료',accent:'#94e3cd',duration:2.3});
     else if(!m.targetHit&&(res.kind==='double'||res.kind==='triple'))hooks.banner?.({kind:'xbh',kicker:res.kind==='triple'?'TRIPLE':'DOUBLE',title:res.kind==='triple'?'3루타':'2루타',sub:Math.round(m.exit||0)+' km/h  ·  '+Math.round(m.angle||0)+'°',accent:'#ffd369',duration:2.4});
   }
   status(res.sacrifice&&res.kind!=='doublePlay'?'희생 플라이':labels[res.kind]||labels[call],info);
   if(!afterContact){
     const detail=m.commandCm!=null?'미트 오차 '+m.commandCm+' cm':s.mark?'높이 '+s.mark.y.toFixed(2)+' m':'';
     metric('구속',m.pitch,[pitchTypes[m.type].name,detail,m.rawThrow?'손 '+m.rawThrow.toFixed(1)+' m/s':''].filter(Boolean).join(' · '));
   }
   settleGestures(res,entry,res.completed||!sameDefense||s.round?.played===roundLength);
   if(g.done)completeGame();else persist();
 }
 function onHit(result,remaining){
   if(s.role==='bat'){
     chooseChallenge('normal');
     const sector=sectorForVelocity(result.ball.vel);
     s.metrics.opposite=sector===(s.batterHand==='left'?0:2);
     updatePerks(s.type,s.metrics.opposite);
     if(s.metrics.opposite&&perkMods.oppoPower){
       const exit=Math.min(53.4,result.exit*multiplier('oppoPower'));
       result.ball.vel=scale(result.ball.vel,exit/result.exit);result.exit=exit;
     }
   }
   // Start both transients in the collision step, ahead of flight prediction,
   // fielder routes and the scoreboard update on this frame.
   const cue=cueForImpact(result);
   s.metrics.sector=sectorForVelocity(result.ball.vel);
   if(result.ball.p.z<-.2159)s.mark=null;
   s.metrics.contactPoint={...result.ball.p};
   hooks.contact(result,cue);
   const leads=s.leads.slice();
   if(s.running){
     const from=s.running.from,runner=s.running.runners.find(r=>r.from===from);
     const p=sampleRunningTrack(runner?.frames,s.runTime);
     if(p)leads[from]=Math.min(25,Math.hypot(p.x-bags[from].x,p.z-bags[from].z));
   }
   const starts=currentDefense();s.running=null;s.recovery=null;
   // Keep the same ball that left the pitcher's hand. Only its position at
   // impact, velocity and spin change. Spend the rest of this step in flight.
   Object.assign(s.ball,result.ball);
   delete s.ball.meta;
   s.alignment=starts;
   liveFlight=createBattedFlight(s.ball,hooks.fenceDistance,starts);
   forecast=createBattedFlight(makeBall(s.ball.p,s.ball.vel,s.ball.spin),hooks.fenceDistance,starts);
   fieldOptions={starts,leads,firstBaseTime:s.pro&&s.role==='bat'?controls.firstBaseTime:null};
   s.field=null;s.inPlay=null;s.fieldTime=0;eventIndex=0;s.phase='flight';afterContact=true;s.animation=null;homeSoundPlayed=false;
   if(remaining>0){liveFlight.step(remaining);forecast.step(remaining);}
   s.fieldTime=s.ball.time;s.fieldBall={p:s.ball.p,visible:true};s.ballHidden=false;
   s.metrics.exit=result.exit*3.6;s.metrics.bat=result.speed*3.6;
   s.metrics.barrel=result.barrel;s.metrics.angle=result.angle;s.metrics.rawBat=result.raw;s.metrics.assisted=result.assisted;s.metrics.contactKind=cue.kind;s.metrics.batZone=result.batZone||null;
   if(s.role==='bat'){
     if(cue.heavy||cue.kind==='barrel'||(result.batZone==='body'&&result.exit>=31))s.hotCombo=(s.hotCombo||0)+1;
     else if(result.batZone!=='halo'&&cue.kind!=='graze')s.hotCombo=0;
   }
   const spot=Math.round(result.barrel*84);
   const effort=hooks.isXR()&&s.role==='bat'&&s.metrics.swingTiming!=null?' · '+(s.metrics.swingTiming>0?'+':'')+s.metrics.swingTiming+' ms':'';
   const comboTag=s.role==='bat'&&s.hotCombo>=2?` · ◆${s.hotCombo}연속`:'';
   metric('타구 속도',s.metrics.exit,'배트 '+Math.round(s.metrics.bat)+' km/h · '+result.angle.toFixed(0)+'° · '+spot+' cm'+effort+comboTag);
   const label=result.angle< -18?'땅볼 타구':result.angle>55?'높이 뜬 타구':cue.heavy?'강한 정타':cue.kind==='barrel'?'정타':result.batZone==='halo'?'주변 커트':'배트 접촉';
   status(label,cue.heavy?'스위트스폿 · 강타':cue.kind==='barrel'?'스위트스폿':result.batZone==='halo'?'배트 주변 보정 컨택':cue.label);
   if(s.role==='bat'){
     const cPrefix=s.hotCombo>=2?`◆ ${s.hotCombo}연속 정타 · `:'';
     if(cue.heavy||cue.kind==='barrel'){
       hooks.callout?.({kind:cue.heavy?'barrel_heavy':'barrel',title:cue.heavy?'PERFECT BARREL!':'BARREL HIT!',sub:cPrefix+Math.round(s.metrics.exit)+' km/h · '+Math.round(result.angle)+'°'});
     }else if(result.batZone==='halo'||cue.kind==='graze'){
       hooks.callout?.({kind:'cut',title:'주변 커트!',sub:'배트 주변 범위 컨택 · '+Math.round(s.metrics.exit)+' km/h'});
     }else if(cue.kind==='end'||cue.kind==='handle'){
       hooks.callout?.({kind:'cut',title:cue.kind==='end'?'배트 끝 컨택!':'몸쪽 먹힌 타구!',sub:Math.round(s.metrics.exit)+' km/h · '+Math.round(result.angle)+'°'});
     }
   }
   s.follow=0;
 }
 function ballStep(dt,trackedPose){
   // Every fixed game tick still sweeps for contact. Only the pitch advances
   // by a shorter step, while tracked bat speed uses real elapsed time.
   const timeScale=pitchTimeScale(),pitchDt=dt*timeScale;
   const b=s.ball,previous={...b.p};advance(b,pitchDt);
   if(!bounced&&zoneTouch(previous,b.p))seenZone=true;
   const mark=atPlane(previous,b.p,-.216);
   if(mark&&!bounced&&mark.y>=RADIUS){
     s.mark=mark;
     if(pendingSign){
       pendingSign=evaluateSign(s.type,mark);
       s.metrics.signSuppress=pendingSign.suppressPct;
     }
   }
   if(!plateCross&&previous.z<=-.41&&b.p.z>=-.41){
     const cf=(-.41-previous.z)/(b.p.z-previous.z||1);
     plateCross={p:atPlane(previous,b.p,-.41)||{...b.p},clock:s.clock-(1-cf)*dt,f:clamp(cf,0,1)};
   }
   let nowBat=null,priorBat=null;
   if(s.role==='bat'){
     nowBat=trackedPose||(!hooks.isXR()?deskPose():null);priorBat=previousBat;
     if(nowBat&&priorBat&&previous.z>-10){
       const motion=batMotion(priorBat,nowBat,dt),speed=motion.speed;
       if(motion.committed){
         s.metrics.peakBat=Math.max(s.metrics.peakBat||0,speed);
         if(!manualSwing){chooseChallenge('normal');if(hooks.isXR())dismissTutorial();}
         manualSwing=true;if(!s.swingLoud){s.swingLoud=true;hooks.sound('swing',clamp(speed/30,.17,.82));}
       }
     }
   }else if(ai&&b.time>=ai.start){
     const t=b.time-ai.start,side=s.batterHand==='left'?-1:1;
     ai.motionStart=s.clock-t;
     nowBat=swingPose(t,ai.aim,side,ai.pace);
     priorBat=t>=pitchDt?swingPose(t-pitchDt,ai.aim,side,ai.pace):null;
     if(!s.swingLoud){hooks.sound('swing',.51);s.swingLoud=true;}
   }
   if(nowBat&&priorBat){
     if(s.role==='bat'&&manualSwing&&s.metrics.swingTiming==null){
       const timing=swingAtFront(priorBat,nowBat,b.time,pitchDt,pitchRead?.front);
       s.metrics.swingTiming=timing==null?null:Math.round(timing/timeScale);
     }
     const xrBat=s.role==='bat'&&hooks.isXR();
     if(xrBat&&plateCross&&!s.metrics.pathAtPlate)
       s.metrics.pathAtPlate=crossingRead(priorBat,nowBat,plateCross.p,plateCross.f);
     const help=xrBat?battingAssist(settings.vrHandling,!!s.round):null;
     const allow=s.role==='bat'&&(!xrBat||manualSwing);
     const margin=allow?batMargin()*(1+(grade[1]-65)*.0015)*(help?.reach??1):0;
     // A held bat can still bunt on physical contact. A check swing or a
     // backswing doesn't get an enlarged contact surface or a timing save.
     let c=sweptContact(priorBat,nowBat,previous,b.p,s.role==='bat'?dt:pitchDt,margin)||
       (allow&&timingContact(priorBat,nowBat,swingHistory,previous,b.p,dt,margin,batTiming()*(help?.time??1)));
     if(xrBat&&c?.assisted&&c.velocity.z>-.35)c=null;
     if(!c&&s.role==='bat'&&!hooks.isXR()&&s.deskSwing&&plateCross&&b.p.z<=.44){
       c=batShapeContact(s.deskSwing,plateCross.p,plateCross.clock,{haloScale:batHaloScale(),timingWindow:batTimingWindow(),touchAssist:!!hooks.isTouch?.(),f:plateCross.f});
       if(c&&s.metrics.swingTiming==null)s.metrics.swingTiming=c.timingMs;
     }
     if(c){const hit=impact(b,c,s.role==='bat'?controls.swingGain:1.0,s.role==='bat'?controls.swingPower*multiplier('power'):1-s.metrics.signSuppress,s.role==='bat'?grade[0]:61,s.role==='bat'&&hooks.isXR());if(hit){plateCross=null;onHit(hit,(1-c.f)*dt);previousBat=null;return;}}
   }else if(s.role==='bat'&&!hooks.isXR()&&s.deskSwing&&plateCross&&b.p.z<=.44){
     // Instant late-swing rescue on the very first tick of a screen/touch swing
     const c=batShapeContact(s.deskSwing,plateCross.p,plateCross.clock,{haloScale:batHaloScale(),timingWindow:batTimingWindow(),touchAssist:!!hooks.isTouch?.(),f:plateCross.f});
     if(c){
       if(s.metrics.swingTiming==null)s.metrics.swingTiming=c.timingMs;
       const hit=impact(b,c,controls.swingGain,controls.swingPower*multiplier('power'),grade[0],false);
       if(hit){plateCross=null;onHit(hit,(1-c.f)*dt);previousBat=null;return;}
     }
   }
   if(s.role==='bat'&&controls.batTiming&&b.p.z>-7&&nowBat){
     swingHistory.push(nowBat);
     if(swingHistory.length>Math.ceil(batTiming()/dt)+2)swingHistory.shift();
   }else swingHistory.length=0;
   previousBat=nowBat;
   if(b.p.y<=RADIUS&&b.vel.y<0){
     bounced=true;
     if(b.p.z<-.65&&b.vel.z>1&&b.p.y>-.25&&b.time<1.8){b.p.y=RADIUS;b.vel.y*=-.24;b.vel.z*=.72;b.vel.x*=.72;}
     else {finish(manualSwing||s.role==='pitch'&&ai&&s.swingLoud?'strike':'ball');return;}
   }
   if(b.p.z>.46||b.time>2.4||Math.abs(b.p.x)>12||b.p.z< -23){
     finish(seenZone||manualSwing||s.role==='pitch'&&ai&&s.swingLoud?'strike':'ball');
   }
 }
 function ballPosition(point,time){
   const b=s.ball;if(!b)return;
   b.vel=scale(sub(point,b.p),1/Math.max(1/180,time-b.time));b.p=v(point.x,point.y,point.z);b.time=time;
 }
 function setFieldPlan(f){
   s.inPlay=f;s.field=planFieldPlay(f,s.g,fieldOptions);
 }
 function trackOutfield(prev){
   const sector=outfieldSector(prev,s.ball.p);
   if(sector==null)return;
   s.metrics.reachedSector=sector;
   if(sector===s.sector){hooks.sound('target',.75,(sector-1)*.40);status('외야 표식 통과','타구와 수비를 보세요');}
 }
 const tracksOutfield=()=>s.metrics.reachedSector==null&&s.sector!=null;
 function flightStep(dt){
   if(liveFlight){
     const checkTarget=tracksOutfield();
     const checkSponsor=s.pro&&s.role==='bat'&&!s.metrics.targetHit&&hooks.checkTargetHit;
     const prev=checkTarget||checkSponsor?{...s.ball.p}:null;
     const prevY=s.ball.p.y;
     const outcome=liveFlight.step(dt);
     const sponsor=checkSponsor&&hooks.checkTargetHit(prev,s.ball.p);
     if(sponsor){
       s.metrics.targetHit=sponsor;hooks.onTargetHit?.(sponsor);
       status('후원 표적 명중!',sponsor.name+' · 팬 +'+sponsor.fans);
     }
     if(prevY>RADIUS+.05&&s.ball.p.y<=RADIUS+.02)hooks.fieldFx?.('bounce',s.ball.p);
     s.fieldTime=s.ball.time;s.fieldBall={p:s.ball.p,visible:true};
     if(checkTarget)trackOutfield(prev);
     if(outcome){
       liveFlight=null;forecast=null;
       if(outcome.kind==='foul'){
         if(s.field)regroup(defensePositions(s.field,s.fieldTime),getRunningDefense(s.g,s.batterHand));
         s.inPlay=outcome;s.field=null;s.fieldBall=null;s.ballHidden=true;s.liveScore=null;
         finish('foul');return;
       }
       if(!s.field||s.inPlay.kind!==outcome.kind||s.inPlay.fielder!==outcome.fielder||
          Math.abs(s.field.fielded-(outcome.pickupTime??outcome.time))>1e-6)setFieldPlan(outcome);
       else{s.field.flight=outcome;s.inPlay=outcome;}
       if(outcome.kind==='home'&&!s.round&&!s.metrics.targetHit){
         hooks.banner?.({kind:'home',kicker:'HARBOR FIELD',title:'HOME RUN',
           sub:Math.round(s.metrics.exit||0)+' km/h  ·  '+Math.round(s.metrics.angle||0)+'°  ·  '+Math.round(outcome.distance||0)+' m',
           accent:'#ffd369',duration:4.6});
         hooks.callout?.({kind:'home',title:'HOME RUN!',sub:Math.round(s.metrics.exit||0)+' km/h · '+Math.round(outcome.distance||0)+' m'});
       }
     }else if(forecast){
       // Tactical look-ahead is spread over ticks. It can guide a defender's
       // first step without delaying the launch or driving the rendered ball.
       for(let n=0;n<30;n++){
         const predicted=forecast.step(STEP);
         if(predicted){setFieldPlan(predicted);forecast=null;break;}
       }
     }
   }else s.fieldTime=Math.min(s.field.end,s.fieldTime+dt);
   s.follow=s.fieldTime;
   const p=s.field;if(!p)return;
   if(!liveFlight){
     s.fieldBall=fieldBallAt(p,s.fieldTime);s.ballHidden=!s.fieldBall.visible;
     ballPosition(s.fieldBall.p,s.fieldTime);
   }
   while(eventIndex<p.events.length&&p.events[eventIndex].t<=s.fieldTime+.00001){
     const e=p.events[eventIndex++];if(e.title)status(e.title,e.detail);
     if(e.sound){
       if(e.sound==='home')homeSoundPlayed=true;
       if(e.sound==='catch')hooks.fieldFx?.('catch',s.fieldBall?.p,false);
       hooks.sound(e.sound,e.sound==='home'?.95:.59);
     }
     if(p.result){
       const t=s.fieldTime,bases=[false,false,false];
       for(const r of p.runners){
         if(r.out&&r.out.time<=t)continue;
         let base=r.from;for(const [dest,at] of Object.entries(r.touches))if(at<=t)base=Number(dest);
         if(base>=0&&base<3)bases[base]=true;
       }
       const interim={...s.g,bases,outs:Math.min(3,s.g.outs+p.outs.filter(o=>o.time<=t).length)};
       const side=s.g.half==='top'?'away':'home';
       interim[side]+=p.events.filter(ev=>ev.title==='득점'&&ev.t<=t).length;s.liveScore=interim;hooks.score(interim);
     }
   }
   if(!liveFlight&&s.fieldTime>=p.end){s.liveScore=null;finish(p.result?.kind||'foul');}
 }
 function nextPlay(){
   if(!s.active||s.paused||!s.awaitNext||s.timer>0)return false;
   prepare();return true;
 }
 function canFastForward(){
   return !!s.active&&!s.paused&&!s.waitForBat&&['flight','running','result','regroup','lead'].includes(s.phase);
 }
 function setFastForward(on){
   const next=!!on&&canFastForward();
   if(s.fastForward===next)return next;
   s.fastForward=next;s.fastRate=next?5:1;
   hooks.fastForward?.(next);
   return next;
 }
 function skipEvent(){
   if(!canFastForward())return false;
   s.fastForward=false;s.fastRate=1;
   hooks.fastForward?.(false);
   if(s.phase==='flight'){
     if(liveFlight&&s.fieldTime<.35)return false;
     if(liveFlight){
       let outcome=null;
       for(let i=0;i<2400&&!outcome;i++){
         const prev=tracksOutfield()?{...s.ball.p}:null;
         outcome=liveFlight.step(STEP);
         if(prev)trackOutfield(prev);
       }
       liveFlight=null;forecast=null;
       if(!outcome||outcome.kind==='foul'){
         s.inPlay=outcome||s.inPlay;s.field=null;s.fieldBall=null;s.ballHidden=true;s.liveScore=null;
         finish('foul');
         if(s.phase==='result'){s.recovery=null;s.animation=null;prepare();}
         return true;
       }
       setFieldPlan(outcome);
     }
     const p=s.field;
     if(p){
       s.fieldTime=p.end;eventIndex=p.events.length;s.liveScore=null;
       if(p.result?.kind==='home'&&!homeSoundPlayed){homeSoundPlayed=true;hooks.sound('home',.84);}
       finish(p.result?.kind||'foul');
     }
     if(s.phase==='result'){s.recovery=null;s.animation=null;prepare();}
     return true;
   }
   if(s.phase==='running'){
     const play=s.running;
     if(play&&!play.scored){play.scored=true;s.runTime=play.decisionTime;scoreRunning(play);}
     if(s.phase!=='final'){s.running=null;s.recovery=null;prepare();}
     return true;
   }
   if(s.phase==='result'){s.recovery=null;s.animation=null;prepare();return true;}
   if(s.phase==='regroup'){s.recovery=null;s.phase='ready';s.timer=0;readyAt=s.clock;status('투구 준비',hooks.isXR()?'구종을 정하고 검지 트리거를 쥐세요':'구종과 코스를 정하고 투구 버튼을 꾹 누르세요');return true;}
   if(s.phase==='lead'){startBatWindup();return true;}
   return false;
 }
 function signalReady(){
   if(!s.active||s.paused||s.role!=='bat'||s.phase!=='lead')return false;
   setFastForward(false);startBatWindup();return true;
 }
 function startBatWindup(){
   s.timer=0;
   if(cpuCheck){
     cpuCheck=false;
     if(pickoff(s.g.bases.findIndex(Boolean)))return;
   }
   s.phase='windup';s.armTime=0;s.lastOutcome=null;breakForBase(motion.release);
   status(s.stretch?'세트 포지션':'와인드업','공을 골라 보세요');
 }
 function settleField(dt){
   if(s.field)s.fieldTime+=dt;
   if(!s.ball||!s.recovery)return;
   const reset=s.recovery,t=reset.t;
   s.fieldBall=resetBallAt(reset,t);
   if(s.fieldBall)ballPosition(s.fieldBall.p,s.ball.time+dt);
   if(reset.pass&&t>=reset.pass.end&&t-dt<reset.pass.end)hooks.sound('catch',.40);
 }
 function scoreRunning(play){
   const half=s.g.half,inning=s.g.inning;
   let settledCount=null,settledEntry=null;
   if(pendingCall){
     logPitch(s.history,pendingCall.entry);
     const context=playContext();
     const count=countPitch(s.g,pendingCall.call);
     recordResult(count);
     resolveProgress(count,pendingCall.entry,context);
     settledCount=count;settledEntry=pendingCall.entry;
     // Ball four may put the batter on first while a previously unforced
     // runner attempts third. Retain the award and change only the stolen base.
     const bases=s.g.bases.slice();bases[play.from]=false;
     if(play.result==='stolenBase'&&play.to<3)bases[play.to]=true;
     play={...play,bases,disengagements:count.completed?0:play.disengagements};
     pendingCall=null;
   }
   applyRunningResult(s.g,play);
   s.running.sameDefense=!s.g.done&&half===s.g.half&&inning===s.g.inning;
   if(settledCount)settleGestures(settledCount,settledEntry,settledCount.completed||!s.running.sameDefense);
   else if(!s.running.sameDefense)resetPlateGestures();
   if(s.role==='pitch'){
     if(!s.g.proMatch?.wbc){
       const t=profile.career.totals;t.outs+=play.outsAdded;t.earned+=play.runs;
     }
     if(s.pro){
       const m=s.g.proMatch;m.outs+=play.outsAdded;m.earned+=play.runs;
       if(play.runs>0)m.afterTrouble=true;
       if((s.g.home-s.g.away)*(m.ownSide===1?1:-1)<=0)m.protectedLead=false;
     }
   }
   s.lastOutcome=play.result;
   const count=s.g.disengagements;
   status(labels[play.result],play.result==='balk'?'세 번째 견제 실패 · 모든 주자 한 베이스 진루':
     baseName(play.to)+(play.kind==='pickoff'?' 견제':' 도루')+(count?' · 견제 '+count+'/2':''));
   hooks.sound(play.outsAdded?'out':play.runs?'cheer':'catch',.63);s.liveScore=null;syncScore();
   if(s.g.done)completeGame();else persist();
 }
 function runningStep(){
   const play=s.running,t=s.runTime;
   const p=sampleRunningTrack(play.ball,t);
   if(p){s.ball??=makeBall(p,v());ballPosition(p,t);}
   if(eventIndex===0&&t>=play.releaseTime){eventIndex++;hooks.sound('pitch',.35);}
   if(eventIndex===1&&t>=play.catchTime){eventIndex++;hooks.sound('catch',.64);}
   if(!play.scored&&t>=play.decisionTime){
     play.scored=true;scoreRunning(play);if(s.phase==='final')return;
   }
   if(t>=play.duration){
     regroup(currentDefense(),getRunningDefense(s.g,s.batterHand),play.receiver,play.sameDefense);
     s.fieldBall=resetBallAt(s.recovery,0);s.phase='result';s.timer=Math.max(1.25,(s.recovery.pass?.end||0)+.15);
   }
 }
 function tick(dt,pose){
   if(!s.active||s.paused)return;
   s.clock+=dt;
   if(!s.waitForBat&&s.challenge&&!s.challenge.chosen&&!s.challenge.resolved){
     s.challenge.autoLeft=Math.max(0,s.challenge.autoLeft-dt);
     if(s.challenge.autoLeft<=0)chooseChallenge('normal');
   }
   if(s.recovery){
     s.recovery.t+=dt;
     if(s.recovery.t>s.recovery.end+.20&&s.phase!=='result'&&s.phase!=='final')s.recovery=null;
   }
   if(s.running&&s.phase!=='result')s.runTime=s.clock-stealStart;
   if(['lead','ready','held'].includes(s.phase)&&!s.running)s.leads=getLeads(s.g,s.clock-readyAt);
   if(s.armTime>=0)s.armTime=Math.min(s.armTime+dt,s.phase==='held'?motion.gather:motion.duration);
   if(s.animation)s.animation.time+=dt;
   switch(s.phase){
     case 'regroup':s.timer-=dt;if(s.timer<=0){setFastForward(false);s.phase='ready';readyAt=s.clock;status('투구 준비',hooks.isXR()?'구종을 정하고 검지 트리거를 쥐세요':'구종과 코스를 정하고 투구 버튼을 꾹 누르세요');}break;
     case 'lead':if(!s.waitForBat&&(s.timer-=dt)<=0){setFastForward(false);startBatWindup();}break;
     case 'windup':if(s.armTime>=motion.release)aiPitch();break;
     case 'delivery':if(s.armTime>=motion.release)launchDelivery();break;
     case 'pitch':ballStep(dt,pose);break;
     case 'flight':flightStep(dt);break;
     case 'running':runningStep();break;
     case 'result':
       settleField(dt);if(s.running)s.runTime+=dt;
       {const wasLocked=s.timer>0;s.timer-=dt;if(wasLocked&&s.timer<=0&&s.awaitNext)status(s.title,s.detail);}
       if(s.timer<=(s.awaitNext&&!s.fastForward?-1.02:0))prepare();break;
     case 'final':if(s.field)settleField(dt);break;
   }
 }
 return {s,start,leave,tick,swing,chooseChallenge,grab,cancel,weakThrow,releaseVR,releaseScreen,previewVR:sample=>readPitch(trackedPitch(sample)).front,cycle,select,pickoff,firstMove,deskPose,nextPlay,signalReady,canFastForward,setFastForward,skipEvent,batHaloScale,
   getWheel:()=>activePitchWheel(s.pro?profile.career:null),getPitchingLoad:()=>s.pro?pitchingLoad(s.g):null,
   activateZone,addZoneCharge,updateZoneHold,syncGestureSettings,dismissTutorial,refreshTutorial,
   setPlayerHands:hands=>{
     const next=Object.freeze(normalizeHands(hands,s.playerHands));
     s.playerHands=next;
     if(s.g)s.g.playerHands=next;
     if(s.active&&s.g){
       s.pitcherHand=s.role==='pitch'?next.throwHand:s.g.opponentHands.throwHand;
       s.batterHand=s.role==='bat'?next.batHand:s.g.opponentHands.batHands[s.g.line[s.g.half==='top'?0:1]];
       if(['lead','ready'].includes(s.phase))s.alignment=getRunningDefense(s.g,s.batterHand);
     }
     return next;
   },
   stats:()=>grade||[60,60,60,60,60],controls:()=>controls,armPhase:()=>s.armTime<0?-1:s.armTime/motion.duration,releasePhase:()=>motion.release/motion.duration,
   batterMotion:()=>{
     const batting=s.role==='bat',sw=batting?s.deskSwing:ai;
     const start=batting?sw?.start:sw?.motionStart;
     return start==null?null:batterMotion(s.clock-start,sw.aim,s.batterHand==='left'?-1:1,sw.pace);
   },
   aiPhase:()=>ai&&s.ball&&s.phase==='pitch'?(s.ball.time-ai.start)*ai.pace/.20+.03:-1,
   aiBat:()=>ai&&s.ball&&s.phase==='pitch'&&s.ball.time>=ai.start?swingPose(s.ball.time-ai.start,ai.aim,s.batterHand==='left'?-1:1,ai.pace):null,
   clearTracking:()=>{previousBat=null;swingHistory.length=0;},get lastRelease(){return actualPitch;}};
}

