// Procedural GT race car: geometry and materials only. Keeps the placeholder
// footprint contract (4.2 u hull, 2.7 u across the old wheels, 1.48 u tall,
// 0.42 u wheel radius); physics and collision state stay in physics.js/config.js.

import * as THREE from 'three';

export const WHEEL_RADIUS = 0.42;
export const AXLE_Z = 1.4;           // front axle +1.4, rear axle -1.4
const TRACK_X = 0.99;                // outer tyre face |x|
const FRONT_TYRE_W = 0.32;
const REAR_TYRE_W = 0.36;

const TAU = Math.PI * 2;

// Hull cross-sections, rear (-z) to front (+z). Each is a superellipse ring:
// half-width w, bottom yb, top yt, exponent n (higher = boxier).
const HULL_SECTIONS = [
  { z: -2.10, w: 0.70, yb: 0.34, yt: 0.87, n: 3.0 },
  { z: -2.02, w: 0.86, yb: 0.27, yt: 0.93, n: 3.4 },
  { z: -1.78, w: 0.945, yb: 0.21, yt: 0.98, n: 4.4 },
  { z: -1.40, w: 0.975, yb: 0.20, yt: 1.01, n: 5.0 },
  { z: -1.02, w: 0.945, yb: 0.19, yt: 0.985, n: 4.6 },
  { z: -0.55, w: 0.885, yb: 0.18, yt: 0.945, n: 4.2 },
  { z: 0.00, w: 0.865, yb: 0.18, yt: 0.925, n: 4.0 },
  { z: 0.60, w: 0.88, yb: 0.18, yt: 0.925, n: 4.2 },
  { z: 1.02, w: 0.94, yb: 0.19, yt: 0.93, n: 4.6 },
  { z: 1.40, w: 0.965, yb: 0.20, yt: 0.95, n: 5.0 },
  { z: 1.75, w: 0.92, yb: 0.22, yt: 0.84, n: 4.4 },
  { z: 1.98, w: 0.79, yb: 0.25, yt: 0.715, n: 3.6 },
  { z: 2.10, w: 0.64, yb: 0.29, yt: 0.60, n: 3.0 },
];

// Glass canopy (greenhouse), rear to front. Its lower rings sit buried inside
// the hull so only the greenhouse rises out of the body.
const CANOPY_SECTIONS = [
  { z: -1.46, w: 0.66, yb: 0.84, yt: 0.935, n: 2.6 },
  { z: -1.22, w: 0.655, yb: 0.84, yt: 1.08, n: 2.9 },
  { z: -0.95, w: 0.64, yb: 0.84, yt: 1.205, n: 3.1 },
  { z: -0.62, w: 0.635, yb: 0.84, yt: 1.252, n: 3.2 },
  { z: -0.28, w: 0.645, yb: 0.84, yt: 1.258, n: 3.2 },
  { z: 0.04, w: 0.675, yb: 0.84, yt: 1.19, n: 3.0 },
  { z: 0.36, w: 0.705, yb: 0.84, yt: 1.03, n: 2.8 },
  { z: 0.64, w: 0.72, yb: 0.84, yt: 0.92, n: 2.6 },
];
const ROOF_Z0 = -1.0, ROOF_Z1 = -0.06;
const ROOF_THETA0 = 0.78;            // arc across the canopy top for the painted roof
const ROOF_EXPAND_W = 0.014, ROOF_EXPAND_TOP = 0.016;

function sePoint(sec, a) {
  const n = sec.n ?? 4;
  const e = 2 / n;
  const yc = (sec.yb + sec.yt) / 2;
  const hh = (sec.yt - sec.yb) / 2;
  const ca = Math.cos(a), sa = Math.sin(a);
  const x = sec.w * Math.sign(ca) * Math.pow(Math.abs(ca), e);
  const y = yc + hh * Math.sign(sa) * Math.pow(Math.abs(sa), e);
  return [x, y];
}

function secTopY(sec, x) {
  const n = sec.n ?? 4;
  const yc = (sec.yb + sec.yt) / 2;
  const hh = (sec.yt - sec.yb) / 2;
  const r = Math.min(0.999999, Math.abs(x) / sec.w);
  return yc + hh * Math.pow(1 - Math.pow(r, n), 1 / n);
}

function sampleSections(sections, z) {
  if (z <= sections[0].z) return { ...sections[0] };
  const last = sections[sections.length - 1];
  if (z >= last.z) return { ...last };
  for (let i = 0; i < sections.length - 1; i++) {
    const a = sections[i], b = sections[i + 1];
    if (z >= a.z && z <= b.z) {
      const t = (z - a.z) / (b.z - a.z);
      const out = { z };
      for (const k of ['w', 'yb', 'yt', 'n']) out[k] = a[k] + (b[k] - a[k]) * t;
      return out;
    }
  }
  return { ...last };
}

