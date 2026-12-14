import {defaultLook, normalizeLook} from './appearance.js';
import {drawTeamCrest, teamCrestMeta} from './team-crests.js';

const WIDTH = 512, HEIGHT = 288;
const FONT = '"Malgun Gothic", "Noto Sans KR", sans-serif';
const cache = new Map();

export const NEWS_PHOTO_TEMPLATES = Object.freeze({
  debut:   {label: '빅리그 데뷔', sky: '#67888f', shadow: '#152d41', light: '#fce9bb', x: 306, y: 76, scale: 1.04, pose: 'walk'},
  homer:   {label: '타구의 순간', sky: '#6b788e', shadow: '#302b49', light: '#fff3cc', x: 296, y: 116, scale: .95, pose: 'swing'},
  mound:   {label: '마운드', sky: '#538c9a', shadow: '#204557', light: '#e1f6e8', x: 293, y: 84, scale: .90, pose: 'pitch'},
  victory: {label: '경기 하이라이트', sky: '#ac8262', shadow: '#3a3747', light: '#ffe1a0', x: 317, y: 88, scale: 1.04, pose: 'cheer'},
  rival:   {label: '라이벌 맞대결', sky: '#658991', shadow: '#203746', light: '#fff0c4', x: 157, y: 93, scale: .94, pose: 'rival'},
  press:   {label: '구단 기자회견', sky: '#3c667f', shadow: '#172337', light: '#cdf4ff', x: 263, y: 55, scale: .94, pose: 'press'},
  trade:   {label: '새 구단 합류', sky: '#82a5a7', shadow: '#274652', light: '#ffefd2', x: 340, y: 73, scale: .91, pose: 'trade'},
  trophy:  {label: '시상식', sky: '#79604c', shadow: '#2c2e46', light: '#ffe9a5', x: 287, y: 88, scale: .91, pose: 'trophy'},
});

const tags = {
  데뷔전:'debut', 데뷔:'debut', 홈런:'homer', 타격:'homer', 투구:'mound', 세이브:'mound',
  연승:'victory', 부진:'victory', 포스트시즌:'victory', 올스타전:'victory', 대표팀:'victory',
  라이벌전:'rival', 기자회견:'press', 굿즈:'press', 클럽하우스:'press', 올스타:'press',
  이적:'trade', '이적 루머':'trade', 스카우트:'trade', 우승:'trophy', '대표팀 우승':'trophy', '시즌 시상':'trophy',
  '경기 약속':'victory','경기 목표':'victory',
};
const milestonePhotos = {
  'first-hit':'homer', 'first-hr':'homer', 'multi-hr':'homer', 'hot-3hit':'homer', 'cycle-hit':'homer',
  'first-k':'mound', 'first-save':'mound', 'ten-k':'mound', 'no-hit-start':'mound',
  'walk-off':'victory', 'two-way-dom':'victory',
};

export function newsPhotoTemplateFor(article) {
  const tag = article?.tag ?? article?.category;
  if (tag === '커리어 기록') {
    const id = article.id?.replace(/^milestone-/, '') || '';
    if (/^(hits|hr|streak|avg)-/.test(id)) return 'homer';
    if (/^(k|era)-/.test(id)) return 'mound';
    if (id.endsWith('-champ')) return 'trophy';
    if (id === 'all-star') return 'press';
    return milestonePhotos[id] || 'victory';
  }
  if (tag === '대표팀' && article.id?.startsWith('wbc-invite-')) return 'press';
  if (tag === '올스타전' && article.headline?.includes('MVP')) return 'trophy';
  if (Object.hasOwn(tags, tag)) return tags[tag];
  const category = article?.category;
  if (Object.hasOwn(NEWS_PHOTO_TEMPLATES, category)) return category;
  if (Object.hasOwn(tags, category)) return tags[category];
  return Object.hasOwn(NEWS_PHOTO_TEMPLATES, tag) ? tag : 'victory';
}

