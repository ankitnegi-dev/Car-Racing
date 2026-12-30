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
import { createTrackDetail } from './track-detail.js';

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

  // Road surface (Phase 1 asphalt textures + lane markings) comes from
  // track-detail.js; gameplay geometry stays unchanged.
  const halfW = TRACK_WIDTH / 2;
  const detail = createTrackDetail(scene, {
    centerSamples, tangentSamples, roadsidePoint, halfW, TRACK_SAMPLES,
  });

  // Kept at 0.04 for the placeholder start line / gantry posts below.
  const ROAD_Y = 0.04;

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
  }

  // Start gantry posts (banner comes from signage.js).
  {
    const postMat = new THREE.MeshStandardMaterial({ color: 0x222831, roughness: 0.6, metalness: 0.4 });
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.8, 7, 0.8), postMat);
      const p = roadsidePoint(0, side * (halfW + 1.6));
      post.position.set(p.x, 3.5, p.z);
      post.castShadow = true;
      scene.add(post);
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
    detail: detail.stats,
  };
}
