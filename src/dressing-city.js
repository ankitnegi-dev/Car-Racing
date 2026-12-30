// City skyline, grandstands, pit building and paved plazas (Phase 0B dressing).
// Window facades, roof signs and the pit-lane frontage are procedural canvas
// textures; repeated details use instancing/LOD where it helps draw calls.

import * as THREE from 'three';
import {
  mulberry32, canvasTexture, addBox, addGeo, mergeParts, coloredMaterial, smoothstep,
} from './dressing-utils.js';

const FONT = "'Segoe UI', Arial, sans-serif";

function pickWeighted(rand, entries) {
  let total = 0;
  for (const e of entries) total += e[1];
  let r = rand() * total;
  for (const e of entries) { r -= e[1]; if (r <= 0) return e[0]; }
  return entries[entries.length - 1][0];
}

// ------------------------------ facade textures ----------------------------
function makeFacadeSet(style, seed) {
  const rand = mulberry32(seed);
  const S = 256, CELL = 64, BAYS = 4, FLOORS = 4;
  const colorCv = document.createElement('canvas');
  const emisCv = document.createElement('canvas');
  colorCv.width = colorCv.height = emisCv.width = emisCv.height = S;
  const c = colorCv.getContext('2d');
  const e = emisCv.getContext('2d');

  const styles = {
    glass: { bg: '#101a2d', bg2: '#0b1322', frame: '#1d2b45', glass: '#0c1a2e', win: [13, 16, 51, 48], bayW: 4.6, floorH: 3.7, lit: 0.52, palette: ['#ffd88a', '#ffe6b0', '#a8dcff', '#fff2d0', '#ffbf70'] },
    brick: { bg: '#3b2825', bg2: '#32211f', frame: '#221716', glass: '#0d1420', win: [18, 16, 28, 34], bayW: 4.1, floorH: 3.5, lit: 0.42, palette: ['#ffd07a', '#ffb862', '#ffe2ab'] },
    concrete: { bg: '#2b303b', bg2: '#242933', frame: '#1c202a', glass: '#0c1522', win: [8, 18, 48, 26], bayW: 4.4, floorH: 3.6, lit: 0.48, palette: ['#ffe0a3', '#c4e6ff', '#ffd188', '#fff0cf'] },
    stone: { bg: '#38323a', bg2: '#2c2830', frame: '#211d25', glass: '#0d1521', win: [20, 12, 24, 40], bayW: 4.3, floorH: 3.8, lit: 0.44, palette: ['#ffcc7d', '#ffdfae', '#b6dcff'] },
  };
  const P = styles[style];

  // Base facade with subtle panel variation.
  const grad = c.createLinearGradient(0, 0, 0, S);
  grad.addColorStop(0, P.bg); grad.addColorStop(1, P.bg2);
  c.fillStyle = grad; c.fillRect(0, 0, S, S);
  e.fillStyle = '#000000'; e.fillRect(0, 0, S, S);

  if (style === 'brick') {
    for (let y = 0; y < S; y += 8) {
      c.fillStyle = `rgba(0,0,0,${0.08 + rand() * 0.08})`;
      c.fillRect(0, y, S, 1);
      for (let x = (y % 16 === 0 ? 0 : 8); x < S; x += 16) {
        c.fillStyle = `rgba(255,220,200,${rand() * 0.035})`;
        c.fillRect(x, y, 1, 8);
      }
    }
  } else if (style === 'stone') {
    for (let y = 0; y < S; y += 32) {
      c.fillStyle = 'rgba(0,0,0,0.16)'; c.fillRect(0, y, S, 2);
    }
  } else if (style === 'glass') {
    for (let x = 0; x < S; x += CELL) {
      c.fillStyle = 'rgba(130,180,255,0.055)'; c.fillRect(x, 0, 2, S);
    }
  } else {
    for (let y = 0; y < S; y += CELL) {
      c.fillStyle = 'rgba(0,0,0,0.14)'; c.fillRect(0, y, S, 2);
      c.fillStyle = 'rgba(255,255,255,0.028)'; c.fillRect(0, y + 2, S, 1);
    }
  }

  for (let row = 0; row < FLOORS; row++) {
    for (let col = 0; col < BAYS; col++) {
      const ox = col * CELL, oy = row * CELL;
      const [wx, wy, ww, wh] = P.win;
      const rx = ox + wx, ry = oy + wy;
      // Window frame + dark glass
      c.fillStyle = P.frame; c.fillRect(rx - 2, ry - 2, ww + 4, wh + 4);
      const wg = c.createLinearGradient(rx, ry, rx, ry + wh);
      wg.addColorStop(0, style === 'glass' ? '#16314f' : '#131f32');
      wg.addColorStop(1, P.glass);
      c.fillStyle = wg; c.fillRect(rx, ry, ww, wh);
      // Mullions
      c.fillStyle = 'rgba(5,10,18,0.55)';
      if (style === 'glass' || style === 'concrete') c.fillRect(rx + ww / 2 - 1, ry, 2, wh);
      c.fillRect(rx, ry + wh * 0.55, ww, 1.5);

      // Window sill / AC / ledges
      if (style === 'brick' || style === 'stone') {
        c.fillStyle = 'rgba(255,255,255,0.10)'; c.fillRect(rx - 3, ry + wh + 2, ww + 6, 2);
      }

      const lit = rand() < P.lit;
      if (lit) {
        const colHex = P.palette[Math.floor(rand() * P.palette.length)];
        const dim = 0.55 + rand() * 0.45;
        e.globalAlpha = dim;
        e.fillStyle = colHex; e.fillRect(rx, ry, ww, wh);
        // Blinds / silhouettes for variety
        if (rand() < 0.35) {
          e.fillStyle = 'rgba(0,0,0,0.42)';
          const blindH = wh * (0.2 + rand() * 0.45);
          e.fillRect(rx, ry, ww, blindH);
        }
        if (rand() < 0.22) {
          e.fillStyle = 'rgba(0,0,0,0.55)';
          const sx = rx + ww * (0.2 + rand() * 0.5);
          e.fillRect(sx, ry + wh * 0.5, ww * 0.16, wh * 0.5);
        }
        e.globalAlpha = 1;
        c.globalAlpha = 0.38;
        c.fillStyle = colHex; c.fillRect(rx, ry, ww, wh);
        c.globalAlpha = 1;
      }
    }
  }

  const map = new THREE.CanvasTexture(colorCv);
  const emissiveMap = new THREE.CanvasTexture(emisCv);
  for (const t of [map, emissiveMap]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
  }
  return { map, emissiveMap, bayW: P.bayW, floorH: P.floorH };
}

