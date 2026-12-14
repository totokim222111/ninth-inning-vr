import {clubs} from './league.js';
import {fixtureRows} from './fixtures-2025.js';
import {NATIONAL_CLUBS} from './career-meta.js';

const DAY=86400000;
export const divisions=[
  ['AL 동부','BAL BOS NYY TB TOR'],['AL 중부','CWS CLE DET KC MIN'],['AL 서부','ATH HOU LAA SEA TEX'],
  ['NL 동부','ATL MIA NYM PHI WSH'],['NL 중부','CHC CIN MIL PIT STL'],['NL 서부','AZ COL LAD SD SF']
].map(([name,teams])=>({name,teams:teams.split(' ')}));
export const playoffNames=['와일드카드','디비전 시리즈','리그 챔피언십','월드 시리즈'];
const fixtures=[];
for(const row of fixtureRows.split('\n')){
  const [date,...pairs]=row.split(' '),[month,day]=date.split('-').map(Number);
  for(const pair of pairs){const [away,home]=pair.split('-');fixtures.push({month,day,away,home});}
}
export const clubName=id=>clubs.find(c=>c[0]===id)?.[1]||id;
export const clubLabel=id=>Object.hasOwn(NATIONAL_CLUBS,id)?NATIONAL_CLUBS[id].name:clubName(id);
export const onDate=(year,month,day)=>Math.floor(Date.UTC(year,month-1,day)/DAY);
export const dayLabel=(d,long=false)=>new Intl.DateTimeFormat('ko-KR',{timeZone:'UTC',...(long?{year:'numeric'}:{}),month:'long',day:'numeric',weekday:'short'}).format(d*DAY);
export const weekDay=d=>(d+3)%7; // Monday is zero.
export function randomFor(seed){
  let state=seed>>>0;
  return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
}
export function newWorld(season){
  return {year:2024+season,cursor:0,records:Object.fromEntries(clubs.map(([team])=>[team,[0,0,0]])),post:null,champion:null};
}
export function standings(world,teams){
  return [...teams].sort((a,b)=>{
    const [w,l,d]=world.records[a],[v,k,e]=world.records[b];
    return (v/(v+k||1)-w/(w+l||1))||v-w||e-d||a.localeCompare(b);
  });
}
export function wildcardStandings(world,leagueIndex){
  const league=divisions.slice(leagueIndex*3,leagueIndex*3+3);
  const leaders=standings(world,league.map(d=>standings(world,d.teams)[0]));
  return [...leaders,...standings(world,league.flatMap(d=>d.teams).filter(team=>!leaders.includes(team)))];
}
export function playoffBracket(world){
  const post=world.post;
  if(!post)return [];
  const rounds=[...(post.completed||[])];
  if(!rounds.some(summary=>summary.round===post.round))rounds.push(roundSummary(post));
  return rounds;
}
function regularFixture(world,i){
  const f=fixtures[i];
  return {id:world.year+'-R'+i,index:i,day:onDate(world.year,f.month,f.day),home:f.home,away:f.away,stage:'정규 시즌'};
}
function seriesFixture(world,s){
  const p=world.post,n=s.highWins+s.lowWins;
  const hosts=s.need===2?[1,1,1]:s.need===3?[1,1,0,0,1]:[1,1,0,0,0,1,1];
  const days=s.need===2?[0,1,2]:s.need===3?[0,1,3,4,6]:[0,1,3,4,5,7,8];
  return {id:world.year+'-P'+p.round+'-'+s.high+'-'+s.low+'-'+n,day:p.start+days[n],
    home:hosts[n]?s.high:s.low,away:hosts[n]?s.low:s.high,stage:playoffNames[p.round],number:n+1};
}
const winner=s=>s.highWins===s.need?s.high:s.lowWins===s.need?s.low:null;
export function upcoming(c,limit=1){
  const {team,world:w}=c.pro;
  if(w.champion)return [];
  if(w.post){
    const s=w.post.series.find(s=>!winner(s)&&(s.high===team||s.low===team));
    return s?[seriesFixture(w,s)]:[];
  }
  const out=[];
  for(let i=w.cursor;i<fixtures.length&&out.length<limit;i++){
    if(fixtures[i].home===team||fixtures[i].away===team)out.push(regularFixture(w,i));
  }
  return out;
}
function updateTable(w,home,away,h,a){
  const homeWin=h>a;w.records[home][homeWin?0:1]++;w.records[away][homeWin?1:0]++;
  w.records[home][2]+=h-a;w.records[away][2]+=a-h;
}
export function teamRatings(world,team,seed=0){
  let salt=2166136261;
  for(const letter of team)salt=Math.imul(salt^letter.charCodeAt(0),16777619);
  const roll=randomFor(salt^seed^Math.imul(world.year,73856093));
  return {off:.88+roll()*.24,pit:.88+roll()*.24,def:.88+roll()*.24};
}
export function aiScore(c,index,home,away){
  const {seed,world}=c.pro;
  const roll=randomFor(seed+Math.imul(index+1,314159)+world.year*293);
  const host=teamRatings(world,home,seed),visitor=teamRatings(world,away,seed);
  const runs=(bat,field,average)=>{
    // Draw a Poisson score with game-to-game variation in run environment.
    const stop=Math.exp(-average*bat.off/(field.pit**.7*field.def**.3)*(.65+roll()*.70));
    let score=0,product=roll();
    while(product>stop){score++;product*=roll();}
    return score;
  };
  let h=runs(host,visitor,4.53),a=runs(visitor,host,4.34);
  if(h===a){if(roll()<.53)h++;else a++;}
  return [h,a];
}
export function advanceOtherTeams(c,end){
  const w=c.pro.world;
  while(w.cursor<end){
    const i=w.cursor++,f=fixtures[i];updateTable(w,f.home,f.away,...aiScore(c,i,f.home,f.away));
  }
}
// Finish the league day before a player can change clubs. Never simulate a
// remaining game of the current team (notably the second half of a doubleheader).
export function advanceCalendar(c,day){
  const {team,world:w}=c.pro;
  if(w.post||w.champion)return;
  let end=w.cursor;
  while(end<fixtures.length){
    const f=regularFixture(w,end);
    if(f.day>=day||f.home===team||f.away===team)break;
    end++;
  }
  advanceOtherTeams(c,end);
}
function roundSummary(post){
  return {round:post.round,stage:playoffNames[post.round],start:post.start,
    series:post.series.map(s=>({...s,winner:winner(s)}))};
}
const series=(high,low,need)=>({high,low,need,highWins:0,lowWins:0});
function beginPost(w){
  const seeds=[0,1].map(league=>wildcardStandings(w,league).slice(0,6));
  w.post={seeds,round:0,start:onDate(w.year,9,30),series:seeds.flatMap(t=>[series(t[2],t[5],2),series(t[3],t[4],2)]),completed:[]};
}
function advanceBracket(c){
  const w=c.pro.world,p=w.post;
  while(!w.champion){
    for(const [i,s] of p.series.entries()){
      if(s.high===c.pro.team||s.low===c.pro.team)continue;
      while(!winner(s)){
        const f=seriesFixture(w,s);
        const [h,a]=aiScore(c,3000+p.round*100+i*10+s.highWins+s.lowWins,f.home,f.away);
        if((h>a?f.home:f.away)===s.high)s.highWins++;else s.lowWins++;
      }
    }
    if(p.series.some(s=>!winner(s)))return;
    (p.completed??=[]).push(roundSummary(p));
    const wins=p.series.map(winner);
    if(p.round===3){w.champion=wins[0];return;}
    p.start+=[5,9,11][p.round];p.round++;
    if(p.round===1)p.series=p.seeds.flatMap((t,i)=>[series(t[0],wins[i*2+1],3),series(t[1],wins[i*2],3)]);
    else if(p.round===2)p.series=p.seeds.map((t,i)=>{
      const [a,b]=wins.slice(i*2,i*2+2).sort((x,y)=>t.indexOf(x)-t.indexOf(y));return series(a,b,4);
    });
    else{const [a,b]=standings(w,wins);p.series=[series(a,b,4)];}
  }
}
export function commitFixture(c,f,h,a){
  const w=c.pro.world;
  if(h===a||upcoming(c)[0]?.id!==f.id)return false;
  if(!w.post){
    advanceOtherTeams(c,f.index);updateTable(w,f.home,f.away,h,a);w.cursor=f.index+1;
    if(!upcoming(c).length){advanceOtherTeams(c,fixtures.length);beginPost(w);advanceBracket(c);}
  }else{
    const s=w.post.series.find(s=>!winner(s)&&(s.high===c.pro.team||s.low===c.pro.team));
    if((h>a?f.home:f.away)===s.high)s.highWins++;else s.lowWins++;
    advanceBracket(c);
  }
  return true;
}
