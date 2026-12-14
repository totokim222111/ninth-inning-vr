import * as T from 'three';
import {PLATE,clamp} from './physics.js';
import {sectorNames,targetRadius} from './duel.js';
import {courseTransform} from './screen-play.js';

export function drawPitchMap(ctx,x,y,w,h,board,aim=null){
  ctx.save();ctx.translate(x,y);
  ctx.fillStyle='#0a2126';ctx.fillRect(0,0,w,h);
  const {unit,x:px,y:py}=courseTransform(w,h,board.role);
  const left=w*.5-PLATE.width*.5*unit,top=py(PLATE.top),width=PLATE.width*unit,height=(PLATE.top-PLATE.bottom)*unit;
  ctx.lineWidth=Math.max(1,w*.008);ctx.strokeStyle='#77918b';ctx.strokeRect(left,top,width,height);
  ctx.strokeStyle='#395852';ctx.beginPath();
  for(let i=1;i<3;i++){
    ctx.moveTo(left+width*i/3,top);ctx.lineTo(left+width*i/3,top+height);
    ctx.moveTo(left,top+height*i/3);ctx.lineTo(left+width,top+height*i/3);
  }
  ctx.stroke();
  const entries=board.entries;
  const target=board.target||entries.at(-1)?.requested;
  if(target){
    ctx.strokeStyle='#79e3d1';ctx.lineWidth=w*.023;const cx=px(target.x),cy=py(target.y),r=w*.067;
    ctx.beginPath();ctx.moveTo(cx,cy-r);ctx.lineTo(cx+r,cy);ctx.lineTo(cx,cy+r);ctx.lineTo(cx-r,cy);ctx.closePath();ctx.stroke();
  }
  entries.forEach((e,i)=>{
    if(!e.mark)return;
    const last=i===entries.length-1,r=w*(last?.085:.065);
    const rawX=px(e.mark.x),rawY=py(e.mark.y),cx=clamp(rawX,r,w-r),cy=clamp(rawY,r,h-r);
    ctx.fillStyle=last?'#ffd27d':'#9db7ac';ctx.beginPath();
    if(cx!==rawX||cy!==rawY){
      ctx.save();ctx.translate(cx,cy);ctx.rotate(Math.atan2(rawY-cy,rawX-cx));ctx.moveTo(r,0);ctx.lineTo(-r,-r);ctx.lineTo(-r,r);ctx.closePath();ctx.restore();
    }else ctx.arc(cx,cy,r,0,2*Math.PI);
    ctx.fill();ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#10272b';
    ctx.font='bold '+Math.max(8,Math.floor(r*1.48))+'px Arial';ctx.fillText(e.number,cx,cy+.5);
  });
  if(aim){
    const cx=clamp(px(aim.x),3,w-3),cy=clamp(py(aim.y),3,h-3),r=w*.058;
    ctx.beginPath();
    ctx.arc(cx,cy,r,0,2*Math.PI);
    ctx.moveTo(cx-r*1.7,cy);ctx.lineTo(cx+r*1.7,cy);
    ctx.moveTo(cx,cy-r*1.7);ctx.lineTo(cx,cy+r*1.7);
    ctx.strokeStyle='#0a2126';ctx.lineWidth=w*.028;ctx.stroke();
    ctx.strokeStyle='#ffca62';ctx.lineWidth=w*.014;ctx.stroke();
  }
  ctx.restore();
}

export function createDuelTargets(world){
  const mint=new T.MeshBasicMaterial({color:0x80ffde,side:T.DoubleSide,depthWrite:false,toneMapped:false});
  const call=new T.Mesh(new T.RingGeometry(.083,.098,4).rotateZ(Math.PI/2),mint);
  call.visible=false;world.add(call);
  const field=new T.Group();world.add(field);field.visible=false;
  const positions=[];
  function p(r,a){return [r*Math.sin(a),.095,-r*Math.cos(a)];}
  function strip(r1,r2,a,b){
    const inner=p(r1,a),outer=p(r2,a),end=p(r2,b),start=p(r1,b);
    positions.push(...inner,...outer,...end,...inner,...end,...start);
  }
  const edge=Math.PI/12;
  for(let i=0;i<30;i++)strip(targetRadius,targetRadius+.53,-edge+edge*2*i/30,-edge+edge*2*(i+1)/30);
  strip(targetRadius-4,targetRadius+.53,-edge,-edge+.008);strip(targetRadius-4,targetRadius+.53,edge-.008,edge);
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  const stripe=new T.Mesh(geometry,mint);field.add(stripe);
  const labels=sectorNames.map(name=>{
    const c=document.createElement('canvas');c.width=512;c.height=128;
    const ctx=c.getContext('2d');ctx.fillStyle='#0e3536';ctx.fillRect(0,0,c.width,c.height);
    ctx.fillStyle='#83e6ce';ctx.fillRect(0,c.height-9,c.width,9);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 67px Arial, "Malgun Gothic", sans-serif';
    ctx.fillStyle='#effaeb';ctx.fillText(name+'  +100',256,64);
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
  });
  const sign=new T.Mesh(new T.PlaneGeometry(12,3),new T.MeshBasicMaterial({map:labels[0],toneMapped:false}));
  sign.position.set(0,4.3,-86);field.add(sign);
  function update(s){
    const waiting=['ready','held','delivery','regroup'].includes(s.phase);
    call.visible=s.active&&!!s.call&&waiting;
    if(call.visible){
      call.position.set(s.call.x,s.call.y,-.38);
      const pulse=1+.08*Math.sin((s.clock||0)*5.2);
      call.scale.setScalar(s.phase==='held'?1.06:pulse);
    }
    field.visible=s.active&&s.sector!=null&&['lead','windup','pitch','flight'].includes(s.phase);
    if(field.visible){
      field.rotation.y=(1-s.sector)*Math.PI/6;
      mint.color.setHex(s.phase==='flight'&&s.metrics.reachedSector===s.sector?0xffcf68:0x80ffde);
      sign.material.map=labels[s.sector];
    }else if(call.visible)mint.color.setHex(0x80ffde);
  }
  return {call,field,update};
}
