// Shared procedural-geometry helpers for Phase 0B scenery dressing.

import * as THREE from 'three';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function canvasTexture(w, h, draw, { repeat = false, anisotropy = 4 } = {}) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d');
  draw(g, w, h);
  const tex = new THREE.CanvasTexture(cv);
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UNIT_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

function partMatrix(x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
  _q.setFromEuler(_e.set(rx, ry, rz));
  _p.set(x, y, z);
  _s.set(sx, sy, sz);
  return new THREE.Matrix4().compose(_p, _q, _s);
}

/** Push a unit-cube part (scaled/rotated/translated) into a merged colored mesh. */
export function addBox(parts, w, h, d, x, y, z, color, ry = 0, rx = 0, rz = 0) {
  parts.push({ geo: UNIT_BOX, matrix: partMatrix(x, y, z, w, h, d, rx, ry, rz), color });
}

/** Push a unit-cylinder part (diameter 1, height 1 along Y) into a merged mesh. */
export function addCyl(parts, diameter, height, x, y, z, color, rx = 0, ry = 0, rz = 0) {
  parts.push({ geo: UNIT_CYL, matrix: partMatrix(x, y, z, diameter, height, diameter, rx, ry, rz), color });
}

/** Push an arbitrary geometry with a transform + vertex color. */
export function addGeo(parts, geo, x, y, z, sx, sy, sz, color, rx = 0, ry = 0, rz = 0) {
  parts.push({ geo, matrix: partMatrix(x, y, z, sx, sy, sz, rx, ry, rz), color });
}

/**
 * Merge parts into one BufferGeometry with position/normal/uv/color.
 * All parts are non-indexed and transformed via their own matrices.
 */
export function mergeParts(parts) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const colors = [];
  const tmpColor = new THREE.Color();
  for (const part of parts) {
    let g = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
    if (part.matrix) g.applyMatrix4(part.matrix);
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    tmpColor.set(part.color === undefined ? 0xffffff : part.color);
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      if (nor) normals.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      else normals.push(0, 1, 0);
      if (uv) uvs.push(uv.getX(i), uv.getY(i));
      else uvs.push(0, 0);
      colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
    }
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  out.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  out.computeBoundingSphere();
  return out;
}

/** Standard vertex-colored material used by merged static props. */
export function coloredMaterial(opts = {}) {
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: opts.roughness ?? 0.88,
    metalness: opts.metalness ?? 0.05,
    flatShading: !!opts.flatShading,
    side: opts.side ?? THREE.FrontSide,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
  });
}

/** Linear interpolation helper. */
export function lerp(a, b, t) { return a + (b - a) * t; }
export function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
export function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
