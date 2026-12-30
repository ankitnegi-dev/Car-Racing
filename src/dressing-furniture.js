// Trackside furniture: guardrails, corner concrete/tire walls, pit wall panels,
// streetlights (instanced), additive light pools and preset-driven point lights.

import * as THREE from 'three';
import {
  mulberry32, canvasTexture, addBox, addCyl, addGeo, mergeParts, coloredMaterial,
} from './dressing-utils.js';

const RAIL_LAT = 17.7; // just outside the car's 16 u lateral clamp + body half-width
const BRIDGE_RANGE = [955, 1075]; // centerline sample indices with bridge railings
const TUNNEL_RANGE = [1109, 1187];
// Corner arcs lined with red/white concrete barrier blocks (sample ranges).
const BLOCK_ARCS = [
  [211, 249, 1],   // T1 outside
  [479, 531, 1],   // Hairpin outside
  [846, 877, 1],   // Top-left
  [889, 911, -1],  // West S first bend
  [924, 948, 1],   // West S second bend
  [1067, 1103, 1], // Bottom-left
];

function makePoolTexture() {
  return canvasTexture(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const grad = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(255,236,196,0.95)');
    grad.addColorStop(0.28, 'rgba(255,203,132,0.55)');
    grad.addColorStop(0.62, 'rgba(255,170,92,0.18)');
    grad.addColorStop(1, 'rgba(255,150,80,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  });
}

function makeLampGeometry() {
  const parts = [];
  // Base plinth, tall pole, collar, swan-neck arm reaching over the road (local -X).
  addCyl(parts, 0.62, 0.5, 0, 0.0, 0, 0x20242c);
  addCyl(parts, 0.26, 8.5, 0, 4.15, 0, 0x3b434f);
  addCyl(parts, 0.42, 0.22, 0, 1.15, 0, 0x282d36);
  addBox(parts, 3.15, 0.13, 0.13, -1.5, 8.28, 0, 0x3b434f);
  addBox(parts, 0.11, 0.95, 0.11, -0.3, 7.82, 0, 0x333a45, 0, 0, -0.72);
  addBox(parts, 0.9, 0.16, 0.4, -2.84, 8.16, 0, 0x22262f); // housing above the lens
  return mergeParts(parts);
}

export function buildFurnitureDressing({ scene, track, preset }) {
  const group = new THREE.Group();
  group.name = 'track-furniture';
  scene.add(group);

  const N = track.TRACK_SAMPLES;
  const halfW = track.halfW;
  const spacing = track.length / N;
  const wrap = (i) => ((Math.round(i) % N) + N) % N;
  const frameAt = (sample) => {
    const j = wrap(sample);
    const p = track.centerSamples[j], t = track.tangentSamples[j];
    return { p, t, right: { x: -t.z, z: t.x } };
  };
  const dummy = new THREE.Object3D();
  const stats = {
    rails: 0, railPosts: 0, concreteBlocks: 0, tires: 0, pitPanels: 0,
    lightsByPreset: {}, poolsByPreset: {}, dynamicLights: 4,
  };

  // ============================== guardrails =================================
  {
    const railGeo = new THREE.BoxGeometry(0.13, 0.36, 2 * spacing + 0.25);
    const railMat = new THREE.MeshStandardMaterial({ color: 0x8b95a5, roughness: 0.38, metalness: 0.62 });
    const postGeo = new THREE.BoxGeometry(0.17, 1.05, 0.17);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x4a515c, roughness: 0.55, metalness: 0.5 });
    const railSegs = [];
    const postPts = [];
    const skip = (idx) => (idx >= BRIDGE_RANGE[0] && idx <= BRIDGE_RANGE[1]) || (idx >= TUNNEL_RANGE[0] && idx <= TUNNEL_RANGE[1]);
    // Pit straight (north/left side): the pit wall panels replace the guardrail.
    const isPitWall = (sample, side) => side === -1 && sample >= 12 && sample <= 122;
    for (let i = 0; i < N; i += 2) {
      const mid = wrap(i + 1);
      if (skip(mid)) continue;
      for (const side of [-1, 1]) {
        if (isPitWall(mid, side)) continue;
        railSegs.push({ sample: mid, side });
        if ((i / 2) % 2 === 0 && !isPitWall(i, side)) postPts.push({ sample: i, side });
      }
    }
    const railMesh = new THREE.InstancedMesh(railGeo, railMat, railSegs.length);
    railSegs.forEach((r, idx) => {
      const f = frameAt(r.sample);
      dummy.position.set(f.p.x + f.right.x * r.side * RAIL_LAT, 0.72, f.p.z + f.right.z * r.side * RAIL_LAT);
      dummy.rotation.set(0, Math.atan2(f.t.x, f.t.z), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      railMesh.setMatrixAt(idx, dummy.matrix);
    });
    railMesh.instanceMatrix.needsUpdate = true;
    railMesh.castShadow = true;
    railMesh.receiveShadow = true;
    railMesh.name = 'guardrail-beams';
    group.add(railMesh);

    const postMesh = new THREE.InstancedMesh(postGeo, postMat, postPts.length);
    postPts.forEach((r, idx) => {
      const f = frameAt(r.sample);
      dummy.position.set(f.p.x + f.right.x * r.side * (RAIL_LAT + 0.12), 0.36, f.p.z + f.right.z * r.side * (RAIL_LAT + 0.12));
      dummy.rotation.set(0, Math.atan2(f.t.x, f.t.z), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postMesh.setMatrixAt(idx, dummy.matrix);
    });
    postMesh.instanceMatrix.needsUpdate = true;
    postMesh.castShadow = true;
    postMesh.name = 'guardrail-posts';
    group.add(postMesh);
    stats.rails = railSegs.length;
    stats.railPosts = postPts.length;
  }

  // ====================== corner concrete blocks + tire stacks ================
  {
    const blockGeo = new THREE.BoxGeometry(0.62, 1.04, 3.15);
    const redMat = new THREE.MeshStandardMaterial({ color: 0xb7353b, roughness: 0.72 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xd9d6cb, roughness: 0.72 });
    const arcs = BLOCK_ARCS.map(([a0, a1, side]) => ({ a0, a1, side }));
    const reds = [], whites = [];
    for (const arc of arcs) {
      let k = 0;
      for (let s = arc.a0; s <= arc.a1; s += 2) {
        const f = frameAt(s);
        const lat = arc.side * (RAIL_LAT + 1.08);
        const mat = k % 2 === 0 ? reds : whites;
        mat.push({ x: f.p.x + f.right.x * lat, z: f.p.z + f.right.z * lat, yaw: Math.atan2(f.t.x, f.t.z) });
        k++;
        stats.concreteBlocks++;
      }
    }
    const build = (items, material, name) => {
      const mesh = new THREE.InstancedMesh(blockGeo, material, items.length);
      items.forEach((it, i) => {
        dummy.position.set(it.x, 0.29, it.z);
        dummy.rotation.set(0, it.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.name = name;
      group.add(mesh);
    };
    build(reds, redMat, 'corner-blocks-red');
    build(whites, whiteMat, 'corner-blocks-white');

    // Stacked tyre bundles on the outside of the hairpin and T1.
    const tyreParts = [];
    addCyl(tyreParts, 1.28, 0.34, 0, 0.17, 0, 0x15171c);
    addCyl(tyreParts, 1.2, 0.3, 0, 0.5, 0, 0x1d2026);
    addCyl(tyreParts, 1.24, 0.34, 0, 0.82, 0, 0x121419);
    addCyl(tyreParts, 0.72, 0.06, 0, 0.5, 0, 0x090a0d); // dark hollow hint
    const tyreGeo = mergeParts(tyreParts);
    const tyreMat = coloredMaterial({ roughness: 0.92 });
    const tyrePts = [];
    for (const [a0, a1, side] of [[484, 528, 1], [214, 246, 1], [1069, 1100, -1]]) {
      for (let s = a0; s <= a1; s += 4) {
        const f = frameAt(s);
        const lat = side * (RAIL_LAT + 5.2); // behind sign posts, outside the barriers
        tyrePts.push({ x: f.p.x + f.right.x * lat, z: f.p.z + f.right.z * lat });
        stats.tires++;
      }
    }
    const tyreMesh = new THREE.InstancedMesh(tyreGeo, tyreMat, tyrePts.length);
    tyrePts.forEach((it, i) => {
      dummy.position.set(it.x, 0.0, it.z);
      dummy.rotation.set(0, i * 1.1, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      tyreMesh.setMatrixAt(i, dummy.matrix);
    });
    tyreMesh.instanceMatrix.needsUpdate = true;
    tyreMesh.castShadow = true;
    tyreMesh.receiveShadow = true;
    tyreMesh.name = 'corner-tyre-stacks';
    group.add(tyreMesh);
  }

  // ============================== pit wall panels =============================
  // Continuous low sponsor wall between the pit apron and the track (replaces
  // the guardrail on the pit straight's north side).
  {
    const step = 2; // 2 samples = 3.8 u; panel length matches the spacing so there are no gaps
    const PIT_START = 10, PIT_END = 124;
    const panelGeo = new THREE.BoxGeometry(0.2, 2.1, 2 * spacing + 0.18);
    const panelMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.08 });
    // Mostly white/grey wall with occasional sponsor-colour blocks.
    const colors = [
      0xdfe3ea, 0xdfe3ea, 0xc43b3b, 0xdfe3ea, 0xdfe3ea, 0x2a5cbf, 0xdfe3ea, 0xdfe3ea,
      0xe6b01f, 0xdfe3ea, 0x1f242e, 0xdfe3ea, 0xdfe3ea, 0xc43b3b, 0xdfe3ea, 0x3a8f6b,
    ];
    const panels = [];
    for (let s = PIT_START; s <= PIT_END; s += step) panels.push(s);
    const mesh = new THREE.InstancedMesh(panelGeo, panelMat, panels.length);
    const capGeo = new THREE.BoxGeometry(0.34, 0.12, 2 * spacing + 0.18);
    const capMat = new THREE.MeshStandardMaterial({ color: 0x8f98a8, roughness: 0.5, metalness: 0.45 });
    const caps = new THREE.InstancedMesh(capGeo, capMat, panels.length);
    const col = new THREE.Color();
    panels.forEach((s, i) => {
      const f = frameAt(s);
      const lat = -(RAIL_LAT + 0.24);
      const px = f.p.x + f.right.x * lat, pz = f.p.z + f.right.z * lat;
      const yaw = Math.atan2(f.t.x, f.t.z);
      dummy.position.set(px, 0.8, pz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      col.setHex(colors[i % colors.length]);
      mesh.setColorAt(i, col);
      dummy.position.set(px, 1.9, pz);
      dummy.updateMatrix();
      caps.setMatrixAt(i, dummy.matrix);
      stats.pitPanels++;
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.name = 'pit-wall-panels';
    caps.instanceMatrix.needsUpdate = true;
    caps.castShadow = true;
    caps.name = 'pit-wall-caps';
    group.add(mesh, caps);
  }

  // =============================== streetlights ==============================
  const candidates = [];
  const inTunnel = (sample) => {
    const j = wrap(sample);
    return j >= TUNNEL_RANGE[0] && j <= TUNNEL_RANGE[1];
  };
  // Keep lamp poles off the barrier arcs and clear of corner signage.
  const onBlockArc = (s) => BLOCK_ARCS.some(([a0, a1]) => s >= a0 - 1 && s <= a1 + 1);
  for (let s = 7; s < N; s += 11) {
    if (inTunnel(s) || onBlockArc(s)) continue;
    candidates.push({ sample: s, side: candidates.length % 2 === 0 ? -1 : 1 });
  }
  const sets = {
    4: candidates.filter((_, i) => i % 4 === 0),
    3: candidates.filter((_, i) => i % 3 === 0),
    2: candidates.filter((_, i) => i % 2 === 0),
  };
  stats.lightsByPreset = { low: sets[4].length, medium: sets[3].length, high: sets[2].length };
  stats.poolsByPreset = { low: Math.ceil(sets[4].length / 2), medium: sets[3].length, high: sets[2].length };

  const lampGeo = makeLampGeometry();
  const lampMat = coloredMaterial({ roughness: 0.48, metalness: 0.45 });
  const headGeo = new THREE.BoxGeometry(1.04, 0.16, 0.5);
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff0cc, emissive: 0xffd28a, emissiveIntensity: 4.6, roughness: 0.4, metalness: 0.0,
  });
  const MAX_LIGHTS = sets[2].length;
  const lampMesh = new THREE.InstancedMesh(lampGeo, lampMat, MAX_LIGHTS);
  const headMesh = new THREE.InstancedMesh(headGeo, headMat, MAX_LIGHTS);
  lampMesh.castShadow = true;
  lampMesh.name = 'streetlight-posts';
  headMesh.name = 'streetlight-heads';
  lampMesh.frustumCulled = false;
  headMesh.frustumCulled = false;
  group.add(lampMesh, headMesh);

  const poolGeo = new THREE.PlaneGeometry(1, 1);
  poolGeo.rotateX(-Math.PI / 2);
  const poolTex = makePoolTexture();
  const poolMat = new THREE.MeshBasicMaterial({
    map: poolTex, color: 0xffc986, transparent: true, opacity: 0.58,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  });
  const poolMesh = new THREE.InstancedMesh(poolGeo, poolMat, MAX_LIGHTS);
  poolMesh.renderOrder = 3;
  poolMesh.frustumCulled = false;
  poolMesh.name = 'streetlight-pools';
  group.add(poolMesh);

  function fillLamp(index, item) {
    const f = frameAt(item.sample);
    const lat = item.side * (halfW + 10.6);
    const px = f.p.x + f.right.x * lat, pz = f.p.z + f.right.z * lat;
    const yaw = Math.atan2(-item.side * f.t.x, -item.side * f.t.z);
    dummy.position.set(px, 0, pz);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lampMesh.setMatrixAt(index, dummy.matrix);
    // Emissive lens just under the end of the arm (local -X, y 8.0).
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0));
    const off = new THREE.Vector3(-2.84, 8.0, 0).applyQuaternion(q);
    dummy.position.set(px + off.x, off.y, pz + off.z);
    dummy.quaternion.copy(q);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    headMesh.setMatrixAt(index, dummy.matrix);
  }
  function fillPool(index, item) {
    const f = frameAt(item.sample);
    const lat = item.side * (halfW + 5.0);
    dummy.position.set(f.p.x + f.right.x * lat, 0.068, f.p.z + f.right.z * lat);
    dummy.rotation.set(0, Math.atan2(f.t.x, f.t.z), 0);
    dummy.scale.set(17.5, 1, 22);
    dummy.updateMatrix();
    poolMesh.setMatrixAt(index, dummy.matrix);
  }

  // =========================== dynamic point lights ==========================
  const dynamicLights = [
    { name: 'start', pos: [-15, 9.2, 235], color: 0xffd6a0, intensity: 170, distance: 82 },
    { name: 'tunnel', pos: [-238.8, 6.6, 235], color: 0xffd2a0, intensity: 190, distance: 78 },
    { name: 'hairpin', pos: [380, 9.5, -204], color: 0xffd9b2, intensity: 140, distance: 74 },
    { name: 'pit', pos: [-28, 8.2, 218], color: 0xffcf95, intensity: 130, distance: 64 },
  ].map((d) => {
    const light = new THREE.PointLight(d.color, d.intensity, d.distance, 2);
    light.position.set(...d.pos);
    light.visible = false;
    light.name = 'dyn-light:' + d.name;
    group.add(light);
    return light;
  });

  function applyPreset(p) {
    const chosen = sets[p.streetlightStride] || sets[2];
    const poolStep = p.poolEvery || 1;
    const pools = chosen.filter((_, i) => i % poolStep === 0);
    lampMesh.count = chosen.length;
    headMesh.count = chosen.length;
    poolMesh.count = pools.length;
    // Rewrite matrices so changing presets actually changes lamp spacing.
    chosen.forEach((it, i) => fillLamp(i, it));
    pools.forEach((it, i) => fillPool(i, it));
    lampMesh.instanceMatrix.needsUpdate = true;
    headMesh.instanceMatrix.needsUpdate = true;
    poolMesh.instanceMatrix.needsUpdate = true;
    dynamicLights.forEach((l, i) => { l.visible = i < p.dynamicLights; });
  }
  applyPreset(preset);

  return {
    group, applyPreset, dynamicLights, stats,
    lightCount: () => lampMesh.count,
    poolCount: () => poolMesh.count,
    update() {},
  };
}
