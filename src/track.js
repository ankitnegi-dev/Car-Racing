// Track: spline, sampled centerline, road/curb/start-line meshes, placeholder
// scenery and nearest-sample lookup.
//
// Phase 0B layout — "Dusk Valley Circuit" (all flat, y = 0):
//   City / pit straight (start-finish)  ->  T1 90° left  ->  Forest Esses
//   ->  top-right hairpin  ->  Ridge Straight (long top straight)
//   ->  top-left 90° left  ->  west S-bend (90°/straight/90°)
//   ->  Bridge straight  ->  bottom-left 90° left  ->  tunnel straight  ->  start.
// Every non-adjacent part of the loop stays well clear of the rest (measured
// minimum centre-to-centre separation 49.5 u between the hairpin legs; see
// docs/track-layout.png for the labelled top-down preview).

import * as THREE from 'three';
import { TRACK_WIDTH, TRACK_SAMPLES, NUM_CHECKPOINTS } from './config.js';

// Closed-loop control points [x, z] (world units). Travel direction is the
// order of this list; sample 0 / finish line is at [-140, 235] heading +X.
export const TRACK_CONTROL_POINTS = [
  // Start/finish straight (city + pit straight, heading east)
  [-140, 235], [-60, 235], [20, 235], [100, 235], [170, 235], [225, 235], [262, 235],
  // T1 — 90° left, tight (R ≈ 25)
  [275, 235], [287.5, 231.7], [296.7, 222.5], [300, 210],
  // Forest Esses — flowing right/left/right/left esses heading north
  [300, 185], [300, 160], [302, 135], [312, 113], [330, 98], [347, 86], [354, 68],
  [352, 45], [340, 25], [325, 6], [315, -13], [314, -35], [324, -55], [343, -76],
  [357, -100], [365, -130], [366, -160], [366, -190],
  // Hairpin — 180° left (R ≈ 22–24)
  [366, -214], [359, -231], [342, -238], [325, -231], [318, -214], [318, -190],
  // Exit right-hander onto the Ridge Straight
  [312, -172], [295, -155], [272, -150],
  // Ridge Straight — long top straight heading west
  [230, -150], [160, -150], [80, -150], [0, -150], [-80, -150], [-160, -150],
  [-225, -150], [-242, -150],
  // Top-left corner — 90° left (R ≈ 26), then west S-bend (right 90°, short
  // straight, left 90°; R ≈ 25)
  [-258, -150], [-276, -143], [-283, -125], [-285, -105], [-285, -93],
  [-292, -76], [-309, -69], [-321, -69], [-333, -69], [-350, -62], [-357, -45],
  // Bridge straight heading south
  [-357, -15], [-357, 30], [-357, 80], [-357, 130], [-357, 180], [-357, 211],
  // Bottom-left corner — 90° left (R ≈ 27)
  [-350, 228], [-333, 235],
  // Tunnel straight before the start/finish line
  [-300, 235], [-260, 235], [-215, 235], [-170, 235],
];

