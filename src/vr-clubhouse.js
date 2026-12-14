import * as THREE from 'three';
import {createClubhouseOptions} from './clubhouse-options.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {clubs,players,sliderGroups,statLabels,statValue,grades,handsLabel,VR_DISTANCE_PRESETS} from './league.js';
import {faces,builds,hairstyles,styles,skinTones,hairColors,kitPalettes,clubKit,defaultLook,normalizeLook,getLook} from './appearance.js';
import {createPlayer} from './actors.js';
import {QUALITY_TIERS} from './lighting.js';
import {duties,trainingNames,facilities,money,trainingDay,trainingQuality,seasonControls,proPlayer,proSlots,chooseFocus,roadMeeting,setWorkout,trainNext,buyUpgrade,offers,acceptOffer,startingDate,seasonNumbers} from './pro-career.js';
import {contractBoard,declineTrades,delegateSpan,delegateNotice} from './pro-career.js';
import {turnLabel,raceLabel,optionText,windowText,decisionNote,marketNote} from './transfer-market.js';
import {clubLabel,dayLabel,divisions,standings,wildcardStandings,playoffBracket,upcoming,weekDay} from './season.js';
import {HEROINES,SPONSOR_CATALOG,MILESTONE_CATALOG,ALL_STAR_CLUBS,allStarClub,ensureMeta,fameTier,leagueLeaders,claimIncentives,signSponsor,acceptWbc,declineWbc,wbcFixture,delegateWbcGame,acceptAllStar,declineAllStar,allStarFixture,delegateAllStarGame,currentRival,playerMomentum,gallerySnapshot,upgradeLocker,setLockerFrame,buyStudioShoot,buyRandomStudioShoot,nextRandomStudioQuote,clubhouseActionCenter,consumeRecentPinupUnlocks,markNewsRead} from './career-meta.js';
import {ALBUM as PINUP_CATALOG,ALBUM_BY_ID as PINUP_BY_ID,TIER_META,LOCKER_TIERS,lockerTierFor,nextLockerTier,cardProgressInfo,filteredAlbum,photoSequence} from './pinup-catalog.js';
import {drawTeamCrest} from './team-crests.js';
import {ensureMatchBets,selectMatchBet} from './career-meta.js';
import {PERK_CATALOG,perkSummaryList} from './perks.js';
import {renderNewsPhoto} from './news-photo.js';
import {PITCH_BRANCHES,PITCH_CATALOG,STARTER_BREAKING_CHOICES,PRACTICE_WHEEL,ensureArsenal,canLearnPitch,setLearningPitch,assignWheelSlot,strainBadgeText,strainBadgeColor} from './pitches.js';
import {SUB_STAT_KEYS,SUB_STAT_META,progressionSummary,ensureProgression,xpForNextStat} from './progression.js';
import {developmentStage,referenceReadings,ROOKIE_READINGS} from './player-development.js';
import {applyRoutine,forecastWeek,routineNames,routineKey,trainingAdvice,resolveWorkout} from './training-plan.js';

const DEVICE_CHROME = {
  exit_door:     { name: 'DUGOUT TUNNEL · 출전 런처',   sub: '경기 출전 · 목표 · 일정 스킵 · 6구 승부', accent: '#6ee7c8' },
  pc_desk:       { name: 'COACH ANALYTICS PC · 훈련',   sub: '주간 훈련 · 구종 8슬롯 · 변화구 트리 · 시설', accent: '#3bd4b0' },
  wall_tv:       { name: 'HARBOR SPORTS LIVE TV',       sub: '내 선수 보도사진 뉴스 · 굿즈 정산 · 스폰서 계약', accent: '#ff7d63' },
  stats_board:   { name: 'CLUBHOUSE WALL STATS BOARD',  sub: '지구 순위 · 개인 기록 · 일정 · 구단 계약', accent: '#ffc253' },
  player_locker: { name: 'PERSONAL LOCKER · 외형 관리', sub: '유니폼 · 선수 외형 · 투타 방향', accent: '#ffd268' },
  contract_board: { name: 'FRONT OFFICE · 계약', sub: '연봉 · 보직 · 이적 제안', accent: '#ffd068' },
  gallery_stand: { name: 'PIN-UP ARCHIVE · 라커 전시',  sub: '210장 화보 갤러리 · 벽면 액자 · 라커 업그레이드', accent: '#ffe082' },
  settings_pad:  { name: 'VR SYSTEM CONTROL TABLET',    sub: '투타 방향 · 진동 · Quest 2 VR · 튜토리얼', accent: '#9bd8ff' },
};

const W = 1440, H = 904;
const UI_FONT = '"Noto Sans KR", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
const ROOM_POS = new THREE.Vector3(0, 4.55, 15.6);
const NAV_TABS = [
  ['match','경기'], ['schedule','일정·기록'], ['training','훈련'],
  ['contract','계약·이적'], ['media','소식·수익'], ['gallery','사진첩'],
  ['locker','선수 외형'], ['opening','시즌 안내'], ['settings','설정']
];
const ROOKIE_TABS = [['create','신인 등록'], ['opening','시즌 안내'], ['settings','설정']];
const STATIONS = [
  { id: 'exit_door',     tab: 'match',    title: '그라운드 출구',   sub: '커리어 · 6구 승부', icon: 'EXIT', accent: '#6ee7c8', signPos: [-3.46, 2.74, -2.36], signRotY:  Math.PI / 2, panelPos: [-1.52, 1.44, -1.56], panelYaw:  0.84 },
  { id: 'settings_pad',  tab: 'settings', title: '환경 · VR 설정', sub: '좌완·좌타 · 진동 · VR',    icon: 'SET',  accent: '#9bd8ff', signPos: [-3.54, 1.74, -1.36], signRotY:  Math.PI / 2, panelPos: [-1.68, 1.44, -1.06], panelYaw:  1.12 },
  { id: 'stats_board',   tab: 'schedule', title: '리그 통계 · 일정', sub: '팀 순위 · 개인 순위 · 일정', icon: 'STAT', accent: '#ffc253', signPos: [-3.54, 2.04, -0.24], signRotY:  Math.PI / 2, panelPos: [-1.68, 1.44, -0.24], panelYaw:  1.34 },
  { id: 'pc_desk',       tab: 'training', title: '코치 분석 PC',   sub: '훈련 · 구종 8슬롯 · 변화구 트리', icon: 'PC',   accent: '#7ee6cf', signPos: [-0.88, 1.46, -2.62], signRotY:  0.16,        panelPos: [-0.62, 1.44, -1.54], panelYaw:  0.20 },
  { id: 'wall_tv',       tab: 'media',    title: '스포츠 뉴스 TV', sub: '뉴스 · 브랜드 · 정산',     icon: 'LIVE', accent: '#ff8f6b', signPos: [ 3.54, 2.04, -0.22], signRotY: -Math.PI / 2, panelPos: [ 1.68, 1.44, -0.22], panelYaw: -1.34 },
  { id: 'player_locker', tab: 'locker',   title: '선수 라커',       sub: '외형 · 유니폼 · 구종 8슬롯',  icon: 'LOOK', accent: '#ffd268', signPos: [-2.18, 2.22, -2.12], signRotY:  0.42,        panelPos: [-0.98, 1.44, -1.48], panelYaw:  0.34 },
  { id: 'contract_board', tab: 'contract', title: '구단 사무실', sub: '계약 · 이적',     icon: 'DEAL', accent: '#ffd068', signPos: [ 2.18, 2.22, -2.08], signRotY: -0.42, panelPos: [ 0.86, 1.44, -1.50], panelYaw: -0.28 },
  { id: 'gallery_stand', tab: 'gallery',  title: '화보 · 라커 관리', sub: '벽면 전시 · 업그레이드',  icon: 'ART',  accent: '#ffe082', signPos: [ 1.48, 1.36,  2.18], signRotY:  Math.PI,     panelPos: [ 0.62, 1.44,  0.88], panelYaw:  Math.PI - 0.22 }
];
const STATION_BY_ID = Object.fromEntries(STATIONS.map(s => [s.id, s]));
const LOCKER_VISUAL_THEMES = [
  { floor: 0x16292e, carpet: 0x1c484c, wall: 0x16353c, trim: 0xdfb158, trimEmissive: 0x000000, lamp: 0xffe8b4, roomLight: 0xffe6b8, roomIntensity: 2.7 },
  { floor: 0x241914, carpet: 0x4b3123, wall: 0x3b2a20, trim: 0xe8bd62, trimEmissive: 0x140c02, lamp: 0xffdfad, roomLight: 0xffdfb0, roomIntensity: 2.95 },
  { floor: 0x131926, carpet: 0x263858, wall: 0x1f2a40, trim: 0xf4cf74, trimEmissive: 0x1c1304, lamp: 0xfff2dc, roomLight: 0xfff0d8, roomIntensity: 3.15 },
  { floor: 0x1a1224, carpet: 0x502344, wall: 0x2c1d3b, trim: 0xffe178, trimEmissive: 0x2a1b05, lamp: 0xfff0c6, roomLight: 0xffebc2, roomIntensity: 3.4 },
];
const ROOM_MOODS = {
  day: {light: 0xfff5dd, accent: 0xb3f1e6, wash: 0x39597c, mix: 0.08, gain: 1, panel: ['#245054', '#10292e']},
  sunset: {light: 0xffb981, accent: 0xff8e76, wash: 0x613944, mix: 0.3, gain: 0.88, panel: ['#65413e', '#281d29']},
  midnight: {light: 0x9db8ff, accent: 0x778ee4, wash: 0x172445, mix: 0.54, gain: 0.56, panel: ['#263d64', '#131c34']},
};
const WALL_FRAME_SLOTS = [
  { pos: [-3.63, 1.65, 1.38], rotY:  Math.PI / 2, w: 1.14, h: 0.76, maxScale: 1.36, reqLv: 1 },
  { pos: [ 3.63, 1.65, 1.38], rotY: -Math.PI / 2, w: 1.14, h: 0.76, maxScale: 1.36, reqLv: 1 },
  { pos: [-2.42, 1.72, 2.54], rotY:  Math.PI,     w: 1.28, h: 0.85, maxScale: 1.24, reqLv: 2 },
  { pos: [ 2.42, 1.72, 2.54], rotY:  Math.PI,     w: 1.28, h: 0.85, maxScale: 1.24, reqLv: 2 },
  { pos: [-3.63, 2.66, -0.34], rotY:  Math.PI / 2, w: 1.16, h: 0.77, maxScale: 1.16, reqLv: 3 },
  { pos: [ 3.63, 2.66, -0.34], rotY: -Math.PI / 2, w: 1.16, h: 0.77, maxScale: 1.16, reqLv: 3 },
  { pos: [ 0.00, 1.72, 2.53], rotY:  Math.PI,     w: 2.34, h: 1.56, maxScale: 1.0,  reqLv: 4 },
  { pos: [ 3.63, 2.66, -2.02], rotY: -Math.PI / 2, w: 1.22, h: 0.81, maxScale: 1.0,  reqLv: 4 },
];
const PRESET_NAMES = ['김레전드', '한도윤', '박시우', '유서진', '강태오', '이서준', '최민재', '정하늘'];
const SKIN_NAMES = ['아이보리', '샌드', '허니', '브론즈', '엄버', '에스프레소'];
const HAIR_NAMES = ['블랙', '다크브라운', '체스트넛', '코퍼', '블론드', '실버'];
const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'];
const LEADER_TABS = [['mvp', 'MVP'], ['hr', '홈런'], ['avg', '타율'], ['rbi', '타점'], ['k', '탈삼진'], ['era', 'ERA']];
const OPENING_SLIDES = [
  {
    title: '첫 타석', art: 'opening',
    body: '공 높이에 맞춰 몸 앞에서 스윙합니다. 양손을 쓰려면 배트를 잡는 자세에서 보조 손의 검지 트리거를 누르세요. 누른 동안 두 손으로 방향을 조절합니다.',
    quote: '타석 준비 신호를 매 공으로 바꾸면 배트 손 트리거로 다음 공을 요청합니다.'
  },
  {
    title: '첫 투구', art: 'bullpen',
    body: '오른쪽 스틱으로 구종을 고르고 던지는 손의 검지 트리거로 공을 쥡니다. 포수 미트를 향해 손을 뻗으면서 트리거를 놓으세요.',
    quote: '주자가 있을 때는 공을 쥐기 전에 왼쪽 스틱으로 1루(→), 2루(↑), 3루(←)에 견제할 수 있습니다.'
  },
  {
    title: '일주일 훈련 정하기', art: 'training',
    body: '훈련에서 추천 적용을 누르면 일주일치가 배정됩니다. 요일을 골라 하루만 바꾸거나 내 계획으로 저장하세요. 훈련 전후의 포심 구속과 1루 도달 시간을 비교할 수 있습니다.',
    quote: '새 구종을 배우려면 구종 습득에서 목표를 고르고 주 2회 훈련을 배정하세요.'
  },
  {
    title: '다음 시즌, 어느 팀에서 뛸까', art: 'contract',
    body: '6월 1일부터 7월 31일까지 계약·이적에서 두 구단의 제안을 비교합니다. 순위 경쟁 중인 팀의 불펜과 선발 기회가 많은 팀, 지금의 팀 중에서 결정하세요.',
    quote: '시즌이 끝나면 성적에 따라 연봉과 계약금이 달라집니다.'
  }
];

function roundRect(ctx, x, y, w, h, r = 8) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapLines(ctx, text, maxW, maxLines = 4) {
  const words = String(text || '').split(/\s+/);
  const out = [];
  let line = '';
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width <= maxW) {
      line = test;
    } else {
      if (line) out.push(line);
      line = word;
      if (out.length >= maxLines) break;
    }
  }
  if (line && out.length < maxLines) out.push(line);
  return out;
}

