import {handlingKeys,batReadyKeys,releaseKeys} from './diamond-input.js';
import {ensureProgression,mappedFiveSkills} from './progression.js';
import {ensurePaLog,recordPlateAppearance} from './pa-history.js';

export const clubs=[
 ['BOS','보스턴 레드삭스'],['NYY','뉴욕 양키스'],['LAD','LA 다저스'],['SF','샌프란시스코 자이언츠'],['NYM','뉴욕 메츠'],['SD','샌디에이고 파드리스'],['SEA','시애틀 매리너스'],['CHC','시카고 컵스'],['ATL','애틀랜타 브레이브스'],['PHI','필라델피아 필리스'],
 ['BAL','볼티모어 오리올스'],['TOR','토론토 블루제이스'],['TB','탬파베이 레이스'],['CLE','클리블랜드 가디언스'],['DET','디트로이트 타이거스'],['KC','캔자스시티 로열스'],['MIN','미네소타 트윈스'],['CWS','시카고 화이트삭스'],['HOU','휴스턴 애스트로스'],['TEX','텍사스 레인저스'],['ATH','애슬레틱스'],['LAA','LA 에인절스'],['MIL','밀워키 브루어스'],['STL','세인트루이스 카디널스'],['CIN','신시내티 레즈'],['PIT','피츠버그 파이리츠'],['MIA','마이애미 말린스'],['WSH','워싱턴 내셔널스'],['AZ','애리조나 다이아몬드백스'],['COL','콜로라도 로키스']
];
export const players=[
 {id:'han',number:17,name:'한도윤',style:'투타 겸업',stats:[63,70,66,70,61]},
 {id:'park',number:24,name:'박시우',style:'장타형',stats:[82,61,58,61,59]},
 {id:'yu',number:11,name:'유서진',style:'기교파',stats:[56,67,72,76,83]}
];
export const statLabels=['타격 강도','타격 정확도','투구 구속','투구 정확도','변화구 구위'];
const family='ninth-inning.v1.';
export function readLocal(key,fallback){
  try { const value=localStorage.getItem(family+key); return value?JSON.parse(value):fallback; } catch { return fallback; }
}
export function writeLocal(key,value){
  try { localStorage.setItem(family+key,JSON.stringify(value)); return true; } catch { return false; }
}
export const VR_RESOLUTION_LIST=['perf','standard','sharp','ultra','native'];
export const VR_RESOLUTION_PRESETS={
 perf:{id:'perf',label:'72Hz 안정 (0.92× · Quest 2 기본)',scale:0.92},
 standard:{id:'standard',label:'표준 (1.00× · 선명 / GPU 부하 증가)',scale:1.00},
 sharp:{id:'sharp',label:'선명 (1.08× · Quest 3 권장 / Q2 주의)',scale:1.08},
 ultra:{id:'ultra',label:'초선명 (1.18× · 고사양 전용)',scale:1.18},
 native:{id:'native',label:'네이티브 자동 (최대 1.25× · 고사양)',scale:'native'}
};
export const VR_FOVEATION_LIST=['off','low','mid','high'];
export const VR_FOVEATION_PRESETS={
 off:{id:'off',label:'꺼짐 (고사양 전용)',club:0.0,game:0.0},
 low:{id:'low',label:'약함 (0.15 / 0.35 · Q2 부하 주의)',club:0.15,game:0.35},
 mid:{id:'mid',label:'균형 (0.35 / 0.70)',club:0.35,game:0.70},
 high:{id:'high',label:'72Hz 최적화 (기본 · 0.55 / 1.00)',club:0.55,game:1.00}
};
export const VR_DISTANCE_LIST=['close','balanced','wide'];
export const VR_DISTANCE_PRESETS={
 close:{id:'close',label:'가깝게 (집중형)',panelZ:-1.76,panelScale:1.00,hudX:0.84,hudY:1.46,hudZ:-1.46,hudScale:1.00,menuZ:-1.24,menuScale:1.00,eyeBack:0.0},
 balanced:{id:'balanced',label:'여유롭게 (추천 · 확대감 완화)',panelZ:-2.04,panelScale:0.94,hudX:0.94,hudY:1.44,hudZ:-1.66,hudScale:0.92,menuZ:-1.46,menuScale:0.94,eyeBack:0.0},
 wide:{id:'wide',label:'넓게 (탁 트인 시야)',panelZ:-2.18,panelScale:0.88,hudX:1.04,hudY:1.42,hudZ:-1.84,hudScale:0.86,menuZ:-1.66,menuScale:0.88,eyeBack:0.18}
};
export const defaults={swingGain:1.05,swingPower:1.00,batMargin:36,batTiming:95,pitchPace:.80,throwGain:1.00,throwPower:1.00,pitchAssist:1,batX:0,batY:0,batZ:0,batPosX:0,batPosY:0,batPosZ:0,gloveX:12,gloveY:180,gloveZ:0,glovePosX:0,glovePosY:2,glovePosZ:-2,throwX:0,throwY:0,throwZ:0,night:false,stadium:'auto',weather:'auto',zone:true,batReady:'auto',vrHandling:'auto',vrRelease:'standard',vrGestures:true,seenTutorialBat:false,seenTutorialPitch:false,throwHand:'right',batHand:'right',vrResolution:'perf',vrFoveation:'high',vrDistance:'balanced',vrPerfRev:2,haptic:0.82,effects:0.72,voice:0.80,music:0.23};
export const sliderGroups=[
 {name:'배트',rows:[['batMargin','타격 판정 여유',0,55,1,'cm'],['batTiming','스윙 타이밍 여유',0,140,5,'ms'],['pitchPace','상대 투구 속도',.60,1,.05,'%'],['swingGain','스윙 속도 배율',0.40,3,0.05,'×'],['swingPower','타격 파워',0.45,2,0.05,'×'],['batX','배트 X각도',-180,180,1,'°'],['batY','배트 Y각도',-180,180,1,'°'],['batZ','배트 Z각도',-180,180,1,'°'],['batPosX','배트 X위치',-20,20,0.5,'cm'],['batPosY','배트 Y위치',-20,20,0.5,'cm'],['batPosZ','배트 Z위치',-20,20,0.5,'cm']]},
 {name:'투구',rows:[['pitchAssist','VR 릴리스 보정',0,1,0.05,'%'],['throwGain','릴리스 속도 배율',0.40,3.5,0.05,'×'],['throwPower','투구 파워',0.45,2,0.05,'×'],['throwZ','투구 Z축',-180,180,1,'°'],['throwX','투구 X축',-180,180,1,'°'],['throwY','투구 Y축',-180,180,1,'°']]},
 {name:'피드백',rows:[['haptic','진동 세기',0,1,0.05,'%'],['effects','효과음·관중',0,1,0.05,'%'],['voice','코치·히로인 음성',0,1,0.1,'%'],['music','구장 오르간',0,1,0.05,'%']]},
 {name:'글러브',rows:[['gloveX','글러브 X각도',-180,180,1,'°'],['gloveY','글러브 Y각도',-180,180,1,'°'],['gloveZ','글러브 Z각도',-180,180,1,'°'],['glovePosX','글러브 X위치',-20,20,0.5,'cm'],['glovePosY','글러브 Y위치',-20,20,0.5,'cm'],['glovePosZ','글러브 Z위치',-20,20,0.5,'cm']]}
];
export const statValue=(v,u)=>u==='%'?Math.round(v*100)+'%':u==='ms'?Math.round(v)+' '+u:u==='cm'?(Math.abs(v%1)>0.01?Number(v).toFixed(1):Math.round(v))+' cm':u==='°'?Math.round(v)+'°':Number(v).toFixed(2)+'×';
export function getSettings(){
 const raw=readLocal('settings',{}), s={...defaults};
 for(const group of sliderGroups) for(const [k,,lo,hi] of group.rows) if(Number.isFinite(raw?.[k])) s[k]=Math.max(lo,Math.min(hi,raw[k]));
 // Older builds wrote narrower defaults on page load. Migrate unchanged legacy
 // defaults forward while retaining custom margins and strict-mode saves.
 if(raw?.batTiming===undefined){
   if(raw?.batMargin===11)s.batMargin=defaults.batMargin;
   if(raw?.batMargin===0)s.batTiming=0;
 }else if(raw?.batMargin===22&&raw?.batTiming===60){
   s.batMargin=defaults.batMargin;s.batTiming=defaults.batTiming;
 }
 if(raw?.throwGain===1.65&&raw?.swingGain===1.18){
   s.throwGain=defaults.throwGain;s.swingGain=defaults.swingGain;
 }
 for(const k of ['night','zone','vrGestures','seenTutorialBat','seenTutorialPitch']) if(typeof raw?.[k]==='boolean') s[k]=raw[k];
 if(raw?.throwHand==='left'||raw?.throwHand==='right') s.throwHand=raw.throwHand;
 if(raw?.batHand==='left'||raw?.batHand==='right') s.batHand=raw.batHand;
 if(typeof raw?.stadium==='string'&&['auto','harbor','metro','bay','canyon','seoul'].includes(raw.stadium)) s.stadium=raw.stadium;
 if(typeof raw?.weather==='string'&&['auto','day','sunset','night','overcast','rain'].includes(raw.weather)) s.weather=raw.weather;
 else if(raw?.night===true) s.weather='night';
 if(typeof raw?.vrResolution==='string'&&VR_RESOLUTION_LIST.includes(raw.vrResolution)) s.vrResolution=raw.vrResolution;
 if(typeof raw?.vrFoveation==='string'&&VR_FOVEATION_LIST.includes(raw.vrFoveation)) s.vrFoveation=raw.vrFoveation;
 if(typeof raw?.vrDistance==='string'&&VR_DISTANCE_LIST.includes(raw.vrDistance)) s.vrDistance=raw.vrDistance;
 // Migrate browsers that auto-saved the overly heavy rev-1 VR defaults ('sharp' 1.15x + 'low' 0.30 FFR)
 // back to Quest 2 72Hz-safe defaults so ATW black-border stutter is immediately resolved on reload.
 if(!(Number(raw?.vrPerfRev)>=2)){
   if(raw?.vrResolution==='sharp') s.vrResolution=defaults.vrResolution;
   if(raw?.vrFoveation==='low') s.vrFoveation=defaults.vrFoveation;
 }
 s.vrPerfRev=defaults.vrPerfRev;
 if(batReadyKeys.includes(raw?.batReady))s.batReady=raw.batReady;
 if(releaseKeys.includes(raw?.vrRelease))s.vrRelease=raw.vrRelease;
 if(handlingKeys.includes(raw?.vrHandling))s.vrHandling=raw.vrHandling;
 return s;
}
const validHand=hand=>hand==='left'||hand==='right';
const validPair=hands=>validHand(hands?.throwHand)&&validHand(hands?.batHand);
export function saveSettings(settings){
 // Keep the old preference as a migration default for profiles not opened yet.
 const legacy=readLocal('settings',null)?.hand;
 return writeLocal('settings',validHand(legacy)?{...settings,hand:legacy}:settings);
}
export function normalizeHands(value,fallback={}){
 const side=key=>validHand(value?.[key])?value[key]:fallback?.[key]==='left'?'left':'right';
 return {throwHand:side('throwHand'),batHand:side('batHand')};
}
export function handsLocked(career){
 const game=career.game;
 return !!game&&!game.done&&validPair(game.playerHands);
}
export function playerHands(career){
 return handsLocked(career)?normalizeHands(career.game.playerHands,career.hands):normalizeHands(career.hands);
}
export function handForRole(hands,role){return role==='pitch'?hands.throwHand:hands.batHand;}
export function handsLabel(hands){return (hands.throwHand==='left'?'좌완':'우완')+' · '+(hands.batHand==='left'?'좌타':'우타');}
// These are the fictional opponent's starter and nine batting-order slots.
// Each player keeps the same side in every plate appearance.
function opponentLineup(team){
 const club=Math.max(0,clubs.findIndex(([id])=>id===team));
 const bats=['left','right','left','right','right','left','right','right','right'];
 return {throwHand:club%3===2?'left':'right',batHands:bats.map((_,i)=>bats[(club+i)%9])};
}
export function lockGameHands(career,game){
 const hands=Object.freeze(playerHands(career));
 game.playerHands=hands;career.handsConfirmed=true;
 const lineup=game.opponentHands?.batHands;
 if(!validHand(game.opponentHands?.throwHand)||!Array.isArray(lineup)||lineup.length!==9||!lineup.every(validHand))
   game.opponentHands=opponentLineup(game.proMatch?.ownSide===0?game.homeCode:game.awayCode);
 return hands;
}
export function newCareer(){
 return {version:1,season:1,stage:0,seasonGame:0,wins:0,losses:0,seriesW:0,seriesL:0,titles:0,
  totals:{pa:0,ab:0,hits:0,hr:0,rbi:0,so:0,bb:0,outs:0,pitches:0,k:0,earned:0,hardest:0,fastest:0},last:'',xp:0,growth:[0,0,0,0,0],game:null};
}
export function getCareer(team,id){
 const c=readLocal('career.'+team+'.'+id,null);
 const career=c?.version===1&&Array.isArray(c.growth)&&c.totals?c:newCareer();
 const legacy=readLocal('settings',null)?.hand;
 career.handsConfirmed=validPair(career.hands)||!!career.game;
 career.hands=normalizeHands(career.hands,{throwHand:legacy,batHand:legacy});
 // Games started before the two choices existed keep the side they were played with.
 if(career.game&&!career.game.done&&!handsLocked(career))lockGameHands(career,career.game);
 return career;
}
export function saveCareer(team,id,c){ return writeLocal('career.'+team+'.'+id,c); }
export const salary=c=>c.pro?.salary??(760000+c.xp*4250+c.titles*1500000);
export function effectiveSkills(c,p){
 if(!c?.pro)return p.stats.map((base,i)=>Math.min(96,base+Math.floor(Math.sqrt(c?.growth?.[i]||0))));
 ensureProgression(c,p.stats);
 return mappedFiveSkills(c);
}
export const grades=(p,c)=>c.pro?effectiveSkills(c,p).map(Math.floor):p.stats.map((x,i)=>Math.min(96,x+Math.floor(Math.sqrt(c.growth[i]||0))));
export const stageName=c=>c.pro?.world.champion?'오프시즌':(c.pro?['정규 시즌','와일드카드','디비전 시리즈','리그 챔피언십','월드 시리즈']:['정규 시즌','디비전 시리즈','리그 챔피언십','월드 시리즈'])[c.stage]||'정규 시즌';
export const seasonLine=c=>c.pro?c.pro.world.year+' · '+stageName(c)+(c.stage?'':' '+Math.min(162,c.seasonGame+1)+'/162'):c.season+'시즌 · '+stageName(c)+' '+(c.stage?c.seriesW+c.seriesL+1:c.seasonGame+1)+'차전';
const AL=new Set(['BOS','NYY','BAL','TOR','TB','CLE','DET','KC','MIN','CWS','HOU','TEX','ATH','LAA','SEA']);
export function opponent(c,team){
 let pool=clubs.map(x=>x[0]).filter(x=>x!==team);
 if(c.stage) pool=pool.filter(x=>(AL.has(x)===AL.has(team))===(c.stage<3));
 return pool[((c.stage ? c.season-1+c.stage*3 : (c.season-1)*7+c.seasonGame*3))%pool.length];
}
export function newGame(team,opp){
 const game={homeCode:team,awayCode:opp,away:0,home:0,inning:1,half:'top',outs:0,balls:0,strikes:0,bases:[false,false,false],line:[0,0],plateApps:0,disengagements:0,done:false};
 ensurePaLog(game);
 return game;
}
export const atBatSide=g=>g.half==='top'?0:1;
const playNames={single:'안타',double:'2루타',triple:'3루타',walk:'밀어내기 볼넷',
 doublePlay:'병살타',balk:'보크',stolenBase:'홈 스틸',ground:'땅볼',choice:'야수선택',fly:'희생플라이'};
