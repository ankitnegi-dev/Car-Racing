// Track surface + start-gantry visuals (procedural + Phase 2 CC0 PBR maps).
//
// Replaces the placeholder road/curb ribbons and two gantry posts from
// Phase 0A while keeping every gameplay-facing value in track.js untouched:
// the road stays 16 u wide (halfW = 8), the curb footprint stays 1.5 u outside
// each road edge, the road surface stays at ROAD_Y = 0.04, and the start line
// stays centred on sample 0. The gantry frame is built around the existing
// signage banner (width 18.4, y 7.2, +-0.34 offset) and five light pods
// (y 6.55) so nothing from signage.js has to move.
//
// Phase 2: the road uses Poly Haven's CC0 "asphalt_pit_lane" diffuse/normal/ARM
// maps (with lane markings composited over the diffuse), the gantry truss uses
// "blue_metal_plate" and the plinths "concrete_floor_worn_001" (see assets.js).

import * as THREE from 'three';
import { mulberry32 } from './dressing-utils.js';

export const ROAD_Y = 0.04;
export const CURB_WIDTH = 1.5;
const GROUND_Y = -0.25;
const ROAD_TILES = 450;
const CURB_TILES = 650;
const ROAD_PBR_COLS = 4;      // 4 u square PBR tile across the 16 u road
const ROAD_PBR_TILE = 4;      // world size of one PBR repeat (u)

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

