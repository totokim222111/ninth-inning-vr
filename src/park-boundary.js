import {Vector3, CatmullRomCurve3} from '../vendor/three.module.min.js';

const PI=Math.PI, DEG=PI/180;

/** Distance from home to the padded fair fence, for a spray angle from center. */
export function fenceDistance(angleRadians = 0) {
  const angle = Math.min(PI / 4, Math.abs(angleRadians));
  return 100.5 + 21.5 * Math.pow(Math.max(0, Math.cos(angle * 2)), 1.15);
}

function perimeter() {
  const raw = [];
  for (let i=0;i<=90;i++) {
    const a = (-45+i)*DEG;
    const r = fenceDistance(a);
    raw.push(new Vector3(Math.sin(a)*r,0,-Math.cos(a)*r));
  }
  const right = [[75.2,-65],[71,-52],[57,-39],[44,-25],[31,-11],[21,-1],[14,9],[7,15]];
  const ends = [raw.at(-1),...right.map(([x,z])=>new Vector3(x,0,z)),new Vector3(0,0,17.1),
    ...right.slice().reverse().map(([x,z])=>new Vector3(-x,0,z)),raw[0]];
  raw.push(...new CatmullRomCurve3(ends,false,'centripetal').getPoints(210).slice(1));
  const lengths = [0];
  for (let i=1;i<raw.length;i++) lengths.push(lengths[i-1]+raw[i].distanceTo(raw[i-1]));
  const total = lengths.at(-1);
  function position(s) {
    const key = (s%total+total)%total;
    let lo=0,hi=lengths.length-1;
    while (lo+1<hi) { const mid=(lo+hi)>>1; if(lengths[mid]>key)hi=mid;else lo=mid; }
    const f=(key-lengths[lo])/(lengths[hi]-lengths[lo]);
    return raw[lo].clone().lerp(raw[hi],f);
  }
  function at(s) {
    const p=position(s);
    const t=position(s+.22).sub(position(s-.22)).normalize();
    return {x:p.x,z:p.z,tx:t.x,tz:t.z,nx:t.z,nz:-t.x};
  }
  return {at,total};
}

export const parkRing=perimeter();
// Sample the exact chords used for the front faces of the stadium padding.
const padCount=Math.ceil(parkRing.total/2.3);
export const wallPanels=Array.from({length:padCount},(_,i)=>parkRing.at(parkRing.total*i/padCount));
const foulPanels=[];
for(let i=0;i<padCount;i++){
  const a=wallPanels[i],b=wallPanels[(i+1)%padCount];
  if(-a.z>Math.abs(a.x)+.03&&-b.z>Math.abs(b.x)+.03)continue;
  foulPanels.push({a,dx:b.x-a.x,dz:b.z-a.z,minX:Math.min(a.x,b.x),maxX:Math.max(a.x,b.x),
    minZ:Math.min(a.z,b.z),maxZ:Math.max(a.z,b.z)});
}

export function foulWallCrossing(a,b){
  if(-a.z>=Math.abs(a.x)&&-b.z>=Math.abs(b.x))return null;
  if(Math.max(Math.abs(a.x),Math.abs(a.z),Math.abs(b.x),Math.abs(b.z))<11)return null;
  const dx=b.x-a.x,dz=b.z-a.z;
  let first=Infinity;
  for(const edge of foulPanels){
    if((a.x<edge.minX&&b.x<edge.minX)||(a.x>edge.maxX&&b.x>edge.maxX)||
       (a.z<edge.minZ&&b.z<edge.minZ)||(a.z>edge.maxZ&&b.z>edge.maxZ))continue;
    const det=dx*edge.dz-dz*edge.dx;
    if(det<=1e-10)continue; // outward crossing of the clockwise padded boundary
    const ox=edge.a.x-a.x,oz=edge.a.z-a.z;
    const f=(ox*edge.dz-oz*edge.dx)/det,u=(ox*dz-oz*dx)/det;
    if(f<0||f>1||u<0||u>1||f>=first)continue;
    if(-(a.z+f*dz)<Math.abs(a.x+f*dx)-.022)first=f;
  }
  return Number.isFinite(first)?first:null;
}
