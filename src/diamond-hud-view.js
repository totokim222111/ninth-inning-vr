import {drawPitchMap} from './duel-view.js';
import {hudReadout} from './diamond-hud.js';

const ivory='#fff9e9',mint='#87ead3',gold='#ffd16d',dim='#bed7d2',red='#ff977e';
function fieldDirection(c,sector){
  const to={좌익:-Math.PI/6,중견:0,우익:Math.PI/6}[sector];
  c.save();c.translate(685,379);
  const fan=(a,b,r,color)=>{
    c.beginPath();c.moveTo(0,0);c.arc(0,0,r,a-Math.PI/2,b-Math.PI/2);c.closePath();
    c.fillStyle=color;c.fill();
  };
  fan(-Math.PI/4,Math.PI/4,150,'#255953');
  fan(to-Math.PI/12,to+Math.PI/12,150,mint);
  fan(-Math.PI/4,Math.PI/4,82,'#ad7452');
  c.lineWidth=4;c.strokeStyle=ivory;
  c.beginPath();c.moveTo(-107,-107);c.lineTo(0,0);c.lineTo(107,-107);c.stroke();
  c.rotate(Math.PI/4);c.fillStyle='#305d4b';c.fillRect(-46,-46,46,46);
  c.strokeRect(-46,-46,46,46);
  c.fillStyle=ivory;for(const x of [-46,0])for(const y of [-46,0])c.fillRect(x-5,y-5,10,10);
  c.restore();
}

export function drawDiamondHUD(c,text,data,gestures){
  const {g,duel:b}=data,r=b.round,d=hudReadout(data,gestures);
  const say=(label,x,y,size,color=ivory,max=804-x)=>{if(label)text(c,label,x,y,size,color,true,max);};
  const right=(label,x,y,size,color,max)=>{
    c.textAlign='right';say(label,x,y,size,color,max);c.textAlign='left';
  };
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  c.save();c.textAlign='left';c.textBaseline='alphabetic';
  // A high, shallow strip leaves the actual batted ball and fielders in view.
  if(data.phase==='flight'){
    say(d.headline,30,72,45,gold,350);
    right(d.main,798,72,39,ivory,400);
    say(d.action,31,133,33,mint,765);
    rect(3,158,826,6,'#376063');c.restore();return;
  }
  if(r){
    say(r.number+' / '+r.total+'구',33,76,52,ivory,212);
    right(r.points+'점',794,81,66,gold,277);
    for(let i=0;i<r.total;i++)rect(251+43*i,47,35,22,i<r.played?mint:i===r.number-1?gold:'#416267');
    say(r.done?'개인 최고  '+r.best+'점':r.streak>=3?r.streak+'연속   ×2':(r.streak?r.streak+'연속   ·   ':'')+'3연속부터 2배',36,134,32,dim,425);
    right(d.edge||(r.last!=null?'직전  +'+r.last+'점':''),796,133,32,d.zone?.ready?gold:mint,336);
  }else{
    say(g.inning+'회'+(g.half==='top'?'초':'말'),33,73,46,gold,146);
    const squad=(code,points,x,active)=>{
      say(code,x,74,47,active?ivory:dim,114);
      right(String(points),x+174,77,56,ivory,65);
      if(active)rect(x,86,166,5,mint);
    };
    squad(g.awayCode,g.away,218,g.half==='top');squad(g.homeCode,g.home,438,g.half!=='top');
    const dots=(label,count,max,x,col)=>{
      say(label,x,140,36,ivory,35);
      for(let i=0;i<max;i++){
        c.fillStyle=i<count?col:'#466368';c.beginPath();c.arc(x+54+i*36,127,13,0,Math.PI*2);c.fill();
      }
    };
    dots('B',g.balls,3,35,'#81f5b2');dots('S',g.strikes,2,210,gold);dots('O',g.outs,2,356,red);
    g.bases.forEach((on,i)=>{
      c.save();c.translate(723+(1-i)*43,i===1?44:84);c.rotate(Math.PI/4);
      rect(-17,-17,34,34,on?gold:'#224044');c.lineWidth=3;c.strokeStyle=on?'#ffecb0':'#83a5a1';
      c.strokeRect(-17,-17,34,34);c.restore();
    });
    right(d.edge,799,143,30,d.zone?.ready?gold:mint,288);
  }
  rect(26,161,780,3,'#376063');
  const footer=454;
  if(d.tutorial){
    say(d.tutorial.title,37,223,46,gold);
    d.tutorial.vrBullets.forEach((l,i)=>say(l,38,285+i*61,36,ivory,752));
  }else{
    const space=d.map||d.sector?514:756;
    if(d.map)drawPitchMap(c,576,183,220,250,b);
    else if(d.sector)fieldDirection(c,d.sector);
    const compact=!!d.minor;
    say(d.headline,32,compact?232:248,60,d.invalid?red:gold,space);
    say(d.main,35,compact?300:325,43,ivory,space);
    say(d.note,36,compact?364:404,36,d.warn?red:mint,space);
    say(d.minor,37,423,33,dim,space);
  }
  rect(3,footer,826,79,'#184047');
  if(!d.tutorial&&b.challenge&&!b.challenge.chosen&&!b.challenge.resolved&&!data.next&&!data.canFastForward){
    say('보조 스틱',27,506,29,dim,132);
    b.challenge.options.forEach((opt,i)=>{
      const x=177+i*211;
      if(i===1)rect(x-12,465,207,56,gold);
      say(['←  ','↑  ','→  '][i]+opt.label,x,506,31,i===1?'#102a29':ivory,187);
    });
  }else{
    say(d.action,33,506,36,gold,763);
    if(d.action==='왼손 Y   메뉴'&&r)right('최고  '+r.best+'점',795,506,32,dim,316);
  }
  c.restore();
}