export function createTrack(scene) {
  // ------------------------------- Track spline ------------------------------
  const controlPoints = TRACK_CONTROL_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z));
  // Centripetal Catmull-Rom keeps long straights straight and avoids loops on
  // the tight corners. A fine arc-length table keeps getPointAt() accurate.
  const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'centripetal');
  curve.arcLengthDivisions = 5000;
  const length = curve.getLength();

  // Evenly spaced centerline samples (+ tangents) used for the road mesh,
  // closest-point lookup, and checkpoint positions.
  const centerSamples = [];
  const tangentSamples = [];
  for (let i = 0; i < TRACK_SAMPLES; i++) {
    const t = i / TRACK_SAMPLES;
    centerSamples.push(curve.getPointAt(t));
    tangentSamples.push(curve.getTangentAt(t).setY(0).normalize());
  }

  function roadsidePoint(i, lateral) {
    const c = centerSamples[((i % TRACK_SAMPLES) + TRACK_SAMPLES) % TRACK_SAMPLES];
    const t = tangentSamples[((i % TRACK_SAMPLES) + TRACK_SAMPLES) % TRACK_SAMPLES];
    // Perpendicular offset vector (-tz, 0, tx) — symmetric sign, so both
    // road edges and both curbs use the same helper with ±lateral.
    return new THREE.Vector3(c.x - t.z * lateral, 0, c.z + t.x * lateral);
  }

  function makeCanvasTexture(w, h, draw) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext('2d'), w, h);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  // Asphalt with white edge lines + dashed yellow center line (tiles along v).
  // Tile density matches v1 (~5.06 world units per tile).
  const ROAD_TILES = 450;
  const roadTexture = makeCanvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#3b3b40';
    g.fillRect(0, 0, w, h);
    // asphalt noise
    for (let i = 0; i < 900; i++) {
      const v = 50 + Math.random() * 25;
      g.fillStyle = `rgb(${v},${v},${v + 4})`;
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    g.fillStyle = '#e8e8e8';
    g.fillRect(0, 0, 12, h);
    g.fillRect(w - 12, 0, 12, h);
    g.fillStyle = '#d8b93a';
    g.fillRect(w / 2 - 5, 20, 10, 90);
    g.fillRect(w / 2 - 5, 150, 10, 90);
  });
  roadTexture.repeat.set(1, 1);

  const ROAD_Y = 0.04;

  function buildRibbon(innerLateral, outerLateral, material, vTiles) {
    const positions = [];
    const uvs = [];
    const indices = [];
    for (let i = 0; i <= TRACK_SAMPLES; i++) {
      const a = roadsidePoint(i, innerLateral);
      const b = roadsidePoint(i, outerLateral);
      positions.push(a.x, ROAD_Y, a.z, b.x, ROAD_Y, b.z);
      const v = (i / TRACK_SAMPLES) * vTiles;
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
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    return mesh;
  }

  const halfW = TRACK_WIDTH / 2;
  scene.add(buildRibbon(-halfW, halfW,
    new THREE.MeshStandardMaterial({ map: roadTexture, roughness: 0.95 }),
    ROAD_TILES));

  // Red/white curbs just outside both road edges (~3.5 world units per tile,
  // matching v1's curb rhythm).
  const CURB_WIDTH = 1.5;
  const CURB_TILES = 650;
  const curbTexture = makeCanvasTexture(64, 32, (g, w, h) => {
    g.fillStyle = '#c22f2f'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, w / 2, h);
  });
  const curbMat = new THREE.MeshStandardMaterial({ map: curbTexture, roughness: 0.9 });
  scene.add(buildRibbon(halfW, halfW + CURB_WIDTH, curbMat, CURB_TILES));
  scene.add(buildRibbon(-halfW - CURB_WIDTH, -halfW, curbMat, CURB_TILES));

  // Checkered start/finish line across the road at sample 0.
  {
    const checker = makeCanvasTexture(128, 32, (g, w, h) => {
      const cw = w / 8, ch = h / 2;
      for (let x = 0; x < 8; x++) {
        for (let y = 0; y < 2; y++) {
          g.fillStyle = (x + y) % 2 === 0 ? '#111111' : '#f5f5f5';
          g.fillRect(x * cw, y * ch, cw, ch);
        }
      }
    });
    const t0 = tangentSamples[0];
    const yaw0 = Math.atan2(t0.x, t0.z);
    const lineGeo = new THREE.PlaneGeometry(TRACK_WIDTH, 3.6);
    lineGeo.rotateX(-Math.PI / 2); // lay flat: width stays on local X
    const line = new THREE.Mesh(
      lineGeo,
      new THREE.MeshStandardMaterial({ map: checker, roughness: 0.9 })
    );
    line.rotation.y = yaw0; // width spans the road (lateral axis)
    line.position.copy(centerSamples[0]).setY(ROAD_Y + 0.035);
    scene.add(line);

    // Simple start gantry: two posts + banner.
    const postMat = new THREE.MeshStandardMaterial({ color: 0x222831 });
    const bannerMat = new THREE.MeshStandardMaterial({ color: 0xffd75e });
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.8, 7, 0.8), postMat);
      const p = roadsidePoint(0, side * (halfW + 1.6));
      post.position.set(p.x, 3.5, p.z);
      post.castShadow = true;
      scene.add(post);
    }
    const banner = new THREE.Mesh(new THREE.BoxGeometry(TRACK_WIDTH + 3.2, 1.2, 0.6), bannerMat);
    banner.position.copy(centerSamples[0]).setY(7.2);
    banner.rotation.y = yaw0; // span across the road, like the start line
    banner.castShadow = true;
    scene.add(banner);
  }

  // Placeholder low-poly trees (same count/style as v1, scattered over the
  // larger site; full zone dressing with instancing comes later).
  {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 1 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 1 });
    let placed = 0, attempts = 0;
    while (placed < 46 && attempts < 1200) {
      attempts++;
      const x = (Math.random() * 2 - 1) * 470;
      const z = (Math.random() * 2 - 1) * 340;
      if (nearestTrackInfo(x, z).dist < halfW + 13) continue;
      const s = 0.9 + Math.random() * 1.1;
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35 * s, 0.5 * s, 2 * s, 6), trunkMat);
      trunk.position.y = s;
      trunk.castShadow = true;
      const leaves = new THREE.Mesh(new THREE.ConeGeometry(2.2 * s, 4.5 * s, 7), leafMat);
      leaves.position.y = 2 * s + 2 * s;
      leaves.castShadow = true;
      tree.add(trunk, leaves);
      tree.position.set(x, 0, z);
      scene.add(tree);
      placed++;
    }
  }

  // ------------------------- Track lookup + checkpoints ----------------------
  function nearestTrackInfo(x, z) {
    let best = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < TRACK_SAMPLES; i++) {
      const c = centerSamples[i];
      const dx = x - c.x, dz = z - c.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
    return { index: best, dist: Math.sqrt(bestD2), center: centerSamples[best] };
  }

  function cyclicDist(a, b) {
    const d = Math.abs(a - b) % TRACK_SAMPLES;
    return Math.min(d, TRACK_SAMPLES - d);
  }

  const checkpointIndices = [];
  for (let k = 0; k < NUM_CHECKPOINTS; k++) {
    checkpointIndices.push(Math.round((k / NUM_CHECKPOINTS) * TRACK_SAMPLES) % TRACK_SAMPLES);
  }

  return {
    curve,
    controlPoints,
    centerSamples,
    tangentSamples,
    roadsidePoint,
    halfW,
    TRACK_SAMPLES,
    NUM_CHECKPOINTS,
    checkpointIndices,
    nearestTrackInfo,
    cyclicDist,
    length,
  };
}
