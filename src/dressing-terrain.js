// Distant terrain + lake/river shaping the dusk horizon.

import * as THREE from 'three';
import { mulberry32, smoothstep } from './dressing-utils.js';

function buildMountainRing({ radius, baseR, heightBase, heightAmp, segments, seed, footColor, midColor, topColor, snowColor, snowLine }) {
  const rand = mulberry32(seed);
  const p1 = rand() * 6.28, p2 = rand() * 6.28, p3 = rand() * 6.28;
  const p4 = rand() * 6.28, p5 = rand() * 6.28;
  const cFoot = new THREE.Color(footColor);
  const cMid = new THREE.Color(midColor);
  const cTop = new THREE.Color(topColor);
  const cSnow = new THREE.Color(snowColor);

  const KS = 4; // vertices across the silhouette: inner foot -> lower slope -> shoulder -> ridge -> outer back
  const grid = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const peak = 0.18 + 0.5 * Math.pow(Math.abs(Math.sin(a * 2.0 + p1)), 1.4)
      + 0.32 * Math.pow(Math.abs(Math.sin(a * 5.0 + p2 + 0.7 * Math.sin(a * 3.0 + p4))), 1.9)
      + 0.16 * Math.pow(Math.abs(Math.sin(a * 11.0 + p3)), 2.2)
      + 0.08 * (rand() - 0.5);
    const h = Math.max(12, heightBase + heightAmp * peak);
    const rr = radius * (0.96 + 0.05 * Math.sin(a * 3.0 + p5) + 0.025 * Math.sin(a * 7.0 + p2));
    const row = [];
    // inner foot
    row.push({ x: Math.cos(a) * (rr - baseR), z: Math.sin(a) * (rr - baseR), y: -14, c: cFoot });
    // lower slope
    row.push({ x: Math.cos(a) * (rr - baseR * 0.62), z: Math.sin(a) * (rr - baseR * 0.62), y: h * 0.3, c: cFoot.clone().lerp(cMid, 0.55) });
    // shoulder
    row.push({ x: Math.cos(a) * (rr - baseR * 0.27), z: Math.sin(a) * (rr - baseR * 0.27), y: h * 0.72, c: cMid.clone().lerp(cTop, 0.65) });
    // ridge (with snow tint when high enough)
    const snow = smoothstep(snowLine, snowLine + heightAmp * 0.32, h);
    row.push({ x: Math.cos(a) * rr, z: Math.sin(a) * rr, y: h, c: cTop.clone().lerp(cSnow, snow * 0.85) });
    // outer back
    row.push({ x: Math.cos(a) * (rr + baseR * 0.85), z: Math.sin(a) * (rr + baseR * 0.85), y: -14, c: cFoot });
    grid.push(row);
  }

  const pos = [], col = [], idx = [];
  for (let i = 0; i <= segments; i++) {
    for (let k = 0; k < KS; k++) {
      const v = grid[i][k];
      pos.push(v.x, v.y, v.z);
      col.push(v.c.r, v.c.g, v.c.b);
    }
  }
  for (let i = 0; i < segments; i++) {
    for (let k = 0; k < KS - 1; k++) {
      const a = i * KS + k, b = i * KS + k + 1, c = (i + 1) * KS + k, d = (i + 1) * KS + k + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

function buildHill(spec) {
  const { x, z, rx, rz, h, seed } = spec;
  const geo = new THREE.SphereGeometry(1, 26, 9, 0, Math.PI * 2, 0, Math.PI / 2);
  const rand = mulberry32(seed);
  const pos = geo.getAttribute('position');
  const colors = [];
  // Cool, hazy blue-green so distant ridges recede into the dusk fog instead
  // of reading as warm brown mounds.
  const cLow = new THREE.Color(0x1a2838);
  const cMid = new THREE.Color(0x27384e);
  const cTop = new THREE.Color(0x3d4b6c);
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    const ang = Math.atan2(pz, px);
    const wobble = 0.88 + 0.16 * Math.sin(ang * 3 + seed) + (rand() - 0.5) * 0.08;
    const nx = px * rx * wobble, ny = Math.pow(py, 0.85) * h * (0.9 + 0.12 * Math.sin(ang * 2 + seed * 1.7)), nz = pz * rz * wobble;
    pos.setXYZ(i, nx, ny, nz);
    const t = Math.pow(py, 0.8);
    const c = t < 0.5 ? cLow.clone().lerp(cMid, t * 2) : cMid.clone().lerp(cTop, (t - 0.5) * 2);
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 1, flatShading: true, metalness: 0,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, -0.35, z);
  mesh.receiveShadow = false;
  mesh.castShadow = false;
  return mesh;
}

function buildWater() {
  // A broad river coming from the west and widening into a lake east of the
  // bridge straight. Points are [x, z]; ShapeGeometry is built in XY and laid flat.
  const pts = [
    [-660, -28], [-500, -44], [-412, -40], [-350, -28], [-314, -9], [-297, 18],
    [-290, 62], [-291, 110], [-297, 147], [-312, 170], [-348, 181], [-414, 184],
    [-505, 175], [-660, 173],
  ];
  const shape = new THREE.Shape();
  const toV = ([x, z]) => new THREE.Vector2(x, -z);
  shape.moveTo(...toV(pts[0]).toArray());
  shape.splineThru(pts.slice(1, -1).map(toV));
  shape.lineTo(...toV(pts[pts.length - 1]).toArray());
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape, 18);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x0d2742,
    roughness: 0.16,
    metalness: 0.72,
    emissive: 0x0a1b38,
    emissiveIntensity: 0.55,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = -0.205;
  mesh.receiveShadow = true;
  mesh.name = 'water';
  return mesh;
}

