// Signature Team Crests (SVG + Canvas2D) for all 30 MLB clubs, 6 WBC national teams, and 2 All-Star squads.
import { clubLabel } from './season.js';

const CREST_PROFILES = {
  // AL East
  BOS: { primary: '#a81d34', secondary: '#142642', accent: '#f3cb6c', shape: 'shield',    pattern: 'sash',      monogram: 'B',   motto: 'RED SOX' },
  NYY: { primary: '#132440', secondary: '#e8eef5', accent: '#c9d7e8', shape: 'circle',    pattern: 'pinstripe', monogram: 'NY',  motto: 'YANKEES' },
  BAL: { primary: '#df561d', secondary: '#181a1e', accent: '#ffd37a', shape: 'crest',     pattern: 'chevron',   monogram: 'O',   motto: 'ORIOLES' },
  TOR: { primary: '#164d94', secondary: '#10294e', accent: '#e33b44', shape: 'shield',    pattern: 'rays',      monogram: 'BJ',  motto: 'BLUE JAYS' },
  TB:  { primary: '#16355e', secondary: '#6ba8d8', accent: '#f8d654', shape: 'diamond',   pattern: 'rays',      monogram: 'TB',  motto: 'RAYS' },
  // AL Central
  CLE: { primary: '#b51e34', secondary: '#152742', accent: '#f0dec0', shape: 'homeplate', pattern: 'split',     monogram: 'C',   motto: 'GUARDIANS' },
  DET: { primary: '#122742', secondary: '#e46224', accent: '#f5f1e6', shape: 'shield',    pattern: 'sash',      monogram: 'D',   motto: 'TIGERS' },
  KC:  { primary: '#174d94', secondary: '#102b54', accent: '#e9c364', shape: 'crest',     pattern: 'chevron',   monogram: 'KC',  motto: 'ROYALS' },
  MIN: { primary: '#13284b', secondary: '#be263a', accent: '#e5d4a0', shape: 'circle',    pattern: 'split',     monogram: 'TC',  motto: 'TWINS' },
  CWS: { primary: '#1f2328', secondary: '#454c54', accent: '#e8edf2', shape: 'diamond',   pattern: 'pinstripe', monogram: 'SOX', motto: 'WHITE SOX' },
  // AL West
  HOU: { primary: '#e35c1e', secondary: '#142a4d', accent: '#ffd068', shape: 'circle',    pattern: 'star',      monogram: 'H',   motto: 'ASTROS' },
  TEX: { primary: '#154488', secondary: '#c52236', accent: '#f3f1e8', shape: 'homeplate', pattern: 'star',      monogram: 'T',   motto: 'RANGERS' },
  ATH: { primary: '#16553b', secondary: '#0e3626', accent: '#f4c542', shape: 'circle',    pattern: 'horizon',   monogram: "A's", motto: 'ATHLETICS' },
  LAA: { primary: '#b81d33', secondary: '#7a1322', accent: '#f2ca68', shape: 'crest',     pattern: 'rays',      monogram: 'A',   motto: 'ANGELS' },
  SEA: { primary: '#126463', secondary: '#112945', accent: '#b7dce0', shape: 'circle',    pattern: 'compass',   monogram: 'S',   motto: 'MARINERS' },
  // NL East
  ATL: { primary: '#9c1e34', secondary: '#15294a', accent: '#f2c864', shape: 'shield',    pattern: 'sash',      monogram: 'A',   motto: 'BRAVES' },
  NYM: { primary: '#154d94', secondary: '#e86424', accent: '#f6f2e8', shape: 'circle',    pattern: 'horizon',   monogram: 'NY',  motto: 'METS' },
  PHI: { primary: '#bf1f38', secondary: '#183f78', accent: '#f5efe2', shape: 'crest',     pattern: 'stitch',    monogram: 'P',   motto: 'PHILLIES' },
  MIA: { primary: '#136b7d', secondary: '#17232e', accent: '#ef4d58', shape: 'hexagon',   pattern: 'chevron',   monogram: 'M',   motto: 'MARLINS' },
  WSH: { primary: '#ad1d32', secondary: '#152a4c', accent: '#e9cfa0', shape: 'circle',    pattern: 'star',      monogram: 'W',   motto: 'NATIONALS' },
  // NL Central
  CHC: { primary: '#164b92', secondary: '#cc2638', accent: '#f7f4ea', shape: 'circle',    pattern: 'stitch',    monogram: 'C',   motto: 'CUBS' },
  MIL: { primary: '#152b4f', secondary: '#d8a634', accent: '#f5e2a4', shape: 'homeplate', pattern: 'horizon',   monogram: 'M',   motto: 'BREWERS' },
  STL: { primary: '#ba1e34', secondary: '#142a4c', accent: '#f2ca58', shape: 'shield',    pattern: 'stitch',    monogram: 'STL', motto: 'CARDINALS' },
  CIN: { primary: '#c11d30', secondary: '#24181a', accent: '#f5f2ea', shape: 'diamond',   pattern: 'sash',      monogram: 'C',   motto: 'REDS' },
  PIT: { primary: '#202226', secondary: '#e4b324', accent: '#ffe17a', shape: 'homeplate', pattern: 'pinstripe', monogram: 'P',   motto: 'PIRATES' },
  // NL West
  LAD: { primary: '#115199', secondary: '#0c376b', accent: '#e33b44', shape: 'circle',    pattern: 'stitch',    monogram: 'LA',  motto: 'DODGERS' },
  SF:  { primary: '#e05822', secondary: '#1b1d21', accent: '#f5dec0', shape: 'shield',    pattern: 'horizon',   monogram: 'SF',  motto: 'GIANTS' },
  SD:  { primary: '#493122', secondary: '#e9bc38', accent: '#fff0be', shape: 'homeplate', pattern: 'pinstripe', monogram: 'SD',  motto: 'PADRES' },
  AZ:  { primary: '#9e1f38', secondary: '#1a2026', accent: '#2db2a8', shape: 'diamond',   pattern: 'chevron',   monogram: 'AZ',  motto: 'D-BACKS' },
  COL: { primary: '#473073', secondary: '#1e1b29', accent: '#cfd8e4', shape: 'hexagon',   pattern: 'chevron',   monogram: 'CR',  motto: 'ROCKIES' },
  // WBC National Teams
  KOR: { primary: '#1849ad', secondary: '#c7253e', accent: '#f7f8fc', shape: 'shield',    pattern: 'split',     monogram: 'KOR', motto: 'TEAM KOREA' },
  JPN: { primary: '#172947', secondary: '#c2243c', accent: '#ebd083', shape: 'circle',    pattern: 'pinstripe', monogram: 'JPN', motto: 'SAMURAI' },
  USA: { primary: '#163163', secondary: '#c42339', accent: '#f6f5ef', shape: 'shield',    pattern: 'star',      monogram: 'USA', motto: 'TEAM USA' },
  DOM: { primary: '#1a4296', secondary: '#c9233c', accent: '#f7f3ea', shape: 'crest',     pattern: 'split',     monogram: 'DOM', motto: 'DOMINICANA' },
  MEX: { primary: '#185e46', secondary: '#c22238', accent: '#f5efe2', shape: 'hexagon',   pattern: 'sash',      monogram: 'MEX', motto: 'MEXICO' },
  TPE: { primary: '#1c52ad', secondary: '#cb2640', accent: '#f7f8f5', shape: 'shield',    pattern: 'rays',      monogram: 'TPE', motto: 'CHINESE TAIPEI' },
  // All-Star Squads
  ALS: { primary: '#96283d', secondary: '#1c3354', accent: '#ffd573', shape: 'crest',     pattern: 'star',      monogram: 'AL',  motto: 'ALL-STAR' },
  NLS: { primary: '#164d78', secondary: '#142c44', accent: '#f4c663', shape: 'crest',     pattern: 'star',      monogram: 'NL',  motto: 'ALL-STAR' }
};

