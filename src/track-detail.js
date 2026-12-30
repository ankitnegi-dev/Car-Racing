// Phase 1 track surface visuals (all procedural, no downloads).
//
// The road ribbon stays 16 u wide (halfW = 8) at the same ROAD_Y = 0.04 as
// before, and the raised kerbs keep the original 1.5 u footprint outside each
// road edge (built on the same centerline offsets).

import * as THREE from 'three';
import { mulberry32 } from './dressing-utils.js';

export const ROAD_Y = 0.04;
export const CURB_WIDTH = 1.5;
const GROUND_Y = -0.25;
const ROAD_TILES = 450;
const CURB_TILES = 650;

// ------------------------------ textures ------------------------------------
function seededCanvas(w, h, draw, { repeat = false, srgb = true, anisotropy = 8 } = {}) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d');
  draw(g, w, h);
  const tex = new THREE.CanvasTexture(cv);
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function makeAsphaltTexture() {
  const rnd = mulberry32(0xa5fa17);
  return seededCanvas(512, 512, (g, w, h) => {
    g.fillStyle = '#33343a';
    g.fillRect(0, 0, w, h);

    // Broad tonal patches (older / newer tarmac).
    for (let i = 0; i < 28; i++) {
      const x = rnd() * w, y = rnd() * h, r = 36 + rnd() * 120;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      const dark = rnd() < 0.55;
      grad.addColorStop(0, dark ? 'rgba(16,17,22,0.22)' : 'rgba(104,106,116,0.13)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }

    // Faint rubbered-in wheel tracks at u ~ 0.27 / 0.73 of the road width.
    for (const u of [0.27, 0.73]) {
      const cx = u * w;
      const grad = g.createLinearGradient(cx - 78, 0, cx + 78, 0);
      grad.addColorStop(0, 'rgba(8,8,11,0)');
      grad.addColorStop(0.5, 'rgba(8,8,11,0.17)');
      grad.addColorStop(1, 'rgba(8,8,11,0)');
      g.fillStyle = grad;
      g.fillRect(cx - 78, 0, 156, h);
    }

    // Aggregate speckle.
    for (let i = 0; i < 12000; i++) {
      const v = 44 + Math.floor(rnd() * 58);
      if (rnd() < 0.055) {
        g.fillStyle = `rgba(152,152,160,${(0.22 + rnd() * 0.3).toFixed(2)})`;
      } else {
        g.fillStyle = `rgba(${v},${v},${v + 5},${(0.42 + rnd() * 0.4).toFixed(2)})`;
      }
      const s = rnd() < 0.86 ? 1 : 2;
      g.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), s, s);
    }

    // Hairline cracks / tar seams.
    g.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      let x = rnd() * w, y = rnd() * h;
      g.strokeStyle = `rgba(10,11,14,${(0.28 + rnd() * 0.24).toFixed(2)})`;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 8; k++) {
        x += (rnd() - 0.5) * 18;
        y += 8 + rnd() * 26;
        g.lineTo(x, y);
      }
      g.stroke();
    }

    // Crisp white edge lines (u ~ 0.02 and ~ 0.98) with a little wear.
    const lineW = 9;
    for (const x0 of [8, w - 8 - lineW]) {
      g.fillStyle = 'rgba(238,238,232,0.95)';
      g.fillRect(x0, 0, lineW, h);
      for (let i = 0; i < 80; i++) {
        g.fillStyle = `rgba(51,52,58,${(0.22 + rnd() * 0.5).toFixed(2)})`;
        g.fillRect(x0 + rnd() * lineW, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 5);
      }
      g.fillStyle = 'rgba(14,15,19,0.3)';
      g.fillRect(x0 < w / 2 ? x0 + lineW : x0 - 1, 0, 1, h);
    }

    // Dashed yellow centre line, same 2-dash rhythm per 5.06 u tile as before.
    for (const y0 of [20, 150]) {
      g.fillStyle = 'rgba(216,182,54,0.94)';
      g.fillRect(w / 2 - 5, y0, 10, 90);
      for (let i = 0; i < 30; i++) {
        g.fillStyle = `rgba(51,52,58,${(0.22 + rnd() * 0.42).toFixed(2)})`;
        g.fillRect(w / 2 - 5 + rnd() * 10, y0 + rnd() * 90, 1 + rnd() * 2, 1 + rnd() * 4);
      }
    }
  }, { repeat: true });
}

function makeAsphaltBumpTexture() {
  const rnd = mulberry32(0xb00b1e);
  return seededCanvas(256, 256, (g, w, h) => {
    g.fillStyle = 'rgb(128,128,128)';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5200; i++) {
      const v = 86 + Math.floor(rnd() * 86);
      g.fillStyle = `rgba(${v},${v},${v},0.65)`;
      const s = rnd() < 0.85 ? 1 : 2;
      g.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), s, s);
    }
    for (const y0 of [0, 128]) {
      // Centre dash is slightly proud of the surface.
      g.fillStyle = 'rgb(156,156,156)';
      g.fillRect(w / 2 - 3, y0 + 10, 6, 45);
    }
  }, { repeat: true, srgb: false, anisotropy: 4 });
}

