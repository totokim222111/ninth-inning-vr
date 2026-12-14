import {readLocal,writeLocal} from './league.js';

export const faces=[['oval','타원형'],['angular','각진형'],['broad','넓은형']];
export const builds=[['lean','슬림'],['balanced','균형'],['power','파워']];
export const hairstyles=[['crop','크롭 컷'],['part','사이드 파트'],['curls','짧은 컬'],['sweep','스윕백']];
export const styles=[['classic','클래식'],['pinstripe','핀스트라이프'],['contrast','배색 소매'],['road','원정형']];
export const skinTones=['#f0c7a8','#e0af87','#cb9471','#ab7354','#89563f','#603c31'];
export const hairColors=['#201b1a','#392922','#61402c','#835438','#b68a54','#66686b'];
export const kitPalettes=[
  ['구단',null],['아이보리',['#eee9d9','#252e3c','#e7e3d4']],['네이비',['#243755','#b94f47','#cbd1ce']],
  ['포리스트',['#194d46','#d9b879','#e9e3ce']],['버건디',['#793c44','#e4b764','#dddcd1']],
];
const clubColors={
  BOS:'#ab2639',NYY:'#23354b',LAD:'#174c87',SF:'#bb5328',NYM:'#25558b',SD:'#704c31',SEA:'#14605e',CHC:'#284d87',ATL:'#8d3040',PHI:'#b33043',
  BAL:'#c9662d',TOR:'#245795',TB:'#2d5980',CLE:'#993745',DET:'#233e5b',KC:'#356595',MIN:'#30455c',CWS:'#353c42',HOU:'#a64f2c',TEX:'#31528a',
  ATH:'#28614b',LAA:'#aa3342',MIL:'#34465b',STL:'#a73848',CIN:'#a9303d',PIT:'#725a2e',MIA:'#286370',WSH:'#9e3545',AZ:'#963f48',COL:'#52466f'
};
// Home and road jerseys, primary trim, secondary trim and home trousers.
const nationalKits={
  KOR:['#fcfcfb','#234eaa','#1746ad','#bd2240','#f0f2f6','classic'],
  JPN:['#f7f2e6','#26334e','#172843','#bc253f','#efeade','pinstripe'],
  USA:['#fcfbf7','#283b60','#162b52','#bd2439','#f4f3ed','classic'],
  DOM:['#fcfaf5','#b8243b','#2346a0','#d12541','#f5f1e9','contrast'],
  MEX:['#f8f7ed','#1c5847','#1e5e48','#be2138','#eeeadd','contrast'],
  TPE:['#fcfcf8','#285ab0','#2155ac','#d02843','#f1f2ef','classic'],
  ALS:['#f9eee0','#812e3d','#812e3d','#293b5b','#f0e9e1','contrast'],
  NLS:['#e9f2f5','#184c72','#184c72','#ba8341','#e4edf0','contrast']
};
export function clubKit(team,away=false) {
  if(Object.hasOwn(nationalKits,team)){
    const [home,road,trim,accent,pants,style]=nationalKits[team];
    return {jersey:away?road:home,trim,accent,pants:away?'#dce0e4':pants,style:away?'road':style};
  }
  return {jersey:away?'#c4ccd0':'#eeeade',trim:clubColors[team]||'#23534f',pants:away?'#bfc8cd':'#e9e6da'};
}
const allowed=(items,value,fallback)=>items.some(([id])=>id===value)?value:fallback;
const color=(value,fallback)=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)?value.toLowerCase():fallback;
const scale=(value,lo,hi)=>Number.isFinite(value)?Math.round(100*Math.max(lo,Math.min(hi,value)))/100:1;
export function normalizeLook(input,base){
  const x=input||{};
  return {face:allowed(faces,x.face,base.face),build:allowed(builds,x.build,base.build),hair:allowed(hairstyles,x.hair,base.hair),
    style:allowed(styles,x.style,base.style),skin:color(x.skin,base.skin),hairColor:color(x.hairColor,base.hairColor),
    jersey:color(x.jersey,base.jersey),trim:color(x.trim,base.trim),pants:color(x.pants,base.pants),
    ...(base.accent?{accent:base.accent}:{}),
    faceScale:scale(x.faceScale,.92,1.08),buildScale:scale(x.buildScale,.92,1.10),number:base.number,headwear:'game'};
}
export function defaultLook(team,player){
  const type=player.archetype||player.id,index=type==='park'?1:type==='yu'?2:0;
  const kit=clubKit(team);
  return {...kit,face:['oval','angular','broad'][index],build:['balanced','power','lean'][index],
    hair:['part','crop','sweep'][index],skin:skinTones[[2,3,1][index]],hairColor:hairColors[index===1?0:1],
    style:kit.style||(team==='NYY'?'pinstripe':'classic'),faceScale:1,buildScale:1,number:player.number,headwear:'game'};
}
const storageKey=(team,player)=>'look.'+team+'.'+player.id;
export function getLook(team,player) {
  const base=defaultLook(team,player);
  return normalizeLook(readLocal(storageKey(team,player),null),base);
}
export function saveLook(team,player,look){
  return writeLocal(storageKey(team,player),normalizeLook(look,defaultLook(team,player)));
}
export function rosterLook(team,away,slot,uniform){
  let seed=2166136261;
  for(const c of team+'-'+slot) seed=Math.imul(seed^c.charCodeAt(0),16777619);
  const pick=a=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return a[Math.floor(seed/4294967296*a.length)];};
  const colors=clubKit(team,away);
  const kit=uniform||{...colors,style:colors.style||(away?'road':team==='NYY'?'pinstripe':'classic')};
  const numbers=[41,28,6,37,53,19,43,12,34,26,44,55,29,16];
  return {face:pick(faces)[0],build:pick(builds)[0],hair:pick(hairstyles)[0],skin:pick(skinTones),hairColor:pick(hairColors.slice(0,5)),
    faceScale:1,buildScale:1,jersey:kit.jersey,trim:kit.trim,pants:kit.pants,style:kit.style,
    ...(kit.accent?{accent:kit.accent}:{}),number:numbers[slot%numbers.length],headwear:'game'};
}
