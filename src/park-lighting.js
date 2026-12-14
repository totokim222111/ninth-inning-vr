import * as THREE from 'three';

export const sunDirection = new THREE.Vector3(-.80,.47,.29).normalize();
export const lightTarget = new THREE.Vector3(0,0,-12);

// Position, optical aiming point on the turf, and relative bank power. The fixtures,
// irradiance bake and infield key all use the same surveyed park coordinates.
export const floodBanks = [
  {position:[-91,36,-38], aim:[-18,-31], power:1.22},
  {position:[-73,39,-111],aim:[-34,-78], power:1.07},
  {position:[-39,39,-150],aim:[-15,-90], power:1.14},
  {position:[56,39,-144], aim:[22,-89],  power:1.16},
  {position:[91,35,-42],  aim:[18,-35],  power:1.20},
  {position:[-32,38,29],  aim:[-6,-17],  power:.94},
  {position:[32,38,29],   aim:[0,-12],   power:1.37}
];

const mapSize=384, extent=318, startX=-159, startZ=-212, maxHeight=52;
const lightCoordinates = `
  vec2 parkUV(vec2 p){return clamp((p-vec2(${startX.toFixed(1)},${startZ.toFixed(1)}))/${extent.toFixed(1)},0.,1.);}
`;

// Moving receivers sample the same grandstand shadows and lamp distribution
// as the turf. Three still supplies the moving-player shadows, sky and reflections.
export function playerLighting(state) {
  const configured=new WeakSet();
  function configure(material){
      if(!material?.isMeshStandardMaterial||configured.has(material))return;
      configured.add(material);
      const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
      material.onBeforeCompile=function(shader,renderer){
        previous.call(this,shader,renderer);
        shader.uniforms.receiverNight=state.night;shader.uniforms.receiverMask=state.sunMask;
        shader.uniforms.receiverBanks=state.map;shader.uniforms.receiverSun=state.sunDir||{value:sunDirection};shader.uniforms.fieldReceiver=state.receiverWeight;
        shader.uniforms.receiverSunset=state.sunset||{value:0};shader.uniforms.receiverRain=state.rain||{value:0};
        shader.vertexShader='varying vec3 receiverWorld;\n'+shader.vertexShader.replace(
          '#include <project_vertex>','#include <project_vertex>\n receiverWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
        shader.fragmentShader=`uniform float receiverNight,fieldReceiver,receiverSunset,receiverRain; uniform sampler2D receiverMask,receiverBanks;
          uniform vec3 receiverSun; varying vec3 receiverWorld; ${lightCoordinates}\n`+shader.fragmentShader;
        shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
          float received;
          if(receiverNight>.5){
            float banks=texture2D(receiverBanks,parkUV(receiverWorld.xz)).g*3.23;
            received=mix(clamp(.12+banks*.75,.24,1.08),.34,smoothstep(24.,66.,receiverWorld.y));
          }else{
            vec2 ground=receiverWorld.xz-receiverSun.xz*(receiverWorld.y/receiverSun.y);
            received=1.-.96*texture2D(receiverMask,parkUV(ground)).r;
          }
          received=mix(1.,received,fieldReceiver);
          reflectedLight.directDiffuse*=received;reflectedLight.directSpecular*=received;
          // Stylized stadium rim highlight adapting to day, sunset, night & rain atmosphere.
          vec3 rimView=normalize(vViewPosition);
          float rimTerm=pow(1.-clamp(dot(normalize(geometryNormal),rimView),0.,1.),2.75);
          vec3 rimTint=mix(vec3(.32,.27,.18),vec3(.22,.32,.44),receiverNight);
          rimTint=mix(rimTint,vec3(.48,.25,.12),receiverSunset*.85);
          rimTint=mix(rimTint,vec3(.24,.38,.48),receiverRain*.65);
          reflectedLight.directDiffuse+=rimTint*rimTerm*(.50+.50*received);`);
      };
      material.customProgramCacheKey=()=>key+'-ballpark-receiver';material.needsUpdate=true;
  }
  return function lightPlayers(root) {
    root.traverse(({material})=>{if(Array.isArray(material))material.forEach(configure);else configure(material);});
  };
}

// The floodlight field never changes; only the sun's shadows depend on the hour.
// A second call for a lower sun reuses the lamp field of the first (lampField).
export function bakeLighting(placements,ring,sun=sunDirection,lampField=null) {
  const canvas=document.createElement('canvas');canvas.width=canvas.height=mapSize;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.fillStyle='#000';ctx.fillRect(0,0,mapSize,mapSize);
  const polygons=[];
  function polygon(vertices){
    const level=vertices.reduce((v,p)=>v+p[1],0)/vertices.length;
    polygons.push({level,vertices});
  }
  function roof(matrix,local){
    polygon(local.map(p=>new THREE.Vector3(...p).applyMatrix4(matrix).toArray()));
  }
  function post(a,b,width){
    const dx=b[0]-a[0]-(b[1]-a[1])*sun.x/sun.y;
    const dz=b[2]-a[2]-(b[1]-a[1])*sun.z/sun.y;
    const norm=Math.hypot(dx,dz)||1,u=dz/norm*width*.5,v=-dx/norm*width*.5;
    polygon([[a[0]-u,a[1],a[2]-v],[a[0]+u,a[1],a[2]+v],
      [b[0]+u,b[1],b[2]+v],[b[0]-u,b[1],b[2]-v]]);
  }
  for(const m of placements.canopyMatrices){
    for(const [za,zb,ya,yb] of [[-7.8,-2.4,4.65,5.87],[-2.4,2.45,5.87,6.03]]){
      roof(m,[[-5.35,ya,za],[5.35,ya,za],[5.35,yb,zb],[-5.35,yb,zb]]);
    }
    for(const x of [-4.85,4.85]){
      const a=new THREE.Vector3(x,0,1.86).applyMatrix4(m),b=new THREE.Vector3(x,5.97,1.86).applyMatrix4(m);
      post(a.toArray(),b.toArray(),.25);
    }
  }
  for(const m of placements.dugoutMatrices){
    roof(m,[[-7.85,2.42,-1.65],[7.85,2.42,-1.65],[7.85,2.18,1.65],[-7.85,2.18,1.65]]);
  }
  const edge=(p,r,y)=>[p.x+p.nx*r,y,p.z+p.nz*r];
  const n=Math.ceil(ring.total/4);
  for(let i=0;i<n;i++){
    const a=ring.at(i*ring.total/n),b=ring.at((i+1)*ring.total/n);
    const fair=a.z < -50 && Math.abs(Math.atan2(a.x,-a.z))<Math.PI*.2515;
    const height=fair?2.65:1.28;
    polygon([edge(a,0,.02),edge(b,0,.02),edge(b,0,height),edge(a,0,height)]);
    const rows=fair?10:14;
    // Stepped cross-section of the solid risers. Only their exterior silhouette is needed.
    for(let j=0;j<rows;j+=3){
      const k=Math.min(rows,j+3);
      polygon([edge(a,.40+j*.79,height+j*.416),edge(b,.40+j*.79,height+j*.416),
        edge(b,.40+k*.79,height+k*.416),edge(a,.40+k*.79,height+k*.416)]);
    }
  }
  polygon([[-37,12,-130],[-5,12,-134],[-5,21.55,-134],[-37,21.55,-130]]);
  for(const bank of floodBanks){
    const [x,y,z]=bank.position;
    const n=new THREE.Vector2(bank.aim[0]-x,bank.aim[1]-z).normalize();
    const dx=-n.y*4.1,dz=n.x*4.1;
    polygon([[x-dx,y-1.4,z-dz],[x+dx,y-1.4,z+dz],[x+dx,y+1.4,z+dz],[x-dx,y+1.4,z-dz]]);
    const p=(u,h,d)=>[x-n.y*u+n.x*d,h,z+n.x*u+n.y*d];
    for(const s of [-1,1]) for(const d of [-.68,.68])post(p(s*2,0,d*2),p(s,y-.9,d),.29);
    for(let k=0;k<7;k++){
      const h0=k*(y-2.5)/7,h1=(k+1)*(y-2.5)/7,a=2-k*.14,b=a-.14;
      post(p(-a,h0,.75),p(b,h1,.75),.14);post(p(a,h0,.75),p(-b,h1,.75),.14);
    }
  }
  polygons.sort((a,b)=>a.level-b.level);
  const visibility=document.createElement('canvas');visibility.width=visibility.height=1024;
  const mask=visibility.getContext('2d');mask.fillStyle='black';mask.fillRect(0,0,1024,1024);mask.fillStyle='white';
  mask.scale(1024/mapSize,1024/mapSize);
  for(const {level,vertices} of polygons){
    const g=Math.min(255,Math.round(level*255/maxHeight));ctx.fillStyle=`rgb(${g} ${g} ${g})`;
    ctx.beginPath();mask.beginPath();vertices.forEach(([x,y,z],i)=>{
      const px=(x-y*sun.x/sun.y-startX)*mapSize/extent;
      const py=(z-y*sun.z/sun.y-startZ)*mapSize/extent;
      if(i){ctx.lineTo(px,py);mask.lineTo(px,py);}else{ctx.moveTo(px,py);mask.moveTo(px,py);}
    });ctx.closePath();ctx.fill();mask.closePath();mask.fill();
  }
  const castHeight=ctx.getImageData(0,0,mapSize,mapSize).data;
  // RGB stores the sunlight blocker height and night illuminance and bearing. Alpha
  // stores the other horizontal component. No per-frame or per-eye lighting bake.
  const packed=new Uint8Array(mapSize*mapSize*4);
  const lamps=floodBanks.map(({position,aim,power})=>{
    const [x,y,z]=position;const dir=new THREE.Vector3(aim[0]-x,-y,aim[1]-z).normalize();
    return {x,y,z,dir,power};
  });
  if(lampField){
    for(let k=0;k<packed.length;k+=4){packed[k]=castHeight[k];packed[k+1]=lampField[k+1];packed[k+2]=lampField[k+2];packed[k+3]=lampField[k+3];}
  }else for(let j=0;j<mapSize;j++) for(let i=0;i<mapSize;i++){
    const x=startX+(i+.5)*extent/mapSize,z=startZ+(j+.5)*extent/mapSize;
    let light=0,dx=0,dy=0,dz=0;
    for(const bank of lamps){
      const bx=bank.x-x,bz=bank.z-z,d2=bx*bx+bank.y*bank.y+bz*bz,inv=1/Math.sqrt(d2);
      const beam=-(bx*bank.dir.x+bank.y*bank.dir.y+bz*bank.dir.z)*inv;
      const t=THREE.MathUtils.clamp((beam-.80)/.175,0,1);
      const e=bank.power*4700/(d2+460)*(bank.y*inv)*t*t*(3-2*t);
      light+=e;dx+=bx*inv*e;dy+=bank.y*inv*e;dz+=bz*inv*e;
    }
    const l=Math.hypot(dx,dy,dz)||1,k=4*(j*mapSize+i);
    packed[k]=castHeight[k];packed[k+1]=Math.min(255,Math.round(light*79));
    packed[k+2]=Math.round(127.5+127.5*dx/l);packed[k+3]=Math.round(127.5+127.5*dz/l);
  }
  const texture=new THREE.DataTexture(packed,mapSize,mapSize,THREE.RGBAFormat);
  texture.minFilter=texture.magFilter=THREE.LinearFilter;texture.needsUpdate=true;
  const softened=document.createElement('canvas');softened.width=softened.height=1024;
  const blur=softened.getContext('2d',{willReadFrequently:true});blur.filter='blur(.75px)';blur.drawImage(visibility,0,0);
  const rgba=blur.getImageData(0,0,1024,1024).data,maskBytes=new Uint8Array(1024*1024);
  for(let i=0;i<maskBytes.length;i++)maskBytes[i]=rgba[i*4];
  const sunMask=new THREE.DataTexture(maskBytes,1024,1024,THREE.RedFormat);
  sunMask.minFilter=THREE.LinearMipmapLinearFilter;sunMask.magFilter=THREE.LinearFilter;
  sunMask.anisotropy=4;sunMask.generateMipmaps=true;sunMask.needsUpdate=true;
  return {texture,sunMask,packed,sun:sun.clone()};
}

// Static park materials read the light distribution at vertices. The infield and
// mound read it per fragment, where the camera can see shadow edges at close range.
export function lightParkMaterial(material,state,{crowd=false,finish=false}={}) {
  material.onBeforeCompile=shader=>{
    shader.uniforms.parkNight=state.night;shader.uniforms.parkLightMap=state.map;
    shader.uniforms.parkSun=state.sunDir||{value:sunDirection};
    if(crowd){
      shader.uniforms.crowdTime=state.crowdTime||{value:0};
      shader.uniforms.crowdEnergy=state.crowdEnergy||{value:0};
      shader.uniforms.crowdShare=state.crowdShare||{value:1};
      shader.uniforms.crowdWave=state.crowdWave||{value:0};
    }
    shader.vertexShader=`uniform float parkNight; uniform sampler2D parkLightMap; uniform vec3 parkSun;
      ${crowd?'uniform float crowdTime,crowdEnergy,crowdShare,crowdWave; attribute vec2 fanSeed;':''}
      varying vec2 parkExposure; ${lightCoordinates}
      ${finish?'attribute vec2 finishRM; varying vec2 faceFinish;':''}\n`+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
      vec4 parkLocal=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        parkLocal=instanceMatrix*parkLocal;
      #endif
      vec3 pk=(modelMatrix*parkLocal).xyz;
      ${crowd?`{
        // Every spectator is one quad. fanSeed is constant across it, so each fan
        // rises, hops and settles on a personal schedule instead of the whole
        // stand sliding as a sheet. The top edge travels further than the seat edge.
        float head=step(.5,fract(uv.y*4.)),eager=fract(fanSeed.x*7.31);
        float joins=step(fanSeed.x,crowdShare);
        float stand=joins*smoothstep(0.,1.,clamp((crowdEnergy-.20-eager*.34)*3.1,0.,1.));
        float hop=abs(sin(crowdTime*(6.1+eager*3.6)+fanSeed.x*61.))*stand*(.04+.17*smoothstep(.52,1.,crowdEnergy));
        float lap=pow(max(0.,sin(atan(pk.x,-pk.z-38.)*3.-crowdTime*2.3)),3.)*crowdWave;
        float settle=sin(crowdTime*(.8+eager*.9)+fanSeed.x*40.)*.011;
        float rise=stand*.15+hop+lap*.10+head*(stand*.23+lap*.26+settle);
        transformed.y+=rise;pk.y+=rise;
        transformed.x+=head*(stand+lap*.6)*sin(crowdTime*(4.1+eager*3.)+fanSeed.x*23.)*.034;
      }`:''}
      if(parkNight>.5){
        float lamps=texture2D(parkLightMap,parkUV(pk.xz)).g*3.23;
        float spill=clamp(.17+lamps*.58,.19,1.16)*mix(1.,.62,smoothstep(1.,19.,pk.y));
        parkExposure=vec2(spill,.67);
      }else{
        float block=texture2D(parkLightMap,parkUV(pk.xz-parkSun.xz*(pk.y/parkSun.y))).r*${maxHeight.toFixed(1)};
        float slack=.20/max(.16,parkSun.y);
        float visible=1.-smoothstep(slack,slack+1.78,block-pk.y);
        parkExposure=vec2(mix(.11,1.,visible),mix(.56,1.,visible));
      }
      ${finish?'faceFinish=finishRM;':''}
      #include <project_vertex>`);
    shader.fragmentShader=`uniform float parkNight; varying vec2 parkExposure; ${finish?'varying vec2 faceFinish;':''}\n`+shader.fragmentShader;
    if(crowd){
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        float value=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(value)*vec3(.91,.992,1.05),.13+parkNight*.13);
        diffuseColor.rgb*=(parkExposure.y*.27+parkExposure.x*.73)*mix(.86,.72,parkNight);`);
    }else{
      shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        reflectedLight.directDiffuse*=parkExposure.x; reflectedLight.directSpecular*=parkExposure.x;
        reflectedLight.indirectDiffuse*=parkExposure.y; reflectedLight.indirectSpecular*=parkExposure.y;`);
    }
    if(finish){
      shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=faceFinish.x;')
        .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=faceFinish.y;');
    }
  };
  material.customProgramCacheKey=()=>`harbor-exposure-${crowd}-${finish}`;
  return material;
}