export const ALL_TEAM_CODES = Object.freeze(Object.keys(CREST_PROFILES));

export function teamCrestMeta(code) {
  const key = String(code || 'BOS').toUpperCase();
  const profile = CREST_PROFILES[key] || {
    primary: '#1f5a57',
    secondary: '#122c31',
    accent: '#ffc253',
    shape: 'shield',
    pattern: 'sash',
    monogram: key.slice(0, 3),
    motto: key
  };
  return {
    code: key,
    name: clubLabel(key),
    ...profile
  };
}

function shapePathSVG(shape) {
  switch (shape) {
    case 'circle':
      return 'M50,6 A44,44 0 1,1 49.99,6 Z';
    case 'diamond':
      return 'M50,4 L94,50 L50,96 L6,50 Z';
    case 'homeplate':
      return 'M14,10 L86,10 L86,58 L50,94 L14,58 Z';
    case 'hexagon':
      return 'M50,5 L90,27 L90,73 L50,95 L10,73 L10,27 Z';
    case 'crest':
      return 'M15,12 Q50,4 85,12 L88,52 Q85,78 50,95 Q15,78 12,52 Z';
    case 'shield':
    default:
      return 'M14,10 L86,10 L86,52 Q84,78 50,95 Q16,78 14,52 Z';
  }
}