function roofSection(z) {
  const s = sampleSections(CANOPY_SECTIONS, z);
  return { ...s, w: s.w + ROOF_EXPAND_W, yt: s.yt + ROOF_EXPAND_TOP };
}

function buildLoft(sections, segs = 24) {
  const pos = [], idx = [];
  sections.forEach((s, si) => {
    for (let i = 0; i < segs; i++) {
      const [x, y] = sePoint(s, (i / segs) * TAU);
      pos.push(x, y, s.z);
    }
  });
  for (let si = 0; si < sections.length - 1; si++) {
    for (let i = 0; i < segs; i++) {
      const i2 = (i + 1) % segs;
      const a = si * segs + i, b = si * segs + i2;
      const c = (si + 1) * segs + i, d = (si + 1) * segs + i2;
      idx.push(a, b, c, b, d, c);
    }
  }
  const cap = (si, front) => {
    const s = sections[si];
    const ci = pos.length / 3;
    pos.push(0, (s.yb + s.yt) / 2, s.z);
    const base = si * segs;
    for (let i = 0; i < segs; i++) {
      const i2 = (i + 1) % segs;
      if (front) idx.push(ci, base + i, base + i2);
      else idx.push(ci, base + i2, base + i);
    }
  };
  cap(0, false);
  cap(sections.length - 1, true);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function buildRoofShell(zStations, arcSegs) {
  const cols = arcSegs + 1;
  const pos = [], idx = [];
  zStations.forEach((z) => {
    const sec = roofSection(z);
    for (let j = 0; j < cols; j++) {
      const a = ROOF_THETA0 + (Math.PI - 2 * ROOF_THETA0) * (j / arcSegs);
      const [x, y] = sePoint(sec, a);
      pos.push(x, y, z);
    }
  });
  for (let zi = 0; zi < zStations.length - 1; zi++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = zi * cols + j, b = a + 1, c = a + cols, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function buildStripe(zs, xL, xR, topY, lift) {
  const pos = [], idx = [];
  zs.forEach((z) => {
    pos.push(xL, topY(xL, z) + lift, z, xR, topY(xR, z) + lift, z);
  });
  for (let i = 0; i < zs.length - 1; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function secSideX(sec, y) {
  const n = sec.n ?? 4;
  const yc = (sec.yb + sec.yt) / 2;
  const hh = (sec.yt - sec.yb) / 2;
  const r = Math.min(0.999999, Math.abs(y - yc) / hh);
  return sec.w * Math.pow(1 - Math.pow(r, n), 1 / n);
}

function buildFlankDecal(z0, z1, y0, y1, side, offset, nz = 8, ny = 8) {
  const pos = [], uvs = [], idx = [];
  for (let i = 0; i <= nz; i++) {
    const z = z0 + (z1 - z0) * (i / nz);
    const sec = sampleSections(HULL_SECTIONS, z);
    for (let j = 0; j <= ny; j++) {
      const y = y0 + (y1 - y0) * (j / ny);
      const x = (secSideX(sec, y) + offset) * side;
      pos.push(x, y, z);
      // Right flank (+x): viewer's left is +z; left flank (-x): left is -z.
      const u = side > 0 ? (z1 - z) / (z1 - z0) : (z - z0) / (z1 - z0);
      uvs.push(u, j / ny);
    }
  }
  const cols = ny + 1;
  for (let i = 0; i < nz; i++) {
    for (let j = 0; j < ny; j++) {
      const a = i * cols + j, b = a + 1, c = a + cols, d = c + 1;
      if (side > 0) idx.push(a, b, c, b, d, c);
      else idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function makeRoundelTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, 256, 256);
  g.beginPath(); g.arc(128, 128, 116, 0, Math.PI * 2);
  g.fillStyle = '#f1ead8'; g.fill();
  g.lineWidth = 12; g.strokeStyle = '#14161b'; g.stroke();
  g.fillStyle = '#14161b';
  g.font = "900 124px 'Segoe UI', Arial, sans-serif";
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('07', 128, 138);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Sweep a closed [x, r] profile around a wheel centre (z, y) in the YZ plane.
// Used for the 3D fender flares and the dark arch liners.
function sweepArch(zc, yc, profile, a0, a1, steps, side) {
  const prof = profile.map(([x, r]) => [x * side, r]);
  const P = prof.length;
  const pos = [], idx = [];
  for (let k = 0; k <= steps; k++) {
    const a = a0 + (a1 - a0) * (k / steps);
    const ca = Math.cos(a), sa = Math.sin(a);
    for (let j = 0; j < P; j++) {
      const [x, r] = prof[j];
      pos.push(x, yc + r * sa, zc + r * ca);
    }
  }
  for (let k = 0; k < steps; k++) {
    for (let j = 0; j < P; j++) {
      const j2 = (j + 1) % P;
      const a = k * P + j, b = k * P + j2, c = (k + 1) * P + j, d = (k + 1) * P + j2;
      idx.push(a, b, c, b, d, c);
    }
  }
  for (const k of [0, steps]) {
    const base = k * P;
    const ci = pos.length / 3;
    let cx = 0, cy = 0, cz = 0;
    for (let j = 0; j < P; j++) {
      cx += pos[(base + j) * 3]; cy += pos[(base + j) * 3 + 1]; cz += pos[(base + j) * 3 + 2];
    }
    pos.push(cx / P, cy / P, cz / P);
    for (let j = 0; j < P; j++) {
      const j2 = (j + 1) % P;
      idx.push(ci, base + j, base + j2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function makeShape(pts) {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  s.closePath();
  return s;
}

function plateXZ(points, thickness, yTop, bevel = 0) {
  const geo = new THREE.ExtrudeGeometry(makeShape(points), {
    depth: thickness, bevelEnabled: bevel > 0, bevelThickness: bevel,
    bevelSize: bevel, bevelSegments: 2, steps: 1, curveSegments: 6,
  });
  geo.rotateX(Math.PI / 2);
  geo.computeBoundingBox();
  geo.translate(0, yTop - geo.boundingBox.max.y, 0);
  return geo;
}

function extrudeX(shape, thickness, bevel = 0) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness, bevelEnabled: bevel > 0, bevelThickness: bevel,
    bevelSize: bevel, bevelSegments: 2, steps: 1, curveSegments: 10,
  });
  geo.translate(0, 0, -thickness / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeBoundingBox();
  geo.translate(-(geo.boundingBox.min.x + geo.boundingBox.max.x) / 2, 0, 0);
  return geo;
}

function box(w, h, d) { return new THREE.BoxGeometry(w, h, d); }

function xform(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const e = new THREE.Euler(rx, ry, rz, 'YXZ');
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(e),
    new THREE.Vector3(1, 1, 1)
  );
}

// Phase 2 PBR: clearcoat paint/glass/carbon plus an explicit envMapIntensity
// (read by applyEnvironment in assets.js) so the car picks up strong HDRI
// reflections while the world keeps a subtle IBL contribution.
function lockEnv(mat, intensity) {
  mat.envMapIntensity = intensity;
  mat.userData.envMapIntensity = intensity;
  return mat;
}

function makeMaterials(paintColor = 0xb0111d) {
  // All clearcoat paints/glass/carbon/calipers use DoubleSide so they share a
  // single compiled shader variant; the closed meshes render the same as with
  // FrontSide and save a second cold-compile program.
  const paint = {
    color: paintColor, metalness: 0.55, roughness: 0.3,
    clearcoat: 1.0, clearcoatRoughness: 0.035, side: THREE.DoubleSide,
  };
  return {
    paint: lockEnv(new THREE.MeshPhysicalMaterial(paint), 1.25),
    paintDS: lockEnv(new THREE.MeshPhysicalMaterial({ ...paint }), 1.25),
    carbon: lockEnv(new THREE.MeshPhysicalMaterial({
      color: 0x121418, metalness: 0.4, roughness: 0.38,
      clearcoat: 0.85, clearcoatRoughness: 0.07, side: THREE.DoubleSide,
    }), 0.95),
    dark: lockEnv(new THREE.MeshStandardMaterial({ color: 0x0b0d11, metalness: 0.25, roughness: 0.55 }), 0.45),
    darkDS: lockEnv(new THREE.MeshStandardMaterial({ color: 0x0b0d11, metalness: 0.25, roughness: 0.55, side: THREE.DoubleSide }), 0.45),
    glass: lockEnv(new THREE.MeshPhysicalMaterial({
      color: 0x070b10, metalness: 0.85, roughness: 0.06,
      clearcoat: 1.0, clearcoatRoughness: 0.02, side: THREE.DoubleSide,
    }), 1.5),
    stripe: lockEnv(new THREE.MeshPhysicalMaterial({
      color: 0xefe6cf, metalness: 0.15, roughness: 0.35,
      clearcoat: 0.8, clearcoatRoughness: 0.05, side: THREE.DoubleSide,
    }), 0.85),
    chrome: lockEnv(new THREE.MeshStandardMaterial({ color: 0xd4d9e2, metalness: 1.0, roughness: 0.12 }), 1.5),
    rim: lockEnv(new THREE.MeshStandardMaterial({ color: 0xc3cad6, metalness: 1.0, roughness: 0.22 }), 1.3),
    rimDS: lockEnv(new THREE.MeshStandardMaterial({ color: 0x6f7783, metalness: 0.9, roughness: 0.4, side: THREE.DoubleSide }), 0.7),
    rubber: lockEnv(new THREE.MeshStandardMaterial({ color: 0x141619, metalness: 0.0, roughness: 0.94 }), 0.35),
    disc: lockEnv(new THREE.MeshStandardMaterial({ color: 0x7a818b, metalness: 0.95, roughness: 0.38 }), 0.9),
    caliper: lockEnv(new THREE.MeshPhysicalMaterial({
      color: 0xd12022, metalness: 0.25, roughness: 0.35,
      clearcoat: 0.9, clearcoatRoughness: 0.08, side: THREE.DoubleSide,
    }), 0.9),
    lightW: lockEnv(new THREE.MeshStandardMaterial({ color: 0xe8f1ff, emissive: 0xd7e8ff, emissiveIntensity: 2.6, roughness: 0.2, metalness: 0.1 }), 0.5),
    lightR: lockEnv(new THREE.MeshStandardMaterial({ color: 0x3c0508, emissive: 0xff1a2a, emissiveIntensity: 3.4, roughness: 0.3, metalness: 0.1 }), 0.5),
  };
}

function addTo(buckets, key, geo, matrix = null) {
  if (!buckets[key]) buckets[key] = [];
  buckets[key].push({ geo, matrix });
}

function buildMergedMesh(items, material, name) {
  const positions = [], normals = [], uvs = [];
  for (const it of items) {
    let g = it.geo.index ? it.geo.toNonIndexed() : it.geo.clone();
    if (it.matrix) g.applyMatrix4(it.matrix);
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const u = g.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      if (n) normals.push(n.getX(i), n.getY(i), n.getZ(i)); else normals.push(0, 1, 0);
      if (u) uvs.push(u.getX(i), u.getY(i)); else uvs.push(0, 0);
    }
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildWheelTemplate(kind) {
  const halfW = (kind === 'front' ? FRONT_TYRE_W : REAR_TYRE_W) / 2;
  const buckets = {};

  const tp = [
    [0.255, -halfW + 0.004], [0.305, -halfW], [0.375, -halfW + 0.010], [0.408, -halfW + 0.038],
    [0.42, -halfW + 0.085], [0.42, halfW - 0.085], [0.408, halfW - 0.038], [0.375, halfW - 0.010],
    [0.305, halfW], [0.255, halfW - 0.004],
  ].map(([r, a]) => new THREE.Vector2(r, a));
  const tyre = new THREE.LatheGeometry(tp, 28);
  tyre.rotateZ(Math.PI / 2);
  addTo(buckets, 'rubber', tyre);

  const ring = new THREE.TorusGeometry(0.335, 0.008, 6, 32);
  ring.rotateY(Math.PI / 2);
  ring.translate(halfW - 0.006, 0, 0);
  addTo(buckets, 'stripe', ring);

  const barrel = new THREE.CylinderGeometry(0.262, 0.262, (kind === 'front' ? FRONT_TYRE_W : REAR_TYRE_W) * 0.78, 24, 1, true);
  barrel.rotateZ(Math.PI / 2);
  addTo(buckets, 'rimDS', barrel);

  const lip = new THREE.TorusGeometry(0.262, 0.013, 8, 28);
  lip.rotateY(Math.PI / 2);
  lip.translate(halfW - 0.028, 0, 0);
  addTo(buckets, 'rim', lip);

  for (let k = 0; k < 7; k++) {
    const spoke = box(0.034, 0.222, 0.046);
    spoke.translate(halfW - 0.062, 0.146, 0);
    spoke.rotateX((k / 7) * TAU + 0.22);
    addTo(buckets, 'rim', spoke);
  }

  const hub = new THREE.CylinderGeometry(0.064, 0.064, 0.055, 16);
  hub.rotateZ(Math.PI / 2);
  hub.translate(halfW - 0.048, 0, 0);
  addTo(buckets, 'rim', hub);
  const cap = new THREE.CylinderGeometry(0.03, 0.03, 0.022, 12);
  cap.rotateZ(Math.PI / 2);
  cap.translate(halfW - 0.014, 0, 0);
  addTo(buckets, 'caliper', cap);

  const disc = new THREE.CylinderGeometry(0.205, 0.205, 0.026, 24);
  disc.rotateZ(Math.PI / 2);
  disc.translate(halfW - 0.112, 0, 0);
  addTo(buckets, 'disc', disc);

  return { buckets, halfW };
}

function buildCaliperGeo(halfW, side) {
  // Static red caliper clamped over the top of the disc (not spinning).
  const g = box(0.075, 0.075, 0.15);
  g.translate(side * (halfW - 0.112), 0.152, 0);
  return g;
}

function buildBodyBuckets() {
  const buckets = {};

  addTo(buckets, 'paint', buildLoft(HULL_SECTIONS, 24));
  addTo(buckets, 'glass', buildLoft(CANOPY_SECTIONS, 24));
  const roofZs = [];
  for (let i = 0; i <= 9; i++) roofZs.push(ROOF_Z0 + (ROOF_Z1 - ROOF_Z0) * (i / 9));
  addTo(buckets, 'paintDS', buildRoofShell(roofZs, 12));

  addTo(buckets, 'dark', box(1.52, 0.10, 3.6), xform(0, 0.155, 0));

  const flare = [
    [0.80, 0.455], [0.93, 0.472], [1.005, 0.504], [1.034, 0.538],
    [1.005, 0.570], [0.915, 0.588], [0.80, 0.596],
  ];
  const liner = [[0.70, 0.458], [0.965, 0.464]];
  for (const side of [-1, 1]) {
    for (const zc of [AXLE_Z, -AXLE_Z]) {
      addTo(buckets, 'paintDS', sweepArch(zc, WHEEL_RADIUS, flare, -0.38, Math.PI + 0.38, 22, side));
      addTo(buckets, 'darkDS', sweepArch(zc, WHEEL_RADIUS, liner, -0.15, Math.PI + 0.15, 18, side));
    }
  }

  for (const side of [-1, 1]) {
    addTo(buckets, 'carbon', box(0.11, 0.085, 2.04), xform(side * 0.875, 0.215, 0));
  }

  addTo(buckets, 'carbon', plateXZ([
    [0.64, 1.70], [0.64, 1.86], [0.88, 1.94], [0.86, 2.10], [0.60, 2.19],
    [0, 2.20], [-0.60, 2.19], [-0.86, 2.10], [-0.88, 1.94], [-0.64, 1.86], [-0.64, 1.70],
  ], 0.035, 0.165, 0.008));
  for (const side of [-1, 1]) {
    addTo(buckets, 'carbon', box(0.025, 0.12, 0.30), xform(side * 0.875, 0.225, 1.99, 0, side * -0.10, 0));
  }

  addTo(buckets, 'dark', box(1.0, 0.135, 0.07), xform(0, 0.385, 2.108));
  addTo(buckets, 'carbon', box(0.94, 0.016, 0.02), xform(0, 0.405, 2.147));

  for (const side of [-1, 1]) {
    const hl = xform(side * 0.435, 0.622, 2.045, -0.48, side * 0.42, 0);
    const bezel = box(0.37, 0.095, 0.05); bezel.translate(0, 0, -0.004);
    addTo(buckets, 'dark', bezel, hl);
    const lens = box(0.30, 0.044, 0.032); lens.translate(0, 0.002, 0.016);
    addTo(buckets, 'lightW', lens, hl);
  }

  for (const side of [-1, 1]) {
    const z = 1.20, x = side * 0.27;
    const sec = sampleSections(HULL_SECTIONS, z);
    const y = secTopY(sec, x) + 0.008;
    addTo(buckets, 'dark', box(0.20, 0.014, 0.28), xform(x, y, z, 0.10, 0, 0));
  }

  addTo(buckets, 'carbon', box(0.028, 0.065, 0.15), xform(0, 1.293, -0.84, -0.22, 0, 0));

  for (const side of [-1, 1]) {
    addTo(buckets, 'dark', box(0.14, 0.028, 0.05), xform(side * 0.89, 0.955, 0.50, 0, 0, side * -0.32));
    addTo(buckets, 'paint', box(0.175, 0.082, 0.13), xform(side * 0.985, 1.00, 0.485, 0, side * -0.12, 0));
    addTo(buckets, 'dark', box(0.13, 0.058, 0.012), xform(side * 0.985, 1.00, 0.415, 0, side * -0.12, 0));
  }

  for (const side of [-1, 1]) {
    addTo(buckets, 'paint', box(0.11, 0.19, 0.40), xform(side * 0.875, 0.60, -0.70));
    addTo(buckets, 'dark', box(0.075, 0.13, 0.31), xform(side * 0.905, 0.61, -0.70, 0, 0, side * -0.08));
  }

  addTo(buckets, 'dark', box(1.24, 0.09, 0.06), xform(0, 0.795, -2.108));
  addTo(buckets, 'lightR', box(1.14, 0.042, 0.032), xform(0, 0.795, -2.135));
  for (const side of [-1, 1]) {
    addTo(buckets, 'lightR', box(0.042, 0.135, 0.032), xform(side * 0.575, 0.742, -2.135));
  }

  addTo(buckets, 'carbon', box(1.50, 0.20, 0.14), xform(0, 0.365, -2.06));
  addTo(buckets, 'carbon', box(1.50, 0.04, 0.44), xform(0, 0.22, -1.99, 0.24, 0, 0));
  for (let i = -2; i <= 2; i++) {
    addTo(buckets, 'carbon', box(0.028, 0.16, 0.42), xform(i * 0.28, 0.19, -1.99, 0.24, 0, 0));
  }

  for (const side of [-1, 1]) {
    for (const dx of [0.20, 0.33]) {
      addTo(buckets, 'chrome', new THREE.CylinderGeometry(0.052, 0.052, 0.15, 14), xform(side * dx, 0.30, -2.145, Math.PI / 2, 0, 0));
      addTo(buckets, 'dark', new THREE.CircleGeometry(0.041, 14), xform(side * dx, 0.30, -2.222, 0, Math.PI, 0));
    }
  }

  const wingShape = new THREE.Shape();
  wingShape.moveTo(0.20, 0.004);
  wingShape.bezierCurveTo(0.14, 0.052, 0.02, 0.058, -0.20, 0.030);
  wingShape.lineTo(-0.20, 0.020);
  wingShape.bezierCurveTo(0.0, 0.004, 0.12, -0.012, 0.20, 0.004);
  addTo(buckets, 'carbon', extrudeX(wingShape, 1.72, 0.004), xform(0, 1.155, -1.93, 0.14, 0, 0));
  const endplateShape = makeShape([
    [-0.25, -0.075], [0.225, -0.045], [0.235, 0.135], [-0.05, 0.165], [-0.25, 0.12],
  ]);
  for (const side of [-1, 1]) {
    addTo(buckets, 'carbon', extrudeX(endplateShape, 0.028, 0.004), xform(side * 0.86, 1.17, -1.93, 0.10, 0, 0));
    addTo(buckets, 'carbon', box(0.036, 0.24, 0.20), xform(side * 0.44, 1.06, -1.92, 0.10, 0, 0));
  }

  const stripeXs = [[-0.165, -0.065], [0.065, 0.165]];
  const hullTop = (x, z) => secTopY(sampleSections(HULL_SECTIONS, z), x);
  const roofTop = (x, z) => secTopY(roofSection(z), x);
  const zsOf = (z0, z1, n) => Array.from({ length: n + 1 }, (_, i) => z0 + (z1 - z0) * (i / n));
  for (const [xL, xR] of stripeXs) {
    addTo(buckets, 'stripe', buildStripe(zsOf(-2.06, -1.48, 6), xL, xR, hullTop, 0.008));
    addTo(buckets, 'stripe', buildStripe(zsOf(0.70, 1.99, 12), xL, xR, hullTop, 0.008));
    addTo(buckets, 'stripe', buildStripe(zsOf(ROOF_Z0, ROOF_Z1, 9), xL, xR, roofTop, 0.006));
  }

  return buckets;
}

export function buildCarModel({ paintColor = 0xb0111d } = {}) {
  const mats = makeMaterials(paintColor);
  const buckets = buildBodyBuckets();

  const group = new THREE.Group();
  group.name = 'car';
  for (const key of Object.keys(buckets)) {
    group.add(buildMergedMesh(buckets[key], mats[key], `car-${key}`));
  }

  {
    const decalMat = new THREE.MeshStandardMaterial({
      map: makeRoundelTexture(), transparent: true, depthWrite: false,
      roughness: 0.42, metalness: 0.15,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      envMapIntensity: 0.6,
    });
    decalMat.userData.envMapIntensity = 0.6;
    for (const side of [-1, 1]) {
      const decal = new THREE.Mesh(buildFlankDecal(-0.27, 0.17, 0.38, 0.80, side, 0.006, 6, 6), decalMat);
      decal.name = `car-roundel-${side > 0 ? 'r' : 'l'}`;
      decal.renderOrder = 2;
      group.add(decal);
    }
  }

  const wheels = [];
  const frontPivots = [];
  const templates = { front: null, rear: null };
  for (const kind of ['front', 'rear']) {
    const { buckets: wb } = buildWheelTemplate(kind);
    const meshes = [];
    for (const key of Object.keys(wb)) {
      meshes.push(buildMergedMesh(wb[key], mats[key], `wheel-${kind}-${key}`));
    }
    templates[kind] = meshes;
  }
  const halfWs = { front: FRONT_TYRE_W / 2, rear: REAR_TYRE_W / 2 };

  for (const [z, kind, isFront] of [[AXLE_Z, 'front', true], [-AXLE_Z, 'rear', false]]) {
    for (const side of [-1, 1]) {
      const halfW = halfWs[kind];
      const wx = side * (TRACK_X - halfW);
      const spin = new THREE.Group();
      spin.name = `wheel-${kind}-${side > 0 ? 'r' : 'l'}`;
      const content = new THREE.Group();
      content.rotation.y = side < 0 ? Math.PI : 0;
      for (const proto of templates[kind]) {
        const m = new THREE.Mesh(proto.geometry, proto.material);
        m.castShadow = true; m.receiveShadow = true;
        content.add(m);
      }
      spin.add(content);
      const caliper = new THREE.Mesh(buildCaliperGeo(halfW, side), mats.caliper);
      caliper.castShadow = true;
      caliper.name = `caliper-${kind}-${side > 0 ? 'r' : 'l'}`;

      if (isFront) {
        const pivot = new THREE.Group();
        pivot.name = `pivot-${kind}-${side > 0 ? 'r' : 'l'}`;
        pivot.position.set(wx, WHEEL_RADIUS, z);
        pivot.add(spin, caliper);
        group.add(pivot);
        frontPivots.push(pivot);
      } else {
        spin.position.set(wx, WHEEL_RADIUS, z);
        caliper.position.set(wx, WHEEL_RADIUS, z);
        group.add(spin, caliper);
      }
      wheels.push(spin);
    }
  }

  // Summary for the debug hook (triangle count of the whole car group).
  let triangles = 0, meshes = 0;
  group.traverse((o) => {
    if (o.isMesh) {
      meshes++;
      const g = o.geometry;
      triangles += (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    }
  });

  return {
    group,
    wheels,
    frontPivots,
    stats: { meshes, triangles: Math.round(triangles) },
  };
}

// Lightweight opponent car model: the same body geometry and silhouette as the
// player car, merged into a handful of material-grouped meshes (paint/dark/
// glass/lights plus one combined roundel decal). Wheels are instanced separately
// by opponent-wheels.js so all three opponents share four wheel draw calls.
let opponentResources = null;
function getOpponentResources() {
  if (opponentResources) return opponentResources;
  const decalMat = new THREE.MeshStandardMaterial({
    map: makeRoundelTexture(), transparent: true, depthWrite: false,
    roughness: 0.42, metalness: 0.15,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    envMapIntensity: 0.6,
  });
  decalMat.userData.envMapIntensity = 0.6;
  opponentResources = {
    paint: lockEnv(new THREE.MeshPhysicalMaterial({
      color: 0xffffff, vertexColors: true, metalness: 0.55, roughness: 0.3,
      clearcoat: 1.0, clearcoatRoughness: 0.035, side: THREE.DoubleSide,
    }), 1.25),
    dark: lockEnv(new THREE.MeshPhysicalMaterial({
      color: 0xffffff, vertexColors: true, metalness: 0.4, roughness: 0.38,
      clearcoat: 0.85, clearcoatRoughness: 0.07, side: THREE.DoubleSide,
    }), 0.95),
    glass: lockEnv(new THREE.MeshPhysicalMaterial({
      color: 0x070b10, metalness: 0.85, roughness: 0.06,
      clearcoat: 1.0, clearcoatRoughness: 0.02, side: THREE.DoubleSide,
    }), 1.5),
    lightW: lockEnv(new THREE.MeshStandardMaterial({
      color: 0xe8f1ff, emissive: 0xd7e8ff, emissiveIntensity: 2.6,
      roughness: 0.2, metalness: 0.1,
    }), 0.5),
    lightR: lockEnv(new THREE.MeshStandardMaterial({
      color: 0x3c0508, emissive: 0xff1a2a, emissiveIntensity: 3.4,
      roughness: 0.3, metalness: 0.1,
    }), 0.5),
    decal: decalMat,
    wheelRubber: lockEnv(new THREE.MeshStandardMaterial({
      color: 0x141619, metalness: 0.0, roughness: 0.94,
    }), 0.35),
    wheelRim: lockEnv(new THREE.MeshPhysicalMaterial({
      color: 0xffffff, vertexColors: true, metalness: 0.85, roughness: 0.28,
      clearcoat: 0.4, clearcoatRoughness: 0.16, side: THREE.DoubleSide,
    }), 1.1),
  };
  return opponentResources;
}

// Merges geometry lists into one non-indexed BufferGeometry, optionally baking
// a flat linear vertex colour per source item so mixed trim materials can share
// a single draw call.
function buildColoredGeometry(items, withColor = true) {
  const positions = [], normals = [], uvs = [], colors = [];
  for (const it of items) {
    let g = it.geo.index ? it.geo.toNonIndexed() : it.geo.clone();
    if (it.matrix) g.applyMatrix4(it.matrix);
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const u = g.getAttribute('uv');
    const c = withColor ? new THREE.Color(it.color === undefined ? 0xffffff : it.color) : null;
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      if (n) normals.push(n.getX(i), n.getY(i), n.getZ(i)); else normals.push(0, 1, 0);
      if (u) uvs.push(u.getX(i), u.getY(i)); else uvs.push(0, 0);
      if (c) colors.push(c.r, c.g, c.b);
    }
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (withColor) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeBoundingSphere();
  return geo;
}

function collectColored(buckets, specs) {
  const items = [];
  for (const [key, color] of specs) {
    for (const it of buckets[key] || []) items.push({ geo: it.geo, matrix: it.matrix, color });
  }
  return items;
}

export function buildOpponentCarModel({ paintColor = 0xb0111d } = {}) {
  const mats = getOpponentResources();
  const b = buildBodyBuckets();

  const paintGeo = buildColoredGeometry(collectColored(b, [
    ['paint', paintColor], ['paintDS', paintColor], ['stripe', 0xefe6cf],
  ]));
  const darkItems = collectColored(b, [
    ['dark', 0x0b0d11], ['darkDS', 0x0b0d11], ['carbon', 0x121418], ['chrome', 0xd4d9e2],
  ]);
  const halfWs = { front: FRONT_TYRE_W / 2, rear: REAR_TYRE_W / 2 };
  for (const [z, kind] of [[AXLE_Z, 'front'], [-AXLE_Z, 'rear']]) {
    const halfW = halfWs[kind];
    for (const side of [-1, 1]) {
      const wx = side * (TRACK_X - halfW);
      darkItems.push({
        geo: buildCaliperGeo(halfW, side),
        matrix: new THREE.Matrix4().makeTranslation(wx, WHEEL_RADIUS, z),
        color: 0xd12022,
      });
    }
  }
  const darkGeo = buildColoredGeometry(darkItems, true);
  const glassGeo = buildColoredGeometry(collectColored(b, [['glass', 0xffffff]]), false);
  const lightWGeo = buildColoredGeometry(collectColored(b, [['lightW', 0xffffff]]), false);
  const lightRGeo = buildColoredGeometry(collectColored(b, [['lightR', 0xffffff]]), false);

  const group = new THREE.Group();
  group.name = 'car';
  const addMesh = (geo, material, name, castShadow = true, receiveShadow = true) => {
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    group.add(mesh);
    return mesh;
  };
  addMesh(paintGeo, mats.paint, 'car-opp-paint');
  addMesh(darkGeo, mats.dark, 'car-opp-dark');
  addMesh(glassGeo, mats.glass, 'car-opp-glass');
  addMesh(lightWGeo, mats.lightW, 'car-opp-lightW');
  addMesh(lightRGeo, mats.lightR, 'car-opp-lightR');

  const decalGeo = buildColoredGeometry([
    { geo: buildFlankDecal(-0.27, 0.17, 0.38, 0.80, -1, 0.006, 6, 6) },
    { geo: buildFlankDecal(-0.27, 0.17, 0.38, 0.80, 1, 0.006, 6, 6) },
  ], false);
  const decal = addMesh(decalGeo, mats.decal, 'car-opp-roundels', false, false);
  decal.renderOrder = 2;

  let triangles = 0, meshes = 0;
  group.traverse((o) => {
    if (o.isMesh) {
      meshes++;
      const g = o.geometry;
      triangles += (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    }
  });

  return {
    group,
    wheels: [],
    frontPivots: [],
    stats: { meshes, triangles: Math.round(triangles) },
  };
}

let opponentWheelGeometries = null;
export function getOpponentWheelGeometries() {
  if (opponentWheelGeometries) return opponentWheelGeometries;
  const mats = getOpponentResources();
  const makeKind = (kind, z) => {
    const { buckets, halfW } = buildWheelTemplate(kind);
    const rubber = buildColoredGeometry(collectColored(buckets, [['rubber', 0xffffff]]), false);
    const rimItems = collectColored(buckets, [
      ['stripe', 0xefe6cf], ['rimDS', 0x6f7783], ['rim', 0xc3cad6],
      ['caliper', 0xd12022], ['disc', 0x7a818b],
    ]);
    const rim = buildColoredGeometry(rimItems, true);
    return { rubber, rim, halfW, z, trackX: TRACK_X };
  };
  opponentWheelGeometries = {
    front: makeKind('front', AXLE_Z),
    rear: makeKind('rear', -AXLE_Z),
    materials: { rubber: mats.wheelRubber, rim: mats.wheelRim },
  };
  return opponentWheelGeometries;
}