// Composite the CC0 asphalt albedo with the Phase 1 lane markings. The canvas
// covers one road tile (16 u wide x roadLen / ROAD_TILES long) and tiles the
// 1K asphalt every 4 u, matching the normal/ARM map repeat exactly.
function makeRoadColorTexture(asphaltMap, tileLen, aniso = 8) {
  const W = 1024;
  const H = Math.round(W * (tileLen / 16));
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const tile = W / ROAD_PBR_COLS; // 256 px = 4 world units
  for (let row = 0; row * tile < H; row++) {
    for (let col = 0; col < ROAD_PBR_COLS; col++) {
      g.drawImage(asphaltMap.image, col * tile, row * tile, tile, tile);
    }
  }

  // Lane markings are authored in a 512 x 512 reference space (Phase 1) and
  // scaled to the composite's aspect so world-space widths/lengths are kept.
  const rnd = mulberry32(0xa5fa17);
  g.save();
  g.scale(W / 512, H / 512);

  // Faint broad tonal variation so the repeated 4 u tile reads less uniform.
  for (let i = 0; i < 16; i++) {
    const x = rnd() * 512, y = rnd() * 512, r = 36 + rnd() * 120;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    const dark = rnd() < 0.55;
    grad.addColorStop(0, dark ? 'rgba(10,11,15,0.16)' : 'rgba(120,120,128,0.08)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Rubbered-in wheel tracks at u ~ 0.27 / 0.73 of the road width.
  for (const u of [0.27, 0.73]) {
    const cx = u * 512;
    const grad = g.createLinearGradient(cx - 78, 0, cx + 78, 0);
    grad.addColorStop(0, 'rgba(6,6,9,0)');
    grad.addColorStop(0.5, 'rgba(6,6,9,0.20)');
    grad.addColorStop(1, 'rgba(6,6,9,0)');
    g.fillStyle = grad;
    g.fillRect(cx - 78, 0, 156, 512);
  }

  // Crisp white edge lines with a little wear.
  const lineW = 9;
  for (const x0 of [8, 512 - 8 - lineW]) {
    g.fillStyle = 'rgba(238,238,232,0.95)';
    g.fillRect(x0, 0, lineW, 512);
    for (let i = 0; i < 80; i++) {
      g.fillStyle = `rgba(40,40,46,${(0.22 + rnd() * 0.5).toFixed(2)})`;
      g.fillRect(x0 + rnd() * lineW, rnd() * 512, 1 + rnd() * 2, 1 + rnd() * 5);
    }
    g.fillStyle = 'rgba(14,15,19,0.3)';
    g.fillRect(x0 < 256 ? x0 + lineW : x0 - 1, 0, 1, 512);
  }

  // Dashed yellow centre line, same 2-dash rhythm per road tile as Phase 1.
  for (const y0 of [20, 150]) {
    g.fillStyle = 'rgba(216,182,54,0.94)';
    g.fillRect(256 - 5, y0, 10, 90);
    for (let i = 0; i < 30; i++) {
      g.fillStyle = `rgba(40,40,46,${(0.22 + rnd() * 0.42).toFixed(2)})`;
      g.fillRect(256 - 5 + rnd() * 10, y0 + rnd() * 90, 1 + rnd() * 2, 1 + rnd() * 4);
    }
  }
  g.restore();

  const tex = new THREE.CanvasTexture(cv);
  tex.name = 'road-asphalt-livery';
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  return tex;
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

function makeCheckerTexture() {
  const rnd = mulberry32(0x574a27);
  return seededCanvas(512, 64, (g, w, h) => {
    const cols = 16, rows = 2;
    const cw = w / cols, ch = h / rows;
    for (let x = 0; x < cols; x++) {
      for (let y = 0; y < rows; y++) {
        g.fillStyle = (x + y) % 2 === 0 ? '#f3f3f0' : '#101216';
        g.fillRect(x * cw, y * ch, cw + 0.5, ch + 0.5);
      }
    }
    // Light rubber wear so it doesn't look like a pasted sticker.
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(28,29,34,${(0.06 + rnd() * 0.16).toFixed(2)})`;
      g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 7, 1 + rnd() * 2);
    }
    g.fillStyle = 'rgba(10,11,14,0.35)';
    g.fillRect(0, 0, w, 2);
    g.fillRect(0, h - 2, w, 2);
  });
}

function makeHazardTexture() {
  return seededCanvas(128, 32, (g, w, h) => {
    g.fillStyle = '#e7b322';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#15171c';
    for (let x = -h; x < w + h; x += 32) {
      g.beginPath();
      g.moveTo(x, h); g.lineTo(x + 14, h); g.lineTo(x + 14 + h, 0); g.lineTo(x + h, 0);
      g.closePath(); g.fill();
    }
  }, { repeat: true });
}

// --------------------------- geometry helpers --------------------------------
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
const _up = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _pos = new THREE.Vector3();

// Queue a box beam from point a to point b with cross-section sx x sz.
function pushBeam(list, a, b, sx = 0.07, sz = 0.07) {
  _dir.subVectors(b, a);
  const len = _dir.length();
  if (len < 1e-4) return;
  _mid.addVectors(a, b).multiplyScalar(0.5);
  _quat.setFromUnitVectors(_up, _dir.multiplyScalar(1 / len));
  _scale.set(sx, len, sz);
  list.push({ pos: _mid.clone(), quat: _quat.clone(), scale: _scale.clone() });
}

function pushBoxAt(list, x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) {
  _pos.set(x, y, z);
  _quat.setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
  _scale.set(sx, sy, sz);
  list.push({ pos: _pos.clone(), quat: _quat.clone(), scale: _scale.clone() });
}

// World-space projection scale for merged box geometry: one PBR texture
// repeat spans 2 world units. Faces are flat, so picking the dominant normal
// axis yields continuous UVs across every beam and plinth.
const UV_WORLD_SCALE = 0.5;

function mergedMesh(list, material, name) {
  const positions = [];
  const unitPos = UNIT_BOX.getAttribute('position');
  for (const it of list) {
    _mat.compose(it.pos, it.quat, it.scale);
    for (let i = 0; i < unitPos.count; i++) {
      _pos.fromBufferAttribute(unitPos, i).applyMatrix4(_mat);
      positions.push(_pos.x, _pos.y, _pos.z);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  const normals = geo.getAttribute('normal');
  const uvs = new Float32Array((positions.length / 3) * 2);
  for (let i = 0; i < positions.length / 3; i++) {
    const nx = Math.abs(normals.getX(i)), ny = Math.abs(normals.getY(i)), nz = Math.abs(normals.getZ(i));
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    let u, v;
    if (ny >= nx && ny >= nz) { u = x; v = z; }
    else if (nx >= nz) { u = z; v = y; }
    else { u = x; v = y; }
    uvs[i * 2] = u * UV_WORLD_SCALE;
    uvs[i * 2 + 1] = v * UV_WORLD_SCALE;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// ------------------------------ main builder ---------------------------------
export function createTrackDetail(scene, {
  centerSamples, tangentSamples, roadsidePoint, halfW, TRACK_SAMPLES,
  textures, length,
}) {
  if (!textures || !textures.asphalt || !textures.concrete || !textures.metal) {
    throw new Error('createTrackDetail: PBR textures are required (see assets.js)');
  }
  const group = new THREE.Group();
  group.name = 'track-detail';
  scene.add(group);
  const stats = { road: 0, curbs: 0, gantry: 0, line: 0, meshes: 0 };

  const countTris = (geo) => (geo.index ? geo.index.count : geo.getAttribute('position').count) / 3;

  // ------------------------------- road --------------------------------------
  // CC0 asphalt maps: composite albedo with lane markings + tiled normal/ARM
  // (AO / roughness / metalness) maps at 4 u per repeat.
  const roadTileLen = length / ROAD_TILES;
  const roadSet = textures.asphalt;
  const roadColor = makeRoadColorTexture(roadSet.map, roadTileLen, roadSet.map.anisotropy || 8);
  const roadRepeatY = roadTileLen / ROAD_PBR_TILE;
  roadSet.normalMap.repeat.set(ROAD_PBR_COLS, roadRepeatY);
  roadSet.armMap.repeat.set(ROAD_PBR_COLS, roadRepeatY);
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
      map: roadColor,
      normalMap: roadSet.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: roadSet.armMap,
      metalnessMap: roadSet.armMap,
      aoMap: roadSet.armMap,
      aoMapIntensity: 0.9,
      roughness: 1.0,
      metalness: 1.0,
    });
    mat.userData.envMapIntensity = 0.4;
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

  // --------------------------- start/finish line ------------------------------
  {
    const checker = makeCheckerTexture();
    const t0 = tangentSamples[0];
    const yaw0 = Math.atan2(t0.x, t0.z);
    const lineGeo = new THREE.PlaneGeometry(halfW * 2, 3.6);
    lineGeo.rotateX(-Math.PI / 2);
    const line = new THREE.Mesh(
      lineGeo,
      new THREE.MeshStandardMaterial({ map: checker, roughness: 0.88, metalness: 0.02 })
    );
    line.name = 'track-start-line';
    line.rotation.y = yaw0;
    line.position.copy(centerSamples[0]).setY(ROAD_Y + 0.035);
    line.receiveShadow = true;
    group.add(line);
    stats.line = countTris(lineGeo);
    stats.meshes++;
  }

  // ----------------------------- start gantry ---------------------------------
  // Box-truss gantry built around signage.js: banner (18.4 x 1.08 at y 7.2,
  // +-0.34 along the track), 5 light pods (y 6.55, along -0.55 toward grid).
  {
    const p0 = centerSamples[0];
    const t0 = tangentSamples[0];
    const rx = -t0.z, rz = t0.x; // lateral axis (matches roadsidePoint)
    // lat = right(+)/left(-) of travel? Matches roadsidePoint's sign convention;
    // the gantry is symmetric so only the axis matters.
    const W = (lat, y, along = 0) => new THREE.Vector3(
      p0.x + rx * lat + t0.x * along, y, p0.z + rz * lat + t0.z * along
    );

    const steel = [];
    const concrete = [];
    const hazard = [];
    const beacons = [];

    const COL_LAT = 10.0;      // column centreline lateral offset
    const COL_HALF = 0.30;     // half-width of the 4-chord column
    const COL_BASE = 0.36;
    const COL_TOP = 8.36;
    const BEAM_Y = 8.02;       // top truss centre (banner top is 7.74)
    const BEAM_HALF = 0.26;

    for (const side of [-1, 1]) {
      const L = side * COL_LAT;
      const c = COL_HALF;
      const corners = [[-c, -c], [c, -c], [c, c], [-c, c]];
      // 4 vertical chords.
      for (const [dl, da] of corners) {
        pushBeam(steel, W(L + dl, COL_BASE, da), W(L + dl, COL_TOP, da), 0.075, 0.075);
      }
      // Lacing frames + zig-zag diagonals up the column.
      const levels = [0.6, 1.5, 2.4, 3.3, 4.2, 5.1, 6.0, 6.9, 7.75, 8.25];
      for (let k = 0; k < levels.length; k++) {
        const y = levels[k];
        pushBeam(steel, W(L - c, y, -c), W(L + c, y, -c), 0.05, 0.05);
        pushBeam(steel, W(L - c, y, c), W(L + c, y, c), 0.05, 0.05);
        pushBeam(steel, W(L - c, y, -c), W(L - c, y, c), 0.05, 0.05);
        pushBeam(steel, W(L + c, y, -c), W(L + c, y, c), 0.05, 0.05);
        if (k < levels.length - 1) {
          const y2 = levels[k + 1];
          const flip = k % 2 === 0 ? 1 : -1;
          // Front/back faces (along = +-c).
          for (const a of [-c, c]) {
            pushBeam(steel, W(L - c * flip, y, a), W(L + c * flip, y2, a), 0.045, 0.045);
          }
          // Side faces (lat = +-c).
          for (const dl of [-c, c]) {
            pushBeam(steel, W(L + dl, y, -c * flip), W(L + dl, y2, c * flip), 0.045, 0.045);
          }
        }
      }
      // Base plinth + hazard sleeve + top cap plate.
      pushBoxAt(concrete, W(L, 0.06, 0).x, 0.06, W(L, 0.06, 0).z, 1.56, 0.62, 1.56);
      pushBoxAt(hazard, W(L, 0.43, 0).x, 0.43, W(L, 0.43, 0).z, 1.38, 0.22, 1.38);
      pushBoxAt(steel, W(L, 0.44, 0).x, 0.44, W(L, 0.44, 0).z, 0.86, 0.05, 0.86);
      pushBoxAt(steel, W(L, COL_TOP + 0.03, 0).x, COL_TOP + 0.03, W(L, COL_TOP + 0.03, 0).z, 0.84, 0.06, 0.84);
      // Beacon on top of each column.
      const bp = W(L, COL_TOP + 0.16, 0);
      beacons.push({ x: bp.x, y: bp.y, z: bp.z });
    }

    // Top crossbeam: 4 chords + lacing + zig-zag diagonals.
    const beamLat = COL_LAT + COL_HALF + 0.01;
    for (const dy of [-BEAM_HALF, BEAM_HALF]) {
      for (const da of [-BEAM_HALF, BEAM_HALF]) {
        pushBeam(steel, W(-beamLat, BEAM_Y + dy, da), W(beamLat, BEAM_Y + dy, da), 0.08, 0.08);
      }
    }
    const stations = 18;
    for (let s = 0; s <= stations; s++) {
      const lat = -beamLat + (2 * beamLat) * (s / stations);
      for (const da of [-BEAM_HALF, BEAM_HALF]) {
        pushBeam(steel, W(lat, BEAM_Y - BEAM_HALF, da), W(lat, BEAM_Y + BEAM_HALF, da), 0.05, 0.05);
      }
      pushBeam(steel, W(lat, BEAM_Y - BEAM_HALF, -BEAM_HALF), W(lat, BEAM_Y - BEAM_HALF, BEAM_HALF), 0.05, 0.05);
      pushBeam(steel, W(lat, BEAM_Y + BEAM_HALF, -BEAM_HALF), W(lat, BEAM_Y + BEAM_HALF, BEAM_HALF), 0.05, 0.05);
      if (s < stations) {
        const lat2 = -beamLat + (2 * beamLat) * ((s + 1) / stations);
        const flip = s % 2 === 0 ? 1 : -1;
        for (const da of [-BEAM_HALF, BEAM_HALF]) {
          pushBeam(steel, W(lat, BEAM_Y - BEAM_HALF * flip, da), W(lat2, BEAM_Y + BEAM_HALF * flip, da), 0.045, 0.045);
        }
      }
    }

    // Lower light rail on the approach side (along = -0.52, y = 6.62) that
    // carries the five signage light pods (y 6.55, along -0.55). Bracketed
    // back to both columns so it never crosses the banner face at +-0.34.
    const RAIL_ALONG = -0.52;
    const RAIL_Y = 6.62;
    pushBeam(steel, W(-9.72, RAIL_Y, RAIL_ALONG), W(9.72, RAIL_Y, RAIL_ALONG), 0.16, 0.16);
    for (const side of [-1, 1]) {
      const L = side * 9.72;
      pushBeam(steel, W(L, RAIL_Y, -0.34), W(L, RAIL_Y, RAIL_ALONG), 0.1, 0.1);
      pushBeam(steel, W(L, RAIL_Y + 0.72, -0.34), W(L, RAIL_Y, RAIL_ALONG), 0.06, 0.06);
    }

    // Gantry PBR materials: painted steel truss (blue_metal_plate) and worn
    // concrete plinths; both are mapped with the world-projected UVs above.
    const pbrMaps = (set) => ({
      map: set.map, normalMap: set.normalMap,
      roughnessMap: set.armMap, metalnessMap: set.armMap, aoMap: set.armMap,
      roughness: 1.0, metalness: 1.0, aoMapIntensity: 0.85,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      ...pbrMaps(textures.metal), normalScale: new THREE.Vector2(0.7, 0.7),
    });
    steelMat.userData.envMapIntensity = 1.0;
    const concreteMat = new THREE.MeshStandardMaterial({
      ...pbrMaps(textures.concrete), normalScale: new THREE.Vector2(0.8, 0.8),
    });
    concreteMat.userData.envMapIntensity = 0.45;
    const hazardMat = new THREE.MeshStandardMaterial({ map: makeHazardTexture(), roughness: 0.7, metalness: 0.05 });
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0x40080a, emissive: 0xff2a1e, emissiveIntensity: 2.8, roughness: 0.35,
    });
    beaconMat.userData.envMapIntensity = 0.4;

    const trussMesh = mergedMesh(steel, steelMat, 'gantry-truss');
    const plinthMesh = mergedMesh(concrete, concreteMat, 'gantry-plinths');
    const hazardMesh = mergedMesh(hazard, hazardMat, 'gantry-hazard');
    group.add(trussMesh, plinthMesh, hazardMesh);
    stats.gantry = countTris(trussMesh.geometry) + countTris(plinthMesh.geometry) + countTris(hazardMesh.geometry);
    stats.meshes += 3;

    // Two emissive beacons (one merged pair via InstancedMesh).
    const beaconGeo = new THREE.SphereGeometry(0.11, 10, 8);
    const beaconMesh = new THREE.InstancedMesh(beaconGeo, beaconMat, beacons.length);
    const dummy = new THREE.Object3D();
    beacons.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.updateMatrix();
      beaconMesh.setMatrixAt(i, dummy.matrix);
    });
    beaconMesh.instanceMatrix.needsUpdate = true;
    beaconMesh.name = 'gantry-beacons';
    group.add(beaconMesh);
    stats.gantry += countTris(beaconGeo) * beacons.length;
    stats.meshes++;
  }

  // Dispose the shared unit box template (never rendered directly).
  UNIT_BOX.dispose();

  return { group, stats };
}