const lerp = (a,b,t) => a+(b-a)*t;
function tint(hex, target, weight) {
  const first = Number.parseInt(hex.slice(1), 16), second = Number.parseInt(target.slice(1), 16);
  const rgb = [16,8,0].map(shift => Math.round(lerp(first>>shift&255, second>>shift&255, weight)));
  return '#' + rgb.map(n => n.toString(16).padStart(2,'0')).join('');
}
function gradient(g, x, y, tx, ty, colors) {
  const fill = g.createLinearGradient(x,y,tx,ty);
  colors.forEach((color,i) => fill.addColorStop(i/(colors.length-1),color));
  return fill;
}
function ellipse(g, x, y, rx, ry, color, angle=0) {
  g.fillStyle=color;
  g.beginPath();g.ellipse(x,y,rx,ry,angle,0,Math.PI*2);g.fill();
}
function polygon(g, fill, points) {
  g.fillStyle=fill;
  g.beginPath();g.moveTo(...points[0]);
  points.slice(1).forEach(point=>g.lineTo(...point));
  g.closePath();g.fill();
}
function line(g, color, width, points) {
  g.strokeStyle=color;g.lineWidth=width;g.lineCap='round';g.lineJoin='round';
  g.beginPath();g.moveTo(...points[0]);
  points.slice(1).forEach(point=>g.lineTo(...point));
  g.stroke();
}
function text(g, value, x, y, size, color, maxWidth=WIDTH, weight=700) {
  g.font=`${weight} ${size}px ${FONT}`;
  g.fillStyle=color;g.fillText(value,x,y,maxWidth);
}
function seeded(key) {
  let seed=2166136261;
  for(const ch of String(key)) seed=Math.imul(seed^ch.charCodeAt(0),16777619);
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
function glow(g, x, y, r, color, opacity) {
  const fill=g.createRadialGradient(x,y,0,x,y,r);
  fill.addColorStop(0,color);fill.addColorStop(1,color+'00');
  g.save();g.globalAlpha=opacity;g.fillStyle=fill;g.fillRect(x-r,y-r,r*2,r*2);g.restore();
}

function stadium(g, template, random, type) {
  g.fillStyle=gradient(g,0,0,0,HEIGHT,[template.sky,template.shadow,'#111e29']);
  g.fillRect(0,0,WIDTH,HEIGHT);
  glow(g,type==='victory'?80:414,37,210,template.light,.44);
  // The stands sit behind the focal plane. Their horizontal tiers read through the crowd blur.
  for(let row=0;row<5;row++){
    const y=100+row*15;
    polygon(g,row%2?'#304552':'#374752',[[0,y+16],[WIDTH,y-10],[WIDTH,y-2],[0,y+23]]);
    for(let i=0;i<43;i++){
      const x=random()*WIDTH,r=1.6+random()*4.6;
      g.globalAlpha=.16+random()*.24;
      ellipse(g,x,y+17-x*.047+(random()-.5)*9,r,r*.72,['#91abae','#dcdac5','#e2ac82','#8396b3'][i%4]);
    }
  }
  g.globalAlpha=1;
  polygon(g,'#3c665d',[[0,202],[WIDTH,174],[WIDTH,286],[0,286]]);
  line(g,'#668375',2,[[0,202],[512,174]]);
  polygon(g,'#a47860',[[62,265],[308,196],[512,214],[512,288],[12,288]]);
  line(g,'#d7caab85',2,[[50,270],[301,201],[512,225]]);
  for (const x of [58,426]) {
    line(g,'#21344186',4,[[x,138],[x,45]]);
    glow(g,x,46,65,template.light,.42);
    for(let i=0;i<8;i++){
      const lx=x+(i%4-1.5)*10,ly=40+Math.floor(i/4)*9;
      glow(g,lx,ly,12,template.light,.60);
      ellipse(g,lx,ly,3.2,2.4,template.light);
    }
  }
}

function pressWall(g, template, team, trade) {
  g.fillStyle=gradient(g,0,20,WIDTH,HEIGHT,[template.sky,template.shadow,'#142331']);
  g.fillRect(0,0,WIDTH,HEIGHT);
  for(let i=0;i<15;i++){
    const x=15+(i%5)*114+(Math.floor(i/5)%2)*29,y=33+Math.floor(i/5)*77;
    g.save();g.globalAlpha=trade?.20:.30;
    drawTeamCrest(g,team,x,y,20);g.restore();
  }
  glow(g,trade?178:410,43,175,template.light,.32);
}

const poses = {
  walk:  {tilt:-.10, neck:[4,0], back:[[-54,78],[-46,115]], front:[[59,75],[41,120]], knees:[[-32,150],[23,157]], feet:[[-42,220],[46,210]]},
  swing: {tilt:-.34, neck:[-6,-4], back:[[-68,22],[-105,13]], front:[[12,39],[-71,11]], knees:[[-36,149],[46,138]], feet:[[-47,207],[106,176]]},
  pitch: {tilt:.20, neck:[9,-1], back:[[-60,4],[-79,-42]], front:[[57,64],[49,42]], knees:[[-48,127],[45,149]], feet:[[-80,186],[74,207]]},
  cheer: {tilt:-.14, neck:[5,-2], back:[[-69,35],[-80,-10]], front:[[65,39],[81,-17]], knees:[[-31,147],[35,140]], feet:[[-45,202],[55,218]]},
  rival: {tilt:.12, neck:[8,-6], back:[[-62,64],[-37,90]], front:[[61,63],[16,78]], knees:[[-23,146],[28,148]], feet:[[-26,208],[48,205]]},
  press: {tilt:.02, neck:[0,0], back:[[-58,83],[-44,107]], front:[[57,84],[41,105]], knees:[[-25,149],[26,149]], feet:[[-39,213],[39,213]]},
  trade: {tilt:.07, neck:[-3,-3], back:[[-64,62],[-83,53]], front:[[59,61],[77,52]], knees:[[-26,149],[30,147]], feet:[[-40,211],[40,213]]},
  trophy:{tilt:-.07, neck:[1,-4], back:[[-75,19],[-75,-45]], front:[[63,41],[72,0]], knees:[[-32,149],[27,149]], feet:[[-39,211],[47,213]]},
};

function fabric(g, color, x, y, width) {
  return gradient(g,x-width,y-20,x+width,y+30,[tint(color,'#fff1d7',.30),color,tint(color,'#151c2a',.52)]);
}
function arm(g, shoulder, elbow, fist, look, gloveColor = null) {
  const sleeveEnd=[lerp(shoulder[0],elbow[0],.58),lerp(shoulder[1],elbow[1],.58)];
  const skin=fabric(g,look.skin,elbow[0],elbow[1],28);
  const sleeveColor=look.style==='contrast'?look.trim:look.jersey;
  const underColor=tint(look.trim,'#111b24',.35);
  // Subtle dark contact shadow behind arm
  line(g,'#0d18224a',20,[shoulder,elbow,fist]);
  // Athletic undershirt upper-forearm + skin forearm
  line(g,underColor,18,[sleeveEnd,elbow]);
  line(g,skin,14.5,[elbow,fist]);
  // Tapered highlight along forearm
  line(g,'#fff1da38',2.2,[[lerp(shoulder[0],elbow[0],.66),lerp(shoulder[1],elbow[1],.66)-4],[lerp(elbow[0],fist[0],.7),lerp(elbow[1],fist[1],.7)-4]]);
  // Athletic hand or batting glove
  ellipse(g,...fist,8.8,7.4,gloveColor||skin,-.2);
  if(gloveColor)line(g,look.trim,2,[[fist[0]-5,fist[1]+5],[fist[0]+5,fist[1]+3]]);
  // Jersey sleeve + crisp team trim stripe
  line(g,fabric(g,sleeveColor,shoulder[0],shoulder[1],26),24,[shoulder,sleeveEnd]);
  line(g,look.trim,3.6,[[sleeveEnd[0]-4,sleeveEnd[1]-8],[sleeveEnd[0]+4,sleeveEnd[1]+8]]);
}

function drawBaseballCap(g, look, team, pose, mirrored) {
  const capColor = look.trim || '#23534f';
  const crown = gradient(g, -24, -52, 24, -22, [tint(capColor,'#fff2dc',.24), capColor, tint(capColor,'#0a121c',.55)]);
  // Back crown dome
  g.fillStyle = crown;
  g.beginPath();
  g.moveTo(-22, -26);
  g.bezierCurveTo(-24, -50, -10, -56, 2, -56);
  g.bezierCurveTo(16, -56, 23, -46, 22, -26);
  g.closePath();
  g.fill();
  // Panel seam lines & top button
  line(g, tint(capColor,'#091018',.42), 1.1, [[0,-56],[-2,-29]]);
  line(g, tint(capColor,'#fff6e2',.30), 1.0, [[-14,-46],[-16,-28]]);
  ellipse(g, 1, -56, 3.2, 2.0, tint(capColor,'#ffeec4',.35));
  // Brim / Visor pointing forward (angled on swing/pitch)
  const brimDir = pose === 'swing' ? -1 : 1;
  g.fillStyle = gradient(g, -26, -32, 28, -22, [tint(capColor,'#0c1520',.45), capColor, tint(capColor,'#091019',.65)]);
  g.beginPath();
  if (pose === 'swing' || pose === 'pitch') {
    g.moveTo(-21 * brimDir, -28);
    g.quadraticCurveTo(4 * brimDir, -34, 34 * brimDir, -24);
    g.quadraticCurveTo(14 * brimDir, -18, -20 * brimDir, -23);
  } else {
    g.moveTo(-24, -28);
    g.quadraticCurveTo(1, -35, 28, -27);
    g.quadraticCurveTo(2, -20, -23, -24);
  }
  g.closePath();
  g.fill();
  // Soft visor shadow cast onto upper forehead
  ellipse(g, 1, -24, 19, 4.2, '#0a121c38');
  // Front cap team crest mark
  g.save();
  g.scale(mirrored ? -1 : 1, 1);
  drawTeamCrest(g, team, 0, -40, 7.2);
  g.restore();
}

function face(g, look, light, pose, team, mirrored) {
  const narrow=look.face==='broad'?1.08:look.face==='angular'?.94:1;
  g.scale(narrow*look.faceScale,look.faceScale);
  const skin=fabric(g,look.skin,0,-20,26);
  ellipse(g,-18,-13,5.2,7.2,tint(look.skin,'#492333',.16));
  ellipse(g,19,-13,5.2,7.2,tint(look.skin,'#312231',.28));
  g.fillStyle=skin;g.beginPath();
  g.moveTo(-18,-27);g.bezierCurveTo(-20,-5,-13,9,1,11);g.bezierCurveTo(14,10,20,-6,20,-23);
  g.bezierCurveTo(15,-47,-14,-49,-18,-27);g.fill();
  // Cheek & jaw contour shadow for 3D editorial depth
  polygon(g,'#1e131a1c',[[-17,-12],[-11,7],[1,11],[14,5],[19,-12],[15,-1],[1,6],[-12,0]]);
  ellipse(g,-6,-12,7,2.6,'#ffffff22',-.24);
  polygon(g,tint(look.skin,'#3b1d22',.32),[[1,-21],[6,-12],[1,-10]]);
  // Expressive determined athletic eyes & brows
  line(g,'#1e1c24',2.0,[[-13,-20],[-7,-21.5],[-2,-19]]);
  line(g,'#1e1c24',2.0,[[5,-19],[11,-21.5],[16,-20]]);
  ellipse(g,-7.5,-17,2.1,1.5,'#1d1b24');
  ellipse(g,10.5,-17,2.1,1.5,'#1d1b24');
  ellipse(g,-6.8,-17.6,.6,.5,'#ffffffaa');
  ellipse(g,11.2,-17.6,.6,.5,'#ffffffaa');
  // Subtle confident expression (determined on swing/pitch/rival, warm smile on cheer/press/trophy)
  const smile = pose==='cheer'||pose==='press'||pose==='trophy'||pose==='trade';
  line(g,tint(look.skin,'#3d1727',.48),1.6,[[-5,-1],[1.5,smile?1.8:-0.6],[8.5,smile?-2.4:-0.8]]);
  // Hair under cap or full hair on press/trade
  const wearCap = pose !== 'press' && pose !== 'trade';
  const shade=fabric(g,look.hairColor,0,-33,23);
  if (!wearCap) {
    ellipse(g,0,-34,21,14,shade,-.14);
    const hair = {
      crop:[[-19,-31],[-18,-41],[15,-40],[20,-29],[13,-30],[-14,-29],[-18,-22]],
      part:[[-19,-24],[-21,-36],[-10,-47],[4,-45],[20,-37],[21,-19],[13,-33],[5,-36],[-5,-31],[-15,-29]],
      curls:[[-20,-23],[-23,-34],[-12,-47],[8,-47],[22,-36],[19,-22],[13,-32],[-15,-30]],
      sweep:[[-18,-25],[-23,-36],[-8,-48],[17,-50],[9,-45],[22,-41],[21,-30],[12,-36],[-13,-30]],
    };
    polygon(g,shade,hair[look.hair]||hair.part);
    if(look.hair==='curls'){
      for(let i=0;i<6;i++)ellipse(g,-16+i*6.5,-36-Math.sin(i/5*Math.PI)*7,5.5,6.5,shade);
    }
    for(let i=0;i<5;i++){
      const x=-14+i*6;
      line(g,tint(look.hairColor,light,.30),.9,[[x,-38],[x+5,-42],[x+9,-42]]);
    }
  } else {
    // Sideburns / back hair peeking beneath baseball cap
    polygon(g,shade,[[-19,-26],[-19,-15],[-15,-18],[-16,-26]]);
    polygon(g,shade,[[19,-26],[19,-15],[15,-18],[16,-26]]);
    drawBaseballCap(g, look, team, pose, mirrored);
  }
}

function jersey(g, look, width, team, mirrored, light) {
  const number=String(look.number ?? '');
  g.beginPath();g.moveTo(-17,10);g.bezierCurveTo(-25,19,-width,15,-width,38);
  g.bezierCurveTo(-width+7,58,-34,79,-30,107);g.quadraticCurveTo(0,119,32,107);
  g.bezierCurveTo(31,78,width-5,56,width,37);g.quadraticCurveTo(width+4,17,17,11);
  g.quadraticCurveTo(7,32,-4,29);g.quadraticCurveTo(-14,23,-17,10);
  g.closePath();g.fillStyle=fabric(g,look.jersey,0,55,53);g.fill();
  g.save();g.clip();
  if(look.style==='pinstripe'){
    for(let x=-60;x<=60;x+=9)line(g,look.trim+'72',.9,[[x,10],[x*.92,59],[x*.73+4,110]]);
  }
  if(look.style==='road') {
    polygon(g,look.trim+'b8',[[-61,23],[-56,17],[57,42],[56,62]]);
  }
  polygon(g,'#14213034',[[-45,64],[-14,97],[34,93],[33,111],[-43,119]]);
  line(g,'#fef4dd55',2,[[-36,38],[-29,73],[-16,94]]);
  line(g,look.trim,4,[[-16,15],[-6,29],[8,29],[18,14]]);
  line(g,look.trim+'a3',1.7,[[0,28],[-2,64],[1,105]]);
  for(let y=36;y<105;y+=14)ellipse(g,(y-34)*.012,y,1.1,1.1,look.trim);
  g.restore();
  // Mirror the pose for handedness while keeping patches and numerals readable.
  g.save();g.scale(mirrored?-1:1,1);
  drawTeamCrest(g,team,mirrored?20:-22,46,10);
  g.font=`900 31px ${FONT}`;g.textAlign='center';g.lineWidth=2.5;
  g.strokeStyle=tint(look.jersey,light,.63);g.strokeText(number,16,80,35);
  text(g,number,16,80,31,look.trim,35,900);
  g.restore();
}

function athlete(g, template, context, x=template.x, y=template.y, zoom=template.scale) {
  const {look,team,batHand,throwHand}=context,pose=template.pose;
  const p=poses[pose], mirror=pose==='swing'?batHand==='left':pose==='pitch'&&throwHand==='left';
  const width=({lean:40,balanced:45,power:51}[look.build])*look.buildScale;
  g.save();g.translate(x,y);g.scale(mirror?-zoom:zoom,zoom);g.rotate(p.tilt);
  const trousers=fabric(g,look.pants,0,142,68);
  const hips=[[-20,108],[20,108]];
  p.knees.forEach((knee,i)=>{
    const foot=p.feet[i];
    line(g,'#192938',40,[hips[i],knee,foot]);
    line(g,trousers,35,[hips[i],knee]);
    line(g,trousers,27,[knee,foot]);
    line(g,look.trim+'87',1.8,[[hips[i][0]+12,hips[i][1]],[knee[0]+10,knee[1]],[foot[0]+9,foot[1]]]);
    ellipse(g,foot[0]+4,foot[1]+5,19,7,'#14212e');
  });
  line(g,look.trim,10,[[-28,110],[7,115],[30,111]]);
  ellipse(g,4,114,6,3,template.light);
  const glove = pose==='swing' ? tint(look.trim,'#151d26',.28) : null;
  arm(g,[-width+4,32],...p.back,look,glove);
  if(pose==='swing'){
    line(g,'#3b2620',9,[p.front[1],[-173,-53]]);
    line(g,'#bb8b5d',5,[p.front[1],[-173,-53]]);
    line(g,'#f7d099',2,[[-127,-30],[-173,-54]]);
  }
  if(pose==='pitch'){
    ellipse(g,-84,-52,7.5,7.5,'#f4ecde');
    line(g,'#bc564a',1,[[-87,-58],[-84,-53],[-86,-48]]);
  }
  const [nx,ny]=p.neck;
  line(g,fabric(g,look.skin,nx,ny,18),21,[[nx,ny],[0,20]]);
  g.save();g.translate(nx,ny);face(g,look,template.light,pose,team,mirror);g.restore();
  jersey(g,look,width,team,mirror,template.light);
  arm(g,[width-4,33],...p.front,look,glove);
  if(pose==='pitch'){
    const [gx,gy]=p.front[1];
    ellipse(g,gx+5,gy-4,16,19,'#6b4536',.46);
    line(g,'#c19765',1.6,[[gx+8,gy-17],[gx+2,gy-4],[gx+6,gy+12]]);
  }
  g.restore();
}

function trophy(g,x,y) {
  const gold=gradient(g,x-33,y,x+34,y+23,['#92562d','#fee79e','#b87a3c','#fff4b9','#784821']);
  g.strokeStyle=gold;g.lineWidth=6;
  for(const sign of [-1,1]){
    g.beginPath();g.moveTo(x+sign*20,y+4);
    g.bezierCurveTo(x+sign*48,y-1,x+sign*39,y+28,x+sign*14,y+29);g.stroke();
  }
  g.fillStyle=gold;g.beginPath();g.moveTo(x-25,y);g.quadraticCurveTo(x-28,y+38,x-5,y+42);
  g.lineTo(x-6,y+62);g.lineTo(x-19,y+67);g.lineTo(x+19,y+67);g.lineTo(x+6,y+62);g.lineTo(x+5,y+42);
  g.quadraticCurveTo(x+28,y+37,x+25,y);g.fill();
  ellipse(g,x,y,25,5,'#f5df9d');ellipse(g,x,y,20,3,'#73522e');
  g.fillStyle='#252027';g.fillRect(x-24,y+66,48,9);g.fillStyle='#c49e5c';g.fillRect(x-11,y+68,22,4);
}
function podium(g, team) {
  const shade=gradient(g,185,155,336,263,['#334b5f','#122237','#233247']);
  for(const direction of [-1,1]){
    const x=261+direction*44;
    line(g,'#101a23',3,[[x+direction*12,192],[x+direction*6,158],[x,140]]);
    ellipse(g,x,139,10,4,'#17232d',direction*.55);
    ellipse(g,x-2,138,6,2,'#5d7079',direction*.55);
  }
  polygon(g,shade,[[174,179],[349,179],[336,264],[187,264]]);
  g.fillStyle='#a6a897';g.fillRect(170,176,184,4);
  drawTeamCrest(g,team,261,222,23);
}

function playerContext(input={}, teamOverride) {
  const team=teamOverride || input.team || 'BOS';
  const look=input.look;
  const name=input.name || input.player?.name || '선수';
  const number=look?.number ?? input.number ?? input.player?.number ?? 17;
  const base=defaultLook(team,{...input.player,number});
  return {team,name,look:normalizeLook(look,base),
    batHand:input.batHand || input.hands?.batHand,
    throwHand:input.throwHand || input.hands?.throwHand};
}

export function renderNewsPhoto(canvas, article, playerCtx) {
  if (!canvas?.getContext) return null;
  canvas.width=WIDTH;canvas.height=HEIGHT;
  const g=canvas.getContext('2d');
  if(!g)return null;
  const context=playerContext(playerCtx),type=newsPhotoTemplateFor(article),template=NEWS_PHOTO_TEMPLATES[type];
  const random=seeded(article?.id ?? type);
  if(type==='press'||type==='trade')pressWall(g,template,context.team,type==='trade');
  else stadium(g,template,random,type);

  if(type==='rival'){
    const opponent=playerCtx?.opponent || article?.opponent || (context.team==='NYY'?'BOS':'NYY');
    const away=playerContext({team:opponent,player:{archetype:'park',number:32}});
    g.save();g.beginPath();g.moveTo(312,0);g.lineTo(WIDTH,0);g.lineTo(WIDTH,HEIGHT);g.lineTo(198,HEIGHT);g.clip();
    g.fillStyle=gradient(g,204,0,WIDTH,HEIGHT,['#b76c57','#4f3b46','#1b2432']);g.fillRect(192,0,320,288);
    glow(g,443,79,106,template.light,.37);
    athlete(g,template,away,376,86,.97);g.restore();
    line(g,'#fbe4af88',2,[[312,0],[198,288]]);
    athlete(g,template,context);
    drawTeamCrest(g,opponent,470,224,17);
    text(g,'맞대결',237,156,17,'#fff0ca',63,900);
  }else{
    athlete(g,template,context);
  }
  if(type==='press')podium(g,context.team);
  if(type==='trade'){
    const color=teamCrestMeta(context.team).primary;
    polygon(g,gradient(g,0,0,208,220,[color,'#152932']),[[0,0],[238,0],[202,288],[0,288]]);
    glow(g,91,120,108,template.light,.24);
    drawTeamCrest(g,context.team,109,119,65);
  }
  if(type==='trophy'){
    trophy(g,template.x-104,23);
    for(let i=0;i<82;i++){
      const x=random()*WIDTH,y=random()*239,w=1+random()*5;
      const near=i%3===0;
      if(!near&&x>231&&x<342)continue;
      g.save();g.translate(x,y);g.rotate(random()*Math.PI);
      g.globalAlpha=near?.87:.46;g.fillStyle=['#ffdf85','#b36847','#dae6d8'][i%3];
      g.fillRect(0,0,w,w*.36);g.restore();
    }
  }
  const flashX=type==='victory'?137:418;
  glow(g,flashX,58,type==='press'?112:82,template.light,type==='press'?.38:.23);
  const vignette=g.createRadialGradient(256,128,94,256,128,282);
  vignette.addColorStop(0,'#0c132200');vignette.addColorStop(1,'#0c1322a0');
  g.fillStyle=vignette;g.fillRect(0,0,WIDTH,HEIGHT);
  for(let i=0;i<2600;i++){
    g.fillStyle=i%2?'#fff6dc11':'#080e2016';
    g.fillRect(random()*WIDTH,random()*HEIGHT,1,1);
  }

  g.fillStyle=gradient(g,0,211,0,288,['#08172400','#081724d9','#081724']);
  g.fillRect(0,211,WIDTH,77);
  drawTeamCrest(g,context.team,30,253,15);
  text(g,context.name,53,259,20,'#fff9e8',238,850);
  text(g,'등번호 '+context.look.number,54,276,11,'#d1dbd8',120);
  g.textAlign='right';
  text(g,'하버 스포츠 데일리',487,253,12,'#ffe1a7',165,800);
  text(g,template.label,487,271,13,'#e1e9e4',165);
  g.textAlign='left';
  return canvas;
}

export function getNewsPhotoDataUrl(article, playerCtx) {
  if (typeof document === 'undefined') return null;
  const context=playerContext(playerCtx);
  const key=JSON.stringify([article?.id,newsPhotoTemplateFor(article),article?.opponent,playerCtx?.opponent,context]);
  if (cache.has(key)) {
    const url=cache.get(key);
    cache.delete(key);cache.set(key,url);
    return url;
  }
  const canvas=renderNewsPhoto(document.createElement('canvas'),article,playerCtx);
  if(!canvas?.toDataURL)return null;
  const url=canvas.toDataURL('image/png');
  cache.set(key,url);
  if(cache.size>36)cache.delete(cache.keys().next().value);
  return url;
}