export function syncGameLinescore(g){
 const line=g.innings??={away:[],home:[],awayHits:0,homeHits:0};
 g.playLog??=[];
 ensurePaLog(g);
 for(const side of ['away','home']){
   const entered=g.inning-(side==='home'&&g.half==='top'?1:0);
   const runs=line[side];
   while(runs.length<entered)runs.push(0);
   // Legacy games only have a cumulative score. Keep those runs in the latest known half.
   const difference=g[side]-runs.reduce((sum,n)=>sum+n,0);
   if(difference>0){
     const i=Math.max(0,entered-1);
     runs[i]=(runs[i]||0)+difference;
   }
 }
 return line;
}
function recordGamePlay(g,kind,runs,hit){
 if(!g.proMatch)return;
 const line=syncGameLinescore(g),away=g.half==='top',side=away?'away':'home';
 const club=away?g.awayCode:g.homeCode;
 line[side][g.inning-1]+=runs;
 if(hit)line[side+'Hits']++;
 if(runs||kind==='doublePlay'||kind==='home'){
   const play=kind==='home'?(runs===1?'솔로 홈런':runs===4?'만루 홈런':runs+'점 홈런'):
     (runs&&hit?runs+'타점 ':'')+(playNames[kind]||'득점');
   g.playLog.push(g.inning+'회'+(away?'초 ':'말 ')+club+' '+play+
     ' ('+g.awayCode+' '+(g.away+(away?runs:0))+'-'+(g.home+(away?0:runs))+' '+g.homeCode+')');
   if(g.playLog.length>20)g.playLog.shift();
 }
}
function addRuns(g,n){
 if(g.half==='top') g.away+=n;
 else g.home+=n;
}
function endHalf(g){
 if(g.inning>=9 && ((g.half==='top'&&g.home>g.away)||(g.half==='bottom'&&g.away!==g.home))){g.done=true;return;}
 if(g.half==='top') g.half='bottom'; else {g.half='top';g.inning++;}
 g.outs=0; g.balls=0; g.strikes=0; g.disengagements=0; g.bases=[false,g.inning>9&&!g.proMatch?.fixture?.number,false];
}
function settleInning(g){
 if(g.half==='bottom'&&g.inning>=9&&g.home>g.away)g.done=true;
 else if(g.outs>=3)endHalf(g);
}
// A ball in play finishes the plate appearance. A play between pitches leaves
// the count and the next hitter intact unless the half-inning ended.
export function applyFieldResult(g,res,pa={}){
 const side=atBatSide(g);
 recordGamePlay(g,res.kind,res.runs,res.hitBases>0);
 recordPlateAppearance(g,{...res,...pa});
 g.bases=res.bases.slice();g.outs+=res.outsMade;addRuns(g,res.runs);
 g.balls=0;g.strikes=0;g.disengagements=0;g.line[side]=(g.line[side]+1)%9;g.plateApps++;
 settleInning(g);return res;
}
export function applyRunningResult(g,play){
 recordGamePlay(g,play.result,play.runs,false);
 g.bases=play.bases.slice();g.outs+=play.outsAdded;addRuns(g,play.runs);
 g.disengagements=play.disengagements;settleInning(g);
}
// Apply exactly one plate appearance. A base on balls only moves forced runners.
export function plateResult(g,kind,deep=false,pa={}){
 const side=atBatSide(g), b=g.bases, pre=b.slice(), moves=[]; let runs=0;
 if(kind==='walk'){
   let base=0;
   while(base<3&&pre[base]){ moves.push([base,base+1]);base++; }
   if(base===3) runs++; else b[base]=true;
   moves.push([-1,0]);
 }else if(['single','double','triple','home'].includes(kind)){
   const n={single:1,double:2,triple:3,home:4}[kind];
   g.bases=[false,false,false];
   for(let i=2;i>=-1;i--){
     if(i!==-1&&!pre[i]) continue;
     const dest=i+n; moves.push([i,Math.min(3,dest)]);
     if(dest>=3) runs++; else g.bases[dest]=true;
   }
 }else{
   if(kind==='fly'&&deep&&g.outs<2&&b[2]){b[2]=false;runs++;moves.push([2,3]);}
   g.outs++;
 }
 recordGamePlay(g,kind,runs,['single','double','triple','home'].includes(kind));
 recordPlateAppearance(g,{...pa,kind,runs,sacrifice:kind==='fly'&&deep&&runs>0});
 addRuns(g,runs);g.balls=0;g.strikes=0;g.disengagements=0;g.line[side]=(g.line[side]+1)%9;g.plateApps++;
 settleInning(g);
 return {completed:true,kind,runs,deep,moves};
}
export function countPitch(g,call,deep=false,pa={}){
 if(call==='ball'){
   g.balls++; if(g.balls===4) return plateResult(g,'walk',false,pa);
 }else if(call==='strike'){
   g.strikes++; if(g.strikes===3) return plateResult(g,'strikeout',false,pa);
 }else if(call==='foul'){
   g.strikes=Math.min(2,g.strikes+1);
 }else return plateResult(g,call,deep,pa);
 return {completed:false,kind:call,runs:0,moves:[]};
}
export const playerSlot=2;
export const isMyTurn=(g,role)=>!g.done&&(role==='pitch'?g.half==='top':g.half==='bottom'&&g.line[1]===playerSlot);
export function advanceTeammates(g,role,rng=Math.random){
 const old=g.plateApps;
 while(!g.done&&!isMyTurn(g,role)){
   const n=rng();
   const kind=n<.082?'walk':n<.24?'single':n<.289?'double':n<.295?'triple':n<.326?'home':n<.552?'strikeout':n<.76?'fly':'ground';
   plateResult(g,kind,kind==='fly'&&rng()<.25,{source:'simulated'});
 }
 return g.plateApps-old;
}
export function recordPitch(c,result,role,m){
 const t=c.totals,r=result.kind;
 if(role==='pitch'){
   t.pitches++; t.fastest=Math.max(t.fastest,m.pitch||0);
   if(r==='strike'||r==='strikeout'){ c.growth[3]++; c.xp++; if(m.type!=='fast')c.growth[4]++; }
   if((m.pitch||0)>=140)c.growth[2]++;
   if(result.completed){
     t.outs+=result.outsMade??(['fly','ground','strikeout'].includes(r)?1:0);
     if(r==='strikeout'){ t.k++; c.xp+=3; }
     t.earned+=result.runs;
   }
 }else{
   t.hardest=Math.max(t.hardest,m.exit||0);
   if((m.exit||0)>100)c.growth[0]++;
   if(result.completed){
     t.pa++; if(r!=='walk'&&!(result.sacrifice??(r==='fly'&&result.deep&&result.runs)))t.ab++;
     if(r==='walk'){t.bb++;c.growth[1]++;}
     if(r==='strikeout')t.so++;
     if(result.hitBases>0||['single','double','triple','home'].includes(r)){t.hits++; c.growth[1]+=2;c.xp+=4;}
     if(r==='home'){t.hr++;c.xp+=5;} t.rbi+=result.rbi??result.runs; c.xp+=1+result.runs;
   }
 }
}
export function finishGame(c,g){
 const win=g.home>g.away; let note=(win?'승리':'패배')+' · '+g.home+'–'+g.away;
 c.xp+=win?9:4;
 function nextSeason(){c.season++;c.stage=0;c.seasonGame=0;c.wins=0;c.losses=0;c.seriesW=0;c.seriesL=0;}
 if(c.stage===0){
   c.seasonGame++; if(win)c.wins++;else c.losses++;
   if(c.seasonGame>=6){
     if(c.wins>=3){c.stage=1;c.seriesW=0;c.seriesL=0;note+=' · 포스트시즌 진출';}
     else {note+=' · 정규 시즌 종료';nextSeason();}
   }
 }else{
   if(win)c.seriesW++;else c.seriesL++;
   const needed=c.stage===1?3:4;
   if(c.seriesW>=needed){
     if(c.stage===3){c.titles++;c.xp+=100;note+=' · 월드 시리즈 우승';nextSeason();}
     else {c.stage++;c.seriesW=0;c.seriesL=0;note+=' · '+stageName(c)+' 진출';}
   }else if(c.seriesL>=needed){note+=' · 포스트시즌 종료';nextSeason();}
 }
 c.last=note;c.game=null;return note;
}