function patternSVG(pattern, secondary, accent) {
  switch (pattern) {
    case 'pinstripe':
      return `<g opacity="0.28" stroke="${accent}" stroke-width="2.4">
        <line x1="22" y1="0" x2="22" y2="100"/><line x1="34" y1="0" x2="34" y2="100"/>
        <line x1="46" y1="0" x2="46" y2="100"/><line x1="58" y1="0" x2="58" y2="100"/>
        <line x1="70" y1="0" x2="70" y2="100"/><line x1="82" y1="0" x2="82" y2="100"/>
      </g>`;
    case 'sash':
      return `<polygon points="-10,78 78,-10 104,-10 10,104" fill="${secondary}" opacity="0.72"/>
        <line x1="6" y1="88" x2="88" y2="6" stroke="${accent}" stroke-width="2.2" opacity="0.7"/>`;
    case 'split':
      return `<rect x="50" y="0" width="52" height="100" fill="${secondary}" opacity="0.78"/>
        <line x1="50" y1="0" x2="50" y2="100" stroke="${accent}" stroke-width="1.8" opacity="0.55"/>`;
    case 'horizon':
      return `<rect x="0" y="58" width="100" height="44" fill="${secondary}" opacity="0.82"/>
        <line x1="0" y1="58" x2="100" y2="58" stroke="${accent}" stroke-width="2.6" opacity="0.85"/>`;
    case 'chevron':
      return `<polygon points="0,56 50,30 100,56 100,74 50,48 0,74" fill="${secondary}" opacity="0.78"/>
        <polyline points="4,56 50,32 96,56" fill="none" stroke="${accent}" stroke-width="2" opacity="0.75"/>`;
    case 'stitch':
      return `<path d="M22,12 Q36,50 22,88" fill="none" stroke="${secondary}" stroke-width="3.2" stroke-dasharray="4 3" opacity="0.78"/>
        <path d="M78,12 Q64,50 78,88" fill="none" stroke="${secondary}" stroke-width="3.2" stroke-dasharray="4 3" opacity="0.78"/>`;
    case 'rays':
      return `<g fill="${secondary}" opacity="0.58">
        <polygon points="50,50 10,0 32,0"/><polygon points="50,50 68,0 90,0"/>
        <polygon points="50,50 100,28 100,52"/><polygon points="50,50 0,28 0,52"/>
      </g>`;
    case 'compass':
      return `<g stroke="${accent}" stroke-width="2" opacity="0.55">
        <line x1="50" y1="10" x2="50" y2="90"/><line x1="10" y1="50" x2="90" y2="50"/>
        <circle cx="50" cy="50" r="26" fill="none" stroke="${secondary}" stroke-width="4" opacity="0.8"/>
      </g>`;
    case 'star':
      return `<polygon points="50,14 58,38 84,38 63,53 71,78 50,63 29,78 37,53 16,38 42,38" fill="${secondary}" opacity="0.55"/>`;
    default:
      return '';
  }
}

let svgUid = 0;

