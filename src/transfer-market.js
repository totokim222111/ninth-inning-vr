import {upcoming,onDate,advanceCalendar,standings,wildcardStandings,divisions,randomFor,newWorld} from './season.js';

// The dates and contracts belong to this simulated league. The player always
// hits third. The pitching role, starting turn and objective all affect play.
export function marketWindow(c){
  const p=c?.pro,w=p?.world;
  if(!w||c.game||p.meta?.wbc?.status==='active'||p.meta?.allStar?.status==='active')return null;
  if(w.champion)return {winter:true,day:p.trainedThrough,year:w.year};
  if(w.post||p.tradeYear===w.year||p.declinedYear===w.year)return null;
  const f=upcoming(c)[0],deadline=onDate(w.year,7,31),last=p.recent[0];
  if(!f||f.day<onDate(w.year,6,1)||p.trainedThrough>deadline||
    (last?.year===w.year&&(last.day>=deadline||last.day>=f.day)))return null;
  const day=Math.min(deadline,f.day);
  return {year:w.year,winter:false,day,deadline,left:deadline-day};
}
function clubRace(w,team){
  const i=divisions.findIndex(d=>d.teams.includes(team)),d=divisions[i];
  const order=standings(w,d.teams),rank=order.indexOf(team)+1;
  const seed=wildcardStandings(w,i<3?0:1).indexOf(team)+1;
  const [wins,losses,diff]=w.records[team],[leaderW,leaderL]=w.records[order[0]];
  return {division:d.name,rank,wins,losses,diff,gb:(leaderW-wins+losses-leaderL)/2,
    seed,playoff:seed<=6,champion:w.champion===team};
}
function candidates(p,w,window){
  const memo=p.tradeMarket;
  if(!window.winter&&memo?.year===w.year&&memo.home===p.team)return memo.teams;
  const rng=randomFor(p.seed+Math.imul(w.year,window.winter?924193:381079));
  const tables=[0,1].map(i=>wildcardStandings(w,i));
  const choose=list=>{const a=list.filter(t=>t!==p.team);return a[Math.floor(rng()*a.length)];};
  return [choose(tables.flatMap(t=>t.slice(0,5))),choose(tables.flatMap(t=>t.slice(-5)))];
}
export function openTradeMarket(c){
  const window=marketWindow(c);
  if(!window||window.winter)return false;
  const p=c.pro,w=p.world;
  advanceCalendar(c,window.day);
  if(p.tradeMarket?.year!==w.year||p.tradeMarket.home!==p.team){
    p.tradeMarket={home:p.team,year:w.year,day:window.day,teams:candidates(p,w,window)};
  }
  return true;
}
export const incentiveLabel={hits:'안타',k:'탈삼진',hr:'홈런'};
export const positionDetail={middle:'5~7회 접전',setup:'8회 접전',closer:'9회 세이브 상황'};
export function turnLabel(o){
  if(o.duty!=='starter')return positionDetail[o.duty];
  return o.rotation+'인 로테이션 · '+o.starts+'회 예정';
}
export function raceLabel(r){
  return r.champion?'시즌 우승':r.rank===1?'지구 선두':r.playoff?'와일드카드 '+(r.seed-3)+'위':'선두와 '+Math.max(0,r.gb)+'경기 차';
}
function rolePlan(p,world,team,duty,rotation,winter,current){
  if(duty!=='starter')return {rotation:0,slot:0,starts:0,firstStart:null};
  const [w,l]=world.records[team],n=w+l;
  const fixtures=upcoming({pro:{world,team}},162);
  const last=winter?null:p.lastPitched;
  const fresh=i=>last==null||fixtures[i].day-last>=4;
  const opening=fixtures.findIndex((_,i)=>fresh(i));
  const slot=current&&!winter?(p.startSlot||0):(n+Math.max(0,opening))%rotation;
  const starts=fixtures.filter((f,i)=>(n+i)%rotation===slot&&fresh(i));
  return {rotation,slot,starts:starts.length,firstStart:starts[0]?.day??null};
}
function valuation(c,line){
  const production=line.hits*3500+line.hr*12500+line.rbi*2800+line.k*3600+line.outs*520+line.saves*12000;
  return Math.max(780000,Math.round(c.pro.salary*.72))+production+c.titles*150000;
}
function projectedWorld(c,window){
  const p=c.pro,w=p.world;
  // Projecting a legacy slot must never write on a render or on cancellation.
  if(window.winter)return w;
  const copy={...w,records:Object.fromEntries(Object.entries(w.records).map(([k,v])=>[k,v.slice()]))};
  advanceCalendar({pro:{...p,world:copy}},window.day);
  return copy;
}
export function contractChoices(c,line){
  const window=marketWindow(c);
  if(!window)return [];
  const p=c.pro,w=projectedWorld(c,window),{winter}=window;
  const rivals=candidates(p,w,window);
  const world=winter?newWorld(c.season+1):w;
  const asking=valuation(c,line);
  return [p.team,...rivals].map((team,i)=>{
    const current=i===0,stay=current&&!winter;
    const race=clubRace(w,team);
    const duty=i===2?'starter':current?p.duty:({starter:'setup',middle:'closer',setup:'closer',closer:'setup'})[p.duty];
    const [wins,losses]=world.records[team],played=wins+losses,remaining=162-played;
    const salary=winter?Math.round(asking*[1.05,1,1.13][i]/1000)*1000:p.salary;
    const pay=salary-Math.round(salary*played/162),bonus=winter?[44000,67000,26000][i]:0;
    const role=rolePlan(p,world,team,duty,current?(p.rotation||5):5,winter,current);
    const stat=i===2?'k':i===1?'hr':'hits';
    const target=Math.max(1,Math.round(i===2?role.starts*5.15:remaining*(i===1?.12:.82)));
    const term=stay?p.contractTerm||null:{stat,target,count:0,amount:Math.round([720,1350,940][i]*remaining/1000)*1000,paid:false,year:world.year,team};
    const key=[p.id,w.year,w.cursor,team,duty,remaining,p.trainedThrough,salary,winter?1:0].join('/');
    return {...window,key,team,current,stay,duty,race,remaining,...role,salary,pay,bonus,term};
  });
}
export function recordDecision(p,o){
  const record={year:o.winter?o.year+1:o.year,day:o.day,from:p.team,to:o.team,duty:o.duty,
    kind:o.stay?'잔류':!o.winter?'트레이드':o.current?'재계약':'FA 이적',salary:o.salary,bonus:o.bonus};
  p.transactions=[record,...(p.transactions||[]).slice(0,39)];
}
export function advanceIncentive(p,report){
  const t=p.contractTerm;
  if(!t||t.year!==report.year||t.team!==report.team||report.postseason)return 0;
  t.count+=report[t.stat]||0;
  if(t.paid||t.count<t.target)return 0;
  t.paid=true;t.paidDay=report.day;return t.amount;
}