export function groundMaterials(detail,state,wear){
  const shared={tile:{value:detail},wearMap:{value:wear},parkNight:state.night,parkSunset:state.sunset||{value:0},
    parkOvercast:state.overcast||{value:0},parkRain:state.rain||{value:0},
    semiReal:state.semiReal||{value:1},parkTime:state.crowdTime||{value:0},
    parkLightMap:state.map,parkSunMask:state.sunMask,sunDir:{value:sunDirection.clone()},
    hazeColor:{value:new THREE.Color('#acc2ba')},
    turfDark:{value:new THREE.Color('#225c31')},turfLight:{value:new THREE.Color('#74b44a')},
    clayDark:{value:new THREE.Color('#8a4028')},clayLight:{value:new THREE.Color('#d49260')}};
  const vertexShader=`#include <common>
    #include <shadowmap_pars_vertex>
    varying vec3 fieldWorld; varying vec3 fieldNormal;
    varying float lineAcross;
    void main(){
      lineAcross=uv.y;
      vec4 worldPosition=modelMatrix*vec4(position,1.);fieldWorld=worldPosition.xyz;
      vec3 transformedNormal=normalize(normalMatrix*normal);
      fieldNormal=inverseTransformDirection(transformedNormal,viewMatrix);
      gl_Position=projectionMatrix*viewMatrix*worldPosition;
      #include <shadowmap_vertex>
    }`;
  const fragmentShader=`#include <common>
    #include <packing>
    #include <shadowmap_pars_fragment>
    uniform bool receiveShadow;
    #include <shadowmask_pars_fragment>
    uniform sampler2D tile,wearMap,parkLightMap,parkSunMask; uniform float parkNight,parkSunset,parkOvercast,parkRain,semiReal,parkTime;
    uniform vec3 sunDir,hazeColor,turfDark,turfLight,clayDark,clayLight; varying vec3 fieldWorld,fieldNormal;
      varying float lineAcross;
    ${lightCoordinates}
    void main(){
      vec3 N=normalize(fieldNormal); if(N.y<0.)N=-N;
      vec2 p=vec2(fieldWorld.x,-fieldWorld.z);float a=abs(p.x);
      vec3 eye=cameraPosition-fieldWorld;float distanceToEye=max(.01,length(eye));vec3 V=eye/distanceToEye;
      vec2 viewXZ=eye.xz/max(.001,length(eye.xz));
      vec3 grain=texture2D(tile,p*.64).rgb,nearby=texture2D(tile,p*.64+vec2(.008,-.005)).rgb;
      vec3 broad=texture2D(tile,mat2(.031,.023,-.023,.031)*p).rgb;
      // A single filtered sample selects a 6.4 m patch. Plates, bags and the
      // pitching rubber share one texture at 1.25 cm per texel.
      bool plate=p.y<8.,bag=p.y>29.||a>9.6;
      vec2 patchOffset=plate?p:bag?vec2(a,p.y)-(p.y>29.?vec2(0.,38.789):vec2(19.394)):p-vec2(0.,18.);
      vec3 marks=texture2D(wearMap,patchOffset/6.4+.5).rgb;
      float wear=((plate?marks.r:bag?marks.b:marks.g)-.502)*semiReal;
      float grit=(grain.g-.5)*.36+(grain.r-nearby.r)*.24;
      float local=1.-smoothstep(12.,50.,distanceToEye);
      float movingShadow=getShadowMask();
      vec3 ambient=mix(vec3(.33,.46,.58),vec3(.105,.155,.235),parkNight);
      ambient=mix(ambient,vec3(.33,.27,.33),parkSunset*.75);
      ambient=mix(ambient,vec3(.30,.36,.40),parkOvercast*.55);
      vec3 L=sunDir,radiance;
      vec4 bake=texture2D(parkLightMap,parkUV(fieldWorld.xz));
      vec2 bankXZ=(bake.ba-.5)*2.;
      vec3 bankL=normalize(vec3(bankXZ.x,sqrt(max(.045,1.-dot(bankXZ,bankXZ))),bankXZ.y));
      vec3 nightRad=vec3(.465,.541,.705)*(bake.g*3.04)*mix(.50,1.,movingShadow);
      float staticSun=1.-texture2D(parkSunMask,parkUV(fieldWorld.xz-sunDir.xz*(fieldWorld.y/sunDir.y))).r;
      vec3 dayCol=mix(vec3(1.95,1.63,1.29),vec3(2.25,1.16,.64),parkSunset);
      dayCol=mix(dayCol,vec3(1.18,1.24,1.28),parkOvercast*.65);
      vec3 dayRad=dayCol*mix(staticSun*movingShadow,.76+.24*movingShadow,parkOvercast*.58);
      L=normalize(mix(sunDir,bankL,parkNight));
      radiance=mix(dayRad,nightRad,parkNight)+nightRad*parkSunset*.28+nightRad*parkRain*.42;
      vec2 bases=vec2(p.y+p.x,p.y-p.x)*.70710678;
      vec2 corner=abs(bases-vec2(13.715))-vec2(8.77);
      // The cut is ruled, as a ground crew leaves it. What sells it is the lip of
      // turf standing over the clay, added below, and a feather that grows with range.
      float nick=((grain.g-.5)*.033+(broad.b-.5)*.048)*local;
      float inGrass=length(max(corner,0.))+min(max(corner.x,corner.y),0.)-3.45+nick;
      #ifdef CLAY_ONLY
        float dirt=1.,arcEdge=-9.;
      #else
        float arcEdge=length(p-vec2(0.,18.32))-28.985+nick;
        float inArc=1.-smoothstep(-.055,.06,arcEdge);
        float inWedge=smoothstep(-1.95,-1.83,bases.x)*smoothstep(-1.95,-1.83,bases.y);
        float feather=.024+distanceToEye*.0018;
        float dirt=inArc*inWedge*smoothstep(-feather+.01,feather+.01,inGrass);
        float sacks=min(length(vec2(a,p.y)-vec2(19.394,19.394)),length(p-vec2(0.,38.789)));
        dirt=max(dirt,inWedge*(1.-smoothstep(2.70,2.84,sacks)));
        dirt=max(dirt,1.-smoothstep(4.13,4.22,length(p-vec2(0.,.21))+nick));
        dirt=max(dirt,1.-smoothstep(2.70,2.81,length(p-vec2(0.,18.0))+nick));
      #endif
      // Two passes with a reel mower. The nearer cut runs parallel to the
      // base paths. The outfield is cut into wider alternating lanes.
      float farCut=smoothstep(26.,30.,length(p-vec2(0.,18.32)));
      vec2 rows=bases*vec2(.704,.704)+vec2(1.28,-.40);
      vec2 outer=vec2(.835*p.x+.55*p.y,.835*p.x-.55*p.y)*.392+vec2(.76,1.68);
      float cutNoise=((grain.b-.5)*.055+(broad.g-.5)*.19)*local;
      vec2 m=mix(sin(rows+nick+cutNoise),sin(outer+nick),farCut);
      float aa=.097+min(.26,distanceToEye*.0022);
      vec2 strip=smoothstep(vec2(-aa),vec2(aa),m)*2.-1.;
      vec2 lean=vec2(.67,-.745)*strip.x+vec2(-.67,-.745)*strip.y*.69;
      float granular=grain.r-nearby.r;vec2 perturb=vec2(granular,grain.b-nearby.b);
      vec3 bladeNormal=normalize(N+vec3(lean.x*.104+perturb.x*.35,0.,lean.y*.104+perturb.y*.29));
      float grazing=1.-clamp(V.y,0.,1.);
      float facing=dot(lean,viewXZ)*grazing;
      float verdure=.39+(broad.b-.5)*.28+(grain.b-.5)*.21+strip.x*.135+strip.y*.09;
      verdure+=.043*(1.-farCut)*(1.-smoothstep(.15,.36,verdure));
      vec3 turf=mix(turfDark,turfLight,clamp(verdure,0.,1.));
      turf*=vec3(.96,.9,1.04)*(.98+(grain.r-.49)*1.05+facing*.113+grit*.21);
      float nl=max(0.,dot(bladeNormal,L));
      float backscatter=pow(max(dot(-L,V),0.),3.)*(.30+.70*grazing);
      float leafLobe=pow(max(0.,dot(bladeNormal,normalize(V+L))),11.)*(.26+.74*grazing*grazing);
      vec3 soilNormal=normalize(N+vec3((grain.g-nearby.g)*.35,0.,(nearby.g-broad.g)*.18));
      float soilL=max(0.,dot(soilNormal,L)),soilV=max(.001,dot(soilNormal,V));
      float rough=soilL*(.89+.27*max(dot(L,V)-soilL*soilV,0.)/max(.20,max(soilV,soilL)));
      // Packed paths are darker than the freshly dragged apron. Short,
      // broken rake lines disappear under the players' cleat marks.
      float lane=min(abs(bases.x),abs(bases.y));
      float run=(1.-smoothstep(.22,1.15,lane+grit))*(1.-smoothstep(26.,29.,max(bases.x,bases.y)));
      float track=length(p-vec2(0.,18.0));
      float rake=sin(track*26.+broad.b*2.1+grit*5.)*.036*(1.-smoothstep(2.,15.,distanceToEye));
      float moisture=clamp(.402+(broad.b-.5)*.50+(grain.g-.5)*1.26+wear*.92-run*.10,0.,1.);
      vec3 soil=mix(clayDark,clayLight,moisture)*vec3(.98,.98,1.055);
      float sink=.0;
      if(bag&&!plate){
        vec2 chamfer=abs(vec2(patchOffset.x-patchOffset.y,patchOffset.x+patchOffset.y)*.70710678);
        sink=.33*(1.-smoothstep(.18,.39,max(chamfer.x,chamfer.y)));
      }else if(plate){
        sink=.31*(1.-smoothstep(.185,.30,max(a,max(abs(p.y),a*.74-p.y-.02))));
      }else{
        vec2 rubber=max(abs(p-vec2(0.,18.44))-vec2(.294,.069),0.);
        sink=.38*(1.-smoothstep(.0,.085,length(rubber)));
      }
      soil*=.963+rake+grit*.76+wear*.54-sink*local;
      #ifdef CLAY_ONLY
        soil*=mix(.91,1.,smoothstep(2.4,2.75,track));
      #endif
      vec3 clayTone=soil;
      soil*=ambient+radiance*(.05+rough*.95);
      vec3 grass=turf*(ambient+radiance*(.15+.82*nl))+radiance*(turf*backscatter*.29+vec3(.029,.044,.024)*leafLobe);
      vec3 surface=mix(grass,soil,dirt);
      #ifndef CLAY_ONLY
        float cutEdge=(1.-smoothstep(.0,.26,abs(inGrass)))*.23+(1.-smoothstep(.0,.37,abs(arcEdge)))*.15;
        float fringe=1.-smoothstep(.0,.035+distanceToEye*.002,abs(length(p-vec2(0.,.21))-4.19));
        surface*=1.-(cutEdge+fringe*.22)*clamp(1.-distanceToEye*.006,.25,1.);
        // The turf stands a finger above the skin: a narrow shaded lip on its own
        // side of the cut, faded out before it could shimmer in the distance.
        float lip=max(smoothstep(-.11,-.02,inGrass)*(1.-smoothstep(-.02,.03,inGrass)),
          (1.-smoothstep(.02,.11,arcEdge))*smoothstep(-.03,.02,arcEdge)*inWedge);
        surface*=1.-lip*(1.-dirt)*.26*semiReal*clamp(1.-distanceToEye*.022,0.,1.);
      #endif
      #ifdef CHALK_LINES
        // Lime takes the scene's shadow and the hour's light but stays a warm white. In
        // shade the blue of the sky is all but taken out of the fill, so a shaded line
        // is a pale neutral rather than a strip of grey metal; in sun and at dusk about
        // two thirds of the light's hue comes through.
        vec3 limeFill=mix(ambient,vec3(dot(ambient,vec3(.3333))),.86)*1.28;
        vec3 limeKey=radiance*(.10+.90*max(0.,dot(N,L)));
        limeKey=mix(limeKey,vec3(dot(limeKey,vec3(.3333))),.32);
        // Crumbly outside edges and dragged-through lime at the box exits.
        // The plate is hard rubber and the far foul line stays continuous.
        float nearBox=(1.-smoothstep(1.35,3.8,length(p)))*smoothstep(.26,.39,max(a,abs(p.y)));
        float edge=abs(lineAcross-.5)*2.;
        float scatter=grain.g*.58+nearby.r*.25+grain.b*.17;
        float chip=smoothstep(.53,1.12,edge+(scatter-.5)*2.2);
        float exitDust=1.-smoothstep(.05,.42,abs(p.y-.91)+abs(a-1.05)*.20);
        float scuff=clamp(.08+chip*.83+exitDust*smoothstep(.37,.56,scatter)*.70-wear*1.37+grit*1.25,0.,1.);
        float footprints=mix(clamp(.029-wear*.96+grit*.93,.0,.55),scuff,nearBox*semiReal);
        vec3 lime=vec3(.90,.87,.79)*(limeFill+limeKey);
        surface=mix(lime,soil,footprints);
      #endif
      // Wet sheen & slightly darkened damp clay/turf during rain games
      if(parkRain>.01){
        float puddle=smoothstep(.42,.74,broad.g+grain.r*.35);
        vec3 Hwet=normalize(V+L);
        float wetSpec=pow(max(0.,dot(normalize(mix(bladeNormal,N,.65)),Hwet)),mix(22.,68.,puddle));
        surface*=mix(1.,.82-.10*dirt,parkRain);
        surface+=vec3(.58,.72,.84)*wetSpec*parkRain*(.22+.48*puddle)*(.35+.65*grazing);
        // Water stands on the skin of the infield first. A puddle is dark clay
        // underfoot and a strip of sky at a distance, as Fresnel has it.
        float pool=smoothstep(.54,.66,broad.g*.55+grain.b*.50)*(.30+.70*dirt)*semiReal;
        float mirror=pow(grazing,5.)*parkRain;
        surface=mix(surface,hazeColor*1.30+nightRad*.14,mirror*(.07+.62*pool));
        surface+=(vec3(.80,.88,1.)*.55+nightRad*.5)*pow(max(0.,dot(normalize(mix(bladeNormal,N,.92)),Hwet)),150.)*pool*parkRain*1.25;
        float patter=step(.80,texture2D(tile,p*2.3+vec2(parkTime*.71,-parkTime*1.13)).g)*
          step(.55,texture2D(tile,p*1.1-vec2(parkTime*.37,parkTime*.59)).r);
        surface+=vec3(.46,.56,.66)*patter*max(pool,puddle*.4)*parkRain*semiReal*.36*(1.-smoothstep(4.,26.,distanceToEye));
      }
      surface=mix(surface,hazeColor,smoothstep(mix(145.,95.,parkRain),mix(335.,235.,parkRain),distanceToEye)*.87);
      gl_FragColor=vec4(surface,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  const material=(defines)=>new THREE.ShaderMaterial({lights:true,side:THREE.DoubleSide,
    uniforms:{...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),...shared},vertexShader,fragmentShader,defines});
  // The lime shares the turf's light: grandstand shade, bank pools, player shadows, rain.
  return {grass:material({}),clay:material({CLAY_ONLY:1}),chalk:material({CHALK_LINES:1}),shared};
}
