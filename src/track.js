// Track: spline, sampled centerline, road/curb/start-line meshes, scenery and
// nearest-sample lookup. Geometry and constants are unchanged from v1 (Phase 0A).

import * as THREE from 'three';
import { TRACK_WIDTH, TRACK_SAMPLES, NUM_CHECKPOINTS } from './config.js';

export function createTrack(scene) {
  // ------------------------------- Track spline ------------------------------
  const controlPoints = [
    [0, -70], [55, -70], [85, -35], [85, 35], [55, 70],
    [0, 70], [-55, 70], [-85, 35], [-85, -35], [-55, -70],
  ].map(([x, z]) => new THREE.Vector3(x, 0, z));

  const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.6);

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
    // Normal pointing to the left of travel: (-tz, 0, tx)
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
  const ROAD_TILES = 110;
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

  function buildRibbon(innerLateral, outerLateral, material, vTiles) {
    const positions = [];
    const uvs = [];
    const indices = [];
    for (let i = 0; i <= TRACK_SAMPLES; i++) {
      const a = roadsidePoint(i, innerLateral);
      const b = roadsidePoint(i, outerLateral);
      positions.push(a.x, 0.02, a.z, b.x, 0.02, b.z);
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

  // Red/white curbs just outside both road edges.
  const curbTexture = makeCanvasTexture(64, 32, (g, w, h) => {
    g.fillStyle = '#c22f2f'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, w / 2, h);
  });
  const curbMat = new THREE.MeshStandardMaterial({ map: curbTexture, roughness: 0.9 });
  scene.add(buildRibbon(halfW, halfW + 1.4, curbMat, 160));
  scene.add(buildRibbon(-halfW - 1.4, -halfW, curbMat, 160));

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
    const lineGeo = new THREE.PlaneGeometry(TRACK_WIDTH, 3);
    lineGeo.rotateX(-Math.PI / 2); // lay flat: width stays on local X
    const line = new THREE.Mesh(
      lineGeo,
      new THREE.MeshStandardMaterial({ map: checker, roughness: 0.9 })
    );
    line.rotation.y = yaw0; // width spans the road (lateral axis)
    line.position.copy(centerSamples[0]).setY(0.04);
    scene.add(line);

    // Simple start gantry: two posts + banner.
    const postMat = new THREE.MeshStandardMaterial({ color: 0x222831 });
    const bannerMat = new THREE.MeshStandardMaterial({ color: 0xffd75e });
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.8, 7, 0.8), postMat);
      const p = roadsidePoint(0, side * (halfW + 1.2));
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

  // Scattered low-poly trees for depth (kept clear of the road).
  {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 1 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 1 });
    let placed = 0, attempts = 0;
    while (placed < 46 && attempts < 600) {
      attempts++;
      const x = (Math.random() * 2 - 1) * 190;
      const z = (Math.random() * 2 - 1) * 170;
      if (nearestTrackInfo(x, z).dist < halfW + 8) continue;
      const s = 0.8 + Math.random() * 0.9;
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
  };
}
