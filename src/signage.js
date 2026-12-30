// Trackside signage for Dusk Valley Circuit (Phase 0B):
//   - braking-distance boards (100 / 50 / 25 m) before the sharp corners
//   - chevron corner-arrow boards around the outside of each sharp turn
//   - fictional-brand billboards on the straights
//   - hairpin corner-name board + start-gantry banner and start lights
//
// Boards are drawn procedurally to canvases at runtime. Faces sharing a texture
// are batched into one InstancedMesh; dark backing boxes and posts are batched
// into two more InstancedMesh objects. No external art is downloaded.

import * as THREE from 'three';

export const BILLBOARD_BRANDS = [
  { key: 'voltic', title: 'VOLTIC', tagline: 'CHARGE AHEAD' },
  { key: 'apex', title: 'APEX TYRES', tagline: 'GRIP THE NIGHT' },
  { key: 'nova', title: 'NOVA COLA', tagline: 'ICE COLD · NIGHT FUEL' },
  { key: 'orbital', title: 'ORBITAL MOTORS', tagline: 'BUILT FOR DUSK' },
  { key: 'duskfm', title: 'DUSK FM 98.6', tagline: 'NIGHT DRIVE RADIO' },
  { key: 'halo', title: 'HALO ENERGY', tagline: 'STAY CHARGED' },
  { key: 'turbine', title: 'TURBINE WATCHES', tagline: 'OWN THE HOUR' },
];

// Billboard placements: sample along centerline, side (+1 = right of travel),
// brand key. Sizes in world units. Positions are resolved against the live
// spline (not hard-coded world coords) so they always hug the road edge.
export const BILLBOARD_LAYOUT = [
  // First two sit on tall posts above the pit-building roofline.
  { sample: 32, side: -1, brand: 'voltic', width: 11.5, height: 4.9, y: 13.1 },
  { sample: 148, side: -1, brand: 'apex', width: 11.8, height: 4.9, y: 8.9 },
  { sample: 263, side: 1, brand: 'nova', width: 11.2, height: 4.8, y: 8.8 },
  { sample: 447, side: 1, brand: 'orbital', width: 11.6, height: 4.9, y: 8.9 },
  { sample: 688, side: 1, brand: 'duskfm', width: 11.4, height: 4.9, y: 9.0 },
  { sample: 792, side: 1, brand: 'halo', width: 11.6, height: 4.9, y: 9.0 },
  { sample: 112, side: -1, brand: 'turbine', width: 12.2, height: 5.1, y: 13.2 },
];

// Braking boards: entry sample = first sample where corner curvature starts.
// All five approaches are on a straight with the corner turning left, so the
// boards sit on the right-hand (outside) verge.
const BRAKE_BOARDS = [
  { corner: 'T1', entry: 207, side: 1 },
  { corner: 'Esses', entry: 309, side: 1 },
  { corner: 'Hairpin', entry: 476, side: 1 },
  { corner: 'Top-left', entry: 843, side: 1 },
  { corner: 'Bottom-left', entry: 1067, side: 1 },
];
const BRAKE_DISTANCES = [100, 50, 25];

// Chevron arrow boards around the outside of sharp corners. The first sample
// of each group sits just before the corner turns in, so the arrows are already
// visible to the driver on the approach and then carry around the apex.
const CORNER_ARROWS = [
  { name: 'T1', dir: 'left', side: 1, samples: [201, 214, 228, 242, 253] },
  { name: 'Esses R', dir: 'right', side: -1, samples: [269, 280, 291, 301] },
  { name: 'Esses L', dir: 'left', side: 1, samples: [313, 324, 336, 347] },
  { name: 'Esses R2', dir: 'right', side: -1, samples: [365, 377, 389, 400] },
  { name: 'Hairpin', dir: 'left', side: 1, samples: [467, 481, 494, 507, 520, 533] },
  { name: 'Hairpin exit R', dir: 'right', side: -1, samples: [547, 557, 567] },
  { name: 'Top-left', dir: 'left', side: 1, samples: [841, 853, 865, 876] },
  { name: 'West S R', dir: 'right', side: -1, samples: [890, 899, 908] },
  { name: 'West S L', dir: 'left', side: 1, samples: [929, 938, 947] },
  { name: 'Bottom-left', dir: 'left', side: 1, samples: [1065, 1076, 1087, 1098] },
];

