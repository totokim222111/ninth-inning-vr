import * as T from 'three';
import {BAT_ZONE_GEOM,batZoneHalfY,clamp} from './physics.js';

// Build a smooth closed 2D baseball-bat silhouette polygon (in meters)
// matching BAT_ZONE_GEOM 1:1. Optional padX/padY expands the silhouette into
// the surrounding forgiveness halo ("주변 유효 타격 영역").
function buildBatPoints({padX=0,padY=0,knob=true}={}){
  const g=BAT_ZONE_GEOM;
  const x0=g.handleX-padX,x1=g.tipX+padX;
  const startY=batZoneHalfY(g.handleX)+padY;
  const endY=batZoneHalfY(g.tipX)+padY;
  const capR=Math.max(.024,endY*.88),capCenter=x1-capR;
  const hR=Math.max(.024,startY*.86),hc=x0+hR;
  const top=[];
  const xs=knob&&padX===0
    ?[x0,x0+.014,x0+.026,x0+.055,-.24,-.19,-.15,-.11,-.07,-.03,.02,.08,capCenter]
    :[hc,-.24,-.18,-.12,-.06,0,.06,capCenter];
  for(const x of xs){
    let y=batZoneHalfY(clamp(x,g.handleX,g.tipX))+padY;
    // Slight classic baseball bat knob flare at handle end
    if(knob&&padX===0&&x<=x0+.018)y=g.handleY*1.32;
    else if(knob&&padX===0&&x<=x0+.032)y=g.handleY*.92;
    top.push([x,y]);
  }
  const pts=[];
  // Smooth rounded left cap for outer surrounding halo: π (left-mid) -> π/2 (top-left)
  if(!knob||padX>0){
    for(let i=0;i<8;i++){
      const a=Math.PI-(Math.PI/2)*(i/8);
      pts.push([hc+Math.cos(a)*hR,Math.sin(a)*startY]);
    }
  }
  for(const p of top)pts.push(p);
  // Smooth rounded right barrel end cap: π/2 -> -π/2
  for(let i=1;i<=11;i++){
    const a=Math.PI/2-Math.PI*(i/12);
    pts.push([capCenter+Math.cos(a)*capR,Math.sin(a)*endY]);
  }
  for(let i=top.length-1;i>=0;i--)pts.push([top[i][0],-top[i][1]]);
  // Complete bottom-left rounded cap: -π/2 (bottom-left) -> -π (left-mid)
  if(!knob||padX>0){
    for(let i=1;i<8;i++){
      const a=-Math.PI/2-(Math.PI/2)*(i/8);
      pts.push([hc+Math.cos(a)*hR,Math.sin(a)*startY]);
    }
  }
  return pts;
}

function shapeFromPoints(pts){
  const shape=new T.Shape();
  pts.forEach(([x,y],i)=>{if(i===0)shape.moveTo(x,y);else shape.lineTo(x,y);});
  shape.closePath();
  return shape;
}

function lineLoopFromPoints(pts,z=0){
  const arr=[];
  for(const [x,y] of pts)arr.push(x,y,z);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(arr,3));
  return geo;
}

function buildCapsulePoints(x0,x1,r,segs=10){
  const pts=[];
  const lx=x0+r,rx=x1-r;
  for(let i=0;i<=segs;i++){
    const a=Math.PI/2-Math.PI*(i/segs);
    pts.push([rx+Math.cos(a)*r,Math.sin(a)*r]);
  }
  for(let i=0;i<=segs;i++){
    const a=-Math.PI/2-Math.PI*(i/segs);
    pts.push([lx+Math.cos(a)*r,Math.sin(a)*r]);
  }
  return pts;
}