export function buildTerrainDressing(scene, preset) {
  const group = new THREE.Group();
  group.name = 'terrain-dressing';
  scene.add(group);

  // Mid-ground forested hills ring the playable valley. They sit well back
  // from the circuit (the nearest track point is >150 u from every foot) so
  // the whole loop, city and lake stay open under the dusk sky.
  const hillSpecs = [
    { x: 40, z: -650, rx: 360, rz: 150, h: 58, seed: 2 },
    { x: 530, z: -500, rx: 280, rz: 150, h: 68, seed: 5 },
    { x: 720, z: -20, rx: 240, rz: 310, h: 64, seed: 8 },
    { x: 560, z: 640, rx: 330, rz: 170, h: 62, seed: 13 },
    { x: 30, z: 710, rx: 380, rz: 160, h: 54, seed: 17 },
    { x: -820, z: 350, rx: 240, rz: 320, h: 64, seed: 21 },
    { x: -760, z: -220, rx: 230, rz: 240, h: 72, seed: 27 },
    { x: -190, z: -700, rx: 340, rz: 170, h: 76, seed: 33 },
  ];
  const hills = [];
  for (const h of hillSpecs) {
    const m = buildHill(h);
    group.add(m);
    hills.push(m);
  }

  // Distant mountain layers (low-poly silhouettes, back to front draw order is
  // handled by depth; fog softly blends each layer into the dusk sky).
  const farLayer = buildMountainRing({
    radius: 2450, baseR: 620, heightBase: 95, heightAmp: 480, segments: 104, seed: 101,
    footColor: 0x1a1b3a, midColor: 0x2f2c58, topColor: 0x4f447c, snowColor: 0xd9c6e2, snowLine: 300,
  });
  const midLayer = buildMountainRing({
    radius: 1660, baseR: 470, heightBase: 72, heightAmp: 320, segments: 96, seed: 57,
    footColor: 0x172036, midColor: 0x2a2c53, topColor: 0x453f6e, snowColor: 0xb5a7d4, snowLine: 235,
  });
  const nearLayer = buildMountainRing({
    radius: 1110, baseR: 350, heightBase: 48, heightAmp: 165, segments: 84, seed: 23,
    footColor: 0x15212c, midColor: 0x212b43, topColor: 0x323858, snowColor: 0x515983, snowLine: 160,
  });
  group.add(farLayer, midLayer, nearLayer);

  // Lake / river under and beside the bridge straight.
  const water = buildWater();
  group.add(water);

  return {
    group,
    water,
    hills,
    mountains: [farLayer, midLayer, nearLayer],
    setPreset(p) {
      // Segment counts are fixed at build (cheap, static); nothing heavy to swap.
      group.visible = true;
    },
    update(time) {},
  };
}