function scaledBuildingGeometry(w, h, d, style) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.getAttribute('uv');
  const bayTile = style.bayW * 4, floorTile = style.floorH * 4;
  const setFace = (face, across, high) => {
    const uRep = Math.max(1, Math.round(across / bayTile));
    const vRep = Math.max(1, Math.round(high / floorTile));
    for (let i = 0; i < 4; i++) {
      const idx = face * 4 + i;
      uv.setXY(idx, uv.getX(idx) * uRep, uv.getY(idx) * vRep);
    }
  };
  // BoxGeometry face order: +X, -X, +Y, -Y, +Z, -Z
  setFace(0, d, h); setFace(1, d, h);
  setFace(2, w, d); setFace(3, w, d);
  setFace(4, w, h); setFace(5, w, h);
  uv.needsUpdate = true;
  return geo;
}

// --------------------------- landmark fascia signs --------------------------
function makeFasciaTexture(text, bgA, bgB, accent) {
  return canvasTexture(1024, 128, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, bgA); grad.addColorStop(0.5, bgB); grad.addColorStop(1, bgA);
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.fillStyle = accent;
    g.fillRect(0, 0, w, 6); g.fillRect(0, h - 6, w, 6);
    g.font = `800 64px ${FONT}`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#f6f1e2';
    g.fillText(text, w / 2, h / 2 + 3);
  });
}