export function teamCrestSVG(code, size = 76) {
  const m = teamCrestMeta(code);
  const id = 'cr-' + m.code.toLowerCase() + '-' + (++svgUid);
  const path = shapePathSVG(m.shape);
  const len = m.monogram.length;
  const fontSize = len === 1 ? 45 : len === 2 ? 34 : 26;
  const textY = m.shape === 'homeplate' ? 54 : 56;
  return `<svg class="team-crest-svg" width="${size}" height="${size}" viewBox="0 0 100 100" role="img" aria-label="${m.name} 엠블럼">
    <defs>
      <clipPath id="${id}-clip"><path d="${path}"/></clipPath>
      <linearGradient id="${id}-bg" x1="0" y1="0" x2="0.8" y2="1">
        <stop offset="0%" stop-color="${m.primary}"/>
        <stop offset="100%" stop-color="${m.secondary}"/>
      </linearGradient>
      <linearGradient id="${id}-gloss" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.28"/>
        <stop offset="48%" stop-color="#ffffff" stop-opacity="0.04"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0.20"/>
      </linearGradient>
    </defs>
    <g clip-path="url(#${id}-clip)">
      <rect x="0" y="0" width="100" height="100" fill="url(#${id}-bg)"/>
      ${patternSVG(m.pattern, m.secondary, m.accent)}
      <rect x="0" y="0" width="100" height="100" fill="url(#${id}-gloss)"/>
    </g>
    <path d="${path}" fill="none" stroke="${m.accent}" stroke-width="4.2" stroke-linejoin="round"/>
    <path d="${path}" fill="none" stroke="rgba(10,20,26,0.45)" stroke-width="1.6" transform="translate(50 50) scale(0.90) translate(-50 -50)"/>
    <text x="50" y="${textY + 2}" text-anchor="middle" dominant-baseline="middle"
      font-family="'Barlow Condensed', Impact, Arial, sans-serif" font-weight="900" font-style="italic"
      font-size="${fontSize}" letter-spacing="${len >= 3 ? '-0.5' : '0.5'}"
      fill="rgba(8,16,22,0.58)">${m.monogram}</text>
    <text x="50" y="${textY}" text-anchor="middle" dominant-baseline="middle"
      font-family="'Barlow Condensed', Impact, Arial, sans-serif" font-weight="900" font-style="italic"
      font-size="${fontSize}" letter-spacing="${len >= 3 ? '-0.5' : '0.5'}"
      fill="#fbf9f0" stroke="${m.secondary}" stroke-width="1.4" paint-order="stroke">${m.monogram}</text>
  </svg>`;
}

function traceCanvasShape(ctx, shape, r) {
  ctx.beginPath();
  if (shape === 'circle') {
    ctx.arc(0, 0, r * 0.90, 0, Math.PI * 2);
  } else if (shape === 'diamond') {
    ctx.moveTo(0, -r * 0.95);
    ctx.lineTo(r * 0.92, 0);
    ctx.lineTo(0, r * 0.95);
    ctx.lineTo(-r * 0.92, 0);
  } else if (shape === 'homeplate') {
    ctx.moveTo(-r * 0.74, -r * 0.84);
    ctx.lineTo(r * 0.74, -r * 0.84);
    ctx.lineTo(r * 0.74, r * 0.16);
    ctx.lineTo(0, r * 0.92);
    ctx.lineTo(-r * 0.74, r * 0.16);
  } else if (shape === 'hexagon') {
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + i * (Math.PI / 3);
      const px = Math.cos(a) * r * 0.92;
      const py = Math.sin(a) * r * 0.92;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
  } else if (shape === 'crest') {
    ctx.moveTo(-r * 0.74, -r * 0.78);
    ctx.quadraticCurveTo(0, -r * 0.96, r * 0.74, -r * 0.78);
    ctx.lineTo(r * 0.78, r * 0.04);
    ctx.quadraticCurveTo(r * 0.72, r * 0.58, 0, r * 0.94);
    ctx.quadraticCurveTo(-r * 0.72, r * 0.58, -r * 0.78, r * 0.04);
  } else {
    // shield
    ctx.moveTo(-r * 0.76, -r * 0.84);
    ctx.lineTo(r * 0.76, -r * 0.84);
    ctx.lineTo(r * 0.76, r * 0.05);
    ctx.quadraticCurveTo(r * 0.70, r * 0.60, 0, r * 0.94);
    ctx.quadraticCurveTo(-r * 0.70, r * 0.60, -r * 0.76, r * 0.05);
  }
  ctx.closePath();
}