export function createVRClubhouse(scene, park, settings, app, tier='high', rendererRef=null) {
  const UI_DPR=QUALITY_TIERS[tier].clubhouseDpr;
  const root = new THREE.Group();
  root.position.copy(ROOM_POS);
  root.visible = false;
  scene.add(root);

  // --- 1. Luxury Procedural 3D Personal Clubhouse & Locker Room Architecture (Quest 2 72Hz friendly) ---
  function makeWoodTex() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#5a3a24'; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 3) {
      const n = Math.sin(y * 0.14) * 14 + Math.sin(y * 0.43) * 6;
      g.fillStyle = `rgb(${92 + n}, ${58 + n * 0.7}, ${36 + n * 0.45})`;
      g.fillRect(0, y, 256, 3);
    }
    g.fillStyle = 'rgba(20,10,5,0.22)';
    for (let x = 0; x < 256; x += 64) g.fillRect(x, 0, 2, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2);
    return t;
  }
  function makeCarpetTex() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#d4dcd8'; g.fillRect(0, 0, 256, 256);
    g.fillStyle = 'rgba(255, 255, 255, 0.14)';
    for (let y = 0; y < 256; y += 8) for (let x = (y % 16) / 2; x < 256; x += 16) g.fillRect(x, y, 6, 4);
    g.strokeStyle = 'rgba(255, 224, 150, 0.72)'; g.lineWidth = 6; g.strokeRect(8, 8, 240, 240);
    g.strokeStyle = 'rgba(255, 224, 150, 0.36)'; g.lineWidth = 2; g.strokeRect(18, 18, 220, 220);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  function makeWallTex() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#eef2f2'); gr.addColorStop(0.55, '#cfd8da'); gr.addColorStop(1, '#a6b2b6');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    g.fillStyle = 'rgba(255,255,255,0.16)';
    for (let x = 0; x < 256; x += 32) g.fillRect(x, 0, 1, 256);
    g.fillStyle = 'rgba(255,220,145,0.48)'; g.fillRect(0, 188, 256, 3);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(4, 1);
    return t;
  }
  const woodTex = makeWoodTex(), carpetTex = makeCarpetTex(), wallTex = makeWallTex();
  const matFloor = new THREE.MeshStandardMaterial({ color: 0x16292e, roughness: 0.72, metalness: 0.12 });
  const matCarpet = new THREE.MeshStandardMaterial({ map: carpetTex, color: 0x1c484c, roughness: 0.88 });
  const matWall = new THREE.MeshStandardMaterial({ map: wallTex, color: 0x16353c, roughness: 0.74, metalness: 0.08 });
  const matWood = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.56, metalness: 0.06 });
  const matTrim = new THREE.MeshStandardMaterial({ color: 0xdfb158, emissive: 0x000000, roughness: 0.28, metalness: 0.78 });
  const matDarkMetal = new THREE.MeshStandardMaterial({ color: 0x16242b, roughness: 0.36, metalness: 0.64 });
  const matStepGlow = new THREE.MeshBasicMaterial({ color: 0x6ee7c8, toneMapped: false });
  const matGoldTrophy = new THREE.MeshStandardMaterial({ color: 0xffcf60, emissive: 0x452b05, emissiveIntensity: 0.35, roughness: 0.22, metalness: 0.88 });
  const matGlass = new THREE.MeshBasicMaterial({ color: 0x89c7c0, transparent: true, opacity: 0.12, depthWrite: false });
  const matLamp = new THREE.MeshBasicMaterial({ color: 0xffe8b4, toneMapped: false });
  const matSpotCone = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; varying vec3 vNV; varying vec3 vVP;
      void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vVP=-mv.xyz; vNV=normalize(normalMatrix*normal); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vNV; varying vec3 vVP;
      void main(){ float f=pow(abs(dot(normalize(vNV),normalize(vVP))),1.6); float a=f*smoothstep(0.,.55,vUv.y)*smoothstep(1.,.82,vUv.y)*.075; gl_FragColor=vec4(vec3(1.0,.90,.66)*a,a); }`
  });

  // Batch static clubhouse architecture & diegetic 3D furniture by material (Quest 2 72Hz draw-call budget!).
  const staticBuckets = new Map();
  function addStaticGeometry(mat, g, x, y, z) {
    g.translate(x, y, z);
    let list = staticBuckets.get(mat);
    if (!list) { list = []; staticBuckets.set(mat, list); }
    list.push(g);
  }
  function addStaticBox(mat, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0) {
    const g = new THREE.BoxGeometry(sx, sy, sz);
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    if (rz) g.rotateZ(rz);
    addStaticGeometry(mat, g, x, y, z);
  }
  const floor = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.12, 6.2), matFloor);
  floor.position.set(0, -0.06, -0.4);
  const carpet = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.02, 3.8), matCarpet);
  carpet.position.set(0, 0.01, -0.82);
  addStaticBox(matWall, 7.6, 0.14, 6.2, 0, 3.32, -0.4); // ceiling
  addStaticBox(matWall, 7.6, 3.3, 0.16, 0, 1.65, 2.65); // backWall
  addStaticBox(matWall, 0.16, 3.3, 6.2, -3.75, 1.65, -0.4); // leftWall
  addStaticBox(matWall, 0.16, 3.3, 6.2, 3.75, 1.65, -0.4); // rightWall
  // Panoramic front glass parapet overlooking the live 3D Harbor Field diamond!
  addStaticBox(matWall, 7.6, 0.88, 0.20, 0, 0.44, -3.42); // parapet
  addStaticBox(matTrim, 7.6, 0.06, 0.24, 0, 0.90, -3.42); // rail
  // Subtle mullions framing the wide center panoramic stadium view (center x in [-2.0, +2.0] stays 100% open!)
  addStaticBox(matDarkMetal, 0.08, 2.34, 0.10, -2.55, 2.09, -3.42);
  addStaticBox(matDarkMetal, 0.08, 2.34, 0.10,  2.55, 2.09, -3.42);
  addStaticBox(matTrim, 7.6, 0.07, 0.14, 0, 3.22, -3.42); // top panoramic cornice
  const windowPane = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 2.35), matGlass);
  windowPane.position.set(0, 2.1, -3.42);
  root.add(floor, carpet, windowPane);

  // Overhead architectural brass cornice on left, right, and back walls + back-wall oak wainscoting & gallery pilasters
  for (const side of [-1, 1]) {
    addStaticBox(matTrim, 0.14, 0.07, 5.8, side * 3.60, 3.18, -0.4);
  }
  addStaticBox(matTrim, 7.36, 0.07, 0.14, 0, 3.18, 2.52);
  addStaticBox(matWood, 7.36, 0.76, 0.05, 0, 0.38, 2.55); // back wall wainscoting
  addStaticBox(matTrim, 7.36, 0.045, 0.07, 0, 0.78, 2.55); // back wall dado rail
  // Subtle vertical gallery pilasters framing the Lv.2/Lv.4 back-wall pin-up slots cleanly (clear of Slots 2, 3, 6!)
  for (const px of [-3.46, -1.42, 1.42, 3.46]) {
    addStaticBox(matWood, 0.11, 2.34, 0.04, px, 1.98, 2.555);
    addStaticBox(matTrim, 0.03, 2.34, 0.05, px, 1.98, 2.56);
  }

  // --- Spatial Diegetic 3D Furniture & Interactive Architectural Stations (All batched!) ---
  // 1) Left-front: Stadium Tunnel Exit Portal & Descending Dugout Steps (x=-3.62, z=-2.36)
  addStaticBox(matDarkMetal, 0.18, 2.34, 0.12, -3.59, 1.17, -2.98); // left jamb
  addStaticBox(matDarkMetal, 0.18, 2.34, 0.12, -3.59, 1.17, -1.74); // right jamb
  addStaticBox(matDarkMetal, 0.22, 0.34, 1.38, -3.58, 2.42, -2.36); // heavy tunnel lintel + transom housing
  addStaticBox(matTrim,      0.04, 0.05, 1.36, -3.48, 2.26, -2.36); // brass lintel trim
  // Brass descending handrails flanking the dugout tunnel exit
  addStaticBox(matTrim, 0.44, 0.035, 0.035, -3.32, 0.94, -2.96, 0, 0, 0.16);
  addStaticBox(matTrim, 0.44, 0.035, 0.035, -3.32, 0.94, -1.76, 0, 0, 0.16);
  addStaticBox(matDarkMetal, 0.035, 0.92, 0.035, -3.12, 0.46, -2.96);
  addStaticBox(matDarkMetal, 0.035, 0.92, 0.035, -3.12, 0.46, -1.76);
  // Illuminated threshold steps leading down into the dugout tunnel
  addStaticBox(matDarkMetal, 0.36, 0.035, 1.20, -3.38, 0.018, -2.36);
  addStaticBox(matStepGlow,  0.035, 0.018, 1.12, -3.21, 0.038, -2.36);
  addStaticBox(matStepGlow,  0.030, 0.018, 1.12, -3.48, 0.038, -2.36);

  // 2) Left-wall Control Tablet Housing (settings_pad: x=-3.63, y=1.38, z=-1.36)
  addStaticBox(matDarkMetal, 0.045, 0.34, 0.48, -3.64, 1.38, -1.36);
  addStaticBox(matTrim,      0.030, 0.36, 0.50, -3.65, 1.38, -1.36);

  // 3) Left-mid wall: League Stats & Schedule Analytics Board + Oak Bench (stats_board: x=-3.62, y=1.42, z=-0.24)
  addStaticBox(matDarkMetal, 0.055, 0.90, 1.50, -3.63, 1.42, -0.24);
  addStaticBox(matTrim,      0.035, 0.94, 1.54, -3.645, 1.42, -0.24);
  addStaticBox(matWood,      0.16,  0.04, 1.52, -3.57, 0.94, -0.24); // board tray
  addStaticBox(matWood,      0.44,  0.07, 1.48, -3.34, 0.44, -0.24); // clubhouse bench seat
  addStaticBox(matDarkMetal, 0.36,  0.40, 0.06, -3.34, 0.20, -0.84);
  addStaticBox(matDarkMetal, 0.36,  0.40, 0.06, -3.34, 0.20,  0.36);

  // 4) Right-front wall: 2 Classic Oak Club Lockers (top 2.02m, clear of Slot 7 at y=2.25!)
  for (let i = 0; i < 2; i++) {
    const lz = -2.36 + i * 0.88;
    addStaticBox(matWood, 0.46, 2.02, 0.80, 3.38, 1.01, lz);
    addStaticBox(matWood, 0.42, 0.07, 0.76, 2.95, 0.44, lz);
    addStaticBox(matTrim, 0.03, 0.05, 0.74, 3.14, 1.90, lz);
    addStaticBox(matTrim, 0.025, 0.13, 0.42, 3.14, 1.72, lz);
  }

  // 5) Right-mid wall: 55" Sports News TV + Soundbar + Oak Bench (wall_tv: x=+3.62, y=1.42, z=-0.22)
  addStaticBox(matDarkMetal, 0.06, 0.88, 1.50, 3.63, 1.42, -0.22);
  addStaticBox(matTrim,      0.035, 0.91, 1.53, 3.645, 1.42, -0.22);
  addStaticBox(matDarkMetal, 0.09, 0.08, 1.14, 3.60, 0.89, -0.22); // soundbar
  addStaticBox(matStepGlow,  0.015, 0.015, 0.36, 3.55, 0.89, -0.22); // soundbar status LED
  addStaticBox(matWood,      0.44, 0.07, 1.48, 3.34, 0.44, -0.22); // clubhouse bench
  addStaticBox(matDarkMetal, 0.36, 0.40, 0.06, 3.34, 0.20, -0.82);
  addStaticBox(matDarkMetal, 0.36, 0.40, 0.06, 3.34, 0.20,  0.38);

  // 6) Front-left Window Desk: Coach Analytics Workstation PC (pc_desk: x=-0.88, z=-2.56, low y=0.74 so window stays WIDE OPEN!)
  addStaticBox(matWood,      1.08, 0.05, 0.56, -0.88, 0.74, -2.56);
  addStaticBox(matTrim,      1.08, 0.02, 0.02, -0.88, 0.74, -2.28); // brass front lip
  for (const lx of [-1.37, -0.39]) {
    addStaticBox(matDarkMetal, 0.045, 0.72, 0.045, lx, 0.36, -2.33);
    addStaticBox(matDarkMetal, 0.045, 0.72, 0.045, lx, 0.36, -2.79);
    addStaticBox(matDarkMetal, 0.045, 0.04, 0.50,  lx, 0.08, -2.56);
  }
  addStaticBox(matDarkMetal, 0.22, 0.025, 0.16, -0.88, 0.778, -2.66, 0, 0.14, 0); // monitor base
  addStaticBox(matDarkMetal, 0.05, 0.18, 0.04, -0.88, 0.86,  -2.68, 0, 0.14, 0); // monitor neck
  addStaticBox(matDarkMetal, 0.72, 0.44, 0.04, -0.88, 1.04,  -2.66, -0.06, 0.14, 0); // 27" monitor chassis
  addStaticBox(matTrim,      0.73, 0.02, 0.042, -0.88, 0.82,  -2.65, -0.06, 0.14, 0); // monitor chin trim
  addStaticBox(matDarkMetal, 0.38, 0.022, 0.13, -0.92, 0.776, -2.42, 0.04, 0.10, 0); // keyboard
  addStaticBox(matDarkMetal, 0.07, 0.022, 0.11, -0.60, 0.776, -2.42, 0, 0.10, 0); // mouse
  addStaticGeometry(matTrim, new THREE.CylinderGeometry(0.036, 0.032, 0.09, 10), -1.26, 0.81, -2.46); // mug

  // 7) Front-right Window Side Table (clean lounge desk beside manager stage)
  addStaticBox(matWood,      1.08, 0.05, 0.56, 0.88, 0.74, -2.56);
  addStaticBox(matTrim,      1.08, 0.02, 0.02, 0.88, 0.74, -2.28);
  for (const lx of [0.39, 1.37]) {
    addStaticBox(matDarkMetal, 0.045, 0.72, 0.045, lx, 0.36, -2.33);
    addStaticBox(matDarkMetal, 0.045, 0.72, 0.045, lx, 0.36, -2.79);
    addStaticBox(matDarkMetal, 0.045, 0.04, 0.50,  lx, 0.08, -2.56);
  }

  // 8) Back-wall Gallery & Locker Upgrade Control Lectern (gallery_stand: x=+1.48, z=+2.24, cleanly between Slot 6 & Slot 3!)
  addStaticBox(matDarkMetal, 0.28, 0.04, 0.26, 1.48, 0.02, 2.24);
  addStaticBox(matDarkMetal, 0.09, 0.86, 0.09, 1.48, 0.45, 2.24);
  addStaticBox(matWood,      0.52, 0.04, 0.34, 1.48, 0.90, 2.22, 0.36, Math.PI, 0);
  addStaticBox(matTrim,      0.54, 0.02, 0.03, 1.48, 0.84, 2.06, 0, Math.PI, 0);

  // Center Panoramic Window Sill Trophy Plinth (x=0, y=0.93, z=-3.34 — trophies gleam right against Harbor Field!)
  addStaticBox(matWood, 2.18, 0.04, 0.20, 0, 0.93, -3.33);
  addStaticBox(matTrim, 2.20, 0.02, 0.22, 0, 0.955, -3.33);

  // Overhead warm light bars
  for (const z of [-2.1, -0.5, 1.1]) {
    addStaticBox(matLamp, 3.4, 0.05, 0.14, 0, 3.21, z);
  }
  // Merged spotlight cones (2 -> 1 draw, aligned to moved avatar & heroine pedestals)
  const coneGeos = [[-2.18, -2.12], [2.18, -2.08]].map(([sx, sz]) => {
    const g = new THREE.CylinderGeometry(0.18, 0.92, 2.75, 16, 1, true);
    g.translate(sx, 1.82, sz);
    return g;
  });
  const spotCones = new THREE.Mesh(mergeGeometries(coneGeos, false), matSpotCone);
  coneGeos.forEach(g => g.dispose());
  root.add(spotCones);

  // Dynamic 3D Championship & Milestone Trophy Shelf (center panoramic window sill, lights up as awards/milestones unlock!)
  const trophyShelf = new THREE.Group();
  trophyShelf.position.set(0, 0.955, -3.33);
  const trophyMeshes = [];
  const baseGeo = new THREE.CylinderGeometry(0.052, 0.068, 0.068, 10);
  baseGeo.translate(0, 0.055, 0);
  const cupGoldGeos = [0, 1].map(kind => {
    const stem = new THREE.CylinderGeometry(0.017, 0.025, 0.085, 8);
    stem.translate(0, 0.125, 0);
    const chalice = kind === 0
      ? new THREE.CylinderGeometry(0.062, 0.032, 0.118, 12)
      : new THREE.OctahedronGeometry(0.064, 0).toNonIndexed();
    chalice.translate(0, 0.215, 0);
    const merged = mergeGeometries([stem.index ? stem.toNonIndexed() : stem, chalice.index ? chalice.toNonIndexed() : chalice], false);
    stem.dispose(); chalice.dispose();
    return merged;
  });
  for (let i = 0; i < 8; i++) {
    const cup = new THREE.Group();
    const base = new THREE.Mesh(baseGeo, matWood);
    const gold = new THREE.Mesh(cupGoldGeos[i % 2], matGoldTrophy);
    cup.add(base, gold);
    cup.position.set(-0.875 + i * 0.25, 0, 0);
    cup.visible = false;
    trophyShelf.add(cup);
    trophyMeshes.push(cup);
  }
  root.add(trophyShelf);

  const roomLight = new THREE.PointLight(0xffe6b8, 2.7, 13, 1.35);
  roomLight.position.set(0, 2.88, -0.95);
  const accentLight = new THREE.PointLight(0x88e6d4, 1.1, 7, 1.6);
  accentLight.position.set(1.65, 2.35, -1.65);
  root.add(roomLight, accentLight);

  // --- 1B. 4-Tier Upgradeable 3D Wall Poster Gallery (staggered 1-per-frame GPU upload to eliminate entry stutter!) ---
  const wallFramesGroup = new THREE.Group();
  const frameBoxGeo = new THREE.BoxGeometry(1, 1, 0.036);
  const frameArtGeo = new THREE.PlaneGeometry(1, 1);
  const wallUploadQueue = []; // { slot, cardId, token, url, bitmap }
  let wallUploadCooldown = 0;
  let hoveredWallSlot = -1;
  const matTrimHover = new THREE.MeshStandardMaterial({ color: 0xffe588, emissive: 0x553b08, emissiveIntensity: 0.7, roughness: 0.22, metalness: 0.85 });
  const wallFrames = WALL_FRAME_SLOTS.map((spec, idx) => {
    const group = new THREE.Group();
    group.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    group.rotation.y = spec.rotY;
    group.visible = false;
    const border = new THREE.Mesh(frameBoxGeo, matTrim);
    border.scale.set(spec.w + 0.09, spec.h + 0.09, 1);
    const artMat = new THREE.MeshBasicMaterial({ color: 0x1a3036, toneMapped: false });
    const art = new THREE.Mesh(frameArtGeo, artMat);
    art.scale.set(spec.w, spec.h, 1);
    art.position.z = 0.022;
    art.userData.wallSlotIdx = idx;
    group.add(border, art);
    wallFramesGroup.add(group);
    return { idx, spec, group, border, art, artMat, cardId: '', texture: null, loadToken: 0 };
  });
  root.add(wallFramesGroup);

  function disposeWallFrameTextures() {
    for (const item of wallUploadQueue) {
      if (item.bitmap && typeof item.bitmap.close === 'function') item.bitmap.close();
    }
    wallUploadQueue.length = 0;
    hoveredWallSlot = -1;
    for (const slot of wallFrames) {
      slot.loadToken++;
      slot.cardId = '';
      slot.border.material = matTrim;
      if (slot.texture) {
        slot.texture.dispose();
        slot.texture = null;
      }
      slot.artMat.map = null;
      slot.artMat.color.setHex(0x1a3036);
      slot.artMat.needsUpdate = true;
    }
  }

  function enqueueWallFrameLoad(slot, card, token) {
    // Decode & downscale off main thread via createImageBitmap (1024px hero frame #7, 768px side frames)
    // to keep Quest 2 VRAM & mipmap upload spikes tiny while staying crisp up close!
    const targetW = slot.idx === 6 ? 1024 : 768;
    if (typeof createImageBitmap === 'function' && typeof fetch === 'function') {
      fetch(card.fullUrl)
        .then(r => (r.ok ? r.blob() : Promise.reject(new Error('HTTP ' + r.status))))
        .then(blob => createImageBitmap(blob, { imageOrientation: 'flipY', resizeWidth: targetW, resizeQuality: 'high' })
          .catch(() => createImageBitmap(blob, { imageOrientation: 'flipY' }))
          .catch(() => createImageBitmap(blob)))
        .then(bitmap => {
          if (!active || slot.loadToken !== token) {
            bitmap.close?.();
            return;
          }
          wallUploadQueue.push({ slot, token, image: bitmap, isBitmap: true });
        })
        .catch(() => {});
    } else {
      const im = new Image();
      im.onload = () => {
        if (!active || slot.loadToken !== token) return;
        wallUploadQueue.push({ slot, token, image: im, isBitmap: false });
      };
      im.src = slot.idx === 6 ? card.fullUrl : card.thumbUrl;
    }
  }

  function pumpOneWallUpload(dt) {
    if (wallUploadCooldown > 0) { wallUploadCooldown -= dt; return; }
    while (wallUploadQueue.length) {
      const job = wallUploadQueue.shift();
      if (!active || job.slot.loadToken !== job.token) {
        if (job.isBitmap) job.image.close?.();
        continue;
      }
      const tex = new THREE.Texture(job.image);
      if (job.isBitmap) tex.flipY = false;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = true;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      if (job.slot.texture) job.slot.texture.dispose();
      job.slot.texture = tex;
      job.slot.artMat.map = tex;
      job.slot.artMat.color.setHex(0xffffff);
      job.slot.artMat.needsUpdate = true;
      if (rendererRef?.initTexture) {
        try { rendererRef.initTexture(tex); } catch {}
      }
      // Spread remaining uploads across frames (~110ms apart) so Quest 2 stays locked at 72Hz!
      wallUploadCooldown = 0.11;
      break;
    }
  }

  let currentLockerLevel = 1;
  let roomMood = 'day';
  const moodLight = new THREE.Color(), moodAccent = new THREE.Color(), moodWall = new THREE.Color(), moodLamp = new THREE.Color();
  const washColor = new THREE.Color(), boardAccent = new THREE.Color(0x88e6d4);
  function setRoomMood(mood) {
    roomMood = Object.hasOwn(ROOM_MOODS, mood) ? mood : 'day';
    const preset = ROOM_MOODS[roomMood], tier = LOCKER_VISUAL_THEMES[currentLockerLevel - 1];
    moodLight.setHex(tier.roomLight).lerp(washColor.setHex(preset.light), .8);
    moodAccent.setHex(preset.accent);
    moodWall.setHex(tier.wall).lerp(washColor.setHex(preset.wash), preset.mix);
    moodLamp.setHex(tier.lamp).lerp(washColor.setHex(preset.light), .75);
  }
  setRoomMood('day');
  function syncLockerThemeAndFrames(career) {
    const meta = career?.pro ? ensureMeta(career) : null;
    const gal = meta?.gallery || null;
    const level = gal ? Math.max(1, Math.min(LOCKER_TIERS.length, gal.lockerLevel || 1)) : 1;
    currentLockerLevel = level;
    const tierInfo = lockerTierFor(level);
    const vis = LOCKER_VISUAL_THEMES[level - 1] || LOCKER_VISUAL_THEMES[0];
    matFloor.color.setHex(vis.floor);
    matCarpet.color.setHex(vis.carpet);
    matTrim.color.setHex(vis.trim);
    matTrim.emissive.setHex(vis.trimEmissive);
    setRoomMood(roomMood);

    const frames = gal?.frames || [];
    wallFrames.forEach((slot, i) => {
      const show = i < tierInfo.slots && !!PINUP_BY_ID[frames[i]];
      slot.group.visible = show;
      if (!show) {
        slot.loadToken++;
        slot.cardId = '';
        if (slot.texture) {
          slot.texture.dispose();
          slot.texture = null;
          slot.artMat.map = null;
          slot.artMat.needsUpdate = true;
        }
        return;
      }
      const sc = Math.min(slot.spec.maxScale, tierInfo.frameScale);
      const w = slot.spec.w * sc;
      const h = slot.spec.h * sc;
      slot.border.scale.set(w + 0.09, h + 0.09, 1);
      slot.art.scale.set(w, h, 1);

      const cardId = frames[i];
      if (!active || slot.cardId === cardId) return;
      slot.cardId = cardId;
      const token = ++slot.loadToken;
      const card = PINUP_BY_ID[cardId];
      if (!card) return;
      enqueueWallFrameLoad(slot, card, token);
    });
  }

  // --- 2. Left 3D Player Avatar Locker Pedestal ---
  const avatarGroup = new THREE.Group();
  avatarGroup.position.set(-2.18, 0, -2.12);
  addStaticGeometry(matWood, new THREE.CylinderGeometry(0.56, 0.62, 0.10, 24), -2.18, .05, -2.12);
  addStaticGeometry(matTrim, new THREE.TorusGeometry(.57, .018, 8, 28).rotateX(Math.PI / 2), -2.18, .105, -2.12);
  const pedGlow = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.67, 28), new THREE.MeshBasicMaterial({ color: 0xffcc66, transparent: true, opacity: 0.24, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, toneMapped: false }));
  pedGlow.rotation.x = -Math.PI / 2;
  pedGlow.position.y = 0.025;
  avatarGroup.add(pedGlow);
  const previewPlayer = createPlayer('preview', 'home', tier);
  previewPlayer.root.position.set(0, 0.10, 0);
  previewPlayer.root.rotation.y = 0.42;
  avatarGroup.add(previewPlayer.root);
  const avatarHit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.50, 1.82, 10, 1, true),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.001, depthWrite: false, colorWrite: false, side: THREE.DoubleSide })
  );
  avatarHit.position.set(0, 1.02, 0);
  avatarHit.userData.stationId = 'player_locker';
  avatarGroup.add(avatarHit);
  root.add(avatarGroup);
  park.lightPlayers(avatarGroup);

  // Club contract and player records board
  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = 360;
  boardCanvas.height = 444;
  const boardTex = new THREE.CanvasTexture(boardCanvas);
  boardTex.colorSpace = THREE.SRGBColorSpace;
  boardTex.minFilter = THREE.LinearFilter;
  boardTex.magFilter = THREE.LinearFilter;
  boardTex.generateMipmaps = false;
  boardTex.anisotropy = 4;

  const boardGroup = new THREE.Group();
  boardGroup.position.set(2.18, 0, -2.08);
  boardGroup.rotation.y = -0.42;
  addStaticGeometry(matWall, new THREE.CylinderGeometry(.46, .52, .08, 20).rotateY(-.42), 2.18, .04, -2.08);
  addStaticGeometry(matTrim, new THREE.TorusGeometry(.47, .016, 6, 24).rotateX(Math.PI / 2).rotateY(-.42), 2.18, .085, -2.08);
  // Keep the screen clickable. Its metal frame and stand share the room batches.
  // Opaque sides prevent the two overlapping translucent rims from flickering.
  function boardPart(mat,w,h,d,y,z) {
    const piece = new THREE.BoxGeometry(w,h,d).translate(0,y,z).rotateY(boardGroup.rotation.y);
    addStaticGeometry(mat,piece,boardGroup.position.x,0,boardGroup.position.z);
  }
  boardPart(matDarkMetal,.36,.06,.24,.108,-.052);
  boardPart(matDarkMetal,.105,.82,.092,.50,-.064);
  boardPart(matTrim,.118,.032,.104,.69,-.064);
  boardPart(matDarkMetal,1.00,1.24,.074,1.38,-.055);
  boardPart(matTrim,.986,1.216,.016,1.38,-.017);
  boardPart(matWall,.958,1.188,.008,1.38,-.007);
  for (const [mat, list] of staticBuckets) {
    const mesh = new THREE.Mesh(mergeGeometries(list, false), mat);
    list.forEach(geometry => geometry.dispose());
    mesh.name = 'Clubhouse architecture batch';
    root.add(mesh);
  }
  const hPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 1.14),
    new THREE.MeshBasicMaterial({ map: boardTex, toneMapped: false })
  );
  hPlane.position.set(0, 1.38, 0);
  hPlane.userData.stationId = 'contract_board';
  boardGroup.add(hPlane);
  root.add(boardGroup);

  // --- 3B. Live Dirty-Only Diegetic Device Screens & Shared 3x3 Floating Guide Signs (Quest 2 72Hz friendly!) ---
  const stationMeshes = [avatarHit, hPlane];
  function makeDeviceScreen(w, h, pw, ph, pos, rot, stationId) {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(pw, ph),
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })
    );
    mesh.position.set(pos[0], pos[1], pos[2]);
    if (rot[0]) mesh.rotation.x = rot[0];
    if (rot[1]) mesh.rotation.y = rot[1];
    if (rot[2]) mesh.rotation.z = rot[2];
    mesh.userData.stationId = stationId;
    root.add(mesh);
    stationMeshes.push(mesh);
    return { cv, g, tex, mesh, w, h };
  }
  const exitDoorScreen   = makeDeviceScreen(384, 512, 1.12, 2.22, [-3.61, 1.14, -2.36], [0,  Math.PI / 2, 0], 'exit_door');
  const exitTransomScr   = makeDeviceScreen(384, 112, 1.12, 0.24, [-3.465, 2.43, -2.36], [0,  Math.PI / 2, 0], 'exit_door');
  const settingsPadScr   = makeDeviceScreen(256, 176, 0.42, 0.28, [-3.612, 1.38, -1.36], [0,  Math.PI / 2, 0], 'settings_pad');
  const statsBoardScr    = makeDeviceScreen(512, 300, 1.42, 0.82, [-3.596, 1.42, -0.24], [0,  Math.PI / 2, 0], 'stats_board');
  const tvScreen         = makeDeviceScreen(512, 300, 1.42, 0.80, [ 3.594, 1.42, -0.22], [0, -Math.PI / 2, 0], 'wall_tv');
  const pcMonitorScr     = makeDeviceScreen(384, 224, 0.66, 0.38, [-0.876, 1.04, -2.634], [-0.06, 0.14, 0], 'pc_desk');
  const galleryPadScr    = makeDeviceScreen(288, 184, 0.44, 0.28, [ 1.48, 0.945, 2.208], [0, Math.PI, 0], 'gallery_stand');
  galleryPadScr.mesh.rotation.order = 'YXZ';
  galleryPadScr.mesh.rotation.set(-1.18, Math.PI, 0);

  // The nine guide signs share a single upload. Retain the layout grid in
  // logical pixels, with smaller mip chains on the standalone headset.
  const signScale=tier==='vr'?.625:1;
  const signCanvas=document.createElement('canvas');
  signCanvas.width=1536*signScale;signCanvas.height=768*signScale;
  const signCtx=signCanvas.getContext('2d');
  signCtx.setTransform(signScale,0,0,signScale,0,0);
  const signAtlasTex = new THREE.CanvasTexture(signCanvas);
  signAtlasTex.colorSpace = THREE.SRGBColorSpace;
  signAtlasTex.minFilter = THREE.LinearMipmapLinearFilter;
  signAtlasTex.magFilter = THREE.LinearFilter;
  signAtlasTex.generateMipmaps = true;
  signAtlasTex.anisotropy = 4;

  const stationSignMeshes = STATIONS.map((st, idx) => {
    const col = idx % 3, row = Math.floor(idx / 3);
    const w = st.id === 'settings_pad' ? 0.50 : (st.id === 'pc_desk' ? 0.62 : 0.64);
    const h = w * 0.5; // exact 2:1 matching 512x256 cell!
    const geo = new THREE.PlaneGeometry(w, h);
    const u0 = col / 3, u1 = (col + 1) / 3;
    const v1 = 1 - row / 3, v0 = 1 - (row + 1) / 3;
    const uvAttr = geo.attributes.uv;
    uvAttr.setXY(0, u0, v1);
    uvAttr.setXY(1, u1, v1);
    uvAttr.setXY(2, u0, v0);
    uvAttr.setXY(3, u1, v0);
    uvAttr.needsUpdate = true;
    const mat = new THREE.MeshBasicMaterial({ map: signAtlasTex, transparent: true, forceSinglePass: true, side: THREE.DoubleSide, toneMapped: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(st.signPos[0], st.signPos[1], st.signPos[2]);
    mesh.rotation.y = st.signRotY;
    mesh.userData.stationId = st.id;
    // Pulsing 3D Alert Beacon mounted cleanly at top-right corner of station sign (0 texture reuploads!)
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff5a6e, transparent: true, forceSinglePass: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
    const beacon = new THREE.Mesh(new THREE.CircleGeometry(0.044, 16), beaconMat);
    beacon.position.set(w * 0.46, h * 0.44, 0.008);
    beacon.visible = false;
    mesh.add(beacon);
    root.add(mesh);
    stationMeshes.push(mesh);
    return { st, idx, mesh, beacon, beaconMat, baseY: st.signPos[1], curScale: 1, alertCount: 0 };
  });

  // --- 3C. Persistent 3D Side "할 일 · 알람 & 가능 행동 보드" (Always visible on right-front periphery without blocking panoramic window!) ---
  const ALARM_W = 560, ALARM_H = 660;
  const alarmCanvas = document.createElement('canvas');
  alarmCanvas.width = ALARM_W; alarmCanvas.height = ALARM_H;
  const alarmCtx = alarmCanvas.getContext('2d');
  const alarmTex = new THREE.CanvasTexture(alarmCanvas);
  alarmTex.colorSpace = THREE.SRGBColorSpace;
  alarmTex.minFilter = THREE.LinearFilter;
  alarmTex.magFilter = THREE.LinearFilter;
  alarmTex.generateMipmaps = false;
  const ALARM_PW = 0.94, ALARM_PH = 1.11;
  const alarmBoardMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(ALARM_PW, ALARM_PH),
    new THREE.MeshBasicMaterial({ map: alarmTex, side: THREE.DoubleSide, toneMapped: false })
  );
  alarmBoardMesh.position.set(2.92, 1.54, -1.32);
  alarmBoardMesh.rotation.y = -1.05;
  alarmBoardMesh.userData.surfaceKind = 'alarm';
  const alarmHoverHighlight = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ color: 0xffe488, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
  );
  alarmHoverHighlight.visible = false;
  alarmHoverHighlight.position.z = 0.005;
  alarmBoardMesh.add(alarmHoverHighlight);
  root.add(alarmBoardMesh);
  let alarmButtons = [];
  let hoveredAlarmId = null;
  let deviceMode = false;

  // Cached custom player sports news photo offscreen canvas (512x288, zero per-frame redraw!)
  let cachedNewsPhotoKey = '';
  const newsPhotoCanvas = document.createElement('canvas');
  newsPhotoCanvas.width = 512; newsPhotoCanvas.height = 288;
  function getClubhouseNewsPhoto(article, c) {
    if (!article || !c?.pro) return null;
    const p = c.pro;
    const look = getLook(p.team, proPlayer(c));
    const key = [article.id, p.team, p.name, p.number, look.style, look.skin, look.hair, look.hairColor, c.hands?.batHand, c.hands?.throwHand].join('|');
    if (key !== cachedNewsPhotoKey) {
      renderNewsPhoto(newsPhotoCanvas, article, { team: p.team, name: p.name, number: p.number, look, hands: c.hands, opponent: article.opponent });
      cachedNewsPhotoKey = key;
    }
    return newsPhotoCanvas;
  }

  let hoveredStationId = null;
  let lastStationStatus = {};
  let lastActionCenter = null;
  function computeStationStatus(c) {
    const hands = app.getHands?.() || { batHand: settings.batHand || 'right', throwHand: settings.throwHand || 'right' };
    const touchPct = Math.round((settings.haptic ?? 0.8) * 100);
    if (!c?.pro) {
      lastActionCenter = null;
      return {
        exit_door:     { sub: '6구 승부 · 신인 등록', alert: false, count: 0 },
        settings_pad:  { sub: `${hands.throwHand === 'left' ? '좌완' : '우완'}/${hands.batHand === 'left' ? '좌타' : '우타'} · 진동 ${touchPct}%`, alert: false, count: 0 },
        stats_board:   { sub: '신인 등록 후 시즌 시작', alert: false, count: 0 },
        pc_desk:       { sub: '코치 분석 · 훈련 대기', alert: false, count: 0 },
        wall_tv:       { sub: '하버 스포츠 데일리', alert: false, count: 0 },
        player_locker: { sub: '외형 · 유니폼 미리보기', alert: false, count: 0 },
        contract_board: { sub: '신인 등록', alert: false, count: 0 },
        gallery_stand: { sub: '라커룸 화보 갤러리', alert: false, count: 0 }
      };
    }
    const p = c.pro, meta = ensureMeta(c), next = c.game?.proMatch?.fixture || upcoming(c)[0];
    const center = clubhouseActionCenter(c);
    lastActionCenter = center;
    const b = center.badgeByStation;
    const activeAsg = allStarFixture(c), activeWbc = wbcFixture(c);
    const unclaimed = Math.round((meta.merch.unclaimed || 0) + (meta.sponsors.unclaimed || 0));
    const canTrain = center.actions.some(a => a.kind === 'todayTrain');
    const buyablePc = center.actions.filter(a => a.kind === 'buyUpgrade').length;
    const signableSp = center.signableSponsors.length;
    const deals = offers(c).length;
    const gal = meta.gallery;
    const nextLk = nextLockerTier(gal?.lockerLevel || 1);
    const canUpLk = !!(nextLk && p.cash >= nextLk.cost);
    const nextTxt = activeAsg
      ? '올스타전 출전 가능!'
      : activeWbc
        ? 'WBC 대표팀 출전!'
        : next
          ? `${dayLabel(next.day)} vs ${clubLabel(next.home === p.team ? next.away : next.home).slice(0, 7)}`
          : '오프시즌 · 계약 진행';
    return {
      exit_door:     { sub: nextTxt, alert: !!(activeAsg || activeWbc || c.game), count: (activeAsg || activeWbc || c.game) ? 1 : 0 },
      settings_pad:  { sub: `${hands.throwHand === 'left' ? '좌완' : '우완'}/${hands.batHand === 'left' ? '좌타' : '우타'} · 진동 ${touchPct === 0 ? '끔' : touchPct + '%'}`, alert: false, count: 0 },
      stats_board: { sub: p.world.records[p.team][0]+'승 '+p.world.records[p.team][1]+'패 · 순위·일정', alert: false, count: 0 },
      pc_desk: { sub: '훈련 계획 · 구종 연습', alert: p.arm>=65, count: 0 },
      wall_tv:       { sub: signableSp ? `★ 스폰서 체결 가능 (${signableSp})` : (unclaimed > 0 ? `★ ${money(unclaimed)} 정산 가능!` : (b.wall_tv ? `★ 새 기사 ${b.wall_tv}건` : (meta.news?.[0]?.tag || '하버 스포츠 뉴스'))), alert: (b.wall_tv || 0) > 0, count: b.wall_tv || 0 },
      player_locker: { sub: '#'+p.number+' '+p.name+' · '+handsLabel(hands), alert: false, count: 0 },
      contract_board: { sub: deals?'계약 제안 '+deals+'건':duties[p.duty]+' · '+money(p.salary), alert: deals>0, count: deals },
      gallery_stand: { sub: '사진 '+gal.unlocked.length+' / '+PINUP_CATALOG.length, alert: gal.recentUnlocks.length>0, count: gal.recentUnlocks.length }
    };
  }

  function redrawStationSigns() {
    const cw = 1536 / 3, ch = 768 / 3;
    signCtx.clearRect(0, 0, 1536, 768);
    STATIONS.forEach((st, idx) => {
      const col = idx % 3, row = Math.floor(idx / 3);
      const x = col * cw + 12, y = row * ch + 10, w = cw - 24, h = ch - 20;
      const isHover = hoveredStationId === st.id;
      const info = lastStationStatus[st.id] || { sub: st.sub, alert: false };
      signCtx.save();
      roundRect(signCtx, x, y, w, h, 24);
      signCtx.fillStyle = isHover ? 'rgba(20, 58, 64, 0.96)' : 'rgba(8, 26, 32, 0.92)';
      signCtx.fill();
      signCtx.lineWidth = isHover ? 7 : (info.alert ? 5 : 3);
      signCtx.strokeStyle = isHover ? '#ffe484' : (info.alert ? '#ffc253' : st.accent);
      signCtx.stroke();

      // Top accent pill tag
      roundRect(signCtx, x + 22, y + 20, 108, 46, 12);
      signCtx.fillStyle = isHover ? '#ffd268' : st.accent;
      signCtx.fill();
      signCtx.fillStyle = '#081b20';
      signCtx.font = '800 26px ' + UI_FONT;
      signCtx.textAlign = 'center';
      signCtx.textBaseline = 'middle';
      signCtx.fillText(st.icon, x + 76, y + 44);

      // Station title
      signCtx.textAlign = 'left';
      signCtx.fillStyle = '#ffffff';
      signCtx.font = '800 38px ' + UI_FONT;
      signCtx.fillText(st.title, x + 146, y + 45, w - 166);

      // Dynamic live status line + alert counter badge
      signCtx.fillStyle = isHover ? '#fff4c2' : (info.alert ? '#ffd268' : '#d2eae0');
      signCtx.font = '700 30px ' + UI_FONT;
      signCtx.fillText(info.sub, x + 26, y + 120, info.count ? w - 108 : w - 52);
      if (info.count > 0) {
        roundRect(signCtx, x + w - 76, y + 96, 54, 42, 21);
        signCtx.fillStyle = '#e03c52';
        signCtx.fill();
        signCtx.fillStyle = '#ffffff';
        signCtx.font = '900 24px ' + UI_FONT;
        signCtx.textAlign = 'center';
        signCtx.fillText(String(Math.min(99, info.count)), x + w - 49, y + 119);
      }

      // Action cue footer
      roundRect(signCtx, x + 22, y + h - 68, w - 44, 48, 12);
      signCtx.fillStyle = isHover ? '#ffc253' : (info.alert ? 'rgba(255, 194, 83, 0.22)' : 'rgba(255, 255, 255, 0.08)');
      signCtx.fill();
      signCtx.fillStyle = isHover ? '#081a1f' : (info.alert ? '#ffe599' : '#a8cdc0');
      signCtx.font = '800 25px ' + UI_FONT;
      signCtx.textAlign = 'center';
      signCtx.fillText(isHover ? '▶ 트리거로 열기' : (info.alert ? '● 새 알람 확인' : '레이저 겨냥 후 트리거'), x + w / 2, y + h - 43, w - 56);
      signCtx.restore();
    });
    // Sync 3D pulsing alert beacons on each floating sign
    stationSignMeshes.forEach(s => {
      const cnt = lastStationStatus[s.st.id]?.count || 0;
      s.alertCount = cnt;
      s.beacon.visible = cnt > 0;
    });
    signAtlasTex.needsUpdate = true;
  }

  function openMediaAtUnread(c) {
    if (!c?.pro) return;
    const news = ensureMeta(c).news || [];
    const unread = news.filter(a => !a.read);
    const firstUnreadIdx = news.findIndex(a => !a.read);
    newsPage = firstUnreadIdx >= 0 ? firstUnreadIdx : 0;
    freshNewsIds = new Set(unread.map(a => a.id));
    if (unread.length) {
      app.changeCareer(c2 => {
        let changed = false;
        for (const a of ensureMeta(c2).news) {
          if (markNewsRead(c2, a.id)) changed = true;
        }
        return changed;
      }, true);
      refreshDiegeticDisplays(app.profile().career);
    }
  }

  function runClubhouseActionItem(item, headPose = null) {
    if (!item) return;
    if (item.kind === 'news') { openStation('wall_tv', headPose); return; }
    if (item.kind === 'todayTrain') { mutateCareer(trainNext, '오늘 훈련을 완료했습니다!'); return; }
    if (item.kind === 'claimIncentives') {
      let paid = null;
      mutateCareer(c2 => { paid = claimIncentives(c2); return paid?.ok; });
      if (paid?.ok) toast(money(paid.amount) + ' 인센티브를 정산받았습니다!');
      return;
    }
    if (item.kind === 'signSponsor') { mutateCareer(c2 => signSponsor(c2, item.sponsorId).ok, item.title + ' 스폰서 계약 체결!'); return; }
    if (item.kind === 'buyUpgrade') { mutateCareer(c2 => buyUpgrade(c2, item.upgrade), item.title + ' 업그레이드 완료!'); return; }
    if (item.kind === 'upgradeLocker') { mutateCareer(c2 => upgradeLocker(c2).ok, item.title + ' 라커룸 업그레이드 완료!'); return; }
    if (item.kind === 'clubOffer') { openStation('contract_board',headPose); return; }
    openStation(item.station || 'exit_door', headPose);
  }

  function drawAlarmBoard(c) {
    alarmButtons = [];
    const g = alarmCtx, w = ALARM_W, h = ALARM_H;
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0d262c'); bg.addColorStop(1, '#08181d');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffc253'; g.fillRect(0, 0, w, 10);
    g.strokeStyle = 'rgba(255, 194, 83, 0.55)'; g.lineWidth = 4; g.strokeRect(3, 3, w - 6, h - 6);

    g.fillStyle = '#ffd268'; g.font = '800 28px ' + UI_FONT; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillText('● 라커룸 알람 · 할 일 보드', 24, 52);
    if (!c?.pro) {
      g.fillStyle = '#cbe2d8'; g.font = '600 22px ' + UI_FONT;
      g.fillText('신인 등록 후 확인해야 할 알람과', 24, 118);
      g.fillText('지금 가능한 행동이 여기에 정리됩니다.', 24, 152);
      alarmTex.needsUpdate = true;
      return;
    }
    const center = clubhouseActionCenter(c);
    const seen = new Set();
    const alarmList = center.alarms.filter(it => { if (seen.has(it.id)) return false; seen.add(it.id); return true; }).slice(0, 4);
    const actionList = center.actions.filter(it => !seen.has(it.id)).slice(0, 4);

    let y = 76;
    g.fillStyle = '#ff98a4'; g.font = '800 21px ' + UI_FONT;
    g.fillText(`확인 필요 알람 (${alarmList.length})`, 24, y + 20);
    y += 32;
    if (!alarmList.length) {
      g.fillStyle = '#89bba9'; g.font = '600 19px ' + UI_FONT;
      g.fillText('✓ 대기 중인 긴급 알람이 없습니다.', 24, y + 26);
      y += 46;
    } else {
      for (const it of alarmList) {
        roundRect(g, 20, y, w - 40, 62, 10);
        g.fillStyle = it.priority <= 2 ? '#342725' : '#13353b'; g.fill();
        g.strokeStyle = it.priority <= 2 ? '#ff8b98' : '#ffc253'; g.lineWidth = 2.5; g.stroke();
        g.fillStyle = it.priority <= 2 ? '#ff6f7d' : '#ffd268';
        g.beginPath(); g.arc(40, y + 31, 7, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffffff'; g.font = '800 21px ' + UI_FONT;
        g.fillText(it.title, 58, y + 27, w - 180);
        g.fillStyle = '#c5dfd5'; g.font = '600 17px ' + UI_FONT;
        g.fillText(it.sub, 58, y + 51, w - 180);
        roundRect(g, w - 116, y + 14, 84, 34, 8);
        g.fillStyle = '#ffc253'; g.fill();
        g.fillStyle = '#091b20'; g.font = '800 17px ' + UI_FONT; g.textAlign = 'center';
        g.fillText('확인 ▶', w - 74, y + 37);
        g.textAlign = 'left';
        alarmButtons.push({ id: 'al-' + it.id, x: 20, y, w: w - 40, h: 62, action: hp => runClubhouseActionItem(it, hp) });
        y += 70;
      }
    }

    y += 10;
    g.fillStyle = '#7ee6cf'; g.font = '800 21px ' + UI_FONT;
    g.fillText(`지금 바로 가능한 행동 (${actionList.length})`, 24, y + 20);
    y += 32;
    if (!actionList.length) {
      g.fillStyle = '#89bba9'; g.font = '600 19px ' + UI_FONT;
      g.fillText('✓ 지금 실행할 훈련·구매·계약이 완료되었습니다.', 24, y + 26, w - 48);
    } else {
      for (const it of actionList) {
        if (y + 62 > h - 42) break;
        roundRect(g, 20, y, w - 40, 58, 10);
        g.fillStyle = '#12373c'; g.fill();
        g.strokeStyle = '#5be3b8'; g.lineWidth = 2; g.stroke();
        g.fillStyle = '#ffffff'; g.font = '800 20px ' + UI_FONT;
        g.fillText('▶ ' + it.title, 34, y + 26, w - 160);
        g.fillStyle = '#b9dcd0'; g.font = '600 16px ' + UI_FONT;
        g.fillText(it.sub, 34, y + 48, w - 160);
        roundRect(g, w - 114, y + 12, 82, 34, 8);
        g.fillStyle = '#256c63'; g.fill();
        g.fillStyle = '#effff9'; g.font = '800 16px ' + UI_FONT; g.textAlign = 'center';
        g.fillText('실행', w - 73, y + 35);
        g.textAlign = 'left';
        alarmButtons.push({ id: 'ac-' + it.id, x: 20, y, w: w - 40, h: 58, action: hp => runClubhouseActionItem(it, hp) });
        y += 66;
      }
    }
    g.fillStyle = '#92beb0'; g.font = '600 16px ' + UI_FONT;
    g.fillText('레이저로 항목을 겨냥 후 트리거하면 바로 실행됩니다', 24, h - 16, w - 48);
    alarmTex.needsUpdate = true;
  }

  function refreshDiegeticDisplays(c) {
    updatePlayerBoard(c);
    lastStationStatus = computeStationStatus(c);
    redrawStationSigns();
    drawAlarmBoard(c);
    const pro = c?.pro;
    const meta = pro ? ensureMeta(c) : null;
    const sn = pro ? seasonNumbers(c) : null;
    const next = pro ? (c.game?.proMatch?.fixture || upcoming(c)[0]) : null;
    const hands = app.getHands?.() || { batHand: settings.batHand || 'right', throwHand: settings.throwHand || 'right' };

    // 1) Exit Door Recessed Dugout Stairwell & Stadium Tunnel Artwork (384x512)
    {
      const g = exitDoorScreen.g, w = 384, h = 512;
      const bg = g.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0c1f24'); bg.addColorStop(0.45, '#133138'); bg.addColorStop(1, '#09161a');
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      // Warm sunlit ballpark glow down at the bottom of the descending dugout stairs
      const glow = g.createRadialGradient(w * 0.5, h * 0.62, 12, w * 0.5, h * 0.62, 160);
      glow.addColorStop(0, 'rgba(148, 255, 206, 0.72)');
      glow.addColorStop(0.55, 'rgba(54, 152, 122, 0.28)');
      glow.addColorStop(1, 'rgba(9, 24, 28, 0)');
      g.fillStyle = glow; g.fillRect(0, 0, w, h);
      // Perspective recessed concrete stairwell walls & 7 descending illuminated dugout steps
      g.fillStyle = '#0e2228';
      g.beginPath(); g.moveTo(0, 0); g.lineTo(74, 120); g.lineTo(74, 420); g.lineTo(0, h); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(w, 0); g.lineTo(w - 74, 120); g.lineTo(w - 74, 420); g.lineTo(w, h); g.closePath(); g.fill();
      // Open outfield sunlit horizon slice in tunnel distance
      g.fillStyle = '#2b7d5c'; g.fillRect(74, 210, w - 148, 86);
      g.fillStyle = '#7cd7b8'; g.fillRect(74, 150, w - 148, 62);
      // Descending illuminated dugout concrete steps
      for (let i = 0; i < 6; i++) {
        const t = i / 6;
        const sy = 296 + i * 36;
        const inset = Math.round(74 * (1 - t * 0.78));
        g.fillStyle = i % 2 === 0 ? '#1b3840' : '#142c33';
        g.fillRect(inset, sy, w - inset * 2, 34);
        g.fillStyle = '#7bf0cf';
        g.fillRect(inset + 8, sy + 2, w - (inset + 8) * 2, 4);
      }
      // Semi-open brushed steel dugout doors framing left & right edges with brass push bars
      g.fillStyle = 'rgba(20, 38, 44, 0.92)';
      g.fillRect(0, 0, 56, h); g.fillRect(w - 56, 0, 56, h);
      g.fillStyle = '#dfb158';
      g.fillRect(10, 260, 42, 12); g.fillRect(w - 52, 260, 42, 12);
      g.strokeStyle = '#6ee7c8'; g.lineWidth = 4; g.strokeRect(4, 4, w - 8, h - 8);
      // Crisp door badge
      roundRect(g, 64, 34, w - 128, 82, 12);
      g.fillStyle = 'rgba(8, 24, 28, 0.88)'; g.fill();
      g.strokeStyle = '#6ee7c8'; g.lineWidth = 2.5; g.stroke();
      g.fillStyle = '#6ee7c8'; g.font = '800 22px ' + UI_FONT; g.textAlign = 'center';
      g.fillText('▼ DUGOUT TUNNEL', w / 2, 68);
      g.fillStyle = '#ffffff'; g.font = '800 26px ' + UI_FONT;
      g.fillText('그라운드 출전 · 스킵', w / 2, 102);
      g.textAlign = 'left';
      exitDoorScreen.tex.needsUpdate = true;
    }

    // 2) Exit Transom Sign (384x112)
    {
      const g = exitTransomScr.g, w = 384, h = 112;
      g.fillStyle = '#07241e'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#6ee7c8'; g.lineWidth = 5; g.strokeRect(4, 4, w - 8, h - 8);
      g.fillStyle = '#6ee7c8'; g.font = '900 34px ' + UI_FONT; g.textAlign = 'center';
      g.fillText('FIELD EXIT · 경기장', w / 2, 48);
      g.fillStyle = '#ffe59c'; g.font = '700 22px ' + UI_FONT;
      g.fillText(lastStationStatus.exit_door?.sub || '다음 경기 출전', w / 2, 86, w - 24);
      g.textAlign = 'left';
      exitTransomScr.tex.needsUpdate = true;
    }

    // 3) Wall League Stats & Schedule Board (512x300)
    {
      const g = statsBoardScr.g, w = 512, h = 300;
      g.fillStyle = '#091f24'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffc253'; g.fillRect(0, 0, w, 7);
      g.fillStyle = '#ffc253'; g.font = '800 22px ' + UI_FONT;
      g.fillText('HARBOR LEAGUE · 팀 순위 & 개인 통계', 18, 36);
      if (pro && sn) {
        const avg = sn.ab ? (sn.hits / sn.ab).toFixed(3).replace(/^0/, '') : '.000';
        const era = sn.outs ? (27 * sn.earned / sn.outs).toFixed(2) : '—';
        g.fillStyle = '#13363c'; g.fillRect(18, 48, 476, 52);
        g.fillStyle = '#ffffff'; g.font = '800 21px ' + UI_FONT;
        g.fillText(`${clubLabel(pro.team)}  ${c.wins}승 ${c.losses}패`, 30, 81, 230);
        g.fillStyle = '#ffd268';
        g.fillText(`AVG ${avg} · ${sn.hr}HR · ERA ${era}`, 254, 81, 228);
        const div = divisions.find(d => d.teams.includes(pro.team)) || divisions[0];
        const list = standings(pro.world, div.teams);
        list.slice(0, 5).forEach((id, i) => {
          const [rw, rl] = pro.world.records[id];
          const y = 128 + i * 32;
          if (id === pro.team) { g.fillStyle = '#1e4b4d'; g.fillRect(18, y - 22, 260, 28); }
          g.fillStyle = id === pro.team ? '#ffd268' : '#e6f2ec';
          g.font = '700 18px ' + UI_FONT;
          g.fillText(`${i + 1}. ${clubLabel(id)}`, 26, y, 165);
          g.fillText(`${rw}-${rl}`, 210, y);
        });
        g.fillStyle = '#123137'; g.fillRect(292, 110, 202, 170);
        g.fillStyle = '#7ee6cf'; g.font = '800 18px ' + UI_FONT;
        g.fillText('다음 일정', 306, 138);
        g.fillStyle = '#ffffff'; g.font = '700 19px ' + UI_FONT;
        g.fillText(next ? dayLabel(next.day) : '오프시즌', 306, 168);
        g.fillStyle = '#ffd268';
        g.fillText(next ? 'vs ' + clubLabel(next.home === pro.team ? next.away : next.home) : '계약 기간', 306, 198, 176);
        g.fillStyle = '#b4d6ca'; g.font = '600 16px ' + UI_FONT;
        g.fillText(`시즌 ${sn.games}경기 · ${sn.k}K`, 306, 236);
        g.fillText('트리거로 전체 순위표 열기', 306, 264, 176);
      } else {
        g.fillStyle = '#cde4da'; g.font = '700 22px ' + UI_FONT;
        g.fillText('신인 등록 후 30개 구단 순위·일정이 표시됩니다.', 24, 140, 464);
      }
      statsBoardScr.tex.needsUpdate = true;
    }

    // 4) Coach Analytics PC Monitor (384x224)
    {
      const g = pcMonitorScr.g, w = 384, h = 224;
      g.fillStyle = '#081b21'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#7ee6cf'; g.fillRect(0, 0, w, 6);
      g.fillStyle = '#7ee6cf'; g.font = '800 19px ' + UI_FONT;
      g.fillText('COACH ANALYTICS OS · 훈련·투자', 14, 30);
      if (pro) {
        const player = proPlayer(c), skill = grades(player, c);
        statLabels.forEach((lbl, i) => {
          const y = 58 + i * 28;
          g.fillStyle = '#cde4da'; g.font = '700 15px ' + UI_FONT;
          g.fillText(lbl, 16, y);
          g.fillStyle = '#183a40'; g.fillRect(88, y - 12, 168, 12);
          g.fillStyle = i < 2 ? '#ffc253' : '#7ee6cf';
          g.fillRect(88, y - 12, Math.round(168 * (skill[i] / 100)), 12);
          g.fillStyle = '#ffffff'; g.fillText(String(skill[i]), 266, y);
        });
        g.fillStyle = '#123339'; g.fillRect(300, 46, 72, 162);
        g.fillStyle = '#ffd268'; g.font = '800 15px ' + UI_FONT; g.textAlign = 'center';
        g.fillText('피로', 336, 72);
        g.fillStyle = '#ffffff'; g.font = '800 22px ' + UI_FONT;
        g.fillText(String(Math.round(pro.arm)), 336, 102);
        g.fillStyle = '#7ee6cf'; g.font = '700 14px ' + UI_FONT;
        g.fillText('효율', 336, 144);
        g.fillStyle = '#ffd268'; g.font = '800 19px ' + UI_FONT;
        g.fillText('×' + trainingQuality(pro).toFixed(1), 336, 172);
        g.textAlign = 'left';
        g.fillStyle = '#ffd268'; g.font = '700 15px ' + UI_FONT;
        g.fillText('보유금 ' + money(pro.cash) + ' · ' + (lastStationStatus.pc_desk?.alert ? '★ 오늘 훈련 가능!' : '코치 분석 · 시설 투자'), 16, 208, 352);
      } else {
        g.fillStyle = '#cde4da'; g.font = '700 18px ' + UI_FONT;
        g.fillText('코치 분석·훈련·시설 구매 PC', 16, 118);
      }
      pcMonitorScr.tex.needsUpdate = true;
    }

    // 5) Wall 55" Sports News TV (512x300) — now with LIVE Custom Player Sports Photo!
    {
      const g = tvScreen.g, w = 512, h = 300;
      const bg = g.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#14192b'); bg.addColorStop(1, '#0b1c24');
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.fillStyle = '#c83434'; g.fillRect(14, 14, 82, 28);
      g.fillStyle = '#ffffff'; g.font = '900 17px ' + UI_FONT; g.fillText('● LIVE', 23, 34);
      g.fillStyle = '#ffd268'; g.font = '800 19px ' + UI_FONT;
      g.fillText('HARBOR SPORTS NEWS · 보도특보', 106, 35);
      const item = meta?.news?.[0];
      if (item) {
        const photoCv = getClubhouseNewsPhoto(item, c);
        if (photoCv) {
          g.drawImage(photoCv, 14, 54, 240, 135);
          g.strokeStyle = 'rgba(255, 210, 104, 0.55)'; g.lineWidth = 2; g.strokeRect(14, 54, 240, 135);
        }
        g.fillStyle = '#ff9d78'; g.font = '800 15px ' + UI_FONT;
        g.fillText(`[${item.tag}] ${dayLabel(item.day)}`, 266, 72, 232);
        g.fillStyle = '#ffffff'; g.font = '800 20px ' + UI_FONT;
        wrapLines(g, item.headline, 232, 3).forEach((ln, i) => g.fillText(ln, 266, 102 + i * 26, 232));
        g.fillStyle = '#cfe4db'; g.font = '600 15px ' + UI_FONT;
        wrapLines(g, item.lead || item.body, 480, 2).forEach((ln, i) => g.fillText(ln, 14, 212 + i * 22, 480));
      } else {
        g.fillStyle = '#ffffff'; g.font = '800 25px ' + UI_FONT;
        g.fillText('투타겸업 슈퍼 루키, 하버 필드 출격 임박!', 18, 126, 476);
        g.fillStyle = '#b9d6ca'; g.font = '600 18px ' + UI_FONT;
        g.fillText('경기 후 내 선수의 보도사진 기사가 실시간 중계됩니다.', 18, 168, 476);
      }
      g.fillStyle = '#ffc253'; g.fillRect(0, h - 42, w, 42);
      g.fillStyle = '#09181c'; g.font = '800 18px ' + UI_FONT;
      const ticker = meta ? `팬 ${meta.fans.toLocaleString('ko-KR')}명 · ${fameTier(meta.fame).name} · ${lastStationStatus.wall_tv?.sub || '브랜드 확인'}` : 'HARBOR SPORTS DAILY · 뉴스 · 스폰서 · 굿즈 정산';
      g.fillText(ticker, 16, h - 14, w - 32);
      tvScreen.tex.needsUpdate = true;
    }

    // 6) Wall Settings Control Pad (256x176)
    {
      const g = settingsPadScr.g, w = 256, h = 176;
      g.fillStyle = '#091e26'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#9bd8ff'; g.lineWidth = 4; g.strokeRect(4, 4, w - 8, h - 8);
      g.fillStyle = '#9bd8ff'; g.font = '800 20px ' + UI_FONT;
      g.fillText('◆ SYSTEM PAD', 16, 34);
      g.fillStyle = '#ffffff'; g.font = '700 19px ' + UI_FONT;
      g.fillText(`투수: ${hands.throwHand === 'left' ? '좌완' : '우완'} · 타자: ${hands.batHand === 'left' ? '좌타' : '우타'}`, 16, 76, 224);
      const vp = Math.round((settings.haptic ?? 0.8) * 100);
      g.fillStyle = vp === 0 ? '#f29b82' : '#ffd268';
      g.fillText(`진동 ${vp === 0 ? '0% (끔)' : vp + '%'}`, 16, 112, 224);
      g.fillStyle = '#7ee6cf'; g.font = '700 16px ' + UI_FONT;
      g.fillText('왼손 Y 버튼 · 설정 열기', 16, 150, 224);
      settingsPadScr.tex.needsUpdate = true;
    }

    // 8) Gallery Lectern Screen (288x184)
    {
      const g = galleryPadScr.g, w = 288, h = 184;
      g.fillStyle = '#12242a'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#ffe082'; g.lineWidth = 5; g.strokeRect(4, 4, w - 8, h - 8);
      g.fillStyle = '#ffe082'; g.font = '800 22px ' + UI_FONT;
      g.fillText('★ 화보 · 라커룸 관리', 16, 38);
      const gal = meta?.gallery;
      g.fillStyle = '#ffffff'; g.font = '800 28px ' + UI_FONT;
      g.fillText(`보유 ${gal?.unlocked?.length || 0} / ${PINUP_CATALOG.length}`, 16, 88);
      g.fillStyle = '#7ee6cf'; g.font = '700 20px ' + UI_FONT;
      g.fillText(`라커룸 Lv.${gal?.lockerLevel || 1} · 벽면 ${wallFrames.filter(f => f.group.visible).length}칸`, 16, 128, 256);
      g.fillStyle = '#ffd268'; g.font = '700 18px ' + UI_FONT;
      g.fillText('스튜디오 촬영 · 업그레이드', 16, 162, 256);
      galleryPadScr.tex.needsUpdate = true;
    }
  }


  // --- 4. Interactive 3D Command Console (Opens diegetically in front of the selected device — closed on entry so the panoramic stadium window is WIDE OPEN!) ---
  const uiCanvas = document.createElement('canvas');
  uiCanvas.width = Math.round(W * UI_DPR);
  uiCanvas.height = Math.round(H * UI_DPR);
  const ctx = uiCanvas.getContext('2d');
  ctx.setTransform(UI_DPR, 0, 0, UI_DPR, 0, 0);
  const uiTex = new THREE.CanvasTexture(uiCanvas);
  uiTex.colorSpace = THREE.SRGBColorSpace;
  uiTex.minFilter = THREE.LinearMipmapLinearFilter;
  uiTex.magFilter = THREE.LinearFilter;
  uiTex.generateMipmaps = true;
  uiTex.anisotropy = 4;

  const panelMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.26, 1.42),
    new THREE.MeshBasicMaterial({ map: uiTex, side: THREE.DoubleSide, toneMapped: false })
  );
  const panelFrame = new THREE.Mesh(
    new THREE.PlaneGeometry(2.31, 1.47),
    new THREE.MeshBasicMaterial({ color: 0xffc253, transparent: true, opacity: 0.42, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false })
  );
  // Zero-reupload 3D laser hover highlight overlay (avoids 11MB CanvasTexture + mipmap rebuild on every hover!)
  const hoverHighlight = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ color: 0xffe896, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
  );
  hoverHighlight.visible = false;
  hoverHighlight.position.z = 0.004;
  panelMesh.add(hoverHighlight);

  let panelOpen = false;
  let activeStationId = null;
  let panelBaseZ = -2.04, panelBaseScale = 0.94;
  const panelTargetPos = new THREE.Vector3(0, 1.44, panelBaseZ);
  let panelTargetYaw = 0, menuPose = null;

  function placePanelAt(x, y, z, yaw = 0) {
    const cx = Math.max(-1.82, Math.min(1.82, x));
    const cy = Math.max(1.26, Math.min(1.72, y));
    const cz = Math.max(-2.20, Math.min(1.22, z));
    panelTargetPos.set(cx, cy, cz);
    panelTargetYaw = yaw;
    const bx = -Math.sin(yaw) * 0.012, bz = -Math.cos(yaw) * 0.012;
    panelMesh.position.set(cx, cy, cz);
    panelMesh.rotation.set(0, yaw, 0);
    panelFrame.position.set(cx + bx, cy, cz + bz);
    panelFrame.rotation.set(0, yaw, 0);
  }

  function setPanelVisible(vis) {
    panelOpen = !!vis;
    panelMesh.visible = panelOpen;
    panelFrame.visible = panelOpen;
    if (!panelOpen) {
      if(active && tab==='settings')options.leave();
      menuPose=null;
      hoveredId = null;
      hoverHighlight.visible = false;
      activeStationId = null;
      fullPinupModalId = null;
    }
  }

  function placeMenu(pose) {
    const yaw=Number.isFinite(pose?.yaw)?pose.yaw:0;
    const x=Number.isFinite(pose?.x)?pose.x:0,z=Number.isFinite(pose?.z)?pose.z:0;
    placePanelAt(x+Math.sin(yaw)*panelBaseZ,1.44,z+Math.cos(yaw)*panelBaseZ,yaw);
  }
  function applyVRVisuals() {
    const dist = VR_DISTANCE_PRESETS[settings.vrDistance] || VR_DISTANCE_PRESETS.balanced;
    panelBaseZ = dist.panelZ;
    panelBaseScale = dist.panelScale;
    if (!activeStationId || activeStationId==='menu_toggle') placeMenu(menuPose);
    panelMesh.scale.setScalar(panelBaseScale);
    panelFrame.scale.setScalar(panelBaseScale);
  }
  applyVRVisuals();
  panelMesh.visible = false;
  panelFrame.visible = false;
  root.add(panelFrame, panelMesh);

  // Lazy on-demand story artwork loader (avoids 8 simultaneous image decodes & 8x redraw stutter on entry!)
  const storyImages = {};
  function getStoryImage(key) {
    if (!key) return null;
    let im = storyImages[key];
    if (!im) {
      im = new Image();
      im.onload = () => { if (active && tab === 'opening') dirty = true; };
      im.src = './assets/story/' + key + '.webp';
      storyImages[key] = im;
    }
    return im.complete && im.naturalWidth > 0 ? im : null;
  }

  // --- 5. Interactive UI State ---
  let active = false;
  let dirty = true;
  let tab = 'schedule';
  let hoveredId = null;
  let pointerUV = null;
  let buttons = [];
  let noticeMsg = '';
  let noticeUntil = 0;

  // Sub-view states
  let standingView = 'ranks'; // ranks (side-by-side batter & pitcher!) | division | al | nl | bracket
  let divisionIdx = 0;
  let batterRankKey = 'avg';
  let pitcherRankKey = 'era';
  let panelAnim = 0; // smooth 3D panel transition spring (0..1)
  let newsPage = 0;
  let freshNewsIds = new Set();
  let trainingPage=0,selectedTrainingDay=null;
  let vrWheelDirIdx = 0;
  const VR_DIR_LABELS = [['북', '↑'], ['북동', '↗'], ['동', '→'], ['남동', '↘'], ['남', '↓'], ['남서', '↙'], ['서', '←'], ['북서', '↖']];
  const VR_DIR_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];
  let openingScene = 0;
  let reviewOfferTeam = null;
  let galleryNew = new Set();
  function markAlbum(c){
    if(!c?.pro)return;
    galleryNew=new Set(ensureMeta(c).gallery.recentUnlocks.map(r=>r.id));
    if(galleryNew.size)app.changeCareer(save=>{consumeRecentPinupUnlocks(save);return true;},true);
    showAlbumCard(null);
  }
  const clearNotice=()=>{noticeMsg='';noticeUntil=0;};
  const options=createClubhouseOptions({settings,app,drawText,drawCard,drawMeter,addBtn,
    refresh:()=>refreshDiegeticDisplays(app.profile().career),toast,clearNotice,invalidate:()=>{dirty=true;}});


  // Locker avatar state
  let avatarYaw = 0.42;
  let avatarPose = 'idle'; // idle | bat | pitch
  let avatarCap = true;
  let lastLookSig = '';

  // 210-Card VR Pin-Up Gallery & Locker Wall state + bounded thumbnail cache
  let galHeroine = 'all';
  let galTier = 'all';
  let galOwnedOnly = false;
  let galPage = 0;
  let galSelectedId = null;
  let galleryJump = null;
  function showAlbumCard(id, keepFilters = false) {
    if (!keepFilters) {
      galHeroine = 'all';
      galTier = 'all';
      galOwnedOnly = false;
    }
    galPage = 0;
    galSelectedId = galleryJump = id;
    dirty = true;
  }
  let galSlotIdx = 0;
  let fullPinupModalId = null; // Large full-panel pin-up inspection modal (wall frame click / album zoom)
  let lastRedrawAt = 0;
  // Large originals have a separate, small LRU so paging through the
  // collection cannot fill the entire thumbnail cache with decoded artwork.
  const galleryThumbs=new Map(),galleryOriginals=new Map();
  function getGalleryImage(url) {
    if (!url) return null;
    const large=url.includes('/full/'),galleryImgCache=large?galleryOriginals:galleryThumbs;
    const hit = galleryImgCache.get(url);
    if (hit) {
      galleryImgCache.delete(url);
      galleryImgCache.set(url, hit);
      return hit.complete && hit.naturalWidth > 0 ? hit : null;
    }
    if (galleryImgCache.size >= (large?4:24)) {
      const oldest = galleryImgCache.keys().next().value;
      if (oldest) galleryImgCache.delete(oldest);
    }
    const im = new Image();
    im.onload = () => { if (active) dirty = true; };
    im.src = url;
    galleryImgCache.set(url, im);
    return null;
  }

  // Rookie creation draft (for zero-2D in-VR rookie onboarding!)
  const draft = {
    nameIdx: 0,
    number: 17,
    teamIdx: 0,
    archetypeIdx: 0,
    dutyIdx: 0,
    starterPitch: STARTER_BREAKING_CHOICES[0],
    batHand: 'right',
    throwHand: 'right'
  };

  function toast(msg) {
    noticeMsg = msg;
    noticeUntil = performance.now() + 3600;
    dirty = true;
  }

  // Replace continuous portrait animation with a scoreboard that only
  // uploads pixels after a change of player, match or contract.
  let boardKey='';
  function updatePlayerBoard(c) {
    const p=c?.pro, s=p?seasonNumbers(c):null;
    const deals=p?offers(c):[], code=p?.team||app.profile().team||'BOS';
    const line=s?[s.hits,s.hr,s.k,s.games]:[0,0,0,0];
    const key=[code,p?.world.year,p?.name,p?.number,p?.duty,...line,deals.length].join('|');
    if(boardKey===key)return;
    boardKey=key;
    const canvas=boardCanvas, g=canvas.getContext('2d');
    g.fillStyle='#0b282a';g.fillRect(0,0,360,444);
    g.fillStyle='#103636';g.fillRect(0,0,360,232);
    const print=(str,x,y,size,color,max=324)=>{
      g.font='800 '+size+'px '+UI_FONT;g.fillStyle=color;g.textAlign='center';g.fillText(str,x,y,max);
    };
    print((p?.world.year||'NINTH')+'   /   '+code,180,37,23,'#bfe1d3');
    drawTeamCrest(g,code,180,111,57);
    print(p?'#'+p.number+'  '+p.name:'신인 등록',180,209,30,'#fff3cc');
    if(p){
      ['안타','홈런','삼진'].forEach((label,i)=>{
        print(label,66+i*114,284,20,'#afd3c8',104);
        print(String(line[i]),66+i*114,332,36,'#fff',102);
      });
    }else{
      print('타석과 마운드에서',180,286,25,'#e6f4ef');
      print('첫 시즌을 시작하세요',180,325,23,'#bfe1d3');
    }
    g.fillStyle=deals.length?'#ffd068':'#225746';g.fillRect(0,362,360,82);
    print(p?(deals.length?'계약 제안 '+deals.length+'건  ›':duties[p.duty]+'  ·  계약 보기  ›'):'입단 사무실  ›',180,412,24,deals.length?'#172c26':'#f9edd3');
    boardTex.needsUpdate=true;
  }

  function syncTrophies(career) {
    const meta = career?.pro ? ensureMeta(career) : null;
    const count = meta ? Math.min(trophyMeshes.length, (career.titles || 0) + (meta.awards?.length || 0) + (meta.milestones?.length || 0)) : 0;
    trophyMeshes.forEach((cup, i) => { cup.visible = i < count; });
  }

  function syncPreviewPlayer(force = false) {
    const p = app.profile();
    let model;
    if (tab === 'create') {
      const teamCode = clubs[draft.teamIdx][0];
      const basePlayer = { ...players[draft.archetypeIdx], number: draft.number };
      model = { ...defaultLook(teamCode, basePlayer), headwear: avatarCap ? 'game' : 'bare' };
    } else {
      const base = p.look || defaultLook(p.team, p.player);
      model = { ...base, headwear: avatarCap ? 'game' : 'bare' };
    }
    const sig = JSON.stringify(model);
    if (force || sig !== lastLookSig) {
      lastLookSig = sig;
      void Promise.resolve(previewPlayer.setAppearance(model)).then(() => park.lightPlayers(avatarGroup));
    }
  }

  function addBtn(id, x, y, w, h, label, action, opts = {}) {
    const disabled = !!opts.disabled;
    const isHover = !disabled && hoveredId === id;
    const primary = !!opts.primary;
    const pressed = !!opts.pressed;
    const swatch = opts.swatch || null;
    const fill = disabled
      ? '#1a3235'
      : primary
        ? (isHover ? '#ffd67a' : '#ffc253')
        : pressed
          ? (opts.accent || '#80d4c2')
          : isHover
            ? '#2a5559'
            : (opts.bg || '#153438');
    const border = disabled
      ? '#36524e'
      : isHover
        ? '#fff0b8'
        : primary
          ? '#ffd985'
          : pressed
            ? '#e7f5ee'
            : '#4d736b';

    roundRect(ctx, x, y, w, h, opts.radius ?? 7);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = isHover ? 3 : 1.5;
    ctx.strokeStyle = border;
    ctx.stroke();

    if (swatch) {
      roundRect(ctx, x + 8, y + 8, w - 16, h - 16, 4);
      ctx.fillStyle = swatch;
      ctx.fill();
      if (pressed) {
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = disabled ? '#85a29b' : (primary || pressed ? '#0b1e22' : '#faf8ee');
      const labelPx = Math.max(opts.sub && h < 54 ? 17 : 19, opts.fontSize || 23);
      ctx.font = (opts.bold !== false ? '700 ' : '600 ') + labelPx + 'px ' + UI_FONT;
      ctx.textAlign = opts.align || 'center';
      ctx.textBaseline = 'middle';
      const tx = opts.align === 'left' ? x + 16 : x + w / 2;
      const mainY = opts.sub ? (h < 54 ? y + h * 0.32 : y + h * 0.39) : y + h / 2 + 1;
      ctx.fillText(label, tx, mainY, w - 20);
      if (opts.sub) {
        const subPx = h < 54 ? 14 : 17;
        ctx.font = '600 ' + subPx + 'px ' + UI_FONT;
        ctx.fillStyle = (primary || pressed) ? '#142a2e' : '#c6ddd2';
        ctx.fillText(opts.sub, tx, h < 54 ? y + h - 10 : y + h - 14, w - 18);
      }
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    }
    buttons.push({ id, x, y, w, h, action, disabled, label });
  }

  function drawText(txt, x, y, size = 23, color = '#f8f5e8', bold = true, maxW = 1360) {
    const px = Math.max(18, size);
    ctx.fillStyle = color;
    ctx.font = (bold ? '700 ' : '600 ') + px + 'px ' + UI_FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(String(txt ?? ''), x, y, maxW);
  }

  function drawMeter(x, y, w, h, ratio, color = '#ffc253') {
    roundRect(ctx, x, y, w, h, 4);
    ctx.fillStyle = '#1b3c40';
    ctx.fill();
    const fillW = Math.max(0, Math.min(1, ratio)) * w;
    if (fillW > 2) {
      roundRect(ctx, x, y, fillW, h, 4);
      ctx.fillStyle = color;
      ctx.fill();
    }
  }

  function drawCard(x, y, w, h, accentTop = false) {
    roundRect(ctx, x, y, w, h, 8);
    ctx.fillStyle = '#102c30';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#3b5d56';
    ctx.stroke();
    if (accentTop) {
      ctx.fillStyle = '#ffc253';
      ctx.fillRect(x + 2, y, w - 4, 4);
    }
  }

  function triggerTransition(sndKind = 'tab') {
    options.leave();
    reviewOfferTeam=null;
    panelAnim = 1;
    app.playUI?.(sndKind);
    dirty = true;
  }

  function mutateCareer(fn, okMsg = '', sndKind = 'confirm') {
    const res = app.changeCareer(fn);
    if (res) {
      app.playUI?.(sndKind);
      if (okMsg) toast(typeof okMsg === 'function' ? okMsg() : okMsg);
      const latest = app.profile().career;
      syncTrophies(latest);
      syncLockerThemeAndFrames(latest);
      refreshDiegeticDisplays(latest);
      syncPreviewPlayer();
      dirty = true;
    } else {
      app.playUI?.('back');
      toast('현재 상태에서는 실행할 수 없습니다.');
    }
    return res;
  }

  // --- 6. Tab Renderers ---
  function drawCreateScreen() {
    drawCard(36, 132, 1368, 692, true);
    drawText('신인 선수 등록', 68, 186, 34, '#ffc253');
    drawText('3번 타자로 뛰면서 투수도 겸합니다. 타석과 투구 손은 등록한 뒤에도 바꿀 수 있습니다.', 68, 224, 21, '#bfd4c8');

    const name = PRESET_NAMES[draft.nameIdx];
    const [clubCode, clubKor] = clubs[draft.teamIdx];
    const arch = players[draft.archetypeIdx];
    const dutyEntries = Object.entries(duties);
    const [dutyKey, dutyName] = dutyEntries[draft.dutyIdx];

    // Row 1: Name + Jersey Number
    drawText('선수 이름', 68, 276, 20, '#a8c6ba');
    addBtn('cr-name-prev', 68, 290, 56, 54, '‹', () => { draft.nameIdx = (draft.nameIdx - 1 + PRESET_NAMES.length) % PRESET_NAMES.length; dirty = true; });
    drawCard(132, 290, 260, 54);
    drawText(name, 152, 326, 26, '#fff3cf');
    addBtn('cr-name-next', 400, 290, 56, 54, '›', () => { draft.nameIdx = (draft.nameIdx + 1) % PRESET_NAMES.length; dirty = true; });

    drawText('등번호', 500, 276, 20, '#a8c6ba');
    addBtn('cr-no-prev', 500, 290, 56, 54, '−', () => { draft.number = (draft.number + 99) % 100; syncPreviewPlayer(true); dirty = true; });
    drawCard(564, 290, 110, 54);
    drawText('#' + draft.number, 590, 326, 28, '#ffc253');
    addBtn('cr-no-next', 682, 290, 56, 54, '+', () => { draft.number = (draft.number + 1) % 100; syncPreviewPlayer(true); dirty = true; });

    // Row 2: Club
    drawText('입단 구단 (30개 MLB 구단)', 784, 276, 20, '#a8c6ba');
    addBtn('cr-club-prev', 784, 290, 56, 54, '‹', () => { draft.teamIdx = (draft.teamIdx - 1 + clubs.length) % clubs.length; syncPreviewPlayer(true); dirty = true; });
    drawCard(848, 290, 444, 54);
    drawText(clubCode + ' · ' + clubKor, 868, 326, 24, '#f6f2e2', true, 410);
    addBtn('cr-club-next', 1300, 290, 56, 54, '›', () => { draft.teamIdx = (draft.teamIdx + 1) % clubs.length; syncPreviewPlayer(true); dirty = true; });

    // Row 3: Archetype & Duty
    drawText('선수 유형', 68, 396, 20, '#a8c6ba');
    players.forEach((pl, i) => {
      addBtn('cr-arch-' + i, 68 + i * 218, 410, 206, 58, pl.style, () => { draft.archetypeIdx = i; syncPreviewPlayer(true); dirty = true; }, { pressed: draft.archetypeIdx === i, fontSize: 19 });
    });

    drawText('투수 보직', 760, 396, 20, '#a8c6ba');
    dutyEntries.forEach(([k, label], i) => {
      addBtn('cr-duty-' + k, 760 + i * 150, 410, 140, 58, label, () => { draft.dutyIdx = i; dirty = true; }, { pressed: draft.dutyIdx === i, fontSize: 20 });
    });

    drawText('타석', 68, 514, 20, '#a8c6ba');
    drawText('투구 손', 418, 514, 20, '#a8c6ba');
    ['right','left'].forEach((hand, i) => {
      const side = hand[0];
      addBtn('cr-bat-' + side, 68 + i * 154, 528, 142, 66, i ? '좌타' : '우타', () => {
        draft.batHand = hand; dirty = true;
      }, { pressed: draft.batHand === hand });
      addBtn('cr-arm-' + side, 418 + i * 154, 528, 142, 66, i ? '좌완' : '우완', () => {
        draft.throwHand = hand; dirty = true;
      }, { pressed: draft.throwHand === hand });
    });

    drawText('포심 ↑ 과 함께 쓸 변화구', 760, 514, 20, '#a8c6ba');
    STARTER_BREAKING_CHOICES.forEach((id, i) => {
      const info = PITCH_CATALOG[id], arrow = VR_DIR_LABELS[PRACTICE_WHEEL.indexOf(id)][1];
      addBtn('cr-pitch-' + id, 760 + 202 * i, 528, 190, 66, arrow + ' ' + info.shortName, () => {
        draft.starterPitch = id; dirty = true;
      }, { pressed: draft.starterPitch === id, sub: info.breakLabel, fontSize: 21 });
    });
    const dutyText = {
      starter: '5경기마다 선발 등판', middle: '선발 교체 뒤 중반 등판',
      setup: '접전 후반 등판', closer: '근소하게 앞선 마지막 이닝에 등판'
    };
    drawText(dutyName + '  ·  ' + dutyText[dutyKey] + '     |     계약금 $12,000  ·  첫해 연봉 $780,000', 68, 636, 22, '#d5e6dc', true, 1260);

    addBtn('cr-sign', 68, 672, 460, 74, '계약하고 신인 선수 등록', () => {
      app.createRookie({
        name, number: draft.number, team: clubCode, archetype: arch.id, duty: dutyKey, starterPitch: draft.starterPitch,
        hands: { batHand: draft.batHand, throwHand: draft.throwHand }
      });
      divisionIdx = Math.max(0, divisions.findIndex(d => d.teams.includes(clubCode)));
      tab = 'match';
      syncTrophies(app.profile().career);
      syncLockerThemeAndFrames(app.profile().career);
      syncPreviewPlayer(true);
      refreshDiegeticDisplays(app.profile().career);
      toast('신인 계약금 $12,000을 받았습니다.');
    }, { primary: true, fontSize: 27 });
    addBtn('cr-opening', 548, 672, 260, 74, '조작 익히기', () => { tab = 'opening'; openingScene = 0; dirty = true; }, { fontSize: 22 });
    addBtn('cr-six-bat', 828, 672, 250, 74, '6구 승부 (타격)', () => app.enterMatchFromVR({ mode: 'six', role: 'bat' }), { fontSize: 21 });
    addBtn('cr-six-pitch', 1094, 672, 250, 74, '6구 승부 (투구)', () => app.enterMatchFromVR({ mode: 'six', role: 'pitch' }), { fontSize: 21 });

    // Existing save slots quick load
    const slots = proSlots();
    if (slots.length) {
      drawText('기존 저장 선수 바로 불러오기:', 68, 792, 20, '#b2ccc0');
      slots.slice(0, 4).forEach((s, i) => {
        addBtn('cr-load-' + i, 330 + i * 255, 760, 242, 48, s.pro.name + ' (' + s.pro.team + ')', () => {
          app.switchRookie(s.pro.id);
          tab = 'match';
          const latest = app.profile().career;
          syncTrophies(latest);
          syncLockerThemeAndFrames(latest);
          refreshDiegeticDisplays(latest);
          syncPreviewPlayer(true);
          toast(s.pro.name + ' 커리어를 불러왔습니다.');
        }, { fontSize: 18 });
      });
    }
  }

  function runSkip(count) {
    let result;
    const ok=mutateCareer(save=>{result=delegateSpan(save,count);return result.played;},()=>delegateNotice(result));
    if(!ok&&result?.reason)toast(result.reason);
  }
  function drawMatchTab(c) {
    const p = c.pro, meta = ensureMeta(c), wbc = meta.wbc, asg = meta.allStar;
    const activeWbc = wbcFixture(c), activeAsg = allStarFixture(c);
    const rival = currentRival(c), mom = playerMomentum(c);
    const next = c.game?.proMatch?.fixture || upcoming(c)[0];
    const recent = p.recent[0];
    const hands = app.getHands?.() || p.hands || { batHand: settings.batHand || 'right', throwHand: settings.throwHand || 'right' };

    const proposals=offers(c),deadline=proposals[0]?.left===0;

    // Left Hero Match Launch & Delegation Card (x = 36..824, y = 128..832)
    drawCard(36, 128, 788, 704, true);
    drawText('다음 경기', 62, 169, 28, '#6ee7c8');
    const betFixture = c.game?.proMatch?.fixture || activeAsg || activeWbc || next;
    if (betFixture && !betFixture.wbc && !betFixture.allStar && (c.game ? c.game.proMatch?.rival : rival.nextIsRival)) {
      ctx.fillStyle = '#573624'; ctx.fillRect(62, 182, 736, 34);
      drawText('◆ 라이벌전 · ' + (c.game?.proMatch?.rival?.name || rival.name) + ' · 코너와 변화구를 조심하세요', 74, 206, 20, '#ffcf98', true, 704);
    }

    // Main Matchup Banner
    drawCard(62, 226, 736, 250, true);
    if (asg.status === 'invited') {
      drawText(asg.tournamentYear + ' 올스타전 · 미드서머 클래식 발탁!', 84, 270, 27, '#ffc253');
      drawText(ALL_STAR_CLUBS[allStarClub(p.team)].name + ' 대표 발탁 · 출전 보너스 $15,000 / MVP $25,000', 84, 306, 19, '#e2eee6', false, 692);
      addBtn('mt-asg-acc', 84, 340, 320, 68, '★ 올스타전 출전 수락', () => {
        mutateCareer(c2 => acceptAllStar(c2), '올스타 명단에 합류했습니다!');
      }, { primary: true, fontSize: 23 });
      addBtn('mt-asg-dec', 420, 340, 220, 68, '이번 대회 고사', () => mutateCareer(c2 => declineAllStar(c2), '후반기 준비에 집중합니다.', 'back'), { fontSize: 20 });
    } else if (activeAsg) {
      drawText(dayLabel(activeAsg.day, true) + ' · ' + activeAsg.stage, 84, 266, 20, '#ffd98f');
      drawText(ALL_STAR_CLUBS[activeAsg.home].name + ' vs ' + ALL_STAR_CLUBS[activeAsg.away].name, 84, 310, 30, '#ffffff', true, 692);
      drawText('올스타 전용 유니폼 · MVP 달성 시 $25,000 보너스 & 트로피', 84, 344, 18, '#b8d8cc');
      addBtn('mt-asg-play', 84, 376, 360, 76, '▶ 올스타전 VR 출전', () => { app.playUI?.('confirm'); app.enterMatchFromVR({ allStar: true }); }, { primary: true, fontSize: 25 });
      addBtn('mt-asg-sim', 460, 376, 240, 76, '올스타전 스킵(위임)', () => mutateCareer(c2 => delegateAllStarGame(c2), '올스타전 경기 결과를 반영했습니다.'), { fontSize: 21 });
    } else if (wbc.status === 'invited') {
      drawText(wbc.tournamentYear + ' 베이스볼 클래식 · 국가대표 소집장!', 84, 270, 27, '#ffc253');
      drawText('대한민국 대표팀 3라운드 국제대회(조별→준결승→결승)에 발탁되었습니다.', 84, 306, 19, '#e2eee6', false, 692);
      addBtn('mt-wbc-acc', 84, 340, 320, 68, '★ 대한민국 대표팀 합류', () => {
        mutateCareer(c2 => acceptWbc(c2), '베이스볼 클래식 대표팀에 합류했습니다!');
      }, { primary: true, fontSize: 22 });
      addBtn('mt-wbc-dec', 420, 340, 220, 68, '이번 대회 고사', () => mutateCareer(c2 => declineWbc(c2), '소속팀 일정에 집중합니다.', 'back'), { fontSize: 20 });
    } else if (activeWbc) {
      const opp = activeWbc.home === 'KOR' ? activeWbc.away : activeWbc.home;
      drawText(dayLabel(activeWbc.day, true) + ' · ' + activeWbc.stage, 84, 266, 20, '#ffd98f');
      drawText('대한민국 vs ' + clubLabel(opp), 84, 310, 34, '#ffffff');
      drawText('대표팀 ' + wbc.wins + '승 ' + wbc.losses + '패 · 우승 시 $50,000 보너스 & 트로피', 84, 344, 18, '#b8d8cc');
      addBtn('mt-wbc-play', 84, 376, 360, 76, '▶ 대표팀 VR 출전', () => { app.playUI?.('confirm'); app.enterMatchFromVR({ wbc: true }); }, { primary: true, fontSize: 25 });
      addBtn('mt-wbc-sim', 460, 376, 240, 76, '대표팀 경기 위임', () => mutateCareer(c2 => delegateWbcGame(c2), '베이스볼 클래식 결과를 반영했습니다.'), { fontSize: 21 });
    } else if (next) {
      const home = next.home === p.team, opp = home ? next.away : next.home;
      const duty = p.duty === 'starter' ? (startingDate(c, next) ? '선발 등판 예정' : '3번 지명타자') : '3번 타자 · ' + duties[p.duty] + ' 대기';
      const rivalTag = rival?.nextIsRival ? '   ★ 라이벌전 (+$3,000)' : '';
      drawText(dayLabel(next.day, true) + ' · ' + next.stage + rivalTag, 84, 264, 20, rival?.nextIsRival ? '#ffae66' : '#ffd98f');
      drawText((home ? '홈 경기' : '원정 경기') + '  ·  vs ' + clubLabel(opp), 84, 310, 34, '#ffffff', true, 692);
      drawText(duty + '   |   컨디션 ' + mom.label + '   |   어깨 피로 ' + Math.round(p.arm) + '/100', 84, 346, 19, '#bfd6ca', false, 692);
      addBtn('mt-play-next', 84, 376, 404, 78, c.game ? '경기 이어하기' : '경기 출전', () => {
        app.playUI?.('confirm');
        app.enterMatchFromVR({ mode: 'career' });
      }, { primary: true, fontSize: 24 });
      addBtn('mt-open-stats', 504, 376, 272, 78, '순위와 일정', () => {
        tab = 'schedule';
        triggerTransition('tab');
      }, { fontSize: 21 });
    } else {
      drawText('정규·포스트시즌 종료 · 오프시즌 FA/재계약', 84, 280, 30, '#ffc253');
      drawText('에이전트 계약 탭에서 잔류 또는 이적 제안을 선택하고 새 시즌을 시작하세요.', 84, 322, 19, '#d3e5da', false, 692);
      addBtn('mt-go-contract', 84, 370, 320, 74, '◆ 에이전트 계약 확인', () => { tab = 'contract'; triggerTransition('tab'); }, { primary: true, fontSize: 23 });
    }

    // Season Delegation / Skip Row (y = 496..622)
    drawText(c.game?'진행 중인 경기를 마치면 위임할 수 있습니다':deadline?'7월 31일 마감 · 출전하거나 위임하면 제안이 만료됩니다':'경기 위임',62,514,21,'#ffd98f');
    const skipDisabled = !!c.game || !next || !!activeAsg || !!activeWbc;
    [1,7,15,30].forEach((n,i)=>addBtn('mt-skip-'+n,62+186*i,530,172,76,n+'경기',()=>runSkip(n),{disabled:skipDisabled||(deadline&&n>1),fontSize:23}));
    drawText('6구 승부',62,650,21,'#7ee6cf');
    addBtn('mt-six-bat', 62, 666, 358, 66, '타격 연습', () => { app.playUI?.('confirm'); app.enterMatchFromVR({ mode: 'six', role: 'bat' }); }, { fontSize: 21 });
    addBtn('mt-six-pit', 438, 666, 360, 66, '투구 연습', () => { app.playUI?.('confirm'); app.enterMatchFromVR({ mode: 'six', role: 'pitch' }); }, { fontSize: 21 });

    addBtn('mt-hand-throw', 62, 746, 358, 58, '투수: ' + (hands.throwHand === 'left' ? '좌완 (왼손 · UI 반전)' : '우완 (오른손)'), () => {
      const nextH = hands.throwHand === 'left' ? 'right' : 'left';
      app.setHands?.({ throwHand: nextH });
      refreshDiegeticDisplays(app.profile().career);
      toast((nextH === 'left' ? '왼손으로' : '오른손으로')+' 투구합니다');
      dirty = true;
    }, { pressed: hands.throwHand === 'left', fontSize: 19 });
    addBtn('mt-hand-bat', 438, 746, 360, 58, '타자: ' + (hands.batHand === 'left' ? '좌타 (왼손 · UI 반전)' : '우타 (오른손)'), () => {
      const nextH = hands.batHand === 'left' ? 'right' : 'left';
      app.setHands?.({ batHand: nextH });
      refreshDiegeticDisplays(app.profile().career);
      toast('타자 타석을 [' + (nextH === 'left' ? '좌타' : '우타') + ']로 변경했습니다.');
      dirty = true;
    }, { pressed: hands.batHand === 'left', fontSize: 19 });

    // Right Column: Pre-Game Locker Room Checklist & Last Game Recap (x = 842..1404)
    drawCard(842, 128, 562, 214, true);
    drawText('구단 소식',866,172,23,'#ffd068');
    const checks=[];
    if(proposals.length)checks.push({id:'mt-deals',t:'제안 '+proposals.length+'건 · '+windowText(proposals[0]),btn:'비교',fn:()=>{tab='contract';triggerTransition('tab');},primary:deadline||!!p.world.champion});
    else if(p.contractTerm&&!p.world.post)checks.push({id:'mt-option',t:optionText(p.contractTerm,true),btn:'계약',fn:()=>{tab='contract';triggerTransition('tab');}});
    const unclaimed = Math.round((meta.merch.unclaimed || 0) + (meta.sponsors.unclaimed || 0));
    const canTrain = !c.game && next && !next.wbc && !next.allStar && (p.trainedThrough + 1) <= next.day;
    if (canTrain) checks.push({ id: 'mt-chk-tr', t: '◆ ' + trainingNames[resolveWorkout(p,p.trainedThrough+1).task] + ' 훈련 가능', btn: '진행', fn: () => mutateCareer(trainNext, '오늘 훈련을 완료했습니다!'), primary: false });
    if (unclaimed > 0 && !c.game) checks.push({ id: 'mt-chk-cl', t: '★ 미수령 수익 ' + money(unclaimed), btn: '정산', fn: () => { let paid = null; mutateCareer(c2 => { paid = claimIncentives(c2); return paid?.ok; }); if (paid?.ok) toast(money(paid.amount) + ' 정산 완료!'); }, primary:false });
    if (!checks.length) {
      drawText('출전 준비 완료', 866, 248, 21, '#8ff0bc');
      drawText('선택한 훈련은 경기 전 자동으로 진행됩니다.', 866, 286, 19, '#cfe4db', false);
    } else {
      checks.slice(0, 3).forEach((ch, i) => {
        const cy = 184 + i * 49;
        ctx.fillStyle = '#15363a';
        ctx.fillRect(866, cy, 514, 44);
        drawText(ch.t, 882, cy + 29, 20, '#ffffff', true, 360);
        addBtn(ch.id, 1252, cy, 114, 44, ch.btn, ch.fn, { primary: ch.primary, fontSize: 19 });
      });
    }

    drawCard(842, 354, 562, 266);
    drawText('오늘의 경기 목표', 866, 390, 23, '#ffd068');
    if (c.game) {
      const bet = c.game.proMatch?.bet;
      drawText(bet ? bet.desc : '정해 둔 목표가 없습니다.',866,442,22,'#cfe4db',true,514);
    } else if (betFixture) {
      ensureMatchBets(c, betFixture).forEach((offer, i) => {
        const y = 402 + i * 55;
        addBtn('mt-bet-'+offer.heroineId,866,y,514,51,offer.desc,()=>{
          mutateCareer(save=>selectMatchBet(save,offer.id,betFixture),'경기 목표를 선택했습니다.');
        }, { pressed: meta.matchBet.active?.id === offer.id, align: 'left', fontSize: 20,
          sub: money(offer.reward.cash)+' · '+PERK_CATALOG[offer.reward.perkId].name+' +'+offer.reward.perkXp });
      });
    } else drawText('새 시즌 일정이 열리면 목표를 고를 수 있습니다.', 866, 442, 20, '#cfe4db', false, 514);
    const lastBet = meta.lastBetOutcome;
    if(lastBet && lastBet.fixtureId===meta.matchBet.lastSettledFixtureId)drawText('직전 경기 · '+(lastBet.won?'달성':'미달')+' · '+lastBet.desc,866,598,19,lastBet.won?'#91e8b5':'#9cb8ae',false,514);

    drawCard(842, 632, 562, 200);
    drawText('직전 경기', 866, 665, 23, '#ffc253');
    if (recent) {
      drawText((recent.win ? '승리' : '패배') + ' · ' + clubLabel(recent.team) + ' ' + (recent.home ? recent.h : recent.a) + ' : ' + (recent.home ? recent.a : recent.h) + ' ' + clubLabel(recent.opp), 866, 698, 21, recent.win ? '#8ff0bc' : '#f29b82', true, 514);
      const pitchSum = recent.pitches ? ' · ' + Math.floor(recent.outs / 3) + '.' + (recent.outs % 3) + '이닝 ' + recent.k + 'K' : '';
      drawText(recent.pa + '타석 ' + recent.hits + '안타' + (recent.hr ? ' ' + recent.hr + '홈런' : '') + pitchSum, 866, 728, 19, '#dceae1', false, 514);
      const recentLines=(recent.highlights||[]).slice(-2);
      if(recent.progress){
        const pg=recent.progress,top=pg.changes[0];
        recentLines.unshift(pg.stage+' · OVR '+pg.ovr.toFixed(1)+' (+'+pg.delta.toFixed(2)+')'+(top?' · '+SUB_STAT_META[top.key].name+' +'+top.gain.toFixed(2):''));
      }
      recentLines.slice(0,2).forEach((ln, i) => {
        ctx.fillStyle = '#143539';
        ctx.fillRect(866, 746 + i * 37, 514, 32);
        drawText(ln, 880, 770 + i * 37, 18, '#d8e8df', false, 486);
      });
    } else {
      drawText('아직 출전한 경기가 없습니다.', 866, 706, 20, '#b8d1c5', false);
    }
  }

  function drawScheduleTab(c) {
    const p = c.pro, meta = ensureMeta(c), wbc = meta.wbc, asg = meta.allStar, sn = seasonNumbers(c);
    const activeWbc = wbcFixture(c), activeAsg = allStarFixture(c);
    const rival = currentRival(c), mom = playerMomentum(c);
    const next = c.game?.proMatch?.fixture || upcoming(c)[0];
    const recent = p.recent[0];
    const unclaimed = Math.round((meta.merch.unclaimed || 0) + (meta.sponsors.unclaimed || 0));
    const canTrain = !c.game && next && !next.wbc && !next.allStar && (p.trainedThrough + 1) <= next.day;
    const deals = offers(c);

    // 1. Front-and-Center Quest 2 Legible Stat Strip (5 spacious high-contrast cards, y = 124..192)
    const avgTxt = sn.ab ? (sn.hits / sn.ab).toFixed(3).replace(/^0/, '') : '.000';
    const eraTxt = sn.outs ? (27 * sn.earned / sn.outs).toFixed(2) : '—';
    const statCells = [
      ['시즌 타율', avgTxt, sn.hits + '안타 / ' + sn.ab + '타수'],
      ['홈런 · 타점', sn.hr + 'HR · ' + sn.rbi + '타점', sn.games + '경기 출장'],
      ['평균자책 · 삼진', eraTxt + ' · ' + sn.k + 'K', Math.floor(sn.outs / 3) + '.' + (sn.outs % 3) + '이닝'],
      ['팀 성적', c.wins + '승 ' + c.losses + '패', clubLabel(p.team)],
      ['컨디션 · 신뢰', mom.label, mom.hitStreak >= 2 ? mom.hitStreak + '연속안타' : '신뢰 ' + Math.round(meta.trust)]
    ];
    statCells.forEach(([lbl, val, sub], i) => {
      const sx = 36 + i * 276;
      drawCard(sx, 124, 264, 68, i === 0 || i === 2 || (i === 4 && mom.tier === 'hot'));
      drawText(lbl, sx + 14, 148, 18, '#b6d5c9', true, 128);
      ctx.fillStyle = '#9ec4b6';
      ctx.font = '600 18px ' + UI_FONT;
      ctx.textAlign = 'right';
      ctx.fillText(sub, sx + 250, 148, 114);
      ctx.textAlign = 'left';
      drawText(val, sx + 14, 181, 26, i === 0 || i === 2 || (i === 4 && mom.tier === 'hot') ? '#ffd268' : '#ffffff', true, 238);
    });

    // 2. Left Top: Next Match / All-Star / WBC Action Card (y = 198..452)
    drawCard(36, 198, 728, 254, true);
    if (asg.status === 'invited') {
      drawText(asg.tournamentYear + ' 올스타전 · 미드서머 클래식 발탁!', 58, 240, 26, '#ffc253');
      drawText(ALL_STAR_CLUBS[allStarClub(p.team)].name + ' 대표로 발탁되었습니다. 출전 보너스 $15,000 / MVP $25,000!', 58, 274, 18, '#e2eee6', false, 684);
      addBtn('vr-asg-accept', 58, 298, 286, 58, '올스타전 출전 수락', () => {
        mutateCareer(c => acceptAllStar(c), '올스타 명단에 합류했습니다!');
      }, { primary: true, fontSize: 21 });
      addBtn('vr-asg-decline', 358, 298, 196, 58, '이번 대회 고사', () => mutateCareer(c => declineAllStar(c), '후반기 준비에 집중합니다.', 'back'), { fontSize: 19 });
    } else if (activeAsg) {
      drawText(dayLabel(activeAsg.day, true) + ' · ' + activeAsg.stage, 58, 236, 19, '#ffd98f');
      drawText(ALL_STAR_CLUBS[activeAsg.home].name + ' vs ' + ALL_STAR_CLUBS[activeAsg.away].name, 58, 276, 28, '#ffffff', true, 684);
      drawText('올스타 전용 유니폼 · MVP 달성 시 $25,000 보너스 & 올스타 MVP 트로피', 58, 308, 18, '#b8d8cc');
      addBtn('vr-asg-play', 58, 326, 320, 62, '올스타전 VR 출전', () => { app.playUI?.('confirm'); app.enterMatchFromVR({ allStar: true }); }, { primary: true, fontSize: 22 });
      addBtn('vr-asg-sim', 392, 326, 224, 62, '올스타전 위임', () => mutateCareer(c => delegateAllStarGame(c), '올스타전 경기 결과를 반영했습니다.'), { fontSize: 20 });
    } else if (wbc.status === 'invited') {
      drawText(wbc.tournamentYear + ' 베이스볼 클래식 · 국가대표 소집장 도착!', 58, 240, 26, '#ffc253');
      drawText('대한민국 대표팀 3라운드 국제대회(조별→준결승→결승)에 발탁되었습니다.', 58, 274, 19, '#e2eee6', false, 684);
      addBtn('vr-wbc-accept', 58, 298, 286, 58, '대한민국 대표팀 합류', () => {
        mutateCareer(c => acceptWbc(c), '베이스볼 클래식 대표팀에 합류했습니다!');
      }, { primary: true, fontSize: 21 });
      addBtn('vr-wbc-decline', 358, 298, 196, 58, '이번 대회 고사', () => mutateCareer(c => declineWbc(c), '소속팀 일정에 집중합니다.', 'back'), { fontSize: 19 });
    } else if (activeWbc) {
      const opp = activeWbc.home === 'KOR' ? activeWbc.away : activeWbc.home;
      drawText(dayLabel(activeWbc.day, true) + ' · ' + activeWbc.stage, 58, 236, 19, '#ffd98f');
      drawText('대한민국 vs ' + clubLabel(opp), 58, 276, 32, '#ffffff');
      drawText('대표팀 ' + wbc.wins + '승 ' + wbc.losses + '패 · 우승 시 $50,000 보너스 & 트로피', 58, 308, 18, '#b8d8cc');
      addBtn('vr-wbc-play', 58, 326, 320, 62, '대표팀 VR 출전 (태극 유니폼)', () => { app.playUI?.('confirm'); app.enterMatchFromVR({ wbc: true }); }, { primary: true, fontSize: 22 });
      addBtn('vr-wbc-sim', 392, 326, 224, 62, '대표팀 경기 위임', () => mutateCareer(c => delegateWbcGame(c), '베이스볼 클래식 결과를 반영했습니다.'), { fontSize: 20 });
    } else if (next) {
      const home = next.home === p.team, opp = home ? next.away : next.home;
      const duty = p.duty === 'starter' ? (startingDate(c, next) ? '선발 등판 예정' : '3번 지명타자') : '3번 타자 · ' + duties[p.duty] + ' 대기';
      const rivalTag = rival?.nextIsRival ? '   ◆ 라이벌전 (+$3,000)' : '';
      drawText(dayLabel(next.day, true) + ' · ' + next.stage + rivalTag, 58, 234, 19, rival?.nextIsRival ? '#ffae66' : '#ffd98f');
      drawText((home ? '홈' : '원정') + '  ·  ' + clubLabel(opp), 58, 276, 32, '#ffffff');
      drawText(deals[0]?.left===0?'7월 31일 마감 · 출전하거나 위임하면 제안이 만료됩니다':duty+'   |   보유금 '+money(p.cash)+'   |   피로 '+Math.round(p.arm)+'/100',58,308,18,deals[0]?.left===0?'#ffce72':'#bfd6ca',true,660);
      addBtn('vr-play-match', 58, 324, 286, 60, c.game ? '진행 경기 VR 이어하기' : '그라운드 VR 출전', () => { app.playUI?.('confirm'); app.enterMatchFromVR({ mode: 'career' }); }, { primary: true, fontSize: 23 });
      if (!c.game) {
        [1,7,15].forEach((n,i)=>addBtn('vr-sim-'+n,356+i*134,324,120,60,n+'경기 위임',()=>runSkip(n),{disabled:n>1&&deals[0]?.left===0,fontSize:19}));
      }
    } else {
      drawText('시즌 종료 · 오프시즌 FA/재계약 기간', 58, 250, 30, '#ffc253');
      drawText('오른쪽 브리핑 또는 계약 탭에서 잔류·이적 제안을 선택하세요.', 58, 288, 19, '#d3e5da');
      addBtn('vr-go-contract', 58, 318, 260, 60, '계약 탭으로 이동', () => { tab = 'contract'; triggerTransition('tab'); }, { primary: true, fontSize: 21 });
    }
    addBtn('vr-six-bat2', 58, 395, 174, 44, '6구 승부 · 타격', () => { app.playUI?.('confirm'); app.enterMatchFromVR({ mode: 'six', role: 'bat' }); }, { fontSize: 17 });
    addBtn('vr-six-pit2', 242, 395, 174, 44, '6구 승부 · 투구', () => { app.playUI?.('confirm'); app.enterMatchFromVR({ mode: 'six', role: 'pitch' }); }, { fontSize: 17 });
    if (rival) {
      drawText('라이벌: ' + rival.name + ' (' + rival.team + ') · ' + rival.wins + '승 ' + rival.losses + '패', 432, 423, 15, rival.nextIsRival ? '#ffbc73' : '#a8c6ba', true, 318);
    }

    // 3. Left Bottom: Recent Game 1~9 Inning Linescore & Highlights (y = 464..832)
    drawCard(36, 464, 728, 368);
    drawText('직전 경기 1~9회 박스스코어 & 비플레이 이닝 중계 요약', 58, 500, 22, '#ffc253');
    if (recent) {
      const pitchSum = recent.pitches ? ' · ' + Math.floor(recent.outs / 3) + '.' + (recent.outs % 3) + '이닝 ' + recent.k + 'K' + (recent.save ? ' 세이브' : '') : '';
      drawText((recent.win ? '승리' : '패배') + ' · ' + clubLabel(recent.team) + ' vs ' + clubLabel(recent.opp) + '  (' + recent.pa + '타석 ' + recent.hits + '안타' + pitchSum + ')', 58, 532, 18, '#e9f2ec', true, 684);
      const inn = recent.innings;
      if (inn) {
        const cols = Math.min(11, Math.max(9, inn.away.length, inn.home.length));
        const tx = 58, ty = 548, cw = Math.floor(516 / cols);
        ctx.fillStyle = '#15373c';
        ctx.fillRect(tx, ty, 684, 28);
        drawText('구단', tx + 8, ty + 20, 15, '#a5c5b9');
        for (let i = 0; i < cols; i++) drawText(String(i + 1), tx + 74 + i * cw, ty + 20, 15, '#a5c5b9');
        drawText('R', tx + 598, ty + 20, 15, '#ffc253');
        drawText('H', tx + 642, ty + 20, 15, '#a5c5b9');
        const awayC = recent.home ? recent.opp : recent.team, homeC = recent.home ? recent.team : recent.opp;
        [[awayC, inn.away, recent.a, inn.awayHits, ty + 52], [homeC, inn.home, recent.h, inn.homeHits, ty + 80]].forEach(([code, arr, r, h, yy]) => {
          drawText(code, tx + 8, yy, 17, code === p.team ? '#ffc253' : '#f2efe2');
          for (let i = 0; i < cols; i++) drawText(arr[i] == null ? '·' : String(arr[i]), tx + 74 + i * cw, yy, 16, '#dce7df', false);
          drawText(String(r), tx + 598, yy, 18, '#ffc253');
          drawText(String(h ?? 0), tx + 642, yy, 17, '#d4e2d8', false);
        });
      }
      const logs = recent.highlights || [];
      let ly = 660;
      for (const line of logs.slice(0, 5)) {
        ctx.fillStyle = '#143539';
        ctx.fillRect(58, ly - 19, 684, 27);
        ctx.fillStyle = '#75bfae';
        ctx.fillRect(58, ly - 19, 4, 27);
        drawText(line, 72, ly, 16, '#dceae1', false, 662);
        ly += 31;
      }
    } else {
      drawText('첫 경기를 치르거나 위임하면 1~9회 박스스코어와 중계 요약이 기록됩니다.', 58, 550, 19, '#b5cdc0', false);
    }

    // 4. Right Top: One-Stop Must-Check Post-Game Briefing Hub (y = 198..410)
    drawCard(782, 198, 622, 212, true);
    const must = [];
    if (asg.status === 'invited') {
      must.push({ id: 'vr-br-asg', title: '미드서머 클래식 올스타 발탁', sub: ALL_STAR_CLUBS[allStarClub(p.team)].name + ' 출전 여부 선택', btn: '올스타 합류', primary: true, fn: () => mutateCareer(c => acceptAllStar(c), '올스타 명단에 합류했습니다!') });
    }
    if (wbc.status === 'invited') {
      must.push({ id: 'vr-br-wbc', title: '베이스볼 클래식 국가대표 발탁', sub: '대한민국 대표팀 합류 여부 선택', btn: '대표팀 합류', primary: true, fn: () => mutateCareer(c => acceptWbc(c), '대표팀에 합류했습니다!') });
    }
    if (unclaimed > 0 && !c.game) {
      must.push({ id: 'vr-br-claim', title: '미수령 굿즈·스폰서·마일스톤 ' + money(unclaimed), sub: '원클릭 즉시 정산 가능', btn: '바로 정산', primary: unclaimed >= 500, fn: () => { let paid = null; mutateCareer(c => { paid = claimIncentives(c); return paid?.ok; }); if (paid?.ok) toast(money(paid.amount) + ' 정산 완료!'); } });
    }
    if (canTrain) {
      const td = p.trainedThrough + 1;
      must.push({ id: 'vr-br-train', title: trainingNames[resolveWorkout(p,td).task] + ' 오늘 훈련 가능', sub: dayLabel(td) + ' 루틴 진행', btn: '훈련 진행', primary: false, fn: () => mutateCareer(trainNext, '오늘 훈련을 완료했습니다!') });
    }
    if (deals.length) {
      must.push({ id: 'vr-br-deal', title: '에이전트 계약 제안 ' + deals.length + '건', sub: windowText(deals[0]), btn: '계약 확인', primary: !!p.world.champion||deals[0].left<=3, fn: () => { tab = 'contract'; triggerTransition('tab'); } });
    }
    drawText(must.length ? '필수 브리핑 (' + must.length + '건)' : '필수 브리핑 · 확인 완료', 804, 232, 22, '#ffd068');
    if (!must.length) {
      drawText('✓ 확인할 브리핑·정산·면담을 모두 마쳤습니다.', 804, 294, 21, '#8ff0bc');
      drawText('왼쪽 [그라운드 VR 출전]으로 바로 경기를 시작하세요.', 804, 332, 19, '#d0e6da', false);
    } else {
      must.slice(0, 3).forEach((item, i) => {
        const y = 246 + i * 54;
        ctx.fillStyle = '#15363a';
        ctx.fillRect(804, y, 578, 46);
        drawText(item.title, 816, y + 21, 19, '#ffffff', true, 412);
        drawText(item.sub, 816, y + 41, 18, '#bad4c8', false, 412);
        addBtn(item.id, 1236, y + 1, 140, 44, item.btn, item.fn, { primary: item.primary, fontSize: 19 });
      });
    }

    // 5. Right Bottom: Side-by-Side League Batter & Pitcher Rankings + Standings & Trophies Switcher (y = 422..832)
    drawCard(782, 422, 622, 410);
    const views = [['ranks', '순위'], ['division', '지구'], ['al', 'AL WC'], ['nl', 'NL WC'], ['bracket', '가을야구'], ['trophies', '트로피']];
    views.forEach(([id, label], i) => {
      const w = 92;
      const x = 800 + i * 98;
      addBtn('vr-sv-' + id, x, 434, w, 44, label, () => { standingView = id; app.playUI?.('click'); dirty = true; }, { pressed: standingView === id, fontSize: 19 });
    });

    if (standingView === 'ranks') {
      const boards = leagueLeaders(c);
      // Left Half: League Batter Rankings (5 spacious rows for crisp Quest 2 readability)
      drawText('타자 순위', 804, 506, 21, '#ffd068');
      [['avg', '타율'], ['hr', '홈런'], ['rbi', '타점'], ['mvp', 'MVP']].forEach(([k, lbl], i) => {
        addBtn('vr-brk-' + k, 804 + i * 71, 512, 66, 44, lbl, () => { batterRankKey = k; app.playUI?.('click'); dirty = true; }, { pressed: batterRankKey === k, fontSize: 19 });
      });
      const bList = boards[batterRankKey] || [];
      const bShown = bList.slice(0, 5);
      const bMe = bList.find(r => r.player);
      if (bMe && !bShown.includes(bMe)) bShown[4] = bMe;
      bShown.forEach((r, i) => {
        const y = 584 + i * 48;
        if (r.player) { ctx.fillStyle = '#20494a'; ctx.fillRect(802, y - 26, 286, 38); }
        const val = batterRankKey === 'avg' ? (r.avg != null ? r.avg.toFixed(3).replace(/^0/, '') : '—') : batterRankKey === 'mvp' ? r.mvp.toFixed(1) : String(Math.round(r.value || 0));
        drawText('#' + r.rank + ' ' + r.name + (r.player ? '★' : ''), 808, y, 19, r.player ? '#ffd268' : '#f7f5ea', true, 198);
        drawText(val, 1020, y, 20, r.player ? '#ffd268' : '#d2e8dc');
      });

      // Divider
      ctx.fillStyle = '#365851';
      ctx.fillRect(1098, 492, 2, 324);

      // Right Half: League Pitcher Rankings
      drawText('투수 순위', 1112, 506, 21, '#ffd068');
      [['era', '평균자책'], ['k', '탈삼진']].forEach(([k, lbl], i) => {
        addBtn('vr-prk-' + k, 1112 + i * 136, 512, 128, 44, lbl, () => { pitcherRankKey = k; app.playUI?.('click'); dirty = true; }, { pressed: pitcherRankKey === k, fontSize: 19 });
      });
      const pList = boards[pitcherRankKey] || [];
      const pShown = pList.slice(0, 5);
      const pMe = pList.find(r => r.player);
      if (pMe && !pShown.includes(pMe)) pShown[4] = pMe;
      pShown.forEach((r, i) => {
        const y = 584 + i * 48;
        if (r.player) { ctx.fillStyle = '#20494a'; ctx.fillRect(1110, y - 26, 276, 38); }
        const val = pitcherRankKey === 'era' ? (r.era != null ? r.era.toFixed(2) : '—') : String(Math.round(r.value || 0)) + 'K';
        drawText('#' + r.rank + ' ' + r.name + (r.player ? '★' : ''), 1116, y, 19, r.player ? '#ffd268' : '#f7f5ea', true, 192);
        drawText(val, 1320, y, 20, r.player ? '#ffd268' : '#d2e8dc');
      });
    } else if (standingView === 'division') {
      addBtn('vr-div-prev', 804, 489, 48, 44, '‹', () => { divisionIdx = (divisionIdx - 1 + divisions.length) % divisions.length; app.playUI?.('click'); dirty = true; });
      drawText(divisions[divisionIdx].name, 868, 518, 21, '#fff0c7');
      addBtn('vr-div-next', 1336, 489, 48, 44, '›', () => { divisionIdx = (divisionIdx + 1) % divisions.length; app.playUI?.('click'); dirty = true; });
      const list = standings(p.world, divisions[divisionIdx].teams);
      list.forEach((id, i) => {
        const [w, l, diff] = p.world.records[id], y = 568 + i * 50;
        if (id === p.team) { ctx.fillStyle = '#1e4647'; ctx.fillRect(804, y - 26, 580, 40); }
        drawText((i + 1) + '.  ' + clubLabel(id), 816, y, 20, id === p.team ? '#ffc253' : '#eff0e4');
        drawText(w + '승 ' + l + '패 (' + (diff >= 0 ? '+' : '') + diff + ')', 1170, y, 19, id === p.team ? '#ffc253' : '#bdd4c7');
      });
    } else if (standingView === 'al' || standingView === 'nl') {
      const list = wildcardStandings(p.world, standingView === 'al' ? 0 : 1).slice(0, 7);
      list.forEach((id, i) => {
        const [w, l] = p.world.records[id], y = 524 + i * 44;
        const tag = i < 3 ? '선두' : i < 6 ? 'WC' + (i - 2) : '추격';
        if (id === p.team) { ctx.fillStyle = '#1e4647'; ctx.fillRect(804, y - 24, 580, 36); }
        drawText((i + 1) + '. ' + clubLabel(id) + ' [' + tag + ']', 816, y, 18, id === p.team ? '#ffc253' : '#eff0e4', true, 360);
        drawText(w + '승 ' + l + '패', 1246, y, 18, id === p.team ? '#ffc253' : '#bdd4c7');
      });
    } else if (standingView === 'trophies') {
      const unlocked = new Set((meta.milestones || []).map(m => m.id));
      drawText('커리어 마일스톤 · 트로피실 (' + unlocked.size + ' / ' + MILESTONE_CATALOG.length + ' · 수상 ' + meta.awards.length + '회)', 804, 504, 18, '#ffc253', true, 580);
      MILESTONE_CATALOG.slice(0, 12).forEach((m, i) => {
        const col = i % 2, rowIdx = Math.floor(i / 2);
        const mx = 802 + col * 294, my = 520 + rowIdx * 48;
        const done = unlocked.has(m.id);
        ctx.fillStyle = done ? '#1c4440' : '#122c30';
        ctx.fillRect(mx, my, 286, 40);
        if (done) { ctx.fillStyle = '#ffc253'; ctx.fillRect(mx, my, 4, 40); }
        drawText((done ? '★ ' : '○ ') + m.title, mx + 12, my + 20, 15, done ? '#ffd980' : '#8ea9a0', true, 180);
        drawText(done ? '+' + money(m.rewardCash) : '미달성', mx + 204, my + 20, 14, done ? '#91f0c4' : '#6c877f', false, 76);
        drawText(m.detail, mx + 12, my + 36, 12, '#a8c2b7', false, 266);
      });
    } else {
      const br = playoffBracket(p.world);
      if (!br.length) {
        drawText('정규 시즌 162경기 종료 후 포스트시즌이 열립니다.', 812, 540, 20, '#bfd4c8', false);
        drawText('와일드카드 → 디비전 → 챔피언십 → 월드시리즈', 812, 574, 18, '#a5c0b5', false);
      } else {
        let y = 520;
        for (const rd of br) {
          drawText(rd.stage, 812, y, 19, '#ffc253'); y += 26;
          for (const s of rd.series) {
            const own = s.high === p.team || s.low === p.team;
            drawText(clubLabel(s.high) + ' vs ' + clubLabel(s.low) + '  (' + s.highWins + '-' + s.lowWins + ')', 822, y, 17, own ? '#ffd985' : '#dce8e0', own, 540);
            y += 24;
          }
          y += 6;
        }
      }
    }
  }

  function drawGalleryTab(c) {
    const p = c.pro, meta = ensureMeta(c), gal = meta.gallery;
    const tierInfo = lockerTierFor(gal.lockerLevel);
    const nextTier = nextLockerTier(gal.lockerLevel);
    const ownedSet = new Set(gal.unlocked || []);
    const snap = gallerySnapshot(c);
    if (galSlotIdx >= tierInfo.slots) galSlotIdx = 0;

    // 1. Top Strip: Locker Upgrade & 3D Wall Poster Slot Selector (y = 124..232)
    drawCard(36, 124, 768, 108, true);
    drawText('Lv.' + tierInfo.level + ' ' + tierInfo.name + '  ·  화보 ' + ownedSet.size + ' / ' + PINUP_CATALOG.length + '장', 56, 156, 22, '#ffd268', true, 456);
    drawText(tierInfo.sub, 56, 186, 18, '#c5ddd2', false, 456);
    drawText('보유금 ' + money(p.cash) + '  ·  벽면 액자 ' + tierInfo.slots + '개  ·  배율 ×' + tierInfo.frameScale.toFixed(2), 56, 216, 18, '#9ec8bb', false, 456);

    const canUpgrade = !!nextTier && !c.game && p.cash >= nextTier.cost;
    addBtn('vr-gal-upgrade', 514, 129, 276, 44,
      nextTier ? 'Lv.' + nextTier.level + ' 업그레이드 ' + money(nextTier.cost) : '★ 로열 VIP 최고 등급',
      () => {
        let out = null;
        mutateCareer(c2 => { out = upgradeLocker(c2); return !!out?.ok; }, () => out?.tier ? out.tier.name + ' 오픈! 액자 ' + out.tier.slots + '개 확장' : '업그레이드 완료!');
        if (out && !out.ok && out.reason) toast(out.reason);
      },
      { primary: canUpgrade, disabled: !canUpgrade, fontSize: 18 }
    );
    const studioQuote = nextRandomStudioQuote(c, galHeroine === 'all' ? null : galHeroine);
    const canRand = studioQuote.available && !c.game && p.cash >= studioQuote.price;
    const randLabel = studioQuote.available
      ? `랜덤 SP 촬영 · ${money(studioQuote.price)}`
      : (studioQuote.minLockerNeeded > gal.lockerLevel ? `스튜디오 ${studioQuote.minLockerNeeded}단계 필요` : '✓ 스튜디오 촬영 모두 완료');
    const randSub = studioQuote.available
      ? `게임 내 촬영비 · 정가 ${money(studioQuote.regularPrice)} (15% 할인)`
      : '기록과 훈련으로 사진 175장 수집';
    addBtn('vr-gal-rand', 514, 178, 276, 48,
      randLabel,
      () => {
        let out = null;
        mutateCareer(c2 => { out = buyRandomStudioShoot(c2, galHeroine === 'all' ? null : galHeroine); return !!out?.ok; }, () => out?.card ? `촬영 완료! ${out.card.heroineName} — ${out.card.title} (${money(out.price)})` : '촬영 완료!');
        if (out?.ok && out.card) {
          showAlbumCard(out.card.id);
          fullPinupModalId = out.card.id;
        } else if (out && !out.ok && out.reason) {
          toast(out.reason);
        }
      },
      { disabled: !canRand, fontSize: 17, sub: randSub }
    );

    drawCard(818, 124, 586, 108);
    drawText('라커룸 벽면 액자', 834, 152, 18, '#ffd98f', true, 554);
    const shortName = { chatjip: '지피', gemhwang: '젬짱', claude: '클로', grok: '그록', deepseek: '딥시' };
    WALL_FRAME_SLOTS.forEach((slotSpec, i) => {
      const unlockedSlot = i < tierInfo.slots;
      const mounted = unlockedSlot ? PINUP_BY_ID[gal.frames[i]] : null;
      addBtn('vr-gal-slot-' + i, 832 + i * 70, 162, 64, 58,
        unlockedSlot ? '#' + (i + 1) : '잠김',
        () => { galSlotIdx = i; if (mounted) showAlbumCard(mounted.id); app.playUI?.('click'); dirty = true; },
        { pressed: unlockedSlot && galSlotIdx === i, disabled: !unlockedSlot, sub: unlockedSlot ? (shortName[mounted?.heroine] || '빈칸') : 'Lv.' + slotSpec.reqLv, fontSize: 19 }
      );
    });

    // 2. Filter Strip (y = 240..284)
    const hFilters = [['all', '전체'], ['chatjip', '지피짱'], ['gemhwang', '젬짱'], ['claude', '클로드'], ['grok', '그록짱'], ['deepseek', '딥시크']];
    hFilters.forEach(([id, lbl], i) => {
      addBtn('vr-gal-hf-' + id, 36 + i * 100, 239, 94, 44, lbl, () => { galHeroine = id; galPage = 0; app.playUI?.('click'); dirty = true; }, { pressed: galHeroine === id, fontSize: 19 });
    });
    const tFilters = [['all', '전등급'], ['N', 'N'], ['R', 'R'], ['SR', 'SR'], ['SSR', 'SSR'], ['LOVE', 'EX'], ['SP', 'SP']];
    tFilters.forEach(([id, lbl], i) => {
      addBtn('vr-gal-tf-' + id, 650 + i * 82, 239, 76, 44, lbl, () => { galTier = id; galPage = 0; app.playUI?.('click'); dirty = true; }, { pressed: galTier === id, fontSize: 19 });
    });
    addBtn('vr-gal-own', 1234, 239, 170, 44, galOwnedOnly ? '보유 사진만 ✓' : '보유 사진만', () => { galOwnedOnly = !galOwnedOnly; galPage = 0; app.playUI?.('click'); dirty = true; }, { pressed: galOwnedOnly, fontSize: 19 });

    // Filter catalog
    const filtered=filteredAlbum(ownedSet,galleryNew,galHeroine,galTier,galOwnedOnly?'owned':'all');
    const pageSize = 6;
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    // Re-find a wall photo or newly owned card after sorting by ownership.
    if (galleryJump) {
      galPage = Math.floor(filtered.findIndex(card => card.id === galleryJump) / pageSize);
      galleryJump = null;
    }
    galPage = Math.max(0, Math.min(totalPages - 1, galPage));
    const slice = filtered.slice(galPage * pageSize, (galPage + 1) * pageSize);
    const sel = slice.find(card => card.id === galSelectedId) || slice[0] || null;
    galSelectedId = sel?.id ?? null;

    // 3. Left 3x2 Paginated Album Grid (x = 36..824, y = 294..834)
    drawCard(36, 294, 788, 540);
    if (!slice.length) {
      drawText('조건에 맞는 사진이 없습니다.', 68, 370, 24, '#e8f2ec', true);
      addBtn('vr-gal-reset', 68, 406, 260, 58, '전체 사진 보기', () => showAlbumCard(null), { primary: true, fontSize: 21 });
      return;
    } else {
      slice.forEach((card, idx) => {
        const col = idx % 3, row = Math.floor(idx / 3);
        const cx = 50 + col * 256, cy = 308 + row * 228, cw = 244, ch = 216;
        const owned = ownedSet.has(card.id);
        const isSel = sel && sel.id === card.id;
        const isMounted = gal.frames.includes(card.id);
        const btnId = 'vr-gal-c-' + card.id;
        const isHover = hoveredId === btnId;

        roundRect(ctx, cx, cy, cw, ch, 8);
        ctx.fillStyle = isSel ? '#1c4246' : isHover ? '#183a3e' : '#0c2327';
        ctx.fill();
        ctx.lineWidth = isSel ? 3 : isHover ? 2.5 : 1.5;
        ctx.strokeStyle = isSel ? '#ffd268' : isHover ? '#fff0b8' : '#385852';
        ctx.stroke();

        // Thumbnail box (228 x 152, exact 3:2)
        const tx = cx + 8, ty = cy + 8, tw = 228, th = 152;
        ctx.save();
        roundRect(ctx, tx, ty, tw, th, 6);
        ctx.fillStyle = owned ? '#08181c' : '#102428';
        ctx.fill();
        ctx.clip();
        if (owned) {
          const im = getGalleryImage(card.thumbUrl);
          if (im) ctx.drawImage(im, tx, ty, tw, th);
        } else {
          ctx.fillStyle = '#142d32';
          ctx.fillRect(tx, ty, tw, th);
          drawText('미해금', tx + 68, ty + 78, 20, '#88a89f');
          drawText(TIER_META[card.tier]?.label || card.tier, tx + 62, ty + 106, 18, TIER_META[card.tier]?.color || '#ffd268', false, 150);
        }
        ctx.restore();

        // Tier badge pill
        const tm = TIER_META[card.tier] || TIER_META.N;
        roundRect(ctx, tx + 6, ty + 6, 62, 24, 5);
        ctx.fillStyle = 'rgba(8,22,26,0.84)';
        ctx.fill();
      drawText(tm.short, tx + 14, ty + 24, 18, tm.color, true, 50);

        if (isMounted) {
          roundRect(ctx, tx + tw - 76, ty + 6, 70, 24, 5);
          ctx.fillStyle = '#1f6e59';
          ctx.fill();
          drawText('액자 '+(gal.frames.indexOf(card.id)+1), tx + tw - 68, ty + 24, 18, '#ffffff', true, 58);
        }

        drawText(card.title, cx + 10, cy + 184, 18, owned ? '#ffffff' : '#9bb6ad', true, cw - 20);
        drawText(owned ? card.heroineName+' · #' + String(card.no).padStart(3, '0') : card.hint, cx + 10, cy + 207, 18, owned ? '#90e3c6' : '#7ea096', false, cw - 20);

        buttons.push({
          id: btnId, x: cx, y: cy, w: cw, h: ch, disabled: false, label: card.title,
          action: () => {
            galSelectedId = card.id;
            dirty = true;
          }
        });
      });
    }

    addBtn('vr-gal-prev', 50, 774, 156, 46, '◀ 이전', () => { galPage = Math.max(0, galPage - 1); dirty = true; }, { disabled: galPage === 0, fontSize: 20 });
    drawText('페이지 ' + (galPage + 1) + ' / ' + totalPages + '  (총 ' + filtered.length + '장)', 258, 804, 21, '#e8f2ec', true, 370);
    addBtn('vr-gal-next', 654, 774, 156, 46, '다음 ▶', () => { galPage = Math.min(totalPages - 1, galPage + 1); dirty = true; }, { disabled: galPage >= totalPages - 1, fontSize: 20 });

    // 4. Right Preview & Wall Mount Panel (x = 838..1404, y = 294..834)
    drawCard(838, 294, 566, 540, true);
    if (sel) {
      const owned = ownedSet.has(sel.id);
      const tm = TIER_META[sel.tier] || TIER_META.N;
      const px = 887, py = 312, pw = 468, ph = 312; // exact 3:2 box inside 566w card
      ctx.save();
      roundRect(ctx, 856, py, 530, ph, 8);
      ctx.fillStyle = '#08171b';
      ctx.fill();
      ctx.clip();
      if (owned) {
        const im = getGalleryImage(sel.fullUrl) || getGalleryImage(sel.thumbUrl);
        if (im) ctx.drawImage(im, px, py, pw, ph);
        else drawText('화보 로딩 중...', 1042, py + 162, 22, '#a7c6ba');
      } else {
        drawText('미해금 ' + tm.label + ' 화보', 996, py + 144, 24, tm.color);
        drawText(sel.heroineName, 1016, py + 184, 19, '#bcd4c9', false, 252);
      }
      ctx.restore();
      roundRect(ctx, 856, py, 530, ph, 8);
      ctx.lineWidth = 2;
      ctx.strokeStyle = tm.color;
      ctx.stroke();

      drawText('[' + tm.short + '] #' + String(sel.no).padStart(3, '0') + '  ' + sel.heroineName + ' — ' + sel.title, 856, 656, 21, '#ffffff', true, 530);
      if (owned) {
        ctx.font = '600 19px ' + UI_FONT;
        wrapLines(ctx, sel.hint, 530, 2).forEach((ln, idx) => drawText(ln, 856, 688 + idx * 28, 19, '#ffe4a8', false, 530));
        const slotNow = gal.frames[galSlotIdx] === sel.id;
        addBtn('vr-gal-mount', 856, 758, 368, 58,
          '액자 #' + (galSlotIdx + 1) + (slotNow?' 비우기':gal.frames[galSlotIdx]?' 사진 교체':'에 걸기'),
          () => {
            mutateCareer(save=>setLockerFrame(save,galSlotIdx,slotNow?null:sel.id),slotNow?'액자를 비웠습니다.':'사진을 걸었습니다.');
          },
          { primary: !slotNow, pressed: slotNow, fontSize: 21 }
        );
        addBtn('vr-gal-zoom', 1236, 758, 150, 58, '크게 보기', () => {
          fullPinupModalId = sel.id;
          app.playUI?.('tab');
          dirty = true;
        }, { fontSize: 19 });
      } else {
        const prog = cardProgressInfo(sel, snap);
        drawText(sel.hint, 856, 688, 19, '#c5ddd2', false, 530);
        if(prog.text&&prog.text!==sel.hint){
          drawText(prog.text, 856, 716, 18, tm.color, true, 530);
          drawMeter(856, 728, 530, 12, prog.pct, tm.color);
        }
        if (sel.rule?.kind === 'studio') {
          const lvOk = gal.lockerLevel >= sel.lockerMin;
          const canBuy = lvOk && !c.game && p.cash >= sel.price;
          const lbl = !lvOk
            ? '라커룸 ' + sel.lockerMin + '단계 필요'
            : c.game ? '경기 후 촬영 가능' : p.cash<sel.price ? '보유금 부족 · '+money(sel.price)+' 필요' : '지정 촬영 · ' + money(sel.price);
          addBtn('vr-gal-buy', 856, 758, 530, 58, lbl, () => {
            let out = null;
            mutateCareer(c2 => { out = buyStudioShoot(c2, sel.id); return !!out?.ok; }, () => sel.heroineName + ' 스튜디오 화보 촬영 완료!');
            if (out?.ok) {
              showAlbumCard(sel.id, true);
              fullPinupModalId = sel.id;
            }
            else if (out?.reason) toast(out.reason);
          }, { primary: canBuy, disabled: !canBuy, fontSize: 21 });
        } else {
          addBtn('vr-gal-lock', 856, 758, 530, 58, '경기와 훈련 기록으로 획득', () => {}, { disabled: true, fontSize: 19 });
        }
      }
    }
  }

  function drawLockerTab(c) {
    const p = app.profile();
    const cur = normalizeLook(p.look, defaultLook(p.team, p.player));
    const applyLook = patch => {
      const next = { ...cur, ...patch };
      app.equip(p.team, p.player.id, next, p.career.hands);
      syncPreviewPlayer(true);
      dirty = true;
    };

    drawCard(36, 128, 860, 698, true);
    drawText('3D 개인 라커룸 · 실시간 선수 외형 & 유니폼 커스터마이징', 62, 174, 27, '#ffc253');
    drawText('왼쪽 3D 스탠드의 선수 모델을 보면서 얼굴·헤어·피부·유니폼을 바로 변경하세요.', 62, 208, 19, '#bbd2c6', false);

    // Face & Build
    drawText('얼굴형', 62, 254, 19, '#a7c6ba');
    faces.forEach(([id, label], i) => {
      addBtn('lk-face-' + id, 62 + i * 134, 266, 124, 48, label, () => applyLook({ face: id }), { pressed: cur.face === id, fontSize: 19 });
    });
    drawText('체형', 494, 254, 19, '#a7c6ba');
    builds.forEach(([id, label], i) => {
      addBtn('lk-build-' + id, 494 + i * 124, 266, 114, 48, label, () => applyLook({ build: id }), { pressed: cur.build === id, fontSize: 19 });
    });

    // Hair
    drawText('헤어스타일', 62, 354, 19, '#a7c6ba');
    hairstyles.forEach(([id, label], i) => {
      addBtn('lk-hair-' + id, 62 + i * 198, 366, 186, 48, label, () => applyLook({ hair: id }), { pressed: cur.hair === id, fontSize: 18 });
    });

    // Skin & Hair color swatches
    drawText('피부색', 62, 454, 19, '#a7c6ba');
    skinTones.forEach((hex, i) => {
      addBtn('lk-skin-' + i, 62 + i * 64, 466, 54, 52, SKIN_NAMES[i], () => applyLook({ skin: hex }), { swatch: hex, pressed: cur.skin === hex });
    });
    drawText('머리색', 480, 454, 19, '#a7c6ba');
    hairColors.forEach((hex, i) => {
      addBtn('lk-hcol-' + i, 480 + i * 64, 466, 54, 52, HAIR_NAMES[i], () => applyLook({ hairColor: hex }), { swatch: hex, pressed: cur.hairColor === hex });
    });

    // Uniform Style
    drawText('유니폼 스타일', 62, 560, 19, '#a7c6ba');
    styles.forEach(([id, label], i) => {
      addBtn('lk-style-' + id, 62 + i * 198, 572, 186, 48, label, () => applyLook({ style: id }), { pressed: cur.style === id, fontSize: 18 });
    });

    // Kit Palettes
    drawText('유니폼 컬러 팔레트', 62, 660, 19, '#a7c6ba');
    kitPalettes.forEach(([name, cols], i) => {
      const k = clubKit(p.team);
      const [jersey, trim, pants] = cols || [k.jersey, k.trim, k.pants];
      const match = cur.jersey === jersey && cur.trim === trim;
      addBtn('lk-pal-' + i, 62 + i * 160, 672, 148, 54, name, () => applyLook({ jersey, trim, pants }), { pressed: match, fontSize: 19 });
    });

    // Scale tweaks + Quick shortcuts to R-Stick 8-Way Pitch Wheel & Pitch Lineage Tree
    drawText('체격 비율: ' + Math.round((cur.buildScale || 1) * 100) + '%', 62, 774, 19, '#c7ddd2');
    addBtn('lk-bs-m', 256, 744, 70, 48, '−', () => applyLook({ buildScale: Math.max(0.92, +(cur.buildScale - 0.03).toFixed(2)) }));
    addBtn('lk-bs-p', 336, 744, 70, 48, '+', () => applyLook({ buildScale: Math.min(1.10, +(cur.buildScale + 0.03).toFixed(2)) }));
    if (c?.pro) {
      addBtn('lk-pitch-wheel', 426, 744, 218, 48, '구종 8슬롯 (R스틱)', () => {
        tab = 'training'; trainingPage = 1; activeStationId = 'pc_desk'; deviceMode = true; dirty = true;
      }, { primary: true, fontSize: 18 });
      addBtn('lk-pitch-tree', 656, 744, 216, 48, '변화구 트리 · 훈련', () => {
        tab = 'training'; trainingPage = 2; activeStationId = 'pc_desk'; deviceMode = true; dirty = true;
      }, { fontSize: 18 });
    }

    // Right column: 3D Stand Controls & Player Card
    const curHands = app.getHands?.() || p.career.hands || { batHand: settings.batHand || 'right', throwHand: settings.throwHand || 'right' };
    drawCard(916, 128, 488, 698);
    drawText('3D 라커 스탠드 조작', 942, 168, 23, '#ffc253');
    drawText('#' + p.player.number + '  ' + p.player.name, 942, 212, 28, '#ffffff');
    drawText(clubLabel(p.team) + ' · ' + handsLabel(curHands), 942, 242, 18, '#bfd6ca', false);

    addBtn('lk-throw-hand', 942, 256, 210, 44, '투수: ' + (curHands.throwHand === 'left' ? '좌완 (왼손)' : '우완 (오른손)'), () => {
      const next = curHands.throwHand === 'left' ? 'right' : 'left';
      app.setHands?.({ throwHand: next });
      refreshDiegeticDisplays(app.profile().career);
      toast('투수 투구 손을 [' + (next === 'left' ? '좌완' : '우완') + ']으로 변경했습니다.');
      dirty = true;
    }, { pressed: curHands.throwHand === 'left', fontSize: 18 });
    addBtn('lk-bat-hand', 1168, 256, 210, 44, '타자: ' + (curHands.batHand === 'left' ? '좌타 (왼손)' : '우타 (오른손)'), () => {
      const next = curHands.batHand === 'left' ? 'right' : 'left';
      app.setHands?.({ batHand: next });
      refreshDiegeticDisplays(app.profile().career);
      toast('타자 타석을 [' + (next === 'left' ? '좌타' : '우타') + ']로 변경했습니다.');
      dirty = true;
    }, { pressed: curHands.batHand === 'left', fontSize: 18 });

    addBtn('lk-rot-l', 942, 312, 210, 50, '◀ 왼쪽 회전', () => { avatarYaw -= 0.48; dirty = true; }, { fontSize: 19 });
    addBtn('lk-rot-r', 1168, 312, 210, 50, '오른쪽 회전 ▶', () => { avatarYaw += 0.48; dirty = true; }, { fontSize: 19 });
    addBtn('lk-cap', 942, 374, 436, 48, '모자 착용: ' + (avatarCap ? '착용 중' : '벗음 (헤어 확인)'), () => { avatarCap = !avatarCap; syncPreviewPlayer(true); dirty = true; }, { pressed: avatarCap, fontSize: 19 });

    drawText('3D 포즈 미리보기', 942, 454, 19, '#a7c6ba');
    [['idle', '기본 대기'], ['bat', '타격 자세'], ['pitch', '투구 폼']].forEach(([id, label], i) => {
      addBtn('lk-pose-' + id, 942 + i * 148, 466, 138, 48, label, () => { avatarPose = id; dirty = true; }, { pressed: avatarPose === id, fontSize: 18 });
    });

    // Ability Bars
    drawText('선수 능력치 요약', 942, 554, 21, '#ffd98f');
    const g = grades(p.player, p.career);
    statLabels.forEach((label, i) => {
      const y = 590 + i * 44;
      drawText(label, 942, y, 19, '#d0e2d8');
      drawMeter(1042, y - 14, 260, 12, g[i] / 100, '#85ccb8');
      drawText(String(g[i]), 1320, y, 20, '#ffc253');
    });
  }

  function drawTrainingTab(c) {
    const p = c.pro, meta = ensureMeta(c), f = upcoming(c)[0], locked = !!c.game;
    const player = proPlayer(c), skill = grades(player, c), ctrl = seasonControls(c, player);
    const arsenal = ensureArsenal(c);
    const filledSlots = arsenal.slots.filter(Boolean).length;
    const learnInfo = arsenal.learning ? PITCH_CATALOG[arsenal.learning] : null;
    const learnXpCur = arsenal.learning ? Math.round(arsenal.learnXp[arsenal.learning] || 0) : 0;

    const trPages=['주간 계획','구종 배치  '+filledSlots+'/8',learnInfo?'습득 · '+learnInfo.shortName:'구종 습득','성장 · 코치와 시설'];
    trPages.forEach((label,i)=>{
      addBtn('tr-pg-'+i,36+i*344,131,336,46,label,()=>{
        trainingPage=i;dirty=true;
      },{pressed:trainingPage===i,fontSize:20});
    });

    if (trainingPage === 1) {
      // === PAGE 1: 8-WAY RADIAL PITCH WHEEL (R-STICK SLOT ALLOCATOR) ===
      drawCard(36, 182, 656, 652, true);
      drawText('오른쪽 스틱 · 8방향 구종 배치', 58, 222, 23, '#ffc253');
      drawText('오른쪽 스틱으로 구종을 고른 뒤 던지는 손의 트리거로 공을 쥐세요.', 58, 250, 17, '#b5d4c8', false);

      const cx = 364, cy = 524, dialR = 202;
      // Compass rings & spokes
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 210, 118, 0.34)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(cx, cy, dialR, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(148, 197, 189, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, 88, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const ang = (VR_DIR_ANGLES[i] - 90) * Math.PI / 180;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * 62, cy + Math.sin(ang) * 62);
        ctx.lineTo(cx + Math.cos(ang) * (dialR - 36), cy + Math.sin(ang) * (dialR - 36));
        ctx.stroke();
      }
      // Non-selectable Center Hub (direction guide — no center fastball)
      ctx.fillStyle = '#102c32';
      ctx.beginPath(); ctx.arc(cx, cy, 58, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255, 194, 83, 0.52)'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 22px "Malgun Gothic", "Noto Sans KR", sans-serif';
      ctx.fillStyle = '#fff6d8';
      ctx.fillText('R스틱', cx, cy - 11);
      ctx.font = '600 15px "Malgun Gothic", "Noto Sans KR", sans-serif';
      ctx.fillStyle = '#9fe7c8';
      ctx.fillText('트리거로 고정', cx, cy + 17);
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      ctx.restore();

      // 8 Interactive Direction Buttons around the Wheel
      for (let i = 0; i < 8; i++) {
        const ang = (VR_DIR_ANGLES[i] - 90) * Math.PI / 180;
        const id = arsenal.slots[i];
        const info = id ? PITCH_CATALOG[id] : null;
        const [dName, dArrow] = VR_DIR_LABELS[i];
        const bw = 132, bh = 66;
        const bx = Math.round(cx + Math.cos(ang) * dialR - bw / 2);
        const by = Math.round(cy + Math.sin(ang) * dialR - bh / 2);
        addBtn('tr-wheel-dir-' + i, bx, by, bw, bh, `${dArrow} ${info ? info.shortName : '빈 슬롯'}`, () => {
          vrWheelDirIdx = i;
          dirty = true;
        }, {
          pressed: vrWheelDirIdx === i,
          accent: info ? info.color : null,
          sub: `${i + 1}번 · ${dName}쪽`,
          fontSize: 17
        });
      }

      // Right Card: Selected Slot Inspector & Learned Pitch Picker
      drawCard(708, 182, 696, 652, false);
      const curId = arsenal.slots[vrWheelDirIdx];
      const curInfo = curId ? PITCH_CATALOG[curId] : null;
      const filledCount = arsenal.slots.filter(Boolean).length;
      const [selName, selArrow] = VR_DIR_LABELS[vrWheelDirIdx];
      drawText(`${selArrow} ${vrWheelDirIdx+1}번 · ${selName}쪽 · ${curInfo ? curInfo.name : '비어 있음'}`, 732, 224, 23, '#ffc253', true, 648);
      if (curInfo) {
        drawText(`${curInfo.mph} mph · ${curInfo.breakLabel} · 체력 소모 ${curInfo.staminaCost.toFixed(2)} · ${strainBadgeText(curInfo)}`, 732, 256, 18, strainBadgeColor(curInfo), true, 648);
        drawText(curInfo.desc, 732, 284, 16, '#cde2d8', false, 648);
      } else {
        drawText('아래 습득 완료 구종을 눌러 이 R스틱 방향 슬롯에 배치하세요.', 732, 258, 18, '#b5d4c8', false, 648);
        drawText('좌완과 우완 모두 오른쪽 스틱으로 구종을 고르고 왼쪽 스틱으로 견제합니다.', 732, 284, 16, '#90b6a8', false, 648);
      }

      const columns=arsenal.learned.length>12?3:2, stride=columns===3?218:328;
      drawText('보유 구종 '+arsenal.learned.length+'종  ·  '+(locked?'경기 종료 후 변경 가능':'방향을 고른 뒤 구종을 선택하세요'), 732, 326, 19, '#ffd98f');
      arsenal.learned.forEach((id, idx) => {
        const info = PITCH_CATALOG[id];
        const slotAt = arsenal.slots.indexOf(id);
        const col=idx%columns,row=Math.floor(idx/columns);
        const bx=732+col*stride,by=342+row*68;
        const swapping=slotAt>=0&&slotAt!==vrWheelDirIdx&&!!curInfo;
        const subTxt=slotAt===vrWheelDirIdx?'현재 배치'
          :slotAt>=0?(slotAt+1)+(swapping?'번과 교환':'번에서 이동')
          :info.mph+' mph · '+strainBadgeText(info);
        const notice=swapping
          ?(slotAt+1)+'번과 '+(vrWheelDirIdx+1)+'번 구종을 맞바꿨습니다.'
          :(vrWheelDirIdx+1)+'번에 '+info.name+' 배치';
        addBtn('tr-wheel-pick-' + id, bx, by, stride-10, 60, info.name, () => {
          mutateCareer(c2 => assignWheelSlot(c2, vrWheelDirIdx, id), notice);
        }, { disabled: locked, pressed: slotAt === vrWheelDirIdx, accent: info.color, sub: subTxt, fontSize: 18 });
      });

      addBtn('tr-wheel-clear', 732, 766, 260, 50, '선택 슬롯 비우기', () => {
        mutateCareer(c2 => assignWheelSlot(c2, vrWheelDirIdx, null), `${selName}쪽 슬롯을 비웠습니다.`);
      }, { disabled: locked || !curId || filledCount <= 1, fontSize: 18 });
      addBtn('tr-wheel-to-tree', 1008, 766, 372, 50, '새 구종 배우기 →', () => {
        trainingPage = 2;
        dirty = true;
      }, { primary: true, fontSize: 18 });
      return;
    }

    if (trainingPage === 2) {
      // === PAGE 2: 17-PITCH LINEAGE TREE & PITCH TRAINING TARGET ===
      drawCard(36, 182, 1368, 86, true);
      const pitchTrainDays = p.week.filter(t => t === 6).length;
      const breakTrainDays = p.week.filter(t => t === 4).length;
      if (learnInfo) {
        const req = learnInfo.learnXp;
        const pct = Math.min(100, Math.round(learnXpCur / Math.max(1, req) * 100));
        drawText(`습득 중 · ${learnInfo.name}  ${learnInfo.mph} mph · ${strainBadgeText(learnInfo)}`,  58, 214, 21, '#ffd573', true, 760);
        drawText(`${learnXpCur} / ${req} XP (${pct}%) · 주간 루틴: 구종훈련 ${pitchTrainDays}일 / 변화구 ${breakTrainDays}일`, 58, 240, 17, '#c7e3d7', false, 760);
        drawMeter(58, 248, 760, 10, learnXpCur / Math.max(1, req), learnInfo.color || '#7ec5b4');
      } else {
        drawText('아래 4개 계통 트리에서 배울 변화구를 선택하세요!', 58, 216, 21, '#ffd573');
        drawText(`목표 구종을 고른 뒤 주간 훈련에 [구종 훈련(100%)] · [변화구(35%)]를 넣으면 훈련치가 쌓여 습득됩니다. (현재 구종 ${pitchTrainDays}일 / 변화구 ${breakTrainDays}일)`, 58, 246, 17, '#c7e3d7', false, 880);
      }
      if(learnInfo)addBtn('tr-tree-plan',834,198,184,54,'주 2회 배정',()=>{
        if(mutateCareer(save=>applyRoutine(save,'learn'),'주 2회 구종 훈련을 배정했습니다.'))trainingPage=0;
      },{disabled:locked,primary:true,fontSize:19});
      addBtn('tr-tree-to-wk', 1030, 198, 150, 54, '주간 계획', () => { trainingPage = 0; dirty = true; }, { fontSize: 18 });
      addBtn('tr-tree-to-wheel', 1192, 198, 192, 54, '구종 배치 →', () => { trainingPage = 1; dirty = true; }, { primary: !learnInfo, fontSize: 18 });

      // 4 Branch Columns (fastball, breaking, offspeed, trick) — ALL 17 Pitches visible cleanly!
      PITCH_BRANCHES.forEach((br, colIdx) => {
        const colX = 36 + colIdx * 345;
        drawCard(colX, 280, 333, 554, false);
        drawText(br.name, colX + 16, 312, 20, '#ffc253');
        const items = Object.values(PITCH_CATALOG).filter(it => it.branch === br.id).sort((a, b) => a.tier - b.tier);
        items.forEach((info, rowIdx) => {
          const y = 326 + rowIdx * 98;
          const owned = arsenal.learned.includes(info.id);
          const learning = arsenal.learning === info.id;
          const open = canLearnPitch(c, info.id);
          const xp = Math.round(arsenal.learnXp[info.id] || 0);
          const pct = info.learnXp ? Math.min(100, Math.round(xp / info.learnXp * 100)) : 100;

          if (open && !learning) {
            addBtn('tr-learn-' + info.id, colX + 12, y, 309, 88, `${info.name}  (${info.mph}mph)`, () => {
              mutateCareer(c2 => setLearningPitch(c2, info.id), `새 훈련 목표 · ${info.name}`);
            }, {
              disabled: locked,
              accent: info.color,
              sub: `선택 · ${xp}/${info.learnXp} XP · ${strainBadgeText(info)}`,
              fontSize: 17
            });
          } else {
            ctx.save();
            roundRect(ctx, colX + 12, y, 309, 88, 8);
            ctx.fillStyle = learning ? '#204948' : owned ? '#14383b' : '#0c2126';
            ctx.fill();
            ctx.strokeStyle = learning ? '#ffd369' : owned ? info.color : 'rgba(140,175,168,0.22)';
            ctx.lineWidth = learning ? 2.5 : 1.5;
            ctx.stroke();
            ctx.fillStyle = owned || learning ? info.color : '#4b6b66';
            ctx.fillRect(colX + 12, y + 8, 5, 72);
            ctx.restore();
            drawText(`${info.name} (${info.mph}mph)`, colX + 26, y + 28, 17, owned || learning ? '#ffffff' : '#7f9e96', true, 286);
            drawText(`${info.breakLabel} · ${strainBadgeText(info)}`, colX + 26, y + 50, 14, owned || learning ? strainBadgeColor(info) : '#6d8a84', false, 286);
            if (owned) {
              drawText(info.id === 'fast' ? '★ 기본 구종 (8슬롯 배치 가능)' : '✓ 습득 완료 (8슬롯 배치 가능)', colX + 26, y + 74, 15, '#8bf0bc', true, 286);
            } else if (learning) {
              drawText(`● 훈련 중 · ${xp}/${info.learnXp} XP (${pct}%)`, colX + 26, y + 70, 15, '#ffd876', true, 286);
              drawMeter(colX + 26, y + 77, 282, 6, xp / Math.max(1, info.learnXp), info.color);
            } else {
              const missing = info.prereq.filter(req => !arsenal.learned.includes(req)).map(req => PITCH_CATALOG[req]?.shortName || req);
              drawText('🔒 선행: ' + missing.join(', '), colX + 26, y + 74, 14, '#8aa59d', false, 286);
            }
          }
        });

        // Fill open bottom space of Column 4 (trick branch has 2 pitches) with live 5 pitching sub-stats!
        if (colIdx === 3) {
          ensureProgression(c, player.stats);
          drawText('내 투구 세부 능력치', colX + 16, 558, 19, '#7ee6cf');
          SUB_STAT_KEYS.slice(5).forEach((key, si) => {
            const sy = 586 + si * 48;
            const lv = p.stats10[key], xp = p.statXp[key] || 0, need = xpForNextStat(lv);
            drawText(SUB_STAT_META[key].name, colX + 16, sy, 17, '#e6f0ea');
            drawText(`${lv}  (${lv >= 96 ? 'MAX' : Math.floor(xp) + '/' + Math.ceil(need) + ' XP'})`, colX + 124, sy, 16, '#ffd268', true, 195);
            drawMeter(colX + 16, sy + 8, 300, 8, lv >= 96 ? 1 : xp / need, '#7ec5b4');
          });
        }
      });
      return;
    }

    const summary=progressionSummary(c),stage=developmentStage(summary.ovr),readings=referenceReadings(summary.stats);
    drawCard(36,182,760,652,true);
    if(trainingPage===0){
      const advice=trainingAdvice(c),plan=routineKey(p),week=forecastWeek(c),first=week.days[0];
      const dayIndex=selectedTrainingDay??first.weekday;
      const action=(id,msg)=>mutateCareer(save=>applyRoutine(save,id),msg);
      drawText('주간 계획',60,225,26,'#ffcf78');
      drawText('피로 '+Math.round(p.arm)+'/100   ·   훈련 효율 ×'+trainingQuality(p).toFixed(2),438,224,20,p.arm>=48?'#ffac7d':'#bedaca',true,328);
      addBtn('tr-recommend',60,244,218,60,'추천 적용 · '+routineNames[advice.id],()=>{
        action('coach',advice.reason);
      },{disabled:locked,fontSize:20,accent:'#ffd377'});
      drawText(advice.reason,296,280,18,'#c4ded2',false,476);
      Object.entries(routineNames).forEach(([id,label],i)=>{
        const pick=id==='learn'&&!learnInfo;
        addBtn('tr-plan-'+id,60+i*144,322,136,54,pick?'구종 선택 ›':label,()=>{
          if(pick){trainingPage=2;dirty=true;return;}
          action(id,label+' 계획을 적용했습니다.');
        },{disabled:locked,pressed:!pick&&plan===id,fontSize:19});
      });
      week.days.forEach((day,i)=>{
        const d=day.weekday;
        addBtn('tr-wk-'+d,60+i*103,396,95,78,WEEKDAYS[d],()=>{
          selectedTrainingDay=d;dirty=true;
        },{pressed:d===dayIndex,sub:trainingNames[p.week[d]],fontSize:23});
      });
      drawText(WEEKDAYS[dayIndex]+'요일 배정',60,519,22,'#ffdb8f');
      trainingNames.forEach((name,id)=>{
        addBtn('tr-task-'+id,60+(id%4)*180,536+Math.floor(id/4)*60,170,52,name,()=>{
          mutateCareer(save=>setWorkout(save,dayIndex,id),WEEKDAYS[dayIndex]+'요일 · '+name);
        },{disabled:locked,pressed:p.week[dayIndex]===id,fontSize:19});
      });
      const tools=[['save','내 계획 저장','계획을 저장했습니다.'],['load','불러오기','계획을 불러왔습니다.',!p.savedRoutine],['undo','되돌리기','전 계획을 복원했습니다.',!p.previousRoutine]];
      tools.forEach(([id,label,msg,off],i)=>addBtn('tr-'+id,60+i*180,673,170,52,label,()=>action(id,msg),{fontSize:19,disabled:locked||!!off}));
      addBtn('tr-autoRest',600,673,170,52,'자동 회복 '+(p.autoRest?'켜짐':'꺼짐'),()=>action('autoRest',p.autoRest?'배정한 훈련을 그대로 진행합니다.':'피로 48부터 그날은 회복합니다.'),{disabled:locked,pressed:!!p.autoRest,fontSize:18});
      const available=trainingDay(c)!=null;
      addBtn('tr-run',60,747,710,62,available?dayLabel(first.day)+'   '+trainingNames[first.task]+' 진행':locked?'경기 진행 중':'다음 일정까지 훈련 완료',()=>{
        selectedTrainingDay=null;mutateCareer(trainNext,'오늘 훈련을 마쳤습니다.');
      },{primary:available,disabled:!available,fontSize:23});
      drawCard(816,182,588,652);
      drawText(stage.title+'   OVR '+summary.ovr.toFixed(1),842,233,30,'#ffd378',true,320);
      drawText(stage.next+'  '+stage.goal,1167,232,19,'#c0d9ce',true,206);
      drawMeter(842,255,534,10,stage.pct,'#72e3c9');
      drawText('동일한 동작으로 측정한 기준 기록',842,309,20,'#a7d3c8');
      [['fastball','포심','km/h',1],['exit','타구 속도','km/h',1],['sprint','1루 도달','초',2]].forEach(([key,title,unit,precision],i)=>{
        const y=355+i*52,d=readings[key]-ROOKIE_READINGS[key];
        drawText(title,842,y,22,'#f3f6e9');
        drawText(readings[key].toFixed(precision)+' '+unit,994,y,23,'#ffffff');
        drawText('입단 대비 '+(d>0?'+':'')+d.toFixed(precision),1194,y,18,'#9be0c5',false,180);
      });
      drawText('7일 훈련 예상   OVR +'+week.growth.delta.toFixed(2),842,531,23,'#ffd98c');
      drawText(week.growth.changes.map(v=>SUB_STAT_META[v.key].name+' +'+v.gain.toFixed(2)).join('    '),842,573,20,'#dbebdf',true,530);
      drawText('경기 결과와 등판 피로는 제외한 예상치입니다.',842,610,18,'#b6ccbf');
      drawText(first.rest?'피로 누적으로 오늘은 회복합니다.':p.autoRest?'어깨 피로 48부터 해당일만 회복합니다.':'요일별 배정대로 진행합니다.',842,672,20,'#9be7d3',true,530);
      drawText('출전하면 경기일까지 자동으로 훈련합니다.',842,710,19,'#dbeadf');
      if(p.lastTraining){
        const t=p.lastTraining,top=t.progress?.changes[0];
        drawText(dayLabel(t.day)+'  '+trainingNames[t.task]+'  ·  '+(t.learned?PITCH_CATALOG[t.learned].name+' 습득':top?SUB_STAT_META[top.key].name+' +'+top.gain.toFixed(2):'완료'),842,784,19,'#ffdc99',true,532);
      }
      return;
    }
    drawText(stage.title+'   OVR '+summary.ovr.toFixed(1),60,231,29,'#ffd481');
    drawText(stage.next+'  '+stage.goal,590,230,21,'#9ee0c9',true,183);
    drawMeter(60,254,710,10,stage.pct,'#8fdfc4');
    SUB_STAT_KEYS.forEach((key,i)=>{
      const x=60+Math.floor(i/5)*360,y=324+i%5*79;
      const lv=p.stats10[key],xp=p.statXp[key],need=xpForNextStat(lv);
      drawText(SUB_STAT_META[key].name,x,y,22,'#ebf5ee');
      drawText(lv+'',x+143,y,25,'#ffdf98');
      drawText(lv>=96?'최고':Math.floor(xp)+' / '+Math.ceil(need)+' XP',x+198,y,18,'#a8c9c0',false,133);
      drawMeter(x,y+17,326,7,lv>=96?1:xp/need,'#71d7bd');
    });
    drawText('배합 예측 '+Math.round(ctrl.readChance*100)+'%   ·   득점권 타격 여유 +'+(ctrl.clutchBoost*100).toFixed(1)+'%',60,726,21,'#c4e4ce');
    if(p.seen.roadtalk&&!p.seen.roadreply){
      for(const [i,id] of ['rest','video'].entries())addBtn('tr-st-'+id,60+i*362,750,348,58,i?'원정 영상 분석':'원정 휴식',()=>mutateCareer(save=>roadMeeting(save,id),'원정 일정을 반영했습니다.'),{disabled:locked,fontSize:19});
    }else drawText('감독 신뢰 '+Math.floor(meta.trust)+'   ·   '+duties[p.duty]+'   ·   어깨 피로 '+Math.round(p.arm),60,782,21,'#c9d6d0');

    drawCard(816, 182, 588, 652);
    drawText('코칭 · 시설 투자 (보유금 ' + money(p.cash) + ')', 842, 220, 22, '#ffc253');
    Object.entries(facilities).forEach(([id, levels],i) => {
      const lv = p[id], nxt = levels[lv + 1];
      const x=842+i*272;
      drawText(levels[lv][0], x, 254, 19, '#ffffff', true, 252);
      if (nxt) {
        const canBuy = !locked && p.cash >= nxt[1];
        if (canBuy) {
          addBtn('tr-buy-' + id, x, 266, 258, 58, nxt[0] + ' 투자', () => {
            mutateCareer(c => buyUpgrade(c, id), nxt[0] + ' 투자를 완료했습니다!');
          }, { primary: false, fontSize: 18, sub: money(nxt[1])+' · 효율 ×'+trainingQuality({ ...p, [id]: lv + 1 }).toFixed(2) });
        } else {
          drawText('다음 단계: ' + nxt[0], x, 286, 17, '#a4c6ba', true, 254);
          drawText(money(nxt[1]) + ' 필요 · 효율 ×' + trainingQuality({ ...p, [id]: lv + 1 }).toFixed(2), x, 310, 15, '#87ab9f', false, 254);
        }
      } else {
        drawText('최고 등급', x, 294, 18, '#8bf0bc');
      }
    });

    drawText('특수능력', 842, 358, 21, '#ffd98f');
    drawText('타격', 842, 384, 17, '#a6c8bc');
    drawText('투구', 1114, 384, 17, '#a6c8bc');
    perkSummaryList(c).forEach((perk, i) => {
      const x = i<6 ? 842 : 1114, y = 412 + i%6*31;
      drawText(perk.name, x, y, 17, perk.level?'#f1ead7':'#aac3b9', true, 135);
      drawText(perk.level + '단계 · ' + (perk.nextXp?perk.xp+'/'+perk.nextXp:'최고'), x+139, y, 17, '#b8d8cc', false, 121);
      drawMeter(x, y+5, 254, 3, perk.nextXp ? perk.xp/perk.nextXp : 1, '#7ec5b4');
    });
    drawText('시즌 목표',842,608,21,'#ffd98f');
    meta.goals.slice(0,4).forEach((goal,i)=>{
      const y=650+i*46;
      drawText(goal.title,842,y,18,'#d6eae1',true,370);
      drawText(goal.done?'달성':Math.floor(goal.progress)+' / '+goal.target,1222,y,18,'#ffe3a8',true,155);
      drawMeter(842,y+8,534,4,Math.min(1,goal.progress/Math.max(1,goal.target)),'#7ec5b4');
    });
  }

  function drawMediaTab(c) {
    const p = c.pro, meta = ensureMeta(c), tier = fameTier(meta.fame), center = clubhouseActionCenter(c);
    const unclaimed = Math.round((meta.merch.unclaimed || 0) + (meta.sponsors.unclaimed || 0));

    // Top 4 KPI boxes
    const kpis = [
      ['지명도 등급', tier.name, '지명도 ' + Math.round(meta.fame) + '/100'],
      ['누적 팬 수', meta.fans.toLocaleString('ko-KR') + '명', '수요 ×' + tier.demand.toFixed(2)],
      ['누적 굿즈 수익', money(meta.merch.totalRevenue), '총 ' + meta.merch.totalSales.toLocaleString('ko-KR') + '개 판매'],
      ['미수령 인센티브', money(unclaimed), '굿즈+스폰서 정산 대기']
    ];
    kpis.forEach(([l, v, s], i) => {
      drawCard(36 + i * 346, 128, 330, 108, i === 3 && unclaimed > 0);
      drawText(l, 56 + i * 346, 158, 17, '#a7c6ba');
      drawText(v, 56 + i * 346, 194, 28, i === 3 && unclaimed > 0 ? '#ffc253' : '#ffffff', true, 290);
      drawText(s, 56 + i * 346, 222, 16, '#9fc0b3', false, 290);
    });

    // Left: Merch & ONLY Signable / Active Sponsors (Zero un-signable trap buttons!)
    drawCard(36, 252, 660, 574);
    drawText('내 굿즈 판매 현황 & 로열티 정산', 60, 294, 23, '#ffc253');
    [['유니폼 저지', meta.merch.jersey], ['사인 배트', meta.merch.bat], ['시그니처 글러브', meta.merch.glove], ['응원 타월', meta.merch.towel]].forEach(([label, cnt], i) => {
      const col = i % 2, rw = Math.floor(i / 2);
      drawText(label + ': ' + (cnt || 0).toLocaleString('ko-KR') + '개', 60 + col * 310, 336 + rw * 36, 19, '#dceae1');
    });
    if (unclaimed > 0 && !c.game) {
      addBtn('md-claim', 60, 404, 612, 56, money(unclaimed) + ' 인센티브 계좌로 정산 받기', () => {
        let paid = null;
        mutateCareer(c2 => { paid = claimIncentives(c2); return paid?.ok; });
        if (paid?.ok) toast(money(paid.amount) + ' 인센티브를 정산받았습니다!');
      }, { primary: true, fontSize: 21 });
    } else {
      drawText('현재 수령 대기 중인 인센티브가 없습니다.', 60, 438, 19, '#9abfb2', false);
    }

    drawText('스폰서 계약 (체결 가능 · 계약 중)', 60, 496, 22, '#ffd98f');
    let sy = 516;
    const activeSps = SPONSOR_CATALOG.filter(sp => meta.sponsors.active.includes(sp.id));
    for (const sp of center.signableSponsors.slice(0, 3)) {
      drawText('★ ' + sp.name + ' · 즉시 계약 가능', 60, sy + 22, 19, '#ffe28a');
      drawText('로열티 +' + Math.round(sp.royaltyBoost * 100) + '% · 계약금 ' + money(sp.signingBonus), 60, sy + 46, 16, '#cde4da', false);
      addBtn('md-sp-' + sp.id, 494, sy + 4, 178, 50, '계약 체결', () => {
        mutateCareer(c2 => signSponsor(c2, sp.id).ok, sp.name + ' 스폰서 계약 체결!');
      }, { primary: true, fontSize: 18 });
      sy += 66;
    }
    for (const sp of activeSps.slice(0, 3)) {
      if (sy > 720) break;
      drawText('✓ ' + sp.name + ' · 계약 중', 60, sy + 22, 19, '#8bf0bc');
      drawText('로열티 +' + Math.round(sp.royaltyBoost * 100) + '% 적용 중', 60, sy + 46, 16, '#aac4b8', false);
      sy += 60;
    }
    if (!center.signableSponsors.length && !activeSps.length) {
      drawText('현재 체결 가능한 스폰서 제안이 없습니다.', 60, sy + 24, 19, '#9abfb2', false);
      sy += 48;
    }
    if (center.lockedNextSponsor) {
      const lk = center.lockedNextSponsor;
      drawText(`다음 해금 목표: ${lk.name} (지명도 ${Math.round(lk.curFame)}/${lk.needFame} · 팬 ${lk.curFans.toLocaleString('ko-KR')}/${lk.needFans.toLocaleString('ko-KR')})`, 60, 804, 16, '#93b9ad', false, 612);
    }

    // Right: Sports Newspaper with LIVE Custom Player Sports Photo!
    drawCard(716, 252, 688, 574, true);
    drawText('하버 스포츠 데일리 · 내 선수 보도사진 뉴스', 740, 290, 22, '#ffc253');
    const news = meta.news || [];
    if (news.length) {
      newsPage = Math.max(0, Math.min(news.length - 1, newsPage));
      const item = news[newsPage];
      const isFresh = freshNewsIds.has(item.id);
      const photoCv = getClubhouseNewsPhoto(item, c);
      if (photoCv) {
        ctx.drawImage(photoCv, 740, 304, 416, 234);
        ctx.strokeStyle = isFresh ? '#ffd268' : 'rgba(255, 210, 104, 0.55)'; ctx.lineWidth = isFresh ? 3 : 2; ctx.strokeRect(740, 304, 416, 234);
        if (isFresh) {
          ctx.fillStyle = '#ff6b7a';
          ctx.fillRect(750, 314, 62, 26);
          drawText('NEW', 762, 333, 15, '#ffffff');
        }
      }
      drawText('[' + item.tag + '] · ' + dayLabel(item.day), 1172, 330, 17, '#ffd98f', true, 212);
      drawText(item.reporter + ' 기자 (' + (newsPage + 1) + '/' + news.length + ')', 1172, 358, 16, '#b7d4c8', false, 212);
      addBtn('md-n-prev', 1172, 396, 206, 48, '◀ 최신 기사', () => { newsPage = Math.max(0, newsPage - 1); dirty = true; }, { disabled: newsPage === 0, fontSize: 18 });
      addBtn('md-n-next', 1172, 456, 206, 48, '이전 기사 ▶', () => { newsPage = Math.min(news.length - 1, newsPage + 1); dirty = true; }, { disabled: newsPage >= news.length - 1, fontSize: 18 });

      ctx.font = 'bold 24px ' + UI_FONT;
      const hLines = wrapLines(ctx, item.headline, 640, 2);
      hLines.forEach((ln, i) => drawText(ln, 740, 568 + i * 30, 24, '#ffffff', true, 640));
      ctx.font = '19px ' + UI_FONT;
      const bLines = wrapLines(ctx, item.lead + ' ' + item.body, 640, 3);
      bLines.forEach((ln, i) => drawText(ln, 740, 634 + i * 26, 19, '#d8e6dd', false, 640));

      (item.comments || []).slice(0, 2).forEach((cm, i) => {
        ctx.fillStyle = '#15383c';
        ctx.fillRect(740, 720 + i * 38, 640, 32);
        drawText('댓글 · ' + cm, 752, 742 + i * 38, 16, '#e2eee6', false, 618);
      });
    } else {
      drawText('첫 경기를 치르면 내 선수의 경기 보도사진과 기사가 실립니다.', 740, 360, 20, '#b5cdc0', false);
    }

    drawText('수상 트로피: ' + (meta.awards.length ? meta.awards.map(a => a.year + ' ' + a.title).slice(0, 3).join(' · ') : '아직 수상 기록 없음'), 740, 812, 17, '#ffdf9e', true, 640);
  }

  function drawContractTab(c) {
    const p=c.pro,choices=contractBoard(c),first=choices[0];
    if(first){
      const winter=first.winter,review=choices.find(o=>reviewOfferTeam===o.key);
      drawText(winter?'다음 시즌 협상':'트레이드 제안',46,169,29,'#ffd489');
      drawText(winter?'지난 시즌 성적 · 내년 3번 타자':'3번 타자 · 연봉 '+money(p.salary)+' 유지',326,167,21,'#d1e7db',false,562);
      drawText(windowText(first),952,167,23,'#ffd489',true,436);
      for(const [i,o] of choices.entries()){
        const x=36+462*i,r=o.race,chosen=o===review;
        drawCard(x,196,444,440,chosen);
        const label=(y,txt,size=21,color='#daece0',bold=true)=>drawText(txt,x+22,y,size,color,bold,400);
        label(235,o.current?winter?'재계약':'현재 구단':winter?'FA 이적':'이적 제안',19,chosen?'#ffc453':'#accec1');
        label(273,clubLabel(o.team),27,'#fff');
        label(308,r.division+' '+r.rank+'위 · '+raceLabel(r),21,'#94e9c4');
        label(337,r.wins+'승 '+r.losses+'패 · 득실 '+(r.diff>0?'+':'')+r.diff,19,'#c1d5ca',false);
        label(380,duties[o.duty]+' · '+turnLabel(o),21,'#fff');
        label(415,(winter?'연봉 ':o.remaining+'경기 잔여 급여 ')+money(o.pay),22,'#ffdc98');
        label(448,winter?'계약금 '+money(o.bonus):o.firstStart?'선발 예정 '+dayLabel(o.firstStart):'상황에 따라 불펜 등판',19,'#c1d5ca',false);
        label(490,o.stay?'현 계약 옵션':'계약 후 정규 시즌',18,'#accec1');
        label(521,optionText(o.term,o.stay),21,'#ffdc98');
        addBtn(o.stay?'ct-stay':'ct-of-'+o.team,x+20,548,404,66,chosen?'검토 중':o.stay?'잔류 검토':'제안 검토',()=>{
          reviewOfferTeam=chosen?null:o.key;dirty=true;
        },{pressed:chosen,fontSize:22});
      }
      drawCard(36,652,1368,174,!!review);
      if(review){
        drawText(clubLabel(review.team)+' · '+duties[review.duty]+' · '+(review.stay?'잔류':review.current?'재계약':'이적'),62,700,24,'#ffdb86');
        const notes=decisionNote(review,p).split('. ');
        notes.forEach((line,i)=>drawText(line+(i<notes.length-1?'.':''),62,745+34*i,21,'#e7f2ec',true,795));
        addBtn('ct-cancel',893,700,155,80,'취소',()=>{reviewOfferTeam=null;dirty=true;},{fontSize:21});
        addBtn('ct-confirm',1064,700,310,80,review.stay?'이번 시즌 잔류 확정':review.current?'재계약 확정':'이적 서명 확정',()=>{
          reviewOfferTeam=null;
          const ok=mutateCareer(save=>review.stay?declineTrades(save,review.key):acceptOffer(save,review.team,review.key),clubLabel(review.team)+(review.stay?' 잔류 확정':' 계약 완료'));
          if(ok)divisionIdx=Math.max(0,divisions.findIndex(d=>d.teams.includes(review.team)));
        },{primary:true,fontSize:23});
      }else{
        drawText(winter?'서명하면 다음 시즌이 시작됩니다.':'잔여 급여는 각 팀에 남은 경기 수에 따라 달라집니다.',64,713,23,'#e5efe6',true,948);
        drawText(p.contractTerm?'현재 옵션 · '+optionText(p.contractTerm,true):'등판 일정은 어깨 피로와 경기 상황에 따라 달라집니다.',64,761,21,'#bad3c8',false,956);
        addBtn('ct-schedule',1060,700,312,80,'경기 일정',()=>{tab='schedule';triggerTransition('tab');},{fontSize:21});
      }
      return;
    }
    drawCard(36,128,700,698,true);
    drawText(clubLabel(p.team)+' · '+duties[p.duty],62,178,26,'#ffd489');
    drawText('시즌 연봉 '+money(p.salary),62,225,23,'#ffffff');
    const lines=marketNote(c).split('. ');
    lines.forEach((line,i)=>drawText(line+(i<lines.length-1?'.':''),62,267+i*33,20,'#d5e5de',false,638));
    if(p.contractTerm){
      const t=p.contractTerm;
      drawText((p.world.post&&!t.paid?'미달성':'옵션')+' · '+optionText(t,true),62,355,22,'#9befcc');
      drawMeter(62,376,638,9,t.count/t.target,'#6bdfb3');
    }
    (p.transactions||[]).slice(0,3).forEach((t,i)=>{
      const move=t.from===t.to?t.to:t.from+' → '+t.to;
      drawText(t.year+'년 '+t.kind+'    '+move+'   ·   '+duties[t.duty],62,436+i*37,20,'#dfebe4',false,638);
    });
    addBtn('ct-schedule',62,545,302,64,'경기 일정으로',()=>{tab='schedule';triggerTransition('tab');},{primary:true,fontSize:21});

    // Save slots & New rookie
    drawText('선수 슬롯 관리', 62, 650, 21, '#ffd98f');
    const slots = proSlots();
    slots.slice(0, 3).forEach((s, i) => {
      addBtn('ct-sl-' + i, 62 + i * 218, 670, 206, 54, s.pro.name + ' (' + s.pro.team + ')', () => {
        app.switchRookie(s.pro.id);
        syncTrophies(app.profile().career);
        syncLockerThemeAndFrames(app.profile().career);
        syncPreviewPlayer(true);
        toast(s.pro.name + ' 슬롯을 불러왔습니다.');
      }, { pressed: s.pro.id === p.id, fontSize: 18 });
    });
    addBtn('ct-new-rookie', 62, 744, 290, 56, '새 신인 선수 등록하기', () => { tab = 'create'; syncPreviewPlayer(true); dirty = true; }, { fontSize: 20 });

    // Right: Ledger & Multi-season history
    drawCard(756, 128, 648, 698);
    drawText('수입 · 지출 장부 (보유금 ' + money(p.cash) + ')', 782, 174, 23, '#ffc253');
    p.ledger.slice(0, 7).forEach((l, i) => {
      drawText(dayLabel(l.day) + ' · ' + l.reason, 782, 222 + i * 38, 18, '#d0e2d8', false, 410);
      drawText((l.amount > 0 ? '+' : '−') + money(Math.abs(l.amount)), 1210, 222 + i * 38, 19, l.amount > 0 ? '#8bf0bc' : '#f29b82');
    });

    drawText('다시즌 커리어 연대기', 782, 520, 22, '#ffd98f');
    if (!p.history.length) {
      drawText('첫 시즌을 마치면 연도별 성적·우승·수상 기록이 누적됩니다.', 782, 562, 19, '#b3cbc0', false);
    } else {
      p.history.slice(0, 5).forEach((h, i) => {
        const y = 562 + i * 48;
        drawText(h.year + ' · ' + clubLabel(h.team) + ' (' + h.w + '승 ' + h.l + '패) · 우승 ' + h.champion, 782, y, 18, '#f4f0e0', true, 598);
        if (h.awards?.length) drawText('수상: ' + h.awards.map(a => a.title).join(' · '), 794, y + 22, 16, '#ffd985', false, 584);
      });
    }
  }

  function drawOpeningTab(c) {
    const sc = OPENING_SLIDES[openingScene];
    drawCard(36, 128, 1368, 698, true);
    const img = getStoryImage(sc.art);
    if (img) {
      ctx.save();
      roundRect(ctx, 56, 148, 1328, 390, 6);
      ctx.clip();
      const scale = Math.max(1328 / img.width, 390 / img.height);
      const sw = 1328 / scale, sh = 390 / scale;
      ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 56, 148, 1328, 390);
      const grad = ctx.createLinearGradient(0, 290, 0, 538);
      grad.addColorStop(0, 'rgba(7,25,30,0.08)');
      grad.addColorStop(1, 'rgba(7,25,30,0.92)');
      ctx.fillStyle = grad;
      ctx.fillRect(56, 148, 1328, 390);
      ctx.restore();
    }
    drawText('시즌 안내  ' + (openingScene + 1) + ' / ' + OPENING_SLIDES.length, 82, 464, 20, '#ffc253');
    drawText(sc.title, 82, 514, 40, '#ffffff');
    ctx.font = '22px Arial, "Malgun Gothic", sans-serif';
    wrapLines(ctx, sc.body, 1270, 3).forEach((ln, i) => drawText(ln, 82, 578 + i * 34, 22, '#e3eee7', false, 1270));
    drawText(sc.quote, 82, 692, 20, '#ffe3a8', true, 1270);


    addBtn('op-prev', 1050, 732, 140, 56, '이전', () => { openingScene = Math.max(0, openingScene - 1); dirty = true; }, { disabled: openingScene === 0, fontSize: 20 });
    addBtn('op-next', 1204, 732, 180, 56, openingScene === OPENING_SLIDES.length - 1 ? (c.pro ? '경기로' : '신인 등록') : '다음', () => {
      if (openingScene < OPENING_SLIDES.length - 1) {
        openingScene++;
        dirty = true;
      } else {
        tab = c.pro ? 'match' : 'create';
        syncPreviewPlayer();
        dirty = true;
      }
    }, { primary: true, fontSize: 20 });
  }

  function drawGripSettings() {
      const cal = app.getGripCalibration?.() || { mode: null, holding: false, hand: null };
      const calLabel = cal.mode === 'bat'
        ? (cal.holding ? '배트 고정됨! 컨트롤러를 원하는 그립으로 맞추고 트리거를 놓으세요' : '배트 그립 맞춤 중 · 타격 손 트리거를 누른 채 위치를 바꾸고 놓으면 확정')
        : cal.mode === 'glove'
        ? (cal.holding ? '글러브 고정됨! 컨트롤러를 원하는 각도로 맞추고 트리거를 놓으세요' : '글러브 그립 맞춤 중 · 글러브 손 트리거를 누른 채 위치를 바꾸고 놓으면 확정')
        : '배트나 글러브를 고르세요. 해당 손의 트리거를 쥐고 편한 자세로 옮긴 뒤 트리거를 놓으면 저장됩니다.';

      addBtn('st-cal-bat', 62, 242, 264, 52, cal.mode === 'bat' ? '● 배트 트리거 맞춤 중' : '배트 트리거 맞춤 시작', () => {
        app.setGripCalibration?.(cal.mode === 'bat' ? null : 'bat');
        toast(cal.mode === 'bat' ? '배트 그립 맞춤을 종료했습니다.' : '배트 손 트리거를 누른 채 위치를 바꾸고 놓아 확정하세요.');
        dirty = true;
      }, { pressed: cal.mode === 'bat', primary: cal.mode !== 'bat', fontSize: 19 });
      addBtn('st-cal-glove', 340, 242, 286, 52, cal.mode === 'glove' ? '● 글러브 트리거 맞춤 중' : '글러브 트리거 맞춤 시작', () => {
        app.setGripCalibration?.(cal.mode === 'glove' ? null : 'glove');
        toast(cal.mode === 'glove' ? '글러브 그립 맞춤을 종료했습니다.' : '글러브 손 트리거를 누른 채 각도·위치를 바꾸고 놓아 확정하세요.');
        dirty = true;
      }, { pressed: cal.mode === 'glove', primary: cal.mode !== 'glove', fontSize: 19 });
      addBtn('st-cal-stop', 640, 242, 166, 52, '맞춤 종료', () => {
        app.setGripCalibration?.(null);
        toast('그립 맞춤을 종료했습니다.');
        dirty = true;
      }, { disabled: !cal.mode, fontSize: 18 });
      addBtn('st-cal-rst-bat', 826, 242, 250, 52, '배트 기본값 복원', () => {
        app.resetGrip?.('bat');
        toast('배트 각도·위치를 기본값으로 복원했습니다.');
        dirty = true;
      }, { fontSize: 18 });
      addBtn('st-cal-rst-glove', 1090, 242, 284, 52, '글러브 기본값 복원', () => {
        app.resetGrip?.('glove');
        toast('글러브를 퀘스트2 기준 기본값으로 복원했습니다.');
        dirty = true;
      }, { fontSize: 18 });

      drawCard(62, 304, 1312, 46, !!cal.mode);
      drawText(calLabel, 82, 334, 18, cal.holding ? '#8ff2bf' : cal.mode ? '#ffd268' : '#b8d7cb', true, 1272);

      const drawGripColumn = (title, colX, rows) => {
        drawCard(colX, 362, 646, 444, false);
        drawText(title, colX + 20, 396, 21, '#ffc253');
        rows.forEach(([key, label, lo, hi, step, unit], idx) => {
          const y = 414 + idx * 62;
          const delta = unit === '°' ? 3 : 0.5;
          drawText(label, colX + 20, y + 32, 19, '#eef1e6');
          drawText(statValue(settings[key], unit), colX + 230, y + 32, 21, '#ffd268');
          addBtn('st-gm-' + key, colX + 372, y + 2, 120, 46, unit === '°' ? '−3°' : '−0.5', () => {
            settings[key] = +Math.max(lo, settings[key] - delta).toFixed(2);
            app.changed();
            dirty = true;
          }, { fontSize: 19 });
          addBtn('st-gp-' + key, colX + 506, y + 2, 120, 46, unit === '°' ? '+3°' : '+0.5', () => {
            settings[key] = +Math.min(hi, settings[key] + delta).toFixed(2);
            app.changed();
            dirty = true;
          }, { fontSize: 19 });
        });
      };

      const batRows = sliderGroups[0].rows.filter(r => ['batX', 'batY', 'batZ', 'batPosX', 'batPosY', 'batPosZ'].includes(r[0]));
      const gloveRows = sliderGroups[3].rows;
      drawGripColumn('배트 각도와 위치', 62, batRows);
      drawGripColumn('글러브 각도와 위치', 728, gloveRows);
  }

  function drawFullPinupModal(c) {
    const card = fullPinupModalId ? PINUP_BY_ID[fullPinupModalId] : null;
    if (!card) { fullPinupModalId = null; return false; }
    const meta = c?.pro ? ensureMeta(c) : null;
    const gal = meta?.gallery || null;
    const tierInfo = lockerTierFor(gal?.lockerLevel || 1);
    if (galSlotIdx >= tierInfo.slots) galSlotIdx = 0;
    const owned = !!(gal && gal.unlocked?.includes(card.id));
    const tm = TIER_META[card.tier] || TIER_META.N;

    buttons = [];
    ctx.fillStyle = 'rgba(5, 16, 20, 0.96)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = tm.color;
    ctx.fillRect(0, 0, W, 6);

    // Huge 3:2 full-resolution artwork stage (1020 x 680)
    const ix = 44, iy = 72, iw = 1020, ih = 680;
    ctx.save();
    roundRect(ctx, ix, iy, iw, ih, 10);
    ctx.fillStyle = '#071418';
    ctx.fill();
    ctx.clip();
    if (owned) {
      const im = getGalleryImage(card.fullUrl) || getGalleryImage(card.thumbUrl);
      if (im) ctx.drawImage(im, ix, iy, iw, ih);
      else drawText('고해상도 화보 불러오는 중…', ix + 360, iy + 345, 26, '#a8cbbd');
    } else {
      drawText('미해금 화보 · ' + card.hint, ix + 240, iy + 345, 26, tm.color);
    }
    ctx.restore();
    roundRect(ctx, ix, iy, iw, ih, 10);
    ctx.lineWidth = 3;
    ctx.strokeStyle = tm.color;
    ctx.stroke();

    // Right column: Info, Quote, Wall Mount & Close (x = 1088..1404)
    const rx = 1088, rw = 316;
    drawCard(rx, iy, rw, ih, true);
    drawText(`[${tm.label}]  #${String(card.no).padStart(3, '0')}`, rx + 20, iy + 46, 20, tm.color, true, rw - 40);
    drawText(card.heroineName, rx + 20, iy + 86, 30, '#ffffff', true, rw - 40);
    ctx.font = '700 22px ' + UI_FONT;
    wrapLines(ctx, card.title, rw - 40, 2).forEach((ln, i) => drawText(ln, rx + 20, iy + 124 + i * 30, 22, '#ffd985', true, rw - 40));

    ctx.font = '600 19px ' + UI_FONT;
    wrapLines(ctx, card.hint, rw - 40, 4).forEach((ln, i) => drawText(ln, rx + 20, iy + 210 + i * 30, 19, '#e9f3ec', false, rw - 40));

    if (owned && gal) {
      const ids=new Set(gal.unlocked);
      const filtered=filteredAlbum(ids,galleryNew,galHeroine,galTier,galOwnedOnly?'owned':'all');
      const sequence=photoSequence(filtered,ids,card.id);
      if(sequence){
        const move=id=>{
          showAlbumCard(id,true);
          fullPinupModalId=id;
          app.playUI?.('tab');
        };
        const n=sequence.number+' / '+sequence.total;
        addBtn('vr-photo-prev',rx+20,iy+287,90,54,'‹ 이전',()=>move(sequence.prev),{fontSize:20});
        drawText(n,rx+118,iy+322,19,'#ffdaa3',true,80);
        addBtn('vr-photo-next',rx+rw-110,iy+287,90,54,'다음 ›',()=>move(sequence.next),{fontSize:20});
      }
      const mounted=PINUP_BY_ID[gal.frames[galSlotIdx]];
      drawText(mounted?'전시 중  '+mounted.title:'비어 있는 액자',rx+20,iy+404,18,'#ffd98f',true,rw-40);
      addBtn('vr-mod-sprev', rx + 20, iy + 418, 62, 48, '◀', () => {
        galSlotIdx = (galSlotIdx - 1 + tierInfo.slots) % tierInfo.slots;
        dirty = true;
      }, { fontSize: 20 });
      drawCard(rx + 92, iy + 418, 132, 48);
      drawText('액자 #' + (galSlotIdx + 1), rx + 116, iy + 450, 21, '#fff3cf', true, 100);
      addBtn('vr-mod-snext', rx + 234, iy + 418, 62, 48, '▶', () => {
        galSlotIdx = (galSlotIdx + 1) % tierInfo.slots;
        dirty = true;
      }, { fontSize: 20 });

      const slotNow = gal.frames[galSlotIdx] === card.id;
      addBtn('vr-mod-mount', rx + 20, iy + 480, rw - 40, 56,
        '액자 #' + (galSlotIdx + 1) + (slotNow?' 비우기':gal.frames[galSlotIdx]?' 사진 교체':'에 걸기'),
        () => {
          mutateCareer(save=>setLockerFrame(save,galSlotIdx,slotNow?null:card.id),slotNow?'액자를 비웠습니다.':'사진을 걸었습니다.');
        },
        { primary: !slotNow, pressed: slotNow, fontSize: 19 }
      );
    }
    addBtn('vr-mod-close', rx + 20, iy + 610, rw - 40, 54, '닫기', () => {
      fullPinupModalId = null;
      app.playUI?.('back');
      dirty = true;
    }, { bg: '#3e272a', fontSize: 20 });

    // Footer bar inside modal
    ctx.fillStyle = '#0d262b';
    ctx.fillRect(0, H - 56, W, 56);
    if (noticeMsg && performance.now() < noticeUntil) {
      drawText('★ ' + noticeMsg, 36, H - 19, 22, '#ffd268', true, 1340);
    } else {
      drawText('왼손 스틱으로 벽면 액자 앞으로 이동할 수 있습니다.', 36, H - 19, 19, '#b5d4c8', false, 1360);
    }
    return true;
  }

  function redraw() {
    ctx.setTransform(UI_DPR, 0, 0, UI_DPR, 0, 0);
    buttons = [];
    const { career } = app.profile();
    const pro = career.pro;
    if (pro && panelOpen) {
      const message = app.consumeCatchballNotice?.();
      if (message) toast(message);
    }
    if (!pro && !['create', 'opening', 'settings'].includes(tab)) tab = 'create';

    if (fullPinupModalId && drawFullPinupModal(career)) {
      uiTex.needsUpdate = true;
      dirty = false;
      lastRedrawAt = performance.now();
      return;
    }

    // Background & Device-Native Top Chrome (Dedicated Device Screen vs Quick System Menu!)
    const chrome = deviceMode && activeStationId ? DEVICE_CHROME[activeStationId] : null;
    const accentHex = chrome?.accent || '#ffc253';
    panelFrame.material.color.set(accentHex);
    ctx.fillStyle = '#091d22';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, W, 9);

    if (chrome) {
      // Dedicated Device-Native Header — ZERO 10-tab legacy bar!
      drawText(chrome.name, 36, 48, 28, accentHex);
      drawText(chrome.sub, 36, 78, 17, '#b5d5c8', false, 880);
      if (pro) {
        const meta = ensureMeta(career), tier = fameTier(meta.fame);
        drawText(pro.world.year + ' · ' + pro.name + ' (' + clubLabel(pro.team) + ') · ' + tier.name + ' · ' + money(pro.cash), 36, 106, 17, '#d8ebe2', true, 900);
      }
      if (activeStationId === 'stats_board' && pro) {
        addBtn('dev-tab-stats', 760, 20, 108, 44, '순위·일정', () => { tab = 'schedule'; dirty = true; }, { pressed: tab === 'schedule', fontSize: 17 });
        addBtn('dev-tab-contract', 876, 20, 108, 44, '구단 계약', () => { tab = 'contract'; dirty = true; }, { pressed: tab === 'contract', fontSize: 17 });
      }
      addBtn('vr-top-close', 996, 20, 156, 44, '✕ 기기 닫기', () => { closePanel(); }, { bg: '#1c4a4e', fontSize: 18 });
      addBtn('vr-top-recenter', 1162, 20, 126, 44, '위치 재설정', () => { app.recenterVR?.(); toast('현재 방향과 위치를 새 정면으로 고정했습니다.'); }, { fontSize: 17 });
      addBtn('vr-top-exit', 1298, 20, 106, 44, 'VR 종료', () => app.exitVR?.(), { bg: '#4e2327', fontSize: 17 });
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(36, 118, W - 72, 2);
    } else {
      // Quick System Overview Menu (opened via Left Y menu button or rookie onboarding)
      drawText('NINTH INNING', 36, 48, 26, '#ffc253');
      if (pro) {
        const meta = ensureMeta(career), tier = fameTier(meta.fame);
        drawText(pro.world.year + ' · ' + pro.name + ' (' + clubLabel(pro.team) + ') · ' + tier.name + ' · ' + money(pro.cash), 462, 46, 19, '#d0e2d8', true, 518);
      } else {
        drawText('클럽하우스', 462, 46, 19, '#c6dbd0', true, 518);
      }
      addBtn('vr-top-close', 990, 15, 160, 44, '✕ 라커룸 보기', () => { closePanel(); }, { bg: '#1c4a4e', fontSize: 18 });
      addBtn('vr-top-recenter', 1160, 15, 128, 44, '위치 재설정', () => { app.recenterVR?.(); toast('현재 방향과 위치를 새 정면으로 고정했습니다.'); }, { fontSize: 18 });
      addBtn('vr-top-exit', 1298, 15, 106, 44, 'VR 종료', () => app.exitVR?.(), { bg: '#4e2327', fontSize: 18 });

      const tabs = pro ? NAV_TABS : ROOKIE_TABS;
      const stride = pro ? 153 : 459;
      tabs.forEach(([id, label], i) => {
        const cnt = !pro?0:id==='contract'?offers(career).length
          :id==='gallery'?career.pro.meta.gallery.recentUnlocks.length:0;
        const badge = cnt > 0 ? ` ●${cnt}` : '';
        addBtn('nav-' + id, 36 + i * stride, 68, stride - (pro ? 8 : 10), 50, label + badge, () => {
          if (tab !== id) triggerTransition('tab');
          tab = id;
          if (id === 'opening') openingScene = 0;
          if (id === 'media' && pro) {
            openMediaAtUnread(career);
          } else {
            freshNewsIds = new Set();
          }
          if (id==='gallery')markAlbum(career);
          syncPreviewPlayer();
          dirty = true;
        }, { pressed: tab === id, accent: cnt > 0 ? '#ff8e98' : null, fontSize: pro ? 17 : 21 });
      });
    }

    // Body Content
    if (tab === 'create') drawCreateScreen();
    else if (tab === 'match') drawMatchTab(career);
    else if (tab === 'schedule') drawScheduleTab(career);
    else if (tab === 'gallery') drawGalleryTab(career);
    else if (tab === 'locker') drawLockerTab(career);
    else if (tab === 'training') drawTrainingTab(career);
    else if (tab === 'media') drawMediaTab(career);
    else if (tab === 'contract') drawContractTab(career);
    else if (tab === 'opening') drawOpeningTab(career);
    else options.draw(drawGripSettings);

    // Footer Status / Pointer Guide
    ctx.fillStyle = '#0d262b';
    ctx.fillRect(0, H - 56, W, 56);
    if (noticeMsg && performance.now() < noticeUntil) {
      drawText('★ ' + noticeMsg, 36, H - 19, 22, '#ffd268', true, 1280);
    } else {
      drawText('왼손 Y   메뉴 열기·닫기       왼쪽 스틱   이동       오른쪽 스틱   30° 회전       검지 트리거   선택', 36, H - 19, 19, '#b5d4c8', false, 1368);
    }

    uiTex.needsUpdate = true;
    dirty = false;
    lastRedrawAt = performance.now();
  }

  function openStation(stationId, headPose = null) {
    if (!active) return null;
    const st = STATION_BY_ID[stationId];
    if (!st) return null;
    const { career } = app.profile();
    const pro = career.pro;
    let targetTab = st.tab;
    if (!pro && !['opening', 'settings'].includes(targetTab)) {
      targetTab = 'create';
    }
    activeStationId = st.id;
    deviceMode = !!pro && !!DEVICE_CHROME[st.id];
    fullPinupModalId = null;
    tab = targetTab;
    placePanelAt(st.panelPos[0], st.panelPos[1], st.panelPos[2], st.panelYaw);
    setPanelVisible(true);
    triggerTransition('tab');
    if (targetTab === 'media' && pro) {
      openMediaAtUnread(career);
    } else {
      freshNewsIds = new Set();
    }
    if(targetTab==='gallery')markAlbum(career);
    syncPreviewPlayer();
    redraw();
    return { stationId: st.id, tab, deviceMode };
  }

  function closePanel() {
    if (!panelOpen) return false;
    deviceMode = false;
    setPanelVisible(false);
    app.playUI?.('back');
    return true;
  }

  function toggleMenu(headPose = null) {
    if (!active) return false;
    if (panelOpen) return closePanel();
    const { career } = app.profile();
    tab = career.pro ? 'settings' : 'create';
    activeStationId = 'menu_toggle';
    deviceMode = false;
    fullPinupModalId = null;
    menuPose=headPose?{...headPose}:null;
    placeMenu(menuPose);
    setPanelVisible(true);
    triggerTransition('tab');
    redraw();
    return true;
  }

  let hiddenBackstop = null;
  let preparedRoom=null;
  function roomSignature(){
    const profile=app.profile(),p=profile.career?.pro;
    return JSON.stringify([p?.id,p?.revision,profile.team,profile.player?.id,profile.look,app.getHands?.(),settings.vrDistance,settings.vrHandling]);
  }
  // Upload the station displays with the boot-time texture queue. The rookie
  // form has no save-bound actions until the user confirms the draft. An active
  // career always binds fresh fixture and contract actions on actual entry.
  function prepareRoom(){
    if(active)return;
    const {career}=app.profile();
    refreshDiegeticDisplays(career);
    preparedRoom=roomSignature();
    if(!career.pro){
      tab='create';applyVRVisuals();placePanelAt(0,1.44,panelBaseZ,0);
      setPanelVisible(true);syncPreviewPlayer();redraw();
    }
  }
  function finishRoomWarmup(){
    if(!active)setPanelVisible(false);
  }
  function enter(nextTab = null) {
    active = true;
    wallUploadCooldown = 0.24; // Let room render cleanly at 72Hz before starting staggered wall-frame uploads
    fullPinupModalId = null;
    hoveredId = null;
    hoveredStationId = null;
    hoveredWallSlot = -1;
    hoverHighlight.visible = false;
    applyVRVisuals();
    app.resetClubhouseWalk?.();
    root.visible = true;
    const bs = scene.getObjectByName('Backstop net');
    if (bs && bs.visible) {
      hiddenBackstop = bs;
      bs.visible = false;
    }
    const { career } = app.profile();
    if (career.pro) {
      divisionIdx = Math.max(0, divisions.findIndex(d => d.teams.includes(career.pro.team)));
    }
    syncTrophies(career);
    syncLockerThemeAndFrames(career);
    const primed=preparedRoom&&preparedRoom===roomSignature();
    preparedRoom=null;
    if(!primed)refreshDiegeticDisplays(career);
    syncPreviewPlayer();

    // Open panoramic stadium view by default for existing players! Only auto-open console for first-time rookie creation or explicit tab request.
    hoveredAlarmId = null;
    alarmHoverHighlight.visible = false;
    if (!career.pro) {
      tab = nextTab && ['create', 'opening', 'settings'].includes(nextTab) ? nextTab : 'create';
      activeStationId = null;
      deviceMode = false;
      placePanelAt(0, 1.44, panelBaseZ, 0);
      setPanelVisible(true);
      if(!primed||tab!=='create'||dirty){dirty=true;redraw();}
    } else if (nextTab) {
      const resolvedTab = NAV_TABS.some(([id])=>nextTab===id)?nextTab:'match';
      if(resolvedTab==='gallery')markAlbum(career);
      // Face the player on entry. Only a station click opens a side panel.
      tab=resolvedTab;
      if(tab==='media')openMediaAtUnread(career);
      activeStationId=null; deviceMode=false;
      placePanelAt(0,1.44,panelBaseZ,0);
      setPanelVisible(true);
      dirty = true;
      redraw();
    } else {
      tab = career.pro.world.champion ? 'contract' : 'match';
      deviceMode = false;
      setPanelVisible(false);
      dirty = true;
    }
  }

  function leave() {
    app.setGripCalibration?.(null);
    disposeWallFrameTextures();
    galleryThumbs.clear();galleryOriginals.clear();
    if (hiddenBackstop) {
      hiddenBackstop.visible = true;
      hiddenBackstop = null;
    }
    active = false;
    root.visible = false;
    setPanelVisible(false);
    hoveredId = null;
    hoveredAlarmId = null;
    hoveredStationId = null;
    hoveredWallSlot = -1;
    hoverHighlight.visible = false;
    alarmHoverHighlight.visible = false;
    fullPinupModalId = null;
    pointerUV = null;
  }

  function hitStation(stationId) {
    const next = (active && typeof stationId === 'string' && STATION_BY_ID[stationId]) ? stationId : null;
    const changed = next !== hoveredStationId;
    if (!changed) return { hovered: hoveredStationId, changed: false };
    hoveredStationId = next;
    if (hoveredStationId) {
      hitWall(-1);
      app.playUI?.('hover');
    }
    redrawStationSigns();
    return { hovered: hoveredStationId, changed: true };
  }

  function hitWall(slotIdx) {
    const next = (active && typeof slotIdx === 'number' && slotIdx >= 0 && slotIdx < wallFrames.length && wallFrames[slotIdx].group.visible && wallFrames[slotIdx].cardId)
      ? slotIdx
      : -1;
    const changed = next !== hoveredWallSlot;
    if (!changed) return { hovered: hoveredWallSlot, changed: false };
    if (hoveredWallSlot >= 0 && wallFrames[hoveredWallSlot]) {
      wallFrames[hoveredWallSlot].border.material = matTrim;
    }
    hoveredWallSlot = next;
    if (hoveredWallSlot >= 0) {
      wallFrames[hoveredWallSlot].border.material = matTrimHover;
      app.playUI?.('hover');
    }
    return { hovered: hoveredWallSlot, changed: true };
  }

  function placeSurfaceHighlight(mesh, btn, cw, ch, pw, ph) {
    if (!btn) { mesh.visible = false; return; }
    mesh.visible = true;
    mesh.scale.set((btn.w / cw) * pw, (btn.h / ch) * ph, 1);
    mesh.position.set(((btn.x + btn.w * 0.5) / cw - 0.5) * pw, (0.5 - (btn.y + btn.h * 0.5) / ch) * ph, 0.005);
  }

  function hitTest(uv, targetObj = panelMesh) {
    if (!active) {
      hoveredId = null; hoveredAlarmId = null;
      hoverHighlight.visible = false; alarmHoverHighlight.visible = false;
      return { hovered: null, changed: false };
    }
    const kind = uv ? (targetObj?.userData?.surfaceKind || (targetObj === panelMesh ? 'panel' : null)) : null;
    if (kind !== 'panel') { hoveredId = null; hoverHighlight.visible = false; }
    if (kind !== 'alarm') { hoveredAlarmId = null; alarmHoverHighlight.visible = false; }

    if (kind === 'alarm') {
      const px = uv.x * ALARM_W, py = (1 - uv.y) * ALARM_H;
      const btn = alarmButtons.find(b => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) || null;
      const next = btn?.id || null, changed = next !== hoveredAlarmId;
      hoveredAlarmId = next;
      if (changed) {
        if (hoveredAlarmId) { hitWall(-1); hitStation(null); app.playUI?.('hover'); }
        placeSurfaceHighlight(alarmHoverHighlight, btn, ALARM_W, ALARM_H, ALARM_PW, ALARM_PH);
      }
      return { hovered: hoveredAlarmId, changed };
    }
    if (kind !== 'panel' || !panelOpen) {
      return { hovered: null, changed: false };
    }
    pointerUV = uv ? { x: uv.x, y: uv.y } : null;
    let nextBtn = null;
    if (uv) {
      const px = uv.x * W, py = (1 - uv.y) * H;
      for (let i = buttons.length - 1; i >= 0; i--) {
        const b = buttons[i];
        if (!b.disabled && px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
          nextBtn = b;
          break;
        }
      }
    }
    const nextHover = nextBtn ? nextBtn.id : null;
    const changed = nextHover !== hoveredId;
    hoveredId = nextHover;
    if (changed) {
      if (hoveredId) {
        hitWall(-1);
        hitStation(null);
        app.playUI?.('hover');
      }
      placeSurfaceHighlight(hoverHighlight, nextBtn, W, H, 2.26, 1.42);
    }
    return { hovered: hoveredId, changed };
  }

  function press(headPose = null) {
    if (!active) return false;
    if (hoveredAlarmId) {
      const btn = alarmButtons.find(b => b.id === hoveredAlarmId);
      if (!btn) return false;
      app.playUI?.('click');
      alarmHoverHighlight.visible = false;
      btn.action(headPose);
      return true;
    }
    if (panelOpen && hoveredId) {
      const btn = buttons.find(b => b.id === hoveredId && !b.disabled);
      if (!btn) return false;
      if (!btn.id.startsWith('nav-')) app.playUI?.('click');
      hoverHighlight.visible = false;
      btn.action();
      dirty = true;
      return true;
    }
    if (hoveredStationId) {
      return !!openStation(hoveredStationId, headPose);
    }
    if (hoveredWallSlot >= 0) {
      const slot = wallFrames[hoveredWallSlot];
      if (slot && slot.cardId && PINUP_BY_ID[slot.cardId]) {
        fullPinupModalId = slot.cardId;
        galSlotIdx = hoveredWallSlot;
        showAlbumCard(slot.cardId);
        if (!panelOpen) {
          menuPose=headPose?{...headPose}:null;
          placeMenu(menuPose);
          setPanelVisible(true);
        }
        triggerTransition('tab');
        redraw();
        return true;
      }
    }
    return false;
  }

  function clickById(id) {
    if (!active) return false;
    if (dirty) redraw();
    const btn = buttons.find(b => b.id === id && !b.disabled);
    if (!btn) return false;
    hoverHighlight.visible = false;
    btn.action();
    dirty = true;
    redraw();
    return true;
  }

  function clickAlarmById(id, headPose = null) {
    if (!active) return false;
    const btn = alarmButtons.find(b => b.id === id);
    if (!btn) return false;
    btn.action(headPose);
    return true;
  }

  function interactiveTargets() {
    const out = [];
    if (panelOpen && panelMesh.visible) out.push(panelMesh);
    if (alarmBoardMesh.visible) out.push(alarmBoardMesh);
    return out;
  }

  function update(time, dt) {
    if (!active) return;
    const preset = ROOM_MOODS[roomMood], base = LOCKER_VISUAL_THEMES[currentLockerLevel - 1];
    const blend = 1 - Math.exp(-dt * 4.5);
    roomLight.color.lerp(moodLight, blend);
    accentLight.color.lerp(roomMood === 'day' ? boardAccent : moodAccent, blend);
    matWall.color.lerp(moodWall, blend);
    matLamp.color.lerp(moodLamp, blend);
    roomLight.intensity += (base.roomIntensity * preset.gain - roomLight.intensity) * blend;
    if (noticeMsg && performance.now() >= noticeUntil) { noticeMsg = ''; dirty = true; }
    // Staggered 1-per-frame GPU upload for 3D locker wall posters (eliminates entry stutter!)
    pumpOneWallUpload(dt);
    // Gentle floating bob + hover pop scale + smooth blinking 3D alert beacons (0 texture reuploads!)
    for (const s of stationSignMeshes) {
      const targetSc = hoveredStationId === s.st.id ? 1.09 : 1.0;
      s.curScale += (targetSc - s.curScale) * Math.min(1, dt * 12);
      s.mesh.scale.setScalar(s.curScale);
      s.mesh.position.y = s.baseY + Math.sin(time * 2.1 + s.idx * 0.85) * 0.012;
      if (s.beacon.visible) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 5.2 + s.idx * 0.9);
        s.beaconMat.opacity = 0.35 + 0.65 * pulse;
        s.beacon.scale.setScalar(0.88 + 0.28 * pulse);
      }
    }
    // Smooth 3D panel pop-in transition spring along the panel's local facing normal
    if (panelOpen) {
      const nx = -Math.sin(panelTargetYaw), nz = -Math.cos(panelTargetYaw);
      if (panelAnim > 0.001) {
        panelAnim = Math.max(0, panelAnim - dt * 5.8);
        const ease = 1 - panelAnim * panelAnim;
        const sc = panelBaseScale * (0.95 + 0.05 * ease);
        const back = (1 - ease) * 0.065;
        panelMesh.scale.set(sc, sc, 1);
        panelFrame.scale.set(sc, sc, 1);
        panelMesh.position.set(panelTargetPos.x + nx * back, panelTargetPos.y, panelTargetPos.z + nz * back);
        panelFrame.position.set(panelTargetPos.x + nx * (back + 0.012), panelTargetPos.y, panelTargetPos.z + nz * (back + 0.012));
      } else if (Math.abs(panelMesh.scale.x - panelBaseScale) > 1e-4) {
        panelMesh.scale.set(panelBaseScale, panelBaseScale, 1);
        panelFrame.scale.set(panelBaseScale, panelBaseScale, 1);
        panelMesh.position.copy(panelTargetPos);
        panelFrame.position.set(panelTargetPos.x + nx * 0.012, panelTargetPos.y, panelTargetPos.z + nz * 0.012);
      }
      if (dirty) redraw();
    }
    // Animate 3D player avatar on left locker stand
    previewPlayer.root.rotation.y = avatarYaw;
    if (avatarPose === 'pitch') previewPlayer.pose('pitch', (time * 0.48) % 1);
    else if (avatarPose === 'bat') previewPlayer.pose('swing', (time * 0.52) % 1);
    else previewPlayer.pose('idle', (time * 0.45) % 1);

    accentLight.intensity += (0.95*preset.gain-accentLight.intensity)*blend;
    trophyMeshes.forEach((cup, i) => { if (cup.visible) cup.rotation.y = time * 0.4 + i * 0.7; });
  }

  return {
    root,prepareRoom,finishRoomWarmup,
    previewReady: previewPlayer.ready.then(ok => { park.lightPlayers(avatarGroup); return ok; }),
    panelMesh,
    alarmBoardMesh,
    interactiveTargets,
    stationMeshes,
    wallArtMeshes: wallFrames.map(f => f.art),
    roomPos: ROOM_POS,
    enter,
    leave,
    setRoomMood,
    applyVRVisuals,
    hitTest,
    hitStation,
    hitWall,
    openStation,
    closePanel,
    toggleMenu,
    stationList: () => STATIONS.map(s => ({ id: s.id, tab: s.tab, title: s.title, sub: lastStationStatus[s.id]?.sub || s.sub, count: lastStationStatus[s.id]?.count || 0 })),
    press,
    clickById,
    clickAlarmById,
    update,
    markDirty: () => { preparedRoom=null;dirty = true; if (active) refreshDiegeticDisplays(app.profile().career); },
    notifyGripCalibrated: (kind, solved) => {
      const p = kind === 'bat' ? 'bat' : 'glove';
      const label = kind === 'bat' ? '배트' : '글러브';
      toast(`${label} 그립 확정! 각도(${solved[p + 'X']}°, ${solved[p + 'Y']}°, ${solved[p + 'Z']}°) · 위치(${solved[p + 'PosX']}, ${solved[p + 'PosY']}, ${solved[p + 'PosZ']} cm)`);
      dirty = true;
    },
    syncLockerRoom: () => { const c = app.profile().career; syncLockerThemeAndFrames(c); refreshDiegeticDisplays(c); },
    get active() { return active; },
    get panelOpen() { return panelOpen; },
    get deviceMode() { return deviceMode; },
    get panelTextureVersion() { return uiTex.version; },
    get activeStationId() { return activeStationId; },
    get tab() { return tab; },
    get lockerLevel() { return currentLockerLevel; },
    get wallFrameCount() { return wallFrames.filter(f => f.group.visible).length; },
    get hovered() { return hoveredId; },
    get hoveredStation() { return hoveredStationId; },
    get hoveredWall() { return hoveredWallSlot; },
    get fullPinupModalId() { return fullPinupModalId; },
    get buttons() { return buttons.map(({id,label,disabled,x,y,w,h})=>({id,label,disabled,x,y,w,h})); },
    get panelPose() { return {x:panelTargetPos.x,y:panelTargetPos.y,z:panelTargetPos.z,yaw:panelTargetYaw,scale:panelBaseScale}; },
    get alarmButtons() { return alarmButtons.map(b => ({ id: b.id })); }
  };
}