// --------------------------------- helpers ---------------------------------
const FONT = "'Segoe UI', Arial, sans-serif";
const SERIF = "Georgia, 'Times New Roman', serif";

function canvasTexture(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d');
  draw(g, w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y);
  g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r);
  g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}

function fitText(g, str, x, y, maxW, weight, size, family, color, align = 'left') {
  let s = size;
  do {
    g.font = `${weight} ${s}px ${family}`;
    if (g.measureText(str).width <= maxW) break;
    s -= 2;
  } while (s > 12);
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = 'alphabetic';
  g.fillText(str, x, y);
  return s;
}

function drawBrakeTexture(dist) {
  return canvasTexture(512, 368, (g, w, h) => {
    g.fillStyle = '#f4b41a';
    g.fillRect(0, 0, w, h);
    // Subtle diagonal hazard ticks near the top/bottom edges.
    g.fillStyle = 'rgba(0,0,0,0.08)';
    for (let x = -h; x < w + h; x += 64) {
      g.beginPath();
      g.moveTo(x, 0); g.lineTo(x + 26, 0); g.lineTo(x + 26 + 22, 22); g.lineTo(x + 22, 22); g.closePath(); g.fill();
      g.beginPath();
      g.moveTo(x, h - 22); g.lineTo(x + 26, h - 22); g.lineTo(x + 26 + 22, h); g.lineTo(x + 22, h); g.closePath(); g.fill();
    }
    g.strokeStyle = '#111318';
    g.lineWidth = 14;
    g.strokeRect(10, 10, w - 20, h - 20);
    // Header bar
    g.fillStyle = '#111318';
    g.fillRect(28, 28, w - 56, 62);
    g.font = `800 38px ${FONT}`;
    g.fillStyle = '#f7f1dd';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('B R A K I N G', w / 2, 61);
    // Distance number
    g.fillStyle = '#111318';
    g.textBaseline = 'alphabetic';
    g.font = `900 196px ${FONT}`;
    const tw = g.measureText(String(dist)).width;
    g.fillText(String(dist), w / 2 - 24, 292);
    g.font = `800 54px ${FONT}`;
    g.fillText('m', w / 2 + tw / 2 + 2, 288);
    // Small corner accents
    g.fillStyle = '#111318';
    g.beginPath(); g.moveTo(28, h - 28); g.lineTo(86, h - 28); g.lineTo(28, h - 86); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(w - 28, h - 28); g.lineTo(w - 86, h - 28); g.lineTo(w - 28, h - 86); g.closePath(); g.fill();
  });
}

function drawArrowTexture(dir) {
  return canvasTexture(512, 308, (g, w, h) => {
    g.fillStyle = '#ffc928';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#111318';
    g.lineWidth = 14;
    g.strokeRect(10, 10, w - 20, h - 20);
    const cy = h / 2;
    const sign = dir === 'left' ? 1 : -1;
    const centers = [w * 0.27, w * 0.52, w * 0.77];
    const cw = 74, ch = 22, depth = 82, gap = 30;
    g.fillStyle = '#111318';
    for (const cx0 of centers) {
      // Chevron "<" pointing left when sign=1, mirrored for right.
      const pts = [
        [cx0 + sign * (cw - 10), cy - depth],
        [cx0 + sign * (cw - 10 - gap), cy - depth],
        [cx0 - sign * (cw - 10 - gap - 40), cy],
        [cx0 + sign * (cw - 10 - gap), cy + depth],
        [cx0 + sign * (cw - 10), cy + depth],
        [cx0 - sign * (cw - 10 - gap - 40) + sign * gap, cy],
      ];
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
      g.closePath();
      g.fill();
    }
    // Top/bottom reflective strips
    g.fillStyle = 'rgba(17,19,24,0.9)';
    g.fillRect(22, 22, w - 44, 10);
    g.fillRect(22, h - 32, w - 44, 10);
  });
}