function makePitFacadeTexture() {
  return canvasTexture(2048, 152, (g, w, h) => {
    // Top signage band.
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#1b2233'); grad.addColorStop(0.34, '#121722'); grad.addColorStop(1, '#0d1018');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.fillStyle = '#070a10'; g.fillRect(0, 0, w, 8);
    g.font = `800 31px ${FONT}`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffd75e';
    g.fillText('D U S K   V A L L E Y   P I T   L A N E', w / 2, 28);
    // 10 garage bays.
    const bays = 10, bw = w / bays;
    for (let b = 0; b < bays; b++) {
      const x0 = b * bw;
      // Pillar + upper beam
      g.fillStyle = '#2c3342'; g.fillRect(x0, 0, 14, h);
      g.fillStyle = '#252b37'; g.fillRect(x0, 48, bw, 10);
      const open = b % 3 !== 1;
      const gx = x0 + 22, gy = 64, gw = bw - 44, gh = h - 70;
      if (open) {
        const lg = g.createLinearGradient(0, gy, 0, gy + gh);
        lg.addColorStop(0, '#fff0bd'); lg.addColorStop(0.45, '#c98c3d'); lg.addColorStop(1, '#3c2d25');
        g.fillStyle = lg; g.fillRect(gx, gy, gw, gh);
        // Tool chests / car silhouettes inside the lit garage
        g.fillStyle = 'rgba(18,20,27,0.6)';
        g.fillRect(gx + 8, gy + gh - 22, gw * 0.36, 22);
        g.fillStyle = 'rgba(72,32,22,0.58)';
        g.beginPath(); g.ellipse(gx + gw * 0.63, gy + gh - 14, gw * 0.24, 11, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(12,14,20,0.75)';
        g.beginPath(); g.ellipse(gx + gw * 0.52, gy + gh - 4, gw * 0.05, 7, 0, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.ellipse(gx + gw * 0.75, gy + gh - 4, gw * 0.05, 7, 0, 0, Math.PI * 2); g.fill();
        // Glowing strip inside header
        g.fillStyle = '#ffe7ad'; g.fillRect(gx + 6, gy + 4, gw - 12, 4);
      } else {
        // Roller shutter door
        g.fillStyle = '#3c4454'; g.fillRect(gx, gy, gw, gh);
        for (let yy = gy; yy < gy + gh; yy += 9) {
          g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(gx, yy, gw, 2);
          g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(gx, yy + 2, gw, 2);
        }
        g.fillStyle = '#ffd75e'; g.fillRect(gx + gw / 2 - 28, gy + gh * 0.42, 56, 5);
      }
      g.strokeStyle = '#0a0d14'; g.lineWidth = 4; g.strokeRect(gx, gy, gw, gh);
      // Small bay sign
      g.font = `800 21px ${FONT}`;
      g.fillStyle = b % 2 === 0 ? '#ffd75e' : '#e8edf5';
      g.fillText(String(b + 1).padStart(2, '0'), x0 + bw / 2, 38);
    }
    g.fillStyle = '#2c3342'; g.fillRect(w - 14, 0, 14, h);
  });
}

function makeDarkBoxMaterial(hex) {
  return new THREE.MeshStandardMaterial({ color: hex, roughness: 0.9, metalness: 0.05 });
}

// ================================ grandstands ================================
function buildStandParts({ length: L, depth: d, tiers: T, seatPalette, fasciaColor }) {
  const parts = [];
  const concrete = 0x323847, concreteDark = 0x222735, steel = 0x1d2330;
  const tierDepth = (d - 3.2) / T;
  const tierH = 1.06;
  const z0 = 2.2;

  // Plinth + front wall
  addBox(parts, L + 2.8, 1.1, d + 2.2, 0, 0.55, d / 2 + 0.4, concreteDark);
  addBox(parts, L + 1.0, 1.9, 1.6, 0, 0.95, 0.8, concrete);
  // Concrete terrace steps (one solid block per tier).
  for (let i = 0; i < T; i++) {
    const hgt = (i + 1) * tierH;
    const zc = z0 + i * tierDepth + tierDepth / 2;
    addBox(parts, L - 1.2, hgt, tierDepth, 0, hgt / 2, zc, i % 2 === 0 ? concrete : concreteDark);
    // Three seating sections per tier, separated by aisles.
    const sections = 3, aisle = 1.5;
    const secW = (L - 5.0 - aisle * (sections - 1)) / sections;
    for (let s = 0; s < sections; s++) {
      const sx = -(L - 5.0) / 2 + s * (secW + aisle) + secW / 2;
      const col = seatPalette[(i + s) % seatPalette.length];
      addBox(parts, secW, 0.32, tierDepth * 0.56, sx, hgt + 0.16, zc - tierDepth * 0.08, col);
    }
  }
  const topY = T * tierH;
  // Back wall, side walls
  const wallH = topY + 3.0;
  addBox(parts, L + 1.2, wallH, 1.2, 0, wallH / 2, d + 0.4, concreteDark);
  for (const sgn of [-1, 1]) {
    addBox(parts, 1.2, topY + 2.4, d + 1.6, sgn * (L / 2 + 0.5), (topY + 2.4) / 2, d / 2 + 0.2, concreteDark);
  }

  // Roof canopy, fascia, columns.
  const roofY = topY + 5.2;
  addBox(parts, L + 6.4, 0.42, d + 4.6, 0, roofY, d / 2 - 0.4, steel);
  addBox(parts, L + 6.4, 1.35, 0.4, 0, roofY - 0.4, -1.9, fasciaColor);
  // Slim roof ribs for silhouette detail.
  for (let i = -2; i <= 2; i++) {
    addBox(parts, 0.34, 0.3, d + 4.4, i * (L / 5.2), roofY + 0.36, d / 2 - 0.4, 0x161b26);
  }
  const colXs = [-L / 2 - 1.4, -L / 6, L / 6, L / 2 + 1.4];
  for (const cx of colXs) addBox(parts, 0.58, roofY, 0.58, cx, roofY / 2, d + 0.1, steel);
  for (const cx of [-L / 2 - 2.3, L / 2 + 2.3]) addBox(parts, 0.62, roofY, 0.62, cx, roofY / 2, -0.8, steel);
  // Cantilever brackets under roof front.
  for (let i = -2; i <= 2; i++) {
    addBox(parts, 0.3, 0.9, 2.0, i * (L / 5.2), roofY - 0.72, -0.95, steel);
  }
  return { parts, roofY, topY };
}

function buildStandLowParts({ length: L, depth: d, tiers: T, fasciaColor }) {
  const parts = [];
  const topY = T * 1.06;
  addBox(parts, L + 2.4, 3.0, d + 1.5, 0, 1.5, d / 2, 0x262c3a);
  addBox(parts, L, topY + 1.2, d - 2.4, 0, (topY + 1.2) / 2, d / 2 + 1.2, 0x303644);
  addBox(parts, L + 5.4, 1.2, d + 3.6, 0, topY + 5.0, d / 2 - 0.2, 0x1b202c);
  addBox(parts, L + 5.4, 1.25, 0.6, 0, topY + 4.5, -1.7, fasciaColor);
  return parts;
}

function createGrandstand(opts) {
  const { L, d, T, seatPalette, fasciaColor, signText, signBg, signAccent } = opts;
  const lod = new THREE.LOD();
  const highGroup = new THREE.Group();

  const { parts, roofY } = buildStandParts({ length: L, depth: d, tiers: T, seatPalette, fasciaColor });
  const highMat = coloredMaterial({ roughness: 0.86, metalness: 0.05 });
  const highMesh = new THREE.Mesh(mergeParts(parts), highMat);
  highMesh.castShadow = true;
  highMesh.receiveShadow = true;
  highGroup.add(highMesh);

  // Warm LED strip under the roof front edge + two floodlight bars.
  const ledParts = [];
  addBox(ledParts, L * 0.8, 0.14, 0.2, 0, roofY - 1.02, -1.55, 0xffe2a8);
  addBox(ledParts, 2.8, 0.22, 0.5, -L * 0.26, roofY - 0.25, -1.1, 0xfff0cf);
  addBox(ledParts, 2.8, 0.22, 0.5, L * 0.26, roofY - 0.25, -1.1, 0xfff0cf);
  const ledMat = new THREE.MeshStandardMaterial({
    vertexColors: true, emissive: 0xffd08a, emissiveIntensity: 2.1, roughness: 0.4,
  });
  const ledMesh = new THREE.Mesh(mergeParts(ledParts), ledMat);
  highGroup.add(ledMesh);

  // Fascia sign (front, local -Z).
  if (signText) {
    const tex = makeFasciaTexture(signText, '#0b1120', signBg, signAccent);
    const signMat = new THREE.MeshStandardMaterial({
      map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.7,
      roughness: 0.55, metalness: 0.05,
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(L * 0.62, 46), 1.08), signMat);
    sign.position.set(0, roofY - 0.4, -2.115);
    sign.rotation.y = Math.PI;
    highGroup.add(sign);
    highGroup.userData.signMesh = sign;
  }

  const lowParts = buildStandLowParts({ length: L, depth: d, tiers: T, fasciaColor });
  const lowMesh = new THREE.Mesh(mergeParts(lowParts), coloredMaterial({ roughness: 0.9 }));
  lowMesh.castShadow = false;
  lowMesh.receiveShadow = true;

  lod.addLevel(highGroup, 0);
  lod.addLevel(lowMesh, 260); // updated per preset
  lod.userData = { highGroup, lowMesh, crownOnly: false };
  return lod;
}

// =================================== city ===================================
function buildPavementTexture() {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#191c26'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const v = 25 + Math.random() * 18;
      g.fillStyle = `rgba(${v},${v + 2},${v + 10},0.35)`;
      g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3);
    }
    g.strokeStyle = 'rgba(150,170,205,0.085)'; g.lineWidth = 1.5;
    for (let x = 0; x <= w; x += 64) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, h); g.stroke(); }
    for (let y = 0; y <= h; y += 64) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(w, y + 0.5); g.stroke(); }
    g.strokeStyle = 'rgba(5,7,12,0.35)';
    for (let x = 32; x <= w; x += 64) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, h); g.stroke(); }
  }, { repeat: true, anisotropy: 8 });
}