const usd=n=>'$'+Math.round(n).toLocaleString('en-US');
export function optionText(term,progress=false){
  if(!term)return '별도 옵션 없음';
  const stat=incentiveLabel[term.stat]+' '+(progress?term.count+' / ':'')+term.target+'개';
  return stat+' · '+(term.paid?'지급 ':'+')+usd(term.amount);
}
export function windowText(o){
  return o.winter?(o.year+1)+'년 계약':o.left===0?'7월 31일 오늘 마감':('7월 31일 마감 · '+o.left+'일 남음');
}
export function decisionNote(o,p){
  const pending=p.contractTerm&&!p.contractTerm.paid;
  if(o.stay)return '이번 시즌의 이적 제안을 모두 거절합니다. 시즌 종료 후 다시 협상할 수 있습니다.';
  if(o.winter)return '서명하면 계약금 '+usd(o.bonus)+'를 받고 '+(o.year+1)+'년 시즌을 시작합니다.';
  return '지금 합류하면 시즌 종료까지 다른 팀으로 옮길 수 없습니다. '+(pending?'이전 계약의 미달성 옵션은 소멸합니다.':'시즌 개인 기록과 훈련은 이어집니다.');
}
export function marketNote(c){
  const p=c.pro,w=p.world;
  if(c.game)return '진행 중인 경기를 마치고 계약을 확인하세요.';
  if(p.meta?.wbc?.status==='active'||p.meta?.allStar?.status==='active')return '대회 일정이 끝나면 협상할 수 있습니다.';
  if(p.tradeYear===w.year)return '트레이드를 마쳤습니다. 다음 협상은 시즌 종료 후에 열립니다.';
  if(p.declinedYear===w.year)return '이번 시즌은 잔류합니다. 시즌 종료 후 다시 협상할 수 있습니다.';
  if(w.post||upcoming(c)[0]?.day>onDate(w.year,7,31))return '시즌 종료 후 올해 기록을 반영한 재계약과 FA 제안을 받습니다.';
  if(p.recent[0]?.day===upcoming(c)[0]?.day)return '더블헤더를 모두 마치고 이적을 검토하세요.';
  return '6월 1일부터 7월 31일까지 이적을 검토할 수 있습니다. 시즌이 끝나면 성적에 따라 새 연봉을 제안받습니다.';
}
