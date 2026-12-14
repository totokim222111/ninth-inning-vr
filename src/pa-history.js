const hitBases={single:1,double:2,triple:3,home:4};
const labels={double:'2루타',triple:'3루타',home:'홈런',walk:'볼넷',intentionalWalk:'고의4구',
  hitByPitch:'몸에 맞는 공',strikeout:'삼진',doublePlay:'병살타',choice:'야수선택',error:'실책 출루',
  sacrificeFly:'희생플라이',sacrificeBunt:'희생번트'};
const fielders=['3루수','유격수','2루수','1루수','좌익수','중견수','우익수','투수','포수'];
const hitDirections=['좌전','중전','우전'];
const noAtBat=new Set(['walk','intentionalWalk','hitByPitch','sacrificeFly','sacrificeBunt','interference']);

export function ensurePaLog(g){
  return g.paLog??=Array.from({length:2},()=>Array.from({length:9},()=>[]));
}

export function formatPaLabel(result){
  const {kind,fielder,sector,sacrifice}=typeof result==='string'?{kind:result}:result;
  if(sacrifice&&kind==='fly')return labels.sacrificeFly;
  if(kind==='single')return (hitDirections[sector]??'')+'안타';
  if(kind==='fly'||kind==='ground'){
    const name=typeof fielder==='string'?fielder:fielders[fielder];
    return (name?name+' ':'')+(kind==='ground'?'땅볼':'뜬공');
  }
  return Object.hasOwn(labels,kind)?labels[kind]:'타격 방해';
}

export function recordPlateAppearance(g,result){
  const side=g.half==='top'?0:1,slot=g.line[side];
  const bases=result.hitBases??(Object.hasOwn(hitBases,result.kind)?hitBases[result.kind]:0);
  const kind=result.sacrifice&&result.kind==='fly'?'sacrificeFly':result.kind;
  const pa={inning:g.inning,half:g.half,side,slot,kind,label:formatPaLabel(result),
    source:result.source??'played',ab:!noAtBat.has(kind),hitBases:bases,runs:result.runs??0,
    rbi:result.rbi??(kind==='doublePlay'?0:result.runs??0)};
  ensurePaLog(g)[side][slot].push(pa);
  return pa;
}

export function batterPaSummary(g,side,slot){
  const entries=g?.paLog?.[side]?.[slot]??[];
  const ab=entries.filter(pa=>pa.ab).length,hits=entries.filter(pa=>pa.hitBases>0).length;
  return {pa:entries.length,ab,hits,hr:entries.filter(pa=>pa.kind==='home').length,
    bb:entries.filter(pa=>pa.kind==='walk'||pa.kind==='intentionalWalk').length,
    k:entries.filter(pa=>pa.kind==='strikeout').length,sf:entries.filter(pa=>pa.kind==='sacrificeFly').length,
    line:`오늘 ${ab}타수 ${hits}안타`,detail:entries.map(pa=>`${pa.inning}회 ${pa.label}`).join(' · '),entries:entries.slice()};
}