export function drawTeamCrest(ctx, code, cx, cy, radius = 44) {
  const m = teamCrestMeta(code);
  ctx.save();
  ctx.translate(cx, cy);
  traceCanvasShape(ctx, m.shape, radius);
  ctx.save();
  ctx.clip();

  const bg = ctx.createLinearGradient(-radius, -radius, radius, radius);
  bg.addColorStop(0, m.primary);
  bg.addColorStop(1, m.secondary);
  ctx.fillStyle = bg;
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2);

  // Subtle club pattern
  ctx.save();
  if (m.pattern === 'pinstripe') {
    ctx.strokeStyle = m.accent;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = Math.max(1.5, radius * 0.055);
    for (let x = -radius * 0.72; x <= radius * 0.76; x += radius * 0.24) {
      ctx.beginPath();
      ctx.moveTo(x, -radius);
      ctx.lineTo(x, radius);
      ctx.stroke();
    }
  } else if (m.pattern === 'split') {
    ctx.fillStyle = m.secondary;
    ctx.globalAlpha = 0.78;
    ctx.fillRect(0, -radius, radius, radius * 2);
  } else if (m.pattern === 'horizon') {
    ctx.fillStyle = m.secondary;
    ctx.globalAlpha = 0.82;
    ctx.fillRect(-radius, radius * 0.16, radius * 2, radius);
    ctx.fillStyle = m.accent;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(-radius, radius * 0.14, radius * 2, Math.max(2, radius * 0.06));
  } else if (m.pattern === 'sash') {
    ctx.fillStyle = m.secondary;
    ctx.globalAlpha = 0.70;
    ctx.beginPath();
    ctx.moveTo(-radius, radius * 0.65);
    ctx.lineTo(radius * 0.65, -radius);
    ctx.lineTo(radius * 1.15, -radius);
    ctx.lineTo(-radius * 0.55, radius * 1.15);
    ctx.closePath();
    ctx.fill();
  } else if (m.pattern === 'star') {
    ctx.fillStyle = m.secondary;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * (Math.PI / 5);
      const rad = i % 2 === 0 ? radius * 0.72 : radius * 0.30;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  } else if (m.pattern === 'stitch') {
    ctx.strokeStyle = m.secondary;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = Math.max(2, radius * 0.065);
    ctx.setLineDash([radius * 0.10, radius * 0.08]);
    for (const sign of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sign * radius * 0.54, -radius * 0.76);
      ctx.quadraticCurveTo(sign * radius * 0.24, 0, sign * radius * 0.54, radius * 0.76);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  } else {
    ctx.fillStyle = m.secondary;
    ctx.globalAlpha = 0.66;
    ctx.beginPath();
    ctx.moveTo(-radius, radius * 0.14);
    ctx.lineTo(0, -radius * 0.38);
    ctx.lineTo(radius, radius * 0.14);
    ctx.lineTo(radius, radius * 0.48);
    ctx.lineTo(0, -radius * 0.04);
    ctx.lineTo(-radius, radius * 0.48);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Top gloss sheen
  const gloss = ctx.createLinearGradient(0, -radius, 0, radius);
  gloss.addColorStop(0, 'rgba(255,255,255,0.28)');
  gloss.addColorStop(0.5, 'rgba(255,255,255,0.03)');
  gloss.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = gloss;
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
  ctx.restore();

  // Outer metallic rim
  traceCanvasShape(ctx, m.shape, radius);
  ctx.strokeStyle = m.accent;
  ctx.lineWidth = Math.max(2.4, radius * 0.088);
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Bold team monogram
  const len = m.monogram.length;
  const fSize = Math.round(radius * (len === 1 ? 0.92 : len === 2 ? 0.70 : 0.54));
  ctx.font = `italic 900 ${fSize}px "Barlow Condensed", Impact, Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(8,16,22,0.58)';
  ctx.fillText(m.monogram, 0, radius * 0.08 + 2);
  ctx.strokeStyle = m.secondary;
  ctx.lineWidth = Math.max(2, radius * 0.05);
  ctx.lineJoin = 'round';
  ctx.strokeText(m.monogram, 0, radius * 0.06);
  ctx.fillStyle = '#fbf9f0';
  ctx.fillText(m.monogram, 0, radius * 0.06);

  ctx.restore();
}