function makeCurbTexture() {
  const rnd = mulberry32(0xc0b0c5);
  return seededCanvas(64, 128, (g, w, h) => {
    // Alternating blocks along v: white top half, red bottom half.
    g.fillStyle = '#e9e6dd';
    g.fillRect(0, 0, w, h / 2);
    g.fillStyle = '#c2212a';
    g.fillRect(0, h / 2, w, h / 2);
    // Scuffs / grime speckle.
    for (let i = 0; i < 220; i++) {
      g.fillStyle = `rgba(20,20,24,${(0.08 + rnd() * 0.22).toFixed(2)})`;
      const ww = 1 + rnd() * 4, hh = 1 + rnd() * 7;
      g.fillRect(rnd() * w, rnd() * h, ww, hh);
    }
    // Darker outer edge (u -> 1) and a soft shadow at the road-edge join.
    const out = g.createLinearGradient(0, 0, w, 0);
    out.addColorStop(0, 'rgba(0,0,0,0.34)');
    out.addColorStop(0.12, 'rgba(0,0,0,0.06)');
    out.addColorStop(0.62, 'rgba(0,0,0,0)');
    out.addColorStop(1, 'rgba(0,0,0,0.30)');
    g.fillStyle = out;
    g.fillRect(0, 0, w, h);
    // Block joints.
    g.fillStyle = 'rgba(16,17,20,0.42)';
    g.fillRect(0, 0, w, 2);
    g.fillRect(0, h / 2 - 1, w, 2);
  }, { repeat: true });
}

// ------------------------------ main builder ---------------------------------
export function createTrackDetail(scene, {
  roadsidePoint, halfW, TRACK_SAMPLES,
}) {
  const group = new THREE.Group();
  group.name = 'track-detail';
  scene.add(group);
  const stats = { road: 0, curbs: 0, meshes: 0 };

  const countTris = (geo) => (geo.index ? geo.index.count : geo.getAttribute('position').count) / 3;

  // ------------------------------- road --------------------------------------
  const roadTex = makeAsphaltTexture();
  const roadBump = makeAsphaltBumpTexture();
  {
    const positions = [], uvs = [], indices = [];
    for (let i = 0; i <= TRACK_SAMPLES; i++) {
      const a = roadsidePoint(i, -halfW);
      const b = roadsidePoint(i, halfW);
      positions.push(a.x, ROAD_Y, a.z, b.x, ROAD_Y, b.z);
      const v = (i / TRACK_SAMPLES) * ROAD_TILES;
      uvs.push(0, v, 1, v);
      if (i < TRACK_SAMPLES) {
        const r = i * 2;
        indices.push(r, r + 1, r + 2, r + 1, r + 3, r + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      map: roadTex, bumpMap: roadBump, bumpScale: 0.018, roughness: 0.93, metalness: 0.02,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'track-road';
    mesh.receiveShadow = true;
    group.add(mesh);
    stats.road = countTris(geo);
    stats.meshes++;
  }

  // ------------------------------ 3D kerbs -----------------------------------
  // Raised profile across the same 1.5 u footprint as the Phase 0A curbs.
  // Profile: distance outward from the road edge (0..1.5) + height.
  const curbMat = new THREE.MeshStandardMaterial({
    map: makeCurbTexture(), roughness: 0.84, metalness: 0.02,
  });
  const CURB_D = [0, 0.08, 0.28, 0.70, 1.12, 1.38, 1.50, 1.50];
  const CURB_H = [ROAD_Y + 0.004, 0.10, 0.16, 0.196, 0.172, 0.108, 0.042, GROUND_Y + 0.005];
  const CURB_U = [0, 0.06, 0.2, 0.48, 0.76, 0.92, 1, 1];

  function buildKerb(side) {
    const P = CURB_D.length;
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= TRACK_SAMPLES; i++) {
      for (let j = 0; j < P; j++) {
        const pt = roadsidePoint(i, side * (halfW + CURB_D[j]));
        pos.push(pt.x, CURB_H[j], pt.z);
        uv.push(CURB_U[j], (i / TRACK_SAMPLES) * CURB_TILES);
      }
      if (i < TRACK_SAMPLES) {
        for (let j = 0; j < P - 1; j++) {
          const a = i * P + j, b = a + 1;
          const c = (i + 1) * P + j, d = c + 1;
          // Mirror the winding on the left kerb so both face up/outward.
          if (side > 0) idx.push(a, b, c, b, d, c);
          else idx.push(a, c, b, b, c, d);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, curbMat);
    mesh.name = side > 0 ? 'track-kerb-right' : 'track-kerb-left';
    mesh.receiveShadow = true;
    group.add(mesh);
    stats.curbs += countTris(geo) / 2;
    stats.meshes++;
  }
  buildKerb(1);
  buildKerb(-1);

  return { group, stats };
}