export function buildCityDressing({ scene, track, billboardSites = [], preset }) {
  const group = new THREE.Group();
  group.name = 'city-dressing';
  scene.add(group);
  const halfW = track.halfW;
  const wrap = (i) => ((Math.round(i) % track.TRACK_SAMPLES) + track.TRACK_SAMPLES) % track.TRACK_SAMPLES;
  const frameAt = (sample) => {
    const j = wrap(sample);
    const p = track.centerSamples[j], t = track.tangentSamples[j];
    return { p, t };
  };
  const stats = { buildings: 0, tiers: [0, 0, 0], heroes: 0, grandstands: 3 };

  // ------------------------------ pavement plates ----------------------------
  const pavementTex = buildPavementTexture();
  pavementTex.repeat.set(24, 7);
  const southPlateMat = new THREE.MeshStandardMaterial({ map: pavementTex, roughness: 0.94, metalness: 0.02 });
  const southPlate = new THREE.Mesh(new THREE.BoxGeometry(774, 0.06, 222), southPlateMat);
  southPlate.position.set(28, -0.222, 361);
  southPlate.receiveShadow = true;
  group.add(southPlate);
  // Kerb line along the south plaza front (thin pale stone strip).
  const kerbParts = [];
  addBox(kerbParts, 774, 0.16, 0.7, 28, -0.14, 250.2, 0x5a6070);
  const kerbMesh = new THREE.Mesh(mergeParts(kerbParts), coloredMaterial({ roughness: 0.9 }));
  kerbMesh.receiveShadow = true;
  group.add(kerbMesh);

  // North pit apron.
  const pitApronMat = makeDarkBoxMaterial(0x1a1e28);
  const pitApron = new THREE.Mesh(new THREE.BoxGeometry(168, 0.06, 40), pitApronMat);
  pitApron.position.set(-28, -0.22, 203);
  pitApron.receiveShadow = true;
  group.add(pitApron);

  // ------------------------------- grandstands -------------------------------
  const grandstands = [];
  const standDefs = [
    {
      fx: -14, fz: 267.2, yaw: 0, L: 76, d: 19.5, T: 6,
      seatPalette: [0x8e3038, 0xc9c0ae, 0x2f4c80, 0x8e3038, 0x6e7480, 0x2f4c80],
      fasciaColor: 0x47201f, signText: 'DUSK VALLEY CIRCUIT', signBg: '#16213c', signAccent: '#ffd75e',
      label: 'Main Grandstand', exclusion: { x0: -62, x1: 34, z0: 260, z1: 300 },
    },
    {
      fx: 352, fz: 258, yaw: 0.98, L: 34, d: 13.5, T: 5,
      seatPalette: [0x2f4c80, 0xc9c0ae, 0x8e3038, 0x2f4c80, 0x8e3038],
      fasciaColor: 0x6b2a1a, signText: 'APEX TYRES', signBg: '#5a120f', signAccent: '#ffb347',
      label: 'T1 Grandstand', exclusion: { circle: [359, 264, 30] },
    },
    {
      fx: 412, fz: -204, yaw: Math.PI / 2, L: 42, d: 15, T: 5,
      seatPalette: [0x8e3038, 0xc9c0ae, 0x2f4c80, 0xc9c0ae, 0x8e3038],
      fasciaColor: 0x1c3a63, signText: 'DUSK VALLEY', signBg: '#122544', signAccent: '#ffd75e',
      label: 'Hairpin Grandstand', exclusion: { circle: [422, -204, 36] },
    },
  ];
  for (const sd of standDefs) {
    const lod = createGrandstand({
      L: sd.L, d: sd.d, T: sd.T, seatPalette: sd.seatPalette,
      fasciaColor: sd.fasciaColor, signText: sd.signText, signBg: sd.signBg, signAccent: sd.signAccent,
    });
    lod.position.set(sd.fx, -0.25, sd.fz);
    lod.rotation.y = sd.yaw;
    group.add(lod);
    const signMesh = lod.userData.highGroup.userData.signMesh || null;
    grandstands.push({ lod, signMesh, high: true, label: sd.label });
  }

  // ------------------------------- pit building -------------------------------
  const pitGroup = new THREE.Group();
  {
    const parts = [];
    // main hall + roof + canopy + columns
    addBox(parts, 149, 9.4, 14.5, 0, 4.7, 0, 0x262c3a);
    addBox(parts, 153, 0.5, 17.2, 0, 9.65, 0.4, 0x171b26);
    addBox(parts, 150, 0.3, 5.0, 0, 5.82, 9.4, 0x1a1f2b); // canopy over pit apron (south side)
    for (let i = -7; i <= 7; i += 2) addBox(parts, 0.45, 5.85, 0.45, i * 10, 2.92, 11.6, 0x1b202b);
    // Rooftop mechanical boxes + masts
    addBox(parts, 22, 2.2, 6, -42, 11.0, 0, 0x2e3647);
    addBox(parts, 22.8, 0.28, 6.8, -42, 12.2, 0, 0x1d2331);
    addBox(parts, 14, 1.8, 5, 34, 10.8, -1, 0x2e3647);
    addBox(parts, 14.8, 0.24, 5.8, 34, 11.8, -1, 0x1d2331);
    addBox(parts, 0.5, 12.5, 0.5, -12, 15.8, -2, 0x262d3b);
    addBox(parts, 0.42, 5.2, 0.42, -42, 14.9, 1.6, 0x262d3b);
    const mesh = new THREE.Mesh(mergeParts(parts), coloredMaterial({ roughness: 0.85, metalness: 0.1 }));
    mesh.castShadow = true; mesh.receiveShadow = true;
    pitGroup.add(mesh);
    // Red aircraft-warning beacon on the tall rooftop mast.
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0x450808, emissive: 0xff3b2f, emissiveIntensity: 2.8, roughness: 0.4 })
    );
    beacon.position.set(-42, 17.65, 1.6);
    pitGroup.add(beacon);
    // Warm roof-edge strip on the main hall to seat it visually on the roof.
    const roofEdge = new THREE.Mesh(
      new THREE.BoxGeometry(148.6, 0.1, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x2c3243, emissive: 0xffb765, emissiveIntensity: 0.5, roughness: 0.6 })
    );
    roofEdge.position.set(0, 9.92, 7.32);
    pitGroup.add(roofEdge);

    // Luminous garage frontage on the south face.
    const tex = makePitFacadeTexture();
    const frontMat = new THREE.MeshStandardMaterial({
      map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.95, roughness: 0.6, metalness: 0.05,
    });
    const front = new THREE.Mesh(new THREE.PlaneGeometry(149, 9.4), frontMat);
    front.position.set(0, 4.7, 7.31);
    pitGroup.add(front);

    // Warm strip light under the canopy.
    const stripMat = new THREE.MeshStandardMaterial({ color: 0xffe3b0, emissive: 0xffcf87, emissiveIntensity: 2.6, roughness: 0.4 });
    const strip = new THREE.Mesh(new THREE.BoxGeometry(147, 0.12, 0.22), stripMat);
    strip.position.set(0, 5.66, 11.7);
    pitGroup.add(strip);
  }
  pitGroup.position.set(-28, -0.25, 198.6);
  group.add(pitGroup);

  // ------------------------------ materials & city ----------------------------
  const facadeStyles = [
    makeFacadeSet('glass', 101),
    makeFacadeSet('brick', 202),
    makeFacadeSet('concrete', 303),
    makeFacadeSet('stone', 404),
  ];
  const facadeMats = facadeStyles.map((st, i) => new THREE.MeshStandardMaterial({
    map: st.map, emissive: 0xffffff, emissiveMap: st.emissiveMap, emissiveIntensity: 1.15,
    roughness: i === 0 ? 0.46 : 0.82, metalness: i === 0 ? 0.32 : 0.04,
  }));
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x141821, roughness: 0.88, metalness: 0.1 });
  const darkDetailMat = new THREE.MeshStandardMaterial({ color: 0x202633, roughness: 0.8, metalness: 0.15 });
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0x3a0606, emissive: 0xff3b2f, emissiveIntensity: 2.6, roughness: 0.4 });
  const unitBox = new THREE.BoxGeometry(1, 1, 1);

  const rand = mulberry32(0x0D05CAFE);
  const MAX_BUILDINGS = 58;
  const placed = [];
  const reservedRects = standDefs.filter((s) => s.exclusion.rect).map((s) => s.exclusion.rect);
  reservedRects.push({ x0: -112, x1: 56, z0: 180, z1: 220 }); // pit complex
  reservedRects.push({ x0: -322, x1: -156, z0: 216, z1: 256 }); // tunnel
  reservedRects.push({ x0: 272, x1: 404, z0: 260, z1: 300 }); // T1 approach / runoff

  function rectOverlap(a, b, pad = 0) {
    return a.x0 < b.x1 + pad && a.x1 > b.x0 - pad && a.z0 < b.z1 + pad && a.z1 > b.z0 - pad;
  }
  function canPlace(x, z, w, d) {
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
    if (x0 < -352 || x1 > 396 || z0 < 52 || z1 > 464) return false;
    // Keep out of the river/lake and bridge corridor.
    if (x0 < -282 && z0 < 198 && z1 > -60) return false;
    if (x1 > -322 && x0 < -150 && z0 < 260 && z1 > 50) {
      // north city hole around tunnel corridor (south city starts at z >= 286 anyway)
      if (z0 < 260) return false;
    }
    const rect = { x0, x1, z0, z1 };
    for (const r of reservedRects) if (rectOverlap(rect, r, 3)) return false;
    for (const sd of standDefs) {
      if (sd.exclusion.circle) {
        const [cx, cz, cr] = sd.exclusion.circle;
        if (Math.hypot(x - cx, z - cz) < cr + Math.max(w, d) * 0.58) return false;
      }
    }
    for (const b of billboardSites) {
      if (Math.hypot(x - b.x, z - b.z) < b.radius + Math.max(w, d) * 0.58) return false;
    }
    // Road corridor + a generous verge.
    const pts = [[x, z], [x0, z0], [x1, z0], [x1, z1], [x0, z1]];
    for (const [px, pz] of pts) {
      if (track.nearestTrackInfo(px, pz).dist < halfW + 21) return false;
    }
    for (const p of placed) {
      const pr = { x0: p.x - p.w / 2, x1: p.x + p.w / 2, z0: p.z - p.d / 2, z1: p.z + p.d / 2 };
      if (rectOverlap(rect, pr, 4.2)) return false;
    }
    return true;
  }

  let attempts = 0;
  while (placed.length < MAX_BUILDINGS && attempts < 2600) {
    attempts++;
    const north = rand() < 0.34;
    let x, z, w, d, h;
    if (north) {
      x = -326 + rand() * 566; // [-326, 240]
      z = 88 + rand() * 112; // [88, 200]
      w = 14 + rand() * 17;
      d = 13 + rand() * 16;
      h = 12 + Math.pow(rand(), 1.7) * 42;
      if (x < -250 || x > 200) h *= 0.7;
    } else {
      x = -340 + rand() * 726; // [-340, 386]
      z = 288 + rand() * 172; // [288, 460]
      w = 15 + rand() * 19;
      d = 14 + rand() * 18;
      const r = rand();
      if (z < 322) h = 13 + r * 25;
      else if (z > 448) h = 12 + r * 26;
      else h = 18 + Math.pow(r, 1.5) * 74;
      // Downtown cluster gets extra height, outskirts step down.
      const centerFactor = 1 - Math.min(1, Math.abs(x - 20) / 390);
      h *= 0.58 + 0.55 * centerFactor;
      if (rand() < 0.10 && z > 330) h += 22 + rand() * 24;
      h = Math.min(h, 128);
      if (x < -280 || x > 320) h = Math.min(h, 58);
    }
    if (!canPlace(x, z, w, d)) continue;
    placed.push({ x, z, w, d, h });
  }

  // Importance sorting decides which buildings every preset keeps.
  placed.forEach((b) => {
    const south = b.z > 270;
    const frontRow = south && b.z < 328 ? 24 : 0;
    const farEdge = (b.z > 452 ? -28 : 0) + (Math.abs(b.x) > 320 ? -10 : 0);
    b.importance = b.h * 1.25 + frontRow + farEdge + (b.z > 330 && b.z < 420 ? 10 : 0);
  });
  placed.sort((a, b) => b.importance - a.importance);
  const TIER0 = 24, TIER1 = 17;
  placed.forEach((b, i) => { b.tier = i < TIER0 ? 0 : (i < TIER0 + TIER1 ? 1 : 2); });
  // Heroes: six of the tallest always-present towers, used for detailed crowns + LOD.
  const heroIdx = new Set();
  placed.filter((b) => b.tier === 0).slice(0, 6).forEach((b) => heroIdx.add(b));
  // Ensure towers are not all in one corner: pick tallest plus one landmark front row.
  stats.tiers = [placed.filter((b) => b.tier === 0).length, placed.filter((b) => b.tier === 1).length, placed.filter((b) => b.tier === 2).length];

  const buildingObjs = [];
  const northLots = [];
  const heroTops = [];

  for (const b of placed) {
    const isHero = heroIdx.has(b);
    const styleIdx = [0, 0, 2, 1, 3, 0, 2, 1][Math.floor(rand() * 8)];
    const facadeMat = facadeMats[styleIdx];
    const style = facadeStyles[styleIdx];
    const geo = scaledBuildingGeometry(b.w, b.h, b.d, style);
    const yBase = b.h / 2;
    const roofH = 0.4;

    if (isHero) {
      stats.heroes++;
      const lod = new THREE.LOD();
      const high = new THREE.Group();
      const main = new THREE.Mesh(geo, facadeMat);
      main.position.y = yBase; main.castShadow = true; main.receiveShadow = true;
      high.add(main);
      const roof = new THREE.Mesh(unitBox, roofMat);
      roof.scale.set(b.w + 0.8, roofH, b.d + 0.8); roof.position.y = b.h + 0.12; roof.castShadow = true;
      high.add(roof);
      const crown = new THREE.Group();
      const capW = Math.max(5, b.w * 0.58), capD = Math.max(5, b.d * 0.58), capH = 4.5 + rand() * 4.5;
      const capGeo = scaledBuildingGeometry(capW, capH, capD, style);
      const cap = new THREE.Mesh(capGeo, facadeMat);
      cap.position.y = b.h + roofH + capH / 2; cap.castShadow = true;
      crown.add(cap);
      const capRoof = new THREE.Mesh(unitBox, roofMat);
      capRoof.scale.set(capW + 0.5, 0.32, capD + 0.5);
      capRoof.position.y = b.h + roofH + capH + 0.1;
      crown.add(capRoof);
      // Spire / mast + aviation beacon.
      const mast = new THREE.Mesh(unitBox, darkDetailMat);
      mast.scale.set(0.32, 7 + rand() * 5, 0.32);
      const mastH = mast.scale.y;
      mast.position.y = b.h + roofH + capH + 0.2 + mastH / 2;
      mast.castShadow = true;
      crown.add(mast);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6), beaconMat);
      beacon.position.y = mast.position.y + mastH / 2 + 0.15;
      crown.add(beacon);
      high.add(crown);
      const low = new THREE.Mesh(geo, facadeMat);
      low.position.y = yBase; low.castShadow = false; low.receiveShadow = true;
      lod.addLevel(high, 0);
      lod.addLevel(low, 380);
      lod.position.set(b.x, -0.25, b.z);
      group.add(lod);
      buildingObjs.push({ obj: lod, tier: b.tier, x: b.x, z: b.z, w: b.w, d: b.d, h: b.h, hero: true, crown });
      heroTops.push({ x: b.x, z: b.z, y: -0.25 + b.h + roofH + capH + mastH + 0.4 });
    } else {
      const grp = new THREE.Group();
      const main = new THREE.Mesh(geo, facadeMat);
      main.position.y = yBase; main.castShadow = true; main.receiveShadow = true;
      grp.add(main);
      const roof = new THREE.Mesh(unitBox, roofMat);
      roof.scale.set(b.w + 0.6, roofH, b.d + 0.6);
      roof.position.y = b.h + 0.1;
      roof.castShadow = true;
      grp.add(roof);
      // Parapet / rooftop mechanical block on larger buildings.
      if (b.h > 26 && rand() < 0.55) {
        const mw = b.w * (0.28 + rand() * 0.2), md = b.d * (0.28 + rand() * 0.2), mh = 1.4 + rand() * 2.6;
        const mech = new THREE.Mesh(unitBox, darkDetailMat);
        mech.scale.set(mw, mh, md);
        mech.position.set((rand() - 0.5) * b.w * 0.3, b.h + roofH + mh / 2, (rand() - 0.5) * b.d * 0.3);
        mech.castShadow = true;
        grp.add(mech);
        if (b.h > 62) {
          const mast = new THREE.Mesh(unitBox, darkDetailMat);
          mast.scale.set(0.16, 6.5, 0.16);
          mast.position.set(mech.position.x, b.h + roofH + mh + 3.1, mech.position.z);
          grp.add(mast);
        }
      }
      grp.position.set(b.x, -0.25, b.z);
      group.add(grp);
      buildingObjs.push({ obj: grp, tier: b.tier, x: b.x, z: b.z, w: b.w, d: b.d, h: b.h, hero: false });
    }

    if (b.z < 235) northLots.push({ x: b.x, z: b.z, w: b.w, d: b.d });
    stats.buildings++;
  }

  // Merge paving lots under the north-side buildings into one mesh.
  if (northLots.length) {
    const lotParts = [];
    for (const l of northLots) addBox(lotParts, l.w + 6, 0.06, l.d + 6, l.x, -0.222, l.z, 0x1b1f29);
    const lots = new THREE.Mesh(mergeParts(lotParts), coloredMaterial({ roughness: 0.95 }));
    lots.receiveShadow = true;
    group.add(lots);
  }

  // --------------- hero rooftop neon name sign (one-off landmark) -------------
  {
    // Put an original fictional neon "VOLTIC" sign on the tallest hero roof near
    // the start straight for a recognisable dusk skyline.
    const hero = heroTops.filter((h) => h.z > 300).sort((a, b) => b.y - a.y)[0] || heroTops[0];
    if (hero) {
      const tex = canvasTexture(768, 192, (g, w, h) => {
        g.fillStyle = '#04101c'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#4fe6ff'; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16);
        g.font = `900 112px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = '#c8fbff'; g.fillText('V O L T I C', w / 2, h / 2 + 4);
      });
      const mat = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1.0, roughness: 0.5 });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(24, 6), mat);
      sign.position.set(hero.x, hero.y - 12, hero.z - 0.8);
      sign.rotation.y = Math.PI; // face the start straight (north)
      group.add(sign);
    }
  }

  function applyPreset(p) {
    for (const b of buildingObjs) {
      b.obj.visible = p.buildingTier >= b.tier;
      if (b.hero) {
        b.obj.levels[1].distance = p.buildingLod;
        b.crown.visible = !!p.heroCrowns;
      }
    }
    for (const g of grandstands) {
      g.lod.levels[1].distance = p.grandstandLod;
    }
  }
  applyPreset(preset);

  return {
    group,
    grandstands,
    buildings: buildingObjs,
    applyPreset,
    stats,
  };
}