function drawBillboardTexture(key) {
  return canvasTexture(1024, 448, (g, w, h) => {
    const brand = BILLBOARD_BRANDS.find((b) => b.key === key);
    const grad = g.createLinearGradient(0, 0, w, h);
    const border = (color) => {
      g.strokeStyle = color;
      g.lineWidth = 10;
      g.strokeRect(12, 12, w - 24, h - 24);
    };
    const small = (text, x, y, color = 'rgba(255,255,255,0.72)') => {
      g.font = `700 23px ${FONT}`;
      g.fillStyle = color;
      g.textAlign = 'left';
      g.textBaseline = 'alphabetic';
      g.fillText(text, x, y);
    };

    if (key === 'voltic') {
      grad.addColorStop(0, '#041a2c'); grad.addColorStop(0.55, '#0a3c58'); grad.addColorStop(1, '#0d6e83');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      // Bolt in a glowing ring
      g.strokeStyle = '#8ef5ff'; g.lineWidth = 12; g.beginPath(); g.arc(170, 224, 112, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#c8ff6b';
      g.beginPath();
      g.moveTo(188, 105); g.lineTo(108, 240); g.lineTo(168, 240); g.lineTo(145, 342); g.lineTo(238, 198); g.lineTo(176, 198); g.closePath(); g.fill();
      fitText(g, 'VOLTIC', 322, 226, 650, 900, 142, FONT, '#ffffff');
      fitText(g, 'CHARGE AHEAD', 326, 296, 620, 800, 46, FONT, '#8ef5ff');
      small('EV HYPERCHARGE', 328, 350, 'rgba(200,255,107,0.9)');
      border('#8ef5ff');
    } else if (key === 'apex') {
      grad.addColorStop(0, '#170c0d'); grad.addColorStop(0.55, '#3b0f11'); grad.addColorStop(1, '#a61e1e');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      // Tire / wheel rings
      g.lineWidth = 34; g.strokeStyle = '#0e1014'; g.beginPath(); g.arc(168, 224, 112, 0, Math.PI * 2); g.stroke();
      g.lineWidth = 8; g.strokeStyle = '#f4b41a'; g.beginPath(); g.arc(168, 224, 86, 0, Math.PI * 2); g.stroke();
      g.lineWidth = 12; g.strokeStyle = '#d7dbe0';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        g.beginPath(); g.moveTo(168, 224); g.lineTo(168 + Math.cos(a) * 80, 224 + Math.sin(a) * 80); g.stroke();
      }
      g.fillStyle = '#f4b41a'; g.beginPath(); g.arc(168, 224, 26, 0, Math.PI * 2); g.fill();
      fitText(g, 'APEX', 322, 222, 620, 900, 156, FONT, '#ffffff');
      fitText(g, 'TYRES', 326, 300, 480, 800, 62, FONT, '#f4b41a');
      small('GRIP THE NIGHT', 326, 356, '#f3d9c8');
      border('#f4b41a');
    } else if (key === 'nova') {
      grad.addColorStop(0, '#450915'); grad.addColorStop(0.5, '#8e1224'); grad.addColorStop(1, '#d8402f');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      // Bubbles + bottle cap motif
      for (const [cx, cy, r, a] of [[150, 150, 70, 0.24], [90, 300, 44, 0.20], [245, 322, 58, 0.18], [250, 96, 30, 0.22], [62, 196, 24, 0.22]]) {
        g.fillStyle = `rgba(255,241,214,${a})`; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = '#fff1d6'; g.beginPath(); g.arc(166, 224, 104, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#8e1224';
      g.font = `900 76px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('NOVA', 166, 222);
      fitText(g, 'NOVA', 318, 216, 560, 900, 156, FONT, '#fff1d6');
      fitText(g, 'COLA', 322, 298, 420, 900, 76, FONT, '#ffcf5a');
      small('ICE COLD · NIGHT FUEL', 326, 356, '#ffe3c0');
      border('#fff1d6');
    } else if (key === 'orbital') {
      grad.addColorStop(0, '#080b26'); grad.addColorStop(0.55, '#1b2260'); grad.addColorStop(1, '#54328e');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      // Planet + orbits
      g.fillStyle = '#d7e0ff'; g.beginPath(); g.arc(166, 224, 56, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#7fe6ff'; g.lineWidth = 8;
      g.save(); g.translate(166, 224); g.rotate(-0.45); g.beginPath(); g.ellipse(0, 0, 142, 52, 0, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = '#f3b2ff'; g.lineWidth = 5; g.beginPath(); g.ellipse(0, 0, 190, 78, 0, 0.2, Math.PI * 1.65); g.stroke(); g.restore();
      g.fillStyle = '#ffd86b'; g.beginPath(); g.arc(302, 143, 12, 0, Math.PI * 2); g.fill();
      fitText(g, 'ORBITAL', 366, 208, 620, 900, 130, FONT, '#f1f4ff');
      fitText(g, 'MOTORS', 370, 280, 400, 800, 62, FONT, '#7fe6ff');
      small('BUILT FOR DUSK', 370, 342, '#cfd6ff');
      border('#7fe6ff');
    } else if (key === 'duskfm') {
      grad.addColorStop(0, '#1a0b33'); grad.addColorStop(0.5, '#5d1f86'); grad.addColorStop(1, '#d03d86');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      // Broadcast arcs
      g.strokeStyle = '#ffd86b'; g.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        g.lineWidth = 13 - i * 2;
        g.beginPath(); g.arc(86, 264, 42 + i * 44, -1.05, 0.35); g.stroke();
      }
      g.fillStyle = '#ffd86b'; g.beginPath(); g.arc(86, 264, 18, 0, Math.PI * 2); g.fill();
      fitText(g, 'DUSK FM', 282, 210, 640, 900, 148, FONT, '#ffffff');
      fitText(g, '98.6', 286, 304, 320, 900, 86, FONT, '#ffd86b');
      small('NIGHT DRIVE RADIO', 540, 300, '#ffe8f0');
      border('#ffd86b');
    } else if (key === 'halo') {
      grad.addColorStop(0, '#051613'); grad.addColorStop(0.6, '#0c3a32'); grad.addColorStop(1, '#116b56');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      const glow = g.createRadialGradient(168, 224, 20, 168, 224, 132);
      glow.addColorStop(0, 'rgba(190,255,90,0.85)'); glow.addColorStop(1, 'rgba(190,255,90,0)');
      g.fillStyle = glow; g.beginPath(); g.arc(168, 224, 132, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#c8ff6b'; g.lineWidth = 20; g.beginPath(); g.arc(168, 224, 88, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#0c3a32'; g.beginPath(); g.arc(168, 224, 62, 0, Math.PI * 2); g.fill();
      fitText(g, 'HALO', 322, 214, 520, 900, 164, FONT, '#ffffff');
      fitText(g, 'ENERGY', 326, 292, 500, 800, 64, FONT, '#c8ff6b');
      small('STAY CHARGED', 328, 350, '#cfe9de');
      border('#c8ff6b');
    } else {
      grad.addColorStop(0, '#131f3d'); grad.addColorStop(0.55, '#2a2440'); grad.addColorStop(1, '#5b4423');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      // Abstract clock dial
      g.strokeStyle = '#f0c765'; g.lineWidth = 9; g.beginPath(); g.arc(166, 224, 106, 0, Math.PI * 2); g.stroke();
      g.lineWidth = 4;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        g.beginPath(); g.moveTo(166 + Math.cos(a) * 88, 224 + Math.sin(a) * 88); g.lineTo(166 + Math.cos(a) * 102, 224 + Math.sin(a) * 102); g.stroke();
      }
      g.lineWidth = 10; g.lineCap = 'round';
      g.beginPath(); g.moveTo(166, 224); g.lineTo(166, 150); g.stroke();
      g.beginPath(); g.moveTo(166, 224); g.lineTo(220, 250); g.stroke();
      g.fillStyle = '#d8b25c'; g.beginPath(); g.arc(166, 224, 12, 0, Math.PI * 2); g.fill();
      fitText(g, 'TURBINE', 318, 208, 640, 700, 118, SERIF, '#ffe2a0');
      fitText(g, 'WATCHES', 322, 276, 460, 700, 54, FONT, '#fff1cc');
      small('OWN THE HOUR', 324, 342, '#e6cf9f');
      border('#e8bf62');
    }

    // Brand tagline always present in the bottom-right corner for legibility.
    if (brand) {
      g.font = `700 22px ${FONT}`;
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.textAlign = 'right';
      g.textBaseline = 'alphabetic';
      g.fillText('DUSK VALLEY SERIES', w - 38, h - 34);
    }
  });
}

function drawHairpinBoardTexture() {
  return canvasTexture(1024, 264, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#12337a'); grad.addColorStop(1, '#1c58b8');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ffd75e'; g.lineWidth = 12; g.strokeRect(12, 12, w - 24, h - 24);
    g.fillStyle = '#ffd75e';
    g.beginPath(); g.moveTo(58, h / 2); g.lineTo(132, 62); g.lineTo(132, 202); g.closePath(); g.fill();
    fitText(g, 'HAIRPIN', 168, 160, 600, 900, 132, FONT, '#ffffff');
    fitText(g, '180°', 760, 156, 220, 900, 118, FONT, '#ffd75e');
    g.font = `700 27px ${FONT}`;
    g.fillStyle = 'rgba(255,255,255,0.82)';
    g.textAlign = 'left';
    g.fillText('SLOW IN · POWER OUT', 170, 214);
  });
}

function drawHairpinSignTexture() {
  return canvasTexture(768, 208, (g, w, h) => {
    g.fillStyle = '#0b3f9e'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ffffff'; g.lineWidth = 8; g.strokeRect(9, 9, w - 18, h - 18);
    g.fillStyle = '#ffffff';
    g.font = `900 102px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('HAIRPIN', w / 2 + 36, h / 2 + 6);
    g.strokeStyle = '#ffd75e'; g.lineWidth = 16; g.lineCap = 'round';
    g.beginPath(); g.arc(86, h / 2 + 24, 46, Math.PI, 0); g.stroke();
    g.beginPath(); g.moveTo(40, h / 2 + 24); g.lineTo(40, h / 2 + 54); g.stroke();
    g.beginPath(); g.moveTo(132, h / 2 + 24); g.lineTo(132, h / 2 + 54); g.stroke();
  });
}

function drawGantryBannerTexture() {
  return canvasTexture(1536, 112, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#0b1120'); grad.addColorStop(0.5, '#17213a'); grad.addColorStop(1, '#0b1120');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    const cell = 28;
    for (let x = 0; x < 6; x++) for (let y = 0; y < 4; y++) {
      g.fillStyle = (x + y) % 2 === 0 ? '#f4f4f2' : '#14181f';
      g.fillRect(x * cell, y * cell, cell, cell);
      g.fillRect(w - (x + 1) * cell, y * cell, cell, cell);
    }
    g.font = `800 56px ${FONT}`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffd75e';
    g.fillText('D U S K   V A L L E Y   C I R C U I T', w / 2, h / 2 + 2);
  });
}

// ============================== main builder ===============================
export function createSignage(scene, track) {
  const group = new THREE.Group();
  group.name = 'signage';
  scene.add(group);

  const N = track.TRACK_SAMPLES;
  const halfW = track.halfW;
  const sampleSpacing = track.length / N;
  const wrap = (i) => ((Math.round(i) % N) + N) % N;
  const groundY = -0.25;

  const frameAt = (sample) => {
    const j = wrap(sample);
    const p = track.centerSamples[j];
    const t = track.tangentSamples[j];
    return { p, t, right: { x: -t.z, z: t.x } };
  };
  const posAt = (sample, lateral, y) => {
    const { p, t } = frameAt(sample);
    return new THREE.Vector3(p.x - t.z * lateral, y, p.z + t.x * lateral);
  };

  // ---------------------------- textures/materials ----------------------------
  const textures = {};
  for (const b of BILLBOARD_BRANDS) textures['billboard_' + b.key] = drawBillboardTexture(b.key);
  for (const d of BRAKE_DISTANCES) textures['brake_' + d] = drawBrakeTexture(d);
  textures.arrow_left = drawArrowTexture('left');
  textures.arrow_right = drawArrowTexture('right');
  textures.hairpin = drawHairpinBoardTexture();
  textures.hairpinSign = drawHairpinSignTexture();
  textures.gantry = drawGantryBannerTexture();

  const faceMaterials = {};
  const getMaterial = (key, emissive = 0.72) => {
    if (!faceMaterials[key]) {
      faceMaterials[key] = new THREE.MeshStandardMaterial({
        map: textures[key],
        emissive: 0xffffff,
        emissiveMap: textures[key],
        emissiveIntensity: emissive,
        roughness: 0.55,
        metalness: 0.05,
      });
    }
    return faceMaterials[key];
  };

  const backingMat = new THREE.MeshStandardMaterial({ color: 0x151a22, roughness: 0.72, metalness: 0.35 });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x3a414c, roughness: 0.6, metalness: 0.55 });

  // All sign faces are queued first, then batched into instanced meshes.
  const boardGroups = new Map(); // key -> { material, items: [] }
  const backings = []; // { x,y,z, w,h,yaw,depth }
  const posts = []; // { x,z, top, sx, sz }
  const lightingBars = []; // billboard downlight strips
  const stats = { brakeBoards: 0, cornerArrows: 0, billboards: 0, oneOffBoards: 0 };
  const placements = { brakeBoards: [], cornerArrows: [], billboards: [] };

  function queueBoard(key, { x, y, z, yaw, width, height, posts: postSpec = 'auto', backing = true, depth = 0.16, materialEmissive = 0.72 }) {
    if (!boardGroups.has(key)) boardGroups.set(key, { material: getMaterial(key, materialEmissive), items: [] });
    boardGroups.get(key).items.push({ x, y, z, yaw, width, height, depth });
    if (backing) backings.push({ x, y, z, yaw, width, height, depth });
    if (postSpec === 'auto') {
      const n = width > 3.4 ? 2 : 1;
      const off = width * 0.32;
      const top = y + height * 0.5;
      const frac = n === 2 ? [-off, off] : [0];
      for (const lx of frac) {
        const rx = Math.cos(yaw), rz = -Math.sin(yaw);
        const fx = Math.sin(yaw), fz = Math.cos(yaw);
        posts.push({ x: x + rx * lx - fx * (depth * 0.5 + 0.08), z: z + rz * lx - fz * (depth * 0.5 + 0.08), top, sx: width > 7 ? 0.26 : 0.11, sz: width > 7 ? 0.26 : 0.11 });
      }
    } else if (Array.isArray(postSpec)) {
      for (const p of postSpec) posts.push(p);
    }
  }

  // ------------------------------ braking boards ------------------------------
  for (const def of BRAKE_BOARDS) {
    for (const dist of BRAKE_DISTANCES) {
      const sample = wrap(def.entry - dist / sampleSpacing);
      const f = frameAt(sample);
      const yaw = Math.atan2(-f.t.x, -f.t.z); // face the approaching driver
      const lateral = def.side * (halfW + 13.4); // clear of the 18.8 u barrier line
      const p = posAt(sample, lateral, 2.55);
      queueBoard('brake_' + dist, { x: p.x, y: p.y, z: p.z, yaw, width: 2.55, height: 1.84, materialEmissive: 0.82 });
      stats.brakeBoards++;
      placements.brakeBoards.push({
        corner: def.corner, distance: dist, sample, x: +p.x.toFixed(2), z: +p.z.toFixed(2),
        yaw: +yaw.toFixed(3), side: def.side,
      });
    }
  }

  // ------------------------- corner arrows (chevrons) -------------------------
  for (const c of CORNER_ARROWS) {
    for (const sample of c.samples) {
      const f = frameAt(sample);
      const yaw = Math.atan2(-f.t.x, -f.t.z);
      const lateral = c.side * (halfW + 12.6); // outside barrier blocks + tyre stacks
      const p = posAt(sample, lateral, 2.05);
      queueBoard('arrow_' + c.dir, { x: p.x, y: p.y, z: p.z, yaw, width: 2.95, height: 1.78, materialEmissive: 0.95 });
      stats.cornerArrows++;
      placements.cornerArrows.push({
        corner: c.name, dir: c.dir, sample, x: +p.x.toFixed(2), z: +p.z.toFixed(2),
        yaw: +yaw.toFixed(3), side: c.side,
      });
    }
  }

  // -------------------------------- billboards --------------------------------
  const billboardSites = [];
  for (const b of BILLBOARD_LAYOUT) {
    const f = frameAt(b.sample);
    const yaw = Math.atan2(-f.t.x, -f.t.z);
    const lateral = b.side * (halfW + 10.1 + 0.32 * b.width);
    const p = posAt(b.sample, lateral, b.y);
    queueBoard('billboard_' + b.brand, {
      x: p.x, y: p.y, z: p.z, yaw, width: b.width, height: b.height,
      depth: 0.32, materialEmissive: 0.66,
    });
    // Small downlight bar above each billboard (emissive strip, batched below).
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    lightingBars.push({
      x: p.x + fx * 0.45, y: p.y + b.height * 0.5 + 0.3, z: p.z + fz * 0.45,
      yaw, len: b.width * 0.72,
    });
    // Keep world footprint for tree/forest rejection.
    billboardSites.push({
      x: p.x, z: p.z, radius: Math.max(b.width, b.height) * 0.62 + 3,
      rightX: rx, rightZ: rz, width: b.width,
    });
    // Extra tall posts + a small ground footing are hidden by the automatic posts.
    stats.billboards++;
    placements.billboards.push({
      brand: b.brand, sample: b.sample, x: +p.x.toFixed(2), z: +p.z.toFixed(2),
      yaw: +yaw.toFixed(3), side: b.side, width: b.width, height: b.height, y: b.y,
    });
  }

  // ----------------------- one-off boards (instanced too) ---------------------
  {
    const f = frameAt(457);
    const yaw = Math.atan2(-f.t.x, -f.t.z);
    const p = posAt(457, halfW + 14.0, 3.55);
    queueBoard('hairpinSign', { x: p.x, y: p.y, z: p.z, yaw, width: 5.4, height: 1.46, materialEmissive: 0.8 });
    stats.oneOffBoards++;
  }
  {
    // Corner-name board mounted above the outside chevrons on the hairpin apex;
    // its posts stand behind the chevron row so nothing overlaps at driver height.
    const f = frameAt(494);
    const yaw = Math.atan2(-f.t.x, -f.t.z);
    const p = posAt(494, halfW + 14.2, 4.7);
    queueBoard('hairpin', { x: p.x, y: p.y, z: p.z, yaw, width: 4.5, height: 1.16, materialEmissive: 0.8 });
    stats.oneOffBoards++;
  }

  // ------------------------------- batch construction -------------------------
  const planeGeo = new THREE.PlaneGeometry(1, 1);
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const dummy = new THREE.Object3D();

  for (const [key, grp] of boardGroups) {
    const count = grp.items.length;
    if (!count) continue;
    const mesh = new THREE.InstancedMesh(planeGeo, grp.material, count);
    grp.items.forEach((it, idx) => {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, it.yaw, 0));
      // Sit the printed face just in front of its backing box (depth varies by board type).
      const faceOffset = (it.depth || 0.16) * 0.5 + 0.012;
      const fwd = new THREE.Vector3(0, 0, faceOffset).applyQuaternion(q);
      dummy.position.set(it.x + fwd.x, it.y, it.z + fwd.z);
      dummy.quaternion.copy(q);
      dummy.scale.set(it.width, it.height, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.name = 'sign-face:' + key;
    group.add(mesh);
  }

  if (backings.length) {
    const mesh = new THREE.InstancedMesh(boxGeo, backingMat, backings.length);
    backings.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, b.yaw, 0);
      dummy.scale.set(b.width + 0.08, b.height + 0.08, b.depth);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = 'sign-backings';
    group.add(mesh);
  }

  // Billboard downlight bars (shared instanced emissive mesh).
  if (lightingBars.length) {
    const barMat = new THREE.MeshStandardMaterial({ color: 0x2a2e36, emissive: 0xffe1ad, emissiveIntensity: 2.6, roughness: 0.5 });
    const mesh = new THREE.InstancedMesh(boxGeo, barMat, lightingBars.length);
    lightingBars.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, b.yaw, 0);
      dummy.scale.set(b.len, 0.09, 0.18);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.name = 'billboard-downlights';
    group.add(mesh);
  }

  if (posts.length) {
    const mesh = new THREE.InstancedMesh(boxGeo, postMat, posts.length);
    posts.forEach((p, i) => {
      const h = Math.max(0.2, p.top - groundY);
      dummy.position.set(p.x, groundY + h / 2, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(p.sx, h, p.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = true;
    mesh.name = 'sign-posts';
    group.add(mesh);
  }

  // --------------------- start gantry banner + start lights -------------------
  {
    const f = frameAt(0);
    const p = f.p;
    const t = f.t;
    const bannerW = 18.4, bannerH = 1.08, bannerY = 7.2;
    const bannerMat = getMaterial('gantry', 0.85);
    for (const dir of [-1, 1]) {
      // dir = -1: face approaching cars (normal = -t); dir = +1: face back side.
      const nx = dir * t.x, nz = dir * t.z;
      const yaw = Math.atan2(nx, nz);
      const mesh = new THREE.Mesh(planeGeo, bannerMat);
      mesh.position.set(p.x + nx * 0.34, bannerY, p.z + nz * 0.34);
      mesh.rotation.y = yaw;
      mesh.scale.set(bannerW, bannerH, 1);
      group.add(mesh);
    }
    // Five start-light pods hanging under the gantry, facing the grid.
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.atan2(-t.x, -t.z), 0));
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q); // toward approaching cars
    const podGeo = new THREE.BoxGeometry(0.56, 0.44, 0.34);
    const podMat = new THREE.MeshStandardMaterial({ color: 0x0d1016, roughness: 0.6 });
    const lampGeo = new THREE.SphereGeometry(0.16, 10, 8);
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x3a0808, emissive: 0xff2a1e, emissiveIntensity: 2.4, roughness: 0.35 });
    for (let i = -2; i <= 2; i++) {
      const off = i * 2.0;
      const cx = p.x + right.x * off + fwd.x * 0.55;
      const cz = p.z + right.z * off + fwd.z * 0.55;
      const pod = new THREE.Mesh(podGeo, podMat);
      pod.position.set(cx, 6.55, cz);
      pod.quaternion.copy(q);
      pod.castShadow = true;
      group.add(pod);
      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.set(cx + fwd.x * 0.2, 6.55, cz + fwd.z * 0.2);
      group.add(lamp);
    }
  }

  return { group, billboardSites, stats, placements };
}