// 3D screen/mobile bat-shaped hitting reticle + surrounding forgiveness halo
// + converging pitch-timing ring + on-bat contact burst flash.
export function createBatReticle(parent){
  const root=new T.Group();
  root.visible=false;
  root.renderOrder=5;

  // 1. Outer Surrounding Forgiveness Zone ("주변 유효 타격 영역")
  const haloGroup=new T.Group();
  const haloPts=buildBatPoints({padX:BAT_ZONE_GEOM.haloX,padY:BAT_ZONE_GEOM.haloY,knob:false});
  const haloFillMat=new T.MeshBasicMaterial({
    color:0x95f0d6,transparent:true,opacity:.12,side:T.DoubleSide,depthTest:false,depthWrite:false,toneMapped:false
  });
  const haloFill=new T.Mesh(new T.ShapeGeometry(shapeFromPoints(haloPts)),haloFillMat);
  haloFill.renderOrder=5;
  const haloLineMat=new T.LineBasicMaterial({
    color:0xbef8e5,transparent:true,opacity:.52,depthTest:false,depthWrite:false,toneMapped:false
  });
  const haloLine=new T.LineLoop(lineLoopFromPoints(haloPts,.0005),haloLineMat);
  haloLine.renderOrder=5;
  haloGroup.add(haloFill,haloLine);
  root.add(haloGroup);

  // 2. Effective Bat Body Silhouette ("방망이 모양 유효 타격 범위")
  const bodyPts=buildBatPoints({padX:0,padY:0,knob:true});
  const bodyFillMat=new T.MeshBasicMaterial({
    color:0xffcf5c,transparent:true,opacity:.23,side:T.DoubleSide,depthTest:false,depthWrite:false,toneMapped:false
  });
  const bodyFill=new T.Mesh(new T.ShapeGeometry(shapeFromPoints(bodyPts)),bodyFillMat);
  bodyFill.position.z=.001;bodyFill.renderOrder=5;
  const bodyLineMat=new T.LineBasicMaterial({
    color:0xffe8a1,transparent:true,opacity:.92,depthTest:false,depthWrite:false,toneMapped:false
  });
  const bodyLine=new T.LineLoop(lineLoopFromPoints(bodyPts,.0015),bodyLineMat);
  bodyLine.renderOrder=6;

  // Grip tape & barrel detail lines so the silhouette reads unmistakably as a baseball bat
  const detailPts=[];
  for(const gx of [-.30,-.265,-.23]){
    const hy=batZoneHalfY(gx)*.84;
    detailPts.push(gx,-hy,.0018,gx,hy,.0018);
  }
  for(const bx of [-.105,.115]){
    const hy=batZoneHalfY(bx)*.92;
    detailPts.push(bx,-hy,.0018,bx,hy,.0018);
  }
  const detailGeo=new T.BufferGeometry();
  detailGeo.setAttribute('position',new T.Float32BufferAttribute(detailPts,3));
  const detailMat=new T.LineBasicMaterial({
    color:0xfff3c8,transparent:true,opacity:.48,depthTest:false,depthWrite:false,toneMapped:false
  });
  const detailLines=new T.LineSegments(detailGeo,detailMat);
  detailLines.renderOrder=6;
  root.add(bodyFill,bodyLine,detailLines);

  // 3. Golden Sweet-Spot Core (centered right on aim=(0,0))
  const sweetPts=buildCapsulePoints(BAT_ZONE_GEOM.sweetMinX,BAT_ZONE_GEOM.sweetMaxX,.042,10);
  const sweetGroup=new T.Group();
  sweetGroup.position.z=.0022;
  const sweetFillMat=new T.MeshBasicMaterial({
    color:0xfff0a3,transparent:true,opacity:.36,side:T.DoubleSide,depthTest:false,depthWrite:false,toneMapped:false
  });
  const sweetFill=new T.Mesh(new T.ShapeGeometry(shapeFromPoints(sweetPts)),sweetFillMat);
  sweetFill.renderOrder=6;
  const sweetLineMat=new T.LineBasicMaterial({
    color:0xfffbe2,transparent:true,opacity:.95,depthTest:false,depthWrite:false,toneMapped:false
  });
  const sweetLine=new T.LineLoop(lineLoopFromPoints(sweetPts,.0004),sweetLineMat);
  sweetLine.renderOrder=6;
  // Precision center tick at (0, 0)
  const crossGeo=new T.BufferGeometry();
  crossGeo.setAttribute('position',new T.Float32BufferAttribute([
    -.016,0,.0008,.016,0,.0008, 0,-.016,.0008,0,.016,.0008
  ],3));
  const crossLines=new T.LineSegments(crossGeo,new T.LineBasicMaterial({
    color:0xffffff,transparent:true,opacity:.92,depthTest:false,depthWrite:false,toneMapped:false
  }));
  crossLines.renderOrder=7;
  sweetGroup.add(sweetFill,sweetLine,crossLines);
  root.add(sweetGroup);

  // 4. Converging Pitch-Timing Ring (shows 2D arrival window on flat/mobile screen)
  const timingMat=new T.MeshBasicMaterial({
    color:0xd8f8ee,transparent:true,opacity:0,side:T.DoubleSide,depthTest:false,depthWrite:false,toneMapped:false
  });
  const timingRing=new T.Mesh(new T.RingGeometry(.047,.057,36),timingMat);
  timingRing.position.z=.0035;
  timingRing.visible=false;
  timingRing.renderOrder=7;
  root.add(timingRing);

  // 5. On-Bat Contact Flash Ring (highlights exact spot on bat where ball was struck)
  const burstMat=new T.MeshBasicMaterial({
    color:0xfff3aa,transparent:true,opacity:0,side:T.DoubleSide,blending:T.AdditiveBlending,depthTest:false,depthWrite:false,toneMapped:false
  });
  const burstRing=new T.Mesh(new T.RingGeometry(.024,.062,28),burstMat);
  burstRing.position.z=.005;
  burstRing.visible=false;
  burstRing.renderOrder=8;
  root.add(burstRing);

  parent.add(root);

  let flashAge=0,flashLife=0,flashMaxScale=2.2;
  let lastHaloScale=-1;

  function flash(cue,barrelT=.76){
    const lx=clamp((barrelT-.76)*.84,BAT_ZONE_GEOM.handleX,BAT_ZONE_GEOM.tipX);
    burstRing.position.set(lx,0,.005);
    if(cue?.heavy){burstMat.color.setHex(0xfff4ad);flashLife=.30;flashMaxScale=3.1;}
    else if(cue?.kind==='barrel'){burstMat.color.setHex(0xffd466);flashLife=.24;flashMaxScale=2.4;}
    else if(cue?.kind==='graze'){burstMat.color.setHex(0x9bf5dc);flashLife=.20;flashMaxScale=1.8;}
    else{burstMat.color.setHex(0xffc06b);flashLife=.22;flashMaxScale=2.0;}
    flashAge=0;burstRing.scale.setScalar(.55);burstRing.visible=true;
  }

  function update({visible,aim,hand='right',haloScale=1,ball=null,phase='',dt=.016,time=0}){
    root.visible=!!visible||flashLife>0;
    if(!root.visible)return {inWindow:false};
    if(aim)root.position.set(aim.x,aim.y,-.42);
    root.scale.x=hand==='left'?-1:1;

    // Halo size reflects actual surrounding forgiveness scale
    const hs=clamp(haloScale,0,1.45);
    haloGroup.visible=visible&&hs>.05;
    if(haloGroup.visible&&Math.abs(hs-lastHaloScale)>.015){
      lastHaloScale=hs;
      const sx=.78+.22*hs,sy=.62+.38*hs;
      haloGroup.scale.set(sx,sy,1);
    }

    bodyFill.visible=bodyLine.visible=detailLines.visible=sweetGroup.visible=!!visible;

    let inWindow=false;
    if(visible&&phase==='pitch'&&ball&&ball.p.z<-.18&&ball.vel.z>5){
      const timeLeft=Math.max(0,(-.41-ball.p.z)/ball.vel.z);
      const tOpt=.091; // screenSwingPose arrival lead time
      timingRing.visible=timeLeft<.56;
      if(timingRing.visible){
        const diff=timeLeft-tOpt;
        const sc=diff>=0?clamp(1+diff*4.6,1,2.95):clamp(1+diff*3.2,.68,1);
        timingRing.scale.setScalar(sc);
        inWindow=timeLeft>=.022&&timeLeft<=.168;
        if(inWindow){
          timingMat.color.setHex(timeLeft<=.115?0x8cffd6:0xfff2a2);
          timingMat.opacity=.96;
          sweetFillMat.color.setHex(0xfff7b8);
          sweetFillMat.opacity=.58;
          sweetGroup.scale.setScalar(1.09);
          bodyLineMat.color.setHex(0xfff6c4);
          haloLineMat.opacity=.72;
        }else if(timeLeft<.022){
          timingMat.color.setHex(0xff8e66);
          timingMat.opacity=clamp(timeLeft/.022,.15,.75);
          sweetFillMat.color.setHex(0xfff0a3);sweetFillMat.opacity=.34;sweetGroup.scale.setScalar(1);
          bodyLineMat.color.setHex(0xffe8a1);haloLineMat.opacity=.48;
        }else{
          timingMat.color.setHex(0xd8f8ee);
          timingMat.opacity=clamp(1-(timeLeft-.168)/.40,.24,.78);
          sweetFillMat.color.setHex(0xfff0a3);sweetFillMat.opacity=.38;sweetGroup.scale.setScalar(1);
          bodyLineMat.color.setHex(0xffe8a1);haloLineMat.opacity=.52;
        }
      }
    }else{
      timingRing.visible=false;
      const idlePulse=1+.025*Math.sin(time*4.2);
      sweetFillMat.color.setHex(0xfff0a3);
      sweetFillMat.opacity=.36;
      sweetGroup.scale.setScalar(idlePulse);
      bodyLineMat.color.setHex(0xffe8a1);
      haloLineMat.opacity=.50;
    }

    if(flashLife>0){
      flashAge+=dt;
      const k=clamp(flashAge/flashLife,0,1);
      burstRing.scale.setScalar(.55+(flashMaxScale-.55)*(1-(1-k)*(1-k)));
      burstMat.opacity=(1-k)*.95;
      if(k>=1){flashLife=0;burstRing.visible=false;}
    }

    return {inWindow};
  }

  function reset(){
    flashLife=0;flashAge=0;burstRing.visible=false;timingRing.visible=false;
  }

  return {root,update,flash,reset};
}
